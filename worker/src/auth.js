import { errorJson } from "./http.js";

const encoder = new TextEncoder();

function base64UrlDecodeToBytes(str) {
  const base64 = str.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function base64UrlDecodeToString(str) {
  return new TextDecoder().decode(base64UrlDecodeToBytes(str));
}

function parseJwt(token) {
  const parts = token.split(".");
  if (parts.length !== 3) throw new Error("JWT must have 3 parts");
  const [headerB64, payloadB64, signatureB64] = parts;
  const header = JSON.parse(base64UrlDecodeToString(headerB64));
  const payload = JSON.parse(base64UrlDecodeToString(payloadB64));
  const signature = base64UrlDecodeToBytes(signatureB64);
  const signingInput = encoder.encode(`${headerB64}.${payloadB64}`);
  return { header, payload, signature, signingInput, headerB64, payloadB64 };
}

function getExpectedIss(env) {
  const base = (env.SUPABASE_URL || "").replace(/\/+$/, "");
  if (!base) return null;
  return `${base}/auth/v1`;
}

function getJwksUrl(env) {
  if (env.SUPABASE_JWKS_URL) return env.SUPABASE_JWKS_URL;
  const base = (env.SUPABASE_URL || "").replace(/\/+$/, "");
  if (!base) return null;
  return `${base}/auth/v1/.well-known/jwks.json`;
}

function audMatches(payloadAud, expectedAud) {
  if (expectedAud === undefined || expectedAud === null || expectedAud === "") return true;
  if (Array.isArray(payloadAud)) return payloadAud.includes(expectedAud);
  return payloadAud === expectedAud;
}

// Simple in-memory JWKS cache (per isolate).
let jwksCache = { url: null, keys: null, fetchedAt: 0 };
const JWKS_TTL_MS = 5 * 60 * 1000;

async function getJwks(env) {
  const url = getJwksUrl(env);
  if (!url) throw new Error("Missing SUPABASE_URL (or SUPABASE_JWKS_URL) for JWT verification");
  const now = Date.now();
  if (jwksCache.url === url && jwksCache.keys && now - jwksCache.fetchedAt < JWKS_TTL_MS) {
    return jwksCache.keys;
  }
  const res = await fetch(url, { headers: { accept: "application/json" } });
  if (!res.ok) {
    throw new Error(`Failed to fetch JWKS (${res.status})`);
  }
  const body = await res.json();
  if (!body || !Array.isArray(body.keys)) throw new Error("JWKS response missing keys[]");
  jwksCache = { url, keys: body.keys, fetchedAt: now };
  return body.keys;
}

function algToImportParams(alg, jwk) {
  // WebCrypto import params by JWT alg.
  if (alg === "RS256") {
    return { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" };
  }
  if (alg === "ES256") {
    // P-256 / secp256r1
    return { name: "ECDSA", namedCurve: jwk.crv || "P-256" };
  }
  throw new Error(`Unsupported JWT alg: ${alg}`);
}

function algToVerifyParams(alg) {
  if (alg === "RS256") return { name: "RSASSA-PKCS1-v1_5" };
  if (alg === "ES256") return { name: "ECDSA", hash: "SHA-256" };
  throw new Error(`Unsupported JWT alg: ${alg}`);
}

async function verifySignature({ header, signature, signingInput }, jwks) {
  const { alg, kid } = header;
  if (!alg) throw new Error("JWT header missing alg");
  let candidates = jwks;
  if (kid) {
    candidates = jwks.filter((k) => k.kid === kid);
    if (candidates.length === 0) {
      // Key rotation: refresh cache once.
      jwksCache = { url: jwksCache.url, keys: null, fetchedAt: 0 };
      return { verified: false, reason: "kid_not_found" };
    }
  }
  // Try candidates (usually 1).
  for (const jwk of candidates) {
    if (jwk.kty !== "RSA" && jwk.kty !== "EC") continue;
    try {
      const importParams = algToImportParams(alg, jwk);
      const key = await crypto.subtle.importKey(
        "jwk",
        jwk,
        importParams,
        false,
        ["verify"]
      );
      const ok = await crypto.subtle.verify(
        algToVerifyParams(alg),
        key,
        signature,
        signingInput
      );
      if (ok) return { verified: true, jwk };
    } catch {
      // try next candidate
    }
  }
  return { verified: false, reason: "signature_invalid" };
}

export async function verifySupabaseJwt(token, env) {
  const { header, payload, signature, signingInput } = parseJwt(token);

  const expectedIss = getExpectedIss(env);
  if (!expectedIss) {
    throw new Error("Missing SUPABASE_URL for JWT verification");
  }
  const expectedAud = env.SUPABASE_JWT_AUD || "authenticated";

  // Basic claim checks before/around signature.
  if (payload.iss !== expectedIss) {
    return { ok: false, error: "invalid_issuer" };
  }
  if (!audMatches(payload.aud, expectedAud)) {
    return { ok: false, error: "invalid_audience" };
  }
  const nowSec = Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== "number" || payload.exp <= nowSec - 30) {
    return { ok: false, error: "token_expired" };
  }
  if (typeof payload.nbf === "number" && payload.nbf > nowSec + 30) {
    return { ok: false, error: "token_not_yet_valid" };
  }
  if (typeof payload.sub !== "string" || !payload.sub) {
    return { ok: false, error: "missing_sub" };
  }

  let jwks = await getJwks(env);
  let result = await verifySignature({ header, signature, signingInput }, jwks);
  if (!result.verified && result.reason === "kid_not_found") {
    // refreshed cache; fetch again once
    jwks = await getJwks(env);
    result = await verifySignature({ header, signature, signingInput }, jwks);
  }
  if (!result.verified) {
    return { ok: false, error: "invalid_signature" };
  }

  return {
    ok: true,
    user: {
      id: payload.sub,
      email: payload.email ?? null,
      role: payload.role ?? null,
      aud: payload.aud ?? null,
      claims: payload,
    },
  };
}

export function getBearerToken(request) {
  const header = request.headers.get("authorization") || "";
  const [scheme, ...rest] = header.split(" ");
  if (!scheme || scheme.toLowerCase() !== "bearer") return null;
  const token = rest.join(" ").trim();
  return token || null;
}

/**
 * Middleware: requires a valid Supabase JWT.
 * On success returns { user }. On failure returns { response } (401).
 */
export async function requireAuth(request, env) {
  // LOCAL-ONLY TEST BYPASS (explicit opt-in). Never enable in production.
  // Set AUTH_DEV_BYPASS=true and AUTH_DEV_USER_ID=<uuid-like-id> in .dev.vars for local CLI testing.
  if (env.AUTH_DEV_BYPASS === "true") {
    // Optional per-request override for local multi-user testing.
    const headerUserId = request.headers.get("x-dev-user-id");
    const headerEmail = request.headers.get("x-dev-user-email");
    const devUserId = headerUserId || env.AUTH_DEV_USER_ID;
    if (!devUserId) {
      return { response: errorJson(500, "auth_config_error", "AUTH_DEV_BYPASS is true but AUTH_DEV_USER_ID is missing.") };
    }
    return {
      user: {
        id: devUserId,
        email: headerEmail || env.AUTH_DEV_EMAIL || null,
        role: "authenticated",
        aud: "authenticated",
        claims: { sub: devUserId, dev_bypass: true },
      },
    };
  }

  const token = getBearerToken(request);
  if (!token) {
    return { response: errorJson(401, "unauthorized", "Missing or invalid Authorization header (Bearer token required).") };
  }
  try {
    const result = await verifySupabaseJwt(token, env);
    if (!result.ok) {
      return { response: errorJson(401, "unauthorized", "Invalid or expired access token.", { reason: result.error }) };
    }
    return { user: result.user };
  } catch (err) {
    // Configuration/fetch/parse errors: do not leak details; return 401 for bad token shape,
    // 500 for server config/fetch issues.
    const msg = err instanceof Error ? err.message : String(err);
    const isConfig = msg.includes("Missing SUPABASE_URL") || msg.includes("Failed to fetch JWKS") || msg.includes("JWKS");
    if (isConfig) {
      return { response: errorJson(500, "auth_config_error", "Auth is not configured correctly on the server.") };
    }
    return { response: errorJson(401, "unauthorized", "Invalid access token.") };
  }
}

/**
 * Authz helper: checks organization membership role.
 * Returns { member } or { response } (403/404 as appropriate).
 */
export async function requireOrgRole(env, organizationId, userId, allowedRoles) {
  const member = await env.DB.prepare(
    "SELECT organization_id, user_id, role FROM organization_members WHERE organization_id = ? AND user_id = ?"
  )
    .bind(organizationId, userId)
    .first();

  if (!member) {
    return { response: errorJson(403, "forbidden", "You do not have access to this organization.") };
  }
  if (allowedRoles && !allowedRoles.includes(member.role)) {
    return { response: errorJson(403, "forbidden", "Insufficient permissions.") };
  }
  return { member };
}
