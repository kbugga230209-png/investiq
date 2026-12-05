# InvestIQ — M2: Demo-Data Consistency Repair

**Problem reported:** Dashboard portfolio value ₹1,18,450 · holdings total ₹2,52,903 ·
virtual cash ₹41,550 — three different portfolio values in one product.

## 1. Source of each value (before)

| Value | Source | Why it disagreed |
|---|---|---|
| **₹1,18,450** (dashboard, hero, hero chart label, equity-chart base) | Hardcoded `performanceStats.totalValue` in `lib/sample-data.ts` — a static number typed into 5 places | Related to no other figure |
| **₹2,52,903** (holdings market value) | Sum of `portfolioHoldings` qty × currentPrice (positions costing ₹2,47,888) | Positions alone exceeded every other total |
| **₹41,550** (sidebar “virtual balance”) | Hardcoded `performanceStats.virtualBalance` — **but** the trading provider seeded cash from `INITIAL_VIRTUAL_BALANCE` = ₹1,00,000, so the portfolio page spent ₹1,00,000 while the sidebar claimed ₹41,550 | Two cash values live at once |
| `allocation` (dashboard donut) | Hand-typed percentages (Banking 31%, Cash 6% …) | Matched no holdings set |
| Seed ledger (7 rows) | Hand-written buys/sells that don’t replay to the seed holdings (e.g. “Bought 8 RELIANCE” vs 20 held; no deposit row at all) | Ledger ↔ holdings ↔ cash mutually inconsistent |

## 2. Repair — one canonical state

**Decision:** the sample **transaction ledger is now the single source of truth**.
A regenerated 13-row ledger (newest-first) is replayed through the pure engine
(`lib/trading.ts → replayLedger`) and marked to the sample market snapshot:

```
deposit ₹1,00,000 (8 Nov)
→ 6 buys: RELIANCE 20@1402.10 · HDFCBANK 10@1688.00 · INFY 5@1955.40
          TATAMOTORS 10@815.00 · ITC 5@491.60 · SBIN 8@845.75
→ quiz reward +₹250 · ITC dividend +₹640
→ 3 sells: RELIANCE 5@1510.00 (+₹539.50) · SBIN 3@905.00 (+₹177.75)
           TATAMOTORS 5@801.40 (−₹68.00)
→ challenge reward +₹500
```

Derived state (verified by executing the real code, `qa` runtime check):

| Figure | Value |
|---|---|
| Virtual cash | **₹43,589** (exactly = ledger replay) |
| Holdings cost basis | ₹58,450.25 |
| Holdings market value | ₹59,815.25 |
| **Portfolio total** | **₹1,03,404.25** = cash + MV |
| Unrealised P&L | +₹1,365.00 (+2.34%) |
| Realised P&L | +₹649.25 (from the 3 sells) |
| Today’s change | +₹255.40 (+0.43%, reconstructed from per-symbol day changes) |
| Win rate | 67% (2 of 3 sells won — derived) |
| Simulated trades | 9 (6 buys + 3 sells — derived) |
| Allocation | derived: Cash 42.15%, Energy 21.5%, Banking 21.09%, IT 9.16%, Auto 3.78%, FMCG 2.31% |
| 30-day history | ends exactly at ₹1,03,404.25 |

Ledger arithmetic identity verified: Σ(deposits + credits) + Σ(sells) + Σ(buys) = cash.

## 3. What now derives from that state

- **Dashboard:** portfolio value, unrealised P&L, today’s change (live from
  `usePortfolio()`), top holdings, recent activity, allocation donut, equity chart’s
  final point — all through `lib/trading.ts`.
- **Sidebar:** live cash (`usePortfolio()`), no more `performanceStats.virtualBalance`.
- **Portfolio page:** equity/allocation charts now track the live state too.
- **Landing hero, hero-chart label, simulator preview:** derived from the same
  `performanceStats` (which is derived from the replay — no hardcoded totals left).
- **Provider seed:** `sampleSeed.cash` + replayed holdings + the ledger itself.
- **`reset()`** restores exactly this state.

## 4. Timestamps & labelling

- All sample dates ≤ **3 Dec 2026** (snapshot label “3 Dec 2026, 3:30 PM IST”); live
  trades the user makes are stamped with the real current date.
- `SIMULATION_DISCLAIMER` still renders on every market/portfolio surface; no sample
  price is presented as live.
- New `deposit` transaction type added to the ledger UI (portfolio + dashboard badges).

## 5. Copy kept truthful

- “Start with ₹1,00,000 in virtual currency” (features/pricing/CTA/auth) remains true:
  the demo account literally starts from a ₹1,00,000 deposit; the current state is the
  result of the sample history above.
- Settings reset copy reworded to “Restores the original sample portfolio (built from a
  ₹1,00,000 virtual deposit).”
- Game-like stats that are *not* portfolio values stay labelled as demo cohort figures
  (`rankPercentile` “vs. other demo learners”, `coins` IQ Coins).

## 6. Validation performed

- `npx tsc --noEmit` → 0 errors
- `npm run lint` → 0 errors, 0 warnings
- Runtime seed check (executed `lib/sample-data.ts`): all identities in the table above ✓
- Repo-wide grep: no `118450 / 252903 / 41550 / +5.01%` literals outside docs
- Production build + 18-route screenshot/a11y sweeps (see M6 gates)
