# InvestIQ — M1: Pre-Repair Engineering Audit

**Scope:** repository inspection before any architectural change (frontend architecture,
routes/components, Supabase config, auth, schema/migrations, localStorage, virtual trading,
academy/quiz, Razorpay status, Vercel env, tests/build scripts).
**Status:** audit complete — repair plan defined in §11. Companion docs: `LAUNCH-AUDIT.md`,
`LAUNCH-CHECKLIST.md`.

---

## 1. Frontend architecture

- **Stack:** Next.js 16 (App Router) + TypeScript, Tailwind CSS 4, shadcn/ui (Base UI),
  `motion` 15, `lucide-react`, `recharts`, `lightweight-charts` v5, Web Audio SFX.
- **Rendering model:** every route is a client component (`"use client"`). **There is no server
  rendering of business logic, no Server Actions, and no API routes anywhere in the repo.**
  `app/(app)/layout.tsx` renders `<PortfolioProvider>` → `<AppShell>`; all product pages read
  shared state through React context.
- **State:** one context (`components/providers/portfolio-provider.tsx`) holds the virtual
  portfolio (cash, holdings, transactions) with a `useSyncExternalStore`-style subscription over
  a module store, persisted to `localStorage` under `investiq.portfolio.v1`.
  Sound preferences live under `investiq.sound.enabled`.
- **Styling/design system:** dark-first tokens in `app/globals.css` (bg `#0a0c0b`, primary
  `#10df8e`, radius 0.75rem…); components under `components/{ui,layout,landing,dashboard,
  simulator,academy,auth,brand,motion}`. No design-system issues found; no redesign warranted.

## 2. Routes

| Group | Routes | Notes |
|---|---|---|
| Marketing/legal (public) | `/`, `/features`, `/pricing`, `/about`, `/contact`, `/privacy`, `/terms`, `/refund-policy` | Server components wrapping client sections; metadata per page |
| Auth (demo only) | `/sign-in`, `/sign-up` | **UI only — no credential handling, no session** |
| Product (noindex) | `/dashboard`, `/portfolio`, `/simulator`, `/academy`, `/journal`, `/challenges`, `/settings` | Gated only by layout; no real session guard |

Build output: **19 routes** (18 audited by QA +404). All 18 return 200 in production
(`https://investiq-sigma.vercel.app`).

## 3. Components inventory (by area)

- **Layout:** `app-shell` (sidebar/topbar/mobile nav), `page-hero`, `logo`.
- **Landing:** `hero`, `hero-chart` (lightweight-charts), `simulator-preview`,
  `features-grid`, `pricing`, `cta`, `trust`, `footer`, `navbar`.
- **Dashboard:** `equity-chart` (recharts), `allocation-chart`, `sparkline`, `academy-progress`,
  `journal-preview`, `challenge-list`.
- **Simulator:** `market-table`, `chart-panel`, `order-ticket`, `positions-table`.
- **Providers:** `portfolio-provider` (virtual trading engine), `sound-provider` (opt-in SFX).
- **UI kit:** 11 shadcn components (`button`, `card`, `input`, `badge`, `tabs`,
  `progress`, `separator`, `skeleton`, `sonner`, `switch`, `tooltip`).

## 4. Supabase configuration

**None.** No `supabase/` directory, no `@supabase/*` packages, no migration files, no environment
variables. The connected Supabase app is not yet bound to this project. §9 defines the plan.

## 5. Authentication

**None.** No auth library, no session cookies, no user tables. `sign-in`/`sign-up` are demo
forms that disclose “not yet connected”. Any data a visitor “creates” is device-local only.

## 6. Schema / migrations

**None exist** (consequence of §4/§5). Target schema is specified in `M4-SUPABASE-PLAN.md`.

## 7. localStorage usage

| Key | Owner | Contents | Trust level |
|---|---|---|---|
| `investiq.portfolio.v1` | `portfolio-provider` | `{cash, holdings, transactions}` | **Fully client-controlled — balances/transactions can be edited in DevTools; acceptable only because everything is clearly simulated and no entitlement depends on it today.** |
| `investiq.sound.enabled` | `sound-provider` | `boolean` | Client preference — fine |

No cookies, no `sessionStorage`, no third-party storage.

## 8. Virtual trading engine (current behaviour)

Implemented entirely in `portfolio-provider.tsx`:

- **Buy:** validates integer qty > 0, price > 0, cash ≥ qty×price; recomputes weighted-average
  buy price (2 dp); prepends a `buy` transaction; state swapped as a single object
  (client-side atomic).
- **Sell:** validates qty > 0 and qty ≤ held; credits proceeds; **missing price > 0 check**;
  realised P&L is **not computed or stored** (repair: `lib/trading.ts`, M5).
- **Ledger:** transactions are append-only in practice (no edit/delete path), but the **seed
  ledger did not replay to the seed holdings** (demo gap — fixed in M2, see
  `M2-CONSISTENCY.md`… numbers in §11).
- **Reset:** `reset()` restores the seed state from `lib/sample-data.ts`.
- **Hydration:** `SERVER_SNAPSHOT` guarantees server HTML = first client render; localStorage
  state applies after hydration via `useSyncExternalStore` (no `suppressHydrationWarning`).

## 9. Academy / quiz

- Modules, lessons, quiz questions and **progress values are static** in
  `lib/sample-data.ts` (fixed `progressPct`/`status` per module — no progress store exists).
- Quiz scoring runs client-side in component state; **nothing is persisted** (reload resets
  the session). The page itself discloses that cross-device progress sync ships with the
  full academy release.
- Journal compose flow is likewise **in-memory only** (`useState` in `journal/page.tsx`) —
  entries vanish on navigation away. Challenges are static sample rows (no start/claim flow).

## 10. Razorpay status

- **No Razorpay SDK, no keys, no order/subscription APIs, no webhooks** anywhere in the repo or
  Vercel env.
- UI readiness only: `/pricing` + landing pricing block describe plans, **subscription renewal
  copy is conditional** on Razorpay Subscriptions being live (post-launch wording, per
  `LAUNCH-AUDIT.md`); upgrade buttons are disabled and disclosed.
- **Conclusion:** architecture-ready, zero payment functionality implemented — nothing to
  approve yet; approval gates listed in `LAUNCH-CHECKLIST.md` §3.

## 11. Vercel environment & scripts

- **Env:** only `NEXT_PUBLIC_SITE_URL` (inlined at build; redeploy required on change).
  Project `investiq` (`prj_Ay3dJdDsplXJy1cQPny5ohemhqF0`), prod `https://investiq-sigma.vercel.app`.
- **Scripts:** `dev`, `build`, `start`, `lint` only — **no test runner** (M6 adds one).
- **QA tooling:** `qa/screenshot.mjs` (18 routes × 2 viewports + console + interactions),
  `qa/a11y.mjs` (axe on 18 routes); devDeps `playwright@1.65.2`, `@axe-core/playwright`.
- **Gates (last run):** lint 0 errors/0 warnings · `tsc` 0 · build 19 routes · screenshots
  console-clean · axe 18/18 clean · reduced-motion + overflow sweeps clean.

## 12. Demo-data inconsistency — source map (M2 input)

| Value seen | Source of truth today | Problem |
|---|---|---|
| Dashboard **₹1,18,450** | hardcoded `performanceStats.totalValue` (`lib/sample-data.ts:361`) + `hero.tsx:21/184`, `hero-chart.tsx:171`, `portfolioHistory` base (`:190`) | Static string unrelated to holdings/cash |
| Holdings total **₹2,52,903** | sum of `portfolioHoldings` qty×currentPrice (6 positions, cost ₹2,47,888) | ≠ dashboard value |
| Virtual cash **₹41,550** | hardcoded `performanceStats.virtualBalance`; **but** provider seeds `INITIAL_VIRTUAL_BALANCE = ₹1,00,000` → sidebar shows ₹41,550 while portfolio cash is ₹1,00,000 | Two different cash values in one product |
| `allocation` | hardcoded percentages (Banking 31%, Cash 6%…) | Doesn’t match any holdings set |
| Seed ledger (7 tx) | hand-written; buys don’t replay to seed holdings; no deposit row | Ledger ↔ holdings ↔ cash all disagree |

**Repair decision (M2):** one canonical state = **replay of a regenerated sample ledger**
(deposit ₹1,00,000 → buys → sells → rewards/dividend), marked to the sample market snapshot;
every displayed value (dashboard, sidebar, hero, preview, charts, allocation, history) derives
from it. Details in `M2-CONSISTENCY.md`.

## 13. Test coverage

**Zero unit tests** (no runner configured). Existing verification is E2E-ish only
(screenshot/a11y scripts + build/lint/tsc gates). M6 adds a test runner and unit tests for
`lib/trading.ts` (cash, order validation, quantities, average price, realised/unrealised P&L,
ledger replay identities).

---

### Repair plan (milestones)

1. **M2** — regenerate sample ledger, derive all portfolio surfaces from one replayed state
   (this document + `M2-CONSISTENCY.md`).
2. **M3** — re-verify public pages/disclosures post-M2; refresh `LAUNCH-CHECKLIST.md`.
3. **M4** — Supabase migration plan + baseline schema/RLS SQL (`M4-SUPABASE-PLAN.md`,
   `supabase/migrations/`).
4. **M5** — extract pure trading engine to `lib/trading.ts`; provider becomes a thin
   localStorage adapter; sell price validation + realised P&L added.
5. **M6** — test runner + unit tests for the engine; full QA gates.
