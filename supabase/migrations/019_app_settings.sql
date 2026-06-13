-- Admin-configurable app settings (API keys, etc.)
CREATE TABLE IF NOT EXISTS app_settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- RLS: only service-role / server-side access
ALTER TABLE app_settings ENABLE ROW LEVEL SECURITY;
