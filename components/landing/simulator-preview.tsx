"use client";

import Link from "next/link";
import { ArrowRight, Wallet, TrendingUp, Receipt } from "lucide-react";
import { Reveal, Stagger } from "@/components/motion/reveal";
import { Button } from "@/components/ui/button";
import { Sparkline } from "@/components/charts/sparkline";
import {
  portfolioHoldings,
  transactions,
  performanceStats,
  SIMULATION_DISCLAIMER,
} from "@/lib/sample-data";
import {
  formatSignedINR, formatINR, formatINRPrice, formatPct } from "@/lib/format";
import { cn } from "@/lib/utils";

/**
 * Landing-page simulator preview: virtual portfolio value, holdings table,
 * mini chart and recent simulated transactions. All labelled as sample data.
 */
export function SimulatorPreview() {
  const previewHoldings = portfolioHoldings.slice(0, 5);
  const previewTx = transactions.slice(0, 4);

  return (
    <section id="simulator" className="relative py-24 sm:py-28">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <Reveal className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">
            Simulator preview
          </p>
          <h2 className="mt-4 text-balance text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
            A market that behaves realistically —<br className="hidden sm:block" />{" "}
            stakes that can&apos;t hurt you
          </h2>
          <p className="mt-4 text-pretty text-base leading-relaxed text-muted-foreground">
            Start with ₹1,00,000 in virtual currency, build positions, and feel
            what volatility does to a portfolio. Same emotions, none of the
            real-money damage.
          </p>
        </Reveal>

        {/* Dashboard mock */}
        <Reveal delay={0.1}>
          <div className="mt-14 overflow-hidden rounded-2xl border border-border bg-card shadow-2xl shadow-black/50">
            {/* Top bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-[#0c100e] px-5 py-4">
              <div className="flex items-center gap-3">
                <span className="flex size-9 items-center justify-center rounded-lg bg-primary/12 text-primary">
                  <Wallet className="size-4.5" />
                </span>
                <div>
                  <p className="text-sm font-medium text-foreground">
                    Virtual portfolio
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    Sample account · simulated data
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-5">
                <div className="text-right">
                  <p className="font-mono text-lg font-semibold text-foreground tnum sm:text-xl">
                    {formatINR(performanceStats.totalValue)}
                  </p>
                  <p
                    className={cn(
                      "font-mono text-xs tnum",
                      performanceStats.unrealisedPnl >= 0
                        ? "text-positive"
                        : "text-negative",
                    )}
                  >
                    {formatPct(performanceStats.overallReturnPct)} overall
                  </p>
                </div>
                <Button size="sm" asChild className="hidden sm:inline-flex">
                  <Link href="/simulator">
                    Open simulator
                    <ArrowRight className="size-3.5" />
                  </Link>
                </Button>
              </div>
            </div>

            {/* Stat strip */}
            <div className="grid grid-cols-2 gap-px border-b border-border bg-border sm:grid-cols-4">
              {[
                { label: "Invested", value: formatINR(performanceStats.totalInvested) },
                {
                  label: "Unrealised P&L",
                  value: formatSignedINR(performanceStats.unrealisedPnl),
                  cls:
                    performanceStats.unrealisedPnl >= 0
                      ? "text-positive"
                      : "text-negative",
                },
                { label: "Virtual cash", value: formatINR(performanceStats.virtualBalance) },
                { label: "Win rate", value: `${performanceStats.winRate}%` },
              ].map((s) => (
                <div key={s.label} className="bg-card px-5 py-4">
                  <p className="text-[11px] uppercase tracking-wider text-muted-foreground">
                    {s.label}
                  </p>
                  <p className={cn("mt-1 font-mono text-sm font-semibold text-foreground tnum", s.cls)}>
                    {s.value}
                  </p>
                </div>
              ))}
            </div>

            <div className="grid lg:grid-cols-[1.6fr_1fr]">
              {/* Holdings table */}
              <div className="border-b border-border p-5 lg:border-b-0 lg:border-r">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-medium text-foreground">
                    Holdings
                  </h3>
                  <span className="rounded-full border border-warning/30 bg-warning/10 px-2.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-warning">
                    Simulated
                  </span>
                </div>

                <div className="mt-4 overflow-x-auto">
                  <table className="w-full min-w-[520px] text-left">
                    <thead>
                      <tr className="border-b border-border text-[11px] uppercase tracking-wider text-muted-foreground">
                        <th className="pb-2.5 font-medium">Stock</th>
                        <th className="pb-2.5 text-right font-medium">Qty</th>
                        <th className="pb-2.5 text-right font-medium">Avg price</th>
                        <th className="pb-2.5 text-right font-medium">LTP</th>
                        <th className="pb-2.5 text-right font-medium">Day</th>
                        <th className="hidden pb-2.5 text-right font-medium md:table-cell">
                          Trend
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/70">
                      {previewHoldings.map((h) => {
                        const plPct =
                          ((h.currentPrice - h.avgBuyPrice) / h.avgBuyPrice) *
                          100;
                        return (
                          <tr
                            key={h.symbol}
                            className="group transition-colors hover:bg-accent/40"
                          >
                            <td className="py-3">
                              <p className="font-mono text-[13px] font-semibold text-foreground">
                                {h.symbol}
                              </p>
                              <p className="max-w-[140px] truncate text-[11px] text-muted-foreground">
                                {h.name}
                              </p>
                            </td>
                            <td className="py-3 text-right font-mono text-[13px] text-foreground/90 tnum">
                              {h.qty}
                            </td>
                            <td className="py-3 text-right font-mono text-[13px] text-muted-foreground tnum">
                              {formatINRPrice(h.avgBuyPrice)}
                            </td>
                            <td className="py-3 text-right font-mono text-[13px] text-foreground tnum">
                              {formatINRPrice(h.currentPrice)}
                            </td>
                            <td
                              className={cn(
                                "py-3 text-right font-mono text-[13px] tnum",
                                plPct >= 0 ? "text-positive" : "text-negative",
                              )}
                            >
                              {formatPct(plPct, 1)}
                            </td>
                            <td className="hidden py-2 text-right md:table-cell">
                              <div className="flex justify-end">
                                <Sparkline
                                  values={
                                    plPct >= 0
                                      ? [4, 5, 4.6, 5.4, 5.2, 6, 6.3]
                                      : [6, 5.6, 5.8, 5, 5.2, 4.6, 4.2]
                                  }
                                  width={72}
                                  height={26}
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
              </div>

              {/* Recent transactions */}
              <div className="p-5">
                <div className="flex items-center justify-between">
                  <h3 className="flex items-center gap-2 text-sm font-medium text-foreground">
                    <Receipt className="size-3.5 text-muted-foreground" />
                    Recent activity
                  </h3>
                </div>

                <Stagger className="mt-4 space-y-3" staggerDelay={0.06}>
                  {previewTx.map((tx) => {
                    const isCredit = tx.amount > 0;
                    return (
                      <div
                        key={tx.id}
                        className="flex items-center gap-3 rounded-lg border border-border/70 bg-background/50 px-3.5 py-3"
                      >
                        <span
                          className={cn(
                            "flex size-8 shrink-0 items-center justify-center rounded-lg",
                            tx.type === "buy"
                              ? "bg-negative/10 text-negative"
                              : tx.type === "sell"
                                ? "bg-positive/10 text-positive"
                                : "bg-primary/10 text-primary",
                          )}
                        >
                          <TrendingUp
                            className={cn(
                              "size-4",
                              tx.type === "buy" && "rotate-180",
                            )}
                          />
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
                            "shrink-0 font-mono text-[13px] font-medium tnum",
                            isCredit ? "text-positive" : "text-negative",
                          )}
                        >
                          {isCredit ? "+" : "−"}
                          {formatINR(Math.abs(tx.amount))}
                        </p>
                      </div>
                    );
                  })}
                </Stagger>

                <p className="mt-4 text-[11px] leading-relaxed text-muted-foreground">
                  {SIMULATION_DISCLAIMER}
                </p>
              </div>
            </div>
          </div>
        </Reveal>

        <Reveal delay={0.2} className="mt-8 text-center sm:hidden">
          <Button asChild>
            <Link href="/simulator">
              Open simulator
              <ArrowRight className="size-4" />
            </Link>
          </Button>
        </Reveal>
      </div>
    </section>
  );
}
