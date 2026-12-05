"use client";

import Link from "next/link";
import {
  ArrowUpRight,
  Wallet,
  TrendingUp,
  Target,
  Activity,
  ArrowRight,
  GraduationCap,
  Trophy,
} from "lucide-react";
import { EquityChart } from "@/components/dashboard/equity-chart";
import { AllocationChart } from "@/components/dashboard/allocation-chart";
import { Sparkline } from "@/components/charts/sparkline";
import { AnimatedCount, Reveal } from "@/components/motion/reveal";
import {
  performanceStats,
  getStock,
  challenges,
  SIMULATION_DISCLAIMER,
  SAMPLE_SNAPSHOT_DATE,
} from "@/lib/sample-data";
import { usePortfolio } from "@/components/providers/portfolio-provider";
import { portfolioTotal, unrealisedPnl, todayChange, allocationFrom } from "@/lib/trading";
import { formatINR, formatINRPrice, formatPct, formatSignedINR } from "@/lib/format";
import { useSound } from "@/components/providers/sound-provider";
import { cn } from "@/lib/utils";

export default function DashboardPage() {
  const { play } = useSound();
  const { cash, holdings, transactions } = usePortfolio();

  // Live portfolio math — same engine as the simulator (lib/trading.ts).
  const total = portfolioTotal(holdings, cash);
  const unreal = unrealisedPnl(holdings);
  const today = todayChange(holdings);
  const allocation = allocationFrom(holdings, cash, (symbol) => getStock(symbol)?.sector);

  const statCards = [
    {
      label: "Portfolio value",
      value: total,
      icon: Wallet,
      sub: `${formatPct(today.pct)} today`,
      subClass: today.pct >= 0 ? "text-positive" : "text-negative",
      format: (n: number) => formatINR(n),
    },
    {
      label: "Unrealised P&L",
      value: unreal.amount,
      icon: TrendingUp,
      sub: `${formatPct(unreal.pct)} overall`,
      subClass: unreal.amount >= 0 ? "text-positive" : "text-negative",
      format: (n: number) => formatSignedINR(n),
    },
    {
      label: "Win rate",
      value: performanceStats.winRate,
      icon: Target,
      sub: `${performanceStats.totalTrades} simulated trades`,
      subClass: "text-muted-foreground",
      format: (n: number) => `${Math.round(n)}%`,
    },
    {
      label: "Market percentile",
      value: performanceStats.rankPercentile,
      icon: Activity,
      sub: "vs. other demo learners",
      subClass: "text-muted-foreground",
      format: (n: number) => `Top ${100 - Math.round(n)}%`,
    },
  ];

  const topHoldings = [...holdings]
    .sort(
      (a, b) =>
        (b.currentPrice - b.avgBuyPrice) / b.avgBuyPrice -
        (a.currentPrice - a.avgBuyPrice) / a.avgBuyPrice,
    )
    .slice(0, 4);

  const activeChallenges = challenges.filter((c) => c.status === "active");

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Header */}
      <Reveal>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
              Good evening, learner
            </h1>
            <p className="mt-1.5 text-sm text-muted-foreground">
              Here&apos;s your simulated portfolio and learning progress.{" "}
              <span className="text-muted-foreground">
                Sample snapshot · {SAMPLE_SNAPSHOT_DATE}
              </span>
            </p>
          </div>
          <div className="flex gap-2">
            <Link
              href="/academy"
              onClick={() => play("click")}
              className="inline-flex h-9 items-center gap-2 rounded-lg border border-border px-4 text-sm font-medium text-foreground transition-colors hover:bg-accent"
            >
              <GraduationCap className="size-4 text-primary" />
              Continue learning
            </Link>
            <Link
              href="/simulator"
              onClick={() => play("click")}
              className="inline-flex h-9 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/85"
            >
              Trade
              <ArrowRight className="size-4" />
            </Link>
          </div>
        </div>
      </Reveal>

      {/* Stat cards */}
      <div className="mt-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {statCards.map((stat, i) => (
          <Reveal key={stat.label} delay={i * 0.06}>
            <div className="rounded-2xl border border-border bg-card p-5 transition-colors hover:border-primary/25">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                  {stat.label}
                </p>
                <span className="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <stat.icon className="size-4" strokeWidth={1.8} />
                </span>
              </div>
              <p className="mt-3 font-mono text-2xl font-semibold text-foreground tnum">
                <AnimatedCount
                  value={stat.value}
                  format={stat.format}
                  duration={1.1}
                />
              </p>
              <p className={cn("mt-1.5 font-mono text-xs tnum", stat.subClass)}>
                {stat.sub}
              </p>
            </div>
          </Reveal>
        ))}
      </div>

      {/* Charts row */}
      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <Reveal delay={0.1} className="min-w-0">
          <div className="rounded-2xl border border-border bg-card p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-foreground">
                  Portfolio value
                </h2>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Last 30 days · simulated
                </p>
              </div>
              <div className="flex gap-1.5" aria-hidden="true">
                {["1W", "1M", "3M", "1Y"].map((r, i) => (
                  <span
                    key={r}
                    className={cn(
                      "rounded-md px-2.5 py-1 font-mono text-[11px]",
                      i === 1
                        ? "bg-accent text-foreground"
                        : "text-muted-foreground",
                    )}
                  >
                    {r}
                  </span>
                ))}
              </div>
            </div>
            <EquityChart className="mt-4 h-64 sm:h-72" />
          </div>
        </Reveal>

        <Reveal delay={0.16} className="min-w-0">
          <div className="flex h-full flex-col rounded-2xl border border-border bg-card p-5 sm:p-6">
            <h2 className="text-sm font-semibold text-foreground">
              Sector allocation
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              By current market value
            </p>

            <AllocationChart className="mt-2 h-44" />

            <ul className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2">
              {allocation.map((a) => (
                <li
                  key={a.name}
                  className="flex items-center justify-between gap-2 text-xs"
                >
                  <span className="flex items-center gap-1.5 text-muted-foreground">
                    <span
                      className="size-2 shrink-0 rounded-full"
                      style={{ background: a.color }}
                      aria-hidden="true"
                    />
                    {a.name}
                  </span>
                  <span className="font-mono text-foreground/90 tnum">
                    {a.value}%
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </Reveal>
      </div>

      {/* Holdings + activity */}
      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        {/* Holdings */}
        <Reveal delay={0.1} className="min-w-0">
          <div className="rounded-2xl border border-border bg-card p-5 sm:p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-foreground">
                Top holdings
              </h2>
              <Link
                href="/portfolio"
                onClick={() => play("click")}
                className="flex items-center gap-1 text-xs font-medium text-primary hover:underline"
              >
                View all
                <ArrowUpRight className="size-3.5" />
              </Link>
            </div>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[480px] text-left">
                <thead>
                  <tr className="border-b border-border text-[11px] uppercase tracking-wider text-muted-foreground">
                    <th className="pb-2.5 font-medium">Stock</th>
                    <th className="pb-2.5 text-right font-medium">Qty</th>
                    <th className="pb-2.5 text-right font-medium">Avg → LTP</th>
                    <th className="pb-2.5 text-right font-medium">P&L</th>
                    <th className="hidden pb-2.5 text-right font-medium sm:table-cell">
                      30d
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {topHoldings.map((h) => {
                    const pl =
                      ((h.currentPrice - h.avgBuyPrice) / h.avgBuyPrice) * 100;
                    const plValue =
                      (h.currentPrice - h.avgBuyPrice) * h.qty;
                    return (
                      <tr
                        key={h.symbol}
                        className="transition-colors hover:bg-accent/40"
                      >
                        <td className="py-3">
                          <p className="font-mono text-[13px] font-semibold text-foreground">
                            {h.symbol}
                          </p>
                          <p className="max-w-[150px] truncate text-[11px] text-muted-foreground">
                            {h.name}
                          </p>
                        </td>
                        <td className="py-3 text-right font-mono text-[13px] text-foreground/90 tnum">
                          {h.qty}
                        </td>
                        <td className="py-3 text-right font-mono text-[13px] text-muted-foreground tnum">
                          {formatINRPrice(h.avgBuyPrice)}
                          <span className="mx-1 text-border">→</span>
                          <span className="text-foreground">
                            {formatINRPrice(h.currentPrice)}
                          </span>
                        </td>
                        <td
                          className={cn(
                            "py-3 text-right font-mono text-[13px] tnum",
                            pl >= 0 ? "text-positive" : "text-negative",
                          )}
                        >
                          {formatSignedINR(plValue)}
                          <span className="block text-[11px] opacity-80">
                            {formatPct(pl, 1)}
                          </span>
                        </td>
                        <td className="hidden py-2 text-right sm:table-cell">
                          <div className="flex justify-end">
                            <Sparkline
                              values={pl >= 0 ? [4, 4.4, 4.2, 5, 5.3, 5.9, 6.2] : [6, 5.7, 5.9, 5.1, 4.8, 4.5, 4.2]}
                              width={76}
                              height={28}
                              fill={false}
                            />
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-[11px] text-muted-foreground">
              {SIMULATION_DISCLAIMER}
            </p>
          </div>
        </Reveal>

        {/* Right column: activity + challenges */}
        <div className="min-w-0 space-y-6">
          <Reveal delay={0.14}>
            <div className="rounded-2xl border border-border bg-card p-5 sm:p-6">
              <h2 className="text-sm font-semibold text-foreground">
                Recent activity
              </h2>
              <ul className="mt-4 space-y-3">
                {transactions.slice(0, 4).map((tx) => (
                  <li
                    key={tx.id}
                    className="flex items-center gap-3 rounded-lg border border-border/70 bg-background/50 px-3.5 py-3"
                  >
                    <span
                      className={cn(
                        "flex size-8 shrink-0 items-center justify-center rounded-lg font-mono text-[11px] font-bold",
                        tx.type === "buy"
                          ? "bg-negative/10 text-negative"
                          : tx.type === "sell"
                            ? "bg-positive/10 text-positive"
                            : "bg-primary/10 text-primary",
                      )}
                    >
                      {tx.type === "buy"
                        ? "B"
                        : tx.type === "sell"
                          ? "S"
                          : tx.type === "deposit"
                            ? "₹"
                            : "★"}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-medium text-foreground">
                        {tx.description}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {tx.date}
                      </p>
                    </div>
                    <p
                      className={cn(
                        "shrink-0 font-mono text-[13px] tnum",
                        tx.amount > 0 ? "text-positive" : "text-negative",
                      )}
                    >
                      {tx.amount > 0 ? "+" : "−"}
                      {formatINR(Math.abs(tx.amount))}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          </Reveal>

          <Reveal delay={0.18}>
            <div className="rounded-2xl border border-border bg-card p-5 sm:p-6">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
                  <Trophy className="size-4 text-warning" />
                  Active challenges
                </h2>
                <Link
                  href="/challenges"
                  onClick={() => play("click")}
                  className="text-xs font-medium text-primary hover:underline"
                >
                  All
                </Link>
              </div>
              <ul className="mt-4 space-y-4">
                {activeChallenges.map((c) => (
                  <li key={c.id}>
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-[13px] font-medium text-foreground">
                        {c.title}
                      </p>
                      <span className="shrink-0 font-mono text-[11px] text-warning tnum">
                        +{c.rewardCoins}
                      </span>
                    </div>
                    <div className="mt-2 flex items-center gap-3">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-primary/70 to-primary"
                          style={{ width: `${c.progressPct}%` }}
                        />
                      </div>
                      <span className="font-mono text-[11px] text-muted-foreground tnum">
                        {c.progressPct}%
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </Reveal>
        </div>
      </div>
    </div>
  );
}
