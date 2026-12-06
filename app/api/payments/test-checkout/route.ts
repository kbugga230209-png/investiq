/**
 * POST /api/payments/test-checkout — Razorpay TEST-MODE checkout harness (P3).
 *
 * Simulates the Razorpay checkout hand-off for MOCK orders only, so the full
 * payment UX (pending → success/fail/cancel → verify → entitlement) can run
 * without any real or test Razorpay account. It never takes an amount,
 * plan, or signature from the client:
 *
 *   - success  → server mints `pay_mock_*` and signs HMAC(order|payment)
 *                with the server-held key secret (the same signature
 *                Razorpay would produce); the client still must pass the
 *                independent `/api/payments/verify` check afterwards.
 *   - failed   → applies the `payment.failed` lifecycle event server-side
 *                (order marked failed, nothing granted).
 *   - cancelled→ no state change (order stays open for a retry).
 *
 * Hard guards:
 *   - refuses to run when real Razorpay credentials are configured
 *     (`razorpayLiveConfigured`) — then only genuine Razorpay Checkout
 *     may be used;
 *   - refuses non-mock orders (`order_*` ids come from Razorpay's API);
 *   - installation identity + ownership + rate limits as elsewhere;
 *   - production deployments never reach here with mock orders because
 *     order creation itself falls back to the real API when keys exist.
 */
import { paymentsEnabled, razorpayLiveConfigured } from "@/lib/server/config";
import { createPaymentsDb } from "@/lib/server/db";
import { readInstallationId } from "@/lib/server/identity";
import { applyWebhookEvent } from "@/lib/server/lifecycle";
import { persistLifecyclePatch } from "@/lib/server/persist";
import { rateLimit } from "@/lib/server/rate-limit";
import { randomId } from "@/lib/server/crypto";
import { signCheckout } from "@/lib/server/razorpay";
import { ownsOrder, resolvePaymentScope } from "@/lib/server/scope";

function json(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

export async function POST(req: Request): Promise<Response> {
  try {
    if (!paymentsEnabled()) {
      return json(503, { error: "payments not configured" });
    }
    if (razorpayLiveConfigured()) {
      // Real credentials present → the simulator is off; genuine Razorpay
      // Checkout is the only path (P3 restriction: test credentials only).
      return json(403, { error: "test checkout disabled — real payment credentials configured" });
    }
    const installationId = readInstallationId(req);
    if (!installationId) {
      return json(401, { error: "missing x-investiq-installation header" });
    }
    if (!rateLimit(`testco:${installationId}`, 10, 60_000)) {
      return json(429, { error: "too many checkout attempts" });
    }

    let body: { orderId?: unknown; outcome?: unknown };
    try {
      const text = await req.text();
      body = text ? (JSON.parse(text) as typeof body) : {};
    } catch {
      return json(400, { error: "malformed json" });
    }
    const orderId = typeof body.orderId === "string" ? body.orderId : null;
    const outcome = body.outcome;
    if (!orderId || (outcome !== "success" && outcome !== "failed" && outcome !== "cancelled")) {
      return json(400, { error: "orderId and outcome (success|failed|cancelled) are required" });
    }

    const db = createPaymentsDb();
    const scope = await resolvePaymentScope(req, db);
    if (!scope) {
      return json(401, { error: "missing x-investiq-installation header" });
    }
    if (scope.link === "conflict") {
      return json(409, { error: "installation is linked to a different account" });
    }
    const order = await db.getOrderByRzpId(orderId);
    if (!order) return json(404, { error: "unknown order" });
    if (!ownsOrder(order, scope)) {
      return json(403, { error: "order does not belong to this account" });
    }
    if (!orderId.startsWith("order_mock_")) {
      // A real Razorpay order must be completed inside genuine Razorpay Checkout.
      return json(403, { error: "not a mock order — use razorpay checkout" });
    }
    if (order.status === "paid" && outcome !== "success") {
      return json(409, { error: "order already paid" });
    }

    if (outcome === "success") {
      if (order.status === "paid") {
        // Client crashed after payment but before verify — tell it to verify
        // (idempotent) rather than minting a second payment.
        return json(409, { error: "already paid", paid: true });
      }
      const paymentId = randomId("pay_mock");
      const signature = signCheckout(orderId, paymentId);
      if (!signature) return json(503, { error: "checkout signing not configured" });
      // Amount is NEVER taken from the client: it comes from the stored
      // server-created order row (which came from the server price list).
      return json(200, { outcome, orderId, paymentId, signature, mock: true });
    }

    if (outcome === "failed") {
      if (order.status === "failed") return json(200, { outcome, orderId, alreadyFailed: true });
      const now = new Date();
      const patch = applyWebhookEvent(
        "payment.failed",
        {},
        {
          now,
            eventId: `testfail:${orderId}`,
          installationId: scope.installationId,
          accountId: scope.accountId,
          order: { ...order, status: order.status === "paid" ? "paid" : "created" },
          subscription:
            (scope.accountId ? await db.getSubscriptionForAccount(scope.accountId) : null) ??
            (await db.getSubscription(scope.installationId)),
          entitlement:
            (scope.accountId ? await db.getEntitlementForAccount(scope.accountId) : null) ??
            (await db.getEntitlement(scope.installationId)),
        },
      );
      if (patch) await persistLifecyclePatch(db, patch, { orderId });
      return json(200, { outcome, orderId });
    }

    // outcome === "cancelled": nothing is written — the order stays open.
    return json(200, { outcome, orderId });
  } catch {
    return json(500, { error: "test checkout failed" });
  }
}
