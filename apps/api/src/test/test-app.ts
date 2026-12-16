import { randomUUID } from "node:crypto";
import type { Auth } from "@orinth/auth";
import {
  assertSafeMediaKey,
  CatalogService,
  CatalogSyncService,
  ConflictError,
  isSafeMediaKey,
  MediaService,
  OrderService,
  ValidationError,
  WalletService,
  type ApplyLedgerMutationInput,
  type ApplyLedgerMutationResult,
  type CatalogOfferRecord,
  type CatalogProductRecord,
  type CatalogProductWithOffers,
  type CatalogRepository,
  type CreateOrderInput,
  type CreateSyncRunInput,
  type ExchangeRateRecord,
  type FinishSyncRunInput,
  type FulfillmentJobScheduler,
  type MediaStorageProvider,
  type OrderFulfillmentRecord,
  type OrderRecord,
  type OrderRepository,
  type OrderWithDetails,
  type PaginatedCatalogResult,
  type PaginatedOrdersResult,
  type PaymentAccountRecord,
  type PaymentSubmissionRecord,
  type PutObjectInput,
  type PutObjectResult,
  type ReviewPaymentSubmissionInput,
  type StoredObject,
  type SupplierRecord,
  type SupplierSyncRunRecord,
  type UpdateFulfillmentPatch,
  type UpdateOrderPatch,
  type UpsertExchangeRateInput,
  type UpsertPaymentAccountInput,
  type UpsertPaymentSubmissionInput,
  type UpsertSupplierInput,
  type UpsertSyncedOfferItem,
  type UpsertSyncedOffersResult,
  type UpsertSyncedProductInput,
  type WalletAccountRecord,
  type WalletLedgerEntryRecord,
  type WalletRepository,
} from "@orinth/core";
import type { Database } from "@orinth/db";
import { MockSupplierAdapter, SupplierRegistry } from "@orinth/suppliers";
import type {
  CurrencyCode,
  FulfillOrderJob,
  ListAdminOrdersQuery,
  ListAdminProductsQuery,
  ListPublicProductsQuery,
  PaymentAccountInfo,
  PollFulfillmentStatusJob,
  UpdateAdminOfferBody,
  UpdateAdminProductBody,
} from "@orinth/types";
import { createApp } from "../app";
import type { AuthSessionUser, SessionResolver } from "../middleware/auth";

export class InMemoryMediaStorage implements MediaStorageProvider {
  public readonly driver = "local" as const;
  public readonly objects = new Map<string, StoredObject>();
  private readonly publicBaseUrl: string;

  constructor(publicBaseUrl = "http://localhost:4000/media") {
    this.publicBaseUrl = publicBaseUrl.replace(/\/+$/, "");
  }

  async putObject(input: PutObjectInput): Promise<PutObjectResult> {
    const safeKey = assertSafeMediaKey(input.key);
    const bytes = new Uint8Array(input.bytes);
    this.objects.set(safeKey, {
      key: safeKey,
      bytes,
      contentType: input.contentType,
      size: bytes.byteLength,
    });
    return {
      key: safeKey,
      url: this.getPublicUrl(safeKey),
      contentType: input.contentType,
      size: bytes.byteLength,
    };
  }

  async getObject(key: string): Promise<StoredObject | null> {
    if (!isSafeMediaKey(key)) {
      return null;
    }
    return this.objects.get(key) ?? null;
  }

  async deleteObject(key: string): Promise<void> {
    const safeKey = assertSafeMediaKey(key);
    this.objects.delete(safeKey);
  }

  getPublicUrl(key: string): string {
    const safeKey = assertSafeMediaKey(key);
    return `${this.publicBaseUrl}/${safeKey}`;
  }
}

export class InMemoryCatalogRepo implements CatalogRepository {
  public readonly suppliers = new Map<string, SupplierRecord>();
  public readonly syncRuns = new Map<string, SupplierSyncRunRecord>();
  public readonly exchangeRates = new Map<string, ExchangeRateRecord>();
  public readonly products = new Map<string, CatalogProductRecord>();
  public readonly offers = new Map<string, CatalogOfferRecord>();

  async upsertSupplier(input: UpsertSupplierInput): Promise<SupplierRecord> {
    const now = new Date();
    const existing = this.suppliers.get(input.code);
    const next: SupplierRecord = existing
      ? {
          ...existing,
          name: input.name,
          healthStatus: input.healthStatus ?? existing.healthStatus,
          lastSyncedAt:
            input.lastSyncedAt !== undefined ? input.lastSyncedAt : existing.lastSyncedAt,
          updatedAt: now,
        }
      : {
          code: input.code,
          name: input.name,
          isEnabled: true,
          defaultMarginBps: input.defaultMarginBps ?? 500,
          healthStatus: input.healthStatus ?? "UNKNOWN",
          lastSyncedAt: input.lastSyncedAt ?? null,
          createdAt: now,
          updatedAt: now,
        };
    this.suppliers.set(input.code, next);
    return next;
  }

  async listSuppliers(): Promise<SupplierRecord[]> {
    return Array.from(this.suppliers.values()).sort((a, b) => a.code.localeCompare(b.code));
  }

  async getSupplierByCode(code: string): Promise<SupplierRecord | null> {
    return this.suppliers.get(code) ?? null;
  }

  async createSyncRun(input: CreateSyncRunInput): Promise<SupplierSyncRunRecord> {
    const run: SupplierSyncRunRecord = {
      id: randomUUID(),
      supplierCode: input.supplierCode,
      scope: input.scope,
      targetCategoryId: input.targetCategoryId ?? null,
      triggeredBy: input.triggeredBy,
      status: "RUNNING",
      productsUpserted: 0,
      offersUpserted: 0,
      offersDeactivated: 0,
      errorMessage: null,
      startedAt: new Date(),
      finishedAt: null,
    };
    this.syncRuns.set(run.id, run);
    return run;
  }

  async finishSyncRun(id: string, input: FinishSyncRunInput): Promise<SupplierSyncRunRecord> {
    const existing = this.syncRuns.get(id)!;
    const updated: SupplierSyncRunRecord = {
      ...existing,
      ...input,
      errorMessage: input.errorMessage ?? null,
    };
    this.syncRuns.set(id, updated);
    return updated;
  }

  async listSyncRuns(supplierCode: string, limit = 20): Promise<SupplierSyncRunRecord[]> {
    return Array.from(this.syncRuns.values())
      .reverse()
      .filter((r) => r.supplierCode === supplierCode)
      .sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime())
      .slice(0, limit);
  }

  async getExchangeRate(
    baseCurrency: string,
    quoteCurrency: CurrencyCode,
  ): Promise<ExchangeRateRecord | null> {
    return this.exchangeRates.get(`${baseCurrency}:${quoteCurrency}`) ?? null;
  }

  async listExchangeRates(): Promise<ExchangeRateRecord[]> {
    return Array.from(this.exchangeRates.values()).sort((a, b) =>
      a.quoteCurrency.localeCompare(b.quoteCurrency),
    );
  }

  async upsertExchangeRate(input: UpsertExchangeRateInput): Promise<ExchangeRateRecord> {
    const now = new Date();
    const key = `${input.baseCurrency}:${input.quoteCurrency}`;
    const existing = this.exchangeRates.get(key);
    const next: ExchangeRateRecord = {
      id: existing?.id ?? randomUUID(),
      baseCurrency: input.baseCurrency,
      quoteCurrency: input.quoteCurrency,
      rateScaled4: input.rateScaled4,
      roundingStepMinor: input.roundingStepMinor,
      updatedBy: input.updatedBy ?? null,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    this.exchangeRates.set(key, next);
    return next;
  }

  async upsertSyncedProduct(input: UpsertSyncedProductInput): Promise<CatalogProductRecord> {
    const existing = await this.getProductByExternalCategory(
      input.primarySupplierCode,
      input.externalCategoryId,
    );
    if (existing) {
      const updated: CatalogProductRecord = {
        ...existing,
        productType: input.productType,
        brand: input.brand,
        name: input.name,
        region: input.region,
        deliveryMode: input.deliveryMode,
        note: input.note !== undefined && input.note !== null ? input.note : existing.note,
        imageUrl: input.imageUrl !== undefined ? input.imageUrl : existing.imageUrl,
        inputFields: input.inputFields !== undefined ? input.inputFields : existing.inputFields,
        supplierActive: true,
        syncedAt: input.syncedAt,
        updatedAt: input.syncedAt,
      };
      this.products.set(existing.id, updated);
      return updated;
    }

    const created: CatalogProductRecord = {
      id: randomUUID(),
      slug: input.slug,
      productType: input.productType,
      brand: input.brand,
      name: input.name,
      customName: null,
      region: input.region,
      deliveryMode: input.deliveryMode,
      note: input.note ?? null,
      imageUrl: input.imageUrl ?? null,
      customImageUrl: null,
      inputFields: input.inputFields ?? [],
      primarySupplierCode: input.primarySupplierCode,
      externalCategoryId: input.externalCategoryId,
      defaultMarginBps: null,
      isFeatured: false,
      isPublished: input.isPublishedIfNew,
      supplierActive: true,
      sortOrder: 0,
      syncedAt: input.syncedAt,
      createdAt: input.syncedAt,
      updatedAt: input.syncedAt,
    };
    this.products.set(created.id, created);
    return created;
  }

  async upsertSyncedProductsBatch(inputs: UpsertSyncedProductInput[]): Promise<number> {
    if (inputs.length === 0) return 0;
    const deduped = new Map<string, UpsertSyncedProductInput>();
    for (const input of inputs) {
      deduped.set(`${input.primarySupplierCode}:${input.externalCategoryId}`, input);
    }
    const items = Array.from(deduped.values());
    for (const item of items) {
      await this.upsertSyncedProduct(item);
    }
    return items.length;
  }

  async markMissingSupplierProductsInactive(
    supplierCode: string,
    activeExternalCategoryIds: string[],
    syncedAt: Date,
  ): Promise<number> {
    const activeSet = new Set(activeExternalCategoryIds);
    let count = 0;
    for (const [id, product] of this.products.entries()) {
      if (
        product.primarySupplierCode === supplierCode &&
        product.supplierActive &&
        !activeSet.has(product.externalCategoryId)
      ) {
        this.products.set(id, { ...product, supplierActive: false, updatedAt: syncedAt });
        count += 1;
      }
    }
    return count;
  }

  async upsertSyncedOffers(
    productId: string,
    supplierCode: string,
    offers: UpsertSyncedOfferItem[],
    syncedAt: Date,
  ): Promise<UpsertSyncedOffersResult> {
    const incomingIds = new Set(offers.map((o) => o.externalOfferId));
    for (const offer of offers) {
      const existing = Array.from(this.offers.values()).find(
        (o) =>
          o.productId === productId &&
          o.supplierCode === supplierCode &&
          o.externalOfferId === offer.externalOfferId,
      );
      if (existing) {
        this.offers.set(existing.id, {
          ...existing,
          name: offer.name,
          supplierCostUsd4: offer.costUsd4,
          stock: offer.stock,
          minQuantity: offer.minQuantity,
          maxQuantity: offer.maxQuantity,
          supplierActive: true,
          syncedAt,
          updatedAt: syncedAt,
        });
      } else {
        const created: CatalogOfferRecord = {
          id: randomUUID(),
          productId,
          supplierCode,
          externalOfferId: offer.externalOfferId,
          name: offer.name,
          customName: null,
          groupName: null,
          supplierCostUsd4: offer.costUsd4,
          marginBpsOverride: null,
          fixedSellingPriceMinor: null,
          fixedSellingCurrency: null,
          stock: offer.stock,
          minQuantity: offer.minQuantity,
          maxQuantity: offer.maxQuantity,
          isPublished: true,
          supplierActive: true,
          sortOrder: 0,
          syncedAt,
          createdAt: syncedAt,
          updatedAt: syncedAt,
        };
        this.offers.set(created.id, created);
      }
    }

    let deactivated = 0;
    for (const [id, existing] of this.offers.entries()) {
      if (
        existing.productId === productId &&
        existing.supplierCode === supplierCode &&
        existing.supplierActive &&
        !incomingIds.has(existing.externalOfferId)
      ) {
        this.offers.set(id, { ...existing, supplierActive: false, updatedAt: syncedAt });
        deactivated += 1;
      }
    }
    return { offersUpserted: offers.length, offersDeactivated: deactivated };
  }

  private attach(product: CatalogProductRecord): CatalogProductWithOffers {
    const productOffers = Array.from(this.offers.values()).filter(
      (o) => o.productId === product.id,
    );
    const supplierRow = this.suppliers.get(product.primarySupplierCode);
    return {
      product,
      offers: productOffers,
      supplierDefaultMarginBps: supplierRow?.defaultMarginBps ?? 500,
    };
  }

  async listPublicProducts(query: ListPublicProductsQuery): Promise<PaginatedCatalogResult> {
    const q = query.q?.toLowerCase();
    const filtered = Array.from(this.products.values()).filter((p) => {
      if (!p.isPublished || !p.supplierActive) return false;
      if (query.productType && p.productType !== query.productType) return false;
      if (query.brand && p.brand !== query.brand) return false;
      if (query.region && p.region !== query.region) return false;
      if (query.featured !== undefined && p.isFeatured !== query.featured) return false;
      if (q && !`${p.name} ${p.customName ?? ""} ${p.brand}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
    const start = (query.page - 1) * query.pageSize;
    return {
      items: filtered.slice(start, start + query.pageSize).map((p) => this.attach(p)),
      total: filtered.length,
    };
  }

  async getPublicProductBySlug(slug: string): Promise<CatalogProductWithOffers | null> {
    const found = Array.from(this.products.values()).find(
      (p) => p.slug === slug && p.isPublished && p.supplierActive,
    );
    return found ? this.attach(found) : null;
  }

  async listAdminProducts(query: ListAdminProductsQuery): Promise<PaginatedCatalogResult> {
    const filtered = Array.from(this.products.values()).filter((p) => {
      if (query.supplierCode && p.primarySupplierCode !== query.supplierCode) return false;
      if (query.isPublished !== undefined && p.isPublished !== query.isPublished) return false;
      return true;
    });
    const start = (query.page - 1) * query.pageSize;
    return {
      items: filtered.slice(start, start + query.pageSize).map((p) => this.attach(p)),
      total: filtered.length,
    };
  }

  async getProductById(id: string): Promise<CatalogProductWithOffers | null> {
    const found = this.products.get(id);
    return found ? this.attach(found) : null;
  }

  async getProductByExternalCategory(
    supplierCode: string,
    externalCategoryId: string,
  ): Promise<CatalogProductRecord | null> {
    return (
      Array.from(this.products.values()).find(
        (p) =>
          p.primarySupplierCode === supplierCode && p.externalCategoryId === externalCategoryId,
      ) ?? null
    );
  }

  async listProductsBySupplier(supplierCode: string): Promise<CatalogProductRecord[]> {
    return Array.from(this.products.values()).filter((p) => p.primarySupplierCode === supplierCode);
  }

  async listPublishedProductsBySupplier(supplierCode: string): Promise<CatalogProductRecord[]> {
    return Array.from(this.products.values()).filter(
      (p) => p.primarySupplierCode === supplierCode && p.isPublished && p.supplierActive,
    );
  }

  async updateAdminProduct(
    id: string,
    patch: UpdateAdminProductBody,
  ): Promise<CatalogProductWithOffers | null> {
    const existing = this.products.get(id);
    if (!existing) return null;
    const updated: CatalogProductRecord = {
      ...existing,
      ...(patch.customName !== undefined ? { customName: patch.customName } : {}),
      ...(patch.customImageUrl !== undefined ? { customImageUrl: patch.customImageUrl } : {}),
      ...(patch.note !== undefined ? { note: patch.note } : {}),
      ...(patch.defaultMarginBps !== undefined ? { defaultMarginBps: patch.defaultMarginBps } : {}),
      ...(patch.isFeatured !== undefined ? { isFeatured: patch.isFeatured } : {}),
      ...(patch.isPublished !== undefined ? { isPublished: patch.isPublished } : {}),
      ...(patch.sortOrder !== undefined ? { sortOrder: patch.sortOrder } : {}),
      updatedAt: new Date(),
    };
    this.products.set(id, updated);
    return this.attach(updated);
  }

  async getOfferById(id: string): Promise<CatalogOfferRecord | null> {
    return this.offers.get(id) ?? null;
  }

  async updateAdminOffer(
    id: string,
    patch: UpdateAdminOfferBody,
  ): Promise<CatalogOfferRecord | null> {
    const existing = this.offers.get(id);
    if (!existing) return null;
    const updated: CatalogOfferRecord = {
      ...existing,
      ...(patch.customName !== undefined ? { customName: patch.customName } : {}),
      ...(patch.groupName !== undefined ? { groupName: patch.groupName } : {}),
      ...(patch.marginBpsOverride !== undefined
        ? { marginBpsOverride: patch.marginBpsOverride }
        : {}),
      ...(patch.fixedSellingPriceMinor !== undefined
        ? { fixedSellingPriceMinor: patch.fixedSellingPriceMinor }
        : {}),
      ...(patch.fixedSellingCurrency !== undefined
        ? { fixedSellingCurrency: patch.fixedSellingCurrency }
        : {}),
      ...(patch.isPublished !== undefined ? { isPublished: patch.isPublished } : {}),
      ...(patch.sortOrder !== undefined ? { sortOrder: patch.sortOrder } : {}),
      updatedAt: new Date(),
    };
    this.offers.set(id, updated);
    return updated;
  }

  async bulkUpdateOfferVisibility(
    productId: string,
    isPublished: boolean,
    offerIds?: string[],
  ): Promise<CatalogProductWithOffers | null> {
    const product = this.products.get(productId);
    if (!product) return null;

    const targetIds = offerIds ? new Set(offerIds) : null;
    const now = new Date();
    for (const [id, offer] of this.offers.entries()) {
      if (offer.productId === productId && (!targetIds || targetIds.has(id))) {
        this.offers.set(id, { ...offer, isPublished, updatedAt: now });
      }
    }

    return this.attach(product);
  }
}

export class InMemoryWalletRepo implements WalletRepository {
  public readonly accounts = new Map<string, WalletAccountRecord>();
  public readonly entries = new Map<string, WalletLedgerEntryRecord>();

  private accountKey(userId: string, currency: CurrencyCode): string {
    return `${userId}:${currency}`;
  }

  async getOrCreateAccount(userId: string, currency: CurrencyCode): Promise<WalletAccountRecord> {
    const key = this.accountKey(userId, currency);
    const existing = this.accounts.get(key);
    if (existing) return existing;
    const now = new Date();
    const created: WalletAccountRecord = {
      id: randomUUID(),
      userId,
      currency,
      balanceMinor: 0,
      createdAt: now,
      updatedAt: now,
    };
    this.accounts.set(key, created);
    return created;
  }

  async listLedgerEntries(walletAccountId: string, limit = 50): Promise<WalletLedgerEntryRecord[]> {
    return Array.from(this.entries.values())
      .filter((entry) => entry.walletAccountId === walletAccountId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, limit);
  }

  async applyLedgerMutation(input: ApplyLedgerMutationInput): Promise<ApplyLedgerMutationResult> {
    if (!Number.isSafeInteger(input.amountMinor) || input.amountMinor === 0) {
      throw new ValidationError("Wallet ledger mutation amountMinor must be a non-zero integer");
    }

    const existing = Array.from(this.entries.values()).find(
      (entry) => entry.referenceId === input.referenceId,
    );
    if (existing) {
      const account = Array.from(this.accounts.values()).find(
        (acc) => acc.id === existing.walletAccountId,
      )!;
      return { account, entry: existing, alreadyApplied: true };
    }

    const account = await this.getOrCreateAccount(input.userId, input.currency);
    const nextBalance = account.balanceMinor + input.amountMinor;
    if (nextBalance < 0) {
      throw new ConflictError("Insufficient wallet balance");
    }

    const now = new Date();
    const updatedAccount: WalletAccountRecord = {
      ...account,
      balanceMinor: nextBalance,
      updatedAt: now,
    };
    this.accounts.set(this.accountKey(input.userId, input.currency), updatedAccount);

    const entry: WalletLedgerEntryRecord = {
      id: randomUUID(),
      walletAccountId: updatedAccount.id,
      orderId: input.orderId ?? null,
      type: input.type,
      amountMinor: input.amountMinor,
      balanceAfterMinor: updatedAccount.balanceMinor,
      currency: input.currency,
      referenceId: input.referenceId,
      note: input.note ?? null,
      createdBy: input.createdBy ?? null,
      createdAt: now,
    };
    this.entries.set(entry.id, entry);
    return { account: updatedAccount, entry, alreadyApplied: false };
  }
}

export class InMemoryOrderRepo implements OrderRepository {
  public readonly orders = new Map<string, OrderRecord>();
  public readonly submissions = new Map<string, PaymentSubmissionRecord>();
  public readonly fulfillments = new Map<string, OrderFulfillmentRecord>();
  public readonly paymentAccounts = new Map<"KPAY" | "WAVEPAY", PaymentAccountRecord>();

  private attach(order: OrderRecord): OrderWithDetails {
    return {
      order,
      paymentSubmission: this.submissions.get(order.id) ?? null,
      fulfillment: this.fulfillments.get(order.id) ?? null,
    };
  }

  async createOrder(input: CreateOrderInput): Promise<OrderWithDetails> {
    const now = new Date();
    const record: OrderRecord = {
      id: randomUUID(),
      orderNumber: input.orderNumber,
      trackingToken: input.trackingToken,
      idempotencyKey: input.idempotencyKey,
      userId: input.userId ?? null,
      productId: input.productId,
      offerId: input.offerId,
      supplierCode: input.supplierCode,
      productName: input.productName,
      productSlug: input.productSlug,
      productType: input.productType,
      externalCategoryId: input.externalCategoryId,
      offerName: input.offerName,
      externalOfferId: input.externalOfferId,
      quantity: input.quantity,
      currency: input.currency,
      unitPriceMinor: input.unitPriceMinor,
      totalPriceMinor: input.totalPriceMinor,
      supplierUnitCostUsd4: input.supplierUnitCostUsd4,
      targetAccount: input.targetAccount,
      customerNote: input.customerNote ?? null,
      contactPhone: input.contactPhone ?? null,
      paymentMethod: input.paymentMethod,
      channel: input.channel,
      status: input.status,
      paidAt: null,
      completedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    this.orders.set(record.id, record);
    return this.attach(record);
  }

  async getOrderById(id: string): Promise<OrderWithDetails | null> {
    const order = this.orders.get(id);
    return order ? this.attach(order) : null;
  }

  async getOrderByNumber(orderNumber: string): Promise<OrderWithDetails | null> {
    const order = Array.from(this.orders.values()).find((o) => o.orderNumber === orderNumber);
    return order ? this.attach(order) : null;
  }

  async getOrderByIdempotencyKey(idempotencyKey: string): Promise<OrderWithDetails | null> {
    const order = Array.from(this.orders.values()).find((o) => o.idempotencyKey === idempotencyKey);
    return order ? this.attach(order) : null;
  }

  async getOrderByIdOrNumber(idOrNumber: string): Promise<OrderWithDetails | null> {
    const byId = this.orders.get(idOrNumber);
    if (byId) return this.attach(byId);
    return this.getOrderByNumber(idOrNumber);
  }

  async listUserOrders(userId: string, limit = 50): Promise<OrderWithDetails[]> {
    return Array.from(this.orders.values())
      .filter((o) => o.userId === userId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, limit)
      .map((o) => this.attach(o));
  }

  async listAdminOrders(query: ListAdminOrdersQuery): Promise<PaginatedOrdersResult> {
    const q = query.q?.toLowerCase();
    const filtered = Array.from(this.orders.values())
      .filter((order) => {
        if (query.status && order.status !== query.status) return false;
        if (query.paymentMethod && order.paymentMethod !== query.paymentMethod) return false;
        if (query.paymentReviewStatus) {
          const sub = this.submissions.get(order.id);
          if (!sub || sub.status !== query.paymentReviewStatus) return false;
        }
        if (q) {
          const hay =
            `${order.orderNumber} ${order.productName} ${order.offerName} ${order.contactPhone ?? ""}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());

    const start = (query.page - 1) * query.pageSize;
    return {
      items: filtered.slice(start, start + query.pageSize).map((o) => this.attach(o)),
      total: filtered.length,
    };
  }

  async upsertPaymentSubmission(input: UpsertPaymentSubmissionInput): Promise<OrderWithDetails> {
    const now = new Date();
    const existing = this.submissions.get(input.orderId);
    const next: PaymentSubmissionRecord = {
      id: existing?.id ?? randomUUID(),
      orderId: input.orderId,
      paymentMethod: input.paymentMethod,
      status: "PENDING_REVIEW",
      currency: input.currency,
      amountMinor: input.amountMinor,
      transactionRef: input.transactionRef,
      senderName: input.senderName,
      senderPhone: input.senderPhone ?? null,
      slipImageUrl: input.slipImageUrl,
      note: input.note ?? null,
      reviewedBy: null,
      reviewNote: null,
      reviewedAt: null,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    this.submissions.set(input.orderId, next);
    return this.attach(this.orders.get(input.orderId)!);
  }

  async reviewPaymentSubmission(
    orderId: string,
    input: ReviewPaymentSubmissionInput,
  ): Promise<OrderWithDetails> {
    const sub = this.submissions.get(orderId)!;
    this.submissions.set(orderId, {
      ...sub,
      status: input.decision === "APPROVE" ? "APPROVED" : "REJECTED",
      reviewedBy: input.reviewedBy,
      reviewNote: input.reviewNote ?? null,
      reviewedAt: input.reviewedAt,
      updatedAt: input.reviewedAt,
    });

    if (input.decision === "APPROVE") {
      return this.markOrderPaidAndQueueFulfillment(orderId, input.reviewedAt);
    }

    return this.attach(this.orders.get(orderId)!);
  }

  async markOrderPaidAndQueueFulfillment(orderId: string, paidAt: Date): Promise<OrderWithDetails> {
    const order = this.orders.get(orderId)!;
    this.orders.set(orderId, { ...order, status: "PAID", paidAt, updatedAt: paidAt });

    if (!this.fulfillments.has(orderId)) {
      this.fulfillments.set(orderId, {
        id: randomUUID(),
        orderId,
        supplierCode: order.supplierCode,
        idempotencyKey: `fulfill:${orderId}`,
        supplierOrderId: null,
        status: "QUEUED",
        attemptCount: 0,
        failCode: null,
        failureReason: null,
        deliveredPayload: null,
        rawPayload: null,
        submittedAt: null,
        lastPolledAt: null,
        completedAt: null,
        createdAt: paidAt,
        updatedAt: paidAt,
      });
    }

    return this.attach(this.orders.get(orderId)!);
  }

  async cancelOrder(orderId: string): Promise<OrderWithDetails | null> {
    const order = this.orders.get(orderId);
    if (!order) return null;
    const updated: OrderRecord = { ...order, status: "CANCELLED", updatedAt: new Date() };
    this.orders.set(orderId, updated);
    return this.attach(updated);
  }

  async getFulfillmentByOrderId(orderId: string): Promise<OrderFulfillmentRecord | null> {
    return this.fulfillments.get(orderId) ?? null;
  }

  async getFulfillmentById(id: string): Promise<OrderFulfillmentRecord | null> {
    return Array.from(this.fulfillments.values()).find((f) => f.id === id) ?? null;
  }

  async resetFulfillmentForRetry(orderId: string): Promise<OrderWithDetails> {
    const now = new Date();
    const ful = this.fulfillments.get(orderId)!;
    this.fulfillments.set(orderId, {
      ...ful,
      status: "QUEUED",
      failCode: null,
      failureReason: null,
      updatedAt: now,
    });
    const order = this.orders.get(orderId)!;
    this.orders.set(orderId, { ...order, status: "PAID", updatedAt: now });
    return this.attach(this.orders.get(orderId)!);
  }

  async updateFulfillmentAndOrder(
    fulfillmentId: string,
    fulfillmentPatch: UpdateFulfillmentPatch,
    orderPatch?: UpdateOrderPatch,
  ): Promise<OrderWithDetails> {
    const now = new Date();
    const ful = Array.from(this.fulfillments.values()).find((f) => f.id === fulfillmentId)!;
    const updatedFul: OrderFulfillmentRecord = {
      ...ful,
      ...(fulfillmentPatch.supplierOrderId !== undefined
        ? { supplierOrderId: fulfillmentPatch.supplierOrderId }
        : {}),
      ...(fulfillmentPatch.status !== undefined ? { status: fulfillmentPatch.status } : {}),
      ...(fulfillmentPatch.attemptCount !== undefined
        ? { attemptCount: fulfillmentPatch.attemptCount }
        : {}),
      ...(fulfillmentPatch.failCode !== undefined ? { failCode: fulfillmentPatch.failCode } : {}),
      ...(fulfillmentPatch.failureReason !== undefined
        ? { failureReason: fulfillmentPatch.failureReason }
        : {}),
      ...(fulfillmentPatch.deliveredPayload !== undefined
        ? { deliveredPayload: fulfillmentPatch.deliveredPayload }
        : {}),
      ...(fulfillmentPatch.rawPayload !== undefined
        ? { rawPayload: fulfillmentPatch.rawPayload }
        : {}),
      ...(fulfillmentPatch.submittedAt !== undefined
        ? { submittedAt: fulfillmentPatch.submittedAt }
        : {}),
      ...(fulfillmentPatch.lastPolledAt !== undefined
        ? { lastPolledAt: fulfillmentPatch.lastPolledAt }
        : {}),
      ...(fulfillmentPatch.completedAt !== undefined
        ? { completedAt: fulfillmentPatch.completedAt }
        : {}),
      updatedAt: now,
    };
    this.fulfillments.set(ful.orderId, updatedFul);
    const order = this.orders.get(ful.orderId)!;
    if (orderPatch) {
      this.orders.set(ful.orderId, {
        ...order,
        ...(orderPatch.status !== undefined ? { status: orderPatch.status } : {}),
        ...(orderPatch.completedAt !== undefined ? { completedAt: orderPatch.completedAt } : {}),
        updatedAt: now,
      });
    }
    return this.attach(this.orders.get(ful.orderId)!);
  }

  async listPaymentAccounts(): Promise<PaymentAccountRecord[]> {
    return Array.from(this.paymentAccounts.values());
  }

  async upsertPaymentAccount(input: UpsertPaymentAccountInput): Promise<PaymentAccountRecord> {
    const now = new Date();
    const existing = this.paymentAccounts.get(input.method);
    const next: PaymentAccountRecord = {
      method: input.method,
      accountName: input.accountName,
      accountNumber: input.accountNumber,
      qrImageUrl: input.qrImageUrl ?? null,
      note: input.note ?? null,
      isActive: input.isActive,
      updatedBy: input.updatedBy,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    this.paymentAccounts.set(input.method, next);
    return next;
  }
}

export class InMemoryFulfillmentScheduler implements FulfillmentJobScheduler {
  public readonly enqueuedFulfillments: FulfillOrderJob[] = [];
  public readonly enqueuedPolls: Array<{ job: PollFulfillmentStatusJob; delayMs: number }> = [];

  async enqueueFulfillment(job: FulfillOrderJob): Promise<void> {
    this.enqueuedFulfillments.push(job);
  }

  async enqueueStatusPoll(job: PollFulfillmentStatusJob, delayMs: number): Promise<void> {
    this.enqueuedPolls.push({ job, delayMs });
  }
}

export function createTestApp(
  options: { sessionUser?: AuthSessionUser | null; mediaFetchFn?: typeof fetch } = {},
) {
  const repo = new InMemoryCatalogRepo();
  const orderRepo = new InMemoryOrderRepo();
  const walletRepo = new InMemoryWalletRepo();
  const scheduler = new InMemoryFulfillmentScheduler();
  const suppliers = new SupplierRegistry().register(new MockSupplierAdapter());
  const mediaStorage = new InMemoryMediaStorage("http://localhost:4000/media");
  const mediaService = new MediaService({
    storage: mediaStorage,
    publicBaseUrl: "http://localhost:4000/media",
    fetchFn: options.mediaFetchFn,
  });
  const catalogSyncService = new CatalogSyncService({
    repo,
    suppliers,
    mediaService,
    defaultMarginBps: 500,
  });
  const catalogService = new CatalogService({
    repo,
    suppliers,
    defaultCurrency: "MMK",
    defaultMarginBps: 500,
  });
  const walletService = new WalletService({ repo: walletRepo });
  const paymentAccounts: PaymentAccountInfo[] = [
    {
      method: "KPAY",
      accountName: "Orinth Digital",
      accountNumber: "09-790-000-111",
    },
    {
      method: "WAVEPAY",
      accountName: "Orinth Digital",
      accountNumber: "09-790-000-222",
    },
  ];
  const orderService = new OrderService({
    orderRepo,
    catalogRepo: repo,
    walletService,
    scheduler,
    paymentAccounts,
    defaultMarginBps: 500,
  });

  const sessionResolver: SessionResolver = async (headers) => {
    const testRole = headers.get("x-test-role");
    const testUserId = headers.get("x-test-user-id")?.trim() || "user_test";
    if (testRole === "ADMIN" || testRole === "STAFF" || testRole === "CUSTOMER") {
      return {
        id: testUserId,
        email: `${testUserId}@orinth.example`,
        name: "Test User",
        role: testRole,
      };
    }
    return options.sessionUser ?? null;
  };

  const stubAuth = {
    handler: () => new Response("ok"),
    api: {
      getSession: async () => null,
    },
  } as unknown as Auth;

  const app = createApp({
    db: {} as Database,
    auth: stubAuth,
    corsOrigins: ["http://localhost:3000"],
    catalogService,
    catalogSyncService,
    mediaService,
    orderService,
    walletService,
    sessionResolver,
  });

  return {
    app,
    repo,
    orderRepo,
    walletRepo,
    scheduler,
    catalogService,
    catalogSyncService,
    mediaService,
    mediaStorage,
    orderService,
    walletService,
  };
}
