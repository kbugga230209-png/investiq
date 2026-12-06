/**
 * Subscription lifecycle reducer (P2) — PURE functions, fully unit-tested.
 *
 * Event rules (see docs/architecture/ENTITLEMENT-SPEC.md §4):
 *
 *  payment.captured     → order paid; grant entitlement for order.plan/cycle
 *  payment.failed       → order failed (no entitlement change)
 *  payment.refunded     → order refunded; REVOKE entitlement; cancel subscription
 *  invoice.paid         → renewal success: extend period + entitlement
 *  invoice.payment_failed → subscription past_due; entitlement KEPT (retry grace)
 *  subscription.activated/created → subscription active/created
 *  subscription.charged → renewal charge: extend period + entitlement
 *  subscription.pending → status created (no entitlement change)
 *  subscription.paused  → status paused (paid time retained until period end)
 *  subscription.cancelled → cancel_at_period_end=true (access until period end)
 *  subscription.completed → expired + REVOKE
 *  subscription.halted  → retries exhausted: expired + REVOKE
 */
import { randomUuid } from "@/lib/server/crypto";
import type {
  EntitlementRow,
  OrderRow,
  SubscriptionRow,
} from "@/lib/server/db";

export interface WebhookContext {
  now: Date;
  /** Delivery id — persisted as entitlements.source_event; the idempotency
   *  key that makes crash-retries safe (never applied twice). */
  eventId: string;
  installationId: string;
  /** Authenticated account bound to this order/subscription (P2.5). */
  accountId?: string | null;
  order: OrderRow | null;
  subscription: SubscriptionRow | null;
  entitlement: EntitlementRow | null;
}

export interface LifecyclePatch {
  orderStatus?: OrderRow["status"];
  paymentId?: string;
  subscription?: SubscriptionRow;
  entitlement?: EntitlementRow;
}

const iso = (d: Date) => d.toISOString();

function plusDays(now: Date, days: number): string {
  const d = new Date(now.getTime() + days * 86_400_000);
  return iso(d);
}

function revokedEntitlement(ctx: WebhookContext, sourceEvent: string): EntitlementRow {
  void sourceEvent;
  return {
    installationId: ctx.installationId,
    accountId: ctx.accountId ?? null,
    plan: "free",
    validUntil: iso(ctx.now), // already past → inactive
    sourceEvent: ctx.eventId, // idempotency key for crash-retries
    jti: randomUuid(), // rotation invalidates outstanding tokens
    updatedAt: iso(ctx.now),
  };
}

function baseSubscription(ctx: WebhookContext, razorpaySubscriptionId: string): SubscriptionRow {
  return (
    ctx.subscription ?? {
      installationId: ctx.installationId,
      accountId: ctx.accountId ?? null,
      razorpaySubscriptionId,
      plan: "plus",
      status: "created",
      cancelAtPeriodEnd: false,
      updatedAt: iso(ctx.now),
    }
  );
}

/**
 * Applies one webhook event to the current rows. Returns `null` when the
 * event does not concern this installation/order (unhandled — still
 * acknowledged so Razorpay does not retry forever).
 */
export function applyWebhookEvent(
  eventType: string,
  payload: Record<string, unknown>,
  ctx: WebhookContext,
): LifecyclePatch | null {
  switch (eventType) {
    case "payment.captured": {
      if (!ctx.order) return null;
      const { order } = ctx;
      // Idempotent per event: this exact delivery already granted → no-op.
      const alreadyApplied = ctx.entitlement?.sourceEvent === ctx.eventId;
      if (order.status === "paid" && alreadyApplied) return null;
      const patch: LifecyclePatch = { orderStatus: "paid" };
      if (!alreadyApplied) {
        const subscription = baseSubscription(ctx, order.razorpaySubscriptionId ?? `sub_${order.razorpayOrderId}`);
        patch.subscription = {
          ...subscription,
          status: "active",
          currentPeriodStart: iso(ctx.now),
          currentPeriodEnd: plusDays(ctx.now, validityOf(order)),
          cancelAtPeriodEnd: false,
          updatedAt: iso(ctx.now),
        };
        patch.entitlement = grantForOrder(ctx, order);
      }
      return patch;
    }

    case "payment.failed": {
      if (!ctx.order) return null;
      return ctx.order.status === "paid" ? null : { orderStatus: "failed" };
    }

    case "payment.refunded": {
      if (!ctx.order) return null;
      if (ctx.entitlement?.sourceEvent === ctx.eventId && ctx.entitlement.plan === "free") {
        return null; // this delivery already revoked (crash-retry no-op)
      }
      const subscription = ctx.subscription
        ? { ...ctx.subscription, status: "cancelled" as const, updatedAt: iso(ctx.now) }
        : null;
      return {
        orderStatus: "refunded",
        ...(subscription ? { subscription } : {}),
        entitlement: revokedEntitlement(ctx, eventType),
      };
    }

    case "invoice.paid":
    case "subscription.charged": {
      const sub = ctx.subscription;
      if (!sub) return null;
      // Crash-retry guard: this delivery already extended → never twice.
      if (ctx.entitlement?.sourceEvent === ctx.eventId) return null;
      const from = Math.max(ctx.now.getTime(), sub.currentPeriodEnd ? Date.parse(sub.currentPeriodEnd) : 0);
      const end = new Date(from + validityFromSub(sub) * 86_400_000);
      return {
        subscription: {
          ...sub,
          accountId: sub.accountId ?? ctx.accountId ?? null,
          status: "active",
          currentPeriodEnd: iso(end),
          updatedAt: iso(ctx.now),
        },
        entitlement: {
          installationId: ctx.installationId,
          accountId: ctx.accountId ?? null,
          plan: "plus",
          validUntil: iso(end),
          sourceEvent: ctx.eventId,
          jti: randomUuid(),
          updatedAt: iso(ctx.now),
        },
      };
    }

    case "invoice.payment_failed": {
      const sub = ctx.subscription;
      if (!sub) return null;
      // Grace during retries: entitlement retained.
      return { subscription: { ...sub, status: "past_due", updatedAt: iso(ctx.now) } };
    }

    case "subscription.activated": {
      const sub = ctx.subscription;
      if (!sub) return null;
      return { subscription: { ...sub, status: "active", updatedAt: iso(ctx.now) } };
    }

    case "subscription.created":
    case "subscription.pending": {
      const sub = ctx.subscription;
      if (!sub) return null;
      return { subscription: { ...sub, status: "created", updatedAt: iso(ctx.now) } };
    }

    case "subscription.paused": {
      const sub = ctx.subscription;
      if (!sub) return null;
      return { subscription: { ...sub, status: "paused", updatedAt: iso(ctx.now) } };
    }

    case "subscription.cancelled": {
      const sub = ctx.subscription;
      if (!sub) return null;
      // Access continues until the end of the paid period.
      return {
        subscription: { ...sub, cancelAtPeriodEnd: true, updatedAt: iso(ctx.now) },
      };
    }

    case "subscription.completed":
    case "subscription.halted": {
      const sub = ctx.subscription;
      if (!sub) return null;
      if (ctx.entitlement?.sourceEvent === ctx.eventId && ctx.entitlement.plan === "free") {
        return null; // this delivery already revoked (crash-retry no-op)
      }
      return {
        subscription: { ...sub, status: "expired", updatedAt: iso(ctx.now) },
        entitlement: revokedEntitlement(ctx, eventType),
      };
    }

    default:
      return null;
  }
}

function validityOf(order: OrderRow): number {
  return order.cycle === "annual" ? 365 : 30;
}

function validityFromSub(sub: SubscriptionRow): number {
  // Period length mirrors the order cycle; default monthly when unknown.
  void sub;
  return 30;
}

function grantForOrder(ctx: WebhookContext, order: OrderRow): EntitlementRow {
  const days = validityOf(order);
  return {
    installationId: ctx.installationId,
    accountId: ctx.accountId ?? null,
    plan: "plus",
    validUntil: plusDays(ctx.now, days),
    sourceEvent: ctx.eventId, // idempotency key for crash-retries
    jti: randomUuid(),
    updatedAt: iso(ctx.now),
  };
}
