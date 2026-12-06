/**
 * P2.6 — production fail-closed guards.
 *
 * Verifies the development-vs-production separation:
 *  - production WITHOUT Supabase config → auth backend `unavailable`
 *    (503 on every credential operation, no sessions, no dev tokens)
 *  - production NEVER selects the in-memory dev backend
 *  - payments are disabled in production unless REAL Razorpay credentials
 *    AND the Supabase persistence backend are configured (no mock checkout,
 *    no in-memory payment storage in production)
 *  - development/test behavior is unchanged (dev backend + mock checkout)
 *
 * NODE_ENV is toggled per test and restored; module state is reset via
 * resetAuthForTests / resetPaymentsDbForTests between cases.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { POST as signupRoute } from "@/app/api/auth/signup/route";
import { POST as verifyRoute } from "@/app/api/auth/verify/route";
import { POST as loginRoute } from "@/app/api/auth/login/route";
import { POST as resetRoute } from "@/app/api/auth/reset/route";
import { GET as sessionRoute } from "@/app/api/auth/session/route";
import { POST as testCheckoutRoute } from "@/app/api/payments/test-checkout/route";
import { GET as entitlementsRoute } from "@/app/api/entitlements/route";
import {
  authBackend,
  isDevAuthMode,
  mintSessionToken,
  readSession,
  resetAuthForTests,
} from "@/lib/server/auth";
import { paymentsEnabled } from "@/lib/server/config";
import { resetPaymentsDbForTests } from "@/lib/server/db";
import { resetRateLimitsForTests } from "@/lib/server/rate-limit";

const INSTALL = "aaaaaaaa-7777-4777-8777-777777777777";

const MANAGED_KEYS = [
  "NODE_ENV",
  "VERCEL_ENV",
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "SUPABASE_URL",
  "SUPABASE_SERVICE_ROLE_KEY",
  "AUTH_SESSION_SECRET",
  "ENTITLEMENT_HMAC_SECRET",
  "RAZORPAY_KEY_ID",
  "RAZORPAY_KEY_SECRET",
  "RAZORPAY_WEBHOOK_SECRET",
  "NEXT_PUBLIC_SITE_URL",
] as const;

const savedEnv = new Map<string, string | undefined>();

function setEnv(key: string, value: string | undefined): void {
  if (!savedEnv.has(key)) savedEnv.set(key, process.env[key]);
  if (value === undefined) delete process.env[key];
  else process.env[key] = value;
}

function clearEnv(): void {
  for (const key of MANAGED_KEYS) setEnv(key, undefined);
}

function restoreEnv(): void {
  for (const [key, value] of savedEnv) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  savedEnv.clear();
}

function productionWithoutSupabase(): void {
  clearEnv();
  setEnv("NODE_ENV", "production");
}

function productionFullConfig(): void {
  clearEnv();
  setEnv("NODE_ENV", "production");
  setEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example-project.supabase.co");
  setEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-key-of-at-least-16-chars");
  setEnv("SUPABASE_URL", "https://example-project.supabase.co");
  setEnv("SUPABASE_SERVICE_ROLE_KEY", "service-role-key-16-plus");
  setEnv("AUTH_SESSION_SECRET", "auth-session-secret-16+");
  setEnv("ENTITLEMENT_HMAC_SECRET", "entitlement-secret-16+");
  setEnv("RAZORPAY_KEY_ID", "rzp_live_placeholder");
  setEnv("RAZORPAY_KEY_SECRET", "razorpay-key-secret-16+");
  setEnv("RAZORPAY_WEBHOOK_SECRET", "razorpay-webhook-secret-16+");
  setEnv("NEXT_PUBLIC_SITE_URL", "https://investiq.example");
}

function req(
  url: string,
  opts: { method?: string; body?: unknown; installation?: string } = {},
): Request {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (opts.installation) headers["x-investiq-installation"] = opts.installation;
  return new Request(`http://localhost${url}`, {
    method: opts.method ?? "POST",
    headers,
    body: opts.method === "GET" ? undefined : JSON.stringify(opts.body ?? {}),
  });
}

async function json(res: Response): Promise<Record<string, unknown>> {
  return (await res.json()) as Record<string, unknown>;
}

beforeEach(() => {
  resetAuthForTests();
  resetPaymentsDbForTests();
  resetRateLimitsForTests();
});

afterEach(() => {
  restoreEnv();
  resetAuthForTests();
  resetPaymentsDbForTests();
  resetRateLimitsForTests();
});

describe("production without Supabase configuration fails closed", () => {
  it("selects the unavailable backend — never the in-memory dev backend", () => {
    productionWithoutSupabase();
    expect(authBackend().kind).toBe("unavailable");
    expect(isDevAuthMode()).toBe(false);
  });

  it("every credential operation returns 503 not_configured, with no dev token in the body", async () => {
    productionWithoutSupabase();

    const signup = await signupRoute(
      req("/api/auth/signup", { body: { email: "prod@example.com", password: "correct-horse-9" } }),
    );
    expect(signup.status).toBe(503);
    const signupBody = await json(signup);
    expect(signupBody.error).toMatch(/not configured/i);
    expect(signupBody.verificationToken).toBeUndefined();
    expect(signupBody.devMode).toBeUndefined();

    const login = await loginRoute(
      req("/api/auth/login", { body: { email: "prod@example.com", password: "correct-horse-9" } }),
    );
    expect(login.status).toBe(503);

    const verify = await verifyRoute(req("/api/auth/verify", { body: { token: "verify_x" } }));
    expect(verify.status).toBe(503);

    const reset = await resetRoute(req("/api/auth/reset", { body: { action: "request", email: "prod@example.com" } }));
    expect(reset.status).toBe(503);
  });

  it("a locally-signed session token is never accepted", async () => {
    productionWithoutSupabase();
    setEnv("AUTH_SESSION_SECRET", "auth-session-secret-16+"); // could mint…
    const token = mintSessionToken({ id: "00000000-0000-4000-8000-000000000000", email: "x@y.z" });
    expect(token).not.toBeNull();
    // …but the unavailable backend verifies nothing.
    expect(await readSession(new Request("http://localhost/", { headers: { cookie: `investiq_session=${token}` } }))).toBeNull();

    const session = await sessionRoute(req("/api/auth/session", { method: "GET" }));
    expect(await json(session)).toEqual({ account: null, backend: "unavailable" });
  });

  it("payments are disabled: secrets alone are not enough without live credentials + Supabase", async () => {
    productionWithoutSupabase();
    // Even with all signing secrets present, production refuses mock mode.
    setEnv("AUTH_SESSION_SECRET", "auth-session-secret-16+");
    setEnv("ENTITLEMENT_HMAC_SECRET", "entitlement-secret-16+");
    setEnv("RAZORPAY_KEY_SECRET", "razorpay-key-secret-16+");
    setEnv("RAZORPAY_WEBHOOK_SECRET", "razorpay-webhook-secret-16+");
    expect(paymentsEnabled()).toBe(false);

    const checkout = await testCheckoutRoute(
      req("/api/payments/test-checkout", { body: { orderId: "order_mock_x", outcome: "success" }, installation: INSTALL }),
    );
    expect(checkout.status).toBe(503);

    const entitlements = await entitlementsRoute(
      req("/api/entitlements", { method: "GET", installation: INSTALL }),
    );
    expect(entitlements.status).toBe(503);
  });
});

describe("production with full configuration", () => {
  it("uses the Supabase backend and verifies s1 sessions locally (no dev mode)", async () => {
    productionFullConfig();
    expect(authBackend().kind).toBe("supabase");
    expect(isDevAuthMode()).toBe(false);

    const token = mintSessionToken({ id: "00000000-0000-4000-8000-000000000001", email: "real@example.com" })!;
    const session = await readSession(
      new Request("http://localhost/", { headers: { cookie: `investiq_session=${token}` } }),
    );
    expect(session).toMatchObject({ email: "real@example.com" });

    // Tampered token rejected.
    const tampered = token.slice(0, -4) + (token.endsWith("aaaa") ? "bbbb" : "aaaa");
    expect(
      await readSession(new Request("http://localhost/", { headers: { cookie: `investiq_session=${tampered}` } })),
    ).toBeNull();
  });

  it("mock checkout stays hard-disabled while live credentials exist", async () => {
    productionFullConfig();
    expect(paymentsEnabled()).toBe(true);
    const checkout = await testCheckoutRoute(
      req("/api/payments/test-checkout", { body: { orderId: "order_mock_x", outcome: "success" }, installation: INSTALL }),
    );
    expect(checkout.status).toBe(403);
    expect((await json(checkout)).error).toMatch(/real payment credentials/i);
  });
});

describe("development/test behavior is unchanged", () => {
  it("dev backend + mock payments remain available outside production", () => {
    clearEnv(); // NODE_ENV stays as vitest's "test"
    expect(authBackend().kind).toBe("dev");
    expect(isDevAuthMode()).toBe(true);
    expect(paymentsEnabled()).toBe(true); // ephemeral dev secrets
  });
});
