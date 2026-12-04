/** Number & currency formatting helpers (INR context). */

const inr = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

const inr2 = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** ₹1,48,235 — no decimals (for balances / totals) */
export function formatINR(value: number): string {
  return inr.format(value);
}

/** ₹1,482.35 — with paise (for prices) */
export function formatINRPrice(value: number): string {
  return inr2.format(value);
}

/** +5.01% / −1.24% with explicit sign */
export function formatPct(value: number, digits = 2): string {
  const sign = value > 0 ? "+" : value < 0 ? "−" : "";
  return `${sign}${Math.abs(value).toFixed(digits)}%`;
}

/** +₹5,650 / −₹1,240 with explicit sign */
export function formatSignedINR(value: number): string {
  const sign = value > 0 ? "+" : value < 0 ? "−" : "";
  return `${sign}${inr.format(Math.abs(value))}`;
}

/** 20,01,450 Cr → ₹20.01 L Cr style compact caps */
export function formatMarketCap(cr: number): string {
  if (cr >= 100000) return `₹${(cr / 100000).toFixed(2)} L Cr`;
  if (cr >= 1000) return `₹${(cr / 1000).toFixed(2)} K Cr`;
  return `₹${cr.toFixed(0)} Cr`;
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat("en-IN").format(value);
}
