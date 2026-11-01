# Fundraising backend

The website now uses a Cloudflare Worker, a D1 database, and Stripe Checkout to manage multiple fundraising campaigns.

## What is included

- Public active-campaign listing and progress totals
- General donations or donations directed to a campaign
- Private campaign manager at `/admin.html`
- Draft, active, and archived campaign states
- Campaign ordering, featured status, goals, descriptions, and optional images
- Stripe webhook verification and idempotent donation recording
- Recent verified-donation view in the campaign manager
- Donation-source tracking for website campaigns, general website gifts, and individual Stripe Payment Links
- Friendly names and optional campaign mapping for each Stripe Payment Link
- Source-specific donation notification emails with Stripe fee and net-received details

Campaigns are archived instead of deleted so their donation history remains intact.

## Cloudflare resources

- D1 database: `hope-of-light-donations`
- Database ID: `4f303d5e-a73b-4068-bc6b-2e791d0dc35a`
- Migration directory: `migrations/`

Apply future migrations with:

```sh
npx cf d1 migrations apply 4f303d5e-a73b-4068-bc6b-2e791d0dc35a
```

## Required secrets

The deployed Worker needs these secrets:

- `STRIPE_SECRET_KEY`: the Stripe restricted or secret API key already used for Checkout
- `STRIPE_WEBHOOK_SECRET`: the signing secret for the webhook endpoint, beginning with `whsec_`
- `ADMIN_API_TOKEN`: a long, unique token used to unlock `/admin.html`

Keep all three out of source control. Configure them through Cloudflare's secret workflow before deploying.

## Donation notification email

The `Help for Medical Treatment` website fundraiser has its own notification route. Successful payments made through that fundraiser email `savelife130@gmail.com`; general Checkout payments and Stripe Payment Links do not use this route. Future links can be assigned separate rows in `donation_notification_routes` without inheriting the fundraiser recipient.

Notifications are sent from `donations@hopeoflifeinternational.org` through the `EMAIL` binding. The recipient must be verified in Cloudflare, and `hopeoflifeinternational.org` must be onboarded for Email Sending. Each message includes the gross donation, Stripe charges, net amount received, donor information, payment method, transaction identifiers, and timestamp. Delivery state is recorded in `donation_notification_deliveries` so Stripe webhook retries do not intentionally send the same notice twice.

## Stripe webhook

Create a Stripe snapshot webhook destination with this URL:

```text
https://hopeoflifeinternational.org/api/stripe/webhook
```

In Stripe's **Create an event destination** screen:

1. Keep **Snapshot** selected.
2. Turn off **Select all**.
3. Select only `checkout.session.completed` and `checkout.session.async_payment_succeeded`.
4. Use `https://hopeoflifeinternational.org/api/stripe/webhook` as the webhook endpoint.
5. Copy the endpoint signing secret into the Worker secret named `STRIPE_WEBHOOK_SECRET`.

Selecting every Stripe event is unnecessary for this backend.

## Administrator workflow

1. Open `https://hopeoflifeinternational.org/admin.html`.
2. Enter the value configured as `ADMIN_API_TOKEN`.
3. Create a campaign as a draft.
4. Review its title, summary, goal, image, and ordering.
5. Change its status to active when it should appear publicly.

Under **Stripe Payment Links**, select **Find Stripe links**. Each Stripe link can be renamed to a useful source such as “Instagram bio,” “WhatsApp appeal,” or “November dinner.” A link can remain standalone or be credited to one of the website campaigns. Future payments from that link are identified automatically by Stripe's `plink_…` ID.

The token is stored only in the browser tab's session storage and is cleared when **Lock manager** is selected or the tab session ends.

## API summary

Public:

- `GET /api/campaigns`
- `GET /api/campaigns/:slug`
- `POST /api/create-checkout-session`
- `POST /api/stripe/webhook`

Administrator bearer token required:

- `GET|POST /api/admin/campaigns`
- `PATCH|DELETE /api/admin/campaigns/:id`
- `GET /api/admin/donations`
- `GET /api/admin/sources`
- `POST /api/admin/sources/sync`
- `PATCH /api/admin/sources/:paymentLinkId`

`DELETE` archives a campaign; it does not remove the campaign or its donations.
