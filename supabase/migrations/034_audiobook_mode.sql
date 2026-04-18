-- Audiobook mode: narrate the full book without AI commentary, with a
-- configurable spoken intro announcement.
ALTER TABLE pipeline_jobs ADD COLUMN IF NOT EXISTS audiobook_mode BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE pipeline_jobs ADD COLUMN IF NOT EXISTS audiobook_intro_text TEXT;

-- Audiobook brand announcement (stored in books so it persists on the record)
ALTER TABLE books ADD COLUMN IF NOT EXISTS audiobook_mode BOOLEAN NOT NULL DEFAULT FALSE;
