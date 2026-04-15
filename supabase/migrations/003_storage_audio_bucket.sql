insert into storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
values (
  'audio',
  'audio',
  true,
  209715200,
  array['audio/mpeg', 'audio/mp3', 'audio/wav']
)
on conflict (id) do nothing;
