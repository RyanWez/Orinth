import { describe, expect, it } from "vitest";
import { formatUsd4ToString, parseUsdStringToUsd4 } from "./money-parse";

describe("parseUsdStringToUsd4", () => {
  it("parses integer and up-to-4-decimal USD strings without floating-point error", () => {
    expect(parseUsdStringToUsd4("0")).toBe(0);
    expect(parseUsdStringToUsd4("0.0000")).toBe(0);
    expect(parseUsdStringToUsd4("0.9161")).toBe(9161);
    expect(parseUsdStringToUsd4("0.8772")).toBe(8772);
    expect(parseUsdStringToUsd4("3.4521")).toBe(34521);
    expect(parseUsdStringToUsd4("150.0000")).toBe(1_500_000);
    expect(parseUsdStringToUsd4("10")).toBe(100_000);
    expect(parseUsdStringToUsd4("1.5")).toBe(15_000);
    expect(parseUsdStringToUsd4("  2.25 ")).toBe(22_500);
  });

  it("rejects negative, malformed, or over-precision strings", () => {
    expect(() => parseUsdStringToUsd4("-1.0000")).toThrow();
    expect(() => parseUsdStringToUsd4("")).toThrow();
    expect(() => parseUsdStringToUsd4("abc")).toThrow();
    expect(() => parseUsdStringToUsd4("1e4")).toThrow();
    expect(() => parseUsdStringToUsd4("0.12345")).toThrow();
    expect(() => parseUsdStringToUsd4(".5")).toThrow();
    expect(() => parseUsdStringToUsd4("1.")).toThrow();
  });
});

describe("formatUsd4ToString", () => {
  it("formats usd4 integers back into 4-decimal strings", () => {
    expect(formatUsd4ToString(0)).toBe("0.0000");
    expect(formatUsd4ToString(9161)).toBe("0.9161");
    expect(formatUsd4ToString(34521)).toBe("3.4521");
    expect(formatUsd4ToString(1_500_000)).toBe("150.0000");
  });

  it("rejects invalid usd4 integers", () => {
    expect(() => formatUsd4ToString(-1)).toThrow();
    expect(() => formatUsd4ToString(1.5)).toThrow();
  });
});
