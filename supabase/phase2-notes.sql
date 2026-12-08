begin;

create table if not exists public.defense_notes (
  id integer primary key,
  owner_id uuid,
  title text not null,
  content text not null
);

alter table public.defense_notes enable row level security;
revoke all privileges on table public.defense_notes from public, anon, authenticated, service_role;
grant select on table public.defense_notes to service_role;

commit;
