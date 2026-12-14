import { describe, expect, it, vi } from "vitest";
import {
  SupplierAdapterError,
  SupplierAuthError,
  SupplierRateLimitError,
  SupplierSchemaError,
} from "../../errors";
import { ResellCodesClient } from "./client";

function jsonResponse(
  body: unknown,
  init: { status?: number; headers?: Record<string, string> } = {},
): Response {
  return new Response(JSON.stringify(body), {
    status: init.status ?? 200,
    headers: {
      "content-type": "application/json",
      ...init.headers,
    },
  });
}

describe("ResellCodesClient", () => {
  it("sends Bearer auth header and tracks X-RateLimit headers", async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValueOnce(
      jsonResponse(
        {
          object: "account",
          nickname: "OrinthTest",
          email: "test@example.com",
          status: "ACTIVE",
          balance_usd: "15.2500",
          total_orders: 4,
          total_spent_usd: "42.0000",
          created_at: "2026-12-01T00:00:00.000Z",
        },
        {
          headers: {
            "x-ratelimit-limit-minute": "30",
            "x-ratelimit-remaining-minute": "29",
            "x-ratelimit-limit-day": "5000",
            "x-ratelimit-remaining-day": "4999",
          },
        },
      ),
    );

    const client = new ResellCodesClient({
      apiKey: "rsc_live_test_key",
      fetchFn,
    });

    const account = await client.getMe();
    expect(account.nickname).toBe("OrinthTest");
    expect(fetchFn).toHaveBeenCalledTimes(1);

    const [url, init] = fetchFn.mock.calls[0]!;
    expect(url).toBe("https://resell.codes/api/v1/me");
    expect((init?.headers as Record<string, string>).Authorization).toBe(
      "Bearer rsc_live_test_key",
    );

    const limits = client.getRateLimitSnapshot();
    expect(limits).toMatchObject({
      limitMinute: 30,
      remainingMinute: 29,
      limitDay: 5000,
      remainingDay: 4999,
    });
  });

  it("retries idempotent GET requests on 429 honoring Retry-After", async () => {
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        jsonResponse(
          { error: { type: "rate_limited", message: "Too many requests" } },
          { status: 429, headers: { "retry-after": "2" } },
        ),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          object: "list",
          total: 0,
          data: [],
        }),
      );
    const sleepFn = vi.fn<(ms: number) => Promise<void>>().mockResolvedValue(undefined);

    const client = new ResellCodesClient({
      apiKey: "rsc_live_test_key",
      fetchFn,
      sleepFn,
      maxGetRetries: 1,
    });

    const brands = await client.getTopupBrands("mobile");
    expect(brands.data).toEqual([]);
    expect(fetchFn).toHaveBeenCalledTimes(2);
    expect(sleepFn).toHaveBeenCalledWith(2000);
  });

  it("never auto-retries POST order creation on 429", async () => {
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        jsonResponse(
          { error: { type: "rate_limited", message: "Too many requests" } },
          { status: 429, headers: { "retry-after": "10" } },
        ),
      );
    const sleepFn = vi.fn<(ms: number) => Promise<void>>().mockResolvedValue(undefined);

    const client = new ResellCodesClient({
      apiKey: "rsc_live_test_key",
      fetchFn,
      sleepFn,
      maxGetRetries: 2,
    });

    await expect(
      client.createTopupOrder({
        category_id: "pubg_mobile_auto",
        offer_id: "60_uc",
        fields: { player_id: "5123456789" },
      }),
    ).rejects.toBeInstanceOf(SupplierRateLimitError);

    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(sleepFn).not.toHaveBeenCalled();
  });

  it("throws SupplierAuthError on 401/403 and SupplierSchemaError on invalid response", async () => {
    const fetchAuth = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        jsonResponse({ error: { type: "unauthorized", message: "Bad key" } }, { status: 401 }),
      );

    const authClient = new ResellCodesClient({
      apiKey: "rsc_live_bad",
      fetchFn: fetchAuth,
    });
    await expect(authClient.getMe()).rejects.toBeInstanceOf(SupplierAuthError);

    const fetchBadSchema = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse({ unexpected: true }));

    const schemaClient = new ResellCodesClient({
      apiKey: "rsc_live_test",
      fetchFn: fetchBadSchema,
    });
    await expect(schemaClient.getMe()).rejects.toBeInstanceOf(SupplierSchemaError);

    const fetchNotFound = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        jsonResponse({ error: { type: "not_found", message: "Missing" } }, { status: 404 }),
      );
    const notFoundClient = new ResellCodesClient({
      apiKey: "rsc_live_test",
      fetchFn: fetchNotFound,
    });
    await expect(notFoundClient.getTopupCategoryOffers("missing")).rejects.toBeInstanceOf(
      SupplierAdapterError,
    );
  });
});
