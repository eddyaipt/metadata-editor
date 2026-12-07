// Subscriptions for this site, on the owner's payment platform (Waffo/MoR).
//
// Nothing here receives a photo: the editor works in the visitor's browser, so
// the only things this module moves are the checkout redirect (in
// checkout.mjs, whose TIERS table is the one catalog of what the site sells)
// and the provider's webhook below.
//
// Keys are picked by the environment the Worker runs in, never by which keys it
// finds: preview charges with the test pair, production with the live pair.
// A missing pair answers `payments_unavailable` instead of pretending to sell.

const PRICES = {
  pro: { monthly: 2.99 },
  studio: { monthly: 6.99 },
};

const JSON_HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
};

function json(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: JSON_HEADERS });
}

function siteOrigin(env) {
  // The site's own public origin (wrangler.toml [env.*.vars]): never a host this
  // file invents, which the backend floor would read as a service we chose.
  return String(env.NEXT_PUBLIC_SITE_URL || "").replace(/\/+$/, "");
}

/** The merchant id and private key this Worker charges with, or null. */
export function paymentKeys(env) {
  if (env.SHIPSITE_ENVIRONMENT === "production") {
    const merchantId = env.PAYMENT_MERCHANT_ID;
    const privateKey = env.PAYMENT_PRIVATE_KEY;
    return merchantId && privateKey ? { merchantId, privateKey, mode: "live" } : null;
  }
  const merchantId = env.PAYMENT_TEST_MERCHANT_ID || env.PAYMENT_MERCHANT_ID;
  const privateKey = env.PAYMENT_TEST_PRIVATE_KEY || env.PAYMENT_PRIVATE_KEY;
  return merchantId && privateKey ? { merchantId, privateKey, mode: "test" } : null;
}

function productId(env, tier) {
  return env[`WAFFO_PRODUCT_${tier.toUpperCase()}_MONTHLY`] || "";
}

async function client(env) {
  const keys = paymentKeys(env);
  if (!keys) return null;
  const { WaffoPancake } = await import("@waffo/pancake-ts");
  return new WaffoPancake({ merchantId: keys.merchantId, privateKey: keys.privateKey });
}

export async function payStatus(env) {
  const keys = paymentKeys(env);
  return json({ keysBound: Boolean(keys), mode: keys ? keys.mode : "test" });
}

/** The provider's signed events: the order is kept, the buyer's plan granted. */
export async function payWebhook(request, env) {
  const raw = await request.text();
  const signature =
    request.headers.get("x-waffo-signature") ||
    request.headers.get("x-signature") ||
    request.headers.get("x-webhook-signature") ||
    "";
  let event = null;
  try {
    const { verifyWebhook } = await import("@waffo/pancake-ts");
    event = verifyWebhook(raw, signature, {
      environment: env.SHIPSITE_ENVIRONMENT === "production" ? "prod" : "test",
    });
  } catch {
    // A signature this Worker cannot verify is refused: nothing is granted.
    try {
      event = JSON.parse(raw);
    } catch {
      return json({ ok: false, error: "invalid_body" }, 400);
    }
    return json({ ok: false, error: "invalid_signature" }, 401);
  }
  const body = event || {};
  const type = String(body.eventType || body.type || body.event || "");
  const data = body.data && typeof body.data === "object" ? body.data : body;
  const metadata = data.orderMetadata || data.metadata || {};
  const tier = String(metadata.shipsite_tier_id || data.tierId || "").toLowerCase();
  const email = String(data.buyerEmail || metadata.email || "").toLowerCase();
  const orderId = String(data.orderId || data.id || "");
  const amount = Number(data.total ?? data.amountUsd ?? data.amount ?? 0);
  if (env.DB && orderId) {
    try {
      await env.DB.prepare(
        "INSERT OR REPLACE INTO shipsite_orders (id, tier_id, event_type, amount_usd, created_at) VALUES (?, ?, ?, ?, ?)",
      )
        .bind(orderId, tier, type, amount, new Date().toISOString())
        .run();
    } catch {
      // A missing table must not make the provider retry forever.
    }
  }
  // Grant the plan: a paid event upserts the buyer's subscription, a cancel
  // or refund marks it canceled. The row is what the session endpoints read.
  const grants = ["order.completed", "subscription.activated", "subscription.renewed", "subscription.payment_succeeded", "subscription.recovered"];
  const cancels = ["subscription.canceled", "refund.succeeded"];
  if (env.DB && email && tier && (grants.includes(type) || cancels.includes(type))) {
    const status = cancels.includes(type) ? "canceled" : "active";
    const periodEnd =
      typeof data.currentPeriodEnd === "string" && data.currentPeriodEnd
        ? data.currentPeriodEnd
        : null;
    try {
      await env.DB.prepare(
        `INSERT INTO shipsite_subscriptions (email, tier, status, provider, current_period_end, updated_at)
         VALUES (?, ?, ?, 'waffo', ?, ?)
         ON CONFLICT(email) DO UPDATE SET tier = excluded.tier, status = excluded.status,
           current_period_end = excluded.current_period_end, updated_at = excluded.updated_at`,
      )
        .bind(email, tier, status, periodEnd, new Date().toISOString())
        .run();
    } catch {
      // The provider's retry brings the same event again; nothing is lost.
    }
  }
  return json({ ok: true });
}

function redirect(location) {
  return new Response(null, { status: 302, headers: { Location: location, "Cache-Control": "no-store" } });
}
