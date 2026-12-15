import {
  MockSupplierAdapter,
  SupplierRegistry,
  type SupplierAdapter,
  type SupplierCategoryOffers,
} from "@orinth/suppliers";
import { describe, expect, it, vi } from "vitest";
import { NotFoundError, SupplierIntegrationError } from "../errors";
import { CatalogSyncService } from "./catalog-sync.service";
import { FakeCatalogRepository } from "./fake-catalog.repository";

describe("CatalogSyncService", () => {
  it("syncs brands as unpublished by default and preserves admin overrides on re-sync", async () => {
    const repo = new FakeCatalogRepository();
    const suppliers = new SupplierRegistry().register(new MockSupplierAdapter());
    const syncService = new CatalogSyncService({ repo, suppliers });

    const run1 = await syncService.syncCatalog({
      supplierCode: "mock",
      scope: "BRANDS",
      triggeredBy: "ADMIN",
    });

    expect(run1.status).toBe("COMPLETED");
    expect(run1.productsUpserted).toBe(3);

    const mlbb = await repo.getProductByExternalCategory("mock", "mlbb_global");
    expect(mlbb).not.toBeNull();
    expect(mlbb?.isPublished).toBe(false);

    // Admin customizes branding & publishes MLBB
    await repo.updateAdminProduct(mlbb!.id, {
      customName: "MLBB Instant Diamond",
      customImageUrl: "https://cdn.orinth.example/custom-mlbb.png",
      isPublished: true,
      isFeatured: true,
    });

    // Re-sync brands: admin overrides MUST survive
    await syncService.syncCatalog({
      supplierCode: "mock",
      scope: "BRANDS",
      triggeredBy: "SCHEDULE",
    });

    const mlbbAfter = await repo.getProductByExternalCategory("mock", "mlbb_global");
    expect(mlbbAfter?.customName).toBe("MLBB Instant Diamond");
    expect(mlbbAfter?.customImageUrl).toBe("https://cdn.orinth.example/custom-mlbb.png");
    expect(mlbbAfter?.isPublished).toBe(true);
    expect(mlbbAfter?.isFeatured).toBe(true);
  });

  it("syncs category offers, preserves fixed price overrides, and soft-deactivates removed offers", async () => {
    const repo = new FakeCatalogRepository();
    const mock = new MockSupplierAdapter();
    let offerSet = 1;
    const dynamicAdapter: SupplierAdapter = {
      ...mock,
      code: "dynamic_mock",
      name: "Dynamic Mock",
      checkHealth: () => mock.checkHealth(),
      getAccountBalance: () => mock.getAccountBalance(),
      listCatalogCategories: () => mock.listCatalogCategories(),
      submitFulfillment: (req) => mock.submitFulfillment(req),
      getFulfillmentStatus: (id) => mock.getFulfillmentStatus(id),
      verifyWebhookSignature: (p, s) => mock.verifyWebhookSignature(p, s),
      async getCategoryOffers(externalCategoryId): Promise<SupplierCategoryOffers> {
        if (offerSet === 1) {
          return {
            externalCategoryId,
            name: "Mobile Legends (Global)",
            note: "Fast delivery",
            imageUrl: null,
            inputFields: [
              { key: "player_id", label: "Player ID", type: "text", required: true },
              { key: "zone_id", label: "Zone ID", type: "text", required: true },
            ],
            offers: [
              {
                externalOfferId: "weekly_pass",
                name: "Weekly Pass",
                costUsd4: 15_000,
                stock: null,
                minQuantity: 1,
                maxQuantity: 1,
              },
              {
                externalOfferId: "old_pack",
                name: "Old Promo Pack",
                costUsd4: 10_000,
                stock: null,
                minQuantity: 1,
                maxQuantity: 1,
              },
            ],
          };
        }

        return {
          externalCategoryId,
          name: "Mobile Legends (Global)",
          note: "Fast delivery",
          imageUrl: null,
          inputFields: [
            { key: "player_id", label: "Player ID", type: "text", required: true },
            { key: "zone_id", label: "Zone ID", type: "text", required: true },
          ],
          offers: [
            {
              externalOfferId: "weekly_pass",
              name: "Weekly Pass",
              costUsd4: 16_000,
              stock: null,
              minQuantity: 1,
              maxQuantity: 1,
            },
          ],
        };
      },
    };

    const suppliers = new SupplierRegistry().register(dynamicAdapter);
    const syncService = new CatalogSyncService({ repo, suppliers });

    const run1 = await syncService.syncCatalog({
      supplierCode: "dynamic_mock",
      scope: "CATEGORY_OFFERS",
      externalCategoryId: "mlbb_global",
      triggeredBy: "ADMIN",
    });
    expect(run1).toMatchObject({
      status: "COMPLETED",
      productsUpserted: 1,
      offersUpserted: 2,
      offersDeactivated: 0,
    });

    const product = await repo.getProductByExternalCategory("dynamic_mock", "mlbb_global");
    const productWithOffers = await repo.getProductById(product!.id);
    const weeklyOffer = productWithOffers!.offers.find((o) => o.externalOfferId === "weekly_pass")!;
    await repo.updateAdminOffer(weeklyOffer.id, {
      fixedSellingPriceMinor: 8500,
      fixedSellingCurrency: "MMK",
    });

    // Second sync: cost increases, old_pack removed
    offerSet = 2;
    const run2 = await syncService.syncCatalog({
      supplierCode: "dynamic_mock",
      scope: "CATEGORY_OFFERS",
      externalCategoryId: "mlbb_global",
      triggeredBy: "SCHEDULE",
    });
    expect(run2).toMatchObject({
      status: "COMPLETED",
      offersUpserted: 1,
      offersDeactivated: 1,
    });

    const refreshed = await repo.getProductById(product!.id);
    const refreshedWeekly = refreshed!.offers.find((o) => o.externalOfferId === "weekly_pass")!;
    const deactivatedOld = refreshed!.offers.find((o) => o.externalOfferId === "old_pack")!;
    expect(refreshedWeekly.supplierCostUsd4).toBe(16_000);
    expect(refreshedWeekly.fixedSellingPriceMinor).toBe(8500);
    expect(refreshedWeekly.fixedSellingCurrency).toBe("MMK");
    expect(deactivatedOld.supplierActive).toBe(false);
  });

  it("paces PUBLISHED_OFFERS sync and stops early when daily rate-limit reserve is reached", async () => {
    const repo = new FakeCatalogRepository();
    const mock = new MockSupplierAdapter();
    let remainingDay = 100;

    const pacedAdapter: SupplierAdapter = {
      ...mock,
      code: "resellcodes",
      name: "ReSellCodes",
      checkHealth: () => mock.checkHealth(),
      getAccountBalance: () => mock.getAccountBalance(),
      listCatalogCategories: () => mock.listCatalogCategories(),
      submitFulfillment: (req) => mock.submitFulfillment(req),
      getFulfillmentStatus: (id) => mock.getFulfillmentStatus(id),
      verifyWebhookSignature: (p, s) => mock.verifyWebhookSignature(p, s),
      getRateLimitSnapshot: () => ({
        limitMinute: 30,
        remainingMinute: 28,
        limitDay: 5000,
        remainingDay,
        updatedAt: new Date().toISOString(),
      }),
      async getCategoryOffers(id) {
        remainingDay -= 50; // drops to 50 after first category -> triggers reserve cutoff
        return mock.getCategoryOffers(id);
      },
    };

    const sleepFn = vi.fn<(ms: number) => Promise<void>>().mockResolvedValue(undefined);
    const suppliers = new SupplierRegistry().register(pacedAdapter);
    const syncService = new CatalogSyncService({
      repo,
      suppliers,
      delayBetweenCategoryCallsMs: 2200,
      minDailyQuotaReserve: 50,
      sleepFn,
    });

    await syncService.syncCatalog({
      supplierCode: "resellcodes",
      scope: "BRANDS",
      triggeredBy: "ADMIN",
      autoPublishNew: true,
    });

    await expect(
      syncService.syncCatalog({
        supplierCode: "resellcodes",
        scope: "PUBLISHED_OFFERS",
        triggeredBy: "SCHEDULE",
      }),
    ).rejects.toBeInstanceOf(SupplierIntegrationError);

    const runs = await repo.listSyncRuns("resellcodes", 5);
    expect(runs[0]?.scope).toBe("PUBLISHED_OFFERS");
    expect(runs[0]?.status).toBe("FAILED");
    expect(runs[0]?.errorMessage).toContain("Daily supplier quota reserve reached");
  });

  it("throws NotFoundError for unregistered supplier codes", async () => {
    const repo = new FakeCatalogRepository();
    const suppliers = new SupplierRegistry();
    const syncService = new CatalogSyncService({ repo, suppliers });

    await expect(
      syncService.syncCatalog({
        supplierCode: "missing",
        scope: "BRANDS",
        triggeredBy: "ADMIN",
      }),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it("deduplicates duplicate category IDs in BRANDS batch sync and marks removed categories inactive", async () => {
    const repo = new FakeCatalogRepository();
    const mock = new MockSupplierAdapter();
    let includeSecond = true;

    const batchAdapter: SupplierAdapter = {
      ...mock,
      code: "batch_mock",
      name: "Batch Mock",
      checkHealth: () => mock.checkHealth(),
      getAccountBalance: () => mock.getAccountBalance(),
      getCategoryOffers: (id) => mock.getCategoryOffers(id),
      submitFulfillment: (req) => mock.submitFulfillment(req),
      getFulfillmentStatus: (id) => mock.getFulfillmentStatus(id),
      verifyWebhookSignature: (p, s) => mock.verifyWebhookSignature(p, s),
      async listCatalogCategories() {
        const items = [
          {
            externalCategoryId: "mlbb_global",
            brand: "Mobile Legends",
            name: "Mobile Legends (Old)",
            region: "GLOBAL",
            deliveryMode: "INSTANT" as const,
            productType: "GAME_TOPUP" as const,
            imageUrl: null,
            note: null,
          },
          {
            externalCategoryId: "mlbb_global",
            brand: "Mobile Legends",
            name: "Mobile Legends (Latest)",
            region: "GLOBAL",
            deliveryMode: "INSTANT" as const,
            productType: "GAME_TOPUP" as const,
            imageUrl: null,
            note: null,
          },
        ];
        if (includeSecond) {
          items.push({
            externalCategoryId: "removed_game",
            brand: "Removed",
            name: "Removed Game",
            region: "GLOBAL",
            deliveryMode: "INSTANT",
            productType: "GAME_TOPUP",
            imageUrl: null,
            note: null,
          });
        }
        return items;
      },
    };

    const suppliers = new SupplierRegistry().register(batchAdapter);
    const syncService = new CatalogSyncService({ repo, suppliers });

    const run1 = await syncService.syncCatalog({
      supplierCode: "batch_mock",
      scope: "BRANDS",
      triggeredBy: "ADMIN",
    });
    expect(run1.productsUpserted).toBe(2);
    const mlbb = await repo.getProductByExternalCategory("batch_mock", "mlbb_global");
    expect(mlbb?.name).toBe("Mobile Legends (Latest)");

    includeSecond = false;
    await syncService.syncCatalog({
      supplierCode: "batch_mock",
      scope: "BRANDS",
      triggeredBy: "ADMIN",
    });
    const removed = await repo.getProductByExternalCategory("batch_mock", "removed_game");
    expect(removed?.supplierActive).toBe(false);
  });
});
