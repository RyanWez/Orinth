import { CURRENCY_MINOR_DECIMALS, type CurrencyCode, type Money } from "@orinth/types";

const CURRENCY_SYMBOLS: Record<CurrencyCode, string> = {
  MMK: "MMK",
  USD: "$",
  THB: "฿",
  SGD: "S$",
};

const INTEGER_FORMATTER = new Intl.NumberFormat("en-US");

/**
 * Formats integer minor-unit Money values without floating-point arithmetic.
 */
export function formatMoney(money: Money): string {
  const decimals = CURRENCY_MINOR_DECIMALS[money.currency];

  if (decimals === 0) {
    const formattedWhole = INTEGER_FORMATTER.format(money.amountMinor);
    return `${formattedWhole} ${CURRENCY_SYMBOLS[money.currency]}`;
  }

  const divisor = 10 ** decimals;
  const whole = Math.floor(money.amountMinor / divisor);
  const fraction = String(money.amountMinor % divisor).padStart(decimals, "0");
  return `${CURRENCY_SYMBOLS[money.currency]}${INTEGER_FORMATTER.format(whole)}.${fraction}`;
}
