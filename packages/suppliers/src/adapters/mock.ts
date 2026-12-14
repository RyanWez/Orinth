import type { ProductType } from "@orinth/types";
import { SupplierAdapterError } from "../errors";
import type {
  ListCatalogCategoriesOptions,
  SupplierAdapter,
  SupplierBalanceResult,
  SupplierCatalogCategory,
  SupplierCategoryOffers,
  SupplierFulfillmentRequest,
  SupplierFulfillmentResponse,
  SupplierHealthResult,
  SupplierStatusResponse,
} from "../types";

interface MockCategoryRecord {
  category: SupplierCatalogCategory;
  details: SupplierCategoryOffers;
}

const MOCK_CATALOG: readonly MockCategoryRecord[] = [
  {
    category: {
      externalCategoryId: "mlbb_global",
      brand: "Mobile Legends",
      name: "Mobile Legends (Global)",
      region: "GLOBAL",
      deliveryMode: "INSTANT",
      productType: "GAME_TOPUP",
      imageUrl: null,
      note: "Enter Player ID and Zone ID. Diamonds are delivered immediately.",
    },
    details: {
      externalCategoryId: "mlbb_global",
      name: "Mobile Legends (Global)",
      note: "Enter Player ID and Zone ID. Diamonds are delivered immediately.",
      imageUrl: null,
      inputFields: [
        { key: "player_id", label: "Player ID", type: "text", required: true },
        { key: "zone_id", label: "Zone ID", type: "text", required: true },
      ],
      offers: [
        {
          externalOfferId: "weekly_diamond_pass",
          name: "Weekly Diamond Pass",
          costUsd4: 15_000,
          stock: null,
          minQuantity: 1,
          maxQuantity: 1,
        },
        {
          externalOfferId: "86_diamonds",
          name: "86 Diamonds",
          costUsd4: 13_500,
          stock: null,
          minQuantity: 1,
          maxQuantity: 1,
        },
        {
          externalOfferId: "172_diamonds",
          name: "172 Diamonds",
          costUsd4: 27_000,
          stock: null,
          minQuantity: 1,
          maxQuantity: 1,
        },
        {
          externalOfferId: "257_diamonds",
          name: "257 Diamonds",
          costUsd4: 39_500,
          stock: null,
          minQuantity: 1,
          maxQuantity: 1,
        },
      ],
    },
  },
  {
    category: {
      externalCategoryId: "pubg_mobile_global",
      brand: "PUBG Mobile",
      name: "PUBG Mobile (Global)",
      region: "GLOBAL",
      deliveryMode: "INSTANT",
      productType: "GAME_TOPUP",
      imageUrl: null,
      note: "Direct UC top-up by Player ID.",
    },
    details: {
      externalCategoryId: "pubg_mobile_global",
      name: "PUBG Mobile (Global)",
      note: "Direct UC top-up by Player ID.",
      imageUrl: null,
      inputFields: [{ key: "player_id", label: "Player ID", type: "text", required: true }],
      offers: [
        {
          externalOfferId: "60_uc",
          name: "60 UC",
          costUsd4: 8_900,
          stock: null,
          minQuantity: 1,
          maxQuantity: 1,
        },
        {
          externalOfferId: "325_uc",
          name: "325 UC",
          costUsd4: 44_500,
          stock: null,
          minQuantity: 1,
          maxQuantity: 1,
        },
        {
          externalOfferId: "660_uc",
          name: "660 UC",
          costUsd4: 89_000,
          stock: null,
          minQuantity: 1,
          maxQuantity: 1,
        },
      ],
    },
  },
  {
    category: {
      externalCategoryId: "hok_global",
      brand: "Honor of Kings",
      name: "Honor of Kings (Global)",
      region: "GLOBAL",
      deliveryMode: "INSTANT",
      productType: "GAME_TOPUP",
      imageUrl: null,
      note: "Direct Token top-up by Player ID.",
    },
    details: {
      externalCategoryId: "hok_global",
      name: "Honor of Kings (Global)",
      note: "Direct Token top-up by Player ID.",
      imageUrl: null,
      inputFields: [{ key: "player_id", label: "Player ID", type: "text", required: true }],
      offers: [
        {
          externalOfferId: "80_tokens",
          name: "80 Tokens",
          costUsd4: 9_500,
          stock: null,
          minQuantity: 1,
          maxQuantity: 1,
        },
        {
          externalOfferId: "240_tokens",
          name: "240 Tokens",
          costUsd4: 28_500,
          stock: null,
          minQuantity: 1,
          maxQuantity: 1,
        },
        {
          externalOfferId: "800_tokens",
          name: "800 Tokens",
          costUsd4: 92_000,
          stock: null,
          minQuantity: 1,
          maxQuantity: 1,
        },
      ],
    },
  },
];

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
      message: "Mock supplier ready (3 sample games)",
    };
  }

  async getAccountBalance(): Promise<SupplierBalanceResult> {
    return {
      balanceUsd4: 10_000_000,
      currency: "USD",
      accountStatus: "ACTIVE",
    };
  }

  async listCatalogCategories(
    options: ListCatalogCategoriesOptions = {},
  ): Promise<SupplierCatalogCategory[]> {
    const query = options.query?.trim().toLowerCase();

    return MOCK_CATALOG.map((item) => item.category).filter((category) => {
      if (options.productType && category.productType !== options.productType) {
        return false;
      }
      if (query) {
        return (
          category.name.toLowerCase().includes(query) ||
          category.brand.toLowerCase().includes(query) ||
          category.externalCategoryId.toLowerCase().includes(query)
        );
      }
      return true;
    });
  }

  async getCategoryOffers(
    externalCategoryId: string,
    _productType?: ProductType,
  ): Promise<SupplierCategoryOffers> {
    const found = MOCK_CATALOG.find(
      (item) => item.category.externalCategoryId === externalCategoryId,
    );
    if (!found) {
      throw new SupplierAdapterError(`Mock category "${externalCategoryId}" not found`, {
        supplierCode: this.code,
        httpStatus: 404,
        retryable: false,
      });
    }

    return {
      ...found.details,
      inputFields: found.details.inputFields.map((field) => ({ ...field })),
      offers: found.details.offers.map((offer) => ({ ...offer })),
    };
  }

  async submitFulfillment(
    request: SupplierFulfillmentRequest,
  ): Promise<SupplierFulfillmentResponse> {
    return {
      supplierOrderId: `mock_${request.orderId}_${request.idempotencyKey}`,
      status: "SUBMITTED",
      rawPayload: {
        externalCategoryId: request.externalCategoryId ?? null,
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
