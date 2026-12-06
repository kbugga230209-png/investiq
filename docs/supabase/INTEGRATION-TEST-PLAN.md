# Integration Test Plan (P2.6)

Two layers:

1. **Automated, env-gated** — `tests/supabase-integration.test.ts`
   (9 tests, skipped unless explicitly enabled; compiles and is skipped
   cleanly in the default run: `166 passed | 9 skipped`).
2. **Manual checks** — email/deliverability/UI behaviors that need a real
   inbox and a browser.

Nothing here runs without a user-provided Supabase project + applied
migrations (`USER-ACTION-STEPS.md`). No test creates projects, changes
dashboard settings, or sends marketing email.

## 0. How to run the automated suite

```bash
SUPABASE_IT=1 \
NEXT_PUBLIC_SUPABASE_URL="https://<project>.supabase.co" \
NEXT_PUBLIC_SUPABASE_ANON_KEY="<anon key>" \
SUPABASE_URL="https://<project>.supabase.co" \
SUPABASE_SERVICE_ROLE_KEY="<service role key>" \
AUTH_SESSION_SECRET="$(openssl rand -base64 48)" \
ENTITLEMENT_HMAC_SECRET="$(openssl rand -base64 48)" \
RAZORPAY_KEY_SECRET="$(openssl rand -base64 48)" \
RAZORPAY_WEBHOOK_SECRET="$(openssl rand -base64 48)" \
npx vitest run tests/supabase-integration.test.ts
```

Prerequisites: migrations 0002+0003 applied; auth settings per
`SETUP-GUIDE.md` §3 (confirm email ON, min password 8, templates with
`{{ .TokenHash }}`). Do **not** set `RAZORPAY_KEY_ID` (keeps mock checkout
available for the purchase test). Secrets are generated per-run — values
never enter chat or the repo. The suite creates its own uniquely-stamped
users (`it.*.<timestamp>@example.com`) and deletes them in its cleanup
test.

## 1. Scenario → test mapping

| # | Required scenario | Automated test (suite) | Asserts |
|---|---|---|---|
| T1 | Real Supabase registration | `registers a real user…` | signup 200, `devMode:false`, **no** `verificationToken`, real `auth.users` row |
| T2 | Email verification | same + `rejects login before verification…` | admin `generateLink(signup)` token hash → `/api/auth/verify` 200; login before verify refused; wrong password 401 |
| T3 | Login and logout | `logout revokes the session server-side` | login sets cookie; `/api/auth/session` returns account with `backend:"supabase"`; logout → cookie cleared **and** server session dead |
| T4 | Password reset | `password reset: request → admin token hash → confirm → new password works` | request 200 with no token leak; recovery token hash → confirm 200; old password 401, new password 200 |
| T5 | Session persistence | `…persists session` (in T1 test) | same cookie accepted on independent requests (stateless `s1`, server-verified) |
| T6 | Account-bound Plus restoration | `signed-in purchase → Plus restored on a second installation, v2 token` | mock purchase while signed in → device A `plus`+`e2` → fresh device B same account `plus`+`e2` |
| T7 | Multiple installations | same as T6 (device B) + cleanup of device ids | second installation never seen before restores from account rows in Postgres |
| T8 | Account isolation | `account isolation: another real account cannot read or claim the Plus` | outsider session + owner device → `free`, no token; order against linked device → 409 |
| T9 | Link safety (migration §7 race note) | covered indirectly by T8; concurrent-link race = **future RPC test** when `link_installation` lands | — |
| T10 | Payment persistence after server restart | `payment rows survive a fresh server process (new DB client instance)` | fresh `createPaymentsDb()` (new Supabase client, no shared memory) reads subscription + entitlement from Postgres |
| T11 | Webhook idempotency | `webhook idempotency + crash recovery against the real ledger` | signed delivery → 200 claim; exact redelivery → `duplicate:true`, zero reprocessing |
| T12 | Webhook crash recovery | same test | lease-expired `processing` row re-claimed (`claimed`), then finished → `duplicate` |
| T13 | Account deletion semantics | `deletes integration users created by this run` | `auth.admin.deleteUser` → payment rows survive with `account_id` NULL (0003 `ON DELETE SET NULL`) |
| — | All pre-existing P1/P2/P2.5/P3 behavior | default suite (166 tests) | unchanged; runs before and after integration runs |

## 2. Manual checks (real inbox + browser)

| # | Check | Steps | Pass |
|---|---|---|---|
| M1 | Confirmation email arrives | Sign up on staging with a real mailbox | Email from Supabase within ~1 min; contains `{{ .TokenHash }}` code |
| M2 | Paste-token verify | Copy code from email → verify step | “Email verified — sign in” |
| M3 | Click-link verify (optional path) | Click link in same email | Lands on Site URL, session usable (link path must not error) |
| M4 | Reset email + confirm | Forgot password → email code → confirm step | New password signs in; old fails |
| M5 | Cross-device restore (UI) | Buy Plus signed-in on browser 1 → sign in same account on browser 2 (fresh profile) | Plus chip visible; no upgrade button |
| M6 | Sign-out hygiene | Sign out → back button / cookie inspection | No session; local portfolio still intact (₹43,589 dashboard) |
| M7 | Production fail-closed smoke | Temporarily unset `NEXT_PUBLIC_SUPABASE_*` on a **staging** deploy | Auth UI shows “accounts are unavailable”; POST signup → 503; no dev tokens anywhere |
| M8 | Bundle secret scan | `ENV-CHECKLIST.md` §E.1 after deploy | `CLEAN` |

## 3. Exit criteria for activation

- Automated suite: all 9 pass against the real project.
- Manual M1–M6 pass; M7/M8 pass on staging.
- Default suite still 166/166 (no regressions from integration env vars —
  run it in a clean shell without `SUPABASE_IT`).
- Results appended to the P2.6 completion report; **then and only then**
  request production-deploy approval (separate, manual).

## 4. Out of scope (explicit)

- Creating/provisioning any Supabase project (user decision).
- Applying migrations without approval (user decision).
- Live Razorpay transactions, live keys, production deploy.
- P4 work; moving personal app data (portfolios/ledgers) into Supabase.
- CI automation of this suite (add only after a long-lived test project is
  approved).
