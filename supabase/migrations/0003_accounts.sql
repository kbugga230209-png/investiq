-- =====================================================================
-- InvestIQ P2.5 — account linkage (NON-DESTRUCTIVE, additive only)
--
-- Product decision: one email account works on website + Android APK;
-- Plus purchased on either platform unlocks Plus on the other. Personal
-- application data (portfolios, wallets, ledgers, academy, journals)
-- STAYS in the user's local IndexedDB — this file only links the
-- payments/auth records to Supabase Auth accounts.
--
-- Design:
--   * `account_id` columns are NULLABLE and added with IF NOT EXISTS —
--     safe to re-run, never drops or rewrites existing installation-bound
--     rows (legacy devices keep working until they sign in).
--   * Linking happens SERVER-SIDE on first sign-in (link-on-first-sign-in
--     backfill in lib/server/db.ts `linkInstallationToAccount`) using the
--     service role — there is no SQL backfill because only the server can
--     prove which installation belongs to which newly-authenticated user.
--   * Linking is one-way and steal-proof: an installation already linked
--     to a DIFFERENT account can never be re-linked (server rejects), and
--     account_id is only ever written where it is currently NULL.
--   * FK to auth.users ties rows to Supabase Auth identities (auth schema
--     exists on every Supabase project). ON DELETE SET NULL keeps payment
--     history while dropping the account association if the auth user is
--     deleted.
--   * RLS posture from 0002 is unchanged: deny-all, zero client policies,
--     service role only.
--
-- Apply: Supabase SQL editor or `supabase db push` — ONLY on a project
-- and at a time explicitly approved by the user (never applied by CI).
-- =====================================================================

-- ---------- account linkage columns (idempotent) ----------
alter table payment_customers add column if not exists account_id uuid
  references auth.users (id) on delete set null;
alter table payment_orders     add column if not exists account_id uuid
  references auth.users (id) on delete set null;
alter table subscriptions      add column if not exists account_id uuid
  references auth.users (id) on delete set null;
alter table entitlements      add column if not exists account_id uuid
  references auth.users (id) on delete set null;

-- ---------- lookup indexes for account-scoped reads ----------
create index if not exists idx_payment_customers_account
  on payment_customers (account_id);
create index if not exists idx_payment_orders_account
  on payment_orders (account_id);
create index if not exists idx_subscriptions_account
  on subscriptions (account_id);
create index if not exists idx_entitlements_account
  on entitlements (account_id);

-- Note: installation_id columns, primary keys and foreign keys from 0002
-- are intentionally untouched — they remain the device factor and the
-- legacy (pre-account) identity. One account may link MULTIPLE
-- installations; account-scoped reads pick the strongest entitlement
-- (plus > free, latest valid_until) in application code.
