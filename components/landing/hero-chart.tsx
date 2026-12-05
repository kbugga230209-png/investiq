"use client";

import { useEffect, useMemo, useRef } from "react";
import { useReducedMotion } from "@/lib/use-reduced-motion";
import { performanceStats } from "@/lib/sample-data";
import { formatINR } from "@/lib/format";

interface Point {
  x: number;
  y: number;
}

/** Deterministic simulated equity curve — built once at module load. */
function buildSeries(): Point[] {
  const n = 160;
  const pts: Point[] = [];
  let v = 42;
  let s = 12345;
  const rand = () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
  for (let i = 0; i < n; i++) {
    const trend = 0.14;
    const noise = (rand() - 0.47) * 3.2;
    const wave = Math.sin(i / 14) * 1.1;
    v += trend + noise * 0.55 + wave * 0.35;
    if (rand() < 0.05) v -= rand() * 4.5; // occasional drawdowns
    pts.push({ x: i / (n - 1), y: v });
  }
  const ys = pts.map((p) => p.y);
  const min = Math.min(...ys);
  const max = Math.max(...ys);
  return pts.map((p) => ({ x: p.x, y: (p.y - min) / (max - min || 1) }));
}

const SERIES = buildSeries();

/**
 * Hero market visual — animated portfolio equity curve with area fill,
 * travelling glow head, and subtle grid. Simulated data.
 *
 * The entire animation runs imperatively inside the canvas draw loop
 * (no per-frame React state) — 60fps with zero re-renders. Under reduced
 * motion the curve renders fully drawn, statically.
 */
export function HeroChart({ className }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();

  const series = useMemo(() => SERIES, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let width = 0;
    let height = 0;
    let rafId = 0;
    let start = 0;
    const duration = 2600;

    const draw = (progress: number) => {
      const ctx = canvas.getContext("2d");
      if (!ctx || width === 0 || height === 0) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const padX = 8;
      const padTop = 24;
      const padBottom = 28;
      const chartW = width - padX * 2;
      const chartH = height - padTop - padBottom;

      const visibleCount = Math.max(2, Math.floor(series.length * progress));
      const visible = series.slice(0, visibleCount);

      const toPixel = (p: Point): [number, number] => [
        padX + p.x * chartW,
        padTop + (1 - p.y) * chartH,
      ];

      // Grid lines
      ctx.strokeStyle = "rgba(255,255,255,0.045)";
      ctx.lineWidth = 1;
      for (let i = 0; i <= 4; i++) {
        const y = padTop + (chartH / 4) * i;
        ctx.beginPath();
        ctx.moveTo(padX, y);
        ctx.lineTo(width - padX, y);
        ctx.stroke();
      }

      if (visible.length < 2) return;

      // Area fill
      const grad = ctx.createLinearGradient(0, padTop, 0, height - padBottom);
      grad.addColorStop(0, "rgba(16, 223, 142, 0.22)");
      grad.addColorStop(0.55, "rgba(16, 223, 142, 0.07)");
      grad.addColorStop(1, "rgba(16, 223, 142, 0)");

      ctx.beginPath();
      visible.forEach((p, i) => {
        const [x, y] = toPixel(p);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      const lastPt = toPixel(visible[visible.length - 1]);
      const firstPt = toPixel(visible[0]);
      ctx.lineTo(lastPt[0], height - padBottom);
      ctx.lineTo(firstPt[0], height - padBottom);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();

      // Line
      ctx.beginPath();
      visible.forEach((p, i) => {
        const [x, y] = toPixel(p);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.strokeStyle = "#10df8e";
      ctx.lineWidth = 2;
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      ctx.shadowColor = "rgba(16, 223, 142, 0.55)";
      ctx.shadowBlur = 10;
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Travelling head
      const [hx, hy] = toPixel(visible[visible.length - 1]);
      const t = performance.now() / 1000;
      const pulse = reduce ? 0.6 : 0.55 + Math.sin(t * 3) * 0.2;
      ctx.beginPath();
      ctx.arc(hx, hy, 12 * pulse + 4, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(16, 223, 142, 0.14)";
      ctx.fill();

      ctx.beginPath();
      ctx.arc(hx, hy, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = "#0a0c0b";
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = "#10df8e";
      ctx.stroke();

      // Dashed projection ahead of the head
      if (progress < 1) {
        const rest = series.slice(visibleCount);
        if (rest.length > 0) {
          ctx.save();
          ctx.setLineDash([4, 6]);
          ctx.strokeStyle = "rgba(16, 223, 142, 0.35)";
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(hx, hy);
          rest.forEach((p) => {
            const [x, y] = toPixel(p);
            ctx.lineTo(x, y);
          });
          ctx.stroke();
          ctx.restore();
        }
      }

      // Price label at head
      if (progress > 0.05) {
        const label = formatINR(performanceStats.totalValue);
        ctx.font = "600 12px var(--font-geist-mono), ui-monospace, monospace";
        const tw = ctx.measureText(label).width;
        const lx = Math.min(hx + 14, width - tw - 24);
        const ly = Math.max(hy - 10, padTop + 4);
        ctx.fillStyle = "rgba(16, 223, 142, 0.92)";
        const bw = tw + 16;
        const bh = 22;
        ctx.beginPath();
        ctx.roundRect(lx - 8, ly - 11, bw, bh, 6);
        ctx.fill();
        ctx.fillStyle = "#06130d";
        ctx.fillText(label, lx, ly + 4);
      }
    };

    const resize = () => {
      const rect = container.getBoundingClientRect();
      width = rect.width;
      height = rect.height;
      // Only set the bitmap (attribute) size — NEVER inline style width.
      // A pixel style.width feeds back into grid min-content sizing and
      // creates a ResizeObserver growth loop on small viewports.
      canvas.width = Math.max(1, Math.round(width * dpr));
      canvas.height = Math.max(1, Math.round(height * dpr));
      // Draw immediately at current progress (static or mid-animation)
      const elapsed = start ? performance.now() - start : duration;
      const t = reduce ? 1 : Math.min(1, elapsed / duration);
      draw(reduce ? 1 : 1 - Math.pow(1 - t, 3));
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    if (!reduce) {
      // Intro animation: progress 0 → 1, drawn imperatively (no setState)
      start = performance.now();
      const tick = (now: number) => {
        const t = Math.min(1, (now - start) / duration);
        const eased = 1 - Math.pow(1 - t, 3);
        draw(eased);
        if (t < 1) rafId = requestAnimationFrame(tick);
      };
      rafId = requestAnimationFrame(tick);
    }

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [series, reduce]);

  return (
    <div ref={containerRef} className={`relative ${className ?? ""}`}>
      {/* Absolutely positioned: canvas bitmap attributes must never
          contribute their intrinsic size to layout/min-content. */}
      <canvas
        ref={canvasRef}
        className="absolute inset-0 block h-full w-full"
        role="img"
        aria-label="Illustration of a growing simulated portfolio value over time"
      />
    </div>
  );
}
