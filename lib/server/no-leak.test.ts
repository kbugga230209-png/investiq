/**
 * P3 · no secret leakage — client bundles and browser-facing responses.
 *
 * 1. STATIC: no file reachable from client code (app pages, components,
 *    top-level lib) may reference server secrets, server env vars, or import
 *    the `lib/server` module tree at all.
 * 2. DYNAMIC: every payment API response serialises without secret material
 *    (key secrets, service-role keys, dev-ephemeral secret prefixes).
 *
 * A post-build check (grep of .next/static) is run separately in QA — this
 * suite gates every commit before a build exists.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { POST as createOrderRoute } from "@/app/api/payments/order/route";
import { POST as verifyRoute } from "@/app/api/payments/verify/route";
import { POST as testCheckoutRoute } from "@/app/api/payments/test-checkout/route";
import { GET as entitlementsRoute } from "@/app/api/entitlements/route";
import { POST as webhookRoute } from "@/app/api/webhooks/razorpay/route";
import { resetPaymentsDbForTests } from "@/lib/server/db";
import { resetRateLimitsForTests } from "@/lib/server/rate-limit";

const ROOT = process.cwd();
const A = "aaaaaaaa-6666-4666-8666-666666666666";

/** Client-reachable source trees (server-only tree excluded by design). */
const CLIENT_ROOTS = ["app", "components", "lib"];

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (["node_modules", ".next", ".git", "qa", "docs", "tests"].includes(name)) continue;
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) walk(full, out);
    else if (/\.(ts|tsx|js|jsx|mjs)$/.test(name)) out.push(full);
  }
  return out;
}

function isServerTree(file: string): boolean {
  const rel = relative(ROOT, file).replaceAll("\\", "/");
  // `lib/server/*` and `app/api/*` are server-only by construction.
  return rel.startsWith("lib/server/") || rel.startsWith("app/api/");
}

const SECRET_PATTERNS: Array<{ re: RegExp; label: string }> = [
  { re: /process\.env\.RAZORPAY_KEY_SECRET/, label: "RAZORPAY_KEY_SECRET env read" },
  { re: /process\.env\.RAZORPAY_WEBHOOK_SECRET/, label: "webhook secret env read" },
  { re: /process\.env\.ENTITLEMENT_HMAC_SECRET/, label: "entitlement secret env read" },
  { re: /process\.env\.SUPABASE_SERVICE_ROLE_KEY/, label: "service-role key env read" },
  { re: /from\s+["']@\/lib\/server/, label: "import of server tree" },
  { re: /require\(["']@\/lib\/server/, label: "require of server tree" },
  { re: /razorpayKeySecret|entitlementSecret|supabaseServiceEnv|resolveSecret/, label: "server secret helper" },
];

describe("no secrets in client-reachable code", () => {
  it("app/, components/ and top-level lib/ never touch server secrets or the server tree", () => {
    const offenders: string[] = [];
    for (const root of CLIENT_ROOTS) {
      for (const file of walk(join(ROOT, root))) {
        if (isServerTree(file)) continue; // lib/server/* is the server tree
        const src = readFileSync(file, "utf8");
        for (const { re, label } of SECRET_PATTERNS) {
          if (re.test(src)) offenders.push(`${relative(ROOT, file)} → ${label}`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  it("lib/server modules are only imported from API routes or server code", () => {
    const offenders: string[] = [];
    for (const file of walk(join(ROOT, "app"))) {
      if (file.includes("/api/")) continue; // API routes are server-side by definition
      const src = readFileSync(file, "utf8");
      if (/@\/lib\/server/.test(src)) offenders.push(relative(ROOT, file));
    }
    expect(offenders).toEqual([]);
  });

  it("lib/server/config documents that it is never imported client-side", () => {
    const src = readFileSync(join(ROOT, "lib/server/config.ts"), "utf8");
    expect(src).toContain("NEVER imported from client components");
  });
});

function req(url: string, opts: { method?: string; installation?: string | null; body?: unknown; headers?: Record<string, string> } = {}): Request {
  const headers: Record<string, string> = { "content-type": "application/json", ...(opts.headers ?? {}) };
  if (opts.installation) headers["x-investiq-installation"] = opts.installation;
  return new Request(`http://localhost${url}`, {
    method: opts.method ?? "POST",
    headers,
    body: opts.method === "GET" ? undefined : JSON.stringify(opts.body ?? {}),
  });
}

beforeEach(() => {
  resetPaymentsDbForTests();
  resetRateLimitsForTests();
});

describe("no secrets in API responses", () => {
  it("every payment endpoint's serialised response is free of secret material", async () => {
    const captured: string[] = [];

    const orderRes = await createOrderRoute(
      req("/api/payments/order", { installation: A, body: { plan: "plus", cycle: "monthly" } }),
    );
    captured.push(JSON.stringify(await orderRes.json()));
    const orderId = (captured.length && (JSON.parse(captured[0]) as { orderId?: string }).orderId) ?? "";

    const coRes = await testCheckoutRoute(
      req("/api/payments/test-checkout", { installation: A, body: { orderId, outcome: "success" } }),
    );
    const co = (await coRes.json()) as { paymentId?: string; signature?: string };
    captured.push(JSON.stringify(co));

    const verifyRes = await verifyRoute(
      req("/api/payments/verify", {
        installation: A,
        body: { orderId, paymentId: co.paymentId, signature: co.signature },
      }),
    );
    captured.push(JSON.stringify(await verifyRes.json()));

    const entRes = await entitlementsRoute(req("/api/entitlements", { method: "GET", installation: A }));
    captured.push(JSON.stringify(await entRes.json()));

    const whRaw = JSON.stringify({ id: "evt_leak", event: "payment.captured", payload: {} });
    const whRes = await webhookRoute(
      req("/api/webhooks/razorpay", {
        installation: null,
        body: JSON.parse(whRaw),
        headers: { "content-type": "application/json" },
      }),
    );
    captured.push(JSON.stringify(await whRes.json()));

    const forbidden = [
      /dev-only-/, // ephemeral secret format from config.resolveSecret
      /service_role/i,
      /SERVICE_ROLE/,
      /KEY_SECRET/,
      /WEBHOOK_SECRET/,
      /HMAC_SECRET/,
      /rzp_live_/,
      /supabase\.co/,
      /postgresql:\/\//,
    ];
    for (const body of captured) {
      for (const re of forbidden) {
        expect(re.test(body), `response matched ${re} → ${body.slice(0, 200)}`).toBe(false);
      }
    }
  });

  it("responses only ever carry the public key id, never the secret half", async () => {
    const res = await createOrderRoute(
      req("/api/payments/order", { installation: A, body: { plan: "plus", cycle: "monthly" } }),
    );
    const body = (await res.json()) as Record<string, unknown>;
    expect(body.keyId).toBeDefined(); // public identifier (rzp_test_dev_only / rzp_…)
    expect(String(body.keyId)).not.toMatch(/secret/i);
    expect(JSON.stringify(body)).not.toContain(String(body.keyId).replace("rzp_", "SECRET_rzp_"));
  });
});
