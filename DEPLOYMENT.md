# Deployment — InvestIQ

## Production

| | |
|---|---|
| Live URL | **https://investiq-sigma.vercel.app** |
| Vercel project | `investiq` (`prj_Ay3dJdDsplXJy1cQPny5ohemhqF0`) |
| Team | `kbugga230209-pngs-projects` (`team_sEVb6krtaA6CiC4JWYneC2ES`), Hobby plan |
| Framework preset | Next.js (auto-detected; `npm install` + `next build`) |
| Deployed from | local git repo via Vercel CLI |

All 18 routes return HTTP 200 on production and the build is fully static
(19 routes incl. `/_not-found`).

### Redeploying

```bash
# one-time: authenticate (opens a device-auth link) and link the repo
npx vercel login
npx vercel link --yes --project investiq --scope kbugga230209-pngs-projects

# ship to production
npx vercel deploy --prod --yes
```

`.vercelignore` keeps `node_modules`, `.next`, `.git`, and QA screenshots out of
the upload. `.vercel/` (link state) and `.env.local` (OIDC token written by
`vercel link`) are gitignored — never commit them.

## Environment variables

### Configured (Vercel dashboard → project → Settings → Environment Variables)

| Key | Type | Targets | Value | Purpose |
|---|---|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | plain | production, preview, development | `https://investiq-sigma.vercel.app` | Site origin used by `app/layout.tsx` for `metadataBase` (absolute URLs in metadata). Falls back to `http://localhost:3000` when unset. |

Notes:

- `NEXT_PUBLIC_*` values are **inlined at build time**. Changing the value
  requires a redeploy (`npx vercel deploy --prod`) to take effect.
- If you attach a custom domain later, update this variable to the canonical
  origin and redeploy.

### Planned — do NOT add until approved

Razorpay Subscriptions is **not live**; no payment secrets exist yet. When the
integration is approved, add server-side-only variables (never `NEXT_PUBLIC_`,
never in client code, never in GitHub):

| Key (proposed) | Where | Notes |
|---|---|---|
| `RAZORPAY_KEY_ID` | Vercel, server-side | plain/encrypted |
| `RAZORPAY_KEY_SECRET` | Vercel, server-side | encrypted/secret |
| `RAZORPAY_WEBHOOK_SECRET` | Vercel, server-side | secret |
| `RAZORPAY_PLAN_ID_MONTHLY` / `_YEARLY` | Vercel, server-side | plan IDs from the approved Razorpay account |

Exact names will be confirmed at integration time. Until then the pricing page
correctly states that recurring billing is not enabled.

### Local development

`.env.local` is optional — the app runs with built-in defaults. Create it only
if you need to override the site URL:

```bash
NEXT_PUBLIC_SITE_URL=http://localhost:3000
```

Never put API keys or secrets in `.env.local` files with a `NEXT_PUBLIC_`
prefix: they are embedded into the browser bundle.

## Quality gates (run before every deploy)

```bash
npm run lint          # eslint — must be 0 problems
npx tsc --noEmit      # type check — must be 0 errors
npm run build         # production build — must succeed
node qa/screenshot.mjs  # visual/console sweep (dev server on :3000 required)
node qa/a11y.mjs        # axe-core WCAG 2.1 A/AA scan — must be clean
```
