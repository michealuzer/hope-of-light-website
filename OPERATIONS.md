# Production operations

This runbook covers the Hope of Light International Foundation website and its
donation backend at `https://hopeoflifeinternational.org`.

## Production resources

- Cloudflare Worker: `hope-of-life-international`
- D1 database: `hope-of-light-donations`
- D1 database ID: `4f303d5e-a73b-4068-bc6b-2e791d0dc35a`
- Public campaign: `desperate-call-for-hope`
- Stripe webhook: `https://hopeoflifeinternational.org/api/stripe/webhook`
- PayPal webhook: `https://hopeoflifeinternational.org/api/paypal/webhook`
- Donation email sender: `donations@hopeoflifeinternational.org`

The Worker requires the secret bindings `ADMIN_API_TOKEN`, `STRIPE_SECRET_KEY`,
`STRIPE_WEBHOOK_SECRET`, `PAYPAL_CLIENT_ID`, and `PAYPAL_CLIENT_SECRET`. Never store their values in this repository, shell history, screenshots, or
support messages. `STRIPE_PUBLISHABLE_KEY` is a public browser-side identifier and is configured as a
plain Cloudflare variable; it cannot authorize charges.

`PAYPAL_ENABLED` is a non-secret activation flag. Keep it `false` while the PayPal account is under review. Set it to `true` only after the live account and REST app are approved, both live credentials are bound, migration `0007` is applied, and an end-to-end checkout has been scheduled for verification.

## Pre-deployment checklist

1. Confirm the working tree contains only the intended changes.
2. Run the automated checks:

   ```sh
   npm test
   npm run build
   ```

3. Confirm no migrations are waiting to be applied:

   ```sh
   npx cf d1 migrations list 4f303d5e-a73b-4068-bc6b-2e791d0dc35a
   ```

4. Confirm the required secret names are bound without reading their values:

   ```sh
   npx cf workers secrets list --worker hope-of-life-international
   ```

5. Review the public copy for unsupported claims about tax exemption,
   deductibility, impact, locations, beneficiaries, or program results.

## Database migrations

Review each SQL migration before applying it. Apply pending migrations before
deploying Worker code that depends on the new schema:

```sh
npx cf d1 migrations apply 4f303d5e-a73b-4068-bc6b-2e791d0dc35a
```

After applying a migration, run `migrations list` again and require an empty
result. Do not rewrite a migration that has already reached production; add a
new numbered migration instead.

## Deployment

Deploy only from a clean, reviewed commit on `main`:

```sh
npm test
npm run build
npm run deploy
```

After deployment, verify:

- `/` and `/fundraiser/desperate-call-for-hope/` return successful HTML.
- `GET /api/campaigns` returns JSON and includes the active campaign.
- `GET /api/campaigns/desperate-call-for-hope` returns the expected campaign.
- An invalid administrator bearer token receives `401`.
- The latest deployment serves 100% of traffic:

  ```sh
  npx cf workers deployments list --worker hope-of-life-international --per-page 5
  ```

## Rollback

List recent deployments and identify the last known-good version ID:

```sh
npx cf workers deployments list --worker hope-of-life-international --per-page 10
```

Move 100% of traffic back to that version, replacing `<VERSION_ID>` with the
verified ID from the list:

```sh
npx cf workers deployments create \
  --worker hope-of-life-international \
  --strategy percentage \
  --versions '[{"version_id":"<VERSION_ID>","percentage":100}]'
```

Do not use `--force` unless the effect of secret changes since that version has
been reviewed. Worker rollback does not reverse D1 migrations. Use Cloudflare
D1 time-travel only for a confirmed database incident and only after preserving
the current state.

## Donation incident checks

If checkout creation fails:

1. Confirm both `STRIPE_SECRET_KEY` and the matching `STRIPE_PUBLISHABLE_KEY` are bound.
2. Confirm Stripe is reachable and the configured key is active.
3. Check Worker observability for `stripe_checkout_failed` or
   `stripe_checkout_url_rejected` events.

If Stripe reports a completed payment but the website does not show it:

1. Inspect the Stripe webhook destination and its most recent delivery.
2. Confirm the destination uses the current `STRIPE_WEBHOOK_SECRET`.
3. Confirm the event is `checkout.session.completed` or
   `checkout.session.async_payment_succeeded`.
4. Check Worker observability for `stripe_webhook_failed` and
   `donation_recorded` events.
5. Query only the minimum D1 fields needed for diagnosis; avoid printing donor
   names or email addresses into terminals, logs, or support messages.

If PayPal checkout creation or capture fails:

1. Confirm `PAYPAL_CLIENT_ID` and `PAYPAL_CLIENT_SECRET` are bound to the Worker and belong to the same live REST app.
2. Confirm migration `0007_paypal_checkout.sql` is applied before serving the PayPal option.
3. Confirm the PayPal app has the canonical webhook `https://hopeoflifeinternational.org/api/paypal/webhook` and that recent deliveries verify successfully.
4. Check Worker observability for `paypal_auth_failed`, `paypal_order_create_failed`, `paypal_capture_failed`, or `paypal_webhook_verification_failed`.
5. Use PayPal's transaction reference and the minimum D1 fields necessary for diagnosis; do not expose donor personal information or API credentials.

If the donation is recorded but its notification is missing:

1. Confirm the sending domain is enabled:

   ```sh
   npx cf email-sending subdomains list --zone hopeoflifeinternational.org
   ```

2. Confirm the account remains below its sending limit:

   ```sh
   npx cf email-sending limits get
   ```

3. Inspect `donation_notification_deliveries` by donation and route ID without
   selecting donor personal information.
4. Check Worker observability for `donation_notification_sent` or
   `donation_notification_failed`.

## Current verification boundary

As of 2026-11-02, the automated tests and production build pass, the public
campaign API is live, all migrations are applied, the required secrets are
bound, and the email-sending domain is enabled. Production D1 contains no
Stripe webhook events, donations, or notification deliveries. A completed
live payment through the current deployment has therefore not been verified
end to end. Do not describe the webhook, database recording, or notification
path as production-proven until a completed payment is visible in all three
stages.
