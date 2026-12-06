/**
 * POST /api/auth/login — email/password login (P2.5).
 * On success sets the httpOnly `investiq_session` cookie (web) and also
 * returns the same token for Bearer use (Android APK).
 */
import { authBackend, mintSessionToken, sessionSetCookie } from "@/lib/server/auth";
import { authErrorResponse } from "@/lib/server/auth";
import { rateLimit } from "@/lib/server/rate-limit";

function json(status: number, body: Record<string, unknown>, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...headers },
  });
}

export async function POST(req: Request): Promise<Response> {
  try {
    let body: { email?: unknown; password?: unknown };
    try {
      body = JSON.parse(await req.text()) as typeof body;
    } catch {
      return json(400, { error: "malformed json" });
    }
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";
    if (!email || !password) return json(400, { error: "email and password are required" });

    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
    if (!rateLimit(`auth:login:${email}:${ip}`, 10, 60_000)) {
      return json(429, { error: "too many sign-in attempts" });
    }

    const result = await authBackend().signIn({ email, password });
    if (!result.ok) return authErrorResponse(result.error);

    const token = mintSessionToken(result.value);
    if (!token) return json(503, { error: "session signing not configured" });
    return json(
      200,
      { ok: true, account: result.value, token, expiresIn: 7 * 24 * 3600 },
      { "set-cookie": sessionSetCookie(token) },
    );
  } catch {
    return json(500, { error: "sign-in failed" });
  }
}
