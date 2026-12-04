"use client";

import Link from "next/link";
import {
  ShieldCheck,
  GraduationCap,
  Database,
  Scale,
  Info,
} from "lucide-react";
import { Reveal, Stagger } from "@/components/motion/reveal";

const trustPoints = [
  {
    icon: GraduationCap,
    title: "An educational platform",
    description:
      "InvestIQ teaches you how investing works. It is not a brokerage, and it does not facilitate real-money trading of any kind.",
  },
  {
    icon: ShieldCheck,
    title: "Virtual currency only",
    description:
      "Every transaction in the simulator uses virtual currency. No actual securities are purchased, sold, or held on your behalf.",
  },
  {
    icon: Scale,
    title: "Simulated results ≠ real returns",
    description:
      "Past or simulated performance does not guarantee future real-world returns. Markets involve risk, including loss of capital.",
  },
  {
    icon: Database,
    title: "Data transparency",
    description:
      "Market data availability and timestamps are disclosed on every data surface. Sample and simulated data are always labelled as such.",
  },
];

export function Trust() {
  return (
    <section id="trust" className="relative py-24 sm:py-28">
      <div
        className="pointer-events-none absolute inset-0 -z-10"
        style={{
          background:
            "radial-gradient(ellipse 70% 60% at 50% 100%, rgba(16,223,142,0.06), transparent 70%)",
        }}
        aria-hidden="true"
      />

      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <Reveal className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">
            Trust &amp; transparency
          </p>
          <h2 className="mt-4 text-balance text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
            Honest about what this is —<br className="hidden sm:block" /> and
            what it isn&apos;t
          </h2>
          <p className="mt-4 text-pretty text-base leading-relaxed text-muted-foreground">
            Financial education deserves clarity. Here&apos;s exactly how
            InvestIQ works.
          </p>
        </Reveal>

        <Stagger className="mt-14 grid gap-5 sm:grid-cols-2" staggerDelay={0.08}>
          {trustPoints.map((point) => (
            <div
              key={point.title}
              className="flex gap-4 rounded-2xl border border-border bg-card p-6"
            >
              <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <point.icon className="size-5" strokeWidth={1.8} />
              </span>
              <div>
                <h3 className="text-[15px] font-semibold text-foreground">
                  {point.title}
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                  {point.description}
                </p>
              </div>
            </div>
          ))}
        </Stagger>

        {/* Disclaimer callout */}
        <Reveal delay={0.15}>
          <div className="mt-8 flex gap-4 rounded-2xl border border-warning/25 bg-warning/6 p-6">
            <Info className="mt-0.5 size-5 shrink-0 text-warning" />
            <div className="text-sm leading-relaxed text-muted-foreground">
              <p className="font-medium text-foreground">
                Educational disclaimer
              </p>
              <p className="mt-1.5">
                InvestIQ provides educational content and a market simulation
                for learning purposes only. Nothing on this platform is
                investment advice, a recommendation, or an offer to buy or
                sell securities. Always do your own research and consider
                consulting a SEBI-registered investment adviser before making
                real investment decisions.{" "}
                <Link
                  href="/terms"
                  className="text-primary underline-offset-4 hover:underline"
                >
                  Read the full disclaimer
                </Link>
                .
              </p>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
