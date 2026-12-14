import {
  SupplierFailCodeSchema,
  type DeliveryMode,
  type FulfillmentStatus,
  type ProductInputField,
  type ProductInputFieldType,
  type SupplierFailCode,
} from "@orinth/types";
import { parseUsdStringToUsd4 } from "../../money-parse";
import type {
  SupplierCatalogCategory,
  SupplierCatalogOffer,
  SupplierCategoryOffers,
  SupplierFulfillmentResponse,
  SupplierStatusResponse,
} from "../../types";
import type {
  ResellCodesOrder,
  ResellCodesOrderStatus,
  ResellCodesTopupBrandsResponse,
  ResellCodesTopupOffersResponse,
} from "./schemas";

export function resolveMediaUrl(image: string | null | undefined, baseUrl: string): string | null {
  if (!image) return null;
  const trimmed = image.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    return trimmed;
  }

  try {
    const origin = new URL(baseUrl).origin;
    return new URL(trimmed, origin).toString();
  } catch {
    return trimmed;
  }
}

export function normalizeFieldType(rawType: string): ProductInputFieldType {
  const lowered = rawType.trim().toLowerCase();
  if (lowered === "number" || lowered === "select" || lowered === "email") {
    return lowered;
  }
  return "text";
}

export function deriveDeliveryMode(variant: string | null | undefined): DeliveryMode {
  if (variant && variant.toLowerCase().includes("manual")) {
    return "MANUAL";
  }
  return "INSTANT";
}

export function mapBrandsToCategories(
  response: ResellCodesTopupBrandsResponse,
  baseUrl: string,
): SupplierCatalogCategory[] {
  const categories: SupplierCatalogCategory[] = [];

  for (const brandGroup of response.data) {
    for (const sub of brandGroup.subcategories) {
      categories.push({
        externalCategoryId: sub.category_id,
        brand: brandGroup.brand,
        name: sub.name,
        region: sub.region || "GLOBAL",
        deliveryMode: deriveDeliveryMode(sub.variant),
        productType: "GAME_TOPUP",
        imageUrl: resolveMediaUrl(sub.image, baseUrl),
        note: null,
      });
    }
  }

  return categories;
}

export function mapOffersResponse(
  response: ResellCodesTopupOffersResponse,
  baseUrl: string,
): SupplierCategoryOffers {
  const inputFields: ProductInputField[] = response.fields.map((field) => ({
    key: field.key,
    label: field.label,
    type: normalizeFieldType(field.type),
    required: true,
  }));

  const offers: SupplierCatalogOffer[] = response.offers.map((offer) => ({
    externalOfferId: offer.offer_id,
    name: offer.name,
    costUsd4: parseUsdStringToUsd4(offer.price_usd),
    stock: null,
    minQuantity: 1,
    maxQuantity: 1,
  }));

  return {
    externalCategoryId: response.category_id,
    name: response.name,
    note: response.note ?? null,
    imageUrl: resolveMediaUrl(response.image, baseUrl),
    inputFields,
    offers,
  };
}

export function mapResellCodesOrderStatus(status: ResellCodesOrderStatus): FulfillmentStatus {
  switch (status) {
    case "created":
    case "processing":
      return "SUBMITTED";
    case "completed":
      return "DELIVERED";
    case "failed":
    case "refund":
      return "FAILED";
  }
}

function parseFailCode(rawFailCode: string | null | undefined): SupplierFailCode | undefined {
  if (!rawFailCode) return undefined;
  const parsed = SupplierFailCodeSchema.safeParse(rawFailCode);
  return parsed.success ? parsed.data : undefined;
}

export function mapOrderToFulfillmentResponse(
  order: ResellCodesOrder,
): SupplierFulfillmentResponse {
  return {
    supplierOrderId: String(order.number),
    status: mapResellCodesOrderStatus(order.status),
    rawPayload: {
      number: order.number,
      type: order.type,
      status: order.status,
      chargedUsd: order.charged_usd,
      failCode: order.fail_code ?? null,
      statusReason: order.status_reason ?? null,
    },
  };
}

export function mapOrderToStatusResponse(order: ResellCodesOrder): SupplierStatusResponse {
  const status = mapResellCodesOrderStatus(order.status);
  const failCode = parseFailCode(order.fail_code);

  const deliveredPayload =
    status === "DELIVERED"
      ? {
          number: order.number,
          type: order.type,
          chargedUsd: order.charged_usd,
          codes: order.codes ?? [],
          keys: order.keys ?? [],
        }
      : undefined;

  return {
    supplierOrderId: String(order.number),
    status,
    failCode,
    deliveredPayload,
    failureReason: order.status_reason ?? undefined,
  };
}
