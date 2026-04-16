-- Enable RLS on tables added after migration 012 that were missed.

-- character_voices: admin-only (server-side service role access)
ALTER TABLE public.character_voices ENABLE ROW LEVEL SECURITY;
CREATE POLICY character_voices_deny ON public.character_voices USING (false);

-- stripe_webhook_events: admin-only (server-side service role access)
ALTER TABLE public.stripe_webhook_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY stripe_webhook_events_deny ON public.stripe_webhook_events USING (false);
