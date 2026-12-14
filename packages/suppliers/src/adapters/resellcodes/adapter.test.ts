import { describe, expect, it, vi } from "vitest";
import { ResellCodesAdapter } from "./adapter";
import { ResellCodesClient } from "./client";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("ResellCodesAdapter", () => {
  it("resolves relative media URLs and maps brands and category offers", async () => {
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        jsonResponse({
          object: "list",
          total: 2,
          data: [
            {
              brand: "Mobile Legends",
              subcategories: [
                {
                  category_id: "mlbb_global_auto",
                  name: "Mobile Legends (Auto)",
                  region: "GLOBAL",
                  variant: "Auto",
                  image: "/api/media/game-key-covers/mlbb.jpg",
                },
                {
                  category_id: "mlbb_manual",
                  name: "Mobile Legends (Manual)",
                  region: "MY",
                  variant: "Manual",
                  image: null,
                },
              ],
            },
          ],
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          object: "top_up_offers",
          category_id: "mlbb_global_auto",
          name: "Mobile Legends (Auto)",
          note: "Enter Player ID and Zone ID",
          image: "/api/media/game-key-covers/mlbb.jpg",
          fields: [
            { key: "player_id", label: "Player ID", type: "text" },
            { key: "zone_id", label: "Zone ID", type: "unknown_custom_type" },
          ],
          offers: [
            { offer_id: "86_diamonds", name: "86 Diamonds", price_usd: "1.3450" },
            { offer_id: "weekly_pass", name: "Weekly Pass", price_usd: "1.5000" },
          ],
        }),
      );

    const adapter = new ResellCodesAdapter(
      new ResellCodesClient({
        apiKey: "rsc_live_test",
        baseUrl: "https://resell.codes/api/v1",
        fetchFn,
      }),
    );

    const categories = await adapter.listCatalogCategories();
    expect(categories).toEqual([
      {
        externalCategoryId: "mlbb_global_auto",
        brand: "Mobile Legends",
        name: "Mobile Legends (Auto)",
        region: "GLOBAL",
        deliveryMode: "INSTANT",
        productType: "GAME_TOPUP",
        imageUrl: "https://resell.codes/api/media/game-key-covers/mlbb.jpg",
        note: null,
      },
      {
        externalCategoryId: "mlbb_manual",
        brand: "Mobile Legends",
        name: "Mobile Legends (Manual)",
        region: "MY",
        deliveryMode: "MANUAL",
        productType: "GAME_TOPUP",
        imageUrl: null,
        note: null,
      },
    ]);

    const offers = await adapter.getCategoryOffers("mlbb_global_auto");
    expect(offers.imageUrl).toBe("https://resell.codes/api/media/game-key-covers/mlbb.jpg");
    expect(offers.inputFields).toEqual([
      { key: "player_id", label: "Player ID", type: "text", required: true },
      { key: "zone_id", label: "Zone ID", type: "text", required: true },
    ]);
    expect(offers.offers).toEqual([
      {
        externalOfferId: "86_diamonds",
        name: "86 Diamonds",
        costUsd4: 13450,
        stock: null,
        minQuantity: 1,
        maxQuantity: 1,
      },
      {
        externalOfferId: "weekly_pass",
        name: "Weekly Pass",
        costUsd4: 15000,
        stock: null,
        minQuantity: 1,
        maxQuantity: 1,
      },
    ]);
  });

  it("checks health and parses account balance in usd4", async () => {
    const fetchFn = vi.fn<typeof fetch>().mockImplementation(async () =>
      jsonResponse({
        object: "account",
        nickname: "Orinth",
        email: "ops@orinth.example",
        status: "ACTIVE",
        balance_usd: "3.4521",
        total_orders: 0,
        total_spent_usd: "0.0000",
        created_at: "2026-12-13T22:31:38.078Z",
      }),
    );

    const adapter = new ResellCodesAdapter(
      new ResellCodesClient({ apiKey: "rsc_live_test", fetchFn }),
    );

    const health = await adapter.checkHealth();
    expect(health.healthy).toBe(true);
    expect(health.message).toContain("$3.4521");

    const balance = await adapter.getAccountBalance();
    expect(balance).toEqual({
      balanceUsd4: 34521,
      currency: "USD",
      accountStatus: "ACTIVE",
    });
  });

  it("maps fulfillment submission and all order statuses including fail_code", async () => {
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        jsonResponse({
          object: "order",
          number: 42,
          type: "top_up",
          status: "processing",
          charged_usd: "0.9161",
          status_reason: null,
          fail_code: null,
          created_at: "2026-12-15T00:00:00.000Z",
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          object: "order",
          number: 42,
          type: "top_up",
          status: "completed",
          charged_usd: "0.9161",
          status_reason: null,
          fail_code: null,
          created_at: "2026-12-15T00:00:00.000Z",
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          object: "order",
          number: 43,
          type: "top_up",
          status: "refund",
          charged_usd: "0.9161",
          status_reason: "Player ID not found",
          fail_code: "account_problem",
          created_at: "2026-12-15T00:00:00.000Z",
        }),
      );

    const adapter = new ResellCodesAdapter(
      new ResellCodesClient({ apiKey: "rsc_live_test", fetchFn }),
    );

    const submitted = await adapter.submitFulfillment({
      orderId: "ord_1",
      idempotencyKey: "idem_1",
      productType: "GAME_TOPUP",
      externalCategoryId: "pubg_mobile_auto",
      externalSku: "60_uc",
      quantity: 1,
      targetAccount: { player_id: "5123456789" },
    });
    expect(submitted).toMatchObject({
      supplierOrderId: "42",
      status: "SUBMITTED",
    });

    const delivered = await adapter.getFulfillmentStatus("42");
    expect(delivered.status).toBe("DELIVERED");

    const refunded = await adapter.getFulfillmentStatus("43");
    expect(refunded).toMatchObject({
      supplierOrderId: "43",
      status: "FAILED",
      failCode: "account_problem",
      failureReason: "Player ID not found",
    });

    await expect(adapter.verifyWebhookSignature("{}", "sig")).resolves.toBe(false);
  });
});
