"use client";

/**
 * Payment & entitlement status banner (P3).
 *
 * Surfaces every required state:
 *  - pending      → checkout in progress (driven by the dialog; shown here
 *                   as a subtle "checkout in progress" line when phase is set)
 *  - successful   → payment just completed this session
 *  - failed / cancelled → last checkout outcome
 *  - restored     → Plus found active on initial load (refresh/reload/return)
 *  - expired      → subscription ended or period passed → back to Free
 *  - cancelled    → cancelled but access runs to period end
 */
import * as React from "react";
import {
  CheckCircle2,
  XCircle,
  Info,
  RotateCcw,
  Clock3,
  Loader2,
  Sparkles,
} from "lucide-react";
import { useEntitlement } from "@/components/providers/entitlement-provider";
import { cn } from "@/lib/utils";

function fmtDate(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

const variants = {
  success: "border-positive/40 bg-positive/10 text-positive",
  danger: "border-destructive/40 bg-destructive/10 text-destructive",
  warning: "border-warning/40 bg-warning/10 text-warning",
  muted: "border-border bg-card text-muted-foreground",
  info: "border-primary/40 bg-primary/10 text-primary",
} as const;

type Variant = keyof typeof variants;

function Banner({
  variant,
  icon,
  title,
  detail,
  testid,
}: {
  variant: Variant;
  icon: React.ReactNode;
  title: React.ReactNode;
  detail?: React.ReactNode;
  testid: string;
}) {
  return (
    <div
      role="status"
      data-testid={testid}
      className={cn("flex items-start gap-3 rounded-xl border px-4 py-3.5", variants[variant])}
    >
      <span className="mt-0.5 shrink-0">{icon}</span>
      <div className="min-w-0">
        <p className="text-sm font-semibold">{title}</p>
        {detail && <p className="mt-0.5 text-xs leading-relaxed opacity-90">{detail}</p>}
      </div>
    </div>
  );
}

export function PaymentStatus({ className }: { className?: string }) {
  const { loading, available, entitlement, restored, paymentPhase, paymentError } = useEntitlement();

  if (loading) {
    return (
      <div
        className={cn("flex items-center gap-3 rounded-xl border border-border bg-card px-4 py-3.5", className)}
        data-testid="status-loading"
      >
        <Loader2 className="size-4 animate-spin text-primary" aria-hidden="true" />
        <span className="text-sm text-muted-foreground">Checking your plan…</span>
      </div>
    );
  }

  if (!available) {
    return (
      <Banner
        variant="warning"
        icon={<Info className="size-4" aria-hidden="true" />}
        title="Plan status unavailable"
        detail="Couldn't reach the payments service. Your local app keeps working — we'll retry automatically."
        testid="status-unavailable"
      />
    );
  }

  // 1. Checkout in-flight states take priority.
  if (paymentPhase === "creating" || paymentPhase === "checkout" || paymentPhase === "verifying") {
    return (
      <div
        className={cn("flex items-center gap-3 rounded-xl border border-primary/40 bg-primary/10 px-4 py-3.5", className)}
        data-testid="status-pending"
      >
        <Loader2 className="size-4 animate-spin text-primary" aria-hidden="true" />
        <span className="text-sm font-medium text-primary">
          {paymentPhase === "verifying"
            ? "Verifying your payment…"
            : paymentPhase === "creating"
              ? "Creating your order…"
              : "Checkout in progress…"}
        </span>
      </div>
    );
  }

  if (paymentPhase === "successful") {
    return (
      <Banner
        variant="success"
        icon={<CheckCircle2 className="size-4" aria-hidden="true" />}
        title="Payment successful — InvestIQ Plus is active"
        detail={`Valid until ${fmtDate(entitlement.validUntil)}. Access is stored with your device and restored on every visit.`}
        testid="status-success"
      />
    );
  }

  if (paymentPhase === "failed") {
    return (
      <Banner
        variant="danger"
        icon={<XCircle className="size-4" aria-hidden="true" />}
        title="Payment failed"
        detail={paymentError ?? "No money was moved. You can retry anytime."}
        testid="status-failed"
      />
    );
  }

  if (paymentPhase === "cancelled") {
    return (
      <Banner
        variant="muted"
        icon={<Info className="size-4" aria-hidden="true" />}
        title="Checkout cancelled"
        detail="Nothing was charged — your card details were never collected."
        testid="status-cancelled"
      />
    );
  }

  const { plan, active, validUntil, subscription } = entitlement;

  // 2. Active Plus — cancelled-scheduled / restored / plain active.
  //    (No Date.now in render: the server's `active` flag already encodes
  //    "validUntil in the future" at fetch time.)
  if (plan === "plus" && active) {
    if (subscription?.cancelAtPeriodEnd) {
      return (
        <Banner
          variant="warning"
          icon={<Clock3 className="size-4" aria-hidden="true" />}
          title="Subscription cancelled"
          detail={`Renewals stopped — Plus access continues until ${fmtDate(validUntil)}, then this device returns to Free.`}
          testid="status-cancelled-scheduled"
        />
      );
    }
    if (restored) {
      return (
        <Banner
          variant="info"
          icon={<RotateCcw className="size-4" aria-hidden="true" />}
          title="Plus access restored"
          detail={`Welcome back — your InvestIQ Plus subscription is active until ${fmtDate(validUntil)}.`}
          testid="status-restored"
        />
      );
    }
    return (
      <Banner
        variant="success"
        icon={<Sparkles className="size-4" aria-hidden="true" />}
        title="InvestIQ Plus active"
        detail={`Valid until ${fmtDate(validUntil)}.`}
        testid="status-plus-active"
      />
    );
  }

  // 3. Free, but a subscription history exists → expired / ended.
  if (subscription) {
    const periodEnd = subscription.currentPeriodEnd;
    const wasCancelled =
      subscription.status === "cancelled" || subscription.status === "halted";
    return (
      <Banner
        variant="warning"
        icon={<Clock3 className="size-4" aria-hidden="true" />}
        title={wasCancelled ? "Subscription ended" : "Subscription expired"}
        detail={`Your Plus period ended${periodEnd ? ` on ${fmtDate(periodEnd)}` : ""} — this device is on Free. Renew to restore Plus.`}
        testid={wasCancelled ? "status-ended" : "status-expired"}
      />
    );
  }

  // 4. Plain free plan — no banner (the Free card already says it).
  return null;
}
