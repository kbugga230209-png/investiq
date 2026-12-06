-- =====================================================================
-- InvestIQ P2 — payment-only schema (NON-DESTRUCTIVE migration)
--
-- Branch: arch/p2-payments · Supersedes supabase/proposed/0001_payments.sql
-- (same design; adds payment_orders.cycle + explicit privilege revokes).
-- NEVER mixes with personal data: no portfolios, wallets, transactions,
-- holdings, journal or academy tables exist here — those stay in the
-- user's local IndexedDB (P1, docs/architecture/P0-AUDIT.md §3).
--
-- Safe to re-run: types are created inside DO blocks, tables use
-- IF NOT EXISTS, triggers are drop-and-recreate. No DROP TABLE, no
-- destructive ALTER of existing data.
--
-- Trust model:
--   * RLS enabled on every table with ZERO client policies (deny default).
--   * Table grants to anon/authenticated are explicitly REVOKED (defense
--     in depth on top of RLS).
--   * All writes come from the Next.js server (service role) after
--     signature verification; the service role bypasses RLS by design.
--   * Clients can never grant themselves Plus: entitlements are minted
--     only by the server (HMAC-signed tokens, docs/architecture/
--     ENTITLEMENT-SPEC.md).
--
-- Apply via: Supabase SQL editor, or `supabase db push` once a project
-- is approved by the user (P0/P2 rule: never create a project without
-- an explicit decision).
-- =====================================================================

-- ---------- enums (idempotent) ----------
do $$ begin
  create type plan_tier as enum ('free', 'plus');
exception when duplicate_object then null; end $$;

do $$ begin
  create type subscription_status as enum (
    'created', 'authenticated', 'active', 'past_due', 'paused',
    'cancelled', 'completed', 'expired', 'failed'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type payment_status as enum ('created', 'attempted', 'paid', 'failed', 'refunded');
exception when duplicate_object then null; end $$;

-- ---------- payment_customers: minimal installation-keyed reference ----------
create table if not exists payment_customers (
  installation_id       uuid primary key,
  email                 text,                          -- optional, from checkout
  razorpay_customer_id  text unique,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

-- ---------- payment_orders: server-created payment attempts ----------
create table if not exists payment_orders (
  id                    uuid primary key default gen_random_uuid(),
  installation_id       uuid not null references payment_customers (installation_id),
  razorpay_order_id     text unique not null,
  razorpay_subscription_id text,
  amount_paise          integer not null check (amount_paise > 0),
  currency              text not null default 'INR',
  plan                  plan_tier not null,
  cycle                 text not null default 'monthly'
                          check (cycle in ('monthly', 'annual')),
  status                payment_status not null default 'created',
  payment_id            text,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

-- ---------- subscriptions: lifecycle rows keyed by installation ----------
create table if not exists subscriptions (
  id                        uuid primary key default gen_random_uuid(),
  installation_id           uuid not null references payment_customers (installation_id),
  razorpay_subscription_id  text unique not null,
  plan                      plan_tier not null default 'plus',
  status                    subscription_status not null default 'created',
  current_period_start      timestamptz,
  current_period_end        timestamptz,
  cancel_at_period_end      boolean not null default false,
  created_at                timestamptz not null default now(),
  updated_at                timestamptz not null default now()
);

-- ---------- entitlements: server-authoritative Plus access ----------
create table if not exists entitlements (
  installation_id   uuid primary key references payment_customers (installation_id),
  plan              plan_tier not null default 'free',
  valid_until       timestamptz,                       -- null = no expiry (free)
  source_event      text,                              -- webhook/verify event that granted it
  jti               uuid not null default gen_random_uuid(), -- token id (rotation/revocation)
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

-- ---------- webhook_events: idempotency ledger (PK = duplicate shield) ----------
-- Claim lifecycle (crash recovery, see docs/architecture/P2-REVIEW-FIXES.md):
--   processing (claimed_at = lease start) → processed | failed
-- Redeliveries are 'duplicate' while processed or while a lease is fresh;
-- 'failed' or lease-expired rows are re-claimable so a crash between claim
-- and finish can never strand an event as unprocessed forever.
create table if not exists webhook_events (
  event_id        text primary key,
  event_type      text not null,
  payload         jsonb not null,
  status          text not null default 'processing'
                    check (status in ('processing', 'processed', 'failed')),
  claimed_at      timestamptz not null default now(),
  received_at     timestamptz not null default now(),
  processed_at    timestamptz,
  error           text
);

-- Additive guards (no-op when the table above was created with them; keeps
-- the migration safe if an earlier partial apply lacked these columns).
alter table webhook_events add column if not exists status text
  default 'processing' check (status in ('processing', 'processed', 'failed'));
alter table webhook_events add column if not exists claimed_at timestamptz default now();
-- Backfill legacy rows (applied before claim states existed).
update webhook_events
   set status = case when processed_at is not null then 'processed' else 'failed' end,
       claimed_at = coalesce(claimed_at, received_at, now())
 where status is null;

-- =====================================================================
-- RLS: DENY BY DEFAULT. Zero policies for anon/authenticated on any
-- table — even service-role-less keys read/write nothing.
-- =====================================================================
alter table payment_customers enable row level security;
alter table payment_orders      enable row level security;
alter table subscriptions       enable row level security;
alter table entitlements        enable row level security;
alter table webhook_events      enable row level security;

-- Defense in depth: revoke the default Supabase table grants from the
-- client roles. The service role keeps access (bypasses RLS).
revoke all on table payment_customers from anon, authenticated;
revoke all on table payment_orders      from anon, authenticated;
revoke all on table subscriptions       from anon, authenticated;
revoke all on table entitlements        from anon, authenticated;
revoke all on table webhook_events      from anon, authenticated;

-- Read path helper for a *validated* token (HMAC verified in the API
-- layer before this function is ever used with a trusted token).
-- SECURITY DEFINER, executable by service_role only.
create or replace function validate_entitlement(
  p_installation_id uuid,
  p_token           text
) returns jsonb
security definer
set search_path = ''          -- fully pinned: no schema is searched implicitly
as $$
declare
  v_row public.entitlements%rowtype;
begin
  select * into v_row from public.entitlements where installation_id = p_installation_id;
  if not found then
    return jsonb_build_object('plan', 'free', 'valid', false);
  end if;
  return jsonb_build_object(
    'plan', v_row.plan,
    'valid', v_row.plan = 'plus'
      and (v_row.valid_until is null or v_row.valid_until > now()),
    'valid_until', v_row.valid_until,
    'jti', v_row.jti
  );
end;
$$ language plpgsql;

revoke execute on function validate_entitlement(uuid, text) from public, anon, authenticated;
-- Server-side roles only: never granted to anon/authenticated/public.
grant execute on function validate_entitlement(uuid, text) to service_role, postgres;

-- ---------- updated_at triggers (idempotent) ----------
create or replace function set_updated_at() returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

drop trigger if exists t_payment_customers_updated on payment_customers;
create trigger t_payment_customers_updated before update on payment_customers
  for each row execute function set_updated_at();

drop trigger if exists t_payment_orders_updated on payment_orders;
create trigger t_payment_orders_updated before update on payment_orders
  for each row execute function set_updated_at();

drop trigger if exists t_subscriptions_updated on subscriptions;
create trigger t_subscriptions_updated before update on subscriptions
  for each row execute function set_updated_at();

drop trigger if exists t_entitlements_updated on entitlements;
create trigger t_entitlements_updated before update on entitlements
  for each row execute function set_updated_at();
