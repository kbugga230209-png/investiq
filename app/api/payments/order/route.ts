/**
 * POST /api/payments/order — server-side payment order creation (P2).
 *
 * - Requires the anonymous installation identity header (no registration).
 * - Amount/plan come from the SERVER price list; client amounts are ignored.
 * - Creates a Razorpay order (test mode) or a clearly-marked mock order.
 * - Rate-limited per installation. Never exposes secrets (only the public
 *   key id).
 */
import { paymentsEnabled, razorpayKeyId } from "@/lib/server/config";
import { createPaymentsDb } from "@/lib/server/db";
import { readInstallationId } from "@/lib/server/identity";
import { planPrice } from "@/lib/server/pricing";
import { rateLimit } from "@/lib/server/rate-limit";
import { createRazorpayOrder } from "@/lib/server/razorpay";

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
    if (!rateLimit(`order:${installationId}`, 10, 60_000)) {
      return json(429, { error: "too many order attempts" });
    }

    let body: { plan?: unknown; cycle?: unknown } = {};
    try {
      const text = await req.text();
      if (text) body = JSON.parse(text) as typeof body;
    } catch {
      return json(400, { error: "malformed json" });
    }

    const price = planPrice(
      typeof body.plan === "string" ? body.plan : undefined,
      typeof body.cycle === "string" ? body.cycle : undefined,
    );
    if (!price) {
      return json(400, { error: "unknown plan or billing cycle" });
    }

    const db = createPaymentsDb();
    await db.upsertCustomer(installationId);

    const order = await createRazorpayOrder({
      amountPaise: price.amountPaise,
      currency: price.currency,
      receipt: `install_${installationId.slice(0, 8)}_${Date.now()}`,
    });

    const now = new Date().toISOString();
    await db.createOrder({
      razorpayOrderId: order.id,
      installationId,
      amountPaise: order.amount,
      currency: order.currency,
      plan: price.plan,
      cycle: price.cycle,
      status: "created",
      createdAt: now,
      updatedAt: now,
    });

    return json(200, {
      orderId: order.id,
      amountPaise: order.amount,
      currency: order.currency,
      plan: price.plan,
      cycle: price.cycle,
      mock: order.mock,
      keyId: razorpayKeyId(),
    });
  } catch {
    return json(500, { error: "order creation failed" });
  }
}
