/* P1 local-persistence check: migration, trade persistence across reload,
 * localStorage mirror, backup export/import/verify. Run: node qa/p1-check.mjs */
import { chromium } from "playwright";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const BASE = process.env.QA_BASE ?? "http://localhost:3000";
let failures = 0;
const check = (cond, label) => {
  console.log(`${cond ? "✓" : "✗ FAIL"} ${label}`);
  if (!cond) failures++;
};

const browser = await chromium.launch();
const ctx = await browser.newContext({ acceptDownloads: true });
const page = await ctx.newPage();
const errors = [];
page.on("console", (m) => {
  if (m.type() === "error") errors.push(m.text());
});

const readCash = async () => {
  const el = page
    .locator("text=Available cash")
    .locator("..")
    .locator("span.font-mono")
    .first();
  const t = await el.textContent();
  return Number(t.replace(/[₹,]/g, ""));
};
const waitForCash = async (target) => {
  await page.waitForFunction(
    (t) => {
      const el = document
        .querySelectorAll("span.font-mono");
      for (const s of el) {
        if ((s.textContent ?? "").includes("Available cash")) continue;
      }
      return document.body.innerText.includes(t);
    },
    target,
    { timeout: 8000 },
  ).catch(() => {});
};

/* --- A. Migration: legacy localStorage blob → IndexedDB, key preserved --- */
const legacy = JSON.stringify({
  cash: 7777,
  holdings: [],
  transactions: [
    {
      id: "tx-1700000000000",
      date: "1 Nov 2026",
      type: "deposit",
      description: "legacy deposit",
      amount: 7777,
    },
  ],
});
await ctx.addInitScript((blob) => {
  localStorage.setItem("investiq.portfolio.v1", blob);
}, legacy);

await page.goto(BASE + "/simulator", { waitUntil: "networkidle" });
await waitForCash("7,777");
const migratedCash = await readCash();
check(migratedCash === 7777, `migration applied (cash=${migratedCash}, want 7777)`);

const preserved = await page.evaluate(() =>
  localStorage.getItem("investiq.portfolio.v1"),
);
check(preserved === legacy, "original localStorage key preserved byte-for-byte");

/* --- B. Buy persists across a full reload (IndexedDB is primary) --- */
const buyBtn = page.locator('button[type="submit"]', { hasText: /Buy [A-Z]+/ });
await buyBtn.click();
await page.waitForTimeout(600);
const afterBuy = await readCash();
check(
  afterBuy === Math.round(7777 - 1482.35),
  `buy applied once (cash=${afterBuy}, want ${Math.round(7777 - 1482.35)})`,
);

const mirror = await page.evaluate(() =>
  localStorage.getItem("investiq.portfolio.v1"),
);
const mirrorParsed = mirror ? JSON.parse(mirror) : null;
check(
  mirrorParsed !== null &&
    Math.abs(mirrorParsed.cash - afterBuy) < 1 &&
    Array.isArray(mirrorParsed.transactions) &&
    mirrorParsed.transactions[0]?.id?.startsWith("tx-"),
  "localStorage mirror updated after commit (rollback backup)",
);

await page.reload({ waitUntil: "networkidle" });
await waitForCash("6,295");
const afterReload = await readCash();
check(
  Math.abs(afterReload - afterBuy) < 0.01,
  `state persists across reload (cash=${afterReload})`,
);

/* --- C. Portfolio history shows the persisted trade --- */
await page.goto(BASE + "/portfolio", { waitUntil: "networkidle" });
await page.getByRole("tab", { name: /transactions/i }).click().catch(() => {});
const historyHasTrade = await page
  .getByText("Bought 1 share(s) at ₹1482.35")
  .first()
  .waitFor({ timeout: 8000 }) // hydration swaps seed → IndexedDB rows
  .then(() => true)
  .catch(() => false);
check(historyHasTrade, "portfolio history lists the persisted order");

/* --- D. Settings: export → verify → import valid → import invalid --- */
await page.goto(BASE + "/settings", { waitUntil: "networkidle" });

const [download] = await Promise.all([
  page.waitForEvent("download", { timeout: 10000 }),
  page.getByRole("button", { name: "Export JSON" }).click(),
]);
const fname = download.suggestedFilename();
check(/^investiq-backup-\d{4}-\d{2}-\d{2}\.json$/.test(fname), `export download: ${fname}`);
const dlPath = join(mkdtempSync(join(tmpdir(), "p1-")), fname);
await download.saveAs(dlPath);

await page.getByRole("button", { name: "Verify" }).click();
await page.waitForTimeout(500);
const status1 = await page.locator('[role="status"]').textContent();
check(
  (status1 ?? "").includes("Verified"),
  `integrity verify: "${(status1 ?? "").trim().slice(0, 70)}"`,
);

// Valid restore (same file) → replaced with identical data
await page.locator('input[type="file"]').setInputFiles(dlPath);
const restoredVisible = await page
  .getByText(/Restored \d+ rows/)
  .waitFor({ timeout: 4000 })
  .then(() => true)
  .catch(() => false);
const status2 = restoredVisible
  ? await page.locator('[role="status"]').textContent()
  : "";
check(
  restoredVisible,
  `valid import accepted: "${(status2 ?? "").trim().slice(0, 70)}"`,
);
await page.waitForTimeout(1000); // let the post-restore reload start
// The restore triggers `location.reload()` — wait until the fresh document
// is fully idle before attaching the next file (otherwise the file lands on
// the unloading document and its toast never appears).
await page.waitForLoadState("networkidle", { timeout: 15000 }).catch(() => {});
await page.waitForTimeout(300);

// Invalid import → rejected, data untouched
await page.locator('input[type="file"]').setInputFiles({
  name: "broken.json",
  mimeType: "application/json",
  buffer: Buffer.from("{not a backup"),
});
await page.waitForTimeout(900);
const status3 = await page.locator('[role="status"]').textContent();
check(
  (status3 ?? "").includes("Could not read"),
  `invalid import rejected: "${(status3 ?? "").trim().slice(0, 70)}"`,
);

await page.goto(BASE + "/simulator", { waitUntil: "networkidle" });
await waitForCash("6,295");
const finalCash = await readCash();
check(finalCash === afterBuy, `data intact after import attempts (cash=${finalCash})`);

check(errors.length === 0, `console errors: ${errors.length ? errors.join(" | ") : "0"}`);

await browser.close();
console.log(failures === 0 ? "\nP1 CHECK OK 🎉" : `\nP1 CHECK FAILED: ${failures}`);
process.exit(failures === 0 ? 0 : 1);
