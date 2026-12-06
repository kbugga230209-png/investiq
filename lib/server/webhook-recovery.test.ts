/**
 * Webhook crash-recovery tests (P2 review task 2) — failure injection.
 *
 * Simulates server failures at each stage of the pipeline and proves:
 *  - events never stay permanently stuck (failed / lease-expired claims are
 *    re-claimable and retried safely);
 *  - retries apply exactly once (entitlement.sourceEvent === eventId guard);
 *  - duplicate successful events are never applied twice;
 *  - concurrent deliveries produce a single processor (no double grants);
 *  - subscription/entitlement state stays consistent after every path.
 */
import { beforeEach, describe, expect, it } from "vitest";
import {
  _backdateWebhookClaimForTests,
  _getWebhookEventForTests,
  createPaymentsDb,
  resetPaymentsDbForTests,
  WEBHOOK_LEASE_MS,
  type PaymentsDb,
} from "@/lib/server/db";
import { signWebhookBody } from "@/lib/server/razorpay";
import { processRazorpayWebhook } from "@/lib/server/webhook-processor";

const INSTALL = "cccccccc-dddd-4eee-8fff-000000000001";
const ORDER = "order_mock_recovery";
const EVENT_ID = "evt_recovery_1";

function capturedBody(): string {
  return JSON.stringify({
    id: EVENT_ID,
    event: "payment.captured",
    payload: { payment: { entity: { id: "pay_rec", order_id: ORDER } } },
  });
}

async function send(raw = capturedBody()): Promise<{ status: number; body: Record<string, unknown> }> {
  return processRazorpayWebhook(raw, signWebhookBody(raw));
}

async function seedOrder(): Promise<void> {
  const db = createPaymentsDb();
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

/** Injects a one-shot failure into a PaymentsDb method (restores after use). */
function failOnce<K extends keyof PaymentsDb>(db: PaymentsDb, method: K): void {
  const original = db[method] as (...args: unknown[]) => Promise<unknown>;
  let failed = false;
  (db as unknown as Record<string, unknown>)[method] = async (...args: unknown[]) => {
    if (!failed) {
      failed = true;
      throw new Error(`injected crash: ${String(method)}`);
    }
    return original.apply(db, args);
  };
}

/** Makes a method ALWAYS fail (simulates a hard crash) — returns restore. */
function failAlways<K extends keyof PaymentsDb>(db: PaymentsDb, method: K): () => void {
  const original = db[method] as (...args: unknown[]) => Promise<unknown>;
  (db as unknown as Record<string, unknown>)[method] = async () => {
    throw new Error(`hard crash: ${String(method)}`);
  };
  return () => {
    (db as unknown as Record<string, unknown>)[method] = original.bind(db);
  };
}

beforeEach(() => {
  resetPaymentsDbForTests();
});

describe("failure injection: crash recovery", () => {
  it("crash mid-processing → row 'failed' → redelivery retries → applied exactly once", async () => {
    await seedOrder();
    const db = createPaymentsDb();
    failOnce(db, "putEntitlement"); // crash between order update and entitlement write

    const first = await send();
    expect(first.status).toBe(500); // sender may retry
    expect(_getWebhookEventForTests(EVENT_ID)?.status).toBe("failed");
    // Partial state is repaired by the retry, never lost:
    expect((await db.getOrderByRzpId(ORDER))?.status).toBe("paid");
    expect(await db.getEntitlement(INSTALL)).toBeNull();

    // Redelivery → failed claim is re-claimed and processed.
    const second = await send();
    expect(second.status).toBe(200);
    expect(second.body.duplicate).toBe(false);
    expect(_getWebhookEventForTests(EVENT_ID)?.status).toBe("processed");

    const ent = await db.getEntitlement(INSTALL);
    expect(ent?.plan).toBe("plus");
    expect(ent?.sourceEvent).toBe(EVENT_ID);
    const jtiAfter = ent?.jti;

    // Further redelivery → duplicate, zero state change.
    const third = await send();
    expect(third.body.duplicate).toBe(true);
    expect((await db.getEntitlement(INSTALL))?.jti).toBe(jtiAfter);
  });

  it("hard crash (no finish) → fresh lease blocks, expired lease retries, applied once", async () => {
    await seedOrder();
    const db = createPaymentsDb();
    const restore = failAlways(db, "finishWebhookEvent"); // crash before finish runs
    failOnce(db, "putEntitlement"); // and the patch itself fails first time

    const first = await send();
    expect(first.status).toBe(500);
    // Row stuck as 'processing' with a fresh lease (finish never ran).
    expect(_getWebhookEventForTests(EVENT_ID)?.status).toBe("processing");

    // Redelivery while lease is fresh → acknowledged duplicate, NOT reprocessed.
    const duringLease = await send();
    expect(duringLease.body.duplicate).toBe(true);
    expect(await db.getEntitlement(INSTALL)).toBeNull();

    // Simulate lease expiry (crash long ago), restore finish, redeliver.
    restore();
    _backdateWebhookClaimForTests(EVENT_ID, WEBHOOK_LEASE_MS + 1000);
    const afterLease = await send();
    expect(afterLease.body.duplicate).toBe(false);
    expect(_getWebhookEventForTests(EVENT_ID)?.status).toBe("processed");

    const ent = await db.getEntitlement(INSTALL);
    expect(ent?.plan).toBe("plus");
    expect(ent?.sourceEvent).toBe(EVENT_ID);
    const jti = ent!.jti;

    // Now-stable duplicates never re-apply.
    const again = await send();
    expect(again.body.duplicate).toBe(true);
    expect((await db.getEntitlement(INSTALL))?.jti).toBe(jti);
  });

  it("crash AFTER patches but BEFORE finish → retry never double-applies", async () => {
    await seedOrder();
    const db = createPaymentsDb();
    const restore = failAlways(db, "finishWebhookEvent"); // patches succeed, finish crashes

    const first = await send();
    expect(first.status).toBe(500);
    const entAfterFirst = await db.getEntitlement(INSTALL);
    expect(entAfterFirst?.plan).toBe("plus");
    expect(_getWebhookEventForTests(EVENT_ID)?.status).toBe("processing");

    // Retry after lease expiry: reducer sees sourceEvent === eventId → no-op.
    restore();
    _backdateWebhookClaimForTests(EVENT_ID, WEBHOOK_LEASE_MS + 1000);
    const retry = await send();
    expect(retry.body.duplicate).toBe(false); // it did take over the claim…
    expect(_getWebhookEventForTests(EVENT_ID)?.status).toBe("processed");

    // …but applied NOTHING a second time:
    const entAfterRetry = await db.getEntitlement(INSTALL);
    expect(entAfterRetry?.jti).toBe(entAfterFirst?.jti); // not re-granted/rotated
    expect(entAfterRetry?.validUntil).toBe(entAfterFirst?.validUntil); // not double-extended
    const sub = await db.getSubscription(INSTALL);
    expect(sub?.status).toBe("active");
    expect(sub?.currentPeriodEnd).toBe(entAfterFirst?.validUntil); // consistent
  });

  it("concurrent deliveries of the same event → exactly one processor, one grant", async () => {
    await seedOrder();
    const raw = capturedBody();
    const [a, b] = await Promise.all([send(raw), send(raw)]);
    expect(a.status).toBe(200);
    expect(b.status).toBe(200);
    const duplicates = [a, b].filter((r) => r.body.duplicate === true);
    const applied = [a, b].filter((r) => r.body.duplicate === false);
    expect(duplicates).toHaveLength(1);
    expect(applied).toHaveLength(1);

    const db = createPaymentsDb();
    const ent = await db.getEntitlement(INSTALL);
    expect(ent?.plan).toBe("plus");
    expect(ent?.sourceEvent).toBe(EVENT_ID);
    const jti = ent!.jti;

    // State stays consistent: single grant, subscription matches entitlement.
    const sub = await db.getSubscription(INSTALL);
    expect(sub?.status).toBe("active");
    const later = await send(raw);
    expect(later.body.duplicate).toBe(true);
    expect((await db.getEntitlement(INSTALL))?.jti).toBe(jti);
  });

  it("renewal crash-retry never double-extends the paid period", async () => {
    const db = createPaymentsDb();
    await db.upsertCustomer(INSTALL);
    const now = new Date().toISOString();
    await db.putSubscription({
      installationId: INSTALL,
      razorpaySubscriptionId: "sub_renewal",
      plan: "plus",
      status: "active",
      currentPeriodStart: now,
      currentPeriodEnd: new Date(Date.now() + 5 * 86400_000).toISOString(),
      cancelAtPeriodEnd: false,
      updatedAt: now,
    });
    await db.putEntitlement({
      installationId: INSTALL,
      plan: "plus",
      validUntil: new Date(Date.now() + 5 * 86400_000).toISOString(),
      sourceEvent: "seed",
      jti: "jti-seed-renewal",
      updatedAt: now,
    });

    const raw = JSON.stringify({
      id: "evt_renewal_1",
      event: "invoice.paid",
      payload: { invoice: { entity: { subscription_id: "sub_renewal" } } },
    });
    const restore = failAlways(db, "finishWebhookEvent");
    const first = await send(raw);
    expect(first.status).toBe(500);
    const afterFirst = await db.getEntitlement(INSTALL);
    expect(afterFirst?.sourceEvent).toBe("evt_renewal_1");

    restore();
    _backdateWebhookClaimForTests("evt_renewal_1", WEBHOOK_LEASE_MS + 1000);
    const retry = await send(raw);
    expect(retry.body.duplicate).toBe(false);
    const afterRetry = await db.getEntitlement(INSTALL);
    // Identical expiry — the extension was NOT applied a second time.
    expect(afterRetry?.validUntil).toBe(afterFirst?.validUntil);
    expect(afterRetry?.jti).toBe(afterFirst?.jti);
    expect((await db.getSubscription(INSTALL))?.currentPeriodEnd).toBe(afterFirst?.validUntil);
  });
});
