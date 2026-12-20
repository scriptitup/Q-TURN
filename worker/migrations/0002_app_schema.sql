-- App schema (MVP) for Fee Queue Manager.
-- Assumptions (confirmed by user direction: D1 + Worker, Supabase Auth; MVP defaults):
-- - students are authenticated Supabase users (user_id stored as TEXT)
-- - admin is a Supabase user with organization_members.role='admin'
-- - decline/expiry removes person from active queue; next waiting person is offered
-- - offer timeout / slot duration stored on queue (minutes); expires_at stored on offers
-- - one org / one active queue for MVP, but schema supports org/queue records

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS organizations (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS organization_members (
  organization_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin', 'staff')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (organization_id, user_id),
  FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS queues (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL,
  name TEXT NOT NULL,
  service_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'open', 'paused', 'closed')),
  slot_minutes INTEGER NOT NULL DEFAULT 10 CHECK (slot_minutes > 0),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS queue_entries (
  id TEXT PRIMARY KEY,
  queue_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  queue_number INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'waiting' CHECK (
    status IN ('waiting', 'offered', 'booked', 'served', 'declined', 'expired', 'cancelled')
  ),
  joined_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  FOREIGN KEY (queue_id) REFERENCES queues(id) ON DELETE CASCADE,
  UNIQUE (queue_id, queue_number),
  UNIQUE (queue_id, user_id)
);

CREATE TABLE IF NOT EXISTS offers (
  id TEXT PRIMARY KEY,
  queue_entry_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'declined', 'expired')),
  expires_at TEXT NOT NULL,
  responded_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  FOREIGN KEY (queue_entry_id) REFERENCES queue_entries(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS appointments (
  id TEXT PRIMARY KEY,
  queue_entry_id TEXT NOT NULL,
  starts_at TEXT NOT NULL,
  ends_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'booked' CHECK (status IN ('booked', 'served', 'cancelled', 'no_show')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  FOREIGN KEY (queue_entry_id) REFERENCES queue_entries(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_queue_entries_queue_status ON queue_entries(queue_id, status);
CREATE INDEX IF NOT EXISTS idx_queue_entries_queue_number ON queue_entries(queue_id, queue_number);
CREATE INDEX IF NOT EXISTS idx_offers_status_expires_at ON offers(status, expires_at);
CREATE INDEX IF NOT EXISTS idx_offers_queue_entry_id ON offers(queue_entry_id);
CREATE INDEX IF NOT EXISTS idx_appointments_queue_entry_id ON appointments(queue_entry_id);
CREATE INDEX IF NOT EXISTS idx_queues_org_status ON queues(organization_id, status);
CREATE INDEX IF NOT EXISTS idx_org_members_user_id ON organization_members(user_id);
