# InvestIQ — Iteration 2 Report: Data Integrity & Product Completion

**Date:** 4 Dec 2026 · **Prod:** https://investiq-sigma.vercel.app (deployed at `b7ef2c2`, verified)
**Repo vs deployment:** the repository is now connected to GitHub —
https://github.com/kbugga230209-png/investiq (branch `master`, default branch `master`).
Remote HEAD verified equal to local HEAD `7ceb455`. The live deployment was built from the
same working tree and re-verified after deploy (values, labels, dates, console, a11y all
match the repo state).

---

## 1. Bugs discovered

| # | Bug | Where |
|---|---|---|
| B1 | **Conflicting portfolio values:** portfolio page's four stat cards were gated behind `hydrated ? … : "—"`, so server HTML showed “—” for Total/Invested/P&L/Cash while homepage & dashboard showed ₹1,03,404 — three pages appeared to disagree | `app/(app)/portfolio/page.tsx` |
| B2 | **Order preview unavailable cash:** ticket showed `—` for Available cash/Holding until hydration; no pre-submit funds/holding checks (errors only after submitting); no duplicate-submit guard | `components/simulator/order-ticket.tsx` |
| B3 | Portfolio page recomputed invested/value/P&L with its **own inline reductions** instead of the shared engine | `portfolio/page.tsx` |
| B4 | Landing preview’s “% **overall**” actually displayed *unrealised-only* return | `simulator-preview.tsx` |
| B5 | Academy stats hand-typed and inconsistent: “Lessons completed **9 / 43**” (progress data derives 11), “86%”, “3,250” with no source | `academy/page.tsx` |
| B6 | **One shared 5-question quiz** served under every module’s title (“Quiz · {module}”) — no module-specific quizzes existed | `sample-data.ts`, `lesson-view.tsx` |
| B7 | Quiz completion granted **regardless of score**, and “Back to academy” called `onComplete` a **second time** (double-grant) | `lesson-view.tsx` |
| B8 | Completion claimed “**+150 IQ Coins added to your balance**” while the balance never changed; seed ledger shows ₹250 quiz rewards but runtime quizzes credited nothing | `lesson-view.tsx` |
| B9 | “**Lesson 1 of N**” implied lesson navigation/content — no per-lesson bodies exist (single generic reader) | `lesson-view.tsx` |
| B10 | Identical generic “Core idea” paragraph for all six modules | `lesson-view.tsx` |
| B11 | **Three timestamp sources:** `SAMPLE_SNAPSHOT_DATE` string, `Date.UTC(2026,11,3)` in candles, another in equity-chart labels | `candles.ts`, `equity-chart.tsx` |
| B12 | Future/misleading sample dates: challenge “Completed **4 Dec**” (after the 3 Dec snapshot), “Ends **28 Feb 2027**” | `sample-data.ts` |
| B13 | Journal and Academy pages had **no explicit sample-data label** (challenges/portfolio did) | `journal/page.tsx`, `academy/page.tsx` |
| B14 | No GitHub remote — “commit to GitHub” was not possible from this workspace as-is | `.git/config` — **resolved: remote added, `master` pushed and verified** |

## 2. Bugs fixed

- **B1 →** portfolio page now uses `lib/trading.ts` (`investedValue` / `marketValue` / `unrealisedPnl` / `portfolioTotal` / `overallReturn`) and renders stats unconditionally (server HTML = first client render; no hydration suppression). SSR now shows **₹1,03,404 on `/`, `/dashboard` and `/portfolio` alike**; Total-value sub-line carries the overall return.
- **B2 →** Available cash & Holding always render live values (no `—`); pre-submit inline errors for *insufficient cash* and *not enough shares* with the submit button disabled; post-submit messages unchanged; **400 ms duplicate-submit guard** (double-click/double-Enter swallow) — verified: one double-click = one order; five rapid clicks = one order.
- **B3 →** single calculation path everywhere (dashboard, portfolio, sidebar, charts, landing all read the same engine/state). Reconciliation identity `cash + Σ(qty×price) = total` is unit-tested.
- **B4 →** new `overallReturn(total, deposit)` helper: preview now shows **+3.40%** = (₹1,03,404.25 − ₹1,00,000)/₹1,00,000 — true overall return.
- **B5 →** stats derived: `completedLessons()`/`totalLessons()` → **11 / 43**; coins from `performanceStats.coins`; avg score explicitly labelled “(sample cohort)”; added `lib/academy.ts` helpers, all tested.
- **B6 →** `quizzes` record: **each module now has its own 5-question set with answer explanations** (30 questions authored, m1 reuses the original set); tests assert every module has 5×4 options, in-range answers, explanations, and that sets are distinct.
- **B7 →** grading moved to pure `gradeQuiz()` (unanswered = wrong); completion/reward granted **only on a passing score (≥60%)** and **exactly once** (Back button no longer re-grants; retake resets answers).
- **B8 →** pass now credits a **₹250 virtual reward through the provider — ledgered as a `reward` transaction** (mirrors the seed ledger), and the completion copy states exactly that; false IQ-Coins claim removed.
- **B9/B10 →** header now reads “**N lessons in curriculum · preview**”; honest note kept; each module has its own **`coreIdea`** text; disclosure paragraph retained.
- **B11 →** single source `SAMPLE_SNAPSHOT_ISO` / `SAMPLE_SNAPSHOT_UTC_MS` / `SAMPLE_SNAPSHOT_DATE` in `lib/sample-data.ts`; candles and equity labels import it — no other `Date.UTC(2026…)` remains.
- **B12 →** “Completed **2 Dec**”; both far deadlines now “**Ends 31 Dec 2026**”; repo-wide scan: **no 2027, no post-snapshot event dates**.
- **B13 →** “**Sample curriculum**” pill on Academy, “**Sample data**” pill on Journal (challenges/portfolio/simulator/dashboard already had disclosures).
- **B14 →** resolved: `origin` → `https://github.com/kbugga230209-png/investiq`; `master` pushed; remote HEAD = `7ceb455` = local HEAD; default branch `master`.

## 3. Tests passed

| Gate | Result |
|---|---|
| Unit tests (vitest) | **34/34** — 23 trading (validation, avg price, realised/unrealised, replay identities, allocation, overall return) + 11 academy (grading, 60% threshold, unanswered, quiz completeness ×6 modules, 43/11/27 progress math, unlock rules) |
| TypeScript | 0 errors |
| ESLint | 0 errors, 0 warnings |
| Production build | ✓ 21 pages / 19 routes |
| Screenshots (local + prod) | 18 routes × 2 viewports, **console errors: None 🎉**, 3 interactions (menu, quiz, order) pass |
| axe a11y (local + prod) | **18/18 no violations** 🎉 |
| Duplicate-submission script (`qa/dup-check.mjs`) | double-click → 1 order · 5 rapid clicks → 1 order · 1 confirmation · 0 console errors 🎉 |
| SSR reconciliation | `/`, `/dashboard`, `/portfolio` all ₹1,03,404 + ₹43,589; `/simulator` zero `—` placeholders |
| Date/label scan | no 2027 dates, no post-snapshot events; sample pills present on all sample datasets |
| Prod spot-check after deploy | all key routes 200, values/labels live, console+a11y clean |

## 4. Features still using demo data (labelled, by design)

- **Market prices/charts** — sample snapshot *3 Dec 2026, 3:30 PM IST* (`SIMULATION_DISCLAIMER` on every market surface).
- **Seed portfolio & ledger** — replayed ₹100,000-deposit demo state (labelled; runtime trades append to it).
- **Academy curriculum** — “Sample curriculum” pill; preview lessons (1–3 open, 4–6 locked); quizzes are authored sample content.
- **Challenges / journal seeds / game stats** — sample rows + disclosures; rank percentile, IQ coins, avg quiz score are sample-cohort figures.
- **Auth & subscription UIs** — demo shells with disclosures; payments disabled.
- **Contact SLAs** — “Channel opens at launch”.

## 5. Backend work remaining

Per `M4-SUPABASE-PLAN.md` (requirement mapping added as §9 this iteration):
**P0** create Supabase project → **P1** real auth + profiles + lesson progress + quiz attempts + journal + challenges (RLS) → **P2** server wallet/ledger/orders via `place_order` RPC (kills client-trusted `investiq.portfolio.v1`) → **P3** Razorpay webhooks → entitlements → **P4** licensed market data. Baseline SQL ready at `supabase/migrations/0001_init.sql` (not applied — needs your project).

## 6. Business information required from me

Fill-in source of truth: **`LAUNCH-CHECKLIST.md`** (nothing invented anywhere):
§1 legal entity, entity type, registered address, governing-law city · §2 support/billing/legal/privacy emails, phone, real SLAs · §3 final domain + DNS · §4 counsel sign-off on Terms/Privacy/Refund · §5 tax treatment, final price points, **Razorpay KYC docs (5.7: PAN/GSTIN/bank proof)**, plan IDs, webhook secret, **confirm draft refund TATs (5.8)** · §6 favicon/OG, analytics consent · §7 Supabase project creation (name/region/plan/password) + demo-data migration choice.

## 7. Exact next milestone

> ~~Immediate: connect this repository to GitHub~~ — **done** (`origin/master` = `7ceb455`).
>
> **Next engineering milestone: “P0+P1 — Identity”** — create the InvestIQ Supabase project,
> apply `0001_init.sql`, wire real email auth, and persist profiles/progress/quiz/journal
> server-side under RLS. This closes the largest honesty gap (everything is session-only) and is
> the strict prerequisite for the server wallet (P2) and Razorpay webhooks (P3).

**Sequence:** ~~GitHub connect~~ ✓ → P0/P1 Identity → P2 money engine → P3 Razorpay (after KYC/approval) → P4 market-data licensing.
