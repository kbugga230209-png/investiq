/**
 * Payments data access (P2) — SERVER ONLY.
 *
 * Two interchangeable backends behind one interface:
 *  - Supabase (service role) when SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY
 *    are configured — the production path. The service role bypasses RLS;
 *    there are ZERO client policies (deny-by-default, see migration
 *    0002_payments.sql).
 *  - In-memory store for development/tests (mocked payment responses).
 *
 * Scope guard: this module may only ever touch the five payment tables
 * (payment_customers, payment_orders, subscriptions, entitlements,
 * webhook_events). It has no code path to portfolios, wallets, transactions,
 * journals or academy data — those remain local-first (P1).
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { supabaseServiceEnv } from "@/lib/server/config";
import type { BillingCycle, PlanId } from "@/lib/server/pricing";

export type OrderStatus = "created" | "attempted" | "paid" | "failed" | "refunded";
export type SubscriptionStatus =
  | "created"
  | "authenticated"
  | "active"
  | "past_due"
  | "paused"
  | "cancelled"
  | "completed"
  | "expired"
  | "failed";

export interface OrderRow {
  razorpayOrderId: string;
  installationId: string;
  razorpaySubscriptionId?: string | null;
  amountPaise: number;
  currency: string;
  plan: PlanId;
  cycle: BillingCycle;
  status: OrderStatus;
  paymentId?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SubscriptionRow {
  installationId: string;
  razorpaySubscriptionId: string;
  plan: PlanId;
  status: SubscriptionStatus;
  currentPeriodStart?: string | null;
  currentPeriodEnd?: string | null;
  cancelAtPeriodEnd: boolean;
  updatedAt: string;
}

export interface EntitlementRow {
  installationId: string;
  plan: "free" | "plus";
  validUntil?: string | null;
  sourceEvent?: string | null;
  jti: string;
  updatedAt: string;
}

/**
 * Claim outcomes:
 *  - "claimed"   → this caller owns processing (fresh insert OR takeover of a
 *                  failed / lease-expired row — crash recovery);
 *  - "duplicate" → another delivery is processed or currently in-flight
 *                  (fresh lease); must NOT be reprocessed.
 */
export type WebhookClaim = "claimed" | "duplicate";

/** How long a 'processing' claim blocks redeliveries before it is retried. */
export const WEBHOOK_LEASE_MS = 5 * 60_000;

export interface PaymentsDb {
  claimWebhookEvent(
    eventId: string,
    eventType: string,
    payload: unknown,
    now?: Date,
  ): Promise<WebhookClaim>;
  finishWebhookEvent(eventId: string, patch: { processed?: boolean; error?: string }): Promise<void>;
  upsertCustomer(installationId: string): Promise<void>;
  createOrder(order: OrderRow): Promise<void>;
  getOrderByRzpId(rzpOrderId: string): Promise<OrderRow | null>;
  markOrderPaid(rzpOrderId: string, paymentId: string): Promise<void>;
  markOrderStatus(rzpOrderId: string, status: OrderStatus): Promise<void>;
  getSubscription(installationId: string): Promise<SubscriptionRow | null>;
  getSubscriptionByRzpId(razorpaySubscriptionId: string): Promise<SubscriptionRow | null>;
  putSubscription(row: SubscriptionRow): Promise<void>;
  getEntitlement(installationId: string): Promise<EntitlementRow | null>;
  putEntitlement(row: EntitlementRow): Promise<void>;
}

/* ------------------------------ in-memory -------------------------------- */

export interface WebhookEventMemRow {
  eventType: string;
  status: "processing" | "processed" | "failed";
  claimedAt: number;
  processedAt?: string;
  error?: string;
}

class MemoryPaymentsDb implements PaymentsDb {
  events = new Map<string, WebhookEventMemRow>();
  customers = new Set<string>();
  orders = new Map<string, OrderRow>();
  subscriptions = new Map<string, SubscriptionRow>();
  entitlements = new Map<string, EntitlementRow>();

  async claimWebhookEvent(
    eventId: string,
    eventType: string,
    _payload: unknown,
    now: Date = new Date(),
  ): Promise<WebhookClaim> {
    const existing = this.events.get(eventId);
    if (!existing) {
      this.events.set(eventId, {
        eventType,
        status: "processing",
        claimedAt: now.getTime(),
      });
      return "claimed";
    }
    const leaseFresh =
      existing.status === "processing" && now.getTime() - existing.claimedAt < WEBHOOK_LEASE_MS;
    if (existing.status === "processed" || leaseFresh) return "duplicate";
    // Failed or lease-expired (crash between claim and finish) → take over.
    existing.status = "processing";
    existing.claimedAt = now.getTime();
    existing.error = undefined;
    return "claimed";
  }
  async finishWebhookEvent(eventId: string, patch: { processed?: boolean; error?: string }): Promise<void> {
    const row = this.events.get(eventId);
    if (!row) return;
    if (patch.processed) {
      row.status = "processed";
      row.processedAt = new Date().toISOString();
      row.error = undefined;
    } else if (patch.error !== undefined) {
      row.status = "failed";
      row.error = patch.error;
    }
  }
  async upsertCustomer(installationId: string): Promise<void> {
    this.customers.add(installationId);
  }
  async createOrder(order: OrderRow): Promise<void> {
    this.orders.set(order.razorpayOrderId, { ...order });
  }
  async getOrderByRzpId(rzpOrderId: string): Promise<OrderRow | null> {
    const row = this.orders.get(rzpOrderId);
    return row ? { ...row } : null;
  }
  async markOrderPaid(rzpOrderId: string, paymentId: string): Promise<void> {
    const row = this.orders.get(rzpOrderId);
    if (!row) return;
    row.status = "paid";
    row.paymentId = paymentId;
    row.updatedAt = new Date().toISOString();
  }
  async markOrderStatus(rzpOrderId: string, status: OrderStatus): Promise<void> {
    const row = this.orders.get(rzpOrderId);
    if (!row) return;
    row.status = status;
    row.updatedAt = new Date().toISOString();
  }
  async getSubscription(installationId: string): Promise<SubscriptionRow | null> {
    const row = this.subscriptions.get(installationId);
    return row ? { ...row } : null;
  }
  async getSubscriptionByRzpId(razorpaySubscriptionId: string): Promise<SubscriptionRow | null> {
    for (const row of this.subscriptions.values()) {
      if (row.razorpaySubscriptionId === razorpaySubscriptionId) return { ...row };
    }
    return null;
  }
  async putSubscription(row: SubscriptionRow): Promise<void> {
    this.subscriptions.set(row.installationId, { ...row });
  }
  async getEntitlement(installationId: string): Promise<EntitlementRow | null> {
    const row = this.entitlements.get(installationId);
    return row ? { ...row } : null;
  }
  async putEntitlement(row: EntitlementRow): Promise<void> {
    this.entitlements.set(row.installationId, { ...row });
  }
}

let memorySingleton: MemoryPaymentsDb | null = null;

export function resetPaymentsDbForTests(): void {
  memorySingleton = null;
  supabaseSingleton = null;
}

/** Test helper: inspect a webhook claim row (memory backend). */
export function _getWebhookEventForTests(
  eventId: string,
): WebhookEventMemRow | undefined {
  return memorySingleton?.events.get(eventId);
}

/** Test helper: simulate the passage of time for a claim lease (crash recovery). */
export function _backdateWebhookClaimForTests(eventId: string, msAgo: number): void {
  const row = memorySingleton?.events.get(eventId);
  if (row) row.claimedAt = Date.now() - msAgo;
}

/* -------------------------------- supabase ------------------------------- */

let supabaseSingleton: SupabaseClient | null = null;

function supabase(): SupabaseClient | null {
  const env = supabaseServiceEnv();
  if (!env) return null;
  if (!supabaseSingleton) {
    supabaseSingleton = createClient(env.url, env.serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return supabaseSingleton;
}

function mapOrder(r: Record<string, unknown>): OrderRow {
  return {
    razorpayOrderId: String(r.razorpay_order_id),
    installationId: String(r.installation_id),
    razorpaySubscriptionId: (r.razorpay_subscription_id as string | null) ?? null,
    amountPaise: Number(r.amount_paise),
    currency: String(r.currency ?? "INR"),
    plan: r.plan as PlanId,
    cycle: (r.cycle as BillingCycle) ?? "monthly",
    status: r.status as OrderStatus,
    paymentId: (r.payment_id as string | null) ?? null,
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  };
}

class SupabasePaymentsDb implements PaymentsDb {
  constructor(private client: SupabaseClient) {}

  async claimWebhookEvent(
    eventId: string,
    eventType: string,
    payload: unknown,
    now: Date = new Date(),
  ): Promise<WebhookClaim> {
    const { error } = await this.client.from("webhook_events").insert({
      event_id: eventId,
      event_type: eventType,
      payload: payload as object,
      status: "processing",
      claimed_at: now.toISOString(),
    });
    if (!error) return "claimed";
    if (error.code !== "23505") throw new Error(`webhook claim failed: ${error.message}`);

    // Row exists: decide duplicate vs. crash-recovery takeover.
    const { data, error: readErr } = await this.client
      .from("webhook_events")
      .select("status, claimed_at")
      .eq("event_id", eventId)
      .maybeSingle();
    if (readErr) throw new Error(`webhook claim read failed: ${readErr.message}`);
    if (!data) return "duplicate"; // raced with a delete — acknowledge
    const status = String((data as { status: string }).status);
    const claimedAt = Date.parse(String((data as { claimed_at: string }).claimed_at));
    const leaseFresh = status === "processing" && now.getTime() - claimedAt < WEBHOOK_LEASE_MS;
    if (status === "processed" || leaseFresh) return "duplicate";

    // Optimistic takeover: only succeeds if nobody else re-claimed meanwhile.
    const { data: taken, error: updErr } = await this.client
      .from("webhook_events")
      .update({ status: "processing", claimed_at: now.toISOString(), error: null })
      .eq("event_id", eventId)
      .eq("status", status)
      .eq("claimed_at", (data as { claimed_at: string }).claimed_at)
      .select("event_id");
    if (updErr) throw new Error(`webhook takeover failed: ${updErr.message}`);
    return taken && taken.length > 0 ? "claimed" : "duplicate";
  }
  async finishWebhookEvent(eventId: string, patch: { processed?: boolean; error?: string }): Promise<void> {
    await this.client
      .from("webhook_events")
      .update(
        patch.processed
          ? { status: "processed", processed_at: new Date().toISOString(), error: null }
          : { status: "failed", error: patch.error ?? "unknown" },
      )
      .eq("event_id", eventId);
  }
  async upsertCustomer(installationId: string): Promise<void> {
    const { error } = await this.client
      .from("payment_customers")
      .upsert({ installation_id: installationId }, { onConflict: "installation_id", ignoreDuplicates: true });
    if (error) throw new Error(`customer upsert failed: ${error.message}`);
  }
  async createOrder(order: OrderRow): Promise<void> {
    const { error } = await this.client.from("payment_orders").insert({
      installation_id: order.installationId,
      razorpay_order_id: order.razorpayOrderId,
      razorpay_subscription_id: order.razorpaySubscriptionId ?? null,
      amount_paise: order.amountPaise,
      currency: order.currency,
      plan: order.plan,
      cycle: order.cycle,
      status: order.status,
      payment_id: order.paymentId ?? null,
    });
    if (error) throw new Error(`order insert failed: ${error.message}`);
  }
  async getOrderByRzpId(rzpOrderId: string): Promise<OrderRow | null> {
    const { data, error } = await this.client
      .from("payment_orders")
      .select("*")
      .eq("razorpay_order_id", rzpOrderId)
      .maybeSingle();
    if (error) throw new Error(`order read failed: ${error.message}`);
    return data ? mapOrder(data as Record<string, unknown>) : null;
  }
  async markOrderPaid(rzpOrderId: string, paymentId: string): Promise<void> {
    const { error } = await this.client
      .from("payment_orders")
      .update({ status: "paid", payment_id: paymentId, updated_at: new Date().toISOString() })
      .eq("razorpay_order_id", rzpOrderId);
    if (error) throw new Error(`order paid update failed: ${error.message}`);
  }
  async markOrderStatus(rzpOrderId: string, status: OrderStatus): Promise<void> {
    const { error } = await this.client
      .from("payment_orders")
      .update({ status, updated_at: new Date().toISOString() })
      .eq("razorpay_order_id", rzpOrderId);
    if (error) throw new Error(`order status update failed: ${error.message}`);
  }
  async getSubscription(installationId: string): Promise<SubscriptionRow | null> {
    const { data, error } = await this.client
      .from("subscriptions")
      .select("*")
      .eq("installation_id", installationId)
      .maybeSingle();
    if (error) throw new Error(`subscription read failed: ${error.message}`);
    if (!data) return null;
    const r = data as Record<string, unknown>;
    return {
      installationId: String(r.installation_id),
      razorpaySubscriptionId: String(r.razorpay_subscription_id),
      plan: r.plan as PlanId,
      status: r.status as SubscriptionStatus,
      currentPeriodStart: (r.current_period_start as string | null) ?? null,
      currentPeriodEnd: (r.current_period_end as string | null) ?? null,
      cancelAtPeriodEnd: Boolean(r.cancel_at_period_end),
      updatedAt: String(r.updated_at),
    };
  }
  async getSubscriptionByRzpId(razorpaySubscriptionId: string): Promise<SubscriptionRow | null> {
    const { data, error } = await this.client
      .from("subscriptions")
      .select("*")
      .eq("razorpay_subscription_id", razorpaySubscriptionId)
      .maybeSingle();
    if (error) throw new Error(`subscription read failed: ${error.message}`);
    if (!data) return null;
    const r = data as Record<string, unknown>;
    return {
      installationId: String(r.installation_id),
      razorpaySubscriptionId: String(r.razorpay_subscription_id),
      plan: r.plan as PlanId,
      status: r.status as SubscriptionStatus,
      currentPeriodStart: (r.current_period_start as string | null) ?? null,
      currentPeriodEnd: (r.current_period_end as string | null) ?? null,
      cancelAtPeriodEnd: Boolean(r.cancel_at_period_end),
      updatedAt: String(r.updated_at),
    };
  }
  async putSubscription(row: SubscriptionRow): Promise<void> {
    const { error } = await this.client.from("subscriptions").upsert({
      installation_id: row.installationId,
      razorpay_subscription_id: row.razorpaySubscriptionId,
      plan: row.plan,
      status: row.status,
      current_period_start: row.currentPeriodStart ?? null,
      current_period_end: row.currentPeriodEnd ?? null,
      cancel_at_period_end: row.cancelAtPeriodEnd,
      updated_at: row.updatedAt,
    });
    if (error) throw new Error(`subscription upsert failed: ${error.message}`);
  }
  async getEntitlement(installationId: string): Promise<EntitlementRow | null> {
    const { data, error } = await this.client
      .from("entitlements")
      .select("*")
      .eq("installation_id", installationId)
      .maybeSingle();
    if (error) throw new Error(`entitlement read failed: ${error.message}`);
    if (!data) return null;
    const r = data as Record<string, unknown>;
    return {
      installationId: String(r.installation_id),
      plan: r.plan as "free" | "plus",
      validUntil: (r.valid_until as string | null) ?? null,
      sourceEvent: (r.source_event as string | null) ?? null,
      jti: String(r.jti),
      updatedAt: String(r.updated_at),
    };
  }
  async putEntitlement(row: EntitlementRow): Promise<void> {
    const { error } = await this.client.from("entitlements").upsert({
      installation_id: row.installationId,
      plan: row.plan,
      valid_until: row.validUntil ?? null,
      source_event: row.sourceEvent ?? null,
      jti: row.jti,
      updated_at: row.updatedAt,
    });
    if (error) throw new Error(`entitlement upsert failed: ${error.message}`);
  }
}

/** Backend factory: Supabase when configured, otherwise in-memory (dev/tests). */
export function createPaymentsDb(): PaymentsDb {
  if (supabase()) return new SupabasePaymentsDb(supabase()!);
  if (!memorySingleton) memorySingleton = new MemoryPaymentsDb();
  return memorySingleton;
}
