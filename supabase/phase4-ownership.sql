begin;

alter table public.defense_notes enable row level security;
revoke all on table public.defense_notes from public, anon, authenticated;
grant select, insert, update, delete on table public.defense_notes to authenticated;

revoke all on sequence public.defense_notes_stage3_id_seq from public, anon, authenticated;
grant usage on sequence public.defense_notes_stage3_id_seq to authenticated;

create index if not exists defense_notes_owner_idx on public.defense_notes (owner_id);
drop policy if exists defense_notes_read_own on public.defense_notes;
drop policy if exists defense_notes_insert_own on public.defense_notes;
drop policy if exists defense_notes_update_own on public.defense_notes;
drop policy if exists defense_notes_delete_own on public.defense_notes;

create policy defense_notes_read_own on public.defense_notes
  for select to authenticated
  using ((select auth.uid()) = owner_id);

create policy defense_notes_insert_own on public.defense_notes
  for insert to authenticated
  with check ((select auth.uid()) = owner_id);

create policy defense_notes_update_own on public.defense_notes
  for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

create policy defense_notes_delete_own on public.defense_notes
  for delete to authenticated
  using ((select auth.uid()) = owner_id);

commit;
