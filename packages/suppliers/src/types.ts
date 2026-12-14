import type { FulfillmentStatus, ProductType } from "@orinth/types";

export interface SupplierHealthResult {
  healthy: boolean;
  latencyMs: number;
  message?: string;
}

export interface SupplierFulfillmentRequest {
  orderId: string;
  idempotencyKey: string;
  productType: ProductType;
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
  deliveredPayload?: Record<string, unknown>;
  failureReason?: string;
}

export interface SupplierAdapter {
  readonly code: string;
  readonly name: string;
  readonly supportedProductTypes: readonly ProductType[];

  checkHealth(): Promise<SupplierHealthResult>;
  submitFulfillment(request: SupplierFulfillmentRequest): Promise<SupplierFulfillmentResponse>;
  getFulfillmentStatus(supplierOrderId: string): Promise<SupplierStatusResponse>;
  verifyWebhookSignature(payload: string, signature: string): Promise<boolean>;
}
