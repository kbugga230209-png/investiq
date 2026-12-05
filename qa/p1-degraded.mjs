/* P1 degraded-storage check: IndexedDB unavailable → warning banner shown,
 * financial mutations blocked, no console errors, nothing destroyed.
 * Run: node qa/p1-degraded.mjs */
import { chromium } from "playwright";

const BASE = process.env.QA_BASE ?? "http://localhost:3000";
let failures = 0;
const check = (cond, label) => {
  console.log(`${cond ? "✓" : "✗ FAIL"} ${label}`);
  if (!cond) failures++;
};

const browser = await chromium.launch();
const ctx = await browser.newContext();
const page = await ctx.newPage();
const errors = [];
page.on("console", (m) => {
  if (m.type() === "error") errors.push(m.text());
});

// Kill IndexedDB before any app code runs (simulates blocked/private storage).
await page.addInitScript(() => {
  Object.defineProperty(window, "indexedDB", {
    value: undefined,
    configurable: true,
    writable: true,
  });
});

await page.goto(BASE + "/simulator", { waitUntil: "networkidle" });

/* 1. Clear storage-degraded warning banner */
const banner = page.getByRole("alert");
const bannerVisible = await banner
  .filter({ hasText: "Storage unavailable" })
  .waitFor({ timeout: 8000 })
  .then(() => true)
  .catch(() => false);
check(bannerVisible, "storage-degraded banner is shown");

/* 2. Financial mutation is blocked with a clear message */
const buyBtn = page.locator('button[type="submit"]', { hasText: /Buy [A-Z]+/ });
await buyBtn.click();
const blockedMsg = await page
  .getByText(/Local storage is unavailable — trading is disabled/)
  .first()
  .waitFor({ timeout: 5000 })
  .then(() => true)
  .catch(() => false);
check(blockedMsg, "buy attempt blocked with explicit degraded message");

/* 3. Cash display untouched (seed shown read-only, no partial writes) */
const cashText = await page
  .locator("text=Available cash")
  .locator("..")
  .locator("span.font-mono")
  .first()
  .textContent();
check(
  cashText.replace(/[₹,]/g, "") === "43589",
  `display unchanged (cash=${cashText})`,
);

/* 4. The legacy mirror key was not created/modified by the degraded session */
const mirror = await page.evaluate(() => localStorage.getItem("investiq.portfolio.v1"));
check(mirror === null, "degraded session never writes the legacy mirror");

/* 5. Settings page also shows the banner (global surface) */
await page.goto(BASE + "/settings", { waitUntil: "networkidle" });
const banner2 = await page
  .getByRole("alert")
  .filter({ hasText: "Storage unavailable" })
  .first()
  .isVisible()
  .catch(() => false);
check(banner2, "banner visible on settings too");

check(errors.length === 0, `console errors: ${errors.length ? errors.join(" | ") : "0"}`);

await browser.close();
console.log(failures === 0 ? "\nDEGRADED CHECK OK 🎉" : `\nDEGRADED CHECK FAILED: ${failures}`);
process.exit(failures === 0 ? 0 : 1);
