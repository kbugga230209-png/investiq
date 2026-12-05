"use client";

import { motion } from "motion/react";
import { useReducedMotion } from "@/lib/use-reduced-motion";

interface SparklineProps {
  /** Series of values (oldest → newest) */
  values: number[];
  width?: number;
  height?: number;
  className?: string;
  /** Stroke colour — defaults to emerald */
  stroke?: string;
  /** Fill gradient under the line */
  fill?: boolean;
  /** Animate the line drawing in */
  animate?: boolean;
}

/**
 * Lightweight SVG sparkline — zero dependencies beyond motion.
 * Used for compact trend indicators in tables and cards.
 */
export function Sparkline({
  values,
  width = 120,
  height = 36,
  className,
  stroke = "var(--chart-1)",
  fill = true,
  animate = true,
}: SparklineProps) {
  const reduce = useReducedMotion();
  if (values.length < 2) return null;

  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const padding = 3;

  const points = values.map((v, i) => {
    const x = padding + (i / (values.length - 1)) * (width - padding * 2);
    const y =
      height - padding - ((v - min) / range) * (height - padding * 2);
    return [x, y] as const;
  });

  const linePath = points
    .map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(2)},${y.toFixed(2)}`)
    .join(" ");

  const areaPath = `${linePath} L${points[points.length - 1][0].toFixed(2)},${height} L${points[0][0].toFixed(2)},${height} Z`;
  const gradientId = `spark-${Math.round(min)}-${Math.round(max)}-${values.length}-${Math.round(values[0] * 100)}`;

  const last = values[values.length - 1];
  const first = values[0];
  const isUp = last >= first;
  const strokeColor = stroke === "var(--chart-1)" && !isUp ? "var(--negative)" : stroke;

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className={className}
      aria-hidden="true"
      role="presentation"
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={strokeColor} stopOpacity="0.28" />
          <stop offset="100%" stopColor={strokeColor} stopOpacity="0" />
        </linearGradient>
      </defs>
      {fill && <path d={areaPath} fill={`url(#${gradientId})`} />}
      <motion.path
        d={linePath}
        fill="none"
        stroke={strokeColor}
        strokeWidth={1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={animate && !reduce ? { pathLength: 0 } : false}
        whileInView={animate && !reduce ? { pathLength: 1 } : undefined}
        viewport={{ once: true }}
        transition={{ duration: 1.2, ease: [0.4, 0, 0.2, 1] }}
      />
    </svg>
  );
}
