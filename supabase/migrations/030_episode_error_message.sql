-- Track why individual episode audio or text generation failed
ALTER TABLE episodes ADD COLUMN IF NOT EXISTS error_message text;
