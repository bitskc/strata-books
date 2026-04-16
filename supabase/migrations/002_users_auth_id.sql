alter table public.users
  add column if not exists auth_id uuid;

alter table public.users
  alter column password_hash drop not null;

-- Note: auth_id already has a unique constraint from 000_initial_schema.sql,
-- so no additional index is needed here.