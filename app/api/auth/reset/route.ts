/**
 * POST /api/auth/reset — password reset (P2.5).
 *  {action:"request", email}            → sends/creates a reset token
 *  {action:"confirm", token, password}   → sets the new password
 * Dev mode returns the token in the response (no email transport); Supabase
 * mode delegates to resetPasswordForEmail / recovery flow.
 */
import { authBackend, isDevAuthMode } from "@/lib/server/auth";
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
    let body: { action?: unknown; email?: unknown; token?: unknown; password?: unknown };
    try {
      body = JSON.parse(await req.text()) as typeof body;
    } catch {
      return json(400, { error: "malformed json" });
    }
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";

    if (body.action === "request") {
      const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
      if (!email) return json(400, { error: "email is required" });
      if (!rateLimit(`auth:reset:${email}:${ip}`, 5, 60 * 60_000)) {
        return json(429, { error: "too many reset requests" });
      }
      const result = await authBackend().requestPasswordReset(email);
      if (!result.ok) return authErrorResponse(result.error);
      return json(200, {
        ok: true,
        devMode: isDevAuthMode(),
        ...(result.value.devResetToken
          ? { resetToken: result.value.devResetToken, notice: "Dev mode: no email sent — use the token below." }
          : {}),
      });
    }

    if (body.action === "confirm") {
      const token = typeof body.token === "string" ? body.token : "";
      const password = typeof body.password === "string" ? body.password : "";
      if (!token || !password) return json(400, { error: "token and password are required" });
      if (password.length < 8) return json(400, { error: "password must be at least 8 characters" });
      const result = await authBackend().confirmPasswordReset({ token, password });
      if (!result.ok) return authErrorResponse(result.error);
      return json(200, { ok: true });
    }

    return json(400, { error: "action must be request or confirm" });
  } catch {
    return json(500, { error: "password reset failed" });
  }
}
