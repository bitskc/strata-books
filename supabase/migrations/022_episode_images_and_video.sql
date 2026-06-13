-- Per-episode artwork and video short URLs + prompts.
ALTER TABLE episodes
  ADD COLUMN IF NOT EXISTS image_url text,
  ADD COLUMN IF NOT EXISTS image_prompt text,
  ADD COLUMN IF NOT EXISTS video_short_url text;
