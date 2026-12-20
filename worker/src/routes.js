import { json, errorJson } from "./http.js";
import { requireAuth, requireOrgRole } from "./auth.js";

function nowIso() {
  return new Date().toISOString();
}

function id() {
  return crypto.randomUUID();
}

async function readJson(request) {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

function asNonEmptyString(v) {
  return typeof v === "string" && v.trim() ? v.trim() : null;
}

function asPositiveInt(v, fallback) {
  if (v === undefined || v === null || v === "") return fallback;
  const n = Number(v);
  if (!Number.isInteger(n) || n <= 0) return null;
  return n;
}

export async function createOrganization(request, env) {
  const auth = await requireAuth(request, env);
  if (auth.response) return auth.response;
  const existing = await env.DB.prepare(
    `SELECT o.id, o.name, m.role
     FROM organizations o
     JOIN organization_members m ON m.organization_id = o.id
     WHERE m.user_id = ?
     ORDER BY o.created_at ASC LIMIT 1`
  ).bind(auth.user.id).first();
  if (existing) {
    return json({
      ok: true,
      organization: { id: existing.id, name: existing.name },
      membership: { organization_id: existing.id, user_id: auth.user.id, role: existing.role },
      existing: true,
    });
  }
  const body = await readJson(request);
  const name = asNonEmptyString(body?.name);
  if (!name) return errorJson(400, "bad_request", "name is required.");

  const orgId = id();
  const createdAt = nowIso();
  await env.DB.batch([
    env.DB.prepare("INSERT INTO organizations (id, name, created_at) VALUES (?, ?, ?)")
      .bind(orgId, name, createdAt),
    env.DB.prepare(
      "INSERT INTO organization_members (organization_id, user_id, role, created_at) VALUES (?, ?, 'admin', ?)"
    ).bind(orgId, auth.user.id, createdAt),
  ]);

  return json({
    ok: true,
    organization: { id: orgId, name, created_at: createdAt },
    membership: { organization_id: orgId, user_id: auth.user.id, role: "admin" },
  }, 201);
}

export async function listMyQueues(request, env) {
  const auth = await requireAuth(request, env);
  if (auth.response) return auth.response;
  const queues = await env.DB.prepare(
    `SELECT q.id, q.organization_id, q.name, q.service_name, q.status, q.slot_minutes, q.created_at,
            o.name AS organization_name
     FROM queues q
     JOIN organizations o ON o.id = q.organization_id
     JOIN organization_members m ON m.organization_id = q.organization_id
     WHERE m.user_id = ?
     ORDER BY CASE q.status WHEN 'open' THEN 0 WHEN 'paused' THEN 1 ELSE 2 END, q.created_at DESC`
  ).bind(auth.user.id).all();
  return json({ ok: true, queues: queues.results || [] });
}

export async function listAvailableQueues(request, env) {
  const queues = await env.DB.prepare(
    `SELECT q.id, q.name, q.service_name, q.status, q.slot_minutes, o.name AS organization_name,
            (SELECT COUNT(*) FROM queue_entries e WHERE e.queue_id = q.id AND e.status = 'waiting') AS waiting_count
     FROM queues q JOIN organizations o ON o.id = q.organization_id
     WHERE q.status = 'open' ORDER BY q.created_at DESC`
  ).all();
  return json({ ok: true, queues: queues.results || [] });
}

export async function createQueue(request, env) {
  const auth = await requireAuth(request, env);
  if (auth.response) return auth.response;
  const body = await readJson(request);
  const organizationId = asNonEmptyString(body?.organization_id);
  const name = asNonEmptyString(body?.name);
  const serviceName = asNonEmptyString(body?.service_name);
  const slotMinutes = asPositiveInt(body?.slot_minutes, 10);
  const status = asNonEmptyString(body?.status) || "draft";

  if (!organizationId || !name || !serviceName) {
    return errorJson(400, "bad_request", "organization_id, name, and service_name are required.");
  }
  if (!["draft", "open"].includes(status)) {
    return errorJson(400, "bad_request", "status must be draft or open.");
  }
  if (slotMinutes === null) {
    return errorJson(400, "bad_request", "slot_minutes must be a positive integer.");
  }

  const roleCheck = await requireOrgRole(env, organizationId, auth.user.id, ["admin", "staff"]);
  if (roleCheck.response) return roleCheck.response;

  const org = await env.DB.prepare("SELECT id FROM organizations WHERE id = ?").bind(organizationId).first();
  if (!org) return errorJson(404, "not_found", "Organization not found.");

  const queueId = id();
  const createdAt = nowIso();
  await env.DB.prepare(
    `INSERT INTO queues (id, organization_id, name, service_name, status, slot_minutes, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).bind(queueId, organizationId, name, serviceName, status, slotMinutes, createdAt).run();

  return json({
    ok: true,
    queue: {
      id: queueId,
      organization_id: organizationId,
      name,
      service_name: serviceName,
       status,
      slot_minutes: slotMinutes,
      created_at: createdAt,
    },
  }, 201);
}

export async function updateQueue(request, env, queueId) {
  const auth = await requireAuth(request, env);
  if (auth.response) return auth.response;
  const body = await readJson(request);
  const status = asNonEmptyString(body?.status);
  const allowed = ["draft", "open", "paused", "closed"];
  if (!status || !allowed.includes(status)) {
    return errorJson(400, "bad_request", `status is required (${allowed.join(", ")}).`);
  }

  const queue = await env.DB.prepare("SELECT * FROM queues WHERE id = ?").bind(queueId).first();
  if (!queue) return errorJson(404, "not_found", "Queue not found.");
  const roleCheck = await requireOrgRole(env, queue.organization_id, auth.user.id, ["admin", "staff"]);
  if (roleCheck.response) return roleCheck.response;

  await env.DB.prepare("UPDATE queues SET status = ? WHERE id = ?").bind(status, queueId).run();
  return json({ ok: true, queue: { ...queue, status } });
}

export async function deleteQueue(request, env, queueId) {
  const auth = await requireAuth(request, env);
  if (auth.response) return auth.response;
  const queue = await env.DB.prepare("SELECT id, organization_id FROM queues WHERE id = ?").bind(queueId).first();
  if (!queue) return errorJson(404, "not_found", "Queue not found.");
  const roleCheck = await requireOrgRole(env, queue.organization_id, auth.user.id, ["admin"]);
  if (roleCheck.response) return roleCheck.response;

  const entries = await env.DB.prepare("SELECT id FROM queue_entries WHERE queue_id = ?").bind(queueId).all();
  const statements = [];
  for (const entry of entries.results || []) {
    statements.push(env.DB.prepare("DELETE FROM appointments WHERE queue_entry_id = ?").bind(entry.id));
    statements.push(env.DB.prepare("DELETE FROM offers WHERE queue_entry_id = ?").bind(entry.id));
  }
  statements.push(env.DB.prepare("DELETE FROM queue_entries WHERE queue_id = ?").bind(queueId));
  statements.push(env.DB.prepare("DELETE FROM queues WHERE id = ?").bind(queueId));
  for (let i = 0; i < statements.length; i += 50) await env.DB.batch(statements.slice(i, i + 50));
  return json({ ok: true, queue_id: queueId, deleted: true });
}

export async function getQueue(request, env, queueId) {
  const queue = await env.DB.prepare(
    `SELECT q.id, q.organization_id, q.name, q.service_name, q.status, q.slot_minutes, q.created_at,
            o.name AS organization_name
     FROM queues q JOIN organizations o ON o.id = q.organization_id
     WHERE q.id = ?`
  ).bind(queueId).first();
  if (!queue) return errorJson(404, "not_found", "Queue not found.");
  const counts = await env.DB.prepare(
    `SELECT
       COUNT(*) AS total_count,
       SUM(CASE WHEN status = 'waiting' THEN 1 ELSE 0 END) AS waiting_count,
       SUM(CASE WHEN status IN ('waiting', 'offered') THEN 1 ELSE 0 END) AS active_count
     FROM queue_entries WHERE queue_id = ?`
  ).bind(queueId).first();
  return json({ ok: true, queue: { ...queue, ...counts } });
}

export async function joinQueue(request, env, queueId) {
  const auth = await requireAuth(request, env);
  if (auth.response) return auth.response;

  const queue = await env.DB.prepare("SELECT * FROM queues WHERE id = ?").bind(queueId).first();
  if (!queue) return errorJson(404, "not_found", "Queue not found.");
  if (queue.status !== "open") {
    return errorJson(409, "queue_not_open", "Queue is not open for joining.");
  }

  // Prevent duplicate join (UNIQUE(queue_id,user_id) also enforces).
  const existing = await env.DB.prepare(
    "SELECT id, queue_number, status, joined_at FROM queue_entries WHERE queue_id = ? AND user_id = ?"
  ).bind(queueId, auth.user.id).first();
  if (existing) {
    return errorJson(409, "already_joined", "User already has an entry in this queue.", { entry: existing });
  }

  const entryId = id();
  const ts = nowIso();
  // Atomic queue number assignment in a single statement; UNIQUE(queue_id,queue_number) is safety net.
  try {
    const inserted = await env.DB.prepare(
      `INSERT INTO queue_entries (id, queue_id, user_id, queue_number, status, joined_at, updated_at)
       SELECT ?, ?, ?, COALESCE(MAX(queue_number), 0) + 1, 'waiting', ?, ?
       FROM queue_entries WHERE queue_id = ?
       RETURNING id, queue_id, user_id, queue_number, status, joined_at, updated_at`
    ).bind(entryId, queueId, auth.user.id, ts, ts, queueId).first();

    return json({ ok: true, entry: inserted }, 201);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    // Handle race on UNIQUE(queue_id,user_id) or queue_number.
    if (msg.includes("UNIQUE")) {
      const raced = await env.DB.prepare(
        "SELECT id, queue_number, status, joined_at FROM queue_entries WHERE queue_id = ? AND user_id = ?"
      ).bind(queueId, auth.user.id).first();
      if (raced) return errorJson(409, "already_joined", "User already has an entry in this queue.", { entry: raced });
      return errorJson(409, "conflict", "Could not join queue due to a conflict. Please retry.");
    }
    throw err;
  }
}

export async function getMyQueueStatus(request, env, queueId) {
  const auth = await requireAuth(request, env);
  if (auth.response) return auth.response;

  const queue = await env.DB.prepare(
    "SELECT id, name, service_name, status, slot_minutes FROM queues WHERE id = ?"
  ).bind(queueId).first();
  if (!queue) return errorJson(404, "not_found", "Queue not found.");

  const counts = await env.DB.prepare(
    `SELECT COUNT(*) AS total_count,
            SUM(CASE WHEN status = 'waiting' THEN 1 ELSE 0 END) AS waiting_count,
            SUM(CASE WHEN status IN ('waiting', 'offered') THEN 1 ELSE 0 END) AS active_count
     FROM queue_entries WHERE queue_id = ?`
  ).bind(queueId).first();

  const entry = await env.DB.prepare(
    `SELECT id, queue_id, queue_number, status, joined_at, updated_at
     FROM queue_entries WHERE queue_id = ? AND user_id = ?`
  ).bind(queueId, auth.user.id).first();
  if (!entry) return errorJson(404, "not_found", "No queue entry found for this user.");

  const position = await env.DB.prepare(
    `SELECT COUNT(*) AS people_ahead FROM queue_entries
     WHERE queue_id = ? AND queue_number < ? AND status IN ('waiting', 'offered')`
  ).bind(queueId, entry.queue_number).first();

  // Include latest offer if any (useful for offered state).
  const offer = await env.DB.prepare(
    `SELECT id, status, expires_at, responded_at, created_at
     FROM offers WHERE queue_entry_id = ? ORDER BY created_at DESC LIMIT 1`
  ).bind(entry.id).first();

  const waitingCount = Math.max(0, Number(entry.queue_number || 1) - 1);
  return json({ ok: true, queue: { ...queue, ...counts, waiting_count: waitingCount }, entry: { ...entry, people_ahead: Number(position?.people_ahead || 0), position: Number(position?.people_ahead || 0) + 1 }, offer: offer || null });
}

export async function cancelMyEntry(request, env, queueId) {
  const auth = await requireAuth(request, env);
  if (auth.response) return auth.response;

  const entry = await env.DB.prepare(
    "SELECT id, status FROM queue_entries WHERE queue_id = ? AND user_id = ?"
  ).bind(queueId, auth.user.id).first();
  if (!entry) return errorJson(404, "not_found", "No queue entry found for this user.");

  if (entry.status !== "waiting") {
    return errorJson(409, "invalid_state", "Only waiting entries can be cancelled.", { status: entry.status });
  }

  const ts = nowIso();
  const result = await env.DB.prepare(
    "UPDATE queue_entries SET status = 'cancelled', updated_at = ? WHERE id = ? AND status = 'waiting'"
  ).bind(ts, entry.id).run();

  if (!result.meta || result.meta.changes === 0) {
    return errorJson(409, "invalid_state", "Entry could not be cancelled (state may have changed).");
  }
  return json({ ok: true, entry: { id: entry.id, status: "cancelled", updated_at: ts } });
}

function addMinutes(iso, minutes) {
  return new Date(new Date(iso).getTime() + minutes * 60 * 1000).toISOString();
}

async function getOfferWithEntry(env, offerId) {
  return env.DB.prepare(
    `SELECT o.id AS offer_id, o.queue_entry_id, o.status AS offer_status, o.expires_at, o.responded_at, o.created_at AS offer_created_at,
            e.id AS entry_id, e.queue_id, e.user_id, e.queue_number, e.status AS entry_status
     FROM offers o
     JOIN queue_entries e ON e.id = o.queue_entry_id
     WHERE o.id = ?`
  ).bind(offerId).first();
}

async function expireOfferIfNeeded(env, offerRow) {
  if (!offerRow) return { expired: false, offer: null };
  if (offerRow.offer_status !== 'pending') return { expired: false, offer: offerRow };
  const now = Date.now();
  const exp = Date.parse(offerRow.expires_at);
  if (Number.isNaN(exp) || exp > now) return { expired: false, offer: offerRow };

  const ts = nowIso();
  // Only expire if still pending (and entry still offered) - guarded update.
  const offerRes = await env.DB.prepare(
    "UPDATE offers SET status='expired', responded_at=? WHERE id=? AND status='pending'"
  ).bind(ts, offerRow.offer_id).run();
  if (!offerRes.meta || offerRes.meta.changes === 0) {
    const fresh = await getOfferWithEntry(env, offerRow.offer_id);
    return { expired: fresh?.offer_status === 'expired', offer: fresh };
  }
  await env.DB.prepare(
    "UPDATE queue_entries SET status='expired', updated_at=? WHERE id=? AND status='offered'"
  ).bind(ts, offerRow.queue_entry_id).run();
  const fresh = await getOfferWithEntry(env, offerRow.offer_id);
  return { expired: true, offer: fresh };
}

async function offerNextInQueue(env, queueId) {
  const queue = await env.DB.prepare("SELECT * FROM queues WHERE id = ?").bind(queueId).first();
  if (!queue) return { error: errorJson(404, 'not_found', 'Queue not found.') };
  if (queue.status !== 'open') return { error: errorJson(409, 'queue_not_open', 'Queue is not open.') };
  const ts = nowIso();
  const pendingOffer = await env.DB.prepare(
    `SELECT o.id
     FROM offers o
     JOIN queue_entries e ON e.id = o.queue_entry_id
     WHERE e.queue_id = ? AND o.status = 'pending' AND o.expires_at > ?
     LIMIT 1`
  ).bind(queueId, ts).first();
  if (pendingOffer) {
    return { error: errorJson(409, 'offer_pending', 'Wait for the current queue offer to be answered.') };
  }

  const claimed = await env.DB.prepare(
    `UPDATE queue_entries
     SET status='offered', updated_at=?
     WHERE id = (
       SELECT id FROM queue_entries
       WHERE queue_id=? AND status='waiting'
       ORDER BY queue_number ASC LIMIT 1
     ) AND status='waiting'
     RETURNING id, queue_id, user_id, queue_number, status, joined_at, updated_at`
  ).bind(ts, queueId).first();

  if (!claimed) {
    return { ok: true, queue_id: queueId, entry: null, message: 'No waiting entries.' };
  }

  const offer = {
    id: id(),
    queue_entry_id: claimed.id,
    status: 'pending',
    expires_at: addMinutes(ts, queue.slot_minutes || 10),
    created_at: ts,
  };
  await env.DB.prepare(
    `INSERT INTO offers (id, queue_entry_id, status, expires_at, created_at)
     VALUES (?, ?, ?, ?, ?)`
  ).bind(offer.id, offer.queue_entry_id, offer.status, offer.expires_at, offer.created_at).run();
  return { ok: true, queue_id: queueId, entry: claimed, offer };
}

export async function offerNext(request, env, queueId) {
  const auth = await requireAuth(request, env);
  if (auth.response) return auth.response;
  const queue = await env.DB.prepare("SELECT organization_id FROM queues WHERE id = ?").bind(queueId).first();
  if (!queue) return errorJson(404, 'not_found', 'Queue not found.');
  const roleCheck = await requireOrgRole(env, queue.organization_id, auth.user.id, ['admin', 'staff']);
  if (roleCheck.response) return roleCheck.response;

  const result = await offerNextInQueue(env, queueId);
  if (result.error) return result.error;
  return json(result, result.entry === null ? 200 : 201);
}

export async function approveOffer(request, env, offerId) {
  const auth = await requireAuth(request, env);
  if (auth.response) return auth.response;

  let row = await getOfferWithEntry(env, offerId);
  if (!row) return errorJson(404, 'not_found', 'Offer not found.');
  if (row.user_id !== auth.user.id) {
    const queue = await env.DB.prepare("SELECT organization_id FROM queues WHERE id=?").bind(row.queue_id).first();
    const host = queue ? await requireOrgRole(env, queue.organization_id, auth.user.id, ['admin', 'staff']) : { response: errorJson(404, 'not_found', 'Queue not found.') };
    if (host.response) return errorJson(403, 'forbidden', 'Only the queue host can confirm this user.');
  }

  // Idempotent: if already approved and appointment exists, return success.
  if (row.offer_status === 'approved') {
    const appt = await env.DB.prepare(
      "SELECT * FROM appointments WHERE queue_entry_id=? ORDER BY created_at DESC LIMIT 1"
    ).bind(row.queue_entry_id).first();
    return json({ ok: true, idempotent: true, offer: { id: row.offer_id, status: row.offer_status }, appointment: appt || null });
  }

  const expCheck = await expireOfferIfNeeded(env, row);
  row = expCheck.offer || row;
  if (row.offer_status === 'expired') {
    return errorJson(409, 'offer_expired', 'Offer has expired.');
  }
  if (row.offer_status !== 'pending' || row.entry_status !== 'offered') {
    return errorJson(409, 'invalid_state', 'Offer is not in an approvable state.', { offer_status: row.offer_status, entry_status: row.entry_status });
  }

  const ts = nowIso();
  const queue = await env.DB.prepare("SELECT slot_minutes FROM queues WHERE id=?").bind(row.queue_id).first();
  const slotMinutes = queue?.slot_minutes || 10;
  const startsAt = ts;
  const endsAt = addMinutes(startsAt, slotMinutes);
  const apptId = id();

  // Guarded updates for idempotency/race safety.
  const offerRes = await env.DB.prepare(
    "UPDATE offers SET status='approved', responded_at=? WHERE id=? AND status='pending'"
  ).bind(ts, offerId).run();
  if (!offerRes.meta || offerRes.meta.changes === 0) {
    const fresh = await getOfferWithEntry(env, offerId);
    if (fresh?.offer_status === 'approved') {
      const appt = await env.DB.prepare("SELECT * FROM appointments WHERE queue_entry_id=? ORDER BY created_at DESC LIMIT 1").bind(row.queue_entry_id).first();
      return json({ ok: true, idempotent: true, offer: { id: offerId, status: 'approved' }, appointment: appt || null });
    }
    return errorJson(409, 'invalid_state', 'Offer could not be approved (state changed).');
  }

  await env.DB.prepare(
    "UPDATE queue_entries SET status='booked', updated_at=? WHERE id=? AND status='offered'"
  ).bind(ts, row.queue_entry_id).run();

  // Idempotency/race safety: if an appointment already exists for this entry, return it.
  const existingAppt = await env.DB.prepare(
    "SELECT * FROM appointments WHERE queue_entry_id=? ORDER BY created_at DESC LIMIT 1"
  ).bind(row.queue_entry_id).first();
  let appointment = existingAppt;
  if (!existingAppt) {
    try {
      await env.DB.prepare(
        `INSERT INTO appointments (id, queue_entry_id, starts_at, ends_at, status, created_at)
         VALUES (?, ?, ?, ?, 'booked', ?)`
      ).bind(apptId, row.queue_entry_id, startsAt, endsAt, ts).run();
      appointment = { id: apptId, queue_entry_id: row.queue_entry_id, starts_at: startsAt, ends_at: endsAt, status: 'booked', created_at: ts };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes("UNIQUE")) {
        appointment = await env.DB.prepare(
          "SELECT * FROM appointments WHERE queue_entry_id=? ORDER BY created_at DESC LIMIT 1"
        ).bind(row.queue_entry_id).first();
      } else {
        throw err;
      }
    }
  }

  return json({
    ok: true,
    offer: { id: offerId, status: 'approved', responded_at: ts },
    entry: { id: row.queue_entry_id, status: 'booked' },
    appointment,
  });
}

export async function declineOffer(request, env, offerId) {
  const auth = await requireAuth(request, env);
  if (auth.response) return auth.response;

  let row = await getOfferWithEntry(env, offerId);
  if (!row) return errorJson(404, 'not_found', 'Offer not found.');
  if (row.user_id !== auth.user.id) {
    const queue = await env.DB.prepare("SELECT organization_id FROM queues WHERE id=?").bind(row.queue_id).first();
    const host = queue ? await requireOrgRole(env, queue.organization_id, auth.user.id, ['admin', 'staff']) : { response: errorJson(404, 'not_found', 'Queue not found.') };
    if (host.response) return errorJson(403, 'forbidden', 'Only the queue host can decline this user.');
  }

  // Idempotent: already declined.
  if (row.offer_status === 'declined') {
    return json({ ok: true, idempotent: true, offer: { id: row.offer_id, status: 'declined' } });
  }

  const expCheck = await expireOfferIfNeeded(env, row);
  row = expCheck.offer || row;
  if (row.offer_status === 'expired') {
    return errorJson(409, 'offer_expired', 'Offer has expired.');
  }
  if (row.offer_status !== 'pending' || row.entry_status !== 'offered') {
    return errorJson(409, 'invalid_state', 'Offer is not in a declinable state.', { offer_status: row.offer_status, entry_status: row.entry_status });
  }

  const ts = nowIso();
  const offerRes = await env.DB.prepare(
    "UPDATE offers SET status='declined', responded_at=? WHERE id=? AND status='pending'"
  ).bind(ts, offerId).run();
  if (!offerRes.meta || offerRes.meta.changes === 0) {
    const fresh = await getOfferWithEntry(env, offerId);
    if (fresh?.offer_status === 'declined') return json({ ok: true, idempotent: true, offer: { id: offerId, status: 'declined' } });
    return errorJson(409, 'invalid_state', 'Offer could not be declined (state changed).');
  }

  await env.DB.prepare(
    "UPDATE queue_entries SET status='declined', updated_at=? WHERE id=? AND status='offered'"
  ).bind(ts, row.queue_entry_id).run();

  // Advance queue (best-effort next offer; do not fail decline if no next).
  const next = await offerNextInQueue(env, row.queue_id);
  return json({
    ok: true,
    offer: { id: offerId, status: 'declined', responded_at: ts },
    entry: { id: row.queue_entry_id, status: 'declined' },
    next_offer: next.error ? { error: 'next_offer_failed' } : (next.entry ? { offer: next.offer, entry: next.entry } : null),
  });
}

export async function expireDueOffers(env, limit = 20) {
  const now = nowIso();
  const due = await env.DB.prepare(
    `SELECT o.id
     FROM offers o
     JOIN queue_entries e ON e.id = o.queue_entry_id
     WHERE o.status='pending' AND o.expires_at <= ?
     ORDER BY o.expires_at ASC
     LIMIT ?`
  ).bind(now, limit).all();

  const results = [];
  for (const row of (due.results || [])) {
    const offer = await getOfferWithEntry(env, row.id);
    if (!offer) continue;
    const exp = await expireOfferIfNeeded(env, offer);
    if (exp.expired) {
      // Advance queue for the affected queue.
      const next = await offerNextInQueue(env, offer.queue_id);
      results.push({ expired_offer_id: row.id, queue_id: offer.queue_id, next: next.error ? { error: 'next_offer_failed' } : (next.entry ? { offer: next.offer, entry: next.entry } : null) });
    } else {
      results.push({ expired_offer_id: row.id, queue_id: offer.queue_id, skipped: true });
    }
  }
  return { ok: true, checked: (due.results || []).length, results };
}

export async function listQueueEntries(request, env, queueId) {
  const auth = await requireAuth(request, env);
  if (auth.response) return auth.response;

  const queue = await env.DB.prepare(
    "SELECT id, organization_id, name, service_name, status, slot_minutes FROM queues WHERE id = ?"
  ).bind(queueId).first();
  if (!queue) return errorJson(404, "not_found", "Queue not found.");

  const roleCheck = await requireOrgRole(env, queue.organization_id, auth.user.id, ["admin", "staff"]);
  if (roleCheck.response) return roleCheck.response;

  const entries = await env.DB.prepare(
    `SELECT e.id, e.queue_id, e.user_id, e.queue_number, e.status, e.joined_at, e.updated_at,
            o.id AS latest_offer_id, o.status AS latest_offer_status, o.expires_at AS latest_offer_expires_at
     FROM queue_entries e
     LEFT JOIN offers o ON o.id = (
       SELECT id FROM offers WHERE queue_entry_id = e.id ORDER BY created_at DESC LIMIT 1
     )
     WHERE e.queue_id = ?
     ORDER BY e.queue_number ASC`
  ).bind(queueId).all();

  const counts = await env.DB.prepare(
    `SELECT status, COUNT(*) AS count FROM queue_entries WHERE queue_id = ? GROUP BY status`
  ).bind(queueId).all();

  return json({
    ok: true,
    queue,
    counts: counts.results || [],
    entries: entries.results || [],
  });
}

export async function listPublicQueueEntries(request, env, queueId) {
  const queue = await env.DB.prepare(
    "SELECT id, name, service_name, status, slot_minutes FROM queues WHERE id = ?"
  ).bind(queueId).first();
  if (!queue) return errorJson(404, "not_found", "Queue not found.");
  const entries = await env.DB.prepare(
    `SELECT queue_number, status FROM queue_entries
     WHERE queue_id = ? AND status IN ('waiting', 'offered', 'booked')
     ORDER BY queue_number ASC`
  ).bind(queueId).all();
  return json({ ok: true, queue, entries: entries.results || [] });
}

export async function demoResetQueue(request, env, queueId) {
  const auth = await requireAuth(request, env);
  if (auth.response) return auth.response;

  const queue = await env.DB.prepare("SELECT id, organization_id, name FROM queues WHERE id = ?").bind(queueId).first();
  if (!queue) return errorJson(404, "not_found", "Queue not found.");

  const roleCheck = await requireOrgRole(env, queue.organization_id, auth.user.id, ["admin", "staff"]);
  if (roleCheck.response) return roleCheck.response;

  // Delete dependent rows first (appointments/offers) then entries. D1 supports batch.
  // Find entry ids for this queue.
  const entryRows = await env.DB.prepare("SELECT id FROM queue_entries WHERE queue_id = ?").bind(queueId).all();
  const ids = (entryRows.results || []).map((r) => r.id);

  // Batch delete in chunks to avoid statement limits.
  const statements = [];
  if (ids.length > 0) {
    // Delete appointments and offers for entries, then entries.
    // Use per-row statements (small demo scale).
    for (const entryId of ids) {
      statements.push(env.DB.prepare("DELETE FROM appointments WHERE queue_entry_id = ?").bind(entryId));
      statements.push(env.DB.prepare("DELETE FROM offers WHERE queue_entry_id = ?").bind(entryId));
    }
  }
  statements.push(env.DB.prepare("DELETE FROM queue_entries WHERE queue_id = ?").bind(queueId));

  // D1 batch has limits; run in slices.
  const chunkSize = 50;
  for (let i = 0; i < statements.length; i += chunkSize) {
    await env.DB.batch(statements.slice(i, i + chunkSize));
  }

  return json({ ok: true, queue_id: queueId, reset: true, deleted_entries: ids.length });
}
