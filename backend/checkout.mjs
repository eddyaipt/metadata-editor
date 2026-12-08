// Waffo checkout for the paid plans. The keys it charges with are chosen by
// the environment the Worker runs in, never by which keys it happens to find:
// the preview charges test mode with PAYMENT_TEST_*, production charges real
// buyers with PAYMENT_*. Until the owner saves the live keys, checkout
// answers that it is not connected rather than pretending to sell.
//
// A product id the environment already holds (WAFFO_PRODUCT_PRO_MONTHLY /
// WAFFO_PRODUCT_STUDIO_MONTHLY and the yearly pairs) is reused. Otherwise
// checkout creates the tier's subscription product in the merchant's store,
// tagged so a later run finds the same one. Prices are the owner's decision
// of 2026-12: Pro $2.99/month or $29/year, Studio $6.99/month or $69/year.

import { paymentKeys } from "./payments.mjs";

const TIERS = {
  pro: {
    productEnv: "WAFFO_PRODUCT_PRO_MONTHLY",
    name: "Metadata Editor Pro",
    amount: 2.99,
    billingPeriod: "monthly",
  },
  "pro-annual": {
    productEnv: "WAFFO_PRODUCT_PRO_ANNUAL",
    name: "Metadata Editor Pro (yearly)",
    amount: 29,
    billingPeriod: "yearly",
  },
  studio: {
    productEnv: "WAFFO_PRODUCT_STUDIO_MONTHLY",
    name: "Metadata Editor Studio",
    amount: 6.99,
    billingPeriod: "monthly",
  },
  "studio-annual": {
    productEnv: "WAFFO_PRODUCT_STUDIO_ANNUAL",
    name: "Metadata Editor Studio (yearly)",
    amount: 69,
    billingPeriod: "yearly",
  },
};

const TAG = "shipsite_tier_id";

/** The store this merchant sells from: the one the environment names, else the first. */
async function storeIdFor(client, env) {
  const named = env.WAFFO_STORE_ID || env.PAYMENT_STORE_ID;
  if (named) return named;
  const { data } = await graphqlCall("product_lookup", client, {
    query: "query { stores { id name status } }",
  });
  const stores = (data && Array.isArray(data.stores) ? data.stores : []).filter((s) => s.status === "active");
  return stores[0] ? stores[0].id : "";
}

/** A subscription product already tagged for this tier, in this environment,
 * whose USD price matches the tier's contract amount and whose billing period
 * matches the tier's (monthly or yearly). A tagged product at a different
 * price or period is never charged: a new product is created instead. */
async function findProduct(client, env, tierId, tier) {
  const storeId = await storeIdFor(client, env);
  if (!storeId) return null;
  const { data } = await graphqlCall("product_lookup", client, {
    query: `query ($storeId: String!) {
      subscriptionProducts(storeId: $storeId) {
        id name billingPeriod status metadata
        prices { currency priceInfo { amount } }
      }
    }`,
    variables: { storeId },
  });
  const products = data && Array.isArray(data.subscriptionProducts) ? data.subscriptionProducts : [];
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
export async function productIdFor(client, env, tierId, tier) {
  const recorded = env[tier.productEnv] || "";
  const existing = await findProduct(client, env, tierId, tier);
  if (existing && recorded && existing.id !== recorded) {
    console.warn(
      `waffo product: recorded ${tier.productEnv}=${recorded} is not the active ${tier.billingPeriod} product at $${tier.amount}; charging ${existing.id} instead`,
    );
  }
  const storeId = existing ? "" : await storeIdFor(client, env);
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
export function payStatus(env) {
  const keys = paymentKeys(env);
  return {
    keysBound: Boolean(keys),
    mode: keys ? keys.mode : "test",
    provider: env.PAYMENT_PROVIDER || "waffo",
  };
}

/** Builds the Waffo customer portal link for one signed-in buyer: the buyer
 * manages and cancels their subscription there. Identity comes from the
 * Worker's own session, never from request parameters. */
export async function startPortal(env, email) {
  const keys = paymentKeys(env);
  if (!keys) return { error: "payments_not_connected" };
  const { WaffoPancake } = await import("@waffo/pancake-ts");
  const client = new WaffoPancake({ merchantId: keys.merchantId, privateKey: keys.privateKey });
  let storeId = "";
  try {
    storeId = await storeIdFor(client, env);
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
export async function startCheckout(env, tierId, buyer) {
  const tier = TIERS[tierId];
  if (!tier) return { error: "unknown_plan" };
  const keys = paymentKeys(env);
  if (!keys) return { error: "payments_not_connected" };
  const origin = String(env.NEXT_PUBLIC_SITE_URL || "").replace(/\/+$/, "");
  if (!origin) return { error: "site_url_missing" };
  const { WaffoPancake } = await import("@waffo/pancake-ts");
  const client = new WaffoPancake({ merchantId: keys.merchantId, privateKey: keys.privateKey });
  let productId = "";
  try {
    productId = await productIdFor(client, env, tierId, tier);
  } catch (error) {
    return { error: error && error.code ? error.code : "product_lookup_failed", provider_message: error && error.message ? error.message : "Waffo product lookup failed" };
  }
  if (!productId) return { error: "payments_not_connected" };
  let result = null;
  try {
    result = await waffoCall("checkout_create", () =>
      client.checkout.anonymous.create({
        productId,
        currency: "USD",
        buyerEmail: buyer.email || undefined,
        successUrl: `${origin}/?checkout=success&plan=${tierId}`,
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
  return { url };
}

const TIER_RANK = { pro: 1, "pro-annual": 1, studio: 2, "studio-annual": 2 };
const ORDER_STATUS_OK = ["active", "paid", "completed", "trialing"];

/**
 * After a paid checkout, asks the provider for the buyer's own order and
 * grants the plan from it. The webhook is the primary grant path; this covers
 * the case where the webhook is late or missed while the buyer is already
 * back on the site (the owner's report: payment succeeded, plan stayed Free).
 * Identity comes from the Worker's own session, never a request parameter. */
export async function grantFromProvider(env, email) {
  const result = { granted: false, plan: null, status: null };
  const keys = paymentKeys(env);
  if (!keys || !email || !env.DB) return result;
  const lower = String(email).toLowerCase();
  try {
    const { WaffoPancake } = await import("@waffo/pancake-ts");
    const client = new WaffoPancake({ merchantId: keys.merchantId, privateKey: keys.privateKey });
    let storeId = "";
    try {
      storeId = await storeIdFor(client, env);
    } catch {
      return result;
    }
    if (!storeId) return result;

    // tier -> product id: the environment's recorded ids first, then the
    // store's tagged products, so a grant works whatever path recorded them.
    const tierByProduct = new Map();
    for (const [tierId, tier] of Object.entries(TIERS)) {
      const recorded = env[tier.productEnv] || "";
      if (recorded) tierByProduct.set(recorded, tierId);
    }
    try {
      const { data } = await graphqlCall("grant_products", client, {
        query: `query ($storeId: String!) {
          subscriptionProducts(storeId: $storeId) { id metadata }
        }`,
        variables: { storeId },
      });
      const products = data && Array.isArray(data.subscriptionProducts) ? data.subscriptionProducts : [];
      for (const product of products) {
        let meta = product && product.metadata;
        if (typeof meta === "string") {
          try {
            meta = JSON.parse(meta);
          } catch {
            meta = null;
          }
        }
        if (meta && typeof meta === "object" && typeof meta[TAG] === "string") {
          if (TIERS[meta[TAG]]) tierByProduct.set(product.id, meta[TAG]);
        }
      }
    } catch {
      // The product map stays at the recorded ids; the order lookup decides.
    }

    // The buyer's own subscription orders, newest first is not guaranteed, so
    // scan all and keep the best active order for this email.
    let orders = [];
    try {
      const { data } = await graphqlCall("grant_orders", client, {
        query: `query ($storeId: String!) {
          subscriptionOrders(storeId: $storeId) {
            id buyerEmail status subscriptionProduct { id }
          }
        }`,
        variables: { storeId },
      });
      orders = data && Array.isArray(data.subscriptionOrders) ? data.subscriptionOrders : [];
    } catch {
      return result;
    }

    let best = null;
    for (const order of orders) {
      if (!order) continue;
      const status = String(order.status || "").toLowerCase();
      if (!ORDER_STATUS_OK.includes(status)) continue;
      const buyer = String(order.buyerEmail || "").toLowerCase();
      if (!buyer || buyer !== lower) continue;
      const productId = order.subscriptionProduct && order.subscriptionProduct.id;
      const tierId = productId && tierByProduct.get(productId);
      if (!tierId) continue;
      if (!best || (TIER_RANK[tierId] || 0) > (TIER_RANK[best] || 0)) best = tierId;
    }
    if (!best) return result;

    // Upsert the grant, keeping a row that already names a higher tier.
    const now = new Date().toISOString();
    const existing = await env.DB.prepare(
      "SELECT tier, status FROM shipsite_subscriptions WHERE email = ?",
    )
      .bind(lower)
      .first();
    if (
      existing &&
      existing.status &&
      String(existing.status).toLowerCase() === "active" &&
      (TIER_RANK[existing.tier] || 0) >= (TIER_RANK[best] || 0)
    ) {
      result.granted = true;
      result.plan = String(existing.tier).replace(/-annual$/, "");
      result.status = String(existing.status);
      return result;
    }
    await env.DB.prepare(
      `INSERT INTO shipsite_subscriptions (email, tier, status, provider, current_period_end, updated_at)
       VALUES (?, ?, 'active', 'waffo', ?, ?)
       ON CONFLICT(email) DO UPDATE SET tier = excluded.tier, status = excluded.status,
         provider = 'waffo', updated_at = excluded.updated_at`,
    )
      .bind(lower, best, now, now)
      .run();
    result.granted = true;
    result.plan = String(best).replace(/-annual$/, "");
    result.status = "active";
    return result;
  } catch (error) {
    console.error(
      "grant_from_provider failed",
      String(error && error.message ? error.message : error).slice(0, 300),
    );
    return result;
  }
}
