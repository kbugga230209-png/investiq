/**
 * Build-time year — evaluated once at module load, so the value is stable
 * across prerender passes (Next.js 16 forbids render-phase new Date()).
 * Refreshed on every deploy/build.
 */
const YEAR = new Date().getFullYear();

export function CopyrightYear() {
  return <span>{YEAR}</span>;
}
