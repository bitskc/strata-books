-- Avoid mutating auth.users during the initial auth.users insert transaction.
-- Metadata sync should happen only when public.users is updated after signup.

drop trigger if exists on_public_user_synced_to_auth on public.users;

create trigger on_public_user_synced_to_auth
  after update of tier, is_admin, name on public.users
  for each row execute procedure public.sync_auth_metadata_from_public_user();
