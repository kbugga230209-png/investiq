/**
 * Payment scope resolution (P2.5) — SERVER ONLY.
 *
 * Combines the two identity factors:
 *  - `session`   → authenticated account (verified Supabase/dev session from
 *                  cookie or Bearer; account id NEVER read from client JSON);
 *  - `installationId` → device factor (P1 header), still required for
 *                  payments and rate limiting.
 *
 * When both are present, performs the idempotent link-on-first-sign-in
 * backfill (`linkInstallationToAccount`), which is steal-proof: an
 * installation already linked to another account reports "conflict" and
 * nothing is rewritten.
 */
import { readSession, type SessionInfo } from "@/lib/server/auth";
import { readInstallationId } from "@/lib/server/identity";
import type { OrderRow, PaymentsDb } from "@/lib/server/db";

export type LinkState = "linked" | "already" | "conflict" | "none";

export interface PaymentScope {
  session: SessionInfo | null;
  accountId: string | null;
  installationId: string;
  link: LinkState;
}

/** Returns null when the request carries no installation identity at all. */
export async function resolvePaymentScope(req: Request, db: PaymentsDb): Promise<PaymentScope | null> {
  const installationId = readInstallationId(req);
  if (!installationId) return null;
  const session = await readSession(req);
  let link: LinkState = "none";
  if (session) {
    link = await db.linkInstallationToAccount(installationId, session.id);
  }
  return {
    session,
    accountId: session?.id ?? null,
    installationId,
    link,
  };
}

/**
 * Order ownership under the account-first model:
 *  1. an order already bound to an account belongs to that account only;
 *  2. otherwise (legacy order, or same-device purchase before linking) the
 *     owning installation matches — unless this installation is linked to a
 *     DIFFERENT account (conflict), which denies rather than claims.
 */
export function ownsOrder(order: OrderRow, scope: PaymentScope): boolean {
  if (scope.accountId && order.accountId) {
    return order.accountId === scope.accountId;
  }
  if (scope.link === "conflict") return false;
  return order.installationId === scope.installationId;
}
