# P1 Review Fixes — Multi-tab Concurrency & Storage Recovery

**Branch:** `arch/local-first` · **Date:** 5 Dec 2026 · **Status:** fixes complete, awaiting final P1 sign-off · **Deployed:** no

---

## A. Multi-tab concurrency

**Problem:** each tab mutated from its own in-memory snapshot, so two tabs could both pass validation against the same stale balance and overspend the wallet.

**Fix — three cooperating layers:**

1. **Intent-based commits** (`commitTrade` in `lib/persistence.ts`): a mutation is now an *intent* (side + order + ids), never a precomputed balance. Inside **one IndexedDB rw transaction**, the wallet and holdings are **re-read fresh**, the trading engine validates and applies against *that* state, and all writes (wallet, holdings, ledger append, order/reward) commit atomically. Stale tab state physically cannot reach the database.
2. **Exclusive cross-tab lock:** commits run under `navigator.locks.request("investiq.portfolio", { mode: "exclusive" })` (Web Locks API). Same-realm environments fall back to an in-process chain; even without either, the single rw transaction is serialized by the browser against all other rw transactions on the same stores.
3. **Convergence:** after every successful commit/reset the writer **broadcasts** (`BroadcastChannel "investiq.portfolio"`, with a `storage`-event fallback on the mirror key). Other tabs re-read the authoritative DB; a `stateVersion` guard drops any read that raced a local commit, so tabs never apply stale reads. All tabs end on the same balance (verified in-browser without reload).

Idempotency: intents carry business ids; a replayed id is detected inside the transaction and returns the fresh state as a no-op (`duplicate: true`).

## B. IndexedDB failure & legacy mirror recovery

**Problems:** degraded mode silently trusted the localStorage mirror (possibly older than the DB), allowed mutations against it, and gave no user-facing signal.

**Fix:**

- **IndexedDB is authoritative after migration.** The mirror is only ever *written* (best-effort, after successful commits) and *read for display* while storage is degraded — it is **never imported over existing DB data** (migration runs only when the wallet row is absent).
- **Degraded mode** (`loadPortfolioWithStatus`): if IndexedDB is inaccessible, storage status flips to `degraded`; a **warning banner** (`role="alert"` in `app-shell`, on every app page) explains that saving is paused and nothing was modified; **all financial mutations** (buy/sell/reward/reset) are blocked at both the provider and persistence layers with an explicit message (`STORAGE_DEGRADED_MESSAGE`).
- **Failure handling:** a rejected authoritative commit flips storage to `degraded` (further mutations blocked); the mirror is untouched in that state.
- **Recovery:** a successful load (page reload after storage heals) restores `ok` and re-enables mutations. Because failed commits are fully atomic, nothing partial ever needs undoing.
- **Reconciliation runbook** (documented process):
  1. Reload the page once storage is available — status returns to `ok` automatically.
  2. Settings → *Your data* → **Verify** replays the ledger and reports any mismatch.
  3. If IndexedDB is unrecoverable: the legacy key `investiq.portfolio.v1` is never deleted — recover it by clearing site data for InvestIQ (which removes the broken DB) and reloading; migration re-copies the untouched mirror.
  4. If a working session exists anywhere: **Export JSON** there and **Import** into the repaired session (validated, replace-mode, transactional).

---

## Verification (all run, no deploy)

| Check | Result |
|---|---|
| ESLint | **0 errors, 0 warnings** |
| TypeScript | **0 errors** |
| Vitest | **66/66** (58 previous + **8 new**) |
| Production build | **OK — 21/21 pages** |
| `qa/screenshot.mjs` | 18 routes + 3 interactions → **console: None 🎉** (incl. hydration) |
| `qa/a11y.mjs` | **18/18 no violations 🎉** |
| `qa/dup-check.mjs` | **OK** (1 order per double-click / 5 rapid clicks) |
| `qa/p1-check.mjs` | **12/12 OK 🎉** (migration, persistence, mirror, backup/restore) |
| **`qa/p1-multitab.mjs` (new)** | **8/8 OK 🎉** — both tabs hydrate; tab2 reconciles via broadcast *without* reload; simultaneous qty-28 buys → exactly one applied, both tabs converge to ₹601, no overspend, ledger holds exactly one order, 0 console errors |
| **`qa/p1-degraded.mjs` (new)** | **6/6 OK 🎉** — IndexedDB blocked → banner shown (simulator + settings), buy blocked with explicit message, display unchanged, mirror never written, 0 console errors |
| SSR reconciliation | `/`, `/dashboard`, `/portfolio` → ₹1,03,404 / ₹43,589 unchanged; SSR HTML contains no degraded banner |

### New tests (8)

**Concurrency:** simultaneous buy/buy → exactly one succeeds, wallet never negative, ledger/orders consistent, reconcile OK · concurrent buy/sell → both apply, holdings/cash/ledger consistent · duplicate intent (concurrent + sequential replay) → applied exactly once · stale-tab intent re-validated against fresh rows → rejected.

**Storage:** mirror `setItem` throwing → commit still succeeds · `indexedDB` undefined → degraded display from mirror, mutations blocked, mirror byte-identical, recovery migrates correctly · DB read failure → stale mirror shown read-only, **recovery returns the newer DB data (mirror never imported)**, commits resume · failed commit → degrades, blocks, recovers on successful load · mirror heals after a previously broken write.

## Remaining limitations (accepted)

1. **Recovery requires a reload** — no in-place auto-retry loop; the banner instructs the user (simple, predictable).
2. Degraded display may show a *stale* mirror (read-only, clearly bannered, zero writes) when the DB exists but cannot be read.
3. Cross-tab sync uses BroadcastChannel + storage events — instant in modern browsers; a tab that misses both messages still converges on its next load (DB is authoritative).
4. `importAll` replaces in one transaction but does not broadcast (Settings reloads the page after restore; other tabs converge on their next load/commit).
5. Single-writer Web Locks are per-origin; embedded webviews with disabled Web Locks rely on layer 1+3 (still safe, just lock-free).

## Final P1 status

**Ready for sign-off.** Both review issues are implemented, tested at unit and browser level, and all previous behaviour (58-test baseline, QA suite, SSR/hydration) remains green. No production deploy was made; P2 remains untouched pending your approval.
