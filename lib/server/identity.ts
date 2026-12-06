/**
 * Anonymous installation identity (P2) — no user registration.
 *
 * The device's installation id (created by P1 in IndexedDB `meta`) is sent
 * as `x-investiq-installation`. It scopes payment rows and entitlements to a
 * device without any account. It is NOT a secret and grants no privileges by
 * itself: every state change still requires server-verified signatures.
 */

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function readInstallationId(req: Request): string | null {
  const raw = req.headers.get("x-investiq-installation");
  if (!raw) return null;
  const v = raw.trim().toLowerCase();
  return UUID_RE.test(v) ? v : null;
}
