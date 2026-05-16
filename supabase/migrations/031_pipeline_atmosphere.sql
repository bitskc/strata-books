-- Add atmosphere control fields to pipeline_jobs table.
-- skip_atmosphere: disable atmosphere generation entirely for a book
-- atmosphere_style: style guide prepended to every episode's atmosphere prompt

ALTER TABLE pipeline_jobs
  ADD COLUMN IF NOT EXISTS skip_atmosphere BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS atmosphere_style TEXT;
