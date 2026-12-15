import {
  SupplierAdapterError,
  SupplierNotFoundError,
  type SupplierAdapter,
  type SupplierRegistry,
} from "@orinth/suppliers";
import type { SupplierSyncRunDto, SyncScope, SyncTriggerSource } from "@orinth/types";
import { DomainError, NotFoundError, SupplierIntegrationError, ValidationError } from "../errors";
import type { CatalogRepository, SupplierSyncRunRecord } from "../repositories/catalog.repository";
import type { MediaService } from "../storage/media.service";
import { buildProductSlug, slugify } from "../utils/slug";

export interface CatalogSyncServiceDeps {
  repo: CatalogRepository;
  suppliers: SupplierRegistry;
  mediaService?: MediaService;
  defaultMarginBps?: number;
  delayBetweenCategoryCallsMs?: number;
  minDailyQuotaReserve?: number;
  sleepFn?: (ms: number) => Promise<void>;
}

export interface SyncCatalogInput {
  supplierCode: string;
  scope: SyncScope;
  externalCategoryId?: string;
  triggeredBy: SyncTriggerSource;
  autoPublishNew?: boolean;
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

export function mapSyncRunToDto(run: SupplierSyncRunRecord): SupplierSyncRunDto {
  return {
    id: run.id,
    supplierCode: run.supplierCode,
    scope: run.scope,
    targetCategoryId: run.targetCategoryId,
    triggeredBy: run.triggeredBy,
    status: run.status,
    productsUpserted: run.productsUpserted,
    offersUpserted: run.offersUpserted,
    offersDeactivated: run.offersDeactivated,
    errorMessage: run.errorMessage,
    startedAt: run.startedAt.toISOString(),
    finishedAt: run.finishedAt ? run.finishedAt.toISOString() : null,
  };
}

export class CatalogSyncService {
  private readonly defaultMarginBps: number;
  private readonly configuredDelayMs?: number;
  private readonly minDailyQuotaReserve: number;
  private readonly sleepFn: (ms: number) => Promise<void>;

  constructor(private readonly deps: CatalogSyncServiceDeps) {
    this.defaultMarginBps = deps.defaultMarginBps ?? 500;
    this.configuredDelayMs = deps.delayBetweenCategoryCallsMs;
    this.minDailyQuotaReserve = deps.minDailyQuotaReserve ?? 50;
    this.sleepFn = deps.sleepFn ?? defaultSleep;
  }

  private async resolveMirroredImageUrl(params: {
    remoteUrl: string | null | undefined;
    existingImageUrl: string | null | undefined;
    supplierCode: string;
    externalCategoryId: string;
    mirrorCache: Map<string, Promise<string | null>>;
  }): Promise<string | null> {
    const mediaService = this.deps.mediaService;
    if (!mediaService) {
      return params.remoteUrl ?? params.existingImageUrl ?? null;
    }

    const ownFallback =
      params.existingImageUrl && mediaService.isOwnPublicUrl(params.existingImageUrl)
        ? params.existingImageUrl
        : null;

    // Preserve existing Orinth-hosted cover (already mirrored or admin custom upload)
    if (ownFallback) {
      return ownFallback;
    }

    if (!params.remoteUrl) {
      return null;
    }

    if (mediaService.isOwnPublicUrl(params.remoteUrl)) {
      return params.remoteUrl;
    }

    let mirrorPromise = params.mirrorCache.get(params.remoteUrl);
    if (!mirrorPromise) {
      // Never leak supplier names into public white-label media filenames
      const filenameHint = slugify(params.externalCategoryId) || "cover";
      mirrorPromise = mediaService
        .mirrorRemoteImage({
          remoteUrl: params.remoteUrl,
          folder: "games",
          filenameHint,
        })
        .then((result) => result.url)
        .catch((error: unknown) => {
          console.warn(
            `[CatalogSyncService] Failed to mirror cover image for ${params.supplierCode}:${params.externalCategoryId}:`,
            error instanceof Error ? error.message : error,
          );
          return null;
        });
      params.mirrorCache.set(params.remoteUrl, mirrorPromise);
    }

    const mirroredUrl = await mirrorPromise;
    return mirroredUrl ?? ownFallback;
  }

  async syncCatalog(input: SyncCatalogInput): Promise<SupplierSyncRunDto> {
    let adapter: SupplierAdapter;
    try {
      adapter = this.deps.suppliers.get(input.supplierCode);
    } catch (error) {
      if (error instanceof SupplierNotFoundError) {
        throw new NotFoundError(error.message, { supplierCode: input.supplierCode });
      }
      throw error;
    }

    if (input.scope === "CATEGORY_OFFERS" && !input.externalCategoryId) {
      throw new ValidationError("externalCategoryId is required when scope is CATEGORY_OFFERS");
    }

    await this.deps.repo.upsertSupplier({
      code: adapter.code,
      name: adapter.name,
      defaultMarginBps: this.defaultMarginBps,
    });

    const syncRun = await this.deps.repo.createSyncRun({
      supplierCode: adapter.code,
      scope: input.scope,
      targetCategoryId: input.externalCategoryId ?? null,
      triggeredBy: input.triggeredBy,
    });

    let productsUpserted = 0;
    let offersUpserted = 0;
    let offersDeactivated = 0;
    const mirrorCache = new Map<string, Promise<string | null>>();

    try {
      const now = new Date();

      if (input.scope === "BRANDS") {
        const categories = await adapter.listCatalogCategories();
        const activeIds = categories.map((cat) => cat.externalCategoryId);

        // Preload existing products for this supplier in 1 query instead of N round-trips
        const existingProducts = await this.deps.repo.listProductsBySupplier(adapter.code);
        const existingByCategoryId = new Map(
          existingProducts.map((product) => [product.externalCategoryId, product]),
        );

        const resolvedImages = new Map<string, string | null>();
        if (this.deps.mediaService) {
          const BRAND_MIRROR_CONCURRENCY = 12;
          for (let i = 0; i < categories.length; i += BRAND_MIRROR_CONCURRENCY) {
            const batch = categories.slice(i, i + BRAND_MIRROR_CONCURRENCY);
            await Promise.all(
              batch.map(async (cat) => {
                const existing = existingByCategoryId.get(cat.externalCategoryId);
                const resolved = await this.resolveMirroredImageUrl({
                  remoteUrl: cat.imageUrl,
                  existingImageUrl: existing?.imageUrl ?? null,
                  supplierCode: adapter.code,
                  externalCategoryId: cat.externalCategoryId,
                  mirrorCache,
                });
                resolvedImages.set(cat.externalCategoryId, resolved);
              }),
            );
          }
        }

        const batchInputs = categories.map((cat) => ({
          slug: buildProductSlug(cat.name, cat.region, cat.externalCategoryId),
          productType: cat.productType,
          brand: cat.brand,
          name: cat.name,
          region: cat.region,
          deliveryMode: cat.deliveryMode,
          note: cat.note,
          imageUrl: this.deps.mediaService
            ? (resolvedImages.get(cat.externalCategoryId) ?? null)
            : (cat.imageUrl ?? null),
          primarySupplierCode: adapter.code,
          externalCategoryId: cat.externalCategoryId,
          isPublishedIfNew: input.autoPublishNew ?? false,
          syncedAt: now,
        }));

        productsUpserted = await this.deps.repo.upsertSyncedProductsBatch(batchInputs);

        if (activeIds.length > 0) {
          await this.deps.repo.markMissingSupplierProductsInactive(adapter.code, activeIds, now);
        }
      } else if (input.scope === "CATEGORY_OFFERS") {
        const result = await this.syncSingleCategoryOffers(
          adapter,
          input.externalCategoryId!,
          input.autoPublishNew ?? false,
          now,
          mirrorCache,
        );
        productsUpserted += 1;
        offersUpserted += result.offersUpserted;
        offersDeactivated += result.offersDeactivated;
      } else {
        const publishedProducts = await this.deps.repo.listPublishedProductsBySupplier(
          adapter.code,
        );
        const delayMs = this.configuredDelayMs ?? (adapter.code === "mock" ? 0 : 2200);

        for (let idx = 0; idx < publishedProducts.length; idx += 1) {
          const product = publishedProducts[idx]!;
          const limitSnapshot = adapter.getRateLimitSnapshot?.();
          if (
            limitSnapshot?.remainingDay !== null &&
            limitSnapshot?.remainingDay !== undefined &&
            limitSnapshot.remainingDay <= this.minDailyQuotaReserve
          ) {
            throw new SupplierIntegrationError(
              `Daily supplier quota reserve reached (remainingDay=${limitSnapshot.remainingDay}, reserve=${this.minDailyQuotaReserve})`,
              { supplierCode: adapter.code, remainingDay: limitSnapshot.remainingDay },
            );
          }

          if (idx > 0 && delayMs > 0) {
            await this.sleepFn(delayMs);
          }

          const result = await this.syncSingleCategoryOffers(
            adapter,
            product.externalCategoryId,
            false,
            new Date(),
            mirrorCache,
          );
          productsUpserted += 1;
          offersUpserted += result.offersUpserted;
          offersDeactivated += result.offersDeactivated;
        }
      }

      const finishedAt = new Date();
      await this.deps.repo.upsertSupplier({
        code: adapter.code,
        name: adapter.name,
        healthStatus: "HEALTHY",
        lastSyncedAt: finishedAt,
      });

      const completed = await this.deps.repo.finishSyncRun(syncRun.id, {
        status: "COMPLETED",
        productsUpserted,
        offersUpserted,
        offersDeactivated,
        finishedAt,
      });

      return mapSyncRunToDto(completed);
    } catch (error) {
      const finishedAt = new Date();
      const message = error instanceof Error ? error.message : "Unknown catalog sync error";

      await this.deps.repo.finishSyncRun(syncRun.id, {
        status: "FAILED",
        productsUpserted,
        offersUpserted,
        offersDeactivated,
        errorMessage: message,
        finishedAt,
      });

      if (error instanceof DomainError) {
        throw error;
      }
      if (error instanceof SupplierAdapterError) {
        throw new SupplierIntegrationError(error.message, {
          supplierCode: error.supplierCode,
          httpStatus: error.httpStatus,
          retryable: error.retryable,
        });
      }
      throw new SupplierIntegrationError(message, { supplierCode: adapter.code });
    }
  }

  private async syncSingleCategoryOffers(
    adapter: SupplierAdapter,
    externalCategoryId: string,
    autoPublishNew: boolean,
    syncedAt: Date,
    mirrorCache: Map<string, Promise<string | null>>,
  ) {
    const existing = await this.deps.repo.getProductByExternalCategory(
      adapter.code,
      externalCategoryId,
    );
    const details = await adapter.getCategoryOffers(
      externalCategoryId,
      existing?.productType ?? "GAME_TOPUP",
    );

    const resolvedImageUrl = await this.resolveMirroredImageUrl({
      remoteUrl: details.imageUrl,
      existingImageUrl: existing?.imageUrl ?? null,
      supplierCode: adapter.code,
      externalCategoryId,
      mirrorCache,
    });

    const product = await this.deps.repo.upsertSyncedProduct({
      slug:
        existing?.slug ??
        buildProductSlug(details.name, existing?.region ?? "GLOBAL", externalCategoryId),
      productType: existing?.productType ?? "GAME_TOPUP",
      brand: existing?.brand ?? details.name,
      name: details.name,
      region: existing?.region ?? "GLOBAL",
      deliveryMode: existing?.deliveryMode ?? "INSTANT",
      note: details.note,
      imageUrl: resolvedImageUrl,
      inputFields: details.inputFields,
      primarySupplierCode: adapter.code,
      externalCategoryId,
      isPublishedIfNew: autoPublishNew,
      syncedAt,
    });

    return this.deps.repo.upsertSyncedOffers(
      product.id,
      adapter.code,
      details.offers.map((offer) => ({
        externalOfferId: offer.externalOfferId,
        name: offer.name,
        costUsd4: offer.costUsd4,
        stock: offer.stock,
        minQuantity: offer.minQuantity,
        maxQuantity: offer.maxQuantity,
      })),
      syncedAt,
    );
  }
}
