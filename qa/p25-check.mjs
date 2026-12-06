/**
 * P2.5 QA — email accounts & account-bound entitlements, end to end.
 *
 * 1. Sign up → dev-mode verification token → verify → sign in
 * 2. Purchase as a signed-in user (mock checkout)
 * 3. Second installation: fresh browser context + new device id → Plus restored
 * 4. Sign out from Settings → session dead, local portfolio data intact
 * 5. Legacy path: anonymous purchase → first sign-in migrates the device
 * 6. Password reset: forgot → token → new password → login works
 * 7. Console clean throughout (no error-level messages)
 *
 * Run: node qa/p25-check.mjs   (needs `next dev` on :3000)
 */
import { chromium } from "playwright";

const BASE = process.env.QA_BASE_URL ?? "http://localhost:3000";
const EMAIL = `p25.user.${Date.now()}@example.com`;
const EMAIL2 = `p25.reset.${Date.now()}@example.com`;
const PASSWORD = "correct-horse-9";
const NEW_PASSWORD = "brand-new-pass-1";

let passed = 0;
let failed = 0;
const consoleErrors = [];

function ok(name) {
  passed += 1;
  console.log(`  ✓ ${name}`);
}
function fail(name, detail) {
  failed += 1;
  console.log(`  ✗ ${name}${detail ? ` — ${detail}` : ""}`);
}
async function step(name, fn) {
  try {
    await fn();
    ok(name);
  } catch (err) {
    fail(name, err instanceof Error ? err.message.split("\n")[0] : String(err));
  }
}

function watchConsole(page, label) {
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(`[${label}] ${msg.text().slice(0, 160)}`);
  });
  page.on("pageerror", (err) => consoleErrors.push(`[${label}] pageerror: ${String(err).slice(0, 160)}`));
}

async function readDevToken(page) {
  await page.waitForSelector('[data-testid="dev-token"]', { timeout: 8000 });
  return (await page.locator('[data-testid="dev-token"]').textContent())?.trim();
}

async function signUp(page, email) {
  await page.goto(`${BASE}/sign-up`, { waitUntil: "networkidle" });
  await page.fill("#name", "P25 Tester");
  await page.fill("#email", email);
  await page.fill("#password", PASSWORD);
  await page.click('[data-testid="auth-submit"]');
  const token = await readDevToken(page);
  return token;
}

async function verifyEmail(page, token) {
  await page.waitForSelector('[data-testid="auth-token-input"]', { timeout: 8000 });
  await page.fill('[data-testid="auth-token-input"]', token);
  await page.click('[data-testid="auth-submit"]');
  await page.waitForFunction(
    () => document.body.innerText.includes("Email verified"),
    undefined,
    { timeout: 8000 },
  );
}

async function signIn(page, email, password) {
  // After verification the card lands on the sign-in step.
  if (!(await page.locator("#email").isVisible().catch(() => false))) {
    await page.goto(`${BASE}/sign-in`, { waitUntil: "networkidle" });
  }
  await page.fill("#email", email);
  await page.fill("#password", password);
  await page.click('[data-testid="auth-submit"]');
  await page.waitForURL(/\/dashboard/, { timeout: 12000 });
}

async function buyPlus(page) {
  await page.goto(`${BASE}/pricing`, { waitUntil: "networkidle" });
  await page.waitForSelector('[data-testid="upgrade-button"]', { timeout: 15000 });
  await page.click('[data-testid="upgrade-button"]');
  await page.waitForSelector('[data-testid="checkout-amount"]', { timeout: 8000 });
  await page.click('[data-testid="pay-success"]');
  await page.waitForSelector('[data-testid="state-success"]', { timeout: 8000 });
  await page.click('[data-testid="success-close"]');
}

async function entitlementsFor(context, installationId) {
  const res = await context.request.get(`${BASE}/api/entitlements`, {
    headers: { "x-investiq-installation": installationId },
  });
  return res.json();
}

async function main() {
  const browser = await chromium.launch();
  const context = await browser.newContext();
  const page = await context.newPage();
  watchConsole(page, "main");

  console.log("\nP2.5 QA — accounts & account-bound entitlements\n");

  let token;
  await step("sign up creates a real account + shows dev verification token", async () => {
    token = await signUp(page, EMAIL);
    if (!token?.startsWith("verify_")) throw new Error(`bad token: ${token}`);
    const notice = await page.locator("body").innerText();
    if (!notice.includes("No email was sent")) throw new Error("missing honest local-mode notice");
  });

  await step("verify with the token, then sign in", async () => {
    await verifyEmail(page, token);
    await signIn(page, EMAIL, PASSWORD);
    if (!page.url().includes("/dashboard")) throw new Error(`landed on ${page.url()}`);
  });

  await step("signed-in mock purchase completes", async () => {
    await buyPlus(page);
  });

  await step("second installation (fresh context, new device id) restores Plus from the account", async () => {
    const ctx2 = await browser.newContext();
    const page2 = await ctx2.newPage();
    watchConsole(page2, "device2");
    // Sign into the same account from a brand-new browser profile.
    await page2.goto(`${BASE}/sign-in`, { waitUntil: "networkidle" });
    await page2.fill("#email", EMAIL);
    await page2.fill("#password", PASSWORD);
    await page2.click('[data-testid="auth-submit"]');
    await page2.waitForURL(/\/dashboard/, { timeout: 12000 });
    // Fresh device id the account has never seen.
    const freshDevice = "cccccccc-9999-4999-8999-999999999999";
    const ent = await entitlementsFor(ctx2, freshDevice);
    if (ent.plan !== "plus") throw new Error(`expected plus, got ${ent.plan}`);
    if (!String(ent.token).startsWith("e2.")) throw new Error("expected v2 account-bound token");
    // An account that does NOT own the subscription gets nothing.
    const ctx3 = await browser.newContext();
    const page3 = await ctx3.newPage();
    await page3.goto(`${BASE}/sign-in`, { waitUntil: "networkidle" });
    await page3.fill("#email", `p25.outsider.${Date.now()}@example.com`);
    await page3.fill("#password", PASSWORD);
    // Outsider cannot sign in (never registered) — instead register them.
    await page3.goto(`${BASE}/sign-up`, { waitUntil: "networkidle" });
    const outsiderEmail = `p25.outsider.${Date.now()}@example.com`;
    await page3.fill("#name", "Outsider");
    await page3.fill("#email", outsiderEmail);
    await page3.fill("#password", PASSWORD);
    await page3.click('[data-testid="auth-submit"]');
    const outsiderToken = await readDevToken(page3);
    await verifyEmail(page3, outsiderToken);
    await signIn(page3, outsiderEmail, PASSWORD);
    const denied = await entitlementsFor(ctx3, freshDevice);
    if (denied.plan !== "free") throw new Error(`outsider saw plan=${denied.plan}`);
    if (denied.token) throw new Error("outsider received a token");
    await ctx2.close();
    await ctx3.close();
  });

  await step("sign out from Settings kills the session but keeps local data", async () => {
    await page.goto(`${BASE}/settings`, { waitUntil: "networkidle" });
    await page.click('[data-testid="sign-out"]');
    await page.waitForSelector('[data-testid="sign-in-link"]', { timeout: 8000 });
    // Session cookie is dead server-side…
    const session = await context.request.get(`${BASE}/api/auth/session`);
    const sessionBody = await session.json();
    if (sessionBody.account) throw new Error("session still alive after logout");
    // …and local portfolio data is fully intact (fresh profiles keep it in
    // IndexedDB; the legacy localStorage key only exists for migrated users
    // and is never deleted — P1 rule).
    await page.goto(`${BASE}/dashboard`, { waitUntil: "networkidle" });
    const text = await page.locator("body").innerText();
    if (!text.includes("43,589")) throw new Error("portfolio data missing after logout");
    // A device-scoped read now falls back to installation entitlement.
    const ent = await entitlementsFor(context, "dddddddd-1111-4111-8111-111111111111");
    if (ent.plan !== "free") throw new Error(`unknown device should be free, got ${ent.plan}`);
  });

  await step("legacy anonymous purchase → first sign-in migrates the device", async () => {
    const ctx = await browser.newContext();
    const pageL = await ctx.newPage();
    watchConsole(pageL, "legacy");
    // Capture this context's own installation id from the header the app sends.
    let device = null;
    pageL.on("request", (r) => {
      const h = r.headers()["x-investiq-installation"];
      if (h) device ??= h;
    });
    await buyPlus(pageL); // signed out — pure device purchase (P2/P3 behaviour)
    if (!device) throw new Error("could not capture installation id");
    const anon = await entitlementsFor(ctx, device);
    if (anon.plan !== "plus") throw new Error(`anonymous device expected plus, got ${anon.plan}`);
    if (!String(anon.token).startsWith("e1.")) throw new Error("anonymous read should stay v1");
    // First sign-in on that device claims the records…
    const email = `p25.legacy.${Date.now()}@example.com`;
    const t = await signUp(pageL, email);
    await verifyEmail(pageL, t);
    await signIn(pageL, email, PASSWORD);
    const migrated = await entitlementsFor(ctx, device);
    if (migrated.plan !== "plus") throw new Error("migration lost the entitlement");
    if (!String(migrated.token).startsWith("e2.")) throw new Error("expected v2 token after migration");
    await ctx.close();
  });

  await step("password reset: forgot → token → new password → login", async () => {
    const ctx = await browser.newContext();
    const pageR = await ctx.newPage();
    watchConsole(pageR, "reset");
    // Register + verify first.
    const t = await signUp(pageR, EMAIL2);
    await verifyEmail(pageR, t);
    // Forgot password.
    await pageR.goto(`${BASE}/sign-in`, { waitUntil: "networkidle" });
    await pageR.click('[data-testid="auth-forgot"]');
    await pageR.fill("#email", EMAIL2);
    await pageR.click('[data-testid="auth-submit"]');
    const resetToken = await readDevToken(pageR);
    if (!resetToken.startsWith("reset_")) throw new Error(`bad reset token: ${resetToken}`);
    await pageR.fill('[data-testid="auth-token-input"]', resetToken);
    await pageR.fill("#password", NEW_PASSWORD);
    await pageR.click('[data-testid="auth-submit"]');
    await pageR.waitForFunction(() => document.body.innerText.includes("Password updated"), undefined, {
      timeout: 8000,
    });
    await signIn(pageR, EMAIL2, NEW_PASSWORD);
    if (!pageR.url().includes("/dashboard")) throw new Error("login after reset failed");
    await ctx.close();
  });

  await step("no console errors across all flows", async () => {
    if (consoleErrors.length > 0) throw new Error(consoleErrors.slice(0, 3).join(" | "));
  });

  await browser.close();

  console.log(`\nResult: ${passed} passed, ${failed} failed\n`);
  process.exit(failed > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error("QA crashed:", err);
  process.exit(1);
});
