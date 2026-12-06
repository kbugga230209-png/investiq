/**
 * P3 checkout flow tests — the full payment journey against the real route
 * handlers: order → test checkout → signature verify → entitlement, plus
 * failure/cancel, forgery, cross-installation, revocation→restoration,
 * duplicate webhooks, renewal and expiry.
 *
 * Razorpay TEST MODE only: no network, no live credentials, no real orders —
 * mock order ids (`order_mock_*`) are the only ones the simulator accepts.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { POST as createOrderRoute } from "@/app/api/payments/order/route";
import { POST as verifyRoute } from "@/app/api/payments/verify/route";
import { POST as testCheckoutRoute } from "@/app/api/payments/test-checkout/route";
import { GET as entitlementsRoute } from "@/app/api/entitlements/route";
import { POST as webhookRoute } from "@/app/api/webhooks/razorpay/route";
import {
  createPaymentsDb,
  resetPaymentsDbForTests,
} from "@/lib/server/db";
import { verifyEntitlementToken } from "@/lib/server/entitlement";
import { resetRateLimitsForTests } from "@/lib/server/rate-limit";
import { signWebhookBody } from "@/lib/server/razorpay";

const A = "aaaaaaaa-3333-4333-8333-333333333333";
const B = "bbbbbbbb-4444-4444-8444-444444444444";

function post(url: string, opts: { installation?: string | null; body?: unknown } = {}): Request {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (opts.installation) headers["x-investiq-installation"] = opts.installation;
  return new Request(`http://localhost${url}`, {
    method: "POST",
    headers,
    body: JSON.stringify(opts.body ?? {}),
  });
}

function get(url: string, installation?: string | null): Request {
  const headers: Record<string, string> = {};
  if (installation) headers["x-investiq-installation"] = installation;
  return new Request(`http://localhost${url}`, { method: "GET", headers });
}

async function json(res: Response): Promise<Record<string, unknown>> {
  return (await res.json()) as Record<string, unknown>;
}

async function createOrder(installation: string, cycle: "monthly" | "annual" = "monthly") {
  const res = await createOrderRoute(
    post("/api/payments/order", { installation, body: { plan: "plus", cycle } }),
  );
  return { status: res.status, body: await json(res) };
}

async function testCheckout(
  installation: string,
  orderId: string,
  outcome: "success" | "failed" | "cancelled",
  extra: Record<string, unknown> = {},
) {
  const res = await testCheckoutRoute(
    post("/api/payments/test-checkout", { installation, body: { orderId, outcome, ...extra } }),
  );
  return { status: res.status, body: await json(res) };
}

async function verify(installation: string, body: Record<string, unknown>) {
  const res = await verifyRoute(post("/api/payments/verify", { installation, body }));
  return { status: res.status, body: await json(res) };
}

async function entitlements(installation: string) {
  const res = await entitlementsRoute(get("/api/entitlements", installation));
  return { status: res.status, body: await json(res) };
}

/** Runs the complete happy path; returns the verified result. */
async function paySuccessfully(installation: string, cycle: "monthly" | "annual" = "monthly") {
  const order = await createOrder(installation, cycle);
  expect(order.status).toBe(200);
  const checkout = await testCheckout(installation, String(order.body.orderId), "success");
  expect(checkout.status).toBe(200);
  const verified = await verify(installation, {
    orderId: order.body.orderId,
    paymentId: checkout.body.paymentId,
    signature: checkout.body.signature,
  });
  return { order, checkout, verified };
}

beforeEach(() => {
  resetPaymentsDbForTests();
  resetRateLimitsForTests();
});

describe("P3 · successful payment", () => {
  it("monthly ₹50: order → test checkout → verify → Plus active with a working token", async () => {
    const { order, checkout, verified } = await paySuccessfully(A, "monthly");
    expect(order.body.amountPaise).toBe(5000);
    expect(order.body.mock).toBe(true);
    expect(String(checkout.body.paymentId)).toMatch(/^pay_mock_/);
    expect(verified.status).toBe(200);
    expect(verified.body.entitlement).toMatchObject({ plan: "plus" });

    const ent = await entitlements(A);
    expect(ent.body.plan).toBe("plus");
    expect(ent.body.active).toBe(true);
    expect(typeof ent.body.validUntil).toBe("string");
    const token = String(ent.body.token);
    const check = verifyEntitlementToken(token, { installationId: A });
    expect(check.ok).toBe(true);
  });

  it("annual ₹499: order carries the configured 49,900 paise and grants Plus", async () => {
    const { order, verified } = await paySuccessfully(A, "annual");
    expect(order.body.amountPaise).toBe(49900);
    expect(order.body.cycle).toBe("annual");
    expect(verified.status).toBe(200);
    const ent = await entitlements(A);
    expect(ent.body.active).toBe(true);
    // Annual validity ≈ 365 days from now.
    const until = Date.parse(String(ent.body.validUntil));
    const days = (until - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(360);
    expect(days).toBeLessThan(370);
  });
});

describe("P3 · failed and cancelled payments", () => {
  it("failed outcome marks the order failed and grants nothing", async () => {
    const order = await createOrder(A);
    const fail = await testCheckout(A, String(order.body.orderId), "failed");
    expect(fail.status).toBe(200);
    expect(fail.body.outcome).toBe("failed");

    const db = createPaymentsDb();
    const row = await db.getOrderByRzpId(String(order.body.orderId));
    expect(row?.status).toBe("failed");
    expect(row?.paymentId ?? null).toBeNull();

    const ent = await entitlements(A);
    expect(ent.body.plan).toBe("free");
    expect(ent.body.active).toBe(false);
    expect(ent.body.token).toBeNull();
  });

  it("cancelled outcome changes nothing and leaves the order retryable", async () => {
    const order = await createOrder(A);
    const cancel = await testCheckout(A, String(order.body.orderId), "cancelled");
    expect(cancel.status).toBe(200);
    expect(cancel.body.outcome).toBe("cancelled");

    const db = createPaymentsDb();
    const row = await db.getOrderByRzpId(String(order.body.orderId));
    expect(row?.status).toBe("created");

    // The same order can still complete afterwards.
    const retry = await testCheckout(A, String(order.body.orderId), "success");
    expect(retry.status).toBe(200);
    const verified = await verify(A, {
      orderId: order.body.orderId,
      paymentId: retry.body.paymentId,
      signature: retry.body.signature,
    });
    expect(verified.status).toBe(200);
    expect((await entitlements(A)).body.active).toBe(true);
  });

  it("cannot fail or cancel an order that is already paid", async () => {
    const paid = await paySuccessfully(A, "monthly");
    expect(paid.verified.status).toBe(200);
    const fail = await testCheckout(A, String(paid.order.body.orderId), "failed");
    expect(fail.status).toBe(409);
    const cancel = await testCheckout(A, String(paid.order.body.orderId), "cancelled");
    expect(cancel.status).toBe(409);
    // Entitlement survived the attempts.
    expect((await entitlements(A)).body.active).toBe(true);
  });
});

describe("P3 · forged signatures and amount manipulation", () => {
  it("verify rejects forged / tampered signatures", async () => {
    const order = await createOrder(A);
    const checkout = await testCheckout(A, String(order.body.orderId), "success");
    const paymentId = String(checkout.body.paymentId);

    // Completely forged signature.
    const forged = await verify(A, {
      orderId: order.body.orderId,
      paymentId,
      signature: "f".repeat(64),
    });
    expect(forged.status).toBe(401);

    // Valid signature for a DIFFERENT payment id (swap attack).
    const swapped = await verify(A, {
      orderId: order.body.orderId,
      paymentId: "pay_mock_deadbeefdeadbeefdead",
      signature: checkout.body.signature,
    });
    expect(swapped.status).toBe(401);

    // Nothing was granted by the forgeries.
    expect((await entitlements(A)).body.active).toBe(false);
  });

  it("test-checkout ignores client-supplied amounts, plans and signatures", async () => {
    const order = await createOrder(A);
    const hostile = await testCheckout(A, String(order.body.orderId), "success", {
      amountPaise: 1,
      amount: 0,
      plan: "free",
      signature: "a".repeat(64),
      paymentId: "pay_mock_attacker",
    });
    expect(hostile.status).toBe(200);
    // Server minted its own payment id and signature — none of the client's.
    expect(hostile.body.paymentId).not.toBe("pay_mock_attacker");
    expect(hostile.body.signature).not.toBe("a".repeat(64));
    expect(hostile.body).not.toHaveProperty("amountPaise");
    // And the amount charged is still the server price list's.
    expect(order.body.amountPaise).toBe(5000);

    const verified = await verify(A, {
      orderId: order.body.orderId,
      paymentId: hostile.body.paymentId,
      signature: hostile.body.signature,
    });
    expect(verified.status).toBe(200);
  });

  it("order route still ignores hostile client amounts (both cycles)", async () => {
    for (const [cycle, expected] of [
      ["monthly", 5000],
      ["annual", 49900],
    ] as const) {
      const res = await createOrderRoute(
        post("/api/payments/order", {
          installation: `99999999-5555-4555-8555-55555555550${cycle === "monthly" ? "1" : "2"}`,
          body: { plan: "plus", cycle, amountPaise: 1, price: 0 },
        }),
      );
      const body = await json(res);
      expect(res.status).toBe(200);
      expect(body.amountPaise).toBe(expected);
    }
  });
});

describe("P3 · unauthorized and cross-installation access", () => {
  it("all payment endpoints 401 without the installation identity", async () => {
    expect((await createOrderRoute(post("/api/payments/order"))).status).toBe(401);
    expect((await testCheckoutRoute(post("/api/payments/test-checkout"))).status).toBe(401);
    expect((await verifyRoute(post("/api/payments/verify"))).status).toBe(401);
    expect((await entitlementsRoute(get("/api/entitlements"))).status).toBe(401);
  });

  it("installation B cannot test-checkout or verify A's order", async () => {
    const order = await createOrder(A);
    const hijack = await testCheckout(B, String(order.body.orderId), "success");
    expect(hijack.status).toBe(403);

    const checkout = await testCheckout(A, String(order.body.orderId), "success");
    const forged = await verify(B, {
      orderId: order.body.orderId,
      paymentId: checkout.body.paymentId,
      signature: checkout.body.signature,
    });
    expect(forged.status).toBe(403);

    // A completes its own payment normally.
    const legit = await verify(A, {
      orderId: order.body.orderId,
      paymentId: checkout.body.paymentId,
      signature: checkout.body.signature,
    });
    expect(legit.status).toBe(200);

    // B never sees A's entitlement.
    expect((await entitlements(B)).body.plan).toBe("free");
    expect((await entitlements(A)).body.plan).toBe("plus");
  });
});

describe("P3 · duplicate webhooks, revocation, restoration, renewal, expiry", () => {
  it("duplicate webhook delivery after payment is acknowledged without reprocessing", async () => {
    const { order, checkout } = await paySuccessfully(A);
    const raw = JSON.stringify({
      id: "evt_dup_after_verify",
      event: "payment.captured",
      payload: { payment: { entity: { id: String(checkout.body.paymentId), order_id: order.body.orderId } } },
    });
    const sig = signWebhookBody(raw)!;
    const send = () =>
      webhookRoute(
        new Request("http://localhost/api/webhooks/razorpay", {
          method: "POST",
          headers: { "x-razorpay-signature": sig },
          body: raw,
        }),
      );

    const first = await send();
    const second = await send();
    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect((await json(first)).duplicate).toBe(false);
    expect((await json(second)).duplicate).toBe(true);

    // Entitlement untouched by the duplicate.
    const ent = await entitlements(A);
    expect(ent.body.plan).toBe("plus");
    const db = createPaymentsDb();
    const row = await db.getEntitlement(A);
    const jti = row?.jti;
    await send();
    expect((await db.getEntitlement(A))?.jti).toBe(jti);
  });

  it("revocation (refund webhook) then a new payment restores Plus", async () => {
    // 1. Pay → active.
    const first = await paySuccessfully(A, "monthly");
    expect(first.verified.status).toBe(200);
    expect((await entitlements(A)).body.active).toBe(true);

    // 2. Verified refund webhook revokes the entitlement.
    const refund = JSON.stringify({
      id: "evt_refund_flow",
      event: "payment.refunded",
      payload: {
        payment: { entity: { id: String(first.checkout.body.paymentId), order_id: first.order.body.orderId } },
      },
    });
    const res = await webhookRoute(
      new Request("http://localhost/api/webhooks/razorpay", {
        method: "POST",
        headers: { "x-razorpay-signature": signWebhookBody(refund)! },
        body: refund,
      }),
    );
    expect(res.status).toBe(200);
    const revoked = await entitlements(A);
    expect(revoked.body.plan).toBe("free");
    expect(revoked.body.active).toBe(false);

    // 3. New payment restores Plus on the same device.
    const restore = await paySuccessfully(A, "annual");
    expect(restore.verified.status).toBe(200);
    const restored = await entitlements(A);
    expect(restored.body.plan).toBe("plus");
    expect(restored.body.active).toBe(true);
  });

  it("renewal (invoice.paid) extends the period exactly once per event", async () => {
    await paySuccessfully(A);
    const db = createPaymentsDb();
    const before = await db.getEntitlement(A);
    const subBefore = await db.getSubscription(A);
    expect(subBefore).not.toBeNull();

    const raw = JSON.stringify({
      id: "evt_renew_p3",
      event: "invoice.paid",
      payload: { invoice: { entity: { subscription_id: subBefore!.razorpaySubscriptionId } } },
    });
    const send = () =>
      webhookRoute(
        new Request("http://localhost/api/webhooks/razorpay", {
          method: "POST",
          headers: { "x-razorpay-signature": signWebhookBody(raw)! },
          body: raw,
        }),
      );
    expect((await send()).status).toBe(200);
    const afterFirst = await db.getEntitlement(A);
    expect(Date.parse(String(afterFirst?.validUntil))).toBeGreaterThan(
      Date.parse(String(before?.validUntil)),
    );

    // Same event redelivered → duplicate, no second extension.
    const dup = await send();
    expect((await json(dup)).duplicate).toBe(true);
    const afterDup = await db.getEntitlement(A);
    expect(afterDup?.validUntil).toBe(afterFirst?.validUntil);
  });

  it("expiry: entitlement past its validUntil reports free with no token", async () => {
    await paySuccessfully(A);
    const db = createPaymentsDb();
    const row = await db.getEntitlement(A);
    await db.putEntitlement({
      ...row!,
      validUntil: new Date(Date.now() - 1000).toISOString(),
    });
    const ent = await entitlements(A);
    expect(ent.body.plan).toBe("free");
    expect(ent.body.active).toBe(false);
    expect(ent.body.token).toBeNull();
  });
});
