/**
 * Display helpers. The API sends money as exact decimal strings; numbers are
 * only used at the edge, for charts and formatting.
 */

const inr = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** Parse a decimal string from the API. Null stays null so "no price" is never shown as ₹0. */
export function toNumber(value: string | number | null | undefined): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : null;
}

/** ₹12,34,567.89, or ₹12.35 L / ₹1.23 Cr when compact. */
export function formatCurrency(value: number | null | undefined, compact = false): string {
  if (value === null || value === undefined) return "—";
  const abs = Math.abs(value);
  const sign = value < 0 ? "-" : "";
  if (compact && abs >= 1e7) return `${sign}₹${(abs / 1e7).toFixed(2)} Cr`;
  if (compact && abs >= 1e5) return `${sign}₹${(abs / 1e5).toFixed(2)} L`;
  if (compact && abs >= 1e3) return `${sign}₹${(abs / 1e3).toFixed(1)} K`;
  return inr.format(value);
}

export function formatPercent(value: number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  return `${value > 0 ? "+" : ""}${value.toFixed(2)}%`;
}

export function formatCompactNumber(value: number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  return new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 1 }).format(value);
}

/** Company financials in the seed are in ₹ crore: ₹2,30,000 Cr, or ₹2.3L Cr when compact. */
export function formatCrore(value: number | null | undefined, compact = false): string {
  if (value === null || value === undefined) return "—";
  if (compact) return `₹${formatCompactNumber(value)} Cr`;
  return `₹${value.toLocaleString("en-IN", { maximumFractionDigits: 2 })} Cr`;
}
