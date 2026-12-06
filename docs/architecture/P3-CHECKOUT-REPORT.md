# P3 — Razorpay Test-Mode Checkout · Completion Report

Branch `arch/p2-payments` (P2 + P3 on one branch, per standing plan) ·
preceded by `5d394a6` (P2 approved) · **no deploy, no live credentials, no
real recurring payments, no pricing change, no P4, no production migration.**

---

## 1. What shipped

### UI (connected to the P2 APIs)

| Surface | Before | After |
|---|---|---|
| `/pricing` Plus card | Disabled "payments not yet activated" button | Live `UpgradeButton` (₹50/₹499 cycle toggle) + checkout dialog + honest test-mode copy |
| `/subscription` | Static Free preview, disabled button | Dynamic plan state, `PaymentStatus` banner, live upgrade flow, updated terms |
| Landing pricing section | "will go live after approval" copy | Test-mode-accurate billing note |
| Root layout | — | `EntitlementProvider` (entitlement fetch + checkout state for the whole app) |

### Components (new)

- `components/providers/entitlement-provider.tsx` — reads the P1 device
  installation id from IndexedDB, fetches `GET /api/entitlements` on mount
  (**restore across refresh/reload/return**), owns `createOrder →
  testCheckout → verifyPayment`, exposes `paymentPhase` + `restored`.
- `components/payments/checkout-dialog.tsx` — the checkout flow with states
  **pending → (checkout) → successful | failed | cancelled**; mock orders get
  the clearly-labelled *Razorpay test mode* simulator; `mock:false` orders
  (real credentials, later) load genuine Checkout.js — that code path exists
  but never executes today.
- `components/payments/upgrade-button.tsx` — cycle toggle + upgrade CTA;
  degrades to a "Plus active" chip when already subscribed. Single stable
  return shape so the free→plus transition never remounts the dialog.
- `components/payments/payment-status.tsx` — banner for
  **pending / successful / failed / cancelled / restored / expired /
  cancelled-scheduled** states.

### Server (new)

- `POST /api/payments/test-checkout` — test-mode harness:
  - `success` → server mints `pay_mock_*` **and signs**
    `HMAC(order|payment, KEY_SECRET)`; verify re-checks it independently;
  - `failed` → applies `payment.failed` through the lifecycle reducer;
  - `cancelled` → no writes (order stays retryable);
  - ignores any client amount/plan/signature/paymentId;
  - **403 when real Razorpay credentials are configured** or for non-mock
    orders; identity + ownership + 10/min rate limits as elsewhere.
- `lib/persistence.ts` → exported `getInstallationId()` (additive).

Everything else (order/verify/entitlements/webhook/reducer/token) is the
approved P2 machinery — unchanged.

## 2. Required tests

`lib/server/checkout-flow.test.ts` (14) + `lib/server/no-leak.test.ts` (5),
on top of the 123 existing (all still green):

| Requirement | Coverage |
|---|---|
| Successful payment | monthly ₹50 + annual ₹499 full flows, token verifiable |
| Failed & cancelled payment | order → failed/no-grant; cancel → no writes → retry succeeds; 409 on paid |
| Forged payment signature | 401 forged, 401 payment-id swap; nothing granted |
| Duplicate webhook delivery | duplicate ack without reprocessing; jti stable (+ P2 suites) |
| Renewal & expiry | `invoice.paid` extends once, redelivery no-op; expired → free/no token (+ P2 suites) |
| Revocation & restoration | refund webhook → free; new payment → Plus again |
| Client amount manipulation | test-checkout ignores hostile fields; order route ignores both cycles |
| Unauthorized / cross-installation | 401s; B cannot test-checkout/verify A's order; entitlements isolated |
| No secret leakage | static scan (client code never touches `lib/server`/secrets) + all API responses scanned; **post-build grep of `.next/static`: CLEAN** |

## 3. Test results & build

| Gate | Result |
|---|---|
| `eslint .` | 0 errors / 0 warnings |
| `tsc --noEmit` | 0 |
| `vitest run` | **142 / 142** (123 previous + 19 new) |
| `next build` | ✅ 21 pages + 5 API routes (order, test-checkout, verify, entitlements, webhook) |
| Client bundle secret scan (`.next/static`, 2.3 MB) | CLEAN — no secret names, `dev-only-` prefixes, `rzp_live_`, `service_role` |

## 4. Payment-flow walkthrough (screenshots in `qa/shots/`)

Automated: `node qa/p3-checkout.mjs` → **12/12 PASS**, zero console errors.

| Step | Screenshot | Result |
|---|---|---|
| Open checkout on `/pricing` | `p3-checkout-open.png` | Test-mode banner, ₹50, order id, Pay/Fail/Cancel |
| Pay → signature verified | `p3-payment-success.png` | "Payment successful — survives refresh and reload" |
| After Done | `p3-pricing-plus-active.png` | Plus-active chip |
| Full reload | `p3-restored-after-reload.png` | Plus restored from server |
| `/subscription` | `p3-subscription-restored.png` | "Plus access restored" banner |
| Simulate failure → retry → cancel | `p3-payment-failed.png`, `p3-payment-cancelled.png` | Failed/cancelled states; still on Free |
| Annual toggle | `p3-checkout-annual.png` | Server-priced ₹499 |

Full regression re-run after the change: **p1-check 12/12 · p1-multitab OK ·
p1-degraded OK · a11y no violations · 18-page sweep console issues: None.**

## 5. Webhook retry & recovery results

Unchanged from P2 review (re-verified in this round): claim state machine
`processing → processed | failed` with 5-min lease, `sourceEvent` idempotency,
failure-injection suite `webhook-recovery.test.ts` 5/5 — including
crash-after-patch (retry takes the claim but applies nothing) and concurrent
delivery single-processor election. The new checkout-flow suite adds a
post-payment duplicate-webhook check (ack without reprocessing, jti stable).

## 6. Test-mode confirmation

- **No Razorpay credentials exist in the environment** (`.env.local` has only
  `VERCEL_OIDC_TOKEN`); `razorpayLiveConfigured()` is false → all orders are
  `order_mock_*`, `mock: true`, signed by the server's dev-ephemeral secret.
- The checkout UI displays a permanent **"RAZORPAY TEST MODE · NO REAL
  MONEY"** banner; copy across pricing/subscription/landing says test mode.
- No live order was created against Razorpay's API, no real payment, no
  recurring activation, no deploy, no production migration, pricing untouched
  (5000/49900 paise, pinned by tests).

## 7. Remaining blockers / notes

1. **Live Razorpay (even test-mode account)** requires real `rzp_test_*`
   keys + webhook secret configured server-side — an explicit user decision.
   The genuine Checkout.js path is implemented and gated (`mock:false`).
2. **Supabase persistence** still absent (standing rule: no project without
   an explicit decision) → entitlements live in the in-memory/dev store and
   do not survive a server restart. UI restores them across reloads as long
   as the server process lives; production persistence needs the P2 SQL
   applied to a project you approve.
3. The public site still honestly states live billing awaits payment-account
   approval + explicit launch.

**P3 complete — stopping here. Awaiting explicit approval before production
deployment, live payment activation, or P4 (market-data integration).**
