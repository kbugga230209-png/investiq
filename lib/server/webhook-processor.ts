/**
 * Razorpay webhook processing (P2) — SERVER ONLY.
 *
 * Pipeline: signature verify → parse → idempotency claim → resolve
 * installation/order → pure lifecycle reducer → persist → acknowledge.
 *
 * Idempotency & crash recovery: every delivery is claimed in
 * `webhook_events` (primary key on event_id, lease state machine) BEFORE any
 * state change.
 *   - processed / fresh-lease rows → 200 `duplicate: true`, zero writes;
 *   - failed rows and lease-expired 'processing' rows (crash between claim
 *     and finish) → RE-CLAIMED and retried safely; the reducer itself is
 *     idempotent per event (entitlement.sourceEvent === eventId guard), so a
 *     crash AFTER partial writes can never double-grant or double-extend;
 *   - concurrent deliveries: the PK claim admits exactly one processor; the
 *     loser is acknowledged as duplicate.
 * Failures mark the row 'failed' and return 500 so the sender retries.
 */
import { createPaymentsDb, type PaymentsDb, type OrderRow, type SubscriptionRow } from "@/lib/server/db";
import { applyWebhookEvent, type WebhookContext } from "@/lib/server/lifecycle";
import { persistLifecyclePatch } from "@/lib/server/persist";
import { verifyWebhookSignature } from "@/lib/server/razorpay";
import { hmacSha256Hex } from "@/lib/server/crypto";

export interface WebhookResult {
  status: number;
  body: Record<string, unknown>;
}

function entityObj(payload: Record<string, unknown>, ...path: string[]): Record<string, unknown> | null {
  let cur: unknown = payload;
  for (const key of path) {
    if (typeof cur !== "object" || cur === null) return null;
    cur = (cur as Record<string, unknown>)[key];
  }
  return typeof cur === "object" && cur !== null ? (cur as Record<string, unknown>) : null;
}

/** Stable id for idempotency: explicit id → event+entity → body hash. */
export function deriveEventId(payload: Record<string, unknown>, rawBody: string): string {
  const explicit = payload.id ?? payload.event_id;
  if (typeof explicit === "string" && explicit.length > 0) return explicit;
  const event = typeof payload.event === "string" ? payload.event : "unknown";
  const payment = entityObj(payload, "payload", "payment", "entity");
  const subscription = entityObj(payload, "payload", "subscription", "entity");
  const entityId =
    (payment?.id as string | undefined) ?? (subscription?.id as string | undefined) ?? null;
  if (entityId) return `${event}:${entityId}`;
  return `sha256:${hmacSha256Hex("investiq-webhook-id", rawBody).slice(0, 32)}`;
}

async function resolveOrder(db: PaymentsDb, payload: Record<string, unknown>): Promise<OrderRow | null> {
  const payment = entityObj(payload, "payload", "payment", "entity");
  const orderId = payment?.order_id as string | undefined;
  if (orderId) return db.getOrderByRzpId(orderId);
  const invoiceSub = entityObj(payload, "payload", "invoice", "entity");
  const rzpSubId = invoiceSub?.subscription_id as string | undefined;
  if (rzpSubId) {
    const sub = await db.getSubscriptionByRzpId(rzpSubId);
    if (sub) return null; // order not needed for subscription-scoped events
  }
  return null;
}

async function resolveInstallation(
  db: PaymentsDb,
  payload: Record<string, unknown>,
  order: OrderRow | null,
): Promise<{
  installationId: string;
  accountId: string | null;
  subscription: SubscriptionRow | null;
} | null> {
  if (order) {
    const sub = await db.getSubscription(order.installationId);
    return { installationId: order.installationId, accountId: order.accountId ?? null, subscription: sub };
  }
  const subEntity = entityObj(payload, "payload", "subscription", "entity");
  const rzpSubId = subEntity?.id as string | undefined;
  if (rzpSubId) {
    const sub = await db.getSubscriptionByRzpId(rzpSubId);
    if (sub) {
      return { installationId: sub.installationId, accountId: sub.accountId ?? null, subscription: sub };
    }
  }
  const invoice = entityObj(payload, "payload", "invoice", "entity");
  const invoiceSubId = invoice?.subscription_id as string | undefined;
  if (invoiceSubId) {
    const sub = await db.getSubscriptionByRzpId(invoiceSubId);
    if (sub) return { installationId: sub.installationId, accountId: sub.accountId ?? null, subscription: sub };
  }
  return null;
}

/** Full webhook pipeline. Returns the HTTP status + JSON body to acknowledge. */
export async function processRazorpayWebhook(
  rawBody: string,
  signatureHeader: string | null,
): Promise<WebhookResult> {
  if (!verifyWebhookSignature(rawBody, signatureHeader)) {
    return { status: 401, body: { ok: false, error: "invalid signature" } };
  }

  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(rawBody) as Record<string, unknown>;
  } catch {
    return { status: 400, body: { ok: false, error: "malformed json" } };
  }
  const eventType = payload.event;
  if (typeof eventType !== "string" || eventType.length === 0) {
    return { status: 400, body: { ok: false, error: "missing event type" } };
  }

  const eventId = deriveEventId(payload, rawBody);
  const db = createPaymentsDb();

  let claim: "claimed" | "duplicate";
  try {
    claim = await db.claimWebhookEvent(eventId, eventType, payload);
  } catch {
    return { status: 500, body: { ok: false, error: "idempotency store unavailable" } };
  }
  if (claim === "duplicate") {
    // Already processed, or another delivery holds a fresh lease —
    // acknowledge without touching state (no double grants possible).
    return { status: 200, body: { ok: true, duplicate: true, eventId } };
  }
  // "claimed": fresh insert OR crash-recovery takeover (failed / expired lease).

  try {
    const order = await resolveOrder(db, payload);
    const resolved = await resolveInstallation(db, payload, order);
    if (resolved) {
      const entitlement = await db.getEntitlement(resolved.installationId);
      const ctx: WebhookContext = {
        now: new Date(),
        eventId,
        installationId: resolved.installationId,
        accountId: resolved.accountId,
        order,
        subscription: resolved.subscription,
        entitlement,
      };
      const patch = applyWebhookEvent(eventType, payload, ctx);
      if (patch) {
        const payment = entityObj(payload, "payload", "payment", "entity");
        const paymentId =
          eventType === "payment.captured" && typeof payment?.id === "string" ? payment.id : undefined;
        await persistLifecyclePatch(db, patch, {
          orderId: order?.razorpayOrderId,
          paymentId,
        });
      }
    }
    await db.finishWebhookEvent(eventId, { processed: true });
    return { status: 200, body: { ok: true, duplicate: false, eventId, handled: Boolean(resolved) } };
  } catch (err) {
    const message = err instanceof Error ? err.message : "unknown error";
    try {
      await db.finishWebhookEvent(eventId, { error: message });
    } catch {
      /* best effort */
    }
    return { status: 500, body: { ok: false, error: "processing failed" } };
  }
}
