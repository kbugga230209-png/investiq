"use client";

/**
 * Subscription page (P3) — live entitlement state + checkout.
 * Shows pending/successful/failed/cancelled/expired/restored payment states
 * via <PaymentStatus />, the real current plan from the server, and the
 * upgrade flow (Razorpay test mode).
 */
import Link from "next/link";
import {
  Check,
  Sparkles,
  CreditCard,
  ShieldCheck,
  CalendarClock,
  Info,
} from "lucide-react";
import { Reveal, Stagger } from "@/components/motion/reveal";
import { PaymentStatus } from "@/components/payments/payment-status";
import { UpgradeButton } from "@/components/payments/upgrade-button";
import { useEntitlement } from "@/components/providers/entitlement-provider";

const freeFeatures = [
  "Beginner investing lessons",
  "Basic virtual portfolio",
  "Basic simulator access",
  "Module quizzes",
];

const plusFeatures = [
  "Full learning academy (all 6 modules)",
  "Advanced simulator tools",
  "Portfolio analytics & insights",
  "Investment journal",
  "Sandbox mode",
  "Advanced learning challenges",
];

function fmtDate(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export default function SubscriptionPage() {
  const { entitlement, loading } = useEntitlement();
  const isPlus = entitlement.active && entitlement.plan === "plus";

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
      <Reveal>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          Subscription
        </h1>
        <p className="mt-1.5 max-w-2xl text-sm text-muted-foreground">
          You&apos;re currently on the{" "}
          <strong className="text-foreground">{isPlus ? "InvestIQ Plus" : "Free"}</strong>{" "}
          plan.{" "}
          {isPlus
            ? "Your entitlement is stored with this device and restored on every visit."
            : "Upgrade to InvestIQ Plus to unlock the full academy and advanced tools."}
        </p>
      </Reveal>

      {/* Payment / entitlement states */}
      <Reveal delay={0.04} className="mt-6">
        <PaymentStatus />
      </Reveal>

      {/* Current plan banner */}
      <Reveal delay={0.06} className="mt-4">
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border bg-card px-5 py-4">
          <div className="flex items-center gap-3.5">
            <span
              className={`flex size-10 items-center justify-center rounded-xl ${
                isPlus ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"
              }`}
            >
              {isPlus ? (
                <Sparkles className="size-5" strokeWidth={1.8} />
              ) : (
                <ShieldCheck className="size-5" strokeWidth={1.8} />
              )}
            </span>
            <div>
              <p className="text-sm font-medium text-foreground">
                Current plan: {loading ? "…" : isPlus ? "InvestIQ Plus" : "Free"}
              </p>
              <p className="text-xs text-muted-foreground">
                {isPlus
                  ? `Active until ${fmtDate(entitlement.validUntil)} · auto-renews via Razorpay`
                  : "No payment method on file · no charges pending"}
              </p>
            </div>
          </div>
          <span
            className={`rounded-full px-3 py-1 text-[11px] font-semibold ${
              isPlus
                ? "border border-positive/40 bg-positive/10 text-positive"
                : "border border-border bg-background text-muted-foreground"
            }`}
          >
            {isPlus ? "Active" : "Free plan"}
          </span>
        </div>
      </Reveal>

      {/* Plans */}
      <Stagger className="mt-7 grid gap-6 md:grid-cols-2" staggerDelay={0.1}>
        {/* Free */}
        <div className="flex flex-col rounded-2xl border border-border bg-card p-6">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-foreground">Free</h2>
            <span className="rounded-full border border-border px-2.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
              {isPlus ? "Included" : "Your plan"}
            </span>
          </div>
          <div className="mt-4 flex items-baseline gap-1.5">
            <span className="font-mono text-3xl font-semibold text-foreground tnum">
              ₹0
            </span>
            <span className="text-sm text-muted-foreground">/ month</span>
          </div>
          <ul className="mt-5 flex-1 space-y-2.5">
            {freeFeatures.map((f) => (
              <li key={f} className="flex items-start gap-2.5 text-sm text-foreground/85">
                <Check className="mt-0.5 size-4 shrink-0 text-primary" />
                {f}
              </li>
            ))}
          </ul>
          <div className="mt-6 rounded-lg border border-border bg-background/60 px-4 py-3 text-center text-xs text-muted-foreground">
            {isPlus ? "Baseline plan — always available" : "You are currently on this plan"}
          </div>
        </div>

        {/* Plus */}
        <div className="relative flex flex-col overflow-hidden rounded-2xl border border-primary/40 bg-card p-6 shadow-[0_0_60px_-24px_rgba(16,223,142,0.5)]">
          <div
            className="pointer-events-none absolute -right-16 -top-16 size-48 rounded-full blur-3xl"
            style={{ background: "rgba(16,223,142,0.12)" }}
            aria-hidden="true"
          />
          <div className="relative flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-semibold text-foreground">
              <Sparkles className="size-4 text-primary" />
              InvestIQ Plus
            </h2>
            <span className="rounded-full border border-primary/40 bg-primary/12 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-primary">
              Full access
            </span>
          </div>
          <div className="relative mt-4 flex flex-wrap items-baseline gap-x-3">
            <span className="font-mono text-3xl font-semibold text-foreground tnum">
              ₹50
            </span>
            <span className="text-sm text-muted-foreground">/ month</span>
            <span className="font-mono text-sm text-muted-foreground tnum">
              or ₹499 / year
            </span>
          </div>
          <ul className="relative mt-5 flex-1 space-y-2.5">
            {plusFeatures.map((f) => (
              <li key={f} className="flex items-start gap-2.5 text-sm text-foreground/85">
                <Check className="mt-0.5 size-4 shrink-0 text-primary" />
                {f}
              </li>
            ))}
          </ul>
          <div className="relative mt-6">
            <UpgradeButton defaultCycle="monthly" />
            <p className="relative mt-3 text-center text-[11px] leading-relaxed text-muted-foreground">
              Razorpay test mode — no real charges. Cancel anytime; access runs
              to the end of the paid period.
            </p>
          </div>
        </div>
      </Stagger>

      {/* Terms */}
      <Reveal delay={0.15} className="mt-7">
        <div className="rounded-2xl border border-border bg-[#0c100e] p-6">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <CalendarClock className="size-4 text-primary" />
            Subscription terms (summary)
          </h3>
          <ul className="mt-3.5 space-y-2.5 text-sm leading-relaxed text-muted-foreground">
            <li className="flex gap-2.5">
              <Info className="mt-0.5 size-4 shrink-0 text-muted-foreground/70" />
              <span>
                <strong className="text-foreground/90">Renewal:</strong> paid
                plans renew automatically each period (₹50 monthly or ₹499
                yearly) unless cancelled before the renewal date. Renewals are
                processed only through signature-verified Razorpay webhooks.
              </span>
            </li>
            <li className="flex gap-2.5">
              <Info className="mt-0.5 size-4 shrink-0 text-muted-foreground/70" />
              <span>
                <strong className="text-foreground/90">Cancellation:</strong>{" "}
                cancel anytime; access continues until the end of the paid
                period. No further charges after cancellation.
              </span>
            </li>
            <li className="flex gap-2.5">
              <Info className="mt-0.5 size-4 shrink-0 text-muted-foreground/70" />
              <span>
                <strong className="text-foreground/90">Refunds:</strong>{" "}
                governed by the{" "}
                <Link
                  href="/refund-policy"
                  className="text-primary underline-offset-4 hover:underline"
                >
                  Refund &amp; Cancellation Policy
                </Link>
                .
              </span>
            </li>
            <li className="flex gap-2.5">
              <CreditCard className="mt-0.5 size-4 shrink-0 text-muted-foreground/70" />
              <span>
                <strong className="text-foreground/90">Billing status:</strong>{" "}
                checkout currently runs in <strong>Razorpay test mode</strong> —
                orders, signature verification and entitlement restore are all
                live, but no real money is charged. Live billing switches on
                only after payment-account approval and an explicit launch.
              </span>
            </li>
          </ul>
        </div>
      </Reveal>
    </div>
  );
}
