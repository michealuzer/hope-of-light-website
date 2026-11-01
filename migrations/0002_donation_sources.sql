PRAGMA foreign_keys = ON;

ALTER TABLE donations ADD COLUMN source_type TEXT NOT NULL DEFAULT 'website_general';
ALTER TABLE donations ADD COLUMN source_id TEXT;
ALTER TABLE donations ADD COLUMN source_label TEXT;

UPDATE donations
SET source_type = CASE WHEN campaign_id IS NULL THEN 'website_general' ELSE 'website_campaign' END,
    source_id = COALESCE(campaign_id, 'website-general'),
    source_label = CASE WHEN campaign_id IS NULL THEN 'Website · General donation' ELSE 'Website campaign' END;

CREATE INDEX IF NOT EXISTS donations_source
  ON donations (source_type, source_id, created_at DESC);

CREATE TABLE IF NOT EXISTS fundraising_sources (
  id TEXT PRIMARY KEY,
  source_type TEXT NOT NULL CHECK (source_type IN ('stripe_payment_link')),
  label TEXT NOT NULL,
  url TEXT,
  campaign_id TEXT REFERENCES campaigns(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS fundraising_sources_campaign
  ON fundraising_sources (campaign_id, updated_at DESC);
