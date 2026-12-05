"use client";

/**
 * Portfolio provider — client-side state + persistence bridge (local-first).
 *
 * Storage contract (see docs/architecture/P0-AUDIT.md):
 *  - PRIMARY: IndexedDB via Dexie (`lib/persistence.ts`) — atomic, versioned,
 *    append-only ledger. Mutations commit to the DB FIRST (intent re-validated
 *    against fresh rows inside the transaction, under an exclusive cross-tab
 *    lock); in-memory state updates only after the commit succeeds.
 *  - CROSS-TAB: other tabs are told to re-read after every commit
 *    (BroadcastChannel + storage event) so all tabs converge.
 *  - MIRROR: the legacy localStorage blob is rewritten after each successful
 *    commit as a best-effort rollback backup (never deleted, never imported
 *    over newer DB data).
 *  - DEGRADED: if IndexedDB is inaccessible, storage status flips to
 *    "degraded": a warning banner shows and ALL financial mutations are
 *    blocked until a successful load recovers storage.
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
  commitTrade,
  getStorageState,
  LEGACY_STORAGE_KEY,
  loadPortfolioWithStatus,
  resetPortfolioToSeed,
  STORAGE_DEGRADED_MESSAGE,
} from "@/lib/persistence";
import {
  portfolioHoldings,
  sampleSeed,
  transactions as seedTransactions,
  type PortfolioHolding,
  type Transaction,
} from "@/lib/sample-data";
import { type Order, type TradeResult } from "@/lib/trading";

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
  storage: "ok" | "degraded";
}

const KEY = LEGACY_STORAGE_KEY;

/* ----------------------------- module store ------------------------------ */

let state: PortfolioState = {
  cash: sampleSeed.cash,
  holdings: portfolioHoldings,
};
let transactions: Transaction[] = seedTransactions;
let hydrated = false;
let storageStatus: "ok" | "degraded" = "ok";
/** Bumped on every local commit so a racing cross-tab reload cannot apply stale reads. */
let stateVersion = 0;
let snapshot: Snap = { state, transactions, hydrated, storage: storageStatus };

/** SSR render source: seed state only — identical on server and first paint. */
const SERVER_SNAPSHOT: Snap = {
  state: { cash: sampleSeed.cash, holdings: portfolioHoldings },
  transactions: seedTransactions,
  hydrated: false,
  storage: "ok" as const,
};

const listeners = new Set<() => void>();
function notify() {
  snapshot = { state, transactions, hydrated, storage: storageStatus };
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

function applySnapshot(snap: { cash: number; holdings: PortfolioHolding[]; transactions: Transaction[] }) {
  state = { cash: snap.cash, holdings: snap.holdings };
  transactions = snap.transactions;
}

/** Single-flight async load: existing rows → legacy migration → seed. */
let loadPromise: Promise<void> | null = null;
function ensureLoaded(): Promise<void> {
  if (loadPromise) return loadPromise;
  loadPromise = (async () => {
    try {
      const res = await loadPortfolioWithStatus();
      applySnapshot(res.snapshot);
      storageStatus = res.storage;
    } catch {
      // loadPortfolioWithStatus never throws — belt and braces.
      storageStatus = "degraded";
    }
    setupCrossTab();
    hydrated = true;
    notify();
  })();
  return loadPromise;
}

/* ------------------------------ cross-tab --------------------------------- */

let crossTabReady = false;

/**
 * Other tabs re-read the authoritative DB after any commit elsewhere.
 * A version guard drops reads that raced a local commit (never apply stale).
 */
function setupCrossTab() {
  if (crossTabReady || typeof window === "undefined") return;
  crossTabReady = true;
  try {
    if (typeof BroadcastChannel !== "undefined") {
      const ch = new BroadcastChannel("investiq.portfolio");
      ch.onmessage = () => void reloadFromDb();
    }
  } catch {
    /* storage event below still covers legacy mirror writes */
  }
  window.addEventListener("storage", (e) => {
    if (e.key === KEY) void reloadFromDb();
  });
}

async function reloadFromDb() {
  const version = stateVersion;
  try {
    const res = await loadPortfolioWithStatus();
    if (version !== stateVersion) return; // local commit won the race
    applySnapshot(res.snapshot);
    storageStatus = res.storage;
    notify();
  } catch {
    /* keep current display — next reload retries */
  }
}

/** Marks storage degraded after a failed authoritative commit. */
function syncStorageStatus() {
  const next = getStorageState();
  if (next !== storageStatus) {
    storageStatus = next;
    notify();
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
    if (storageStatus === "degraded") {
      return { ok: false, message: STORAGE_DEGRADED_MESSAGE };
    }
    if (!hydrated) return { ok: false, message: "Loading your portfolio — try again." };

    const now = Date.now();
    const res = await commitTrade({
      kind: "trade",
      side: "buy",
      order,
      txnId: `tx-${now}`,
      orderId: `ord-${now}`,
      date: fmtDate(new Date(now)),
    });
    syncStorageStatus();
    if (!res.ok || !res.snapshot) return { ok: false, message: res.message };

    state = { cash: res.snapshot.cash, holdings: res.snapshot.holdings };
    transactions = res.snapshot.transactions;
    stateVersion++;
    notify();
    return { ok: true, message: res.message };
  });
}

async function sell(order: Order): Promise<TradeResult> {
  return enqueue(async () => {
    await ensureLoaded();
    if (storageStatus === "degraded") {
      return { ok: false, message: STORAGE_DEGRADED_MESSAGE };
    }
    if (!hydrated) return { ok: false, message: "Loading your portfolio — try again." };

    const now = Date.now();
    const res = await commitTrade({
      kind: "trade",
      side: "sell",
      order,
      txnId: `tx-${now}`,
      orderId: `ord-${now}`,
      date: fmtDate(new Date(now)),
    });
    syncStorageStatus();
    if (!res.ok || !res.snapshot) return { ok: false, message: res.message };

    state = { cash: res.snapshot.cash, holdings: res.snapshot.holdings };
    transactions = res.snapshot.transactions;
    stateVersion++;
    notify();
    return { ok: true, message: res.message };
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
    if (storageStatus === "degraded") {
      return { ok: false, message: STORAGE_DEGRADED_MESSAGE };
    }
    const now = Date.now();
    const res = await commitTrade({
      kind: "reward",
      amount,
      description,
      txnId: `tx-${now}`,
      date: fmtDate(new Date(now)),
      source: meta?.source,
      refId: meta?.refId,
    });
    syncStorageStatus();
    if (!res.ok || !res.snapshot) return { ok: false, message: res.message };

    state = { cash: res.snapshot.cash, holdings: res.snapshot.holdings };
    transactions = res.snapshot.transactions;
    stateVersion++;
    notify();
    return { ok: true, message: res.message };
  });
}

async function reset(): Promise<void> {
  return enqueue(async () => {
    await ensureLoaded();
    if (storageStatus === "degraded") return; // blocked: authoritative DB down
    try {
      const snap = await resetPortfolioToSeed();
      state = { cash: snap.cash, holdings: snap.holdings };
      transactions = snap.transactions;
      stateVersion++;
      notify();
    } catch {
      storageStatus = "degraded";
      notify();
    }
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

/**
 * "ok" when the authoritative IndexedDB is reachable; "degraded" when it is
 * not — in that state financial mutations are blocked and a warning banner
 * must be shown.
 */
export function useStorageStatus(): "ok" | "degraded" {
  return useContext(PortfolioContext)?.snapshot.storage ?? "ok";
}

export type { TradeResult, Order, PortfolioHolding, Transaction };
