/* Duplicate-submission guard check (Task 7). Run: node qa/dup-check.mjs */
import { chromium } from "playwright";

const BASE = process.env.QA_BASE ?? "http://localhost:3000";

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on("console", (m) => {
  if (m.type() === "error") errors.push(m.text());
});

await page.goto(BASE + "/simulator", { waitUntil: "networkidle" });
// Deterministic seed state
await page.evaluate(() => localStorage.clear());
await page.goto(BASE + "/simulator", { waitUntil: "networkidle" });

const cashEl = page.locator("text=Available cash").locator("..").locator("span.font-mono").first();
const readCash = async () => {
  const t = await cashEl.textContent();
  return Number(t.replace(/[₹,]/g, ""));
};

const before = await readCash();
const buyBtn = page.locator('button[type="submit"]', { hasText: /Buy [A-Z]+/ });
// Two rapid clicks (double-fire)
await buyBtn.click();
await buyBtn.click({ force: true, timeout: 2000 }).catch(() => {});
await page.waitForTimeout(300);
const after = await readCash();
const spent = before - after;
const price = await page.locator("text=Market price").locator("..").locator("span.font-mono").textContent();
const priceNum = Number(price.replace(/[₹,]/g, ""));

console.log(`cash ${before} → ${after} (spent ${spent}, price ${priceNum})`);
const ok = Math.abs(spent - priceNum) < 1;
const confirmations = await page.locator('[role="status"]').count();
console.log(`confirmations shown: ${confirmations}`);

// Second guard: hammer submit 5×
const before2 = await readCash();
for (let i = 0; i < 5; i++) {
  await buyBtn.click({ force: true }).catch(() => {});
  await page.waitForTimeout(30);
}
await page.waitForTimeout(300);
const after2 = await readCash();
const spent2 = before2 - after2;
console.log(`5 rapid clicks → spent ${spent2} (single order would be ${priceNum})`);

const pass = ok && spent2 < priceNum * 1.5 && errors.length === 0;
console.log(`console errors: ${errors.length}`);
console.log(pass ? "DUP-GUARD OK 🎉" : "DUP-GUARD FAIL ❌");
await browser.close();
process.exit(pass ? 0 : 1);
