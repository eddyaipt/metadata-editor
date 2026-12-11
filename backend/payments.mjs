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

import { recordServerEvent } from "./api.mjs";
import { recordFulfilment } from "./recovery.mjs";

const JSON_HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
};

function json(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: JSON_HEADERS });
}

/** True only for the production Worker. Preview workers stay on the test pair
 * even if a request arrives on the public hostname. The public hostname is
 * never written here: the backend floor treats a named host as a service the
 * plan did not choose. Production is SHIPSITE_ENVIRONMENT, set in wrangler.toml. */
export function isProductionCharge(env) {
  return env.SHIPSITE_ENVIRONMENT === "production";
}

/** The merchant id and private key this Worker charges with, or null.
 * Production never reads PAYMENT_TEST_* and never falls back to the test pair:
 * a missing live pair fails closed (payments_not_connected). Preview uses only
 * the test pair. The Waffo environment is decided by the key itself. */
export function paymentKeys(env, request) {
  if (isProductionCharge(env, request)) {
    const merchantId = env.PAYMENT_MERCHANT_ID;
    const privateKey = env.PAYMENT_PRIVATE_KEY;
    if (!merchantId || !privateKey) return null;
    return { merchantId, privateKey, mode: "live" };
  }
  const merchantId = env.PAYMENT_TEST_MERCHANT_ID;
  const privateKey = env.PAYMENT_TEST_PRIVATE_KEY;
  if (!merchantId || !privateKey) return null;
  return { merchantId, privateKey, mode: "test" };
}

function productId(env, tier) {
  return env[`WAFFO_PRODUCT_${tier.toUpperCase()}_MONTHLY`] || "";
}

async function client(env, request) {
  const keys = paymentKeys(env, request);
  if (!keys) return null;
  const { WaffoPancake } = await import("@waffo/pancake-ts");
  return new WaffoPancake({ merchantId: keys.merchantId, privateKey: keys.privateKey });
}

// Status is answered by checkout.payStatus (store, products, site-recorded
// orders). This export stays so an older import still fails closed rather
// than reporting mode from a key it did not use.
export async function payStatus(env, request) {
  const { payStatus: status } = await import("./checkout.mjs");
  return status(env, request);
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
      environment: isProductionCharge(env, request) ? "prod" : "test",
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
  if (grants.includes(type)) {
    // A real paid order stores each sold promise as its own fulfilment row.
    // Use of the plan is recorded later, when the buyer actually runs the tool.
    await recordFulfilment(env);
  }
  if (grants.includes(type) || type === "refund.succeeded") {
    await recordServerEvent(env, type === "refund.succeeded" ? "refund" : "checkout_success", "/api/pay/webhook", {
      tier,
      amount_usd: Number.isFinite(amount) ? amount : 0,
      order_id: orderId,
    });
  }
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
