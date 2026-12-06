# P2 Review Fixes — Findings & Sign-off Report

Branch `arch/p2-payments` · review round after `db5b0d2` · **no deploy, no live
order, no P3** — per the reviewer's instructions.

> **RESOLUTION (post-review approval):** the user approved **P2 sign-off** and
> **pricing alignment**. The server price list now serves the advertised
> **₹50/mo (5,000p) · ₹499/yr (49,900p)** — `lib/server/pricing.ts` updated,
> pinned-test asserts updated, docs reconciled. Task 1 below documents the
> finding as it stood during the review.

---

## Task 1 — The ₹29,900 mock order

**Where it came from.** `POST /api/payments/order` for `plan=plus, cycle=monthly`
responded `{"amountPaise":29900}`. The amount is produced by **server-side
pricing config** — `lib/server/pricing.ts` (`PLANS.plus.monthly = 29900p` =
₹299.00, `PLANS.plus.annual = 299900p` = ₹2,999.00) — set in the P2 build as a
placeholder. It is **not a test fixture**: fixtures pin unrelated numbers
(`lib/server/webhook.test.ts` uses 9900p, `routes.test.ts` 4990p).

**Test fixture vs actual server pricing: ACTUAL SERVER PRICING.** The live route
reads `PLANS` via `planPrice()`; the values are compiled into the server bundle
and served to any caller.

**Can a client manipulate the amount? No.**
- The route reads only `plan` + `cycle` from the body; `amountPaise`, `amount`,
  `price`, `currency` in the request are ignored (existing hostile tests) and
  the new suite proves it for 8 hostile bodies × both cycles.
- The order row stores the server-computed amount.
- `POST /api/payments/verify` accepts **no amount field** — it re-derives the
  signature `HMAC(order_id|payment_id, KEY_SECRET)` and re-reads the stored
  row; a forged verification cannot inject a price.
- Razorpay webhooks are HMAC-verified on the raw body; reducer state comes from
  the stored order, never from client-suggested amounts.

**Currency/amount vs server plan config: always server-side.** Every order
response and DB row derives `amountPaise`/`currency` from `PLANS` +
`planPrice()`; `currency` is hard-pinned `"INR"`.

**⚠ Finding — pricing mismatch (found unchanged; RESOLVED after approval —
server now aligned to ₹50/₹499):**

| Source | Monthly | Annual |
|---|---|---|
| Public pricing page (P0-AUDIT.md §pricing) | **₹50** | **₹499** |
| Server config at review time | **₹299** (29,900p) | **₹2,999** (299,900p) |
| Server config after approved fix | **₹50** (5,000p) | **₹499** (49,900p) |

During review **no prices were changed** (per instruction); after the user
approved alignment, `lib/server/pricing.ts` now serves **5,000 / 49,900** and
`lib/server/pricing.test.ts` pins those values so any future change is a
deliberate, reviewed act.

**New tests (`lib/server/pricing.test.ts`, 12):** pinned config; every
plan×cycle → configured amount + INR + validity; unknown plan/cycle rejected;
8 hostile client bodies (amount 1, −5000, `"5000"`, 49900, annual-at-wrong-price,
missing plan, …) all ignored → configured amount only.

---

## Task 2 — Webhook crash recovery audit

**Gaps found in the committed design (`db5b0d2`):**
1. A crash between claim and finish left `webhook_events` rows stuck in
   `processing` with **no lease** — every later redelivery was swallowed as
   "duplicate" → **event permanently lost** (never applied, never retryable).
2. The reducer had **no per-event idempotency key** — a crash after partial
   writes followed by a retry could grant/extend a second time.

**Fixes applied (non-destructive):**

- **Claim state machine** (`lib/server/db.ts` + migration columns):
  `processing → processed | failed` with `claimed_at` lease.
  - `failed` rows → always re-claimable;
  - `processing` rows → re-claimable once the **5-minute lease**
    (`WEBHOOK_LEASE_MS`) expires;
  - fresh-lease `processing` / `processed` → `duplicate: true`, zero writes;
  - takeover is optimistic (conditional UPDATE on `status`+`claimed_at` or
    memory-Map CAS) so **concurrent deliveries elect exactly one processor**.
- **Per-event idempotency in the reducer** (`lifecycle.ts`): every mutation
  records `entitlements.sourceEvent = eventId`; a retry whose
  `sourceEvent === eventId` is a **no-op** (captured grant, invoice/subscription
  renewal extend, refunds, and lifecycle revocations all guarded). Verify-route
  grants use deterministic `verify:<orderId>:<paymentId>`.
- **Self-healing partial state:** the processor persists
  order → subscription → entitlement → claim-finish in that order; a crash
  between writes leaves the row `processing/failed`, and the retry recomputes
  patches from current rows — consistent state is restored, never doubled.
- **Migration hardening (also Task 3):** `webhook_events.status` +
  `claimed_at` columns added with backfill (`if not exists` guards).

**Failure-injection tests (`lib/server/webhook-recovery.test.ts`, 5):**

| # | Scenario | Proves |
|---|---|---|
| 1 | Crash between order-write and entitlement-write (`putEntitlement` throws once) | 500 → row `failed` → redelivery re-claims → **applied exactly once** → later redeliveries `duplicate` |
| 2 | Hard crash (finish never runs) | fresh lease → redelivery **blocked** as duplicate; after simulated lease expiry → takeover → **applied once**; state consistent |
| 3 | Crash **after all patches, before finish** | retry takes over the claim but **re-applies nothing** (same `jti`, same `validUntil`, subscription/entitlement consistent) |
| 4 | Two concurrent deliveries of one event | exactly **one** processor, one grant; third delivery `duplicate` |
| 5 | Renewal crash after extend, before finish | retry **never double-extends** the paid period |

**Recovery mechanism summary (also documented in `webhook-processor.ts` header):**
processed/fresh-lease → acknowledged duplicate, no writes; failed or
lease-expired → re-claimed and retried; the reducer's `sourceEvent` guard makes
any partially-applied retry a no-op; PK claim + optimistic takeover serialize
concurrent deliveries.

---

## Task 3 — SECURITY DEFINER audit

`supabase/migrations/0002_payments.sql`, `validate_entitlement`:

| Check | Status |
|---|---|
| `security definer` | ✅ present |
| Pinned safe path `set search_path = ''` | ✅ present (no schema searched implicitly) |
| Body references schema-qualified `public.entitlements` only | ✅ |
| `revoke execute … from public, anon, authenticated` | ✅ present |
| `grant execute … to service_role, postgres` only | ✅ |
| No `grant … to anon/authenticated/public` anywhere in file | ✅ none |
| RLS enabled on all 5 tables | ✅ |
| Row-level policies | ✅ **zero** (deny-by-default; only service role) |
| No portfolio/wallet/transaction/journal/academy tables | ✅ |

Enforced by `lib/server/sql-audit.test.ts` (9 asserts) — any future migration
edit that weakens this fails CI.

> ⚠️ The migration has **not been applied anywhere** (no Supabase project —
> standing rule). If the SQL is ever applied, this hardened version is the one
> to push.

---

## Final verification

| Gate | Result |
|---|---|
| `eslint .` | **0 errors / 0 warnings** |
| `tsc --noEmit` | **0** |
| `vitest run` | **123 / 123** (97 previous + 26 new: pricing 12, recovery 5, SQL audit 9) |
| `next build` | 21 pages + 4 API routes |
| Existing tests | all 97 still green — no test deleted or weakened |
| Deploy / live order / real payments / P3 | **none performed** |
| Pricing change | **none** (pinned + flagged for approval) |

## Approvals received

1. **Pricing alignment → APPROVED & APPLIED**: server config changed to the
   advertised **₹50/mo · ₹499/yr** (5,000p / 49,900p); tests + docs updated.
2. **P2 sign-off → APPROVED.** P3 (Razorpay test-mode checkout UI) is the
   declared next stage and has **not** been started — awaiting the explicit
   go-ahead.
