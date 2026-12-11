begin;

create schema if not exists defense_private;
revoke all on schema defense_private from public, anon, authenticated;

create table if not exists defense_private.note_backups (
  note_id uuid primary key,
  row_id integer not null,
  owner_id uuid not null,
  run_id uuid,
  title text not null,
  content text not null,
  digest bytea not null
);
create table if not exists defense_private.restore_audit (
  restore_at timestamptz not null default now(),
  note_id uuid not null,
  owner_id uuid not null,
  run_id uuid,
  digest bytea not null
);
alter table defense_private.note_backups enable row level security;
alter table defense_private.restore_audit enable row level security;

create or replace function defense_private.note_digest(p_id uuid, p_owner uuid, p_title text, p_content text)
returns bytea
language sql immutable strict
set search_path = pg_catalog
as $$
  select sha256(convert_to(jsonb_build_array(p_id, p_owner, p_title, p_content)::text, 'UTF8'))
$$;

insert into defense_private.note_backups (note_id, row_id, owner_id, run_id, title, content, digest)
select n.note_id, n.id, n.owner_id, null, n.title, n.content,
       defense_private.note_digest(n.note_id, n.owner_id, n.title, n.content)
from public.defense_notes n
join auth.users u on u.id = n.owner_id
where n.id = 5 and lower(u.email) = 'vault-b@example.com'
on conflict (note_id) do nothing;

create or replace function public.defense_create_restore_fixture(
  p_id uuid, p_owner uuid, p_run uuid, p_title text, p_content text
) returns uuid
language plpgsql security definer
set search_path = pg_catalog
as $$
declare created public.defense_notes%rowtype;
begin
  if p_run is null then raise insufficient_privilege; end if;
  insert into public.defense_notes (note_id, owner_id, title, content)
  values (p_id, p_owner, p_title, p_content) returning * into strict created;
  insert into defense_private.note_backups (note_id, row_id, owner_id, run_id, title, content, digest)
  values (p_id, created.id, p_owner, p_run, p_title, p_content,
          defense_private.note_digest(p_id, p_owner, p_title, p_content));
  return p_id;
end;
$$;

create or replace function public.defense_restore_fixture(p_id uuid, p_owner uuid, p_run uuid)
returns jsonb
language plpgsql security definer
set search_path = pg_catalog
as $$
declare
  saved defense_private.note_backups%rowtype;
  restored public.defense_notes%rowtype;
begin
  select * into saved from defense_private.note_backups
   where (note_id = p_id or (
       p_id is null and p_run is not null
       and (select count(*) from defense_private.note_backups
            where owner_id = p_owner and run_id = p_run) = 1
     )) and owner_id = p_owner and run_id is not distinct from p_run
   for update;
  if not found then return null; end if;
  if saved.digest is distinct from defense_private.note_digest(
       saved.note_id, saved.owner_id, saved.title, saved.content) then
    raise exception 'Backup integrity check failed';
  end if;

  insert into public.defense_notes as live (id, note_id, owner_id, title, content)
  values (saved.row_id, saved.note_id, saved.owner_id, saved.title, saved.content)
  on conflict (note_id) do update set title = excluded.title, content = excluded.content
  where live.owner_id = excluded.owner_id
  returning * into restored;

  if not found or saved.digest is distinct from defense_private.note_digest(
       restored.note_id, restored.owner_id, restored.title, restored.content) then
    raise exception 'Restored row does not match the verified backup';
  end if;
  insert into defense_private.restore_audit (note_id, owner_id, run_id, digest)
  values (saved.note_id, saved.owner_id, saved.run_id, saved.digest);
  return jsonb_build_object('id', saved.note_id, 'contentHash', encode(saved.digest, 'hex'));
end;
$$;

revoke all on function public.defense_create_restore_fixture(uuid,uuid,uuid,text,text)
  from public, anon, authenticated;
revoke all on function public.defense_restore_fixture(uuid,uuid,uuid)
  from public, anon, authenticated;
grant execute on function public.defense_create_restore_fixture(uuid,uuid,uuid,text,text) to service_role;
grant execute on function public.defense_restore_fixture(uuid,uuid,uuid) to service_role;

commit;
