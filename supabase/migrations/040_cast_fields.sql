-- Multi-voice casting: richer character_voices rows (role, gender, age, traits, usage, lock).
ALTER TABLE "character_voices" ADD COLUMN IF NOT EXISTS "role" varchar(16) NOT NULL DEFAULT 'character';
ALTER TABLE "character_voices" ADD COLUMN IF NOT EXISTS "gender" varchar(1);
ALTER TABLE "character_voices" ADD COLUMN IF NOT EXISTS "age_band" varchar(16);
ALTER TABLE "character_voices" ADD COLUMN IF NOT EXISTS "traits" text;
ALTER TABLE "character_voices" ADD COLUMN IF NOT EXISTS "lines_count" integer NOT NULL DEFAULT 0;
ALTER TABLE "character_voices" ADD COLUMN IF NOT EXISTS "locked" boolean NOT NULL DEFAULT false;
UPDATE "character_voices" SET "role" = 'narrator' WHERE "is_narrator" = true AND "role" = 'character';
