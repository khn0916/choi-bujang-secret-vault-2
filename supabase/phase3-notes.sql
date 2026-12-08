begin;

alter table public.defense_notes
  add column if not exists note_id uuid not null default gen_random_uuid() unique;

create sequence if not exists public.defense_notes_stage3_id_seq start with 1000;
alter sequence public.defense_notes_stage3_id_seq owned by public.defense_notes.id;
alter table public.defense_notes alter column id
  set default nextval('public.defense_notes_stage3_id_seq');

grant usage on sequence public.defense_notes_stage3_id_seq to service_role;
grant insert, update, delete on table public.defense_notes to service_role;

commit;
