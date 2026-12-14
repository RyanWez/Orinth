import type { ProductType } from "@orinth/types";
import { SupplierAdapterError } from "../../errors";
import { formatUsd4ToString, parseUsdStringToUsd4 } from "../../money-parse";
import type {
  ListCatalogCategoriesOptions,
  SupplierAdapter,
  SupplierBalanceResult,
  SupplierCatalogCategory,
  SupplierCategoryOffers,
  SupplierFulfillmentRequest,
  SupplierFulfillmentResponse,
  SupplierHealthResult,
  SupplierRateLimitSnapshot,
  SupplierStatusResponse,
} from "../../types";
import { ResellCodesClient, type ResellCodesClientOptions } from "./client";
import {
  mapBrandsToCategories,
  mapOffersResponse,
  mapOrderToFulfillmentResponse,
  mapOrderToStatusResponse,
} from "./mappers";

export class ResellCodesAdapter implements SupplierAdapter {
  public readonly code = "resellcodes";
  public readonly name = "ReSellCodes";
  public readonly supportedProductTypes: readonly ProductType[] = ["GAME_TOPUP"];

  private readonly client: ResellCodesClient;

  constructor(optionsOrClient: ResellCodesClient | ResellCodesClientOptions) {
    this.client =
      optionsOrClient instanceof ResellCodesClient
        ? optionsOrClient
        : new ResellCodesClient(optionsOrClient);
  }

  getRateLimitSnapshot(): SupplierRateLimitSnapshot | null {
    return this.client.getRateLimitSnapshot();
  }

  async checkHealth(): Promise<SupplierHealthResult> {
    const startedAt = Date.now();
    try {
      const account = await this.client.getMe();
      const latencyMs = Date.now() - startedAt;
      const balanceUsd4 = parseUsdStringToUsd4(account.balance_usd);
      const healthy = account.status === "ACTIVE";
      return {
        healthy,
        latencyMs,
        message: `Account ${account.nickname} (${account.status}), balance $${formatUsd4ToString(balanceUsd4)}`,
      };
    } catch (error) {
      const latencyMs = Date.now() - startedAt;
      return {
        healthy: false,
        latencyMs,
        message: error instanceof Error ? error.message : "Health check failed",
      };
    }
  }

  async getAccountBalance(): Promise<SupplierBalanceResult> {
    const account = await this.client.getMe();
    return {
      balanceUsd4: parseUsdStringToUsd4(account.balance_usd),
      currency: "USD",
      accountStatus: account.status,
    };
  }

  async listCatalogCategories(
    options: ListCatalogCategoriesOptions = {},
  ): Promise<SupplierCatalogCategory[]> {
    if (options.productType && options.productType !== "GAME_TOPUP") {
      return [];
    }

    const brands = await this.client.getTopupBrands(options.query);
    return mapBrandsToCategories(brands, this.client.baseUrl);
  }

  async getCategoryOffers(
    externalCategoryId: string,
    productType: ProductType = "GAME_TOPUP",
  ): Promise<SupplierCategoryOffers> {
    if (productType !== "GAME_TOPUP") {
      throw new SupplierAdapterError(
        `ReSellCodesAdapter does not yet support productType "${productType}"`,
        {
          supplierCode: this.code,
          retryable: false,
        },
      );
    }

    const offers = await this.client.getTopupCategoryOffers(externalCategoryId);
    return mapOffersResponse(offers, this.client.baseUrl);
  }

  async submitFulfillment(
    request: SupplierFulfillmentRequest,
  ): Promise<SupplierFulfillmentResponse> {
    if (request.productType !== "GAME_TOPUP") {
      throw new SupplierAdapterError(
        `ReSellCodesAdapter does not yet support productType "${request.productType}"`,
        {
          supplierCode: this.code,
          retryable: false,
        },
      );
    }

    if (!request.externalCategoryId) {
      throw new SupplierAdapterError(
        "externalCategoryId is required to submit a ReSellCodes top-up order",
        {
          supplierCode: this.code,
          retryable: false,
        },
      );
    }

    const order = await this.client.createTopupOrder({
      category_id: request.externalCategoryId,
      offer_id: request.externalSku,
      fields: request.targetAccount,
    });

    return mapOrderToFulfillmentResponse(order);
  }

  async getFulfillmentStatus(supplierOrderId: string): Promise<SupplierStatusResponse> {
    const orderNumber = Number.parseInt(supplierOrderId, 10);
    if (!Number.isSafeInteger(orderNumber) || orderNumber <= 0) {
      throw new SupplierAdapterError(`Invalid ReSellCodes order number "${supplierOrderId}"`, {
        supplierCode: this.code,
        retryable: false,
      });
    }

    const order = await this.client.getOrder(orderNumber);
    return mapOrderToStatusResponse(order);
  }

  async verifyWebhookSignature(_payload: string, _signature: string): Promise<boolean> {
    // ReSellCodes API v1 uses order status polling (GET /orders/{number}) rather than webhooks.
    return false;
  }
}
