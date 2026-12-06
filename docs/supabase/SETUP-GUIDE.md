# Supabase Setup Guide (P2.6)

Step-by-step path from “no project” to a production-grade Supabase backend
for InvestIQ. **Nothing in this guide has been executed** — project creation
and migration application are user-decision steps (see
`USER-ACTION-STEPS.md`). No secret values belong in chat, tickets, or the
repo: they are pasted directly into the Supabase/Vercel dashboards.

---

## 0. What the code expects (summary)

| Concern | Backend | Switch |
|---|---|---|
| Auth (signup/verify/login/logout/reset/session) | Supabase Auth | `NEXT_PUBLIC_SUPABASE_URL` + `NEXT_PUBLIC_SUPABASE_ANON_KEY` |
| Payment/entitlement storage | Supabase Postgres (service role) | `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` |
| Sessions | Our signed `s1` cookie/Bearer (both backends) | `AUTH_SESSION_SECRET` |
| Entitlement tokens v2 | HMAC over rows in Supabase | `ENTITLEMENT_HMAC_SECRET` |
| Checkout | Mock in dev/test; **live-only in production** | `RAZORPAY_*` |

Production fail-closed rules (enforced + tested in
`lib/server/production-guard.test.ts`):

- No Supabase auth config in production → **all auth endpoints 503**,
  session resolves to `null`, backend reported as `unavailable`.
  The in-memory dev backend can never run in production.
- Payments in production require **live Razorpay credentials AND the
  Supabase service backend**; otherwise every payment endpoint 503s.
  Mock checkout is hard-disabled in production (`403`) even when secrets exist.

---

## 1. Create the project (USER STEP)

1. Create a Supabase project (your explicit decision — never automated).
2. Note from **Project Settings → API**:
   - Project URL → `NEXT_PUBLIC_SUPABASE_URL` **and** `SUPABASE_URL` (same value)
   - `anon` `public` key → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `service_role` key → `SUPABASE_SERVICE_ROLE_KEY` (server only, never client)
3. Keep the dashboard open — sections 2–4 configure it.

## 2. Apply migrations (USER STEP — in this exact order)

Open **SQL Editor** and run, one at a time, in order:

1. `supabase/migrations/0002_payments.sql`
2. `supabase/migrations/0003_accounts.sql`

Rules:

- **Never apply `supabase/archive/0001_init.SUPERSEDED.sql`** (archived,
  marked DO-NOT-APPLY).
- Both files are idempotent (re-run safe): `IF NOT EXISTS`, `DO` blocks,
  drop-and-recreate triggers, `add column if not exists`.
- Do not hand-edit before applying; if a change is needed, write a new
  additive `0004_*.sql` and get it approved.
- Verify after apply (SQL editor):

```sql
select table_name from information_schema.tables
 where table_schema = 'public' and table_name in
       ('payment_customers','payment_orders','subscriptions','entitlements','webhook_events');
-- expect 5 rows; then:
select column_name from information_schema.columns
 where table_name = 'entitlements' and column_name = 'account_id';
-- expect 1 row (0003 applied)
```

## 3. Auth configuration (dashboard)

**Authentication → Providers → Email:**

- Email provider: **enabled** (it is on by default).
- Confirm email: **ON** — our login refuses unverified accounts
  (`email_not_verified`), matching this setting.
- Minimum password length: **8** (matches our API validation; Supabase
  default is 6 — raise it so both layers agree).

**Authentication → URL configuration:**

- Site URL: your canonical origin, e.g. `https://investiq-sigma.vercel.app`
  (must equal `NEXT_PUBLIC_SITE_URL` — same value in both places).
- Additional redirect URLs (allow-list), exactly:
  - `http://localhost:3000/sign-in` (local development)
  - `https://investiq-sigma.vercel.app/sign-in` (production)
  - any Vercel preview URL you actually use, e.g.
    `https://<preview>-investiq.vercel.app/sign-in`

**Email templates** (Authentication → Emails) — our UI uses a
*paste-token* flow, so the raw token hash must be visible in the email:

- **Confirm signup** template: keep the default link **and** add a line
  containing `{{ .TokenHash }}` (label it “verification code”), e.g.
  > Verification code: `{{ .TokenHash }}`
  Users paste it into `/sign-up` → Verify step (`POST /api/auth/verify`
  sends it as `token_hash` with type `signup`).
- **Reset password** template: same pattern — include
  `{{ .TokenHash }}` (“reset code”). Users paste it on the
  forgot-password step (`POST /api/auth/reset` `action:"confirm"`).
- Do not remove the built-in links — they still work for web users who
  click through (see test plan, manual check M2).

**Sessions:** leave Supabase session defaults alone — the browser never
holds a Supabase JWT; our `investiq_session` cookie (7 days) is the only
session transport. Supabase is the user directory.

## 4. Secrets (generate locally, paste into dashboards)

Generate on your own machine (values never enter chat):

```bash
openssl rand -base64 48   # AUTH_SESSION_SECRET
openssl rand -base64 48   # ENTITLEMENT_HMAC_SECRET
openssl rand -base64 48   # RAZORPAY_WEBHOOK_SECRET   (must later match Razorpay dashboard)
```

Paste into **Vercel → Project → Settings → Environment Variables** per the
checklist in `ENV-CHECKLIST.md`. Scope: Production + Preview as noted there.

## 5. Email delivery

- Free tier: Supabase’s built-in email (rate-limited) is fine for launch.
- Confirm the first signup email actually arrives (manual check M1).
- Later: custom SMTP (Brevo/Resend/SES) under
  **Authentication → SMTP Settings** — same templates keep working.

## 6. Production cookie & origin settings (already in code — verify)

| Setting | Value | Where |
|---|---|---|
| Session cookie | `investiq_session`; `HttpOnly; SameSite=Lax; Path=/; Secure` (Secure auto in production) | code (`sessionSetCookie`) |
| Cookie name | fixed; do not prefix-change without a migration note | code |
| Site origin | single canonical origin in `NEXT_PUBLIC_SITE_URL` | Vercel env |
| CORS | none needed — same-origin fetches only; APIs reject cross-site POSTs by cookie SameSite + origin checks in payment routes | code |
| HTTPS | enforced by Vercel; Supabase Site URL must be `https://` in production | dashboards |

## 7. Android APK authentication requirements

- Endpoints are identical: `POST /api/auth/{signup,verify,login,logout,reset}`
  and `GET /api/auth/session`.
- Transport: send `Authorization: Bearer <token>` (the `token` returned by
  login) **instead of** the cookie; plus `x-investiq-installation: <uuid>`
  on payment/entitlement calls (existing P2 contract).
- Storage: Android Keystore/EncryptedSharedPreferences for the bearer token
  — never SharedPreferences plaintext, never logs.
- Password-reset emails open the **web** `Site URL`; APK-side recovery UI is
  out of scope for P2.6 (documented gap → future milestone).
- The APK must NOT embed the service-role or anon keys beyond the public
  anon key (which may be omitted entirely — APK talks only to our API).

## 8. Cutover order (when activating)

1. Apply migrations (§2) → 2. set Vercel env vars → 3. auth URL/email
   config (§3) → 4. run integration tests against the project
   (`INTEGRATION-TEST-PLAN.md`) → 5. smoke-test signup/login/reset on the
   preview deployment → 6. production deploy (user-approved, manual) →
   7. only later, Razorpay live keys (separate approval — flips payments
   from 503 to live; mock stays off).

Rollback: unset the `NEXT_PUBLIC_SUPABASE_*` vars in **production** and the
app fails closed (auth 503) — it will NOT silently fall back to dev mode.
