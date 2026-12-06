/**
 * Data-access layer for the local-first database (Dexie/IndexedDB).
 *
 * Single entry point every consumer uses — pages and the portfolio provider
 * never talk to Dexie directly. Guarantees:
 *  - atomic portfolio mutations (wallet + holdings + ledger + order in ONE
 *    IndexedDB transaction — a failed operation never partially applies)
 *  - append-only ledger (enforced by local-db hooks; sanctioned replaces are
 *    wrapped in allowLedgerReplace)
 *  - safe, idempotent migration from the legacy localStorage blob — the
 *    original key is NEVER deleted or modified by migration
 *  - versioned JSON export/import with validation
 *  - reconcile() to verify wallet/holdings against a ledger replay
 *
 * Client-only: all functions require a browser (IndexedDB). SSR-safe because
 * callers invoke them after hydration.
 */
import {
  allowLedgerReplace,
  getDb,
  SCHEMA_VERSION,
  type AcademyRow,
  type ChallengeRow,
  type HoldingRow,
  type JournalRow,
  type NoteRow,
  type QuizAttemptRow,
  type RewardRow,
  type SettingRow,
  type TxnRow,
  type WalletRow,
  type WatchRow,
  type OrderRow,
} from "@/lib/local-db";
import {
  portfolioHoldings,
  sampleSeed,
  transactions as seedTransactions,
  challenges as sampleChallenges,
  type PortfolioHolding,
  type Transaction,
} from "@/lib/sample-data";
import {
  applyBuy,
  applySell,
  reconcileState,
  type Order,
  type PortfolioState,
} from "@/lib/trading";

/** Legacy localStorage key — retained forever as a rollback backup. */
export const LEGACY_STORAGE_KEY = "investiq.portfolio.v1";

export interface PortfolioSnapshot extends PortfolioState {
  transactions: Transaction[];
}

/* -------------------------------------------------------------------------- */
/* Row ↔ app mappers                                                           */
/* -------------------------------------------------------------------------- */

function txnToApp(r: TxnRow): Transaction {
  return {
    id: r.id,
    date: r.date,
    type: r.type,
    symbol: r.symbol ?? "—",
    description: r.description ?? "",
    ...(r.qty !== undefined ? { qty: r.qty } : {}),
    ...(r.price !== undefined ? { price: r.price } : {}),
    amount: r.amount,
  };
}

function txnToRow(t: Transaction): TxnRow {
  return {
    id: t.id,
    type: t.type,
    date: t.date,
    createdAt: deriveCreatedAt(t),
    symbol: t.symbol,
    qty: t.qty,
    price: t.price,
    amount: t.amount,
    description: t.description,
  };
}

/**
 * Best-effort ISO timestamp for ordering:
 *  - runtime rows `tx-<epochMs>` → exact time
 *  - seed rows (`t-01` …) → parse their display date ("8 Nov 2026")
 * Seed dates are distinct days, so ordering is stable.
 */
function deriveCreatedAt(t: Transaction): string {
  const epoch = /^tx-(\d+)$/.exec(t.id);
  if (epoch) return new Date(Number(epoch[1])).toISOString();
  const parsed = Date.parse(t.date);
  if (!Number.isNaN(parsed)) return new Date(parsed).toISOString();
  return new Date(0).toISOString();
}

function holdingToRow(h: PortfolioHolding): HoldingRow {
  return { ...h, updatedAt: new Date().toISOString() };
}

function holdingToApp(r: HoldingRow): PortfolioHolding {
  return {
    symbol: r.symbol,
    name: r.name,
    qty: r.qty,
    avgBuyPrice: r.avgBuyPrice,
    currentPrice: r.currentPrice,
    dayChangePct: r.dayChangePct,
  };
}

/* -------------------------------------------------------------------------- */
/* Meta / seeding / migration                                                  */
/* -------------------------------------------------------------------------- */

async function ensureMeta(): Promise<void> {
  const db = getDb();
  const existing = await db.meta.get("app");
  if (existing) {
    if (existing.schemaVersion !== SCHEMA_VERSION) {
      // Additive-only upgrades bump SCHEMA_VERSION + Dexie version together.
      await db.meta.update("app", { schemaVersion: SCHEMA_VERSION });
    }
    if (!existing.installationId) {
      await db.meta.update("app", { installationId: crypto.randomUUID() });
    }
    return;
  }
  await db.meta.put({
    key: "app",
    schemaVersion: SCHEMA_VERSION,
    installationId: crypto.randomUUID(),
  });
}

/**
 * The device's anonymous installation id (P2/P3 payments identity).
 * Created once in IndexedDB `meta` by P1's bootstrap; sent as the
 * `x-investiq-installation` header on payment/entitlement API calls.
 * Never a secret — it grants no privileges without server-verified signatures.
 */
export async function getInstallationId(): Promise<string> {
  await ensureMeta();
  const row = await getDb().meta.get("app");
  if (!row?.installationId) {
    const id = crypto.randomUUID();
    await getDb().meta.update("app", { installationId: id });
    return id;
  }
  return row.installationId;
}

/** Replace-mode write of portfolio tables (sanctioned for seed/migrate/reset/import). */
async function replacePortfolioState(
  snap: PortfolioSnapshot,
  metaPatch: { seededAt?: string; migratedFromLocalStorageAt?: string } = {},
): Promise<void> {
  const db = getDb();
  await allowLedgerReplace(() =>
    db.transaction(
      "rw",
      [db.wallet, db.holdings, db.transactions, db.orders, db.meta],
      async () => {
        await db.wallet.put({
          id: "main",
          cash: snap.cash,
          coins: 3250,
          updatedAt: new Date().toISOString(),
        });
        await db.holdings.clear();
        await db.holdings.bulkPut(snap.holdings.map(holdingToRow));
        await db.transactions.clear();
        await db.transactions.bulkPut(snap.transactions.map(txnToRow));
        await db.orders.clear();
        if (Object.keys(metaPatch).length > 0) {
          await db.meta.update("app", { ...metaPatch });
        }
      },
    ),
  );
}

function seedSnapshot(): PortfolioSnapshot {
  return {
    cash: sampleSeed.cash,
    holdings: portfolioHoldings,
    transactions: seedTransactions,
  };
}

/** Shape-check the legacy localStorage blob (never mutates it). */
export function parseLegacyBlob(raw: string | null | undefined): PortfolioSnapshot | null {
  if (!raw) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof parsed !== "object" || parsed === null) return null;
  const p = parsed as Record<string, unknown>;
  if (typeof p.cash !== "number" || !Number.isFinite(p.cash) || p.cash < 0) return null;
  if (!Array.isArray(p.holdings) || !Array.isArray(p.transactions)) return null;
  for (const h of p.holdings as Array<Record<string, unknown>>) {
    if (
      typeof h.symbol !== "string" ||
      typeof h.qty !== "number" ||
      h.qty <= 0 ||
      typeof h.avgBuyPrice !== "number" ||
      h.avgBuyPrice <= 0 ||
      typeof h.currentPrice !== "number"
    ) {
      return null;
    }
  }
  for (const t of p.transactions as Array<Record<string, unknown>>) {
    if (
      typeof t.id !== "string" ||
      typeof t.type !== "string" ||
      typeof t.amount !== "number" ||
      typeof t.date !== "string"
    ) {
      return null;
    }
  }
  return {
    cash: p.cash,
    holdings: p.holdings as PortfolioHolding[],
    transactions: p.transactions as Transaction[],
  };
}

export type MigrationStatus =
  | "migrated"
  | "skipped-wallet-exists"
  | "skipped-no-legacy"
  | "skipped-invalid-legacy";

export interface MigrationResult {
  status: MigrationStatus;
  /** True only when data was copied into IndexedDB. */
  changed: boolean;
  /** The legacy key still exists afterwards (it always should). */
  legacyKeyPreserved: boolean;
}

/**
 * Safe, idempotent localStorage → IndexedDB migration.
 * COPIES (never moves/deletes) the legacy blob; a second run is a no-op;
 * an invalid blob leaves everything untouched and falls back to seed.
 */
export async function migrateFromLocalStorage(
  legacyRaw?: string | null,
): Promise<MigrationResult> {
  const db = getDb();
  const legacyKeyPreserved = () =>
    typeof window === "undefined" ||
    window.localStorage.getItem(LEGACY_STORAGE_KEY) !== null ||
    legacyRaw !== undefined; // explicit raw (tests) never touches storage

  const existing = await db.wallet.get("main");
  if (existing) {
    return { status: "skipped-wallet-exists", changed: false, legacyKeyPreserved: legacyKeyPreserved() };
  }

  const raw =
    legacyRaw !== undefined
      ? legacyRaw
      : typeof window !== "undefined"
        ? window.localStorage.getItem(LEGACY_STORAGE_KEY)
        : null;
  if (raw === null) {
    return { status: "skipped-no-legacy", changed: false, legacyKeyPreserved: legacyKeyPreserved() };
  }

  const snap = parseLegacyBlob(raw);
  if (!snap) {
    return { status: "skipped-invalid-legacy", changed: false, legacyKeyPreserved: legacyKeyPreserved() };
  }

  await replacePortfolioState(snap, { migratedFromLocalStorageAt: new Date().toISOString() });
  return { status: "migrated", changed: true, legacyKeyPreserved: legacyKeyPreserved() };
}

function degradedDisplaySnapshot(): PortfolioSnapshot {
  // Display-only fallback while IndexedDB is inaccessible. The mirror may be
  // stale — it is NEVER written back to the DB, and mutations are blocked.
  try {
    if (typeof window !== "undefined") {
      const m = parseLegacyBlob(window.localStorage.getItem(LEGACY_STORAGE_KEY));
      if (m) return m;
    }
  } catch {
    /* fall through to seed display */
  }
  return seedSnapshot();
}

export interface LoadResult {
  snapshot: PortfolioSnapshot;
  storage: "ok" | "degraded";
}

/**
 * Load with storage status. Never throws: when IndexedDB is inaccessible it
 * returns the best-known display snapshot (legacy mirror if readable, else
 * seed) marked "degraded" — callers must block mutations in that state.
 * A successful load recovers storage to "ok".
 */
export async function loadPortfolioWithStatus(): Promise<LoadResult> {
  try {
    const snap = await loadFromDb();
    storageState = "ok";
    return { snapshot: snap, storage: "ok" };
  } catch {
    storageState = "degraded";
    return { snapshot: degradedDisplaySnapshot(), storage: "degraded" };
  }
}

/**
 * Load the portfolio state, guaranteeing a populated DB:
 * existing rows → legacy migration → fresh seed (sample replay state).
 * Throws if IndexedDB is inaccessible (use loadPortfolioWithStatus for the
 * non-throwing, degradation-aware variant).
 */
export async function loadPortfolioState(): Promise<PortfolioSnapshot> {
  return loadFromDb();
}

async function loadFromDb(): Promise<PortfolioSnapshot> {
  const db = getDb();
  await ensureMeta();

  const wallet = await db.wallet.get("main");
  if (wallet) {
    const [holdings, txns] = await Promise.all([
      db.holdings.toArray(),
      db.transactions.toArray(),
    ]);
    return buildSnapshot(wallet, holdings, txns);
  }

  const migration = await migrateFromLocalStorage();
  if (migration.status === "migrated") {
    const w = await db.wallet.get("main");
    const [holdings, txns] = await Promise.all([
      db.holdings.toArray(),
      db.transactions.toArray(),
    ]);
    return buildSnapshot(w!, holdings, txns);
  }

  // Fresh install (or invalid legacy blob): seed from the sample ledger replay.
  const seed = seedSnapshot();
  await replacePortfolioState(seed, { seededAt: new Date().toISOString() });
  await seedChallenges();
  return seed;
}

function buildSnapshot(
  wallet: WalletRow,
  holdings: HoldingRow[],
  txns: TxnRow[],
): PortfolioSnapshot {
  const ordered = [...txns].sort(
    (a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id),
  );
  return {
    cash: wallet.cash,
    holdings: holdings.map(holdingToApp),
    transactions: ordered.map(txnToApp),
  };
}

/* -------------------------------------------------------------------------- */
/* Atomic portfolio mutations                                                  */
/* -------------------------------------------------------------------------- */

/* -------------------------------------------------------------------------- */
/* Storage state — degraded mode (IndexedDB unavailable/unreliable)            */
/* -------------------------------------------------------------------------- */

export const STORAGE_DEGRADED_MESSAGE =
  "Local storage is unavailable — trading is disabled until it recovers. Reload the page; your existing data has not been modified.";

let storageState: "ok" | "degraded" = "ok";

export function getStorageState(): "ok" | "degraded" {
  return storageState;
}

/** Test helper: force the storage status (beforeEach hygiene). */
export function _setStorageStateForTests(next: "ok" | "degraded"): void {
  storageState = next;
}

/* --------------------------- cross-tab coordination ------------------------ */

const LOCK_NAME = "investiq.portfolio.write";
const UPDATE_CHANNEL_NAME = "investiq.portfolio";

/** In-process queue used when Web Locks are unavailable (tests, old engines). */
let fallbackQueue: Promise<unknown> = Promise.resolve();
let senderChannel: BroadcastChannel | null = null;

/**
 * Exclusive cross-tab lock. Real browsers use the Web Locks API so two tabs
 * can never run a portfolio commit concurrently; the in-process chain covers
 * single-realm environments, and even without either, the commit below is a
 * single atomic IndexedDB transaction whose read-modify-write is serialized
 * by the browser with every other rw transaction on the same stores.
 */
function withPortfolioLock<T>(fn: () => Promise<T>): Promise<T> {
  const nav: Navigator | undefined = typeof navigator !== "undefined" ? navigator : undefined;
  if (nav && nav.locks && typeof nav.locks.request === "function") {
    return nav.locks.request(LOCK_NAME, { mode: "exclusive" }, fn) as Promise<T>;
  }
  const run = fallbackQueue.then(fn, fn);
  fallbackQueue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

/** Tell other tabs to re-read the authoritative state (no payload — DB wins). */
function broadcastUpdate(): void {
  try {
    if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") return;
    if (!senderChannel) senderChannel = new BroadcastChannel(UPDATE_CHANNEL_NAME);
    senderChannel.postMessage({ t: Date.now() });
  } catch {
    /* best effort — tabs also converge on next load */
  }
}

/** Best-effort DB → legacy mirror write. Never throws, never authoritative. */
function mirrorBestEffort(snap: PortfolioSnapshot): void {
  try {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(
      LEGACY_STORAGE_KEY,
      JSON.stringify({ cash: snap.cash, holdings: snap.holdings, transactions: snap.transactions }),
    );
  } catch {
    /* quota / private mode — IndexedDB remains authoritative */
  }
}

/* ------------------------------- commitTrade ------------------------------- */

export type TradeIntent =
  | {
      kind: "trade";
      side: "buy" | "sell";
      order: Order;
      txnId: string;
      orderId: string;
      date: string;
    }
  | {
      kind: "reward";
      amount: number;
      description: string;
      txnId: string;
      date: string;
      source?: "quiz" | "challenge" | "other";
      refId?: string;
    };

export interface CommitResult {
  ok: boolean;
  message: string;
  /** Fresh full state as committed (present on success and duplicate replay). */
  snapshot?: PortfolioSnapshot;
  txn?: Transaction;
  duplicate?: boolean;
}

function orderTxnRows(rows: TxnRow[]): Transaction[] {
  return [...rows]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id))
    .map(txnToApp);
}

type CommitOutcome = {
  status: "applied" | "duplicate" | "rejected";
  message: string;
  cash: number;
  holdings: PortfolioHolding[];
  txnRows: TxnRow[];
  txn?: Transaction;
};

/**
 * Commits ONE intent atomically and cross-tab-safely:
 *  1. rejected outright while storage is degraded;
 *  2. takes the exclusive portfolio lock (Web Locks / in-process chain);
 *  3. re-reads wallet + holdings INSIDE a single IndexedDB rw transaction —
 *     stale tab state can never overspend: validation runs against fresh data;
 *  4. writes wallet + holdings + ledger append + order/reward atomically;
 *  5. mirrors to localStorage (best effort) and broadcasts other tabs.
 * Idempotent on txnId: a replayed intent is a no-op returning fresh state.
 * Any thrown storage error flips storageState to "degraded" (blocks further
 * mutations until a successful load recovers it).
 */
export async function commitTrade(intent: TradeIntent): Promise<CommitResult> {
  if (storageState === "degraded") {
    return { ok: false, message: STORAGE_DEGRADED_MESSAGE };
  }
  try {
    const outcome = await withPortfolioLock(() =>
      getDb().transaction(
        "rw",
        [getDb().wallet, getDb().holdings, getDb().transactions, getDb().orders, getDb().rewards],
        async (): Promise<CommitOutcome> => {
          const db = getDb();
          const walletRow = await db.wallet.get("main");
          if (!walletRow) throw new Error("wallet missing — portfolio not loaded");
          const holdingRows = await db.holdings.toArray();
          const fresh: PortfolioState = {
            cash: walletRow.cash,
            holdings: holdingRows.map(holdingToApp),
          };
          const nowIso = new Date().toISOString();

          const existing = await db.transactions.get(intent.txnId);
          if (existing) {
            return {
              status: "duplicate",
              message: "Duplicate ignored — this order is already recorded.",
              cash: fresh.cash,
              holdings: fresh.holdings,
              txnRows: await db.transactions.toArray(),
              txn: txnToApp(existing),
            };
          }

          let nextCash: number;
          let nextHoldings: PortfolioHolding[];
          let txn: Transaction;
          let message: string;

          if (intent.kind === "reward") {
            if (intent.amount <= 0) {
              return {
                status: "rejected",
                message: "Invalid reward",
                cash: fresh.cash,
                holdings: fresh.holdings,
                txnRows: await db.transactions.toArray(),
              };
            }
            nextCash = fresh.cash + intent.amount;
            nextHoldings = fresh.holdings;
            txn = {
              id: intent.txnId,
              date: intent.date,
              type: "reward",
              symbol: "—",
              description: intent.description,
              amount: intent.amount,
            };
            message = `+₹${intent.amount} credited!`;
          } else {
            const res =
              intent.side === "buy" ? applyBuy(fresh, intent.order) : applySell(fresh, intent.order);
            if (!res.ok || !res.next) {
              return {
                status: "rejected",
                message: res.message,
                cash: fresh.cash,
                holdings: fresh.holdings,
                txnRows: await db.transactions.toArray(),
              };
            }
            nextCash = res.next.cash;
            nextHoldings = res.next.holdings;
            message = res.message;
            const { order, side, txnId, date } = intent;
            txn = {
              id: txnId,
              date,
              type: side,
              symbol: order.symbol,
              description:
                side === "buy"
                  ? `Bought ${order.qty} share(s) at ₹${order.price.toFixed(2)}`
                  : `Sold ${order.qty} share(s) at ₹${order.price.toFixed(2)}`,
              qty: order.qty,
              price: order.price,
              amount: order.qty * order.price,
            };
          }

          await db.wallet.put({
            id: "main",
            cash: nextCash,
            coins: walletRow.coins,
            updatedAt: nowIso,
          });
          await db.holdings.clear();
          await db.holdings.bulkPut(nextHoldings.map(holdingToRow));
          await db.transactions.add(txnToRow(txn));
          if (intent.kind === "trade") {
            await db.orders.add({
              id: intent.orderId,
              symbol: intent.order.symbol,
              side: intent.side,
              qty: intent.order.qty,
              price: intent.order.price,
              status: "filled",
              createdAt: nowIso,
            });
          } else {
            const row: RewardRow = {
              source: intent.source ?? "other",
              refId: intent.refId,
              description: intent.description,
              amount: intent.amount,
              createdAt: nowIso,
            };
            await db.rewards.add(row);
          }

          return {
            status: "applied",
            message,
            cash: nextCash,
            holdings: nextHoldings,
            txnRows: await db.transactions.toArray(),
            txn,
          };
        },
      ),
    );

    const snapshot: PortfolioSnapshot = {
      cash: outcome.cash,
      holdings: outcome.holdings,
      transactions: orderTxnRows(outcome.txnRows),
    };
    if (outcome.status === "applied") {
      mirrorBestEffort(snapshot);
      broadcastUpdate();
    }
    return {
      ok: outcome.status !== "rejected",
      message: outcome.message,
      snapshot,
      txn: outcome.txn,
      duplicate: outcome.status === "duplicate",
    };
  } catch {
    // The authoritative database rejected the operation — degrade: block
    // further financial mutations until a successful load recovers storage.
    storageState = "degraded";
    return { ok: false, message: STORAGE_DEGRADED_MESSAGE };
  }
}

/** Reset the virtual portfolio to the sample state (sanctioned replace). */
export async function resetPortfolioToSeed(): Promise<PortfolioSnapshot> {
  const seed = seedSnapshot();
  await replacePortfolioState(seed);
  await seedChallenges();
  mirrorBestEffort(seed);
  broadcastUpdate();
  return seed;
}

/* -------------------------------------------------------------------------- */
/* Academy / quiz / journal / watchlist / notes / challenges / settings        */
/* -------------------------------------------------------------------------- */

export async function getAcademyProgress(): Promise<
  Record<string, { progressPct: number; status: AcademyRow["status"] }>
> {
  const rows = await getDb().academy.toArray();
  return Object.fromEntries(
    rows.map((r) => [r.moduleId, { progressPct: r.progressPct, status: r.status }]),
  );
}

export async function saveAcademyProgress(
  moduleId: string,
  patch: { progressPct: number; status: AcademyRow["status"] },
): Promise<void> {
  const db = getDb();
  const now = new Date().toISOString();
  const existing = await db.academy.get(moduleId);
  await db.academy.put({
    moduleId,
    progressPct: patch.progressPct,
    status: patch.status,
    completedAt:
      patch.status === "completed" ? (existing?.completedAt ?? now) : existing?.completedAt,
    updatedAt: now,
  });
}

export async function recordQuizAttempt(
  a: Omit<QuizAttemptRow, "id" | "createdAt">,
): Promise<void> {
  await getDb().quizAttempts.add({ ...a, createdAt: new Date().toISOString() });
}

export async function getQuizAttempts(moduleId?: string): Promise<QuizAttemptRow[]> {
  const db = getDb();
  const rows = moduleId
    ? await db.quizAttempts.where("moduleId").equals(moduleId).toArray()
    : await db.quizAttempts.toArray();
  return rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function addJournalEntry(
  e: Omit<JournalRow, "createdAt">,
): Promise<void> {
  await getDb().journal.put({ ...e, createdAt: new Date().toISOString() });
}

export async function getJournalEntries(): Promise<JournalRow[]> {
  const rows = await getDb().journal.toArray();
  return rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function addWatch(symbol: string): Promise<void> {
  await getDb().watchlist.put({ symbol, addedAt: new Date().toISOString() });
}

export async function removeWatch(symbol: string): Promise<void> {
  await getDb().watchlist.delete(symbol);
}

export async function getWatchlist(): Promise<WatchRow[]> {
  return getDb().watchlist.toArray();
}

export async function addNote(
  n: Omit<NoteRow, "id" | "createdAt" | "updatedAt">,
): Promise<number> {
  const now = new Date().toISOString();
  return getDb().notes.add({ ...n, createdAt: now, updatedAt: now });
}

export async function updateNote(
  id: number,
  patch: Partial<Pick<NoteRow, "body" | "symbol">>,
): Promise<void> {
  await getDb().notes.update(id, { ...patch, updatedAt: new Date().toISOString() });
}

export async function deleteNote(id: number): Promise<void> {
  await getDb().notes.delete(id);
}

export async function getNotes(): Promise<NoteRow[]> {
  const rows = await getDb().notes.toArray();
  return rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Seed static challenge definitions into the DB (first run only). */
export async function seedChallenges(): Promise<void> {
  const db = getDb();
  const now = new Date().toISOString();
  for (const c of sampleChallenges) {
    const existing = await db.challenges.get(c.id);
    if (!existing) {
      const row: ChallengeRow = {
        id: c.id,
        status: c.status === "locked" ? "locked" : c.status === "completed" ? "completed" : "active",
        progressPct: c.progressPct,
        updatedAt: now,
      };
      await db.challenges.put(row);
    }
  }
}

export async function getChallenges(): Promise<ChallengeRow[]> {
  await seedChallenges();
  return getDb().challenges.toArray();
}

export async function updateChallenge(
  id: string,
  patch: Partial<Pick<ChallengeRow, "status" | "progressPct" | "completedAt">>,
): Promise<void> {
  await getDb().challenges.update(id, { ...patch, updatedAt: new Date().toISOString() });
}

export async function getSetting<T>(key: string): Promise<T | undefined> {
  const row = await getDb().settings.get(key);
  return row?.value as T | undefined;
}

export async function setSetting(key: string, value: unknown): Promise<void> {
  await getDb().settings.put({ key, value });
}

/* -------------------------------------------------------------------------- */
/* Reconcile / export / import                                                 */
/* -------------------------------------------------------------------------- */

/** Verify wallet + holdings against a clean replay of the ledger. */
export async function reconcileDb(): Promise<{
  ok: boolean;
  issues: ReturnType<typeof reconcileState>;
}> {
  const snap = await loadPortfolioState();
  const issues = reconcileState(snap);
  return { ok: issues.length === 0, issues };
}

export interface ExportPayload {
  app: "investiq";
  schemaVersion: number;
  exportedAt: string;
  installationId?: string;
  tables: {
    wallet: WalletRow[];
    transactions: TxnRow[];
    orders: OrderRow[];
    holdings: HoldingRow[];
    academy: AcademyRow[];
    quizAttempts: QuizAttemptRow[];
    rewards: RewardRow[];
    journal: JournalRow[];
    watchlist: WatchRow[];
    notes: NoteRow[];
    challenges: ChallengeRow[];
    settings: SettingRow[];
  };
}

/** Full JSON backup of every user table (+ metadata). Never includes secrets. */
export async function exportAll(): Promise<{ payload: ExportPayload; byteSize: number }> {
  const db = getDb();
  await ensureMeta();
  const meta = await db.meta.get("app");
  const payload: ExportPayload = {
    app: "investiq",
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    installationId: meta?.installationId,
    tables: {
      wallet: await db.wallet.toArray(),
      transactions: await db.transactions.toArray(),
      orders: await db.orders.toArray(),
      holdings: await db.holdings.toArray(),
      academy: await db.academy.toArray(),
      quizAttempts: await db.quizAttempts.toArray(),
      rewards: await db.rewards.toArray(),
      journal: await db.journal.toArray(),
      watchlist: await db.watchlist.toArray(),
      notes: await db.notes.toArray(),
      challenges: await db.challenges.toArray(),
      settings: await db.settings.toArray(),
    },
  };
  const byteSize = new Blob([JSON.stringify(payload)]).size;
  await db.backups.add({
    createdAt: payload.exportedAt,
    schemaVersion: payload.schemaVersion,
    byteSize,
  });
  return { payload, byteSize };
}

export type ImportResult =
  | { ok: true; restored: Record<string, number> }
  | { ok: false; error: string };

/** Validate an export payload WITHOUT touching the database. */
export function validateImport(raw: unknown): { ok: true; payload: ExportPayload } | { ok: false; error: string } {
  if (typeof raw !== "object" || raw === null) return { ok: false, error: "Not a JSON object." };
  const p = raw as Partial<ExportPayload>;
  if (p.app !== "investiq") return { ok: false, error: "Not an InvestIQ backup file." };
  if (typeof p.schemaVersion !== "number" || !Number.isInteger(p.schemaVersion) || p.schemaVersion < 1) {
    return { ok: false, error: "Missing or invalid schemaVersion." };
  }
  if (p.schemaVersion > SCHEMA_VERSION) {
    return {
      ok: false,
      error: `Backup from a newer app version (schema v${p.schemaVersion} > v${SCHEMA_VERSION}).`,
    };
  }
  if (typeof p.tables !== "object" || p.tables === null) {
    return { ok: false, error: "Backup has no tables." };
  }
  const t = p.tables as ExportPayload["tables"];
  if (!Array.isArray(t.wallet) || !Array.isArray(t.transactions) || !Array.isArray(t.holdings)) {
    return { ok: false, error: "Backup is missing core portfolio tables." };
  }
  if (t.wallet.length !== 1 || t.wallet[0].id !== "main") {
    return { ok: false, error: "Backup must contain exactly one wallet row." };
  }
  const recheck = parseLegacyBlob(
    JSON.stringify({ cash: t.wallet[0].cash, holdings: t.holdings, transactions: t.transactions }),
  );
  if (!recheck) return { ok: false, error: "Portfolio rows failed validation." };
  for (const arr of [
    t.orders, t.academy, t.quizAttempts, t.rewards, t.journal,
    t.watchlist, t.notes, t.challenges, t.settings,
  ]) {
    if (arr !== undefined && !Array.isArray(arr)) {
      return { ok: false, error: "A table in the backup is not an array." };
    }
  }
  return { ok: true, payload: p as ExportPayload };
}

/**
 * Restore a validated backup (replace mode). Runs entirely inside one
 * IndexedDB transaction — a failure leaves the current data untouched.
 * The target device's installationId is preserved (entitlement binding).
 */
export async function importAll(raw: unknown): Promise<ImportResult> {
  const validated = validateImport(raw);
  if (!validated.ok) return validated;
  const payload = validated.payload;

  try {
    const db = getDb();
    await ensureMeta();
    const counts: Record<string, number> = {};
    await allowLedgerReplace(() =>
      db.transaction(
        "rw",
        [
          db.wallet, db.holdings, db.transactions, db.orders, db.academy,
          db.quizAttempts, db.rewards, db.journal, db.watchlist, db.notes,
          db.challenges, db.settings,
        ],
        async () => {
          const t = payload.tables;
          await db.wallet.bulkPut(t.wallet);
          counts.wallet = t.wallet.length;
          const put = async <T,>(
            table: { clear(): Promise<void>; bulkPut(rows: T[]): Promise<unknown> },
            rows: T[] | undefined,
            name: string,
          ) => {
            await table.clear();
            if (rows && rows.length > 0) await table.bulkPut(rows);
            counts[name] = rows?.length ?? 0;
          };
          await put(db.holdings, t.holdings, "holdings");
          await put(db.transactions, t.transactions, "transactions");
          await put(db.orders, t.orders, "orders");
          await put(db.academy, t.academy, "academy");
          await put(db.quizAttempts, t.quizAttempts, "quizAttempts");
          await put(db.rewards, t.rewards, "rewards");
          await put(db.journal, t.journal, "journal");
          await put(db.watchlist, t.watchlist, "watchlist");
          await put(db.notes, t.notes, "notes");
          await put(db.challenges, t.challenges, "challenges");
          await put(db.settings, t.settings, "settings");
        },
      ),
    );
    return { ok: true, restored: counts };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Restore failed — data unchanged.",
    };
  }
}
