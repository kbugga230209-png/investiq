# Pre-Launch Audit — InvestIQ

**Site audited:** https://investiq-sigma.vercel.app/
**Date:** 5 December 2026
**Method:** code review of the full repository, axe-core accessibility scan,
Playwright link/console/responsive sweeps against the deployed production
build, reduced-motion emulation, and a full production build (`next build`).
**Scope note:** no redesign was performed. All changes were correctness,
disclosure, and honesty fixes; the visual identity and working features are
untouched.

---

## 1. Completed and verified ✅

### Fixed in this audit (changes applied & tested)

| # | Finding | Fix |
|---|---------|-----|
| 1.1 | Placeholder business details (`[legal entity — to be confirmed]`, `[support email — …]`, `[registered address — …]`, `[jurisdiction city — …]`, etc.) were rendered on **About, Contact, Privacy, Terms, Refund** pages | All bracketed placeholders removed from every public page; the `Placeholder` component was deleted. Pages now state honestly that details "will be published before launch" without displaying sample values. Details moved to `LAUNCH-CHECKLIST.md` |
| 1.2 | Privacy Policy claimed the service operates at **`investiq.in`** — a domain that is not confirmed as owned | Rewritten to "the InvestIQ service"; no domain is claimed until 3.1 in the checklist is provided |
| 1.3 | **Subscription page** and **landing pricing** stated renewals as an operating fact ("paid plans renew automatically…") | Rewritten to condition every renewal statement on billing activation ("Once billing is active / once billing activates (not yet live)…"). Pricing page, Terms, and Refund Policy already carried correct conditional wording — verified |
| 1.4 | Refund Policy's "Auto-renewal disclosure" read as operational | Prefixed with "Billing is not active yet." and conditioned on go-live |
| 1.5 | **Future timestamps in sample data**: snapshot `5 Dec 2026, 3:30 PM IST` was in the future (market not yet closed at audit time); a sample buy transaction and all generated candle/equity series ended 5 Dec 2026 | Snapshot moved to **3 Dec 2026, 3:30 PM IST**; all sample transactions, journal entries, candle sessions and equity-chart series shifted to on-or-before 3 Dec 2026. Challenge "Ends 31 Dec 2026" items kept — they are future *deadlines*, not fabricated past events |
| 1.6 | Contact page published unverifiable support SLAs ("within 1 business day"…) for a support desk that does not exist | Replaced with "Channel opens at launch" |

### Verified working (no change needed)

| # | Item | Evidence |
|---|------|----------|
| 1.7 | **Navigation** — all 18 internal links resolve | Playwright crawl of every `a[href]` from all 18 routes: 18 unique targets, **0 broken**, all HTTP 200 |
| 1.8 | **Console errors** — zero | All 18 routes on production, normal *and* reduced-motion preference: no errors, no warnings, no page errors |
| 1.9 | **Mobile responsiveness** — zero horizontal overflow | 18 routes × viewports 360/390/768/1024 (prior sweep, still valid): `scrollWidth == clientWidth` everywhere; hero-canvas and grid `minmax(0,…)` fixes in place |
| 1.10 | **Accessibility** — WCAG 2.1 A/AA | axe-core: **18/18 routes, 0 violations** (contrast, ARIA, link distinguishability all fixed in M6) |
| 1.11 | **Reduced-motion hydration bug** (users with OS "reduce motion" saw `Hydration failed…` on every page) | Fixed in commit `1c46866` via `lib/use-reduced-motion.ts`; re-verified on prod: 18 routes × both motion preferences clean |
| 1.12 | **Simulated-data labelling** — consistent on every data surface | Dashboard/portfolio/simulator/app-shell show `SIMULATION_DISCLAIMER` + snapshot date; ticker shows "Simulated data" badge; hero shows "Sample data · not live"; simulator preview shows "Sample account · simulated data"; journal/challenges/academy carry demo notes. No surface presents data as live |
| 1.13 | **No fabricated business claims** | Trust section contains only accurate disclaimers (no testimonials, no user counts, no partner logos, no regulatory claims). Features page uses an honest Live/Preview/Planned legend that matches the code |
| 1.14 | **Payments clearly not active** | Pricing: "Payments are not live yet… the upgrade button is intentionally disabled rather than fake." Subscription: "Billing status: NOT yet active." Terms & Refund: "Billing is not currently active." Upgrade buttons are `disabled` (only handler-less buttons in the codebase — verified by scan) |
| 1.15 | **Production build** | `npm run lint` → 0 · `npx tsc --noEmit` → 0 · `next build` → 19 static routes, success |
| 1.16 | **Auth disclosure** | Sign-in/sign-up disclose "Demo environment… authentication is not yet connected… Nothing was sent anywhere" before any submission |

---

## 2. Incomplete ⚠️

### Architecture audit (task 5 answers)

| Question | Finding |
|----------|---------|
| **Is authentication functional?** | **No.** Forms validate client-side only. On success they display a notice that account creation is not connected. There is no session, no user record, no password storage. The Supabase connector is available on this account but the app has **zero Supabase code or dependencies** (`supabase` appears 0 times in `package.json`/`package-lock.json`). |
| **Is Supabase connected?** | **No.** Not installed, no environment variables on the Vercel project, no client or server usage. |
| **What is localStorage-only?** | Everything user-specific: `investiq.portfolio.v1` (balance, holdings, transactions, journal-written trades) and `investiq.sound.enabled` (sound preference). Settings preferences, portfolio state, and journal entries persist **per browser, per device** — clearing site data resets everything. |
| **Are virtual transactions processed server-side?** | **No.** There are no API routes (`app/api` does not exist), no server actions (`"use server"`: 0 matches), and no backend of any kind. Every buy/sell is a synchronous client-side state update written to localStorage. |
| **Can users manipulate virtual balances via devtools?** | **Yes — by design.** Editing `localStorage["investiq.portfolio.v1"]` in devtools changes balances, holdings and history with no server to validate against. This is inherent to a client-only virtual simulator and is *not* a security breach **as long as the product never implies balances are tamper-proof or server-verified**. The existing copy ("Your demo data never leaves this browser") is truthful. This limitation is called out again in §5. |
| **Incomplete features / nonfunctional buttons** | • Sign-in / sign-up: UI complete, backend not connected (disclosed).<br>• Upgrade buttons (pricing + subscription): intentionally `disabled`, disclosed.<br>• Settings → Notifications, Profile: toggles disabled with "Planned" badge (honest).<br>• Challenges: static demo cards — no join/progress mechanics.<br>• Academy: preview modules 1–3 only (disclosed in-page).<br>• Contact channels: listed but addresses not published (see §3).<br>• Journal works but is localStorage-only (see above).<br>• No other dead buttons found — automated scan of every `<button>` without a handler returned only the two disclosed Upgrade buttons. |
| **Other known gaps** | • Per-page `canonical`/`og:url` SEO tags missing (metadataBase set).<br>• No sitemap/robots beyond the default meta robots.<br>• No analytics (would require a Privacy Policy update first).<br>• No rate-limited abuse protection (moot until a backend exists). |

---

## 3. Requires your information 📋

**Full fill-in table: [`LAUNCH-CHECKLIST.md`](./LAUNCH-CHECKLIST.md).** Summary:

| Priority | Field | Currently on site |
|----------|-------|-------------------|
| High | Legal entity name + type | Not published (stated as pending) |
| High | Registered office address | Not published |
| High | Support email | "To be published before launch" |
| High | Billing email | "To be published before launch" |
| High | Legal & privacy emails | "To be published before launch" |
| High | Jurisdiction city (governing law) | "will be confirmed and published before launch" |
| Medium | Phone number | Not published (optional) |
| Medium | Final domain (`investiq.in` vs `investiq-sigma.vercel.app`) | No domain claimed |
| Medium | Support response-time SLAs you can honour | "Channel opens at launch" |
| Medium | Tax/GST treatment of ₹50/₹499 pricing | "will be confirmed with our accountant before billing launch" |
| Medium | Counsel approval of Terms / Privacy / Refund text ("(draft)" marker present) | Marked draft |

---

## 4. Required before Razorpay submission 📝

1. **Entity KYC package** — legal entity name, registered address, incorporation proof, bank account in the same name (Razorpay verifies these; items 1.1–1.3 of the checklist).
2. **Live support inbox** — support@ address actually receiving mail (2.1); Razorpay verification may contact it.
3. **Owned production domain** — purchase/configure the final domain and set `NEXT_PUBLIC_SITE_URL` to it (3.1–3.2). A `*.vercel.app` alias is acceptable for testing but a domain matching the entity is safer for verification.
4. **Final, counsel-approved legal pages** — Terms, Privacy, Refund & Cancellation with the "(draft)" marker removed (4.1–4.4). Razorpay reviews refund/cancellation wording for subscription products.
5. **Confirmed pricing + tax position** in writing from your accountant (5.1–5.2).
6. **Plan setup** — create the ₹50/month and ₹499/year subscription plans in the Razorpay dashboard; record plan IDs (5.4).
7. **This audit's fixes deployed** — placeholder removal, disclosure corrections and timestamp fixes must be live before anyone reviews the site (done in this pass; see §1).

*Nothing in this list is fabricatable — each item requires a real-world document, inbox, or account.*

## 5. Required before accepting live payments 💳

These are **engineering** prerequisites — none exist yet:

1. **Server-side backend** — today the app has no server at all. Live payments require: authenticated sessions (Supabase Auth), server-side subscription state, and server-side validation of every payment event.
2. **Razorpay integration, tested end-to-end** — checkout flow, webhook receiver (`payment.captured`, `subscription.charged`, `subscription.cancelled`, `refund.processed`), signature verification with `RAZORPAY_WEBHOOK_SECRET`, plan-ID-driven pricing (never trust client-sent amounts), in **test mode first**, then a real low-value production transaction.
3. **Anti-tamper boundary** — with balances currently in localStorage (§2), paid entitlements **must** live server-side: Plus access granted only by verified webhook events, never by client state. Virtual balances can stay client-side (they have no monetary meaning), but anything that gates paid features cannot.
4. **Cancellation & refund mechanics that actually work** — the policies promise self-serve cancellation and refund TATs (2-day ack / 7-day decision / 5–10-day payout); these need working endpoints before the first real charge.
5. **Renewal reminders** — the Refund Policy commits to reminder emails before renewals; email delivery (e.g. Supabase + a mail provider) must exist first.
6. **Operational readiness** — support inbox staffed to the published SLAs, webhook monitoring/failure alerting, and a documented refund runbook.
7. **Final pricing & tax** applied consistently across pricing page, checkout and invoices (from §3/§4).

**Until items 1–7 are complete, the site must — and does — continue to state
that payments are not active.**

---

### Audit trail

- Fixes applied in this pass: placeholder removal (5 pages + component),
  disclosure corrections (subscription, landing pricing, refund), timestamp
  corrections (snapshot, transactions, journal, candles, equity series),
  SLA corrections (contact), domain-claim removal (privacy).
- Gates after changes: `lint 0/0` · `tsc 0` · `build ✓` · screenshot QA
  (console clean) · axe 18/18 clean · reduced-motion sweep clean · link crawl
  0 broken · production redeployed and re-verified.
