import type {
  ApiResponse,
  CreateOrderBody,
  CurrencyCode,
  MediaUploadResponseDto,
  PaymentAccountInfo,
  PublicOrderDto,
  SubmitPaymentSlipBody,
  WalletSummaryDto,
} from "@orinth/types";
import { webEnv } from "./env";
import {
  createPreviewOrder,
  getPreviewOrder,
  PREVIEW_PAYMENT_ACCOUNTS,
  submitPreviewOrderSlip,
  uploadPreviewSlipFile,
  type PreviewOrderProductContext,
} from "./order-preview-store";

export type OrderDataSource = "live" | "preview";

export class OrderApiError extends Error {
  public readonly kind: "network" | "http";
  public readonly status: number;
  public readonly code: string;

  constructor(params: { kind: "network" | "http"; status: number; code: string; message: string }) {
    super(params.message);
    this.name = "OrderApiError";
    this.kind = params.kind;
    this.status = params.status;
    this.code = params.code;
  }
}

const REQUEST_TIMEOUT_MS = 8000;

function apiBase(): string {
  return webEnv.NEXT_PUBLIC_API_URL.replace(/\/+$/, "");
}

async function fetchApiJson<T>(path: string, init: RequestInit = {}): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  let response: Response;
  try {
    response = await fetch(`${apiBase()}${path}`, {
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
    throw new OrderApiError({
      kind: "network",
      status: 0,
      code: "API_UNREACHABLE",
      message: error instanceof Error ? error.message : "Could not reach Orinth API",
    });
  }

  clearTimeout(timeout);

  let payload: ApiResponse<T> | null = null;
  try {
    payload = (await response.json()) as ApiResponse<T>;
  } catch {
    payload = null;
  }

  if (!response.ok || !payload || !payload.ok) {
    throw new OrderApiError({
      kind: "http",
      status: response.status,
      code: payload && !payload.ok ? payload.error.code : "HTTP_ERROR",
      message:
        payload && !payload.ok
          ? payload.error.message
          : `Request failed with status ${response.status}`,
    });
  }

  return payload.data;
}

export async function fetchPaymentMethods(): Promise<{
  data: PaymentAccountInfo[];
  source: OrderDataSource;
}> {
  try {
    const data = await fetchApiJson<PaymentAccountInfo[]>("/api/v1/orders/payment-methods");
    return { data, source: "live" };
  } catch (error) {
    if (error instanceof OrderApiError && error.kind === "network") {
      return { data: PREVIEW_PAYMENT_ACCOUNTS, source: "preview" };
    }
    return { data: PREVIEW_PAYMENT_ACCOUNTS, source: "preview" };
  }
}

export interface SavedOrderBookmark {
  orderNumber: string;
  trackingToken: string;
  productName: string;
  offerName: string;
  amountFormatted: string;
  createdAt: string;
}

const ORDER_BOOKMARKS_KEY = "orinth-recent-orders-v1";

export function saveOrderBookmark(order: PublicOrderDto): void {
  if (typeof window === "undefined" || !order.trackingToken) return;
  try {
    const existing = listOrderBookmarks().filter((item) => item.orderNumber !== order.orderNumber);
    const amountLabel =
      order.totalPrice.currency === "MMK"
        ? `${order.totalPrice.amountMinor.toLocaleString()} MMK`
        : `${order.totalPrice.amountMinor} ${order.totalPrice.currency}`;
    const entry: SavedOrderBookmark = {
      orderNumber: order.orderNumber,
      trackingToken: order.trackingToken,
      productName: order.productName,
      offerName: order.offerName,
      amountFormatted: amountLabel,
      createdAt: order.createdAt,
    };
    window.localStorage.setItem(
      ORDER_BOOKMARKS_KEY,
      JSON.stringify([entry, ...existing].slice(0, 15)),
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function listOrderBookmarks(): SavedOrderBookmark[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(ORDER_BOOKMARKS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SavedOrderBookmark[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function createOrder(
  body: CreateOrderBody,
  previewContext?: PreviewOrderProductContext,
): Promise<{ data: PublicOrderDto; source: OrderDataSource }> {
  try {
    const data = await fetchApiJson<PublicOrderDto>("/api/v1/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    saveOrderBookmark(data);
    return { data, source: "live" };
  } catch (error) {
    if (error instanceof OrderApiError && error.kind === "network" && previewContext) {
      const preview = createPreviewOrder(body, previewContext);
      saveOrderBookmark(preview);
      return { data: preview, source: "preview" };
    }
    throw error;
  }
}

export async function fetchOrder(
  idOrNumber: string,
  trackingToken?: string,
): Promise<{ data: PublicOrderDto | null; source: OrderDataSource }> {
  const tokenParam = trackingToken ? `?token=${encodeURIComponent(trackingToken)}` : "";
  try {
    const data = await fetchApiJson<PublicOrderDto>(
      `/api/v1/orders/${encodeURIComponent(idOrNumber)}${tokenParam}`,
    );
    return { data, source: "live" };
  } catch (error) {
    if (error instanceof OrderApiError && error.kind === "network") {
      return { data: getPreviewOrder(idOrNumber), source: "preview" };
    }
    if (error instanceof OrderApiError && error.status === 404) {
      return { data: null, source: "live" };
    }
    throw error;
  }
}

export async function uploadOrderSlipImage(
  idOrNumber: string,
  file: File,
  trackingToken?: string,
): Promise<{ data: MediaUploadResponseDto; source: OrderDataSource }> {
  const tokenParam = trackingToken ? `?token=${encodeURIComponent(trackingToken)}` : "";
  const formData = new FormData();
  formData.append("file", file);

  try {
    const data = await fetchApiJson<MediaUploadResponseDto>(
      `/api/v1/orders/${encodeURIComponent(idOrNumber)}/payment-slip/upload${tokenParam}`,
      {
        method: "POST",
        body: formData,
      },
    );
    return { data, source: "live" };
  } catch (error) {
    if (error instanceof OrderApiError && error.kind === "network" && getPreviewOrder(idOrNumber)) {
      return { data: await uploadPreviewSlipFile(file), source: "preview" };
    }
    throw error;
  }
}

export async function submitOrderPaymentSlip(
  idOrNumber: string,
  body: SubmitPaymentSlipBody,
  trackingToken?: string,
): Promise<{ data: PublicOrderDto; source: OrderDataSource }> {
  const tokenParam = trackingToken ? `?token=${encodeURIComponent(trackingToken)}` : "";
  try {
    const data = await fetchApiJson<PublicOrderDto>(
      `/api/v1/orders/${encodeURIComponent(idOrNumber)}/payment-slip${tokenParam}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      },
    );
    return { data, source: "live" };
  } catch (error) {
    if (error instanceof OrderApiError && error.kind === "network" && getPreviewOrder(idOrNumber)) {
      return { data: submitPreviewOrderSlip(idOrNumber, body), source: "preview" };
    }
    throw error;
  }
}

export async function fetchCustomerWallet(currency: CurrencyCode): Promise<{
  data: WalletSummaryDto | null;
  source: OrderDataSource;
  unauthenticated: boolean;
}> {
  try {
    const data = await fetchApiJson<WalletSummaryDto>(
      `/api/v1/wallet?currency=${encodeURIComponent(currency)}`,
    );
    return { data, source: "live", unauthenticated: false };
  } catch (error) {
    if (error instanceof OrderApiError && (error.status === 401 || error.status === 403)) {
      return { data: null, source: "live", unauthenticated: true };
    }
    return { data: null, source: "preview", unauthenticated: false };
  }
}
