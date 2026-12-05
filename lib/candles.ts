import { SAMPLE_SNAPSHOT_UTC_MS, type Stock } from "@/lib/sample-data";
import type { UTCTimestamp } from "lightweight-charts";
import type { CandlePoint } from "@/components/simulator/stock-chart";

/**
 * Derive deterministic OHLC candles from a simulated close-price series.
 * Every session is fabricated — labelled as simulated everywhere it renders.
 */
export function toCandles(stock: Stock): CandlePoint[] {
  const closes = stock.history;
  return closes.map((close, i) => {
    const prev = i > 0 ? closes[i - 1] : close;
    const spread = Math.abs(close - prev) * 0.6 + close * 0.004;
    const open = i > 0 ? prev : close * 0.997;
    const high = Math.max(open, close) + spread * 0.5;
    const low = Math.min(open, close) - spread * 0.5;

    // Fixed session dates ending at the sample snapshot (weekdays only).
    const end = SAMPLE_SNAPSHOT_UTC_MS;
    const dayMs = 86_400_000;
    let sessionsBack = closes.length - 1 - i;
    let d = end;
    while (sessionsBack > 0) {
      d -= dayMs;
      const day = new Date(d).getUTCDay();
      if (day !== 0 && day !== 6) sessionsBack--;
    }

    return {
      time: Math.floor(d / 1000) as UTCTimestamp,
      open: Number(open.toFixed(2)),
      high: Number(high.toFixed(2)),
      low: Number(Math.max(low, 0.01).toFixed(2)),
      close: Number(close.toFixed(2)),
    };
  });
}
