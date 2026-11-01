PRAGMA foreign_keys = ON;

ALTER TABLE donations ADD COLUMN public_name TEXT;
ALTER TABLE donations ADD COLUMN is_anonymous INTEGER NOT NULL DEFAULT 1 CHECK (is_anonymous IN (0, 1));

CREATE INDEX IF NOT EXISTS donations_public_campaign
  ON donations (campaign_id, status, created_at DESC, amount_cents DESC);
