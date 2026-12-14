import { z } from "zod";

export const CurrencyCodeSchema = z.enum(["MMK", "USD", "THB", "SGD"]);
export type CurrencyCode = z.infer<typeof CurrencyCodeSchema>;

export const CURRENCY_MINOR_DECIMALS: Record<CurrencyCode, number> = {
  MMK: 0,
  USD: 2,
  THB: 2,
  SGD: 2,
};

export const DEFAULT_CURRENCY_ROUNDING_STEPS: Record<CurrencyCode, number> = {
  MMK: 50,
  USD: 1,
  THB: 1,
  SGD: 1,
};

export const MoneySchema = z.object({
  amountMinor: z.number().int().nonnegative(),
  currency: CurrencyCodeSchema,
});
export type Money = z.infer<typeof MoneySchema>;

export const PaginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});
export type PaginationQuery = z.infer<typeof PaginationQuerySchema>;

export interface ApiSuccessResponse<T> {
  ok: true;
  data: T;
}

export interface ApiErrorResponse {
  ok: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export type ApiResponse<T> = ApiSuccessResponse<T> | ApiErrorResponse;

export interface PaginatedResponse<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}
