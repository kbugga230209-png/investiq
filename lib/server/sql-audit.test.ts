/**
 * SQL security audit (P2 review: SECURITY DEFINER hardening check).
 *
 * Statically verifies supabase/migrations/0002_payments.sql:
 *  - validate_entitlement is SECURITY DEFINER with a PINNED safe search_path;
 *  - execution grants are restricted (service_role/postgres only; revoked
 *    from public/anon/authenticated; nothing granted to those roles);
 *  - all tables have row-level security enabled with ZERO client policies;
 *  - no portfolio/wallet/transaction/journal/academy tables exist;
 *  - webhook claim columns (status/claimed_at) exist for crash recovery.
 *
 * NOTE: `supabase db push` does NOT run for a project we do not have — this
 * file is the gate; the hardened SQL has not yet been applied anywhere.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const SQL_PATH = resolve(process.cwd(), "supabase/migrations/0002_payments.sql");
const sql = readFileSync(SQL_PATH, "utf8");

describe("0002_payments.sql security audit", () => {
  it("file exists and contains the entitlement function", () => {
    // DDL runs with the default search_path (public) — unqualified names are
    // fine at creation time; only the DEFINER BODY must be qualified.
    expect(sql).toContain("create or replace function validate_entitlement");
  });

  it("SECURITY DEFINER with pinned safe search_path (public path can never be hijacked)", () => {
    expect(sql).toMatch(/security\s+definer/i);
    expect(sql).toMatch(/set\s+search_path\s*=\s*''/);
  });

  it("function references only schema-qualified public.entitlements (works under search_path='')", () => {
    const start = sql.indexOf("create or replace function validate_entitlement");
    const end = sql.indexOf("$$ language", start);
    expect(start).toBeGreaterThan(-1);
    expect(end).toBeGreaterThan(start);
    const statement = sql.slice(start, end);
    expect(statement).toContain("from public.entitlements");
  });

  it("execution granted only to service roles", () => {
    expect(sql).toMatch(
      /grant\s+execute\s+on\s+function\s+(public\.)?validate_entitlement\(uuid,\s*text\)\s+to\s+service_role,\s*postgres/,
    );
    // Explicitly revoked from the client-facing roles:
    expect(sql).toMatch(
      /revoke\s+execute\s+on\s+function\s+(public\.)?validate_entitlement\(uuid,\s*text\)\s+from\s+public,\s+anon,\s+authenticated/,
    );
  });

  it("no grants to anon / authenticated / public anywhere", () => {
    expect(sql).not.toMatch(/grant\s+[^;]*\bto\s+(anon|authenticated|public)\b/i);
  });

  it("every table has row-level security enabled (5 tables)", () => {
    const enabled = sql.match(/enable row level security/g) ?? [];
    expect(enabled.length).toBe(5);
    for (const table of ["payment_customers", "payment_orders", "subscriptions", "entitlements", "webhook_events"]) {
      expect(sql).toContain(`create table if not exists ${table}`);
      expect(sql).toMatch(new RegExp(`alter table ${table}\\s+enable row level security`));
    }
  });

  it("zero row-level policies — client roles can never read payment data", () => {
    expect(sql).not.toMatch(/create\s+policy/i);
  });

  it("webhook claim state columns exist (crash-recovery lease machine)", () => {
    expect(sql).toMatch(/status\s+text\s+not\s+null\s+default\s+'processing'/);
    expect(sql).toMatch(/check\s*\(status\s+in\s*\('processing',\s*'processed',\s*'failed'\)\)/);
    expect(sql).toContain("claimed_at      timestamptz not null default now()");
    // Additive guards for partially-applied earlier versions + backfill:
    expect(sql).toContain("add column if not exists status");
    expect(sql).toContain("add column if not exists claimed_at");
    expect(sql).toMatch(/set status = case when processed_at is not null/);
  });

  it("contains no portfolio / wallet / transaction / journal / academy tables", () => {
    expect(sql).not.toMatch(
      /create table if not exists public\.\w*(portfolio|wallet|transaction|journal|academy|holding|ledger)\w*/i,
    );
  });
});
