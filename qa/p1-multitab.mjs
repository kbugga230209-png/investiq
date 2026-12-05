/* P1 multi-tab check: cross-tab state sync + concurrent purchases cannot
 * overspend. Run: node qa/p1-multitab.mjs */
import { chromium } from "playwright";

const BASE = process.env.QA_BASE ?? "http://localhost:3000";
let failures = 0;
const check = (cond, label) => {
  console.log(`${cond ? "✓" : "✗ FAIL"} ${label}`);
  if (!cond) failures++;
};

const browser = await chromium.launch();
const ctx = await browser.newContext();
const p1 = await ctx.newPage();
const p2 = await ctx.newPage();
const errors = [];
for (const p of [p1, p2]) {
  p.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
}

const readCash = async (page) => {
  const el = page
    .locator("text=Available cash")
    .locator("..")
    .locator("span.font-mono")
    .first();
  const t = await el.textContent();
  return Number(t.replace(/[₹,]/g, ""));
};
const buyBtn = (page) => page.locator('button[type="submit"]', { hasText: /Buy [A-Z]+/ });

/* Both tabs open and hydrated on the seed state */
await Promise.all([
  p1.goto(BASE + "/simulator", { waitUntil: "networkidle" }),
  p2.goto(BASE + "/simulator", { waitUntil: "networkidle" }),
]);
await Promise.all([
  p1.waitForFunction(() => document.body.innerText.includes("43,589"), null, { timeout: 10000 }),
  p2.waitForFunction(() => document.body.innerText.includes("43,589"), null, { timeout: 10000 }),
]);
check((await readCash(p1)) === 43589 && (await readCash(p2)) === 43589, "both tabs hydrated at ₹43,589");

/* 1. Tab 1 buys 1 RELIANCE (₹1,482.35) → tab 2 must converge WITHOUT reload */
await buyBtn(p1).click();
await p1.waitForFunction(() => document.body.innerText.includes("42,107"), null, { timeout: 10000 });
const t1After = await readCash(p1);
check(t1After === Math.round(43589 - 1482.35), `tab1 buy applied (cash=${t1After})`);

const tab2Synced = await p2
  .waitForFunction(() => document.body.innerText.includes("42,107"), null, { timeout: 8000 })
  .then(() => true)
  .catch(() => false);
const t2After = await readCash(p2);
check(tab2Synced && t2After === t1After, `tab2 reconciled via broadcast without reload (cash=${t2After})`);

/* 2. Race: BOTH tabs simultaneously buy qty 28 RELIANCE (₹41,506.80) — only
 *    one fits in ₹42,107; the loser must be rejected, never overspend. */
await p1.waitForTimeout(1000); // let broadcast re-renders settle
await p1.locator("#order-qty").fill("28");
await p2.locator("#order-qty").fill("28");
await buyBtn(p1).waitFor({ state: "visible" });
await buyBtn(p2).waitFor({ state: "visible" });
await Promise.all([
  buyBtn(p1).click({ force: true }),
  buyBtn(p2).click({ force: true }),
]);

// Wait for both tabs to settle on the same final balance.
let c1 = -1;
let c2 = -1;
for (let i = 0; i < 40; i++) {
  await new Promise((r) => setTimeout(r, 250));
  c1 = await readCash(p1);
  c2 = await readCash(p2);
  if (c1 === c2 && c1 === Math.round(42106.65 - 1482.35 * 28)) break;
}
// 43,589 − 1,482.35 (first buy) − 28 × 1,482.35 (winner) = 600.85 → displays 601
const expected = Math.round(43589 - 1482.35 - 1482.35 * 28);
check(c1 >= 0 && c2 >= 0, `no overspend (tab1=${c1}, tab2=${c2})`);
check(c1 === expected && c2 === expected, `exactly one purchase applied (both=${c1}, want ${expected})`);
check(c1 === c2, "both tabs converged to the same balance");

/* 3. Verify in the ledger: exactly one of the two race orders exists */
const ordersSeen = await p1.evaluate(async () => {
  // Read the mirror (rewritten after the winning commit) for a quick tally.
  const raw = localStorage.getItem("investiq.portfolio.v1");
  if (!raw) return { buys: 0 };
  const parsed = JSON.parse(raw);
  return {
    buys: parsed.transactions.filter(
      (t) => t.type === "buy" && t.qty === 28,
    ).length,
  };
});
check(ordersSeen.buys === 1, `exactly one qty-28 buy in the ledger (found ${ordersSeen.buys})`);

check(errors.length === 0, `console errors: ${errors.length ? errors.join(" | ") : "0"}`);

await browser.close();
console.log(failures === 0 ? "\nMULTITAB CHECK OK 🎉" : `\nMULTITAB CHECK FAILED: ${failures}`);
process.exit(failures === 0 ? 0 : 1);
