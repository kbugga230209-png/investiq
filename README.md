# InvestIQ

Premium dark-first **fintech education + virtual stock market simulation**
platform. Learn investing fundamentals, take lessons and quizzes, and practise
trading with virtual money — **not a brokerage, no real money, no real
securities**.

> All market data shown is clearly labelled as simulated sample data
> (snapshot date 5 Dec 2026). Features that do not exist yet are marked
> *planned* rather than faked.

## Stack

- **Next.js 16** (App Router, static export of 19 routes) + TypeScript
- **Tailwind CSS 4** with a custom dark-first design system (`app/globals.css`)
- **shadcn/ui** (Base UI primitives), **motion** (scroll reveals),
  **lucide-react** (icons), **Recharts** + **lightweight-charts** (charts)
- Optional sound effects via the Web Audio API — disabled by default,
  respects `prefers-reduced-motion`

## Quick start

```bash
npm install
npm run dev        # http://localhost:3000
```

Other scripts: `npm run build`, `npm start`, `npm run lint`.

## Quality gates

```bash
npm run lint            # eslint — 0 problems expected
npx tsc --noEmit        # type check — 0 errors expected
npm run build           # production build
node qa/screenshot.mjs  # 18 routes × 2 viewports + interaction tests, console sweep (dev server required)
node qa/a11y.mjs        # axe-core WCAG 2.1 A/AA scan across all routes (dev server required)
```

Screenshots are written to `qa/shots/` (gitignored, regenerable).

## Deployment

Production runs on Vercel: **https://investiq-sigma.vercel.app**

See **[DEPLOYMENT.md](./DEPLOYMENT.md)** for redeploy steps, environment
variables (current + planned), and the pre-deploy checklist.

## Project layout

```
app/                  # routes: landing, public/legal pages, (app) product, (auth)
components/           # landing, layout, dashboard, academy, simulator, ui (shadcn)
lib/                  # sample data, formatting, candles, sfx
qa/                   # screenshot + accessibility scripts
```
