/**
 * POST /api/webhooks/razorpay — signed webhook ingestion (P2).
 *
 * - Verifies X-Razorpay-Signature (HMAC-SHA256 of the RAW body) before any
 *   parsing or state change; invalid signatures are rejected with 401.
 * - Idempotent: every event is claimed in webhook_events first; duplicates
 *   are acknowledged with `duplicate: true` and change nothing.
 * - Processing uses the pure lifecycle reducer (subscriptions/entitlements),
 *   executed with the service-role backend only.
 */
import { paymentsEnabled } from "@/lib/server/config";
import { processRazorpayWebhook } from "@/lib/server/webhook-processor";

export async function POST(req: Request): Promise<Response> {
  if (!paymentsEnabled()) {
    return new Response(JSON.stringify({ ok: false, error: "payments not configured" }), {
      status: 503,
      headers: { "content-type": "application/json" },
    });
  }
  const rawBody = await req.text();
  const signature = req.headers.get("x-razorpay-signature");
  const result = await processRazorpayWebhook(rawBody, signature);
  return new Response(JSON.stringify(result.body), {
    status: result.status,
    headers: { "content-type": "application/json" },
  });
}
