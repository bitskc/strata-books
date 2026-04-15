-- Add voice_id column to books to store the ElevenLabs voice used for narration
ALTER TABLE books ADD COLUMN IF NOT EXISTS voice_id varchar(255);
