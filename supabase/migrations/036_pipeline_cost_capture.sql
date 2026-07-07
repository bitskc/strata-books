-- Per-job cost capture columns on pipeline_jobs.
ALTER TABLE "pipeline_jobs"
  ADD COLUMN IF NOT EXISTS "estimated_cost_cents" integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "llm_tokens_used" integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "audio_seconds_generated" integer NOT NULL DEFAULT 0;
