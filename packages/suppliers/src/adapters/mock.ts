import type { ProductType } from "@orinth/types";
import type {
  SupplierAdapter,
  SupplierFulfillmentRequest,
  SupplierFulfillmentResponse,
  SupplierHealthResult,
  SupplierStatusResponse,
} from "../types";

export class MockSupplierAdapter implements SupplierAdapter {
  public readonly code = "mock";
  public readonly name = "Mock Local Supplier";
  public readonly supportedProductTypes: readonly ProductType[] = [
    "GAME_TOPUP",
    "SUBSCRIPTION",
    "DIGITAL_CODE",
  ];

  async checkHealth(): Promise<SupplierHealthResult> {
    return {
      healthy: true,
      latencyMs: 1,
      message: "Mock supplier ready",
    };
  }

  async submitFulfillment(
    request: SupplierFulfillmentRequest,
  ): Promise<SupplierFulfillmentResponse> {
    return {
      supplierOrderId: `mock_${request.orderId}_${request.idempotencyKey}`,
      status: "SUBMITTED",
      rawPayload: {
        externalSku: request.externalSku,
        quantity: request.quantity,
      },
    };
  }

  async getFulfillmentStatus(supplierOrderId: string): Promise<SupplierStatusResponse> {
    return {
      supplierOrderId,
      status: "DELIVERED",
    };
  }

  async verifyWebhookSignature(_payload: string, signature: string): Promise<boolean> {
    return signature.length > 0;
  }
}
