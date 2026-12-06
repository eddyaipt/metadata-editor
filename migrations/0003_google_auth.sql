-- Google sign-in and the sessions it starts: one row per Google account that
-- has signed in, one row per live session. The photo work stays in the
-- visitor's browser; these tables only record who is signed in and what the
-- visitor bought.

CREATE TABLE IF NOT EXISTS google_users (
  sub TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  name TEXT,
  picture TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS shipsite_sessions (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  user_sub TEXT NOT NULL,
  user_email TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_shipsite_sessions_sub
  ON shipsite_sessions (user_sub);

CREATE TABLE IF NOT EXISTS shipsite_subscriptions (
  email TEXT PRIMARY KEY,
  tier TEXT NOT NULL,
  status TEXT NOT NULL,
  provider TEXT NOT NULL DEFAULT 'waffo',
  provider_subscription_id TEXT,
  current_period_end TEXT,
  updated_at TEXT NOT NULL
);
