/**
 * Server-only payment configuration (P2).
 *
 * NEVER imported from client components. All secrets are read from server
 * environment variables at call time; there is no fallback that ships a
 * secret to the browser. In development/test, missing secrets fall back to a
 * per-process ephemeral value so mocked flows work without configuration.
 * In production, missing payment secrets make payment endpoints return 503 —
 * they never fall back to an ephemeral secret.
 *
 * Env var names (values are NEVER committed — see docs/api/PAYMENTS-API.md):
 *   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY,
 *   RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, RAZORPAY_WEBHOOK_SECRET,
 *   ENTITLEMENT_HMAC_SECRET
 */

import { randomBytes } from "node:crypto";

const isProduction = () => process.env.NODE_ENV === "production";

/** Per-process dev/test secret — generated once, never persisted, never in prod. */
const devSecrets = new Map<string, string>();
function devEphemeral(name: string): string {
  let s = devSecrets.get(name);
  if (!s) {
    s = `dev-only-${name}-${randomBytes(24).toString("hex")}`;
    devSecrets.set(name, s);
  }
  return s;
}

export interface SecretChoice {
  value: string;
  source: "env" | "dev-ephemeral";
}

/**
 * Resolves a server secret. In production a missing secret is a hard
 * configuration error (payments stay disabled, caller must surface 503).
 */
export function resolveSecret(name: string): SecretChoice | null {
  const fromEnv = process.env[name];
  if (fromEnv && fromEnv.length >= 16) return { value: fromEnv, source: "env" };
  if (isProduction()) return null;
  return { value: devEphemeral(name), source: "dev-ephemeral" };
}

export function entitlementSecret(): string | null {
  return resolveSecret("ENTITLEMENT_HMAC_SECRET")?.value ?? null;
}

export function razorpayKeyId(): string | null {
  return process.env.RAZORPAY_KEY_ID || (isProduction() ? null : "rzp_test_dev_only");
}

export function razorpayKeySecret(): string | null {
  return resolveSecret("RAZORPAY_KEY_SECRET")?.value ?? null;
}

export function razorpayWebhookSecret(): string | null {
  return resolveSecret("RAZORPAY_WEBHOOK_SECRET")?.value ?? null;
}

/** True when a real (non-mock) Razorpay credential pair is configured. */
export function razorpayLiveConfigured(): boolean {
  return Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);
}

/** True when the Supabase service-role backend is configured. */
export function supabaseConfigured(): boolean {
  return Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

/** Payments are usable when we can at least sign/verify (secret or dev mode). */
export function paymentsEnabled(): boolean {
  return entitlementSecret() !== null && razorpayKeySecret() !== null && razorpayWebhookSecret() !== null;
}

/** Server-only service-role client env (never exposed to the browser). */
export function supabaseServiceEnv(): { url: string; serviceRoleKey: string } | null {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return { url, serviceRoleKey: key };
}
