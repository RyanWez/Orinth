import {
  CURRENCY_MINOR_DECIMALS,
  DEFAULT_CURRENCY_ROUNDING_STEPS,
  type CurrencyCode,
  type Money,
} from "@orinth/types";

export type PriceResolutionSource = "FIXED" | "OFFER_MARGIN" | "PRODUCT_MARGIN" | "SUPPLIER_MARGIN";

export interface ComputePricingInput {
  costUsd4: number;
  exchangeRateScaled4: number;
  marginBps: number;
  targetCurrency: CurrencyCode;
  roundingStepMinor?: number;
}

export interface ComputedPricingBreakdown {
  rawMinor: number;
  roundedMinor: number;
  roundingStepMinor: number;
}

export interface ResolveOfferPreviewInput {
  costUsd4: number;
  targetCurrency: CurrencyCode;
  exchangeRateScaled4: number;
  roundingStepMinor?: number;
  fixedSellingPriceMinor?: number | null;
  fixedSellingCurrency?: CurrencyCode | null;
  offerMarginBpsOverride?: number | null;
  productDefaultMarginBps?: number | null;
  supplierDefaultMarginBps: number;
}

export interface ResolvedOfferPreview {
  price: Money;
  appliedMarginBps: number | null;
  source: PriceResolutionSource;
}

const TEN_THOUSAND = 10_000n;
const USD4_RATE_BPS_DENOMINATOR = TEN_THOUSAND * TEN_THOUSAND * TEN_THOUSAND;
const INTEGER_FORMATTER = new Intl.NumberFormat("en-US");

const CURRENCY_SYMBOLS: Record<CurrencyCode, string> = {
  MMK: "MMK",
  USD: "$",
  THB: "฿",
  SGD: "S$",
};

function assertSafeNonNegativeInteger(value: number, fieldName: string): void {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new Error(`${fieldName} must be a safe non-negative integer`);
  }
}

function assertSafePositiveInteger(value: number, fieldName: string): void {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new Error(`${fieldName} must be a safe positive integer`);
  }
}

export function computePricingBreakdownFromUsd4(
  input: ComputePricingInput,
): ComputedPricingBreakdown {
  assertSafeNonNegativeInteger(input.costUsd4, "costUsd4");
  assertSafePositiveInteger(input.exchangeRateScaled4, "exchangeRateScaled4");
  assertSafeNonNegativeInteger(input.marginBps, "marginBps");

  const roundingStep =
    input.roundingStepMinor ?? DEFAULT_CURRENCY_ROUNDING_STEPS[input.targetCurrency];
  assertSafePositiveInteger(roundingStep, "roundingStepMinor");

  const decimals = CURRENCY_MINOR_DECIMALS[input.targetCurrency];
  const minorScale = 10n ** BigInt(decimals);

  const numerator =
    BigInt(input.costUsd4) *
    BigInt(input.exchangeRateScaled4) *
    BigInt(10_000 + input.marginBps) *
    minorScale;

  const rawMinor =
    numerator === 0n
      ? 0n
      : (numerator + USD4_RATE_BPS_DENOMINATOR - 1n) / USD4_RATE_BPS_DENOMINATOR;

  const step = BigInt(roundingStep);
  const roundedMinor =
    rawMinor === 0n || step <= 1n ? rawMinor : ((rawMinor + step - 1n) / step) * step;

  if (roundedMinor > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new Error("Computed selling price exceeds MAX_SAFE_INTEGER");
  }

  return {
    rawMinor: Number(rawMinor),
    roundedMinor: Number(roundedMinor),
    roundingStepMinor: roundingStep,
  };
}

export function computeSellingMinorFromUsd4(input: ComputePricingInput): number {
  return computePricingBreakdownFromUsd4(input).roundedMinor;
}

export function resolveOfferPricePreview(input: ResolveOfferPreviewInput): ResolvedOfferPreview {
  if (
    input.fixedSellingPriceMinor !== null &&
    input.fixedSellingPriceMinor !== undefined &&
    input.fixedSellingCurrency === input.targetCurrency
  ) {
    assertSafeNonNegativeInteger(input.fixedSellingPriceMinor, "fixedSellingPriceMinor");
    return {
      price: {
        amountMinor: input.fixedSellingPriceMinor,
        currency: input.targetCurrency,
      },
      appliedMarginBps: null,
      source: "FIXED",
    };
  }

  let appliedMarginBps = input.supplierDefaultMarginBps;
  let source: PriceResolutionSource = "SUPPLIER_MARGIN";

  if (input.offerMarginBpsOverride !== null && input.offerMarginBpsOverride !== undefined) {
    appliedMarginBps = input.offerMarginBpsOverride;
    source = "OFFER_MARGIN";
  } else if (
    input.productDefaultMarginBps !== null &&
    input.productDefaultMarginBps !== undefined
  ) {
    appliedMarginBps = input.productDefaultMarginBps;
    source = "PRODUCT_MARGIN";
  }

  const amountMinor = computeSellingMinorFromUsd4({
    costUsd4: input.costUsd4,
    exchangeRateScaled4: input.exchangeRateScaled4,
    marginBps: appliedMarginBps,
    targetCurrency: input.targetCurrency,
    roundingStepMinor: input.roundingStepMinor,
  });

  return {
    price: {
      amountMinor,
      currency: input.targetCurrency,
    },
    appliedMarginBps,
    source,
  };
}

export function formatMoney(money: Money): string {
  const decimals = CURRENCY_MINOR_DECIMALS[money.currency];

  if (decimals === 0) {
    return `${INTEGER_FORMATTER.format(money.amountMinor)} ${CURRENCY_SYMBOLS[money.currency]}`;
  }

  const divisor = 10 ** decimals;
  const whole = Math.floor(money.amountMinor / divisor);
  const fraction = String(money.amountMinor % divisor).padStart(decimals, "0");
  return `${CURRENCY_SYMBOLS[money.currency]}${INTEGER_FORMATTER.format(whole)}.${fraction}`;
}

export function formatUsd4(costUsd4: number): string {
  const safe = Math.max(0, Math.trunc(costUsd4));
  const whole = Math.floor(safe / 10_000);
  const fraction = String(safe % 10_000).padStart(4, "0");
  return `$${INTEGER_FORMATTER.format(whole)}.${fraction}`;
}

export function formatRateScaled4(rateScaled4: number): string {
  const safe = Math.max(0, Math.trunc(rateScaled4));
  const whole = Math.floor(safe / 10_000);
  const fracRaw = String(safe % 10_000).padStart(4, "0");
  const fracTrimmed = fracRaw.replace(/0+$/, "");
  if (!fracTrimmed) {
    return INTEGER_FORMATTER.format(whole);
  }
  return `${INTEGER_FORMATTER.format(whole)}.${fracTrimmed}`;
}

export function parseDecimalToScaled4(raw: string): number | null {
  const cleaned = raw.trim().replace(/,/g, "");
  if (!/^\d+(?:\.\d{1,4})?$/.test(cleaned)) {
    return null;
  }
  const [wholeStr = "0", fracStr = ""] = cleaned.split(".");
  const scaled = BigInt(wholeStr) * 10_000n + BigInt(`${fracStr}0000`.slice(0, 4));
  if (scaled <= 0n || scaled > BigInt(Number.MAX_SAFE_INTEGER)) {
    return null;
  }
  return Number(scaled);
}

export function parseMarginPercentToBps(raw: string): number | null {
  const cleaned = raw.trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(cleaned)) {
    return null;
  }
  const [wholeStr = "0", fracStr = ""] = cleaned.split(".");
  const bps = Number(wholeStr) * 100 + Number(`${fracStr}00`.slice(0, 2));
  if (!Number.isSafeInteger(bps) || bps < 0 || bps > 50_000) {
    return null;
  }
  return bps;
}

export function formatBpsToPercent(bps: number): string {
  const safe = Math.max(0, Math.trunc(bps));
  const whole = Math.floor(safe / 100);
  const frac = String(safe % 100)
    .padStart(2, "0")
    .replace(/0+$/, "");
  return frac ? `${whole}.${frac}` : `${whole}`;
}
