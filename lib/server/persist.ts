/** Persists a lifecycle patch (shared by webhook processing and verify). */
import type { PaymentsDb } from "@/lib/server/db";
import type { LifecyclePatch } from "@/lib/server/lifecycle";

export type { LifecyclePatch };

export async function persistLifecyclePatch(
  db: PaymentsDb,
  patch: LifecyclePatch,
  opts: { orderId?: string; paymentId?: string } = {},
): Promise<void> {
  if (patch.orderStatus && opts.orderId) {
    if (patch.orderStatus === "paid" && opts.paymentId) {
      await db.markOrderPaid(opts.orderId, opts.paymentId);
    } else {
      await db.markOrderStatus(opts.orderId, patch.orderStatus);
    }
  }
  if (patch.subscription) await db.putSubscription(patch.subscription);
  if (patch.entitlement) await db.putEntitlement(patch.entitlement);
}
