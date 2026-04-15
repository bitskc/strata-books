-- SEC-6: Enable Row Level Security on all application tables.
-- The app uses a server-side Postgres connection (service role / direct URL)
-- that bypasses RLS, so these policies prevent direct PostgREST/anon-key access.

-- Enable RLS
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.books ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.episodes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.highlights ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_threads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pipeline_jobs ENABLE ROW LEVEL SECURITY;

-- Deny all direct PostgREST access by default.
-- The server-side Drizzle connection uses the service role key which bypasses RLS.

-- users: each user can read/update their own row only
CREATE POLICY users_self ON public.users
  USING (auth_id = auth.uid())
  WITH CHECK (auth_id = auth.uid());

-- books: publicly readable, no direct writes
CREATE POLICY books_read ON public.books FOR SELECT USING (true);

-- episodes: publicly readable, no direct writes
CREATE POLICY episodes_read ON public.episodes FOR SELECT USING (true);

-- user_progress: each user sees their own rows only
CREATE POLICY user_progress_self ON public.user_progress
  USING (user_id = (SELECT id FROM public.users WHERE auth_id = auth.uid() LIMIT 1))
  WITH CHECK (user_id = (SELECT id FROM public.users WHERE auth_id = auth.uid() LIMIT 1));

-- notes: each user sees their own rows only
CREATE POLICY notes_self ON public.notes
  USING (user_id = (SELECT id FROM public.users WHERE auth_id = auth.uid() LIMIT 1))
  WITH CHECK (user_id = (SELECT id FROM public.users WHERE auth_id = auth.uid() LIMIT 1));

-- highlights: each user sees their own rows only
CREATE POLICY highlights_self ON public.highlights
  USING (user_id = (SELECT id FROM public.users WHERE auth_id = auth.uid() LIMIT 1))
  WITH CHECK (user_id = (SELECT id FROM public.users WHERE auth_id = auth.uid() LIMIT 1));

-- chat_threads: each user sees their own threads only
CREATE POLICY chat_threads_self ON public.chat_threads
  USING (user_id = (SELECT id FROM public.users WHERE auth_id = auth.uid() LIMIT 1))
  WITH CHECK (user_id = (SELECT id FROM public.users WHERE auth_id = auth.uid() LIMIT 1));

-- chat_messages: each user sees their own messages only
CREATE POLICY chat_messages_self ON public.chat_messages
  USING (user_id = (SELECT id FROM public.users WHERE auth_id = auth.uid() LIMIT 1))
  WITH CHECK (user_id = (SELECT id FROM public.users WHERE auth_id = auth.uid() LIMIT 1));

-- pipeline_jobs: admin-only (no anon/user direct access)
-- (Admins use the service role key via the server-side API.)
CREATE POLICY pipeline_jobs_deny ON public.pipeline_jobs USING (false);
