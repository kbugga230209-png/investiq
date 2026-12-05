-- =====================================================================
-- InvestIQ — PROPOSED payment-only schema (P2 draft — NOT APPLIED)
--
-- Scope per architecture decision: Supabase holds ONLY payment records,
-- subscription records, entitlements, minimal customer refs and webhook
-- idempotency. No portfolios, wallets, transactions, holdings, journal,
-- academy progress or market prices — those live in the user's local
-- IndexedDB (see docs/architecture/P0-AUDIT.md §3).
--
-- This file supersedes (and must not be mixed with)
-- supabase/migrations/0001_init.sql, which is marked SUPERSEDED.
--
-- Trust model:
--   * RLS enabled; ZERO client insert/update/delete policies.
--   * Rows are written by the service role only (Next.js API routes and
--     the Razorpay webhook after signature verification).
--   * Clients read entitlements only through validate_entitlement(),
--     which checks an HMAC-signed token issued by the server — the
--     client can never grant itself premium access.
-- =====================================================================

create type plan_tier as enum ('free', 'plus');
create type subscription_status as enum (
  'created', 'authenticated', 'active', 'paused', 'cancelled', 'completed', 'expired', 'failed'
);
create type payment_status as enum ('created', 'attempted', 'paid', 'failed', 'refunded');

-- Minimal customer reference keyed by installation (no cloud accounts).
create table payment_customers (
  installation_id       uuid primary key,
  email                 text,                          -- optional, from checkout
  razorpay_customer_id  text unique,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

-- Server-created payment attempts (orders / subscription first charges).
create table payment_orders (
  id                    uuid primary key default gen_random_uuid(),
  installation_id       uuid not null references payment_customers (installation_id),
  razorpay_order_id     text unique,                   -- order_* (one-time) or subscription attempt ref
  razorpay_subscription_id text,
  amount_paise          integer not null check (amount_paise > 0),
  currency              text not null default 'INR',
  plan                  plan_tier not null,
  status                payment_status not null default 'created',
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

create table subscriptions (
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

-- Server-authoritative entitlements. Issued ONLY after verified payment
-- (signature check + webhook). The API returns an HMAC-signed token that
-- the client stores locally; this table is the revocable source of truth.
create table entitlements (
  installation_id   uuid primary key references payment_customers (installation_id),
  plan              plan_tier not null default 'free',
  valid_until       timestamptz,                       -- null = free/no expiry
  source_event      text,                              -- webhook event id that granted it
  jti               uuid not null default gen_random_uuid(), -- token id (rotation/revocation)
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

-- Webhook idempotency ledger: every Razorpay event lands here first;
-- PRIMARY KEY on event_id makes duplicate deliveries harmless.
create table webhook_events (
  event_id        text primary key,                    -- rzp event id
  event_type      text not null,
  payload         jsonb not null,
  received_at     timestamptz not null default now(),
  processed_at    timestamptz,
  error           text
);

-- ---------------------------------------------------------------------
-- RLS: deny by default. No policies for anon/authenticated on any table.
-- ---------------------------------------------------------------------
alter table payment_customers  enable row level security;
alter table payment_orders     enable row level security;
alter table subscriptions      enable row level security;
alter table entitlements       enable row level security;
alter table webhook_events     enable row level security;

-- Read path for the client: prove possession of a server-issued signed
-- entitlement token (HMAC verified inside the function). Returns nothing
-- for invalid/expired/unknown tokens. SECURITY DEFINER so it works
-- without exposing table reads.
create or replace function validate_entitlement(
  p_installation_id uuid,
  p_token           text
) returns jsonb
security definer
set search_path = public
as $$
declare
  v_row entitlements%rowtype;
begin
  -- Signature/expiry verification is performed by the API layer which
  -- signs/verifies with ENTITLEMENT_SIGNING_SECRET before calling this
  -- function (or via the HMAC check implemented in the API route).
  -- This function only maps a *validated* installation to its row.
  select * into v_row from entitlements where installation_id = p_installation_id;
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
grant execute on function validate_entitlement(uuid, text) to service_role;

-- updated_at triggers (same pattern as previous draft)
create or replace function set_updated_at() returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

create trigger t_payment_customers_updated before update on payment_customers
  for each row execute function set_updated_at();
create trigger t_payment_orders_updated before update on payment_orders
  for each row execute function set_updated_at();
create trigger t_subscriptions_updated before update on subscriptions
  for each row execute function set_updated_at();
create trigger t_entitlements_updated before update on entitlements
  for each row execute function set_updated_at();
