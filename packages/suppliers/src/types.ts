import type {
  DeliveryMode,
  FulfillmentStatus,
  ProductInputField,
  ProductType,
  SupplierFailCode,
} from "@orinth/types";

export interface SupplierHealthResult {
  healthy: boolean;
  latencyMs: number;
  message?: string;
}

export interface SupplierRateLimitSnapshot {
  limitMinute: number | null;
  remainingMinute: number | null;
  limitDay: number | null;
  remainingDay: number | null;
  updatedAt: string;
}

export interface SupplierBalanceResult {
  balanceUsd4: number;
  currency: "USD";
  accountStatus: string;
}

export interface ListCatalogCategoriesOptions {
  productType?: ProductType;
  query?: string;
}

export interface SupplierCatalogCategory {
  externalCategoryId: string;
  brand: string;
  name: string;
  region: string;
  deliveryMode: DeliveryMode;
  productType: ProductType;
  imageUrl: string | null;
  note: string | null;
}

export interface SupplierCatalogOffer {
  externalOfferId: string;
  name: string;
  costUsd4: number;
  stock: number | null;
  minQuantity: number;
  maxQuantity: number;
}

export interface SupplierCategoryOffers {
  externalCategoryId: string;
  name: string;
  note: string | null;
  imageUrl: string | null;
  inputFields: ProductInputField[];
  offers: SupplierCatalogOffer[];
}

export interface SupplierFulfillmentRequest {
  orderId: string;
  idempotencyKey: string;
  productType: ProductType;
  externalCategoryId?: string;
  externalSku: string;
  quantity: number;
  targetAccount: Record<string, string>;
}

export interface SupplierFulfillmentResponse {
  supplierOrderId: string;
  status: FulfillmentStatus;
  rawPayload?: Record<string, unknown>;
}

export interface SupplierStatusResponse {
  supplierOrderId: string;
  status: FulfillmentStatus;
  failCode?: SupplierFailCode;
  deliveredPayload?: Record<string, unknown>;
  failureReason?: string;
}

export interface SupplierAdapter {
  readonly code: string;
  readonly name: string;
  readonly supportedProductTypes: readonly ProductType[];

  checkHealth(): Promise<SupplierHealthResult>;
  getAccountBalance(): Promise<SupplierBalanceResult>;
  listCatalogCategories(options?: ListCatalogCategoriesOptions): Promise<SupplierCatalogCategory[]>;
  getCategoryOffers(
    externalCategoryId: string,
    productType?: ProductType,
  ): Promise<SupplierCategoryOffers>;
  getRateLimitSnapshot?(): SupplierRateLimitSnapshot | null;
  submitFulfillment(request: SupplierFulfillmentRequest): Promise<SupplierFulfillmentResponse>;
  getFulfillmentStatus(supplierOrderId: string): Promise<SupplierStatusResponse>;
  verifyWebhookSignature(payload: string, signature: string): Promise<boolean>;
}
