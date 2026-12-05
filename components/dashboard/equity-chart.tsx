"use client";

import { useReducedMotion } from "@/lib/use-reduced-motion";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { portfolioHistory, SAMPLE_SNAPSHOT_UTC_MS } from "@/lib/sample-data";
import { usePortfolio } from "@/components/providers/portfolio-provider";
import { portfolioTotal } from "@/lib/trading";
import { formatINR } from "@/lib/format";

const labels = (() => {
  // Last 30 calendar days ending at the shared sample snapshot date
  const out: string[] = [];
  const end = new Date(SAMPLE_SNAPSHOT_UTC_MS);
  for (let i = 29; i >= 0; i--) {
    const d = new Date(end);
    d.setUTCDate(end.getUTCDate() - i);
    out.push(d.toLocaleDateString("en-IN", { day: "numeric", month: "short" }));
  }
  return out;
})();

const data = portfolioHistory.map((value, i) => ({
  date: labels[i],
  value,
}));

interface TooltipProps {
  active?: boolean;
  payload?: Array<{ payload: { date: string; value: number } }>;
}

function CustomTooltip({ active, payload }: TooltipProps) {
  if (!active || !payload?.length) return null;
  const { date, value } = payload[0].payload;
  return (
    <div className="rounded-lg border border-border bg-popover px-3 py-2 shadow-xl shadow-black/40">
      <p className="text-[11px] text-muted-foreground">{date}</p>
      <p className="mt-0.5 font-mono text-sm font-semibold text-foreground tnum">
        {formatINR(value)}
      </p>
    </div>
  );
}

/** 30-day virtual portfolio value area chart (recharts). */
export function EquityChart({ className }: { className?: string }) {
  const reduce = useReducedMotion();
  // End the 30-day series at the LIVE portfolio total (cash + holdings), so the
  // chart always terminates at the same value the stat cards show.
  const { cash, holdings } = usePortfolio();
  const total = portfolioTotal(holdings, cash);
  const chartData = data.map((d, i) =>
    i === data.length - 1 ? { ...d, value: total } : d,
  );

  return (
    <div className={className}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="equityFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#10df8e" stopOpacity={0.28} />
              <stop offset="100%" stopColor="#10df8e" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid
            strokeDasharray="3 6"
            stroke="rgba(255,255,255,0.05)"
            vertical={false}
          />
          <XAxis
            dataKey="date"
            tick={{ fill: "#8a968f", fontSize: 11 }}
            tickLine={false}
            axisLine={false}
            interval={6}
          />
          <YAxis
            tick={{ fill: "#8a968f", fontSize: 11 }}
            tickLine={false}
            axisLine={false}
            width={64}
            tickFormatter={(v: number) => `₹${Math.round(v / 1000)}k`}
            domain={["dataMin - 2000", "dataMax + 2000"]}
          />
          <Tooltip
            content={<CustomTooltip />}
            cursor={{ stroke: "rgba(16,223,142,0.35)", strokeWidth: 1 }}
          />
          <Area
            type="monotone"
            dataKey="value"
            stroke="#10df8e"
            strokeWidth={2}
            fill="url(#equityFill)"
            isAnimationActive={!reduce}
            animationDuration={1400}
            dot={false}
            activeDot={{ r: 4, fill: "#0a0c0b", stroke: "#10df8e", strokeWidth: 2 }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
