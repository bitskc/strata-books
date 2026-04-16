-- Per-segment audio durations for Podcast 2.0 chapters and YouTube chapter markers.
-- intro/outro columns added now so future intro/outro audio doesn't need another migration.
ALTER TABLE episodes
  ADD COLUMN IF NOT EXISTS duration_narration_secs INTEGER,
  ADD COLUMN IF NOT EXISTS duration_commentary_secs INTEGER,
  ADD COLUMN IF NOT EXISTS duration_intro_secs      INTEGER,
  ADD COLUMN IF NOT EXISTS duration_outro_secs      INTEGER;
