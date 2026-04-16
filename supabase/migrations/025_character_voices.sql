-- Character voice mapping for multi-voice narration
CREATE TABLE IF NOT EXISTS character_voices (
  id SERIAL PRIMARY KEY,
  book_id INTEGER NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  character_name TEXT NOT NULL,
  voice_id VARCHAR(255),
  is_narrator BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(book_id, character_name)
);

-- Speaker-annotated transcript on episodes
ALTER TABLE episodes ADD COLUMN IF NOT EXISTS speaker_transcript TEXT;
