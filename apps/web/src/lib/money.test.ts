import { describe, expect, it } from "vitest";
import { formatMoney } from "./money";

describe("formatMoney", () => {
  it("formats zero-decimal MMK amounts cleanly", () => {
    expect(formatMoney({ amountMinor: 0, currency: "MMK" })).toBe("0 MMK");
    expect(formatMoney({ amountMinor: 6400, currency: "MMK" })).toBe("6,400 MMK");
    expect(formatMoney({ amountMinor: 125550, currency: "MMK" })).toBe("125,550 MMK");
  });

  it("formats two-decimal USD, THB, and SGD minor units accurately", () => {
    expect(formatMoney({ amountMinor: 142, currency: "USD" })).toBe("$1.42");
    expect(formatMoney({ amountMinor: 1005, currency: "USD" })).toBe("$10.05");
    expect(formatMoney({ amountMinor: 3500, currency: "THB" })).toBe("฿35.00");
    expect(formatMoney({ amountMinor: 250, currency: "SGD" })).toBe("S$2.50");
  });
});
