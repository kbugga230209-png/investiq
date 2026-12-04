"use client";

import { useEffect, useState } from "react";

/**
 * Renders the current year client-side — avoids unstable `new Date()` reads
 * during static prerendering (Next.js 16 requirement).
 */
export function CopyrightYear() {
  const [year, setYear] = useState<number | null>(null);

  useEffect(() => {
    setYear(new Date().getFullYear());
  }, []);

  return <span>{year ?? "2026"}</span>;
}
