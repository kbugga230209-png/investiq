/* P3 checkout QA: success / fail / cancel / restore walkthrough with
 * screenshots. Run: node qa/p3-checkout.mjs  (dev server on :3000) */
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";

const BASE = process.env.QA_BASE ?? "http://localhost:3000";
const OUT = "qa/shots";
mkdirSync(OUT, { recursive: true });

let failures = 0;
const check = (cond, label) => {
  console.log(`${cond ? "✓" : "✗ FAIL"} ${label}`);
  if (!cond) failures++;
};

const browser = await chromium.launch();

async function freshPage() {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  page.on("pageerror", (e) => errors.push(e.message));
  return { ctx, page, errors };
}

/* ---------- 1. Successful payment + restore across reload ---------- */
{
  const { ctx, page, errors } = await freshPage();

  await page.goto(`${BASE}/pricing`, { waitUntil: "networkidle" });
  await page.getByTestId("upgrade-button").waitFor({ timeout: 15000 });
  check(await page.getByTestId("upgrade-button").isVisible(), "pricing shows live Upgrade button");

  await page.getByTestId("upgrade-button").click();
  await page.getByTestId("test-mode-banner").waitFor({ timeout: 15000 });
  check(await page.getByTestId("test-mode-banner").isVisible(), "test-mode banner visible in checkout");
  await page.getByTestId("pay-success").waitFor();
  await page.screenshot({ path: `${OUT}/p3-checkout-open.png` });

  await page.getByTestId("pay-success").click();
  await page.getByTestId("state-success").waitFor({ timeout: 15000 });
  check(await page.getByTestId("state-success").isVisible(), "success state after verified payment");
  await page.screenshot({ path: `${OUT}/p3-payment-success.png` });

  await page.getByTestId("success-close").click();
  await page.getByTestId("plus-active-chip").waitFor({ timeout: 10000 });
  check(await page.getByTestId("plus-active-chip").isVisible(), "pricing shows Plus-active chip after payment");
  await page.screenshot({ path: `${OUT}/p3-pricing-plus-active.png` });

  // Reload → entitlement restored from the server.
  await page.reload({ waitUntil: "networkidle" });
  await page.getByTestId("plus-active-chip").waitFor({ timeout: 15000 });
  check(await page.getByTestId("plus-active-chip").isVisible(), "Plus restored after full page reload");
  await page.screenshot({ path: `${OUT}/p3-restored-after-reload.png` });

  // Subscription page shows the restored banner + active plan.
  await page.goto(`${BASE}/subscription`, { waitUntil: "networkidle" });
  await page.getByTestId("status-restored").waitFor({ timeout: 15000 });
  check(await page.getByTestId("status-restored").isVisible(), "subscription page shows restored banner");
  await page.screenshot({ path: `${OUT}/p3-subscription-restored.png`, fullPage: true });

  check(errors.length === 0, `no console errors (success flow) ${errors.slice(0, 3).join(" | ")}`);
  await ctx.close();
}

/* ---------- 2. Failed payment ---------- */
{
  const { ctx, page, errors } = await freshPage();
  await page.goto(`${BASE}/subscription`, { waitUntil: "networkidle" });
  await page.getByTestId("upgrade-button").waitFor({ timeout: 15000 });
  await page.getByTestId("upgrade-button").click();
  await page.getByTestId("pay-fail").waitFor({ timeout: 15000 });
  await page.getByTestId("pay-fail").click();
  await page.getByTestId("state-failed").waitFor({ timeout: 15000 });
  check(await page.getByTestId("state-failed").isVisible(), "failed payment state shown");
  await page.screenshot({ path: `${OUT}/p3-payment-failed.png` });

  // Retry returns to checkout, then cancel.
  await page.getByTestId("retry-payment").click();
  await page.getByTestId("pay-cancel").waitFor({ timeout: 15000 });
  await page.getByTestId("pay-cancel").click();
  await page.getByTestId("state-cancelled").waitFor({ timeout: 15000 });
  check(await page.getByTestId("state-cancelled").isVisible(), "cancelled state shown after retry");
  await page.screenshot({ path: `${OUT}/p3-payment-cancelled.png` });

  // Still on Free — no entitlement was granted.
  await page.getByTestId("state-cancelled").getByText("Close").click();
  await page.getByText("Free plan", { exact: true }).first().waitFor({ timeout: 10000 });
  check(await page.getByText("Free plan", { exact: true }).first().isVisible(), "still on Free after failed+cancelled attempts");

  check(errors.length === 0, `no console errors (fail flow) ${errors.slice(0, 3).join(" | ")}`);
  await ctx.close();
}

/* ---------- 3. Cycle toggle prices ---------- */
{
  const { ctx, page } = await freshPage();
  await page.goto(`${BASE}/pricing`, { waitUntil: "networkidle" });
  await page.getByTestId("upgrade-button").waitFor({ timeout: 15000 });
  await page.getByTestId("cycle-annual").click();
  await page.getByTestId("upgrade-button").click();
  await page.getByTestId("checkout-amount").waitFor({ timeout: 15000 });
  const amount = await page.getByTestId("checkout-amount").textContent();
  check(amount.includes("499"), `annual checkout shows ₹499 server amount (got "${amount}")`);
  await page.screenshot({ path: `${OUT}/p3-checkout-annual.png` });
  await ctx.close();
}

await browser.close();
console.log(failures === 0 ? "\nP3 QA: ALL PASS" : `\nP3 QA: ${failures} FAILURE(S)`);
process.exit(failures === 0 ? 0 : 1);
