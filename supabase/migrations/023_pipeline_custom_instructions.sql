-- Add custom_instructions and skip_commentary to pipeline_jobs
ALTER TABLE pipeline_jobs ADD COLUMN IF NOT EXISTS custom_instructions text;
ALTER TABLE pipeline_jobs ADD COLUMN IF NOT EXISTS skip_commentary boolean NOT NULL DEFAULT false;
