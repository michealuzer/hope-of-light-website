PRAGMA foreign_keys = ON;

INSERT INTO campaigns (
  id, slug, title, summary, description, goal_cents, currency, image_url,
  status, featured, sort_order, created_at, updated_at
) VALUES (
  '739a5c8e-319f-4ce8-98c0-ce356272e6f8',
  'hope-for-horses-in-need',
  'Hope for Horses in Need',
  'Help provide food, medical care, and a safe place for rescued horses.',
  'Every horse deserves a chance to live free from suffering, hunger, and neglect. Our rescued horses are counting on us for food, medical care, and a safe place to call home. We cannot do this alone. Every donation, no matter how small, makes a difference. If you cannot donate, please share our fundraiser to help us reach more compassionate hearts. Together, we can turn suffering into hope and give these beautiful souls a second chance.',
  2500000,
  'usd',
  'https://hopeoflifeinternational.org/images/campaigns/hope-for-horses-in-need.webp',
  'active',
  0,
  1,
  strftime('%Y-%m-%dT%H:%M:%fZ', 'now'),
  strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
)
ON CONFLICT(slug) DO UPDATE SET
  title = excluded.title,
  summary = excluded.summary,
  description = excluded.description,
  goal_cents = excluded.goal_cents,
  currency = excluded.currency,
  image_url = excluded.image_url,
  status = excluded.status,
  featured = excluded.featured,
  sort_order = excluded.sort_order,
  updated_at = excluded.updated_at;

INSERT INTO donation_notification_routes (
  id, source_type, source_id, label, recipient_email, enabled, created_at, updated_at
)
SELECT
  'horses-in-need-fundraiser-email',
  'website_campaign',
  id,
  title,
  'freebosswilson18@gmail.com',
  1,
  strftime('%Y-%m-%dT%H:%M:%fZ', 'now'),
  strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
FROM campaigns
WHERE slug = 'hope-for-horses-in-need'
ON CONFLICT(source_type, source_id) DO UPDATE SET
  label = excluded.label,
  recipient_email = excluded.recipient_email,
  enabled = 1,
  updated_at = excluded.updated_at;
