import { randomUUID } from "node:crypto";
import type { Auth } from "@orinth/auth";
import {
  assertSafeMediaKey,
  CatalogService,
  CatalogSyncService,
  isSafeMediaKey,
  MediaService,
  type CatalogOfferRecord,
  type CatalogProductRecord,
  type CatalogProductWithOffers,
  type CatalogRepository,
  type CreateSyncRunInput,
  type ExchangeRateRecord,
  type FinishSyncRunInput,
  type MediaStorageProvider,
  type PaginatedCatalogResult,
  type PutObjectInput,
  type PutObjectResult,
  type StoredObject,
  type SupplierRecord,
  type SupplierSyncRunRecord,
  type UpsertExchangeRateInput,
  type UpsertSupplierInput,
  type UpsertSyncedOfferItem,
  type UpsertSyncedOffersResult,
  type UpsertSyncedProductInput,
} from "@orinth/core";
import type { Database } from "@orinth/db";
import { MockSupplierAdapter, SupplierRegistry } from "@orinth/suppliers";
import type {
  CurrencyCode,
  ListAdminProductsQuery,
  ListPublicProductsQuery,
  UpdateAdminOfferBody,
  UpdateAdminProductBody,
} from "@orinth/types";
import { createApp } from "../app";
import type { AuthSessionUser, SessionResolver } from "../middleware/auth";

export class InMemoryMediaStorage implements MediaStorageProvider {
  public readonly driver = "local" as const;
  public readonly objects = new Map<string, StoredObject>();
  private readonly publicBaseUrl: string;

  constructor(publicBaseUrl = "http://localhost:4000/media") {
    this.publicBaseUrl = publicBaseUrl.replace(/\/+$/, "");
  }

  async putObject(input: PutObjectInput): Promise<PutObjectResult> {
    const safeKey = assertSafeMediaKey(input.key);
    const bytes = new Uint8Array(input.bytes);
    this.objects.set(safeKey, {
      key: safeKey,
      bytes,
      contentType: input.contentType,
      size: bytes.byteLength,
    });
    return {
      key: safeKey,
      url: this.getPublicUrl(safeKey),
      contentType: input.contentType,
      size: bytes.byteLength,
    };
  }

  async getObject(key: string): Promise<StoredObject | null> {
    if (!isSafeMediaKey(key)) {
      return null;
    }
    return this.objects.get(key) ?? null;
  }

  async deleteObject(key: string): Promise<void> {
    const safeKey = assertSafeMediaKey(key);
    this.objects.delete(safeKey);
  }

  getPublicUrl(key: string): string {
    const safeKey = assertSafeMediaKey(key);
    return `${this.publicBaseUrl}/${safeKey}`;
  }
}

export class InMemoryCatalogRepo implements CatalogRepository {
  public readonly suppliers = new Map<string, SupplierRecord>();
  public readonly syncRuns = new Map<string, SupplierSyncRunRecord>();
  public readonly exchangeRates = new Map<string, ExchangeRateRecord>();
  public readonly products = new Map<string, CatalogProductRecord>();
  public readonly offers = new Map<string, CatalogOfferRecord>();

  async upsertSupplier(input: UpsertSupplierInput): Promise<SupplierRecord> {
    const now = new Date();
    const existing = this.suppliers.get(input.code);
    const next: SupplierRecord = existing
      ? {
          ...existing,
          name: input.name,
          healthStatus: input.healthStatus ?? existing.healthStatus,
          lastSyncedAt:
            input.lastSyncedAt !== undefined ? input.lastSyncedAt : existing.lastSyncedAt,
          updatedAt: now,
        }
      : {
          code: input.code,
          name: input.name,
          isEnabled: true,
          defaultMarginBps: input.defaultMarginBps ?? 500,
          healthStatus: input.healthStatus ?? "UNKNOWN",
          lastSyncedAt: input.lastSyncedAt ?? null,
          createdAt: now,
          updatedAt: now,
        };
    this.suppliers.set(input.code, next);
    return next;
  }

  async listSuppliers(): Promise<SupplierRecord[]> {
    return Array.from(this.suppliers.values()).sort((a, b) => a.code.localeCompare(b.code));
  }

  async getSupplierByCode(code: string): Promise<SupplierRecord | null> {
    return this.suppliers.get(code) ?? null;
  }

  async createSyncRun(input: CreateSyncRunInput): Promise<SupplierSyncRunRecord> {
    const run: SupplierSyncRunRecord = {
      id: randomUUID(),
      supplierCode: input.supplierCode,
      scope: input.scope,
      targetCategoryId: input.targetCategoryId ?? null,
      triggeredBy: input.triggeredBy,
      status: "RUNNING",
      productsUpserted: 0,
      offersUpserted: 0,
      offersDeactivated: 0,
      errorMessage: null,
      startedAt: new Date(),
      finishedAt: null,
    };
    this.syncRuns.set(run.id, run);
    return run;
  }

  async finishSyncRun(id: string, input: FinishSyncRunInput): Promise<SupplierSyncRunRecord> {
    const existing = this.syncRuns.get(id)!;
    const updated: SupplierSyncRunRecord = {
      ...existing,
      ...input,
      errorMessage: input.errorMessage ?? null,
    };
    this.syncRuns.set(id, updated);
    return updated;
  }

  async listSyncRuns(supplierCode: string, limit = 20): Promise<SupplierSyncRunRecord[]> {
    return Array.from(this.syncRuns.values())
      .reverse()
      .filter((r) => r.supplierCode === supplierCode)
      .sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime())
      .slice(0, limit);
  }

  async getExchangeRate(
    baseCurrency: string,
    quoteCurrency: CurrencyCode,
  ): Promise<ExchangeRateRecord | null> {
    return this.exchangeRates.get(`${baseCurrency}:${quoteCurrency}`) ?? null;
  }

  async listExchangeRates(): Promise<ExchangeRateRecord[]> {
    return Array.from(this.exchangeRates.values()).sort((a, b) =>
      a.quoteCurrency.localeCompare(b.quoteCurrency),
    );
  }

  async upsertExchangeRate(input: UpsertExchangeRateInput): Promise<ExchangeRateRecord> {
    const now = new Date();
    const key = `${input.baseCurrency}:${input.quoteCurrency}`;
    const existing = this.exchangeRates.get(key);
    const next: ExchangeRateRecord = {
      id: existing?.id ?? randomUUID(),
      baseCurrency: input.baseCurrency,
      quoteCurrency: input.quoteCurrency,
      rateScaled4: input.rateScaled4,
      roundingStepMinor: input.roundingStepMinor,
      updatedBy: input.updatedBy ?? null,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    this.exchangeRates.set(key, next);
    return next;
  }

  async upsertSyncedProduct(input: UpsertSyncedProductInput): Promise<CatalogProductRecord> {
    const existing = await this.getProductByExternalCategory(
      input.primarySupplierCode,
      input.externalCategoryId,
    );
    if (existing) {
      const updated: CatalogProductRecord = {
        ...existing,
        productType: input.productType,
        brand: input.brand,
        name: input.name,
        region: input.region,
        deliveryMode: input.deliveryMode,
        note: input.note !== undefined && input.note !== null ? input.note : existing.note,
        imageUrl: input.imageUrl !== undefined ? input.imageUrl : existing.imageUrl,
        inputFields: input.inputFields !== undefined ? input.inputFields : existing.inputFields,
        supplierActive: true,
        syncedAt: input.syncedAt,
        updatedAt: input.syncedAt,
      };
      this.products.set(existing.id, updated);
      return updated;
    }

    const created: CatalogProductRecord = {
      id: randomUUID(),
      slug: input.slug,
      productType: input.productType,
      brand: input.brand,
      name: input.name,
      customName: null,
      region: input.region,
      deliveryMode: input.deliveryMode,
      note: input.note ?? null,
      imageUrl: input.imageUrl ?? null,
      customImageUrl: null,
      inputFields: input.inputFields ?? [],
      primarySupplierCode: input.primarySupplierCode,
      externalCategoryId: input.externalCategoryId,
      defaultMarginBps: null,
      isFeatured: false,
      isPublished: input.isPublishedIfNew,
      supplierActive: true,
      sortOrder: 0,
      syncedAt: input.syncedAt,
      createdAt: input.syncedAt,
      updatedAt: input.syncedAt,
    };
    this.products.set(created.id, created);
    return created;
  }

  async markMissingSupplierProductsInactive(
    supplierCode: string,
    activeExternalCategoryIds: string[],
    syncedAt: Date,
  ): Promise<number> {
    const activeSet = new Set(activeExternalCategoryIds);
    let count = 0;
    for (const [id, product] of this.products.entries()) {
      if (
        product.primarySupplierCode === supplierCode &&
        product.supplierActive &&
        !activeSet.has(product.externalCategoryId)
      ) {
        this.products.set(id, { ...product, supplierActive: false, updatedAt: syncedAt });
        count += 1;
      }
    }
    return count;
  }

  async upsertSyncedOffers(
    productId: string,
    supplierCode: string,
    offers: UpsertSyncedOfferItem[],
    syncedAt: Date,
  ): Promise<UpsertSyncedOffersResult> {
    const incomingIds = new Set(offers.map((o) => o.externalOfferId));
    for (const offer of offers) {
      const existing = Array.from(this.offers.values()).find(
        (o) =>
          o.productId === productId &&
          o.supplierCode === supplierCode &&
          o.externalOfferId === offer.externalOfferId,
      );
      if (existing) {
        this.offers.set(existing.id, {
          ...existing,
          name: offer.name,
          supplierCostUsd4: offer.costUsd4,
          stock: offer.stock,
          minQuantity: offer.minQuantity,
          maxQuantity: offer.maxQuantity,
          supplierActive: true,
          syncedAt,
          updatedAt: syncedAt,
        });
      } else {
        const created: CatalogOfferRecord = {
          id: randomUUID(),
          productId,
          supplierCode,
          externalOfferId: offer.externalOfferId,
          name: offer.name,
          customName: null,
          supplierCostUsd4: offer.costUsd4,
          marginBpsOverride: null,
          fixedSellingPriceMinor: null,
          fixedSellingCurrency: null,
          stock: offer.stock,
          minQuantity: offer.minQuantity,
          maxQuantity: offer.maxQuantity,
          isPublished: true,
          supplierActive: true,
          sortOrder: 0,
          syncedAt,
          createdAt: syncedAt,
          updatedAt: syncedAt,
        };
        this.offers.set(created.id, created);
      }
    }

    let deactivated = 0;
    for (const [id, existing] of this.offers.entries()) {
      if (
        existing.productId === productId &&
        existing.supplierCode === supplierCode &&
        existing.supplierActive &&
        !incomingIds.has(existing.externalOfferId)
      ) {
        this.offers.set(id, { ...existing, supplierActive: false, updatedAt: syncedAt });
        deactivated += 1;
      }
    }
    return { offersUpserted: offers.length, offersDeactivated: deactivated };
  }

  private attach(product: CatalogProductRecord): CatalogProductWithOffers {
    const productOffers = Array.from(this.offers.values()).filter(
      (o) => o.productId === product.id,
    );
    const supplierRow = this.suppliers.get(product.primarySupplierCode);
    return {
      product,
      offers: productOffers,
      supplierDefaultMarginBps: supplierRow?.defaultMarginBps ?? 500,
    };
  }

  async listPublicProducts(query: ListPublicProductsQuery): Promise<PaginatedCatalogResult> {
    const q = query.q?.toLowerCase();
    const filtered = Array.from(this.products.values()).filter((p) => {
      if (!p.isPublished || !p.supplierActive) return false;
      if (query.productType && p.productType !== query.productType) return false;
      if (query.brand && p.brand !== query.brand) return false;
      if (query.region && p.region !== query.region) return false;
      if (query.featured !== undefined && p.isFeatured !== query.featured) return false;
      if (q && !`${p.name} ${p.customName ?? ""} ${p.brand}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
    const start = (query.page - 1) * query.pageSize;
    return {
      items: filtered.slice(start, start + query.pageSize).map((p) => this.attach(p)),
      total: filtered.length,
    };
  }

  async getPublicProductBySlug(slug: string): Promise<CatalogProductWithOffers | null> {
    const found = Array.from(this.products.values()).find(
      (p) => p.slug === slug && p.isPublished && p.supplierActive,
    );
    return found ? this.attach(found) : null;
  }

  async listAdminProducts(query: ListAdminProductsQuery): Promise<PaginatedCatalogResult> {
    const filtered = Array.from(this.products.values()).filter((p) => {
      if (query.supplierCode && p.primarySupplierCode !== query.supplierCode) return false;
      if (query.isPublished !== undefined && p.isPublished !== query.isPublished) return false;
      return true;
    });
    const start = (query.page - 1) * query.pageSize;
    return {
      items: filtered.slice(start, start + query.pageSize).map((p) => this.attach(p)),
      total: filtered.length,
    };
  }

  async getProductById(id: string): Promise<CatalogProductWithOffers | null> {
    const found = this.products.get(id);
    return found ? this.attach(found) : null;
  }

  async getProductByExternalCategory(
    supplierCode: string,
    externalCategoryId: string,
  ): Promise<CatalogProductRecord | null> {
    return (
      Array.from(this.products.values()).find(
        (p) =>
          p.primarySupplierCode === supplierCode && p.externalCategoryId === externalCategoryId,
      ) ?? null
    );
  }

  async listPublishedProductsBySupplier(supplierCode: string): Promise<CatalogProductRecord[]> {
    return Array.from(this.products.values()).filter(
      (p) => p.primarySupplierCode === supplierCode && p.isPublished && p.supplierActive,
    );
  }

  async updateAdminProduct(
    id: string,
    patch: UpdateAdminProductBody,
  ): Promise<CatalogProductWithOffers | null> {
    const existing = this.products.get(id);
    if (!existing) return null;
    const updated: CatalogProductRecord = {
      ...existing,
      ...(patch.customName !== undefined ? { customName: patch.customName } : {}),
      ...(patch.customImageUrl !== undefined ? { customImageUrl: patch.customImageUrl } : {}),
      ...(patch.note !== undefined ? { note: patch.note } : {}),
      ...(patch.defaultMarginBps !== undefined ? { defaultMarginBps: patch.defaultMarginBps } : {}),
      ...(patch.isFeatured !== undefined ? { isFeatured: patch.isFeatured } : {}),
      ...(patch.isPublished !== undefined ? { isPublished: patch.isPublished } : {}),
      ...(patch.sortOrder !== undefined ? { sortOrder: patch.sortOrder } : {}),
      updatedAt: new Date(),
    };
    this.products.set(id, updated);
    return this.attach(updated);
  }

  async getOfferById(id: string): Promise<CatalogOfferRecord | null> {
    return this.offers.get(id) ?? null;
  }

  async updateAdminOffer(
    id: string,
    patch: UpdateAdminOfferBody,
  ): Promise<CatalogOfferRecord | null> {
    const existing = this.offers.get(id);
    if (!existing) return null;
    const updated: CatalogOfferRecord = {
      ...existing,
      ...(patch.customName !== undefined ? { customName: patch.customName } : {}),
      ...(patch.marginBpsOverride !== undefined
        ? { marginBpsOverride: patch.marginBpsOverride }
        : {}),
      ...(patch.fixedSellingPriceMinor !== undefined
        ? { fixedSellingPriceMinor: patch.fixedSellingPriceMinor }
        : {}),
      ...(patch.fixedSellingCurrency !== undefined
        ? { fixedSellingCurrency: patch.fixedSellingCurrency }
        : {}),
      ...(patch.isPublished !== undefined ? { isPublished: patch.isPublished } : {}),
      ...(patch.sortOrder !== undefined ? { sortOrder: patch.sortOrder } : {}),
      updatedAt: new Date(),
    };
    this.offers.set(id, updated);
    return updated;
  }
}

export function createTestApp(options: { sessionUser?: AuthSessionUser | null } = {}) {
  const repo = new InMemoryCatalogRepo();
  const suppliers = new SupplierRegistry().register(new MockSupplierAdapter());
  const mediaStorage = new InMemoryMediaStorage("http://localhost:4000/media");
  const mediaService = new MediaService({
    storage: mediaStorage,
    publicBaseUrl: "http://localhost:4000/media",
  });
  const catalogSyncService = new CatalogSyncService({
    repo,
    suppliers,
    mediaService,
    defaultMarginBps: 500,
  });
  const catalogService = new CatalogService({
    repo,
    suppliers,
    defaultCurrency: "MMK",
    defaultMarginBps: 500,
  });

  const sessionResolver: SessionResolver = async (headers) => {
    const testRole = headers.get("x-test-role");
    if (testRole === "ADMIN" || testRole === "STAFF" || testRole === "CUSTOMER") {
      return {
        id: "user_test",
        email: "test@orinth.example",
        name: "Test User",
        role: testRole,
      };
    }
    return options.sessionUser ?? null;
  };

  const stubAuth = {
    handler: () => new Response("ok"),
    api: {
      getSession: async () => null,
    },
  } as unknown as Auth;

  const app = createApp({
    db: {} as Database,
    auth: stubAuth,
    corsOrigins: ["http://localhost:3000"],
    catalogService,
    catalogSyncService,
    mediaService,
    sessionResolver,
  });

  return { app, repo, catalogService, catalogSyncService, mediaService, mediaStorage };
}
