-- One consented recovery per abandoned checkout, and one fulfilment row per
-- promise a paid plan sells. Neither table changes the checkout path.
CREATE TABLE IF NOT EXISTS checkout_recovery (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  plan TEXT NOT NULL,
  amount_usd REAL NOT NULL,
  consented_at TEXT NOT NULL,
  reminded_at TEXT,
  created_at TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_checkout_recovery_once
  ON checkout_recovery (email, plan);

CREATE TABLE IF NOT EXISTS fulfilment (
  id TEXT PRIMARY KEY,
  plan TEXT NOT NULL,
  promise TEXT NOT NULL,
  cost_usd REAL NOT NULL,
  price_usd REAL NOT NULL,
  margin_usd REAL NOT NULL,
  target_date TEXT NOT NULL,
  status TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_fulfilment_promise
  ON fulfilment (plan, promise);
