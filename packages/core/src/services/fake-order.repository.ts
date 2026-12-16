import { randomUUID } from "node:crypto";
import type { ListAdminOrdersQuery } from "@orinth/types";
import type {
  CreateOrderInput,
  OrderFulfillmentRecord,
  OrderRecord,
  OrderRepository,
  OrderWithDetails,
  PaginatedOrdersResult,
  PaymentAccountRecord,
  PaymentSubmissionRecord,
  ReviewPaymentSubmissionInput,
  UpdateFulfillmentPatch,
  UpdateOrderPatch,
  UpsertPaymentAccountInput,
  UpsertPaymentSubmissionInput,
} from "../repositories/order.repository";

export class FakeOrderRepository implements OrderRepository {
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
    this.orders.set(orderId, {
      ...order,
      status: "PAID",
      paidAt,
      updatedAt: paidAt,
    });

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
    this.orders.set(orderId, {
      ...order,
      status: "PAID",
      updatedAt: now,
    });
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
