/**
 * Minimal in-memory sliding-window rate limiter (P2).
 * Per-server-instance only (documented limitation — multi-instance
 * deployments should move to a shared store before launch).
 */

const windows = new Map<string, number[]>();

export function rateLimit(key: string, limit: number, windowMs: number, now = Date.now()): boolean {
  const arr = (windows.get(key) ?? []).filter((t) => now - t < windowMs);
  if (arr.length >= limit) {
    windows.set(key, arr);
    return false;
  }
  arr.push(now);
  windows.set(key, arr);
  return true;
}

export function resetRateLimitsForTests(): void {
  windows.clear();
}
