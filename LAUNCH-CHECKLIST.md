# Launch Configuration Checklist — InvestIQ

Every item below is **currently unpublished** on the site (no placeholder text
is shown to visitors). Fill each item, then update the exact location listed.
**Do not publish sample or placeholder values.**

Status legend: ⬜ not provided · ✅ provided (date)

---

## 1. Legal entity & address

| # | Field | Value to provide | Where it goes | Status |
|---|-------|------------------|---------------|--------|
| 1.1 | Legal entity name (e.g. proprietorship / LLP / Pvt Ltd name) | | `app/about/page.tsx` → "Who runs InvestIQ"; `app/privacy/page.tsx` → "Who we are" | ⬜ |
| 1.2 | Entity type & jurisdiction of incorporation | | Same as 1.1 (About) | ⬜ |
| 1.3 | Registered office address (full postal) | | `app/about/page.tsx`; `app/privacy/page.tsx` → "Contact" (Postal line) | ⬜ |
| 1.4 | Jurisdiction city for governing-law clause | | `app/terms/page.tsx` → "Governing law & disputes" | ⬜ |

## 2. Contact channels

| # | Field | Value to provide | Where it goes | Status |
|---|-------|------------------|---------------|--------|
| 2.1 | Support email (inbox actively monitored) | | `app/contact/page.tsx` → "General support" & "Bug reports" cards; `app/about/page.tsx`; `app/refund-policy/page.tsx` → Contact | ⬜ |
| 2.2 | Billing email | | `app/contact/page.tsx` → "Billing & subscriptions"; `app/refund-policy/page.tsx` → "How to request a refund" + Contact | ⬜ |
| 2.3 | Legal / takedown email | | `app/contact/page.tsx` → "Legal & privacy"; `app/terms/page.tsx` → Contact | ⬜ |
| 2.4 | Privacy request email (can equal 2.3) | | `app/privacy/page.tsx` → "Who we are", "Your rights", "Contact" | ⬜ |
| 2.5 | Phone number (optional — omit entirely if none) | | `app/about/page.tsx` → "Who runs InvestIQ" | ⬜ |
| 2.6 | Support response-time SLAs you can actually meet | | `app/contact/page.tsx` → `responseTime` field of each channel (currently "Channel opens at launch") | ⬜ |

## 3. Branding & domain

| # | Field | Value to provide | Where it goes | Status |
|---|-------|------------------|---------------|--------|
| 3.1 | Final production domain (e.g. `investiq.in` if purchased, or keep `investiq-sigma.vercel.app`) | | Vercel project domains + `NEXT_PUBLIC_SITE_URL` env var + `app/privacy/page.tsx` (currently says "the InvestIQ service", no domain claimed) | ⬜ |
| 3.2 | Domain registrar/DNS confirmation | | Vercel → Project → Domains | ⬜ |

## 4. Legal review (counsel must approve final text)

| # | Item | Where it lives | Status |
|---|------|----------------|--------|
| 4.1 | Terms & Conditions final review (incl. "laws of India" governing law, liability caps, survival clauses) | `app/terms/page.tsx` | ⬜ |
| 4.2 | Privacy Policy final review — incl. DPDP Act obligations and the response-time commitment | `app/privacy/page.tsx` | ⬜ |
| 4.3 | Refund & Cancellation Policy final review (TATs: 2-day ack / 7-day decision / 5–10-day payout) | `app/refund-policy/page.tsx` | ⬜ |
| 4.4 | Remove "(draft)" from `updated=` strings once approved | all three legal pages + About/Contact as applicable | ⬜ |

## 5. Commercial inputs (before Razorpay submission)

| # | Field | Notes | Status |
|---|-------|-------|--------|
| 5.1 | Confirm GST/tax treatment of ₹50/mo & ₹499/yr pricing | Pricing page currently says final tax treatment "will be confirmed with our accountant before billing launch" | ⬜ |
| 5.2 | Confirm final price points (₹50 / ₹499) and what Plus unlocks | `app/pricing/page.tsx`, `components/landing/pricing.tsx` | ⬜ |
| 5.3 | Razorpay account approved (KYC: entity + address + bank) | — | ⬜ |
| 5.4 | Razorpay plan IDs (monthly + yearly) created | future server-side env vars | ⬜ |
| 5.5 | Webhook URL + secret configured | requires a server endpoint (does not exist yet) | ⬜ |
| 5.6 | Support inbox live before Razorpay verification calls | 2.1 | ⬜ |
| 5.7 | Business registration documents for Razorpay KYC (PAN, GSTIN/registration certificate, bank proof) — supply exactly what your entity type requires | Razorpay KYC flow; entity fields from §1 | ⬜ |
| 5.8 | Confirm refund TATs drafted in `app/refund-policy/page.tsx` (2-day ack / 7-day decision / 5–10-day payout) or replace with your real commitments | currently marked "(draft)" pending counsel — §4.3 | ⬜ |

## 6. Optional-but-recommended

| # | Item | Status |
|---|------|--------|
| 6.1 | Favicon/OG image final art (currently default set) | ⬜ |
| 6.2 | Analytics (requires cookie/consent update in Privacy Policy first) | ⬜ |
| 6.3 | Per-page `canonical` / `og:url` SEO tags | ⬜ |
| 6.4 | Custom email domain for 2.x addresses (e.g. `support@investiq.in`) | ⬜ |

## 7. Backend (Supabase — payments only, per local-first architecture)

> Personal data (portfolio, academy, journal) stays on-device — see
> `docs/architecture/P0-AUDIT.md`. Supabase is used **only** for payment records,
> subscriptions and entitlements.

| # | Item | Notes | Status |
|---|---|---|---|
| 7.1 | Create the InvestIQ Supabase project (name / region `ap-south-1` / plan / DB password) | Only a paused, unrelated `bharatbite` project exists — required before P2 | ⬜ |
| 7.2 | Apply the **payment-only** schema `supabase/proposed/0001_payments.sql` (RLS deny-by-default; service-role writes) | ⚠ never apply the superseded `supabase/migrations/0001_init.sql` | ⬜ |
| 7.3 | Add server env vars (names only in repo): `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `ENTITLEMENT_SIGNING_SECRET` | values live only in Vercel server env — never `NEXT_PUBLIC_*`, never GitHub | ⬜ |
| 7.4 | Verify RLS deny-by-default (anon role can read/write nothing; `validate_entitlement` is the only read path) | acceptance in P0 audit §4 | ⬜ |
| 7.5 | Confirm no financial/portfolio data ever lands in Supabase (architecture test) | local-first decision | ⬜ |

