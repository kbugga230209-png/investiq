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
  portfolioHoldings as initialHoldings,
  sampleSeed,
  transactions as initialTransactions,
  type PortfolioHolding,
  type Transaction,
} from "@/lib/sample-data";
import { applyBuy, applySell } from "@/lib/trading";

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
  buy: (symbol: string, name: string, qty: number, price: number, dayChangePct?: number) => TradeResult;
  sell: (symbol: string, qty: number, price: number) => TradeResult;
  /** Credit a simulated reward (quiz/challenge) — always ledgered. */
  reward: (amount: number, description: string) => TradeResult;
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
  // Seed = replay of the sample ledger (lib/trading.ts): cash, holdings and
  // transactions all come from ONE consistent demo state.
  return {
    cash: sampleSeed.cash,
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
  dayChangePct = 0,
): TradeResult {
  const result = applyBuy(
    { cash: state.cash, holdings: state.holdings },
    { symbol, name, qty, price, dayChangePct },
  );
  if (!result.ok || !result.next) {
    return { ok: false, message: result.message };
  }

  const cost = qty * price;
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

  // Atomic swap of the whole state (cash + holdings + ledger move together).
  state = { ...result.next, transactions: [tx, ...state.transactions] };
  persist();
  notify();
  return { ok: true, message: result.message };
}

function sell(symbol: string, qty: number, price: number): TradeResult {
  const result = applySell(
    { cash: state.cash, holdings: state.holdings },
    { symbol, name: symbol, qty, price },
  );
  if (!result.ok || !result.next) {
    return { ok: false, message: result.message };
  }

  const proceeds = qty * price;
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

  // Atomic swap — proceeds, position update and ledger entry land together.
  state = { ...result.next, transactions: [tx, ...state.transactions] };
  persist();
  notify();
  // result.message includes the realised P&L for this sell.
  return { ok: true, message: result.message };
}

function reward(amount: number, description: string): TradeResult {
  if (!Number.isFinite(amount) || amount <= 0) {
    return { ok: false, message: "Invalid reward amount." };
  }
  const tx: Transaction = {
    id: `tx-${Date.now()}`,
    date: new Date().toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
    }),
    type: "reward",
    symbol: "—",
    description,
    amount,
  };
  state = {
    cash: Math.round((state.cash + amount) * 100) / 100,
    holdings: state.holdings,
    transactions: [tx, ...state.transactions],
  };
  persist();
  notify();
  return { ok: true, message: `+₹${amount} virtual reward credited.` };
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
    (
      symbol: string,
      name: string,
      qty: number,
      price: number,
      dayChangePct?: number,
    ) => buy(symbol, name, qty, price, dayChangePct),
    [],
  );
  const sellCb = useCallback(
    (symbol: string, qty: number, price: number) => sell(symbol, qty, price),
    [],
  );
  const rewardCb = useCallback(
    (amount: number, description: string) => reward(amount, description),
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
      reward: rewardCb,
      reset: resetCb,
    }),
    [snapshot, buyCb, sellCb, rewardCb, resetCb],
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
