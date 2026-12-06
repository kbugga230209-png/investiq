# Environment Variable Checklist (P2.6)

Rules: **values are never written in chat, docs, or the repo.** Generate
locally (`openssl rand -base64 48`), paste straight into
Vercel → Settings → Environment Variables and the Supabase dashboard.
`.env.local` is git-ignored and currently holds no app secrets.

## A. Required — production (all must be present or the app fails closed)

| # | Variable | Scope | Value / source | Used by | If missing in production |
|---|---|---|---|---|---|
| 1 | `NEXT_PUBLIC_SUPABASE_URL` | Preview + Production (+ Development for IT runs) | Supabase Project Settings → API → Project URL | Auth backend selection (`supabaseAuthConfigured`) | Auth endpoints **503**, backend `unavailable`, no sessions, no dev fallback |
| 2 | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | same | Supabase → anon `public` key | Auth client (signup/verify/login/reset) | same as #1 |
| 3 | `SUPABASE_URL` | same as #1 (same value) | Project URL | Payments/entitlements Postgres client (`supabaseConfigured`) | Payments **503** (no in-memory storage in production) |
| 4 | `SUPABASE_SERVICE_ROLE_KEY` | **Production only — never NEXT_PUBLIC, never client** | Supabase → `service_role` key | Server DB writes/reads, account linking | same as #3 |
| 5 | `AUTH_SESSION_SECRET` | all envs (per-env value recommended) | `openssl rand -base64 48` | `s1` session cookie/Bearer signing | Login **503** “session signing not configured”; existing sessions die on rotate |
| 6 | `ENTITLEMENT_HMAC_SECRET` | all envs | `openssl rand -base64 48` | Entitlement token v2 (`e2`/`e1`) | Entitlement minting **503**; rotate ⇒ outstanding tokens die, next read re-mints from DB (safe) |
| 7 | `NEXT_PUBLIC_SITE_URL` | Preview + Production | Canonical origin, e.g. `https://investiq-sigma.vercel.app` (https, no trailing slash) | Password-reset redirect target, canonical metadata | Reset requests **503** in production (guard against localhost email links) |
| 8 | `RAZORPAY_KEY_ID` | Production (live) / Preview optional | Razorpay dashboard (live key — **not yet provisioned; needs separate approval**) | Real order creation | Payments **503** in production (`paymentsEnabled` requires live config) |
| 9 | `RAZORPAY_KEY_SECRET` | same | Razorpay dashboard | Checkout signature verification | same as #8 |
| 10 | `RAZORPAY_WEBHOOK_SECRET` | same | Razorpay → Webhooks secret (must match dashboard exactly) | Webhook signature verification | Webhook route **503** |

Minimum length: `resolveSecret` rejects values < 16 chars — use 32+
random bytes for #5, #6, #9, #10.

## B. Development / test (optional — safe defaults exist)

| Variable | Default when absent (dev/test ONLY) | Notes |
|---|---|---|
| #1–#4 | none → in-memory dev auth + in-memory payments | **Never in production** (enforced) |
| #5–#7 | per-process ephemeral secrets (`dev-only-…`) | Regenerated each run — sessions/tokens don’t survive restarts (expected) |
| `RAZORPAY_KEY_ID` | `rzp_test_dev_only` mock | Mock orders `order_mock_*` |
| `VERCEL_ENV` | unset locally | Set by Vercel (`production` on prod deploys) — also flips fail-closed logic |

`.env.local` (git-ignored): may hold Development-scope copies for local
`next dev`. Never commit real keys — CI/secret scans reject them.

## C. Integration-test-only variables (never production)

See `INTEGRATION-TEST-PLAN.md`: `SUPABASE_IT=1` plus #1–#6, #9, #10
**without** `RAZORPAY_KEY_ID` (so mock checkout stays enabled for the
account-bound purchase test). These are passed inline to a one-off
`vitest run` — not persisted.

## D. Rotation playbooks

| Secret | Rotation effect | Procedure |
|---|---|---|
| `AUTH_SESSION_SECRET` | All users signed out immediately | Set new value in Vercel → redeploy. No data loss. |
| `ENTITLEMENT_HMAC_SECRET` | Outstanding `e1/e2` tokens rejected | Set new value → redeploy. Next `/api/entitlements` read re-mints from DB rows — users keep Plus. |
| `RAZORPAY_WEBHOOK_SECRET` | Webhooks 401 until both sides match | Update Razorpay dashboard AND Vercel within the same window; re-deliver last event to confirm. |
| `RAZORPAY_KEY_*` | Checkout/verify fail until consistent | Rotate in Razorpay dashboard → Vercel → redeploy. |
| Supabase `service_role` / `anon` | DB/auth calls fail | Rotate in Supabase → Vercel → redeploy. Service role must never appear in client bundles (bundle scan gate). |
| `NEXT_PUBLIC_SITE_URL` | Reset emails point at old origin | Update Vercel **and** Supabase → Authentication → URL configuration (same value). |

## E. Pre-deploy verification (per environment)

```bash
# 1. No secret material in the client bundle
grep -rEl "service_role|SUPABASE_SERVICE|AUTH_SESSION_SECRET|ENTITLEMENT_HMAC|rzp_live|sk_live" .next/static && echo LEAK || echo CLEAN

# 2. Fail-closed sanity (production build without env must 503, not mock)
#    run against a staging deploy with vars intentionally absent:
curl -s -o /dev/null -w "%{http_code}\n" -X POST https://<staging>/api/auth/signup \
  -H 'content-type: application/json' -d '{"email":"a@b.co","password":"correct-horse-9"}'
#    expect 503

# 3. Full gates
npx eslint . && npx tsc --noEmit && npx vitest run   # 166 + 9 skipped
```
