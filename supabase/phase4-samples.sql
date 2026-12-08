-- Fill both sample account emails in Supabase SQL Editor. Do not commit actual emails.
begin;

do $$
declare
  a_email constant text := 'replace-a@example.invalid';
  b_email constant text := 'replace-b@example.invalid';
  a_owner uuid;
  b_owner uuid;
begin
  select id into strict a_owner from auth.users where lower(email) = lower(a_email);
  select id into strict b_owner from auth.users where lower(email) = lower(b_email);
  if a_owner = b_owner then
    raise exception 'Use distinct learning accounts for A and B';
  end if;

  update public.defense_notes set owner_id = a_owner
  where id between 1 and 4 and owner_id is null;

  if (select count(*) from public.defense_notes where id between 1 and 4 and owner_id = a_owner) <> 4 then
    raise exception 'The four original examples are missing or assigned to another owner';
  end if;

  insert into public.defense_notes (id, owner_id, title, content)
  values (5, b_owner, 'B 계정 시험 메모', '실습용으로 작성한 B 계정의 가상 메모입니다.')
  on conflict (id) do nothing;

  if not exists (select 1 from public.defense_notes where id = 5 and owner_id = b_owner) then
    raise exception 'The B example row is assigned to another owner';
  end if;
end $$;

commit;
