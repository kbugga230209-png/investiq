"use client";

import Link from "next/link";
import { Check, Sparkles, ArrowRight } from "lucide-react";
import { Reveal, Stagger } from "@/components/motion/reveal";
import { Button } from "@/components/ui/button";
import { playSound } from "@/lib/sfx";
import { cn } from "@/lib/utils";

const freeFeatures = [
  "Beginner investing lessons",
  "Basic virtual portfolio (₹1,00,000 virtual)",
  "Basic simulator access",
  "Module quizzes with instant feedback",
  "Progress tracking",
];

const plusFeatures = [
  "Full learning academy (all 6 modules)",
  "Advanced simulator tools",
  "Portfolio analytics & insights",
  "Investment journal",
  "Sandbox mode for experiments",
  "Advanced learning challenges",
  "Priority support",
];

/**
 * Pricing — honest terms. Checkout runs in Razorpay TEST mode (P3); the UI
 * states this explicitly instead of implying live billing.
 */
export function Pricing() {
  return (
    <section id="pricing" className="relative py-24 sm:py-28">
      <div
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-px"
        style={{
          background:
            "linear-gradient(to right, transparent, rgba(16,223,142,0.35), transparent)",
        }}
        aria-hidden="true"
      />

      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <Reveal className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">
            Pricing
          </p>
          <h2 className="mt-4 text-balance text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
            Start free. Upgrade when
            <br className="hidden sm:block" /> you&apos;re ready to go deeper.
          </h2>
          <p className="mt-4 text-pretty text-base leading-relaxed text-muted-foreground">
            No hidden charges. The free plan stays useful — Plus unlocks the
            full academy and advanced tools.
          </p>
        </Reveal>

        <Stagger className="mx-auto mt-14 grid max-w-4xl gap-6 md:grid-cols-2" staggerDelay={0.12}>
          {/* Free plan */}
          <div className="flex flex-col rounded-2xl border border-border bg-card p-7">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-foreground">Free</h3>
              <span className="rounded-full border border-border px-2.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                Forever free
              </span>
            </div>
            <div className="mt-5 flex items-baseline gap-1.5">
              <span className="font-mono text-4xl font-semibold text-foreground tnum">
                ₹0
              </span>
              <span className="text-sm text-muted-foreground">/ month</span>
            </div>
            <p className="mt-2 text-sm text-muted-foreground">
              Everything you need to start learning and practising.
            </p>

            <ul className="mt-6 flex-1 space-y-3">
              {freeFeatures.map((f) => (
                <li key={f} className="flex items-start gap-2.5 text-sm text-foreground/85">
                  <Check className="mt-0.5 size-4 shrink-0 text-primary" />
                  {f}
                </li>
              ))}
            </ul>

            <Button
              variant="outline"
              size="lg"
              asChild
              className="mt-8 w-full"
            >
              <Link href="/sign-up" onClick={() => playSound("click")}>
                Get started free
              </Link>
            </Button>
          </div>

          {/* Plus plan */}
          <div className="relative flex flex-col overflow-hidden rounded-2xl border border-primary/40 bg-card p-7 shadow-[0_0_60px_-24px_rgba(16,223,142,0.5)]">
            {/* Highlight glow */}
            <div
              className="pointer-events-none absolute -right-20 -top-20 size-56 rounded-full blur-3xl"
              style={{ background: "rgba(16,223,142,0.12)" }}
              aria-hidden="true"
            />

            <div className="relative flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-base font-semibold text-foreground">
                <Sparkles className="size-4 text-primary" />
                InvestIQ Plus
              </h3>
              <span className="rounded-full border border-primary/40 bg-primary/12 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-primary">
                Full access
              </span>
            </div>

            <div className="relative mt-5 flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <span className="font-mono text-4xl font-semibold text-foreground tnum">
                ₹50
              </span>
              <span className="text-sm text-muted-foreground">/ month</span>
              <span className="font-mono text-sm text-muted-foreground tnum">
                or ₹499 / year
              </span>
            </div>
            <p className="relative mt-2 text-sm text-muted-foreground">
              Works out to ₹41.6/month on the annual plan — save 17%.
            </p>

            <ul className="relative mt-6 flex-1 space-y-3">
              {plusFeatures.map((f) => (
                <li key={f} className="flex items-start gap-2.5 text-sm text-foreground/85">
                  <Check className="mt-0.5 size-4 shrink-0 text-primary" />
                  {f}
                </li>
              ))}
            </ul>

            <Button
              size="lg"
              asChild
              className="relative mt-8 w-full gap-2 font-semibold shadow-[0_0_32px_-10px_rgba(16,223,142,0.6)]"
            >
              <Link href="/pricing" onClick={() => playSound("click")}>
                View plans
                <ArrowRight className="size-4" />
              </Link>
            </Button>
          </div>
        </Stagger>

        {/* Honest billing note */}
        <Reveal delay={0.2}>
          <div className="mx-auto mt-10 max-w-3xl rounded-xl border border-border bg-[#0c100e] px-6 py-5">
            <h4 className={cn("text-sm font-medium text-foreground")}>
              About billing &amp; subscriptions
            </h4>
            <ul className="mt-3 space-y-2 text-sm leading-relaxed text-muted-foreground">
              <li>
                • Checkout runs through Razorpay in <strong>test mode</strong>:
                the full payment flow is live (order, verification,
                entitlement restore) but no real money is charged. Live
                billing switches on only after payment-account approval and
                an explicit launch.
              </li>
              <li>
                • Once live billing is active, paid plans will renew
                automatically for the chosen period (monthly or annual) unless
                cancelled before the renewal date. You can cancel anytime from
                Subscription settings — access continues until the end of the
                paid period.
              </li>
              <li>
                • Refunds follow our{" "}
                <Link
                  href="/refund-policy"
                  className="text-primary underline-offset-4 hover:underline"
                >
                  Refund &amp; Cancellation Policy
                </Link>
                . Full terms are in our{" "}
                <Link
                  href="/terms"
                  className="text-primary underline-offset-4 hover:underline"
                >
                  Terms &amp; Conditions
                </Link>
                .
              </li>
            </ul>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
