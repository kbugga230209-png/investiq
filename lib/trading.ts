/**
 * Pure virtual-trading engine — the single source of truth for all portfolio math.
 *
 * Framework-free so it can be unit-tested directly (M6) and reused by both:
 *  - `lib/sample-data.ts`  → replays the demo ledger to derive the seed state, and
 *  - `portfolio-provider`  → applies live client-side orders on top of that seed.
 *
 * Everything here operates on SIMULATED data (sample snapshot prices). Nothing in
 * this module contacts a market feed or a payment system.
 */
import type { PortfolioHolding, Transaction } from "@/lib/sample-data";
import { formatINR, formatSignedINR } from "@/lib/format";

export interface PortfolioState {
  cash: number;
  holdings: PortfolioHolding[];
}

export interface TradeResult {
  ok: boolean;
  message: string;
  /** Next portfolio state when ok — swapped in atomically by the provider. */
  next?: PortfolioState;
  /** Realised P&L of a sell (0 for buys). */
  realised?: number;
}

export interface ReplayResult extends PortfolioState {
  realisedPnl: number;
  trades: number; // buy + sell count
  sells: number; // sell count (for win rate)
  wins: number; // sells closed above average cost
}

export interface AllocationSlice {
  name: string;
  value: number; // percent of total
  color: string;
}

const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/* -------------------------------------------------------------------------- */
/* Valuation                                                                   */
/* -------------------------------------------------------------------------- */

/** Σ qty × currentPrice — market value of holdings. */
export function marketValue(holdings: PortfolioHolding[]): number {
  return r2(holdings.reduce((sum, h) => sum + h.qty * h.currentPrice, 0));
}

/** Σ qty × avgBuyPrice — invested capital (cost basis). */
export function investedValue(holdings: PortfolioHolding[]): number {
  return r2(holdings.reduce((sum, h) => sum + h.qty * h.avgBuyPrice, 0));
}

/** cash + market value of holdings. */
export function portfolioTotal(holdings: PortfolioHolding[], cash: number): number {
  return r2(cash + marketValue(holdings));
}

/** Unrealised P&L: {amount in ₹, pct of cost basis}. */
export function unrealisedPnl(holdings: PortfolioHolding[]): { amount: number; pct: number } {
  const invested = investedValue(holdings);
  const amount = r2(marketValue(holdings) - invested);
  const pct = invested > 0 ? r2((amount / invested) * 100) : 0;
  return { amount, pct };
}

/**
 * Today's change, reconstructed per holding from `dayChangePct`
 * (current price vs. previous close = price / (1 + pct/100)).
 * Returns {amount in ₹, pct of yesterday's total value}.
 */
export function todayChange(holdings: PortfolioHolding[]): { amount: number; pct: number } {
  const prevTotal = r2(
    holdings.reduce(
      (sum, h) => sum + h.qty * (h.currentPrice / (1 + h.dayChangePct / 100)),
      0,
    ),
  );
  const amount = r2(marketValue(holdings) - prevTotal);
  const pct = prevTotal > 0 ? r2((amount / prevTotal) * 100) : 0;
  return { amount, pct };
}

/**
 * Overall return since the account's initial virtual deposit
 * (₹1,00,000 in the sample seed): (total value − deposit) / deposit.
 * Includes realised gains, unrealised drift, dividends and rewards —
 * i.e. everything the portfolio is worth relative to money "put in".
 */
export function overallReturn(
  totalValue: number,
  initialDeposit: number,
): { amount: number; pct: number } {
  const amount = r2(totalValue - initialDeposit);
  const pct = initialDeposit > 0 ? r2((amount / initialDeposit) * 100) : 0;
  return { amount, pct };
}

/* -------------------------------------------------------------------------- */
/* Allocation (by sector + cash)                                               */
/* -------------------------------------------------------------------------- */

const SECTOR_COLORS: Record<string, string> = {
  Banking: "var(--chart-1)",
  Energy: "var(--chart-2)",
  IT: "var(--chart-3)",
  FMCG: "var(--chart-4)",
  Automobile: "var(--chart-5)",
};
const FALLBACK_COLORS = [
  "var(--chart-1)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
  "var(--chart-2)",
];
export const CASH_COLOR = "#2a3531";

/** Sector share of total portfolio value (cash counted as its own slice). */
export function allocationFrom(
  holdings: PortfolioHolding[],
  cash: number,
  sectorOf: (symbol: string) => string | undefined,
): AllocationSlice[] {
  const total = portfolioTotal(holdings, cash);
  const bySector = new Map<string, number>();
  for (const h of holdings) {
    const sector = sectorOf(h.symbol) ?? "Other";
    bySector.set(sector, r2((bySector.get(sector) ?? 0) + h.qty * h.currentPrice));
  }
  if (cash > 0) bySector.set("Cash", r2(cash));

  let fallback = 0;
  const slices = [...bySector.entries()].map(([name, value]): AllocationSlice => {
    const color =
      name === "Cash"
        ? CASH_COLOR
        : (SECTOR_COLORS[name] ?? FALLBACK_COLORS[fallback++ % FALLBACK_COLORS.length]);
    return { name, value: total > 0 ? r2((value / total) * 100) : 0, color };
  });
  return slices.sort((a, b) => b.value - a.value);
}

/* -------------------------------------------------------------------------- */
/* Order validation + application                                              */
/* -------------------------------------------------------------------------- */

export interface Order {
  symbol: string;
  name: string;
  qty: number;
  price: number;
  /** Today's market change for the symbol (sample snapshot), applied to new positions. */
  dayChangePct?: number;
}

/** Shared validation: positive integer qty, positive finite price, sufficient cash/holdings. */
export function validateOrder(
  state: PortfolioState,
  order: { symbol: string; qty: number; price: number },
  side: "buy" | "sell",
): string | null {
  const { qty, price } = order;
  if (!Number.isInteger(qty) || qty <= 0) {
    return "Quantity must be a positive whole number.";
  }
  if (!Number.isFinite(price) || price <= 0) {
    return "Price must be a positive number.";
  }
  if (side === "buy") {
    const cost = r2(qty * price);
    if (state.cash < cost) {
      return `Insufficient cash: need ${formatINR(cost)}, have ${formatINR(state.cash)}`;
    }
  } else {
    const held = state.holdings.find((h) => h.symbol === order.symbol);
    if (!held || held.qty < qty) {
      return `You don't hold enough ${order.symbol} to sell.`;
    }
  }
  return null;
}

/** Weighted-average buy price after adding `qty` shares at `price` (2 dp). */
export function avgPriceAfterBuy(existing: PortfolioHolding, qty: number, price: number): number {
  const totalQty = existing.qty + qty;
  return Number(((existing.qty * existing.avgBuyPrice + qty * price) / totalQty).toFixed(2));
}

/** Apply a buy: validates, debits cash, updates/creates the position. */
export function applyBuy(state: PortfolioState, order: Order): TradeResult {
  const error = validateOrder(state, order, "buy");
  if (error) return { ok: false, message: error };

  const { symbol, name, qty, price } = order;
  const cost = r2(qty * price);
  const existing = state.holdings.find((h) => h.symbol === symbol);
  const holdings = existing
    ? state.holdings.map((h) =>
        h.symbol === symbol
          ? {
              ...h,
              qty: h.qty + qty,
              avgBuyPrice: avgPriceAfterBuy(h, qty, price),
              currentPrice: price,
            }
          : h,
      )
    : [
        ...state.holdings,
        {
          symbol,
          name,
          qty,
          avgBuyPrice: price,
          currentPrice: price,
          dayChangePct: order.dayChangePct ?? 0,
        },
      ];

  return {
    ok: true,
    message: `Bought ${qty} ${symbol} at ${formatINR(price)}`,
    next: { cash: r2(state.cash - cost), holdings },
    realised: 0,
  };
}

/** Apply a sell: validates, credits cash, realises P&L against average cost. */
export function applySell(state: PortfolioState, order: Order): TradeResult {
  const error = validateOrder(state, order, "sell");
  if (error) return { ok: false, message: error };

  const { symbol, qty, price } = order;
  const held = state.holdings.find((h) => h.symbol === symbol)!;
  const proceeds = r2(qty * price);
  const realised = r2(proceeds - qty * held.avgBuyPrice);
  const holdings =
    held.qty === qty
      ? state.holdings.filter((h) => h.symbol !== symbol)
      : state.holdings.map((h) =>
          h.symbol === symbol
            ? { ...h, qty: h.qty - qty, currentPrice: price }
            : h,
        );

  return {
    ok: true,
    message: `Sold ${qty} ${symbol} at ${formatINR(price)} · realised ${formatSignedINR(realised)}`,
    next: { cash: r2(state.cash + proceeds), holdings },
    realised,
  };
}

/* -------------------------------------------------------------------------- */
/* Reconciliation — wallet/holdings must equal a fresh replay of the ledger    */
/* -------------------------------------------------------------------------- */

export interface ReconcileIssue {
  field: string;
  expected: number | string;
  actual: number | string;
}

/**
 * Verifies stored state against a clean replay of its own append-only
 * ledger: cash, quantities and average prices must match exactly.
 * `currentPrice`/`dayChangePct` are market marks and are not reconciled.
 */
export function reconcileState(state: PortfolioState & { transactions: Transaction[] }): ReconcileIssue[] {
  const issues: ReconcileIssue[] = [];
  let replay: ReplayResult;
  try {
    replay = replayLedger(state.transactions);
  } catch (err) {
    return [
      {
        field: "transactions",
        expected: "replayable ledger",
        actual: err instanceof Error ? err.message : "replay failed",
      },
    ];
  }

  if (r2(replay.cash) !== r2(state.cash)) {
    issues.push({ field: "cash", expected: replay.cash, actual: state.cash });
  }

  const bySymbol = new Map(state.holdings.map((h) => [h.symbol, h]));
  for (const h of replay.holdings) {
    const stored = bySymbol.get(h.symbol);
    if (!stored) {
      issues.push({ field: `holdings.${h.symbol}`, expected: h.qty, actual: 0 });
      continue;
    }
    if (stored.qty !== h.qty) {
      issues.push({ field: `holdings.${h.symbol}.qty`, expected: h.qty, actual: stored.qty });
    }
    if (r2(stored.avgBuyPrice) !== r2(h.avgBuyPrice)) {
      issues.push({
        field: `holdings.${h.symbol}.avgBuyPrice`,
        expected: h.avgBuyPrice,
        actual: stored.avgBuyPrice,
      });
    }
  }
  for (const stored of state.holdings) {
    if (!replay.holdings.some((h) => h.symbol === stored.symbol)) {
      issues.push({ field: `holdings.${stored.symbol}`, expected: 0, actual: stored.qty });
    }
  }
  return issues;
}

/* -------------------------------------------------------------------------- */
/* Ledger replay (seed construction + invariant testing)                       */
/* -------------------------------------------------------------------------- */

export interface MarketMark {
  name?: string;
  price: number;
  dayChangePct: number;
}

/**
 * Replays a transaction ledger (stored newest-first, as displayed) into a
 * portfolio state, oldest entry first:
 *   deposit/reward/dividend → credit cash · buy/sell → applyBuy/applySell.
 * Finally marks positions to the supplied market snapshot (sample prices).
 *
 * Throws if the ledger itself is invalid (e.g. a buy before the deposit) —
 * used as a construction-time guarantee for the sample seed and as a test oracle.
 */
export function replayLedger(
  transactions: Transaction[],
  markToMarket?: (symbol: string) => MarketMark | undefined,
): ReplayResult {
  let state: PortfolioState = { cash: 0, holdings: [] };
  let realisedPnl = 0;
  let trades = 0;
  let sells = 0;
  let wins = 0;

  for (const tx of [...transactions].reverse()) {
    if (tx.type === "deposit" || tx.type === "reward" || tx.type === "dividend") {
      if (!Number.isFinite(tx.amount) || tx.amount <= 0) {
        throw new Error(`replayLedger: invalid ${tx.type} amount in ${tx.id}`);
      }
      state = { ...state, cash: r2(state.cash + tx.amount) };
      continue;
    }
    if (tx.type === "buy" || tx.type === "sell") {
      if (tx.qty === undefined || tx.price === undefined) {
        throw new Error(`replayLedger: ${tx.type} ${tx.id} missing qty/price`);
      }
      const order: Order = {
        symbol: tx.symbol,
        name: tx.symbol,
        qty: tx.qty,
        price: tx.price,
      };
      const result = tx.type === "buy" ? applyBuy(state, order) : applySell(state, order);
      if (!result.ok || !result.next) {
        throw new Error(`replayLedger: ${tx.type} ${tx.id} invalid — ${result.message}`);
      }
      state = result.next;
      trades += 1;
      if (tx.type === "sell") {
        sells += 1;
        const realised = result.realised ?? 0;
        realisedPnl = r2(realisedPnl + realised);
        if (realised > 0) wins += 1;
      }
      continue;
    }
    throw new Error(`replayLedger: unknown transaction type in ${tx.id}`);
  }

  // Mark to market using the sample snapshot (positions created by buys carry
  // the trade price; this aligns them with the published sample prices).
  if (markToMarket) {
    state = {
      ...state,
      holdings: state.holdings.map((h) => {
        const mark = markToMarket(h.symbol);
        return mark
          ? {
              ...h,
              name: mark.name ?? h.name,
              currentPrice: mark.price,
              dayChangePct: mark.dayChangePct,
            }
          : h;
      }),
    };
  }

  return { ...state, realisedPnl, trades, sells, wins };
}
