import type { SupplierRegistry } from "@orinth/suppliers";
import {
  DEFAULT_CURRENCY_ROUNDING_STEPS,
  type AdminOfferDto,
  type AdminProductDto,
  type BulkUpdateOfferVisibilityBody,
  type CurrencyCode,
  type ExchangeRateDto,
  type ListAdminProductsQuery,
  type ListPublicProductsQuery,
  type Money,
  type PaginatedResponse,
  type PublicOfferDto,
  type PublicProductDetailDto,
  type PublicProductSummaryDto,
  type SupplierSummaryDto,
  type SupplierSyncRunDto,
  type UpdateAdminOfferBody,
  type UpdateAdminProductBody,
  type UpsertExchangeRateBody,
} from "@orinth/types";
import { NotFoundError, ValidationError } from "../errors";
import { resolveOfferGroup } from "../utils/offer-group";
import type {
  CatalogOfferRecord,
  CatalogProductWithOffers,
  CatalogRepository,
  ExchangeRateRecord,
} from "../repositories/catalog.repository";
import { mapSyncRunToDto } from "./catalog-sync.service";
import { resolveOfferPrice } from "./pricing.service";

export interface CatalogServiceDeps {
  repo: CatalogRepository;
  suppliers: SupplierRegistry;
  defaultCurrency?: CurrencyCode;
  defaultMarginBps?: number;
}

interface EffectiveExchangeRate {
  rateScaled4: number;
  roundingStepMinor: number;
}

function mapAdminOfferToDto(offer: CatalogOfferRecord): AdminOfferDto {
  const displayName = offer.customName ?? offer.name;
  return {
    id: offer.id,
    productId: offer.productId,
    supplierCode: offer.supplierCode,
    externalOfferId: offer.externalOfferId,
    name: offer.name,
    customName: offer.customName,
    displayName,
    groupName: offer.groupName,
    resolvedGroup: resolveOfferGroup(displayName, offer.groupName),
    supplierCostUsd4: offer.supplierCostUsd4,
    marginBpsOverride: offer.marginBpsOverride,
    fixedSellingPriceMinor: offer.fixedSellingPriceMinor,
    fixedSellingCurrency: offer.fixedSellingCurrency,
    stock: offer.stock,
    minQuantity: offer.minQuantity,
    maxQuantity: offer.maxQuantity,
    isPublished: offer.isPublished,
    supplierActive: offer.supplierActive,
    sortOrder: offer.sortOrder,
    syncedAt: offer.syncedAt ? offer.syncedAt.toISOString() : null,
  };
}

function mapAdminProductToDto(
  entry: CatalogProductWithOffers,
  includeOffers = true,
): AdminProductDto {
  const { product, offers } = entry;
  return {
    id: product.id,
    slug: product.slug,
    productType: product.productType,
    brand: product.brand,
    name: product.name,
    customName: product.customName,
    displayName: product.customName ?? product.name,
    region: product.region,
    deliveryMode: product.deliveryMode,
    note: product.note,
    imageUrl: product.imageUrl,
    customImageUrl: product.customImageUrl,
    resolvedImageUrl: product.customImageUrl ?? product.imageUrl,
    inputFields: product.inputFields,
    primarySupplierCode: product.primarySupplierCode,
    externalCategoryId: product.externalCategoryId,
    defaultMarginBps: product.defaultMarginBps,
    isFeatured: product.isFeatured,
    isPublished: product.isPublished,
    supplierActive: product.supplierActive,
    sortOrder: product.sortOrder,
    syncedAt: product.syncedAt ? product.syncedAt.toISOString() : null,
    ...(includeOffers ? { offers: offers.map(mapAdminOfferToDto) } : {}),
  };
}

function mapExchangeRateToDto(rate: ExchangeRateRecord): ExchangeRateDto {
  return {
    id: rate.id,
    baseCurrency: rate.baseCurrency,
    quoteCurrency: rate.quoteCurrency,
    rateScaled4: rate.rateScaled4,
    roundingStepMinor: rate.roundingStepMinor,
    updatedBy: rate.updatedBy,
    updatedAt: rate.updatedAt.toISOString(),
  };
}

export class CatalogService {
  private readonly defaultCurrency: CurrencyCode;
  private readonly defaultMarginBps: number;

  constructor(private readonly deps: CatalogServiceDeps) {
    this.defaultCurrency = deps.defaultCurrency ?? "MMK";
    this.defaultMarginBps = deps.defaultMarginBps ?? 500;
  }

  private async resolveEffectiveExchangeRate(
    currency: CurrencyCode,
  ): Promise<EffectiveExchangeRate> {
    const existing = await this.deps.repo.getExchangeRate("USD", currency);
    if (existing) {
      return {
        rateScaled4: existing.rateScaled4,
        roundingStepMinor: existing.roundingStepMinor,
      };
    }

    if (currency === "USD") {
      return {
        rateScaled4: 10_000,
        roundingStepMinor: DEFAULT_CURRENCY_ROUNDING_STEPS.USD,
      };
    }

    throw new ValidationError(
      `Exchange rate USD -> ${currency} is not configured yet. Configure it in Admin exchange rates first.`,
      { currency },
    );
  }

  private buildPublicOffers(
    entry: CatalogProductWithOffers,
    currency: CurrencyCode,
    rate: EffectiveExchangeRate,
  ): PublicOfferDto[] {
    const supplierMargin = entry.supplierDefaultMarginBps ?? this.defaultMarginBps;

    const mapped = entry.offers
      .filter((offer) => offer.isPublished && offer.supplierActive)
      .map((offer) => {
        const resolved = resolveOfferPrice({
          costUsd4: offer.supplierCostUsd4,
          targetCurrency: currency,
          exchangeRateScaled4: rate.rateScaled4,
          roundingStepMinor: rate.roundingStepMinor,
          fixedSellingPriceMinor: offer.fixedSellingPriceMinor,
          fixedSellingCurrency: offer.fixedSellingCurrency,
          offerMarginBpsOverride: offer.marginBpsOverride,
          productDefaultMarginBps: entry.product.defaultMarginBps,
          supplierDefaultMarginBps: supplierMargin,
        });

        const offerName = offer.customName ?? offer.name;

        return {
          sortOrder: offer.sortOrder,
          dto: {
            id: offer.id,
            name: offerName,
            group: resolveOfferGroup(offerName, offer.groupName),
            price: resolved.price,
            stock: offer.stock,
            minQuantity: offer.minQuantity,
            maxQuantity: offer.maxQuantity,
          } satisfies PublicOfferDto,
        };
      });

    mapped.sort((a, b) => {
      if (a.sortOrder !== b.sortOrder) {
        return a.sortOrder - b.sortOrder;
      }
      return a.dto.price.amountMinor - b.dto.price.amountMinor;
    });

    return mapped.map((item) => item.dto);
  }

  private mapPublicSummary(
    entry: CatalogProductWithOffers,
    currency: CurrencyCode,
    rate: EffectiveExchangeRate,
  ): PublicProductSummaryDto {
    const publicOffers = this.buildPublicOffers(entry, currency, rate);
    let startingPrice: Money | null = null;
    for (const offer of publicOffers) {
      if (!startingPrice || offer.price.amountMinor < startingPrice.amountMinor) {
        startingPrice = offer.price;
      }
    }

    const { product } = entry;
    return {
      id: product.id,
      slug: product.slug,
      productType: product.productType,
      brand: product.brand,
      name: product.customName ?? product.name,
      region: product.region,
      deliveryMode: product.deliveryMode,
      imageUrl: product.customImageUrl ?? product.imageUrl,
      isFeatured: product.isFeatured,
      startingPrice,
      offerCount: publicOffers.length,
    };
  }

  async listPublicProducts(
    query: ListPublicProductsQuery,
  ): Promise<PaginatedResponse<PublicProductSummaryDto>> {
    const targetCurrency = query.currency ?? this.defaultCurrency;
    const rate = await this.resolveEffectiveExchangeRate(targetCurrency);
    const { items, total } = await this.deps.repo.listPublicProducts(query);

    return {
      items: items.map((entry) => this.mapPublicSummary(entry, targetCurrency, rate)),
      page: query.page,
      pageSize: query.pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
    };
  }

  async getPublicProductBySlug(
    slug: string,
    currency?: CurrencyCode,
  ): Promise<PublicProductDetailDto> {
    const targetCurrency = currency ?? this.defaultCurrency;
    const entry = await this.deps.repo.getPublicProductBySlug(slug);
    if (!entry) {
      throw new NotFoundError(`Product "${slug}" was not found`, { slug });
    }

    const rate = await this.resolveEffectiveExchangeRate(targetCurrency);
    const offers = this.buildPublicOffers(entry, targetCurrency, rate);
    const summary = this.mapPublicSummary(entry, targetCurrency, rate);

    return {
      ...summary,
      note: entry.product.note,
      inputFields: entry.product.inputFields,
      offers,
    };
  }

  async listAdminProducts(
    query: ListAdminProductsQuery,
  ): Promise<PaginatedResponse<AdminProductDto>> {
    const { items, total } = await this.deps.repo.listAdminProducts(query);

    return {
      items: items.map((entry) => mapAdminProductToDto(entry, true)),
      page: query.page,
      pageSize: query.pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
    };
  }

  async updateAdminProduct(id: string, body: UpdateAdminProductBody): Promise<AdminProductDto> {
    const updated = await this.deps.repo.updateAdminProduct(id, body);
    if (!updated) {
      throw new NotFoundError(`Catalog product "${id}" not found`, { id });
    }
    return mapAdminProductToDto(updated, true);
  }

  async updateAdminOffer(id: string, body: UpdateAdminOfferBody): Promise<AdminOfferDto> {
    const existing = await this.deps.repo.getOfferById(id);
    if (!existing) {
      throw new NotFoundError(`Catalog offer "${id}" not found`, { id });
    }

    const nextFixedPrice =
      body.fixedSellingPriceMinor !== undefined
        ? body.fixedSellingPriceMinor
        : existing.fixedSellingPriceMinor;
    const nextFixedCurrency =
      body.fixedSellingCurrency !== undefined
        ? body.fixedSellingCurrency
        : existing.fixedSellingCurrency;

    if (nextFixedPrice !== null && nextFixedCurrency === null) {
      throw new ValidationError(
        "fixedSellingCurrency must be set whenever fixedSellingPriceMinor is present",
      );
    }

    const updated = await this.deps.repo.updateAdminOffer(id, body);
    if (!updated) {
      throw new NotFoundError(`Catalog offer "${id}" not found`, { id });
    }

    return mapAdminOfferToDto(updated);
  }

  async bulkUpdateProductOfferVisibility(
    productId: string,
    body: BulkUpdateOfferVisibilityBody,
  ): Promise<AdminProductDto> {
    const updated = await this.deps.repo.bulkUpdateOfferVisibility(
      productId,
      body.isPublished,
      body.offerIds,
    );
    if (!updated) {
      throw new NotFoundError(`Catalog product "${productId}" not found`, { id: productId });
    }
    return mapAdminProductToDto(updated, true);
  }

  async listSuppliers(checkHealth = false): Promise<SupplierSummaryDto[]> {
    const dbRows = await this.deps.repo.listSuppliers();
    const dbByCode = new Map(dbRows.map((row) => [row.code, row]));
    const codes = new Set<string>([
      ...dbRows.map((row) => row.code),
      ...this.deps.suppliers.list().map((adapter) => adapter.code),
    ]);

    const summaries: SupplierSummaryDto[] = [];

    for (const code of Array.from(codes).sort()) {
      const dbRow = dbByCode.get(code);
      const registered = this.deps.suppliers.has(code);
      const adapter = registered ? this.deps.suppliers.get(code) : null;

      let liveHealth: SupplierSummaryDto["liveHealth"];
      let balanceUsd4: number | undefined;

      if (checkHealth && adapter) {
        liveHealth = await adapter.checkHealth();
        if (liveHealth.healthy) {
          try {
            const balance = await adapter.getAccountBalance();
            balanceUsd4 = balance.balanceUsd4;
          } catch {
            // Balance fetch failure should not abort supplier listing
          }
        }
      }

      const rateLimit = adapter?.getRateLimitSnapshot?.() ?? null;

      summaries.push({
        code,
        name: dbRow?.name ?? adapter?.name ?? code,
        isEnabled: dbRow?.isEnabled ?? true,
        defaultMarginBps: dbRow?.defaultMarginBps ?? this.defaultMarginBps,
        healthStatus: liveHealth
          ? liveHealth.healthy
            ? "HEALTHY"
            : "UNHEALTHY"
          : (dbRow?.healthStatus ?? "UNKNOWN"),
        lastSyncedAt: dbRow?.lastSyncedAt ? dbRow.lastSyncedAt.toISOString() : null,
        registered,
        liveHealth,
        balanceUsd4,
        rateLimit,
      });
    }

    return summaries;
  }

  async listSyncRuns(supplierCode: string, limit = 20): Promise<SupplierSyncRunDto[]> {
    const runs = await this.deps.repo.listSyncRuns(supplierCode, limit);
    return runs.map(mapSyncRunToDto);
  }

  async listExchangeRates(): Promise<ExchangeRateDto[]> {
    const rates = await this.deps.repo.listExchangeRates();
    return rates.map(mapExchangeRateToDto);
  }

  async upsertExchangeRate(
    body: UpsertExchangeRateBody,
    updatedBy?: string,
  ): Promise<ExchangeRateDto> {
    const roundingStepMinor =
      body.roundingStepMinor ?? DEFAULT_CURRENCY_ROUNDING_STEPS[body.quoteCurrency];

    const record = await this.deps.repo.upsertExchangeRate({
      baseCurrency: body.baseCurrency,
      quoteCurrency: body.quoteCurrency,
      rateScaled4: body.rateScaled4,
      roundingStepMinor,
      updatedBy: updatedBy ?? null,
    });

    return mapExchangeRateToDto(record);
  }
}
