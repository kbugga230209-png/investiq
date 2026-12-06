/**
 * Razorpay adapter (P2) — SERVER ONLY.
 *
 * P2 is an infrastructure milestone: when RAZORPAY_KEY_ID/SECRET are absent
 * (dev, tests, pre-launch), order creation and signature schemes run against
 * a MOCK that mirrors Razorpay's formats. Live payments are out of scope
 * until P3 passes launch checks — see LAUNCH-CHECKLIST §7.
 *
 * Signature schemes implemented here (both verified server-side only):
 *  - Checkout verification: HMAC_SHA256(order_id + "|" + payment_id, KEY_SECRET)
 *  - Webhook:             HMAC_SHA256(rawBody, WEBHOOK_SECRET)  (x-razorpay-signature)
 */
import {
  razorpayKeyId,
  razorpayKeySecret,
  razorpayLiveConfigured,
  razorpayWebhookSecret,
} from "@/lib/server/config";
import { hmacSha256Hex, randomId, timingSafeEqualHex } from "@/lib/server/crypto";

export interface RazorpayOrder {
  id: string;
  amount: number; // paise
  currency: string;
  receipt: string;
  mock: boolean;
}

/**
 * Creates a payment order. Real REST call when keys are configured;
 * otherwise a mock order with the same shape. Amount comes from the
 * server-side price list — callers never pass an amount through.
 */
export async function createRazorpayOrder(opts: {
  amountPaise: number;
  currency: string;
  receipt: string;
}): Promise<RazorpayOrder> {
  if (razorpayLiveConfigured()) {
    const keyId = razorpayKeyId()!;
    const keySecret = razorpayKeySecret()!;
    const res = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        amount: opts.amountPaise,
        currency: opts.currency,
        receipt: opts.receipt,
      }),
      cache: "no-store",
    });
    if (!res.ok) {
      throw new Error(`razorpay order creation failed (${res.status})`);
    }
    const body = (await res.json()) as { id: string; amount: number; currency: string; receipt: string };
    return { id: body.id, amount: body.amount, currency: body.currency, receipt: body.receipt, mock: false };
  }
  // Mock (test-mode / unconfigured): same shape, clearly prefixed.
  return {
    id: randomId("order_mock"),
    amount: opts.amountPaise,
    currency: opts.currency,
    receipt: opts.receipt,
    mock: true,
  };
}

/** Verifies a checkout callback signature (server-side, never client-trusted). */
export function verifyCheckoutSignature(input: {
  orderId: string;
  paymentId: string;
  signature: string;
}): boolean {
  const secret = razorpayKeySecret();
  if (!secret) return false;
  if (!input.orderId || !input.paymentId || !input.signature) return false;
  const expected = hmacSha256Hex(secret, `${input.orderId}|${input.paymentId}`);
  return timingSafeEqualHex(expected, input.signature);
}

/** Verifies a webhook signature against the raw request body bytes. */
export function verifyWebhookSignature(rawBody: string, signatureHeader: string | null): boolean {
  const secret = razorpayWebhookSecret();
  if (!secret || !signatureHeader) return false;
  const expected = hmacSha256Hex(secret, rawBody);
  return timingSafeEqualHex(expected, signatureHeader);
}

/** Test/dev helper: signs a payload with the active webhook secret. */
export function signWebhookBody(rawBody: string): string | null {
  const secret = razorpayWebhookSecret();
  return secret ? hmacSha256Hex(secret, rawBody) : null;
}

/** Test/dev helper: builds a valid checkout signature for mock payments. */
export function signCheckout(orderId: string, paymentId: string): string | null {
  const secret = razorpayKeySecret();
  return secret ? hmacSha256Hex(secret, `${orderId}|${paymentId}`) : null;
}
