/**
 * Webhook processing tests (P2): signatures, idempotency (duplicate
 * events), subscription lifecycle (activated/cancelled/halted/renewals/
 * refunds/failed renewals), and server-side state changes.
 */
import { beforeEach, describe, expect, it } from "vitest";
import {
  createPaymentsDb,
  resetPaymentsDbForTests,
  type PaymentsDb,
} from "@/lib/server/db";
import { signWebhookBody, verifyWebhookSignature } from "@/lib/server/razorpay";
import {
  deriveEventId,
  processRazorpayWebhook,
} from "@/lib/server/webhook-processor";

const INSTALL = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const ORDER = "order_mock_test1";

function body(event: string, extra: Record<string, unknown> = {}, id?: string): string {
  return JSON.stringify({
    ...(id ? { id } : {}),
    event,
    payload: extra,
    created_at: Math.floor(Date.now() / 1000),
  });
}

async function seedOrder(db: PaymentsDb): Promise<void> {
  await db.upsertCustomer(INSTALL);
  const now = new Date().toISOString();
  await db.createOrder({
    razorpayOrderId: ORDER,
    installationId: INSTALL,
    amountPaise: 29900,
    currency: "INR",
    plan: "plus",
    cycle: "monthly",
    status: "created",
    createdAt: now,
    updatedAt: now,
  });
}

async function send(raw: string): Promise<{ status: number; body: Record<string, unknown> }> {
  const sig = signWebhookBody(raw);
  return processRazorpayWebhook(raw, sig);
}

beforeEach(() => {
  resetPaymentsDbForTests();
});

describe("webhook signatures", () => {
  it("rejects unsigned and wrongly-signed deliveries", async () => {
    const raw = body("payment.captured", {});
    expect((await processRazorpayWebhook(raw, null)).status).toBe(401);
    expect((await processRazorpayWebhook(raw, "deadbeef")).status).toBe(401);
    // Signature computed over a different body must fail.
    const sig = signWebhookBody(body("payment.captured", {}, "evt_other"))!;
    expect((await processRazorpayWebhook(raw, sig)).status).toBe(401);
    expect(verifyWebhookSignature(raw, sig)).toBe(false);
  });

  it("accepts a correctly-signed delivery", async () => {
    await seedOrder(createPaymentsDb());
    const raw = body(
      "payment.captured",
      { payment: { entity: { id: "pay_1", order_id: ORDER } } },
      "evt_cap1",
    );
    const res = await send(raw);
    expect(res.status).toBe(200);
    expect(res.body.duplicate).toBe(false);
  });

  it("rejects malformed JSON and missing event types", async () => {
    expect((await processRazorpayWebhook("{not json", signWebhookBody("{not json"))).status).toBe(400);
    const noEvent = JSON.stringify({ payload: {} });
    const res = await processRazorpayWebhook(noEvent, signWebhookBody(noEvent));
    expect(res.status).toBe(400);
  });
});

describe("webhook idempotency (duplicate events)", () => {
  it("processes once and acknowledges duplicates without reprocessing", async () => {
    await seedOrder(createPaymentsDb());
    const raw = body(
      "payment.captured",
      { payment: { entity: { id: "pay_dup", order_id: ORDER } } },
      "evt_dup",
    );

    const first = await send(raw);
    expect(first.status).toBe(200);
    expect(first.body.duplicate).toBe(false);

    const db = createPaymentsDb();
    const entAfterFirst = await db.getEntitlement(INSTALL);
    expect(entAfterFirst?.plan).toBe("plus");

    // Exact redelivery → duplicate, state untouched (jti unchanged = no re-grant).
    const second = await send(raw);
    expect(second.status).toBe(200);
    expect(second.body.duplicate).toBe(true);
    const entAfterSecond = await db.getEntitlement(INSTALL);
    expect(entAfterSecond?.jti).toBe(entAfterFirst?.jti);

    // Same event id in a different body → also duplicate (claim is by id).
    const third = await send(
      body("payment.captured", { payment: { entity: { id: "pay_dup", order_id: ORDER } } }, "evt_dup"),
    );
    expect(third.body.duplicate).toBe(true);
  });

  it("deriveEventId prefers explicit ids, then event+entity, then body hash", () => {
    expect(deriveEventId({ id: "evt_abc" }, "{}")).toBe("evt_abc");
    expect(
      deriveEventId({ event: "payment.captured", payload: { payment: { entity: { id: "pay_9" } } } }, "{}"),
    ).toBe("payment.captured:pay_9");
    const h1 = deriveEventId({ event: "x" }, `body-1`);
    const h2 = deriveEventId({ event: "x" }, `body-2`);
    expect(h1).toMatch(/^sha256:/);
    expect(h1).not.toBe(h2);
  });
});

describe("subscription lifecycle", () => {
  async function seedActiveSub(db: PaymentsDb, rzpSubId = "sub_lifecycle") {
    await db.upsertCustomer(INSTALL);
    const now = new Date().toISOString();
    await db.putSubscription({
      installationId: INSTALL,
      razorpaySubscriptionId: rzpSubId,
      plan: "plus",
      status: "active",
      currentPeriodStart: now,
      currentPeriodEnd: new Date(Date.now() + 10 * 86400_000).toISOString(),
      cancelAtPeriodEnd: false,
      updatedAt: now,
    });
    await db.putEntitlement({
      installationId: INSTALL,
      plan: "plus",
      validUntil: new Date(Date.now() + 10 * 86400_000).toISOString(),
      sourceEvent: "seed",
      jti: "jti-seed",
      updatedAt: now,
    });
  }

  it("cancelled subscription keeps access until period end", async () => {
    const db = createPaymentsDb();
    await seedActiveSub(db);
    const res = await send(
      body("subscription.cancelled", { subscription: { entity: { id: "sub_lifecycle" } } }, "evt_cancel"),
    );
    expect(res.status).toBe(200);
    const sub = await db.getSubscription(INSTALL);
    expect(sub?.cancelAtPeriodEnd).toBe(true);
    expect(sub?.status).toBe("active");
    const ent = await db.getEntitlement(INSTALL);
    expect(ent?.plan).toBe("plus"); // access retained
    expect(ent?.jti).toBe("jti-seed"); // not rotated
  });

  it("halted subscription (failed renewals exhausted) revokes entitlement", async () => {
    const db = createPaymentsDb();
    await seedActiveSub(db);
    const res = await send(
      body("subscription.halted", { subscription: { entity: { id: "sub_lifecycle" } } }, "evt_halt"),
    );
    expect(res.status).toBe(200);
    expect((await db.getSubscription(INSTALL))?.status).toBe("expired");
    const ent = await db.getEntitlement(INSTALL);
    expect(ent?.plan).toBe("free");
    expect(ent?.jti).not.toBe("jti-seed"); // rotated → old tokens die
  });

  it("failed renewal (invoice.payment_failed) keeps entitlement during retry grace", async () => {
    const db = createPaymentsDb();
    await seedActiveSub(db);
    const res = await send(
      body("invoice.payment_failed", { invoice: { entity: { subscription_id: "sub_lifecycle" } } }, "evt_invfail"),
    );
    expect(res.status).toBe(200);
    expect((await db.getSubscription(INSTALL))?.status).toBe("past_due");
    const ent = await db.getEntitlement(INSTALL);
    expect(ent?.plan).toBe("plus"); // grace period retained
    expect(ent?.jti).toBe("jti-seed");
  });

  it("successful renewal (invoice.paid) extends period and entitlement", async () => {
    const db = createPaymentsDb();
    await seedActiveSub(db);
    const before = await db.getEntitlement(INSTALL);
    const res = await send(
      body("invoice.paid", { invoice: { entity: { subscription_id: "sub_lifecycle" } } }, "evt_invpaid"),
    );
    expect(res.status).toBe(200);
    const sub = await db.getSubscription(INSTALL);
    expect(sub?.status).toBe("active");
    const ent = await db.getEntitlement(INSTALL);
    expect(ent?.plan).toBe("plus");
    expect(Date.parse(ent!.validUntil!)).toBeGreaterThan(Date.parse(before!.validUntil!));
  });

  it("refund revokes entitlement and cancels the subscription", async () => {
    const db = createPaymentsDb();
    await seedOrder(db);
    await send(
      body("payment.captured", { payment: { entity: { id: "pay_r", order_id: ORDER } } }, "evt_rcap"),
    );
    await seedActiveSubActiveFromOrder(db);
    const res = await send(
      body("payment.refunded", { payment: { entity: { id: "pay_r", order_id: ORDER } } }, "evt_refund"),
    );
    expect(res.status).toBe(200);
    expect((await db.getOrderByRzpId(ORDER))?.status).toBe("refunded");
    expect((await db.getEntitlement(INSTALL))?.plan).toBe("free");
    expect((await db.getSubscription(INSTALL))?.status).toBe("cancelled");
  });

  it("payment.failed marks the order failed without granting anything", async () => {
    const db = createPaymentsDb();
    await seedOrder(db);
    const res = await send(
      body("payment.failed", { payment: { entity: { id: "pay_f", order_id: ORDER } } }, "evt_fail"),
    );
    expect(res.status).toBe(200);
    expect((await db.getOrderByRzpId(ORDER))?.status).toBe("failed");
    expect(await db.getEntitlement(INSTALL)).toBeNull();
  });

  it("events for unknown installations are acknowledged but change nothing", async () => {
    const db = createPaymentsDb();
    const res = await send(
      body("subscription.activated", { subscription: { entity: { id: "sub_unknown" } } }, "evt_unknown"),
    );
    expect(res.status).toBe(200);
    expect(res.body.handled).toBe(false);
    expect(await db.getSubscription(INSTALL)).toBeNull();
  });
});

/** After payment.captured the reducer creates a sub with id sub_<orderId>. */
async function seedActiveSubActiveFromOrder(db: PaymentsDb): Promise<void> {
  const sub = await db.getSubscription(INSTALL);
  if (!sub) throw new Error("expected subscription after capture");
}
