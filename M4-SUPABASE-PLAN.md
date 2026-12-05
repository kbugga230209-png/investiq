# InvestIQ — M4: Backend Audit & Supabase Migration Plan

> ## ⚠ SUPERSEDED (4 Dec 2026 — local-first architecture decision)
> This plan proposed storing wallets, holdings, ledgers, journal and academy data in
> Supabase. The finalized architecture keeps **all personal data in the user's local
> IndexedDB** and limits Supabase to **payments/subscriptions/entitlements only**.
> See `docs/architecture/P0-AUDIT.md` and `docs/architecture/P0-MIGRATION-REPORT.md`.
> **Do not implement this document.** Retained for history.

**Scope:** audit of everything that currently relies on client-only storage, and a phased
plan to move sensitive state server-side on Supabase (auth, profiles, learning, quiz,
virtual wallet, immutable ledger, orders, holdings, journal, challenges, subscriptions,
entitlements) with proper RLS. **No schema has been applied yet** — baseline SQL is
provided in `supabase/migrations/0001_init.sql` for review; applying it requires a new
Supabase project (user decision, see §7).

---

## 1. Current storage audit (what exists today)

| Feature | Where state lives today | Trust level | Persisted? |
|---|---|---|---|
| Virtual wallet (cash ₹) | `localStorage investiq.portfolio.v1` via `portfolio-provider` | **Client-editable — DevTools can set any balance** | Yes (per browser) |
| Holdings + avg prices | same key | Client-editable | Yes |
| Transaction ledger | same key (append-only by convention only) | Client-editable | Yes |
| Sound preference | `investiq.sound.enabled` | Client preference — fine | Yes |
| Academy module progress | static sample values in `lib/sample-data.ts` | Display-only | **No** (reload resets) |
| Quiz answers/score | component state | Ephemeral | No |
| Journal entries | component state (`useState`) — compose flow works | Ephemeral | No |
| Challenges | static sample rows | Display-only | No |
| Auth/session | **none** — sign-in/sign-up are demo UIs | n/a | No |
| Subscription/entitlement | none — upgrade UI disabled + disclosed | n/a | No |
| Market prices | static snapshot (`3 Dec 2026, 3:30 PM IST`) in `lib/sample-data.ts` | Sample, labelled simulated | Static build data |

**Consequence:** today the app makes no false security claims (everything is labelled demo),
but *none* of the above can support real accounts or payments — a wallet balance edited in
DevTools would be indistinguishable from a real one. Server authority is mandatory before
Razorpay goes live.

## 2. Target architecture (trust boundaries)

```
Browser (untrusted)                     Supabase (authoritative)
─────────────────────                   ─────────────────────────────────────────
read own rows (RLS SELECT)     ←──→     profiles, progress, journal, holdings, ledger
place_order / reset RPCs       ──→      SECURITY DEFINER fns: validate → single tx
                                        (wallet row FOR UPDATE → holdings → ledger
                                         → order row; rollback on any failure)
                                        ⚠ client NEVER sends balances, prices,
                                          P&L, or payment status
                                         Razorpay webhook (edge fn, signature
                                          verified) ──→ subscriptions/entitlements
```

Hard rules baked into the schema:

1. **RLS enabled on every table**; no table is world-writable.
2. `wallets`, `holdings`, `transactions`, `orders`, `subscriptions`, `entitlements` have
   **no client INSERT/UPDATE/DELETE policies at all** — reads of own rows only; all writes
   go through `SECURITY DEFINER` RPCs that recompute money from server-side inputs.
3. **`transactions` is append-only**: trigger rejects `UPDATE`/`DELETE` for everyone
   (including service role is *possible* but the trigger makes the ledger immutable by
   default — corrections are compensating entries).
4. **Prices come from server-held market tables** (`market_snapshots`), not from the RPC
   caller — the client sends symbol + qty only; price is looked up server-side (with a
   max-slippage guard column for future live data).
5. **Payment status is webhook-only**: no client policy touches `subscriptions`; the
   Razorpay edge function verifies HMAC signatures before writing.
6. Quiz answer keys move server-side before scores count for anything (anti-cheat).

## 3. Table map (baseline migration `0001_init.sql`)

| Table | Purpose | Client access |
|---|---|---|
| `profiles` | 1:1 with `auth.users`; display name, prefs | own-row CRUD |
| `lesson_progress` | module/lesson completion | own-row CRUD |
| `quiz_attempts` | attempt id, answers, server-scored result | INSERT + own SELECT (score computed by fn) |
| `journal_entries` | thesis/emotion/tag entries | own-row CRUD |
| `user_challenges` | per-user challenge state (defs stay in code) | own-row CRUD |
| `wallets` | `cash_balance`, `coins` — **server-authoritative** | SELECT own; writes via RPC only |
| `holdings` | `(user_id, symbol)` → qty, avg_buy_price, | SELECT own; writes via RPC only |
| `transactions` | immutable ledger (deposit/buy/sell/reward/dividend) | SELECT own; append-only, no client writes |
| `orders` | order record (market orders fill instantly today) | SELECT own; writes via RPC only |
| `market_snapshots` | server-held sample/live prices (labelled) | SELECT authenticated |
| `subscriptions` | plan, status, Razorpay ids, period, cancel flag | SELECT own; writes: webhook/service only |
| `entitlements` | granted features (`plus`, …) | SELECT own; writes: webhook/service only |

Every money column is `numeric(14,2)` with `CHECK` constraints (`cash_balance >= 0`,
`qty > 0`, `price > 0`).

## 4. Server-side operations (sensitive path)

| Operation | Implementation | Why server-side |
|---|---|---|
| Place buy/sell | `place_order(user, symbol, side, qty)` RPC | validates qty/price/cash against `market_snapshots`, locks wallet, updates holdings with weighted avg, appends ledger + order — **one transaction, atomic** |
| Reset demo portfolio | `reset_portfolio()` RPC | only route back to seed state |
| Record quiz attempt | `record_quiz_attempt(quiz_id, answers)` fn | score computed against server answer key |
| Grant Plus / webhook | Razorpay → `handle_webhook()` edge fn (HMAC verified) | never trust client-reported payment status |
| Ledger correction | compensating `refund`/`adjustment` rows only | immutability |

Client-side `lib/trading.ts` remains the **offline demo engine** (labelled simulated) and
becomes a thin mirror of the same rules — its unit tests (M6) double as an executable
specification for the RPC behaviour.

## 5. Phased migration

| Phase | Work | Depends on |
|---|---|---|
| **P0 — Project** | Create Supabase project (name/region/plan/password — **user decision**), add `NEXT_PUBLIC_SUPABASE_URL` + anon key to Vercel, `SUPABASE_SERVICE_ROLE_KEY` server-only | user input |
| **P1 — Identity + low-risk data** | Enable email auth, `profiles`, `lesson_progress`, `quiz_attempts`, `journal_entries`, `user_challenges` + RLS; wire sign-in/sign-up to real auth; persist journal & progress | P0 |
| **P2 — Money engine** | Apply `0001_init.sql`; implement `place_order`/`reset_portfolio` RPCs; provider switches from localStorage to session + RPC (seed = same sample ledger); DevTools balance edits stop working | P1 |
| **P3 — Payments** | Razorpay Subscriptions approval → webhook edge fn → `subscriptions`/`entitlements`; enable upgrade UI | approval (LAUNCH-CHECKLIST §3), P2 |
| **P4 — Market data** | Licensed feed → `market_snapshots` (label changes from “sample snapshot” to sourced data **with attribution**) | licensing decision (LAUNCH-CHECKLIST §4) |

## 6. What stays client-side (by design)

- Sound preference (`investiq.sound.enabled`) — harmless UX flag.
- Reduced-motion/layout prefs.
- Sample demo content in `lib/sample-data.ts` for signed-out marketing pages.
- The offline simulator engine for users not yet logged in (clearly labelled simulated).

## 7. Requires user input (blocking P0+)

1. **Create the InvestIQ Supabase project** — name, region (recommend `ap-south-1` to match
   hosting locality), plan (free tier suffices for launch), DB password. *(Note: the only
   project in the connected account is `bharatbite`, currently paused — unrelated.)*
2. Decide whether existing browser-local demo portfolios migrate to accounts (one-time
   import) or every account starts from the ₹100,000 sample seed (simpler, recommended).
3. Razorpay account approval before P3 (see `LAUNCH-CHECKLIST.md` §3).
4. Market-data licensing before P4 (see `LAUNCH-CHECKLIST.md` §4).

## 8. Acceptance criteria for “backend ready”

- [ ] RLS enabled + verified (deny-by-default test: anon client cannot read/write money tables)
- [ ] Order flow test: insufficient cash rejected; qty ≤ 0 rejected; ledger row created per balance change; wallet/holdings/ledger consistent after every RPC (same invariants as M6 unit tests)
- [ ] Client bundle contains no service-role key; webhook rejects unsigned payloads
- [ ] Sign-up → profile row → journal/progress persist across devices

---

## 9. Requirement mapping (iteration-2 audit)

| Required migration area | Plan coverage | SQL object |
|---|---|---|
| Supabase authentication | P1 (§5), `handle_new_user` trigger | `auth.users` → `profiles` + `wallets` + `subscriptions` |
| User profiles | §3 `profiles` | own-row CRUD RLS |
| Learning progress | P1, §3 `lesson_progress` | own-row CRUD RLS |
| Quiz attempts | P1, §3 `quiz_attempts` + `record_quiz_attempt` fn (server-side scoring against `quiz_answer_keys`) | INSERT + own SELECT |
| Wallet | P2, §3 `wallets` — **no client write policies**; `place_order`/`reset_portfolio` only | `CHECK (cash_balance >= 0)` |
| Immutable transaction ledger | §3 `transactions` + `ledger_append_only` trigger | UPDATE blocked; DELETE only via sanctioned reset GUC |
| Orders and holdings | §3 `orders`/`holdings`; written inside `place_order` single transaction | atomic RPC |
| Journal entries | P1, §3 `journal_entries` | own-row CRUD RLS |
| Challenges | P1, §3 `user_challenges` (definitions stay in app code) | own-row CRUD RLS |
| Subscription entitlements | P3, §3 `subscriptions` + `entitlements` — **webhook/service-role writes only** | SELECT own; no client writes |

**Client-side balance updates are never trusted:** the browser only ever calls
`place_order(symbol, side, qty)` — no amount, price, balance or payment status is
accepted from the client (price is read from `market_snapshots` server-side).
Current localStorage behaviour and its risks: §1 of this document; unit-test
specification of the same rules: `lib/trading.test.ts` (34 tests).
