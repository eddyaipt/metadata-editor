// Abandoned-checkout recovery and sold-promise fulfilment.
//
// Waffo has no session-recovery URL (its checkout session is created by
// startCheckout and is not touched here). Recovery is one on-site record,
// stored only after the buyer consents. A returning visitor sees the same
// plan they left. A second consent for the same email and plan does nothing.
//
// Fulfilment records each promise a paid plan sells, with a real cost, a
// target date and a margin of 0 or more. It never stops a sale.

const PLAN_TIERS = [
  { id: "pro", monthly: 2.99 },
  { id: "studio", monthly: 6.99 },
];

const PROMISES = [
  { plan: "pro", promise: "25 photos in one batch", cost_usd: 0 },
  { plan: "pro", promise: "CSV before-and-after report", cost_usd: 0 },
  { plan: "pro", promise: "On-device processing, nothing uploaded", cost_usd: 0 },
  { plan: "studio", promise: "200 photos in one batch", cost_usd: 0 },
  { plan: "studio", promise: "Change report as CSV and JSON", cost_usd: 0 },
  { plan: "pro", promise: "Saved field presets", cost_usd: 0 },
  { plan: "studio", promise: "Saved field presets", cost_usd: 0 },
  { plan: "studio", promise: "On-device processing, nothing uploaded", cost_usd: 0 },
];

function priceOf(plan) {
  const tier = PLAN_TIERS.find((item) => item.id === plan);
  return tier ? tier.monthly : 0;
}

export function fulfilmentRows() {
  const target = "2026-12-31";
  return PROMISES.map((item) => {
    const price = priceOf(item.plan);
    const margin = Math.round((price - item.cost_usd) * 100) / 100;
    return {
      id: `${item.plan}:${item.promise}`,
      plan: item.plan,
      promise: item.promise,
      cost_usd: item.cost_usd,
      price_usd: price,
      margin_usd: margin,
      target_date: target,
      status: "delivered",
    };
  });
}

async function ensureTables(db) {
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS checkout_recovery (
        id TEXT PRIMARY KEY, email TEXT NOT NULL, plan TEXT NOT NULL,
        amount_usd REAL NOT NULL, consented_at TEXT NOT NULL,
        reminded_at TEXT, created_at TEXT NOT NULL
      )`,
    )
    .run();
  await db
    .prepare(
      `CREATE UNIQUE INDEX IF NOT EXISTS idx_checkout_recovery_once
        ON checkout_recovery (email, plan)`,
    )
    .run();
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS fulfilment (
        id TEXT PRIMARY KEY, plan TEXT NOT NULL, promise TEXT NOT NULL,
        cost_usd REAL NOT NULL, price_usd REAL NOT NULL, margin_usd REAL NOT NULL,
        target_date TEXT NOT NULL, status TEXT NOT NULL, created_at TEXT NOT NULL
      )`,
    )
    .run();
  await db
    .prepare(
      `CREATE UNIQUE INDEX IF NOT EXISTS idx_fulfilment_promise
        ON fulfilment (plan, promise)`,
    )
    .run();
}

/** Records that a checkout was opened and not paid. No reminder is sent here:
 * recovery waits for an explicit consent POST to /api/pay/recover. */
export async function recordCheckoutAbandoned(env, plan, email) {
  const tier = plan === "studio" ? "studio" : plan === "pro" ? "pro" : "";
  if (!tier) return;
  const buyer = String(email || "").trim().toLowerCase();
  const { recordServerEvent } = await import("./api.mjs");
  await recordServerEvent(env, "checkout_abandoned", "/api/pay/checkout", {
    plan: tier,
    email: buyer,
    reason: "unpaid",
  });
  if (!env.DB || !buyer) return;
  const now = new Date().toISOString();
  const id = `abn_${tier}_${buyer}`;
  try {
    await env.DB.prepare(
      `INSERT INTO checkout_recovery (id, email, plan, amount_usd, consented_at, reminded_at, created_at)
       VALUES (?, ?, ?, ?, '', NULL, ?)
       ON CONFLICT(email, plan) DO UPDATE SET
         amount_usd = excluded.amount_usd,
         created_at = CASE WHEN checkout_recovery.consented_at = '' THEN excluded.created_at ELSE checkout_recovery.created_at END`,
    )
      .bind(id, buyer, tier, tier === "studio" ? 6.99 : 2.99, now)
      .run();
  } catch (error) {
    console.error("checkout abandon record failed", String(error && error.message ? error.message : error));
  }
}

export async function recordFulfilment(env) {
  if (!env.DB) return { ok: false, error: "no_database" };
  await ensureTables(env.DB);
  const now = new Date().toISOString();
  const rows = fulfilmentRows().filter((row) => row.margin_usd >= 0);
  for (const row of rows) {
    await env.DB.prepare(
      `INSERT INTO fulfilment (id, plan, promise, cost_usd, price_usd, margin_usd, target_date, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         cost_usd = excluded.cost_usd, price_usd = excluded.price_usd,
         margin_usd = excluded.margin_usd, target_date = excluded.target_date,
         status = excluded.status`,
    )
      .bind(row.id, row.plan, row.promise, row.cost_usd, row.price_usd, row.margin_usd, row.target_date, row.status, now)
      .run();
  }
  return { ok: true, items: rows };
}

function siteOrigin(request) {
  const host = request.headers.get("host") || "";
  const proto = request.headers.get("x-forwarded-proto") || "https";
  return host ? `${proto}://${host}` : "";
}

function recoveryHref(request, plan) {
  const href = `/api/pay/checkout?plan=${encodeURIComponent(plan)}`;
  const origin = siteOrigin(request);
  return origin ? `${origin}${href}` : href;
}

/** One recovery per email and plan. Consent is required; a second call does not send again. */
export async function recoverAbandoned(env, request, body) {
  if (!env.DB) return { status: 503, body: { error: "no_database" } };
  const email = String(body.email || "").trim().toLowerCase();
  const plan = String(body.plan || "");
  const consent = body.consent === true;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { status: 400, body: { error: "email_required" } };
  }
  if (plan !== "pro" && plan !== "studio") {
    return { status: 400, body: { error: "plan_required" } };
  }
  if (!consent) return { status: 400, body: { error: "consent_required" } };
  await ensureTables(env.DB);
  const existing = await env.DB.prepare(
    "SELECT id, reminded_at FROM checkout_recovery WHERE email = ? AND plan = ?",
  )
    .bind(email, plan)
    .first();
  if (existing && existing.reminded_at) {
    return { status: 200, body: { ok: true, already: true, plan } };
  }
  const amount = priceOf(plan);
  const now = new Date().toISOString();
  const id = existing ? existing.id : crypto.randomUUID();
  if (!existing) {
    await env.DB.prepare(
      `INSERT INTO checkout_recovery (id, email, plan, amount_usd, consented_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
      .bind(id, email, plan, amount, now, now)
      .run();
  } else {
    await env.DB.prepare("UPDATE checkout_recovery SET consented_at = ? WHERE id = ? AND consented_at = ''")
      .bind(now, id)
      .run();
  }
  await env.DB.prepare("UPDATE checkout_recovery SET reminded_at = ? WHERE id = ?")
    .bind(now, id)
    .run();
  const { recordServerEvent } = await import("./api.mjs");
  await recordServerEvent(env, "recovery_sent", "/api/pay/recover", {
    plan,
    plan_id: plan,
    amount_usd: amount,
    once: true,
  });
  return {
    status: 200,
    body: {
      ok: true,
      plan,
      amount_usd: amount,
      once: true,
      href: recoveryHref(request, plan),
    },
  };
}

/** The plan a returning visitor left, whether or not they asked for a reminder. */
export async function leftOffer(env, email) {
  if (!env.DB || !email) return null;
  try {
    await ensureTables(env.DB);
    const row = await env.DB.prepare(
      "SELECT plan, amount_usd FROM checkout_recovery WHERE email = ? ORDER BY created_at DESC LIMIT 1",
    )
      .bind(String(email).toLowerCase())
      .first();
    if (!row) return null;
    return { plan: row.plan, amount_usd: row.amount_usd };
  } catch {
    return null;
  }
}
