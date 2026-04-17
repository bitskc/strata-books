-- Add "paused" value to the pipeline_status enum so jobs can be
-- suspended mid-run and later resumed without losing progress.
ALTER TYPE pipeline_status ADD VALUE IF NOT EXISTS 'paused';
