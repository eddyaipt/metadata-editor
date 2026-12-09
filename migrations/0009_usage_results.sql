-- Real weekly-results counter: one row per UTC day, counting completed
-- edit downloads the editor pings from the visitor's browser (no photo, no
-- identifier, only the count).
CREATE TABLE IF NOT EXISTS usage_results (
  day TEXT PRIMARY KEY,
  downloads INTEGER NOT NULL DEFAULT 0
);
