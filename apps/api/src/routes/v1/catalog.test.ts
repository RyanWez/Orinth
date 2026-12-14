import { describe, expect, it } from "vitest";
import { createTestApp } from "../../test/test-app";

describe("Public Catalog API (/api/v1/catalog)", () => {
  it("lists published products with rounded MMK prices and never leaks wholesale costs", async () => {
    const { app, repo, catalogService, catalogSyncService } = createTestApp();

    await catalogService.upsertExchangeRate({
      baseCurrency: "USD",
      quoteCurrency: "MMK",
      rateScaled4: 45_000_000,
      roundingStepMinor: 50,
    });
    await syncSampleMockCatalog(repo, catalogService, catalogSyncService);

    const res = await app.request("/api/v1/catalog/products");
    expect(res.status).toBe(200);

    const body = (await res.json()) as {
      ok: boolean;
      data: {
        total: number;
        items: Array<Record<string, unknown>>;
      };
    };

    expect(body.ok).toBe(true);
    expect(body.data.total).toBe(1);
    const product = body.data.items[0]!;
    expect(product.slug).toBe("mobile-legends-global");
    expect(product.startingPrice).toEqual({ amountMinor: 6400, currency: "MMK" });
    expect("supplierCostUsd4" in product).toBe(false);
    expect("primarySupplierCode" in product).toBe(false);
    expect("externalCategoryId" in product).toBe(false);
  });

  it("returns product detail with dynamic fields and rejects unknown/unpublished slugs with 404", async () => {
    const { app, repo, catalogService, catalogSyncService } = createTestApp();

    await catalogService.upsertExchangeRate({
      baseCurrency: "USD",
      quoteCurrency: "MMK",
      rateScaled4: 45_000_000,
      roundingStepMinor: 50,
    });
    await syncSampleMockCatalog(repo, catalogService, catalogSyncService);

    const detailRes = await app.request("/api/v1/catalog/products/mobile-legends-global");
    expect(detailRes.status).toBe(200);
    const detailJson = (await detailRes.json()) as {
      ok: boolean;
      data: {
        inputFields: Array<{ key: string }>;
        offers: Array<Record<string, unknown>>;
      };
    };

    expect(detailJson.data.inputFields.map((f) => f.key)).toEqual(["player_id", "zone_id"]);
    expect(detailJson.data.offers).toHaveLength(4);
    for (const offer of detailJson.data.offers) {
      expect("supplierCostUsd4" in offer).toBe(false);
      expect("externalOfferId" in offer).toBe(false);
    }

    const hiddenRes = await app.request("/api/v1/catalog/products/pubg-mobile-global");
    expect(hiddenRes.status).toBe(404);
  });

  it("returns 400 ApiErrorResponse on invalid query params", async () => {
    const { app } = createTestApp();
    const res = await app.request("/api/v1/catalog/products?currency=EUR&featured=maybe");
    expect(res.status).toBe(400);

    const body = (await res.json()) as { ok: boolean; error: { code: string } };
    expect(body.ok).toBe(false);
    expect(body.error.code).toBe("VALIDATION_ERROR");
  });
});

async function syncSampleMockCatalog(
  repo: ReturnType<typeof createTestApp>["repo"],
  catalogService: ReturnType<typeof createTestApp>["catalogService"],
  catalogSyncService: ReturnType<typeof createTestApp>["catalogSyncService"],
) {
  await catalogSyncService.syncCatalog({
    supplierCode: "mock",
    scope: "BRANDS",
    triggeredBy: "ADMIN",
  });
  await catalogSyncService.syncCatalog({
    supplierCode: "mock",
    scope: "CATEGORY_OFFERS",
    externalCategoryId: "mlbb_global",
    triggeredBy: "ADMIN",
  });
  await catalogSyncService.syncCatalog({
    supplierCode: "mock",
    scope: "CATEGORY_OFFERS",
    externalCategoryId: "pubg_mobile_global",
    triggeredBy: "ADMIN",
  });

  const mlbb = await repo.getProductByExternalCategory("mock", "mlbb_global");
  await catalogService.updateAdminProduct(mlbb!.id, {
    isPublished: true,
  });
}
