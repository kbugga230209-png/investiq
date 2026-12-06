/**
 * GET /api/entitlements — current entitlement for this installation (P2).
 *
 * Scoped strictly to the caller's installation id: one device can never read
 * another device's payment/entitlement data. Returns a freshly minted
 * HMAC-signed token when the entitlement is active (server-signed; the
 * client can store it but can never forge one).
 */
import { paymentsEnabled } from "@/lib/server/config";
import { createPaymentsDb } from "@/lib/server/db";
import { mintEntitlementToken } from "@/lib/server/entitlement";
import { readInstallationId } from "@/lib/server/identity";

function json(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

export async function GET(req: Request): Promise<Response> {
  try {
    if (!paymentsEnabled()) {
      return json(503, { error: "payments not configured" });
    }
    const installationId = readInstallationId(req);
    if (!installationId) {
      return json(401, { error: "missing x-investiq-installation header" });
    }

    const db = createPaymentsDb();
    const [entitlement, subscription] = await Promise.all([
      db.getEntitlement(installationId),
      db.getSubscription(installationId),
    ]);

    const now = Date.now();
    const validUntilIso = entitlement?.validUntil ?? null;
    const active =
      entitlement?.plan === "plus" &&
      validUntilIso !== null &&
      Date.parse(validUntilIso) > now;

    let token: string | null = null;
    if (active && validUntilIso && entitlement) {
      token = mintEntitlementToken({
        installationId,
        exp: Math.floor(Date.parse(validUntilIso) / 1000),
        jti: entitlement.jti,
      });
    }

    return json(200, {
      installationId,
      plan: active ? "plus" : "free",
      active,
      validUntil: active ? validUntilIso : null,
      token,
      subscription: subscription
        ? {
            status: subscription.status,
            cycle: null,
            cancelAtPeriodEnd: subscription.cancelAtPeriodEnd,
            currentPeriodEnd: subscription.currentPeriodEnd,
          }
        : null,
    });
  } catch {
    return json(500, { error: "entitlement lookup failed" });
  }
}
