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

export const SAMPLE_SNAPSHOT_DATE = "3 Dec 2026, 3:30 PM IST";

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
  type: "buy" | "sell" | "dividend" | "reward";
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

export const INITIAL_VIRTUAL_BALANCE = 100000; // ₹1,00,000 in virtual currency

export const portfolioHoldings: PortfolioHolding[] = [
  { symbol: "RELIANCE", name: "Reliance Industries", qty: 20, avgBuyPrice: 1402.1, currentPrice: 1482.35, dayChangePct: 1.24 },
  { symbol: "HDFCBANK", name: "HDFC Bank", qty: 35, avgBuyPrice: 1688.0, currentPrice: 1734.5, dayChangePct: 0.42 },
  { symbol: "INFY", name: "Infosys", qty: 25, avgBuyPrice: 1955.4, currentPrice: 1895.2, dayChangePct: -1.12 },
  { symbol: "SBIN", name: "State Bank of India", qty: 60, avgBuyPrice: 845.75, currentPrice: 892.4, dayChangePct: 1.58 },
  { symbol: "ITC", name: "ITC", qty: 80, avgBuyPrice: 458.2, currentPrice: 476.85, dayChangePct: 0.27 },
  { symbol: "TATAMOTORS", name: "Tata Motors", qty: 30, avgBuyPrice: 815.0, currentPrice: 782.55, dayChangePct: -1.46 },
];

export const transactions: Transaction[] = [
  { id: "t-1", date: "3 Dec 2026", type: "buy", symbol: "SBIN", description: "Bought 20 shares", qty: 20, price: 879.2, amount: -17584 },
  { id: "t-2", date: "2 Dec 2026", type: "reward", symbol: "—", description: "Completed quiz: Risk & Diversification", amount: 250 },
  { id: "t-3", date: "30 Nov 2026", type: "sell", symbol: "TATAMOTORS", description: "Sold 10 shares", qty: 10, price: 801.4, amount: 8014 },
  { id: "t-4", date: "26 Nov 2026", type: "buy", symbol: "RELIANCE", description: "Bought 8 shares", qty: 8, price: 1438.5, amount: -11508 },
  { id: "t-5", date: "23 Nov 2026", type: "dividend", symbol: "ITC", description: "Simulated dividend credit", amount: 640 },
  { id: "t-6", date: "19 Nov 2026", type: "buy", symbol: "HDFCBANK", description: "Bought 15 shares", qty: 15, price: 1662.3, amount: -24934.5 },
  { id: "t-7", date: "16 Nov 2026", type: "reward", symbol: "—", description: "Challenge completed: First 5 trades", amount: 500 },
];

/** 30-day portfolio value series ending at the current valuation. */
export const portfolioHistory = (() => {
  const base = 118450;
  return generateHistory(base, 30, 7, 0.012);
})();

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

/* -------------------------------------------------------------------------- */
/* Challenges                                                                  */
/* -------------------------------------------------------------------------- */

export const challenges: Challenge[] = [
  { id: "c1", title: "First Five Trades", description: "Complete your first 5 simulated trades in the market.", rewardCoins: 500, progressPct: 100, difficulty: "Easy", deadline: "Completed 18 Nov", status: "completed" },
  { id: "c2", title: "Quiz Sprint", description: "Score 100% on any module quiz in under 5 minutes.", rewardCoins: 300, progressPct: 100, difficulty: "Medium", deadline: "Completed 4 Dec", status: "completed" },
  { id: "c3", title: "Diversification Streak", description: "Hold positions in at least 5 different sectors.", rewardCoins: 750, progressPct: 60, difficulty: "Medium", deadline: "Ends 31 Dec 2026", status: "active" },
  { id: "c4", title: "Journal Keeper", description: "Write investment journal entries for 7 consecutive trades.", rewardCoins: 600, progressPct: 43, difficulty: "Medium", deadline: "Ends 31 Dec 2026", status: "active" },
  { id: "c5", title: "Long-Hold Hero", description: "Hold a position for 60 simulated days without selling.", rewardCoins: 1000, progressPct: 0, difficulty: "Hard", deadline: "Ends 28 Feb 2027", status: "locked" },
];

/* -------------------------------------------------------------------------- */
/* Investment journal (sample)                                                 */
/* -------------------------------------------------------------------------- */

export const journalEntries: JournalEntry[] = [
  { id: "j1", date: "2 Dec 2026", symbol: "RELIANCE", title: "Adding on strength, not weakness", thesis: "Energy cash flows remain strong and the retail business keeps compounding. Adding a small tranche after the breakout above ₹1,450 — but keeping total position under 18% of portfolio.", emotion: "Confident" },
  { id: "j2", date: "30 Nov 2026", symbol: "INFY", title: "Holding through the noise", thesis: "Deal-win rates are steady; margin pressure is priced in at this level. Nothing in the thesis has broken — resisting the urge to average down aggressively.", emotion: "Neutral", outcome: "Held" },
  { id: "j3", date: "26 Nov 2026", symbol: "TATAMOTORS", title: "Cutting a position that broke my rule", thesis: "I broke my own 8% stop rule before. This time the position closed below the moving average on volume — exited half to respect the process, not the prediction.", emotion: "Fearful", outcome: "Trimmed" },
];

/* -------------------------------------------------------------------------- */
/* Performance summary (simulated)                                            */
/* -------------------------------------------------------------------------- */

export const performanceStats = {
  totalValue: 118450,
  totalInvested: 112800,
  unrealisedPnl: 5650,
  unrealisedPnlPct: 5.01,
  realisedPnl: 1240,
  todayChange: 812,
  todayChangePct: 0.69,
  winRate: 64,
  totalTrades: 34,
  rankPercentile: 72,
  virtualBalance: 41550,
  coins: 3250,
};

export const allocation = [
  { name: "Banking", value: 31, color: "var(--chart-1)" },
  { name: "Energy", value: 25, color: "var(--chart-2)" },
  { name: "IT", value: 16, color: "var(--chart-3)" },
  { name: "FMCG", value: 12, color: "var(--chart-4)" },
  { name: "Automobile", value: 10, color: "var(--chart-5)" },
  { name: "Cash", value: 6, color: "#2a3531" },
];
