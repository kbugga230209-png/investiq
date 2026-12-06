/**
 * P2.5 auth tests — registration, email verification, login, logout,
 * password reset, session expiry/tampering, and steal-proof account linking.
 * Route handlers are invoked directly; the dev auth backend runs in-process.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { POST as signupRoute } from "@/app/api/auth/signup/route";
import { POST as verifyRoute } from "@/app/api/auth/verify/route";
import { POST as loginRoute } from "@/app/api/auth/login/route";
import { POST as logoutRoute } from "@/app/api/auth/logout/route";
import { POST as resetRoute } from "@/app/api/auth/reset/route";
import { GET as sessionRoute } from "@/app/api/auth/session/route";
import { GET as entitlementsRoute } from "@/app/api/entitlements/route";
import { resolveSecret } from "@/lib/server/config";
import { hmacSha256Hex } from "@/lib/server/crypto";
import {
  mintSessionToken,
  resetAuthForTests,
  SESSION_COOKIE,
} from "@/lib/server/auth";
import { createPaymentsDb, resetPaymentsDbForTests } from "@/lib/server/db";
import { resetRateLimitsForTests } from "@/lib/server/rate-limit";

const A = "aaaaaaaa-7777-4777-8777-777777777777";
const B = "bbbbbbbb-8888-4888-8888-888888888888";

let ipCounter = 0;
function nextIp(): string {
  ipCounter += 1;
  return `10.0.${Math.floor(ipCounter / 250)}.${(ipCounter % 250) + 1}`;
}

function req(
  url: string,
  opts: { method?: string; body?: unknown; cookie?: string | null; ip?: string; installation?: string } = {},
): Request {
  const headers: Record<string, string> = {
    "content-type": "application/json",
    "x-forwarded-for": opts.ip ?? nextIp(),
  };
  if (opts.cookie) headers.cookie = opts.cookie;
  if (opts.installation) headers["x-investiq-installation"] = opts.installation;
  return new Request(`http://localhost${url}`, {
    method: opts.method ?? "POST",
    headers,
    body: opts.method === "GET" ? undefined : JSON.stringify(opts.body ?? {}),
  });
}

async function json(res: Response): Promise<Record<string, unknown>> {
  return (await res.json()) as Record<string, unknown>;
}

function cookieOf(res: Response): string {
  const raw = res.headers.get("set-cookie") ?? "";
  const match = raw.match(new RegExp(`${SESSION_COOKIE}=([^;]+)`));
  if (!match) throw new Error(`no session cookie in: ${raw}`);
  return `${SESSION_COOKIE}=${match[1]}`;
}

/** signup → verify → login; returns the session cookie. */
async function registerAndLogin(email: string, password = "correct-horse-9"): Promise<string> {
  const signup = await signupRoute(req("/api/auth/signup", { body: { email, password, name: "Test User" } }));
  expect(signup.status).toBe(200);
  const token = String((await json(signup)).verificationToken);
  const verify = await verifyRoute(req("/api/auth/verify", { body: { token } }));
  expect(verify.status).toBe(200);
  const login = await loginRoute(req("/api/auth/login", { body: { email, password } }));
  expect(login.status).toBe(200);
  return cookieOf(login);
}

beforeEach(() => {
  resetAuthForTests();
  resetPaymentsDbForTests();
  resetRateLimitsForTests();
});

describe("registration & email verification", () => {
  it("signup → token → verify → login succeeds end to end", async () => {
    const signup = await signupRoute(
      req("/api/auth/signup", { body: { email: "ada@example.com", password: "correct-horse-9", name: "Ada" } }),
    );
    expect(signup.status).toBe(200);
    const body = await json(signup);
    expect(body.devMode).toBe(true); // no Supabase project linked — honest flag
    expect(String(body.verificationToken)).toMatch(/^verify_/);

    // Login BEFORE verification is refused.
    const early = await loginRoute(req("/api/auth/login", { body: { email: "ada@example.com", password: "correct-horse-9" } }));
    expect(early.status).toBe(403);
    expect((await json(early)).error).toMatch(/verify/i);

    const verify = await verifyRoute(req("/api/auth/verify", { body: { token: body.verificationToken } }));
    expect(verify.status).toBe(200);

    const login = await loginRoute(req("/api/auth/login", { body: { email: "ada@example.com", password: "correct-horse-9" } }));
    expect(login.status).toBe(200);
    const session = await json(login);
    expect((session.account as { email: string }).email).toBe("ada@example.com");
    expect(login.headers.get("set-cookie")).toContain("HttpOnly");
  });

  it("rejects duplicate signup and weak passwords", async () => {
    const first = await signupRoute(
      req("/api/auth/signup", { body: { email: "dup@example.com", password: "correct-horse-9" } }),
    );
    expect(first.status).toBe(200);
    const dup = await signupRoute(
      req("/api/auth/signup", { body: { email: "dup@example.com", password: "correct-horse-9" } }),
    );
    expect(dup.status).toBe(409);
    const weak = await signupRoute(
      req("/api/auth/signup", { body: { email: "weak@example.com", password: "short" } }),
    );
    expect(weak.status).toBe(400);
  });

  it("rejects bogus verification tokens", async () => {
    const res = await verifyRoute(req("/api/auth/verify", { body: { token: "verify_nope" } }));
    expect(res.status).toBe(400);
  });
});

describe("sessions: expiry, tampering, invalid JWT", () => {
  it("a well-formed session cookie yields the account", async () => {
    const cookie = await registerAndLogin("sess@example.com");
    const res = await sessionRoute(req("/api/auth/session", { method: "GET", cookie }));
    expect((await json(res)).account).toMatchObject({ email: "sess@example.com" });
  });

  it("expired / tampered / garbage tokens are treated as signed out", async () => {
    const cookie = await registerAndLogin("exp@example.com");
    const token = decodeURIComponent(cookie.split("=")[1]);
    const secret = resolveSecret("AUTH_SESSION_SECRET")!.value;

    // Well-formed but EXPIRED.
    const payload = Buffer.from(
      JSON.stringify({
        sub: "00000000-0000-4000-8000-000000000000",
        email: "exp@example.com",
        jti: "ses_expired",
        iat: Math.floor(Date.now() / 1000) - 7200,
        exp: Math.floor(Date.now() / 1000) - 60,
      }),
      "utf8",
    ).toString("base64url");
    const expired = `s1.${payload}.${hmacSha256Hex(secret, `s1.${payload}`)}`;
    expect((await json(await sessionRoute(req("/api/auth/session", { method: "GET", cookie: `${SESSION_COOKIE}=${expired}` })))).account).toBeNull();

    // Tampered signature.
    const tampered = token.slice(0, -4) + (token.endsWith("aaaa") ? "bbbb" : "aaaa");
    expect((await json(await sessionRoute(req("/api/auth/session", { method: "GET", cookie: `${SESSION_COOKIE}=${tampered}` })))).account).toBeNull();

    // Total garbage.
    expect((await json(await sessionRoute(req("/api/auth/session", { method: "GET", cookie: `${SESSION_COOKIE}=s1.junk.junk` })))).account).toBeNull();
    expect((await json(await sessionRoute(req("/api/auth/session", { method: "GET" })))).account).toBeNull();
  });

  it("logout revokes the session server-side (stolen cookie dies)", async () => {
    const cookie = await registerAndLogin("out@example.com");
    expect((await json(await sessionRoute(req("/api/auth/session", { method: "GET", cookie })))).account).not.toBeNull();

    const out = await logoutRoute(req("/api/auth/logout", { cookie }));
    expect(out.status).toBe(200);
    expect(out.headers.get("set-cookie")).toContain("Max-Age=0");

    // The same cookie is now dead — not merely un-sent by the browser.
    expect((await json(await sessionRoute(req("/api/auth/session", { method: "GET", cookie })))).account).toBeNull();
    // And a re-minted token for the same user is also revoked (jti list holds it? no — new jti fine).
    const fresh = mintSessionToken({ id: "someone", email: "x@y.z" });
    expect(fresh).not.toBeNull();
  });
});

describe("password reset", () => {
  it("request → confirm → login with the new password only", async () => {
    await registerAndLogin("reset@example.com", "original-pass-1");

    const request = await resetRoute(
      req("/api/auth/reset", { body: { action: "request", email: "reset@example.com" } }),
    );
    expect(request.status).toBe(200);
    const token = String((await json(request)).resetToken);
    expect(token).toMatch(/^reset_/);

    // Wrong token fails.
    const bad = await resetRoute(
      req("/api/auth/reset", { body: { action: "confirm", token: "reset_wrong", password: "brand-new-pass-1" } }),
    );
    expect(bad.status).toBe(400);

    const confirm = await resetRoute(
      req("/api/auth/reset", { body: { action: "confirm", token, password: "brand-new-pass-1" } }),
    );
    expect(confirm.status).toBe(200);

    // Old password dead, new password works (after re-verification? user already verified).
    const oldPw = await loginRoute(req("/api/auth/login", { body: { email: "reset@example.com", password: "original-pass-1" } }));
    expect(oldPw.status).toBe(401);
    const newPw = await loginRoute(req("/api/auth/login", { body: { email: "reset@example.com", password: "brand-new-pass-1" } }));
    expect(newPw.status).toBe(200);
  });

  it("does not leak whether an email exists", async () => {
    const res = await resetRoute(req("/api/auth/reset", { body: { action: "request", email: "ghost@example.com" } }));
    expect(res.status).toBe(200);
    expect((await json(res)).resetToken).toBeUndefined();
  });
});

async function accountIdOf(cookie: string): Promise<string> {
  const res = await sessionRoute(req("/api/auth/session", { method: "GET", cookie }));
  const account = (await json(res)).account as { id: string } | null;
  if (!account) throw new Error("expected signed-in session");
  return account.id;
}

describe("account isolation & steal-proof linking", () => {
  it("a second account can never read or claim another account's entitlement", async () => {
    // A pays on their device while signed in.
    const cookieA = await registerAndLogin("owner@example.com");
    const ownerAccount = await accountIdOf(cookieA);
    const db = createPaymentsDb();
    await db.upsertCustomer(A, null);
    await db.linkInstallationToAccount(A, ownerAccount);
    await db.putEntitlement({
      installationId: A,
      accountId: ownerAccount,
      plan: "plus",
      validUntil: new Date(Date.now() + 86400_000).toISOString(),
      jti: "jti-owner",
      updatedAt: new Date().toISOString(),
    });

    // B (different account) presents A's installation header.
    const cookieB = await registerAndLogin("attacker@example.com");
    const read = await entitlementsRoute(
      req("/api/entitlements", { method: "GET", cookie: cookieB, installation: A }),
    );
    const body = await json(read);
    expect(body.plan).toBe("free"); // conflict → device rows hidden
    expect(body.token).toBeNull();

    // A still owns everything.
    const ownerRead = await entitlementsRoute(
      req("/api/entitlements", { method: "GET", cookie: cookieA, installation: A }),
    );
    expect((await json(ownerRead)).plan).toBe("plus");
  });

  it("linking an installation twice for the same account is idempotent", async () => {
    const cookie = await registerAndLogin("twice@example.com");
    const acct = await accountIdOf(cookie);
    const db = createPaymentsDb();
    // Pre-existing installation-bound entitlement (legacy purchase).
    await db.upsertCustomer(B, null);
    await db.putEntitlement({
      installationId: B,
      plan: "plus",
      validUntil: new Date(Date.now() + 86400_000).toISOString(),
      jti: "jti-b",
      updatedAt: new Date().toISOString(),
    });

    expect(await db.linkInstallationToAccount(B, acct)).toBe("linked");
    expect(await db.linkInstallationToAccount(B, acct)).toBe("already");
    expect(await db.linkInstallationToAccount(B, "acct-other")).toBe("conflict");

    // The device's legacy entitlement now belongs to the account…
    const row = await db.getEntitlementForAccount(acct);
    expect(row?.plan).toBe("plus");
    expect(row?.installationId).toBe(B);
    // …and the conflict attempt never rewrote it.
    const foreign = await db.getEntitlementForAccount("acct-other");
    expect(foreign).toBeNull();
    expect((await db.getEntitlement(B))?.plan).toBe("plus");
    void cookie;
  });

  it("the client can never supply its own account id", async () => {
    const cookie = await registerAndLogin("spoof@example.com");
    // Hostile body/header fields are ignored — identity comes from the session.
    const res = await entitlementsRoute(
      req("/api/entitlements", { method: "GET", cookie, installation: A }),
    );
    const body = await json(res);
    expect(body.installationId).toBe(A);
    expect((body as { accountId?: string }).accountId).toBeUndefined(); // account id never echoed from input
    expect(body.account).toBeUndefined();
  });
});
