-- Profile creation is handled in application code now.
-- Avoid failing signups due to cross-schema trigger work during auth.users inserts.

drop trigger if exists on_auth_user_created on auth.users;
