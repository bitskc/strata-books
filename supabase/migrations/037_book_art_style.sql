-- Per-book art style directive for Imagen house style consistency.
ALTER TABLE "books" ADD COLUMN IF NOT EXISTS "art_style" text;
