/**
 * P2.6 — REAL Supabase integration tests (env-gated).
 *
 * These tests exercise the live Supabase Auth + Postgres backends through
 * the actual route handlers. They are SKIPPED unless explicitly enabled —
 * the default suite (166 tests) never touches the network.
 *
 * Required environment (all four Supabase values + signing secrets):
 *
 *   SUPABASE_IT=1
 *   NEXT_PUBLIC_SUPABASE_URL=https://<project>.supabase.co
 *   NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon key>
 *   SUPABASE_URL=https://<project>.supabase.co          # same URL
 *   SUPABASE_SERVICE_ROLE_KEY=<service role key>        # server only
 *   AUTH_SESSION_SECRET=<32+ random bytes>
 *   ENTITLEMENT_HMAC_SECRET=<32+ random bytes>
 *   RAZORPAY_KEY_SECRET=<32+ random bytes>              # mock mode (no KEY_ID)
 *   RAZORPAY_WEBHOOK_SECRET=<32+ random bytes>
 *
 * Run:
 *   SUPABASE_IT=1 <env...> npx vitest run tests/supabase-integration.test.ts
 *
 * Migrations 0002 + 0003 must already be applied to the target project
 * (user-approved step — never applied by tests).
 *
 * No test here creates a project, changes Supabase auth settings, or sends
 * email: verification/recovery tokens are generated via the service-role
 * admin API (`generateLink`) — the exact same tokens the emails carry.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { POST as signupRoute } from "@/app/api/auth/signup/route";
import { POST as verifyRoute } from "@/app/api/auth/verify/route";
import { POST as loginRoute } from "@/app/api/auth/login/route";
import { POST as logoutRoute } from "@/app/api/auth/logout/route";
import { GET as sessionRoute } from "@/app/api/auth/session/route";
import { POST as resetRoute } from "@/app/api/auth/reset/route";
import { POST as orderRoute } from "@/app/api/payments/order/route";
import { POST as testCheckoutRoute } from "@/app/api/payments/test-checkout/route";
import { POST as verifyPaymentRoute } from "@/app/api/payments/verify/route";
import { GET as entitlementsRoute } from "@/app/api/entitlements/route";
import { processRazorpayWebhook } from "@/lib/server/webhook-processor";
import { signWebhookBody } from "@/lib/server/razorpay";
import { createPaymentsDb, resetPaymentsDbForTests } from "@/lib/server/db";
import { resetRateLimitsForTests } from "@/lib/server/rate-limit";
import { supabaseConfigured } from "@/lib/server/config";

const ENABLED =
  process.env.SUPABASE_IT === "1" &&
  Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL) &&
  Boolean(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) &&
  supabaseConfigured() &&
  Boolean(process.env.AUTH_SESSION_SECRET);

const RUN = Date.now();
const suite = ENABLED ? describe : describe.skip;

if (!ENABLED) {
  console.log(
    "[supabase-integration] SKIPPED — set SUPABASE_IT=1 and the Supabase/secrets env vars (see file header) to run.",
  );
}

const A = `aaaaaaaa-${RUN.toString(16).slice(0, 4).padEnd(4, "0")}-4777-8777-777777777777`;
const B = `bbbbbbbb-${RUN.toString(16).slice(0, 4).padEnd(4, "0")}-4888-8888-888888888888`;
const PASSWORD = "correct-horse-9";

let ipCounter = 0;
function nextIp(): string {
  ipCounter += 1;
  return `10.9.${Math.floor(ipCounter / 250)}.${(ipCounter % 250) + 1}`;
}

function req(
  url: string,
  opts: { method?: string; body?: unknown; cookie?: string | null; installation?: string; ip?: string } = {},
): Request {
  const headers: Record<string, string> = {
    "content-type": "application/json",
    "x-forwarded-for": opts.ip ?? nextIp(),
  };
  if (opts.cookie) headers.cookie = opts.cookie;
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

function cookieOf(res: Response): string {
  const raw = res.headers.get("set-cookie") ?? "";
  const match = raw.match(/investiq_session=([^;]+)/);
  if (!match) throw new Error(`no session cookie: ${raw}`);
  return `investiq_session=${match[1]}`;
}

/** Service-role admin helpers — tokens exactly as emails would carry them. */
async function admin(): Promise<import("@supabase/supabase-js").SupabaseClient> {
  const { createClient } = await import("@supabase/supabase-js");
  return createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function generateTokenHash(type: "signup" | "recovery", email: string): Promise<string> {
  const sb = await admin();
  const { data, error } =
    type === "signup"
      ? await sb.auth.admin.generateLink({ type: "signup", email, password: PASSWORD })
      : await sb.auth.admin.generateLink({ type: "recovery", email });
  if (error) throw new Error(`generateLink(${type}) failed: ${error.message}`);
  const hashed = (data as { hashed_token?: string; hashes?: { token_hash?: string } }).hashed_token
    ?? (data as { hashes?: { token_hash?: string } }).hashes?.token_hash;
  if (!hashed) throw new Error(`generateLink(${type}) returned no token hash`);
  return hashed;
}

/** signup → admin-generated token_hash → verify → login → cookie. */
async function registerAndLogin(email: string): Promise<string> {
  const signup = await signupRoute(
    req("/api/auth/signup", { body: { email, password: PASSWORD, name: "IT User" } }),
  );
  expect(signup.status).toBe(200);
  const body = await json(signup);
  expect(body.devMode).toBe(false); // real backend — never dev mode
  expect(body.verificationToken).toBeUndefined(); // no dev tokens, ever

  const tokenHash = await generateTokenHash("signup", email);
  const verify = await verifyRoute(req("/api/auth/verify", { body: { token: tokenHash } }));
  expect(verify.status).toBe(200);

  const login = await loginRoute(req("/api/auth/login", { body: { email, password: PASSWORD } }));
  expect(login.status).toBe(200);
  return cookieOf(login);
}

suite("real Supabase: registration, verification, sessions", () => {
  it("registers a real user, verifies via token hash, logs in, persists session", async () => {
    const email = `it.register.${RUN}@example.com`;
    const cookie = await registerAndLogin(email);

    const session = await sessionRoute(req("/api/auth/session", { method: "GET", cookie }));
    const body = await json(session);
    expect(body.backend).toBe("supabase");
    expect((body.account as { email: string }).email).toBe(email);

    // Session persists across independent requests (server-side stateless s1).
    const again = await sessionRoute(req("/api/auth/session", { method: "GET", cookie }));
    expect((await json(again)).account).not.toBeNull();
  });

  it("rejects login before verification and wrong passwords", async () => {
    const email = `it.unverified.${RUN}@example.com`;
    const signup = await signupRoute(
      req("/api/auth/signup", { body: { email, password: PASSWORD } }),
    );
    expect(signup.status).toBe(200);
    const early = await loginRoute(req("/api/auth/login", { body: { email, password: PASSWORD } }));
    expect([401, 403]).toContain(early.status);

    const tokenHash = await generateTokenHash("signup", email);
    expect((await verifyRoute(req("/api/auth/verify", { body: { token: tokenHash } }))).status).toBe(200);
    const bad = await loginRoute(req("/api/auth/login", { body: { email, password: "wrong-password-1" } }));
    expect(bad.status).toBe(401);
  });

  it("logout revokes the session server-side", async () => {
    const email = `it.logout.${RUN}@example.com`;
    const cookie = await registerAndLogin(email);
    expect((await json(await sessionRoute(req("/api/auth/session", { method: "GET", cookie })))).account).not.toBeNull();
    expect((await logoutRoute(req("/api/auth/logout", { cookie }))).status).toBe(200);
    expect((await json(await sessionRoute(req("/api/auth/session", { method: "GET", cookie })))).account).toBeNull();
  });

  it("password reset: request → admin token hash → confirm → new password works", async () => {
    const email = `it.reset.${RUN}@example.com`;
    await registerAndLogin(email);

    const request = await resetRoute(
      req("/api/auth/reset", { body: { action: "request", email } }),
    );
    expect(request.status).toBe(200);
    expect((await json(request)).resetToken).toBeUndefined(); // email backend — no token in response

    const recoveryHash = await generateTokenHash("recovery", email);
    const confirm = await resetRoute(
      req("/api/auth/reset", { body: { action: "confirm", token: recoveryHash, password: "brand-new-pass-1" } }),
    );
    expect(confirm.status).toBe(200);

    const oldPw = await loginRoute(req("/api/auth/login", { body: { email, password: PASSWORD } }));
    expect(oldPw.status).toBe(401);
    const newPw = await loginRoute(req("/api/auth/login", { body: { email, password: "brand-new-pass-1" } }));
    expect(newPw.status).toBe(200);
  });
});

suite("real Supabase: account-bound payments", () => {
  let ownerCookie: string;
  let ownerEmail: string;

  beforeAll(async () => {
    ownerEmail = `it.owner.${RUN}@example.com`;
    ownerCookie = await registerAndLogin(ownerEmail);
  });

  async function purchase(installation: string, cookie: string | null) {
    const order = await orderRoute(
      req("/api/payments/order", { body: { plan: "plus", cycle: "monthly" }, cookie, installation }),
    );
    expect(order.status).toBe(200);
    const orderId = String((await json(order)).orderId);
    const checkout = await testCheckoutRoute(
      req("/api/payments/test-checkout", { body: { orderId, outcome: "success" }, cookie, installation }),
    );
    expect(checkout.status).toBe(200);
    const checkoutBody = await json(checkout);
    const verify = await verifyPaymentRoute(
      req("/api/payments/verify", {
        body: { orderId, paymentId: checkoutBody.paymentId, signature: checkoutBody.signature },
        cookie,
        installation,
      }),
    );
    expect(verify.status).toBe(200);
    return { orderId, paymentId: String(checkoutBody.paymentId) };
  }

  it("signed-in purchase → Plus restored on a second installation, v2 token", async () => {
    await purchase(A, ownerCookie);

    const first = await json(
      await entitlementsRoute(req("/api/entitlements", { method: "GET", cookie: ownerCookie, installation: A })),
    );
    expect(first.plan).toBe("plus");
    expect(String(first.token)).toMatch(/^e2\./);

    const second = await json(
      await entitlementsRoute(req("/api/entitlements", { method: "GET", cookie: ownerCookie, installation: B })),
    );
    expect(second.plan).toBe("plus");
    expect(String(second.token)).toMatch(/^e2\./);
  });

  it("account isolation: another real account cannot read or claim the Plus", async () => {
    const outsiderEmail = `it.outsider.${RUN}@example.com`;
    const outsiderCookie = await registerAndLogin(outsiderEmail);

    const read = await json(
      await entitlementsRoute(req("/api/entitlements", { method: "GET", cookie: outsiderCookie, installation: A })),
    );
    expect(read.plan).toBe("free");
    expect(read.token).toBeNull();

    const order = await orderRoute(
      req("/api/payments/order", { body: { plan: "plus", cycle: "monthly" }, cookie: outsiderCookie, installation: A }),
    );
    expect(order.status).toBe(409);
  });

  it("payment rows survive a fresh server process (new DB client instance)", async () => {
    // createPaymentsDb returns a NEW Supabase client per call — equivalent
    // to a server restart: state must come from Postgres, not memory.
    const db1 = createPaymentsDb();
    const owner = (await json(await sessionRoute(req("/api/auth/session", { method: "GET", cookie: ownerCookie }))))
      .account as { id: string };
    const sub = await db1.getSubscriptionForAccount(owner.id);
    expect(sub?.status).toBe("active");
    expect(sub?.installationId).toBe(A);

    const db2 = createPaymentsDb();
    const ent = await db2.getEntitlementForAccount(owner.id);
    expect(ent?.plan).toBe("plus");
    const device = await db2.getEntitlement(A);
    expect(device?.plan).toBe("plus");
  });

  it("webhook idempotency + crash recovery against the real ledger", async () => {
    const raw = JSON.stringify({
      id: `evt_it_${RUN}`,
      event: "payment.captured",
      payload: { payment: { entity: { id: `pay_it_${RUN}`, order_id: `order_it_${RUN}` } } },
      created_at: Math.floor(Date.now() / 1000),
    });
    const sig = signWebhookBody(raw);

    // Unknown order → acknowledged as duplicate-of-nothing but NEVER
    // double-processed: first delivery claims, second is a duplicate.
    const first = await processRazorpayWebhook(raw, sig);
    expect(first.status).toBe(200);
    const second = await processRazorpayWebhook(raw, sig);
    expect(second.body.duplicate).toBe(true);

    // Crash recovery: a lease-expired 'processing' claim is re-claimable.
    const sb = await admin();
    const staleId = `evt_it_stale_${RUN}`;
    await sb.from("webhook_events").upsert({
      event_id: staleId,
      event_type: "payment.captured",
      payload: {},
      status: "processing",
      claimed_at: new Date(Date.now() - 10 * 60_000).toISOString(), // lease expired
    });
    const db = createPaymentsDb();
    expect(await db.claimWebhookEvent(staleId, "payment.captured", {}, new Date())).toBe("claimed");
    await db.finishWebhookEvent(staleId, { processed: true });
    expect(await db.claimWebhookEvent(staleId, "payment.captured", {}, new Date())).toBe("duplicate");
  });
});

suite("real Supabase: cleanup", () => {
  it("deletes integration users created by this run (service role)", async () => {
    const sb = await admin();
    const { data } = await sb.auth.admin.listUsers({ perPage: 200 });
    const doomed = (data?.users ?? []).filter((u) => u.email?.includes(`.${RUN}@example.com`));
    for (const user of doomed) await sb.auth.admin.deleteUser(user.id);
    // Payment rows keep their ON DELETE SET NULL account_id (0003 semantics).
    resetPaymentsDbForTests();
    resetRateLimitsForTests();
    expect(doomed.length).toBeGreaterThan(0);
  });
});

afterAll(() => {
  resetPaymentsDbForTests();
  resetRateLimitsForTests();
});
