-- Minimal table used by GET /health to confirm D1 read/write works.
-- Full application schema comes in the next migration(s) after MVP rules are frozen.
CREATE TABLE IF NOT EXISTS health_checks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  note TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
