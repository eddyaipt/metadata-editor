-- QA and owner-accounts.md read shipsite_events.occurred_at. Tables
-- created by 0010 stored the same instant in created_at only.
ALTER TABLE shipsite_events ADD COLUMN occurred_at TEXT;
UPDATE shipsite_events SET occurred_at = created_at WHERE occurred_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_shipsite_events_occurred
  ON shipsite_events (occurred_at DESC);
