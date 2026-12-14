const PALETTE = ["#6366f1", "#06b6d4", "#f59e0b", "#10b981", "#f43f5e", "#8b5cf6", "#ec4899", "#14b8a6"];

/** Stable colour per series, assigned by position in the list of names. */
export function seriesColors(names: string[]): Record<string, string> {
  return Object.fromEntries(names.map((name, i) => [name, PALETTE[i % PALETTE.length]]));
}

/** Names of the n series with the largest value in the latest period. */
export function topByLatest<T>(
  rows: T[],
  name: (row: T) => string,
  period: (row: T) => string,
  value: (row: T) => number,
  n: number,
): string[] {
  const latest = rows.reduce((max, row) => (period(row) > max ? period(row) : max), "");
  return rows
    .filter((row) => period(row) === latest)
    .sort((a, b) => value(b) - value(a))
    .slice(0, n)
    .map(name);
}
