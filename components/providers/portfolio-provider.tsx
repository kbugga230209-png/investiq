"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  INITIAL_VIRTUAL_BALANCE,
  portfolioHoldings as initialHoldings,
  transactions as initialTransactions,
  type PortfolioHolding,
  type Transaction,
} from "@/lib/sample-data";

interface TradeResult {
  ok: boolean;
  message: string;
}

interface PortfolioState {
  /** Virtual cash balance (₹) */
  cash: number;
  holdings: PortfolioHolding[];
  transactions: Transaction[];
  hydrated: boolean;
  /** Execute a simulated buy. qty > 0, price > 0 */
  buy: (symbol: string, name: string, qty: number, price: number) => TradeResult;
  /** Execute a simulated sell. Validates quantity against holdings. */
  sell: (symbol: string, qty: number, price: number) => TradeResult;
  reset: () => void;
}

const STORAGE_KEY = "investiq.portfolio.v1";

const PortfolioContext = createContext<PortfolioState | null>(null);

interface StoredState {
  cash: number;
  holdings: PortfolioHolding[];
  transactions: Transaction[];
}

function loadState(): StoredState | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredState;
    if (
      typeof parsed.cash !== "number" ||
      !Array.isArray(parsed.holdings) ||
      !Array.isArray(parsed.transactions)
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function saveState(state: StoredState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    /* storage unavailable — state stays session-only */
  }
}

/**
 * Client-side virtual portfolio engine.
 * Trades are REAL within this simulation (state updates, balance checks,
 * transaction history) but always use virtual currency. Persisted in
 * localStorage per browser — no server, no real money.
 */
export function PortfolioProvider({ children }: { children: ReactNode }) {
  const [cash, setCash] = useState(INITIAL_VIRTUAL_BALANCE);
  const [holdings, setHoldings] = useState<PortfolioHolding[]>(initialHoldings);
  const [transactions, setTransactions] = useState<Transaction[]>(
    initialTransactions,
  );
  const [hydrated, setHydrated] = useState(false);

  // Hydrate from localStorage after mount
  useEffect(() => {
    const stored = loadState();
    if (stored) {
      setCash(stored.cash);
      setHoldings(stored.holdings);
      setTransactions(stored.transactions);
    }
    setHydrated(true);
  }, []);

  // Persist on change (after hydration)
  useEffect(() => {
    if (!hydrated) return;
    saveState({ cash, holdings, transactions });
  }, [hydrated, cash, holdings, transactions]);

  const buy = useCallback(
    (symbol: string, name: string, qty: number, price: number): TradeResult => {
      if (!Number.isFinite(qty) || qty <= 0 || !Number.isInteger(qty)) {
        return { ok: false, message: "Quantity must be a whole number above 0." };
      }
      if (!Number.isFinite(price) || price <= 0) {
        return { ok: false, message: "Invalid price." };
      }
      const cost = qty * price;
      if (cost > cash) {
        return {
          ok: false,
          message: `Insufficient virtual balance — need ${cost.toFixed(2)}, have ${cash.toFixed(2)}.`,
        };
      }

      setCash((c) => c - cost);
      setHoldings((prev) => {
        const existing = prev.find((h) => h.symbol === symbol);
        if (existing) {
          const totalQty = existing.qty + qty;
          const avg =
            (existing.avgBuyPrice * existing.qty + price * qty) / totalQty;
          return prev.map((h) =>
            h.symbol === symbol
              ? {
                  ...h,
                  qty: totalQty,
                  avgBuyPrice: Number(avg.toFixed(2)),
                  currentPrice: price,
                }
              : h,
          );
        }
        return [
          ...prev,
          {
            symbol,
            name,
            qty,
            avgBuyPrice: price,
            currentPrice: price,
            dayChangePct: 0,
          },
        ];
      });

      const tx: Transaction = {
        id: `tx-${Date.now()}`,
        date: new Date().toLocaleDateString("en-IN", {
          day: "numeric",
          month: "short",
          year: "numeric",
        }),
        type: "buy",
        symbol,
        description: `Bought ${qty} share${qty > 1 ? "s" : ""}`,
        qty,
        price,
        amount: -cost,
      };
      setTransactions((prev) => [tx, ...prev]);
      return { ok: true, message: `Bought ${qty} ${symbol} at ₹${price.toFixed(2)}.` };
    },
    [cash],
  );

  const sell = useCallback(
    (symbol: string, qty: number, price: number): TradeResult => {
      if (!Number.isFinite(qty) || qty <= 0 || !Number.isInteger(qty)) {
        return { ok: false, message: "Quantity must be a whole number above 0." };
      }
      const holding = holdings.find((h) => h.symbol === symbol);
      if (!holding) {
        return { ok: false, message: `You don't hold ${symbol}.` };
      }
      if (qty > holding.qty) {
        return {
          ok: false,
          message: `Only ${holding.qty} share${holding.qty > 1 ? "s" : ""} available.`,
        };
      }

      const proceeds = qty * price;
      setCash((c) => c + proceeds);
      setHoldings((prev) =>
        prev
          .map((h) =>
            h.symbol === symbol
              ? { ...h, qty: h.qty - qty, currentPrice: price }
              : h,
          )
          .filter((h) => h.qty > 0),
      );

      const tx: Transaction = {
        id: `tx-${Date.now()}`,
        date: new Date().toLocaleDateString("en-IN", {
          day: "numeric",
          month: "short",
          year: "numeric",
        }),
        type: "sell",
        symbol,
        description: `Sold ${qty} share${qty > 1 ? "s" : ""}`,
        qty,
        price,
        amount: proceeds,
      };
      setTransactions((prev) => [tx, ...prev]);
      return { ok: true, message: `Sold ${qty} ${symbol} at ₹${price.toFixed(2)}.` };
    },
    [holdings],
  );

  const reset = useCallback(() => {
    setCash(INITIAL_VIRTUAL_BALANCE);
    setHoldings(initialHoldings);
    setTransactions(initialTransactions);
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      /* ignore */
    }
  }, []);

  const value = useMemo(
    () => ({ cash, holdings, transactions, hydrated, buy, sell, reset }),
    [cash, holdings, transactions, hydrated, buy, sell, reset],
  );

  return (
    <PortfolioContext.Provider value={value}>
      {children}
    </PortfolioContext.Provider>
  );
}

export function usePortfolio(): PortfolioState {
  const ctx = useContext(PortfolioContext);
  if (!ctx) {
    throw new Error("usePortfolio must be used within PortfolioProvider");
  }
  return ctx;
}
