"use client";

import { useState } from "react";
import {
  Wallet,
  TrendingUp,
  PieChart as PieIcon,
  Receipt,
  ArrowUpRight,
} from "lucide-react";
import { EquityChart } from "@/components/dashboard/equity-chart";
import { AllocationChart } from "@/components/dashboard/allocation-chart";
import { AnimatedCount, Reveal } from "@/components/motion/reveal";
import { usePortfolio } from "@/components/providers/portfolio-provider";
import {
  allocation,
  SIMULATION_DISCLAIMER,
  SAMPLE_SNAPSHOT_DATE,
} from "@/lib/sample-data";
import {
  formatINR,
  formatINRPrice,
  formatPct,
  formatSignedINR,
} from "@/lib/format";
import {
  investedValue,
  marketValue,
  portfolioTotal,
  unrealisedPnl,
  overallReturn,
} from "@/lib/trading";
import { INITIAL_VIRTUAL_BALANCE } from "@/lib/sample-data";
import { cn } from "@/lib/utils";

type Tab = "holdings" | "transactions";

export default function PortfolioPage() {
  const { cash, holdings, transactions } = usePortfolio();
  const [tab, setTab] = useState<Tab>("holdings");

  // Single source of truth: same engine as dashboard/sidebar/landing.
  const invested = investedValue(holdings);
  const currentValue = marketValue(holdings);
  const { amount: pnl, pct: pnlPct } = unrealisedPnl(holdings);
  const total = portfolioTotal(holdings, cash);
  const overall = overallReturn(total, INITIAL_VIRTUAL_BALANCE);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <Reveal>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
              Portfolio
            </h1>
            <p className="mt-1.5 text-sm text-muted-foreground">
              Your virtual holdings and performance.{" "}
              <span className="text-muted-foreground">
                Sample snapshot · {SAMPLE_SNAPSHOT_DATE}
              </span>
            </p>
          </div>
          <span className="rounded-full border border-warning/30 bg-warning/10 px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-warning">
            Simulated data
          </span>
        </div>
      </Reveal>

      {/* Summary cards */}
      <div className="mt-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          {
            label: "Total value",
            value: total,
            icon: Wallet,
            format: (n: number) => formatINR(n),
            sub: `holdings + cash · ${formatPct(overall.pct)} overall`,
            subClass: "text-muted-foreground",
          },
          {
            label: "Invested",
            value: invested,
            icon: PieIcon,
            format: (n: number) => formatINR(n),
            sub: `${holdings.length} positions`,
            subClass: "text-muted-foreground",
          },
          {
            label: "Unrealised P&L",
            value: pnl,
            icon: TrendingUp,
            format: (n: number) => formatSignedINR(n),
            sub: formatPct(pnlPct),
            subClass: pnl >= 0 ? "text-positive" : "text-negative",
          },
          {
            label: "Available cash",
            value: cash,
            icon: Receipt,
            format: (n: number) => formatINR(n),
            sub: "ready to trade",
            subClass: "text-muted-foreground",
          },
        ].map((stat, i) => (
          <Reveal key={stat.label} delay={i * 0.06}>
            <div className="rounded-2xl border border-border bg-card p-5">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                  {stat.label}
                </p>
                <span className="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <stat.icon className="size-4" strokeWidth={1.8} />
                </span>
              </div>
              <p className="mt-3 font-mono text-2xl font-semibold text-foreground tnum">
                <AnimatedCount value={stat.value} format={stat.format} />
              </p>
              <p className={cn("mt-1.5 font-mono text-xs tnum", stat.subClass)}>
                {stat.sub}
              </p>
            </div>
          </Reveal>
        ))}
      </div>

      {/* Chart + allocation */}
      <div className="mt-6 grid gap-6 lg:grid-cols-[1.7fr_1fr]">
        <Reveal delay={0.1}>
          <div className="rounded-2xl border border-border bg-card p-5 sm:p-6">
            <h2 className="text-sm font-semibold text-foreground">
              Performance
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Portfolio value · last 30 days · simulated
            </p>
            <EquityChart className="mt-4 h-64 sm:h-72" />
          </div>
        </Reveal>

        <Reveal delay={0.16}>
          <div className="flex h-full flex-col rounded-2xl border border-border bg-card p-5 sm:p-6">
            <h2 className="text-sm font-semibold text-foreground">
              Allocation
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Target mix for the sample portfolio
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

      {/* Tabs: holdings / transactions */}
      <Reveal delay={0.1} className="mt-6">
        <div className="rounded-2xl border border-border bg-card">
          <div
            className="flex gap-1 border-b border-border p-1.5"
            role="tablist"
            aria-label="Portfolio views"
          >
            {(
              [
                { key: "holdings" as const, label: "Holdings", icon: PieIcon },
                {
                  key: "transactions" as const,
                  label: "Transactions",
                  icon: Receipt,
                },
              ]
            ).map((t) => (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={tab === t.key}
                onClick={() => setTab(t.key)}
                className={cn(
                  "flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-all",
                  tab === t.key
                    ? "bg-accent text-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <t.icon className="size-4" />
                {t.label}
              </button>
            ))}
          </div>

          {tab === "holdings" ? (
            <div className="overflow-x-auto p-5">
              {holdings.length === 0 ? (
                <div className="py-12 text-center">
                  <PieIcon className="mx-auto size-10 text-muted-foreground/40" />
                  <p className="mt-3 text-sm font-medium text-foreground">
                    No holdings yet
                  </p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Visit the Virtual Market to make your first simulated
                    trade.
                  </p>
                </div>
              ) : (
                <table className="w-full min-w-[640px] text-left">
                  <thead>
                    <tr className="border-b border-border text-[11px] uppercase tracking-wider text-muted-foreground">
                      <th className="pb-3 font-medium">Stock</th>
                      <th className="pb-3 text-right font-medium">Qty</th>
                      <th className="pb-3 text-right font-medium">Avg price</th>
                      <th className="pb-3 text-right font-medium">LTP</th>
                      <th className="pb-3 text-right font-medium">Value</th>
                      <th className="pb-3 text-right font-medium">P&L</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/70">
                    {holdings.map((h) => {
                      const value = h.currentPrice * h.qty;
                      const cost = h.avgBuyPrice * h.qty;
                      const pl = value - cost;
                      const plPct = (pl / cost) * 100;
                      return (
                        <tr
                          key={h.symbol}
                          className="transition-colors hover:bg-accent/40"
                        >
                          <td className="py-3.5">
                            <p className="font-mono text-[13px] font-semibold text-foreground">
                              {h.symbol}
                            </p>
                            <p className="max-w-[160px] truncate text-[11px] text-muted-foreground">
                              {h.name}
                            </p>
                          </td>
                          <td className="py-3.5 text-right font-mono text-[13px] text-foreground/90 tnum">
                            {h.qty}
                          </td>
                          <td className="py-3.5 text-right font-mono text-[13px] text-muted-foreground tnum">
                            {formatINRPrice(h.avgBuyPrice)}
                          </td>
                          <td className="py-3.5 text-right font-mono text-[13px] text-foreground tnum">
                            {formatINRPrice(h.currentPrice)}
                          </td>
                          <td className="py-3.5 text-right font-mono text-[13px] text-foreground tnum">
                            {formatINR(value)}
                          </td>
                          <td
                            className={cn(
                              "py-3.5 text-right font-mono text-[13px] tnum",
                              pl >= 0 ? "text-positive" : "text-negative",
                            )}
                          >
                            {formatSignedINR(pl)}
                            <span className="block text-[11px] opacity-80">
                              {formatPct(plPct, 1)}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="border-t border-border">
                      <td
                        colSpan={4}
                        className="py-3.5 text-right text-[13px] font-medium text-muted-foreground"
                      >
                        Total
                      </td>
                      <td className="py-3.5 text-right font-mono text-[13px] font-semibold text-foreground tnum">
                        {formatINR(currentValue)}
                      </td>
                      <td
                        className={cn(
                          "py-3.5 text-right font-mono text-[13px] font-semibold tnum",
                          pnl >= 0 ? "text-positive" : "text-negative",
                        )}
                      >
                        {formatSignedINR(pnl)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              )}
            </div>
          ) : (
            <div className="p-5">
              {transactions.length === 0 ? (
                <div className="py-12 text-center">
                  <Receipt className="mx-auto size-10 text-muted-foreground/40" />
                  <p className="mt-3 text-sm font-medium text-foreground">
                    No transactions yet
                  </p>
                </div>
              ) : (
                <ul className="space-y-3">
                  {transactions.map((tx) => (
                    <li
                      key={tx.id}
                      className="flex items-center gap-4 rounded-xl border border-border/70 bg-background/50 px-4 py-3.5"
                    >
                      <span
                        className={cn(
                          "flex size-9 shrink-0 items-center justify-center rounded-lg font-mono text-xs font-bold",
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
                            : tx.type === "reward"
                              ? "★"
                              : tx.type === "deposit"
                                ? "₹"
                                : "D"}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-foreground">
                          {tx.description}
                        </p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {tx.date}
                          {tx.qty && tx.price
                            ? ` · ${tx.qty} @ ${formatINRPrice(tx.price)}`
                            : ""}
                        </p>
                      </div>
                      <p
                        className={cn(
                          "shrink-0 font-mono text-sm font-semibold tnum",
                          tx.amount > 0 ? "text-positive" : "text-negative",
                        )}
                      >
                        {tx.amount > 0 ? "+" : "−"}
                        {formatINR(Math.abs(tx.amount))}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      </Reveal>

      <Reveal delay={0.12}>
        <p className="mt-4 flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <ArrowUpRight className="size-3.5" />
          {SIMULATION_DISCLAIMER} Portfolio state is stored locally in your
          browser for this demo.
        </p>
      </Reveal>
    </div>
  );
}
