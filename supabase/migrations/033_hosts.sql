-- Hosts: reusable voice profiles for episode intros and commentary
CREATE TABLE IF NOT EXISTS hosts (
  id SERIAL PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  description TEXT,
  voice_id VARCHAR(255) NOT NULL,
  stability REAL NOT NULL DEFAULT 0.3,
  similarity_boost REAL NOT NULL DEFAULT 0.75,
  style REAL NOT NULL DEFAULT 0.6,
  use_speaker_boost BOOLEAN NOT NULL DEFAULT TRUE,
  sample_preview_url TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- Link books to a host (optional — falls back to commentaryVoiceId if null)
ALTER TABLE books ADD COLUMN IF NOT EXISTS host_id INTEGER REFERENCES hosts(id) ON DELETE SET NULL;

-- Record which host was used for a pipeline run
ALTER TABLE pipeline_jobs ADD COLUMN IF NOT EXISTS host_id INTEGER REFERENCES hosts(id) ON DELETE SET NULL;
