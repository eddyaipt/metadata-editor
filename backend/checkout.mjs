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
// monthly only, per the pricing contract the restart fixed.

import { paymentKeys } from "./payments.mjs";

const TIERS = {
  pro: { productEnv: "WAFFO_PRODUCT_PRO_MONTHLY", name: "Metadata Editor Pro", amount: 2.99 },
  studio: { productEnv: "WAFFO_PRODUCT_STUDIO_MONTHLY", name: "Metadata Editor Studio", amount: 6.99 },
};

const TAG = "shipsite_tier_id";

/** The SDK wraps every list as `{ stores: [...] }` or `{ products: [...] }`, with a cursor when more remain. */
function unwrapList(result, key) {
  if (Array.isArray(result)) return result;
  if (result && Array.isArray(result[key])) return result[key];
  if (result && Array.isArray(result.data)) return result.data;
  return [];
}

/** The store this merchant sells from: the one the environment names, else the first. */
async function storeIdFor(client, env) {
  const named = env.WAFFO_STORE_ID || env.PAYMENT_STORE_ID;
  if (named) return named;
  const page = await client.stores.list({ limit: 100 });
  const stores = unwrapList(page, "stores");
  const store = stores[0];
  return store ? store.id : "";
}

/** A subscription product already tagged for this tier, in this environment,
 * whose USD price matches the tier's contract amount. A tagged product at a
 * different price (a price changed since) is never charged: a new product is
 * created instead. */
async function findProduct(client, env, tierId, amount) {
  const page = await client.subscriptionProducts.list({ limit: 100 });
  const products = unwrapList(page, "products");
  const project = env.SHIPSITE_PROJECT_ID || "";
  return products.find((product) => {
    const meta = product && product.metadata;
    if (!meta || meta[TAG] !== tierId) return false;
    if (!project || !meta.shipsite_project_id || meta.shipsite_project_id !== project) return false;
    const price = product && product.prices && product.prices.USD;
    const value = price && (typeof price.amount === "number" ? price.amount : Number(price.amount));
    return Number.isFinite(value) && Math.abs(value - amount) < 0.001;
  });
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
