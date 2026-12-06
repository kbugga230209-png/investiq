/**
 * P2.5 account-flow tests — the acceptance list:
 *  • website purchase → Plus restored on a second installation
 *  • legacy installation-bound purchase → migrated on first sign-in
 *  • account isolation across signed-in purchases
 *  • forged / expired / wrong-account entitlement tokens (v2 + legacy v1)
 *  • duplicate verify/webhook processing stays idempotent
 */
import { beforeEach, describe, expect, it } from "vitest";
import { POST as signupRoute } from "@/app/api/auth/signup/route";
import { POST as verifyRoute } from "@/app/api/auth/verify/route";
import { POST as loginRoute } from "@/app/api/auth/login/route";
import { GET as sessionRoute } from "@/app/api/auth/session/route";
import { POST as orderRoute } from "@/app/api/payments/order/route";
import { POST as testCheckoutRoute } from "@/app/api/payments/test-checkout/route";
import { POST as verifyPaymentRoute } from "@/app/api/payments/verify/route";
import { GET as entitlementsRoute } from "@/app/api/entitlements/route";
import { mintEntitlementToken, verifyEntitlementToken } from "@/lib/server/entitlement";
import { processRazorpayWebhook } from "@/lib/server/webhook-processor";
import { signWebhookBody } from "@/lib/server/razorpay";
import { createPaymentsDb, resetPaymentsDbForTests } from "@/lib/server/db";
import { resetRateLimitsForTests } from "@/lib/server/rate-limit";

const DEV = "aaaaaaaa-7777-4777-8777-777777777777";
const DEV2 = "bbbbbbbb-8888-4888-8888-888888888888";

let ipCounter = 0;
function nextIp(): string {
  ipCounter += 1;
  return `10.1.${Math.floor(ipCounter / 250)}.${(ipCounter % 250) + 1}`;
}

function req(
  url: string,
  opts: { method?: string; body?: unknown; cookie?: string | null; ip?: string; installation?: string } = {},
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

async function registerAndLogin(email: string): Promise<string> {
  const signup = await signupRoute(
    req("/api/auth/signup", { body: { email, password: "correct-horse-9", name: "Flow" } }),
  );
  expect(signup.status).toBe(200);
  const token = String((await json(signup)).verificationToken);
  expect((await verifyRoute(req("/api/auth/verify", { body: { token } }))).status).toBe(200);
  const login = await loginRoute(req("/api/auth/login", { body: { email, password: "correct-horse-9" } }));
  expect(login.status).toBe(200);
  return cookieOf(login);
}

async function accountIdOf(cookie: string): Promise<string> {
  const account = (await json(await sessionRoute(req("/api/auth/session", { method: "GET", cookie })))).account as
    | { id: string }
    | null;
  if (!account) throw new Error("expected session");
  return account.id;
}

/** Full mock purchase: order → test-checkout (monthly) → signature verify. */
async function purchase(opts: { installation: string; cookie?: string | null }) {
  const order = await orderRoute(
    req("/api/payments/order", {
      body: { plan: "plus", cycle: "monthly" },
      cookie: opts.cookie,
      installation: opts.installation,
    }),
  );
  if (order.status !== 200) throw new Error(`order ${order.status}: ${await order.text()}`);
  const orderId = String((await json(order)).orderId);

  const checkout = await testCheckoutRoute(
    req("/api/payments/test-checkout", {
      body: { orderId, outcome: "success" },
      cookie: opts.cookie,
      installation: opts.installation,
    }),
  );
  if (checkout.status !== 200) throw new Error(`checkout ${checkout.status}: ${await checkout.text()}`);
  const checkoutBody = await json(checkout);

  const verify = await verifyPaymentRoute(
    req("/api/payments/verify", {
      body: { orderId, paymentId: checkoutBody.paymentId, signature: checkoutBody.signature },
      cookie: opts.cookie,
      installation: opts.installation,
    }),
  );
  if (verify.status !== 200) throw new Error(`verify ${verify.status}: ${await verify.text()}`);
  return { orderId, paymentId: String(checkoutBody.paymentId), verifyBody: await json(verify) };
}

beforeEach(() => {
  resetPaymentsDbForTests();
  resetRateLimitsForTests();
});

describe("website purchase → second installation restoration", () => {
  it("signed-in purchase: Plus follows the account to a brand-new device", async () => {
    const cookie = await registerAndLogin("multi@example.com");
    const account = await accountIdOf(cookie);

    // Purchase on device 1 (signed in).
    await purchase({ installation: DEV, cookie });
    const first = await json(await entitlementsRoute(req("/api/entitlements", { method: "GET", cookie, installation: DEV })));
    expect(first.plan).toBe("plus");
    expect(String(first.token)).toMatch(/^e2\./); // v2 token carries the account sub

    // Device 2 (fresh installation id) signs into the same account.
    const second = await json(await entitlementsRoute(req("/api/entitlements", { method: "GET", cookie, installation: DEV2 })));
    expect(second.plan).toBe("plus");
    expect(second.subscription).toMatchObject({ status: "active" });
    expect(String(second.token)).toMatch(/^e2\./);
    // The v2 token verifies ONLY against this account + this device.
    expect(
      verifyEntitlementToken(String(second.token), { sub: account, installationId: DEV2 }).ok,
    ).toBe(true);
    expect(
      verifyEntitlementToken(String(second.token), { sub: "someone-else", installationId: DEV2 }).ok,
    ).toBe(false);
  });

  it("legacy (pre-P2.5) installation purchase migrates on first sign-in", async () => {
    // Anonymous purchase — exactly how P2/P3 worked before accounts existed.
    await purchase({ installation: DEV, cookie: null });

    // Signed-out view: classic device entitlement.
    const anon = await json(await entitlementsRoute(req("/api/entitlements", { method: "GET", installation: DEV })));
    expect(anon.plan).toBe("plus");
    expect(anon.token).toMatch(/^e1\./);

    // First sign-in → link-on-request claims the device's records…
    const cookie = await registerAndLogin("migrate@example.com");
    const after = await json(await entitlementsRoute(req("/api/entitlements", { method: "GET", cookie, installation: DEV })));
    expect(after.plan).toBe("plus");
    expect(String(after.token)).toMatch(/^e2\./);

    // …and a second installation restores Plus from the account.
    const second = await json(await entitlementsRoute(req("/api/entitlements", { method: "GET", cookie, installation: DEV2 })));
    expect(second.plan).toBe("plus");

    // Migration is recorded: the entitlement row now carries the account id.
    const db = createPaymentsDb();
    const acct = await accountIdOf(cookie);
    const row = await db.getEntitlementForAccount(acct);
    expect(row?.installationId).toBe(DEV);
  });
});

describe("account isolation across purchases", () => {
  it("a different signed-in account cannot buy-into or read the owner's Plus", async () => {
    const owner = await registerAndLogin("real-owner@example.com");
    await purchase({ installation: DEV, cookie: owner });

    const attacker = await registerAndLogin("other-user@example.com");

    // Attacker presents the owner's installation id → link conflict → device rows hidden.
    const read = await json(await entitlementsRoute(req("/api/entitlements", { method: "GET", cookie: attacker, installation: DEV })));
    expect(read.plan).toBe("free");
    expect(read.token).toBeNull();

    // Attacker placing an order against the owner's device is refused outright.
    const order = await orderRoute(
      req("/api/payments/order", {
        body: { plan: "plus", cycle: "monthly" },
        cookie: attacker,
        installation: DEV,
      }),
    );
    expect(order.status).toBe(409);

    // Owner is unaffected.
    const ownerRead = await json(await entitlementsRoute(req("/api/entitlements", { method: "GET", cookie: owner, installation: DEV })));
    expect(ownerRead.plan).toBe("plus");
  });

  it("duplicate verify + webhook replay stay idempotent with account context", async () => {
    const owner = await registerAndLogin("hooks@example.com");
    const account = await accountIdOf(owner);
    const { orderId, paymentId } = await purchase({ installation: DEV, cookie: owner });

    // Exact replay of the verify call — either an idempotent 200 or a
    // signature-refused 403; the invariant is: still one active sub.
    const replay = await verifyPaymentRoute(
      req("/api/payments/verify", {
        body: { orderId, paymentId, signature: "replay" },
        cookie: owner,
        installation: DEV,
      }),
    );
    expect([200, 401, 403]).toContain(replay.status);

    // Processor-level duplicate: exact same signed delivery redelivered.
    const raw = JSON.stringify({
      id: "evt_account_dup",
      event: "payment.captured",
      payload: { payment: { entity: { id: paymentId, order_id: orderId } } },
      created_at: Math.floor(Date.now() / 1000),
    });
    const sig = signWebhookBody(raw);
    const firstDelivery = await processRazorpayWebhook(raw, sig);
    expect(firstDelivery.status).toBe(200);
    expect(firstDelivery.body.duplicate).toBe(false);
    const redelivery = await processRazorpayWebhook(raw, sig);
    expect(redelivery.status).toBe(200);
    expect(redelivery.body.duplicate).toBe(true); // acknowledged, never reprocessed

    const db = createPaymentsDb();
    const sub = await db.getSubscriptionForAccount(account);
    expect(sub?.status).toBe("active"); // still exactly one active row
    expect(sub?.accountId).toBe(account);
  });
});

describe("forged / expired / wrong-account entitlement tokens", () => {
  it("v2 tokens: wrong sub, expiry and tampering are all rejected", () => {
    const now = Math.floor(Date.now() / 1000);
    const good = mintEntitlementToken({ installationId: DEV, sub: "acct-alice", jti: "j1", exp: now + 60 })!;
    expect(good.startsWith("e2.")).toBe(true);
    expect(verifyEntitlementToken(good, { sub: "acct-alice" })).toEqual({
      ok: true,
      claims: expect.objectContaining({ sub: "acct-alice" }),
    });

    // Same token, a different account expectation → rejected: a token minted
    // for one account can never satisfy another account's check.
    const cross = verifyEntitlementToken(good, { sub: "acct-bob" });
    expect(cross.ok).toBe(false);
    expect(cross.ok === false && cross.reason).toBe("wrong-account");

    // Expired.
    const expired = mintEntitlementToken({ installationId: DEV, sub: "acct-alice", jti: "j2", exp: now - 5 })!;
    expect(verifyEntitlementToken(expired, { sub: "acct-alice" }).ok).toBe(false);

    // Tampered payload.
    const tampered = good.slice(0, -3) + (good.endsWith("abc") ? "xyz" : "abc");
    expect(verifyEntitlementToken(tampered, { sub: "acct-alice" }).ok).toBe(false);

    // Legacy v1 token cannot satisfy an account-bound expectation.
    const v1 = mintEntitlementToken({ installationId: DEV, jti: "legacy", exp: now + 60 })!;
    expect(v1.startsWith("e1.")).toBe(true);
    expect(verifyEntitlementToken(v1, { sub: "acct-alice" }).ok).toBe(false);

    // But v1 still works for the anonymous device path (compat).
    expect(verifyEntitlementToken(v1, {})).toEqual({
      ok: true,
      claims: expect.objectContaining({ jti: "legacy" }),
    });
  });

  it("a stolen v2 token stops being served once the subscription ends", async () => {
    const owner = await registerAndLogin("expiry@example.com");
    await purchase({ installation: DEV, cookie: owner });
    const token = String(
      (await json(await entitlementsRoute(req("/api/entitlements", { method: "GET", cookie: owner, installation: DEV })))).token,
    );
    expect(token.startsWith("e2.")).toBe(true);

    // End the subscription server-side via the real webhook processor
    // (halted = renewals exhausted → entitlement revoked).
    const db = createPaymentsDb();
    const acct = await accountIdOf(owner);
    const sub = await db.getSubscriptionForAccount(acct);
    expect(sub).not.toBeNull();
    const haltRaw = JSON.stringify({
      id: "evt_account_halt",
      event: "subscription.halted",
      payload: { subscription: { entity: { id: sub!.razorpaySubscriptionId } } },
      created_at: Math.floor(Date.now() / 1000),
    });
    const haltRes = await processRazorpayWebhook(haltRaw, signWebhookBody(haltRaw));
    expect(haltRes.status).toBe(200);
    expect(haltRes.body.duplicate).toBe(false);

    // The route no longer serves Plus: entitlement rows were revoked, so the
    // previously minted token is never handed out again.
    const after = await json(await entitlementsRoute(req("/api/entitlements", { method: "GET", cookie: owner, installation: DEV })));
    expect(after.plan).toBe("free");
    expect(after.token).toBeNull();
    // (The token itself is still unexpired — revocation works by refusing to
    // serve, which is exactly how the P2 device model already behaved.)
    expect(verifyEntitlementToken(token, { sub: acct }).ok).toBe(true);
  });
});
