# Migration Execution Runbook — 0002 → 0003 (pre-approval)

**Status: PREPARED, NOT EXECUTED.** Nothing in this runbook has been run
against the project; execution waits for explicit user approval.
Target project: `investiq` (ref `kyfopqdmkaykeizshbnp`, ap-southeast-1).

File fingerprints of the exact reviewed contents:

| File | Lines | SHA-256 (first 16) |
|---|---|---|
| `supabase/migrations/0002_payments.sql` | 197 | `1a87944180fc6de4` |
| `supabase/migrations/0003_accounts.sql` | 57 | `72317ea1992b808c` |

Verify after copying: `sha256sum supabase/migrations/000*.sql` (values are
file hashes, not credentials).

---

## 1. Pre-migration verification checklist

### A. Files & order

- [x] `supabase/migrations/` contains **only** `0002_payments.sql` and
      `0003_accounts.sql` (git-tracked; checksums above match reviewed contents).
- [x] **`0001_init.sql` excluded** — lives at
      `supabase/archive/0001_init.SUPERSEDED.sql` (outside `migrations/`,
      header marks it DO-NOT-APPLY). The draft
      `supabase/proposed/0001_payments.sql` is also outside `migrations/`.
      Neither may ever be pasted into the SQL Editor.
- [x] **Dependency order: 0002 first, then 0003.** 0003 alters the five
      tables created by 0002 and adds FKs to `auth.users`; running 0003
      first fails loudly (missing tables) with no partial damage.

### B. Project compatibility (read-only checks run 2026-12-06)

- [x] Migration history empty (`list_migrations` → `[]`) — nothing applied yet.
- [x] PostgreSQL **17.12** — `gen_random_uuid()` is built-in (PG13+); no
      `pgcrypto` extension dependency.
- [x] `auth.users` exists (target of 0003’s FKs).
- [x] All five target tables absent; all three enums
      (`plan_tier`, `subscription_status`, `payment_status`) absent —
      zero name conflicts on a fresh project.
- [x] Roles `anon`, `authenticated`, `service_role`, `postgres` all exist
      (the revoke/grant targets in 0002).
- [x] Zero policies currently exist in `public` (starting state is clean
      deny-all, as designed).
- [x] Project status `ACTIVE_HEALTHY`.

### C. SQL review gates (re-verified against exact current contents)

- [x] **No destructive SQL**: no `DROP TABLE/COLUMN`, no `DELETE`,
      `TRUNCATE`, or destructive `ALTER`. Only `IF NOT EXISTS` creates,
      `DO`-block enum creation, trigger drop-and-recreate, additive
      `add column if not exists`, and one idempotent `UPDATE … WHERE
      status IS NULL` backfill (fills a NOT NULL-required column on a
      fresh table = zero rows touched).
- [x] **Grants correct**: explicit `REVOKE ALL … FROM anon, authenticated`
      on all five tables (defense-in-depth on top of RLS);
      `validate_entitlement` execute revoked from
      `public, anon, authenticated`, granted only to
      `service_role, postgres`.
- [x] **RLS**: `ENABLE ROW LEVEL SECURITY` on all five tables, **zero**
      client policies → deny-by-default; service role bypasses by design.
- [x] **SECURITY DEFINER safe**: `set search_path = ''` fully pinned, body
      uses only `public.`-qualified references, execute locked down as
      above. `set_updated_at()` is a plain trigger function (default
      grants, no exposure).
- [x] **Indexes**: PKs + three `razorpay_*` uniques (0002); four
      `account_id` lookup indexes (0003). Known non-blocking gap:
      `payment_orders.installation_id` / `subscriptions.installation_id`
      FK columns are unindexed — fine at current scale; `0004` candidate
      (see `P2.6-MIGRATION-REVIEW.md` §4).
- [x] **Account-linking compatibility**: 0003’s nullable `account_id`
      columns match the app’s NULL-only, steal-proof linking writes;
      `ON DELETE SET NULL` preserves payment history; legacy
      installation-bound rows remain valid (`installation_id` PKs untouched).

### D. Execution hygiene

- [ ] You are signed into the Supabase Dashboard as a project member with
      SQL Editor access (runs as `postgres`).
- [ ] One file per query window (enforces order and clear error attribution).
- [ ] Stop-on-error rule agreed: any error → halt, report the error text
      (SQL contains **no credentials**, so error text is safe to share).
- [ ] SQL Editor query history will contain the script — safe, because the
      files contain no secrets.

---

## 2. Exact SQL Editor execution instructions

> **DO NOT run anything until you approve this runbook.** When approved:

1. Supabase Dashboard → project **investiq** → **SQL Editor** → **New query**.
2. In the repo, open `supabase/migrations/0002_payments.sql` and copy the
   **entire file** (all 197 lines, including the header comment).
3. Paste it alone into the query window — **never combine files**.
4. Optional integrity check:
   `sha256sum supabase/migrations/0002_payments.sql` → must start
   `1a87944180fc6de4`.
5. Click **Run** (or ⌘/Ctrl+Enter). Expected: `Success. No rows returned`
   / `CREATE TABLE` / `DO` notices — **no errors**.
6. ⚠️ **If any error appears: STOP.** Do not retry blind edits — paste the
   error back for review.
7. Run the **0002 verification block** (§3) → all six rows must be `ok`.
8. Open a **New query** tab. Copy the **entire** `0003_accounts.sql`
   (57 lines). Optional hash check → `72317ea1992b808c`.
9. Paste alone → **Run**. Expected: `Success` (four `ALTER TABLE`, four
   `CREATE INDEX`).
10. ⚠️ Any error → STOP and report.
11. Run the **0003 verification block** (§4) → all rows must be `ok`.
12. **Never** paste anything from `supabase/archive/` or
    `supabase/proposed/`.
13. Report back: “migrations applied” + the two verification outputs.
    Only then does the env-gated integration suite
    (`INTEGRATION-TEST-PLAN.md` §0) become runnable — still on approval.

**Rollback posture:** both files are additive and idempotent; re-running is
a no-op. There is nothing to roll back on a fresh project (no pre-existing
data is modified).

---

## 3. Verification block — after 0002

```sql
select 'tables' as chk,
       (select count(*) = 5 from information_schema.tables
         where table_schema = 'public'
           and table_name in ('payment_customers','payment_orders',
                              'subscriptions','entitlements','webhook_events')) as ok
union all
select 'enums',
       (select count(*) = 3 from pg_type t join pg_namespace n on n.oid = t.typnamespace
         where n.nspname = 'public'
           and t.typname in ('plan_tier','subscription_status','payment_status'))
union all
select 'rls_enabled',
       (select count(*) = 5 from pg_tables
         where schemaname = 'public'
           and tablename in ('payment_customers','payment_orders','subscriptions',
                             'entitlements','webhook_events')
           and rowsecurity = true)
union all
select 'no_client_policies',
       (select count(*) = 0 from pg_policies where schemaname = 'public')
union all
select 'definer_grants',
       (select has_function_privilege('anon', 'public.validate_entitlement(uuid,text)', 'execute') = false
           and has_function_privilege('service_role', 'public.validate_entitlement(uuid,text)', 'execute') = true)
union all
select 'triggers',
       (select count(*) = 4 from information_schema.triggers
         where trigger_name like 't_%_updated' and event_object_schema = 'public');
```

All six rows → `ok = true`.

## 4. Verification block — after 0003

```sql
select 'account_columns' as chk,
       (select count(*) = 4 from information_schema.columns
         where table_schema = 'public' and column_name = 'account_id'
           and table_name in ('payment_customers','payment_orders',
                              'subscriptions','entitlements')) as ok
union all
select 'account_indexes',
       (select count(*) = 4 from pg_indexes
         where schemaname = 'public' and indexname like 'idx_%_account')
union all
select 'fk_to_auth_users',
       (select count(*) >= 4 from information_schema.table_constraints
         where constraint_type = 'FOREIGN KEY'
           and constraint_schema = 'public'
           and constraint_name like '%account_id%')
union all
select 'rls_still_on',
       (select count(*) = 5 from pg_tables
         where schemaname = 'public'
           and tablename in ('payment_customers','payment_orders','subscriptions',
                             'entitlements','webhook_events')
           and rowsecurity = true);
```

All four rows → `ok = true`.

## 5. Immediately after approval is granted

1. You execute §2 steps 1–13 (agent does **not** touch the database).
2. Agent runs: full test suite + env-gated integration suite
   (`SUPABASE_IT=1 …`) + local smoke (`/api/entitlements` should flip from
   500 → 200 once tables exist).
3. Results appended to the completion report; production deploy remains a
   separate, manual approval.
