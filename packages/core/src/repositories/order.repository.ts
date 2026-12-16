import { randomUUID } from "node:crypto";
import { and, count, desc, eq, ilike, inArray, or, schema, type Database } from "@orinth/db";
import type {
  CurrencyCode,
  FulfillmentStatus,
  ListAdminOrdersQuery,
  OrderStatus,
  PaymentMethod,
  PaymentSubmissionStatus,
  ProductType,
  SalesChannel,
  SupplierFailCode,
} from "@orinth/types";

export interface OrderRecord {
  id: string;
  orderNumber: string;
  trackingToken: string;
  idempotencyKey: string;
  userId: string | null;
  productId: string;
  offerId: string;
  supplierCode: string;
  productName: string;
  productSlug: string;
  productType: ProductType;
  externalCategoryId: string;
  offerName: string;
  externalOfferId: string;
  quantity: number;
  currency: CurrencyCode;
  unitPriceMinor: number;
  totalPriceMinor: number;
  supplierUnitCostUsd4: number;
  targetAccount: Record<string, string>;
  customerNote: string | null;
  contactPhone: string | null;
  paymentMethod: PaymentMethod;
  channel: SalesChannel;
  status: OrderStatus;
  paidAt: Date | null;
  completedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface PaymentSubmissionRecord {
  id: string;
  orderId: string;
  paymentMethod: "KPAY" | "WAVEPAY";
  status: PaymentSubmissionStatus;
  currency: CurrencyCode;
  amountMinor: number;
  transactionRef: string;
  senderName: string;
  senderPhone: string | null;
  slipImageUrl: string;
  note: string | null;
  reviewedBy: string | null;
  reviewNote: string | null;
  reviewedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface OrderFulfillmentRecord {
  id: string;
  orderId: string;
  supplierCode: string;
  idempotencyKey: string;
  supplierOrderId: string | null;
  status: FulfillmentStatus;
  attemptCount: number;
  failCode: SupplierFailCode | null;
  failureReason: string | null;
  deliveredPayload: Record<string, unknown> | null;
  rawPayload: Record<string, unknown> | null;
  submittedAt: Date | null;
  lastPolledAt: Date | null;
  completedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface OrderWithDetails {
  order: OrderRecord;
  paymentSubmission: PaymentSubmissionRecord | null;
  fulfillment: OrderFulfillmentRecord | null;
}

export interface CreateOrderInput {
  orderNumber: string;
  trackingToken: string;
  idempotencyKey: string;
  userId?: string | null;
  productId: string;
  offerId: string;
  supplierCode: string;
  productName: string;
  productSlug: string;
  productType: ProductType;
  externalCategoryId: string;
  offerName: string;
  externalOfferId: string;
  quantity: number;
  currency: CurrencyCode;
  unitPriceMinor: number;
  totalPriceMinor: number;
  supplierUnitCostUsd4: number;
  targetAccount: Record<string, string>;
  customerNote?: string | null;
  contactPhone?: string | null;
  paymentMethod: PaymentMethod;
  channel: SalesChannel;
  status: OrderStatus;
}

export interface UpsertPaymentSubmissionInput {
  orderId: string;
  paymentMethod: "KPAY" | "WAVEPAY";
  currency: CurrencyCode;
  amountMinor: number;
  transactionRef: string;
  senderName: string;
  senderPhone?: string | null;
  slipImageUrl: string;
  note?: string | null;
}

export interface ReviewPaymentSubmissionInput {
  decision: "APPROVE" | "REJECT";
  reviewedBy: string;
  reviewNote?: string | null;
  reviewedAt: Date;
}

export interface UpdateFulfillmentPatch {
  supplierOrderId?: string | null;
  status?: FulfillmentStatus;
  attemptCount?: number;
  failCode?: SupplierFailCode | null;
  failureReason?: string | null;
  deliveredPayload?: Record<string, unknown> | null;
  rawPayload?: Record<string, unknown> | null;
  submittedAt?: Date | null;
  lastPolledAt?: Date | null;
  completedAt?: Date | null;
}

export interface UpdateOrderPatch {
  status?: OrderStatus;
  completedAt?: Date | null;
}

export interface PaymentAccountRecord {
  method: "KPAY" | "WAVEPAY";
  accountName: string;
  accountNumber: string;
  qrImageUrl: string | null;
  note: string | null;
  isActive: boolean;
  updatedBy: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface UpsertPaymentAccountInput {
  method: "KPAY" | "WAVEPAY";
  accountName: string;
  accountNumber: string;
  qrImageUrl?: string | null;
  note?: string | null;
  isActive: boolean;
  updatedBy: string;
}

export interface PaginatedOrdersResult {
  items: OrderWithDetails[];
  total: number;
}

export interface OrderRepository {
  createOrder(input: CreateOrderInput): Promise<OrderWithDetails>;
  getOrderById(id: string): Promise<OrderWithDetails | null>;
  getOrderByNumber(orderNumber: string): Promise<OrderWithDetails | null>;
  getOrderByIdempotencyKey(idempotencyKey: string): Promise<OrderWithDetails | null>;
  getOrderByIdOrNumber(idOrNumber: string): Promise<OrderWithDetails | null>;
  listUserOrders(userId: string, limit?: number): Promise<OrderWithDetails[]>;
  listAdminOrders(query: ListAdminOrdersQuery): Promise<PaginatedOrdersResult>;

  listPaymentAccounts(): Promise<PaymentAccountRecord[]>;
  upsertPaymentAccount(input: UpsertPaymentAccountInput): Promise<PaymentAccountRecord>;

  upsertPaymentSubmission(input: UpsertPaymentSubmissionInput): Promise<OrderWithDetails>;
  reviewPaymentSubmission(
    orderId: string,
    input: ReviewPaymentSubmissionInput,
  ): Promise<OrderWithDetails>;

  markOrderPaidAndQueueFulfillment(orderId: string, paidAt: Date): Promise<OrderWithDetails>;
  cancelOrder(orderId: string): Promise<OrderWithDetails | null>;

  getFulfillmentByOrderId(orderId: string): Promise<OrderFulfillmentRecord | null>;
  getFulfillmentById(id: string): Promise<OrderFulfillmentRecord | null>;
  resetFulfillmentForRetry(orderId: string): Promise<OrderWithDetails>;
  updateFulfillmentAndOrder(
    fulfillmentId: string,
    fulfillmentPatch: UpdateFulfillmentPatch,
    orderPatch?: UpdateOrderPatch,
  ): Promise<OrderWithDetails>;
}

function mapOrderRow(row: typeof schema.orders.$inferSelect): OrderRecord {
  return {
    ...row,
    productType: row.productType as ProductType,
    currency: row.currency as CurrencyCode,
    paymentMethod: row.paymentMethod as PaymentMethod,
    channel: row.channel as SalesChannel,
    status: row.status as OrderStatus,
  };
}

function mapSubmissionRow(
  row: typeof schema.paymentSubmission.$inferSelect,
): PaymentSubmissionRecord {
  return {
    ...row,
    paymentMethod: row.paymentMethod as "KPAY" | "WAVEPAY",
    status: row.status as PaymentSubmissionStatus,
    currency: row.currency as CurrencyCode,
  };
}

function mapFulfillmentRow(
  row: typeof schema.orderFulfillment.$inferSelect,
): OrderFulfillmentRecord {
  return {
    ...row,
    status: row.status as FulfillmentStatus,
    failCode: row.failCode as SupplierFailCode | null,
  };
}

export class DrizzleOrderRepository implements OrderRepository {
  constructor(private readonly db: Database) {}

  private async attachDetails(
    rows: (typeof schema.orders.$inferSelect)[],
  ): Promise<OrderWithDetails[]> {
    if (rows.length === 0) {
      return [];
    }

    const orderIds = rows.map((row) => row.id);
    const [submissionRows, fulfillmentRows] = await Promise.all([
      this.db
        .select()
        .from(schema.paymentSubmission)
        .where(inArray(schema.paymentSubmission.orderId, orderIds)),
      this.db
        .select()
        .from(schema.orderFulfillment)
        .where(inArray(schema.orderFulfillment.orderId, orderIds)),
    ]);

    const submissionByOrder = new Map<string, PaymentSubmissionRecord>();
    for (const sub of submissionRows) {
      submissionByOrder.set(sub.orderId, mapSubmissionRow(sub));
    }

    const fulfillmentByOrder = new Map<string, OrderFulfillmentRecord>();
    for (const ful of fulfillmentRows) {
      fulfillmentByOrder.set(ful.orderId, mapFulfillmentRow(ful));
    }

    return rows.map((row) => ({
      order: mapOrderRow(row),
      paymentSubmission: submissionByOrder.get(row.id) ?? null,
      fulfillment: fulfillmentByOrder.get(row.id) ?? null,
    }));
  }

  async createOrder(input: CreateOrderInput): Promise<OrderWithDetails> {
    const now = new Date();
    const [row] = await this.db
      .insert(schema.orders)
      .values({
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
        createdAt: now,
        updatedAt: now,
      })
      .returning();

    return {
      order: mapOrderRow(row!),
      paymentSubmission: null,
      fulfillment: null,
    };
  }

  async getOrderById(id: string): Promise<OrderWithDetails | null> {
    const [row] = await this.db
      .select()
      .from(schema.orders)
      .where(eq(schema.orders.id, id))
      .limit(1);

    if (!row) return null;
    const [attached] = await this.attachDetails([row]);
    return attached ?? null;
  }

  async getOrderByNumber(orderNumber: string): Promise<OrderWithDetails | null> {
    const [row] = await this.db
      .select()
      .from(schema.orders)
      .where(eq(schema.orders.orderNumber, orderNumber))
      .limit(1);

    if (!row) return null;
    const [attached] = await this.attachDetails([row]);
    return attached ?? null;
  }

  async getOrderByIdempotencyKey(idempotencyKey: string): Promise<OrderWithDetails | null> {
    const [row] = await this.db
      .select()
      .from(schema.orders)
      .where(eq(schema.orders.idempotencyKey, idempotencyKey))
      .limit(1);

    if (!row) return null;
    const [attached] = await this.attachDetails([row]);
    return attached ?? null;
  }

  async getOrderByIdOrNumber(idOrNumber: string): Promise<OrderWithDetails | null> {
    const [row] = await this.db
      .select()
      .from(schema.orders)
      .where(or(eq(schema.orders.id, idOrNumber), eq(schema.orders.orderNumber, idOrNumber)))
      .limit(1);

    if (!row) return null;
    const [attached] = await this.attachDetails([row]);
    return attached ?? null;
  }

  async listUserOrders(userId: string, limit = 50): Promise<OrderWithDetails[]> {
    const rows = await this.db
      .select()
      .from(schema.orders)
      .where(eq(schema.orders.userId, userId))
      .orderBy(desc(schema.orders.createdAt))
      .limit(limit);

    return this.attachDetails(rows);
  }

  async listAdminOrders(query: ListAdminOrdersQuery): Promise<PaginatedOrdersResult> {
    const conditions = [];

    if (query.status) {
      conditions.push(eq(schema.orders.status, query.status));
    }
    if (query.paymentMethod) {
      conditions.push(eq(schema.orders.paymentMethod, query.paymentMethod));
    }
    if (query.paymentReviewStatus) {
      const subRows = await this.db
        .select({ orderId: schema.paymentSubmission.orderId })
        .from(schema.paymentSubmission)
        .where(eq(schema.paymentSubmission.status, query.paymentReviewStatus));

      if (subRows.length === 0) {
        return { items: [], total: 0 };
      }
      conditions.push(
        inArray(
          schema.orders.id,
          subRows.map((item) => item.orderId),
        ),
      );
    }
    if (query.q) {
      const pattern = `%${query.q}%`;
      conditions.push(
        or(
          ilike(schema.orders.orderNumber, pattern),
          ilike(schema.orders.productName, pattern),
          ilike(schema.orders.offerName, pattern),
          ilike(schema.orders.contactPhone, pattern),
        )!,
      );
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
    const offset = (query.page - 1) * query.pageSize;

    const [[countRow], rows] = await Promise.all([
      this.db.select({ total: count() }).from(schema.orders).where(whereClause),
      this.db
        .select()
        .from(schema.orders)
        .where(whereClause)
        .orderBy(desc(schema.orders.createdAt))
        .limit(query.pageSize)
        .offset(offset),
    ]);

    return {
      items: await this.attachDetails(rows),
      total: countRow?.total ?? 0,
    };
  }

  async upsertPaymentSubmission(input: UpsertPaymentSubmissionInput): Promise<OrderWithDetails> {
    const now = new Date();
    await this.db
      .insert(schema.paymentSubmission)
      .values({
        id: randomUUID(),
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
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: schema.paymentSubmission.orderId,
        set: {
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
          updatedAt: now,
        },
      });

    const loaded = await this.getOrderById(input.orderId);
    if (!loaded) {
      throw new Error(`Order "${input.orderId}" not found after payment submission`);
    }
    return loaded;
  }

  async reviewPaymentSubmission(
    orderId: string,
    input: ReviewPaymentSubmissionInput,
  ): Promise<OrderWithDetails> {
    await this.db.transaction(async (tx) => {
      const nextStatus: PaymentSubmissionStatus =
        input.decision === "APPROVE" ? "APPROVED" : "REJECTED";

      await tx
        .update(schema.paymentSubmission)
        .set({
          status: nextStatus,
          reviewedBy: input.reviewedBy,
          reviewNote: input.reviewNote ?? null,
          reviewedAt: input.reviewedAt,
          updatedAt: input.reviewedAt,
        })
        .where(eq(schema.paymentSubmission.orderId, orderId));

      if (input.decision === "APPROVE") {
        const [updatedOrder] = await tx
          .update(schema.orders)
          .set({
            status: "PAID",
            paidAt: input.reviewedAt,
            updatedAt: input.reviewedAt,
          })
          .where(eq(schema.orders.id, orderId))
          .returning();

        if (!updatedOrder) {
          throw new Error(`Order "${orderId}" not found during payment approval`);
        }

        await tx
          .insert(schema.orderFulfillment)
          .values({
            id: randomUUID(),
            orderId,
            supplierCode: updatedOrder.supplierCode,
            idempotencyKey: `fulfill:${orderId}`,
            status: "QUEUED",
            attemptCount: 0,
            createdAt: input.reviewedAt,
            updatedAt: input.reviewedAt,
          })
          .onConflictDoNothing({
            target: schema.orderFulfillment.orderId,
          });
      }
    });

    const loaded = await this.getOrderById(orderId);
    if (!loaded) {
      throw new Error(`Order "${orderId}" not found after payment review`);
    }
    return loaded;
  }

  async markOrderPaidAndQueueFulfillment(orderId: string, paidAt: Date): Promise<OrderWithDetails> {
    await this.db.transaction(async (tx) => {
      const [updatedOrder] = await tx
        .update(schema.orders)
        .set({
          status: "PAID",
          paidAt,
          updatedAt: paidAt,
        })
        .where(eq(schema.orders.id, orderId))
        .returning();

      if (!updatedOrder) {
        throw new Error(`Order "${orderId}" not found while marking paid`);
      }

      await tx
        .insert(schema.orderFulfillment)
        .values({
          id: randomUUID(),
          orderId,
          supplierCode: updatedOrder.supplierCode,
          idempotencyKey: `fulfill:${orderId}`,
          status: "QUEUED",
          attemptCount: 0,
          createdAt: paidAt,
          updatedAt: paidAt,
        })
        .onConflictDoNothing({
          target: schema.orderFulfillment.orderId,
        });
    });

    const loaded = await this.getOrderById(orderId);
    if (!loaded) {
      throw new Error(`Order "${orderId}" not found after queueing fulfillment`);
    }
    return loaded;
  }

  async cancelOrder(orderId: string): Promise<OrderWithDetails | null> {
    const [updated] = await this.db
      .update(schema.orders)
      .set({
        status: "CANCELLED",
        updatedAt: new Date(),
      })
      .where(eq(schema.orders.id, orderId))
      .returning();

    if (!updated) return null;
    const [attached] = await this.attachDetails([updated]);
    return attached ?? null;
  }

  async getFulfillmentByOrderId(orderId: string): Promise<OrderFulfillmentRecord | null> {
    const [row] = await this.db
      .select()
      .from(schema.orderFulfillment)
      .where(eq(schema.orderFulfillment.orderId, orderId))
      .limit(1);

    return row ? mapFulfillmentRow(row) : null;
  }

  async getFulfillmentById(id: string): Promise<OrderFulfillmentRecord | null> {
    const [row] = await this.db
      .select()
      .from(schema.orderFulfillment)
      .where(eq(schema.orderFulfillment.id, id))
      .limit(1);

    return row ? mapFulfillmentRow(row) : null;
  }

  async resetFulfillmentForRetry(orderId: string): Promise<OrderWithDetails> {
    const now = new Date();
    await this.db.transaction(async (tx) => {
      await tx
        .update(schema.orderFulfillment)
        .set({
          status: "QUEUED",
          failCode: null,
          failureReason: null,
          updatedAt: now,
        })
        .where(eq(schema.orderFulfillment.orderId, orderId));

      await tx
        .update(schema.orders)
        .set({
          status: "PAID",
          updatedAt: now,
        })
        .where(eq(schema.orders.id, orderId));
    });

    const loaded = await this.getOrderById(orderId);
    if (!loaded) {
      throw new Error(`Order "${orderId}" not found after retry reset`);
    }
    return loaded;
  }

  async updateFulfillmentAndOrder(
    fulfillmentId: string,
    fulfillmentPatch: UpdateFulfillmentPatch,
    orderPatch?: UpdateOrderPatch,
  ): Promise<OrderWithDetails> {
    const orderId = await this.db.transaction(async (tx) => {
      const now = new Date();
      const [updatedFulfillment] = await tx
        .update(schema.orderFulfillment)
        .set({
          ...(fulfillmentPatch.supplierOrderId !== undefined
            ? { supplierOrderId: fulfillmentPatch.supplierOrderId }
            : {}),
          ...(fulfillmentPatch.status !== undefined ? { status: fulfillmentPatch.status } : {}),
          ...(fulfillmentPatch.attemptCount !== undefined
            ? { attemptCount: fulfillmentPatch.attemptCount }
            : {}),
          ...(fulfillmentPatch.failCode !== undefined
            ? { failCode: fulfillmentPatch.failCode }
            : {}),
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
        })
        .where(eq(schema.orderFulfillment.id, fulfillmentId))
        .returning();

      if (!updatedFulfillment) {
        throw new Error(`Order fulfillment "${fulfillmentId}" not found`);
      }

      if (orderPatch && (orderPatch.status !== undefined || orderPatch.completedAt !== undefined)) {
        await tx
          .update(schema.orders)
          .set({
            ...(orderPatch.status !== undefined ? { status: orderPatch.status } : {}),
            ...(orderPatch.completedAt !== undefined
              ? { completedAt: orderPatch.completedAt }
              : {}),
            updatedAt: now,
          })
          .where(eq(schema.orders.id, updatedFulfillment.orderId));
      }

      return updatedFulfillment.orderId;
    });

    const loaded = await this.getOrderById(orderId);
    if (!loaded) {
      throw new Error(`Order "${orderId}" not found after fulfillment update`);
    }
    return loaded;
  }

  async listPaymentAccounts(): Promise<PaymentAccountRecord[]> {
    const rows = await this.db.select().from(schema.paymentAccount);
    return rows.map((row) => ({
      ...row,
      method: row.method as "KPAY" | "WAVEPAY",
    }));
  }

  async upsertPaymentAccount(input: UpsertPaymentAccountInput): Promise<PaymentAccountRecord> {
    const now = new Date();
    const [row] = await this.db
      .insert(schema.paymentAccount)
      .values({
        method: input.method,
        accountName: input.accountName,
        accountNumber: input.accountNumber,
        qrImageUrl: input.qrImageUrl ?? null,
        note: input.note ?? null,
        isActive: input.isActive,
        updatedBy: input.updatedBy,
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: schema.paymentAccount.method,
        set: {
          accountName: input.accountName,
          accountNumber: input.accountNumber,
          qrImageUrl: input.qrImageUrl ?? null,
          note: input.note ?? null,
          isActive: input.isActive,
          updatedBy: input.updatedBy,
          updatedAt: now,
        },
      })
      .returning();

    if (!row) {
      throw new Error(`Payment account "${input.method}" not found after upsert`);
    }

    return {
      ...row,
      method: row.method as "KPAY" | "WAVEPAY",
    };
  }
}
