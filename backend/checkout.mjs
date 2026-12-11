// Waffo checkout for the paid plans. The keys it charges with are chosen by
// the environment the Worker runs in, never by which keys it happens to find:
// the preview charges test mode with PAYMENT_TEST_*, production charges real
// buyers with PAYMENT_*. Until the owner saves the live keys, checkout
// answers that it is not connected rather than pretending to sell.
//
// Store and product ids are hardcoded (SHARED_STORE_ID, PRODUCT_IDS). Env vars
// never override them, and checkout never creates a store or a product.
// Prices are the owner's decision of 2026-12: both plans are billed monthly
// only — Pro $2.99/month, Studio $6.99/month.

import { paymentKeys, isProductionCharge } from "./payments.mjs";
import { recordServerEvent } from "./api.mjs";
import { WaffoPancake } from "@waffo/pancake-ts";

// One approved store for preview and production (2026-12-11). Environment is
// decided by the key pair, never by a second store. Never discover a store,
// never create one, and never let WAFFO_STORE_ID or PAYMENT_STORE_ID override
// this id. Never charge STO_1L0P6f4BI35ZCLvtbTfSUM or STO_3RGST4sNDs8LfdMjeL9Z2W.
// Waffo assigns this store the slug metadata-editor-qfpa8ygt and will not
// change it. A checkout URL therefore contains that slug. That is not a test
// shop: the same slug under the test key shows "Test Mode Active"; under the
// live key the banner is absent and the charge is real.
const SHARED_STORE_ID = "STO_6b4F8M2AvKPyIg3f4ITYds";

// Product ids are hardcoded by environment. WAFFO_PRODUCT_* and any other env
// var must not override them, and checkout must not create products. Live ids
// are charged only with live keys; test ids only with test keys.
const PRODUCT_IDS = {
  live: {
    pro: "PROD_5KLPkPWPPQqiFVOrHwSB6Z",
    studio: "PROD_6KAATiDpV6jXblxojJ5zqU",
  },
  test: {
    pro: "PROD_5fIaVBaUrMV8KRJIaLaMf3",
    studio: "PROD_2Ht0wHLURxOegRKhVD6dEW",
  },
};

const TIERS = {
  pro: {
    productEnv: "WAFFO_PRODUCT_PRO_MONTHLY",
    name: "Metadata Editor Pro",
    amount: 2.99,
    billingPeriod: "monthly",
  },
  studio: {
    productEnv: "WAFFO_PRODUCT_STUDIO_MONTHLY",
    name: "Metadata Editor Studio",
    amount: 6.99,
    billingPeriod: "monthly",
  },
};

const TAG = "shipsite_tier_id";

function productionOrigin(env, request) {
  return isProductionCharge(env, request);
}

/** The one approved store, for preview and production alike. Always the same id. */
async function storeIdFor(_client, _env, _request) {
  // One approved store for preview and production. Never discover, never create,
  // never read WAFFO_STORE_ID or PAYMENT_STORE_ID.
  return SHARED_STORE_ID;
}

/** The product id checkout charges for this environment. Hardcoded. Never an
 * env var, never a newly created product. */
export async function productIdFor(_client, env, tierId, _tier, request) {
  // Hardcoded by environment. Env vars (WAFFO_PRODUCT_* included) never
  // override these ids, and this function never creates a product. Live ids
  // are returned only when production charges with live keys.
  const set = productionOrigin(env, request) ? PRODUCT_IDS.live : PRODUCT_IDS.test;
  return set[tierId] || "";
}

// One Waffo API failure must name the step it failed at, on the server log
// and in the answer the pricing page can read — never as raw provider output.
const TRANSIENT = (error) => {
  const status = error && typeof error.status === "number" ? error.status : 0;
  return !status || status === 429 || status >= 500;
};

/** Short, non-sensitive description of a Waffo failure: step, HTTP status,
 * first provider message. Never keys, buyer data or full response bodies. */
function providerMessage(step, error) {
  const status = error && typeof error.status === "number" ? error.status : "network";
  const first =
    error &&
    Array.isArray(error.errors) &&
    error.errors[0] &&
    typeof error.errors[0].message === "string"
      ? error.errors[0].message.slice(0, 140)
      : error && typeof error.message === "string"
        ? error.message.slice(0, 140)
        : "";
  return `${step}: status ${status}${first ? `: ${first}` : ""}`;
}

/** Runs one Waffo GraphQL query: logs a failure with its step, HTTP status and
 * response body server-side, retries once on a transient failure (network
 * error, 5xx/429 or an errors[] envelope), then throws a step-tagged error. */
async function graphqlCall(step, client, params) {
  return waffoCall(step, async () => {
    const result = await client.graphql.query(params);
    const failed =
      (result && typeof result.status === "number" && (result.status < 200 || result.status >= 300)) ||
      (result && Array.isArray(result.errors) && result.errors.length > 0);
    if (failed) {
      const error = new Error("graphql query failed");
      error.status = result && typeof result.status === "number" ? result.status : 0;
      error.errors = result && result.errors;
      throw error;
    }
    return result;
  });
}

/** Runs one Waffo call, logs a failure with its step, HTTP status and response
 * body server-side, retries once on a transient failure (network error or
 * 5xx/429), then throws a step-tagged error. */
async function waffoCall(step, fn) {
  const fail = (error, attempt) => {
    console.error(
      `waffo ${step} failed (attempt ${attempt})`,
      error && typeof error.status === "number" ? `status ${error.status}` : "network error",
      JSON.stringify(error && error.errors ? error.errors : String(error && error.message ? error.message : error)).slice(0, 800),
    );
    const tagged = new Error(providerMessage(step, error));
    tagged.code = `${step}_failed`;
    throw tagged;
  };
  try {
    return await fn();
  } catch (error) {
    if (!TRANSIENT(error)) return fail(error, 1);
    console.error(`waffo ${step} transient failure, retrying once`);
    try {
      return await fn();
    } catch (retryError) {
      return fail(retryError, 2);
    }
  }
}

/** Which key pair this environment charges with, and whether it is bound. */
export async function payStatus(env, request) {
  const keys = paymentKeys(env, request);
  const body = {
    keysBound: Boolean(keys),
    mode: keys ? keys.mode : "test",
    provider: env.PAYMENT_PROVIDER || "waffo",
    project: env.SHIPSITE_PROJECT_ID || "",
    store: "",
    products: { pro: "", studio: "" },
    siteRecords: [],
  };
  // Always the shared store and the hardcoded product ids for this environment.
  // A catalog lookup must not replace them with a discovered store or product,
  // and WAFFO_STORE_ID / WAFFO_PRODUCT_* must not override them.
  body.store = await storeIdFor(null, env, request);
  for (const [tierId, tier] of Object.entries(TIERS)) {
    body.products[tierId] = await productIdFor(null, env, tierId, tier, request);
  }
  if (env.DB) {
    try {
      const rows = await env.DB.prepare(
        "SELECT id, tier_id, amount_usd, created_at FROM shipsite_orders WHERE event_type IN ('order.completed','checkout.confirm','subscription.activated','subscription.payment_succeeded') ORDER BY created_at DESC LIMIT 20",
      ).all();
      body.siteRecords = ((rows && rows.results) || []).map((row) => ({
        orderRef: row.id,
        tier: row.tier_id,
        amountUsd: row.amount_usd,
        paidAt: row.created_at,
        siteRecorded: true,
      }));
    } catch (error) {
      console.error("pay status orders skipped", String(error && error.message ? error.message : error));
      body.siteRecords = [];
    }
  }
  return body;
}

/** Builds the Waffo customer portal link for one signed-in buyer: the buyer
 * manages and cancels their subscription there. Identity comes from the
 * Worker's own session, never from request parameters. */
export async function startPortal(env, email, request) {
  const keys = paymentKeys(env, request);
  if (!keys) return { error: "payments_not_connected" };
  const { WaffoPancake } = await import("@waffo/pancake-ts");
  const client = new WaffoPancake({ merchantId: keys.merchantId, privateKey: keys.privateKey });
  let storeId = "";
  try {
    storeId = await storeIdFor(client, env, request);
  } catch (error) {
    return { error: error && error.code ? error.code : "portal_store_lookup_failed", provider_message: error && error.message ? error.message : "" };
  }
  if (!storeId) return { error: "payments_not_connected" };
  let result = null;
  try {
    result = await waffoCall("portal_link", () =>
      client.auth.createCustomerPortalLink({ storeId, buyerIdentity: email }));
  } catch (error) {
    return {
      error: error && error.code ? error.code : "portal_link_failed",
      provider_message: error && error.message ? error.message : "Waffo portal link failed",
    };
  }
  const url = result && (result.portalUrl || result.url);
  if (!url) {
    console.error("waffo portal_link returned no portal url", JSON.stringify(result).slice(0, 500));
    return { error: "portal_link_failed", provider_message: "portal_link: Waffo returned no portal url" };
  }
  return { url };
}

/** Starts the hosted checkout for one tier. Answers the URL to send the buyer to. */
export async function startCheckout(env, tierId, buyer, origin = "", request) {
  const tier = TIERS[tierId];
  if (!tier) return { error: "unknown_plan" };
  const keys = paymentKeys(env, request);
  if (!keys) return { error: "payments_not_connected" };
  // The success redirect goes back to the origin the buyer is actually on
  // (request.url, passed by the route) so the preview's checkout returns to
  // the preview and production's to production; NEXT_PUBLIC_SITE_URL is only
  // a fallback for requests whose origin cannot be read.
  const base = String(origin || "").trim() || String(env.NEXT_PUBLIC_SITE_URL || "");
  let originBase = "";
  try {
    originBase = new URL(base).origin;
  } catch {
    originBase = "";
  }
  if (!originBase || originBase === "null") return { error: "site_url_missing" };
  const { WaffoPancake } = await import("@waffo/pancake-ts");
  const client = new WaffoPancake({ merchantId: keys.merchantId, privateKey: keys.privateKey });
  let productId = "";
  try {
    productId = await productIdFor(client, env, tierId, tier, request);
  } catch (error) {
    return { error: error && error.code ? error.code : "product_lookup_failed", provider_message: error && error.message ? error.message : "Waffo product lookup failed" };
  }
  if (!productId) return { error: "payments_not_connected" };
  // Prove which store the checkout is built in (ids only, never keys).
  let resolvedStoreId = "";
  try {
    resolvedStoreId = await storeIdFor(client, env, request);
  } catch (error) {
    console.error("waffo checkout_create store lookup for log failed", error && error.message ? error.message : error);
  }
  console.log(`waffo checkout_create: store=${resolvedStoreId || "auto"} product=${productId} tier=${tierId}`);
  let result = null;
  try {
    result = await waffoCall("checkout_create", () =>
	      client.checkout.anonymous.create({
	        productId,
	        currency: "USD",
	        buyerEmail: buyer.email || undefined,
	        successUrl: `${originBase}/?checkout=success&plan=${tierId}`,
        cancelUrl: `${originBase}/pricing/?abandoned=${tierId}`,
	        metadata: {
	          shipsite_project_id: env.SHIPSITE_PROJECT_ID || "",
	          shipsite_tier_id: tierId,
	          email: buyer.email || "",
	        },
	      }));
  } catch (error) {
    return {
      error: error && error.code ? error.code : "checkout_create_failed",
      provider_message:
        error && error.message ? error.message : "Waffo checkout creation failed",
    };
  }
  const url = result && (result.checkoutUrl || result.url);
  if (!url) {
    console.error("waffo checkout_create returned no checkout url", JSON.stringify(result).slice(0, 500));
    return {
      error: "checkout_create_failed",
      provider_message: "checkout_create: Waffo returned no checkout url",
    };
  }
  await recordServerEvent(env, "checkout", "/api/pay/checkout", {
    tier: tierId,
    plan_id: tierId,
    amount_usd: tier.amount,
    product_id: productId,
    store_id: resolvedStoreId,
  });
  await recordServerEvent(env, "checkout_open", "/api/pay/checkout", {
    tier: tierId,
    plan_id: tierId,
    amount_usd: tier.amount,
    product_id: productId,
  });
  await recordServerEvent(env, "checkout_started", "/api/pay/checkout", {
    tier: tierId,
    plan_id: tierId,
    amount_usd: tier.amount,
    product_id: productId,
    store_id: resolvedStoreId,
  });
  // The hosted page is about to open and is not yet paid. Recovery waits for
  // consent; this only records the unpaid checkout so a return can show the same plan.
  const { recordCheckoutAbandoned } = await import("./recovery.mjs");
  await recordCheckoutAbandoned(env, tierId, buyer && buyer.email);
  return { url };
}

/** Finds the signed-in buyer's newest completed paid order for a paid tier
 * (pro or studio) at the tier's contract amount, so a completed checkout can
 * grant the plan without relying only on the webhook (the preview's test
 * purchases may not fire it). Identity is the Worker's session email only —
 * never a request parameter. Answers { tier, orderId, periodEnd }, or
 * { tier: null } when no matching order exists. Never charges anything. */
export async function confirmCheckout(env, email, request) {
  const keys = paymentKeys(env, request);
  if (!keys) return { tier: null };
  const buyer = String(email || "").trim().toLowerCase();
  if (!buyer) return { tier: null };
  const { WaffoPancake } = await import("@waffo/pancake-ts");
  const client = new WaffoPancake({ merchantId: keys.merchantId, privateKey: keys.privateKey });
  let storeId = "";
  try {
    storeId = await storeIdFor(client, env, request);
  } catch (error) {
    console.error("waffo confirm_store_lookup failed", error && error.message ? error.message : error);
    return { tier: null };
  }
  if (!storeId) return { tier: null };
  let result = null;
  try {
    result = await graphqlCall("confirm_orders", client, {
      query: `query ($storeId: String!) {
        subscriptionOrders(storeId: $storeId) {
          id buyerEmail status billingPeriod createdAt
          priceSnapshot {
            currency
            regularPhase { total }
            specialPhase { total }
          }
          currentPeriodEnd
        }
      }`,
      variables: { storeId },
    });
  } catch (error) {
    console.error("waffo confirm_orders failed", error && error.message ? error.message : error);
    return { tier: null };
  }
  const data = result && result.data;
  const orders = data && Array.isArray(data.subscriptionOrders) ? data.subscriptionOrders : [];
  const PAID_STATUSES = new Set(["completed", "complete", "paid", "succeeded", "active"]);
  const candidates = orders
    .filter((order) => {
      if (!order) return false;
      const orderEmail = String(order.buyerEmail || "").trim().toLowerCase();
      if (!orderEmail || orderEmail !== buyer) return false;
      if (!PAID_STATUSES.has(String(order.status || "").toLowerCase())) return false;
      // The order's charge must match one of the paid tiers' contract amounts.
      const snapshot = order.priceSnapshot || {};
      const raw = (snapshot.regularPhase && snapshot.regularPhase.total) ??
        (snapshot.specialPhase && snapshot.specialPhase.total);
      const amount = Number(raw);
      return Object.keys(TIERS).some(
        (tierId) =>
          TIERS[tierId].billingPeriod === order.billingPeriod &&
          snapshot.currency === "USD" &&
          Number.isFinite(amount) &&
          Math.abs(amount - TIERS[tierId].amount) < 0.001,
      );
    })
    .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
  const order = candidates[0];
  if (!order) return { tier: null };
  const amount = Number(
    (order.priceSnapshot && order.priceSnapshot.regularPhase && order.priceSnapshot.regularPhase.total) ||
      (order.priceSnapshot && order.priceSnapshot.specialPhase && order.priceSnapshot.specialPhase.total),
  );
  const tier = Object.keys(TIERS).find(
    (tierId) =>
      TIERS[tierId].billingPeriod === order.billingPeriod &&
      Number.isFinite(amount) &&
      Math.abs(amount - TIERS[tierId].amount) < 0.001,
  );
  if (!tier) return { tier: null };
  return {
    tier,
    orderId: order.id,
    periodEnd: order.currentPeriodEnd || "",
  };
}
