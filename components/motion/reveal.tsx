"use client";

import { animate, motion, type Variants } from "motion/react";
import { useEffect, useRef, type ReactNode } from "react";
import { useReducedMotion } from "@/lib/use-reduced-motion";
import { cn } from "@/lib/utils";

interface RevealProps {
  children: ReactNode;
  /** Delay in seconds before the reveal starts */
  delay?: number;
  /** Animation direction */
  direction?: "up" | "down" | "left" | "right" | "none";
  /** Distance in px (ignored when direction="none") */
  distance?: number;
  className?: string;
  /** Once revealed, stay revealed on scroll-back (default true) */
  once?: boolean;
}

const directionSign = {
  up: { x: 0, y: 1 },
  down: { x: 0, y: -1 },
  left: { x: 1, y: 0 },
  right: { x: -1, y: 0 },
  none: { x: 0, y: 0 },
};

/**
 * Scroll-triggered reveal built on motion/react.
 * Respects prefers-reduced-motion (renders children statically).
 */
export function Reveal({
  children,
  delay = 0,
  direction = "up",
  distance,
  className,
  once = true,
}: RevealProps) {
  const reduce = useReducedMotion();
  const sign = directionSign[direction];
  const d = distance ?? 28;

  if (reduce) return <div className={cn("min-w-0", className)}>{children}</div>;

  return (
    <motion.div
      className={cn("min-w-0", className)}
      initial={{ opacity: 0, x: sign.x * d, y: sign.y * d }}
      whileInView={{ opacity: 1, x: 0, y: 0 }}
      viewport={{ once, margin: "-60px" }}
      transition={{ duration: 0.7, delay, ease: [0.21, 0.6, 0.35, 1] }}
    >
      {children}
    </motion.div>
  );
}

interface StaggerProps {
  children: ReactNode;
  className?: string;
  staggerDelay?: number;
  delay?: number;
}

/** Container that staggers its direct children into view. */
export function Stagger({
  children,
  className,
  staggerDelay = 0.08,
  delay = 0,
}: StaggerProps) {
  const reduce = useReducedMotion();

  const container: Variants = {
    hidden: {},
    visible: { transition: { staggerChildren: staggerDelay, delayChildren: delay } },
  };
  const item: Variants = {
    hidden: { opacity: 0, y: 24 },
    visible: {
      opacity: 1,
      y: 0,
      transition: { duration: 0.6, ease: [0.21, 0.6, 0.35, 1] },
    },
  };

  if (reduce) return <div className={cn("min-w-0", className)}>{children}</div>;

  return (
    <motion.div
      className={cn("min-w-0", className)}
      variants={container}
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, margin: "-60px" }}
    >
      {Array.isArray(children)
        ? children.map((child, i) => (
            <motion.div key={i} variants={item}>
              {child}
            </motion.div>
          ))
        : <motion.div variants={item}>{children}</motion.div>}
    </motion.div>
  );
}

interface AnimatedCountProps {
  value: number;
  duration?: number;
  /** Formatting applied during and after the animation */
  format?: (n: number) => string;
  className?: string;
}

/**
 * Animates a number from 0 to `value` when scrolled into view.
 * Falls back to the final value immediately under reduced motion.
 */
export function AnimatedCount({
  value,
  duration = 1.4,
  format,
  className,
}: AnimatedCountProps) {
  const reduce = useReducedMotion();
  const fmt = format ?? ((n: number) => Math.round(n).toLocaleString("en-IN"));

  if (reduce) {
    return <span className={className}>{fmt(value)}</span>;
  }

  return (
    <motion.span
      className={className}
      initial={{ opacity: 0 }}
      whileInView={{ opacity: 1 }}
      viewport={{ once: true }}
      transition={{ duration: 0.3 }}
    >
      <CountSpan value={value} duration={duration} format={fmt}>
        {fmt(value)}
      </CountSpan>
    </motion.span>
  );
}

function CountSpan({
  value,
  duration,
  format,
  children,
}: {
  value: number;
  duration: number;
  format: (n: number) => string;
  children: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const reduce = useReducedMotion();

  useEffect(() => {
    if (reduce) return;
    const el = ref.current;
    if (!el) return;
    const controls = animate(0, value, {
      duration,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (latest) => {
        el.textContent = format(latest);
      },
    });
    return () => controls.stop();
  }, [value, duration, format, reduce]);

  return <span ref={ref}>{children}</span>;
}
