"use client";

import { useSyncExternalStore } from "react";

/**
 * Hydration-safe `prefers-reduced-motion` (drop-in for motion/react's
 * `useReducedMotion`).
 *
 * motion's implementation reads matchMedia eagerly in `useState(...)`,
 * so a user with OS-level "reduce motion" enabled gets a different first
 * client render than the server HTML — React reports
 * "Hydration failed because the server rendered HTML didn't match the client".
 *
 * This version renders `false` during SSR *and* the hydration render
 * (matching the server HTML), then swaps to the real OS value immediately
 * after hydration via useSyncExternalStore — a normal update, never a
 * hydration mismatch.
 */
function subscribe(callback: () => void): () => void {
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  mq.addEventListener("change", callback);
  return () => mq.removeEventListener("change", callback);
}

function getSnapshot(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function getServerSnapshot(): boolean {
  return false;
}

export function useReducedMotion(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
