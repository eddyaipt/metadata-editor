// Server-only trial_task settlement for this site's fixed project
// prj_6b4c9066-d75. One shipsite_events row per logical job — a completed edit
// delivery that the existing /api/usage/result completion ping reports. The
// browser can never write the name itself (SERVER_EVENTS refuses it in
// backend/api.mjs) and never supplies a measured field: access, cost,
// allowance and hit are derived here from the Worker's own session and
// database, never from the request body, the page's claims or the price list.
//
// The row id is "evs_" plus the first 16 lowercase hex characters of the
// SHA-256 of the UTF-8 JSON array ["trial_task", projectId, stableJobId], so a
// replayed completion ping for the same job is ignored (INSERT OR IGNORE)
// instead of counted twice.

import { readSession } from "./auth.mjs";

const FIXED_PROJECT_ID = "prj_6b4c9066-d75";
const JOB_ID = /^[a-f0-9]{32}$/;

const enc = new TextEncoder();

async function sha256Hex(text) {
  const bytes = await crypto.subtle.digest("SHA-256", enc.encode(text));
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Settles one trial_task row for the job `stableJobId` the completion ping
 * carries. Returns {settled, written, reason}: written is true only when this
 * call inserted the row (a replay of the same job returns settled with
 * written false, because the row already exists). Never throws. */
export async function settleTrialTask(env, request, stableJobId, path) {
  if (!env || !env.DB) return { settled: false, written: false, reason: "no_db" };
  const project = String(env.SHIPSITE_PROJECT_ID || "");
  if (project !== FIXED_PROJECT_ID) return { settled: false, written: false, reason: "project" };
  const jobId = typeof stableJobId === "string" ? stableJobId.trim().toLowerCase() : "";
  if (!JOB_ID.test(jobId)) return { settled: false, written: false, reason: "job_id" };

  // access: free or paid, from the account's actual entitlement — the active
  // subscription row the payment webhook / confirm wrote (this backend has no
  // packs). A signed-out visitor is free. A read that fails leaves the field
  // null rather than guessing.
  let access = null;
  try {
    const session = await readSession(env.DB, request);
    if (session && session.email) {
      const row = await env.DB.prepare(
        "SELECT tier FROM shipsite_subscriptions WHERE email = ? AND status IN ('active','trialing','past_due','canceling') AND tier IN ('pro','studio') ORDER BY updated_at DESC LIMIT 1",
      )
        .bind(String(session.email).toLowerCase())
        .first();
      access = row && row.tier ? "paid" : "free";
    } else if (!session) {
      access = "free";
    }
  } catch (error) {
    console.error("trial_task entitlement read failed", String(error && error.message ? error.message : error));
    access = null;
  }

  // outcome: the completion ping fires only after a usable file has been
  // delivered to the visitor, so the one server-evidenced outcome here is ok.
  const outcome = "ok";
  // cost_micros: the edit runs on the visitor's device; the Worker's actual
  // cost per delivered job — retries included, the client sends one ping per
  // delivery — is zero.
  const costMicros = 0;
  // allowance: the free plan has no per-30-day limit on edits (its cap is one
  // photo per batch, not per period), so there is no free per-30-day allowance
  // to record, and no account can reach one.
  const allowance = null;
  const hit = 0;

  const occurredAt = new Date().toISOString();
  // covered_from: complete, continuous measurement under this policy starts
  // with the settlements this deployed code writes — there is no earlier
  // period it covers, so the anchor is this settlement, not an invented date.
  const coveredFrom = occurredAt;

  const props = JSON.stringify({
    project,
    job_id: jobId,
    access,
    outcome,
    cost_micros: costMicros,
    allowance,
    hit,
    covered_from: coveredFrom,
  });
  const id = "evs_" + (await sha256Hex(JSON.stringify(["trial_task", project, jobId]))).slice(0, 16);
  try {
    const result = await env.DB.prepare(
      "INSERT OR IGNORE INTO shipsite_events (id, name, path, props, sid, created_at, occurred_at) VALUES (?, 'trial_task', ?, ?, '', ?, ?)",
    )
      .bind(id, path || "", props, occurredAt, occurredAt)
      .run();
    return { settled: true, written: Number(result.meta && result.meta.changes) > 0 };
  } catch (error) {
    console.error("trial_task settlement failed", String(error && error.message ? error.message : error));
    return { settled: false, written: false, reason: "store_failed" };
  }
}
