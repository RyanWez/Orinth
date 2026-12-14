import { randomUUID } from "node:crypto";
import {
  and,
  asc,
  count,
  desc,
  eq,
  ilike,
  inArray,
  notInArray,
  or,
  schema,
  type Database,
} from "@orinth/db";
import type {
  CurrencyCode,
  DeliveryMode,
  ListAdminProductsQuery,
  ListPublicProductsQuery,
  ProductInputField,
  ProductType,
  SyncRunStatus,
  SyncScope,
  SyncTriggerSource,
  UpdateAdminOfferBody,
  UpdateAdminProductBody,
} from "@orinth/types";
import { slugify } from "../utils/slug";

export interface SupplierRecord {
  code: string;
  name: string;
  isEnabled: boolean;
  defaultMarginBps: number;
  healthStatus: string;
  lastSyncedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface UpsertSupplierInput {
  code: string;
  name: string;
  defaultMarginBps?: number;
  healthStatus?: string;
  lastSyncedAt?: Date | null;
}

export interface SupplierSyncRunRecord {
  id: string;
  supplierCode: string;
  scope: SyncScope;
  targetCategoryId: string | null;
  triggeredBy: SyncTriggerSource;
  status: SyncRunStatus;
  productsUpserted: number;
  offersUpserted: number;
  offersDeactivated: number;
  errorMessage: string | null;
  startedAt: Date;
  finishedAt: Date | null;
}

export interface CreateSyncRunInput {
  supplierCode: string;
  scope: SyncScope;
  targetCategoryId?: string | null;
  triggeredBy: SyncTriggerSource;
}

export interface FinishSyncRunInput {
  status: SyncRunStatus;
  productsUpserted: number;
  offersUpserted: number;
  offersDeactivated: number;
  errorMessage?: string | null;
  finishedAt: Date;
}

export interface ExchangeRateRecord {
  id: string;
  baseCurrency: string;
  quoteCurrency: CurrencyCode;
  rateScaled4: number;
  roundingStepMinor: number;
  updatedBy: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface UpsertExchangeRateInput {
  baseCurrency: string;
  quoteCurrency: CurrencyCode;
  rateScaled4: number;
  roundingStepMinor: number;
  updatedBy?: string | null;
}

export interface CatalogProductRecord {
  id: string;
  slug: string;
  productType: ProductType;
  brand: string;
  name: string;
  customName: string | null;
  region: string;
  deliveryMode: DeliveryMode;
  note: string | null;
  imageUrl: string | null;
  customImageUrl: string | null;
  inputFields: ProductInputField[];
  primarySupplierCode: string;
  externalCategoryId: string;
  defaultMarginBps: number | null;
  isFeatured: boolean;
  isPublished: boolean;
  supplierActive: boolean;
  sortOrder: number;
  syncedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface CatalogOfferRecord {
  id: string;
  productId: string;
  supplierCode: string;
  externalOfferId: string;
  name: string;
  customName: string | null;
  supplierCostUsd4: number;
  marginBpsOverride: number | null;
  fixedSellingPriceMinor: number | null;
  fixedSellingCurrency: CurrencyCode | null;
  stock: number | null;
  minQuantity: number;
  maxQuantity: number;
  isPublished: boolean;
  supplierActive: boolean;
  sortOrder: number;
  syncedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface CatalogProductWithOffers {
  product: CatalogProductRecord;
  offers: CatalogOfferRecord[];
  supplierDefaultMarginBps: number;
}

export interface UpsertSyncedProductInput {
  slug: string;
  productType: ProductType;
  brand: string;
  name: string;
  region: string;
  deliveryMode: DeliveryMode;
  note?: string | null;
  imageUrl?: string | null;
  inputFields?: ProductInputField[];
  primarySupplierCode: string;
  externalCategoryId: string;
  isPublishedIfNew: boolean;
  syncedAt: Date;
}

export interface UpsertSyncedOfferItem {
  externalOfferId: string;
  name: string;
  costUsd4: number;
  stock: number | null;
  minQuantity: number;
  maxQuantity: number;
}

export interface UpsertSyncedOffersResult {
  offersUpserted: number;
  offersDeactivated: number;
}

export interface PaginatedCatalogResult {
  items: CatalogProductWithOffers[];
  total: number;
}

export interface CatalogRepository {
  upsertSupplier(input: UpsertSupplierInput): Promise<SupplierRecord>;
  listSuppliers(): Promise<SupplierRecord[]>;
  getSupplierByCode(code: string): Promise<SupplierRecord | null>;

  createSyncRun(input: CreateSyncRunInput): Promise<SupplierSyncRunRecord>;
  finishSyncRun(id: string, input: FinishSyncRunInput): Promise<SupplierSyncRunRecord>;
  listSyncRuns(supplierCode: string, limit?: number): Promise<SupplierSyncRunRecord[]>;

  getExchangeRate(
    baseCurrency: string,
    quoteCurrency: CurrencyCode,
  ): Promise<ExchangeRateRecord | null>;
  listExchangeRates(): Promise<ExchangeRateRecord[]>;
  upsertExchangeRate(input: UpsertExchangeRateInput): Promise<ExchangeRateRecord>;

  upsertSyncedProduct(input: UpsertSyncedProductInput): Promise<CatalogProductRecord>;
  markMissingSupplierProductsInactive(
    supplierCode: string,
    activeExternalCategoryIds: string[],
    syncedAt: Date,
  ): Promise<number>;
  upsertSyncedOffers(
    productId: string,
    supplierCode: string,
    offers: UpsertSyncedOfferItem[],
    syncedAt: Date,
  ): Promise<UpsertSyncedOffersResult>;

  listPublicProducts(query: ListPublicProductsQuery): Promise<PaginatedCatalogResult>;
  getPublicProductBySlug(slug: string): Promise<CatalogProductWithOffers | null>;

  listAdminProducts(query: ListAdminProductsQuery): Promise<PaginatedCatalogResult>;
  getProductById(id: string): Promise<CatalogProductWithOffers | null>;
  getProductByExternalCategory(
    supplierCode: string,
    externalCategoryId: string,
  ): Promise<CatalogProductRecord | null>;
  listPublishedProductsBySupplier(supplierCode: string): Promise<CatalogProductRecord[]>;
  updateAdminProduct(
    id: string,
    patch: UpdateAdminProductBody,
  ): Promise<CatalogProductWithOffers | null>;

  getOfferById(id: string): Promise<CatalogOfferRecord | null>;
  updateAdminOffer(id: string, patch: UpdateAdminOfferBody): Promise<CatalogOfferRecord | null>;
}

function mapProductRow(row: typeof schema.catalogProduct.$inferSelect): CatalogProductRecord {
  return {
    ...row,
    productType: row.productType as ProductType,
    deliveryMode: row.deliveryMode as DeliveryMode,
  };
}

function mapOfferRow(row: typeof schema.catalogOffer.$inferSelect): CatalogOfferRecord {
  return {
    ...row,
    fixedSellingCurrency: row.fixedSellingCurrency as CurrencyCode | null,
  };
}

function mapSyncRunRow(row: typeof schema.supplierSyncRun.$inferSelect): SupplierSyncRunRecord {
  return {
    ...row,
    scope: row.scope as SyncScope,
    triggeredBy: row.triggeredBy as SyncTriggerSource,
    status: row.status as SyncRunStatus,
  };
}

function mapExchangeRateRow(row: typeof schema.exchangeRate.$inferSelect): ExchangeRateRecord {
  return {
    ...row,
    quoteCurrency: row.quoteCurrency as CurrencyCode,
  };
}

export class DrizzleCatalogRepository implements CatalogRepository {
  constructor(private readonly db: Database) {}

  async upsertSupplier(input: UpsertSupplierInput): Promise<SupplierRecord> {
    const now = new Date();
    const updateSet: Partial<typeof schema.supplier.$inferInsert> = {
      name: input.name,
      updatedAt: now,
    };
    if (input.healthStatus !== undefined) {
      updateSet.healthStatus = input.healthStatus;
    }
    if (input.lastSyncedAt !== undefined) {
      updateSet.lastSyncedAt = input.lastSyncedAt;
    }

    const [row] = await this.db
      .insert(schema.supplier)
      .values({
        code: input.code,
        name: input.name,
        defaultMarginBps: input.defaultMarginBps ?? 500,
        healthStatus: input.healthStatus ?? "UNKNOWN",
        lastSyncedAt: input.lastSyncedAt ?? null,
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: schema.supplier.code,
        set: updateSet,
      })
      .returning();

    return row!;
  }

  async listSuppliers(): Promise<SupplierRecord[]> {
    return this.db.select().from(schema.supplier).orderBy(asc(schema.supplier.code));
  }

  async getSupplierByCode(code: string): Promise<SupplierRecord | null> {
    const [row] = await this.db
      .select()
      .from(schema.supplier)
      .where(eq(schema.supplier.code, code))
      .limit(1);
    return row ?? null;
  }

  async createSyncRun(input: CreateSyncRunInput): Promise<SupplierSyncRunRecord> {
    const [row] = await this.db
      .insert(schema.supplierSyncRun)
      .values({
        id: randomUUID(),
        supplierCode: input.supplierCode,
        scope: input.scope,
        targetCategoryId: input.targetCategoryId ?? null,
        triggeredBy: input.triggeredBy,
        status: "RUNNING",
        startedAt: new Date(),
      })
      .returning();

    return mapSyncRunRow(row!);
  }

  async finishSyncRun(id: string, input: FinishSyncRunInput): Promise<SupplierSyncRunRecord> {
    const [row] = await this.db
      .update(schema.supplierSyncRun)
      .set({
        status: input.status,
        productsUpserted: input.productsUpserted,
        offersUpserted: input.offersUpserted,
        offersDeactivated: input.offersDeactivated,
        errorMessage: input.errorMessage ?? null,
        finishedAt: input.finishedAt,
      })
      .where(eq(schema.supplierSyncRun.id, id))
      .returning();

    return mapSyncRunRow(row!);
  }

  async listSyncRuns(supplierCode: string, limit = 20): Promise<SupplierSyncRunRecord[]> {
    const rows = await this.db
      .select()
      .from(schema.supplierSyncRun)
      .where(eq(schema.supplierSyncRun.supplierCode, supplierCode))
      .orderBy(desc(schema.supplierSyncRun.startedAt))
      .limit(limit);

    return rows.map(mapSyncRunRow);
  }

  async getExchangeRate(
    baseCurrency: string,
    quoteCurrency: CurrencyCode,
  ): Promise<ExchangeRateRecord | null> {
    const [row] = await this.db
      .select()
      .from(schema.exchangeRate)
      .where(
        and(
          eq(schema.exchangeRate.baseCurrency, baseCurrency),
          eq(schema.exchangeRate.quoteCurrency, quoteCurrency),
        ),
      )
      .limit(1);

    return row ? mapExchangeRateRow(row) : null;
  }

  async listExchangeRates(): Promise<ExchangeRateRecord[]> {
    const rows = await this.db
      .select()
      .from(schema.exchangeRate)
      .orderBy(asc(schema.exchangeRate.quoteCurrency));
    return rows.map(mapExchangeRateRow);
  }

  async upsertExchangeRate(input: UpsertExchangeRateInput): Promise<ExchangeRateRecord> {
    const now = new Date();
    const [row] = await this.db
      .insert(schema.exchangeRate)
      .values({
        id: randomUUID(),
        baseCurrency: input.baseCurrency,
        quoteCurrency: input.quoteCurrency,
        rateScaled4: input.rateScaled4,
        roundingStepMinor: input.roundingStepMinor,
        updatedBy: input.updatedBy ?? null,
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [schema.exchangeRate.baseCurrency, schema.exchangeRate.quoteCurrency],
        set: {
          rateScaled4: input.rateScaled4,
          roundingStepMinor: input.roundingStepMinor,
          updatedBy: input.updatedBy ?? null,
          updatedAt: now,
        },
      })
      .returning();

    return mapExchangeRateRow(row!);
  }

  private async resolveUniqueSlug(
    desiredSlug: string,
    supplierCode: string,
    externalCategoryId: string,
  ): Promise<string> {
    const base = desiredSlug || slugify(externalCategoryId) || "game";
    const candidates = [
      base,
      `${base}-${slugify(externalCategoryId)}`,
      `${base}-${slugify(supplierCode)}-${slugify(externalCategoryId)}`,
    ];

    for (const candidate of candidates) {
      const [existing] = await this.db
        .select({ id: schema.catalogProduct.id })
        .from(schema.catalogProduct)
        .where(eq(schema.catalogProduct.slug, candidate))
        .limit(1);
      if (!existing) {
        return candidate;
      }
    }

    return `${base}-${randomUUID().slice(0, 8)}`;
  }

  async upsertSyncedProduct(input: UpsertSyncedProductInput): Promise<CatalogProductRecord> {
    const existing = await this.getProductByExternalCategory(
      input.primarySupplierCode,
      input.externalCategoryId,
    );

    if (existing) {
      // Never overwrite admin-curated customName, customImageUrl, isPublished, isFeatured, defaultMarginBps, sortOrder, or slug.
      const updateSet: Partial<typeof schema.catalogProduct.$inferInsert> = {
        productType: input.productType,
        brand: input.brand,
        name: input.name,
        region: input.region,
        deliveryMode: input.deliveryMode,
        supplierActive: true,
        syncedAt: input.syncedAt,
        updatedAt: input.syncedAt,
      };
      if (input.imageUrl !== undefined) {
        updateSet.imageUrl = input.imageUrl;
      }
      if (input.note !== undefined && input.note !== null) {
        updateSet.note = input.note;
      }
      if (input.inputFields !== undefined) {
        updateSet.inputFields = input.inputFields;
      }

      const [updated] = await this.db
        .update(schema.catalogProduct)
        .set(updateSet)
        .where(eq(schema.catalogProduct.id, existing.id))
        .returning();

      return mapProductRow(updated!);
    }

    const uniqueSlug = await this.resolveUniqueSlug(
      input.slug,
      input.primarySupplierCode,
      input.externalCategoryId,
    );

    const [inserted] = await this.db
      .insert(schema.catalogProduct)
      .values({
        id: randomUUID(),
        slug: uniqueSlug,
        productType: input.productType,
        brand: input.brand,
        name: input.name,
        region: input.region,
        deliveryMode: input.deliveryMode,
        note: input.note ?? null,
        imageUrl: input.imageUrl ?? null,
        inputFields: input.inputFields ?? [],
        primarySupplierCode: input.primarySupplierCode,
        externalCategoryId: input.externalCategoryId,
        isPublished: input.isPublishedIfNew,
        isFeatured: false,
        supplierActive: true,
        sortOrder: 0,
        syncedAt: input.syncedAt,
        createdAt: input.syncedAt,
        updatedAt: input.syncedAt,
      })
      .returning();

    return mapProductRow(inserted!);
  }

  async markMissingSupplierProductsInactive(
    supplierCode: string,
    activeExternalCategoryIds: string[],
    syncedAt: Date,
  ): Promise<number> {
    if (activeExternalCategoryIds.length === 0) {
      return 0;
    }

    const updated = await this.db
      .update(schema.catalogProduct)
      .set({
        supplierActive: false,
        updatedAt: syncedAt,
      })
      .where(
        and(
          eq(schema.catalogProduct.primarySupplierCode, supplierCode),
          eq(schema.catalogProduct.supplierActive, true),
          notInArray(schema.catalogProduct.externalCategoryId, activeExternalCategoryIds),
        ),
      )
      .returning({ id: schema.catalogProduct.id });

    return updated.length;
  }

  async upsertSyncedOffers(
    productId: string,
    supplierCode: string,
    offers: UpsertSyncedOfferItem[],
    syncedAt: Date,
  ): Promise<UpsertSyncedOffersResult> {
    return this.db.transaction(async (tx) => {
      for (const offer of offers) {
        await tx
          .insert(schema.catalogOffer)
          .values({
            id: randomUUID(),
            productId,
            supplierCode,
            externalOfferId: offer.externalOfferId,
            name: offer.name,
            supplierCostUsd4: offer.costUsd4,
            stock: offer.stock,
            minQuantity: offer.minQuantity,
            maxQuantity: offer.maxQuantity,
            isPublished: true,
            supplierActive: true,
            sortOrder: 0,
            syncedAt,
            createdAt: syncedAt,
            updatedAt: syncedAt,
          })
          .onConflictDoUpdate({
            target: [
              schema.catalogOffer.productId,
              schema.catalogOffer.supplierCode,
              schema.catalogOffer.externalOfferId,
            ],
            set: {
              // Preserves admin overrides: customName, marginBpsOverride, fixedSellingPriceMinor, fixedSellingCurrency, isPublished, sortOrder.
              name: offer.name,
              supplierCostUsd4: offer.costUsd4,
              stock: offer.stock,
              minQuantity: offer.minQuantity,
              maxQuantity: offer.maxQuantity,
              supplierActive: true,
              syncedAt,
              updatedAt: syncedAt,
            },
          });
      }

      const activeOfferIds = offers.map((offer) => offer.externalOfferId);
      const deactivateFilter =
        activeOfferIds.length > 0
          ? and(
              eq(schema.catalogOffer.productId, productId),
              eq(schema.catalogOffer.supplierCode, supplierCode),
              eq(schema.catalogOffer.supplierActive, true),
              notInArray(schema.catalogOffer.externalOfferId, activeOfferIds),
            )
          : and(
              eq(schema.catalogOffer.productId, productId),
              eq(schema.catalogOffer.supplierCode, supplierCode),
              eq(schema.catalogOffer.supplierActive, true),
            );

      const deactivated = await tx
        .update(schema.catalogOffer)
        .set({
          supplierActive: false,
          updatedAt: syncedAt,
        })
        .where(deactivateFilter)
        .returning({ id: schema.catalogOffer.id });

      return {
        offersUpserted: offers.length,
        offersDeactivated: deactivated.length,
      };
    });
  }

  private async attachOffersAndSuppliers(
    products: (typeof schema.catalogProduct.$inferSelect)[],
  ): Promise<CatalogProductWithOffers[]> {
    if (products.length === 0) {
      return [];
    }

    const productIds = products.map((p) => p.id);
    const supplierCodes = Array.from(new Set(products.map((p) => p.primarySupplierCode)));

    const [offerRows, supplierRows] = await Promise.all([
      this.db
        .select()
        .from(schema.catalogOffer)
        .where(inArray(schema.catalogOffer.productId, productIds))
        .orderBy(asc(schema.catalogOffer.sortOrder), asc(schema.catalogOffer.supplierCostUsd4)),
      this.db.select().from(schema.supplier).where(inArray(schema.supplier.code, supplierCodes)),
    ]);

    const offersByProduct = new Map<string, CatalogOfferRecord[]>();
    for (const row of offerRows) {
      const list = offersByProduct.get(row.productId) ?? [];
      list.push(mapOfferRow(row));
      offersByProduct.set(row.productId, list);
    }

    const marginBySupplier = new Map<string, number>();
    for (const s of supplierRows) {
      marginBySupplier.set(s.code, s.defaultMarginBps);
    }

    return products.map((product) => ({
      product: mapProductRow(product),
      offers: offersByProduct.get(product.id) ?? [],
      supplierDefaultMarginBps: marginBySupplier.get(product.primarySupplierCode) ?? 500,
    }));
  }

  async listPublicProducts(query: ListPublicProductsQuery): Promise<PaginatedCatalogResult> {
    const conditions = [
      eq(schema.catalogProduct.isPublished, true),
      eq(schema.catalogProduct.supplierActive, true),
    ];

    if (query.productType) {
      conditions.push(eq(schema.catalogProduct.productType, query.productType));
    }
    if (query.brand) {
      conditions.push(eq(schema.catalogProduct.brand, query.brand));
    }
    if (query.region) {
      conditions.push(eq(schema.catalogProduct.region, query.region));
    }
    if (query.featured !== undefined) {
      conditions.push(eq(schema.catalogProduct.isFeatured, query.featured));
    }
    if (query.q) {
      const pattern = `%${query.q}%`;
      conditions.push(
        or(
          ilike(schema.catalogProduct.name, pattern),
          ilike(schema.catalogProduct.customName, pattern),
          ilike(schema.catalogProduct.brand, pattern),
        )!,
      );
    }

    const whereClause = and(...conditions);
    const offset = (query.page - 1) * query.pageSize;

    const [[countRow], rows] = await Promise.all([
      this.db.select({ total: count() }).from(schema.catalogProduct).where(whereClause),
      this.db
        .select()
        .from(schema.catalogProduct)
        .where(whereClause)
        .orderBy(asc(schema.catalogProduct.sortOrder), asc(schema.catalogProduct.name))
        .limit(query.pageSize)
        .offset(offset),
    ]);

    return {
      items: await this.attachOffersAndSuppliers(rows),
      total: countRow?.total ?? 0,
    };
  }

  async getPublicProductBySlug(slug: string): Promise<CatalogProductWithOffers | null> {
    const [row] = await this.db
      .select()
      .from(schema.catalogProduct)
      .where(
        and(
          eq(schema.catalogProduct.slug, slug),
          eq(schema.catalogProduct.isPublished, true),
          eq(schema.catalogProduct.supplierActive, true),
        ),
      )
      .limit(1);

    if (!row) {
      return null;
    }

    const [attached] = await this.attachOffersAndSuppliers([row]);
    return attached ?? null;
  }

  async listAdminProducts(query: ListAdminProductsQuery): Promise<PaginatedCatalogResult> {
    const conditions = [];

    if (query.productType) {
      conditions.push(eq(schema.catalogProduct.productType, query.productType));
    }
    if (query.supplierCode) {
      conditions.push(eq(schema.catalogProduct.primarySupplierCode, query.supplierCode));
    }
    if (query.isPublished !== undefined) {
      conditions.push(eq(schema.catalogProduct.isPublished, query.isPublished));
    }
    if (query.supplierActive !== undefined) {
      conditions.push(eq(schema.catalogProduct.supplierActive, query.supplierActive));
    }
    if (query.q) {
      const pattern = `%${query.q}%`;
      conditions.push(
        or(
          ilike(schema.catalogProduct.name, pattern),
          ilike(schema.catalogProduct.customName, pattern),
          ilike(schema.catalogProduct.brand, pattern),
          ilike(schema.catalogProduct.externalCategoryId, pattern),
        )!,
      );
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
    const offset = (query.page - 1) * query.pageSize;

    const [[countRow], rows] = await Promise.all([
      this.db.select({ total: count() }).from(schema.catalogProduct).where(whereClause),
      this.db
        .select()
        .from(schema.catalogProduct)
        .where(whereClause)
        .orderBy(asc(schema.catalogProduct.sortOrder), asc(schema.catalogProduct.name))
        .limit(query.pageSize)
        .offset(offset),
    ]);

    return {
      items: await this.attachOffersAndSuppliers(rows),
      total: countRow?.total ?? 0,
    };
  }

  async getProductById(id: string): Promise<CatalogProductWithOffers | null> {
    const [row] = await this.db
      .select()
      .from(schema.catalogProduct)
      .where(eq(schema.catalogProduct.id, id))
      .limit(1);

    if (!row) return null;
    const [attached] = await this.attachOffersAndSuppliers([row]);
    return attached ?? null;
  }

  async getProductByExternalCategory(
    supplierCode: string,
    externalCategoryId: string,
  ): Promise<CatalogProductRecord | null> {
    const [row] = await this.db
      .select()
      .from(schema.catalogProduct)
      .where(
        and(
          eq(schema.catalogProduct.primarySupplierCode, supplierCode),
          eq(schema.catalogProduct.externalCategoryId, externalCategoryId),
        ),
      )
      .limit(1);

    return row ? mapProductRow(row) : null;
  }

  async listPublishedProductsBySupplier(supplierCode: string): Promise<CatalogProductRecord[]> {
    const rows = await this.db
      .select()
      .from(schema.catalogProduct)
      .where(
        and(
          eq(schema.catalogProduct.primarySupplierCode, supplierCode),
          eq(schema.catalogProduct.isPublished, true),
          eq(schema.catalogProduct.supplierActive, true),
        ),
      )
      .orderBy(asc(schema.catalogProduct.sortOrder), asc(schema.catalogProduct.name));

    return rows.map(mapProductRow);
  }

  async updateAdminProduct(
    id: string,
    patch: UpdateAdminProductBody,
  ): Promise<CatalogProductWithOffers | null> {
    const [updated] = await this.db
      .update(schema.catalogProduct)
      .set({
        ...(patch.customName !== undefined ? { customName: patch.customName } : {}),
        ...(patch.customImageUrl !== undefined ? { customImageUrl: patch.customImageUrl } : {}),
        ...(patch.note !== undefined ? { note: patch.note } : {}),
        ...(patch.defaultMarginBps !== undefined
          ? { defaultMarginBps: patch.defaultMarginBps }
          : {}),
        ...(patch.isFeatured !== undefined ? { isFeatured: patch.isFeatured } : {}),
        ...(patch.isPublished !== undefined ? { isPublished: patch.isPublished } : {}),
        ...(patch.sortOrder !== undefined ? { sortOrder: patch.sortOrder } : {}),
        updatedAt: new Date(),
      })
      .where(eq(schema.catalogProduct.id, id))
      .returning();

    if (!updated) return null;
    const [attached] = await this.attachOffersAndSuppliers([updated]);
    return attached ?? null;
  }

  async getOfferById(id: string): Promise<CatalogOfferRecord | null> {
    const [row] = await this.db
      .select()
      .from(schema.catalogOffer)
      .where(eq(schema.catalogOffer.id, id))
      .limit(1);
    return row ? mapOfferRow(row) : null;
  }

  async updateAdminOffer(
    id: string,
    patch: UpdateAdminOfferBody,
  ): Promise<CatalogOfferRecord | null> {
    const [updated] = await this.db
      .update(schema.catalogOffer)
      .set({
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
      })
      .where(eq(schema.catalogOffer.id, id))
      .returning();

    return updated ? mapOfferRow(updated) : null;
  }
}
