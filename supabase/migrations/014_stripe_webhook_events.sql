-- Idempotency table: record every Stripe event we have processed.
-- Inserting a duplicate event_id will fail (PRIMARY KEY), letting the
-- handler safely skip re-processing the same event.

CREATE TABLE IF NOT EXISTS public.stripe_webhook_events (
  event_id    TEXT        PRIMARY KEY,
  event_type  TEXT        NOT NULL,
  processed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
