begin;
create table if not exists public.defense_device_enrollments (
  enrollment_id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  session_id uuid not null,
  credential_id text,
  credential_public_key text,
  sign_count bigint not null default 0,
  approved_at timestamptz,
  challenge text,
  challenge_binding text,
  challenge_expires timestamptz,
  unique (owner_id, session_id)
);
alter table public.defense_device_enrollments enable row level security;
revoke all on table public.defense_device_enrollments from public, anon, authenticated;
grant select, insert, update on table public.defense_device_enrollments to service_role;
commit;
