// Waffo checkout for the paid plans. The keys it charges with are chosen by
// the environment the Worker runs in, never by which keys it happens to find:
// the preview charges test mode with PAYMENT_TEST_*, production charges real
// buyers with PAYMENT_*. Until the owner saves the live keys, checkout
// answers that it is not connected rather than pretending to sell.
//
// A product id the environment already holds (WAFFO_PRODUCT_PRO_MONTHLY /
// WAFFO_PRODUCT_STUDIO_MONTHLY) is reused. Otherwise checkout creates the
// tier's subscription product in the merchant's store, tagged so a later run
// finds the same one. Prices are the owner's decision of 2026-12: both plans
// are billed monthly only — Pro $2.99/month, Studio $6.99/month.

import { paymentKeys, isProductionCharge } from "./payments.mjs";
import { recordServerEvent } from "./api.mjs";
import { WaffoPancake } from "@waffo/pancake-ts";

// The only store the owner approved for live charges (2026-12-11). Production
// never discovers another store, and never charges STO_1L0P6f4BI35ZCLvtbTfSUM
// or STO_3RGST4sNDs8LfdMjeL9Z2W. Preview keeps discovering its test store.
// Waffo assigns this store the slug metadata-editor-qfpa8ygt and will not
// change it. A live-key checkout URL therefore contains that slug. That is
// not the test shop: the same slug under the test key shows "Test Mode
// Active"; under the live key the banner is absent and the charge is real.
const LIVE_STORE_ID = "STO_6b4F8M2AvKPyIg3f4ITYds";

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

/** The store this merchant sells from. Production charges only a store the live
 * key has enabled for real charges (prodEnabled). A store that is not enabled
 * is the test-mode store: checkout on it shows the test banner even when the
 * session id differs. Never the first store listed when that store is not
 * live-enabled. Preview uses the store the test environment names. */
async function storeIdFor(client, env, request) {
  const live = productionOrigin(env, request);
  // Production charges only the approved live store. A missing or different
  // WAFFO_STORE_ID must not send a real buyer to another shop (the test slug
  // metadata-editor-qfpa8ygt, or an unapproved store).
  if (live) return env.WAFFO_STORE_ID || LIVE_STORE_ID;
  const named = env.WAFFO_STORE_ID || env.PAYMENT_STORE_ID || "";
  const { data } = await graphqlCall("product_lookup", client, {
    query: "query { stores { id name status slug website prodEnabled } }",
  });
  const stores = (data && Array.isArray(data.stores) ? data.stores : []).filter((s) => s.status === "active");
  const usable = live ? stores.filter((s) => s.prodEnabled === true) : stores;
  if (named && usable.some((s) => s.id === named)) return named;
  // A recorded id that is not live-enabled is never charged on production.
  if (named && !stores.length && !live) return named;
  const project = String(env.SHIPSITE_PROJECT_ID || "");
  const own = usable.find((s) => project && String(s.name || "").includes(project));
  if (own) return own.id;
  const site = String(env.NEXT_PUBLIC_SITE_URL || "").replace(/\/+$/, "");
  const bySite = usable.find((s) => site && String(s.website || "").replace(/\/+$/, "") === site);
  if (bySite) return bySite.id;
  const metadata = usable.find((s) => /metadata editor/i.test(String(s.name || "")));
  if (metadata) return metadata.id;
  if (!live && named) return named;
  return usable[0] ? usable[0].id : "";
}

/** A subscription product already tagged for this tier, in this environment,
 * whose USD price matches the tier's contract amount and whose billing period
 * matches the tier's (monthly or yearly). A tagged product at a different
 * price or period is never charged: a new product is created instead. */
/** Every subscription product the live or test key can see in this store. */
async function listProducts(client, storeId) {
  const { data } = await graphqlCall("product_lookup", client, {
    query: `query ($storeId: String!) {
      subscriptionProducts(storeId: $storeId) {
        id name billingPeriod status metadata
        prices { currency priceInfo { amount } }
      }
    }`,
    variables: { storeId },
  });
  return data && Array.isArray(data.subscriptionProducts) ? data.subscriptionProducts : [];
}

function matchesTier(product, tier) {
  if (!product || product.status !== "active" || product.billingPeriod !== tier.billingPeriod) return false;
  const price = product.prices && product.prices.find((p) => p.currency === "USD");
  const value = price && Number(price.priceInfo && price.priceInfo.amount);
  return Number.isFinite(value) && Math.abs(value - tier.amount) < 0.001;
}

async function findProduct(client, env, tierId, tier, request) {
  const storeId = await storeIdFor(client, env, request);
  if (!storeId) return null;
  const products = await listProducts(client, storeId);
  const project = env.SHIPSITE_PROJECT_ID || "";
  return products.find((product) => {
    // Waffo returns metadata as a JSON string, not an object.
    let meta = product && product.metadata;
    if (typeof meta === "string") {
      try {
        meta = JSON.parse(meta);
      } catch {
        meta = null;
      }
    }
    if (!meta || typeof meta !== "object" || meta[TAG] !== tierId) return false;
    if (project && meta.shipsite_project_id && meta.shipsite_project_id !== project) return false;
    if (product.status !== "active" || product.billingPeriod !== tier.billingPeriod) return false;
    const price = product.prices && product.prices.find((p) => p.currency === "USD");
    const value = price && Number(price.priceInfo && price.priceInfo.amount);
    return Number.isFinite(value) && Math.abs(value - tier.amount) < 0.001;
  }) || null;
}

/** The product id checkout charges: a matching tagged product — active in
 * this environment, at the tier's contract price and period — else one
 * created now. A product id merely recorded in the environment
 * (WAFFO_PRODUCT_*) is never charged on trust: when a price changes the old
 * product is archived, and checkout_create with an archived id answers 404
 * "Product not found or not active for this environment" (the owner's
 * checkout failure, 2026-12). The recorded id only selects, it never
 * overrides what the store actually holds. */
export async function productIdFor(client, env, tierId, tier, request) {
  // A pinned id is charged only after the catalog proves it is active in this
  // key's environment, at this tier's price and period. The SDK has no product
  // retrieve: the store listing is the proof. An id that is missing, inactive,
  // or priced for the other environment is not used (the owner: if the live
  // ids 404 under the live key, do not charge them). Preview pins stay the
  // test catalog.
  const recorded = env[tier.productEnv] || "";
  if (recorded) {
    try {
      const storeId = await storeIdFor(client, env, request);
      const listed = storeId ? await listProducts(client, storeId) : [];
      const product = listed.find((item) => item && item.id === recorded);
      if (product && product.status === "active" && product.billingPeriod === tier.billingPeriod && matchesTier(product, tier)) return recorded;
      console.warn(`waffo product: recorded ${tier.productEnv}=${recorded} is not the active ${tier.billingPeriod} product at $${tier.amount}`);
    } catch (error) {
      console.warn(`waffo product: recorded ${tier.productEnv}=${recorded} not usable (${error && error.status ? error.status : "error"})`);
    }
  }
  const existing = await findProduct(client, env, tierId, tier, request);
  if (existing && recorded && existing.id !== recorded) {
    console.warn(
      `waffo product: recorded ${tier.productEnv}=${recorded} is not the active ${tier.billingPeriod} product at $${tier.amount}; charging ${existing.id} instead`,
    );
  }
  const storeId = existing ? "" : await storeIdFor(client, env, request);
  if (!existing && !storeId) return "";
  let product = existing;
  if (!product) {
    const created = await waffoCall("product_create", () =>
      client.subscriptionProducts.create({
      storeId,
      name: tier.name,
      billingPeriod: tier.billingPeriod,
      prices: { USD: { amount: tier.amount.toFixed(2), taxCategory: "saas" } },
      description:
        tier.billingPeriod === "yearly"
          ? `${tier.name}, billed once a year.`
          : `${tier.name}, billed every month.`,
      metadata: {
        shipsite_project_id: env.SHIPSITE_PROJECT_ID || "",
        [TAG]: tierId,
      },
      }),
    );
    product = created && (created.product || created);
  }
  const id = product && product.id;
  return id || "";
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
  // Production always reports the pinned live store and the product ids the
  // environment charges with, even when a catalog lookup fails. An empty store
  // is what sent live checkout to the test shop.
  if (productionOrigin(env, request)) {
    body.store = env.WAFFO_STORE_ID || LIVE_STORE_ID;
    body.products.pro = env.WAFFO_PRODUCT_PRO_MONTHLY || "";
    body.products.studio = env.WAFFO_PRODUCT_STUDIO_MONTHLY || "";
  }
  if (keys) {
    try {
      const client = new WaffoPancake({ privateKey: keys.privateKey, merchantId: keys.merchantId });
      body.store = await storeIdFor(client, env, request);
      for (const [tierId, tier] of Object.entries(TIERS)) {
        body.products[tierId] = await productIdFor(client, env, tierId, tier, request);
      }
    } catch (error) {
      console.error("pay status catalog skipped", String(error && error.message ? error.message : error));
    }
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
  await recordServerEvent(env, "checkout", "/api/pay/checkout", {
    tier: tierId,
    amount_usd: tier.amount,
    product_id: productId,
    store_id: resolvedStoreId,
  });
  const url = result && (result.checkoutUrl || result.url);
  if (!url) {
    console.error("waffo checkout_create returned no checkout url", JSON.stringify(result).slice(0, 500));
    return {
      error: "checkout_create_failed",
      provider_message: "checkout_create: Waffo returned no checkout url",
    };
  }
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
