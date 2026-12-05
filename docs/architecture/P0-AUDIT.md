# InvestIQ — P0: Architecture Audit & Proposed Architecture

**Date:** 4 Dec 2026 · **Branch:** `arch/local-first` · **Status:** audit complete — no application code modified
**Decision adopted:** Local-First Application + Lightweight Supabase Backend (payments only) + Razorpay + external market-data provider.

---

## 1. Repository audit findings

### 1.1 Framework & runtime

| Finding | Evidence |
|---|---|
| **Next.js 16.5 (App Router) + React 19 + TypeScript**, Tailwind 4, shadcn/Base UI | `package.json` |
| **Pure browser web app** — no Tauri, no PWA manifest, no service worker | `public/` has only svgs; no manifest/SW wiring in `next.config.ts`/`app/layout.tsx` |
| **Every route is a client component** (`"use client"`); **zero server runtime**: no `app/api/*`, no Server Actions, no middleware | repo scan |
| Deployed via **Vercel CLI** (`vercel deploy --prod`); **no git↔Vercel integration** — pushing branches cannot affect production | `.vercel/project.json` has no git provider config; all deploys were manual CLI |
| Tests: **vitest 34** (`lib/*.test.ts`) + Playwright QA scripts (`qa/screenshot.mjs`, `qa/a11y.mjs`, `qa/dup-check.mjs`) | `package.json` scripts |

**→ Correct local database: IndexedDB via Dexie** (browser app). Dexie is compatible with the stack (plain client-side TS, lazy-init safe under SSR), provides real transactional atomicity (unlike `localStorage`), schema versioning and migrations. No Tauri ⇒ no SQLite.

### 1.2 Persistence implementation (current)

| Store | Key | Contents | Written by | Problem |
|---|---|---|---|---|
| `localStorage` | `investiq.portfolio.v1` | `{cash, holdings, transactions}` — wallet, orders, ledger, avg prices, realised P&L | `portfolio-provider.tsx` (module store + `useSyncExternalStore`) | Single JSON blob: **no atomicity** (crash mid-write corrupts), no schema versioning, no queryability, tab-race prone, size-limited |
| `localStorage` | `investiq.sound.enabled` | `boolean` sound preference | `lib/sfx.ts` | Fine as-is (tiny preference) — may stay `localStorage` |
| **Session-only (`useState`)** | — | **Academy progress** (overlay state), **quiz attempts/scores**, **journal entries**, notifications toggle | `academy/page.tsx`, `lesson-view.tsx`, `journal/page.tsx`, `settings/page.tsx` | **Lost on reload** — violates “resume after restart” |
| Static demo | `lib/sample-data.ts` | Seed ledger replay → seed state; modules/quizzes/challenges/journal seeds; market snapshot | imported by 22 files | Works; must be **preserved**, imported as seed — never deleted |

Hydration is safe today (server snapshot = first client render; no `suppressHydrationWarning`) — the Dexie layer must preserve this pattern (lazy client-only open, keep `SERVER_SNAPSHOT` semantics).

### 1.3 Supabase dependencies

**None in runtime code.** No `@supabase/*` packages, no env vars, no code references. Supabase exists only as:
- connected app (credentials available to the agent),
- planning docs: `M4-SUPABASE-PLAN.md` + `supabase/migrations/0001_init.sql` — ⚠ **these proposed storing wallets/holdings/ledger/journal/academy in Supabase and are now SUPERSEDED by the local-first decision** (banners added this milestone),
- `LAUNCH-CHECKLIST.md` §7 (updated to payment-only scope).

### 1.4 localStorage usage (complete)

Exactly two keys (§1.2) plus privacy-page copy that documents them (`app/privacy/page.tsx`). No cookies, no `sessionStorage`.

### 1.5 Demo-data dependencies (22 files)

`lib/sample-data.ts` consumers: all 8 product pages (dashboard, portfolio, simulator, academy, journal, challenges, + settings via provider), landing (hero, hero-chart, market-ticker, simulator-preview, academy-preview), app-shell, order-ticket, equity/allocation charts, `lib/candles.ts`, `lib/trading.ts` (types + seed replay), `lib/academy.ts` (types), both test files.
**Implication:** demo seed stays the *initial content* of the local DB; market snapshot remains the `SimulatedSnapshotProvider` until P4.

### 1.6 Payment-related code (all UI/copy, zero functionality)

| Area | State |
|---|---|
| `app/pricing`, `components/landing/pricing` | Plans ₹50/mo · ₹499/yr; **Upgrade buttons `disabled` + disclosed** (“after payment account approval”) |
| `app/(app)/subscription` | “Razorpay checkout will be enabled after payment account approval”, disabled |
| `app/terms`, `refund-policy`, `privacy`, `contact` | Renewal/refund disclosures conditioned on billing going live; sub-processor list forward-looking |
| Razorpay SDK / keys / orders / webhooks | **Absent everywhere** (no secrets in repo, env, or GitHub) |
| Server endpoints | **None exist** — P2 creates the first server code (`app/api/*`) |

### 1.7 Current data-flow (as-built)

```
UI (22 demo-data files) ──imports──► lib/sample-data.ts (seed replay via lib/trading.ts)
        │
        ▼
portfolio-provider (module store, atomic in-memory swap)
        │ persist/load (no versioning, no atomicity)
        ▼
localStorage investiq.portfolio.v1

Sound: lib/sfx.ts ◄──► localStorage investiq.sound.enabled
Academy/Journal/Settings: useState only — volatile
Supabase: (none)   Payments: (none)   Market data: static snapshot in lib/sample-data.ts
```

### 1.8 Key risks if unchanged

1. User data loss (session-only academy/journal; single-blob wallet corruption risk).
2. No path to revenue (no server, no payment verification, no entitlements).
3. Supabase plan as previously drafted would have violated the new architecture (financial activity in cloud) — now superseded.
4. localStorage cannot support required integrity (atomicity, reconciliation, migrations).

---

## 2. Updated architecture diagram

```
┌─────────────────────────────────────────────────────────────────────────┐
│  CLIENT (browser/PWA) — InvestIQ Next.js app                           │
│                                                                         │
│  ┌───────────────────────────────┐   ┌───────────────────────────────┐  │
│  │  LOCAL DATABASE (IndexedDB/   │   │  UI layer (unchanged design)  │  │
│  │  Dexie) — PRIMARY USER DATA   │◄──│  pages/components (22 demo-   │  │
│  │  wallet · orders · holdings   │   │  data consumers keep working) │  │
│  │  immutable ledger · academy   │   └──────────────┬────────────────┘  │
│  │  quizzes · rewards · journal  │                  │                   │
│  │  watchlist · notes · challs.  │   ┌──────────────▼────────────────┐  │
│  │  settings · meta(schema ver,  │   │  ENGINE (pure, tested)        │  │
│  │  installationId) · backups    │   │  lib/trading.ts · lib/academy │  │
│  └──────────────┬────────────────┘   │  single source of truth for   │  │
│                 │ export/import      │  all portfolio/quiz math      │  │
│                 │ (JSON, versioned)  └──────────────────────────────┘  │  │
│  ┌──────────────▼────────────────┐   ┌──────────────────────────────┐  │
│  │ MARKET DATA PROVIDER          │   │ ENTITLEMENT CLIENT           │  │
│  │ abstraction: quotes/history/  │   │ installationId + signed token│  │
│  │ status/timestamp/cache/stale  │   │ offline validate · periodic  │  │
│  │ impl#1: SimulatedSnapshot     │   │ revalidate · restore flow    │  │
│  └──────────────┬────────────────┘   └──────────────┬───────────────┘  │
└─────────────────┼───────────────────────────────────┼──────────────────┘
                  │ internet only when needed        │ HTTPS (signed
                  ▼                                   │  tokens only)
   ┌──────────────────────────────┐   ┌───────────────▼──────────────────┐
   │ Licensed market-data provider│   │ SUPABASE (LIGHTWEIGHT, payments) │
   │ (P4 — not yet selected)      │   │  payment_orders · subscriptions  │
   └──────────────────────────────┘   │  entitlements · webhook_events   │
                                      │  payment_customers               │
                                      │  RLS: no direct client writes    │
                                      │  service-role + webhook only     │
                                      └───────────────┬──────────────────┘
                                                      │ server-side only
                                      ┌───────────────▼──────────────────┐
                                      │ NEXT.JS API ROUTES (P2)          │
                                      │ create-order · verify-signature  │
                                      │ entitlement-issue/validate       │
                                      │ webhook receiver (idempotent)    │
                                      └───────────────┬──────────────────┘
                                                      │ secrets stay here
                                      ┌───────────────▼──────────────────┐
                                      │ RAZORPAY (exclusive gateway)     │
                                      │ Checkout · signatures · webhooks │
                                      │ renewals/cancel/fail/refund      │
                                      └──────────────────────────────────┘
```

**Hard boundaries**
- Personal data (portfolio, ledger, academy, journal, notes, watchlist, challenges, settings) → **device only**.
- Supabase → **payment records + entitlements only**; the client can never grant itself premium (HMAC-signed entitlements issued server-side after verified payment/webhook).
- Razorpay secrets → server env only; client callbacks are never proof of payment.
- Market data → external provider, cached client-side, **never** written to Supabase.

---

## 3. Local database schema (Dexie / IndexedDB) — proposed for P1

DB name: `investiq` · single versioned schema; **all migrations additive** (never drop user data).

```ts
// lib/local-db.ts (P1)
const db = new Dexie("investiq") as Dexie & {
  meta: Table<MetaRow, string>;
  wallet: Table<WalletRow, string>; // single row "main"
  transactions: Table<TxnRow, number>; // append-only, ++seq
  orders: Table<OrderRow, number>;       // ++seq
  holdings: Table<HoldingRow, string>;   // PK symbol
  academy: Table<AcademyRow, string>;    // PK moduleId
  quizAttempts: Table<QuizAttemptRow, number>; // ++id
  rewards: Table<RewardRow, number>;     // ++id
  journal: Table<JournalRow, string>;    // PK id
  watchlist: Table<WatchRow, string>;    // PK symbol
  notes: Table<NoteRow, number>;         // ++id
  challenges: Table<ChallengeRow, string>;// PK id
  settings: Table<SettingRow, string>;   // PK key
  backups: Table<BackupRow, number>;     // ++id, metadata only
};

db.version(1).stores({
  meta: "key",
  wallet: "id",
  transactions: "++seq, id, type, symbol, createdAt",
  orders: "++seq, id, symbol, side, createdAt",
  holdings: "symbol",
  academy: "moduleId",
  quizAttempts: "++id, moduleId, createdAt",
  rewards: "++id, source, createdAt",
  journal: "id, date, symbol",
  watchlist: "symbol",
  notes: "++id, symbol, createdAt",
  challenges: "id",
  settings: "key",
  backups: "++id, createdAt",
});
```

| Table | Key columns | Integrity rules |
|---|---|---|
| `meta` | `schemaVersion`, `installationId`, `seededAt`, `migratedFromLocalStorageAt` | installationId = UUIDv4, generated once |
| `wallet` | `id:"main"`, `cash`, `coins`, `updatedAt` | `cash >= 0`; updated **only inside** engine transactions |
| `transactions` | `++seq`, `id`, `type(deposit/buy/sell/reward/dividend)`, `symbol?`, `qty?`, `price?`, `amount`, `realisedPnl`, `description`, `createdAt` | **append-only** — no update/delete API; corrections = compensating rows |
| `orders` | `++seq`, `id`, `symbol`, `side`, `qty`, `price`, `status`, `createdAt` | one row per executed trade (fills) |
| `holdings` | `symbol`, `qty>0`, `avgBuyPrice>0`, `currentPrice`, `dayChangePct`, `updatedAt` | qty/avg written only by engine in same tx as wallet+ledger |
| `academy` | `moduleId`, `progressPct`, `status`, `completedAt?` | unlock rule from `lib/academy.ts` |
| `quizAttempts` | `moduleId`, `answers[]`, `score`, `pct`, `passed`, `createdAt` | graded via `gradeQuiz()` (server answer keys later if needed) |
| `rewards` | `source(quiz/challenge)`, `refId`, `coins`, `cash?`, `createdAt` | each reward also writes a `transactions` row (same tx) |
| `journal` | `id`, `date`, `symbol`, `title`, `thesis`, `emotion`, `tags[]` | user-owned only, local |
| `watchlist` / `notes` | `symbol`, content, timestamps | local |
| `challenges` | `id`, `status`, `progressPct`, `startedAt`, `completedAt?` | definitions stay in code |
| `settings` | `key`, `value` | sound pref, theme, notification prefs |
| `backups` | `createdAt`, `schemaVersion`, `byteSize` | export metadata (exports themselves are user files) |

**Integrity mechanisms**
1. **Atomic buy/sell:** one Dexie `db.transaction("rw", [wallet, holdings, transactions, orders], fn)` — IDB rolls back everything on failure/crash ⇒ *a failed buy can never partially update state* (replaces today’s non-transactional JSON write).
2. **Single source of truth for calculations:** `lib/trading.ts` (already pure + unit-tested) becomes the ONLY code that computes cost basis, MV, P&L, allocation; DB stores facts (qty, prices, amounts), derived values are computed on read.
3. **Wallet reconciliation:** `reconcile(wallet, holdings, transactions)` recomputes cash from the ledger and flags drift (used by tests, backup/restore validation, and a Settings → “Verify data” action).
4. **Schema versioning:** `meta.schemaVersion` + Dexie `version(n)` migrations; each migration runs in a transaction, is additive, and is covered by fixture tests.
5. **Backup/restore:** JSON export `{schemaVersion, exportedAt, tables:{…}}` via Settings; import validates version + required rows before a **transactional** restore; existing data is never overwritten silently (import asks before replacing).
6. **Migration from current state (safe, non-destructive):** see `P0-MIGRATION-REPORT.md` §2 — copy `investiq.portfolio.v1` → Dexie, keep the localStorage key untouched as a rollback backup.

---

## 4. Supabase payment schema (proposed for P2) — payments only

Full draft: `supabase/proposed/0001_payments.sql`. Scope:

| Table | Purpose | Client access |
|---|---|---|
| `payment_customers` | `installation_id` ↔ minimal refs (razorpay_customer_id, optional email) | none direct (service role) |
| `payment_orders` | server-created order/subscription attempts: amount, currency, status | none direct |
| `subscriptions` | razorpay subscription id, plan, status, period, cancel_at_period_end | none direct |
| `entitlements` | `installation_id` PK, plan, valid_until, source_event, jti | read via `validate_entitlement(installation_id, token)` RPC only |
| `webhook_events` | **`event_id` PK** — idempotency ledger (payload, processed_at) | none direct |

**RLS:** enabled on every table with **zero client policies** (writes: service role via webhook/API; reads: only through the signing-key-checked RPC). The client cannot self-grant premium: entitlement rows are written only after server-side signature verification of Razorpay payloads.

**Not in Supabase (per decision):** portfolios, transactions, wallets, holdings, journal, academy, quiz history, prices — the previously drafted `supabase/migrations/0001_init.sql` is marked SUPERSEDED and must not be applied.

**Entitlement model (installation-based, no cloud account)**
1. `installationId` generated at first run, stored in `meta`.
2. Client asks **our API** to create a Razorpay order/subscription *for that installationId*.
3. Razorpay Checkout completes → client calls verify endpoint; **server** validates HMAC signature + amount/currency/status.
4. Webhook (source of truth) → idempotent insert into `webhook_events` → upsert `entitlements` with `valid_until`.
5. Server issues a **signed entitlement token** (HMAC-SHA256 over `{installationId, plan, valid_until, jti}` with `ENTITLEMENT_SIGNING_SECRET`).
6. Client stores the token locally (with the installation), validates signature + expiry **offline** on load, and periodically revalidates via `GET /api/entitlement` (and on every payment event). Local `isPremium=true` booleans are never trusted — the token is verified cryptographically and can be revoked server-side.
7. **Device change / reinstall:** documented recovery = “Restore purchase” flow → email receipt proof + Razorpay customer lookup (or manual support claim) → server re-issues the entitlement token to the new installationId. No portfolio/journal ever leaves the device.
8. Renewal/cancellation/expiry/failure/refund are driven purely by webhooks updating `subscriptions` + `entitlements` (client learns via revalidation).

**Server env (documented, values NEVER in repo/GitHub/`NEXT_PUBLIC_*`):**
`RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `ENTITLEMENT_SIGNING_SECRET`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `RAZORPAY_PLAN_ID_MONTHLY`, `RAZORPAY_PLAN_ID_YEARLY` — plus existing `NEXT_PUBLIC_SITE_URL`.

---

## 5. Market-data provider abstraction (P4 design, no implementation in P0)

```ts
interface MarketDataProvider {
  getQuotes(symbols: string[]): Promise<Quote[]>;         // price, prevClose, changePct, timestamp, isSimulated
  getHistory(symbol: string, range: HistoryRange): Promise<Candle[]>; // timestamped sessions
  getMarketStatus(): Promise<MarketStatus>;               // open/closed/pre-open + session + timestamp
  readonly providerId: string;                            // e.g. "simulated-snapshot" | "licensed-x"
}
```
- **Impl #1 (today):** `SimulatedSnapshotProvider` wrapping `lib/sample-data.ts` + `lib/candles.ts`, timestamped with `SAMPLE_SNAPSHOT_*` and labelled simulated everywhere (current behaviour preserved).
- **Caching:** in-memory + IndexedDB (`settings`/dedicated cache rows) with TTL; **no Supabase writes, ever**.
- **Stale detection:** every quote carries `timestamp`; UI shows “prices as of …” and an outdated banner when age > threshold or market closed — existing “Sample snapshot · 3 Dec 2026, 3:30 PM IST” pattern generalised.
- **Licensing gate:** `isSimulated` stays `true` until a licensed provider is connected (P4 selection is a user decision — see blockers).

---

## 6. UX mapping (architecture must not feel offline-limited)

| Requirement | How satisfied |
|---|---|
| Open without registering | no auth anywhere; app boots straight into local DB |
| Start Academy immediately / trade / journal / resume after restart | P1 persistence for all of the above (today: session-only → fixed) |
| Export & back up | JSON export/import (Settings) |
| Only online features request internet | market quotes (when licensed) + payment flows only |
| Explain unavailable/outdated prices | provider timestamps + stale banner (labelled simulated today) |

---

## 7. Infrastructure cost implications

| Item | Cost now (P0–P1) | Cost after P2–P3 |
|---|---|---|
| Local DB (IndexedDB/Dexie) | **₹0** (client-side) | ₹0 |
| GitHub | ₹0 | ₹0 |
| Vercel (Hobby) | **₹0** (current plan) — API routes + webhooks fit Hobby limits at early scale (verify limits if traffic grows) | ₹0–low |
| Supabase (Free tier) | ₹0 (not yet used) | **~₹0** — payment tables are a few KB; free tier ample (confirm current tier limits) |
| Razorpay | ₹0 (not activated) | **per-transaction pricing only** (≈2% + GST is typical for Indian payments — *confirm current Razorpay rate*); no fixed monthly fee expected |
| Market data (P4) | ₹0 (simulated snapshot) | **TBD — licensed provider pricing is a decision/blocker** |
| Domain | — | registrar pricing (checklist §3) |
| **Total fixed infra** | **≈₹0/month** | **≈₹0/month fixed + Razorpay % + optional market-data subscription** |

---

## 8. Remaining blockers (P0 view)

1. **Razorpay account + KYC** (needs entity info — `LAUNCH-CHECKLIST` §1/§5.7) before P3; test-mode can start once account exists.
2. **Supabase project creation** for InvestIQ (checklist §7 — the only existing project is unrelated `bharatbite`).
3. **Market-data licensing selection + budget** (P4) — until then everything stays labelled simulated.
4. **Legal/business inputs** (checklist §1–§5) — pricing TATs, refund commitments, jurisdiction.
5. **Domain** (optional now; required for production emails/checkout URLs).

## 9. What was NOT changed in P0

No application code, no schema application, no deployments. `master` and production remain exactly as verified at `7b92795`. Superseded planning docs received warning banners only (documentation safety, see migration report).
