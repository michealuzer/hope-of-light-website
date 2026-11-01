CREATE TABLE IF NOT EXISTS donation_notification_routes (
  id TEXT PRIMARY KEY,
  source_type TEXT NOT NULL,
  source_id TEXT NOT NULL,
  label TEXT NOT NULL,
  recipient_email TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (source_type, source_id)
);

CREATE TABLE IF NOT EXISTS donation_notification_deliveries (
  donation_id TEXT NOT NULL,
  route_id TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'sending', 'sent', 'failed')),
  attempts INTEGER NOT NULL DEFAULT 0,
  message_id TEXT,
  last_error TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  sent_at TEXT,
  PRIMARY KEY (donation_id, route_id),
  FOREIGN KEY (donation_id) REFERENCES donations(id),
  FOREIGN KEY (route_id) REFERENCES donation_notification_routes(id)
);

CREATE INDEX IF NOT EXISTS donation_notification_deliveries_status_idx
  ON donation_notification_deliveries (status, updated_at);

INSERT INTO donation_notification_routes (
  id, source_type, source_id, label, recipient_email, enabled, created_at, updated_at
)
SELECT
  'medical-treatment-fundraiser-email',
  'website_campaign',
  id,
  title,
  'savelife130@gmail.com',
  1,
  strftime('%Y-%m-%dT%H:%M:%fZ', 'now'),
  strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
FROM campaigns
WHERE slug = 'desperate-call-for-hope'
ON CONFLICT(source_type, source_id) DO UPDATE SET
  label = excluded.label,
  recipient_email = excluded.recipient_email,
  enabled = 1,
  updated_at = excluded.updated_at;
