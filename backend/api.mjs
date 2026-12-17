// The site's own API, called by the pages' own code and by nothing else.
//
// No route here receives a photo: the editor reads and writes metadata in the
// visitor's browser. What does reach this Worker is the contact form's text,
// Google sign-in, the plan list a page reads, the anonymous event sink and the
// Waffo test checkout.

import { handlePaidApi } from "./routes-paid.mjs";
import {
  createSession,
  readSession,
  destroySession,
  makeState,
  checkState,
  stateCookieHeader,
  clearStateCookieHeader,
  readStateCookie,
  safeReturnTo,
} from "./auth.mjs";
import { payStatus, startCheckout, startPortal, confirmCheckout } from "./checkout.mjs";
import { payWebhook } from "./payments.mjs";
import { recoverAbandoned, leftOffer, recordFulfilment, recordCheckoutAbandoned } from "./recovery.mjs";
import { settleTrialTask } from "./trial-task.mjs";

// The plans as the owner's price decision fixes them (mirrors lib/plans.ts;
// the Worker cannot import the Next app's TypeScript module). Prices mirror
// lib/plans.ts: both paid plans are billed monthly only — Pro $2.99/month,
// Studio $6.99/month.
const PLANS = [
  {
    id: "free",
    name: "Free",
    price_monthly_usd: 0,
    price_yearly_usd: 0,
    limits: { batch_photos: 1, batch_runs_per_month: 0, saved_presets: 0, report_exports_per_month: 0 },
    report_formats: [],
  },
  {
    id: "pro",
    name: "Pro",
    price_monthly_usd: 2.99,
    price_yearly_usd: 0,
    limits: { batch_photos: 25, batch_runs_per_month: 30, saved_presets: 10, report_exports_per_month: 30 },
    report_formats: ["CSV"],
  },
  {
    id: "studio",
    name: "Studio",
    price_monthly_usd: 6.99,
    price_yearly_usd: 0,
    limits: { batch_photos: 200, batch_runs_per_month: 200, saved_presets: 50, report_exports_per_month: 200 },
    report_formats: ["CSV", "JSON"],
  },
];

const GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const GOOGLE_USERINFO_URL = "https://openidconnect.googleapis.com/v1/userinfo";
// The redirect URI registered on the owner's Google client, derived from the
// origin the visitor is actually on: both the preview and the production
// callback are registered there. An env-set GOOGLE_REDIRECT_URI or the
// NEXT_PUBLIC_SITE_URL production origin is only a fallback for requests
// whose origin cannot be read.
function googleCallbackUrl(request, env) {
  try {
    const origin = new URL(request.url).origin;
    if (origin && origin !== "null") return origin.replace(/\/$/, "") + "/api/auth/google/callback";
  } catch {
    // fall through to the env-based value
  }
  const configured = String(env.GOOGLE_REDIRECT_URI || "").trim();
  if (configured) return configured;
  const siteOrigin = String(env.NEXT_PUBLIC_SITE_URL || "").replace(/\/$/, "");
  return siteOrigin + "/api/auth/google/callback";
}

const JSON_HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
};

const SERVER_EVENTS = new Set([
  "purchase",
  "refund",
  "checkout_started",
  "checkout_completed",
  "checkout_open",
  "checkout_error",
  "sign_in_requested",
  "checkout_abandoned",
  "recovery_sent",
  "fulfilment",
  "paid_plan_used",
  "first_paid_use",
  "signin_redirect",
  "checkout_started",
  "trial_task",
]);

/** Writes one payment event the Worker's own code observed (never a browser
 * POST). The id is "evs_" plus 16 hex characters, the form Shipsite counts. */
export async function recordServerEvent(env, name, path, props) {
  if (!env || !env.DB) return;
  const id = "evs_" + crypto.randomUUID().replace(/-/g, "").slice(0, 16);
  const body = props && typeof props === "object" ? JSON.stringify(props).slice(0, 2000) : "";
  try {
    const occurredAt = new Date().toISOString();
      await env.DB.prepare(
        "INSERT INTO shipsite_events (id, name, path, props, sid, created_at, occurred_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
      )
        .bind(id, name, path || "", body, "", occurredAt, occurredAt)
        .run();
  } catch (error) {
    console.error("server event write failed", String(error && error.message ? error.message : error));
  }
}

/** Stores one visitor event from POST /api/_site/events. The body is
 * {name, path, props, sid}. A payment name is refused (400, nothing stored):
 * only the Worker's own code writes those, with an id of "evs_". */
async function recordSiteEvent(request, env) {
  let body = {};
  try {
    body = await request.json();
  } catch {
    return json({ error: "invalid_body" }, 400);
  }
  const name = typeof body.name === "string" ? body.name.slice(0, 40) : "";
  if (!name) return json({ error: "name_required" }, 400);
  // The browser records the buy press and a checkout that never left the page.
  // Opening the hosted page, the sign-in redirect, a paid order and fulfilment
  // stay server-only: a browser POST of those names stores nothing.
  // checkout_completed is recorded in the browser when /api/pay/confirm finds the
  // order and grants the plan (AccountArea). It is not a server-only name: a
  // webhook-only grant that never returns to the site is simply not counted.
  const CLIENT_FUNNEL = new Set(["buy_click", "checkout_click", "checkout_error", "checkout_completed"]);
  if (SERVER_EVENTS.has(name) && !CLIENT_FUNNEL.has(name) && name !== "paid_plan_used" && name !== "first_paid_use") {
    return json({ error: "server_event" }, 400);
  }
  const path = typeof body.path === "string" ? body.path.slice(0, 200) : "";
  const sid = typeof body.sid === "string" && /^[a-f0-9]{16}$/.test(body.sid) ? body.sid : "";
  let props = "";
  if (body.props && typeof body.props === "object") {
    try {
      props = JSON.stringify(body.props).slice(0, 2000);
    } catch {
      props = "";
    }
  }
  if (name === "paid_plan_used" || name === "first_paid_use") {
    // Only a signed-in account with a real paid subscription. A browser cannot
    // invent this: the tier is read from shipsite_subscriptions, not the body.
    const session = await readSession(env.DB, request);
    if (!session) return json({ error: "sign_in_required" }, 401);
    let paid = null;
    try {
      paid = await env.DB.prepare(
        "SELECT tier FROM shipsite_subscriptions WHERE email = ? AND status IN ('active','trialing','past_due','canceling') AND tier IN ('pro','studio') ORDER BY updated_at DESC LIMIT 1",
      )
        .bind(String(session.email).toLowerCase())
        .first();
    } catch {
      paid = null;
    }
    if (!paid) return json({ error: "not_a_paid_plan" }, 403);
    await recordServerEvent(env, "first_paid_use", path, {
      plan: String(paid.tier),
      plan_id: String(paid.tier),
      source: "paid_session",
    });
    return json({ ok: true });
  }
  if (env.DB) {
    const id = "evt_" + crypto.randomUUID().replace(/-/g, "").slice(0, 16);
      const occurredAt = new Date().toISOString();
      try {
        await env.DB.prepare(
          "INSERT INTO shipsite_events (id, name, path, props, sid, created_at, occurred_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
        )
          .bind(id, name, path, props, sid, occurredAt, occurredAt)
          .run();
    } catch (error) {
      console.error("site event write failed", String(error && error.message ? error.message : error));
    }
  }
  return json({ ok: true });
}

function json(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: JSON_HEADERS });
}

function redirect(location, setCookie) {
  const headers = new Headers({ Location: location, "Cache-Control": "no-store" });
  const cookies = Array.isArray(setCookie) ? setCookie : setCookie ? [setCookie] : [];
  for (const cookie of cookies) headers.append("Set-Cookie", cookie);
  return new Response(null, { status: 302, headers });
}

function isValidEmail(value) {
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value);
}

function isSignInReady(env) {
  return Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
}

async function storeContact(request, env) {
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "invalid_body" }, 400);
  }
  const record = body && typeof body === "object" ? body : {};
  const email = typeof record.email === "string" ? record.email.trim() : "";
  const name = typeof record.name === "string" ? record.name.trim() : "";
  const message = typeof record.message === "string" ? record.message.trim() : "";
  if (!isValidEmail(email) || message.length < 1 || message.length > 5000) {
    return json({ error: "invalid_input" }, 400);
  }
  const createdAt = new Date().toISOString();
  try {
    const id = "msg_" + crypto.randomUUID().replace(/-/g, "").slice(0, 16);
    const path = typeof record.path === "string" && record.path.startsWith("/") ? record.path : "/contact/";
    await env.DB.prepare(
      "INSERT INTO shipsite_contact_messages (id, path, payload, created_at) VALUES (?, ?, ?, ?)",
    )
      .bind(id, path, JSON.stringify({ ...record, email, name, message }), createdAt)
      .run();
    return json({ ok: true, stored: true, id });
  } catch (error) {
    return json({ error: "store_failed" }, 500);
  }
}

export async function handleApi(request, env) {
  const url = new URL(request.url);
  const path = (url.pathname.replace(/\/+$/, "") || "/").toLowerCase();
  if (!path.startsWith("/api/")) return null;
  const method = request.method.toUpperCase();

  if (path === "/api/health" && (method === "GET" || method === "HEAD")) {
    return json({ ok: true });
  }

  // The editor's anonymous download counter: the visitor's browser pings once
  // per completed edit download (a count, never a photo or an identifier) so
  // the pricing page can show the real number of results of the last 7 days.
  if (path === "/api/usage/result" && method === "POST") {
    let body = {};
    try {
      body = await request.json();
    } catch {
      // A bodyless ping still counts as one download.
    }
    let n = Number(body && body.n);
    if (!Number.isFinite(n) || n < 1) n = 1;
    n = Math.min(Math.round(n), 1000);
    const day = new Date().toISOString().slice(0, 10);
    try {
      await env.DB.prepare(
        "INSERT INTO usage_results (day, downloads) VALUES (?, ?) ON CONFLICT(day) DO UPDATE SET downloads = downloads + excluded.downloads",
      )
        .bind(day, n)
        .run();
      // The trial_task settlement rides on this existing completion ping: it
      // fires only once a usable edited file has been delivered, so the
      // server-evidenced outcome is ok. Every measured field (access, cost,
      // allowance, hit) is derived on the server, never taken from the body,
      // and a replayed ping for the same job id settles one row only. A
      // settlement that cannot run never breaks the count the page shows.
      try {
        await settleTrialTask(env, request, typeof body.j === "string" ? body.j : "", path);
      } catch (error) {
        console.error("trial_task settlement error:", String(error && error.message ? error.message : error));
      }
      return json({ ok: true });
    } catch {
      return json({ error: "store_failed" }, 500);
    }
  }

  // The real, never-estimated results count the pricing page shows.
  if (path === "/api/stats/results" && (method === "GET" || method === "HEAD")) {
    let count = 0;
    try {
      const row = await env.DB.prepare(
        "SELECT COALESCE(SUM(downloads), 0) AS total FROM usage_results WHERE day >= ?",
      )
        .bind(new Date(Date.now() - 6 * 86400000).toISOString().slice(0, 10))
        .first();
      count = Number(row && row.total ? row.total : 0);
    } catch {
      // No table yet: the honest answer is zero, not an error page.
    }
    return json({ windowDays: 7, count });
  }

  if (path === "/api/auth/config" && (method === "GET" || method === "HEAD")) {
    return json({ sign_in_ready: isSignInReady(env) });
  }

  if (path === "/api/auth/google/start") {
    const returnToRaw = url.searchParams.get("returnTo") || "";
    if (returnToRaw.startsWith("/api/pay/checkout")) {
      // A signed-out buy press is a sign-in request, recorded before Google.
      const tier = new URLSearchParams(returnToRaw.split("?")[1] || "").get("plan") || "";
      await recordServerEvent(env, "sign_in_requested", "/api/auth/google/start", {
        reason: "checkout",
        plan: tier,
      });
    }
    if (!isSignInReady(env)) {
      // No Google client is configured on this site: an account is never needed
      // to edit a photo, so the sign-in path says so instead of pretending.
      const wantsJson = (request.headers.get("accept") || "").includes("application/json");
      if (wantsJson) return json({ error: "google_auth_not_configured" }, 409);
      return redirect("/contact/");
    }
    const returnTo = safeReturnTo(url.searchParams.get("returnTo"));
    const state = await makeState(env, returnTo);
    const params = new URLSearchParams({
      response_type: "code",
      client_id: env.GOOGLE_CLIENT_ID,
      redirect_uri: googleCallbackUrl(request, env),
      scope: "openid email profile",
      state,
    });
    return redirect(`${GOOGLE_AUTH_URL}?${params}`, stateCookieHeader(state));
  }

  if (path === "/api/auth/google/callback" && method === "GET") {
    if (!isSignInReady(env)) return json({ error: "google_auth_not_configured" }, 409);
    const error = url.searchParams.get("error");
    if (error) return redirect(`/?signin=cancelled`);
    const code = url.searchParams.get("code");
    const state = url.searchParams.get("state");
    const cookieState = readStateCookie(request);
    const returnTo = code && state ? await checkState(env, state, cookieState) : null;
    if (!returnTo) return redirect("/?signin=state_mismatch");

    const tokenResponse = await fetch(GOOGLE_TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: env.GOOGLE_CLIENT_ID,
        client_secret: env.GOOGLE_CLIENT_SECRET,
        redirect_uri: googleCallbackUrl(request, env),
        grant_type: "authorization_code",
      }),
    });
    if (!tokenResponse.ok) return redirect("/?signin=token_failed");
    const tokens = await tokenResponse.json();
    const userinfoResponse = await fetch(GOOGLE_USERINFO_URL, {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    });
    if (!userinfoResponse.ok) return redirect("/?signin=userinfo_failed");
    const profile = await userinfoResponse.json();
    const sub = typeof profile.sub === "string" ? profile.sub : null;
    const email = typeof profile.email === "string" ? profile.email : null;
    if (!sub || !email) return redirect("/?signin=profile_failed");

    const now = new Date().toISOString();
    await env.DB.prepare(
      `INSERT INTO google_users (sub, email, name, picture, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(sub) DO UPDATE SET email = excluded.email, name = excluded.name,
         picture = excluded.picture, updated_at = excluded.updated_at`,
    ).bind(sub, email, profile.name ?? null, profile.picture ?? null, now, now).run();

    const cookies = await createSession(env.DB, { sub, email });
    return redirect(returnTo, [...cookies, clearStateCookieHeader()]);
  }

  if (path === "/api/auth/me" && (method === "GET" || method === "HEAD")) {
    const session = await readSession(env.DB, request);
    if (!session) return json({ signedIn: false }, 401);
    // The plan is the backend's answer, never the page's own guess: read the
    // buyer's live subscription (granted by the payment webhook) by email.
    let plan = "free";
    let subscription = false;
    try {
      const row = await env.DB.prepare(
        "SELECT tier, status FROM shipsite_subscriptions WHERE email = ? AND status IN ('active','trialing','past_due','canceling') ORDER BY updated_at DESC LIMIT 1",
      )
        .bind(String(session.email).toLowerCase())
        .first();
      if (row && row.tier) {
        plan = String(row.tier).replace(/-annual$/, "");
        subscription = true;
      }
    } catch {
      // No subscriptions table yet: the free answer stands.
    }
    return json({
      signedIn: true,
      user: { email: session.email, name: session.name, picture: session.picture },
      plan,
      subscription,
    });
  }

  if ((path === "/api/auth/logout" || path === "/api/auth/sign-out") && (method === "POST" || method === "GET")) {
    const cookies = await destroySession(env.DB, request);
    return redirect("/", cookies);
  }

  if (path === "/api/pay/webhook" && method === "POST") {
    return payWebhook(request, env);
  }

  if (path === "/api/pay/confirm" && method === "POST") {
    // A completed checkout grants the plan here, without waiting only on the
    // provider's webhook: the signed-in buyer's newest completed paid order
    // for a paid tier (at the tier's contract amount) upserts the same
    // shipsite_subscriptions row the webhook writes. Identity comes from the
    // Worker's session, never from request parameters.
    const session = await readSession(env.DB, request);
    if (!session) return json({ error: "sign_in_required" }, 401);
    const email = String(session.email).toLowerCase();
    let found = null;
    try {
      found = await confirmCheckout(env, email, request);
    } catch (error) {
      console.error("pay confirm lookup failed", String(error && error.message ? error.message : error));
    }
    if (!found || !found.tier) return json({ ok: false, tier: null });
    await recordFulfilment(env);
    // A confirmed order is not first use. first_paid_use is written only when
    // the paid visitor actually runs the tool.
    await recordServerEvent(env, "purchase", "/api/pay/confirm", {
      tier: found.tier,
      amount_usd: PLANS.find((plan) => plan.id === found.tier)?.price_monthly_usd ?? 0,
      order_id: found.orderId || "",
    });
    try {
      const now = new Date().toISOString();
      await env.DB.prepare(
        `INSERT INTO shipsite_subscriptions (email, tier, status, provider, current_period_end, updated_at)
         VALUES (?, ?, ?, 'waffo', ?, ?)
         ON CONFLICT(email) DO UPDATE SET tier = excluded.tier, status = excluded.status,
           current_period_end = excluded.current_period_end, updated_at = excluded.updated_at`,
      )
        .bind(email, found.tier, "active", found.periodEnd || null, now)
        .run();
      if (found.orderId) {
        const price = PLANS.find((plan) => plan.id === found.tier)?.price_monthly_usd ?? null;
        await env.DB.prepare(
          "INSERT OR REPLACE INTO shipsite_orders (id, tier_id, event_type, amount_usd, created_at) VALUES (?, ?, ?, ?, ?)",
        )
          .bind(found.orderId, found.tier, "checkout.confirm", price, now)
          .run();
      }
    } catch (error) {
      // A missing table (or any DB failure) never fails the response: the
      // webhook and the provider's retry still carry the grant.
      console.error("pay confirm db write failed", String(error && error.message ? error.message : error));
    }
    return json({ ok: true, tier: found.tier });
  }

  if (path === "/api/pay/plan" && (method === "GET" || method === "HEAD")) {
    const status = await payStatus(env, request);
    // The limits answer every caller's own plan, the free one included: the
    // page shows allowances from this answer, never from its own copy. The
    // plan is the subscription the webhook granted (or free), and the numbers
    // are the same PLANS the checkout and the paid routes enforce.
    let plan = "free";
    try {
      const session = await readSession(env.DB, request);
      if (session) {
        const row = await env.DB.prepare(
          "SELECT tier FROM shipsite_subscriptions WHERE email = ? AND status IN ('active','trialing','past_due','canceling') ORDER BY updated_at DESC LIMIT 1",
        )
          .bind(String(session.email).toLowerCase())
          .first();
        if (row && row.tier) plan = String(row.tier).replace(/-annual$/, "");
      }
    } catch {
      // No session or no subscriptions table yet: the free answer stands.
    }
    const own = PLANS.find((p) => p.id === plan) || PLANS[0];
    return json({
      currency: "USD",
      sales_paused: !status.keysBound,
      mode: status.mode,
      plan,
      limits: own.limits,
      report_formats: own.report_formats,
      plans: PLANS,
    });
  }

  if (path === "/api/pay/portal" && (method === "GET" || method === "HEAD")) {
    // The place a buyer manages or cancels their subscription: Waffo's own
    // customer portal. Identity comes from the session, never a parameter.
    const wantsJson = (request.headers.get("accept") || "").includes("application/json");
    const session = await readSession(env.DB, request);
    if (!session) {
      if (wantsJson) return json({ error: "sign_in_required" }, 401);
      const returnTo = "/api/pay/portal";
      return redirect(`/api/auth/google/start?returnTo=${encodeURIComponent(returnTo)}`);
    }
    let active = false;
    try {
      const row = await env.DB.prepare(
        "SELECT tier FROM shipsite_subscriptions WHERE email = ? AND status IN ('active','trialing','past_due','canceling') LIMIT 1",
      )
        .bind(String(session.email).toLowerCase())
        .first();
      active = Boolean(row);
    } catch {
      active = false;
    }
    if (!active) {
      if (wantsJson) return json({ error: "no_subscription" }, 404);
      return redirect("/pricing/");
    }
    const status = await payStatus(env, request);
    if (!status.keysBound) {
      if (wantsJson) return json({ error: "payments_not_configured" }, 503);
      return redirect("/pricing/");
    }
    try {
      const portal = await startPortal(env, String(session.email).toLowerCase(), request);
      if (portal && portal.url) return redirect(portal.url);
      console.error("portal handler failed", portal && portal.error, portal && portal.provider_message || "");
    } catch (error) {
      console.error("portal handler error", String(error && error.message ? error.message : error));
    }
    if (wantsJson) return json({ error: "portal_failed" }, 502);
    return redirect("/pricing/");
  }

  if (path === "/api/pay/status" && (method === "GET" || method === "HEAD")) {
    // payStatus returns the catalog object (store, products, mode, orders).
    return json(await payStatus(env, request));
  }

  if (path === "/api/pay/left-offer" && (method === "GET" || method === "HEAD")) {
    const session = await readSession(env.DB, request);
    if (!session) return json({ plan: null });
    const offer = await leftOffer(env, String(session.email).toLowerCase());
    return json(offer || { plan: null });
  }

  if (path === "/api/pay/fulfilment" && method === "GET") {
    const recorded = await recordFulfilment(env);
    if (!recorded.ok) return json({ error: recorded.error || "fulfilment_unavailable" }, 503);
    return json({
      ok: true,
      items: recorded.items,
      note: "Each sold promise is recorded with a real cost (0 for on-device), price, margin of 0 or more, and a target date. A paid test account has not been used to verify each benefit.",
    });
  }

  if (path === "/api/pay/recover" && method === "POST") {
    let body = {};
    try {
      body = await request.json();
    } catch {
      return json({ error: "invalid_body" }, 400);
    }
    const result = await recoverAbandoned(env, request, body);
    return json(result.body, result.status);
  }

  if (path === "/api/pay/checkout" && (method === "GET" || method === "HEAD")) {
      const session = await readSession(env.DB, request);
      const tier = (url.searchParams.get("plan") || "").toLowerCase();
      if (
        !PLANS.some(
          (plan) => plan.id === tier && (plan.price_monthly_usd > 0 || plan.price_yearly_usd > 0),
        )
      ) {
        return json({ error: "unknown_plan" }, 400);
      }
      if (!session) {
        // Carry the checkout itself through sign-in: after Google returns the
        // visitor to /api/pay/checkout?plan=<same tier>, the now signed-in
        // buyer goes on to that plan's hosted checkout instead of landing on
        // the pricing page with nothing to press.
        const returnTo = `/api/pay/checkout?plan=${encodeURIComponent(tier)}`;
        await recordServerEvent(env, "sign_in_requested", "/api/pay/checkout", {
          reason: "checkout",
          plan: tier,
          plan_id: tier,
        });
        await recordServerEvent(env, "signin_redirect", "/api/pay/checkout", {
          reason: "checkout",
          plan: tier,
          plan_id: tier,
        });
        return redirect(`/api/auth/google/start?returnTo=${encodeURIComponent(returnTo)}`);
      }
    const status = await payStatus(env, request);
    if (!status.keysBound) {
      // Live (or, on the preview, test) payment keys are not saved yet: say so
      // instead of pretending to sell.
      return json({ error: "payments_not_configured" }, 503);
    }
    const requestOrigin = new URL(request.url).origin;
    try {
      const checkout = await startCheckout(env, tier, session, requestOrigin, request);
      if (checkout && checkout.url) return redirect(checkout.url);
      if (checkout && checkout.error) {
        console.error("startCheckout failed", checkout.error, checkout.provider_message || "");
        await recordServerEvent(env, "checkout_error", "/api/pay/checkout", {
          plan: tier,
          error: checkout.error,
        });
        return json({ error: checkout.error, provider_message: checkout.provider_message || "" }, 502);
      }
      await recordServerEvent(env, "checkout_error", "/api/pay/checkout", {
        plan: tier,
        error: "payments_not_configured",
      });
      return json({ error: "payments_not_configured" }, 503);
    } catch (error) {
      console.error("checkout handler error", String(error && error.message ? error.message : error));
      await recordServerEvent(env, "checkout_error", "/api/pay/checkout", {
        plan: tier,
        error: "checkout_failed",
      });
      return json({ error: "checkout_failed" }, 502);
    }
  }

  if (path === "/api/_site/contact" && method === "POST") {
    return storeContact(request, env);
  }

  if (path === "/api/_site/events" && method === "POST") {
    return recordSiteEvent(request, env);
  }

  const paid = await handlePaidApi(request, env, url.pathname, method);
  if (paid) return paid;

  return json({ error: "not_found" }, 404);
}


