# InvestIQ — Final Report: Pre-Launch Engineering Audit & Repair

**Date:** 4 Dec 2026 · **Prod:** https://investiq-sigma.vercel.app (deployed, verified)
**Commits this engagement:** `329b640` (M1) → `d22c3ba` (M2) → `d19be15` (M3/M4) → `83826d0` (M5/M6)
**Gate status:** lint 0/0 · tsc 0 · **tests 22/22 (new)** · build 19 routes · screenshots 18 routes × 2 viewports console-clean · axe 18/18 clean · prod spot-check: 0 stale numbers, derived values live.

---

## 1. Genuinely functional

| Area | Evidence |
|---|---|
| **Full frontend app** | 19 routes; all 18 audited pages 200 in prod; navigation, mobile menu, tabs, compose flows all exercised by QA scripts |
| **Virtual trading engine** (`lib/trading.ts`) | Cash availability, integer-qty & positive-price validation, insufficient-funds/held guards, weighted-average cost, realised P&L on sells, atomic state swap, ledger append per balance change — **22 unit tests** |
| **One consistent demo state** | Sample ledger replayed → cash ₹43,589 + holdings ₹59,815.25 = **₹1,03,404.25**; identity verified numerically (`M2-CONSISTENCY.md`) and by regression tests |
| **Derived UI everywhere** | Dashboard stat cards, top holdings, recent activity, allocation donut, equity-chart endpoint, sidebar cash, hero, hero-chart label, simulator preview — all read the same state; **zero hardcoded portfolio totals remain** (grep-verified) |
| **Persistence & reset** | `investiq.portfolio.v1` (localStorage), settings reset restores exact seed; server HTML = first client render (no hydration suppression anywhere) |
| **Accessibility & motion** | axe 18/18; reduced-motion honored via deferred `useReducedMotion`; SFX opt-in, never autoplay |
| **QA tooling** | `qa/screenshot.mjs` (console + 3 interactions), `qa/a11y.mjs`, `npm test` |
| **Deploy pipeline** | `npx vercel deploy --prod --yes`; env: `NEXT_PUBLIC_SITE_URL` only |

## 2. Demo-only (simulated by design, clearly labelled)

- **Market data** — static snapshot *3 Dec 2026, 3:30 PM IST*; `SIMULATION_DISCLAIMER` on every market/portfolio surface; `market_snapshots.source` column planned to flip only with licensed data.
- **Academy** — static sample progress (modules 1–3 preview); quiz scoring in-session; cross-device sync disclosed as “full release”.
- **Journal / challenges** — journal compose works but is session-only; challenges are static rows.
- **Auth** — sign-in/sign-up UIs, no credential handling, disclosure present.
- **Subscription UI** — disabled, renewal copy conditional on Razorpay activation (verified across pricing/terms/refund/contact).
- **Wallet** — client-side localStorage; DevTools edits possible — acceptable *only* while everything is labelled simulated (this is the #1 thing the backend migration removes).
- **Game stats** — rank percentile “vs. other demo learners”, IQ coins; win rate 67% / 9 trades now derived from the sample ledger.
- **Contact** — SLAs “Channel opens at launch”; no addresses/phones published (nothing invented).

## 3. Repaired (this engagement)

| # | Problem | Fix |
|---|---|---|
| 1 | **Three portfolio values:** dashboard ₹1,18,450 vs holdings ₹2,52,903 vs cash ₹41,550 (sidebar) while the portfolio actually held ₹1,00,000 | Single source: regenerated 13-row ledger (incl. ₹100,000 deposit) replayed through `lib/trading.ts`; every surface derives → total **₹1,03,404.25 = ₹43,589 cash + ₹59,815.25 MV** |
| 2 | Hardcoded totals in `hero.tsx`, `hero-chart.tsx`, `portfolioHistory`, `performanceStats`, `allocation` | All derived; history ends exactly at current total; allocation computed per sector + cash |
| 3 | Sidebar showed `performanceStats.virtualBalance` (₹41,550) while provider seeded ₹1,00,000 | Sidebar + dashboard + portfolio read live `usePortfolio()` |
| 4 | **Sell had no price > 0 check** | `validateOrder` enforces it for both sides (regression-tested) |
| 5 | Realised P&L never computed | Engine computes per sell (seed: **+₹649.25**); shown in trade confirmation message |
| 6 | Seed ledger didn’t replay to seed holdings (no deposit row; “bought 8” vs 20 held) | Ledger *is* the seed now — replay test guards it; new `deposit` transaction type in UI |
| 7 | Win rate 64% / “34 trades” unsupported by any ledger | Derived: 67% (2 of 3 sells won), 9 trades |
| 8 | Dashboard unrealised card always green | Sign-aware colours (also hero + preview) |
| 9 | Equity/allocation charts static on product pages | Both track live state (chart ends at live total) |
| 10 | Settings reset copy implied ₹1,00,000 cash | Reworded to “original sample portfolio (built from a ₹1,00,000 virtual deposit)” |
| 11 | Zero unit tests in repo | vitest + **22 tests** covering validation, avg price, P&L, replay identities, allocation |
| 12 | Audit doc claimed an academy localStorage store that doesn’t exist | `ENGINEERING-AUDIT.md` §9 corrected (nothing is persisted there) |

Full detail: `ENGINEERING-AUDIT.md` (M1), `M2-CONSISTENCY.md` (M2), `M4-SUPABASE-PLAN.md` (M4).

## 4. Requires user input (nothing invented — see `LAUNCH-CHECKLIST.md`)

1. **Legal identity:** entity name, registered address, support/billing/legal emails, phone, jurisdiction & governing law, tax/GST treatment, counsel review of Terms/Privacy/Refund.
2. **Domain:** purchase + DNS (`investiq.in` was deliberately *not* claimed anywhere).
3. **Supabase project:** create for InvestIQ — name, region (suggest `ap-south-1`), plan, DB password. *(Connected account holds only a paused `bharatbite` project — unrelated.)* Plus: migrate existing browser demo portfolios vs. seed-only on signup (seed-only recommended).
4. **Market-data licensing:** source, cost, attribution wording (`LAUNCH-CHECKLIST` §4).
5. **Razorpay:** account + business verification documents (§5 below).
6. **SLA targets & support hours** for Contact page (currently “Channel opens at launch”).

## 5. Blocks Razorpay approval

| Blocker | Status |
|---|---|
| Razorpay account & KYC (needs the legal entity from §4.1) | ❌ not started — **user action** |
| Website content required for review: pricing, refund/cancellation, renewal disclosures, contact, privacy (processor list) | ✅ **done and conditioned** (“Billing is not active yet…”, verified on pricing/terms/refund/contact) |
| Subscription product (₹50/mo, ₹499/yr) + webhook endpoint | ❌ needs backend: webhook verification writes `subscriptions`/`entitlements` — **M4 P3**, after P0–P2 |
| Live checkout flow | ❌ intentionally absent (nothing fabricated); gate remains “no live payments until approval” per standing instruction |

*Net: the only approval prerequisite outside our control is the user’s Razorpay account/KYC; the site-side disclosure surface is ready.*

## 6. Blocks production launch (real users, real money)

1. **No real backend** — no auth, no server authority; wallet is DevTools-editable localStorage (fine for labelled demo, disqualifying for real accounts). SQL + RLS baseline ready (`supabase/migrations/0001_init.sql`), **unapplied**.
2. **No accounts/persistence** — journal, progress, quiz vanish on reload; no cross-device story.
3. **Market data still sample** — must be licensed + relabelled before any user relies on prices.
4. **Entity/contact/domain missing** (§4) — a launched service must be contactable and legally identified.
5. **Payment infrastructure** (§5) — if Plus is part of launch.
6. **Operational basics not yet configured:** transactional email (auth confirmations), backups/PITR expectations, error monitoring — all follow from the Supabase/Vercel setup in P0.

## 7. Recommended next milestone

> **“P0+P1 — Identity”: create the InvestIQ Supabase project, apply `0001_init.sql`,
> wire real email auth + `profiles`, and persist journal & learning progress server-side
> (RLS-verified), with the demo wallet still client-side until P2.**

Why this first: it converts the biggest honesty gap (everything is session-only) into real
user value with the least risk — no money paths touched yet — and it is the strict
prerequisite for P2 (server wallet via `place_order` RPC) and P3 (Razorpay webhooks),
which in turn unlock §5/§6. The schema, RLS policies, RPC contracts and acceptance
criteria are already written in `M4-SUPABASE-PLAN.md` §8; applying them is one connector
call once the project exists.

**Sequence:** P0 project → P1 identity/progress/journal → P2 money engine (kill
client-trusted balances) → P3 Razorpay (after approval) → P4 licensed market data.

---

### Verification appendix (reproducible)

```bash
npm run lint && npx tsc --noEmit && npm test && npm run build
node qa/screenshot.mjs   # 18 routes × 2 viewports, console, 3 interactions
node qa/a11y.mjs         # axe on 18 routes
QA_BASE=https://investiq-sigma.vercel.app node qa/screenshot.mjs
```
