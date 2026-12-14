/**
 * Money never passes through a JavaScript number on its way to the database.
 *
 * Amounts arrive as strings (or plain numbers, for convenience), are checked
 * against the column's NUMERIC(15, 2) shape, and are sent to PostgreSQL as
 * text. All arithmetic happens in PostgreSQL NUMERIC, and amounts leave the
 * API as decimal strings, so 0.1 + 0.2 is never 0.30000000000000004.
 */
const AMOUNT_PATTERN = /^(0|[1-9]\d{0,12})(\.\d{1,2})?$/;

/** Returns the canonical "1234.50" form, or null if the input is not a valid amount. */
export function normalizeAmount(input: unknown): string | null {
  let text: string;
  if (typeof input === "string") {
    text = input.trim();
  } else if (typeof input === "number" && Number.isFinite(input)) {
    // String(0.1) is "0.1", so a literal typed by a client survives intact;
    // values with more than two decimals are rejected below, not rounded.
    text = String(input);
  } else {
    return null;
  }
  const match = AMOUNT_PATTERN.exec(text);
  if (!match) return null;
  const whole = match[1] ?? "0";
  const fraction = (match[2] ?? ".").slice(1).padEnd(2, "0");
  return `${whole}.${fraction}`;
}

export function isPositiveAmount(amount: string): boolean {
  return /[1-9]/.test(amount);
}
