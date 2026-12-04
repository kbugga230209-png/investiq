"use client";

import { useMemo, useState } from "react";
import {
  Search,
  TrendingUp,
  TrendingDown,
  CandlestickChart,
  LineChart as LineIcon,
  Building2,
  BarChart3,
  Clock,
} from "lucide-react";
import { StockChart, type CandlePoint } from "@/components/simulator/stock-chart";
import { OrderTicket } from "@/components/simulator/order-ticket";
import { toCandles } from "@/lib/candles";
import { stocks, SIMULATION_DISCLAIMER, SAMPLE_SNAPSHOT_DATE, type Stock } from "@/lib/sample-data";
import { formatINRPrice, formatMarketCap, formatPct } from "@/lib/format";
import { Sparkline } from "@/components/charts/sparkline";
import { useSound } from "@/components/providers/sound-provider";
import { Reveal } from "@/components/motion/reveal";
import { cn } from "@/lib/utils";

type RangeKey = "1M" | "3M";

export default function SimulatorPage() {
  const { play } = useSound();
  const [selectedSymbol, setSelectedSymbol] = useState(stocks[0].symbol);
  const [query, setQuery] = useState("");
  const [chartMode, setChartMode] = useState<"candles" | "line">("candles");
  const [range, setRange] = useState<RangeKey>("3M");

  const selected = stocks.find((s) => s.symbol === selectedSymbol) ?? stocks[0];

  const candles: CandlePoint[] = useMemo(() => {
    const all = toCandles(selected);
    return range === "1M" ? all.slice(-22) : all;
  }, [selected, range]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return stocks;
    return stocks.filter(
      (s) =>
        s.symbol.toLowerCase().includes(q) ||
        s.name.toLowerCase().includes(q) ||
        s.sector.toLowerCase().includes(q),
    );
  }, [query]);

  const selectStock = (s: Stock) => {
    setSelectedSymbol(s.symbol);
    play("click");
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Header */}
      <Reveal>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
                Virtual Market
              </h1>
              <span className="flex items-center gap-1.5 rounded-full border border-warning/30 bg-warning/10 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-warning">
                <span className="size-1.5 animate-[pulse-dot_2s_ease-in-out_infinite] rounded-full bg-warning" />
                Simulated
              </span>
            </div>
            <p className="mt-1.5 text-sm text-muted-foreground">
              Practise trading with virtual currency.{" "}
              <span className="text-muted-foreground">
                Sample snapshot · {SAMPLE_SNAPSHOT_DATE}
              </span>
            </p>
          </div>
        </div>
      </Reveal>

      <div className="mt-7 grid gap-6 lg:grid-cols-[300px_minmax(0,1fr)]">
        {/* Watchlist */}
        <Reveal direction="none" className="min-w-0">
          <div className="overflow-hidden rounded-2xl border border-border bg-card">
            <div className="border-b border-border p-4">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search stocks…"
                  aria-label="Search stocks"
                  className="w-full rounded-lg border border-input bg-background py-2.5 pl-9 pr-3 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-primary/50 focus:ring-2 focus:ring-primary/20"
                />
              </div>
            </div>

            <ul
              className="max-h-[560px] divide-y divide-border/70 overflow-y-auto"
              aria-label="Stock list"
            >
              {filtered.map((s) => {
                const active = s.symbol === selectedSymbol;
                const up = s.changePct >= 0;
                return (
                  <li key={s.symbol}>
                    <button
                      type="button"
                      onClick={() => selectStock(s)}
                      className={cn(
                        "flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors",
                        active ? "bg-primary/8" : "hover:bg-accent/50",
                      )}
                      aria-current={active ? "true" : undefined}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <p
                            className={cn(
                              "font-mono text-[13px] font-semibold",
                              active ? "text-primary" : "text-foreground",
                            )}
                          >
                            {s.symbol}
                          </p>
                          {active && (
                            <span
                              className="size-1.5 rounded-full bg-primary"
                              aria-hidden="true"
                            />
                          )}
                        </div>
                        <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                          {s.name}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="font-mono text-[13px] text-foreground tnum">
                          {formatINRPrice(s.price)}
                        </p>
                        <p
                          className={cn(
                            "mt-0.5 flex items-center justify-end gap-0.5 font-mono text-[11px] tnum",
                            up ? "text-positive" : "text-negative",
                          )}
                        >
                          {up ? (
                            <TrendingUp className="size-3" />
                          ) : (
                            <TrendingDown className="size-3" />
                          )}
                          {formatPct(s.changePct)}
                        </p>
                      </div>
                    </button>
                  </li>
                );
              })}
              {filtered.length === 0 && (
                <li className="px-4 py-8 text-center text-sm text-muted-foreground">
                  No stocks match &ldquo;{query}&rdquo;.
                </li>
              )}
            </ul>
          </div>
        </Reveal>

        {/* Detail + ticket */}
        <div className="min-w-0 space-y-6">
          <Reveal delay={0.06} className="min-w-0">
            <div className="overflow-hidden rounded-2xl border border-border bg-card">
              {/* Stock header */}
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border p-5">
                <div className="flex items-start gap-4">
                  <span className="flex size-12 items-center justify-center rounded-xl bg-primary/10 font-mono text-sm font-bold text-primary">
                    {selected.symbol.slice(0, 2)}
                  </span>
                  <div>
                    <h2 className="flex items-center gap-2 text-lg font-semibold text-foreground">
                      {selected.name}
                      <span className="flex items-center gap-1 rounded-full border border-border px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                        <Building2 className="size-3" />
                        {selected.sector}
                      </span>
                    </h2>
                    <p className="mt-0.5 font-mono text-sm text-muted-foreground">
                      {selected.symbol} · NSE (simulated)
                    </p>
                  </div>
                </div>

                <div className="text-right">
                  <p className="font-mono text-3xl font-semibold text-foreground tnum">
                    {formatINRPrice(selected.price)}
                  </p>
                  <p
                    className={cn(
                      "mt-1 flex items-center justify-end gap-1 font-mono text-sm tnum",
                      selected.changePct >= 0 ? "text-positive" : "text-negative",
                    )}
                  >
                    {selected.changePct >= 0 ? (
                      <TrendingUp className="size-4" />
                    ) : (
                      <TrendingDown className="size-4" />
                    )}
                    {formatPct(selected.changePct)} today
                  </p>
                </div>
              </div>

              {/* Key metrics */}
              <div className="grid grid-cols-2 gap-px border-b border-border bg-border sm:grid-cols-4">
                {[
                  { label: "52W high", value: formatINRPrice(selected.high52w) },
                  { label: "52W low", value: formatINRPrice(selected.low52w) },
                  { label: "P/E ratio", value: selected.peRatio.toFixed(1) },
                  { label: "Market cap", value: formatMarketCap(selected.marketCapCr) },
                ].map((m) => (
                  <div key={m.label} className="bg-card px-4 py-3.5">
                    <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
                      {m.label}
                    </p>
                    <p className="mt-1 font-mono text-sm font-medium text-foreground tnum">
                      {m.value}
                    </p>
                  </div>
                ))}
              </div>

              {/* Chart controls */}
              <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-4">
                <div className="flex items-center gap-1 rounded-lg bg-muted p-1">
                  {(
                    [
                      { key: "candles" as const, icon: CandlestickChart, label: "Candles" },
                      { key: "line" as const, icon: LineIcon, label: "Line" },
                    ]
                  ).map((m) => (
                    <button
                      key={m.key}
                      type="button"
                      onClick={() => {
                        setChartMode(m.key);
                        play("tick");
                      }}
                      aria-pressed={chartMode === m.key}
                      className={cn(
                        "flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-all",
                        chartMode === m.key
                          ? "bg-background text-foreground shadow-sm"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      <m.icon className="size-3.5" />
                      {m.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1 rounded-lg bg-muted p-1">
                    {(["1M", "3M"] as RangeKey[]).map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => {
                          setRange(r);
                          play("tick");
                        }}
                        aria-pressed={range === r}
                        className={cn(
                          "rounded-md px-3 py-1.5 font-mono text-xs transition-all",
                          range === r
                            ? "bg-background text-foreground shadow-sm"
                            : "text-muted-foreground hover:text-foreground",
                        )}
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                  <span className="hidden items-center gap-1.5 text-[11px] text-muted-foreground sm:flex">
                    <Clock className="size-3.5" />
                    Data as of {SAMPLE_SNAPSHOT_DATE}
                  </span>
                </div>
              </div>

              {/* Chart */}
              <StockChart
                candles={candles}
                mode={chartMode}
                className="h-[340px] w-full px-2 pb-4 pt-2 sm:h-[400px]"
              />

              <p className="border-t border-border px-5 py-3 text-[11px] text-muted-foreground">
                {SIMULATION_DISCLAIMER} Prices shown are fabricated for
                educational demonstration.
              </p>
            </div>
          </Reveal>

          {/* Stats + ticket row */}
          <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_320px]">
            <Reveal delay={0.1} className="min-w-0">
              <div className="h-full rounded-2xl border border-border bg-card p-5">
                <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
                  <BarChart3 className="size-4 text-muted-foreground" />
                  About this company
                </h3>
                <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                  <span className="font-medium text-foreground/90">
                    {selected.name}
                  </span>{" "}
                  operates in the {selected.sector.toLowerCase()} sector. This
                  profile exists to demonstrate how stock detail pages present
                  information on InvestIQ — company descriptions, fundamentals
                  and analytics will be sourced from a licensed data provider
                  before public launch.
                </p>

                <div className="mt-4 flex items-center gap-4">
                  <Sparkline
                    values={selected.history.slice(-30)}
                    width={160}
                    height={44}
                  />
                  <div className="text-xs text-muted-foreground">
                    <p className="font-medium text-foreground/90">90-session trend</p>
                    <p className="mt-0.5">Simulated close prices</p>
                  </div>
                </div>

                {/* Mini metrics */}
                <div className="mt-5 grid grid-cols-3 gap-3">
                  {[
                    {
                      label: "From 52W high",
                      value: formatPct(
                        ((selected.price - selected.high52w) / selected.high52w) * 100,
                        1,
                      ),
                      negative: selected.price < selected.high52w,
                    },
                    {
                      label: "From 52W low",
                      value: formatPct(
                        ((selected.price - selected.low52w) / selected.low52w) * 100,
                        1,
                      ),
                      negative: false,
                    },
                    {
                      label: "P/E ratio",
                      value: selected.peRatio.toFixed(1),
                      negative: false,
                    },
                  ].map((m) => (
                    <div
                      key={m.label}
                      className="rounded-lg border border-border bg-background/50 p-3"
                    >
                      <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
                        {m.label}
                      </p>
                      <p
                        className={cn(
                          "mt-1 font-mono text-sm font-semibold tnum",
                          m.negative ? "text-negative" : "text-positive",
                        )}
                      >
                        {m.value}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </Reveal>

            <Reveal delay={0.14}>
              <OrderTicket stock={selected} />
            </Reveal>
          </div>
        </div>
      </div>
    </div>
  );
}
