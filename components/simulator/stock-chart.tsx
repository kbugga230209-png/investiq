"use client";

import { useEffect, useRef, useState } from "react";
import {
  createChart,
  LineSeries,
  CandlestickSeries,
  type IChartApi,
  type ISeriesApi,
  type UTCTimestamp,
  ColorType,
  CrosshairMode,
} from "lightweight-charts";

export interface CandlePoint {
  time: UTCTimestamp;
  open: number;
  high: number;
  low: number;
  close: number;
}

interface StockChartProps {
  candles: CandlePoint[];
  mode?: "candles" | "line";
  className?: string;
}

/**
 * TradingView lightweight-charts wrapper — professional-grade financial
 * charting (Apache-2.0). Supports candlestick and line modes.
 */
export function StockChart({ candles, mode = "candles", className }: StockChartProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const seriesRef = useRef<ISeriesApi<never> | null>(null);
  const [failed, setFailed] = useState(false);

  // Create / recreate chart when mode changes
  useEffect(() => {
    const container = containerRef.current;
    if (!container || candles.length === 0) return;

    let chart: IChartApi;
    try {
      chart = createChart(container, {
        autoSize: true,
        layout: {
          background: { type: ColorType.Solid, color: "transparent" },
          textColor: "#8a968f",
          fontSize: 11,
          fontFamily:
            "var(--font-geist-mono), ui-monospace, SFMono-Regular, monospace",
        },
        grid: {
          vertLines: { color: "rgba(255,255,255,0.04)" },
          horzLines: { color: "rgba(255,255,255,0.04)" },
        },
        crosshair: {
          mode: CrosshairMode.Normal,
          vertLine: { color: "rgba(16,223,142,0.4)", labelBackgroundColor: "#10df8e" },
          horzLine: { color: "rgba(16,223,142,0.4)", labelBackgroundColor: "#10df8e" },
        },
        rightPriceScale: {
          borderColor: "rgba(255,255,255,0.08)",
        },
        timeScale: {
          borderColor: "rgba(255,255,255,0.08)",
          timeVisible: false,
        },
        handleScroll: true,
        handleScale: true,
      });
    } catch {
      // Defer out of the effect body (React lint: no sync setState in effects)
      queueMicrotask(() => setFailed(true));
      return;
    }

    chartRef.current = chart;

    if (mode === "candles") {
      const series = chart.addSeries(CandlestickSeries, {
        upColor: "#16e08f",
        downColor: "#ff6b7a",
        borderUpColor: "#16e08f",
        borderDownColor: "#ff6b7a",
        wickUpColor: "#16e08f",
        wickDownColor: "#ff6b7a",
      });
      series.setData(candles);
      seriesRef.current = series as ISeriesApi<never>;
    } else {
      const series = chart.addSeries(LineSeries, {
        color: "#10df8e",
        lineWidth: 2,
        crosshairMarkerVisible: true,
        crosshairMarkerRadius: 4,
        crosshairMarkerBackgroundColor: "#0a0c0b",
        crosshairMarkerBorderColor: "#10df8e",
      });
      series.setData(
        candles.map((c) => ({ time: c.time, value: c.close })),
      );
      seriesRef.current = series as ISeriesApi<never>;
    }

    chart.timeScale().fitContent();

    return () => {
      chart.remove();
      chartRef.current = null;
      seriesRef.current = null;
    };
  }, [candles, mode]);

  if (failed || candles.length === 0) {
    return (
      <div
        className={`flex items-center justify-center rounded-lg border border-border bg-background/50 ${className ?? ""}`}
      >
        <p className="text-sm text-muted-foreground">
          {candles.length === 0
            ? "No chart data available."
            : "Chart could not be loaded."}
        </p>
      </div>
    );
  }

  return <div ref={containerRef} className={className} />;
}
