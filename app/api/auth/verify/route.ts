/**
 * POST /api/auth/verify — confirm an email verification token (P2.5).
 * Dev mode: token was returned by /api/auth/signup. Supabase mode: token_hash
 * from the emailed redirect link.
 */
import { authBackend } from "@/lib/server/auth";
import { authErrorResponse } from "@/lib/server/auth";

function json(status: number, body: Record<string, unknown>, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...headers },
  });
}

export async function POST(req: Request): Promise<Response> {
  try {
    let body: { token?: unknown };
    try {
      body = JSON.parse(await req.text()) as typeof body;
    } catch {
      return json(400, { error: "malformed json" });
    }
    const token = typeof body.token === "string" ? body.token : "";
    if (!token) return json(400, { error: "verification token is required" });
    const result = await authBackend().verifyEmail(token);
    if (!result.ok) return authErrorResponse(result.error);
    return json(200, { ok: true, account: result.value });
  } catch {
    return json(500, { error: "verification failed" });
  }
}
