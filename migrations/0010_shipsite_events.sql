-- Visitor events the owner's analytics reads: one row per POST to
-- /api/_site/events. props is JSON. name is page_view, task_start,
-- task_complete, task_error, export, checkout, purchase or refund.
CREATE TABLE IF NOT EXISTS shipsite_events (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  path TEXT,
  props TEXT,
  sid TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_shipsite_events_created
  ON shipsite_events (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_shipsite_events_name
  ON shipsite_events (name, created_at DESC);
