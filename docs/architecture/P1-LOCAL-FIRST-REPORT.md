# P1 — Local Persistence (Dexie/IndexedDB): Completion Report

**Branch:** `arch/local-first` · **Status:** complete, awaiting review · **Production deploy:** intentionally NOT done (per milestone rules)
**Date:** 5 Dec 2026

---

## 1. Summary

InvestIQ now stores all personal data in a **versioned IndexedDB database (Dexie 4.4.7)** as the primary source of truth, with the legacy `investiq.portfolio.v1` localStorage blob retained untouched as a rollback backup and rewritten as a best-effort mirror after every commit. Every portfolio mutation is **atomic** (one IndexedDB transaction), the ledger is **append-only** (enforced by database hooks), and users can **export/import/verify** their data from Settings → *Your data*.

No Supabase code, no Razorpay code, no visual redesign. The existing UI, design system and demo data are preserved; the only visible addition is the additive "Your data" settings section approved in P0 §4.2.

---

## 2. Files created

| File | Purpose |
|---|---|
| `lib/local-db.ts` | Dexie schema **v1** (14 tables), row types, append-only ledger hooks (`updating`/`deleting` blocked unless inside `allowLedgerReplace()`), client-only `getDb()` singleton, test helpers. |
| `lib/persistence.ts` | Repository layer: `loadPortfolioState`, `migrateFromLocalStorage`, `commitMutation` (atomic trade/credit), `resetPortfolioToSeed`, academy/quiz/journal/watchlist/notes/challenges/settings repos, `reconcileDb`, `exportAll`/`validateImport`/`importAll`. |
| `lib/persistence.test.ts` | 24 unit tests (fake-indexeddb against the real Dexie code). |
| `qa/p1-check.mjs` | 12-check browser verification: migration, reload persistence, mirror, history, export/verify/valid+invalid import, console-clean. |

## 3. Files changed

| File | Change |
|---|---|
| `components/providers/portfolio-provider.tsx` | **Async, DB-first:** single-flight load (existing rows → legacy migration → seed) → `hydrated` flag; mutations are queued (serialized), committed to IndexedDB **first**, then applied to memory + mirror write; degraded fallback to the legacy blob if IndexedDB is unavailable. |
| `components/simulator/order-ticket.tsx` | `await buy/sell`; submit disabled until hydrated (400 ms dup-guard unchanged). |
| `components/academy/lesson-view.tsx` | `await reward(...)` with `{source:"quiz", refId}`; every quiz attempt recorded via `recordQuizAttempt`. |
| `app/(app)/academy/page.tsx` | Hydrates persisted progress after mount (seed first → no hydration mismatch); persists module completion. |
| `app/(app)/journal/page.tsx` | User entries hydrate from IndexedDB (above seeds, id-deduped); new entries persisted. |
| `app/(app)/settings/page.tsx` | Notifications pref persisted to `settings` table; reset now async; **new "Your data" section** (Export JSON / Restore from backup with two-step confirm / Verify integrity + aria-live status). |
| `lib/trading.ts` | Added pure `reconcileState()` (wallet/holdings vs full ledger replay). |
| `package.json` | `dexie@4.4.7` (dep), `fake-indexeddb` (devDep). |
| `qa/` | + `p1-check.mjs` (new check script). |

## 4. Database schema — version 1 (Dexie, IndexedDB `investiq`)

14 tables: `meta`, `wallet`, `transactions`, `orders`, `holdings`, `academy`, `quizAttempts`, `rewards`, `journal`, `watchlist`, `notes`, `challenges`, `settings`, `backups`.

**Versioning rule (additive-only):** future changes add `db.version(N).stores({...})` blocks; a table holding user data is never dropped without a prior export step. `meta.schemaVersion` mirrors the Dexie version and is validated on import.

**Ledger integrity:** `transactions` (and only it) has `updating`/`deleting` hooks that throw unless wrapped in `allowLedgerReplace()` — used exclusively by sanctioned full replaces: first-run seed, migration, reset, import-restore. Trades append one row per commit; PK = business id (`tx-…`) with existence-check inside the transaction → duplicate delivery is a no-op.

**Atomicity:** `commitMutation` writes wallet + holdings + ledger + order (+ optional reward row) in ONE `rw` transaction. A failure anywhere rolls the whole thing back (unit-tested with an injected crash).

## 5. Migration behavior (localStorage → IndexedDB)

- **Copy, never move:** the legacy key `investiq.portfolio.v1` is read and copied; it is **never deleted or modified** by migration (verified byte-for-byte in the browser test).
- **Idempotent:** if `wallet` exists, migration returns `skipped-wallet-exists` — a second run changes nothing.
- **Invalid blob:** JSON/shape validation failure → `skipped-invalid-legacy`, nothing written, seeding falls back to the sample state; the key stays in place.
- **No blob:** `skipped-no-legacy` → fresh seed (sample ledger replay), `meta.seededAt` recorded.
- **Rollback backup:** after every successful trade/reward/reset, state is mirrored back into the legacy key (best-effort), so the old code path remains a viable rollback target.
- Ordering: rows carry `createdAt` (exact epoch for `tx-…` ids, parsed display date for seed rows) and load newest-first — identical UI order to before.

## 6. Test results

| Gate | Result |
|---|---|
| `npm run lint` | **0 errors, 0 warnings** |
| `npx tsc --noEmit` | **0 errors** |
| `npx vitest run` | **58/58 passed** (trading 23, academy 11, **persistence 24**) |
| `npm run build` | **OK — 21/21 static pages** |
| `qa/screenshot.mjs` (local) | 18 routes + 3 interactions → **console issues: None 🎉** |
| `qa/a11y.mjs` | **18/18 NO VIOLATIONS 🎉** |
| `qa/dup-check.mjs` | **DUP-GUARD OK** (1 confirmation per double-click; 5 rapid clicks → 1 order) |
| SSR reconciliation | `/`, `/dashboard`, `/portfolio` → ₹1,03,404 / ₹43,589 unchanged |
| `qa/p1-check.mjs` | **12/12 OK 🎉** (migration, key preserved, buy-once, mirror, reload persistence, history, export, verify, valid restore, invalid rejected, data intact, 0 console errors) |
| Journal probe | compose → reload → exactly 1 copy, 0 console errors |

**Persistence unit coverage (24):** migration (valid/idempotent/invalid/none/shape-reject) · append-only enforcement + sanctioned replace · interrupted commit rollback · atomic apply-exactly-once · restart recovery (close → reopen → intact) · reconcile (balanced / cash drift / quantity tamper / pure cases) · export shape · restore semantics + installationId preservation · 9 invalid-import variants rejected with data untouched · interrupted-restore rollback · academy/quiz/journal/watchlist/notes/challenges/settings round-trips · reset + reconcile.

## 7. Design decisions (as approved in P0 §4)

- Sound preference stays in localStorage (sync hot path) — unchanged.
- Challenges/watchlist/notes: tables + repository + tests only; **no UI added** (visuals unchanged).
- Notifications toggle (still disabled/"Planned") now persists to the `settings` table for when it ships.
- Hydration safety: server render still uses the seed snapshot (`SERVER_SNAPSHOT`), so no hydration mismatch; the DB state loads after mount.
- `useHydrated()` gates the order submit button until load completes.

## 8. Unresolved issues / known limitations

1. **Single-tab:** two browser tabs could interleave (no cross-tab BroadcastChannel lock yet). Acceptable for the current audience; noted for a hardening pass.
2. **`reset()` keeps academy/journal** (same behavior as before — portfolio-only reset).
3. **Mirror write is best-effort:** if localStorage is full/blocked, IndexedDB remains authoritative (tested path unaffected).
4. **Import is replace-only** (no merge) — simplest correct semantics; documented in the settings UI copy.
5. **Dev-server QA caveat:** the sandbox has ~2 GB RAM; running two `next dev` instances caused an OOM kill during one sweep — QA was re-run clean on a single instance. Not an app issue.
6. **fake-indexeddb** tests run against real Dexie code, but IndexedDB browser quirks (e.g., Safari private mode) are covered only by the provider's degraded fallback, not unit-tested.

## 9. What was deliberately NOT done

- ❌ No production deploy (milestone requires review first; `master` and https://investiq-sigma.vercel.app untouched).
- ❌ No P2 start (payments/Supabase/Razorpay remain out of scope until P1 approval).
- ❌ No Supabase dependencies, no Razorpay code, no visual redesign, no deletion of original user data.

## 10. Recommended next milestone

**Review & approve P1**, then begin **P2 — payment/subscription foundation**: apply `supabase/proposed/0001_payments.sql` to a user-approved Supabase project, server APIs (`app/api/*`) with RLS deny-by-default, HMAC-signed installation entitlements, webhook idempotency — per `docs/architecture/P0-MIGRATION-REPORT.md`.
