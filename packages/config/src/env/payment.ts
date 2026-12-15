import { z } from "zod";
import { parseEnv } from "./parse";

function emptyToUndefined(value: unknown): unknown {
  if (typeof value !== "string") {
    return value;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export const paymentEnvShape = {
  KPAY_ACCOUNT_NAME: z.preprocess(emptyToUndefined, z.string().min(1).default("Orinth Digital")),
  KPAY_ACCOUNT_NUMBER: z.preprocess(emptyToUndefined, z.string().min(1).default("09-790-000-111")),
  WAVEPAY_ACCOUNT_NAME: z.preprocess(emptyToUndefined, z.string().min(1).default("Orinth Digital")),
  WAVEPAY_ACCOUNT_NUMBER: z.preprocess(
    emptyToUndefined,
    z.string().min(1).default("09-790-000-222"),
  ),
};

export const paymentEnvSchema = z.object(paymentEnvShape);
export type PaymentEnv = z.infer<typeof paymentEnvSchema>;

export function parsePaymentEnv(source: Record<string, string | undefined>): PaymentEnv {
  return parseEnv(paymentEnvSchema, source);
}
