# Auth API (P2.5)

Server-side email/password accounts. Identity is **always** resolved from a
verified server-side session — never from a client-supplied id.

## Endpoints

All bodies are JSON. Errors: `{ "error": "<message>" }` with 4xx/5xx status.

| Method | Path | Body | Success |
|---|---|---|---|
| POST | `/api/auth/signup` | `{ email, password, name? }` | `200 { account, devMode, verificationToken?, notice }` |
| POST | `/api/auth/verify` | `{ token }` | `200 { account }` |
| POST | `/api/auth/login` | `{ email, password }` | `200 { account }` + `Set-Cookie: investiq_session` |
| POST | `/api/auth/logout` | — | `200 { ok: true }` + cookie `Max-Age=0` (server-side jti revocation) |
| POST | `/api/auth/reset` | `{ action: "request", email }` | `200 { resetToken?, notice }` |
| POST | `/api/auth/reset` | `{ action: "confirm", token, password }` | `200 { account }` |
| GET | `/api/auth/session` | — | `200 { account \| null }` |

`account` = `{ id, email, emailVerified, name }` — id is server-generated; the
client cannot choose or override it.

## Session transport

- Cookie: `investiq_session` — `HttpOnly; SameSite=Lax; Path=/` (+ `Secure` in
  production), signed `s1.<payload>.<hmac>` with `AUTH_SESSION_SECRET`.
- Header: `Authorization: Bearer <token>` also accepted → Android parity.
- Claims: `{ sub, email, jti, iat, exp }`; verified with constant-time MAC
  compare, expiry check, server-side jti revocation list, and user existence.
- TTL 7 days. Logout revokes `jti` immediately (stolen cookies die server-side).

## Two backends, one contract

| | Dev backend (default) | Supabase backend (when `NEXT_PUBLIC_SUPABASE_URL` + anon key set) |
|---|---|---|
| Storage | In-memory, process-local | `supabase` Auth + `profiles` table |
| Email | **Cannot send** → `verificationToken` / `resetToken` returned in the response and shown in the UI (dev-mode banner says so explicitly) | Real verification + reset emails |
| Session | Same HMAC cookie | Same HMAC cookie (custom session, Supabase used only for identity) |

`devMode: true` in the signup response tells the UI which mode is active.
Switching backends requires **no code changes** — only env vars + applying
`supabase/migrations/0003_accounts.sql` (approval required, never auto-run).

## Security properties

- Rate limits: signup 10/h per IP; login 10/min per email+IP; password-reset
  request 5/h per email+IP; verify 20/h per token. Responses for unknown
  emails are identical to known-email password-reset (no enumeration).
- Passwords: bcrypt (cost 10) server-side; min length 8 enforced.
- No service-role key or JWT secret is ever exposed to the client; all
  verification happens in route handlers / `lib/server/*`.
- Payment routes call `resolvePaymentScope` (session → account scope, else
  installation scope). Cross-account access returns `403`; an installation
  already linked to another account returns `409` on order creation.

## Android reuse

`POST` JSON + either the cookie or `Authorization: Bearer`. The same
`/api/auth/*`, `/api/payments/*` and `/api/entitlements` endpoints serve the
APK: signup/verify/login → keep the token → send it as `Bearer` (or a cookie
jar) alongside `x-investiq-installation: <device uuid>`.

## Account linking (payments ↔ accounts)

- Signed-in payment flow: order/entitlement rows are stamped with `account_id`.
- Link-on-first-sign-in: `linkInstallationToAccount` copies **existing**
  installation-bound customer/order/subscription/entitlement rows to the
  signing-in account — but only when the customer's `account_id` is NULL.
- If the customer already belongs to another account → `conflict`: no writes,
  device rows hidden from the requester, order creation returns `409`.
  **A subscription can never be claimed by a second account.**
- Writes are NULL-only (`WHERE account_id IS NULL`) — an established link is
  never overwritten by any payment path.
