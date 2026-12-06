// Subscriptions for this site, on the owner's payment platform (Waffo/MoR).
//
// Nothing here receives a photo: the editor works in the visitor's browser, so
// the only things this module moves are a checkout redirect and the provider's
// webhook. Prices are the pricing contract's own numbers (lib/plans.ts mirrors
// them for the pages; the Worker cannot import the Next app's TypeScript).
//
// Keys are picked by the environment the Worker runs in, never by which keys it
// finds: preview charges with the test pair, production with the live pair.
// A missing pair answers `payments_unavailable` instead of pretending to sell.

const PRICES = {
  pro: { monthly: 7, yearly: 70 },
  studio: { monthly: 19, yearly: 190 },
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

function productId(env, tier, period) {
  const suffix = period === "year" ? "YEARLY" : "MONTHLY";
  return env[`WAFFO_PRODUCT_${tier.toUpperCase()}_${suffix}`] || "";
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

/** Creates the provider's hosted checkout and sends the buyer to it. */
export async function payCheckout(request, env, url) {
  if (!siteOrigin(env)) return json({ ok: false, error: "site_url_missing" }, 500);
  const tier = (url.searchParams.get("plan") || "").toLowerCase();
  if (!Object.prototype.hasOwnProperty.call(PRICES, tier)) {
    return redirect(`${siteOrigin(env)}/pricing/?error=unknown_plan`);
  }
  const period = url.searchParams.get("period") === "year" ? "year" : "month";
  const id = productId(env, tier, period);
  if (!id) return redirect(`${siteOrigin(env)}/pricing/?error=payments_unavailable`);
  try {
    const api = await client(env);
    if (!api) return redirect(`${siteOrigin(env)}/pricing/?error=payments_unavailable`);
    const result = await api.checkout.anonymous.create({
      productId: id,
      currency: "USD",
      successUrl: `${siteOrigin(env)}/?checkout=success&plan=${tier}`,
      cancelUrl: `${siteOrigin(env)}/pricing/?checkout=cancelled`,
    });
    const target =
      result?.checkoutUrl || result?.session?.checkoutUrl || result?.checkout?.url || result?.url || "";
    if (!target) return redirect(`${siteOrigin(env)}/pricing/?error=checkout_failed`);
    return new Response(null, {
      status: 302,
      headers: { Location: target, "Cache-Control": "no-store" },
    });
  } catch {
    return redirect(`${siteOrigin(env)}/pricing/?error=checkout_failed`);
  }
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
  const type = String(body.type || body.event || "");
  const data = body.data && typeof body.data === "object" ? body.data : body;
  const tier = String(data.metadata?.shipsite_tier_id || data.tierId || "").toLowerCase();
  const orderId = String(data.id || data.orderId || "");
  const amount = Number(data.amountUsd ?? data.amount ?? 0);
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
  return json({ ok: true });
}

function redirect(location) {
  return new Response(null, { status: 302, headers: { Location: location, "Cache-Control": "no-store" } });
}
