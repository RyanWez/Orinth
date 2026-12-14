const USD_DECIMAL_PATTERN = /^\d+(?:\.(\d{1,4}))?$/;

/**
 * Parses a non-negative decimal USD string (up to 4 fractional digits)
 * into integer 1/10,000 USD units (usd4) without floating-point math.
 * Example: "0.9161" -> 9161, "150.0000" -> 1500000, "10" -> 100000.
 */
export function parseUsdStringToUsd4(value: string): number {
  const trimmed = value.trim();
  const match = USD_DECIMAL_PATTERN.exec(trimmed);
  if (!match) {
    throw new Error(
      `Invalid USD decimal string "${value}". Expected non-negative number with up to 4 decimals.`,
    );
  }

  const [wholePart = "0", fractionPart = ""] = trimmed.split(".");
  const paddedFraction = fractionPart.padEnd(4, "0");
  const scaled = BigInt(wholePart) * 10_000n + BigInt(paddedFraction);

  if (scaled > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new Error(`USD amount "${value}" exceeds MAX_SAFE_INTEGER when scaled to usd4`);
  }

  return Number(scaled);
}

/**
 * Formats integer 1/10,000 USD units (usd4) back into a 4-decimal USD string.
 */
export function formatUsd4ToString(usd4: number): string {
  if (!Number.isSafeInteger(usd4) || usd4 < 0) {
    throw new Error(`Invalid usd4 integer "${usd4}". Expected non-negative safe integer.`);
  }

  const whole = Math.floor(usd4 / 10_000);
  const fraction = String(usd4 % 10_000).padStart(4, "0");
  return `${whole}.${fraction}`;
}
