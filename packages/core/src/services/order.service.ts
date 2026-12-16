import { randomBytes, timingSafeEqual } from "node:crypto";
import {
  DEFAULT_CURRENCY_ROUNDING_STEPS,
  type AdminOrderDto,
  type CreateOrderBody,
  type CurrencyCode,
  type ListAdminOrdersQuery,
  type OrderFulfillmentAdminDto,
  type OrderFulfillmentPublicDto,
  type PaginatedResponse,
  type PaymentAccountInfo,
  type PaymentSubmissionDto,
  type PublicOrderDto,
  type ReviewPaymentSubmissionBody,
  type SubmitPaymentSlipBody,
  type UpdatePaymentAccountBody,
} from "@orinth/types";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
} from "../errors";
import type { CatalogRepository } from "../repositories/catalog.repository";
import type {
  OrderFulfillmentRecord,
  OrderRecord,
  OrderRepository,
  OrderWithDetails,
  PaymentSubmissionRecord,
} from "../repositories/order.repository";
import type { FulfillmentJobScheduler } from "./fulfillment.scheduler";
import { resolveOfferPrice } from "./pricing.service";
import type { WalletService } from "./wallet.service";

export interface OrderActor {
  userId: string;
  isAdmin?: boolean;
}

export interface OrderAccessContext {
  userId?: string;
  isAdmin?: boolean;
  trackingToken?: string;
}

export interface OrderServiceDeps {
  orderRepo: OrderRepository;
  catalogRepo: CatalogRepository;
  walletService: WalletService;
  scheduler: FulfillmentJobScheduler;
  paymentAccounts: PaymentAccountInfo[];
  defaultMarginBps?: number;
}

function generateOrderNumber(): string {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const suffix = randomBytes(3).toString("hex").toUpperCase();
  return `ORN-${datePart}-${suffix}`;
}

function generateTrackingToken(): string {
  return randomBytes(24).toString("hex");
}

function safeTokenMatch(provided: string | undefined, expected: string): boolean {
  if (!provided) return false;
  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.byteLength !== b.byteLength) return false;
  return timingSafeEqual(a, b);
}

function mapSubmissionDto(sub: PaymentSubmissionRecord): PaymentSubmissionDto {
  return {
    id: sub.id,
    orderId: sub.orderId,
    paymentMethod: sub.paymentMethod,
    status: sub.status,
    amount: {
      amountMinor: sub.amountMinor,
      currency: sub.currency,
    },
    transactionRef: sub.transactionRef,
    senderName: sub.senderName,
    senderPhone: sub.senderPhone,
    slipImageUrl: sub.slipImageUrl,
    note: sub.note,
    reviewedBy: sub.reviewedBy,
    reviewNote: sub.reviewNote,
    reviewedAt: sub.reviewedAt ? sub.reviewedAt.toISOString() : null,
    createdAt: sub.createdAt.toISOString(),
    updatedAt: sub.updatedAt.toISOString(),
  };
}

function mapPublicFulfillmentDto(ful: OrderFulfillmentRecord): OrderFulfillmentPublicDto {
  return {
    id: ful.id,
    status: ful.status,
    failureReason: ful.failureReason,
    deliveredPayload: ful.deliveredPayload,
    submittedAt: ful.submittedAt ? ful.submittedAt.toISOString() : null,
    completedAt: ful.completedAt ? ful.completedAt.toISOString() : null,
    updatedAt: ful.updatedAt.toISOString(),
  };
}

function mapAdminFulfillmentDto(ful: OrderFulfillmentRecord): OrderFulfillmentAdminDto {
  return {
    ...mapPublicFulfillmentDto(ful),
    supplierCode: ful.supplierCode,
    idempotencyKey: ful.idempotencyKey,
    supplierOrderId: ful.supplierOrderId,
    attemptCount: ful.attemptCount,
    failCode: ful.failCode,
    rawPayload: ful.rawPayload,
    lastPolledAt: ful.lastPolledAt ? ful.lastPolledAt.toISOString() : null,
  };
}

export function mapPublicOrderDto(
  entry: OrderWithDetails,
  includeTrackingToken = false,
): PublicOrderDto {
  const { order, paymentSubmission, fulfillment } = entry;
  return {
    id: order.id,
    orderNumber: order.orderNumber,
    ...(includeTrackingToken ? { trackingToken: order.trackingToken } : {}),
    status: order.status,
    paymentMethod: order.paymentMethod,
    channel: order.channel,
    productName: order.productName,
    productSlug: order.productSlug,
    productType: order.productType,
    offerName: order.offerName,
    quantity: order.quantity,
    unitPrice: {
      amountMinor: order.unitPriceMinor,
      currency: order.currency,
    },
    totalPrice: {
      amountMinor: order.totalPriceMinor,
      currency: order.currency,
    },
    targetAccount: order.targetAccount,
    customerNote: order.customerNote,
    contactPhone: order.contactPhone,
    paymentSubmission: paymentSubmission ? mapSubmissionDto(paymentSubmission) : null,
    fulfillment: fulfillment ? mapPublicFulfillmentDto(fulfillment) : null,
    paidAt: order.paidAt ? order.paidAt.toISOString() : null,
    completedAt: order.completedAt ? order.completedAt.toISOString() : null,
    createdAt: order.createdAt.toISOString(),
    updatedAt: order.updatedAt.toISOString(),
  };
}

export function mapAdminOrderDto(entry: OrderWithDetails): AdminOrderDto {
  const { order, paymentSubmission, fulfillment } = entry;
  return {
    id: order.id,
    orderNumber: order.orderNumber,
    userId: order.userId,
    status: order.status,
    paymentMethod: order.paymentMethod,
    channel: order.channel,
    productId: order.productId,
    offerId: order.offerId,
    supplierCode: order.supplierCode,
    externalCategoryId: order.externalCategoryId,
    externalOfferId: order.externalOfferId,
    productName: order.productName,
    productSlug: order.productSlug,
    productType: order.productType,
    offerName: order.offerName,
    quantity: order.quantity,
    unitPrice: {
      amountMinor: order.unitPriceMinor,
      currency: order.currency,
    },
    totalPrice: {
      amountMinor: order.totalPriceMinor,
      currency: order.currency,
    },
    supplierUnitCostUsd4: order.supplierUnitCostUsd4,
    targetAccount: order.targetAccount,
    customerNote: order.customerNote,
    contactPhone: order.contactPhone,
    paymentSubmission: paymentSubmission ? mapSubmissionDto(paymentSubmission) : null,
    fulfillment: fulfillment ? mapAdminFulfillmentDto(fulfillment) : null,
    paidAt: order.paidAt ? order.paidAt.toISOString() : null,
    completedAt: order.completedAt ? order.completedAt.toISOString() : null,
    createdAt: order.createdAt.toISOString(),
    updatedAt: order.updatedAt.toISOString(),
  };
}

export class OrderService {
  private readonly defaultMarginBps: number;

  constructor(private readonly deps: OrderServiceDeps) {
    this.defaultMarginBps = deps.defaultMarginBps ?? 500;
  }

  async getPaymentMethods(): Promise<PaymentAccountInfo[]> {
    const accounts = await this.listAdminPaymentAccounts();
    return accounts.filter((account) => account.isActive !== false);
  }

  async listAdminPaymentAccounts(): Promise<PaymentAccountInfo[]> {
    const stored = await this.deps.orderRepo.listPaymentAccounts();
    const byMethod = new Map(stored.map((item) => [item.method, item]));

    return (["KPAY", "WAVEPAY"] as const).map((method) => {
      const dbRow = byMethod.get(method);
      const fallback = this.deps.paymentAccounts.find((item) => item.method === method);
      if (dbRow) {
        return {
          method: dbRow.method,
          accountName: dbRow.accountName,
          accountNumber: dbRow.accountNumber,
          qrImageUrl: dbRow.qrImageUrl,
          note: dbRow.note ?? fallback?.note,
          isActive: dbRow.isActive,
        };
      }
      return {
        method,
        accountName: fallback?.accountName ?? "Orinth Digital",
        accountNumber:
          fallback?.accountNumber ?? (method === "KPAY" ? "09-790-000-111" : "09-790-000-222"),
        qrImageUrl: fallback?.qrImageUrl ?? null,
        note: fallback?.note,
        isActive: fallback?.isActive ?? true,
      };
    });
  }

  async updatePaymentAccount(
    body: UpdatePaymentAccountBody,
    adminUserId: string,
  ): Promise<PaymentAccountInfo> {
    const updated = await this.deps.orderRepo.upsertPaymentAccount({
      method: body.method,
      accountName: body.accountName,
      accountNumber: body.accountNumber,
      qrImageUrl: body.qrImageUrl ?? null,
      note: body.note ?? null,
      isActive: body.isActive,
      updatedBy: adminUserId,
    });

    return {
      method: updated.method,
      accountName: updated.accountName,
      accountNumber: updated.accountNumber,
      qrImageUrl: updated.qrImageUrl,
      note: updated.note ?? undefined,
      isActive: updated.isActive,
    };
  }

  private async resolveEffectiveExchangeRate(currency: CurrencyCode): Promise<{
    rateScaled4: number;
    roundingStepMinor: number;
  }> {
    const existing = await this.deps.catalogRepo.getExchangeRate("USD", currency);
    if (existing) {
      return {
        rateScaled4: existing.rateScaled4,
        roundingStepMinor: existing.roundingStepMinor,
      };
    }

    if (currency === "USD") {
      return {
        rateScaled4: 10_000,
        roundingStepMinor: DEFAULT_CURRENCY_ROUNDING_STEPS.USD,
      };
    }

    throw new ValidationError(
      `Exchange rate USD -> ${currency} is not configured yet. Configure it in Admin exchange rates first.`,
      { currency },
    );
  }

  private assertOrderAccess(order: OrderRecord, access: OrderAccessContext): void {
    if (access.isAdmin) {
      return;
    }
    if (order.userId && access.userId && order.userId === access.userId) {
      return;
    }
    if (safeTokenMatch(access.trackingToken, order.trackingToken)) {
      return;
    }
    throw new ForbiddenError("You do not have permission to access this order");
  }

  async createOrder(body: CreateOrderBody, actor?: OrderActor): Promise<PublicOrderDto> {
    const existing = await this.deps.orderRepo.getOrderByIdempotencyKey(body.idempotencyKey);
    if (existing) {
      if (existing.order.userId && existing.order.userId !== (actor?.userId ?? null)) {
        throw new ConflictError("Order idempotency key belongs to another account");
      }
      return mapPublicOrderDto(existing, true);
    }

    if (body.paymentMethod === "WALLET" && !actor?.userId) {
      throw new UnauthorizedError("Sign in is required to pay with Orinth Wallet");
    }

    if (body.paymentMethod === "KPAY" || body.paymentMethod === "WAVEPAY") {
      if (body.currency !== "MMK") {
        throw new ValidationError("KBZPay and WavePay orders must be settled in MMK", {
          paymentMethod: body.paymentMethod,
          currency: body.currency,
        });
      }
      const activeMethods = await this.getPaymentMethods();
      const matchedMethod = activeMethods.find((item) => item.method === body.paymentMethod);
      if (!matchedMethod) {
        throw new ValidationError(`${body.paymentMethod} is currently unavailable`, {
          paymentMethod: body.paymentMethod,
        });
      }
    }

    const offer = await this.deps.catalogRepo.getOfferById(body.offerId);
    if (!offer || !offer.isPublished || !offer.supplierActive) {
      throw new NotFoundError(`Offer "${body.offerId}" is unavailable`, { offerId: body.offerId });
    }

    const productEntry = await this.deps.catalogRepo.getProductById(offer.productId);
    if (
      !productEntry ||
      !productEntry.product.isPublished ||
      !productEntry.product.supplierActive
    ) {
      throw new NotFoundError(`Product for offer "${body.offerId}" is unavailable`, {
        offerId: body.offerId,
      });
    }

    const { product } = productEntry;

    if (body.quantity < offer.minQuantity || body.quantity > offer.maxQuantity) {
      throw new ValidationError(
        `Quantity must be between ${offer.minQuantity} and ${offer.maxQuantity}`,
        {
          quantity: body.quantity,
          minQuantity: offer.minQuantity,
          maxQuantity: offer.maxQuantity,
        },
      );
    }

    const sanitizedTargetAccount: Record<string, string> = {};
    for (const [k, v] of Object.entries(body.targetAccount)) {
      const trimmedKey = k.trim();
      const trimmedValue = v.trim();
      if (trimmedKey && trimmedValue) {
        sanitizedTargetAccount[trimmedKey] = trimmedValue;
      }
    }

    for (const field of product.inputFields) {
      const val = sanitizedTargetAccount[field.key];
      if (field.required && (!val || val.length === 0)) {
        throw new ValidationError(`${field.label} is required`, { field: field.key });
      }
    }

    const rate = await this.resolveEffectiveExchangeRate(body.currency);
    const resolvedPrice = resolveOfferPrice({
      costUsd4: offer.supplierCostUsd4,
      targetCurrency: body.currency,
      exchangeRateScaled4: rate.rateScaled4,
      roundingStepMinor: rate.roundingStepMinor,
      fixedSellingPriceMinor: offer.fixedSellingPriceMinor,
      fixedSellingCurrency: offer.fixedSellingCurrency,
      offerMarginBpsOverride: offer.marginBpsOverride,
      productDefaultMarginBps: product.defaultMarginBps,
      supplierDefaultMarginBps: productEntry.supplierDefaultMarginBps ?? this.defaultMarginBps,
    });

    const unitPriceMinor = resolvedPrice.price.amountMinor;
    const totalPriceMinor = unitPriceMinor * body.quantity;
    if (!Number.isSafeInteger(totalPriceMinor) || totalPriceMinor <= 0) {
      throw new ValidationError("Computed order total is invalid");
    }

    const created = await this.deps.orderRepo.createOrder({
      orderNumber: generateOrderNumber(),
      trackingToken: generateTrackingToken(),
      idempotencyKey: body.idempotencyKey,
      userId: actor?.userId ?? null,
      productId: product.id,
      offerId: offer.id,
      supplierCode: product.primarySupplierCode,
      productName: product.customName ?? product.name,
      productSlug: product.slug,
      productType: product.productType,
      externalCategoryId: product.externalCategoryId,
      offerName: offer.customName ?? offer.name,
      externalOfferId: offer.externalOfferId,
      quantity: body.quantity,
      currency: body.currency,
      unitPriceMinor,
      totalPriceMinor,
      supplierUnitCostUsd4: offer.supplierCostUsd4,
      targetAccount: sanitizedTargetAccount,
      customerNote: body.customerNote ?? null,
      contactPhone: body.contactPhone ?? null,
      paymentMethod: body.paymentMethod,
      channel: body.channel,
      status: "PENDING_PAYMENT",
    });

    if (body.paymentMethod === "WALLET") {
      try {
        await this.deps.walletService.debitForOrder({
          userId: actor!.userId,
          orderId: created.order.id,
          currency: body.currency,
          amountMinor: totalPriceMinor,
        });
      } catch (error) {
        await this.deps.orderRepo.cancelOrder(created.order.id).catch(() => undefined);
        throw error;
      }

      const paidOrder = await this.deps.orderRepo.markOrderPaidAndQueueFulfillment(
        created.order.id,
        new Date(),
      );

      if (paidOrder.fulfillment) {
        await this.deps.scheduler.enqueueFulfillment({
          orderId: paidOrder.order.id,
          supplierCode: paidOrder.order.supplierCode,
          idempotencyKey: paidOrder.fulfillment.idempotencyKey,
          attempt: 0,
        });
      }

      return mapPublicOrderDto(paidOrder, true);
    }

    return mapPublicOrderDto(created, true);
  }

  async assertOrderAccessForSlipUpload(
    idOrNumber: string,
    access: OrderAccessContext,
  ): Promise<OrderRecord> {
    const entry = await this.deps.orderRepo.getOrderByIdOrNumber(idOrNumber);
    if (!entry) {
      throw new NotFoundError(`Order "${idOrNumber}" not found`, { idOrNumber });
    }

    this.assertOrderAccess(entry.order, access);

    if (entry.order.paymentMethod === "WALLET") {
      throw new ValidationError("Wallet orders do not accept manual payment slips");
    }

    if (entry.order.status !== "PENDING_PAYMENT") {
      throw new ConflictError("Order is no longer awaiting payment", {
        status: entry.order.status,
      });
    }

    if (entry.paymentSubmission?.status === "PENDING_REVIEW") {
      throw new ConflictError("A payment slip is already pending review for this order");
    }

    if (entry.paymentSubmission?.status === "APPROVED") {
      throw new ConflictError("Payment has already been approved for this order");
    }

    return entry.order;
  }

  async submitPaymentSlip(
    idOrNumber: string,
    body: SubmitPaymentSlipBody,
    access: OrderAccessContext,
  ): Promise<PublicOrderDto> {
    const order = await this.assertOrderAccessForSlipUpload(idOrNumber, access);

    if (body.amountMinor !== order.totalPriceMinor) {
      throw new ValidationError("Submitted payment amount must match the order total", {
        expectedMinor: order.totalPriceMinor,
        submittedMinor: body.amountMinor,
        currency: order.currency,
      });
    }

    const updated = await this.deps.orderRepo.upsertPaymentSubmission({
      orderId: order.id,
      paymentMethod: body.paymentMethod,
      currency: order.currency,
      amountMinor: body.amountMinor,
      transactionRef: body.transactionRef,
      senderName: body.senderName,
      senderPhone: body.senderPhone ?? null,
      slipImageUrl: body.slipImageUrl,
      note: body.note ?? null,
    });

    return mapPublicOrderDto(updated, false);
  }

  async getPublicOrder(idOrNumber: string, access: OrderAccessContext): Promise<PublicOrderDto> {
    const entry = await this.deps.orderRepo.getOrderByIdOrNumber(idOrNumber);
    if (!entry) {
      throw new NotFoundError(`Order "${idOrNumber}" not found`, { idOrNumber });
    }

    this.assertOrderAccess(entry.order, access);
    return mapPublicOrderDto(entry, false);
  }

  async listUserOrders(userId: string, limit = 50): Promise<PublicOrderDto[]> {
    const entries = await this.deps.orderRepo.listUserOrders(userId, limit);
    return entries.map((entry) => mapPublicOrderDto(entry, false));
  }

  async listAdminOrders(query: ListAdminOrdersQuery): Promise<PaginatedResponse<AdminOrderDto>> {
    const { items, total } = await this.deps.orderRepo.listAdminOrders(query);
    return {
      items: items.map(mapAdminOrderDto),
      page: query.page,
      pageSize: query.pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
    };
  }

  async getAdminOrder(idOrNumber: string): Promise<AdminOrderDto> {
    const entry = await this.deps.orderRepo.getOrderByIdOrNumber(idOrNumber);
    if (!entry) {
      throw new NotFoundError(`Order "${idOrNumber}" not found`, { idOrNumber });
    }
    return mapAdminOrderDto(entry);
  }

  async reviewPaymentSubmission(
    orderId: string,
    body: ReviewPaymentSubmissionBody,
    adminUserId: string,
  ): Promise<AdminOrderDto> {
    const entry = await this.deps.orderRepo.getOrderById(orderId);
    if (!entry) {
      throw new NotFoundError(`Order "${orderId}" not found`, { orderId });
    }

    if (!entry.paymentSubmission) {
      throw new ValidationError("Order has no payment slip submission to review");
    }

    if (entry.paymentSubmission.status === "APPROVED") {
      if (body.decision === "APPROVE") {
        if (entry.fulfillment && entry.fulfillment.status === "QUEUED") {
          await this.deps.scheduler.enqueueFulfillment({
            orderId: entry.order.id,
            supplierCode: entry.order.supplierCode,
            idempotencyKey: entry.fulfillment.idempotencyKey,
            attempt: entry.fulfillment.attemptCount,
          });
        }
        return mapAdminOrderDto(entry);
      }
      throw new ConflictError("Approved payment submission cannot be rejected");
    }

    if (entry.paymentSubmission.status === "REJECTED" && body.decision === "REJECT") {
      return mapAdminOrderDto(entry);
    }

    if (entry.order.status !== "PENDING_PAYMENT") {
      throw new ConflictError("Order is no longer awaiting payment", {
        status: entry.order.status,
      });
    }

    const updated = await this.deps.orderRepo.reviewPaymentSubmission(entry.order.id, {
      decision: body.decision,
      reviewedBy: adminUserId,
      reviewNote: body.reviewNote ?? null,
      reviewedAt: new Date(),
    });

    if (body.decision === "APPROVE" && updated.fulfillment) {
      await this.deps.scheduler.enqueueFulfillment({
        orderId: updated.order.id,
        supplierCode: updated.order.supplierCode,
        idempotencyKey: updated.fulfillment.idempotencyKey,
        attempt: 0,
      });
    }

    return mapAdminOrderDto(updated);
  }

  async retryOrderFulfillment(orderId: string, _adminUserId: string): Promise<AdminOrderDto> {
    const entry = await this.deps.orderRepo.getOrderById(orderId);
    if (!entry) {
      throw new NotFoundError(`Order "${orderId}" not found`, { orderId });
    }

    if (!entry.fulfillment) {
      throw new ValidationError("Order does not have a fulfillment record to retry");
    }

    if (entry.fulfillment.status === "DELIVERED") {
      throw new ConflictError("Delivered fulfillment cannot be retried");
    }

    if (entry.fulfillment.status === "SUBMITTED") {
      throw new ConflictError("Submitted fulfillment is already in progress with supplier");
    }

    const updated = await this.deps.orderRepo.resetFulfillmentForRetry(entry.order.id);
    if (updated.fulfillment) {
      await this.deps.scheduler.enqueueFulfillment({
        orderId: updated.order.id,
        supplierCode: updated.order.supplierCode,
        idempotencyKey: updated.fulfillment.idempotencyKey,
        attempt: updated.fulfillment.attemptCount,
      });
    }

    return mapAdminOrderDto(updated);
  }
}
