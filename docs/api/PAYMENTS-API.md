# InvestIQ Payments API (P2 · P3)

Server-side payment infrastructure. All endpoints are **server-only secret
holders**: no response ever contains a service-role key, Razorpay secret or
entitlement signing secret. Identity is the **anonymous installation id**
(`x-investiq-installation` header, UUID) — no user registration exists or is
required for any part of the app.

> **Status:** P2 infrastructure. Razorpay runs in **mock/test mode** until
> P3 passes launch checks. No live charges. See
> `docs/architecture/P2-PAYMENTS-REPORT.md` for blockers.

## Conventions

| Item | Value |
|---|---|
| Identity header | `x-investiq-installation: <uuid v4>` — required on all endpoints except webhooks |
| Content type | `application/json` |
| Errors | `{ "error": "<machine-readable message>" }` with standard status |
| Base path | `/api` |

Status codes: `400` malformed/invalid input · `401` missing identity or bad
signature · `403` resource belongs to another installation · `404` unknown
order · `409` payment not confirmable · `429` rate-limited · `503` payments
not configured (missing server env in production) · `500` server failure.

---

## POST /api/payments/order

Creates a server-priced payment order.

**Request body** (all optional):

```json
{ "plan": "plus", "cycle": "monthly" }
```

`plan`: `plus` (default). `cycle`: `monthly` (default) | `annual`.
**Any client-supplied amount is ignored** — prices come from the server list
(`lib/server/pricing.ts`): **Plus Monthly ₹50.00 (5,000 paise), Plus Annual
₹499.00 (49,900 paise)** — aligned to the public pricing page per the P2
review approval (history: the P2 build originally shipped a ₹299/₹2,999
placeholder; see `P2-REVIEW-FIXES.md` §Task 1). Values are pinned by
`lib/server/pricing.test.ts`.

**Responses**

- `200`:
  ```json
  {
    "orderId": "order_mock_c9fa…",
    "amountPaise": 5000,
    "currency": "INR",
    "plan": "plus",
    "cycle": "monthly",
    "mock": true,
    "keyId": "rzp_test_dev_only"
  }
  ```
  `mock: true` means Razorpay credentials are not configured (test/dev). In
  test mode with keys present, `orderId` is a real `order_*` id.
- `401` missing/invalid identity · `400` unknown plan/cycle · `429` more than
  10 orders/minute for one installation · `503` not configured.

## POST /api/payments/test-checkout  *(P3)*

Razorpay **TEST-MODE** checkout harness for mock orders (`order_mock_*`) —
lets the full payment UX run with no Razorpay account and no money. Body:
`{ "orderId": "…", "outcome": "success" | "failed" | "cancelled" }`.

- Client-supplied `amountPaise`/`plan`/`signature`/`paymentId` are **ignored**:
  on `success` the server mints `pay_mock_*` and signs
  `HMAC(order|payment, RAZORPAY_KEY_SECRET)` itself — the client then still
  passes the independent `/api/payments/verify` check.
- `failed` applies the `payment.failed` lifecycle event (order → failed,
  nothing granted); `cancelled` writes nothing (order stays retryable).
- Refuses (403) when real Razorpay credentials are configured
  (`razorpayLiveConfigured`) or for non-mock orders — genuine Checkout.js is
  the only path then. `409` when the order is already paid.

**Responses** — `200 {outcome, orderId[, paymentId, signature, mock]}` ·
`400` bad input · `401` no identity · `403` foreign order / not mock /
credentials configured · `404` unknown order · `409` already paid ·
`429` rate-limited (10/min/installation) · `503` not configured.

## POST /api/payments/verify

Confirms a completed checkout. **The client's report is never trusted**: the
server independently (1) loads the order and checks it belongs to the caller's
installation, (2) re-derives the signature
`HMAC_SHA256(order_id + "|" + payment_id, RAZORPAY_KEY_SECRET)` in constant
time, (3) applies the same lifecycle reducer as webhooks. The webhook remains
the authoritative money channel; this endpoint only accelerates UX.

**Request body:**

```json
{ "orderId": "order_…", "paymentId": "pay_…", "signature": "<hex hmac>" }
```

**Responses**

- `200`:
  ```json
  {
    "ok": true,
    "orderId": "order_…",
    "paymentId": "pay_…",
    "entitlement": { "plan": "plus", "validUntil": "2026-01-05T…Z" },
    "token": "e1.<payload>.<sig>"
  }
  ```
  Idempotent: re-verifying a paid order returns `200` with a fresh token.
- `401` invalid signature · `403` order owned by another installation ·
  `404` unknown order · `400` missing fields · `409` payment not confirmed.

## GET /api/entitlements

Current entitlement for this installation only (cross-installation reads are
impossible — the row is keyed by the caller's own id).

- `200`:
  ```json
  {
    "installationId": "…",
    "plan": "free" | "plus",
    "active": false,
    "validUntil": null,
    "token": null,
    "subscription": null | {
      "status": "active",
      "cancelAtPeriodEnd": false,
      "currentPeriodEnd": "…"
    }
  }
  ```
  `token` is a freshly minted signed entitlement when active, else `null`.
- `401` missing identity · `503` not configured.

## POST /api/webhooks/razorpay

Razorpay webhook ingress. **No identity header** — authenticated by
`X-Razorpay-Signature` = `HMAC_SHA256(rawBody, RAZORPAY_WEBHOOK_SECRET)` over
the exact raw bytes; anything else is rejected before parsing.

- `200` `{ "ok": true, "duplicate": false, "eventId": "…", "handled": true }`
- `200` `{ "ok": true, "duplicate": true, … }` — redelivery, no state change
- `401` invalid signature · `400` malformed payload · `500` processing failed
  (sender may retry) · `503` not configured.

Handled events: `payment.captured|failed|refunded`, `invoice.paid|payment_failed`,
`subscription.created|pending|activated|charged|paused|cancelled|completed|halted`.

**Idempotency & crash recovery** (`webhook_events` claim before any state
change, state machine `processing → processed | failed`, 5-minute lease):
already-processed or fresh-lease deliveries → `duplicate: true`, zero writes;
failed / lease-expired rows are **re-claimed and retried**; the reducer is
idempotent per event (`entitlements.sourceEvent === eventId` → no-op), so a
retry after partial writes never double-grants or double-extends; concurrent
deliveries elect exactly one processor. Full mechanism + failure-injection
tests: `docs/architecture/P2-REVIEW-FIXES.md` §Task 2.

---

## Environment variables (names only — values are never committed)

| Variable | Purpose | Required for |
|---|---|---|
| `SUPABASE_URL` | Payments database URL | production payments (else in-memory dev store) |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only DB credential | production payments |
| `RAZORPAY_KEY_ID` | Public key id (+ real order API) | real/test Razorpay orders |
| `RAZORPAY_KEY_SECRET` | Checkout signature secret | verification |
| `RAZORPAY_WEBHOOK_SECRET` | Webhook signature secret | webhook ingestion |
| `ENTITLEMENT_HMAC_SECRET` | Entitlement token signing | token minting |

In development/test, missing secrets use a per-process ephemeral value (mock
flows work out of the box). **In production any missing secret makes the
endpoints return `503` — never a fallback secret.**

## Rate limits

Order creation: 10/min per installation. Verification: 20/min per
installation. In-memory per instance (shared store needed for multi-instance
deployment — see launch blockers).
