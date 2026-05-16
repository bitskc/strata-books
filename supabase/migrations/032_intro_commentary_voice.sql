-- Episode intro text (the welcome / "what we're reading today" spoken opener)
ALTER TABLE episodes
  ADD COLUMN IF NOT EXISTS intro_text TEXT;

-- Per-book commentary voice override (different from narrator voice)
ALTER TABLE books
  ADD COLUMN IF NOT EXISTS commentary_voice_id VARCHAR(255);

-- Per-job commentary voice override (takes precedence over book-level)
ALTER TABLE pipeline_jobs
  ADD COLUMN IF NOT EXISTS commentary_voice_id VARCHAR(255);
