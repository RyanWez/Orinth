import { MockSupplierAdapter, SupplierRegistry } from "@orinth/suppliers";
import { describe, expect, it } from "vitest";
import { NotFoundError, ValidationError } from "../errors";
import { CatalogSyncService } from "./catalog-sync.service";
import { CatalogService } from "./catalog.service";
import { FakeCatalogRepository } from "./fake-catalog.repository";

async function setupSeededServices() {
  const repo = new FakeCatalogRepository();
  const suppliers = new SupplierRegistry().register(new MockSupplierAdapter());
  const syncService = new CatalogSyncService({ repo, suppliers });
  const catalogService = new CatalogService({
    repo,
    suppliers,
    defaultCurrency: "MMK",
    defaultMarginBps: 500,
  });

  await catalogService.upsertExchangeRate({
    baseCurrency: "USD",
    quoteCurrency: "MMK",
    rateScaled4: 45_000_000,
    roundingStepMinor: 50,
  });

  await syncService.syncCatalog({
    supplierCode: "mock",
    scope: "BRANDS",
    triggeredBy: "ADMIN",
  });
  await syncService.syncCatalog({
    supplierCode: "mock",
    scope: "CATEGORY_OFFERS",
    externalCategoryId: "mlbb_global",
    triggeredBy: "ADMIN",
  });
  await syncService.syncCatalog({
    supplierCode: "mock",
    scope: "CATEGORY_OFFERS",
    externalCategoryId: "pubg_mobile_global",
    triggeredBy: "ADMIN",
  });

  // Publish MLBB only; leave PUBG unpublished
  const mlbb = await repo.getProductByExternalCategory("mock", "mlbb_global");
  await catalogService.updateAdminProduct(mlbb!.id, {
    isPublished: true,
    isFeatured: true,
    customName: "Mobile Legends Diamond",
  });

  return { repo, catalogService, mlbb: mlbb! };
}

describe("CatalogService", () => {
  it("lists only published products with computed MMK prices and no wholesale cost leak", async () => {
    const { catalogService } = await setupSeededServices();

    const result = await catalogService.listPublicProducts({
      page: 1,
      pageSize: 20,
    });

    expect(result.total).toBe(1);
    expect(result.items).toHaveLength(1);
    const item = result.items[0]!;
    expect(item.name).toBe("Mobile Legends Diamond");
    expect(item.offerCount).toBe(4);
    expect(item.startingPrice?.currency).toBe("MMK");
    // Lowest mock MLBB offer: 86 Diamonds = $1.3500 -> 13,500 * 4500 * 1.05 = 6378.75 -> ceil 6379 -> 6400 MMK
    expect(item.startingPrice?.amountMinor).toBe(6400);
    expect("supplierCostUsd4" in item).toBe(false);
    expect("primarySupplierCode" in item).toBe(false);
  });

  it("returns product detail with dynamic input fields and hides unpublished slugs", async () => {
    const { catalogService } = await setupSeededServices();

    const detail = await catalogService.getPublicProductBySlug("mobile-legends-global");
    expect(detail.inputFields).toEqual([
      { key: "player_id", label: "Player ID", type: "text", required: true },
      { key: "zone_id", label: "Zone ID", type: "text", required: true },
    ]);
    expect(detail.offers).toHaveLength(4);

    await expect(
      catalogService.getPublicProductBySlug("pubg-mobile-global"),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it("supports USD without explicit DB exchange rate and rejects unconfigured currencies", async () => {
    const { catalogService } = await setupSeededServices();

    const usdResult = await catalogService.getPublicProductBySlug("mobile-legends-global", "USD");
    // 86 Diamonds ($1.35) * 1.05 = $1.4175 -> 142 cents
    expect(usdResult.offers[0]?.price).toEqual({ amountMinor: 142, currency: "USD" });

    await expect(
      catalogService.getPublicProductBySlug("mobile-legends-global", "THB"),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it("allows admin product & offer price updates and supplier health inspection", async () => {
    const { catalogService, mlbb } = await setupSeededServices();

    const adminList = await catalogService.listAdminProducts({ page: 1, pageSize: 20 });
    expect(adminList.total).toBe(3);

    const mlbbAdmin = adminList.items.find((p) => p.id === mlbb.id)!;
    const weeklyOffer = mlbbAdmin.offers!.find((o) => o.externalOfferId === "weekly_diamond_pass")!;

    await catalogService.updateAdminOffer(weeklyOffer.id, {
      fixedSellingPriceMinor: 7950,
      fixedSellingCurrency: "MMK",
    });

    const detail = await catalogService.getPublicProductBySlug("mobile-legends-global", "MMK");
    const updatedWeekly = detail.offers.find((o) => o.id === weeklyOffer.id)!;
    expect(updatedWeekly.price).toEqual({ amountMinor: 7950, currency: "MMK" });
    expect(updatedWeekly.group).toBe("Passes & Memberships");
    expect(detail.offers.find((o) => o.name === "86 Diamonds")?.group).toBe("Diamonds");

    const overriddenAdminOffer = await catalogService.updateAdminOffer(weeklyOffer.id, {
      groupName: "VIP Specials",
    });
    expect(overriddenAdminOffer.groupName).toBe("VIP Specials");
    expect(overriddenAdminOffer.resolvedGroup).toBe("VIP Specials");

    const afterOverrideDetail = await catalogService.getPublicProductBySlug(
      "mobile-legends-global",
      "MMK",
    );
    expect(afterOverrideDetail.offers.find((o) => o.id === weeklyOffer.id)?.group).toBe(
      "VIP Specials",
    );

    const clearedAdminOffer = await catalogService.updateAdminOffer(weeklyOffer.id, {
      groupName: null,
    });
    expect(clearedAdminOffer.groupName).toBeNull();
    expect(clearedAdminOffer.resolvedGroup).toBe("Passes & Memberships");

    const suppliers = await catalogService.listSuppliers(true);
    expect(suppliers[0]?.code).toBe("mock");
    expect(suppliers[0]?.liveHealth?.healthy).toBe(true);
  });
});
