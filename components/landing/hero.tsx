"use client";

import Link from "next/link";
import { motion } from "motion/react";
import { useReducedMotion } from "@/lib/use-reduced-motion";
import {
  ArrowRight,
  PlayCircle,
  ShieldCheck,
  GraduationCap,
  LineChart,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { performanceStats } from "@/lib/sample-data";
import { formatINR, formatPct, formatSignedINR } from "@/lib/format";
import { cn } from "@/lib/utils";
import { HeroChart } from "./hero-chart";
import { playSound } from "@/lib/sfx";

const floatingStats = [
  {
    icon: LineChart,
    label: "Virtual portfolio",
    value: formatINR(performanceStats.totalValue),
    sub: `${formatPct(performanceStats.unrealisedPnlPct)} all time`,
    subClass: "text-positive",
    delay: 1.6,
    className: "left-0 top-4 sm:left-2 lg:-left-6",
  },
  {
    icon: GraduationCap,
    label: "Academy progress",
    value: "2 / 6 modules",
    sub: "Risk & Diversification quiz due",
    subClass: "text-muted-foreground",
    delay: 2.0,
    className: "right-0 top-0 sm:right-2 lg:-right-4",
  },
  {
    icon: ShieldCheck,
    label: "Real money at risk",
    value: "₹0",
    sub: "Virtual currency only",
    subClass: "text-primary",
    delay: 2.3,
    className: "bottom-2 left-1/2 -translate-x-1/2 sm:left-auto sm:translate-x-0 lg:-bottom-4 lg:right-10",
  },
];

export function Hero() {
  const reduce = useReducedMotion();

  return (
    <section className="relative overflow-hidden pt-28 sm:pt-32 lg:pt-36">
      {/* Background layers */}
      <div className="pointer-events-none absolute inset-0 -z-10">
        {/* Engineering grid */}
        <div className="bg-grid absolute inset-0" />
        {/* Emerald aurora glow */}
        <div
          className="absolute -top-40 left-1/2 h-[560px] w-[900px] -translate-x-1/2 rounded-full opacity-60 blur-[120px]"
          style={{
            background:
              "radial-gradient(ellipse at center, rgba(16,223,142,0.16) 0%, rgba(79,209,197,0.07) 45%, transparent 70%)",
          }}
        />
        {/* Secondary teal glow */}
        <div
          className="absolute top-40 -left-40 h-96 w-96 rounded-full opacity-40 blur-[100px]"
          style={{
            background:
              "radial-gradient(circle, rgba(79,209,197,0.12) 0%, transparent 70%)",
          }}
        />
      </div>

      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid items-center gap-14 lg:grid-cols-[1.05fr_1fr] lg:gap-10">
          {/* Copy column */}
          <div className="max-w-2xl">
            <motion.div
              initial={reduce ? false : { opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, ease: [0.21, 0.6, 0.35, 1] }}
            >
              <span className="inline-flex items-center gap-2 rounded-full border border-primary/25 bg-primary/8 px-3.5 py-1.5 text-xs font-medium text-primary">
                <span className="size-1.5 animate-[pulse-dot_2s_ease-in-out_infinite] rounded-full bg-primary" />
                Educational platform · Virtual trading only
              </span>
            </motion.div>

            <motion.h1
              initial={reduce ? false : { opacity: 0, y: 22 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.75, delay: 0.1, ease: [0.21, 0.6, 0.35, 1] }}
              className="mt-6 text-balance text-4xl font-semibold leading-[1.06] tracking-tight text-foreground sm:text-5xl lg:text-6xl"
            >
              Understand the market.
              <br />
              <span className="text-gradient-emerald text-shadow-glow">
                Master your decisions.
              </span>
            </motion.h1>

            <motion.p
              initial={reduce ? false : { opacity: 0, y: 22 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.75, delay: 0.22, ease: [0.21, 0.6, 0.35, 1] }}
              className="mt-6 max-w-xl text-pretty text-base leading-relaxed text-muted-foreground sm:text-lg"
            >
              Learn the fundamentals of investing and practise your strategies
              in a realistic virtual stock market — without risking real money.
            </motion.p>

            <motion.div
              initial={reduce ? false : { opacity: 0, y: 22 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.75, delay: 0.34, ease: [0.21, 0.6, 0.35, 1] }}
              className="mt-9 flex flex-col gap-3 sm:flex-row sm:items-center"
            >
              <Button
                size="lg"
                asChild
                className="group h-11 gap-2 px-6 text-sm font-semibold shadow-[0_0_40px_-10px_rgba(16,223,142,0.55)]"
              >
                <Link
                  href="/sign-up"
                  onClick={() => playSound("click")}
                >
                  Start learning free
                  <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
                </Link>
              </Button>
              <Button
                variant="outline"
                size="lg"
                asChild
                className="h-11 gap-2 px-6 text-sm font-medium"
              >
                <Link
                  href="/simulator"
                  onClick={() => playSound("click")}
                >
                  <PlayCircle className="size-4 text-primary" />
                  Explore the simulator
                </Link>
              </Button>
            </motion.div>

            <motion.div
              initial={reduce ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.8, delay: 0.6 }}
              className="mt-10 flex flex-wrap items-center gap-x-7 gap-y-3 text-xs text-muted-foreground"
            >
              <span className="flex items-center gap-1.5">
                <ShieldCheck className="size-3.5 text-primary" />
                No real money involved
              </span>
              <span className="flex items-center gap-1.5">
                <GraduationCap className="size-3.5 text-primary" />
                Beginner-friendly curriculum
              </span>
              <span className="flex items-center gap-1.5">
                <LineChart className="size-3.5 text-primary" />
                Realistic market simulation
              </span>
            </motion.div>
          </div>

          {/* Visual column */}
          <motion.div
            initial={reduce ? false : { opacity: 0, scale: 0.96, y: 24 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.9, delay: 0.35, ease: [0.21, 0.6, 0.35, 1] }}
            className="relative"
          >
            {/* Main chart card */}
            <div className="relative overflow-hidden rounded-2xl border border-border bg-card/80 shadow-2xl shadow-black/50 backdrop-blur-sm">
              {/* Card header */}
              <div className="flex items-center justify-between border-b border-border px-5 py-4">
                <div>
                  <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                    Virtual portfolio value
                  </p>
                  <p className="mt-1 font-mono text-2xl font-semibold tnum text-foreground">
                    {formatINR(performanceStats.totalValue)}
                  </p>
                </div>
                <div className="rounded-lg bg-primary/10 px-3 py-2 text-right">
                  <p
                    className={cn(
                      "font-mono text-sm font-semibold tnum",
                      performanceStats.unrealisedPnl >= 0
                        ? "text-positive"
                        : "text-negative",
                    )}
                  >
                    {formatSignedINR(performanceStats.unrealisedPnl)}
                  </p>
                  <p
                    className={cn(
                      "font-mono text-xs tnum",
                      performanceStats.unrealisedPnl >= 0
                        ? "text-positive"
                        : "text-negative",
                    )}
                  >
                    {formatPct(performanceStats.unrealisedPnlPct)}
                  </p>
                </div>
              </div>

              {/* Chart */}
              <HeroChart className="h-56 px-2 sm:h-64" />

              {/* Card footer */}
              <div className="flex items-center justify-between border-t border-border px-5 py-3">
                <div className="flex gap-1.5" aria-hidden="true">
                  {["1W", "1M", "3M", "1Y"].map((range, i) => (
                    <span
                      key={range}
                      className={`rounded-md px-2.5 py-1 font-mono text-[11px] ${
                        i === 1
                          ? "bg-accent text-foreground"
                          : "text-muted-foreground"
                      }`}
                    >
                      {range}
                    </span>
                  ))}
                </div>
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
                  Sample data · not live
                </p>
              </div>
            </div>

            {/* Floating stat chips */}
            {floatingStats.map((stat) => (
              <motion.div
                key={stat.label}
                initial={reduce ? false : { opacity: 0, y: 14, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{
                  duration: 0.55,
                  delay: stat.delay,
                  ease: [0.21, 0.6, 0.35, 1],
                }}
                className={`glass absolute z-10 hidden rounded-xl border border-border px-3.5 py-2.5 shadow-xl shadow-black/40 lg:block ${stat.className}`}
              >
                <div className="flex items-center gap-2.5">
                  <span className="flex size-8 items-center justify-center rounded-lg bg-primary/10">
                    <stat.icon className="size-4 text-primary" />
                  </span>
                  <div>
                    <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                      {stat.label}
                    </p>
                    <p className="font-mono text-sm font-semibold text-foreground tnum">
                      {stat.value}
                    </p>
                    <p className={`text-[10px] ${stat.subClass}`}>{stat.sub}</p>
                  </div>
                </div>
              </motion.div>
            ))}
          </motion.div>
        </div>
      </div>
    </section>
  );
}
