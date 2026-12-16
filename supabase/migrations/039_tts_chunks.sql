-- Per-chunk TTS render checkpoints (paced, resumable rendering).
CREATE TABLE IF NOT EXISTS "tts_chunks" (
  "id" serial PRIMARY KEY,
  "episode_id" integer NOT NULL REFERENCES "episodes"("id") ON DELETE CASCADE,
  "kind" varchar(16) NOT NULL,
  "idx" integer NOT NULL,
  "text" text NOT NULL,
  "text_hash" varchar(64) NOT NULL,
  "voice" varchar(60) NOT NULL,
  "status" varchar(16) NOT NULL DEFAULT 'pending',
  "provider" varchar(20),
  "storage_key" text,
  "duration_secs" real,
  "cost_cents" real,
  "attempts" integer NOT NULL DEFAULT 0,
  "error" text,
  "created_at" timestamp NOT NULL DEFAULT now(),
  "updated_at" timestamp NOT NULL DEFAULT now(),
  CONSTRAINT "tts_chunks_episode_kind_idx" UNIQUE ("episode_id", "kind", "idx")
);
CREATE INDEX IF NOT EXISTS "tts_chunks_episode_idx" ON "tts_chunks" ("episode_id");
