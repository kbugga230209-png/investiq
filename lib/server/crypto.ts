/** Server-side crypto helpers for the payment infrastructure (P2). */
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/** HMAC-SHA256, lowercase hex. */
export function hmacSha256Hex(secret: string, data: string): string {
  return createHmac("sha256", secret).update(data, "utf8").digest("hex");
}

/** Constant-time hex comparison (length-safe). */
export function timingSafeEqualHex(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) {
    // Still perform a comparison to reduce timing signal on length.
    timingSafeEqual(bufA, bufA);
    return false;
  }
  return timingSafeEqual(bufA, bufB);
}

/** Random identifier with a semantic prefix (order_mock_ab12…, evt_…). */
export function randomId(prefix: string): string {
  return `${prefix}_${randomBytes(12).toString("hex")}`;
}

/** UUID v4 (installation ids). */
export function randomUuid(): string {
  return randomBytes(16).toString("hex").replace(
    /^(.{8})(.{4})(.{4})(.{4})(.{12})$/,
    "$1-$2-4$3-a$4-$5",
  );
}
