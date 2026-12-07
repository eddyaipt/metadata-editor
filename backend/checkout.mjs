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
    const meta = product && product.metadata;
    if (!meta || meta[TAG] !== tierId) return false;
    if (project && meta.shipsite_project_id && meta.shipsite_project_id !== project) return false;
    if (product.status !== "active" || product.billingPeriod !== tier.billingPeriod) return false;
    const price = product.prices && product.prices.find((p) => p.currency === "USD");
    const value = price && Number(price.priceInfo && price.priceInfo.amount);
    return Number.isFinite(value) && Math.abs(value - tier.amount) < 0.001;
  }) || null;
}

/** The product id checkout charges: the environment's recorded id for the
 * tier (set when the products were created on the platform), else a matching
 * tagged product, else one created now. `fresh` skips the recorded id, for
 * the fallback when a recorded id turns out not to be active in this
 * environment. */
async function productIdFor(client, env, tierId, tier, fresh) {
  const recorded = env[tier.productEnv] || "";
  if (recorded && !fresh) return recorded;
  const existing = await findProduct(client, env, tierId, tier);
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
  // True when the provider refuses the product: HTTP 404 or a message saying
  // the product is not found or not active in this environment.
  const productNotFound = (error) => {
    const status = error && typeof error.status === "number" ? error.status : 0;
    if (status === 404) return true;
    const message = error && error.message ? String(error.message) : "";
    return /product (not found|.*not active)/i.test(message);
  };
  let recordedId = env[tier.productEnv] || "";
  let productId = "";
  try {
    productId = await productIdFor(client, env, tierId, tier);
  } catch (error) {
    return { error: error && error.code ? error.code : "product_lookup_failed", provider_message: error && error.message ? error.message : "Waffo product lookup failed" };
  }
  if (!productId) return { error: "payments_not_connected" };
  const createCheckout = (id) =>
    waffoCall("checkout_create", () =>
      client.checkout.anonymous.create({
        productId: id,
        currency: "USD",
        buyerEmail: buyer.email || undefined,
        successUrl: `${origin}/?checkout=success&plan=${tierId}`,
        metadata: {
          shipsite_project_id: env.SHIPSITE_PROJECT_ID || "",
          shipsite_tier_id: tierId,
          email: buyer.email || "",
        },
      }));
  let result = null;
  try {
    result = await createCheckout(productId);
  } catch (error) {
    // The recorded product id can go stale (archived or created in another
    // environment). When checkout_create refuses it, look up or create a
    // matching tagged product in the environment we are charging and retry
    // once with that id. A retry that also fails still names checkout_create.
    if (recordedId && productId === recordedId && productNotFound(error)) {
      console.error(`waffo checkout_create: recorded ${tier.productEnv} id not usable, falling back to find/create`);
      let fallbackId = "";
      try {
        fallbackId = await productIdFor(client, env, tierId, tier, true);
      } catch (fallbackError) {
        return { error: fallbackError && fallbackError.code ? fallbackError.code : "product_lookup_failed", provider_message: fallbackError && fallbackError.message ? fallbackError.message : "Waffo product lookup failed" };
      }
      if (fallbackId) {
        try {
          result = await createCheckout(fallbackId);
        } catch (retryError) {
          return {
            error: retryError && retryError.code ? retryError.code : "checkout_create_failed",
            provider_message:
              retryError && retryError.message ? retryError.message : "Waffo checkout creation failed",
          };
        }
      }
    }
    if (!result) {
      return {
        error: error && error.code ? error.code : "checkout_create_failed",
        provider_message:
          error && error.message ? error.message : "Waffo checkout creation failed",
      };
    }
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
