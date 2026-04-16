-- Add episode_length to pipeline_jobs (short/medium/long, default long = 20-30 min)
ALTER TABLE pipeline_jobs ADD COLUMN IF NOT EXISTS episode_length varchar(10) NOT NULL DEFAULT 'long';
