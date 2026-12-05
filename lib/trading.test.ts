/**
 * Unit tests for the virtual-trading engine (M6).
 * Covers: cash availability, order validation, positive quantities, holdings
 * updates, weighted average price, realised/unrealised P&L, ledger replay
 * identities, and allocation math.
 */
import { describe, expect, it } from "vitest";
import {
  allocationFrom,
  applyBuy,
  applySell,
  avgPriceAfterBuy,
  investedValue,
  marketValue,
  overallReturn,
  portfolioTotal,
  replayLedger,
  todayChange,
  unrealisedPnl,
  validateOrder,
  type PortfolioState,
} from "@/lib/trading";
import {
  performanceStats,
  portfolioHistory,
  portfolioHoldings,
  sampleSeed,
  transactions,
} from "@/lib/sample-data";

const rich = (): PortfolioState => ({ cash: 100000, holdings: [] });

const holding = (over: Partial<PortfolioState["holdings"][number]> = {}) => ({
  symbol: "RELIANCE",
  name: "Reliance Industries",
  qty: 10,
  avgBuyPrice: 1000,
  currentPrice: 1100,
  dayChangePct: 2,
  ...over,
});

/* ------------------------------------------------------------------ */
/* Validation                                                          */
/* ------------------------------------------------------------------ */

describe("validateOrder", () => {
  const state = rich();

  it("rejects non-positive and fractional quantities", () => {
    for (const qty of [0, -3, 1.5, Number.NaN]) {
      expect(validateOrder(state, { symbol: "X", qty, price: 100 }, "buy")).toMatch(
        /positive whole number/,
      );
    }
  });

  it("rejects non-positive or invalid prices (buy and sell)", () => {
    for (const price of [0, -1, Number.NaN]) {
      expect(validateOrder(state, { symbol: "X", qty: 1, price }, "buy")).toMatch(
        /positive number/,
      );
      expect(validateOrder(state, { symbol: "X", qty: 1, price }, "sell")).toMatch(
        /positive number/,
      );
    }
  });

  it("rejects buys that exceed available cash", () => {
    const result = applyBuy(state, { symbol: "X", name: "X", qty: 2, price: 60000 });
    expect(result.ok).toBe(false);
    expect(result.message).toMatch(/Insufficient cash/);
  });

  it("rejects selling more than held", () => {
    const s: PortfolioState = { cash: 0, holdings: [holding({ qty: 4 })] };
    const result = applySell(s, { symbol: "RELIANCE", name: "R", qty: 5, price: 1000 });
    expect(result.ok).toBe(false);
    expect(result.message).toMatch(/enough/i);
  });
});

/* ------------------------------------------------------------------ */
/* Buy                                                                 */
/* ------------------------------------------------------------------ */

describe("applyBuy", () => {
  it("debits cash by qty × price and creates the position", () => {
    const result = applyBuy(rich(), {
      symbol: "SBIN",
      name: "State Bank of India",
      qty: 5,
      price: 800,
      dayChangePct: 1.2,
    });
    expect(result.ok).toBe(true);
    expect(result.next!.cash).toBe(96000);
    expect(result.next!.holdings).toHaveLength(1);
    expect(result.next!.holdings[0]).toMatchObject({
      symbol: "SBIN",
      qty: 5,
      avgBuyPrice: 800,
      currentPrice: 800,
      dayChangePct: 1.2,
    });
  });

  it("computes the weighted average price on subsequent buys", () => {
    const s: PortfolioState = { cash: 100000, holdings: [holding()] };
    const result = applyBuy(s, { symbol: "RELIANCE", name: "R", qty: 10, price: 1300 });
    expect(result.ok).toBe(true);
    // (10×1000 + 10×1300) / 20 = 1150
    expect(result.next!.holdings[0].avgBuyPrice).toBe(1150);
    expect(result.next!.holdings[0].qty).toBe(20);
    expect(result.next!.cash).toBe(87000);
    // existing day change is preserved for the position
    expect(result.next!.holdings[0].dayChangePct).toBe(2);
  });

  it("rounds average price to 2 decimals", () => {
    const s: PortfolioState = {
      cash: 100000,
      holdings: [holding({ qty: 3, avgBuyPrice: 1000.11 })],
    };
    const avg = avgPriceAfterBuy(s.holdings[0], 1, 1000.1);
    expect(avg).toBe(1000.11); // (3000.33 + 1000.1) / 4 = 1000.1075 → 1000.11
  });
});

/* ------------------------------------------------------------------ */
/* Sell                                                                */
/* ------------------------------------------------------------------ */

describe("applySell", () => {
  it("credits proceeds, reduces the position and realises P&L (winner)", () => {
    const s: PortfolioState = { cash: 0, holdings: [holding()] };
    const result = applySell(s, { symbol: "RELIANCE", name: "R", qty: 5, price: 1200 });
    expect(result.ok).toBe(true);
    // 5 × 1200 = 6000 credited; realised = 6000 − 5×1000 = +1000
    expect(result.next!.cash).toBe(6000);
    expect(result.next!.holdings[0].qty).toBe(5);
    expect(result.realised).toBe(1000);
    expect(result.message).toContain("realised");
    expect(result.message).toContain("+");
  });

  it("realises a loss correctly (seller below average cost)", () => {
    const s: PortfolioState = { cash: 0, holdings: [holding()] };
    const result = applySell(s, { symbol: "RELIANCE", name: "R", qty: 5, price: 900 });
    expect(result.ok).toBe(true);
    expect(result.realised).toBe(-500); // 4500 − 5000
    expect(result.next!.cash).toBe(4500);
  });

  it("removes the position entirely when fully sold", () => {
    const s: PortfolioState = { cash: 0, holdings: [holding({ qty: 5 })] };
    const result = applySell(s, { symbol: "RELIANCE", name: "R", qty: 5, price: 1000 });
    expect(result.ok).toBe(true);
    expect(result.next!.holdings).toHaveLength(0);
  });

  it("rejects a zero/negative price (M5 regression: sell price check)", () => {
    const s: PortfolioState = { cash: 0, holdings: [holding()] };
    expect(applySell(s, { symbol: "RELIANCE", name: "R", qty: 1, price: 0 }).ok).toBe(false);
    expect(applySell(s, { symbol: "RELIANCE", name: "R", qty: 1, price: -5 }).ok).toBe(false);
  });
});

/* ------------------------------------------------------------------ */
/* Valuation                                                           */
/* ------------------------------------------------------------------ */

describe("valuation", () => {
  const holdings = [
    holding({ symbol: "A", qty: 10, avgBuyPrice: 100, currentPrice: 110, dayChangePct: 10 }),
    holding({ symbol: "B", qty: 2, avgBuyPrice: 500, currentPrice: 450, dayChangePct: -5 }),
  ];

  it("computes market value, cost basis and portfolio total", () => {
    expect(marketValue(holdings)).toBe(10 * 110 + 2 * 450); // 1100 + 900 = 2000
    expect(investedValue(holdings)).toBe(10 * 100 + 2 * 500); // 1000 + 1000 = 2000
    expect(portfolioTotal(holdings, 500)).toBe(2500);
  });

  it("computes unrealised P&L with sign and percent", () => {
    const u = unrealisedPnl(holdings);
    expect(u.amount).toBe(0); // 2000 − 2000
    expect(u.pct).toBe(0);
    const win = unrealisedPnl([holding({ qty: 10, avgBuyPrice: 100, currentPrice: 110 })]);
    expect(win.amount).toBe(100);
    expect(win.pct).toBe(10);
  });

  it("reconstructs today's change from per-symbol day changes", () => {
    const t = todayChange(holdings);
    // A: 10×(110 − 110/1.10) = +100 · B: 2×(450 − 450/0.95) ≈ −47.37
    // prevTotal = 1000 + 947.37 = 1947.37 → pct = 52.63 / 1947.37 ≈ 2.70%
    expect(t.amount).toBeCloseTo(52.63, 1);
    expect(t.pct).toBeCloseTo(2.7, 1);
  });

  it("derives sector allocation including cash (sums to ~100%)", () => {
    const slices = allocationFrom(holdings, 1000, (symbol) =>
      symbol === "A" ? "Banking" : "IT",
    );
    const sum = slices.reduce((s, x) => s + x.value, 0);
    expect(sum).toBeCloseTo(100, 1);
    expect(slices.find((x) => x.name === "Cash")).toBeDefined();
    // cash 1000 of total 3000 → 33.33%
    expect(slices.find((x) => x.name === "Cash")!.value).toBeCloseTo(33.33, 1);
  });

  it("computes overall return vs the initial deposit", () => {
    expect(overallReturn(103404.25, 100000)).toEqual({ amount: 3404.25, pct: 3.4 });
    expect(overallReturn(100000, 100000)).toEqual({ amount: 0, pct: 0 });
    expect(overallReturn(95000, 100000)).toEqual({ amount: -5000, pct: -5 });
    expect(overallReturn(120000, 0)).toEqual({ amount: 120000, pct: 0 });
  });
});

/* ------------------------------------------------------------------ */
/* Ledger replay + seed regression (guards the M2 consistency fix)      */
/* ------------------------------------------------------------------ */

describe("replayLedger", () => {
  it("throws when a buy precedes any funds (invalid ledger)", () => {
    expect(() =>
      replayLedger([
        {
          id: "x1",
          date: "1 Jan 2026",
          type: "buy",
          symbol: "X",
          description: "early buy",
          qty: 1,
          price: 10,
          amount: -10,
        },
      ]),
    ).toThrow(/invalid/);
  });

  it("marks positions to the supplied market snapshot", () => {
    // newest-first (as displayed) — replay processes oldest first
    const state = replayLedger(
      [
        {
          id: "b",
          date: "2 Jan 2026",
          type: "buy",
          symbol: "X",
          description: "buy",
          qty: 2,
          price: 100,
          amount: -200,
        },
        {
          id: "d",
          date: "1 Jan 2026",
          type: "deposit",
          symbol: "—",
          description: "deposit",
          amount: 10000,
        },
      ],
      () => ({ name: "X Corp", price: 150, dayChangePct: 5 }),
    );
    expect(state.cash).toBe(9800);
    expect(state.holdings[0]).toMatchObject({
      name: "X Corp",
      qty: 2,
      avgBuyPrice: 100,
      currentPrice: 150,
      dayChangePct: 5,
    });
    expect(state.trades).toBe(1);
  });
});

describe("sample seed identities (M2 regression — one consistent state)", () => {
  it("ledger arithmetic: every flow sums to the cash balance", () => {
    const net = transactions.reduce((sum, tx) => sum + tx.amount, 0);
    expect(net).toBe(sampleSeed.cash);
  });

  it("cash + holdings reconcile to the reported totals", () => {
    expect(sampleSeed.cash).toBe(43589);
    expect(investedValue(portfolioHoldings)).toBe(58450.25);
    expect(marketValue(portfolioHoldings)).toBe(59815.25);
    expect(portfolioTotal(portfolioHoldings, sampleSeed.cash)).toBe(103404.25);
    expect(performanceStats.totalValue).toBe(103404.25);
    expect(performanceStats.virtualBalance).toBe(43589);
  });

  it("P&L figures derive from the same state", () => {
    const u = unrealisedPnl(portfolioHoldings);
    expect(performanceStats.unrealisedPnl).toBe(u.amount); // +1365
    expect(performanceStats.unrealisedPnlPct).toBe(u.pct); // 2.34
    expect(performanceStats.realisedPnl).toBe(649.25); // +539.50 +177.75 −68.00
    expect(performanceStats.totalTrades).toBe(9); // 6 buys + 3 sells
    expect(performanceStats.winRate).toBe(67); // 2 of 3 sells won
    // overall return vs ₹1,00,000 deposit: (103404.25 − 100000) / 100000
    expect(performanceStats.overallReturnPct).toBe(3.4);
  });

  it("seed holdings are all positive quantities at positive prices", () => {
    for (const h of portfolioHoldings) {
      expect(h.qty).toBeGreaterThan(0);
      expect(h.avgBuyPrice).toBeGreaterThan(0);
      expect(h.currentPrice).toBeGreaterThan(0);
    }
  });

  it("history series terminates at the seed total", () => {
    expect(portfolioHistory.at(-1)).toBe(performanceStats.totalValue);
  });
});
