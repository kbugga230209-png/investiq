"use client";

import {
  BookOpen,
  BadgeCheck,
  Coins,
  CandlestickChart,
  ChartNoAxesCombined,
} from "lucide-react";
import { Reveal, Stagger, AnimatedCount } from "@/components/motion/reveal";

const steps = [
  {
    icon: BookOpen,
    title: "Learn a concept",
    description:
      "Short, structured lessons on investing fundamentals — written for beginners, no jargon dumps.",
  },
  {
    icon: BadgeCheck,
    title: "Test your understanding",
    description:
      "Instant-feedback quizzes after every lesson lock the knowledge in before you move on.",
  },
  {
    icon: Coins,
    title: "Earn virtual currency",
    description:
      "Score points and collect IQ Coins for completed lessons, quizzes and challenges.",
  },
  {
    icon: CandlestickChart,
    title: "Practise in the simulator",
    description:
      "Build a virtual portfolio and trade a simulated market with your coin-funded balance.",
  },
  {
    icon: ChartNoAxesCombined,
    title: "Analyse your performance",
    description:
      "Track returns, review decisions in your journal, and see exactly where your habits improve.",
  },
];

export function HowItWorks() {
  return (
    <section id="how-it-works" className="relative py-24 sm:py-28">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <Reveal className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">
            How it works
          </p>
          <h2 className="mt-4 text-balance text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
            A learning journey that sticks
          </h2>
          <p className="mt-4 text-pretty text-base leading-relaxed text-muted-foreground">
            InvestIQ follows a deliberate loop: learn, test, earn, practise,
            analyse. Each cycle builds real intuition — not just theory.
          </p>
        </Reveal>

        <Stagger className="relative mt-16 grid gap-6 sm:grid-cols-2 lg:grid-cols-5">
          {steps.map((step, i) => (
            <div
              key={step.title}
              className="group relative flex h-full flex-col rounded-2xl border border-border bg-card p-5 transition-colors duration-300 hover:border-primary/30"
            >
              {/* Step number */}
              <span className="absolute right-4 top-4 font-mono text-3xl font-semibold text-foreground/6 transition-colors group-hover:text-primary/15 tnum">
                {String(i + 1).padStart(2, "0")}
              </span>

              <span className="flex size-11 items-center justify-center rounded-xl bg-primary/10 text-primary transition-all duration-300 group-hover:bg-primary group-hover:text-primary-foreground">
                <step.icon className="size-5" strokeWidth={1.8} />
              </span>

              <h3 className="mt-4 text-[15px] font-semibold text-foreground">
                {step.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                {step.description}
              </p>

              {/* Connector line between steps on large screens */}
              {i < steps.length - 1 && (
                <span
                  className="absolute -right-3 top-1/2 hidden h-px w-6 bg-border lg:block"
                  aria-hidden="true"
                >
                  <span className="absolute -top-px left-0 h-px w-0 bg-primary/60 transition-all duration-500 group-hover:w-full" />
                </span>
              )}
            </div>
          ))}
        </Stagger>

        {/* Stats band */}
        <Reveal delay={0.2}>
          <div className="mt-16 grid gap-px overflow-hidden rounded-2xl border border-border bg-border sm:grid-cols-3">
            {[
              { value: 6, suffix: "", label: "structured modules" },
              { value: 43, suffix: "+", label: "lessons & quizzes" },
              { value: 100000, suffix: "", label: "virtual ₹ to start", format: true },
            ].map((stat) => (
              <div
                key={stat.label}
                className="flex flex-col items-center bg-card px-6 py-8 text-center"
              >
                <p className="font-mono text-3xl font-semibold text-foreground tnum sm:text-4xl">
                  {stat.format ? (
                    <>
                      ₹<AnimatedCount value={stat.value} />
                    </>
                  ) : (
                    <>
                      <AnimatedCount value={stat.value} />
                      {stat.suffix}
                    </>
                  )}
                </p>
                <p className="mt-2 text-sm text-muted-foreground">
                  {stat.label}
                </p>
              </div>
            ))}
          </div>
        </Reveal>
      </div>
    </section>
  );
}
