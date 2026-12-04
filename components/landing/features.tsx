"use client";

import {
  GraduationCap,
  CandlestickChart,
  PieChart,
  FlaskConical,
  NotebookPen,
  ShieldAlert,
  Target,
} from "lucide-react";
import { Reveal } from "@/components/motion/reveal";
import type { LucideIcon } from "lucide-react";

interface Feature {
  icon: LucideIcon;
  title: string;
  description: string;
  badge?: string;
  href?: string;
}

const features: Feature[] = [
  {
    icon: GraduationCap,
    title: "Structured investing academy",
    description:
      "Six progressive modules from first principles to portfolio construction — each with lessons, quizzes and checkpoints.",
    badge: "Core",
  },
  {
    icon: CandlestickChart,
    title: "Virtual stock market",
    description:
      "Trade a simulated market with ₹1,00,000 in virtual currency. Realistic order flows, prices and portfolio impact — zero real money.",
    badge: "Core",
  },
  {
    icon: PieChart,
    title: "Portfolio tracking",
    description:
      "Watch holdings, allocation and performance update as the simulated market moves. Understand P&L before it's real.",
  },
  {
    icon: FlaskConical,
    title: "Stock analysis laboratory",
    description:
      "Inspect valuation metrics, compare companies side by side, and learn what actually moves a share price.",
    badge: "Plus",
  },
  {
    icon: NotebookPen,
    title: "Investment journal",
    description:
      "Log the thesis behind every trade and review outcomes later — the habit that separates investors from gamblers.",
    badge: "Plus",
  },
  {
    icon: ShieldAlert,
    title: "Risk management tools",
    description:
      "Position-size calculators, concentration warnings and drawdown tracking that turn risk rules into muscle memory.",
    badge: "Plus",
  },
  {
    icon: Target,
    title: "Learning challenges",
    description:
      "Time-boxed goals — build a diversified portfolio, ace a quiz sprint, hold for 60 days — with IQ Coin rewards.",
  },
];

const badgeStyles: Record<string, string> = {
  Core: "border-primary/30 bg-primary/10 text-primary",
  Plus: "border-warning/30 bg-warning/10 text-warning",
};

export function Features() {
  return (
    <section id="features" className="relative py-24 sm:py-28">
      {/* Section glow */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-px"
        style={{
          background:
            "linear-gradient(to right, transparent, rgba(16,223,142,0.35), transparent)",
        }}
      />

      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <Reveal className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">
            Features
          </p>
          <h2 className="mt-4 text-balance text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
            Everything you need to learn,
            <br className="hidden sm:block" /> practise and improve
          </h2>
          <p className="mt-4 text-pretty text-base leading-relaxed text-muted-foreground">
            One platform that connects education with practice — so knowledge
            from the classroom shows up in your decisions.
          </p>
        </Reveal>

        <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {features.map((feature, i) => (
            <Reveal
              key={feature.title}
              delay={(i % 3) * 0.08}
              className={i === 0 ? "sm:col-span-2 lg:col-span-1" : ""}
            >
              <article className="group relative flex h-full flex-col overflow-hidden rounded-2xl border border-border bg-card p-6 transition-all duration-300 hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-[0_16px_48px_-24px_rgba(16,223,142,0.35)]">
                {/* Hover glow */}
                <div
                  className="pointer-events-none absolute -right-16 -top-16 size-40 rounded-full opacity-0 blur-3xl transition-opacity duration-500 group-hover:opacity-100"
                  style={{ background: "rgba(16,223,142,0.14)" }}
                  aria-hidden="true"
                />

                <div className="relative flex items-start justify-between gap-3">
                  <span className="flex size-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <feature.icon className="size-5" strokeWidth={1.8} />
                  </span>
                  {feature.badge && (
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${badgeStyles[feature.badge]}`}
                    >
                      {feature.badge === "Plus" ? "InvestIQ Plus" : "Included"}
                    </span>
                  )}
                </div>

                <h3 className="relative mt-5 text-base font-semibold text-foreground">
                  {feature.title}
                </h3>
                <p className="relative mt-2.5 text-sm leading-relaxed text-muted-foreground">
                  {feature.description}
                </p>
              </article>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
