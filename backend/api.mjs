// The site's own API, called by the pages' own code and by nothing else.
//
// No route here receives a photo: the editor reads and writes metadata in the
// visitor's browser, so the only things that reach this Worker are the contact
// form's text, the plan list a page reads, and the anonymous event sink.

// The plans as the pricing contract fixes them (mirrors lib/plans.ts; the
// Worker cannot import the Next app's TypeScript module).
const PLANS = [
  {
    id: "free",
    name: "Free",
    price_monthly_usd: 0,
    price_yearly_usd: 0,
    batch_photos: 1,
    batch_runs_per_month: 0,
    saved_presets: 0,
    report_formats: [],
    reports: false,
    adds: ["One photo at a time", "Every field, every writeable format", "Runs on your device"],
  },
  {
    id: "pro",
    name: "Pro",
    price_monthly_usd: 2.99,
    batch_photos: 25,
    batch_runs_per_month: 30,
    saved_presets: 10,
    report_formats: ["csv"],
    reports: true,
    adds: ["25 photos in one batch run", "Saved presets", "CSV report of what changed"],
  },
  {
    id: "studio",
    name: "Studio",
    price_monthly_usd: 6.99,
    batch_photos: 200,
    batch_runs_per_month: 200,
    saved_presets: 50,
    report_formats: ["csv", "json"],
    reports: true,
    adds: ["200 photos in one batch run", "Saved presets", "CSV and JSON reports"],
  },
];

const JSON_HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
};

function json(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: JSON_HEADERS });
}

function isEmail(value) {
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value);
}

async function storeContact(request, env) {
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: "invalid_json" }, 400);
  }
  const record = body && typeof body === "object" ? body : {};
  const email = String(record.email ?? "").trim().slice(0, 320);
  const message = String(record.message ?? "").trim().slice(0, 5000);
  const name = String(record.name ?? "").trim().slice(0, 200);
  if (!isEmail(email) || message.length < 2) {
    return json({ ok: false, error: "invalid_input" }, 400);
  }
  if (!env.DB) return json({ ok: false, error: "storage_unavailable" }, 503);
  const createdAt = new Date().toISOString();
  try {
    const id = "msg_" + crypto.randomUUID().replace(/-/g, "").slice(0, 16);
    const path = typeof record.path === "string" && record.path.startsWith("/") ? record.path : "/contact/";
    await env.DB.prepare(
      "INSERT INTO shipsite_contact_messages (id, path, payload, created_at) VALUES (?, ?, ?, ?)",
    )
      .bind(id, path, JSON.stringify({ ...record, email, name, message }), createdAt)
      .run();
  } catch {
    return json({ ok: false, error: "storage_failed" }, 500);
  }
  return json({ ok: true, stored: true });
}

/**
 * Answers a /api request, or returns null when the path is not one of ours so
 * the caller can serve the built page instead.
 */
import { handlePaidApi } from "./routes-paid.mjs";
import { payStatus, payCheckout, payWebhook } from "./payments.mjs";

export async function handleApi(request, env) {
  const url = new URL(request.url);
  const path = (url.pathname.replace(/\/+$/, "") || "/").toLowerCase();
  if (!path.startsWith("/api/")) return null;
  const method = request.method.toUpperCase();

  if (path === "/api/auth/config" && (method === "GET" || method === "HEAD")) {
    return json({ sign_in_ready: false });
  }

  if (path === "/api/auth/google/start") {
    // No Google client is configured on this site: an account is never needed
    // to edit a photo, so the sign-in path says so instead of pretending.
    const wantsJson =
      (request.headers.get("accept") ?? "").includes("application/json") ||
      url.searchParams.get("format") === "json";
    if (wantsJson) return json({ error: "google_auth_not_configured" }, 409);
    return new Response(null, {
      status: 302,
      headers: { Location: "/contact/", "Cache-Control": "no-store" },
    });
  }

  if (path === "/api/pay/status" && (method === "GET" || method === "HEAD")) {
    return payStatus(env);
  }

  if (path === "/api/pay/plan" && (method === "GET" || method === "HEAD")) {
    // Monthly billing only: the owner cancelled the annual tiers.
    return json({ currency: "USD", sales_paused: false, plans: PLANS });
  }

  if (path === "/api/pay/checkout") {
    if (method !== "GET" && method !== "POST") return json({ error: "method_not_allowed" }, 405);
    return payCheckout(request, env, url);
  }
  if (path === "/api/pay/webhook") {
    if (method !== "POST") return json({ error: "method_not_allowed" }, 405);
    return payWebhook(request, env);
  }

  if (path === "/api/_site/contact" && method === "POST") {
    return storeContact(request, env);
  }

  if (path === "/api/_site/events" && method === "POST") {
    // Anonymous, aggregate counts only. The body carries no photo and no
    // identifier this site keeps.
    await request.arrayBuffer().catch(() => undefined);
    return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
  }

  // The paid allowances: a batch run, saved presets, the before/after report.
  const paid = await handlePaidApi(request, env, path, method);
  if (paid) return paid;

  return json({ error: "not_found" }, 404);
}
