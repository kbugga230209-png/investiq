# Migration Execution Runbook — 0002 → 0003 (pre-approval)

**Status: PREPARED, NOT EXECUTED.** Nothing in this runbook has been run
against the project; execution waits for explicit user approval.
Target project: `investiq` (ref `kyfopqdmkaykeizshbnp`, ap-southeast-1).

**Revision 2** (read-only review fixes): structural FK verification,
column-based index verification, four-way function ACL check, five-table
policy scope, transaction-behaviour honesty, partial-execution recovery
matrix, rerun-safety (syntactic vs semantic), operational safeguards.
Migration SQL files are unchanged.

File fingerprints of the exact reviewed contents:

| File | Lines | SHA-256 (first 16) |
|---|---|---|
| `supabase/migrations/0002_payments.sql` | 197 | `1a87944180fc6de4` |
| `supabase/migrations/0003_accounts.sql` | 57 | `72317ea1992b808c` |

Full SHA-256:
`0002` → `1a87944180fc6de4c09fc050afe6a703cc211d69d7559963a6af1c25c9d3a444`
`0003` → `72317ea1992b808c08d9fb28cb522a40439967e9ab19ed5eefb2b90d99b87d5f`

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

### B. Project compatibility (read-only checks run 2026-12-04)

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

### D. Execution hygiene & operational safeguards

- [ ] You are signed into the Supabase Dashboard as a project member with
      SQL Editor access (runs as `postgres`).
- [ ] **Correct project confirmed**: dashboard header shows **investiq**
      and ref **`kyfopqdmkaykeizshbnp`** (URL contains the ref) before any
      paste. If any other project is shown — stop.
- [ ] **Local app stopped**: the Next.js dev server is stopped for the
      migration window (see §8.1) and restarted only after §3/§4 pass.
- [ ] **No concurrent execution**: one browser tab, one file at a time,
      Run completed before the next paste (see §8.2).
- [ ] One file per query window (enforces order and clear error attribution).
- [ ] Stop-on-error rule agreed: any error → halt, run the §6 diagnostics,
      report the error text (SQL contains **no credentials**, so error text
      is safe to share). Do **not** assume rollback (see §5).
- [ ] **Checkpoint plan agreed**: §3 runs after 0002 and **before** 0003
      starts (staged failure attribution).
- [ ] **History expectation acknowledged**: `list_migrations` stays empty
      after SQL-Editor execution — catalog checks (§3/§4) are the source
      of truth (see §8.4).
- [ ] SQL Editor query history will contain the script — safe, because the
      files contain no secrets.

---

## 2. Exact SQL Editor execution instructions

> **DO NOT run anything until you approve this runbook.** When approved:

**Pre-flight (before any paste):**

0a. Stop the local dev server (§8.1).
0b. Confirm the dashboard header shows project **investiq**, ref
    **`kyfopqdmkaykeizshbnp`** (§8.3).
0c. Use a single SQL Editor tab; close duplicates (§8.2).

1. Supabase Dashboard → project **investiq** → **SQL Editor** → **New query**.
2. In the repo, open `supabase/migrations/0002_payments.sql` and copy the
   **entire file** (all 197 lines, including the header comment).
3. Paste it alone into the query window — **never combine files**.
4. Optional integrity check:
   `sha256sum supabase/migrations/0002_payments.sql` → must start
   `1a87944180fc6de4`.
5. Click **Run** (or ⌘/Ctrl+Enter). Expected: `Success. No rows returned`
   / `CREATE TABLE` / `DO` notices — **no errors**.
6. ⚠️ **If any error appears: STOP.** Do not retry blind edits — do not
   assume the batch rolled back (§5) — run the §3 diagnostics to establish
   actual state (§6), then paste the error back for review.
7. Run the **0002 verification block** (§3) → **all nine rows must be
   `t`**. This is checkpoint 1.
8. Open a **New query** tab. Copy the **entire** `0003_accounts.sql`
   (57 lines). Optional hash check → `72317ea1992b808c`.
9. Paste alone → **Run**. Expected: `Success` (four `ALTER TABLE`, four
   `CREATE INDEX`).
10. ⚠️ Any error → STOP, run §4 diagnostics, report (same protocol as 6).
11. Run the **0003 verification block** (§4) → **all four rows must be
    `t`**. This is checkpoint 2.
12. **Never** paste anything from `supabase/archive/` or
    `supabase/proposed/`.
13. Report back: “migrations applied” + the two verification outputs.
    Only then does the env-gated integration suite
    (`INTEGRATION-TEST-PLAN.md` §0) become runnable — still on approval.

**Rollback posture:** both files are additive and idempotent *syntactically*
(§7); there is nothing to roll back on a fresh project (no pre-existing
data is modified). Recovery for partial states is **forward** — see §5–§7;
idempotency alone does not guarantee convergence for every partial state.

---

## 3. Verification block — after 0002 (nine rows)

```sql
select 'tables' as chk,
       (select count(*) = 5 from information_schema.tables
         where table_schema = 'public'
           and table_name in ('payment_customers','payment_orders',
                              'subscriptions','entitlements','webhook_events')) as ok
union all
select 'enums',
       (select count(*) = 3
          from pg_type t
          join pg_namespace n on n.oid = t.typnamespace
         where n.nspname = 'public'
           and t.typtype = 'e'
           and ( (t.typname = 'plan_tier'
                  and (select array_agg(e.enumlabel::text order by e.enumsortorder)
                          from pg_enum e where e.enumtypid = t.oid)
                      = array['free','plus'])
              or (t.typname = 'subscription_status'
                  and (select array_agg(e.enumlabel::text order by e.enumsortorder)
                          from pg_enum e where e.enumtypid = t.oid)
                      = array['created','authenticated','active','past_due','paused',
                              'cancelled','completed','expired','failed'])
              or (t.typname = 'payment_status'
                  and (select array_agg(e.enumlabel::text order by e.enumsortorder)
                          from pg_enum e where e.enumtypid = t.oid)
                      = array['created','attempted','paid','failed','refunded'])
               )) as ok
union all
select 'rls_enabled',
       (select count(*) = 5 from pg_tables
         where schemaname = 'public'
           and tablename in ('payment_customers','payment_orders','subscriptions',
                             'entitlements','webhook_events')
           and rowsecurity = true)
union all
select 'no_payment_policies',
       (select count(*) = 0 from pg_policies
         where schemaname = 'public'
           and tablename in ('payment_customers','payment_orders','subscriptions',
                             'entitlements','webhook_events'))
union all
select 'fn_exec_public_denied',
       (not exists (
          select 1
            from pg_proc p
            join pg_namespace n on n.oid = p.pronamespace
            cross join lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) as a
           where n.nspname = 'public'
             and p.proname = 'validate_entitlement'
             and a.grantee = 0
             and a.privilege_type = 'EXECUTE'))
union all
select 'fn_exec_anon_denied',
       has_function_privilege('anon', 'public.validate_entitlement(uuid,text)', 'execute') = false
union all
select 'fn_exec_authenticated_denied',
       has_function_privilege('authenticated', 'public.validate_entitlement(uuid,text)', 'execute') = false
union all
select 'fn_exec_service_role_allowed',
       has_function_privilege('service_role', 'public.validate_entitlement(uuid,text)', 'execute') = true
union all
select 'triggers',
       ((select count(*)
           from (values
             ('t_payment_customers_updated','payment_customers'),
             ('t_payment_orders_updated',   'payment_orders'),
             ('t_subscriptions_updated',    'subscriptions'),
             ('t_entitlements_updated',     'entitlements')
           ) as e(trg, tbl)
          where exists (
            select 1
              from pg_trigger tr
              join pg_class tc on tc.oid = tr.tgrelid
              join pg_namespace tn on tn.oid = tc.relnamespace
              join pg_proc p on p.oid = tr.tgfoid
              join pg_namespace pn on pn.oid = p.pronamespace
             where not tr.tgisinternal
               and tr.tgname = e.trg
               and tn.nspname = 'public'
               and tc.relname = e.tbl
               and p.proname = 'set_updated_at'
               and pn.nspname = 'public'
               and tr.tgenabled = 'O')) = 4
        and
        (select count(*)
           from pg_trigger tr
           join pg_class tc on tc.oid = tr.tgrelid
           join pg_namespace tn on tn.oid = tc.relnamespace
          where not tr.tgisinternal
            and tn.nspname = 'public'
            and tc.relname in ('payment_customers','payment_orders','subscriptions',
                               'entitlements','webhook_events')));
```

**All nine rows → `ok = t`** (SQL Editor displays booleans as `t` / `f`).
If the block raises `function public.validate_entitlement(uuid,text) does
not exist`, that error **is** a failure (0002 incomplete) — halt, do not
proceed to 0003.

**Diagnostic listing** (read-only; run only if a gate fails):

```sql
-- Which of the five tables lack which objects?
select tablename, rowsecurity as rls_on
  from pg_tables
 where schemaname = 'public'
   and tablename in ('payment_customers','payment_orders','subscriptions',
                     'entitlements','webhook_events')
 order by tablename;

-- Any policies on the payment tables? (expected: zero rows)
select schemaname, tablename, policyname, cmd
  from pg_policies
 where schemaname = 'public'
   and tablename in ('payment_customers','payment_orders','subscriptions',
                     'entitlements','webhook_events');

-- Function ACL exactly as stored (expected: no PUBLIC entry, no anon/
-- authenticated entry; service_role + postgres present).
select p.proname,
       pg_get_function_identity_arguments(p.oid) as args,
       coalesce(p.proacl::text, '<default: PUBLIC has EXECUTE>') as acl
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public' and p.proname = 'validate_entitlement';
```

---

## 4. Verification block — after 0003 (four rows)

```sql
select 'account_columns' as chk,
       (select count(*) = 4 from information_schema.columns
         where table_schema = 'public' and column_name = 'account_id'
           and table_name in ('payment_customers','payment_orders',
                              'subscriptions','entitlements')) as ok
union all
select 'account_indexes',
       (select count(*) = 4
          from (values
            ('idx_payment_customers_account','payment_customers'),
            ('idx_payment_orders_account',    'payment_orders'),
            ('idx_subscriptions_account',     'subscriptions'),
            ('idx_entitlements_account',      'entitlements')
          ) as e(idx_name, tbl)
         where exists (
           select 1
             from pg_class ic
             join pg_namespace icn on icn.oid = ic.relnamespace
             join pg_index i on i.indexrelid = ic.oid
             join pg_am am on am.oid = ic.relam
             join pg_class t on t.oid = i.indrelid
             join pg_namespace tn on tn.oid = t.relnamespace
             join pg_attribute a on a.attrelid = t.oid and a.attnum = i.indkey[0]
            where icn.nspname = 'public'
              and ic.relname = e.idx_name
              and ic.relkind = 'i'
              and tn.nspname = 'public'
              and t.relname = e.tbl
              and i.indnkeyatts = 1
              and i.indisvalid
              and i.indisready
              and i.indislive
              and i.indpred IS NULL
              and am.amname = 'btree'
              and a.attname = 'account_id')) as ok
union all
select 'fk_to_auth_users',
       ((select count(distinct con.oid)
           from pg_constraint con
           join pg_class c on c.oid = con.conrelid
           join pg_namespace n on n.oid = c.relnamespace
           cross join lateral unnest(con.conkey) with ordinality as sk(attnum, ord)
           join pg_attribute a on a.attrelid = con.conrelid and a.attnum = sk.attnum
          where con.contype = 'f'
            and n.nspname = 'public'
            and a.attname = 'account_id') = 4
        and
        (select count(*) = 4
              and count(distinct c.relname) = 4
           from pg_constraint con
           join pg_class c on c.oid = con.conrelid
           join pg_namespace n on n.oid = c.relnamespace
           join pg_class fc on fc.oid = con.confrelid
           join pg_namespace fn on fn.oid = fc.relnamespace
           cross join lateral unnest(con.conkey) with ordinality as sk(attnum, ord)
           cross join lateral unnest(con.confkey) with ordinality as fk(attnum, ord)
           join pg_attribute a on a.attrelid = con.conrelid and a.attnum = sk.attnum
           join pg_attribute fa on fa.attrelid = con.confrelid
                                and fa.attnum = fk.attnum
                                and fk.ord = sk.ord
          where con.contype = 'f'
            and n.nspname = 'public'
            and a.attname = 'account_id'
            and fn.nspname = 'auth'
            and fc.relname = 'users'
            and fa.attname = 'id'
            and array_length(con.conkey, 1) = 1
            and con.confdeltype = 'n'
            and con.convalidated = true
            and a.attnotnull = false
            and format_type(a.atttypid, a.atttypmod) = 'uuid'
            and c.relname in ('payment_customers','payment_orders',
                              'subscriptions','entitlements'))) as ok
union all
select 'rls_still_on',
       (select count(*) = 5 from pg_tables
         where schemaname = 'public'
           and tablename in ('payment_customers','payment_orders','subscriptions',
                             'entitlements','webhook_events')
           and rowsecurity = true);
```

**All four rows → `ok = t`.**

**Diagnostic listings** (read-only; run only if a gate fails):

```sql
-- FK proof detail: source → referenced matched by ordinal position, one
-- row per account_id FK. Expected exactly 4 rows, all:
-- public | <table> | account_id | uuid | false | auth | users | id | n | 1
select n.nspname  as source_schema,
       c.relname   as source_table,
       a.attname   as source_column,
       format_type(a.atttypid, a.atttypmod) as source_type,
       a.attnotnull as source_not_null,
       fn.nspname  as referenced_schema,
       fc.relname  as referenced_table,
       fa.attname  as referenced_column,
       con.confdeltype as delete_action,
       array_length(con.conkey, 1) as fk_column_count
  from pg_constraint con
  join pg_class c on c.oid = con.conrelid
  join pg_namespace n on n.oid = c.relnamespace
  join pg_class fc on fc.oid = con.confrelid
  join pg_namespace fn on fn.oid = fc.relnamespace
  cross join lateral unnest(con.conkey) with ordinality as sk(attnum, ord)
  cross join lateral unnest(con.confkey) with ordinality as fk(attnum, ord)
  join pg_attribute a on a.attrelid = con.conrelid and a.attnum = sk.attnum
  join pg_attribute fa on fa.attrelid = con.confrelid
                       and fa.attnum = fk.attnum
                       and fk.ord = sk.ord
 where con.contype = 'f'
   and n.nspname = 'public'
   and c.relname in ('payment_customers','payment_orders','subscriptions','entitlements')
   and a.attname = 'account_id'
 order by c.relname;

-- Index proof detail: which column each non-primary single-key index
-- actually indexes. Expected exactly 4 rows, indexed_column = account_id.
select t.relname  as table_name,
       ix.relname as index_name,
       a.attname  as indexed_column,
       i.indnkeyatts as key_column_count
  from pg_index i
  join pg_class t on t.oid = i.indrelid
  join pg_namespace tn on tn.oid = t.relnamespace
  join pg_class ix on ix.oid = i.indexrelid
  join pg_attribute a on a.attrelid = t.oid and a.attnum = i.indkey[0]
 where tn.nspname = 'public'
   and t.relname in ('payment_customers','payment_orders','subscriptions','entitlements')
   and i.indisprimary = false
   and i.indnkeyatts = 1
 order by t.relname;
```

---

## 5. Transaction behaviour — verified vs unverified

**VERIFIED (read-only evidence, this review):**

- Exact migration file contents and SHA-256 fingerprints (table above).
- Pre-state: empty migration history, PostgreSQL 17.12, `auth.users`
  present, all target tables/enums absent, all four roles present, zero
  policies, project `ACTIVE_HEALTHY`.

**UNVERIFIED — must not be stated as fact:**

- **SQL Editor batch atomicity is an assumption, not a verified fact.**
  Whether a multi-statement paste executes as one implicit transaction
  (full rollback on error) or statement-by-statement (partial commit) has
  **not been experimentally verified**, and no controlled failure test has
  been run — none will be run without explicit approval.
- Therefore this runbook makes **no rollback assumption**: after any
  error, the actual database state must be established by running the
  §3/§4 gates (and §6 diagnostics) before deciding whether to re-run.

---

## 6. Partial execution recovery

### 6.1 State matrix

| Scenario | Possible actual state | Diagnose with | Repaired by re-running the file? | Requires targeted corrective SQL? |
|---|---|---|---|---|
| **0002 succeeds, 0003 fails before its first statement** | Exact post-0002 state: 5 tables, 3 enums, 0 `account_id` columns | §4 rows all `f` (except `rls_still_on` = `t`) | **Yes** — full 0003 applies cleanly | No |
| **0003 stops after one or more statements** (statement-at-a-time mode) | Subset of the 4 `account_id` columns + subset of the 4 indexes | §4 `account_columns` / `account_indexes` counts < 4; FK detail listing shows which tables landed | **Yes for missing columns and missing indexes** — `IF NOT EXISTS` skips what already landed and applies the rest | **Only if** a column exists **without** its FK (see §6.2 case A) — cannot arise from this script’s atomic `ADD COLUMN … REFERENCES`, only from manual interference |
| **SQL Editor fails mid-script** (batch mode possible) | Either full rollback of that file to its pre-run state, or any partial subset — **unknown until diagnosed** | Run §3 (after a 0002 error) or §4 (after a 0003 error) **before anything else** | Depends on diagnosed state — treat as the two rows above | Per §6.2 |
| **0002 itself fails mid-script** | Subset of tables/enums/columns/triggers/grants | §3 gate rows show which objects are missing | **Yes** — full 0002 re-run is syntactically safe and creates missing objects | Only for §6.2 cases B–E |

### 6.2 Conditions a normal re-run does NOT repair (semantic gaps)

Syntactic idempotency (§7) means a re-run will not *error* — it does **not**
mean every partial state converges to the target schema. The following
require **targeted corrective SQL** (a future `0004` or a reviewed manual
statement), because neither migration contains a statement that fixes them.
Each row names the **exact object** to be corrected and the **intended
replacement**; every such correction — including any `DROP` — is exceptional
and requires the explicit-approval protocol in §8.5 before execution:

| # | Unrepairable-by-rerun state | Detected by | Targeted corrective |
|---|---|---|---|
| **A** | `account_id` column exists **without** its FK (0003’s `ADD COLUMN IF NOT EXISTS … REFERENCES` skips entirely when the column pre-exists) | §4 `account_columns` = `t` **and** `fk_to_auth_users` = `f`; FK detail listing names the affected table(s) | **Exact object:** the `public.<table>` row(s) named by the FK detail listing where the FK is absent. **Intended replacement:** FK constraint `<table>_account_id_fkey` on `public.<table> (account_id)` → `auth.users (id) ON DELETE SET NULL` — the constraint 0003 would have created. Additive: `ALTER TABLE public.<table> ADD CONSTRAINT <table>_account_id_fkey FOREIGN KEY (account_id) REFERENCES auth.users (id) ON DELETE SET NULL;` (one per affected table) |
| **B** | Unexpected client policy on any of the five payment tables (0002 contains **no** `DROP POLICY`) | §3 `no_payment_policies` = `f`; policy diagnostic names it | **Exact object:** the single policy `public.<policyname>` on `public.<table>`, with its `cmd`/`qual` recorded from the policy diagnostic before any change. **Intended replacement:** none — target state is **zero policies** (deny-all); remove only that identified policy: `DROP POLICY <policyname> ON public.<table>;` after reviewing how it appeared. Destructive → §8.5 approval required |
| **C** | An enum pre-exists with **wrong labels** (0002’s `DO` block skips on `duplicate_object`) | Deep check: compare `pg_enum` labels for `plan_tier` / `subscription_status` / `payment_status` against the file | **Exact object:** the specific type `public.plan_tier` / `public.subscription_status` / `public.payment_status` whose `pg_enum` labels differ from 0002’s definition (record both label sets first). **Intended replacement:** the same type name carrying 0002’s exact label list — only after confirming no table/column depends on it. Destructive `DROP TYPE` + recreate → §8.5 approval required; pre-check confirmed all three absent, so this is a contingency |
| **D** | An index exists on the **wrong column** under an expected name (`IF NOT EXISTS` will not replace it) | §4 `account_indexes` = `f` while index detail shows a differently-columned index | **Exact object:** the index `public.<index_name>` on `public.<table>` named by the index detail listing as keying a column other than `account_id`. **Intended replacement:** single-key index `idx_<table>_account` on `public.<table> (account_id)` (0003’s definition). Destructive: `DROP INDEX public.<index_name>;` then the `CREATE INDEX` line → §8.5 approval required |
| **E** | A target table already exists with **incorrect structure** (missing/extra columns, wrong types, wrong constraints) — `CREATE TABLE IF NOT EXISTS` creates nothing when the name exists and **never alters an existing table’s shape** (§7) | §3 `tables` = `t` while a read-only column-level comparison of `information_schema.columns` per table against 0002’s `CREATE TABLE` definitions shows drift — the §3 gates alone cannot see shape | **Exact object:** the specific `public.<table>` plus each differing column named from that diagnostic. **Intended replacement:** the table shape exactly as defined in `0002_payments.sql`. Correction = a reviewed, explicitly approved statement under §8.5 — additive `ALTER TABLE … ADD COLUMN` where that suffices; any removal or reshaping of existing columns is destructive and falls under §8.5 items 3–4. Never improvised |

Everything else — missing tables, missing enums, missing columns **with**
their FK, missing indexes, missing triggers, disabled RLS, re-opened
grants, missing/replaced function — **is** repaired by a full re-run of the
relevant file (0002 for objects it owns, 0003 for objects it owns).

### 6.3 Recovery protocol after any error

1. **STOP** — no further pastes.
2. Run the verification block for the file that failed (§3 for 0002,
   §4 for 0003) plus the §6.1 diagnostics — read-only.
3. Classify the actual state against the matrix in §6.1.
4. Report error text + gate output; wait for review before any re-run.
5. Re-run only the failed file, in full, if §6.2 does not apply.
6. If §6.2 applies → draft a targeted corrective statement for approval
   (never improvise it during execution).

---

## 7. Rerun safety — syntactic idempotency vs semantic recovery

**Syntactic idempotency** (verified by static review of the exact files):
re-running either file produces no error and no data change when already
applied — `IF NOT EXISTS`, `CREATE OR REPLACE`, `DO` + `duplicate_object`,
`UPDATE … WHERE status IS NULL` (zero rows after first run),
`DROP TRIGGER IF EXISTS` + `CREATE TRIGGER`, `ENABLE ROW LEVEL SECURITY`
(no-op if on), `REVOKE`/`GRANT` (re-applicable).

**Semantic recovery safety** — what a re-run actually *repairs*:

| Statement class | Rerun-safe? | Repairs on rerun | Does NOT repair |
|---|---|---|---|
| 0002 `DO create type` | ✅ (exception → null) | missing enums | wrong-label pre-existing enum (**§6.2 C**) |
| 0002 `create table if not exists` | ✅ | missing tables | shape drift on an existing table (**§6.2 E**) |
| 0002 `add column if not exists` | ✅ | missing columns | — |
| 0002 backfill `update … where status is null` | ✅ (0 rows) | rows with null status | — |
| 0002 `enable row level security` | ✅ | RLS re-enabled if turned off | — |
| 0002 `revoke`/`grant` | ✅ | re-closes re-opened grants | — |
| 0002 `create or replace function` | ✅ | restores body/ACL via explicit revokes | — |
| 0002 drop/create triggers | ✅ | restores 4 triggers | — |
| 0002 *(no `DROP POLICY` statement exists)* | — | — | unexpected policies (**§6.2 B**) |
| 0003 `add column if not exists … references` | ✅ | missing columns **with** FK | column-without-FK state (**§6.2 A**) |
| 0003 `create index if not exists` | ✅ | missing indexes | index on wrong column (**§6.2 D**) |

**Bottom line:** re-run is the default recovery action, but it is a
*forward repair* guided by the §3/§4 gates — never a blind substitute for
diagnosis, and never a substitute for the five targeted corrections in
§6.2 (cases A–E).

---

## 8. Operational safeguards

### 8.1 Should the local application be stopped?

**Yes — stop the Next.js dev server for the migration window.** Reasons:
(a) payment/entitlement routes would otherwise 500 against half-created
tables and pollute logs; (b) no service-role write can race the DDL;
(c) clean restart after checkpoint 2 gives an unambiguous “schema present”
smoke test (`/api/entitlements` should flip 500 → 200/401). This is a
local process only — nothing is deployed.

### 8.2 Avoiding concurrent / duplicate execution

- One browser tab, one file, wait for **Run** to finish before the next
  paste; never run 0002 and 0003 at the same time.
- Never open the same migration in two tabs; if unsure whether a previous
  Run completed, run the read-only gate first instead of re-running blind.
- Concurrent identical DDL would only cause lock waits or benign
  `duplicate_object` races — avoid it anyway by sequencing.

### 8.3 Confirming the correct Supabase project

Before every paste: dashboard header shows **investiq**, URL/header shows
ref **`kyfopqdmkaykeizshbnp`**. Optional read-only sentinel in a fresh tab:
`select current_database(), current_user;` → expect `postgres` / `postgres`
(SQL Editor runs as the `postgres` role). If any other project is displayed
(e.g. a paused personal project) — stop.

### 8.4 Interpreting the empty migration history

`list_migrations → []` **stays empty even after successful SQL-Editor
execution**: the SQL Editor does not write the CLI migration bookkeeping
(`supabase_migrations.schema_migrations`). Empty history therefore means
“nothing recorded by the CLI”, **not** “nothing applied”. Post-apply source
of truth = the §3/§4 catalog gates. Consequence: never run
`supabase db push` against this project without first re-checking §3/§4 —
the CLI would see zero recorded migrations.

### 8.5 Recovery checkpoint & backup implications

- **Checkpoints:** §3 after 0002 (before 0003 starts) and §4 after 0003 —
  staged so any failure has exact attribution.
- **Backup:** fresh project, zero rows, additive-only DDL → no
  pre-migration backup is required; this remains the documented
  decision, and recovery is forward corrective SQL (boundaries below),
  not restore. Note: Supabase automatic daily backups are available on
  **Pro, Team and Enterprise plans — not on Free** — so restore is not
  an available recovery path for this project in any case, and would
  discard post-apply work if it were.
- **Recovery boundaries — normal vs exceptional (reconciled with §6.2):**
  1. **Normal execution and reruns are non-destructive.** They consist
     only of re-pasting the unchanged, already-reviewed migration files
     per §2 — no destructive operation may be added to or improvised
     within a normal run or a blind rerun.
  2. **Targeted corrections are the §6.2 cases only**, and only after
     read-only diagnostics establish the exact incorrect object (schema,
     name, type, ownership), how it appeared, and the intended
     replacement — the per-row object/replacement identification in
     §6.2.
  3. **Any targeted destructive correction** — e.g. `DROP POLICY`,
     `DROP INDEX`, `DROP TYPE` — **requires explicit user approval before
     execution**, drafted as a reviewed statement (§6.3 step 6); never
     improvised mid-recovery.
  4. **Never routine:** broad `DROP` statements (e.g. `DROP TABLE`,
     schema-wide drops) and database restoration are never used as
     routine recovery; restore is excluded because it would discard
     post-apply work.
  5. **The distinction stays sharp:** normal reruns = forward,
     non-destructive re-execution of the approved files; §6.2
     corrections = exceptional, object-specific, explicitly approved SQL
     only.

---

## 9. Immediately after approval is granted

1. You execute §2 steps 0–13 (agent does **not** touch the database).
2. Agent runs: full test suite + env-gated integration suite
   (`SUPABASE_IT=1 …`) + local smoke (`/api/entitlements` should flip from
   500 → 200 once tables exist).
3. Results appended to the completion report; production deploy remains a
   separate, manual approval.
