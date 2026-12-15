import type {
  ApiResponse,
  CurrencyCode,
  ListPublicProductsQuery,
  PaginatedResponse,
  PublicProductDetailDto,
  PublicProductSummaryDto,
} from "@orinth/types";
import { getPreviewProductBySlug, getPreviewProducts } from "./catalog-preview-data";
import { webEnv } from "./env";

export type CatalogSource = "live" | "preview";

export interface CatalogQueryResult<T> {
  data: T;
  source: CatalogSource;
}

const REQUEST_TIMEOUT_MS = 3500;

async function fetchJsonWithTimeout<T>(url: string): Promise<ApiResponse<T>> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });

    const json = (await response.json()) as ApiResponse<T>;
    return json;
  } finally {
    clearTimeout(timeout);
  }
}

export async function fetchPublicProducts(
  query: ListPublicProductsQuery,
): Promise<CatalogQueryResult<PaginatedResponse<PublicProductSummaryDto>>> {
  const params = new URLSearchParams();
  params.set("page", String(query.page));
  params.set("pageSize", String(query.pageSize));
  if (query.q) params.set("q", query.q);
  if (query.productType) params.set("productType", query.productType);
  if (query.brand) params.set("brand", query.brand);
  if (query.region) params.set("region", query.region);
  if (query.featured !== undefined) params.set("featured", String(query.featured));
  if (query.currency) params.set("currency", query.currency);

  const apiUrl = `${webEnv.NEXT_PUBLIC_API_URL.replace(/\/+$/, "")}/api/v1/catalog/products?${params.toString()}`;

  try {
    const result = await fetchJsonWithTimeout<PaginatedResponse<PublicProductSummaryDto>>(apiUrl);
    if (result.ok) {
      return { data: result.data, source: "live" };
    }
  } catch {
    // Live API unreachable in standalone frontend mode: seamlessly show preview catalog
  }

  return {
    data: getPreviewProducts(query),
    source: "preview",
  };
}

export async function fetchPublicProductBySlug(
  slug: string,
  currency: CurrencyCode,
): Promise<CatalogQueryResult<PublicProductDetailDto | null>> {
  const params = new URLSearchParams({ currency });
  const apiUrl = `${webEnv.NEXT_PUBLIC_API_URL.replace(/\/+$/, "")}/api/v1/catalog/products/${encodeURIComponent(slug)}?${params.toString()}`;

  try {
    const result = await fetchJsonWithTimeout<PublicProductDetailDto>(apiUrl);
    if (result.ok) {
      return { data: result.data, source: "live" };
    }
    if (result.error.code === "NOT_FOUND") {
      return { data: null, source: "live" };
    }
  } catch {
    // Live API unreachable in standalone frontend mode: fall back to preview fixture
  }

  return {
    data: getPreviewProductBySlug(slug, currency),
    source: "preview",
  };
}
