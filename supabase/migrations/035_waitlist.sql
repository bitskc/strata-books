-- Waitlist table for landing page signups.
CREATE TABLE IF NOT EXISTS "waitlist" (
  "id" serial PRIMARY KEY,
  "email" varchar(255) NOT NULL UNIQUE,
  "created_at" timestamp NOT NULL DEFAULT now()
);
