-- Extra safety constraints for race/idempotency (D1/SQLite).

-- At most one pending offer per queue entry.
CREATE UNIQUE INDEX IF NOT EXISTS idx_offers_one_pending_per_entry
ON offers(queue_entry_id)
WHERE status = 'pending';

-- At most one booked/served appointment per queue entry (MVP).
CREATE UNIQUE INDEX IF NOT EXISTS idx_appointments_one_active_per_entry
ON appointments(queue_entry_id)
WHERE status IN ('booked', 'served');

-- Prevent duplicate active waiting/offered entries per user+queue beyond the existing UNIQUE(queue_id,user_id).
-- (The table-level UNIQUE already exists; this is documentation only.)
