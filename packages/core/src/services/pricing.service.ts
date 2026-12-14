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

function assertSafeNonNegativeInteger(value: number, fieldName: string): void {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new ValidationError(`${fieldName} must be a safe non-negative integer`, {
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
