/**
 * POST /api/auth/logout — revoke the current session (P2.5).
 * Clears the cookie AND revokes the token server-side (dev backend), so a
 * stolen cookie dies with logout. Local IndexedDB data is untouched.
 */
import { authBackend, readSession, sessionClearCookie } from "@/lib/server/auth";

function json(status: number, body: Record<string, unknown>, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...headers },
  });
}

export async function POST(req: Request): Promise<Response> {
  try {
    const session = await readSession(req);
    if (session) authBackend().revoke(session.jti);
    return json(200, { ok: true }, { "set-cookie": sessionClearCookie() });
  } catch {
    return json(500, { error: "logout failed" });
  }
}
