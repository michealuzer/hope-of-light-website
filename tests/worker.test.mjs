import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";

import worker from "../src/worker.ts";

const env = {
  STRIPE_SECRET_KEY: "rk_test_placeholder",
  ASSETS: {
    fetch: async () => new Response("asset"),
  },
};

function donationRequest(amount, headers = {}) {
  return new Request("https://hopeoflifeinternational.org/api/create-checkout-session", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: "https://hopeoflifeinternational.org",
      ...headers,
    },
    body: JSON.stringify({ amount }),
  });
}

test("creates a one-time USD Stripe Checkout Session", async () => {
  const originalFetch = globalThis.fetch;
  let stripeRequest;

  globalThis.fetch = async (input, init) => {
    stripeRequest = { input, init };
    return Response.json({ url: "https://checkout.stripe.com/c/pay/test-session" });
  };

  try {
    const response = await worker.fetch(donationRequest(5_000), env);
    const result = await response.json();
    const stripeBody = new URLSearchParams(stripeRequest.init.body);

    assert.equal(response.status, 200);
    assert.equal(result.url, "https://checkout.stripe.com/c/pay/test-session");
    assert.equal(stripeRequest.input, "https://api.stripe.com/v1/checkout/sessions");
    assert.equal(stripeRequest.init.method, "POST");
    assert.match(stripeRequest.init.headers.Authorization, /^Basic /);
    assert.equal(stripeRequest.init.headers["Stripe-Version"], "2026-10-28.endive");
    assert.equal(stripeBody.get("mode"), "payment");
    assert.equal(stripeBody.get("submit_type"), "donate");
    assert.equal(stripeBody.get("line_items[0][price_data][currency]"), "usd");
    assert.equal(stripeBody.get("line_items[0][price_data][unit_amount]"), "5000");
    assert.equal(stripeBody.get("line_items[0][quantity]"), "1");
    assert.equal(stripeBody.get("success_url"), "https://hopeoflifeinternational.org/donate/?donation=success#donation-form");
    assert.equal(stripeBody.get("cancel_url"), "https://hopeoflifeinternational.org/donate/?donation=cancelled#donation-form");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("rejects amounts outside the configured donation range", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    throw new Error("Stripe must not be called for invalid input");
  };

  try {
    for (const amount of [499, 1_000_001, 5_000.5, "5000", null]) {
      const response = await worker.fetch(donationRequest(amount), env);
      assert.equal(response.status, 400);
    }
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("rejects cross-origin checkout requests", async () => {
  const response = await worker.fetch(
    donationRequest(5_000, { Origin: "https://attacker.example" }),
    env,
  );

  assert.equal(response.status, 403);
});

test("rejects non-Stripe checkout redirect URLs", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => Response.json({ url: "https://attacker.example/checkout" });

  try {
    const response = await worker.fetch(donationRequest(5_000), env);
    assert.equal(response.status, 502);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("returns explicit API route errors", async () => {
  const methodResponse = await worker.fetch(
    new Request("https://hopeoflifeinternational.org/api/create-checkout-session"),
    env,
  );
  const missingResponse = await worker.fetch(
    new Request("https://hopeoflifeinternational.org/api/missing"),
    env,
  );

  assert.equal(methodResponse.status, 405);
  assert.equal(methodResponse.headers.get("Allow"), "POST");
  assert.equal(missingResponse.status, 404);
});

test("attaches an active campaign to Stripe Checkout", async () => {
  const originalFetch = globalThis.fetch;
  let stripeBody;
  globalThis.fetch = async (_input, init) => {
    stripeBody = new URLSearchParams(init.body);
    return Response.json({ url: "https://checkout.stripe.com/c/pay/campaign-session" });
  };
  const campaignEnv = {
    ...env,
    DB: {
      prepare() {
        return {
          bind() {
            return { first: async () => ({ id: "campaign-1", slug: "school-library", title: "School Library", currency: "usd" }) };
          },
        };
      },
    },
  };

  try {
    const response = await worker.fetch(new Request("https://hopeoflifeinternational.org/api/create-checkout-session", {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "https://hopeoflifeinternational.org" },
      body: JSON.stringify({
        amount: 7_500,
        campaignSlug: "school-library",
        returnPath: "/fundraiser/school-library/donate/",
        publicName: "Grace K.",
        showName: true,
      }),
    }), campaignEnv);

    assert.equal(response.status, 200);
    assert.equal(stripeBody.get("metadata[campaign_id]"), "campaign-1");
    assert.equal(stripeBody.get("metadata[campaign_slug]"), "school-library");
    assert.equal(stripeBody.get("line_items[0][price_data][product_data][name]"), "Donation: School Library");
    assert.equal(stripeBody.get("metadata[public_name]"), "Grace K.");
    assert.equal(stripeBody.get("metadata[show_name]"), "true");
    assert.equal(stripeBody.get("success_url"), "https://hopeoflifeinternational.org/fundraiser/school-library/donate/?donation=success&campaign=school-library#donation-form");
    assert.equal(stripeBody.get("cancel_url"), "https://hopeoflifeinternational.org/fundraiser/school-library/donate/?donation=cancelled&campaign=school-library#donation-form");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("requires a public display name only when donor visibility is selected", async () => {
  const campaignEnv = {
    ...env,
    DB: { prepare: () => ({ bind: () => ({ first: async () => ({ id: "campaign-1", slug: "school-library", title: "School Library", currency: "usd" }) }) }) },
  };
  const response = await worker.fetch(new Request("https://hopeoflifeinternational.org/api/create-checkout-session", {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: "https://hopeoflifeinternational.org" },
    body: JSON.stringify({ amount: 5_000, campaignSlug: "school-library", showName: true }),
  }), campaignEnv);
  assert.equal(response.status, 400);
});

test("returns privacy-safe public campaign donations", async () => {
  const publicEnv = {
    ...env,
    DB: {
      prepare(sql) {
        assert.match(sql, /CASE WHEN d\.is_anonymous/);
        return { bind: (slug, limit) => ({ all: async () => ({
          results: [{ name: "Anonymous", amount_cents: 5000, currency: "usd", created_at: "2026-11-01T10:00:00.000Z" }],
          slug,
          limit,
        }) }) };
      },
    },
  };
  const response = await worker.fetch(new Request("https://hopeoflifeinternational.org/api/campaigns/school-library/donations?sort=top&limit=10"), publicEnv);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { donations: [{
    name: "Anonymous", amountCents: 5000, currency: "usd", createdAt: "2026-11-01T10:00:00.000Z",
  }] });
});

test("does not accept an unrelated checkout return path", async () => {
  const originalFetch = globalThis.fetch;
  let stripeBody;
  globalThis.fetch = async (_input, init) => {
    stripeBody = new URLSearchParams(init.body);
    return Response.json({ url: "https://checkout.stripe.com/c/pay/campaign-session" });
  };
  const campaignEnv = {
    ...env,
    DB: {
      prepare() {
        return {
          bind() {
            return { first: async () => ({ id: "campaign-1", slug: "school-library", title: "School Library", currency: "usd" }) };
          },
        };
      },
    },
  };

  try {
    await worker.fetch(new Request("https://hopeoflifeinternational.org/api/create-checkout-session", {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "https://hopeoflifeinternational.org" },
      body: JSON.stringify({ amount: 7_500, campaignSlug: "school-library", returnPath: "https://attacker.example/" }),
    }), campaignEnv);

    assert.equal(stripeBody.get("success_url"), "https://hopeoflifeinternational.org/donate/?donation=success&campaign=school-library#donation-form");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("protects campaign management with an administrator token", async () => {
  const response = await worker.fetch(new Request("https://hopeoflifeinternational.org/api/admin/campaigns", {
    headers: { Authorization: "Bearer wrong-token", Origin: "https://hopeoflifeinternational.org" },
  }), { ...env, ADMIN_API_TOKEN: "correct-token" });

  assert.equal(response.status, 401);
  assert.equal(response.headers.get("WWW-Authenticate"), "Bearer");
});

test("verifies Stripe signatures and records completed donations idempotently", async () => {
  const webhookSecret = "whsec_test_secret";
  const payload = JSON.stringify({
    id: "evt_test_1",
    type: "checkout.session.completed",
    data: { object: {
      id: "cs_test_1",
      amount_total: 5_000,
      currency: "usd",
      payment_status: "paid",
      payment_intent: "pi_test_1",
      livemode: true,
      metadata: {
        campaign_id: "campaign-1", campaign_slug: "school-library", source: "website",
        public_name: "A. Donor", show_name: "true",
      },
      customer_details: { email: "donor@example.com", name: "A Donor" },
    } },
  });
  const timestamp = Math.floor(Date.now() / 1000);
  const signature = createHmac("sha256", webhookSecret).update(`${timestamp}.${payload}`).digest("hex");
  const statements = [];
  let sentEmail;
  const webhookEnv = {
    ...env,
    STRIPE_WEBHOOK_SECRET: webhookSecret,
    DB: {
      prepare(sql) {
        if (sql.includes("FROM donation_notification_routes")) {
          return { bind: () => ({ first: async () => ({
            id: "medical-treatment-fundraiser-email",
            label: "Help for Medical Treatment",
            recipient_email: "savelife130@gmail.com",
          }) }) };
        }
        if (sql.includes("SET status = 'sending'")) {
          return { bind: () => ({ first: async () => ({ donation_id: "cs_test_1" }) }) };
        }
        if (sql.includes("SET status = 'sent'") || sql.includes("SET status = 'failed'")) {
          return { bind: (...values) => ({ run: async () => ({ success: true, values }) }) };
        }
        return {
          bind(...values) {
            const statement = { sql, values };
            statements.push(statement);
            return statement;
          },
        };
      },
      async batch(batchStatements) {
        assert.equal(batchStatements.length, 3);
        return [{ success: true }, { success: true }];
      },
    },
    EMAIL: {
      async send(message) {
        sentEmail = message;
        return { messageId: "email_test_1" };
      },
    },
  };
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input) => {
    assert.match(String(input), /\/v1\/payment_intents\/pi_test_1/);
    return Response.json({
      id: "pi_test_1",
      latest_charge: {
        id: "ch_test_1",
        payment_method_details: { type: "card", card: { brand: "visa", last4: "4242" } },
        balance_transaction: {
          id: "txn_test_1", amount: 5_000, fee: 175, net: 4_825, currency: "usd",
          status: "pending", fee_details: [{ amount: 175, currency: "usd", description: "Stripe processing fee" }],
        },
      },
    });
  };
  let response;
  try {
    response = await worker.fetch(new Request("https://hopeoflifeinternational.org/api/stripe/webhook", {
      method: "POST",
      headers: { "Stripe-Signature": `t=${timestamp},v1=${signature}` },
      body: payload,
    }), webhookEnv);
  } finally {
    globalThis.fetch = originalFetch;
  }

  assert.equal(response.status, 200);
  assert.match(statements[0].sql, /INSERT OR IGNORE INTO donations/);
  assert.equal(statements[0].values[0], "cs_test_1");
  assert.equal(statements[0].values[1], "campaign-1");
  assert.equal(statements[0].values[7], "website_campaign");
  assert.equal(statements[0].values[8], "campaign-1");
  assert.equal(statements[0].values[10], "A. Donor");
  assert.equal(statements[0].values[11], 0);
  assert.match(statements[1].sql, /donation_notification_deliveries/);
  assert.match(statements[2].sql, /INSERT OR IGNORE INTO stripe_events/);
  assert.equal(sentEmail.to, "savelife130@gmail.com");
  assert.equal(sentEmail.from.email, "donations@hopeoflifeinternational.org");
  assert.match(sentEmail.subject, /\$48\.25 net/);
  assert.match(sentEmail.text, /Gross donation: \$50\.00/);
  assert.match(sentEmail.text, /Processing charges: \$1\.75/);
  assert.match(sentEmail.text, /Net received: \$48\.25/);
  assert.match(sentEmail.text, /VISA ending in 4242/);
  assert.match(sentEmail.text, /Payment reference: pi_test_1/);
  assert.doesNotMatch(sentEmail.text, /Checkout session|Charge:|Balance transaction/);
  assert.match(sentEmail.html, /Payment received/);
  assert.match(sentEmail.html, /Hope of Light International Foundation/);
  assert.match(sentEmail.html, /Net received/);
  assert.doesNotMatch(sentEmail.html, /Transaction references|Checkout session|Balance transaction/);
  assert.doesNotMatch(sentEmail.html, /<img\b/i);
  assert.doesNotMatch(sentEmail.text, /Balance status|Stripe Dashboard|dashboard\.stripe\.com/);
  assert.doesNotMatch(sentEmail.html, /Balance status|dashboard\.stripe\.com|View this payment in Stripe/);
});

test("records each Stripe Payment Link as a distinct fundraising source", async () => {
  const webhookSecret = "whsec_payment_link_test";
  const payload = JSON.stringify({
    id: "evt_link_1",
    type: "checkout.session.completed",
    data: { object: {
      id: "cs_link_1",
      amount_total: 12_500,
      currency: "usd",
      payment_status: "paid",
      payment_link: "plink_social123",
      metadata: {},
      customer_details: { email: "supporter@example.com" },
    } },
  });
  const timestamp = Math.floor(Date.now() / 1000);
  const signature = createHmac("sha256", webhookSecret).update(`${timestamp}.${payload}`).digest("hex");
  const statements = [];
  const linkEnv = {
    ...env,
    STRIPE_WEBHOOK_SECRET: webhookSecret,
    DB: {
      prepare(sql) {
        return {
          bind(...values) {
            if (sql.includes("SELECT label, campaign_id FROM fundraising_sources")) {
              return { first: async () => ({ label: "Instagram bio link", campaign_id: "campaign-2" }) };
            }
            if (sql.includes("FROM donation_notification_routes")) {
              return { first: async () => null };
            }
            const statement = { sql, values };
            statements.push(statement);
            return statement;
          },
        };
      },
      async batch(batchStatements) {
        assert.equal(batchStatements.length, 3);
        return batchStatements.map(() => ({ success: true }));
      },
    },
    EMAIL: { send: async () => { throw new Error("Payment Links must not send the fundraiser email."); } },
  };

  const response = await worker.fetch(new Request("https://hopeoflifeinternational.org/api/stripe/webhook", {
    method: "POST",
    headers: { "Stripe-Signature": `t=${timestamp},v1=${signature}` },
    body: payload,
  }), linkEnv);

  assert.equal(response.status, 200);
  const sourceInsert = statements.find((statement) => statement.sql.includes("fundraising_sources"));
  const donationInsert = statements.find((statement) => statement.sql.includes("INTO donations"));
  assert.equal(sourceInsert.values[0], "plink_social123");
  assert.equal(donationInsert.values[1], "campaign-2");
  assert.equal(donationInsert.values[7], "stripe_payment_link");
  assert.equal(donationInsert.values[8], "plink_social123");
  assert.equal(donationInsert.values[9], "Instagram bio link");
});
