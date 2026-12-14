import type { z } from "zod";
import {
  SupplierAdapterError,
  SupplierAuthError,
  SupplierRateLimitError,
  SupplierSchemaError,
} from "../../errors";
import type { SupplierRateLimitSnapshot } from "../../types";
import {
  resellCodesAccountSchema,
  resellCodesErrorSchema,
  resellCodesOrderSchema,
  resellCodesTopupBrandsResponseSchema,
  resellCodesTopupOffersResponseSchema,
  type ResellCodesAccount,
  type ResellCodesOrder,
  type ResellCodesTopupBrandsResponse,
  type ResellCodesTopupOffersResponse,
} from "./schemas";

export interface ResellCodesClientOptions {
  apiKey: string;
  baseUrl?: string;
  timeoutMs?: number;
  maxGetRetries?: number;
  maxRetryDelayMs?: number;
  minRequestIntervalMs?: number;
  fetchFn?: typeof fetch;
  sleepFn?: (ms: number) => Promise<void>;
}

export interface CreateTopupOrderRequest {
  category_id: string;
  offer_id: string;
  fields: Record<string, string>;
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function parseNullableHeaderInt(headers: Headers, name: string): number | null {
  const raw = headers.get(name);
  if (!raw) return null;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) ? parsed : null;
}

function parseRetryAfterSeconds(headers: Headers): number {
  const raw = headers.get("retry-after");
  if (!raw) return 5;
  const parsed = Number.parseInt(raw, 10);
  if (Number.isFinite(parsed) && parsed > 0) {
    return parsed;
  }
  return 5;
}

export class ResellCodesClient {
  private readonly apiKey: string;
  public readonly baseUrl: string;
  private readonly timeoutMs: number;
  private readonly maxGetRetries: number;
  private readonly maxRetryDelayMs: number;
  private readonly minRequestIntervalMs: number;
  private readonly fetchFn: typeof fetch;
  private readonly sleepFn: (ms: number) => Promise<void>;

  private lastRateLimit: SupplierRateLimitSnapshot | null = null;
  private lastRequestAtMs = 0;

  constructor(options: ResellCodesClientOptions) {
    if (!options.apiKey.trim()) {
      throw new Error("ResellCodesClient requires a non-empty apiKey");
    }

    this.apiKey = options.apiKey.trim();
    this.baseUrl = (options.baseUrl ?? "https://resell.codes/api/v1").replace(/\/+$/, "");
    this.timeoutMs = options.timeoutMs ?? 15_000;
    this.maxGetRetries = options.maxGetRetries ?? 2;
    this.maxRetryDelayMs = options.maxRetryDelayMs ?? 60_000;
    this.minRequestIntervalMs = options.minRequestIntervalMs ?? 0;
    this.fetchFn = options.fetchFn ?? globalThis.fetch;
    this.sleepFn = options.sleepFn ?? defaultSleep;
  }

  getRateLimitSnapshot(): SupplierRateLimitSnapshot | null {
    return this.lastRateLimit ? { ...this.lastRateLimit } : null;
  }

  async getMe(): Promise<ResellCodesAccount> {
    return this.request("GET", "/me", resellCodesAccountSchema);
  }

  async getTopupBrands(query?: string): Promise<ResellCodesTopupBrandsResponse> {
    const search = query ? `?q=${encodeURIComponent(query)}` : "";
    return this.request("GET", `/top-ups/brands${search}`, resellCodesTopupBrandsResponseSchema);
  }

  async getTopupCategoryOffers(categoryId: string): Promise<ResellCodesTopupOffersResponse> {
    return this.request(
      "GET",
      `/top-ups/categories/${encodeURIComponent(categoryId)}/offers`,
      resellCodesTopupOffersResponseSchema,
    );
  }

  async createTopupOrder(body: CreateTopupOrderRequest): Promise<ResellCodesOrder> {
    return this.request("POST", "/top-ups/order", resellCodesOrderSchema, body);
  }

  async getOrder(orderNumber: number): Promise<ResellCodesOrder> {
    return this.request("GET", `/orders/${orderNumber}`, resellCodesOrderSchema);
  }

  private captureRateLimits(headers: Headers): void {
    const limitMinute = parseNullableHeaderInt(headers, "x-ratelimit-limit-minute");
    const remainingMinute = parseNullableHeaderInt(headers, "x-ratelimit-remaining-minute");
    const limitDay = parseNullableHeaderInt(headers, "x-ratelimit-limit-day");
    const remainingDay = parseNullableHeaderInt(headers, "x-ratelimit-remaining-day");

    if (
      limitMinute !== null ||
      remainingMinute !== null ||
      limitDay !== null ||
      remainingDay !== null
    ) {
      this.lastRateLimit = {
        limitMinute,
        remainingMinute,
        limitDay,
        remainingDay,
        updatedAt: new Date().toISOString(),
      };
    }
  }

  private async enforceSpacing(): Promise<void> {
    if (this.minRequestIntervalMs <= 0 || this.lastRequestAtMs === 0) {
      return;
    }

    const elapsed = Date.now() - this.lastRequestAtMs;
    if (elapsed < this.minRequestIntervalMs) {
      await this.sleepFn(this.minRequestIntervalMs - elapsed);
    }
  }

  private async request<T>(
    method: "GET" | "POST",
    path: string,
    schema: z.ZodType<T>,
    body?: unknown,
    attempt = 0,
  ): Promise<T> {
    await this.enforceSpacing();
    this.lastRequestAtMs = Date.now();

    const url = `${this.baseUrl}${path}`;
    const controller = new AbortController();
    const timeoutHandle = setTimeout(() => controller.abort(), this.timeoutMs);

    let response: Response;
    try {
      const headers: Record<string, string> = {
        Authorization: `Bearer ${this.apiKey}`,
        Accept: "application/json",
      };
      if (body !== undefined) {
        headers["Content-Type"] = "application/json";
      }

      response = await this.fetchFn(url, {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal: controller.signal,
      });
    } catch (error) {
      clearTimeout(timeoutHandle);
      const isAbort = error instanceof Error && error.name === "AbortError";
      throw new SupplierAdapterError(
        isAbort
          ? `ReSellCodes request timed out after ${this.timeoutMs}ms`
          : `ReSellCodes network request failed`,
        {
          supplierCode: "resellcodes",
          retryable: method === "GET",
          cause: error,
        },
      );
    } finally {
      clearTimeout(timeoutHandle);
    }

    this.captureRateLimits(response.headers);

    if (response.status === 429) {
      const retryAfterSeconds = parseRetryAfterSeconds(response.headers);
      if (method === "GET" && attempt < this.maxGetRetries) {
        const delayMs = Math.min(retryAfterSeconds * 1000, this.maxRetryDelayMs);
        await this.sleepFn(delayMs);
        return this.request(method, path, schema, body, attempt + 1);
      }

      throw new SupplierRateLimitError(
        `ReSellCodes rate limit exceeded (retry after ${retryAfterSeconds}s)`,
        {
          supplierCode: "resellcodes",
          httpStatus: 429,
          upstreamCode: "rate_limited",
          retryAfterSeconds,
        },
      );
    }

    let parsedJson: unknown;
    const rawText = await response.text();
    try {
      parsedJson = rawText ? JSON.parse(rawText) : {};
    } catch (error) {
      throw new SupplierSchemaError(
        `ReSellCodes returned non-JSON response (status ${response.status})`,
        {
          supplierCode: "resellcodes",
          httpStatus: response.status,
          details: rawText.slice(0, 300),
          cause: error,
        },
      );
    }

    if (!response.ok) {
      const errParsed = resellCodesErrorSchema.safeParse(parsedJson);
      const upstreamType = errParsed.success ? errParsed.data.error.type : undefined;
      const upstreamMessage = errParsed.success
        ? errParsed.data.error.message
        : `ReSellCodes API request failed with status ${response.status}`;

      if (response.status === 401 || response.status === 403) {
        throw new SupplierAuthError(upstreamMessage, {
          supplierCode: "resellcodes",
          httpStatus: response.status,
          upstreamCode: upstreamType,
        });
      }

      throw new SupplierAdapterError(upstreamMessage, {
        supplierCode: "resellcodes",
        httpStatus: response.status,
        upstreamCode: upstreamType,
        retryable: response.status >= 500,
      });
    }

    const validated = schema.safeParse(parsedJson);
    if (!validated.success) {
      throw new SupplierSchemaError(`ReSellCodes response validation failed for ${path}`, {
        supplierCode: "resellcodes",
        httpStatus: response.status,
        details: validated.error.flatten(),
      });
    }

    return validated.data;
  }
}
