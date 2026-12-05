"use client";

import { useRef, useState, type FormEvent } from "react";
import { CheckCircle2, AlertCircle, Wallet, ArrowLeftRight } from "lucide-react";
import { useHydrated, usePortfolio } from "@/components/providers/portfolio-provider";
import { useSound } from "@/components/providers/sound-provider";
import { formatINR, formatINRPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Stock } from "@/lib/sample-data";

interface OrderTicketProps {
  stock: Stock;
}

/**
 * Functional buy/sell ticket backed by the virtual portfolio engine.
 * Validates inputs, checks balance, executes the trade, and confirms
 * with optional SFX. All currency is virtual.
 */
export function OrderTicket({ stock }: OrderTicketProps) {
  const { cash, holdings, buy, sell } = usePortfolio();
  const hydrated = useHydrated();
  const { play } = useSound();

  const [side, setSide] = useState<"buy" | "sell">("buy");
  const [qty, setQty] = useState("1");
  const [result, setResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  const held = holdings.find((h) => h.symbol === stock.symbol)?.qty ?? 0;
  const qtyNum = Number(qty);
  const validQty = Number.isInteger(qtyNum) && qtyNum > 0;
  const estimated = validQty ? qtyNum * stock.price : 0;
  // Pre-submit checks (mirror lib/trading validation, surfaced before submitting)
  const cashShort = side === "buy" && validQty && estimated > cash;
  const notHeld = side === "sell" && validQty && qtyNum > held;
  // Duplicate-submission guard: swallow rapid re-fires of the same submit.
  const lastSubmitAt = useRef(0);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const now = Date.now();
    if (now - lastSubmitAt.current < 400) {
      return; // swallow duplicate submit (double-click / double Enter)
    }
    lastSubmitAt.current = now;
    if (!validQty) {
      setResult({ ok: false, message: "Enter a whole number of shares." });
      play("incorrect");
      return;
    }
    if (side === "buy" && estimated > cash) {
      setResult({
        ok: false,
        message: `Insufficient cash: need ${formatINR(estimated)}, have ${formatINR(cash)}.`,
      });
      play("incorrect");
      return;
    }
    if (side === "sell" && qtyNum > held) {
      setResult({
        ok: false,
        message: `You only hold ${held} share${held === 1 ? "" : "s"} of ${stock.symbol}.`,
      });
      play("incorrect");
      return;
    }

    const res = await (side === "buy"
      ? buy({
          symbol: stock.symbol,
          name: stock.name,
          qty: qtyNum,
          price: stock.price,
          dayChangePct: stock.changePct,
        })
      : sell({ symbol: stock.symbol, name: stock.name, qty: qtyNum, price: stock.price }));

    setResult(res);
    if (res.ok) {
      play("trade");
      setQty("1");
    } else {
      play("incorrect");
    }
  };

  return (
    <div className="rounded-2xl border border-border bg-card">
      <div className="flex items-center justify-between border-b border-border px-5 py-4">
        <h2 className="text-sm font-semibold text-foreground">Place order</h2>
        <span className="rounded-full border border-warning/30 bg-warning/10 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-warning">
          Virtual
        </span>
      </div>

      <div className="p-5">
        {/* Buy / Sell toggle */}
        <div
          className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1"
          role="tablist"
          aria-label="Order side"
        >
          {(["buy", "sell"] as const).map((s) => (
            <button
              key={s}
              type="button"
              role="tab"
              aria-selected={side === s}
              onClick={() => {
                setSide(s);
                setResult(null);
                play("tick");
              }}
              className={cn(
                "rounded-md py-2 text-sm font-semibold capitalize transition-all",
                side === s
                  ? s === "buy"
                    ? "bg-positive/15 text-positive shadow-sm"
                    : "bg-negative/15 text-negative shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {s}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {/* Quantity */}
          <div>
            <label
              htmlFor="order-qty"
              className="block text-xs font-medium text-muted-foreground"
            >
              Quantity (shares)
            </label>
            <input
              id="order-qty"
              type="number"
              min={1}
              step={1}
              value={qty}
              onChange={(e) => {
                setQty(e.target.value);
                setResult(null);
              }}
              className="mt-1.5 w-full rounded-lg border border-input bg-background px-3.5 py-2.5 font-mono text-sm text-foreground outline-none transition-colors focus:border-primary/50 focus:ring-2 focus:ring-primary/20 tnum"
              placeholder="1"
            />
            {/* Quick amounts */}
            <div className="mt-2 flex gap-1.5">
              {[1, 5, 10, 25].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => {
                    setQty(String(n));
                    setResult(null);
                    play("tick");
                  }}
                  className="rounded-md border border-border px-2.5 py-1 font-mono text-[11px] text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground tnum"
                >
                  {n}
                </button>
              ))}
              {side === "sell" && held > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setQty(String(held));
                    setResult(null);
                    play("tick");
                  }}
                  className="rounded-md border border-primary/40 px-2.5 py-1 font-mono text-[11px] text-primary transition-colors hover:bg-primary/10 tnum"
                >
                  MAX {held}
                </button>
              )}
            </div>
          </div>

          {/* Order summary */}
          <div className="space-y-2 rounded-lg border border-border bg-background/60 p-3.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-muted-foreground">Market price</span>
              <span className="font-mono text-foreground tnum">
                {formatINRPrice(stock.price)}
              </span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-muted-foreground">Estimated {side === "buy" ? "cost" : "proceeds"}</span>
              <span
                className={cn(
                  "font-mono font-semibold tnum",
                  side === "buy" ? "text-foreground" : "text-positive",
                )}
              >
                {formatINR(estimated)}
              </span>
            </div>
            <div className="separator-fade" />
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 text-muted-foreground">
                <Wallet className="size-3.5" />
                Available cash
              </span>
              <span className="font-mono text-foreground tnum">
                {formatINR(cash)}
              </span>
            </div>
            {side === "sell" && (
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted-foreground">Holding</span>
                <span className="font-mono text-foreground tnum">
                  {held} shares
                </span>
              </div>
            )}
          </div>

          {/* Pre-submit validation */}
          {cashShort && (
            <p role="alert" className="text-xs font-medium text-negative">
              Insufficient cash — need {formatINR(estimated)}, have{" "}
              {formatINR(cash)}.
            </p>
          )}
          {notHeld && (
            <p role="alert" className="text-xs font-medium text-negative">
              You only hold {held} share{held === 1 ? "" : "s"} of {stock.symbol}.
            </p>
          )}

          {/* Submit */}
          <button
            type="submit"
            disabled={!hydrated || !validQty || cashShort || notHeld}
            className={cn(
              "flex h-11 w-full items-center justify-center gap-2 rounded-lg text-sm font-semibold transition-all disabled:cursor-not-allowed disabled:opacity-50",
              side === "buy"
                ? "bg-positive text-background hover:bg-positive/90 shadow-[0_0_28px_-10px_rgba(22,224,143,0.7)]"
                : "bg-negative text-background hover:bg-negative/90 shadow-[0_0_28px_-10px_rgba(255,107,122,0.6)]",
            )}
          >
            <ArrowLeftRight className="size-4" />
            {side === "buy" ? "Buy" : "Sell"} {stock.symbol}
          </button>

          {/* Result message */}
          {result && (
            <div
              role="status"
              className={cn(
                "flex items-start gap-2.5 rounded-lg border px-3.5 py-3 text-sm",
                result.ok
                  ? "border-positive/40 bg-positive/10 text-foreground"
                  : "border-negative/40 bg-negative/10 text-foreground",
              )}
            >
              {result.ok ? (
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-positive" />
              ) : (
                <AlertCircle className="mt-0.5 size-4 shrink-0 text-negative" />
              )}
              <span className="leading-snug">{result.message}</span>
            </div>
          )}
        </form>

        <p className="mt-4 text-[11px] leading-relaxed text-muted-foreground">
          Orders execute instantly against simulated prices in this demo
          environment. No real securities are involved.
        </p>
      </div>
    </div>
  );
}
