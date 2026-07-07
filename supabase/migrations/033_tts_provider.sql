-- Add tts_provider column to episodes to track which TTS provider produced
-- the narration ("elevenlabs" | "edge"). Nullable — existing episodes have
-- no provider recorded.
ALTER TABLE "episodes" ADD COLUMN IF NOT EXISTS "tts_provider" varchar(20);
