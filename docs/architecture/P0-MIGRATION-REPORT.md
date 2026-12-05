# InvestIQ — P0: Migration Report (Local-First Transition)

**Branch:** `arch/local-first` · **Baseline preserved:** `master` @ `7b92795` = production (https://investiq-sigma.vercel.app)
**Scope of this milestone:** audit + planning documents only — zero application-code changes.

---

## 1. Current → target state

| Concern | Today | After P1–P3 |
|---|---|---|
| Wallet/ledger/holdings/orders | `localStorage` single JSON blob (`investiq.portfolio.v1`) — non-transactional, unversioned | **IndexedDB (Dexie)**, versioned, transactional, append-only ledger |
| Academy progress, quiz attempts, rewards | session `useState` — lost on reload | IndexedDB (`academy`, `quizAttempts`, `rewards`) |
| Journal, watchlist, notes, challenges, settings | session `useState` (journal/challenges) or partial (sound in localStorage) | IndexedDB (`journal`, `watchlist`, `notes`, `challenges`, `settings`) |
| Sound preference | `investiq.sound.enabled` localStorage | may remain (harmless) or fold into `settings` — P1 choice, both acceptable |
| Demo seed | `lib/sample-data.ts` replay | preserved; imported as initial DB seed (never deleted) |
| Payments/entitlements | none (UI disabled + disclosed) | Supabase payment tables + Next API routes + Razorpay (P2/P3) |
| Market data | static simulated snapshot | provider abstraction w/ cache + staleness (P4) |

## 2. Safe migration from existing user data (P1 procedure)

**Rule: never silently migrate or delete user data.**

1. **Detect:** on first P1 boot, check `localStorage["investiq.portfolio.v1"]`.
2. **Validate:** parse + shape-check (cash number ≥ 0, holdings array, transactions array).
3. **Copy (not move):** within one Dexie transaction, write wallet/holdings/transactions/orders derived from the blob; set `meta.migratedFromLocalStorageAt`.
4. **Leave the original key untouched** — it becomes a rollback backup. Divergence is safe: post-migration writes go only to IndexedDB; the stale blob is displayable for manual recovery.
5. **User-visible confirmation:** Settings → Data shows “Migrated from browser storage (date) · backup retained”. Deletion of the old key happens only via an explicit user action, never automatically.
6. **Idempotent:** re-running migration when `meta.migratedFromLocalStorageAt` exists is a no-op.
7. **Failure handling:** if validation fails, do not touch anything; keep the app running on the current localStorage path until a successful migration (feature-flag fallback `PERSISTENCE=legacy|dexie` during P1 rollout).

## 3. Local DB migration design (versioning & recovery)

- Dexie `version(1)` baseline (schema in `P0-AUDIT.md` §3); future changes = `version(n).stores(...)` + upgrade callbacks — **additive only**, never `delete` a table holding user data without an export step first.
- Every migration runs inside `db.transaction("rw", …)`; a crash mid-migration rolls back to the previous version.
- **Interrupted transactions:** IndexedDB atomicity guarantees wallet+holdings+ledger commit together; on startup, run `reconcile()` — if drift is detected (should be impossible, defensive), surface “Restore from backup” (Settings) + export prompt; never auto-rewrite facts.
- **Recovery path:** JSON export/import (validated, transactional restore) + retained localStorage backup + optional `backups` metadata table.

## 4. Files — created / changed / removed

### 4.1 This milestone (P0 — documentation only)

| Action | File |
|---|---|
| **Created** | `docs/architecture/P0-AUDIT.md` (audit, diagram, local + Supabase schemas, entitlement design, market-data abstraction, costs, blockers) |
| **Created** | `docs/architecture/P0-MIGRATION-REPORT.md` (this file) |
| **Created** | `supabase/proposed/0001_payments.sql` (payment-only schema draft — **not applied**) |
| **Changed** | `M4-SUPABASE-PLAN.md` — SUPERSEDED banner (its Supabase-wallet design conflicts with local-first decision) |
| **Changed** | `supabase/migrations/0001_init.sql` — SUPERSEDED banner (**must not be applied**) |
| **Changed** | `LAUNCH-CHECKLIST.md` §7 — scope rewritten to payment-only Supabase usage |
| **Removed** | nothing |

### 4.2 Planned (P1 — local persistence, next milestone)

| Action | File (planned) |
|---|---|
| Created | `lib/local-db.ts` (Dexie schema + versioning), `lib/local-db.test.ts` (migrations, atomicity, reconciliation, backup/restore fixtures) |
| Created | `lib/persistence.ts` (repository API: wallet/tx/academy/journal/settings + export/import) |
| Created | `lib/migrate-from-localstorage.ts` (+ tests: valid/invalid/idempotent) |
| Created | `lib/backup.ts` (JSON export/import, schemaVersion validation) |
| Changed | `components/providers/portfolio-provider.tsx` — store backed by Dexie instead of raw localStorage (same `useSyncExternalStore`/SSR contract; `investiq.portfolio.v1` retained as backup) |
| Changed | `app/(app)/academy/page.tsx`, `components/academy/lesson-view.tsx` — progress/quiz/rewards persisted |
| Changed | `app/(app)/journal/page.tsx` — entries persisted |
| Changed | `app/(app)/settings/page.tsx` — data export/import/restore UI + migration status |
| Changed | `lib/sfx.ts` / sound-provider — optional: fold pref into `settings` table |
| Changed | `package.json` — add `dexie` (+ `dexie-react-hooks` if used) |
| Removed | none (no feature removal; no data deletion) |

### 4.3 Planned (P2 — lightweight Supabase)

`app/api/payments/create-order/route.ts`, `app/api/payments/verify/route.ts`, `app/api/webhooks/razorpay/route.ts`, `app/api/entitlement/route.ts`, `lib/server/{razorpay.ts,signing.ts,db.ts}`, `supabase/proposed/0001_payments.sql` → applied as a real migration once the project exists, RLS verification tests, env vars (documented in §6).

### 4.4 Planned (P3 — Razorpay) / P4 (market data)

P3: Checkout integration (test mode), entitlement token client (`lib/entitlement.ts`), restore-purchase flow, lifecycle webhook handling, end-to-end tests with Razorpay test fixtures.
P4: `lib/market-data/provider.ts` interface + `simulated-snapshot-provider.ts` (wrapping existing sample data) + cache/staleness + licensed provider adapter (selection pending).

## 5. Testing plan (mapped to requirements)

| Requirement | Test | Status |
|---|---|---|
| DB persistence after restart | P1: fixture DB → new Dexie instance → assert rows | planned |
| Buy/sell calculations | `lib/trading.test.ts` | **passing (34 suite)** |
| Insufficient balance / invalid qty | `lib/trading.test.ts` | **passing** |
| Duplicate transaction prevention | engine validation + `qa/dup-check.mjs` (UI guard) | **passing** |
| Wallet reconciliation | `reconcile()` unit tests (P1) + seed identity tests | seed identities **passing**; reconcile() planned |
| Academy progression / quiz scoring / rewards | `lib/academy.test.ts` + P1 persistence tests | logic **passing (11)**; persistence planned |
| Journal persistence / backup / restore / migration | P1 `local-db.test.ts` fixtures | planned |
| Payment signature verification / duplicate webhooks / expiry / entitlement | P2/P3 (HMAC fixture tests, idempotency replay) | planned |
| Offline behaviour | P1: full flows with network disabled (Playwright offline context) | planned |
| TS / lint / unit / build | `tsc`, `eslint`, `vitest`, `next build` | **passing now: 0 / 0 / 34 / 21 pages** |
| Local + deployed app | QA sweeps (screenshots, axe, dup-guard) local & prod | **passing** (last run: console clean, axe 18/18) |

## 6. Environment variables (names only — never values)

| Var | Where | Phase | Notes |
|---|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | Vercel (existing) | live | only current app var |
| `RAZORPAY_KEY_ID` | Vercel **server** | P2 | not `NEXT_PUBLIC` |
| `RAZORPAY_KEY_SECRET` | Vercel server | P2 | secret |
| `RAZORPAY_WEBHOOK_SECRET` | Vercel server | P2 | secret |
| `ENTITLEMENT_SIGNING_SECRET` | Vercel server | P2 | HMAC for entitlement tokens |
| `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` | Vercel server | P2 | service role never ships to client |
| `RAZORPAY_PLAN_ID_MONTHLY` / `_YEARLY` | Vercel server | P3 | plan references |
| `MARKET_DATA_API_KEY` (TBD) | Vercel server | P4 | only after provider selection |

`.env.local` currently contains only the Vercel CLI OIDC token (machine credential, gitignored). No secrets exist in the repository or GitHub.

## 7. Branch, deployment & rollback discipline

- **Work:** dedicated branch `arch/local-first` (cut from `master` @ `7b92795`). Each stable milestone = one commit on this branch; merged to `master` only after full gates.
- **Production preservation:** Vercel deploys are **manual CLI** (`vercel deploy --prod`) with no git integration — pushing any branch cannot change production. Production continues to serve `master`’s verified build until an explicit P1+ deploy decision.
- **Migrations in GitHub:** Dexie migration code + `supabase/proposed/*.sql` live in the repo; applied Supabase migrations will be committed when executed.
- **Rollback instructions:**
  1. *Code:* `git checkout master && git branch -D arch/local-first` (or `git revert` the merge commit on master); nothing on master changed in P0.
  2. *Deployment:* `npx vercel rollback` (or redeploy the previous deployment from the Vercel dashboard/`vercel ls` + `vercel redeploy <url>`).
  3. *Local DB (post-P1):* Dexie `version(n)` downgrade is not supported by IndexedDB — rollback = ship previous app version **plus** keep user data intact (schema is additive; old code ignores new tables) + JSON backup restore. Never ship a destructive downgrade.
  4. *Supabase (post-P2):* each migration is idempotent/documented; payment tables can be dropped only while no live subscriptions exist (or via `supabase/migrations/` down-scripts committed alongside).

## 8. Recommended next milestone

> **P1 — Local persistence** on `arch/local-first`: add Dexie, implement the versioned schema + repository API, migrate `portfolio-provider` to it (keeping the SSR/hydration contract), persist academy/quiz/rewards/journal/settings, add JSON export/import + `reconcile()`, migrate the existing localStorage blob safely (copy, retain backup), and land the persistence/migration/backup test suite — all existing 34 tests must stay green, plus the new ones. No Supabase, no payments, no visual changes.

Then P2 (payment schema + API routes + RLS) → P3 (Razorpay test-mode end-to-end) → P4 (market-data provider).
