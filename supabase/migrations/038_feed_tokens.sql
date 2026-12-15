-- Private podcast feed keys for Pro subscribers (revocable, one active per user).
CREATE TABLE IF NOT EXISTS "feed_tokens" (
  "id" serial PRIMARY KEY,
  "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "token_hash" varchar(64) NOT NULL UNIQUE,
  "token_enc" text NOT NULL,
  "created_at" timestamp NOT NULL DEFAULT now(),
  "revoked_at" timestamp
);
CREATE UNIQUE INDEX IF NOT EXISTS "feed_tokens_active_user_idx"
  ON "feed_tokens" ("user_id") WHERE "revoked_at" IS NULL;
