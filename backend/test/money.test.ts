import { describe, expect, it } from "vitest";
import { isPositiveAmount, normalizeAmount } from "../src/lib/money";

describe("normalizeAmount", () => {
  it.each([
    ["1500", "1500.00"],
    ["1500.5", "1500.50"],
    ["0.10", "0.10"],
    [" 42.00 ", "42.00"],
    [0.1, "0.10"],
    [250, "250.00"],
    ["9999999999999.99", "9999999999999.99"],
  ])("accepts %j as %s", (input, expected) => {
    expect(normalizeAmount(input)).toBe(expected);
  });

  it.each([["10.001"], ["-5"], ["1e3"], ["01.00"], [""], ["abc"], [Number.NaN], [Infinity], [0.1 + 0.2], [null], [{}], ["10000000000000"]])(
    "rejects %j",
    (input) => {
      expect(normalizeAmount(input)).toBeNull();
    },
  );

  it("treats zero as not positive", () => {
    expect(isPositiveAmount("0.00")).toBe(false);
    expect(isPositiveAmount("0.01")).toBe(true);
  });
});
