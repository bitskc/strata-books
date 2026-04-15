alter table public.users
  add column if not exists auth_id uuid;

alter table public.users
  alter column password_hash drop not null;

create unique index if not exists users_auth_id_unique_idx
  on public.users (auth_id);