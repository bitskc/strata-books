-- Commentary trust layer: commentary is only served once a human approves it.
-- Existing commentary defaults to pending_review, so nothing unreviewed keeps
-- surfacing after this migration.
alter table "episodes"
  add column if not exists "commentary_status" varchar(20) not null default 'pending_review',
  add column if not exists "commentary_verification" jsonb,
  add column if not exists "commentary_reviewed_at" timestamp;
