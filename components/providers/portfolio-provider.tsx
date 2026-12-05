"use client";

/**
 * Portfolio provider — client-side state + persistence bridge (local-first).
 *
 * Storage contract (see docs/architecture/P0-AUDIT.md):
 *  - PRIMARY: IndexedDB via Dexie (`lib/persistence.ts`) — atomic, versioned,
 *    append-only ledger. Mutations are queued and committed to the DB FIRST;
 *    in-memory state updates only after the commit succeeds.
 *  - MIRROR: the legacy localStorage blob is rewritten after each successful
 *    commit as a best-effort rollback backup (never deleted).
 *  - Hydration-safe: server render always shows the seed snapshot (no
 *    mismatch); the real DB state loads after mount.
 */
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
} from "react";
import {
  commitMutation,
  LEGACY_STORAGE_KEY,
  loadPortfolioState,
  parseLegacyBlob,
  resetPortfolioToSeed,
} from "@/lib/persistence";
import {
  portfolioHoldings,
  sampleSeed,
  transactions as seedTransactions,
  type PortfolioHolding,
  type Transaction,
} from "@/lib/sample-data";
import { applyBuy, applySell, type Order, type TradeResult } from "@/lib/trading";

export interface PortfolioState {
  cash: number;
  holdings: PortfolioHolding[];
}

interface PortfolioStore {
  state: PortfolioState;
  transactions: Transaction[];
  hydrated: boolean;
  /** Persists atomically (IndexedDB) then updates memory — never partial. */
  buy(order: Order): Promise<TradeResult>;
  sell(order: Order): Promise<TradeResult>;
  /** Credits virtual cash with a ledgered reward transaction. */
  reward(
    amount: number,
    description: string,
    meta?: { source?: "quiz" | "challenge" | "other"; refId?: string },
  ): Promise<{ ok: boolean; message: string }>;
  /** Restores the sample state (sanctioned replace of the ledger). */
  reset(): Promise<void>;
}

interface Snap {
  state: PortfolioState;
  transactions: Transaction[];
  hydrated: boolean;
}

const KEY = LEGACY_STORAGE_KEY;

/* ----------------------------- module store ------------------------------ */

let state: PortfolioState = {
  cash: sampleSeed.cash,
  holdings: portfolioHoldings,
};
let transactions: Transaction[] = seedTransactions;
let hydrated = false;
let snapshot: Snap = { state, transactions, hydrated };

/** SSR render source: seed state only — identical on server and first paint. */
const SERVER_SNAPSHOT: Snap = {
  state: { cash: sampleSeed.cash, holdings: portfolioHoldings },
  transactions: seedTransactions,
  hydrated: false,
};

const listeners = new Set<() => void>();
function notify() {
  snapshot = { state, transactions, hydrated };
  listeners.forEach((l) => l());
}
function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}
function getSnapshot(): Snap {
  void ensureLoaded();
  return snapshot;
}
function getServerSnapshot(): Snap {
  return SERVER_SNAPSHOT;
}

/** Single-flight async load: existing rows → legacy migration → seed. */
let loadPromise: Promise<void> | null = null;
function ensureLoaded(): Promise<void> {
  if (loadPromise) return loadPromise;
  loadPromise = (async () => {
    try {
      const snap = await loadPortfolioState();
      state = { cash: snap.cash, holdings: snap.holdings };
      transactions = snap.transactions;
    } catch {
      // Degraded path: IndexedDB unavailable (private mode etc.) — fall back
      // to the legacy localStorage blob, else the seed. Nothing is deleted.
      try {
        const parsed = parseLegacyBlob(window.localStorage.getItem(KEY));
        if (parsed) {
          state = { cash: parsed.cash, holdings: parsed.holdings };
          transactions = parsed.transactions;
        }
      } catch {
        /* keep seed */
      }
    }
    hydrated = true;
    notify();
  })();
  return loadPromise;
}

/** Best-effort mirror of state into the legacy key (rollback backup). */
function mirrorLegacy() {
  try {
    window.localStorage.setItem(
      KEY,
      JSON.stringify({ cash: state.cash, holdings: state.holdings, transactions }),
    );
  } catch {
    /* quota/private mode — DB already committed */
  }
}

/** Serializes mutations so concurrent clicks can never interleave commits. */
let mutationChain: Promise<unknown> = Promise.resolve();
function enqueue<T>(fn: () => Promise<T>): Promise<T> {
  const run = mutationChain.then(fn, fn);
  mutationChain = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

function fmtDate(d: Date): string {
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

/* -------------------------------- store API ------------------------------ */

async function buy(order: Order): Promise<TradeResult> {
  return enqueue(async () => {
    await ensureLoaded();
    if (!hydrated) return { ok: false, message: "Loading your portfolio — try again." };
    const result = applyBuy({ cash: state.cash, holdings: state.holdings }, order);
    if (!result.ok || !result.next) return { ok: false, message: result.message };

    const now = Date.now();
    const txn: Transaction = {
      id: `tx-${now}`,
      date: fmtDate(new Date(now)),
      type: "buy",
      symbol: order.symbol,
      description: `Bought ${order.qty} share(s) at ₹${order.price.toFixed(2)}`,
      qty: order.qty,
      price: order.price,
      amount: order.qty * order.price,
    };
    try {
      await commitMutation({
        next: result.next,
        txn,
        order: { id: `ord-${now}`, symbol: order.symbol, side: "buy", qty: order.qty, price: order.price },
      });
    } catch {
      return { ok: false, message: "Couldn't save this order — nothing was applied." };
    }
    state = result.next;
    transactions = [txn, ...transactions];
    mirrorLegacy();
    notify();
    return { ok: true, message: result.message };
  });
}

async function sell(order: Order): Promise<TradeResult> {
  return enqueue(async () => {
    await ensureLoaded();
    if (!hydrated) return { ok: false, message: "Loading your portfolio — try again." };
    const result = applySell({ cash: state.cash, holdings: state.holdings }, order);
    if (!result.ok || !result.next) return { ok: false, message: result.message };

    const now = Date.now();
    const txn: Transaction = {
      id: `tx-${now}`,
      date: fmtDate(new Date(now)),
      type: "sell",
      symbol: order.symbol,
      description: `Sold ${order.qty} share(s) at ₹${order.price.toFixed(2)}`,
      qty: order.qty,
      price: order.price,
      amount: order.qty * order.price,
    };
    try {
      await commitMutation({
        next: result.next,
        txn,
        order: { id: `ord-${now}`, symbol: order.symbol, side: "sell", qty: order.qty, price: order.price },
      });
    } catch {
      return { ok: false, message: "Couldn't save this sale — nothing was applied." };
    }
    state = result.next;
    transactions = [txn, ...transactions];
    mirrorLegacy();
    notify();
    return { ok: true, message: result.message };
  });
}

async function reward(
  amount: number,
  description: string,
  meta?: { source?: "quiz" | "challenge" | "other"; refId?: string },
): Promise<{ ok: boolean; message: string }> {
  if (amount <= 0) return { ok: false, message: "Invalid reward" };
  return enqueue(async () => {
    await ensureLoaded();
    const now = Date.now();
    const txn: Transaction = {
      id: `tx-${now}`,
      date: fmtDate(new Date(now)),
      type: "reward",
      symbol: "—",
      description,
      amount,
    };
    try {
      await commitMutation({
        next: { cash: state.cash + amount, holdings: state.holdings },
        txn,
        reward: { source: meta?.source ?? "other", refId: meta?.refId },
      });
    } catch {
      return { ok: false, message: "Couldn't save this reward." };
    }
    state = { cash: state.cash + amount, holdings: state.holdings };
    transactions = [txn, ...transactions];
    mirrorLegacy();
    notify();
    return { ok: true, message: `+₹${amount} credited!` };
  });
}

async function reset(): Promise<void> {
  return enqueue(async () => {
    await ensureLoaded();
    const snap = await resetPortfolioToSeed();
    state = { cash: snap.cash, holdings: snap.holdings };
    transactions = snap.transactions;
    mirrorLegacy();
    notify();
  });
}

/* ------------------------------ React wiring ----------------------------- */

interface PortfolioContextValue extends PortfolioStore {
  snapshot: Snap;
}

const PortfolioContext = createContext<PortfolioContextValue | null>(null);

export function PortfolioProvider({ children }: { children: React.ReactNode }) {
  const snap = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  // Kick off DB load immediately after hydration.
  useEffect(() => {
    void ensureLoaded();
  }, []);

  // buy/sell/reward/reset are module-level (stable) — only `snap` varies.
  const value = useMemo<PortfolioContextValue>(
    () => ({
      snapshot: snap,
      state: snap.state,
      transactions: snap.transactions,
      hydrated: snap.hydrated,
      buy,
      sell,
      reward,
      reset,
    }),
    [snap],
  );

  return <PortfolioContext.Provider value={value}>{children}</PortfolioContext.Provider>;
}

export function usePortfolio() {
  const v = useContext(PortfolioContext);
  if (!v) throw new Error("usePortfolio must be used within PortfolioProvider");
  return {
    cash: v.state.cash,
    holdings: v.state.holdings,
    state: v.state,
    transactions: v.transactions,
    buy: v.buy,
    sell: v.sell,
    reward: v.reward,
    reset: v.reset,
  };
}

/** True once IndexedDB (or the fallback) has been loaded into memory. */
export function useHydrated() {
  return useContext(PortfolioContext)?.hydrated ?? false;
}

export type { TradeResult, Order, PortfolioHolding, Transaction };
