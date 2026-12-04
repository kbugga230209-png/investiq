/* Visual + console QA sweep for InvestIQ. Run: node qa/screenshot.mjs */
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";

const BASE = process.env.QA_BASE ?? "http://localhost:3000";
const OUT = "qa/shots";
mkdirSync(OUT, { recursive: true });

const pages = [
  { path: "/", name: "home" },
  { path: "/pricing", name: "pricing" },
  { path: "/about", name: "about" },
  { path: "/features", name: "features" },
  { path: "/contact", name: "contact" },
  { path: "/privacy", name: "privacy" },
  { path: "/terms", name: "terms" },
  { path: "/refund-policy", name: "refund" },
  { path: "/dashboard", name: "dashboard" },
  { path: "/academy", name: "academy" },
  { path: "/simulator", name: "simulator" },
  { path: "/portfolio", name: "portfolio" },
  { path: "/journal", name: "journal" },
  { path: "/challenges", name: "challenges" },
  { path: "/settings", name: "settings" },
  { path: "/subscription", name: "subscription" },
  { path: "/sign-in", name: "sign-in" },
  { path: "/sign-up", name: "sign-up" },
];

const viewports = [
  { name: "desktop", width: 1440, height: 900 },
  { name: "mobile", width: 390, height: 844 },
];

const browser = await chromium.launch();
const consoleIssues = [];

for (const vp of viewports) {
  const ctx = await browser.newContext({
    viewport: { width: vp.width, height: vp.height },
    deviceScaleFactor: 1,
  });

  for (const p of pages) {
    const page = await ctx.newPage();
    const issues = [];
    page.on("console", (msg) => {
      if (msg.type() === "error" || msg.type() === "warning") {
        const text = msg.text();
        // Ignore favicon / network noise from dev overlay
        if (!text.includes("favicon")) issues.push(`[${msg.type()}] ${text}`);
      }
    });
    page.on("pageerror", (err) => issues.push(`[pageerror] ${err.message}`));

    try {
      await page.goto(BASE + p.path, { waitUntil: "networkidle", timeout: 30000 });
      // Let entrance animations settle
      await page.waitForTimeout(800);
      // Scroll through the page so whileInView reveals trigger, then return top.
      // NOTE: disable CSS smooth-scroll first or scrollTo() animates too slowly.
      await page.evaluate(async () => {
        const prev = document.documentElement.style.scrollBehavior;
        document.documentElement.style.scrollBehavior = "auto";
        const step = window.innerHeight * 0.6;
        const end = document.body.scrollHeight;
        for (let y = 0; y <= end; y += step) {
          window.scrollTo({ top: y, behavior: "instant" });
          await new Promise((r) => setTimeout(r, 160));
        }
        // Settle at each section to be safe
        window.scrollTo({ top: document.body.scrollHeight, behavior: "instant" });
        await new Promise((r) => setTimeout(r, 500));
        window.scrollTo({ top: 0, behavior: "instant" });
        document.documentElement.style.scrollBehavior = prev;
        await new Promise((r) => setTimeout(r, 500));
      });
      await page.waitForTimeout(700);
      await page.screenshot({
        path: `${OUT}/${p.name}-${vp.name}.png`,
        fullPage: vp.name === "desktop",
      });
      console.log(`✓ ${p.name} (${vp.name})`);
    } catch (err) {
      issues.push(`[goto] ${err.message}`);
      console.log(`✗ ${p.name} (${vp.name}) — ${err.message}`);
    }

    if (issues.length) {
      consoleIssues.push({ page: p.path, viewport: vp.name, issues });
    }
    await page.close();
  }
  await ctx.close();
}

// Interaction smoke: mobile menu open, quiz answer, order ticket
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  const issues = [];
  page.on("pageerror", (err) => issues.push(`[pageerror] ${err.message}`));

  await page.goto(BASE + "/", { waitUntil: "networkidle" });
  await page.click('button[aria-label="Open menu"]');
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${OUT}/home-mobile-menu.png` });
  console.log("✓ mobile menu open");

  // Quiz interaction on landing page
  await page.goto(BASE + "/#academy", { waitUntil: "networkidle" });
  await page.waitForTimeout(800);
  const optionBtns = page.locator('button:has-text("Spreading investments")');
  if (await optionBtns.count()) {
    await optionBtns.first().click();
    await page.waitForTimeout(600);
    await page.screenshot({
      path: `${OUT}/academy-quiz-answered.png`,
      fullPage: false,
    });
    console.log("✓ quiz answered");
  }

  // Order ticket on simulator (desktop viewport for layout)
  await ctx.close();
  const dctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const dpage = await dctx.newPage();
  dpage.on("pageerror", (err) => issues.push(`[pageerror] ${err.message}`));
  await dpage.goto(BASE + "/simulator", { waitUntil: "networkidle" });
  await dpage.waitForTimeout(1500);
  const buyBtn = dpage.locator('button[type="submit"]');
  if (await buyBtn.count()) {
    await buyBtn.first().click();
    await dpage.waitForTimeout(700);
    await dpage.screenshot({ path: `${OUT}/simulator-order-filled.png` });
    console.log("✓ order submitted");
  }
  if (issues.length) {
    consoleIssues.push({ page: "(interactions)", viewport: "mixed", issues });
  }
  await dctx.close();
}

await browser.close();

console.log("\n=== CONSOLE ISSUES ===");
if (consoleIssues.length === 0) {
  console.log("None 🎉");
} else {
  for (const c of consoleIssues) {
    console.log(`${c.page} @ ${c.viewport}:`);
    for (const i of c.issues.slice(0, 5)) console.log(`  ${i}`);
  }
}
