import { z } from "zod";
import { CurrencyCodeSchema, MoneySchema, PaginationQuerySchema } from "./common";
import {
  DeliveryModeSchema,
  ProductInputFieldSchema,
  ProductTypeSchema,
  SyncRunStatusSchema,
  SyncScopeSchema,
  SyncTriggerSourceSchema,
} from "./domain";

const booleanQuerySchema = z.enum(["true", "false"]).transform((value) => value === "true");

export const ListPublicProductsQuerySchema = PaginationQuerySchema.extend({
  q: z.string().trim().min(1).optional(),
  productType: ProductTypeSchema.optional(),
  brand: z.string().trim().min(1).optional(),
  region: z.string().trim().min(1).optional(),
  featured: booleanQuerySchema.optional(),
  currency: CurrencyCodeSchema.optional(),
});
export type ListPublicProductsQuery = z.infer<typeof ListPublicProductsQuerySchema>;

export const PublicOfferDtoSchema = z.object({
  id: z.string(),
  name: z.string(),
  group: z.string(),
  price: MoneySchema,
  stock: z.number().int().nullable(),
  minQuantity: z.number().int(),
  maxQuantity: z.number().int(),
});
export type PublicOfferDto = z.infer<typeof PublicOfferDtoSchema>;

export const PublicProductSummaryDtoSchema = z.object({
  id: z.string(),
  slug: z.string(),
  productType: ProductTypeSchema,
  brand: z.string(),
  name: z.string(),
  region: z.string(),
  deliveryMode: DeliveryModeSchema,
  imageUrl: z.string().nullable(),
  isFeatured: z.boolean(),
  startingPrice: MoneySchema.nullable(),
  offerCount: z.number().int(),
});
export type PublicProductSummaryDto = z.infer<typeof PublicProductSummaryDtoSchema>;

export const PublicProductDetailDtoSchema = PublicProductSummaryDtoSchema.extend({
  note: z.string().nullable(),
  inputFields: z.array(ProductInputFieldSchema),
  offers: z.array(PublicOfferDtoSchema),
});
export type PublicProductDetailDto = z.infer<typeof PublicProductDetailDtoSchema>;

export const ListAdminProductsQuerySchema = PaginationQuerySchema.extend({
  pageSize: z.coerce.number().int().min(1).max(500).default(50),
  q: z.string().trim().min(1).optional(),
  productType: ProductTypeSchema.optional(),
  supplierCode: z.string().trim().min(1).optional(),
  isPublished: booleanQuerySchema.optional(),
  supplierActive: booleanQuerySchema.optional(),
});
export type ListAdminProductsQuery = z.infer<typeof ListAdminProductsQuerySchema>;

export const AdminOfferDtoSchema = z.object({
  id: z.string(),
  productId: z.string(),
  supplierCode: z.string(),
  externalOfferId: z.string(),
  name: z.string(),
  customName: z.string().nullable(),
  displayName: z.string(),
  groupName: z.string().nullable(),
  resolvedGroup: z.string(),
  supplierCostUsd4: z.number().int().nonnegative(),
  marginBpsOverride: z.number().int().nullable(),
  fixedSellingPriceMinor: z.number().int().nonnegative().nullable(),
  fixedSellingCurrency: CurrencyCodeSchema.nullable(),
  stock: z.number().int().nullable(),
  minQuantity: z.number().int(),
  maxQuantity: z.number().int(),
  isPublished: z.boolean(),
  supplierActive: z.boolean(),
  sortOrder: z.number().int(),
  syncedAt: z.string().nullable(),
});
export type AdminOfferDto = z.infer<typeof AdminOfferDtoSchema>;

export const AdminProductDtoSchema = z.object({
  id: z.string(),
  slug: z.string(),
  productType: ProductTypeSchema,
  brand: z.string(),
  name: z.string(),
  customName: z.string().nullable(),
  displayName: z.string(),
  region: z.string(),
  deliveryMode: DeliveryModeSchema,
  note: z.string().nullable(),
  imageUrl: z.string().nullable(),
  customImageUrl: z.string().nullable(),
  resolvedImageUrl: z.string().nullable(),
  inputFields: z.array(ProductInputFieldSchema),
  primarySupplierCode: z.string(),
  externalCategoryId: z.string(),
  defaultMarginBps: z.number().int().nullable(),
  isFeatured: z.boolean(),
  isPublished: z.boolean(),
  supplierActive: z.boolean(),
  sortOrder: z.number().int(),
  syncedAt: z.string().nullable(),
  offers: z.array(AdminOfferDtoSchema).optional(),
});
export type AdminProductDto = z.infer<typeof AdminProductDtoSchema>;

export const UpdateAdminProductBodySchema = z
  .object({
    customName: z.string().trim().min(1).max(200).nullable().optional(),
    customImageUrl: z.string().trim().min(1).max(2000).nullable().optional(),
    note: z.string().max(4000).nullable().optional(),
    defaultMarginBps: z.number().int().min(0).max(50000).nullable().optional(),
    isFeatured: z.boolean().optional(),
    isPublished: z.boolean().optional(),
    sortOrder: z.number().int().min(-10000).max(100000).optional(),
  })
  .refine((value) => Object.values(value).some((v) => v !== undefined), {
    message: "At least one field must be provided for update",
  });
export type UpdateAdminProductBody = z.infer<typeof UpdateAdminProductBodySchema>;

export const UpdateAdminOfferBodySchema = z
  .object({
    customName: z.string().trim().min(1).max(200).nullable().optional(),
    groupName: z.string().trim().min(1).max(80).nullable().optional(),
    marginBpsOverride: z.number().int().min(0).max(50000).nullable().optional(),
    fixedSellingPriceMinor: z.number().int().nonnegative().nullable().optional(),
    fixedSellingCurrency: CurrencyCodeSchema.nullable().optional(),
    isPublished: z.boolean().optional(),
    sortOrder: z.number().int().min(-10000).max(100000).optional(),
  })
  .refine((value) => Object.values(value).some((v) => v !== undefined), {
    message: "At least one field must be provided for update",
  })
  .refine(
    (value) => {
      const hasPrice =
        value.fixedSellingPriceMinor !== undefined && value.fixedSellingPriceMinor !== null;
      const hasCurrency =
        value.fixedSellingCurrency !== undefined && value.fixedSellingCurrency !== null;
      if (hasPrice && !hasCurrency) return false;
      if (value.fixedSellingPriceMinor === null && hasCurrency) return false;
      return true;
    },
    {
      message:
        "fixedSellingCurrency is required when setting fixedSellingPriceMinor, and cannot be set when clearing fixedSellingPriceMinor",
    },
  );
export type UpdateAdminOfferBody = z.infer<typeof UpdateAdminOfferBodySchema>;

export const BulkUpdateOfferVisibilityBodySchema = z.object({
  isPublished: z.boolean(),
  offerIds: z.array(z.string().min(1)).min(1).max(500).optional(),
});
export type BulkUpdateOfferVisibilityBody = z.infer<typeof BulkUpdateOfferVisibilityBodySchema>;

export const TriggerSupplierSyncBodySchema = z
  .object({
    scope: SyncScopeSchema.default("BRANDS"),
    externalCategoryId: z.string().min(1).optional(),
    autoPublishNew: z.boolean().default(false),
  })
  .refine((value) => value.scope !== "CATEGORY_OFFERS" || Boolean(value.externalCategoryId), {
    message: "externalCategoryId is required when scope is CATEGORY_OFFERS",
    path: ["externalCategoryId"],
  });
export type TriggerSupplierSyncBody = z.infer<typeof TriggerSupplierSyncBodySchema>;

export const UpsertExchangeRateBodySchema = z.object({
  baseCurrency: z.literal("USD").default("USD"),
  quoteCurrency: CurrencyCodeSchema,
  rateScaled4: z.number().int().positive(),
  roundingStepMinor: z.number().int().positive().optional(),
});
export type UpsertExchangeRateBody = z.infer<typeof UpsertExchangeRateBodySchema>;

export const ExchangeRateDtoSchema = z.object({
  id: z.string(),
  baseCurrency: z.string(),
  quoteCurrency: CurrencyCodeSchema,
  rateScaled4: z.number().int().positive(),
  roundingStepMinor: z.number().int().positive(),
  updatedBy: z.string().nullable(),
  updatedAt: z.string(),
});
export type ExchangeRateDto = z.infer<typeof ExchangeRateDtoSchema>;

export const SupplierSummaryDtoSchema = z.object({
  code: z.string(),
  name: z.string(),
  isEnabled: z.boolean(),
  defaultMarginBps: z.number().int(),
  healthStatus: z.string(),
  lastSyncedAt: z.string().nullable(),
  registered: z.boolean(),
  liveHealth: z
    .object({
      healthy: z.boolean(),
      latencyMs: z.number(),
      message: z.string().optional(),
    })
    .optional(),
  balanceUsd4: z.number().int().nonnegative().optional(),
  rateLimit: z
    .object({
      limitMinute: z.number().int().nullable(),
      remainingMinute: z.number().int().nullable(),
      limitDay: z.number().int().nullable(),
      remainingDay: z.number().int().nullable(),
      updatedAt: z.string(),
    })
    .nullable()
    .optional(),
});
export type SupplierSummaryDto = z.infer<typeof SupplierSummaryDtoSchema>;

export const SupplierSyncRunDtoSchema = z.object({
  id: z.string(),
  supplierCode: z.string(),
  scope: SyncScopeSchema,
  targetCategoryId: z.string().nullable(),
  triggeredBy: SyncTriggerSourceSchema,
  status: SyncRunStatusSchema,
  productsUpserted: z.number().int(),
  offersUpserted: z.number().int(),
  offersDeactivated: z.number().int(),
  errorMessage: z.string().nullable(),
  startedAt: z.string(),
  finishedAt: z.string().nullable(),
});
export type SupplierSyncRunDto = z.infer<typeof SupplierSyncRunDtoSchema>;

export const MediaUploadResponseDtoSchema = z.object({
  key: z.string(),
  url: z.string(),
  contentType: z.string(),
  size: z.number().int().nonnegative(),
});
export type MediaUploadResponseDto = z.infer<typeof MediaUploadResponseDtoSchema>;

export const ImportRemoteMediaBodySchema = z.object({
  url: z.string().trim().url().max(2000),
  folder: z.enum(["games", "custom", "slips"]).default("custom"),
  filenameHint: z.string().trim().min(1).max(80).optional(),
});
export type ImportRemoteMediaBody = z.infer<typeof ImportRemoteMediaBodySchema>;
