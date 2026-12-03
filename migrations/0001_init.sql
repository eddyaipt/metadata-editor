-- The site's own database: the messages its contact form stores.
-- Shape fixed by the platform's Studio inbox: one row per message, the form's
-- fields in `payload` as JSON, created_at an ISO 8601 time.
CREATE TABLE IF NOT EXISTS shipsite_contact_messages (
  id TEXT PRIMARY KEY,
  path TEXT,
  payload TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_shipsite_contact_created
  ON shipsite_contact_messages (created_at DESC);
