// Waffo checkout for the paid plans. The keys it charges with are chosen by
// the environment the Worker runs in, never by which keys it happens to find:
// the preview charges test mode with PAYMENT_TEST_*, production charges real
// buyers with PAYMENT_*. Until the owner saves the live keys, checkout
// answers that it is not connected rather than pretending to sell.
//
// A product id the environment already holds (WAFFO_PRODUCT_PRO_MONTHLY /
// WAFFO_PRODUCT_STUDIO_MONTHLY) is reused. Otherwise checkout creates the
// monthly subscription product in the merchant's store, tagged so a later run
// finds the same one, and remembers its id in KV when KV is bound. Billing is
// per the pricing contract.

import { paymentKeys } from "./payments.mjs";

const TIERS = {
  pro: { productEnv: "WAFFO_PRODUCT_PRO_MONTHLY", name: "Metadata Editor Pro", amount: 2.99 },
  studio: { productEnv: "WAFFO_PRODUCT_STUDIO_MONTHLY", name: "Metadata Editor Studio", amount: 6.99 },
};

const TAG = "shipsite_tier_id";

/** The store this merchant sells from: the one the environment names, else the first. */
async function storeIdFor(client, env) {
  const named = env.WAFFO_STORE_ID || env.PAYMENT_STORE_ID;
  if (named) return named;
  const { data } = await client.graphql.query({ query: "query { stores { id name status } }" });
  const stores = (data && Array.isArray(data.stores) ? data.stores : []).filter((s) => s.status === "active");
  return stores[0] ? stores[0].id : "";
}

/** A subscription product already tagged for this tier, in this environment,
 * whose USD price matches the tier's contract amount. A tagged product at a
 * different price (a price changed since) is never charged: a new product is
 * created instead. */
async function findProduct(client, env, tierId, amount) {
  const storeId = await storeIdFor(client, env);
  if (!storeId) return null;
  const { data } = await client.graphql.query({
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
    if (product.status !== "active" || product.billingPeriod !== "monthly") return false;
    const price = product.prices && product.prices.find((p) => p.currency === "USD");
    const value = price && Number(price.priceInfo && price.priceInfo.amount);
    return Number.isFinite(value) && Math.abs(value - amount) < 0.001;
  }) || null;
}

/** The product id checkout charges: a matching tagged product, else one created now. */
async function productIdFor(client, env, tierId, tier) {
  const existing = await findProduct(client, env, tierId, tier.amount);
  const storeId = existing ? "" : await storeIdFor(client, env);
  if (!existing && !storeId) return "";
  let product = existing;
  if (!product) {
    const created = await client.subscriptionProducts.create({
      storeId,
      name: tier.name,
      billingPeriod: "monthly",
      prices: { USD: { amount: tier.amount.toFixed(2), taxCategory: "saas" } },
      description: `${tier.name}, billed every month.`,
      metadata: {
        shipsite_project_id: env.SHIPSITE_PROJECT_ID || "",
        [TAG]: tierId,
      },
    });
    product = created && (created.product || created);
  }
  const id = product && product.id;
  return id || "";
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
  let productId = "";
  try {
    productId = await productIdFor(client, env, tierId, tier);
  } catch {
    return { error: "checkout_failed" };
  }
  if (!productId) return { error: "payments_not_connected" };
  const result = await client.checkout.anonymous.create({
    productId,
    currency: "USD",
    buyerEmail: buyer.email || undefined,
    successUrl: `${origin}/?checkout=success&plan=${tierId}`,
    metadata: {
      shipsite_project_id: env.SHIPSITE_PROJECT_ID || "",
      shipsite_tier_id: tierId,
      email: buyer.email || "",
    },
  });
  const url = result && result.checkoutUrl;
  if (!url) return { error: "checkout_failed" };
  return { url };
}
