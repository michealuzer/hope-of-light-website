PRAGMA foreign_keys = ON;

ALTER TABLE donations ADD COLUMN payment_provider TEXT NOT NULL DEFAULT 'stripe';
ALTER TABLE donations ADD COLUMN provider_payment_id TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS donations_provider_payment
  ON donations (payment_provider, provider_payment_id)
  WHERE provider_payment_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS paypal_orders (
  order_id TEXT PRIMARY KEY,
  campaign_id TEXT REFERENCES campaigns(id) ON DELETE SET NULL,
  amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
  currency TEXT NOT NULL CHECK (length(currency) = 3),
  public_name TEXT,
  is_anonymous INTEGER NOT NULL DEFAULT 1 CHECK (is_anonymous IN (0, 1)),
  status TEXT NOT NULL CHECK (status IN ('CREATED', 'APPROVED', 'COMPLETED', 'VOIDED', 'FAILED')),
  capture_id TEXT UNIQUE,
  payer_email TEXT,
  payer_name TEXT,
  fee_cents INTEGER,
  net_cents INTEGER,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  completed_at TEXT
);

CREATE INDEX IF NOT EXISTS paypal_orders_campaign_status
  ON paypal_orders (campaign_id, status, created_at DESC);

CREATE TABLE IF NOT EXISTS paypal_events (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  processed_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS payment_provider_settings (
  provider TEXT PRIMARY KEY,
  webhook_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
