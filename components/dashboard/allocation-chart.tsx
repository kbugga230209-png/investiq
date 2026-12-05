"use client";

import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { getStock } from "@/lib/sample-data";
import { usePortfolio } from "@/components/providers/portfolio-provider";
import { allocationFrom } from "@/lib/trading";

interface TooltipProps {
  active?: boolean;
  payload?: Array<{ payload: { name: string; value: number } }>;
}

function CustomTooltip({ active, payload }: TooltipProps) {
  if (!active || !payload?.length) return null;
  const { name, value } = payload[0].payload;
  return (
    <div className="rounded-lg border border-border bg-popover px-3 py-2 shadow-xl shadow-black/40">
      <p className="text-[11px] text-muted-foreground">{name}</p>
      <p className="mt-0.5 font-mono text-sm font-semibold text-foreground tnum">
        {value}%
      </p>
    </div>
  );
}

/** Donut chart of sector allocation (sample data). */
export function AllocationChart({ className }: { className?: string }) {
  const { cash, holdings } = usePortfolio();
  const allocation = allocationFrom(holdings, cash, (symbol) =>
    getStock(symbol)?.sector,
  );

  return (
    <div className={className}>
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={allocation}
            dataKey="value"
            nameKey="name"
            innerRadius="62%"
            outerRadius="92%"
            paddingAngle={3}
            stroke="none"
          >
            {allocation.map((entry) => (
              <Cell key={entry.name} fill={entry.color} />
            ))}
          </Pie>
          <Tooltip content={<CustomTooltip />} />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}
