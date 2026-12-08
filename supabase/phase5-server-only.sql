begin;

revoke all on table public.defense_notes from public, anon, authenticated;
revoke all on sequence public.defense_notes_stage3_id_seq from public, anon, authenticated;

commit;
