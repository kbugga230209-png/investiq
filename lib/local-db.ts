/**
 * InvestIQ local database — IndexedDB via Dexie (primary user data).
 *
 * Design rules (see docs/architecture/P0-AUDIT.md §3):
 *  - Versioned, additive-only migrations (never drop user data).
 *  - Personal data never leaves the device (no Supabase for this data).
 *  - The `transactions` ledger is append-only: update/delete are blocked by
 *    Dexie hooks unless a sanctioned replace operation (migration / reset /
 *    restore) explicitly opts in via `allowLedgerReplace()`.
 *  - Safe under SSR: `getDb()` may only be called in the browser.
 */
import Dexie, { type Table } from "dexie";

/* ------------------------------- Row types ------------------------------- */

export interface MetaRow {
  key: string; // "app"
  schemaVersion: number;
  installationId: string;
  seededAt?: string;
  migratedFromLocalStorageAt?: string;
}

export interface WalletRow {
  id: "main";
  cash: number;
  coins: number;
  updatedAt: string;
}

export interface TxnRow {
  id: string; // business id (PK) — tx-… / t-…
  type: "deposit" | "buy" | "sell" | "reward" | "dividend";
  date: string; // display date exactly as the UI shows it ("2 Dec 2026")
  createdAt: string; // ISO — used for ordering (newest first)
  symbol?: string;
  qty?: number;
  price?: number;
  amount: number;
  realisedPnl?: number;
  description?: string;
}

export interface OrderRow {
  id: string; // PK
  symbol: string;
  side: "buy" | "sell";
  qty: number;
  price: number;
  status: "filled";
  createdAt: string;
}

export interface HoldingRow {
  symbol: string;
  name: string;
  qty: number;
  avgBuyPrice: number;
  currentPrice: number;
  dayChangePct: number;
  updatedAt: string;
}

export interface AcademyRow {
  moduleId: string;
  progressPct: number;
  status: "locked" | "available" | "in-progress" | "completed";
  completedAt?: string;
  updatedAt: string;
}

export interface QuizAttemptRow {
  id?: number;
  moduleId: string;
  answers: (number | null)[];
  score: number;
  pct: number;
  passed: boolean;
  createdAt: string;
}

export interface RewardRow {
  id?: number;
  source: "quiz" | "challenge" | "other";
  refId?: string;
  description: string;
  amount: number; // ₹ virtual cash credited (ledgered)
  createdAt: string;
}

export interface JournalRow {
  id: string;
  date: string;
  symbol: string;
  title: string;
  thesis: string;
  emotion?: string;
  tags?: string[];
  createdAt: string;
}

export interface WatchRow {
  symbol: string;
  addedAt: string;
}

export interface NoteRow {
  id?: number;
  symbol?: string;
  body: string;
  createdAt: string;
  updatedAt: string;
}

export interface ChallengeRow {
  id: string;
  status: "active" | "completed" | "locked" | "failed";
  progressPct: number;
  startedAt?: string;
  completedAt?: string;
  updatedAt: string;
}

export interface SettingRow {
  key: string;
  value: unknown;
}

export interface BackupRow {
  id?: number;
  createdAt: string;
  schemaVersion: number;
  byteSize: number;
}

export interface InvestiqDb extends Dexie {
  meta: Table<MetaRow, string>;
  wallet: Table<WalletRow, string>;
  transactions: Table<TxnRow, string>;
  orders: Table<OrderRow, string>;
  holdings: Table<HoldingRow, string>;
  academy: Table<AcademyRow, string>;
  quizAttempts: Table<QuizAttemptRow, number>;
  rewards: Table<RewardRow, number>;
  journal: Table<JournalRow, string>;
  watchlist: Table<WatchRow, string>;
  notes: Table<NoteRow, number>;
  challenges: Table<ChallengeRow, string>;
  settings: Table<SettingRow, string>;
  backups: Table<BackupRow, number>;
}

export const DB_NAME = "investiq";
export const SCHEMA_VERSION = 1;

/* --------------------------- Replace opt-in flag -------------------------- */
/**
 * Append-only enforcement for `transactions`. Sanctioned full replaces
 * (first-run seed, localStorage migration, reset, import-restore) wrap their
 * work in allowLedgerReplace(); everything else may only append.
 */
let ledgerReplaceDepth = 0;
export async function allowLedgerReplace<T>(fn: () => T | Promise<T>): Promise<T> {
  ledgerReplaceDepth++;
  try {
    return await fn();
  } finally {
    ledgerReplaceDepth--;
  }
}
export function ledgerReplaceAllowed(): boolean {
  return ledgerReplaceDepth > 0;
}

/* --------------------------------- Setup --------------------------------- */

let dbInstance: InvestiqDb | null = null;

function createDb(): InvestiqDb {
  const db = new Dexie(DB_NAME) as InvestiqDb;

  // v1 — baseline (additive-only rule: future changes add version(n) blocks;
  // never delete a table holding user data without a prior export step).
  db.version(1).stores({
    meta: "key",
    wallet: "id",
    transactions: "id, type, symbol, createdAt",
    orders: "id, symbol, side, createdAt",
    holdings: "symbol",
    academy: "moduleId",
    quizAttempts: "++id, moduleId, createdAt",
    rewards: "++id, source, createdAt",
    journal: "id, date, symbol",
    watchlist: "symbol",
    notes: "++id, symbol, createdAt",
    challenges: "id",
    settings: "key",
    backups: "++id, createdAt",
  });

  // Append-only ledger: block any update/delete outside sanctioned replaces.
  const guard = (op: string) => () => {
    if (!ledgerReplaceAllowed()) {
      throw new Error(
        `transactions ledger is append-only (blocked ${op}; use compensating entries)`,
      );
    }
  };
  db.transactions.hook("updating", guard("update"));
  db.transactions.hook("deleting", guard("delete"));

  return db;
}

/** Browser-only lazy singleton (never call during SSR). */
export function getDb(): InvestiqDb {
  if (typeof indexedDB === "undefined") {
    // SSR / unsupported environment: IndexedDB simply does not exist there.
    throw new Error("IndexedDB unavailable (SSR or unsupported browser)");
  }
  if (!dbInstance) dbInstance = createDb();
  return dbInstance;
}

/** Test helper: close the singleton WITHOUT deleting data (simulates an app
 * restart — the next getDb() reopens the same IndexedDB database). */
export function _closeDbForTests(): void {
  if (dbInstance) {
    try {
      dbInstance.close();
    } catch {
      /* already closed */
    }
    dbInstance = null;
  }
}

/** Test helper: close and forget the singleton (fresh open next time). */
export async function _resetDbForTests(): Promise<void> {
  if (dbInstance) {
    try {
      dbInstance.close();
    } catch {
      /* already closed */
    }
    dbInstance = null;
  }
  await new Promise<void>((resolve) => {
    try {
      const req = indexedDB.deleteDatabase(DB_NAME);
      req.onsuccess = () => resolve();
      req.onerror = () => resolve(); // best effort — next open upgrades anyway
      req.onblocked = () => resolve();
    } catch {
      resolve();
    }
  });
}
