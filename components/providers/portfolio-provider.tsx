"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useSyncExternalStore,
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
  buy: (symbol: string, name: string, qty: number, price: number) => TradeResult;
  sell: (symbol: string, qty: number, price: number) => TradeResult;
  reset: () => void;
}

const STORAGE_KEY = "investiq.portfolio.v1";

interface StoredState {
  cash: number;
  holdings: PortfolioHolding[];
  transactions: Transaction[];
}

/* -------------------------------------------------------------------------- */
/* External store — module-level so it survives HMR and is shared across       */
/* subscribers. Mirrors what useSyncExternalStore expects (no setState in       */
/* effects; subscribers are notified on every mutation).                        */
/* -------------------------------------------------------------------------- */

function initialState(): StoredState {
  return {
    cash: INITIAL_VIRTUAL_BALANCE,
    holdings: initialHoldings,
    transactions: initialTransactions,
  };
}

let state: StoredState = initialState();
let hydrated = false;
const listeners = new Set<() => void>();

function notify(): void {
  for (const cb of listeners) cb();
}

function loadFromStorage(): void {
  if (hydrated || typeof window === "undefined") return;
  hydrated = true;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as StoredState;
    if (
      typeof parsed.cash === "number" &&
      Array.isArray(parsed.holdings) &&
      Array.isArray(parsed.transactions)
    ) {
      state = parsed;
    }
  } catch {
    /* corrupt storage — fall back to initial state */
  }
}

function persist(): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    /* storage unavailable — state stays session-only */
  }
}

function subscribe(cb: () => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

/**
 * Snapshots MUST be referentially stable (Object.is-equal between calls)
 * or useSyncExternalStore loops forever. We cache the derived object and
 * only rebuild it when the underlying state actually changes.
 */
interface Snapshot extends StoredState {
  hydrated: boolean;
}

let snapshotCache: Snapshot | null = null;
let cacheSource: StoredState | null = null;
let cacheHydrated = false;

function getSnapshot(): Snapshot {
  loadFromStorage();
  if (!snapshotCache || cacheSource !== state || cacheHydrated !== hydrated) {
    cacheSource = state;
    cacheHydrated = hydrated;
    snapshotCache = { ...state, hydrated };
  }
  return snapshotCache;
}

const SERVER_SNAPSHOT: Snapshot = { ...initialState(), hydrated: false };

function getServerSnapshot(): Snapshot {
  return SERVER_SNAPSHOT;
}

/* ------------------------------ Actions ---------------------------------- */

function buy(
  symbol: string,
  name: string,
  qty: number,
  price: number,
): TradeResult {
  if (!Number.isFinite(qty) || qty <= 0 || !Number.isInteger(qty)) {
    return { ok: false, message: "Quantity must be a whole number above 0." };
  }
  if (!Number.isFinite(price) || price <= 0) {
    return { ok: false, message: "Invalid price." };
  }
  const cost = qty * price;
  if (cost > state.cash) {
    return {
      ok: false,
      message: `Insufficient virtual balance — need ₹${cost.toFixed(2)}, have ₹${state.cash.toFixed(2)}.`,
    };
  }

  const existing = state.holdings.find((h) => h.symbol === symbol);
  let holdings: PortfolioHolding[];
  if (existing) {
    const totalQty = existing.qty + qty;
    const avg =
      (existing.avgBuyPrice * existing.qty + price * qty) / totalQty;
    holdings = state.holdings.map((h) =>
      h.symbol === symbol
        ? {
            ...h,
            qty: totalQty,
            avgBuyPrice: Number(avg.toFixed(2)),
            currentPrice: price,
          }
        : h,
    );
  } else {
    holdings = [
      ...state.holdings,
      {
        symbol,
        name,
        qty,
        avgBuyPrice: price,
        currentPrice: price,
        dayChangePct: 0,
      },
    ];
  }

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

  state = { cash: state.cash - cost, holdings, transactions: [tx, ...state.transactions] };
  persist();
  notify();
  return { ok: true, message: `Bought ${qty} ${symbol} at ₹${price.toFixed(2)}.` };
}

function sell(symbol: string, qty: number, price: number): TradeResult {
  if (!Number.isFinite(qty) || qty <= 0 || !Number.isInteger(qty)) {
    return { ok: false, message: "Quantity must be a whole number above 0." };
  }
  const holding = state.holdings.find((h) => h.symbol === symbol);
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
  const holdings = state.holdings
    .map((h) =>
      h.symbol === symbol ? { ...h, qty: h.qty - qty, currentPrice: price } : h,
    )
    .filter((h) => h.qty > 0);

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

  state = { cash: state.cash + proceeds, holdings, transactions: [tx, ...state.transactions] };
  persist();
  notify();
  return { ok: true, message: `Sold ${qty} ${symbol} at ₹${price.toFixed(2)}.` };
}

function reset(): void {
  state = initialState();
  hydrated = true;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
  notify();
}

/* -------------------------------------------------------------------------- */

const PortfolioContext = createContext<PortfolioState | null>(null);

/**
 * Client-side virtual portfolio engine.
 * Trades are REAL within this simulation (state updates, balance checks,
 * transaction history) but always use virtual currency. Persisted in
 * localStorage per browser — no server, no real money.
 */
export function PortfolioProvider({ children }: { children: ReactNode }) {
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const buyCb = useCallback(
    (symbol: string, name: string, qty: number, price: number) =>
      buy(symbol, name, qty, price),
    [],
  );
  const sellCb = useCallback(
    (symbol: string, qty: number, price: number) => sell(symbol, qty, price),
    [],
  );
  const resetCb = useCallback(() => reset(), []);

  const value = useMemo(
    () => ({
      cash: snapshot.cash,
      holdings: snapshot.holdings,
      transactions: snapshot.transactions,
      hydrated: snapshot.hydrated,
      buy: buyCb,
      sell: sellCb,
      reset: resetCb,
    }),
    [snapshot, buyCb, sellCb, resetCb],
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
