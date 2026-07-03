-- Private audio bucket for durable, tier-checked episode audio.
--
-- Replaces the old PUBLIC 'audio' bucket (from the pre-squash migration set):
-- audio must NOT be publicly readable, because the paywall is enforced by the
-- app minting short-lived signed URLs only after a server-side tier check.
--
-- The app accesses this bucket with the service-role key (SUPABASE_SERVICE_ROLE_KEY),
-- which bypasses storage RLS, so no anon/authenticated storage policies are added.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'audio',
  'audio',
  false,
  209715200,
  array['audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/mp4']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;
