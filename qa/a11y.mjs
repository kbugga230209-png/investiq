/**
 * InvestIQ accessibility scan — axe-core (WCAG 2.1 A/AA) across key routes.
 * Run: node qa/a11y.mjs  (requires dev server on :3000)
 */
import { chromium } from "playwright";
import { AxeBuilder } from "@axe-core/playwright";

const BASE = process.env.QA_BASE ?? "http://localhost:3000";
const routes = [
  "/",
  "/pricing",
  "/about",
  "/features",
  "/contact",
  "/privacy",
  "/terms",
  "/refund-policy",
  "/dashboard",
  "/academy",
  "/simulator",
  "/portfolio",
  "/journal",
  "/challenges",
  "/settings",
  "/subscription",
  "/sign-in",
  "/sign-up",
];

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
let totalViolations = 0;
const summary = [];

for (const path of routes) {
  const page = await context.newPage();
  try {
    await page.goto(BASE + path, { waitUntil: "networkidle", timeout: 20000 });
    await page.waitForTimeout(500);
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    const v = results.violations;
    if (v.length === 0) {
      summary.push(`✓ ${path}`);
    } else {
      totalViolations += v.length;
      summary.push(`✗ ${path} — ${v.length} rule(s)`);
      for (const rule of v) {
        summary.push(`    [${rule.impact}] ${rule.id}: ${rule.help}`);
        for (const node of rule.nodes.slice(0, 3)) {
          summary.push(`      → ${node.target.join(" ")}`);
        }
        if (rule.nodes.length > 3) summary.push(`      … +${rule.nodes.length - 3} more`);
      }
    }
  } catch (err) {
    totalViolations += 1;
    summary.push(`✗ ${path} — ERROR: ${err.message}`);
  }
  await page.close();
}

await browser.close();
console.log(summary.join("\n"));
console.log(`\n=== ${totalViolations === 0 ? "NO ACCESSIBILITY VIOLATIONS 🎉" : `${totalViolations} route(s) with violations`} ===`);
process.exit(totalViolations === 0 ? 0 : 1);
