-- Multi-voice toggle: when false, pipeline uses single narrator (skips speaker annotation)
ALTER TABLE pipeline_jobs ADD COLUMN multi_voice BOOLEAN NOT NULL DEFAULT false;
