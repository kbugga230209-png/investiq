/**
 * POST /api/auth/signup — email/password registration (P2.5).
 * Account ids are minted server-side; the client never supplies one.
 * Dev mode (no Supabase project): returns `devVerificationToken` because no
 * email can be sent — clearly flagged, mirrors Supabase signUp semantics.
 */
import { authBackend, authErrorResponse, isDevAuthMode } from "@/lib/server/auth";
import { rateLimit } from "@/lib/server/rate-limit";

function json(status: number, body: Record<string, unknown>, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...headers },
  });
}

export async function POST(req: Request): Promise<Response> {
  try {
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
    if (!rateLimit(`auth:signup:${ip}`, 10, 60 * 60_000)) {
      return json(429, { error: "too many sign-up attempts" });
    }
    let body: { email?: unknown; password?: unknown; name?: unknown };
    try {
      body = JSON.parse(await req.text()) as typeof body;
    } catch {
      return json(400, { error: "malformed json" });
    }
    const email = typeof body.email === "string" ? body.email.trim() : "";
    const password = typeof body.password === "string" ? body.password : "";
    const name = typeof body.name === "string" ? body.name.trim() : undefined;
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json(400, { error: "valid email is required" });
    if (password.length < 8) return json(400, { error: "password must be at least 8 characters" });

    const result = await authBackend().signUp({ email, password, name });
    if (!result.ok) return authErrorResponse(result.error);
    return json(200, {
      ok: true,
      account: result.value.account,
      devMode: isDevAuthMode(),
      ...(result.value.devVerificationToken
        ? { verificationToken: result.value.devVerificationToken, notice: "Dev mode: no email sent — use the token below to verify." }
        : {}),
    });
  } catch {
    return json(500, { error: "sign-up failed" });
  }
}
