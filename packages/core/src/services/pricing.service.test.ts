import { describe, expect, it } from "vitest";
import { ValidationError } from "../errors";
import {
  calculateProfitMinorUnits,
  calculateSellingMinorUnits,
  computeSellingMinorFromUsd4,
  resolveOfferPrice,
} from "./pricing.service";

describe("pricing.service", () => {
  it("computes basic minor unit selling price and profit", () => {
    expect(calculateSellingMinorUnits({ costMinor: 10_000, marginBps: 500 })).toBe(10_500);
    expect(calculateProfitMinorUnits({ costMinor: 10_000, sellingMinor: 10_500 })).toBe(500);
  });

  it("converts usd4 wholesale cost to MMK with 50 MMK ceiling rounding", () => {
    // $0.8772 * 4,500 MMK/USD * 1.05 = 4,144.77 MMK -> ceil to 4,145 -> ceil to nearest 50 = 4,150 MMK
    const mmk = computeSellingMinorFromUsd4({
      costUsd4: 8772,
      exchangeRateScaled4: 45_000_000,
      marginBps: 500,
      targetCurrency: "MMK",
    });
    expect(mmk).toBe(4150);

    // Exact multiple stays exact: $1.0000 * 4,000 * 1.05 = 4,200 MMK
    const exactMultiple = computeSellingMinorFromUsd4({
      costUsd4: 10_000,
      exchangeRateScaled4: 40_000_000,
      marginBps: 500,
      targetCurrency: "MMK",
    });
    expect(exactMultiple).toBe(4200);

    // Slightly above multiple rounds UP to next 50 MMK: $1.0000 * 4,001 * 1.00 = 4,001 -> 4,050 MMK
    const roundUp = computeSellingMinorFromUsd4({
      costUsd4: 10_000,
      exchangeRateScaled4: 40_010_000,
      marginBps: 0,
      targetCurrency: "MMK",
    });
    expect(roundUp).toBe(4050);
  });

  it("converts usd4 wholesale cost to USD cents using ceiling division", () => {
    // $0.9161 * 1.05 = $0.961905 -> 97 cents
    const usdCents = computeSellingMinorFromUsd4({
      costUsd4: 9161,
      exchangeRateScaled4: 10_000,
      marginBps: 500,
      targetCurrency: "USD",
    });
    expect(usdCents).toBe(97);

    // Exact: $1.0000 * 1.10 = $1.10 -> 110 cents
    expect(
      computeSellingMinorFromUsd4({
        costUsd4: 10_000,
        exchangeRateScaled4: 10_000,
        marginBps: 1000,
        targetCurrency: "USD",
      }),
    ).toBe(110);
  });

  it("follows 4-tier offer price resolution priority", () => {
    // Tier 1: Fixed price matching currency wins over everything
    const fixed = resolveOfferPrice({
      costUsd4: 15_000,
      targetCurrency: "MMK",
      exchangeRateScaled4: 45_000_000,
      fixedSellingPriceMinor: 8500,
      fixedSellingCurrency: "MMK",
      offerMarginBpsOverride: 1000,
      productDefaultMarginBps: 800,
      supplierDefaultMarginBps: 500,
    });
    expect(fixed).toEqual({
      price: { amountMinor: 8500, currency: "MMK" },
      appliedMarginBps: null,
      source: "FIXED",
    });

    // Fixed price in USD is ignored when customer asks for MMK -> falls back to offer margin (10%)
    const offerOverride = resolveOfferPrice({
      costUsd4: 10_000,
      targetCurrency: "MMK",
      exchangeRateScaled4: 40_000_000,
      fixedSellingPriceMinor: 200,
      fixedSellingCurrency: "USD",
      offerMarginBpsOverride: 1000,
      productDefaultMarginBps: 800,
      supplierDefaultMarginBps: 500,
    });
    expect(offerOverride).toEqual({
      price: { amountMinor: 4400, currency: "MMK" },
      appliedMarginBps: 1000,
      source: "OFFER_MARGIN",
    });

    // Tier 3: Product default margin (8%)
    const productMargin = resolveOfferPrice({
      costUsd4: 10_000,
      targetCurrency: "MMK",
      exchangeRateScaled4: 40_000_000,
      offerMarginBpsOverride: null,
      productDefaultMarginBps: 800,
      supplierDefaultMarginBps: 500,
    });
    expect(productMargin).toEqual({
      price: { amountMinor: 4350, currency: "MMK" },
      appliedMarginBps: 800,
      source: "PRODUCT_MARGIN",
    });

    // Tier 4: Supplier default margin (5%)
    const supplierMargin = resolveOfferPrice({
      costUsd4: 10_000,
      targetCurrency: "MMK",
      exchangeRateScaled4: 40_000_000,
      supplierDefaultMarginBps: 500,
    });
    expect(supplierMargin).toEqual({
      price: { amountMinor: 4200, currency: "MMK" },
      appliedMarginBps: 500,
      source: "SUPPLIER_MARGIN",
    });
  });

  it("throws ValidationError on negative or non-integer pricing inputs", () => {
    expect(() =>
      computeSellingMinorFromUsd4({
        costUsd4: -1,
        exchangeRateScaled4: 45_000_000,
        marginBps: 500,
        targetCurrency: "MMK",
      }),
    ).toThrow(ValidationError);

    expect(() =>
      computeSellingMinorFromUsd4({
        costUsd4: 10_000,
        exchangeRateScaled4: 0,
        marginBps: 500,
        targetCurrency: "MMK",
      }),
    ).toThrow(ValidationError);
  });
});
