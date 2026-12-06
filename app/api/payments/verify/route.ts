/**
 * POST /api/payments/verify — payment verification (P2 architecture).
 *
 * The client reports {orderId, paymentId, signature}; the server NEVER trusts
 * that report:
 *   1. the order must exist AND belong to the caller's installation;
 *   2. the signature is re-verified server-side (HMAC over order|payment with
 *      the server-held Razorpay key secret);
 *   3. state changes go through the same pure lifecycle reducer as webhooks.
 * The webhook remains the authoritative money-state channel; this endpoint
 * only accelerates UX after independent verification.
 */
import { paymentsEnabled } from "@/lib/server/config";
import { createPaymentsDb } from "@/lib/server/db";
import { verifyEntitlementToken } from "@/lib/server/entitlement";
import { readInstallationId } from "@/lib/server/identity";
import { applyWebhookEvent } from "@/lib/server/lifecycle";
import { persistLifecyclePatch } from "@/lib/server/persist";
import { verifyCheckoutSignature } from "@/lib/server/razorpay";
import { mintEntitlementToken } from "@/lib/server/entitlement";
import { rateLimit } from "@/lib/server/rate-limit";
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
    const installationId = readInstallationId(req);
    if (!installationId) {
      return json(401, { error: "missing x-investiq-installation header" });
    }
    if (!rateLimit(`verify:${installationId}`, 20, 60_000)) {
      return json(429, { error: "too many verification attempts" });
    }

    let body: { orderId?: unknown; paymentId?: unknown; signature?: unknown };
    try {
      body = JSON.parse(await req.text()) as typeof body;
    } catch {
      return json(400, { error: "malformed json" });
    }
    const orderId = typeof body.orderId === "string" ? body.orderId : null;
    const paymentId = typeof body.paymentId === "string" ? body.paymentId : null;
    const signature = typeof body.signature === "string" ? body.signature : null;
    if (!orderId || !paymentId || !signature) {
      return json(400, { error: "orderId, paymentId and signature are required" });
    }

    const db = createPaymentsDb();
    const scope = await resolvePaymentScope(req, db);
    if (!scope) {
      return json(401, { error: "missing x-investiq-installation header" });
    }
    const order = await db.getOrderByRzpId(orderId);
    if (!order) {
      return json(404, { error: "unknown order" });
    }
    if (!ownsOrder(order, scope)) {
      // Cross-account / cross-device protection: an order can only be
      // verified by its owning account (or, for legacy rows, its device).
      return json(403, { error: "order does not belong to this account" });
    }

    if (!verifyCheckoutSignature({ orderId, paymentId, signature })) {
      return json(401, { error: "invalid payment signature" });
    }

    const now = new Date();
    if (order.status !== "paid") {
      const patch = applyWebhookEvent(
        "payment.captured",
        {},
        {
          now,
          // Deterministic id: a retried verify for the same payment can never
          // grant twice (same guard as webhook crash-retries).
          eventId: `verify:${orderId}:${paymentId}`,
          installationId: scope.installationId,
          accountId: scope.accountId,
          order: { ...order, status: "created" },
          subscription:
            (scope.accountId ? await db.getSubscriptionForAccount(scope.accountId) : null) ??
            (await db.getSubscription(scope.installationId)),
          entitlement:
            (scope.accountId ? await db.getEntitlementForAccount(scope.accountId) : null) ??
            (await db.getEntitlement(scope.installationId)),
        },
      );
      if (patch) {
        await persistLifecyclePatch(db, patch, { orderId, paymentId });
      }
    }

    const entitlement =
      (scope.accountId ? await db.getEntitlementForAccount(scope.accountId) : null) ??
      (await db.getEntitlement(scope.installationId));
    const validUntilIso = entitlement?.validUntil ?? null;
    const active =
      entitlement?.plan === "plus" &&
      validUntilIso !== null &&
      Date.parse(validUntilIso) > now.getTime();
    if (!active || !validUntilIso || !entitlement) {
      return json(409, { error: "payment not confirmed" });
    }

    const token = mintEntitlementToken({
      installationId: scope.installationId,
      sub: scope.accountId ?? undefined,
      exp: Math.floor(Date.parse(validUntilIso) / 1000),
      jti: entitlement.jti,
    });
    if (!token) return json(503, { error: "entitlement signing not configured" });

    // Self-check: never return a token we cannot verify.
    const selfCheck = verifyEntitlementToken(token, {
      installationId: scope.installationId,
      sub: scope.accountId ?? undefined,
    });
    if (!selfCheck.ok) return json(500, { error: "entitlement self-check failed" });

    return json(200, {
      ok: true,
      orderId,
      paymentId,
      entitlement: { plan: "plus", validUntil: validUntilIso },
      token,
    });
  } catch {
    return json(500, { error: "verification failed" });
  }
}
