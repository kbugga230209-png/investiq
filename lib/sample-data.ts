/**
 * InvestIQ sample data — SIMULATED DATA ONLY.
 *
 * Everything in this file is fabricated for demonstration and educational
 * purposes. It is NOT live market data, NOT a data feed, and must never be
 * presented as such. Every UI surface that renders this data labels it
 * clearly as simulated.
 */

export const SIMULATION_DISCLAIMER =
  "Simulated sample data — not live market data. For education only.";

/* Single source of truth for every sample timestamp in the app.
   Import these instead of writing your own dates (candles, charts, labels). */
export const SAMPLE_SNAPSHOT_ISO = "2026-12-03";
export const SAMPLE_SNAPSHOT_UTC_MS = Date.UTC(2026, 11, 3);
export const SAMPLE_SNAPSHOT_DATE = "3 Dec 2026, 3:30 PM IST";

import {
  replayLedger,
  unrealisedPnl,
  todayChange,
  investedValue,
  portfolioTotal,
  overallReturn,
  allocationFrom,
} from "./trading";

/* -------------------------------------------------------------------------- */
/* Types                                                                       */
/* -------------------------------------------------------------------------- */

export interface Stock {
  symbol: string;
  name: string;
  sector: string;
  price: number;
  changePct: number;
  marketCapCr: number;
  peRatio: number;
  high52w: number;
  low52w: number;
  /** Daily close series (last 90 sessions), simulated */
  history: number[];
}

export interface PortfolioHolding {
  symbol: string;
  name: string;
  qty: number;
  avgBuyPrice: number;
  currentPrice: number;
  dayChangePct: number;
}

export interface Transaction {
  id: string;
  date: string;
  type: "buy" | "sell" | "dividend" | "reward" | "deposit";
  symbol: string;
  description: string;
  qty?: number;
  price?: number;
  amount: number;
}

export interface LessonModule {
  id: string;
  title: string;
  description: string;
  lessons: number;
  durationMin: number;
  level: "Beginner" | "Intermediate" | "Advanced";
  progressPct: number;
  status: "locked" | "available" | "in-progress" | "completed";
  topics: string[];
  /** Module-specific takeaway shown as the reader's "Core idea" box. */
  coreIdea: string;
}

export interface QuizQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface Challenge {
  id: string;
  title: string;
  description: string;
  rewardCoins: number;
  progressPct: number;
  difficulty: "Easy" | "Medium" | "Hard";
  deadline: string;
  status: "active" | "completed" | "locked";
}

export interface JournalEntry {
  id: string;
  date: string;
  symbol: string;
  title: string;
  thesis: string;
  emotion: "Confident" | "Anxious" | "Neutral" | "Greedy" | "Fearful";
  outcome?: string;
}

/* -------------------------------------------------------------------------- */
/* Price series generator — deterministic pseudo-random walk (seeded)          */
/* -------------------------------------------------------------------------- */

function seededRandom(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

/** Generate a plausible daily-close walk ending near `endPrice`. */
export function generateHistory(
  endPrice: number,
  sessions = 90,
  seed = 42,
  volatility = 0.018,
): number[] {
  const rand = seededRandom(seed);
  const values: number[] = [];
  // Walk backwards from endPrice so the series terminates at the real value
  let price = endPrice;
  for (let i = 0; i < sessions; i++) {
    values.push(Number(price.toFixed(2)));
    const drift = (rand() - 0.48) * 2 * volatility;
    price = price / (1 + drift);
  }
  return values.reverse();
}

/* -------------------------------------------------------------------------- */
/* Market — simulated universe                                                */
/* -------------------------------------------------------------------------- */

const rawStocks: Array<
  Omit<Stock, "history"> & { seed: number; volatility?: number }
> = [
  { symbol: "RELIANCE", name: "Reliance Industries", sector: "Energy", price: 1482.35, changePct: 1.24, marketCapCr: 2001450, peRatio: 28.4, high52w: 1608.8, low52w: 1115.0, seed: 11 },
  { symbol: "TCS", name: "Tata Consultancy Services", sector: "IT", price: 4126.9, changePct: -0.68, marketCapCr: 1497300, peRatio: 31.2, high52w: 4592.25, low52w: 3621.0, seed: 22 },
  { symbol: "HDFCBANK", name: "HDFC Bank", sector: "Banking", price: 1734.5, changePct: 0.42, marketCapCr: 1324800, peRatio: 19.8, high52w: 1880.0, low52w: 1426.3, seed: 33 },
  { symbol: "INFY", name: "Infosys", sector: "IT", price: 1895.2, changePct: -1.12, marketCapCr: 785600, peRatio: 26.9, high52w: 2006.45, low52w: 1533.0, seed: 44 },
  { symbol: "ICICIBANK", name: "ICICI Bank", sector: "Banking", price: 1268.75, changePct: 0.91, marketCapCr: 894200, peRatio: 18.6, high52w: 1362.5, low52w: 1089.0, seed: 55 },
  { symbol: "SBIN", name: "State Bank of India", sector: "Banking", price: 892.4, changePct: 1.58, marketCapCr: 796500, peRatio: 11.2, high52w: 968.0, low52w: 743.6, seed: 66 },
  { symbol: "BHARTIARTL", name: "Bharti Airtel", sector: "Telecom", price: 1645.0, changePct: -0.35, marketCapCr: 985400, peRatio: 62.1, high52w: 1779.0, low52w: 1298.5, seed: 77 },
  { symbol: "ITC", name: "ITC", sector: "FMCG", price: 476.85, changePct: 0.27, marketCapCr: 595800, peRatio: 27.3, high52w: 528.5, low52w: 430.1, seed: 88 },
  { symbol: "LT", name: "Larsen & Toubro", sector: "Infrastructure", price: 3892.1, changePct: 2.04, marketCapCr: 534900, peRatio: 34.7, high52w: 4120.0, low52w: 3185.0, seed: 99 },
  { symbol: "MARUTI", name: "Maruti Suzuki", sector: "Automobile", price: 12480.5, changePct: -0.82, marketCapCr: 392100, peRatio: 29.1, high52w: 13680.0, low52w: 10725.0, seed: 111 },
  { symbol: "SUNPHARMA", name: "Sun Pharmaceutical", sector: "Pharma", price: 1826.3, changePct: 0.64, marketCapCr: 438200, peRatio: 36.8, high52w: 1960.0, low52w: 1458.0, seed: 122 },
  { symbol: "TATAMOTORS", name: "Tata Motors", sector: "Automobile", price: 782.55, changePct: -1.46, marketCapCr: 287600, peRatio: 9.4, high52w: 1179.0, low52w: 718.0, seed: 133 },
];

export const stocks: Stock[] = rawStocks.map((s) => ({
  symbol: s.symbol,
  name: s.name,
  sector: s.sector,
  price: s.price,
  changePct: s.changePct,
  marketCapCr: s.marketCapCr,
  peRatio: s.peRatio,
  high52w: s.high52w,
  low52w: s.low52w,
  history: generateHistory(s.price, 90, s.seed, s.volatility ?? 0.018),
}));

export function getStock(symbol: string): Stock | undefined {
  return stocks.find((s) => s.symbol === symbol);
}

/* -------------------------------------------------------------------------- */
/* Virtual portfolio (currency: IQ Coins — virtual, not real money)            */
/* -------------------------------------------------------------------------- */

export const INITIAL_VIRTUAL_BALANCE = 100000; // ₹1,00,000 virtual deposit — the demo account's starting balance

/**
 * Sample transaction ledger (newest first). This is the CANONICAL demo state:
 * every cash balance, holding, P&L figure and chart below is produced by
 * replaying this ledger through `lib/trading.ts` and marking positions to the
 * sample market snapshot — one consistent state, no hand-maintained totals.
 *
 * Chronological order (oldest first): deposit ₹1,00,000 → six buys → quiz
 * reward + dividend → three sells (2 winners, 1 loser) → challenge reward.
 */
export const transactions: Transaction[] = [
  { id: "t-13", date: "2 Dec 2026", type: "reward", symbol: "—", description: "Challenge completed: First 5 trades", amount: 500 },
  { id: "t-12", date: "1 Dec 2026", type: "sell", symbol: "TATAMOTORS", description: "Sold 5 shares", qty: 5, price: 801.4, amount: 4007 },
  { id: "t-11", date: "30 Nov 2026", type: "sell", symbol: "SBIN", description: "Sold 3 shares", qty: 3, price: 905.0, amount: 2715 },
  { id: "t-10", date: "28 Nov 2026", type: "sell", symbol: "RELIANCE", description: "Sold 5 shares", qty: 5, price: 1510.0, amount: 7550 },
  { id: "t-09", date: "27 Nov 2026", type: "dividend", symbol: "ITC", description: "Simulated dividend credit", amount: 640 },
  { id: "t-08", date: "26 Nov 2026", type: "reward", symbol: "—", description: "Completed quiz: Risk & Diversification", amount: 250 },
  { id: "t-07", date: "24 Nov 2026", type: "buy", symbol: "SBIN", description: "Bought 8 shares", qty: 8, price: 845.75, amount: -6766 },
  { id: "t-06", date: "21 Nov 2026", type: "buy", symbol: "ITC", description: "Bought 5 shares", qty: 5, price: 491.6, amount: -2458 },
  { id: "t-05", date: "19 Nov 2026", type: "buy", symbol: "TATAMOTORS", description: "Bought 10 shares", qty: 10, price: 815.0, amount: -8150 },
  { id: "t-04", date: "17 Nov 2026", type: "buy", symbol: "INFY", description: "Bought 5 shares", qty: 5, price: 1955.4, amount: -9777 },
  { id: "t-03", date: "13 Nov 2026", type: "buy", symbol: "HDFCBANK", description: "Bought 10 shares", qty: 10, price: 1688.0, amount: -16880 },
  { id: "t-02", date: "11 Nov 2026", type: "buy", symbol: "RELIANCE", description: "Bought 20 shares", qty: 20, price: 1402.1, amount: -28042 },
  { id: "t-01", date: "8 Nov 2026", type: "deposit", symbol: "—", description: "Initial virtual balance credited", amount: 100000 },
];

/** Replayed seed state — cash, holdings and P&L derived from the ledger above. */
export const sampleSeed = replayLedger(transactions, (symbol) => {
  const s = getStock(symbol);
  return s ? { name: s.name, price: s.price, dayChangePct: s.changePct } : undefined;
});

export const portfolioHoldings: PortfolioHolding[] = sampleSeed.holdings;

/* -------------------------------------------------------------------------- */
/* Performance summary (simulated — derived from the replayed seed state)      */
/* -------------------------------------------------------------------------- */

const unreal = unrealisedPnl(sampleSeed.holdings);
const today = todayChange(sampleSeed.holdings);

export const performanceStats = {
  totalValue: portfolioTotal(sampleSeed.holdings, sampleSeed.cash),
  totalInvested: investedValue(sampleSeed.holdings),
  /** Return of total value vs the ₹1,00,000 initial virtual deposit. */
  overallReturnPct: overallReturn(
    portfolioTotal(sampleSeed.holdings, sampleSeed.cash),
    INITIAL_VIRTUAL_BALANCE,
  ).pct,
  unrealisedPnl: unreal.amount,
  unrealisedPnlPct: unreal.pct,
  realisedPnl: sampleSeed.realisedPnl,
  todayChange: today.amount,
  todayChangePct: today.pct,
  /** Derived from the ledger's sells (winning sells / total sells). */
  winRate: sampleSeed.sells > 0 ? Math.round((sampleSeed.wins / sampleSeed.sells) * 100) : 0,
  totalTrades: sampleSeed.trades,
  /** Demo-cohort game stat — not derivable from the ledger. */
  rankPercentile: 72,
  virtualBalance: sampleSeed.cash,
  /** Demo game currency — unrelated to the ₹ virtual portfolio. */
  coins: 3250,
};

/** 30-day portfolio value series ending at the seed state's total valuation. */
export const portfolioHistory = generateHistory(performanceStats.totalValue, 30, 7, 0.012);

/** Sector allocation (cash included) derived from the same seed state. */
export const allocation = allocationFrom(sampleSeed.holdings, sampleSeed.cash, (symbol) =>
  getStock(symbol)?.sector,
);

/* -------------------------------------------------------------------------- */
/* Academy                                                                     */
/* -------------------------------------------------------------------------- */

export const modules: LessonModule[] = [
  {
    id: "m1",
    title: "Investing Foundations",
    description: "What investing is, why it matters, and how compounding builds wealth over time.",
    lessons: 6,
    durationMin: 35,
    level: "Beginner",
    progressPct: 100,
    status: "completed",
    topics: ["What is an asset?", "Risk vs return", "Compounding", "Inflation beating"],
    coreIdea: "Investing is about trading money today for more money tomorrow — but the path is never a straight line. Your job as a beginner is not to predict perfectly; it is to build processes that keep you calm and consistent when prices move against you.",
  },
  {
    id: "m2",
    title: "Stocks, Bonds & Funds",
    description: "Understand the building blocks — shares, debt, mutual funds and ETFs.",
    lessons: 8,
    durationMin: 48,
    level: "Beginner",
    progressPct: 62,
    status: "in-progress",
    topics: ["Equity shares", "Bonds & yield", "Mutual funds", "ETFs", "Expense ratios"],
    coreIdea: "Every asset class trades off the same three levers: return, risk and liquidity. Bonds pay you to wait; stocks pay you to own; funds do both across many names so no single failure can sink you.",
  },
  {
    id: "m3",
    title: "Reading the Markets",
    description: "Indices, market cycles, and how news and sentiment move prices.",
    lessons: 7,
    durationMin: 42,
    level: "Intermediate",
    progressPct: 0,
    status: "available",
    topics: ["Sensex & Nifty", "Bull & bear markets", "Market cycles", "Sentiment"],
    coreIdea: "Prices move on a mixture of numbers and narratively driven sentiment. Your edge as a learner is not faster news — it is reading what is already priced in and refusing to react to every headline.",
  },
  {
    id: "m4",
    title: "Fundamental Analysis",
    description: "Read financial statements and value a business before you buy.",
    lessons: 9,
    durationMin: 58,
    level: "Intermediate",
    progressPct: 0,
    status: "locked",
    topics: ["P&L basics", "Balance sheet", "P/E & P/B", "Moats"],
    coreIdea: "A price is what you pay; value is what you get. Reading a P&L, a balance sheet and a few ratios lets you ask a simple question before buying: would I own this whole business at this price?",
  },
  {
    id: "m5",
    title: "Risk Management",
    description: "Position sizing, diversification, and protecting your capital.",
    lessons: 6,
    durationMin: 38,
    level: "Intermediate",
    progressPct: 0,
    status: "locked",
    topics: ["Diversification", "Position sizing", "Stop losses", "Drawdowns"],
    coreIdea: "Risk is not the opposite of return — it is the price of return. Position sizing, stop losses and diversification do not remove loss; they make sure no single loss can end your journey.",
  },
  {
    id: "m6",
    title: "Building a Portfolio",
    description: "Asset allocation strategies and building a long-term investing plan.",
    lessons: 7,
    durationMin: 45,
    level: "Advanced",
    progressPct: 0,
    status: "locked",
    topics: ["Asset allocation", "Rebalancing", "Core & satellite", "Goals"],
    coreIdea: "A portfolio is a plan in numbers: core holdings for the long climb, satellites for conviction, cash for optionality — rebalanced on a schedule instead of on emotion.",
  },
];

export const sampleQuiz: QuizQuestion[] = [
  {
    id: "q1",
    question: "What does 'diversification' mean in investing?",
    options: [
      "Putting all your money into the best-performing stock",
      "Spreading investments across different assets to reduce risk",
      "Buying only government bonds",
      "Trading frequently to lock in profits",
    ],
    correctIndex: 1,
    explanation:
      "Diversification spreads risk. When one asset falls, others may hold steady or rise — smoothing your overall returns.",
  },
  {
    id: "q2",
    question: "A company's P/E ratio is 30. What does this generally suggest?",
    options: [
      "The company has no debt",
      "Investors are paying ₹30 for every ₹1 of earnings",
      "The stock pays a 30% dividend",
      "The company's sales grew 30% last year",
    ],
    correctIndex: 1,
    explanation:
      "P/E = Price ÷ Earnings per share. A P/E of 30 means investors pay ₹30 per ₹1 of annual earnings — often reflecting growth expectations.",
  },
  {
    id: "q3",
    question: "Why is 'compounding' often called the eighth wonder of investing?",
    options: [
      "It guarantees a 8% annual return",
      "It only works with mutual funds",
      "Earned returns themselves start generating further returns over time",
      "It removes the need to pay taxes",
    ],
    correctIndex: 2,
    explanation:
      "Compounding means your gains earn gains. Over long periods this exponential effect dominates total returns.",
  },
  {
    id: "q4",
    question: "Which action best protects against concentrating risk in one stock?",
    options: [
      "Adding more of the same stock on every dip",
      "Holding stocks from different sectors and asset classes",
      "Checking the price every hour",
      "Investing your entire surplus in one trade",
    ],
    correctIndex: 1,
    explanation:
      "Holding different sectors and asset classes means a shock in one area won't sink your entire portfolio.",
  },
  {
    id: "q5",
    question: "What is a 'bull market'?",
    options: [
      "A market where prices are generally rising",
      "A market dominated by one large company",
      "A market with only bond listings",
      "A market that only opens on weekends",
    ],
    correctIndex: 0,
    explanation:
      "A bull market describes a period of generally rising prices and optimistic sentiment — named after the way a bull thrusts its horns upward.",
  },
];

/** Per-module quiz sets (5 questions each, with answer explanations). */
export const quizzes: Record<string, QuizQuestion[]> = {
  m1: sampleQuiz,
  m2: [
    {
      id: "m2q1",
      question: "What does buying a bond make you?",
      options: [
        "A part-owner of the issuing company",
        "A lender to the issuing company or government",
        "A fund manager of a mutual fund",
        "A counterparty in a currency swap",
      ],
      correctIndex: 1,
      explanation:
        "A bond is a loan. You lend money to the issuer in return for periodic interest and the return of principal at maturity — ownership (equity) comes from shares, not bonds.",
    },
    {
      id: "m2q2",
      question: "An equity share represents —",
      options: [
        "A guaranteed fixed return",
        "Ownership in a company",
        "A debt that must be repaid to you",
        "A government tax certificate",
      ],
      correctIndex: 1,
      explanation:
        "Shares are ownership units. Your returns come from price appreciation and dividends, both uncertain — which is exactly why equity carries risk.",
    },
    {
      id: "m2q3",
      question: "What does ETF stand for, and what does it do?",
      options: [
        "Exchange-Traded Fund — a basket of assets that trades like a single stock",
        "Equity Trading Fee — a charge levied on every trade",
        "Estimated Time to Fund — how long a settlement takes",
        "Exchange Terms Form — a broker's contract",
      ],
      correctIndex: 0,
      explanation:
        "An ETF holds a basket (index, sector, bonds) and trades on an exchange intraday. It combines mutual-fund diversification with stock-like tradability.",
    },
    {
      id: "m2q4",
      question: "A fund's expense ratio is —",
      options: [
        "The fee charged when you sell the fund",
        "The annual management cost, expressed as a % of your investment",
        "The tax on fund distributions",
        "The spread between bid and ask prices",
      ],
      correctIndex: 1,
      explanation:
        "The expense ratio is an annual percentage deducted from assets — a 1% fee on ₹10,000 costs about ₹100 a year and compounds against you over time.",
    },
    {
      id: "m2q5",
      question: "Debt funds primarily invest in —",
      options: [
        "Shares of lending companies",
        "Bonds and other debt securities",
        "Gold and commodities",
        "Cryptocurrencies",
      ],
      correctIndex: 1,
      explanation:
        "Debt funds hold bonds, treasury bills and other fixed-income instruments — generally lower volatility than equity, with no guaranteed return.",
    },
  ],
  m3: [
    {
      id: "m3q1",
      question: "The Nifty 50 tracks —",
      options: [
        "The 50 largest companies listed on the NSE",
        "All stocks listed on both exchanges",
        "The 50 most-traded bonds in India",
        "Government treasury bills only",
      ],
      correctIndex: 0,
      explanation:
        "The Nifty 50 is a free-float market-cap weighted index of 50 large-cap NSE stocks — a benchmark for the broader Indian equity market.",
    },
    {
      id: "m3q2",
      question: "A 'bear market' typically means —",
      options: [
        "A market dominated by commodity stocks",
        "A sustained decline of roughly 20% or more from recent highs",
        "A market that only trades in the morning session",
        "Any single red trading day",
      ],
      correctIndex: 1,
      explanation:
        "Convention defines a bear market as a fall of ~20%+ from peak, usually with pessimistic sentiment — distinguish it from ordinary pullbacks.",
    },
    {
      id: "m3q3",
      question: "A stock jumps 15% on a rumor with no change in earnings. The most likely reading is —",
      options: [
        "The company's fundamentals improved by 15%",
        "The index was rebalanced",
        "Price moved on sentiment and news flow, not fundamentals",
        "The stock's dividend was guaranteed",
      ],
      correctIndex: 2,
      explanation:
        "Prices can detach from fundamentals on sentiment. Checking whether a move is backed by earnings, guidance or news is the discipline that keeps you from chasing spikes.",
    },
    {
      id: "m3q4",
      question: "Which sequence correctly describes a market cycle?",
      options: [
        "Recovery → contraction → peak → expansion",
        "Expansion → peak → contraction → recovery",
        "Peak → recovery → expansion → contraction",
        "Contraction → recovery → peak → expansion (never repeats)",
      ],
      correctIndex: 1,
      explanation:
        "Cycles generally run expansion → peak → contraction (recession) → recovery. They repeat, though timing and depth are never predictable.",
    },
    {
      id: "m3q5",
      question: "A stock's 52-week high tells you —",
      options: [
        "The highest price at which it traded in the past year",
        "Its fair value according to analysts",
        "The price the company wants to reach",
        "The highest price it may ever reach",
      ],
      correctIndex: 0,
      explanation:
        "It is a historical fact about traded prices — useful context, not a valuation. A new high says nothing by itself about future returns.",
    },
  ],
  m4: [
    {
      id: "m4q1",
      question: "A balance sheet shows —",
      options: [
        "Revenue and profit for the last quarter",
        "Assets, liabilities and shareholder equity at a point in time",
        "Cash received and paid during a period",
        "The company's tax liability only",
      ],
      correctIndex: 1,
      explanation:
        "The balance sheet is a snapshot (assets = liabilities + equity). The P&L and cash-flow statement cover performance over a period.",
    },
    {
      id: "m4q2",
      question: "Your company trades at a P/E of 12 while peers trade at 25. The safest conclusion is —",
      options: [
        "The stock is definitely undervalued",
        "The market expects slower growth (or sees more risk) than peers",
        "The company pays a larger dividend than all peers",
        "The company has no debt",
      ],
      correctIndex: 1,
      explanation:
        "A low P/E relative to peers is a question, not an answer — it may signal value or that the market expects weaker growth/higher risk. Compare fundamentals before concluding.",
    },
    {
      id: "m4q3",
      question: "A company reports ₹1,000 crore revenue and ₹150 crore profit. Its profit margin is —",
      options: ["86.7%", "15%", "150%", "₹850 crore"],
      correctIndex: 1,
      explanation:
        "Margin = profit ÷ revenue = 150/1000 = 15%. Revenue is the top line; profit is what remains after all costs.",
    },
    {
      id: "m4q4",
      question: "In investing, a 'moat' refers to —",
      options: [
        "A company's physical factories",
        "A sustainable competitive advantage that protects profits",
        "Its cash reserve buffer",
        "The CEO's tenure",
      ],
      correctIndex: 1,
      explanation:
        "Borrowing Buffett's metaphor: a moat (brand, scale, switching costs, network effects) lets a company defend margins against competitors for years.",
    },
    {
      id: "m4q5",
      question: "Return on Equity (ROE) measures —",
      options: [
        "Profit generated relative to shareholders' equity",
        "Revenue growth over five years",
        "Debt relative to assets",
        "Cash received from financing activities",
      ],
      correctIndex: 0,
      explanation:
        "ROE = net income ÷ shareholders' equity — how efficiently the business turns owners' capital into profit. Read it alongside leverage, since debt can inflate it.",
    },
  ],
  m5: [
    {
      id: "m5q1",
      question: "Position sizing means —",
      options: [
        "Choosing how much capital to allocate to a single trade",
        "Picking the number of stocks in an index",
        "Timing the exact top of the market",
        "Setting a broker's brokerage plan",
      ],
      correctIndex: 0,
      explanation:
        "Position sizing answers 'how much?' before 'which stock?' — the single biggest driver of how badly one mistake can hurt you.",
    },
    {
      id: "m5q2",
      question: "A stop-loss order is designed to —",
      options: [
        "Guarantee a profit on a winning trade",
        "Sell automatically if the price falls to a predetermined level",
        "Stop the company from issuing new shares",
        "Freeze your account during volatility",
      ],
      correctIndex: 1,
      explanation:
        "A stop-loss converts an unbounded loss into a bounded one by exiting at a set price. It does not guarantee the exit price in fast markets.",
    },
    {
      id: "m5q3",
      question: "Holding stocks across different sectors mainly —",
      options: [
        "Increases the number of brokers you need",
        "Reduces the impact of any single sector's downturn",
        "Guarantees positive returns each year",
        "Removes the need to monitor your portfolio",
      ],
      correctIndex: 1,
      explanation:
        "Diversification lowers concentration risk: when one sector falls, others may hold steady — smoothing the portfolio's overall path.",
    },
    {
      id: "m5q4",
      question: "A 'drawdown' is —",
      options: [
        "The peak-to-trough decline in portfolio value",
        "A reduction in brokerage charges",
        "Money withdrawn from an ATM",
        "A fall in the risk-free rate",
      ],
      correctIndex: 0,
      explanation:
        "Drawdown measures how far a portfolio falls from its high water mark — the practical test of whether you can hold through volatility.",
    },
    {
      id: "m5q5",
      question: "Your risk tolerance is best described as —",
      options: [
        "The highest return any advisor promises",
        "How much volatility and loss you can absorb financially and emotionally",
        "The number of stocks you own",
        "How frequently you check prices",
      ],
      correctIndex: 1,
      explanation:
        "Risk tolerance combines financial capacity (horizon, emergency fund) with emotional capacity — the loss level at which you would abandon the plan.",
    },
  ],
  m6: [
    {
      id: "m6q1",
      question: "In a core-satellite portfolio, the 'core' is —",
      options: [
        "A few concentrated high-conviction bets",
        "Diversified long-term holdings that form the bulk of the portfolio",
        "Cash held for emergencies",
        "The broker's recommended list",
      ],
      correctIndex: 1,
      explanation:
        "Core (broad, low-cost, long-term) carries the plan; satellites (targeted bets) add conviction without risking the foundation.",
    },
    {
      id: "m6q2",
      question: "Rebalancing a portfolio means —",
      options: [
        "Selling everything after every gain",
        "Returning allocations to their target weights periodically",
        "Adding only new stocks each month",
        "Switching brokers once a year",
      ],
      correctIndex: 1,
      explanation:
        "Drift from market moves changes your risk profile. Rebalancing restores target weights — systematically selling what ran up and buying what lagged.",
    },
    {
      id: "m6q3",
      question: "Goal-based investing means —",
      options: [
        "Chasing the highest return regardless of risk",
        "Matching each goal's asset mix to its timeline and needed amount",
        "Investing everything in one index fund",
        "Avoiding equities for all goals",
      ],
      correctIndex: 1,
      explanation:
        "A 3-year goal and a 20-year goal cannot hold the same risk. Each goal gets its own horizon, return target and allocation.",
    },
    {
      id: "m6q4",
      question: "Holding some cash in a portfolio primarily provides —",
      options: [
        "Higher returns than equity",
        "Liquidity for expenses and opportunities, and lower overall volatility",
        "A tax exemption in every case",
        "Protection from inflation guaranteed",
      ],
      correctIndex: 1,
      explanation:
        "Cash is optionality and ballast: it smooths volatility and means you never have to sell assets at the worst moment. Its cost is lower expected return.",
    },
    {
      id: "m6q5",
      question: "An equity-heavy portfolio generally suits which horizon best?",
      options: [
        "Under 6 months",
        "1 to 2 years",
        "5 years or more",
        "It suits every horizon equally",
      ],
      correctIndex: 2,
      explanation:
        "Equities can swing sharply short-term. A long horizon lets you ride out drawdowns — which is why short-term money belongs in safer assets.",
    },
  ],
};

/** Demo-cohort academy stats (sample figures — not tracked user results). */
export const sampleAcademyStats = {
  avgQuizScore: 86,
};

/* -------------------------------------------------------------------------- */
/* Challenges                                                                  */
/* -------------------------------------------------------------------------- */

export const challenges: Challenge[] = [
  { id: "c1", title: "First Five Trades", description: "Complete your first 5 simulated trades in the market.", rewardCoins: 500, progressPct: 100, difficulty: "Easy", deadline: "Completed 18 Nov", status: "completed" },
  { id: "c2", title: "Quiz Sprint", description: "Score 100% on any module quiz in under 5 minutes.", rewardCoins: 300, progressPct: 100, difficulty: "Medium", deadline: "Completed 2 Dec", status: "completed" },
  { id: "c3", title: "Diversification Streak", description: "Hold positions in at least 5 different sectors.", rewardCoins: 750, progressPct: 60, difficulty: "Medium", deadline: "Ends 31 Dec 2026", status: "active" },
  { id: "c4", title: "Journal Keeper", description: "Write investment journal entries for 7 consecutive trades.", rewardCoins: 600, progressPct: 43, difficulty: "Medium", deadline: "Ends 31 Dec 2026", status: "active" },
  { id: "c5", title: "Long-Hold Hero", description: "Hold a position for 60 simulated days without selling.", rewardCoins: 1000, progressPct: 0, difficulty: "Hard", deadline: "Ends 31 Dec 2026", status: "locked" },
];

/* -------------------------------------------------------------------------- */
/* Investment journal (sample)                                                 */
/* -------------------------------------------------------------------------- */

export const journalEntries: JournalEntry[] = [
  { id: "j1", date: "2 Dec 2026", symbol: "RELIANCE", title: "Adding on strength, not weakness", thesis: "Energy cash flows remain strong and the retail business keeps compounding. Adding a small tranche after the breakout above ₹1,450 — but keeping total position under 18% of portfolio.", emotion: "Confident" },
  { id: "j2", date: "30 Nov 2026", symbol: "INFY", title: "Holding through the noise", thesis: "Deal-win rates are steady; margin pressure is priced in at this level. Nothing in the thesis has broken — resisting the urge to average down aggressively.", emotion: "Neutral", outcome: "Held" },
  { id: "j3", date: "26 Nov 2026", symbol: "TATAMOTORS", title: "Cutting a position that broke my rule", thesis: "I broke my own 8% stop rule before. This time the position closed below the moving average on volume — exited half to respect the process, not the prediction.", emotion: "Fearful", outcome: "Trimmed" },
];

