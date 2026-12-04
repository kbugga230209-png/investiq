"use client";

import { stocks } from "@/lib/sample-data";
import { formatINRPrice, formatPct } from "@/lib/format";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";

/**
 * Infinite horizontal ticker of simulated market prices.
 * Clearly labelled as simulated — never presented as a live feed.
 */
export function MarketTicker({ className }: { className?: string }) {
  // Duplicate the list for a seamless loop
  const items = [...stocks, ...stocks];

  return (
    <div
      className={`relative overflow-hidden border-y border-border/70 bg-[#0c100e]/80 ${className ?? ""}`}
      aria-label="Simulated market prices ticker"
    >
      {/* Edge fades */}
      <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-16 bg-gradient-to-r from-[#0c100e] to-transparent sm:w-28" />
      <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-16 bg-gradient-to-l from-[#0c100e] to-transparent sm:w-28" />

      <div className="flex w-max animate-[marquee_46s_linear_infinite] gap-8 py-3 will-change-transform hover:[animation-play-state:paused]">
        {items.map((s, i) => {
          const up = s.changePct >= 0;
          return (
            <span
              key={`${s.symbol}-${i}`}
              className="flex items-center gap-2 whitespace-nowrap font-mono text-[13px] tnum"
            >
              <span className="font-semibold text-foreground/90">
                {s.symbol}
              </span>
              <span className="text-muted-foreground">
                {formatINRPrice(s.price)}
              </span>
              <span
                className={`flex items-center gap-0.5 ${up ? "text-positive" : "text-negative"}`}
              >
                {up ? (
                  <ArrowUpRight className="size-3" />
                ) : (
                  <ArrowDownRight className="size-3" />
                )}
                {formatPct(s.changePct)}
              </span>
              <span className="ml-2 text-border" aria-hidden="true">
                ·
              </span>
            </span>
          );
        })}
      </div>

      {/* Simulated-data badge */}
      <div className="absolute right-2 top-1/2 z-10 hidden -translate-y-1/2 items-center gap-1.5 rounded-full border border-border bg-background/90 px-2.5 py-1 text-[10px] font-medium uppercase tracking-wider text-muted-foreground sm:flex">
        <span className="size-1.5 animate-[pulse-dot_2s_ease-in-out_infinite] rounded-full bg-warning" />
        Simulated data
      </div>
    </div>
  );
}
