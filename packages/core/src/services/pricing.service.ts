import {
  CURRENCY_MINOR_DECIMALS,
  DEFAULT_CURRENCY_ROUNDING_STEPS,
  type CurrencyCode,
  type Money,
} from "@orinth/types";
import { ValidationError } from "../errors";

export interface CalculateSellingPriceInput {
  /** Supplier wholesale cost in integer minor units (e.g. cents or kyat). */
  costMinor: number;
  /** Markup margin in basis points (100 bps = 1%). */
  marginBps: number;
}

export interface CalculateProfitInput {
  costMinor: number;
  sellingMinor: number;
}

export interface ComputeSellingPriceInput {
  /** Supplier wholesale cost in 1/10,000 USD units (e.g. $0.9161 = 9161). */
  costUsd4: number;
  /** Exchange rate scaled by 10,000 (e.g. 1 USD = 4,500 MMK => 45_000_000). */
  exchangeRateScaled4: number;
  /** Markup margin in basis points (100 bps = 1%). */
  marginBps: number;
  /** Target storefront currency. */
  targetCurrency: CurrencyCode;
  /** Optional ceiling rounding step in target minor units (defaults to currency step, e.g. 50 for MMK). */
  roundingStepMinor?: number;
}

export interface ResolveOfferPriceInput {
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

export type PriceResolutionSource = "FIXED" | "OFFER_MARGIN" | "PRODUCT_MARGIN" | "SUPPLIER_MARGIN";

export interface ResolvedOfferPrice {
  price: Money;
  appliedMarginBps: number | null;
  source: PriceResolutionSource;
}

const TEN_THOUSAND = 10_000n;
const USD4_RATE_BPS_DENOMINATOR = TEN_THOUSAND * TEN_THOUSAND * TEN_THOUSAND; // 10^12

function assertSafeNonNegativeInteger(value: number, fieldName: string): void {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new ValidationError(`${fieldName} must be a safe non-negative integer`, {
      fieldName,
      value,
    });
  }
}

function assertSafePositiveInteger(value: number, fieldName: string): void {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new ValidationError(`${fieldName} must be a safe positive integer`, {
      fieldName,
      value,
    });
  }
}

export function calculateSellingMinorUnits(input: CalculateSellingPriceInput): number {
  assertSafeNonNegativeInteger(input.costMinor, "costMinor");
  assertSafeNonNegativeInteger(input.marginBps, "marginBps");

  const markup = Math.round((input.costMinor * input.marginBps) / 10_000);
  return input.costMinor + markup;
}

export function calculateProfitMinorUnits(input: CalculateProfitInput): number {
  assertSafeNonNegativeInteger(input.costMinor, "costMinor");
  assertSafeNonNegativeInteger(input.sellingMinor, "sellingMinor");

  return input.sellingMinor - input.costMinor;
}

/**
 * Computes selling price in target currency integer minor units from usd4 wholesale cost
 * using exact BigInt ceiling division and configurable rounding step (e.g. 50 MMK).
 */
export function computeSellingMinorFromUsd4(input: ComputeSellingPriceInput): number {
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

  // Ceiling division guarantees we never round down below wholesale cost + margin
  const rawMinor =
    numerator === 0n
      ? 0n
      : (numerator + USD4_RATE_BPS_DENOMINATOR - 1n) / USD4_RATE_BPS_DENOMINATOR;

  const step = BigInt(roundingStep);
  const roundedMinor =
    rawMinor === 0n || step <= 1n ? rawMinor : ((rawMinor + step - 1n) / step) * step;

  if (roundedMinor > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new ValidationError("Computed selling price exceeds MAX_SAFE_INTEGER");
  }

  return Number(roundedMinor);
}

/**
 * Resolves the final customer-facing offer price using the 4-tier override priority:
 * 1. Fixed offer price in the requested currency
 * 2. Offer margin override
 * 3. Product default margin override
 * 4. Supplier default margin
 */
export function resolveOfferPrice(input: ResolveOfferPriceInput): ResolvedOfferPrice {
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
