/**
 * GET /api/auth/session — current authenticated principal (P2.5).
 * The ONLY source of account identity: verified session token from cookie
 * (web) or Authorization: Bearer (Android). Never reads an account id from
 * query/body/headers.
 */
import { readSession } from "@/lib/server/auth";

function json(status: number, body: Record<string, unknown>, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...headers },
  });
}

export async function GET(req: Request): Promise<Response> {
  try {
    const session = await readSession(req);
    if (!session) return json(200, { account: null });
    return json(200, {
      account: {
        id: session.id,
        email: session.email,
        emailVerified: session.emailVerified,
      },
    });
  } catch {
    return json(500, { error: "session lookup failed" });
  }
}
