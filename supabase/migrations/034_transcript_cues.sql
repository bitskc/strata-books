-- Add transcript_cues column to episodes for interactive transcript.
-- Stores per-chunk cues: [{startSec: number, text: string}]
-- Nullable — existing episodes have no cues; player falls back to static text.
ALTER TABLE "episodes" ADD COLUMN IF NOT EXISTS "transcript_cues" jsonb;
