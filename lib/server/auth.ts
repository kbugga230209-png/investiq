/**
 * P2.5 — Email accounts & authenticated principal resolution (SERVER ONLY).
 *
 * Two backends behind one interface:
 *  - `supabase` — real Supabase Auth (email/password, verification, reset)
 *    used automatically when NEXT_PUBLIC_SUPABASE_URL + ANON key are set.
 *  - `dev` — a faithful local backend used when no project is configured
 *    AND the app is not in production (same honest-disclosure pattern as
 *    mock Razorpay orders). Verification/reset tokens are returned in the
 *    response and clearly flagged `devMode: true` because no email can be
 *    sent.
 *  - `unavailable` — PRODUCTION without Supabase configuration: every
 *    credential/session operation fails closed with `not_configured` (503).
 *    Production can NEVER silently fall back to the in-memory backend.
 *
 * Sessions: signed compact token `s1.<b64url(payload)>.<hex HMAC>` using
 * AUTH_SESSION_SECRET (dev-ephemeral in dev, required env in production).
 * Accepted from the `investiq_session` httpOnly cookie (web) or
 * `Authorization: Bearer` (Android APK) — same verification either way.
 *
 * SECURITY: an account id is NEVER taken from client-supplied JSON — it is
 * always derived from a verified session here.
 */
import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { isProductionLike, resolveSecret } from "@/lib/server/config";
import { hmacSha256Hex, randomId, randomUuid, timingSafeEqualHex } from "@/lib/server/crypto";

export const SESSION_COOKIE = "investiq_session";
export const SESSION_TTL_SECONDS = 7 * 24 * 3600;
const TOKEN_VERSION = "s1";

export interface AuthAccount {
  id: string;
  email: string;
  emailVerified: boolean;
}

export interface SessionInfo extends AuthAccount {
  jti: string;
  exp: number;
}

export type AuthError =
  | "email_taken"
  | "invalid_credentials"
  | "email_not_verified"
  | "weak_password"
  | "invalid_token"
  | "user_not_found"
  | "not_configured";

export type AuthResult<T> = { ok: true; value: T } | { ok: false; error: AuthError };

/* ------------------------------------------------------------------ */
/* dev backend (in-memory — mirrors Supabase Auth semantics)           */
/* ------------------------------------------------------------------ */

interface DevUser {
  id: string;
  email: string;
  name: string;
  passwordHash: string; // scrypt(salt, password)
  salt: string;
  emailVerified: boolean;
  verifyToken?: string;
  verifyExp?: number;
  resetToken?: string;
  resetExp?: number;
}

function hashPassword(password: string, salt: string): string {
  return scryptSync(password, salt, 32).toString("hex");
}

function checkPassword(password: string, user: DevUser): boolean {
  const a = Buffer.from(hashPassword(password, user.salt), "utf8");
  const b = Buffer.from(user.passwordHash, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

class DevAuthBackend {
  readonly kind = "dev" as const;
  users = new Map<string, DevUser>(); // by email (lowercased)
  revokedJti = new Set<string>();

  resetForTests(): void {
    this.users.clear();
    this.revokedJti.clear();
  }

  async signUp(input: { email: string; password: string; name?: string }): Promise<AuthResult<{ account: AuthAccount; devVerificationToken?: string }>> {
    const email = input.email.trim().toLowerCase();
    if (this.users.has(email)) return { ok: false, error: "email_taken" };
    if (input.password.length < 8) return { ok: false, error: "weak_password" };
    const salt = randomBytes(16).toString("hex");
    const user: DevUser = {
      id: randomUuid(),
      email,
      name: input.name ?? "",
      passwordHash: hashPassword(input.password, salt),
      salt,
      emailVerified: false,
      verifyToken: randomId("verify"),
      verifyExp: Date.now() + 24 * 3600_000,
    };
    this.users.set(email, user);
    return {
      ok: true,
      value: {
        account: { id: user.id, email: user.email, emailVerified: false },
        devVerificationToken: user.verifyToken,
      },
    };
  }

  async verifyEmail(token: string): Promise<AuthResult<AuthAccount>> {
    for (const user of this.users.values()) {
      if (user.verifyToken && user.verifyToken === token && (user.verifyExp ?? 0) > Date.now()) {
        user.emailVerified = true;
        user.verifyToken = undefined;
        user.verifyExp = undefined;
        return { ok: true, value: { id: user.id, email: user.email, emailVerified: true } };
      }
    }
    return { ok: false, error: "invalid_token" };
  }

  async signIn(input: { email: string; password: string }): Promise<AuthResult<AuthAccount>> {
    const user = this.users.get(input.email.trim().toLowerCase());
    if (!user || !checkPassword(input.password, user)) return { ok: false, error: "invalid_credentials" };
    if (!user.emailVerified) return { ok: false, error: "email_not_verified" };
    return { ok: true, value: { id: user.id, email: user.email, emailVerified: true } };
  }

  async requestPasswordReset(email: string): Promise<AuthResult<{ devResetToken?: string }>> {
    const user = this.users.get(email.trim().toLowerCase());
    if (!user) return { ok: true, value: {} }; // no enumeration
    user.resetToken = randomId("reset");
    user.resetExp = Date.now() + 3600_000;
    return { ok: true, value: { devResetToken: user.resetToken } };
  }

  async confirmPasswordReset(input: { token: string; password: string }): Promise<AuthResult<AuthAccount>> {
    if (input.password.length < 8) return { ok: false, error: "weak_password" };
    for (const user of this.users.values()) {
      if (user.resetToken && user.resetToken === input.token && (user.resetExp ?? 0) > Date.now()) {
        const salt = randomBytes(16).toString("hex");
        user.salt = salt;
        user.passwordHash = hashPassword(input.password, salt);
        user.resetToken = undefined;
        user.resetExp = undefined;
        return { ok: true, value: { id: user.id, email: user.email, emailVerified: user.emailVerified } };
      }
    }
    return { ok: false, error: "invalid_token" };
  }

  /** Verifies a session token against the dev store (HMAC + exp + revocation). */
  verifySessionToken(token: string): SessionInfo | null {
    const claims = decodeSessionToken(token);
    if (!claims) return null;
    if (this.revokedJti.has(claims.jti)) return null;
    // The account must still exist (logout-all / reset flows stay coherent).
    for (const user of this.users.values()) {
      if (user.id === claims.sub) {
        return { id: claims.sub, email: claims.email, emailVerified: true, jti: claims.jti, exp: claims.exp };
      }
    }
    return null;
  }

  revoke(jti: string): void {
    this.revokedJti.add(jti);
  }
}

/* ------------------------------------------------------------------ */
/* session token mint / verify (shared by both backends' cookie flow)  */
/* ------------------------------------------------------------------ */

interface SessionClaims {
  sub: string;
  email: string;
  jti: string;
  iat: number;
  exp: number;
}

function sessionSecret(): string | null {
  return resolveSecret("AUTH_SESSION_SECRET")?.value ?? null;
}

export function mintSessionToken(account: { id: string; email: string }): string | null {
  const secret = sessionSecret();
  if (!secret) return null;
  const now = Math.floor(Date.now() / 1000);
  const claims: SessionClaims = {
    sub: account.id,
    email: account.email,
    jti: randomId("ses"),
    iat: now,
    exp: now + SESSION_TTL_SECONDS,
  };
  const payload = Buffer.from(JSON.stringify(claims), "utf8").toString("base64url");
  return `${TOKEN_VERSION}.${payload}.${hmacSha256Hex(secret, `${TOKEN_VERSION}.${payload}`)}`;
}

function decodeSessionToken(token: string): SessionClaims | null {
  const secret = sessionSecret();
  if (!secret || !token) return null;
  const parts = token.split(".");
  if (parts.length !== 3 || parts[0] !== TOKEN_VERSION) return null;
  const [ver, payload, sig] = parts;
  const expected = hmacSha256Hex(secret, `${ver}.${payload}`);
  if (!timingSafeEqualHex(expected, sig)) return null;
  try {
    const claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as SessionClaims;
    if (
      typeof claims.sub !== "string" ||
      typeof claims.email !== "string" ||
      typeof claims.jti !== "string" ||
      typeof claims.exp !== "number" ||
      claims.exp <= Math.floor(Date.now() / 1000)
    ) {
      return null;
    }
    return claims;
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------ */
/* Supabase backend (active only when a project is configured)         */
/* ------------------------------------------------------------------ */

class SupabaseAuthBackend {
  readonly kind = "supabase" as const;
  private clientPromise: Promise<import("@supabase/supabase-js").SupabaseClient> | null = null;

  private async client() {
    if (!this.clientPromise) {
      this.clientPromise = (async () => {
        const { createClient } = await import("@supabase/supabase-js");
        const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
        const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
        return createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
      })();
    }
    return this.clientPromise;
  }

  async signUp(input: { email: string; password: string; name?: string }): Promise<AuthResult<{ account: AuthAccount }>> {
    const sb = await this.client();
    const { data, error } = await sb.auth.signUp({
      email: input.email,
      password: input.password,
      options: { data: { name: input.name ?? "" } },
    });
    if (error) return { ok: false, error: error.message.toLowerCase().includes("already") ? "email_taken" : "invalid_token" };
    const u = data.user;
    if (!u) return { ok: false, error: "invalid_token" };
    return {
      ok: true,
      value: { account: { id: u.id, email: u.email ?? input.email, emailVerified: u.email_confirmed_at != null } },
    };
  }

  async verifyEmail(token: string): Promise<AuthResult<AuthAccount>> {
    const sb = await this.client();
    const { data, error } = await sb.auth.verifyOtp({ token_hash: token, type: "signup" });
    if (error || !data.user) return { ok: false, error: "invalid_token" };
    return {
      ok: true,
      value: { id: data.user.id, email: data.user.email ?? "", emailVerified: true },
    };
  }

  async signIn(input: { email: string; password: string }): Promise<AuthResult<AuthAccount>> {
    const sb = await this.client();
    const { data, error } = await sb.auth.signInWithPassword({ email: input.email, password: input.password });
    if (error) {
      const msg = error.message.toLowerCase();
      if (msg.includes("not confirmed")) return { ok: false, error: "email_not_verified" };
      return { ok: false, error: "invalid_credentials" };
    }
    const u = data.user;
    if (!u) return { ok: false, error: "invalid_credentials" };
    return { ok: true, value: { id: u.id, email: u.email ?? input.email, emailVerified: u.email_confirmed_at != null } };
  }

  async requestPasswordReset(email: string): Promise<AuthResult<{ devResetToken?: string }>> {
    // Production must know its own origin: a localhost fallback would put a
    // dead link in every reset email (and Supabase also allowlists redirects).
    const site = process.env.NEXT_PUBLIC_SITE_URL;
    if (isProductionLike() && !site) return { ok: false, error: "not_configured" };
    const sb = await this.client();
    await sb.auth.resetPasswordForEmail(email, { redirectTo: `${site ?? "http://localhost:3000"}/sign-in` });
    return { ok: true, value: {} };
  }

  async confirmPasswordReset(input: { token: string; password: string }): Promise<AuthResult<AuthAccount>> {
    if (input.password.length < 8) return { ok: false, error: "weak_password" };
    const sb = await this.client();
    // Consume the recovery token server-side: this briefly signs IN a
    // transient recovery session on this server-side client (never returned
    // to any caller), then sets the new password through the same session.
    const { data: vd, error: vErr } = await sb.auth.verifyOtp({
      token_hash: input.token,
      type: "recovery",
    });
    if (vErr || !vd.user) return { ok: false, error: "invalid_token" };
    const { data: upd, error: uErr } = await sb.auth.updateUser({ password: input.password });
    if (uErr || !upd.user) return { ok: false, error: "invalid_token" };
    // Drop the transient session from this client (persistSession: false —
    // in-memory only) so nothing about it can be reused.
    await sb.auth.signOut().catch(() => undefined);
    return {
      ok: true,
      value: {
        id: upd.user.id,
        email: upd.user.email ?? "",
        emailVerified: upd.user.email_confirmed_at != null,
      },
    };
  }

  /**
   * Sessions are OUR signed `s1` compact tokens (same cookie/Bearer for web
   * and APK under both backends) — verified here with the server-held
   * AUTH_SESSION_SECRET: constant-time MAC, expiry, structural checks.
   * The client can never forge them; Supabase is the user directory, the
   * session secret is the trust root. (Residual risk — Supabase-side
   * disable does not propagate until `exp` — is documented in
   * docs/architecture/P2.6-SECURITY-REVIEW.md.)
   */
  async verifySessionToken(token: string): Promise<SessionInfo | null> {
    const claims = decodeSessionToken(token);
    if (!claims) return null;
    // Login requires a confirmed email under Supabase, so any session we
    // minted is post-verification by construction.
    return {
      id: claims.sub,
      email: claims.email,
      emailVerified: true,
      jti: claims.jti,
      exp: claims.exp,
    };
  }

  revoke(): void {
    // Supabase stateless JWTs are revoked by token rotation server-side;
    // our cookie is cleared client-side (see /api/auth/logout).
  }
}

/* ------------------------------------------------------------------ */
/* Backend selection + principal resolution                            */
/* ------------------------------------------------------------------ */

export type AuthBackendKind = "supabase" | "dev" | "unavailable";

/**
 * Production without Supabase configuration: fails closed. No in-memory
 * accounts, no dev tokens, no sessions — every credential operation maps to
 * the existing `not_configured` → 503 response.
 */
class UnavailableAuthBackend {
  readonly kind = "unavailable" as const;
  async signUp(): Promise<AuthResult<never>> {
    return { ok: false, error: "not_configured" };
  }
  async verifyEmail(): Promise<AuthResult<never>> {
    return { ok: false, error: "not_configured" };
  }
  async signIn(): Promise<AuthResult<never>> {
    return { ok: false, error: "not_configured" };
  }
  async requestPasswordReset(): Promise<AuthResult<never>> {
    return { ok: false, error: "not_configured" };
  }
  async confirmPasswordReset(): Promise<AuthResult<never>> {
    return { ok: false, error: "not_configured" };
  }
  verifySessionToken(): null {
    return null;
  }
  revoke(): void {
    /* nothing to revoke — no session can exist */
  }
}

let devSingleton: DevAuthBackend | null = null;

export function supabaseAuthConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
}

interface AuthBackend {
  kind: AuthBackendKind;
  signUp(input: { email: string; password: string; name?: string }): Promise<AuthResult<{ account: AuthAccount; devVerificationToken?: string }>>;
  verifyEmail(token: string): Promise<AuthResult<AuthAccount>>;
  signIn(input: { email: string; password: string }): Promise<AuthResult<AuthAccount>>;
  requestPasswordReset(email: string): Promise<AuthResult<{ devResetToken?: string }>>;
  confirmPasswordReset(input: { token: string; password: string }): Promise<AuthResult<AuthAccount>>;
  verifySessionToken(token: string): SessionInfo | null | Promise<SessionInfo | null>;
  revoke(jti: string): void;
}

let supabaseAuth: SupabaseAuthBackend | null = null;
let unavailableSingleton: UnavailableAuthBackend | null = null;

/**
 * Backend selection — NO silent fallbacks:
 *   supabase configured     → Supabase
 *   production, unconfigured → unavailable (fail closed, 503)
 *   dev/test, unconfigured   → in-memory dev backend
 */
export function authBackend(): AuthBackend {
  if (supabaseAuthConfigured()) {
    if (!supabaseAuth) supabaseAuth = new SupabaseAuthBackend();
    return supabaseAuth as unknown as AuthBackend;
  }
  if (isProductionLike()) {
    if (!unavailableSingleton) unavailableSingleton = new UnavailableAuthBackend();
    return unavailableSingleton as unknown as AuthBackend;
  }
  if (!devSingleton) devSingleton = new DevAuthBackend();
  return devSingleton as unknown as AuthBackend;
}

export function resetAuthForTests(): void {
  devSingleton?.resetForTests();
  devSingleton = null;
  supabaseAuth = null;
  unavailableSingleton = null;
}

/** Reads the session token from cookie (web) or Authorization header (APK). */
export function readSessionToken(req: Request): string | null {
  const auth = req.headers.get("authorization");
  if (auth?.toLowerCase().startsWith("bearer ")) {
    const t = auth.slice(7).trim();
    if (t) return t;
  }
  const cookie = req.headers.get("cookie");
  if (!cookie) return null;
  for (const part of cookie.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === SESSION_COOKIE) {
      const val = decodeURIComponent(v.join("="));
      if (val) return val;
    }
  }
  return null;
}

/**
 * THE authenticated principal. Account ids come ONLY from here — verified
 * signature/claims, never from request bodies or client headers.
 */
export async function readSession(req: Request): Promise<SessionInfo | null> {
  const token = readSessionToken(req);
  if (!token) return null;
  try {
    return (await authBackend().verifySessionToken(token)) ?? null;
  } catch {
    return null;
  }
}

/** httpOnly session cookie for login/reset responses. */
export function sessionSetCookie(token: string): string {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_TTL_SECONDS}${secure}`;
}

/** Cookie that clears the session on logout. */
export function sessionClearCookie(): string {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`;
}

/** True only when the dev backend is actually serving (never in production). */
export function isDevAuthMode(): boolean {
  return !supabaseAuthConfigured() && !isProductionLike();
}

/* ------------------------------------------------------------------ */
/* HTTP error mapping (shared by the auth routes)                      */
/* ------------------------------------------------------------------ */

const AUTH_HTTP_ERRORS: Record<AuthError, [number, string]> = {
  email_taken: [409, "an account with this email already exists"],
  invalid_credentials: [401, "invalid email or password"],
  email_not_verified: [403, "verify your email before signing in"],
  weak_password: [400, "password must be at least 8 characters"],
  invalid_token: [400, "invalid or expired token"],
  user_not_found: [404, "no account for that email"],
  not_configured: [503, "authentication backend not configured"],
};

export function authErrorResponse(error: AuthError): Response {
  const [status, message] = AUTH_HTTP_ERRORS[error];
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: { "content-type": "application/json" },
  });
}
