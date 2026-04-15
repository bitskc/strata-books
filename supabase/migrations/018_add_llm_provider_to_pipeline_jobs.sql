-- Add llm_provider column to pipeline_jobs
ALTER TABLE pipeline_jobs
  ADD COLUMN IF NOT EXISTS llm_provider VARCHAR(30) NOT NULL DEFAULT 'anthropic';
