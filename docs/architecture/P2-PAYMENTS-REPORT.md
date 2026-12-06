# P2 — Lightweight Payment Infrastructure: Completion Report

**Branch:** `arch/p2-payments` · **Date:** 5 Dec 2026 · **Status:** complete, awaiting review · **Deployed:** nothing (no production deploy, no live payments)
**Depends on:** P1 (approved/closed). Local-first architecture untouched.

---

## 1. Summary

P2 adds the **server-side payment foundation**: a payment-only Supabase
schema (RLS deny-by-default), four API routes (order creation, verification,
entitlements, webhook ingestion), HMAC-signed installation-bound entitlements,
and an idempotent webhook pipeline with a pure subscription-lifecycle reducer.
Razorpay runs in **mock/test mode** (clearly flagged `mock: true`); no live
charges, no checkout UI, no client-visible secrets. The client app is
byte-for-byte unchanged — all 66 P1 tests and the whole browser QA suite stay
green (now 97 tests total).

## 2. Architecture (updated diagram)

```
┌──────────────────────────── Browser (untrusted) ────────────────────────────┐
│  Local-first app (P1)                                                      │
│  ├─ IndexedDB `investiq`  ← portfolios, ledger, academy, journal (LOCAL)   │
│  ├─ localStorage mirror   ← best-effort backup only                        │
│  └─ entitlement token     ← stored, presented, NEVER minted client-side    │
│       │  x-investiq-installation: <uuid>   (anonymous, no accounts)       │
└───────┼────────────────────────────────────────────────────────────────────┘
        │ HTTPS (JSON)
┌───────▼───────────────── Next.js server (P2, secrets live here) ───────────┐
│  app/api/payments/order    → server-priced order → Razorpay (test) / mock  │
│  app/api/payments/verify   → ownership check + HMAC re-derivation → grant  │
│  app/api/entitlements      → own-row read + freshly signed token           │
│  app/api/webhooks/razorpay → raw-body HMAC → idempotency claim → reducer   │
│                                                                           │
│  lib/server/*  config(secrets) crypto entitlement razorpay db lifecycle    │
│  NEVER imported by client components; no NEXT_PUBLIC payment secrets      │
└───────┬───────────────────────────────┬────────────────────────────────────┘
        │ service role (bypasses RLS)   │ signed HTTPS (test mode)
┌───────▼──────────────────┐   ┌────────▼──────────────────────────────┐
│ Supabase (payments ONLY) │   │ Razorpay (test mode until P3)         │
│ payment_customers        │   │ orders API · checkout · webhooks      │
│ payment_orders           │   └───────────────────────────────────────┘
│ subscriptions            │
│ entitlements             │   NO portfolios / wallets / transactions /
│ webhook_events (idempot.)│   holdings / journal / academy — ever.
│ RLS: deny-by-default     │   Local DB (P1) remains authoritative for
│ grants: service role only│   all personal data.
└──────────────────────────┘
```

**Trust boundaries:** money state only changes after server-side signature
verification (checkout HMAC or webhook HMAC). Clients present claims; the
server re-derives everything. Entitlements are signed with a server-only
secret and bound to an installation id + revocable DB row.

## 3. Files created / changed

**Created**

| File | Purpose |
|---|---|
| `supabase/migrations/0002_payments.sql` | Non-destructive payment schema (5 tables, enums, triggers, RLS, revoked grants, `validate_entitlement`) |
| `app/api/payments/order/route.ts` | `POST` server-priced order creation (rate-limited) |
| `app/api/payments/verify/route.ts` | `POST` ownership + signature re-verification → entitlement |
| `app/api/entitlements/route.ts` | `GET` per-installation entitlement + signed token |
| `app/api/webhooks/razorpay/route.ts` | `POST` signed, idempotent webhook ingress |
| `lib/server/config.ts` | Server-only secret resolution (prod: missing → 503, never fallback) |
| `lib/server/crypto.ts` | HMAC-SHA256, constant-time compare, id helpers |
| `lib/server/entitlement.ts` | `e1` token mint/verify (spec: `docs/architecture/ENTITLEMENT-SPEC.md`) |
| `lib/server/pricing.ts` | Server price list (client amounts ignored) |
| `lib/server/razorpay.ts` | Order creation (real test-mode REST or mock), checkout + webhook signature verification |
| `lib/server/db.ts` | Payments data access: Supabase (service role) or in-memory (dev/tests) — **payment tables only** |
| `lib/server/lifecycle.ts` | Pure subscription lifecycle reducer |
| `lib/server/webhook-processor.ts` | Signature → idempotency claim → resolve → reduce → persist |
| `lib/server/persist.ts`, `identity.ts`, `rate-limit.ts` | Patch persister, installation header, sliding-window limiter |
| Tests: `lib/server/{entitlement,webhook,routes}.test.ts` | 31 new tests |
| Docs: `docs/api/PAYMENTS-API.md`, `docs/architecture/ENTITLEMENT-SPEC.md`, this report | Deliverables |

**Changed:** `package.json` (+`@supabase/supabase-js`). **No client/UI files
changed.** `supabase/proposed/0001_payments.sql` retained as the P0 draft
(this migration supersedes it).

## 4. Migration report

- **File:** `supabase/migrations/0002_payments.sql` — **non-destructive**:
  `IF NOT EXISTS` tables, enum creation in DO blocks (re-runnable), triggers
  are drop-and-recreate, **no DROP of any table/column/data**.
- **Scope guard:** only the five payment tables exist in this migration; a
  grep-level guarantee is enforced in `lib/server/db.ts` (no code path touches
  personal-data tables — those live only in IndexedDB, P1).
- **RLS:** enabled on all five tables with **zero** policies for
  `anon`/`authenticated` (deny by default) **plus** explicit
  `REVOKE ALL … FROM anon, authenticated` (defense in depth on Supabase's
  default table grants). `validate_entitlement` is `SECURITY DEFINER`,
  executable by `service_role` only.
- **Not applied:** no Supabase project exists or was created (standing rule:
  never create/reuse a project without your explicit decision). Applying =
  SQL editor paste or `supabase db push` once a project is approved.
- **Local dev/tests:** in-memory payments store (no database needed).

## 5. Security & RLS audit

| Control | Implementation | Verified by |
|---|---|---|
| Deny-by-default RLS | No client policies; grants revoked; service role only | SQL review (§4) |
| No personal data in Supabase | Schema + `db.ts` scope guard; P1 IndexedDB untouched | P1 tests (66) green; schema review |
| No mandatory registration | Anonymous installation UUID header; payments keyed to it | routes tests (401 paths) |
| Client callback never trusted | Verify re-derives `HMAC(order\|payment, KEY_SECRET)` + DB ownership | routes: forged sig → 401 |
| Client cannot self-grant Plus | Tokens minted only server-side; secret never in responses; DB row authoritative | entitlement forgery tests; secret-leak tests |
| No secret exposure | `lib/server/*` never imported by client; responses asserted secret-free; env names documented without values | "never leaks secrets" tests ×2; build grep |
| Cross-user isolation | Order ownership check (403), entitlements keyed by caller, token installation-binding | cross-user tests (verify + entitlements + token replay) |
| Duplicate webhooks | Claim in `webhook_events` (PK) before state change; redelivery → `duplicate: true`, zero writes | idempotency tests ×2 (unit + route) |
| Forged/invalid signatures | Constant-time compare over raw body; 401 before parsing | webhook signature tests |
| Expired/forged tokens | `exp` + signature + `jti` rotation + DB check | entitlement tests (6) |
| Unauthorized requests | Identity required on all non-webhook routes; 401s | routes tests |
| Order spam | 10/min/installation rate limit (in-memory) | rate-limit test |
| Webhook authenticity | `X-Razorpay-Signature` HMAC required | route + unit tests |

**Known accepted risks (documented):** in-memory rate limiting and the
payments store are per-instance until Supabase env is configured (production
blocker, §7); ephemeral dev secrets exist only outside production.

## 6. Test results

| Gate | Result |
|---|---|
| ESLint | **0 errors, 0 warnings** |
| TypeScript | **0 errors** |
| Vitest | **97/97** — 66 P1 (unchanged) + **31 new P2** |
| Production build | **OK — 21 pages + 4 dynamic API routes** |
| API smoke (live dev) | order 401/200 (₹29,900 server-priced at the time — since aligned to ₹50 per review approval, `P2-REVIEW-FIXES.md` §Task 1; `mock:true`) · entitlements 200 free · forged verify 404/401 · unsigned webhook **401** |
| Browser QA | screenshots 18 routes **None 🎉** · axe **18/18 🎉** · dup-guard OK · p1-check **12/12** · multitab **8/8** · degraded **6/6** · SSR totals ₹1,03,404/₹43,589 intact |

**New coverage vs. required list**

| Required test | Where |
|---|---|
| Unauthorized payment requests | `routes.test.ts` — 401s on order/verify/entitlements (no/bad identity) |
| Invalid payment signatures | `routes.test.ts` — forged checkout sig → 401; `webhook.test.ts` — unsigned/wrong-body → 401 |
| Duplicate webhook events | `webhook.test.ts` ×2 + route-level — `duplicate: true`, `jti` unchanged, zero reprocessing |
| Forged entitlement tokens | `entitlement.test.ts` — wrong secret, tampered payload, malformed |
| Expired entitlements | `entitlement.test.ts` + `routes.test.ts` (expired DB row → free, no token) |
| Cancelled subscriptions | `webhook.test.ts` — access retained until period end |
| Failed renewals | `webhook.test.ts` — `invoice.payment_failed` grace → `subscription.halted` revoke |
| Cross-user payment data access | `routes.test.ts` — 403 foreign order, per-installation isolation, token replay rejection |
| Server-only secret handling | `routes.test.ts` — responses asserted free of all secrets |
| Existing local-first functionality | all 66 P1 tests + full browser QA suite green |

## 7. Remaining launch blockers (before ANY live payment)

1. **Supabase project decision + env** — apply `0002_payments.sql`, set
   `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` (project never created without
   your explicit approval).
2. **Real Razorpay test-mode credentials** — `RAZORPAY_KEY_ID/SECRET`,
   `RAZORPAY_WEBHOOK_SECRET`; register the webhook URL; verify signatures
   against Razorpay's actual test payloads.
3. **Production secrets** — `ENTITLEMENT_HMAC_SECRET` (+ all above) must exist
   in Vercel env; endpoints currently 503 without them (by design).
4. **Checkout UI + client wiring** (P3) — pricing page is still the honest
   disabled state; no user flow calls these APIs yet.
5. **Shared rate-limit/store** for multi-instance serverless (move off
   in-memory maps).
6. **P3 end-to-end Razorpay test-mode pass**: renewals, cancellations,
   refunds, webhook redeliveries against the real test API, then Razorpay
   approval → only then consider live mode (LAUNCH-CHECKLIST §7 unchanged).

**Cost note:** payments DB is ~5 tiny tables — free tier of Supabase
sufficient; no new Vercel resources (API routes on existing plan).

## 8. Recommended next milestone

**P3 — Razorpay test-mode checkout integration:** wire the pricing UI to
`/api/payments/order` + verify, real test-mode end-to-end runs (including
webhook redelivery from Razorpay's dashboard), renewal/cancel/refund drills,
and launch-checklist sign-off. **Stopping here for your P2 review.**
