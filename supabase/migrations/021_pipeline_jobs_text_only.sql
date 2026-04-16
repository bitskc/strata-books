-- Track whether a pipeline job was run in text-only mode (no audio generation).
ALTER TABLE pipeline_jobs
  ADD COLUMN IF NOT EXISTS text_only BOOLEAN NOT NULL DEFAULT FALSE;
