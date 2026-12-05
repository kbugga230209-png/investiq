/**
 * P1 local-persistence test suite (Dexie/IndexedDB via fake-indexeddb).
 *
 * Covers: migration (idempotent, invalid, storage preserved), append-only
 * ledger, atomic/interrupted commits, DB recovery after restart, financial
 * integrity (reconcile), export/import (incl. invalid backups), and every
 * repository round-trip.
 */
import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  _closeDbForTests,
  _resetDbForTests,
  allowLedgerReplace,
  getDb,
} from "@/lib/local-db";
import * as P from "@/lib/persistence";
import { reconcileState, applyBuy } from "@/lib/trading";
import {
  portfolioHoldings,
  sampleSeed,
  transactions as seedTransactions,
} from "@/lib/sample-data";

/* ------------------------------ test helpers ------------------------------ */

/** Minimal window + localStorage stub so migration can run in node. */
function installLegacyStorage(blob: string | null): Map<string, string> {
  const store = new Map<string, string>();
  if (blob !== null) store.set(P.LEGACY_STORAGE_KEY, blob);
  const ls = {
    getItem: (k: string) => (store.has(k) ? (store.get(k) as string) : null),
    setItem: (k: string, v: string) => void store.set(k, String(v)),
    removeItem: (k: string) => void store.delete(k),
    clear: () => store.clear(),
    key: (i: number) => [...store.keys()][i] ?? null,
    get length() {
      return store.size;
    },
  };
  (globalThis as unknown as { window: { localStorage: typeof ls } }).window = {
    localStorage: ls,
  };
  return store;
}

function legacyBlob(): string {
  return JSON.stringify({
    cash: 9876.5,
    holdings: [
      {
        symbol: "RELIANCE",
        name: "Reliance Industries",
        qty: 2,
        avgBuyPrice: 1400,
        currentPrice: 1482.35,
        dayChangePct: 1.24,
      },
    ],
    transactions: [
      { id: "tx-1700000000000", date: "14 Nov 2026", type: "deposit", description: "Legacy deposit", amount: 10000 },
      { id: "tx-1700000000001", date: "15 Nov 2026", type: "buy", symbol: "RELIANCE", qty: 2, price: 1400, description: "Legacy buy", amount: 2800 },
    ],
  });
}

beforeEach(async () => {
  await _resetDbForTests();
});

afterEach(() => {
  delete (globalThis as unknown as { window?: unknown }).window;
});

/* ------------------------------- migration ------------------------------- */

describe("migration from localStorage", () => {
  it("copies a valid blob into IndexedDB and never touches the original key", async () => {
    const blob = legacyBlob();
    const store = installLegacyStorage(blob);

    const result = await P.migrateFromLocalStorage();
    expect(result.status).toBe("migrated");
    expect(result.changed).toBe(true);
    expect(result.legacyKeyPreserved).toBe(true);

    // Original key untouched (same value, still present).
    expect(store.get(P.LEGACY_STORAGE_KEY)).toBe(blob);

    const snap = await P.loadPortfolioState();
    expect(snap.cash).toBe(9876.5);
    expect(snap.holdings).toHaveLength(1);
    expect(snap.transactions).toHaveLength(2);
  });

  it("is idempotent: a second migration is a no-op", async () => {
    installLegacyStorage(legacyBlob());
    const first = await P.migrateFromLocalStorage();
    expect(first.status).toBe("migrated");

    const second = await P.migrateFromLocalStorage();
    expect(second.status).toBe("skipped-wallet-exists");
    expect(second.changed).toBe(false);

    const snap = await P.loadPortfolioState();
    expect(snap.cash).toBe(9876.5);
    expect(snap.transactions).toHaveLength(2);
  });

  it("rejects an invalid blob and falls back to seed, preserving the key", async () => {
    const store = installLegacyStorage("{not valid json");
    const result = await P.migrateFromLocalStorage();
    expect(result.status).toBe("skipped-invalid-legacy");
    expect(result.changed).toBe(false);
    expect(store.get(P.LEGACY_STORAGE_KEY)).toBe("{not valid json");

    const snap = await P.loadPortfolioState();
    expect(snap.cash).toBe(sampleSeed.cash);
    expect(snap.transactions).toHaveLength(seedTransactions.length);
    // Key still present after seeding (rollback backup preserved).
    expect(store.has(P.LEGACY_STORAGE_KEY)).toBe(true);
  });

  it("falls back to seed when no legacy blob exists", async () => {
    installLegacyStorage(null);
    const result = await P.migrateFromLocalStorage();
    expect(result.status).toBe("skipped-no-legacy");

    const snap = await P.loadPortfolioState();
    expect(snap.cash).toBe(sampleSeed.cash);
    expect(snap.transactions).toHaveLength(seedTransactions.length);
  });

  it("parseLegacyBlob rejects wrong shapes without throwing", () => {
    expect(P.parseLegacyBlob(null)).toBeNull();
    expect(P.parseLegacyBlob("[]")).toBeNull();
    expect(P.parseLegacyBlob('{"cash":"lots"}')).toBeNull();
    expect(P.parseLegacyBlob('{"cash":1,"holdings":[],"transactions":"x"}')).toBeNull();
    expect(
      P.parseLegacyBlob(
        '{"cash":1,"holdings":[{"symbol":"A","qty":-1,"avgBuyPrice":1,"currentPrice":1}],"transactions":[]}',
      ),
    ).toBeNull();
    expect(P.parseLegacyBlob(legacyBlob())).not.toBeNull();
  });
});

/* ---------------------------- ledger integrity ---------------------------- */

describe("append-only ledger", () => {
  it("blocks direct updates to transactions outside sanctioned replaces", async () => {
    await P.loadPortfolioState();
    const db = getDb();
    const row = (await db.transactions.toArray())[0];
    await expect(db.transactions.update(row.id, { amount: 999999 })).rejects.toThrow(
      /append-only/,
    );
    await expect(db.transactions.delete(row.id)).rejects.toThrow(/append-only/);
    // Row unchanged.
    const after = await db.transactions.get(row.id);
    expect(after?.amount).toBe(row.amount);
  });

  it("allows replacement inside allowLedgerReplace (reset path)", async () => {
    await P.loadPortfolioState();
    const db = getDb();
    const before = (await db.transactions.toArray()).length;
    await allowLedgerReplace(() => db.transactions.clear());
    expect((await db.transactions.toArray()).length).toBe(0);

    const snap = await P.resetPortfolioToSeed();
    expect(snap.transactions).toHaveLength(before);
    expect((await db.transactions.toArray()).length).toBe(before);
  });
});

/* ------------------- atomic commits & interrupted operations --------------- */

describe("atomic portfolio mutations", () => {
  it("a failed commit rolls back everything (interrupted operation)", async () => {
    await P.loadPortfolioState();
    const db = getDb();
    const cashBefore = (await db.wallet.get("main"))!.cash;
    const txnCountBefore = (await db.transactions.toArray()).length;

    // Simulate a crash mid-transaction: wallet write throws.
    const originalPut = db.wallet.put;
    (db.wallet as unknown as { put: () => never }).put = () => {
      throw new Error("simulated crash");
    };
    const buy = applyBuy(
      { cash: cashBefore, holdings: portfolioHoldings },
      { symbol: "RELIANCE", name: "Reliance Industries", qty: 1, price: 1482.35, dayChangePct: 1.24 },
    );
    expect(buy.ok && buy.next).toBeTruthy();
    await expect(
      P.commitMutation({
        next: buy.next!,
        txn: {
          id: "tx-crash-test",
          date: "4 Dec 2026",
          type: "buy",
          symbol: "RELIANCE",
          description: "Bought 1 share(s)",
          qty: 1,
          price: 1482.35,
          amount: 1482.35,
        },
        order: { id: "ord-crash-test", symbol: "RELIANCE", side: "buy", qty: 1, price: 1482.35 },
      }),
    ).rejects.toThrow("simulated crash");
    delete (db.wallet as unknown as { put?: unknown }).put;
    void originalPut;

    // Nothing applied: wallet, ledger, orders all unchanged.
    expect((await db.wallet.get("main"))!.cash).toBe(cashBefore);
    expect((await db.transactions.toArray()).length).toBe(txnCountBefore);
    expect(await db.transactions.get("tx-crash-test")).toBeUndefined();
    expect(await db.orders.get("ord-crash-test")).toBeUndefined();
  });

  it("commits a trade atomically and applies it exactly once", async () => {
    await P.loadPortfolioState();
    const snap = await P.loadPortfolioState();
    const buy = applyBuy(
      { cash: snap.cash, holdings: snap.holdings },
      { symbol: "INFY", name: "Infosys", qty: 1, price: 1895.2, dayChangePct: -1.12 },
    );
    expect(buy.ok && buy.next).toBeTruthy();
    const txn = {
      id: "tx-once",
      date: "4 Dec 2026",
      type: "buy" as const,
      symbol: "INFY",
      description: "Bought 1 share(s) at ₹1895.20",
      qty: 1,
      price: 1895.2,
      amount: 1895.2,
    };
    const input = {
      next: buy.next!,
      txn,
      order: { id: "ord-once", symbol: "INFY", side: "buy" as const, qty: 1, price: 1895.2 },
    };
    await P.commitMutation(input);
    // Replaying the same commit (duplicate delivery) must be a no-op.
    await P.commitMutation(input);

    const db = getDb();
    expect((await db.transactions.toArray()).filter((t) => t.id === "tx-once")).toHaveLength(1);
    expect((await db.orders.toArray()).filter((o) => o.id === "ord-once")).toHaveLength(1);
    expect((await db.wallet.get("main"))!.cash).toBe(buy.next!.cash);

    // And the in-DB state reconciles with the ledger.
    const issues = P.reconcileDb();
    expect((await issues).ok).toBe(true);
  });

  it("recovers after an app restart (close → reopen → data intact)", async () => {
    await P.loadPortfolioState();
    const before = await P.loadPortfolioState();
    const buy = applyBuy(
      { cash: before.cash, holdings: before.holdings },
      { symbol: "ITC", name: "ITC", qty: 2, price: 476.85, dayChangePct: 0.27 },
    );
    await P.commitMutation({
      next: buy.next!,
      txn: {
        id: "tx-restart",
        date: "4 Dec 2026",
        type: "buy",
        symbol: "ITC",
        description: "Bought 2 share(s)",
        qty: 2,
        price: 476.85,
        amount: 953.7,
      },
    });

    _closeDbForTests(); // simulated process exit
    const after = await P.loadPortfolioState(); // fresh open
    expect(after.cash).toBe(buy.next!.cash);
    expect(after.transactions.some((t) => t.id === "tx-restart")).toBe(true);
    expect((await P.reconcileDb()).ok).toBe(true);
  });
});

/* --------------------------- financial integrity -------------------------- */

describe("wallet reconciliation", () => {
  it("seed state reconciles with its ledger", async () => {
    await P.loadPortfolioState();
    const { ok, issues } = await P.reconcileDb();
    expect(ok).toBe(true);
    expect(issues).toHaveLength(0);
  });

  it("flags a wallet drift that does not appear in the ledger", async () => {
    await P.loadPortfolioState();
    const db = getDb();
    const w = (await db.wallet.get("main"))!;
    await db.wallet.put({ ...w, cash: w.cash + 100000 });
    const { ok, issues } = await P.reconcileDb();
    expect(ok).toBe(false);
    expect(issues.some((i) => i.field === "cash")).toBe(true);
  });

  it("flags a holdings quantity tampered outside the ledger", async () => {
    await P.loadPortfolioState();
    const db = getDb();
    const h = (await db.holdings.toArray())[0];
    await db.holdings.put({ ...h, qty: h.qty + 50, updatedAt: new Date().toISOString() });
    const { ok, issues } = await P.reconcileDb();
    expect(ok).toBe(false);
    expect(issues.some((i) => i.field.includes(".qty"))).toBe(true);
  });

  it("pure reconcileState: balanced → empty; cash drift → issue; unreplayable → issue", () => {
    const balanced = { cash: sampleSeed.cash, holdings: portfolioHoldings, transactions: seedTransactions };
    expect(reconcileState(balanced)).toHaveLength(0);

    expect(reconcileState({ ...balanced, cash: balanced.cash + 1 })).toHaveLength(1);

    const broken = {
      ...balanced,
      transactions: [
        { id: "bad", date: "x", type: "buy" as const, symbol: "ZZZ", qty: 1, price: -5, amount: -5, description: "" },
        ...balanced.transactions,
      ],
    };
    const issues = reconcileState(broken);
    expect(issues.length).toBeGreaterThan(0);
    expect(issues[0].field).toBe("transactions");
  });
});

/* ----------------------------- backup / restore --------------------------- */

describe("export / import", () => {
  it("exports every user table with a schema version", async () => {
    await P.loadPortfolioState();
    const { payload, byteSize } = await P.exportAll();
    expect(payload.app).toBe("investiq");
    expect(payload.schemaVersion).toBe(1);
    expect(byteSize).toBeGreaterThan(100);
    expect(payload.tables.wallet).toHaveLength(1);
    expect(payload.tables.transactions.length).toBe(seedTransactions.length);
    for (const rows of Object.values(payload.tables)) {
      expect(Array.isArray(rows)).toBe(true);
    }
    const db = getDb();
    expect((await db.backups.toArray()).length).toBe(1);
  });

  it("restore replaces state with the backup and keeps installationId", async () => {
    await P.loadPortfolioState();
    const { payload } = await P.exportAll();
    const installationBefore = (await getDb().meta.get("app"))!.installationId;

    // Diverge from the backup, then restore.
    await getDb().journal.add({
      id: "j-keep-test",
      date: "4 Dec 2026",
      symbol: "TCS",
      title: "Should be replaced",
      thesis: "x",
      createdAt: new Date().toISOString(),
    });
    const result = await P.importAll(payload);
    expect(result.ok).toBe(true);

    const db = getDb();
    expect(await db.journal.get("j-keep-test")).toBeUndefined();
    expect((await db.meta.get("app"))!.installationId).toBe(installationBefore);
    expect((await P.reconcileDb()).ok).toBe(true);
  });

  it("rejects invalid imports without touching current data", async () => {
    await P.loadPortfolioState();
    const { payload } = await P.exportAll();
    const cashBefore = (await getDb().wallet.get("main"))!.cash;
    const txnCount = (await getDb().transactions.toArray()).length;

    const cases: unknown[] = [
      null,
      "backup",
      [],
      { app: "other-app", schemaVersion: 1, tables: payload.tables },
      { app: "investiq", tables: payload.tables }, // no schemaVersion
      { ...payload, schemaVersion: 99 }, // from a newer app
      { ...payload, tables: { ...payload.tables, wallet: [] } }, // empty wallet
      {
        ...payload,
        tables: {
          ...payload.tables,
          holdings: [{ symbol: "X", name: "X", qty: -5, avgBuyPrice: 1, currentPrice: 1, dayChangePct: 0, updatedAt: "now" }],
        },
      },
      { ...payload, tables: "not-tables" },
    ];
    for (const c of cases) {
      const res = await P.importAll(c);
      expect(res.ok, JSON.stringify(c)?.slice(0, 80)).toBe(false);
    }

    // Database untouched after every rejection.
    expect((await getDb().wallet.get("main"))!.cash).toBe(cashBefore);
    expect((await getDb().transactions.toArray()).length).toBe(txnCount);
    expect((await P.reconcileDb()).ok).toBe(true);
  });

  it("an interrupted restore rolls back to the pre-import state", async () => {
    await P.loadPortfolioState();
    const { payload } = await P.exportAll();
    const cashBefore = (await getDb().wallet.get("main"))!.cash;
    const txnCount = (await getDb().transactions.toArray()).length;

    const db = getDb();
    const originalBulkPut = db.transactions.bulkPut;
    (db.transactions as unknown as { bulkPut: () => never }).bulkPut = () => {
      throw new Error("import crash");
    };
    const res = await P.importAll(payload);
    delete (db.transactions as unknown as { bulkPut?: unknown }).bulkPut;
    void originalBulkPut;

    expect(res.ok).toBe(false);
    expect((await getDb().wallet.get("main"))!.cash).toBe(cashBefore);
    expect((await getDb().transactions.toArray()).length).toBe(txnCount);
    expect((await P.reconcileDb()).ok).toBe(true);
  });
});

/* ------------------------------- repositories ----------------------------- */

describe("repository round-trips", () => {
  it("academy progress and quiz attempts persist", async () => {
    await P.loadPortfolioState();
    await P.saveAcademyProgress("m1", { progressPct: 100, status: "completed" });
    await P.recordQuizAttempt({ moduleId: "m1", answers: [0, 1, 2], score: 3, pct: 100, passed: true });
    await P.recordQuizAttempt({ moduleId: "m2", answers: [null], score: 0, pct: 0, passed: false });

    const progress = await P.getAcademyProgress();
    expect(progress.m1).toEqual({ progressPct: 100, status: "completed" });

    const all = await P.getQuizAttempts();
    expect(all).toHaveLength(2);
    expect(all.map((a) => a.moduleId).sort()).toEqual(["m1", "m2"]);
    expect((await P.getQuizAttempts("m1"))).toHaveLength(1);
  });

  it("journal entries persist with fields intact", async () => {
    await P.loadPortfolioState();
    await P.addJournalEntry({
      id: "j-1",
      date: "4 Dec 2026",
      symbol: "TCS",
      title: "Earnings thesis",
      thesis: "Cloud growth intact",
      emotion: "Confident",
      tags: ["IT"],
    });
    const rows = await P.getJournalEntries();
    expect(rows).toHaveLength(1);
    expect(rows[0].title).toBe("Earnings thesis");
    expect(rows[0].emotion).toBe("Confident");
    expect(rows[0].tags).toEqual(["IT"]);
  });

  it("watchlist add/remove and notes CRUD persist", async () => {
    await P.loadPortfolioState();
    await P.addWatch("TCS");
    await P.addWatch("INFY");
    const symbols = async () => (await P.getWatchlist()).map((w) => w.symbol).sort();
    expect(await symbols()).toEqual(["INFY", "TCS"]);
    await P.removeWatch("TCS");
    expect(await symbols()).toEqual(["INFY"]);

    const noteId = await P.addNote({ body: "Check Q3 margins" });
    await P.updateNote(noteId, { body: "Check Q3 margins — updated" });
    const notes = await P.getNotes();
    expect(notes).toHaveLength(1);
    expect(notes[0].body).toContain("updated");
    await P.deleteNote(noteId);
    expect(await P.getNotes()).toHaveLength(0);
  });

  it("challenges seed once and update", async () => {
    await P.loadPortfolioState();
    const seeded = await P.getChallenges();
    expect(seeded.length).toBeGreaterThan(0);
    const target = seeded[0];
    await P.updateChallenge(target.id, { progressPct: 60, status: "active" });
    const after = (await P.getChallenges()).find((c) => c.id === target.id);
    expect(after?.progressPct).toBe(60);
    // Idempotent re-seed does not reset progress.
    await P.seedChallenges();
    const after2 = (await P.getChallenges()).find((c) => c.id === target.id);
    expect(after2?.progressPct).toBe(60);
  });

  it("settings persist by key", async () => {
    await P.loadPortfolioState();
    expect(await P.getSetting("notifications")).toBeUndefined();
    await P.setSetting("notifications", true);
    expect(await P.getSetting<boolean>("notifications")).toBe(true);
    await P.setSetting("notifications", false);
    expect(await P.getSetting<boolean>("notifications")).toBe(false);
  });

  it("reset restores the sample portfolio and reconciles", async () => {
    await P.loadPortfolioState();
    await P.commitMutation({
      next: { cash: 40000, holdings: [] },
      txn: { id: "tx-wipe", date: "4 Dec 2026", type: "sell", symbol: "ALL", description: "x", amount: 1000 },
    });
    const snap = await P.resetPortfolioToSeed();
    expect(snap.cash).toBe(sampleSeed.cash);
    expect((await P.reconcileDb()).ok).toBe(true);
    expect((await getDb().transactions.toArray()).some((t) => t.id === "tx-wipe")).toBe(false);
  });
});
