/**
 * HMAC-signed subscription entitlements (P2) — see
 * docs/architecture/ENTITLEMENT-SPEC.md for the full specification.
 *
 * Token format (compact, versioned):
 *   e1.<base64url(claimsJSON)>.<hex(HMAC-SHA256(ENTITLEMENT_HMAC_SECRET, "e1." + payloadB64))>
 *
 * Properties:
 *  - signed with a server-only secret (clients cannot mint or tamper);
 *  - bound to one installation id (cross-device/cross-user replay fails);
 *  - time-boxed (`exp`) and revocable via the `jti` (rotation on revoke);
 *  - verification is pure — the API additionally checks the DB row so a
 *    revoked/expired subscription never re-validates from a stale token.
 */
import { hmacSha256Hex, timingSafeEqualHex } from "@/lib/server/crypto";
import { entitlementSecret } from "@/lib/server/config";

/** v1: installation-bound (legacy, pre-account). */
export const TOKEN_VERSION = "e1";
/** v2: account-bound — `sub` = authenticated account id (P2.5). */
export const TOKEN_VERSION_V2 = "e2";

export interface EntitlementClaims {
  installationId: string;
  /** Authenticated account (P2.5) — present on e2 tokens. */
  sub?: string;
  plan: "plus";
  /** issued-at (unix seconds) */
  iat: number;
  /** expiry (unix seconds) */
  exp: number;
  /** token id — matches entitlements.jti; rotation invalidates old tokens */
  jti: string;
}

export type VerifyFailure =
  | "not-configured"
  | "malformed"
  | "bad-signature"
  | "expired"
  | "wrong-installation"
  | "wrong-account";

export type VerifyResult =
  | { ok: true; claims: EntitlementClaims }
  | { ok: false; reason: VerifyFailure };

function b64urlEncode(json: string): string {
  return Buffer.from(json, "utf8").toString("base64url");
}

function b64urlDecode(s: string): string {
  return Buffer.from(s, "base64url").toString("utf8");
}

function signPayload(payloadB64: string, secret: string, version: string): string {
  return hmacSha256Hex(secret, `${version}.${payloadB64}`);
}

/**
 * Mints a signed entitlement token. Returns null when no secret is available.
 * With `sub` (authenticated account) → v2 `e2.` account-bound token;
 * without → v1 `e1.` installation-bound (legacy flows).
 */
export function mintEntitlementToken(
  claims: { installationId: string; sub?: string; exp: number; jti: string; iat?: number },
  secretOverride?: string,
): string | null {
  const secret = secretOverride ?? entitlementSecret();
  if (!secret) return null;
  const full: EntitlementClaims = {
    installationId: claims.installationId,
    ...(claims.sub ? { sub: claims.sub } : {}),
    plan: "plus",
    iat: claims.iat ?? Math.floor(Date.now() / 1000),
    exp: claims.exp,
    jti: claims.jti,
  };
  const version = claims.sub ? TOKEN_VERSION_V2 : TOKEN_VERSION;
  const payloadB64 = b64urlEncode(JSON.stringify(full));
  return `${version}.${payloadB64}.${signPayload(payloadB64, secret, version)}`;
}

/**
 * Verifies structure, signature, expiry, installation binding and (v2)
 * account binding. Accepts both `e1` (legacy installation-bound) and `e2`
 * (account-bound) tokens; an account expectation REQUIRES a v2 token with a
 * matching `sub` — a legacy token can never satisfy an account check.
 */
export function verifyEntitlementToken(
  token: unknown,
  expect: { installationId?: string; sub?: string; now?: number; secretOverride?: string },
): VerifyResult {
  const secret = expect.secretOverride ?? entitlementSecret();
  if (!secret) return { ok: false, reason: "not-configured" };
  if (typeof token !== "string") return { ok: false, reason: "malformed" };

  const parts = token.split(".");
  if (parts.length !== 3) return { ok: false, reason: "malformed" };
  const [version, payloadB64, sig] = parts;
  if ((version !== TOKEN_VERSION && version !== TOKEN_VERSION_V2) || !payloadB64 || !sig) {
    return { ok: false, reason: "malformed" };
  }

  const expected = signPayload(payloadB64, secret, version);
  if (!timingSafeEqualHex(sig, expected)) return { ok: false, reason: "bad-signature" };

  let claims: EntitlementClaims;
  try {
    claims = JSON.parse(b64urlDecode(payloadB64)) as EntitlementClaims;
  } catch {
    return { ok: false, reason: "malformed" };
  }
  if (
    typeof claims.installationId !== "string" ||
    typeof claims.exp !== "number" ||
    typeof claims.iat !== "number" ||
    typeof claims.jti !== "string" ||
    claims.plan !== "plus"
  ) {
    return { ok: false, reason: "malformed" };
  }
  if (version === TOKEN_VERSION_V2 && typeof claims.sub !== "string") {
    return { ok: false, reason: "malformed" };
  }

  const now = expect.now ?? Math.floor(Date.now() / 1000);
  if (claims.exp <= now) return { ok: false, reason: "expired" };
  if (expect.sub) {
    // Account expectation: only a v2 token bound to THIS account passes.
    if (typeof claims.sub !== "string" || claims.sub !== expect.sub) {
      return { ok: false, reason: "wrong-account" };
    }
  }
  if (expect.installationId && claims.installationId !== expect.installationId) {
    return { ok: false, reason: "wrong-installation" };
  }
  return { ok: true, claims };
}
