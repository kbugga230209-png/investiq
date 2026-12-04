import type { Metadata } from "next";
import Link from "next/link";
import { PublicPage } from "@/components/layout/page-hero";
import { Reveal, Stagger } from "@/components/motion/reveal";
import { Check, Sparkles, ShieldCheck, Info, X } from "lucide-react";

export const metadata: Metadata = {
  title: "Pricing",
  description:
    "InvestIQ pricing: free plan forever, InvestIQ Plus at ₹50/month or ₹499/year. Transparent terms — no hidden charges.",
};

const comparison: Array<{
  feature: string;
  free: boolean | string;
  plus: boolean | string;
}> = [
  { feature: "Beginner investing lessons", free: true, plus: true },
  { feature: "Basic virtual portfolio", free: true, plus: true },
  { feature: "Basic simulator access", free: true, plus: true },
  { feature: "Module quizzes with instant feedback", free: true, plus: true },
  { feature: "Progress tracking", free: true, plus: true },
  { feature: "Full learning academy (6 modules)", free: false, plus: true },
  { feature: "Advanced simulator tools", free: false, plus: true },
  { feature: "Portfolio analytics & insights", free: false, plus: true },
  { feature: "Investment journal", free: false, plus: true },
  { feature: "Sandbox mode", free: false, plus: true },
  { feature: "Advanced learning challenges", free: false, plus: true },
  { feature: "Priority support", free: false, plus: true },
];

export default function PricingPage() {
  return (
    <PublicPage
      eyebrow="Pricing"
      title="Simple, honest pricing."
      description="Start free — the free plan is genuinely useful, not a trial. Upgrade to InvestIQ Plus when you want the full academy and advanced tools."
    >
      {/* Plans */}
      <Stagger className="grid gap-6 md:grid-cols-2" staggerDelay={0.1}>
        {/* Free */}
        <div className="flex flex-col rounded-2xl border border-border bg-card p-7">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-foreground">Free</h2>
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
            Learn the basics and practise with virtual money. No card needed.
          </p>

          <ul className="mt-6 flex-1 space-y-3">
            {[
              "Beginner investing lessons",
              "Basic virtual portfolio (₹1,00,000 virtual)",
              "Basic simulator access",
              "Module quizzes with instant feedback",
              "Progress tracking",
              "Community challenges (basic)",
            ].map((f) => (
              <li
                key={f}
                className="flex items-start gap-2.5 text-sm text-foreground/85"
              >
                <Check className="mt-0.5 size-4 shrink-0 text-primary" />
                {f}
              </li>
            ))}
          </ul>

          <Link
            href="/sign-up"
            className="mt-7 inline-flex h-11 items-center justify-center rounded-lg border border-border text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Get started free
          </Link>
        </div>

        {/* Plus */}
        <div className="relative flex flex-col overflow-hidden rounded-2xl border border-primary/40 bg-card p-7 shadow-[0_0_60px_-24px_rgba(16,223,142,0.5)]">
          <div
            className="pointer-events-none absolute -right-20 -top-20 size-56 rounded-full blur-3xl"
            style={{ background: "rgba(16,223,142,0.14)" }}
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
            Annual plan works out to ₹41.6/month — save 17%.
          </p>

          <ul className="relative mt-6 flex-1 space-y-3">
            {[
              "Everything in Free, plus:",
              "Full learning academy (all 6 modules)",
              "Advanced simulator tools",
              "Portfolio analytics & insights",
              "Investment journal",
              "Sandbox mode for experiments",
              "Advanced learning challenges",
              "Priority support",
            ].map((f, i) => (
              <li
                key={f}
                className="flex items-start gap-2.5 text-sm text-foreground/85"
              >
                <Check className="mt-0.5 size-4 shrink-0 text-primary" />
                {f}
                {i === 0 && (
                  <span className="sr-only">— included features below</span>
                )}
              </li>
            ))}
          </ul>

          <div className="relative mt-7">
            <button
              type="button"
              disabled
              className="h-11 w-full cursor-not-allowed rounded-lg bg-primary/40 text-sm font-semibold text-primary-foreground/80"
              aria-disabled="true"
            >
              Upgrade — payments not yet activated
            </button>
            <p className="mt-3 text-center text-[11px] leading-relaxed text-muted-foreground">
              Secure Razorpay checkout will go live after payment account
              approval. No charges occur before then.
            </p>
          </div>
        </div>
      </Stagger>

      {/* Comparison table */}
      <Reveal delay={0.1} className="mt-12">
        <div className="overflow-hidden rounded-2xl border border-border bg-card">
          <div className="border-b border-border px-5 py-4 sm:px-6">
            <h2 className="text-sm font-semibold text-foreground">
              Plan comparison
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[480px] text-left">
              <thead>
                <tr className="border-b border-border text-[11px] uppercase tracking-wider text-muted-foreground">
                  <th className="px-5 py-3 font-medium sm:px-6">Feature</th>
                  <th className="px-4 py-3 text-center font-medium">Free</th>
                  <th className="px-4 py-3 text-center font-medium text-primary">
                    Plus
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {comparison.map((row) => (
                  <tr key={row.feature} className="transition-colors hover:bg-accent/30">
                    <td className="px-5 py-3.5 text-sm text-foreground/90 sm:px-6">
                      {row.feature}
                    </td>
                    <td className="px-4 py-3.5 text-center">
                      {row.free === true ? (
                        <Check className="mx-auto size-4 text-positive" />
                      ) : (
                        <X className="mx-auto size-4 text-muted-foreground/50" />
                      )}
                    </td>
                    <td className="bg-primary/4 px-4 py-3.5 text-center">
                      {row.plus === true ? (
                        <Check className="mx-auto size-4 text-positive" />
                      ) : (
                        <X className="mx-auto size-4 text-muted-foreground/50" />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </Reveal>

      {/* Billing terms */}
      <Reveal delay={0.12} className="mt-10">
        <div className="rounded-2xl border border-border bg-[#0c100e] p-6 sm:p-8">
          <h2 className="flex items-center gap-2 text-base font-semibold text-foreground">
            <ShieldCheck className="size-5 text-primary" />
            Billing, renewal &amp; cancellation — in plain words
          </h2>

          <div className="mt-5 space-y-4 text-sm leading-relaxed text-muted-foreground">
            <p>
              <strong className="text-foreground">
                Payments are not live yet.
              </strong>{" "}
              InvestIQ is preparing to activate subscription billing through
              Razorpay. Until that account is approved and configured, this
              site does not collect any payment — the upgrade button is
              intentionally disabled rather than fake.
            </p>
            <p>
              <strong className="text-foreground">When billing activates:</strong>{" "}
              Plus subscriptions will renew automatically for the period you
              choose (₹50 per month or ₹499 per year), and you can cancel at
              any time from Subscription settings. Cancelling stops future
              renewals; your access continues until the end of the period you
              already paid for.
            </p>
            <p>
              <strong className="text-foreground">Refunds:</strong> handled per
              our{" "}
              <Link
                href="/refund-policy"
                className="text-primary underline-offset-4 hover:underline"
              >
                Refund &amp; Cancellation Policy
              </Link>
              . Full contractual terms live in our{" "}
              <Link
                href="/terms"
                className="text-primary underline-offset-4 hover:underline"
              >
                Terms &amp; Conditions
              </Link>
              .
            </p>
            <p className="flex gap-2.5 rounded-lg border border-warning/30 bg-warning/6 px-4 py-3.5 text-xs">
              <Info className="mt-0.5 size-4 shrink-0 text-warning" />
              <span>
                All prices are in Indian Rupees (INR) and inclusive of
                applicable taxes where required. Final tax treatment will be
                confirmed with our accountant before billing launch.
              </span>
            </p>
          </div>
        </div>
      </Reveal>
    </PublicPage>
  );
}
