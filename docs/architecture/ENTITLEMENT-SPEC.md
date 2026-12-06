# Entitlement Signing & Verification Specification (P2)

**Owner:** `lib/server/entitlement.ts` · **Status:** implemented + tested

Plus access is represented by an **HMAC-signed bearer token** plus a
server-side row in `entitlements` (the revocable source of truth). Clients may
*store and present* a token; they can never *mint* or *forge* one, and a
client-side payment callback never produces one without server verification.

## 1. Token format

```
e1.<base64url(claimsJSON)>.<hex(HMAC-SHA256(ENTITLEMENT_HMAC_SECRET, "e1." + payloadB64))>
```

- Version prefix `e1` — future formats bump the prefix (old versions reject).
- Signature covers the version prefix **and** the payload (domain-separated:
  signing input is `e1.<payload>`, not the bare payload).

## 2. Claims

| Claim | Type | Meaning |
|---|---|---|
| `installationId` | uuid | Device binding — a token is useless on any other installation |
| `plan` | `"plus"` | Entitlement tier (only plus is ever signed) |
| `iat` | unix seconds | Issued at |
| `exp` | unix seconds | Hard expiry (mirrors `entitlements.valid_until`) |
| `jti` | uuid | Token id = `entitlements.jti`; **rotated on every grant/revoke** so outstanding tokens die on state change |

## 3. Issuance (server only)

Tokens are minted only by server code after **independently verified** money
state:

1. `POST /api/payments/verify` — order ownership + checkout signature
   re-derived with `RAZORPAY_KEY_SECRET`, then lifecycle reducer; or
2. `POST /api/webhooks/razorpay` — webhook signature verified over raw body
   with `RAZORPAY_WEBHOOK_SECRET`, idempotency-claimed, then reducer; or
3. `GET /api/entitlements` — re-mints from the existing active DB row.

`ENTITLEMENT_HMAC_SECRET` exists only in the server environment. Production
without it → `503`, never a weaker fallback.

## 4. Verification procedure (canonical order)

1. **Structure** — three dot-separated parts, prefix `e1`, decodable JSON.
2. **Signature** — recompute HMAC over `e1.<payload>`; compare in constant
   time. Failure → reject (`bad-signature`). This kills all payload edits
   (plan, installation, exp, jti).
3. **Expiry** — `exp <= now` → reject (`expired`).
4. **Binding** — `claims.installationId === expected` else reject
   (`wrong-installation`) (cross-device/cross-user replay).
5. **Database truth** (when online) — `entitlements` row for the
   installation must be `plan = plus` **and** `valid_until > now`, and `jti`
   must match the row (rotation invalidates stolen/stale tokens).
   The API responses (`/api/entitlements`, `/api/payments/verify`) always
   derive `active` from the DB, never from a client-presented token.

Steps 1–4 are pure (`verifyEntitlementToken`) and unit-tested; step 5 is the
API layer.

## 5. Expiry, renewal, revocation rules

| Event | Effect on entitlement |
|---|---|
| Payment verified / `payment.captured` | Grant: `plan=plus`, `valid_until = now + 30d (monthly) / 365d (annual)`, `jti` rotated |
| `invoice.paid` / `subscription.charged` (renewal) | Extend `valid_until` to `max(now, current_period_end) + period`, `jti` rotated |
| `invoice.payment_failed` | **Kept** — retry grace while `status = past_due` |
| `subscription.halted` / `subscription.completed` | Revoke: `plan=free`, `valid_until = now`, `jti` rotated |
| `subscription.cancelled` | **Kept** until `current_period_end` (`cancel_at_period_end = true`), then time-based expiry |
| `subscription.paused` | Kept until period end |
| `payment.refunded` | Immediate revoke + subscription `cancelled` |
| Clock passes `valid_until` | Inactive regardless of row state (`active = false`, no token issued) |

`jti` rotation means a revoked subscription cannot be papered over by an
old cached token: even signature-valid tokens fail step 5.

## 6. Threat model (what this design rejects)

| Attack | Defence |
|---|---|
| Client mints its own `plus` token | No client code path has the secret; signature fails |
| Tampered payload (upgrade plan / extend exp / swap installation) | Signature covers payload; constant-time compare |
| Token replay on another device | `installationId` binding (step 4) |
| Stale token after refund/cancel/halt | DB check + `jti` rotation (step 5) |
| Expired token | `exp` check (step 3) |
| Client callback claims "payment succeeded" | Never read — verify endpoint re-derives signature; webhook is authoritative |
| SQL policy bypass via anon key | RLS deny-by-default + revoked grants (see report audit) |

## 7. Idempotency & crash recovery

| Vector | Mechanism |
|---|---|
| Duplicate webhook delivery | `webhook_events` PK claim before any state change → `duplicate: true`, zero writes |
| Crash after claim, before finish | claim state machine (`processing → processed \| failed`, 5-min lease): failed / lease-expired rows are **re-claimed and retried** — never stuck |
| Retry after partial writes | per-event guard: `entitlements.sourceEvent === eventId` → reducer **no-op** (no double grant / double extend) |
| Concurrent deliveries | PK claim + optimistic takeover → exactly one processor |
| Double verify (same order) | deterministic event id `verify:<orderId>:<paymentId>` + order already `paid` → same entitlement, no re-mint |
| Self-grant | impossible: rows written only by server after signature validation |

Proof: `lib/server/webhook-recovery.test.ts` (5 failure-injection scenarios).

## 8. Rotation plan (future)

`ENTITLEMENT_HMAC_SECRET` rotation: dual-verify window (accept `e1` with old
and new secret, sign with new) implemented at P3 if needed; `jti` rotation
already provides immediate revocation without secret rotation.
