// Google sign-in for Metadata Editor: the OAuth handshake's state cookie, the
// D1 session rows, and the cookies the browser carries. The photo work itself
// never touches this module — it runs in the visitor's browser.
//
// Sessions are a random token; the browser holds the token in an httpOnly
// cookie and D1 holds only its SHA-256 hash, so a database leak cannot be
// replayed as a session. A readable hint cookie (shipsite_session_hint=1)
// lets the header know a session may exist without logging a 401 on every
// signed-out page view.

const SESSION_COOKIE = "shipsite_session";
const HINT_COOKIE = "shipsite_session_hint";
const STATE_COOKIE = "shipsite_oauth_state";
const SESSION_DAYS = 30;
const STATE_SECONDS = 600;

const enc = new TextEncoder();

function hex(bytes) {
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
}

async function sha256Hex(text) {
  return hex(new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(text))));
}

async function hmacHex(key, text) {
  const cryptoKey = await crypto.subtle.importKey("raw", enc.encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(new Uint8Array(await crypto.subtle.sign("HMAC", cryptoKey, enc.encode(text))));
}

function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** The key the state cookie is signed with: the Google client secret when it is set, else a local dev value. */
function stateKey(env) {
  return env.GOOGLE_CLIENT_SECRET || "shipsite-local-state-key";
}

/** A signed one-time state: base64url(JSON payload).hmac — the payload carries the nonce and where to come back to. */
export async function makeState(env, returnTo) {
  const payload = btoa(JSON.stringify({ n: hex(crypto.getRandomValues(new Uint8Array(16))), r: returnTo }))
    .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return `${payload}.${await hmacHex(stateKey(env), payload)}`;
}

/** Checks a state value against the signed cookie the start route set. Returns the returnTo path or null. */
export async function checkState(env, stateParam, stateCookie) {
  if (!stateParam || !stateCookie || !timingSafeEqual(stateParam, stateCookie)) return null;
  const dot = stateParam.lastIndexOf(".");
  if (dot < 1) return null;
  const payload = stateParam.slice(0, dot);
  const sig = stateParam.slice(dot + 1);
  if (!timingSafeEqual(sig, await hmacHex(stateKey(env), payload))) return null;
  try {
    const parsed = JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/")));
    const returnTo = typeof parsed.r === "string" ? parsed.r : "/";
    return safeReturnTo(returnTo);
  } catch {
    return null;
  }
}

/** A returnTo the site may redirect to: a same-origin path, no scheme, no authority. */
export function safeReturnTo(value) {
  const returnTo = typeof value === "string" ? value : "/";
  // Only same-site paths: no scheme, no authority, no open redirect.
  return /^\/(?!\/)(?!.*[\\])[^?#]*(\?[^#]*)?$/.test(returnTo) ? returnTo : "/";
}

const secureCookie = (name, value, maxAge, httpOnly) =>
  `${name}=${value}; Path=/; Max-Age=${maxAge}; SameSite=Lax; Secure${httpOnly ? "; HttpOnly" : ""}`;

export function stateCookieHeader(value) {
  return secureCookie(STATE_COOKIE, value, STATE_SECONDS, true);
}

export function clearStateCookieHeader() {
  return `${STATE_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax; Secure; HttpOnly`;
}

export function cookieHeaderOf(request) {
  const header = request.headers.get("cookie") || "";
  const jar = {};
  for (const part of header.split(";")) {
    const eq = part.indexOf("=");
    if (eq > 0) jar[part.slice(0, eq).trim()] = part.slice(eq + 1).trim();
  }
  return jar;
}

export function readStateCookie(request) {
  return cookieHeaderOf(request)[STATE_COOKIE] || null;
}

/** One session row per sign-in; answers the token the browser keeps. */
export async function createSession(db, user) {
  const token = hex(crypto.getRandomValues(new Uint8Array(32)));
  const now = new Date();
  const expires = new Date(now.getTime() + SESSION_DAYS * 86_400_000);
  await db.prepare(
    "INSERT INTO shipsite_sessions (id, token_hash, user_sub, user_email, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?)",
  ).bind(crypto.randomUUID(), await sha256Hex(token), user.sub, user.email, now.toISOString(), expires.toISOString()).run();
  return [
    secureCookie(SESSION_COOKIE, token, SESSION_DAYS * 86_400, true),
    secureCookie(HINT_COOKIE, "1", SESSION_DAYS * 86_400, false),
  ];
}

/** The signed-in visitor for this request's session cookie, or null. */
export async function readSession(db, request) {
  const token = cookieHeaderOf(request)[SESSION_COOKIE];
  if (!token) return null;
  const hash = await sha256Hex(token);
  const row = await db.prepare(
    `SELECT s.user_sub AS sub, s.user_email AS email, s.expires_at AS expires_at,
            u.name AS name, u.picture AS picture
       FROM shipsite_sessions s LEFT JOIN google_users u ON u.sub = s.user_sub
      WHERE s.token_hash = ?`,
  ).bind(hash).first();
  if (!row) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) {
    await db.prepare("DELETE FROM shipsite_sessions WHERE token_hash = ?").bind(hash).run();
    return null;
  }
  return { sub: row.sub, email: row.email, name: row.name, picture: row.picture };
}

/** Ends the session this request carries and clears both cookies. */
export async function destroySession(db, request) {
  const token = cookieHeaderOf(request)[SESSION_COOKIE];
  if (token) {
    await db.prepare("DELETE FROM shipsite_sessions WHERE token_hash = ?").bind(await sha256Hex(token)).run();
  }
  return [
    `${SESSION_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax; Secure; HttpOnly`,
    `${HINT_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`,
  ];
}
