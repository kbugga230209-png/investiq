-- =====================================================================
-- ⚠ SUPERSEDED (4 Dec 2026) — DO NOT APPLY
-- This draft stored wallets/holdings/transactions/journal/academy in
-- Supabase. The adopted local-first architecture keeps ALL personal
-- data in the user's local IndexedDB; Supabase is payments-only.
-- Use supabase/proposed/0001_payments.sql instead.
-- See docs/architecture/P0-AUDIT.md.
-- =====================================================================

-- =====================================================================
-- InvestIQ — baseline schema (M4 migration plan, phase P2)
-- Review file: NOT yet applied to any project (see M4-SUPABASE-PLAN.md §7).
--
-- Design rules enforced here:
--   * RLS on every table, deny by default
--   * money tables (wallets/holdings/transactions/orders) have NO client
--     write policies — writes only via SECURITY DEFINER RPCs
--   * transactions ledger is append-only (UPDATE blocked; DELETE only via
--     the sanctioned reset function's local GUC)
--   * prices are read from market_snapshots server-side, never trusted
--     from the client
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------
create type order_side as enum ('buy', 'sell');
create type order_status as enum ('pending', 'filled', 'rejected', 'cancelled');
create type ledger_type as enum ('deposit', 'buy', 'sell', 'reward', 'dividend', 'refund', 'adjustment');
create type plan_tier as enum ('free', 'plus');
create type subscription_status as enum ('created', 'authenticated', 'active', 'paused', 'cancelled', 'completed', 'expired');
create type progress_status as enum ('locked', 'available', 'in-progress', 'completed');

-- ---------------------------------------------------------------------
-- Identity
-- ---------------------------------------------------------------------
create table profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  username     text,
  display_name text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Learning (content itself stays in the app bundle; only user state here)
-- ---------------------------------------------------------------------
create table lesson_progress (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  module_id   text not null,
  lesson_id   text not null,
  status      progress_status not null default 'available',
  completed_at timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (user_id, module_id, lesson_id)
);

-- Server-held answer keys (anti-cheat): populated from sample content in P1.
create table quiz_answer_keys (
  quiz_id      text not null,
  question_id  text not null,
  correct_key  text not null,
  primary key (quiz_id, question_id)
);

create table quiz_attempts (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  quiz_id     text not null,
  answers     jsonb not null,
  score       integer not null check (score >= 0),
  passed      boolean not null default false,
  created_at  timestamptz not null default now()
);

create table journal_entries (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  symbol     text,
  title      text not null,
  thesis     text not null,
  emotion    text check (emotion in ('Confident', 'Neutral', 'Anxious', 'Greedy', 'Fearful')),
  tags       text[] not null default '{}',
  entry_date date not null default current_date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Challenge definitions live in app code; this is per-user state only.
create table user_challenges (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users (id) on delete cascade,
  challenge_id text not null,
  status       text not null default 'active' check (status in ('active', 'completed', 'failed')),
  started_at   timestamptz not null default now(),
  completed_at timestamptz,
  unique (user_id, challenge_id)
);

-- ---------------------------------------------------------------------
-- Market data (server-held; sample snapshot until a licensed feed lands)
-- ---------------------------------------------------------------------
create table market_snapshots (
  symbol        text primary key,
  name          text not null,
  sector        text not null,
  price         numeric(14,2) not null check (price > 0),
  prev_close    numeric(14,2) not null check (prev_close > 0),
  source        text not null default 'sample-snapshot-2026-12-03',
  is_simulated  boolean not null default true,  -- must flip false only with licensed data
  captured_at   timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Money (server-authoritative; no client write policies)
-- ---------------------------------------------------------------------
create table wallets (
  user_id      uuid primary key references auth.users (id) on delete cascade,
  cash_balance numeric(14,2) not null default 100000 check (cash_balance >= 0),
  coins        integer not null default 3250 check (coins >= 0),
  updated_at   timestamptz not null default now()
);

create table holdings (
  user_id       uuid not null references auth.users (id) on delete cascade,
  symbol        text not null,
  qty           integer not null check (qty > 0),
  avg_buy_price numeric(14,4) not null check (avg_buy_price > 0),
  updated_at    timestamptz not null default now(),
  primary key (user_id, symbol)
);

create table transactions (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users (id) on delete cascade,
  type          ledger_type not null,
  symbol        text,
  qty           integer check (qty is null or qty > 0),
  price         numeric(14,2) check (price is null or price > 0),
  amount        numeric(14,2) not null,          -- signed: credits +, debits −
  realised_pnl  numeric(14,2) not null default 0,
  description   text,
  order_id      uuid,
  created_at    timestamptz not null default now()
);

create table orders (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  symbol      text not null,
  side        order_side not null,
  qty         integer not null check (qty > 0),
  price       numeric(14,4) not null check (price > 0),  -- server price at fill time
  status      order_status not null default 'filled',
  created_at  timestamptz not null default now(),
  filled_at   timestamptz
);

-- ---------------------------------------------------------------------
-- Payments (webhook/service-role writes only)
-- ---------------------------------------------------------------------
create table subscriptions (
  id                      uuid primary key default gen_random_uuid(),
  user_id                 uuid not null references auth.users (id) on delete cascade,
  plan                    plan_tier not null default 'free',
  status                  subscription_status not null default 'created',
  provider                text not null default 'razorpay',
  provider_subscription_id text,
  provider_customer_id    text,
  current_period_start    timestamptz,
  current_period_end      timestamptz,
  cancel_at_period_end    boolean not null default false,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now(),
  unique (provider_subscription_id)
);

create table entitlements (
  user_id     uuid not null references auth.users (id) on delete cascade,
  key         text not null,                 -- e.g. 'plus', 'academy-full'
  granted_at  timestamptz not null default now(),
  expires_at  timestamptz,
  source      text not null,                 -- e.g. 'razorpay:sub_xxx'
  primary key (user_id, key)
);

-- ---------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------
create or replace function set_updated_at() returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

create trigger t_profiles_updated before update on profiles
  for each row execute function set_updated_at();
create trigger t_lesson_progress_updated before update on lesson_progress
  for each row execute function set_updated_at();
create trigger t_journal_updated before update on journal_entries
  for each row execute function set_updated_at();
create trigger t_wallets_updated before update on wallets
  for each row execute function set_updated_at();
create trigger t_holdings_updated before update on holdings
  for each row execute function set_updated_at();
create trigger t_subscriptions_updated before update on subscriptions
  for each row execute function set_updated_at();

-- Append-only ledger: no UPDATE ever; DELETE only inside reset_portfolio
-- (which sets the local GUC below for the duration of its transaction).
create or replace function ledger_append_only() returns trigger as $$
begin
  if tg_op = 'UPDATE' then
    raise exception 'transactions are append-only';
  end if;
  if tg_op = 'DELETE' and coalesce(current_setting('app.ledger_reset', true), '') <> 'on' then
    raise exception 'transactions cannot be deleted (only reset_portfolio may)';
  end if;
  return old;
end;
$$ language plpgsql;

create trigger t_transactions_immutable
  before update or delete on transactions
  for each row execute function ledger_append_only();

-- ---------------------------------------------------------------------
-- Row Level Security (deny by default)
-- ---------------------------------------------------------------------
alter table profiles          enable row level security;
alter table lesson_progress   enable row level security;
alter table quiz_answer_keys  enable row level security;
alter table quiz_attempts     enable row level security;
alter table journal_entries   enable row level security;
alter table user_challenges   enable row level security;
alter table market_snapshots  enable row level security;
alter table wallets           enable row level security;
alter table holdings          enable row level security;
alter table transactions      enable row level security;
alter table orders            enable row level security;
alter table subscriptions     enable row level security;
alter table entitlements      enable row level security;

-- profiles: own-row CRUD
create policy p_profiles_select on profiles for select
  using (auth.uid() = id);
create policy p_profiles_insert on profiles for insert
  with check (auth.uid() = id);
create policy p_profiles_update on profiles for update
  using (auth.uid() = id) with check (auth.uid() = id);

-- learning / journal / challenges: own-row CRUD
create policy p_lesson_progress_all on lesson_progress for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy p_quiz_attempts_ins on quiz_attempts for insert
  with check (auth.uid() = user_id);
create policy p_quiz_attempts_sel on quiz_attempts for select
  using (auth.uid() = user_id);
create policy p_journal_all on journal_entries for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy p_user_challenges_all on user_challenges for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- answer keys: readable only via SECURITY DEFINER functions (no client policy)
-- market prices: any signed-in user may read (needed to render charts)
create policy p_market_select on market_snapshots for select
  to authenticated using (true);

-- money tables: SELECT own rows only. NO insert/update/delete policies.
create policy p_wallets_select on wallets for select
  using (auth.uid() = user_id);
create policy p_holdings_select on holdings for select
  using (auth.uid() = user_id);
create policy p_transactions_select on transactions for select
  using (auth.uid() = user_id);
create policy p_orders_select on orders for select
  using (auth.uid() = user_id);

-- payments: SELECT own only — writes happen via service role / webhook
create policy p_subscriptions_select on subscriptions for select
  using (auth.uid() = user_id);
create policy p_entitlements_select on entitlements for select
  using (auth.uid() = user_id);

-- ---------------------------------------------------------------------
-- RPCs (SECURITY DEFINER — the ONLY write path for money)
-- ---------------------------------------------------------------------

-- Place a market order. Client sends symbol + side + qty ONLY; the price is
-- read from market_snapshots. Wallet row is locked for the whole update so
-- wallet → holdings → ledger → order commit or roll back together.
create or replace function place_order(
  p_symbol text,
  p_side   order_side,
  p_qty    integer
) returns uuid
security definer
set search_path = public
as $$
declare
  v_uid        uuid := auth.uid();
  v_price      numeric(14,2);
  v_cash       numeric(14,2);
  v_held       integer;
  v_avg        numeric(14,4);
  v_cost       numeric(14,2);
  v_proceeds   numeric(14,2);
  v_realised   numeric(14,2) := 0;
  v_order_id   uuid;
  v_new_qty    integer;
  v_new_avg    numeric(14,4);
begin
  if v_uid is null then
    raise exception 'not authenticated';
  end if;
  if p_qty is null or p_qty <= 0 or p_qty <> floor(p_qty) then
    raise exception 'quantity must be a positive whole number';
  end if;

  select price into v_price from market_snapshots where symbol = p_symbol;
  if v_price is null or v_price <= 0 then
    raise exception 'unknown symbol %', p_symbol;
  end if;

  -- lock the wallet for the duration of the transaction
  select cash_balance into v_cash from wallets where user_id = v_uid for update;
  if not found then
    raise exception 'wallet missing';
  end if;

  if p_side = 'buy' then
    v_cost := round(p_qty * v_price, 2);
    if v_cash < v_cost then
      raise exception 'insufficient cash: need %, have %', v_cost, v_cash;
    end if;
    update wallets set cash_balance = cash_balance - v_cost where user_id = v_uid;

    select qty, avg_buy_price into v_held, v_avg
      from holdings where user_id = v_uid and symbol = p_symbol for update;
    if not found then
      insert into holdings (user_id, symbol, qty, avg_buy_price)
      values (v_uid, p_symbol, p_qty, v_price);
    else
      v_new_qty := v_held + p_qty;
      v_new_avg := round(((v_held * v_avg) + (p_qty * v_price)) / v_new_qty, 4);
      update holdings set qty = v_new_qty, avg_buy_price = v_new_avg
        where user_id = v_uid and symbol = p_symbol;
    end if;
  else -- sell
    select qty, avg_buy_price into v_held, v_avg
      from holdings where user_id = v_uid and symbol = p_symbol for update;
    if not found or v_held < p_qty then
      raise exception 'not enough % held to sell', p_symbol;
    end if;
    v_proceeds := round(p_qty * v_price, 2);
    v_realised := round(v_proceeds - (p_qty * v_avg), 2);
    update wallets set cash_balance = cash_balance + v_proceeds where user_id = v_uid;
    if v_held = p_qty then
      delete from holdings where user_id = v_uid and symbol = p_symbol;
    else
      update holdings set qty = v_held - p_qty where user_id = v_uid and symbol = p_symbol;
    end if;
  end if;

  insert into orders (user_id, symbol, side, qty, price, status, filled_at)
  values (v_uid, p_symbol, p_side, p_qty, v_price, 'filled', now())
  returning id into v_order_id;

  insert into transactions (user_id, type, symbol, qty, price, amount, realised_pnl, description, order_id)
  values (
    v_uid, p_side::text::ledger_type, p_symbol, p_qty, v_price,
    case when p_side = 'buy' then -round(p_qty * v_price, 2) else round(p_qty * v_price, 2) end,
    v_realised,
    case when p_side = 'buy' then 'Bought ' || p_qty || ' ' || p_symbol
         else 'Sold ' || p_qty || ' ' || p_symbol end,
    v_order_id
  );

  return v_order_id;
end;
$$ language plpgsql;

-- Demo reset: restore seed wallet + seed holdings, clearing the user's ledger.
-- The ONLY sanctioned DELETE path for transactions (via local GUC).
create or replace function reset_portfolio() returns void
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'not authenticated';
  end if;
  perform set_config('app.ledger_reset', 'on', true);
  delete from transactions where user_id = v_uid;
  delete from holdings where user_id = v_uid;
  delete from orders where user_id = v_uid;
  insert into wallets (user_id, cash_balance, coins) values (v_uid, 43589, 3250)
    on conflict (user_id) do update set cash_balance = 43589, coins = 3250;
  -- seed holdings (sample ledger replay — mirror of lib/trading.ts)
  insert into holdings (user_id, symbol, qty, avg_buy_price) values
    (v_uid, 'RELIANCE',   15, 1402.10),
    (v_uid, 'HDFCBANK',   10, 1688.00),
    (v_uid, 'INFY',        5, 1955.40),
    (v_uid, 'TATAMOTORS',  5,  815.00),
    (v_uid, 'ITC',         5,  491.60),
    (v_uid, 'SBIN',        5,  845.75);
  insert into transactions (user_id, type, amount, description)
  values (v_uid, 'deposit', 100000, 'Initial virtual balance credited');
end;
$$ language plpgsql;

-- Score a quiz against server-held answer keys.
create or replace function record_quiz_attempt(
  p_quiz_id text,
  p_answers jsonb
) returns uuid
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_total integer;
  v_correct integer := 0;
  v_id uuid;
  r record;
begin
  if v_uid is null then
    raise exception 'not authenticated';
  end if;
  select count(*) into v_total from quiz_answer_keys where quiz_id = p_quiz_id;
  if v_total = 0 then
    raise exception 'unknown quiz %', p_quiz_id;
  end if;
  for r in select question_id, correct_key from quiz_answer_keys where quiz_id = p_quiz_id loop
    if p_answers ->> r.question_id = r.correct_key then
      v_correct := v_correct + 1;
    end if;
  end loop;
  insert into quiz_attempts (user_id, quiz_id, answers, score, passed)
  values (v_uid, p_quiz_id, p_answers, v_correct, v_correct = v_total)
  returning id into v_id;
  return v_id;
end;
$$ language plpgsql;

-- Auto-create wallet + profile on signup
create or replace function handle_new_user() returns trigger
security definer
set search_path = public
as $$
begin
  insert into profiles (id) values (new.id) on conflict do nothing;
  insert into wallets (user_id) values (new.id) on conflict do nothing;
  insert into subscriptions (user_id, plan, status) values (new.id, 'free', 'created')
    on conflict do nothing;
  return new;
end;
$$ language plpgsql;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function handle_new_user();

-- ---------------------------------------------------------------------
-- Grants (RLS still gates access; these grant the *ability* to be gated)
-- ---------------------------------------------------------------------
grant select on profiles, lesson_progress, quiz_attempts, journal_entries,
  user_challenges, market_snapshots, wallets, holdings, transactions,
  orders, subscriptions, entitlements to authenticated;
grant insert, update, delete on profiles, lesson_progress, journal_entries,
  user_challenges to authenticated;
grant insert on quiz_attempts to authenticated;
grant execute on function place_order(text, order_side, integer),
  reset_portfolio(), record_quiz_attempt(text, jsonb) to authenticated;

-- Helpful indexes
create index idx_transactions_user_created on transactions (user_id, created_at desc);
create index idx_orders_user_created on orders (user_id, created_at desc);
create index idx_quiz_attempts_user on quiz_attempts (user_id, quiz_id, created_at desc);
create index idx_journal_user_date on journal_entries (user_id, entry_date desc);
