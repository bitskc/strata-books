-- Run this in the Supabase SQL editor (or save as a migration under supabase/migrations/).
--
-- When a new user signs up via Supabase Auth, automatically create the
-- corresponding row in public.users so that getSession() can read tier + isAdmin.
-- The user's name is pulled from auth.users.raw_user_meta_data if provided.

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.users (auth_id, email, name, tier, is_admin)
  values (
    new.id,
    new.email,
    new.raw_user_meta_data ->> 'name',
    'free',
    false
  )
  on conflict (auth_id) do nothing;
  return new;
end;
$$;

-- Drop existing trigger if present, then recreate
drop trigger if exists on_auth_user_created on auth.users;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_auth_user();
