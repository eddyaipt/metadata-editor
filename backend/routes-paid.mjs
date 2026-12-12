// The paid allowances' own routes: a batch run, saved presets and the
// before/after report.
//
// Nothing here receives a photo. The editor reads and writes metadata in the
// visitor's browser; these routes only record who may run a batch, which
// presets an account saved and that a report was exported, against the plan
// the pricing contract gives them. Until the owner connects Google sign-in
// there is no session, so each route answers the same "not configured" a
// sign-in start does, and the editor keeps working on the visitor's device.

const PLAN_LIMITS = {
  free: { batch: 1, presets: 0, runs: 0, reports: [], reportsPerMonth: 0 },
  pro: { batch: 25, presets: 10, runs: 30, reports: ["CSV"], reportsPerMonth: 30 },
  studio: { batch: 200, presets: 50, runs: 200, reports: ["CSV", "JSON"], reportsPerMonth: 200 },
};

import { readSession } from "./auth.mjs";

function json(body, status) {
  return new Response(JSON.stringify(body), {
    status: status || 200,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}

function limitsFor(plan) {
  return PLAN_LIMITS[plan] || PLAN_LIMITS.free;
}

function base64url(bytes) {
  let text = "";
  for (const byte of bytes) text += String.fromCharCode(byte);
  return btoa(text).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64url(value) {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(padded + "=".repeat((4 - (padded.length % 4)) % 4));
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

async function sign(secret, body) {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(body));
  return base64url(new Uint8Array(signature));
}

// The session cookie the Google callback writes: a random token whose hash
// lives in shipsite_sessions (backend/auth.mjs).
async function currentUser(request, env) {
  if (!env.DB) return null;
  const session = await readSession(env.DB, request);
  if (!session) return null;
  return { id: session.sub, email: session.email || null };
}

// The account and its plan, or the answer a visitor without one gets: the same
// "not configured" the sign-in start gives while the owner has not connected
// Google, so the page can say plainly that plans are not on sale yet.
async function requireAccount(request, env) {
  const user = await currentUser(request, env);
  if (!user) {
    if (!env.GOOGLE_CLIENT_ID) return { response: json({ error: "google_auth_not_configured" }, 409) };
    return { response: json({ error: "sign_in_required" }, 401) };
  }
  if (!env.DB) return { response: json({ error: "storage_unavailable" }, 503) };
  let plan = "free";
  try {
    // The webhook grants by email (backend/payments.mjs), so read tier by the
    // session's email, the same shape /api/auth/me answers with.
    if (user.email) {
      const row = await env.DB.prepare(
        "SELECT tier FROM shipsite_subscriptions WHERE email = ? AND status IN ('active','trialing','past_due','canceling') ORDER BY current_period_end DESC LIMIT 1",
      )
        .bind(String(user.email).toLowerCase())
        .first();
      const tier = row && typeof row.tier === "string" ? row.tier.replace(/-annual$/, "") : null;
      if (tier && PLAN_LIMITS[tier]) plan = tier;
    }
  } catch {
    return { response: json({ error: "storage_unavailable" }, 503) };
  }
  return { user, plan, limits: limitsFor(plan) };
}

function monthStart() {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
}

async function countSince(env, table, userId) {
  try {
    const row = await env.DB.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE user_id = ? AND created_at >= ?`)
      .bind(userId, monthStart())
      .first();
    return row && Number.isFinite(Number(row.n)) ? Number(row.n) : 0;
  } catch {
    return 0;
  }
}

function cleanFiles(value, fallback) {
  const files = Number(value);
  if (!Number.isFinite(files) || files < 1) return fallback;
  return Math.min(Math.floor(files), 500);
}

async function batchStart(request, env) {
  const account = await requireAccount(request, env);
  if (account.response) return account.response;
  const { user, plan, limits } = account;
  if (limits.runs < 1) {
    return json({ error: "plan_required", plan, batch_photos: limits.batch, batch_runs_per_month: limits.runs }, 403);
  }
  let body = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }
  const files = cleanFiles(body && body.files, 1);
  if (files > limits.batch) {
    return json({ error: "batch_too_large", plan, batch_photos: limits.batch, files }, 400);
  }
  const used = await countSince(env, "batch_runs", user.id);
  if (used >= limits.runs) {
    return json({ error: "monthly_limit", plan, batch_runs_per_month: limits.runs, used }, 429);
  }
  const id = `run_${crypto.randomUUID()}`;
  const now = new Date().toISOString();
  try {
    await env.DB.prepare("INSERT INTO batch_runs (id, user_id, files, created_at) VALUES (?, ?, ?, ?)")
      .bind(id, user.id, files, now)
      .run();
  } catch {
    return json({ error: "storage_unavailable" }, 503);
  }
  return json({
    ok: true,
    run_id: id,
    files,
    remaining: limits.runs - used - 1,
    batch_photos: limits.batch,
    batch_runs_per_month: limits.runs,
  });
}

async function listPresets(request, env) {
  const account = await requireAccount(request, env);
  if (account.response) return account.response;
  const { user, plan, limits } = account;
  let rows = [];
  try {
    const result = await env.DB.prepare(
      "SELECT id, name, body, updated_at FROM presets WHERE user_id = ? ORDER BY updated_at DESC",
    )
      .bind(user.id)
      .all();
    rows = (result && result.results) || [];
  } catch {
    return json({ error: "storage_unavailable" }, 503);
  }
  const presets = rows.map((row) => {
    let parsed = {};
    try {
      parsed = JSON.parse(row.body);
    } catch {
      parsed = {};
    }
    return {
      id: row.id,
      name: row.name,
      removed: Array.isArray(parsed.removed) ? parsed.removed : [],
      values: parsed && typeof parsed.values === "object" && parsed.values ? parsed.values : {},
      savedAt: row.updated_at,
    };
  });
  return json({ ok: true, plan, saved_presets: limits.presets, presets });
}

async function savePreset(request, env) {
  const account = await requireAccount(request, env);
  if (account.response) return account.response;
  const { user, plan, limits } = account;
  if (limits.presets < 1) {
    return json({ error: "plan_required", plan, saved_presets: limits.presets }, 403);
  }
  let body = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }
  const name = String((body && body.name) || "").trim().slice(0, 60);
  if (!name) return json({ error: "name_required" }, 400);
  const removed = Array.isArray(body.removed) ? body.removed.map(String).slice(0, 200) : [];
  const values = body && typeof body.values === "object" && body.values ? body.values : {};
  const kept = {};
  for (const [key, value] of Object.entries(values)) {
    if (typeof value === "string") kept[String(key)] = value;
    if (Object.keys(kept).length >= 200) break;
  }
  const now = new Date().toISOString();
  let existing;
  try {
    existing = await env.DB.prepare("SELECT id FROM presets WHERE user_id = ? AND name = ?")
      .bind(user.id, name)
      .first();
  } catch {
    return json({ error: "storage_unavailable" }, 503);
  }
  let count;
  try {
    count = await countPresets(env, user.id);
  } catch {
    return json({ error: "storage_unavailable" }, 503);
  }
  if (!existing && count >= limits.presets) {
    return json({ error: "preset_cap", plan, saved_presets: limits.presets, count }, 409);
  }
  const id = existing ? existing.id : `preset_${crypto.randomUUID()}`;
  try {
    if (existing) {
      await env.DB.prepare("UPDATE presets SET body = ?, updated_at = ? WHERE id = ? AND user_id = ?")
        .bind(JSON.stringify({ removed, values: kept }), now, id, user.id)
        .run();
    } else {
      await env.DB.prepare(
        "INSERT INTO presets (id, user_id, name, body, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
      )
        .bind(id, user.id, name, JSON.stringify({ removed, values: kept }), now, now)
        .run();
      count += 1;
    }
  } catch {
    return json({ error: "storage_unavailable" }, 503);
  }
  return json({
    ok: true,
    preset: { id, name, removed, values: kept, savedAt: now },
    saved_presets: limits.presets,
    count,
  });
}

async function countPresets(env, userId) {
  const row = await env.DB.prepare("SELECT COUNT(*) AS n FROM presets WHERE user_id = ?").bind(userId).first();
  return row && Number.isFinite(Number(row.n)) ? Number(row.n) : 0;
}

async function deletePreset(request, env) {
  const account = await requireAccount(request, env);
  if (account.response) return account.response;
  const { user, limits } = account;
  if (limits.presets < 1) {
    return json({ error: "plan_required", saved_presets: limits.presets }, 403);
  }
  const url = new URL(request.url);
  let id = (url.searchParams.get("id") || "").trim();
  if (!id) {
    try {
      const body = await request.json();
      id = String((body && body.id) || "").trim();
    } catch {
      id = "";
    }
  }
  if (!id) return json({ error: "id_required" }, 400);
  try {
    await env.DB.prepare("DELETE FROM presets WHERE id = ? AND user_id = ?").bind(id, user.id).run();
    const count = await countPresets(env, user.id);
    return json({ ok: true, id, count, saved_presets: limits.presets });
  } catch {
    return json({ error: "storage_unavailable" }, 503);
  }
}

async function exportReport(request, env) {
  const account = await requireAccount(request, env);
  if (account.response) return account.response;
  const { user, plan, limits } = account;
  if (!limits.reports.length || limits.reportsPerMonth < 1) {
    return json({ error: "plan_required", plan, reports: limits.reports }, 403);
  }
  let body = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }
  const format = String((body && body.format) || "csv").toLowerCase();
  const wanted = format === "json" ? "JSON" : format === "csv" ? "CSV" : "";
  if (!wanted) return json({ error: "format_unknown", reports: limits.reports }, 400);
  if (limits.reports.indexOf(wanted) === -1) {
    return json({ error: "report_format_not_in_plan", plan, reports: limits.reports }, 403);
  }
  const used = await countSince(env, "report_exports", user.id);
  if (used >= limits.reportsPerMonth) {
    return json({
      error: "monthly_limit",
      plan,
      report_exports_per_month: limits.reportsPerMonth,
      used,
    }, 429);
  }
  const files = cleanFiles(body && body.files, 1);
  const id = `report_${crypto.randomUUID()}`;
  try {
    await env.DB.prepare("INSERT INTO report_exports (id, user_id, format, files, created_at) VALUES (?, ?, ?, ?, ?)")
      .bind(id, user.id, wanted.toLowerCase(), files, new Date().toISOString())
      .run();
  } catch {
    return json({ error: "storage_unavailable" }, 503);
  }
  return json({
    ok: true,
    export_id: id,
    format: wanted,
    files,
    reports: limits.reports,
    remaining: Math.max(0, limits.reportsPerMonth - used - 1),
    report_exports_per_month: limits.reportsPerMonth,
  });
}

// The routes this module answers, or null for a path that is not one of them.
export async function handlePaidApi(request, env, path, method) {
  if (!path || path.indexOf("/api/") !== 0) return null;
  try {
    if (path === "/api/batch/start") {
      if (method === "POST") return await batchStart(request, env);
      return json({ error: "method_not_allowed" }, 405);
    }
    if (path === "/api/presets") {
      if (method === "GET") return await listPresets(request, env);
      if (method === "POST") return await savePreset(request, env);
      if (method === "DELETE") return await deletePreset(request, env);
      return json({ error: "method_not_allowed" }, 405);
    }
    if (path === "/api/report") {
      if (method === "POST") return await exportReport(request, env);
      return json({ error: "method_not_allowed" }, 405);
    }
    return null;
  } catch {
    return json({ error: "storage_unavailable" }, 503);
  }
}
