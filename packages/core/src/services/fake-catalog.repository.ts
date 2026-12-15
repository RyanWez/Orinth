import { randomUUID } from "node:crypto";
import type {
  CurrencyCode,
  ListAdminProductsQuery,
  ListPublicProductsQuery,
  UpdateAdminOfferBody,
  UpdateAdminProductBody,
} from "@orinth/types";
import type {
  CatalogOfferRecord,
  CatalogProductRecord,
  CatalogProductWithOffers,
  CatalogRepository,
  CreateSyncRunInput,
  ExchangeRateRecord,
  FinishSyncRunInput,
  PaginatedCatalogResult,
  SupplierRecord,
  SupplierSyncRunRecord,
  UpsertExchangeRateInput,
  UpsertSupplierInput,
  UpsertSyncedOfferItem,
  UpsertSyncedOffersResult,
  UpsertSyncedProductInput,
} from "../repositories/catalog.repository";

export class FakeCatalogRepository implements CatalogRepository {
  public readonly suppliers = new Map<string, SupplierRecord>();
  public readonly syncRuns = new Map<string, SupplierSyncRunRecord>();
  public readonly exchangeRates = new Map<string, ExchangeRateRecord>();
  public readonly products = new Map<string, CatalogProductRecord>();
  public readonly offers = new Map<string, CatalogOfferRecord>();

  async upsertSupplier(input: UpsertSupplierInput): Promise<SupplierRecord> {
    const now = new Date();
    const existing = this.suppliers.get(input.code);
    if (existing) {
      const updated: SupplierRecord = {
        ...existing,
        name: input.name,
        healthStatus: input.healthStatus ?? existing.healthStatus,
        lastSyncedAt: input.lastSyncedAt !== undefined ? input.lastSyncedAt : existing.lastSyncedAt,
        updatedAt: now,
      };
      this.suppliers.set(input.code, updated);
      return updated;
    }

    const created: SupplierRecord = {
      code: input.code,
      name: input.name,
      isEnabled: true,
      defaultMarginBps: input.defaultMarginBps ?? 500,
      healthStatus: input.healthStatus ?? "UNKNOWN",
      lastSyncedAt: input.lastSyncedAt ?? null,
      createdAt: now,
      updatedAt: now,
    };
    this.suppliers.set(input.code, created);
    return created;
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
    const existing = this.syncRuns.get(id);
    if (!existing) {
      throw new Error(`Sync run ${id} not found`);
    }
    const updated: SupplierSyncRunRecord = {
      ...existing,
      status: input.status,
      productsUpserted: input.productsUpserted,
      offersUpserted: input.offersUpserted,
      offersDeactivated: input.offersDeactivated,
      errorMessage: input.errorMessage ?? null,
      finishedAt: input.finishedAt,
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
    const record: ExchangeRateRecord = {
      id: existing?.id ?? randomUUID(),
      baseCurrency: input.baseCurrency,
      quoteCurrency: input.quoteCurrency,
      rateScaled4: input.rateScaled4,
      roundingStepMinor: input.roundingStepMinor,
      updatedBy: input.updatedBy ?? null,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    this.exchangeRates.set(key, record);
    return record;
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

    let candidateSlug = input.slug || input.externalCategoryId;
    const hasSlug = (slug: string) =>
      Array.from(this.products.values()).some((p) => p.slug === slug);
    if (hasSlug(candidateSlug)) {
      candidateSlug = `${candidateSlug}-${input.externalCategoryId}`;
    }

    const created: CatalogProductRecord = {
      id: randomUUID(),
      slug: candidateSlug,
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

  async upsertSyncedProductsBatch(inputs: UpsertSyncedProductInput[]): Promise<number> {
    if (inputs.length === 0) return 0;
    const deduped = new Map<string, UpsertSyncedProductInput>();
    for (const input of inputs) {
      deduped.set(`${input.primarySupplierCode}:${input.externalCategoryId}`, input);
    }
    const items = Array.from(deduped.values());
    for (const item of items) {
      await this.upsertSyncedProduct(item);
    }
    return items.length;
  }

  async markMissingSupplierProductsInactive(
    supplierCode: string,
    activeExternalCategoryIds: string[],
    syncedAt: Date,
  ): Promise<number> {
    if (activeExternalCategoryIds.length === 0) return 0;
    const activeSet = new Set(activeExternalCategoryIds);
    let count = 0;

    for (const [id, product] of this.products.entries()) {
      if (
        product.primarySupplierCode === supplierCode &&
        product.supplierActive &&
        !activeSet.has(product.externalCategoryId)
      ) {
        this.products.set(id, {
          ...product,
          supplierActive: false,
          updatedAt: syncedAt,
        });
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
          groupName: null,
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
        this.offers.set(id, {
          ...existing,
          supplierActive: false,
          updatedAt: syncedAt,
        });
        deactivated += 1;
      }
    }

    return {
      offersUpserted: offers.length,
      offersDeactivated: deactivated,
    };
  }

  private attach(product: CatalogProductRecord): CatalogProductWithOffers {
    const productOffers = Array.from(this.offers.values())
      .filter((o) => o.productId === product.id)
      .sort((a, b) => a.sortOrder - b.sortOrder || a.supplierCostUsd4 - b.supplierCostUsd4);
    const supplierRow = this.suppliers.get(product.primarySupplierCode);
    return {
      product,
      offers: productOffers,
      supplierDefaultMarginBps: supplierRow?.defaultMarginBps ?? 500,
    };
  }

  async listPublicProducts(query: ListPublicProductsQuery): Promise<PaginatedCatalogResult> {
    const q = query.q?.toLowerCase();
    const filtered = Array.from(this.products.values())
      .filter((p) => {
        if (!p.isPublished || !p.supplierActive) return false;
        if (query.productType && p.productType !== query.productType) return false;
        if (query.brand && p.brand !== query.brand) return false;
        if (query.region && p.region !== query.region) return false;
        if (query.featured !== undefined && p.isFeatured !== query.featured) return false;
        if (q) {
          const hay = `${p.name} ${p.customName ?? ""} ${p.brand}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));

    const start = (query.page - 1) * query.pageSize;
    const paged = filtered.slice(start, start + query.pageSize);
    return {
      items: paged.map((p) => this.attach(p)),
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
    const q = query.q?.toLowerCase();
    const filtered = Array.from(this.products.values())
      .filter((p) => {
        if (query.productType && p.productType !== query.productType) return false;
        if (query.supplierCode && p.primarySupplierCode !== query.supplierCode) return false;
        if (query.isPublished !== undefined && p.isPublished !== query.isPublished) return false;
        if (query.supplierActive !== undefined && p.supplierActive !== query.supplierActive) {
          return false;
        }
        if (q) {
          const hay =
            `${p.name} ${p.customName ?? ""} ${p.brand} ${p.externalCategoryId}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));

    const start = (query.page - 1) * query.pageSize;
    const paged = filtered.slice(start, start + query.pageSize);
    return {
      items: paged.map((p) => this.attach(p)),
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

  async listProductsBySupplier(supplierCode: string): Promise<CatalogProductRecord[]> {
    return Array.from(this.products.values()).filter((p) => p.primarySupplierCode === supplierCode);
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
      customName: patch.customName !== undefined ? patch.customName : existing.customName,
      customImageUrl:
        patch.customImageUrl !== undefined ? patch.customImageUrl : existing.customImageUrl,
      note: patch.note !== undefined ? patch.note : existing.note,
      defaultMarginBps:
        patch.defaultMarginBps !== undefined ? patch.defaultMarginBps : existing.defaultMarginBps,
      isFeatured: patch.isFeatured !== undefined ? patch.isFeatured : existing.isFeatured,
      isPublished: patch.isPublished !== undefined ? patch.isPublished : existing.isPublished,
      sortOrder: patch.sortOrder !== undefined ? patch.sortOrder : existing.sortOrder,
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
      customName: patch.customName !== undefined ? patch.customName : existing.customName,
      groupName: patch.groupName !== undefined ? patch.groupName : existing.groupName,
      marginBpsOverride:
        patch.marginBpsOverride !== undefined
          ? patch.marginBpsOverride
          : existing.marginBpsOverride,
      fixedSellingPriceMinor:
        patch.fixedSellingPriceMinor !== undefined
          ? patch.fixedSellingPriceMinor
          : existing.fixedSellingPriceMinor,
      fixedSellingCurrency:
        patch.fixedSellingCurrency !== undefined
          ? patch.fixedSellingCurrency
          : existing.fixedSellingCurrency,
      isPublished: patch.isPublished !== undefined ? patch.isPublished : existing.isPublished,
      sortOrder: patch.sortOrder !== undefined ? patch.sortOrder : existing.sortOrder,
      updatedAt: new Date(),
    };
    this.offers.set(id, updated);
    return updated;
  }

  async bulkUpdateOfferVisibility(
    productId: string,
    isPublished: boolean,
    offerIds?: string[],
  ): Promise<CatalogProductWithOffers | null> {
    const product = this.products.get(productId);
    if (!product) return null;

    const targetIds = offerIds ? new Set(offerIds) : null;
    const now = new Date();
    for (const [id, offer] of this.offers.entries()) {
      if (offer.productId === productId && (!targetIds || targetIds.has(id))) {
        this.offers.set(id, { ...offer, isPublished, updatedAt: now });
      }
    }

    return this.attach(product);
  }
}
