import type {
  AdjustWalletBody,
  AdminOfferDto,
  AdminOrderDto,
  AdminProductDto,
  ApiResponse,
  BulkUpdateOfferVisibilityBody,
  ExchangeRateDto,
  ImportRemoteMediaBody,
  ListAdminOrdersQuery,
  ListAdminProductsQuery,
  MediaUploadResponseDto,
  PaginatedResponse,
  PaymentAccountInfo,
  ReviewPaymentSubmissionBody,
  SupplierSummaryDto,
  SupplierSyncRunDto,
  TriggerSupplierSyncBody,
  UpdateAdminOfferBody,
  UpdateAdminProductBody,
  UpdatePaymentAccountBody,
  UpsertExchangeRateBody,
  WalletSummaryDto,
} from "@orinth/types";
import { adminEnv } from "./env";

export type AdminApiErrorKind = "network" | "auth" | "http";

export class AdminApiError extends Error {
  public readonly kind: AdminApiErrorKind;
  public readonly status: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(params: {
    kind: AdminApiErrorKind;
    status: number;
    code: string;
    message: string;
    details?: unknown;
  }) {
    super(params.message);
    this.name = "AdminApiError";
    this.kind = params.kind;
    this.status = params.status;
    this.code = params.code;
    this.details = params.details;
  }
}

export function isAdminNetworkError(error: unknown): boolean {
  return error instanceof AdminApiError && error.kind === "network";
}

export function isAdminAuthError(error: unknown): boolean {
  return error instanceof AdminApiError && error.kind === "auth";
}

const REQUEST_TIMEOUT_MS = 10_000;
const SYNC_REQUEST_TIMEOUT_MS = 120_000;

function apiBaseUrl(): string {
  return adminEnv.NEXT_PUBLIC_API_URL.replace(/\/+$/, "");
}

async function requestJson<T>(
  path: string,
  init: RequestInit = {},
  timeoutMs = REQUEST_TIMEOUT_MS,
): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  let response: Response;
  try {
    response = await fetch(`${apiBaseUrl()}${path}`, {
      ...init,
      credentials: "include",
      headers: {
        Accept: "application/json",
        ...init.headers,
      },
      signal: controller.signal,
    });
  } catch (error) {
    clearTimeout(timeout);
    throw new AdminApiError({
      kind: "network",
      status: 0,
      code: "API_UNREACHABLE",
      message: error instanceof Error ? error.message : "Could not reach Orinth API server",
    });
  }

  clearTimeout(timeout);

  let payload: ApiResponse<T> | null = null;
  try {
    payload = (await response.json()) as ApiResponse<T>;
  } catch {
    payload = null;
  }

  if (response.status === 401 || response.status === 403) {
    throw new AdminApiError({
      kind: "auth",
      status: response.status,
      code:
        payload && !payload.ok
          ? payload.error.code
          : response.status === 401
            ? "UNAUTHORIZED"
            : "FORBIDDEN",
      message:
        payload && !payload.ok
          ? payload.error.message
          : response.status === 401
            ? "Admin sign-in required"
            : "Your account does not have admin or staff access",
      details: payload && !payload.ok ? payload.error.details : undefined,
    });
  }

  if (!response.ok || !payload || !payload.ok) {
    throw new AdminApiError({
      kind: "http",
      status: response.status,
      code: payload && !payload.ok ? payload.error.code : "HTTP_ERROR",
      message:
        payload && !payload.ok
          ? payload.error.message
          : `Request failed with status ${response.status}`,
      details: payload && !payload.ok ? payload.error.details : undefined,
    });
  }

  return payload.data;
}

export async function fetchAdminSuppliers(checkHealth = false): Promise<SupplierSummaryDto[]> {
  const query = checkHealth ? "?checkHealth=true" : "";
  return requestJson<SupplierSummaryDto[]>(`/api/v1/admin/suppliers${query}`);
}

export async function triggerSupplierSync(
  supplierCode: string,
  body: TriggerSupplierSyncBody,
): Promise<SupplierSyncRunDto> {
  return requestJson<SupplierSyncRunDto>(
    `/api/v1/admin/suppliers/${encodeURIComponent(supplierCode)}/sync`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
    SYNC_REQUEST_TIMEOUT_MS,
  );
}

export async function fetchSupplierSyncRuns(
  supplierCode: string,
  limit = 20,
): Promise<SupplierSyncRunDto[]> {
  return requestJson<SupplierSyncRunDto[]>(
    `/api/v1/admin/suppliers/${encodeURIComponent(supplierCode)}/sync-runs?limit=${limit}`,
  );
}

export async function fetchAdminProducts(
  query: Partial<ListAdminProductsQuery> = {},
): Promise<PaginatedResponse<AdminProductDto>> {
  const params = new URLSearchParams();
  params.set("page", String(query.page ?? 1));
  params.set("pageSize", String(query.pageSize ?? 50));
  if (query.q) params.set("q", query.q);
  if (query.productType) params.set("productType", query.productType);
  if (query.supplierCode) params.set("supplierCode", query.supplierCode);
  if (query.isPublished !== undefined) params.set("isPublished", String(query.isPublished));
  if (query.supplierActive !== undefined)
    params.set("supplierActive", String(query.supplierActive));

  return requestJson<PaginatedResponse<AdminProductDto>>(
    `/api/v1/admin/catalog/products?${params.toString()}`,
  );
}

export async function fetchAllAdminProducts(
  query: Omit<Partial<ListAdminProductsQuery>, "page" | "pageSize"> = {},
): Promise<AdminProductDto[]> {
  const pageSize = 500;
  const maxPages = 10;
  const firstPage = await fetchAdminProducts({ ...query, page: 1, pageSize });
  const totalPages = Math.min(Math.ceil(firstPage.total / pageSize), maxPages);

  if (totalPages <= 1) {
    return firstPage.items;
  }

  const remainingPages = await Promise.all(
    Array.from({ length: totalPages - 1 }, (_, index) =>
      fetchAdminProducts({ ...query, page: index + 2, pageSize }),
    ),
  );

  return [firstPage.items, ...remainingPages.map((page) => page.items)].flat();
}

export async function patchAdminProduct(
  id: string,
  body: UpdateAdminProductBody,
): Promise<AdminProductDto> {
  return requestJson<AdminProductDto>(`/api/v1/admin/catalog/products/${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export async function patchAdminOffer(
  id: string,
  body: UpdateAdminOfferBody,
): Promise<AdminOfferDto> {
  return requestJson<AdminOfferDto>(`/api/v1/admin/catalog/offers/${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export async function bulkPatchAdminProductOfferVisibility(
  productId: string,
  body: BulkUpdateOfferVisibilityBody,
): Promise<AdminProductDto> {
  return requestJson<AdminProductDto>(
    `/api/v1/admin/catalog/products/${encodeURIComponent(productId)}/offers/bulk-visibility`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  );
}

export async function fetchExchangeRates(): Promise<ExchangeRateDto[]> {
  return requestJson<ExchangeRateDto[]>("/api/v1/admin/exchange-rates");
}

export async function upsertExchangeRate(body: UpsertExchangeRateBody): Promise<ExchangeRateDto> {
  return requestJson<ExchangeRateDto>("/api/v1/admin/exchange-rates", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export async function uploadAdminMedia(
  file: File,
  folder: "games" | "custom" | "slips" = "custom",
): Promise<MediaUploadResponseDto> {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("folder", folder);

  return requestJson<MediaUploadResponseDto>("/api/v1/admin/media/upload", {
    method: "POST",
    body: formData,
  });
}

export async function importAdminMediaFromUrl(
  body: ImportRemoteMediaBody,
): Promise<MediaUploadResponseDto> {
  return requestJson<MediaUploadResponseDto>("/api/v1/admin/media/import-url", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export async function fetchAdminOrders(
  query: Partial<ListAdminOrdersQuery> = {},
): Promise<PaginatedResponse<AdminOrderDto>> {
  const params = new URLSearchParams();
  params.set("page", String(query.page ?? 1));
  params.set("pageSize", String(query.pageSize ?? 50));
  if (query.q) params.set("q", query.q);
  if (query.status) params.set("status", query.status);
  if (query.paymentMethod) params.set("paymentMethod", query.paymentMethod);
  if (query.paymentReviewStatus) params.set("paymentReviewStatus", query.paymentReviewStatus);

  return requestJson<PaginatedResponse<AdminOrderDto>>(`/api/v1/admin/orders?${params.toString()}`);
}

export async function reviewAdminOrderPayment(
  orderId: string,
  body: ReviewPaymentSubmissionBody,
): Promise<AdminOrderDto> {
  return requestJson<AdminOrderDto>(
    `/api/v1/admin/orders/${encodeURIComponent(orderId)}/payment-review`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  );
}

export async function retryAdminOrderFulfillment(orderId: string): Promise<AdminOrderDto> {
  return requestJson<AdminOrderDto>(
    `/api/v1/admin/orders/${encodeURIComponent(orderId)}/retry-fulfillment`,
    {
      method: "POST",
    },
  );
}

export async function adjustAdminWallet(body: AdjustWalletBody): Promise<WalletSummaryDto> {
  return requestJson<WalletSummaryDto>("/api/v1/admin/wallet/adjust", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export async function fetchAdminPaymentAccounts(): Promise<PaymentAccountInfo[]> {
  return requestJson<PaymentAccountInfo[]>("/api/v1/admin/payment-accounts");
}

export async function upsertAdminPaymentAccount(
  body: UpdatePaymentAccountBody,
): Promise<PaymentAccountInfo> {
  return requestJson<PaymentAccountInfo>("/api/v1/admin/payment-accounts", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}
