# Steps Requiring User Action (P2.6 → activation)

Nothing below has been executed by the agent. Each step is yours by rule
(project creation, migrations, secrets, deploys). Estimated times noted.

## Phase A — decide & provision (blocks everything)

1. **Approve creating a Supabase project** (free tier is fine).
   — decision, no code needed. *~2 min to decide.*
2. Create the project in the Supabase dashboard (region: closest to your
   users; `ap-south-1` matches the current audience). *~5 min.*
3. From Project Settings → API, copy — **locally, never into chat**:
   Project URL, `anon` key, `service_role` key. *~2 min.*

## Phase B — schema

4. In the Supabase SQL Editor, run **in order**:
   1. `supabase/migrations/0002_payments.sql`
   2. `supabase/migrations/0003_accounts.sql`
   Never run anything from `supabase/archive/`. Verify with the two smoke
   queries in `SETUP-GUIDE.md` §2. *~5 min.*

## Phase C — auth configuration (dashboard)

5. Authentication → Providers → Email: confirm email **ON**, minimum
   password length **8**. *~2 min.*
6. Authentication → URL configuration:
   - Site URL = canonical origin (e.g. `https://investiq-sigma.vercel.app`)
   - Additional redirects: `http://localhost:3000/sign-in` and
     `https://investiq-sigma.vercel.app/sign-in` (+ any preview URL you
     use). *~3 min.*
7. Authentication → Emails → edit **Confirm signup** and **Reset password**
   templates: keep the default link and add a line containing
   `{{ .TokenHash }}` (see SETUP-GUIDE §3 for exact wording). *~5 min.*

## Phase D — secrets (generate locally; paste only into dashboards)

8. On your machine generate (do not paste values into chat/docs/repo):
   ```bash
   openssl rand -base64 48   # → AUTH_SESSION_SECRET
   openssl rand -base64 48   # → ENTITLEMENT_HMAC_SECRET
   openssl rand -base64 48   # → RAZORPAY_WEBHOOK_SECRET (later matched in Razorpay)
   ```
9. In **Vercel → investiq → Settings → Environment Variables**, add the
   eleven entries from `ENV-CHECKLIST.md` §A with values from steps 3 and 8.
   Scopes: Production + Preview (service-role key: Production only is
   acceptable if you never run preview payments). *~10 min.*

## Phase E — verify (before any deploy)

10. Run the integration suite against the project with the inline env from
    `INTEGRATION-TEST-PLAN.md` §0 (all 9 tests). *~3 min.*
11. Manual checks M1–M6 with a real mailbox (`INTEGRATION-TEST-PLAN.md`
    §2). *~15 min.*
12. Report results back here; agent appends them to the completion report.

## Phase F — production (separate explicit approvals)

13. **Your approval** for a production deploy (manual
    `npx vercel deploy --prod --yes` — agent never runs this unprompted).
14. Post-deploy smoke: signup/login/reset on the live site + bundle scan
    (`ENV-CHECKLIST.md` §E). *~10 min.*

## Phase G — live payments (separate explicit approval, later milestone)

15. When you want real money: create/choose Razorpay **test-mode first**
    credentials, then live keys — each provisioned by you, entered only in
    Vercel/Razorpay dashboards, and only after a written go-ahead. Setting
    `RAZORPAY_KEY_ID/SECRET` in production automatically disables mock
    checkout (403) and enables real order creation.

## Phase H — optional follow-ups (agent can do on approval)

16. `0004` migration: FK-column indexes (migration review §4).
17. `link_installation` RPC hardening (migration review §7 / risk C.4).
18. Session jti-denylist table for instant revocation (security review C.1–C.2).
19. P4 / Android APK work — **not started, requires separate approval**.
