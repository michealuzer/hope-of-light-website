const MIN_DONATION_CENTS = 500;
const MAX_DONATION_CENTS = 1_000_000;
const MAX_JSON_BYTES = 32_768;
const MAX_WEBHOOK_BYTES = 1_048_576;
const STRIPE_API_VERSION = "2026-10-28.endive";
const STRIPE_EMBEDDED_API_VERSION = "2026-02-25.clover";
const PAYPAL_API_BASE = "https://api-m.paypal.com";
const PAYPAL_WEBHOOK_URL = "https://hopeoflifeinternational.org/api/paypal/webhook";
const DONATION_EMAIL_FROM = "donations@hopeoflifeinternational.org";

type CampaignStatus = "draft" | "active" | "archived";
type CampaignRow = {
  id: string; slug: string; title: string; summary: string; description: string;
  goal_cents: number; currency: string; image_url: string | null; status: CampaignStatus;
  featured: number; sort_order: number; starts_at: string | null; ends_at: string | null;
  created_at: string; updated_at: string; raised_cents: number; donation_count: number;
};
type CampaignInput = {
  title?: unknown; slug?: unknown; summary?: unknown; description?: unknown; goalCents?: unknown;
  currency?: unknown; imageUrl?: unknown; status?: unknown; featured?: unknown; sortOrder?: unknown;
  startsAt?: unknown; endsAt?: unknown;
};
type SourceInput = { label?: unknown; campaignId?: unknown };
type DonationRequest = {
  amount?: unknown; campaignSlug?: unknown; returnPath?: unknown;
  publicName?: unknown; showName?: unknown;
};
type StripeCheckoutSession = {
  id?: string; url?: string; client_secret?: string; status?: string; payment_status?: string;
  customer_details?: { email?: string | null } | null;
  metadata?: { source?: string; campaign_id?: string; campaign_slug?: string };
  error?: { message?: string; type?: string };
};
type StripePaymentLinkList = {
  data?: Array<{
    id?: string; url?: string; active?: boolean;
    metadata?: { source_label?: string; campaign_name?: string };
    line_items?: { data?: Array<{ description?: string }> };
  }>;
  has_more?: boolean;
  error?: { message?: string };
};
type StripeEvent = {
  id?: string; type?: string;
  data?: { object?: {
    id?: string; amount_total?: number; currency?: string; payment_status?: string;
    payment_intent?: string | { id?: string } | null; livemode?: boolean;
    customer_details?: { email?: string | null; name?: string | null } | null;
    payment_link?: string | { id?: string } | null;
    metadata?: { campaign_id?: string; campaign_slug?: string; source?: string; public_name?: string; show_name?: string };
  } };
};
type DonationNotificationRoute = {
  id: string; label: string; recipient_email: string;
};
type PayPalMoney = { currency_code?: string; value?: string };
type PayPalCapture = {
  id?: string; status?: string; amount?: PayPalMoney;
  seller_receivable_breakdown?: {
    gross_amount?: PayPalMoney; paypal_fee?: PayPalMoney; net_amount?: PayPalMoney;
  };
  supplementary_data?: { related_ids?: { order_id?: string; capture_id?: string } };
};
type PayPalOrder = {
  id?: string; status?: string;
  payer?: { email_address?: string; name?: { given_name?: string; surname?: string } };
  purchase_units?: Array<{
    reference_id?: string; custom_id?: string; amount?: PayPalMoney;
    payments?: { captures?: PayPalCapture[] };
  }>;
  links?: Array<{ href?: string; rel?: string; method?: string }>;
  name?: string; message?: string; details?: Array<{ issue?: string; description?: string }>;
};
type PayPalEvent = {
  id?: string; event_type?: string;
  resource?: PayPalOrder & PayPalCapture;
};
type PayPalOrderRow = {
  order_id: string; campaign_id: string | null; amount_cents: number; currency: string;
  public_name: string | null; is_anonymous: number; status: string;
};
type StripeBalanceTransaction = {
  id?: string; amount?: number; fee?: number; net?: number; currency?: string; status?: string;
  fee_details?: Array<{ amount?: number; currency?: string; description?: string; type?: string }>;
};
type StripePaymentIntent = {
  id?: string;
  latest_charge?: string | {
    id?: string;
    balance_transaction?: string | StripeBalanceTransaction | null;
    payment_method_details?: { type?: string; card?: { brand?: string; last4?: string } } | null;
  } | null;
  error?: { message?: string; type?: string };
};

function json(body: unknown, status = 200, extraHeaders: HeadersInit = {}): Response {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store", ...extraHeaders } });
}

function methodNotAllowed(...methods: string[]): Response {
  return json({ error: "Method not allowed." }, 405, { Allow: methods.join(", ") });
}

function paymentOptions(env: Env): Response {
  return json({ paypal: env.PAYPAL_ENABLED === "true" && Boolean(env.PAYPAL_CLIENT_ID && env.PAYPAL_CLIENT_SECRET) });
}

function validAmount(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value)
    && value >= MIN_DONATION_CENTS && value <= MAX_DONATION_CENTS;
}

function validRecordedAmount(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

function cleanString(value: unknown, maxLength: number, required = false): string | null {
  if (value === null || value === undefined || value === "") return required ? null : "";
  if (typeof value !== "string") return null;
  const result = value.trim();
  return (!result && required) || result.length > maxLength ? null : result;
}

function cleanNullableString(value: unknown, maxLength: number): string | null | undefined {
  if (value === null || value === "") return null;
  if (value === undefined || typeof value !== "string") return undefined;
  const result = value.trim();
  return result.length <= maxLength ? result : undefined;
}

function validUrl(value: string | null): boolean {
  if (value === null || value === "") return true;
  try { return new URL(value).protocol === "https:"; } catch { return false; }
}

function validDate(value: string | null): boolean {
  return value === null || /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?(?:\.\d{3})?Z$/.test(value);
}

function slugify(value: string): string {
  return value.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80);
}

async function readJson<T>(request: Request): Promise<T | null> {
  const declaredLength = Number(request.headers.get("Content-Length") ?? 0);
  if (declaredLength > MAX_JSON_BYTES) return null;
  try {
    const text = await request.text();
    if (!text || new TextEncoder().encode(text).byteLength > MAX_JSON_BYTES) return null;
    return JSON.parse(text) as T;
  } catch { return null; }
}

function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get("Origin");
  return !origin || origin === new URL(request.url).origin;
}

async function secureEqual(left: string, right: string): Promise<boolean> {
  const encoder = new TextEncoder();
  const [leftHash, rightHash] = await Promise.all([
    crypto.subtle.digest("SHA-256", encoder.encode(left)),
    crypto.subtle.digest("SHA-256", encoder.encode(right)),
  ]);
  const leftBytes = new Uint8Array(leftHash);
  const rightBytes = new Uint8Array(rightHash);
  let mismatch = 0;
  for (let index = 0; index < leftBytes.length; index += 1) mismatch |= leftBytes[index] ^ rightBytes[index];
  return mismatch === 0;
}

async function requireAdmin(request: Request, env: Env): Promise<Response | null> {
  if (!env.ADMIN_API_TOKEN) {
    console.error(JSON.stringify({ event: "admin_token_missing" }));
    return json({ error: "Campaign management is not configured." }, 503);
  }
  const authorization = request.headers.get("Authorization") ?? "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!token || !(await secureEqual(token, env.ADMIN_API_TOKEN))) {
    return json({ error: "A valid administrator token is required." }, 401, { "WWW-Authenticate": "Bearer" });
  }
  return null;
}

function publicCampaign(row: CampaignRow) {
  return {
    id: row.id, slug: row.slug, title: row.title, summary: row.summary, description: row.description,
    goalCents: row.goal_cents, raisedCents: row.raised_cents, donationCount: row.donation_count,
    currency: row.currency, imageUrl: row.image_url, status: row.status, featured: Boolean(row.featured),
    sortOrder: row.sort_order, startsAt: row.starts_at, endsAt: row.ends_at,
    createdAt: row.created_at, updatedAt: row.updated_at,
  };
}

const CAMPAIGN_SELECT = `
  SELECT c.*,
    COALESCE(SUM(CASE WHEN d.status = 'paid' THEN d.amount_cents ELSE 0 END), 0) AS raised_cents,
    COUNT(CASE WHEN d.status = 'paid' THEN 1 END) AS donation_count
  FROM campaigns c LEFT JOIN donations d ON d.campaign_id = c.id`;

async function listPublicCampaigns(env: Env): Promise<Response> {
  const now = new Date().toISOString();
  const result = await env.DB.prepare(`${CAMPAIGN_SELECT}
    WHERE c.status = 'active' AND (c.starts_at IS NULL OR c.starts_at <= ?1)
      AND (c.ends_at IS NULL OR c.ends_at >= ?1)
    GROUP BY c.id ORDER BY c.featured DESC, c.sort_order ASC, c.created_at DESC`).bind(now).all<CampaignRow>();
  return json({ campaigns: result.results.map(publicCampaign) }, 200, {
    "Cache-Control": "public, max-age=60, stale-while-revalidate=300",
  });
}

async function getPublicCampaign(slug: string, env: Env): Promise<Response> {
  const now = new Date().toISOString();
  const campaign = await env.DB.prepare(`${CAMPAIGN_SELECT}
    WHERE c.slug = ?1 AND c.status = 'active' AND (c.starts_at IS NULL OR c.starts_at <= ?2)
      AND (c.ends_at IS NULL OR c.ends_at >= ?2) GROUP BY c.id`).bind(slug, now).first<CampaignRow>();
  return campaign ? json({ campaign: publicCampaign(campaign) }) : json({ error: "Campaign not found." }, 404);
}

async function listPublicDonations(slug: string, request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const sort = url.searchParams.get("sort") === "top" ? "top" : "recent";
  const requestedLimit = Number(url.searchParams.get("limit") ?? 20);
  const limit = Number.isSafeInteger(requestedLimit) ? Math.min(50, Math.max(1, requestedLimit)) : 20;
  const order = sort === "top" ? "d.amount_cents DESC, d.created_at DESC" : "d.created_at DESC";
  const result = await env.DB.prepare(`SELECT
      CASE WHEN d.is_anonymous = 0 AND d.public_name IS NOT NULL AND d.public_name != ''
        THEN d.public_name ELSE 'Anonymous' END AS name,
      d.amount_cents, d.currency, d.created_at
    FROM donations d JOIN campaigns c ON c.id = d.campaign_id
    WHERE c.slug = ?1 AND c.status = 'active' AND d.status = 'paid'
    ORDER BY ${order} LIMIT ?2`).bind(slug, limit).all<{
      name: string; amount_cents: number; currency: string; created_at: string;
    }>();
  return json({ donations: result.results.map((donation) => ({
    name: donation.name, amountCents: donation.amount_cents,
    currency: donation.currency, createdAt: donation.created_at,
  })) }, 200, { "Cache-Control": "public, max-age=30, stale-while-revalidate=120" });
}

async function listAdminCampaigns(env: Env): Promise<Response> {
  const result = await env.DB.prepare(`${CAMPAIGN_SELECT}
    GROUP BY c.id ORDER BY c.status = 'active' DESC, c.sort_order ASC, c.created_at DESC`).all<CampaignRow>();
  return json({ campaigns: result.results.map(publicCampaign) });
}

function parseCampaignInput(input: CampaignInput, partial = false) {
  const title = cleanString(input.title, 120, !partial);
  if ((!partial && !title) || (input.title !== undefined && title === null)) return { error: "Enter a campaign title." };
  const requestedSlug = cleanString(input.slug, 80);
  if (input.slug !== undefined && requestedSlug === null) return { error: "Enter a valid campaign slug." };
  const slug = requestedSlug ? slugify(requestedSlug) : title ? slugify(title) : undefined;
  if ((!partial && !slug) || (input.slug !== undefined && !slug)) return { error: "Enter a valid campaign slug." };
  const summary = cleanString(input.summary, 280, !partial);
  if ((!partial && summary === null) || (input.summary !== undefined && summary === null)) return { error: "Summary must be 280 characters or fewer." };
  const description = cleanString(input.description, 5_000);
  if (input.description !== undefined && description === null) return { error: "Description is too long." };
  if (input.goalCents !== undefined && (!Number.isSafeInteger(input.goalCents) || Number(input.goalCents) < 0 || Number(input.goalCents) > 100_000_000_000)) {
    return { error: "Goal must be a non-negative whole amount in cents." };
  }
  const currency = input.currency === undefined ? undefined : cleanString(input.currency, 3)?.toLowerCase();
  if (input.currency !== undefined && !/^[a-z]{3}$/.test(currency ?? "")) return { error: "Currency must be a three-letter code." };
  if (currency !== undefined && currency !== "usd") return { error: "Only USD campaigns are supported right now." };
  if (input.status !== undefined && !["draft", "active", "archived"].includes(String(input.status))) return { error: "Choose draft, active, or archived status." };
  if (input.featured !== undefined && typeof input.featured !== "boolean") return { error: "Featured must be true or false." };
  if (input.sortOrder !== undefined && (!Number.isSafeInteger(input.sortOrder) || Math.abs(Number(input.sortOrder)) > 1_000_000)) return { error: "Sort order must be a whole number." };
  const imageUrl = cleanNullableString(input.imageUrl, 1_000);
  if (input.imageUrl !== undefined && (imageUrl === undefined || !validUrl(imageUrl))) return { error: "Image URL must be a secure HTTPS address." };
  const startsAt = cleanNullableString(input.startsAt, 30);
  const endsAt = cleanNullableString(input.endsAt, 30);
  if (input.startsAt !== undefined && (startsAt === undefined || !validDate(startsAt))) return { error: "Start time must be an ISO UTC date." };
  if (input.endsAt !== undefined && (endsAt === undefined || !validDate(endsAt))) return { error: "End time must be an ISO UTC date." };
  if (startsAt && endsAt && startsAt >= endsAt) return { error: "End time must be after start time." };
  return { value: {
    title: title ?? undefined, slug, summary: summary ?? undefined, description: description ?? undefined,
    goalCents: input.goalCents as number | undefined, currency, imageUrl,
    status: input.status as CampaignStatus | undefined, featured: input.featured as boolean | undefined,
    sortOrder: input.sortOrder as number | undefined, startsAt, endsAt,
  } };
}

async function createCampaign(request: Request, env: Env): Promise<Response> {
  const body = await readJson<CampaignInput>(request);
  if (!body) return json({ error: "Enter valid campaign details." }, 400);
  const parsed = parseCampaignInput(body);
  if ("error" in parsed) return json({ error: parsed.error }, 400);
  const value = parsed.value;
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  try {
    await env.DB.prepare(`INSERT INTO campaigns (
      id, slug, title, summary, description, goal_cents, currency, image_url,
      status, featured, sort_order, starts_at, ends_at, created_at, updated_at
    ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?14)`)
      .bind(id, value.slug!, value.title!, value.summary!, value.description ?? "", value.goalCents ?? 0,
        value.currency ?? "usd", value.imageUrl ?? null, value.status ?? "draft", value.featured ? 1 : 0,
        value.sortOrder ?? 0, value.startsAt ?? null, value.endsAt ?? null, now).run();
  } catch (error) {
    if (String(error).toLowerCase().includes("unique")) return json({ error: "That campaign slug is already in use." }, 409);
    throw error;
  }
  const campaign = await env.DB.prepare(`${CAMPAIGN_SELECT} WHERE c.id = ?1 GROUP BY c.id`).bind(id).first<CampaignRow>();
  return json({ campaign: publicCampaign(campaign!) }, 201);
}

async function updateCampaign(id: string, request: Request, env: Env): Promise<Response> {
  const body = await readJson<CampaignInput>(request);
  if (!body) return json({ error: "Enter valid campaign details." }, 400);
  const parsed = parseCampaignInput(body, true);
  if ("error" in parsed) return json({ error: parsed.error }, 400);
  const value = parsed.value;
  const fields: string[] = [];
  const values: Array<string | number | null> = [];
  const add = (column: string, fieldValue: string | number | null | undefined) => {
    if (fieldValue === undefined) return;
    values.push(fieldValue); fields.push(`${column} = ?${values.length}`);
  };
  add("title", value.title); add("slug", value.slug); add("summary", value.summary);
  add("description", value.description); add("goal_cents", value.goalCents); add("currency", value.currency);
  add("image_url", value.imageUrl); add("status", value.status);
  add("featured", value.featured === undefined ? undefined : value.featured ? 1 : 0);
  add("sort_order", value.sortOrder); add("starts_at", value.startsAt); add("ends_at", value.endsAt);
  if (!fields.length) return json({ error: "No campaign changes were supplied." }, 400);
  values.push(new Date().toISOString()); fields.push(`updated_at = ?${values.length}`); values.push(id);
  try {
    const result = await env.DB.prepare(`UPDATE campaigns SET ${fields.join(", ")} WHERE id = ?${values.length}`).bind(...values).run();
    if (!result.meta.changes) return json({ error: "Campaign not found." }, 404);
  } catch (error) {
    if (String(error).toLowerCase().includes("unique")) return json({ error: "That campaign slug is already in use." }, 409);
    throw error;
  }
  const campaign = await env.DB.prepare(`${CAMPAIGN_SELECT} WHERE c.id = ?1 GROUP BY c.id`).bind(id).first<CampaignRow>();
  return json({ campaign: publicCampaign(campaign!) });
}

async function archiveCampaign(id: string, env: Env): Promise<Response> {
  const result = await env.DB.prepare("UPDATE campaigns SET status = 'archived', updated_at = ?1 WHERE id = ?2")
    .bind(new Date().toISOString(), id).run();
  return result.meta.changes ? json({ archived: true }) : json({ error: "Campaign not found." }, 404);
}

async function listDonations(env: Env): Promise<Response> {
  const result = await env.DB.prepare(`SELECT d.id, d.amount_cents, d.currency, d.status,
    d.donor_email, d.donor_name, d.created_at, d.source_type, d.source_id,
    c.title AS campaign_title, c.slug AS campaign_slug,
    CASE
      WHEN d.source_type = 'stripe_payment_link' THEN COALESCE(fs.label, d.source_label, 'Stripe Payment Link')
      WHEN d.source_type = 'website_campaign' THEN 'Website · ' || COALESCE(c.title, 'Campaign')
      WHEN d.source_type = 'website_general' THEN 'Website · General donation'
      ELSE COALESCE(d.source_label, 'Stripe Checkout')
    END AS source_display
    FROM donations d
    LEFT JOIN campaigns c ON c.id = d.campaign_id
    LEFT JOIN fundraising_sources fs ON fs.id = d.source_id
    ORDER BY d.created_at DESC LIMIT 100`).all();
  return json({ donations: result.results });
}

async function listFundraisingSources(env: Env): Promise<Response> {
  const result = await env.DB.prepare(`SELECT fs.id, fs.source_type, fs.label, fs.url, fs.campaign_id,
    c.title AS campaign_title,
    COALESCE(SUM(CASE WHEN d.status = 'paid' THEN d.amount_cents ELSE 0 END), 0) AS raised_cents,
    COUNT(CASE WHEN d.status = 'paid' THEN 1 END) AS donation_count,
    COALESCE(MAX(d.currency), 'usd') AS currency,
    fs.created_at, fs.updated_at
    FROM fundraising_sources fs
    LEFT JOIN donations d ON d.source_type = fs.source_type AND d.source_id = fs.id
    LEFT JOIN campaigns c ON c.id = fs.campaign_id
    GROUP BY fs.id
    ORDER BY raised_cents DESC, fs.created_at DESC`).all();
  return json({ sources: result.results });
}

async function syncStripePaymentLinks(env: Env): Promise<Response> {
  if (!env.STRIPE_SECRET_KEY) return json({ error: "Stripe access is not configured." }, 503);
  const response = await fetch("https://api.stripe.com/v1/payment_links?limit=100&expand%5B%5D=data.line_items", {
    headers: {
      Authorization: `Basic ${btoa(`${env.STRIPE_SECRET_KEY}:`)}`,
      "Stripe-Version": STRIPE_API_VERSION,
    },
  });
  let result: StripePaymentLinkList;
  try { result = await response.json<StripePaymentLinkList>(); }
  catch { return json({ error: "Stripe returned an invalid Payment Link response." }, 502); }
  if (!response.ok || !result.data) {
    console.error(JSON.stringify({ event: "stripe_payment_links_error", status: response.status,
      message: result.error?.message }));
    return json({ error: "Stripe Payment Links could not be loaded. Check the Stripe key permissions." }, 502);
  }
  const now = new Date().toISOString();
  const links = result.data.filter((link) => link.id?.startsWith("plink_"));
  if (links.length) {
    await env.DB.batch(links.map((link) => {
      const label = cleanString(
        link.metadata?.source_label ?? link.metadata?.campaign_name ?? link.line_items?.data?.[0]?.description,
        120,
      )
        || `Stripe link · ${link.id!.slice(-8)}`;
      return env.DB.prepare(`INSERT INTO fundraising_sources (
        id, source_type, label, url, campaign_id, created_at, updated_at
      ) VALUES (?1, 'stripe_payment_link', ?2, ?3, NULL, ?4, ?4)
      ON CONFLICT(id) DO UPDATE SET url = excluded.url, updated_at = excluded.updated_at`)
        .bind(link.id!, label, link.url ?? null, now);
    }));
  }
  return json({ synced: links.length, hasMore: Boolean(result.has_more) });
}

async function updateFundraisingSource(id: string, request: Request, env: Env): Promise<Response> {
  const body = await readJson<SourceInput>(request);
  if (!body) return json({ error: "Enter valid source details." }, 400);
  const label = cleanString(body.label, 120, true);
  if (!label) return json({ error: "Enter a name for this Stripe link." }, 400);
  const campaignId = body.campaignId === null || body.campaignId === "" ? null : body.campaignId;
  if (campaignId !== null && (typeof campaignId !== "string" || !/^[0-9a-f-]{36}$/i.test(campaignId))) {
    return json({ error: "Choose a valid campaign." }, 400);
  }
  if (campaignId) {
    const campaign = await env.DB.prepare("SELECT id FROM campaigns WHERE id = ?1").bind(campaignId).first();
    if (!campaign) return json({ error: "Campaign not found." }, 404);
  }
  const source = await env.DB.prepare("SELECT id FROM fundraising_sources WHERE id = ?1").bind(id).first();
  if (!source) return json({ error: "Stripe Payment Link not found." }, 404);
  const now = new Date().toISOString();
  await env.DB.batch([
    env.DB.prepare("UPDATE fundraising_sources SET label = ?1, campaign_id = ?2, updated_at = ?3 WHERE id = ?4")
      .bind(label, campaignId, now, id),
    env.DB.prepare(`UPDATE donations SET source_label = ?1, campaign_id = ?2, updated_at = ?3
      WHERE source_type = 'stripe_payment_link' AND source_id = ?4`).bind(label, campaignId, now, id),
  ]);
  return json({ source: { id, label, campaignId } });
}

async function createCheckoutSession(request: Request, env: Env, embedded = false): Promise<Response> {
  if (!isSameOrigin(request)) return json({ error: "This request must come from the Hope of Light website." }, 403);
  const body = await readJson<DonationRequest>(request);
  if (!body || !validAmount(body.amount)) return json({ error: "Donation amount must be between $5 and $10,000 USD." }, 400);
  if (body.campaignSlug !== undefined && typeof body.campaignSlug !== "string") return json({ error: "Choose a valid campaign." }, 400);
  if (body.showName !== undefined && typeof body.showName !== "boolean") return json({ error: "Choose whether to display your name." }, 400);
  const requestedPublicName = cleanString(body.publicName, 60);
  if (body.publicName !== undefined && requestedPublicName === null) return json({ error: "Display name must be 60 characters or fewer." }, 400);
  if (body.showName === true && !requestedPublicName) return json({ error: "Enter the name you want displayed publicly." }, 400);
  let campaign: Pick<CampaignRow, "id" | "slug" | "title" | "currency"> | null = null;
  if (body.campaignSlug) {
    const now = new Date().toISOString();
    campaign = await env.DB.prepare(`SELECT id, slug, title, currency FROM campaigns
      WHERE slug = ?1 AND status = 'active' AND (starts_at IS NULL OR starts_at <= ?2)
      AND (ends_at IS NULL OR ends_at >= ?2)`).bind(body.campaignSlug, now).first();
    if (!campaign) return json({ error: "That campaign is not currently accepting donations." }, 404);
  }
  if (!env.STRIPE_SECRET_KEY) {
    console.error(JSON.stringify({ event: "stripe_config_missing" }));
    return json({ error: "Donations are temporarily unavailable. Please try again later." }, 503);
  }
  if (embedded && !env.STRIPE_PUBLISHABLE_KEY) {
    console.error(JSON.stringify({ event: "stripe_publishable_key_missing" }));
    return json({ error: "Embedded donations are temporarily unavailable. Please try again later." }, 503);
  }
  const requestUrl = new URL(request.url);
  const returnQuery = campaign ? `&campaign=${encodeURIComponent(campaign.slug)}` : "";
  const fundraiserPath = campaign ? `/fundraiser/${campaign.slug}/` : null;
  const campaignDonatePath = campaign ? `/fundraiser/${campaign.slug}/donate/` : null;
  const returnPath = fundraiserPath && [fundraiserPath, campaignDonatePath].includes(String(body.returnPath))
    ? String(body.returnPath) : "/donate/";
  const stripeBody = new URLSearchParams({
    mode: "payment", submit_type: "donate",
    "line_items[0][price_data][currency]": campaign?.currency ?? "usd",
    "line_items[0][price_data][unit_amount]": String(body.amount),
    "line_items[0][price_data][product_data][name]": campaign ? `Donation: ${campaign.title}` : "Donation to Hope of Light International Foundation",
    "line_items[0][quantity]": "1", "metadata[source]": "website",
    "payment_intent_data[metadata][source]": "website",
  });
  if (embedded) {
    stripeBody.set("ui_mode", "embedded");
    stripeBody.set("return_url", `${requestUrl.origin}${returnPath}?donation=return&session_id={CHECKOUT_SESSION_ID}${returnQuery}#donation-form`);
  } else {
    stripeBody.set("success_url", `${requestUrl.origin}${returnPath}?donation=success${returnQuery}#donation-form`);
    stripeBody.set("cancel_url", `${requestUrl.origin}${returnPath}?donation=cancelled${returnQuery}#donation-form`);
  }
  if (campaign) {
    stripeBody.set("client_reference_id", campaign.id);
    stripeBody.set("metadata[campaign_id]", campaign.id);
    stripeBody.set("metadata[campaign_slug]", campaign.slug);
    stripeBody.set("payment_intent_data[metadata][campaign_id]", campaign.id);
    stripeBody.set("metadata[show_name]", body.showName === true ? "true" : "false");
    stripeBody.set("metadata[public_name]", body.showName === true ? requestedPublicName! : "");
    stripeBody.set("payment_intent_data[metadata][show_name]", body.showName === true ? "true" : "false");
    stripeBody.set("payment_intent_data[metadata][public_name]", body.showName === true ? requestedPublicName! : "");
  }
  let stripeResponse: Response;
  try {
    stripeResponse = await fetch("https://api.stripe.com/v1/checkout/sessions", {
      method: "POST",
      headers: { Authorization: `Basic ${btoa(`${env.STRIPE_SECRET_KEY}:`)}`, "Content-Type": "application/x-www-form-urlencoded",
        "Idempotency-Key": crypto.randomUUID(),
        "Stripe-Version": embedded ? STRIPE_EMBEDDED_API_VERSION : STRIPE_API_VERSION },
      body: stripeBody,
    });
  } catch (error) {
    console.error(JSON.stringify({ event: "stripe_network_error", message: error instanceof Error ? error.message : String(error) }));
    return json({ error: "Stripe could not be reached. Please try again." }, 502);
  }
  const stripeRequestId = stripeResponse.headers.get("Request-Id");
  let session: StripeCheckoutSession;
  try { session = await stripeResponse.json<StripeCheckoutSession>(); }
  catch {
    console.error(JSON.stringify({ event: "stripe_invalid_response", status: stripeResponse.status, requestId: stripeRequestId }));
    return json({ error: "Stripe returned an invalid response. Please try again." }, 502);
  }
  const validSession = embedded ? Boolean(session.client_secret) : Boolean(session.url);
  if (!stripeResponse.ok || !validSession) {
    console.error(JSON.stringify({ event: "stripe_checkout_error", status: stripeResponse.status, requestId: stripeRequestId,
      type: session.error?.type, message: session.error?.message }));
    return json({ error: "Stripe could not start checkout. Please try again." }, 502);
  }
  if (embedded) {
    return json({ clientSecret: session.client_secret, publishableKey: env.STRIPE_PUBLISHABLE_KEY });
  }
  try {
    const checkoutUrl = new URL(session.url);
    if (checkoutUrl.protocol !== "https:" || checkoutUrl.hostname !== "checkout.stripe.com") throw new Error("Rejected host");
    return json({ url: checkoutUrl.toString() });
  } catch {
    console.error(JSON.stringify({ event: "stripe_checkout_url_rejected" }));
    return json({ error: "Stripe returned an invalid checkout address." }, 502);
  }
}

async function getCheckoutSessionStatus(request: Request, env: Env): Promise<Response> {
  if (!isSameOrigin(request)) return json({ error: "This request must come from the Hope of Light website." }, 403);
  if (!env.STRIPE_SECRET_KEY) return json({ error: "Payment confirmation is temporarily unavailable." }, 503);
  const sessionId = new URL(request.url).searchParams.get("session_id") ?? "";
  if (!/^cs_(?:test|live)_[A-Za-z0-9]+$/.test(sessionId)) return json({ error: "Enter a valid Checkout Session." }, 400);
  const response = await fetch(`https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessionId)}`, {
    headers: {
      Authorization: `Basic ${btoa(`${env.STRIPE_SECRET_KEY}:`)}`,
      "Stripe-Version": STRIPE_API_VERSION,
    },
  });
  let session: StripeCheckoutSession;
  try { session = await response.json<StripeCheckoutSession>(); }
  catch { return json({ error: "Stripe returned an invalid confirmation response." }, 502); }
  if (!response.ok || session.metadata?.source !== "website") {
    console.error(JSON.stringify({ event: "stripe_session_status_failed", status: response.status,
      requestId: response.headers.get("Request-Id"), type: session.error?.type }));
    return json({ error: "This donation could not be confirmed." }, response.ok ? 404 : 502);
  }
  return json({
    status: session.status,
    paymentStatus: session.payment_status,
    customerEmail: session.customer_details?.email ?? null,
  });
}

function centsFromPayPalMoney(money: PayPalMoney | undefined): number | null {
  if (!money?.value || !/^\d+(?:\.\d{1,2})?$/.test(money.value)) return null;
  const [whole, fraction = ""] = money.value.split(".");
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return Number.isSafeInteger(cents) ? cents : null;
}

async function getPayPalAccessToken(env: Env): Promise<string> {
  if (!env.PAYPAL_CLIENT_ID || !env.PAYPAL_CLIENT_SECRET) throw new Error("PayPal API credentials are unavailable.");
  const response = await fetch(`${PAYPAL_API_BASE}/v1/oauth2/token`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${btoa(`${env.PAYPAL_CLIENT_ID}:${env.PAYPAL_CLIENT_SECRET}`)}`,
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json",
    },
    body: "grant_type=client_credentials",
  });
  const result = await response.json<{ access_token?: string; error?: string; error_description?: string }>();
  if (!response.ok || !result.access_token) {
    console.error(JSON.stringify({ event: "paypal_auth_failed", status: response.status,
      error: result.error, description: result.error_description }));
    throw new Error("PayPal authentication failed.");
  }
  return result.access_token;
}

async function ensurePayPalWebhook(env: Env, accessToken: string): Promise<string> {
  const configured = await env.DB.prepare(
    "SELECT webhook_id FROM payment_provider_settings WHERE provider = 'paypal'",
  ).first<{ webhook_id: string | null }>();
  if (configured?.webhook_id) return configured.webhook_id;

  const listResponse = await fetch(`${PAYPAL_API_BASE}/v1/notifications/webhooks`, {
    headers: { Authorization: `Bearer ${accessToken}`, Accept: "application/json" },
  });
  const list = await listResponse.json<{ webhooks?: Array<{ id?: string; url?: string }> }>();
  let webhookId = listResponse.ok
    ? list.webhooks?.find((webhook) => webhook.url === PAYPAL_WEBHOOK_URL)?.id
    : undefined;
  if (!webhookId) {
    const createResponse = await fetch(`${PAYPAL_API_BASE}/v1/notifications/webhooks`, {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        url: PAYPAL_WEBHOOK_URL,
        event_types: [
          "CHECKOUT.ORDER.APPROVED",
          "CHECKOUT.PAYMENT-APPROVAL.REVERSED",
          "PAYMENT.CAPTURE.PENDING",
          "PAYMENT.CAPTURE.COMPLETED",
          "PAYMENT.CAPTURE.DENIED",
          "PAYMENT.CAPTURE.REFUNDED",
          "PAYMENT.CAPTURE.REVERSED",
        ].map((name) => ({ name })),
      }),
    });
    const created = await createResponse.json<{ id?: string; name?: string; message?: string }>();
    if (!createResponse.ok || !created.id) {
      console.error(JSON.stringify({ event: "paypal_webhook_setup_failed", status: createResponse.status,
        name: created.name, message: created.message }));
      throw new Error("PayPal webhook setup failed.");
    }
    webhookId = created.id;
  }
  const now = new Date().toISOString();
  await env.DB.prepare(`INSERT INTO payment_provider_settings (provider, webhook_id, created_at, updated_at)
    VALUES ('paypal', ?1, ?2, ?2)
    ON CONFLICT(provider) DO UPDATE SET webhook_id = excluded.webhook_id, updated_at = excluded.updated_at`)
    .bind(webhookId, now).run();
  return webhookId;
}

async function createPayPalOrder(request: Request, env: Env): Promise<Response> {
  if (!isSameOrigin(request)) return json({ error: "This request must come from the Hope of Light website." }, 403);
  if (env.PAYPAL_ENABLED !== "true") return json({ error: "PayPal is not available yet. Please choose card payment." }, 503);
  const body = await readJson<DonationRequest>(request);
  if (!body || !validAmount(body.amount)) return json({ error: "Donation amount must be between $5 and $10,000 USD." }, 400);
  if (body.campaignSlug !== undefined && typeof body.campaignSlug !== "string") return json({ error: "Choose a valid campaign." }, 400);
  if (body.showName !== undefined && typeof body.showName !== "boolean") return json({ error: "Choose whether to display your name." }, 400);
  const requestedPublicName = cleanString(body.publicName, 60);
  if (body.publicName !== undefined && requestedPublicName === null) return json({ error: "Display name must be 60 characters or fewer." }, 400);
  if (body.showName === true && !requestedPublicName) return json({ error: "Enter the name you want displayed publicly." }, 400);

  let campaign: Pick<CampaignRow, "id" | "slug" | "title" | "currency"> | null = null;
  if (body.campaignSlug) {
    const now = new Date().toISOString();
    campaign = await env.DB.prepare(`SELECT id, slug, title, currency FROM campaigns
      WHERE slug = ?1 AND status = 'active' AND (starts_at IS NULL OR starts_at <= ?2)
      AND (ends_at IS NULL OR ends_at >= ?2)`).bind(body.campaignSlug, now).first();
    if (!campaign) return json({ error: "That campaign is not currently accepting donations." }, 404);
  }

  const requestUrl = new URL(request.url);
  const fundraiserPath = campaign ? `/fundraiser/${campaign.slug}/` : null;
  const campaignDonatePath = campaign ? `/fundraiser/${campaign.slug}/donate/` : null;
  const returnPath = fundraiserPath && [fundraiserPath, campaignDonatePath].includes(String(body.returnPath))
    ? String(body.returnPath) : "/donate/";
  let accessToken: string;
  try {
    accessToken = await getPayPalAccessToken(env);
    await ensurePayPalWebhook(env, accessToken);
  } catch (error) {
    console.error(JSON.stringify({ event: "paypal_setup_error", message: error instanceof Error ? error.message : String(error) }));
    return json({ error: "PayPal is temporarily unavailable. Please choose card payment or try again later." }, 503);
  }

  const currency = (campaign?.currency ?? "usd").toUpperCase();
  const value = (body.amount / 100).toFixed(2);
  const createResponse = await fetch(`${PAYPAL_API_BASE}/v2/checkout/orders`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
      Accept: "application/json",
      Prefer: "return=representation",
      "PayPal-Request-Id": crypto.randomUUID(),
    },
    body: JSON.stringify({
      intent: "CAPTURE",
      purchase_units: [{
        reference_id: campaign?.id ?? "website-general",
        custom_id: campaign?.id ?? "website-general",
        description: campaign ? `Donation: ${campaign.title}`.slice(0, 127) : "Donation to Hope of Light International Foundation",
        amount: { currency_code: currency, value },
      }],
      payment_source: { paypal: { experience_context: {
        brand_name: "Hope of Light International Foundation",
        shipping_preference: "NO_SHIPPING",
        user_action: "PAY_NOW",
        return_url: `${requestUrl.origin}${returnPath}?paypal=approved`,
        cancel_url: `${requestUrl.origin}${returnPath}?paypal=cancelled`,
      } } },
    }),
  });
  const order = await createResponse.json<PayPalOrder>();
  const approvalUrl = order.links?.find((link) => ["payer-action", "approve"].includes(link.rel ?? ""))?.href;
  if (!createResponse.ok || !order.id || !approvalUrl) {
    console.error(JSON.stringify({ event: "paypal_order_create_failed", status: createResponse.status,
      name: order.name, message: order.message, issue: order.details?.[0]?.issue }));
    return json({ error: "PayPal could not start checkout. Please try again." }, 502);
  }
  let safeApprovalUrl: URL;
  try {
    safeApprovalUrl = new URL(approvalUrl);
    if (safeApprovalUrl.protocol !== "https:" || !(safeApprovalUrl.hostname === "paypal.com" || safeApprovalUrl.hostname.endsWith(".paypal.com"))) {
      throw new Error("Rejected PayPal host");
    }
  } catch {
    return json({ error: "PayPal returned an invalid checkout address." }, 502);
  }
  const now = new Date().toISOString();
  await env.DB.prepare(`INSERT INTO paypal_orders (
      order_id, campaign_id, amount_cents, currency, public_name, is_anonymous, status, created_at, updated_at
    ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, 'CREATED', ?7, ?7)`)
    .bind(order.id, campaign?.id ?? null, body.amount, currency.toLowerCase(),
      body.showName === true ? requestedPublicName : null, body.showName === true ? 0 : 1, now).run();
  return json({ url: safeApprovalUrl.toString() });
}

async function getPayPalOrder(orderId: string, accessToken: string): Promise<PayPalOrder> {
  const response = await fetch(`${PAYPAL_API_BASE}/v2/checkout/orders/${encodeURIComponent(orderId)}`, {
    headers: { Authorization: `Bearer ${accessToken}`, Accept: "application/json" },
  });
  const order = await response.json<PayPalOrder>();
  if (!response.ok) throw new Error(`PayPal order lookup failed (${response.status}).`);
  return order;
}

async function getPayPalCapture(captureId: string, accessToken: string): Promise<PayPalCapture> {
  const response = await fetch(`${PAYPAL_API_BASE}/v2/payments/captures/${encodeURIComponent(captureId)}`, {
    headers: { Authorization: `Bearer ${accessToken}`, Accept: "application/json" },
  });
  const capture = await response.json<PayPalCapture>();
  if (!response.ok) throw new Error(`PayPal capture lookup failed (${response.status}).`);
  return capture;
}

async function recordPayPalOrder(env: Env, order: PayPalOrder, accessToken: string): Promise<{ orderId: string; captureId: string }> {
  if (!order.id || order.status !== "COMPLETED") throw new Error("PayPal has not completed this payment.");
  const local = await env.DB.prepare(`SELECT order_id, campaign_id, amount_cents, currency, public_name, is_anonymous, status
    FROM paypal_orders WHERE order_id = ?1`).bind(order.id).first<PayPalOrderRow>();
  if (!local) throw new Error("This PayPal order does not belong to the website checkout.");
  const embeddedCapture = order.purchase_units?.flatMap((unit) => unit.payments?.captures ?? [])
    .find((capture) => capture.status === "COMPLETED");
  if (!embeddedCapture?.id) throw new Error("PayPal did not return a completed capture.");
  const capture = await getPayPalCapture(embeddedCapture.id, accessToken);
  const grossCents = centsFromPayPalMoney(capture.seller_receivable_breakdown?.gross_amount ?? capture.amount);
  const feeCents = centsFromPayPalMoney(capture.seller_receivable_breakdown?.paypal_fee);
  const netCents = centsFromPayPalMoney(capture.seller_receivable_breakdown?.net_amount);
  const currency = (capture.amount?.currency_code ?? local.currency).toLowerCase();
  if (!capture.id || capture.status !== "COMPLETED" || grossCents !== local.amount_cents
    || currency !== local.currency || feeCents === null || netCents === null) {
    throw new Error("PayPal returned incomplete or mismatched settlement details.");
  }
  const donorName = [order.payer?.name?.given_name, order.payer?.name?.surname].filter(Boolean).join(" ").trim() || null;
  const donorEmail = order.payer?.email_address?.trim() || null;
  const now = new Date().toISOString();
  let sourceType = "website_general";
  let sourceId = "website-general";
  let sourceLabel = "Website · General donation";
  if (local.campaign_id) {
    const campaign = await env.DB.prepare("SELECT slug, title FROM campaigns WHERE id = ?1")
      .bind(local.campaign_id).first<{ slug: string; title: string }>();
    sourceType = "website_campaign";
    sourceId = local.campaign_id;
    sourceLabel = `Website · ${campaign?.slug ?? "Campaign"}`;
  }
  const route = await env.DB.prepare(`SELECT id, label, recipient_email FROM donation_notification_routes
    WHERE source_type = ?1 AND source_id = ?2 AND enabled = 1`).bind(sourceType, sourceId).first<DonationNotificationRoute>();
  const donationId = `paypal:${order.id}`;
  const statements: D1PreparedStatement[] = [
    env.DB.prepare(`UPDATE paypal_orders SET status = 'COMPLETED', capture_id = ?2, payer_email = ?3,
      payer_name = ?4, fee_cents = ?5, net_cents = ?6, completed_at = ?7, updated_at = ?7 WHERE order_id = ?1`)
      .bind(order.id, capture.id, donorEmail, donorName, feeCents, netCents, now),
    env.DB.prepare(`INSERT OR IGNORE INTO donations (
      id, campaign_id, stripe_session_id, amount_cents, currency, status, donor_email, donor_name,
      created_at, updated_at, source_type, source_id, source_label, public_name, is_anonymous,
      payment_provider, provider_payment_id
    ) VALUES (?1, ?2, ?1, ?3, ?4, 'paid', ?5, ?6, ?7, ?7, ?8, ?9, ?10, ?11, ?12, 'paypal', ?13)`)
      .bind(donationId, local.campaign_id, grossCents, currency, donorEmail, donorName, now,
        sourceType, sourceId, sourceLabel, local.public_name, local.is_anonymous, capture.id),
  ];
  if (route) {
    statements.push(env.DB.prepare(`INSERT OR IGNORE INTO donation_notification_deliveries (
      donation_id, route_id, status, attempts, created_at, updated_at
    ) VALUES (?1, ?2, 'pending', 0, ?3, ?3)`).bind(donationId, route.id, now));
  }
  await env.DB.batch(statements);
  console.log(JSON.stringify({ event: "paypal_donation_recorded", orderId: order.id,
    captureId: capture.id, campaignId: local.campaign_id, sourceType, sourceId }));
  if (route) await sendPayPalDonationNotification(env, route, donationId, {
    grossCents, feeCents, netCents, currency, donorName, donorEmail, captureId: capture.id!, receivedAt: now,
  });
  return { orderId: order.id, captureId: capture.id! };
}

async function completePayPalOrder(orderId: string, env: Env): Promise<{ orderId: string; captureId: string }> {
  const local = await env.DB.prepare("SELECT status, capture_id FROM paypal_orders WHERE order_id = ?1")
    .bind(orderId).first<{ status: string; capture_id: string | null }>();
  if (!local) throw new Error("PayPal order not found.");
  if (local.status === "COMPLETED" && local.capture_id) return { orderId, captureId: local.capture_id };
  const accessToken = await getPayPalAccessToken(env);
  const captureResponse = await fetch(`${PAYPAL_API_BASE}/v2/checkout/orders/${encodeURIComponent(orderId)}/capture`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json", Accept: "application/json",
      Prefer: "return=representation", "PayPal-Request-Id": `capture-${orderId}`,
    },
    body: "{}",
  });
  let order = await captureResponse.json<PayPalOrder>();
  if (!captureResponse.ok) {
    const alreadyCaptured = captureResponse.status === 422
      && order.details?.some((detail) => detail.issue === "ORDER_ALREADY_CAPTURED");
    if (!alreadyCaptured) {
      console.error(JSON.stringify({ event: "paypal_capture_failed", orderId, status: captureResponse.status,
        name: order.name, message: order.message, issue: order.details?.[0]?.issue }));
      throw new Error("PayPal could not complete this donation.");
    }
    order = await getPayPalOrder(orderId, accessToken);
  }
  return recordPayPalOrder(env, order, accessToken);
}

async function capturePayPalOrder(request: Request, env: Env): Promise<Response> {
  if (!isSameOrigin(request)) return json({ error: "This request must come from the Hope of Light website." }, 403);
  const body = await readJson<{ orderId?: unknown }>(request);
  if (!body || typeof body.orderId !== "string" || !/^[A-Za-z0-9-]{8,64}$/.test(body.orderId)) {
    return json({ error: "Enter a valid PayPal order." }, 400);
  }
  try {
    const result = await completePayPalOrder(body.orderId, env);
    return json({ completed: true, ...result });
  } catch (error) {
    console.error(JSON.stringify({ event: "paypal_capture_error", orderId: body.orderId,
      message: error instanceof Error ? error.message : String(error) }));
    return json({ error: error instanceof Error ? error.message : "PayPal could not complete this donation." }, 502);
  }
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function verifyStripeSignature(payload: string, header: string, secret: string): Promise<boolean> {
  const parts = header.split(",");
  const timestamp = parts.find((part) => part.startsWith("t="))?.slice(2);
  const signatures = parts.filter((part) => part.startsWith("v1=")).map((part) => part.slice(3));
  if (!timestamp || !signatures.length || !/^\d+$/.test(timestamp)) return false;
  if (Math.abs(Date.now() / 1000 - Number(timestamp)) > 300) return false;
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const digest = await crypto.subtle.sign("HMAC", key, encoder.encode(`${timestamp}.${payload}`));
  const expected = bytesToHex(new Uint8Array(digest));
  for (const signature of signatures) if (await secureEqual(signature, expected)) return true;
  return false;
}

function formatMoney(amount: number, currency: string): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: currency.toUpperCase() }).format(amount / 100);
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character]!);
}

async function getStripeTransaction(paymentIntentId: string, env: Env): Promise<{
  paymentIntentId: string; chargeId: string; balance: Required<Pick<StripeBalanceTransaction,
    "id" | "amount" | "fee" | "net" | "currency">> & Pick<StripeBalanceTransaction, "status" | "fee_details">;
  paymentMethod: string;
}> {
  if (!env.STRIPE_SECRET_KEY) throw new Error("Stripe API credentials are unavailable.");
  const url = new URL(`https://api.stripe.com/v1/payment_intents/${encodeURIComponent(paymentIntentId)}`);
  url.searchParams.append("expand[]", "latest_charge.balance_transaction");
  const response = await fetch(url, {
    headers: {
      Authorization: `Basic ${btoa(`${env.STRIPE_SECRET_KEY}:`)}`,
      "Stripe-Version": STRIPE_API_VERSION,
    },
  });
  const requestId = response.headers.get("Request-Id");
  let intent: StripePaymentIntent;
  try { intent = await response.json<StripePaymentIntent>(); }
  catch { throw new Error(`Stripe returned invalid transaction details (${requestId ?? "no request ID"}).`); }
  if (!response.ok) {
    console.error(JSON.stringify({ event: "stripe_transaction_lookup_failed", status: response.status,
      requestId, type: intent.error?.type, message: intent.error?.message }));
    throw new Error("Stripe transaction details could not be retrieved.");
  }
  const charge = typeof intent.latest_charge === "object" ? intent.latest_charge : null;
  const balance = charge && typeof charge.balance_transaction === "object" ? charge.balance_transaction : null;
  if (!charge?.id || !balance?.id || !validRecordedAmount(balance.amount)
    || typeof balance.fee !== "number" || typeof balance.net !== "number" || !balance.currency) {
    throw new Error("Stripe has not finalized the processing charges for this donation.");
  }
  const card = charge.payment_method_details?.card;
  const paymentMethod = card?.brand && card.last4
    ? `${card.brand.toUpperCase()} ending in ${card.last4}`
    : charge.payment_method_details?.type ?? "Not provided";
  return {
    paymentIntentId: intent.id ?? paymentIntentId,
    chargeId: charge.id,
    balance: {
      id: balance.id, amount: balance.amount, fee: balance.fee, net: balance.net,
      currency: balance.currency, status: balance.status, fee_details: balance.fee_details,
    },
    paymentMethod,
  };
}

async function sendDonationNotification(
  env: Env,
  route: DonationNotificationRoute,
  session: NonNullable<NonNullable<StripeEvent["data"]>["object"]>,
  sourceType: string,
  sourceId: string,
  receivedAt: string,
): Promise<void> {
  const paymentIntentId = typeof session.payment_intent === "string"
    ? session.payment_intent : session.payment_intent?.id;
  if (!session.id || !paymentIntentId) throw new Error("The successful Checkout session has no PaymentIntent ID.");

  const staleBefore = new Date(Date.now() - 5 * 60_000).toISOString();
  const claimed = await env.DB.prepare(`UPDATE donation_notification_deliveries
    SET status = 'sending', attempts = attempts + 1, last_error = NULL, updated_at = ?3
    WHERE donation_id = ?1 AND route_id = ?2
      AND (status IN ('pending', 'failed') OR (status = 'sending' AND updated_at < ?4))
    RETURNING donation_id`).bind(session.id, route.id, receivedAt, staleBefore).first<{ donation_id: string }>();
  if (!claimed) {
    const existing = await env.DB.prepare(`SELECT status FROM donation_notification_deliveries
      WHERE donation_id = ?1 AND route_id = ?2`).bind(session.id, route.id).first<{ status: string }>();
    if (existing?.status === "sent") return;
    throw new Error("A donation notification is already being delivered.");
  }

  try {
    const transaction = await getStripeTransaction(paymentIntentId, env);
    const currency = transaction.balance.currency;
    const gross = formatMoney(transaction.balance.amount, currency);
    const fee = formatMoney(transaction.balance.fee, currency);
    const net = formatMoney(transaction.balance.net, currency);
    const donorName = session.customer_details?.name?.trim() || "Not provided";
    const donorEmail = session.customer_details?.email?.trim() || "Not provided";
    const mode = session.livemode === false ? "Test" : "Live";
    const subject = `Donation received: ${net} net — ${route.label}`;
    const text = [
      "Fundraiser payment received.", "", `Campaign: ${route.label}`,
      `Gross donation: ${gross}`, `Processing charges: ${fee}`, `Net received: ${net}`, "",
      `Donor name: ${donorName}`, `Donor email: ${donorEmail}`, `Payment method: ${transaction.paymentMethod}`,
      `Received: ${receivedAt}`, `Payment reference: ${transaction.paymentIntentId}`,
      ...(mode === "Test" ? ["Mode: Test"] : []),
    ].join("\n");
    const html = `<!doctype html>
      <html lang="en">
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width,initial-scale=1">
        <meta name="color-scheme" content="light only">
        <title>Fundraiser donation received</title>
        <style>
          @media only screen and (max-width:560px) {
            .email-shell { width:100% !important; }
            .email-pad { padding-left:20px !important; padding-right:20px !important; }
            .detail-label { display:block !important; width:100% !important; padding-bottom:4px !important; }
            .detail-value { display:block !important; width:100% !important; text-align:left !important; }
          }
        </style>
      </head>
      <body style="margin:0;padding:0;background:#f5f1e7;color:#122a2c;font-family:Figtree,Arial,sans-serif;-webkit-text-size-adjust:100%">
        <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">${escapeHtml(net)} net received for ${escapeHtml(route.label)}.</div>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;background:#f5f1e7">
          <tr>
            <td align="center" style="padding:24px 10px">
              <table role="presentation" width="560" cellpadding="0" cellspacing="0" class="email-shell" style="width:560px;max-width:560px;border-collapse:collapse;background:#fffdf8">
                <tr><td style="height:5px;background:#008242;font-size:0;line-height:0">&nbsp;</td></tr>
                <tr>
                  <td class="email-pad" style="padding:20px 28px;border-bottom:1px solid #d5c6a8">
                    <div style="font-size:15px;line-height:22px;font-weight:700;color:#073125">Hope of Light International Foundation</div>
                  </td>
                </tr>
                <tr>
                  <td class="email-pad" style="padding:26px 28px 0">
                    ${mode === "Test" ? '<div style="margin-bottom:12px;color:#b83f31;font-size:12px;line-height:18px;font-weight:700">TEST PAYMENT</div>' : ""}
                    <h1 style="margin:0;color:#122a2c;font-size:24px;line-height:31px;font-weight:700;letter-spacing:-.02em">Payment received</h1>
                    <p style="margin:7px 0 0;color:#456f47;font-size:14px;line-height:21px">${escapeHtml(route.label)}</p>
                  </td>
                </tr>
                <tr>
                  <td class="email-pad" style="padding:22px 28px 0">
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;border-top:1px solid #dae9e2;border-left:1px solid #dae9e2;border-right:1px solid #dae9e2">
                      <tr>
                        <td style="padding:13px 16px;color:#456f47;font-size:14px;line-height:21px;border-bottom:1px solid #dae9e2">Gross donation</td>
                        <td align="right" style="padding:13px 16px;color:#122a2c;font-size:14px;line-height:21px;font-weight:600;border-bottom:1px solid #dae9e2">${escapeHtml(gross)}</td>
                      </tr>
                      <tr>
                        <td style="padding:13px 16px;color:#456f47;font-size:14px;line-height:21px;border-bottom:1px solid #dae9e2">Processing charges</td>
                        <td align="right" style="padding:13px 16px;color:#122a2c;font-size:14px;line-height:21px;border-bottom:1px solid #dae9e2">−${escapeHtml(fee)}</td>
                      </tr>
                      <tr style="background:#dae9e2">
                        <td style="padding:14px 16px;color:#073125;font-size:15px;line-height:22px;font-weight:700;border-bottom:1px solid #b0ddc8">Net received</td>
                        <td align="right" style="padding:14px 16px;color:#073125;font-size:20px;line-height:26px;font-weight:700;border-bottom:1px solid #b0ddc8">${escapeHtml(net)}</td>
                      </tr>
                    </table>
                  </td>
                </tr>
                <tr>
                  <td class="email-pad" style="padding:25px 28px 0">
                    <h2 style="margin:0 0 10px;color:#122a2c;font-size:16px;line-height:23px;font-weight:700">Payment details</h2>
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;border-top:1px solid #d5c6a8">
                      <tr>
                        <td class="detail-label" width="34%" style="padding:10px 0;color:#456f47;font-size:13px;line-height:19px;border-bottom:1px solid #e9dec5">Donor</td>
                        <td class="detail-value" align="right" style="padding:10px 0;color:#122a2c;font-size:13px;line-height:19px;font-weight:600;border-bottom:1px solid #e9dec5">${escapeHtml(donorName)}</td>
                      </tr>
                      <tr>
                        <td class="detail-label" width="34%" style="padding:10px 0;color:#456f47;font-size:13px;line-height:19px;border-bottom:1px solid #e9dec5">Email</td>
                        <td class="detail-value" align="right" style="padding:10px 0;color:#122a2c;font-size:13px;line-height:19px;font-weight:600;border-bottom:1px solid #e9dec5;word-break:break-word">${escapeHtml(donorEmail)}</td>
                      </tr>
                      <tr>
                        <td class="detail-label" width="34%" style="padding:10px 0;color:#456f47;font-size:13px;line-height:19px;border-bottom:1px solid #e9dec5">Method</td>
                        <td class="detail-value" align="right" style="padding:10px 0;color:#122a2c;font-size:13px;line-height:19px;font-weight:600;border-bottom:1px solid #e9dec5">${escapeHtml(transaction.paymentMethod)}</td>
                      </tr>
                      <tr>
                        <td class="detail-label" width="34%" style="padding:10px 0;color:#456f47;font-size:13px;line-height:19px;border-bottom:1px solid #e9dec5">Received</td>
                        <td class="detail-value" align="right" style="padding:10px 0;color:#122a2c;font-size:13px;line-height:19px;font-weight:600;border-bottom:1px solid #e9dec5">${escapeHtml(receivedAt)}</td>
                      </tr>
                      <tr>
                        <td class="detail-label" width="34%" style="padding:10px 0;color:#456f47;font-size:13px;line-height:19px;border-bottom:1px solid #e9dec5">Reference</td>
                        <td class="detail-value" align="right" style="padding:10px 0;color:#122a2c;font-size:12px;line-height:19px;font-weight:600;border-bottom:1px solid #e9dec5;word-break:break-all">${escapeHtml(transaction.paymentIntentId)}</td>
                      </tr>
                    </table>
                  </td>
                </tr>
                <tr>
                  <td class="email-pad" style="padding:19px 28px;background:#122a2c;color:#d9e7df;font-size:11px;line-height:17px">Automated website fundraiser notification</td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </body>
      </html>`;
    const result = await env.EMAIL.send({
      to: route.recipient_email,
      from: { email: DONATION_EMAIL_FROM, name: "Hope of Light Donations" },
      subject, text, html,
    });
    await env.DB.prepare(`UPDATE donation_notification_deliveries
      SET status = 'sent', message_id = ?3, sent_at = ?4, updated_at = ?4
      WHERE donation_id = ?1 AND route_id = ?2`).bind(session.id, route.id, result.messageId, receivedAt).run();
    console.log(JSON.stringify({ event: "donation_notification_sent", donationId: session.id,
      routeId: route.id, messageId: result.messageId }));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await env.DB.prepare(`UPDATE donation_notification_deliveries
      SET status = 'failed', last_error = ?3, updated_at = ?4
      WHERE donation_id = ?1 AND route_id = ?2`).bind(session.id, route.id, message.slice(0, 500), receivedAt).run();
    console.error(JSON.stringify({ event: "donation_notification_failed", donationId: session.id,
      routeId: route.id, message }));
    throw error;
  }
}

async function sendPayPalDonationNotification(
  env: Env,
  route: DonationNotificationRoute,
  donationId: string,
  payment: {
    grossCents: number; feeCents: number; netCents: number; currency: string;
    donorName: string | null; donorEmail: string | null; captureId: string; receivedAt: string;
  },
): Promise<void> {
  const staleBefore = new Date(Date.now() - 5 * 60_000).toISOString();
  const claimed = await env.DB.prepare(`UPDATE donation_notification_deliveries
    SET status = 'sending', attempts = attempts + 1, last_error = NULL, updated_at = ?3
    WHERE donation_id = ?1 AND route_id = ?2
      AND (status IN ('pending', 'failed') OR (status = 'sending' AND updated_at < ?4))
    RETURNING donation_id`).bind(donationId, route.id, payment.receivedAt, staleBefore)
    .first<{ donation_id: string }>();
  if (!claimed) {
    const existing = await env.DB.prepare(`SELECT status FROM donation_notification_deliveries
      WHERE donation_id = ?1 AND route_id = ?2`).bind(donationId, route.id).first<{ status: string }>();
    if (existing?.status === "sent") return;
    throw new Error("A donation notification is already being delivered.");
  }

  const gross = formatMoney(payment.grossCents, payment.currency);
  const fee = formatMoney(payment.feeCents, payment.currency);
  const net = formatMoney(payment.netCents, payment.currency);
  const donorName = payment.donorName || "Not provided";
  const donorEmail = payment.donorEmail || "Not provided";
  const subject = `Donation received: ${net} net — ${route.label}`;
  const text = [
    "Fundraiser payment received.", "", `Campaign: ${route.label}`,
    `Gross donation: ${gross}`, `Processing charges: ${fee}`, `Net received: ${net}`, "",
    `Donor name: ${donorName}`, `Donor email: ${donorEmail}`, "Payment method: PayPal",
    `Received: ${payment.receivedAt}`, `Payment reference: ${payment.captureId}`,
  ].join("\n");
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><title>Fundraiser donation received</title></head>
    <body style="margin:0;padding:0;background:#f5f1e7;color:#122a2c;font-family:Arial,sans-serif;-webkit-text-size-adjust:100%">
      <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">${escapeHtml(net)} net received for ${escapeHtml(route.label)}.</div>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;background:#f5f1e7"><tr><td align="center" style="padding:24px 10px">
        <table role="presentation" width="560" cellpadding="0" cellspacing="0" style="width:100%;max-width:560px;border-collapse:collapse;background:#fffdf8">
          <tr><td style="height:5px;background:#008242;font-size:0;line-height:0">&nbsp;</td></tr>
          <tr><td style="padding:20px 28px;border-bottom:1px solid #d5c6a8;font-size:15px;line-height:22px;font-weight:700;color:#073125">Hope of Light International Foundation</td></tr>
          <tr><td style="padding:26px 28px 0"><h1 style="margin:0;color:#122a2c;font-size:24px;line-height:31px">Payment received</h1><p style="margin:7px 0 0;color:#456f47;font-size:14px;line-height:21px">${escapeHtml(route.label)}</p></td></tr>
          <tr><td style="padding:22px 28px 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;border:1px solid #dae9e2">
            <tr><td style="padding:13px 16px;border-bottom:1px solid #dae9e2;color:#456f47">Gross donation</td><td align="right" style="padding:13px 16px;border-bottom:1px solid #dae9e2;font-weight:600">${escapeHtml(gross)}</td></tr>
            <tr><td style="padding:13px 16px;border-bottom:1px solid #dae9e2;color:#456f47">PayPal charges</td><td align="right" style="padding:13px 16px;border-bottom:1px solid #dae9e2">−${escapeHtml(fee)}</td></tr>
            <tr style="background:#dae9e2"><td style="padding:14px 16px;color:#073125;font-weight:700">Net received</td><td align="right" style="padding:14px 16px;color:#073125;font-size:20px;font-weight:700">${escapeHtml(net)}</td></tr>
          </table></td></tr>
          <tr><td style="padding:24px 28px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;border-top:1px solid #d5c6a8;font-size:13px;line-height:19px">
            <tr><td style="padding:9px 0;color:#456f47;border-bottom:1px solid #e9dec5">Donor</td><td align="right" style="padding:9px 0;font-weight:600;border-bottom:1px solid #e9dec5">${escapeHtml(donorName)}</td></tr>
            <tr><td style="padding:9px 0;color:#456f47;border-bottom:1px solid #e9dec5">Email</td><td align="right" style="padding:9px 0;font-weight:600;border-bottom:1px solid #e9dec5;word-break:break-word">${escapeHtml(donorEmail)}</td></tr>
            <tr><td style="padding:9px 0;color:#456f47;border-bottom:1px solid #e9dec5">Method</td><td align="right" style="padding:9px 0;font-weight:600;border-bottom:1px solid #e9dec5">PayPal</td></tr>
            <tr><td style="padding:9px 0;color:#456f47;border-bottom:1px solid #e9dec5">Received</td><td align="right" style="padding:9px 0;font-weight:600;border-bottom:1px solid #e9dec5">${escapeHtml(payment.receivedAt)}</td></tr>
            <tr><td style="padding:9px 0;color:#456f47;border-bottom:1px solid #e9dec5">Reference</td><td align="right" style="padding:9px 0;font-size:12px;font-weight:600;border-bottom:1px solid #e9dec5;word-break:break-all">${escapeHtml(payment.captureId)}</td></tr>
          </table></td></tr>
          <tr><td style="padding:19px 28px;background:#122a2c;color:#d9e7df;font-size:11px;line-height:17px">Automated website fundraiser notification</td></tr>
        </table>
      </td></tr></table>
    </body></html>`;
  try {
    const result = await env.EMAIL.send({
      to: route.recipient_email,
      from: { email: DONATION_EMAIL_FROM, name: "Hope of Light Donations" },
      subject, text, html,
    });
    await env.DB.prepare(`UPDATE donation_notification_deliveries
      SET status = 'sent', message_id = ?3, sent_at = ?4, updated_at = ?4
      WHERE donation_id = ?1 AND route_id = ?2`).bind(donationId, route.id, result.messageId, payment.receivedAt).run();
    console.log(JSON.stringify({ event: "donation_notification_sent", donationId,
      routeId: route.id, messageId: result.messageId, provider: "paypal" }));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await env.DB.prepare(`UPDATE donation_notification_deliveries
      SET status = 'failed', last_error = ?3, updated_at = ?4
      WHERE donation_id = ?1 AND route_id = ?2`).bind(donationId, route.id, message.slice(0, 500), payment.receivedAt).run();
    console.error(JSON.stringify({ event: "donation_notification_failed", donationId,
      routeId: route.id, message, provider: "paypal" }));
    throw error;
  }
}

async function handlePayPalWebhook(request: Request, env: Env): Promise<Response> {
  const declaredLength = Number(request.headers.get("Content-Length") ?? 0);
  if (declaredLength > MAX_WEBHOOK_BYTES) return json({ error: "Webhook payload is too large." }, 413);
  const raw = await request.text();
  if (new TextEncoder().encode(raw).byteLength > MAX_WEBHOOK_BYTES) return json({ error: "Webhook payload is too large." }, 413);
  let event: PayPalEvent;
  try { event = JSON.parse(raw) as PayPalEvent; } catch { return json({ error: "Invalid webhook payload." }, 400); }
  if (!event.id || !event.event_type) return json({ error: "Invalid PayPal event." }, 400);
  const configured = await env.DB.prepare(
    "SELECT webhook_id FROM payment_provider_settings WHERE provider = 'paypal'",
  ).first<{ webhook_id: string | null }>();
  if (!configured?.webhook_id) return json({ error: "PayPal webhook is not configured." }, 503);
  const requiredHeaders = {
    auth_algo: request.headers.get("PayPal-Auth-Algo"),
    cert_url: request.headers.get("PayPal-Cert-Url"),
    transmission_id: request.headers.get("PayPal-Transmission-Id"),
    transmission_sig: request.headers.get("PayPal-Transmission-Sig"),
    transmission_time: request.headers.get("PayPal-Transmission-Time"),
  };
  if (Object.values(requiredHeaders).some((value) => !value)) return json({ error: "Missing PayPal signature." }, 400);
  const accessToken = await getPayPalAccessToken(env);
  const verificationResponse = await fetch(`${PAYPAL_API_BASE}/v1/notifications/verify-webhook-signature`, {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ ...requiredHeaders, webhook_id: configured.webhook_id, webhook_event: event }),
  });
  const verification = await verificationResponse.json<{ verification_status?: string }>();
  if (!verificationResponse.ok || verification.verification_status !== "SUCCESS") {
    console.error(JSON.stringify({ event: "paypal_webhook_verification_failed", status: verificationResponse.status,
      verificationStatus: verification.verification_status }));
    return json({ error: "Invalid PayPal signature." }, 400);
  }
  const alreadyProcessed = await env.DB.prepare("SELECT id FROM paypal_events WHERE id = ?1")
    .bind(event.id).first<{ id: string }>();
  if (alreadyProcessed) return json({ received: true });

  const orderId = event.event_type === "CHECKOUT.ORDER.APPROVED"
    ? event.resource?.id
    : event.resource?.supplementary_data?.related_ids?.order_id;
  if (event.event_type === "CHECKOUT.ORDER.APPROVED" && orderId) {
    await completePayPalOrder(orderId, env);
  } else if (event.event_type === "PAYMENT.CAPTURE.COMPLETED" && orderId) {
    const order = await getPayPalOrder(orderId, accessToken);
    await recordPayPalOrder(env, order, accessToken);
  } else if (["PAYMENT.CAPTURE.DENIED", "CHECKOUT.PAYMENT-APPROVAL.REVERSED"].includes(event.event_type) && orderId) {
    await env.DB.prepare("UPDATE paypal_orders SET status = 'FAILED', updated_at = ?2 WHERE order_id = ?1")
      .bind(orderId, new Date().toISOString()).run();
  } else if (["PAYMENT.CAPTURE.REFUNDED", "PAYMENT.CAPTURE.REVERSED"].includes(event.event_type)
    && (event.resource?.supplementary_data?.related_ids?.capture_id || event.resource?.id)) {
    const captureId = event.resource.supplementary_data?.related_ids?.capture_id ?? event.resource.id!;
    await env.DB.prepare(`UPDATE donations SET status = 'refunded', updated_at = ?2
      WHERE payment_provider = 'paypal' AND provider_payment_id = ?1`)
      .bind(captureId, new Date().toISOString()).run();
  }
  await env.DB.prepare("INSERT OR IGNORE INTO paypal_events (id, type, processed_at) VALUES (?1, ?2, ?3)")
    .bind(event.id, event.event_type, new Date().toISOString()).run();
  return json({ received: true });
}

async function handleStripeWebhook(request: Request, env: Env): Promise<Response> {
  if (!env.STRIPE_WEBHOOK_SECRET) {
    console.error(JSON.stringify({ event: "stripe_webhook_secret_missing" }));
    return json({ error: "Webhook is not configured." }, 503);
  }
  const declaredLength = Number(request.headers.get("Content-Length") ?? 0);
  if (declaredLength > MAX_WEBHOOK_BYTES) return json({ error: "Webhook payload is too large." }, 413);
  const signature = request.headers.get("Stripe-Signature");
  if (!signature) return json({ error: "Missing Stripe signature." }, 400);
  const payload = await request.text();
  if (new TextEncoder().encode(payload).byteLength > MAX_WEBHOOK_BYTES) return json({ error: "Webhook payload is too large." }, 413);
  if (!(await verifyStripeSignature(payload, signature, env.STRIPE_WEBHOOK_SECRET))) return json({ error: "Invalid Stripe signature." }, 400);
  let event: StripeEvent;
  try { event = JSON.parse(payload) as StripeEvent; } catch { return json({ error: "Invalid webhook payload." }, 400); }
  if (!event.id || !event.type) return json({ error: "Invalid Stripe event." }, 400);
  if (["checkout.session.completed", "checkout.session.async_payment_succeeded"].includes(event.type)) {
    const session = event.data?.object;
    if (session?.id && session.payment_status === "paid" && validRecordedAmount(session.amount_total)) {
      const now = new Date().toISOString();
      const paymentLinkId = typeof session.payment_link === "string"
        ? session.payment_link
        : session.payment_link?.id;
      let campaignId = session.metadata?.campaign_id ?? null;
      let sourceType = campaignId ? "website_campaign" : "website_general";
      let sourceId = campaignId ?? "website-general";
      let sourceLabel = campaignId
        ? `Website · ${session.metadata?.campaign_slug ?? "Campaign"}`
        : "Website · General donation";
      const statements: D1PreparedStatement[] = [];

      if (paymentLinkId) {
        const mappedSource = await env.DB.prepare(
          "SELECT label, campaign_id FROM fundraising_sources WHERE id = ?1",
        ).bind(paymentLinkId).first<{ label: string; campaign_id: string | null }>();
        sourceType = "stripe_payment_link";
        sourceId = paymentLinkId;
        sourceLabel = mappedSource?.label ?? `Stripe link · ${paymentLinkId.slice(-8)}`;
        campaignId = mappedSource?.campaign_id ?? campaignId;
        statements.push(env.DB.prepare(`INSERT OR IGNORE INTO fundraising_sources (
          id, source_type, label, campaign_id, created_at, updated_at
        ) VALUES (?1, 'stripe_payment_link', ?2, ?3, ?4, ?4)`)
          .bind(paymentLinkId, sourceLabel, campaignId, now));
      } else if (!campaignId && session.metadata?.source !== "website") {
        sourceType = "stripe_checkout";
        sourceId = "stripe-checkout";
        sourceLabel = "Stripe Checkout";
      }

      const notificationRoute = await env.DB.prepare(`SELECT id, label, recipient_email
        FROM donation_notification_routes
        WHERE source_type = ?1 AND source_id = ?2 AND enabled = 1`)
        .bind(sourceType, sourceId).first<DonationNotificationRoute>();
      statements.push(env.DB.prepare(`INSERT OR IGNORE INTO donations (
          id, campaign_id, stripe_session_id, amount_cents, currency, status,
          donor_email, donor_name, created_at, updated_at, source_type, source_id, source_label,
          public_name, is_anonymous, payment_provider, provider_payment_id
        ) VALUES (?1, ?2, ?1, ?3, ?4, 'paid', ?5, ?6, ?7, ?7, ?8, ?9, ?10, ?11, ?12, 'stripe', ?13)`)
          .bind(session.id, campaignId, session.amount_total, session.currency ?? "usd",
            session.customer_details?.email ?? null, session.customer_details?.name ?? null, now,
            sourceType, sourceId, sourceLabel,
            session.metadata?.show_name === "true" ? session.metadata.public_name ?? null : null,
            session.metadata?.show_name === "true" ? 0 : 1,
            typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id ?? null));
      if (notificationRoute) {
        statements.push(env.DB.prepare(`INSERT OR IGNORE INTO donation_notification_deliveries (
          donation_id, route_id, status, attempts, created_at, updated_at
        ) VALUES (?1, ?2, 'pending', 0, ?3, ?3)`).bind(session.id, notificationRoute.id, now));
      }
      statements.push(env.DB.prepare(
        "INSERT OR IGNORE INTO stripe_events (id, type, processed_at) VALUES (?1, ?2, ?3)",
      ).bind(event.id, event.type, now));
      await env.DB.batch(statements);
      console.log(JSON.stringify({ event: "donation_recorded", stripeEventId: event.id,
        campaignId, sourceType, sourceId }));
      if (notificationRoute) {
        await sendDonationNotification(env, notificationRoute, session, sourceType, sourceId, now);
      }
    }
  } else {
    await env.DB.prepare("INSERT OR IGNORE INTO stripe_events (id, type, processed_at) VALUES (?1, ?2, ?3)")
      .bind(event.id, event.type, new Date().toISOString()).run();
  }
  return json({ received: true });
}

async function routeApi(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  if (url.pathname === "/api/payment-options") return request.method === "GET" ? paymentOptions(env) : methodNotAllowed("GET");
  if (url.pathname === "/api/campaigns") return request.method === "GET" ? listPublicCampaigns(env) : methodNotAllowed("GET");
  const publicDonationsMatch = url.pathname.match(/^\/api\/campaigns\/([a-z0-9-]+)\/donations$/);
  if (publicDonationsMatch) return request.method === "GET"
    ? listPublicDonations(publicDonationsMatch[1], request, env) : methodNotAllowed("GET");
  const publicCampaignMatch = url.pathname.match(/^\/api\/campaigns\/([a-z0-9-]+)$/);
  if (publicCampaignMatch) return request.method === "GET" ? getPublicCampaign(publicCampaignMatch[1], env) : methodNotAllowed("GET");
  if (url.pathname === "/api/create-checkout-session") return request.method === "POST" ? createCheckoutSession(request, env) : methodNotAllowed("POST");
  if (url.pathname === "/api/create-embedded-checkout-session") return request.method === "POST" ? createCheckoutSession(request, env, true) : methodNotAllowed("POST");
  if (url.pathname === "/api/checkout-session-status") return request.method === "GET" ? getCheckoutSessionStatus(request, env) : methodNotAllowed("GET");
  if (url.pathname === "/api/create-paypal-order") return request.method === "POST" ? createPayPalOrder(request, env) : methodNotAllowed("POST");
  if (url.pathname === "/api/capture-paypal-order") return request.method === "POST" ? capturePayPalOrder(request, env) : methodNotAllowed("POST");
  if (url.pathname === "/api/stripe/webhook") return request.method === "POST" ? handleStripeWebhook(request, env) : methodNotAllowed("POST");
  if (url.pathname === "/api/paypal/webhook") return request.method === "POST" ? handlePayPalWebhook(request, env) : methodNotAllowed("POST");
  if (url.pathname.startsWith("/api/admin/")) {
    if (!isSameOrigin(request)) return json({ error: "Cross-origin admin requests are not allowed." }, 403);
    const authError = await requireAdmin(request, env);
    if (authError) return authError;
    if (url.pathname === "/api/admin/campaigns") {
      if (request.method === "GET") return listAdminCampaigns(env);
      if (request.method === "POST") return createCampaign(request, env);
      return methodNotAllowed("GET", "POST");
    }
    if (url.pathname === "/api/admin/donations") return request.method === "GET" ? listDonations(env) : methodNotAllowed("GET");
    if (url.pathname === "/api/admin/sources/sync") return request.method === "POST" ? syncStripePaymentLinks(env) : methodNotAllowed("POST");
    if (url.pathname === "/api/admin/sources") return request.method === "GET" ? listFundraisingSources(env) : methodNotAllowed("GET");
    const sourceMatch = url.pathname.match(/^\/api\/admin\/sources\/(plink_[A-Za-z0-9]+)$/);
    if (sourceMatch) return request.method === "PATCH"
      ? updateFundraisingSource(sourceMatch[1], request, env)
      : methodNotAllowed("PATCH");
    const match = url.pathname.match(/^\/api\/admin\/campaigns\/([0-9a-f-]{36})$/i);
    if (match) {
      if (request.method === "PATCH") return updateCampaign(match[1], request, env);
      if (request.method === "DELETE") return archiveCampaign(match[1], env);
      return methodNotAllowed("PATCH", "DELETE");
    }
  }
  return json({ error: "Not found." }, 404);
}

export default {
  async fetch(request, env): Promise<Response> {
    const url = new URL(request.url);
    if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(request);
    try { return await routeApi(request, env); }
    catch (error) {
      console.error(JSON.stringify({ event: "api_request_failed", method: request.method, path: url.pathname,
        message: error instanceof Error ? error.message : String(error) }));
      return json({ error: "The request could not be completed. Please try again." }, 500);
    }
  },
} satisfies ExportedHandler<Env>;
