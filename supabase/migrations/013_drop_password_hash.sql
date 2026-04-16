-- ARCH-6: Drop the password_hash column from users table.
-- Authentication is handled exclusively through Supabase Auth.
-- password_hash is no longer populated or used.
ALTER TABLE public.users DROP COLUMN IF EXISTS password_hash;
