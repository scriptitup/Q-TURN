/**
 * Fee Queue Manager - Worker entry point.
 * Step 2: health endpoint (D1 read/write).
 * Step 4: Supabase JWT auth/authz middleware.
 * Step 5+: queue core, offers, cron expiry, admin helpers.
 */
import { json, errorJson } from "./http.js";
import { requireAuth } from "./auth.js";
import {
  createOrganization,
  listMyQueues,
  listAvailableQueues,
  createQueue,
  updateQueue,
  deleteQueue,
  getQueue,
  joinQueue,
  getMyQueueStatus,
  cancelMyEntry,
  offerNext,
  approveOffer,
  declineOffer,
  expireDueOffers,
  listQueueEntries,
  listPublicQueueEntries,
  demoResetQueue,
} from "./routes.js";

function corsHeaders(env, request) {
  const origin = request.headers.get("Origin");
  const configured = (env.CORS_ORIGIN || "").trim();
  // If CORS_ORIGIN is set, allow only that origin; otherwise allow any origin (dev/MVP).
  const allowOrigin = configured ? (origin === configured ? configured : configured) : (origin || "*");
  const headers = {
    "access-control-allow-origin": allowOrigin,
    "access-control-allow-methods": "GET,POST,PATCH,DELETE,OPTIONS",
    "access-control-allow-headers": "Authorization,Content-Type,X-Dev-User-Id,X-Dev-User-Email",
    "access-control-max-age": "86400",
  };
  // Only set Vary when echoing dynamic origin.
  if (!configured) headers["vary"] = "Origin";
  return headers;
}

function withCors(response, env, request) {
  const headers = new Headers(response.headers);
  const cors = corsHeaders(env, request);
  for (const [k, v] of Object.entries(cors)) headers.set(k, v);
  return new Response(response.body, { status: response.status, headers });
}

async function handleHealth(request, env) {
  const note = "ok";
  await env.DB.prepare("INSERT INTO health_checks (note) VALUES (?)").bind(note).run();
  const latest = await env.DB.prepare(
    "SELECT id, note, created_at FROM health_checks ORDER BY id DESC LIMIT 1"
  ).first();
  const countRow = await env.DB.prepare("SELECT COUNT(*) AS count FROM health_checks").first();
  return json({
    ok: true,
    service: "fee-queue-manager",
    db: { connected: true, latest, totalChecks: countRow ? countRow.count : 0 },
    time: new Date().toISOString(),
  });
}

async function handleMe(request, env) {
  const auth = await requireAuth(request, env);
  if (auth.response) return auth.response;
  return json({ ok: true, user: { id: auth.user.id, email: auth.user.email, role: auth.user.role } });
}

function match(pathname, pattern) {
  const p = pattern.split("/").filter(Boolean);
  const a = pathname.split("/").filter(Boolean);
  if (p.length !== a.length) return null;
  const params = {};
  for (let i = 0; i < p.length; i++) {
    if (p[i].startsWith(":")) params[p[i].slice(1)] = decodeURIComponent(a[i]);
    else if (p[i] !== a[i]) return null;
  }
  return params;
}

export default {
  async scheduled(event, env, ctx) {
    ctx.waitUntil(
      expireDueOffers(env)
        .then((r) => console.log("cron expireDueOffers", JSON.stringify(r)))
        .catch((e) => console.error("cron expireDueOffers error", e))
    );
  },

  async fetch(request, env) {
    const url = new URL(request.url);
    const { pathname } = url;
    const method = request.method;

    if (method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders(env, request) });
    }

    try {
      let res;
      if (method === "GET" && pathname === "/") {
        res = Response.redirect("https://q-turn-web.vercel.app/", 302);
      } else if (method === "GET" && pathname === "/health") res = await handleHealth(request, env);
      else if (method === "GET" && pathname === "/me") res = await handleMe(request, env);
      else if (method === "GET" && pathname === "/queues/mine") res = await listMyQueues(request, env);
      else if (method === "GET" && pathname === "/queues/available") res = await listAvailableQueues(request, env);
      else if (method === "POST" && pathname === "/organizations") res = await createOrganization(request, env);
      else if (method === "POST" && pathname === "/queues") res = await createQueue(request, env);
      else {
        let m;
        if ((m = match(pathname, "/queues/:queueId"))) {
          if (method === "GET") res = await getQueue(request, env, m.queueId);
          else if (method === "PATCH") res = await updateQueue(request, env, m.queueId);
          else if (method === "DELETE") res = await deleteQueue(request, env, m.queueId);
        }
        if (!res && (m = match(pathname, "/queues/:queueId/join")) && method === "POST") {
          res = await joinQueue(request, env, m.queueId);
        }
        if (!res && (m = match(pathname, "/queues/:queueId/status")) && method === "GET") {
          res = await getMyQueueStatus(request, env, m.queueId);
        }
        if (!res && (m = match(pathname, "/queues/:queueId/cancel")) && method === "POST") {
          res = await cancelMyEntry(request, env, m.queueId);
        }
        if (!res && (m = match(pathname, "/queues/:queueId/offer-next")) && method === "POST") {
          res = await offerNext(request, env, m.queueId);
        }
        if (!res && (m = match(pathname, "/queues/:queueId/entries")) && method === "GET") {
          res = await listQueueEntries(request, env, m.queueId);
        }
        if (!res && (m = match(pathname, "/queues/:queueId/public-entries")) && method === "GET") {
          res = await listPublicQueueEntries(request, env, m.queueId);
        }
        if (!res && (m = match(pathname, "/queues/:queueId/demo-reset")) && method === "POST") {
          res = await demoResetQueue(request, env, m.queueId);
        }
        if (!res && (m = match(pathname, "/queues/:queueId/expire-due")) && method === "POST") {
          // Admin/demo trigger: run expiry sweep now (same logic as cron).
          const auth = await requireAuth(request, env);
          if (auth.response) res = auth.response;
          else {
            // Queue-scoped authz check.
            const q = await env.DB.prepare("SELECT organization_id FROM queues WHERE id = ?").bind(m.queueId).first();
            if (!q) res = errorJson(404, "not_found", "Queue not found.");
            else {
              const { requireOrgRole } = await import("./auth.js");
              const roleCheck = await requireOrgRole(env, q.organization_id, auth.user.id, ["admin", "staff"]);
              if (roleCheck.response) res = roleCheck.response;
              else res = json(await expireDueOffers(env, 50));
            }
          }
        }
        if (!res && (m = match(pathname, "/offers/:offerId/approve")) && method === "POST") {
          res = await approveOffer(request, env, m.offerId);
        }
        if (!res && (m = match(pathname, "/offers/:offerId/decline")) && method === "POST") {
          res = await declineOffer(request, env, m.offerId);
        }
      }

      if (!res) res = errorJson(404, "not_found", "Route not found.");
      return withCors(res, env, request);
    } catch (err) {
      console.error("unhandled error", err);
      return withCors(
        errorJson(500, "internal_error", err instanceof Error ? err.message : String(err)),
        env,
        request
      );
    }
  },
};
