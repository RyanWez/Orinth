import { describe, expect, it } from "vitest";
import {
  computePricingBreakdownFromUsd4,
  computeSellingMinorFromUsd4,
  formatBpsToPercent,
  formatMoney,
  formatRateScaled4,
  formatUsd4,
  parseDecimalToScaled4,
  parseMarginPercentToBps,
  resolveOfferPricePreview,
} from "./pricing-preview";

describe("Admin pricing-preview integer math", () => {
  it("computes MMK prices using exact BigInt ceiling division and 50 MMK rounding step", () => {
    // $1.00 (10_000) + 5% (500 bps) @ 4,500 MMK = 4,725 -> ceiled to 50 MMK step = 4,750 MMK
    const breakdown = computePricingBreakdownFromUsd4({
      costUsd4: 10_000,
      exchangeRateScaled4: 45_000_000,
      marginBps: 500,
      targetCurrency: "MMK",
      roundingStepMinor: 50,
    });
    expect(breakdown.rawMinor).toBe(4725);
    expect(breakdown.roundedMinor).toBe(4750);

    // $0.8772 (8_772) + 5% (500 bps) @ 4,500 MMK = 4,144.77 -> raw ceiling 4,145 -> step 50 => 4,150 MMK
    expect(
      computeSellingMinorFromUsd4({
        costUsd4: 8_772,
        exchangeRateScaled4: 45_000_000,
        marginBps: 500,
        targetCurrency: "MMK",
        roundingStepMinor: 50,
      }),
    ).toBe(4150);
  });

  it("computes USD, THB, and SGD prices in minor units", () => {
    expect(
      computeSellingMinorFromUsd4({
        costUsd4: 10_000,
        exchangeRateScaled4: 10_000,
        marginBps: 500,
        targetCurrency: "USD",
      }),
    ).toBe(105);

    expect(
      computeSellingMinorFromUsd4({
        costUsd4: 10_000,
        exchangeRateScaled4: 345_000,
        marginBps: 500,
        targetCurrency: "THB",
      }),
    ).toBe(3623);

    expect(
      computeSellingMinorFromUsd4({
        costUsd4: 10_000,
        exchangeRateScaled4: 13_400,
        marginBps: 500,
        targetCurrency: "SGD",
      }),
    ).toBe(141);
  });

  it("applies the 4-tier override priority consistently with @orinth/core", () => {
    const baseInput = {
      costUsd4: 10_000,
      targetCurrency: "MMK" as const,
      exchangeRateScaled4: 45_000_000,
      roundingStepMinor: 50,
      supplierDefaultMarginBps: 500,
    };

    expect(resolveOfferPricePreview(baseInput)).toEqual({
      price: { amountMinor: 4750, currency: "MMK" },
      appliedMarginBps: 500,
      source: "SUPPLIER_MARGIN",
    });

    expect(resolveOfferPricePreview({ ...baseInput, productDefaultMarginBps: 1000 })).toEqual({
      price: { amountMinor: 4950, currency: "MMK" },
      appliedMarginBps: 1000,
      source: "PRODUCT_MARGIN",
    });

    expect(
      resolveOfferPricePreview({
        ...baseInput,
        productDefaultMarginBps: 1000,
        offerMarginBpsOverride: 2000,
      }),
    ).toEqual({
      price: { amountMinor: 5400, currency: "MMK" },
      appliedMarginBps: 2000,
      source: "OFFER_MARGIN",
    });

    expect(
      resolveOfferPricePreview({
        ...baseInput,
        productDefaultMarginBps: 1000,
        offerMarginBpsOverride: 2000,
        fixedSellingPriceMinor: 5100,
        fixedSellingCurrency: "MMK",
      }),
    ).toEqual({
      price: { amountMinor: 5100, currency: "MMK" },
      appliedMarginBps: null,
      source: "FIXED",
    });
  });

  it("parses and formats decimals, rates, usd4 costs, and margins without floating-point drift", () => {
    expect(parseDecimalToScaled4("4500")).toBe(45_000_000);
    expect(parseDecimalToScaled4("34.5")).toBe(345_000);
    expect(parseDecimalToScaled4("0.8772")).toBe(8_772);
    expect(parseDecimalToScaled4("0")).toBeNull();
    expect(parseDecimalToScaled4("abc")).toBeNull();

    expect(parseMarginPercentToBps("5")).toBe(500);
    expect(parseMarginPercentToBps("5.25")).toBe(525);
    expect(parseMarginPercentToBps("0")).toBe(0);
    expect(parseMarginPercentToBps("501")).toBeNull();

    expect(formatBpsToPercent(500)).toBe("5");
    expect(formatBpsToPercent(525)).toBe("5.25");
    expect(formatUsd4(8_772)).toBe("$0.8772");
    expect(formatRateScaled4(45_000_000)).toBe("4,500");
    expect(formatRateScaled4(345_000)).toBe("34.5");
    expect(formatMoney({ amountMinor: 4750, currency: "MMK" })).toBe("4,750 MMK");
    expect(formatMoney({ amountMinor: 105, currency: "USD" })).toBe("$1.05");
  });
});
