import { SupplierAdapterError, type SupplierRegistry } from "@orinth/suppliers";
import type { FulfillOrderJob, PollFulfillmentStatusJob, SupplierFailCode } from "@orinth/types";
import { NotFoundError } from "../errors";
import type { OrderRepository, OrderWithDetails } from "../repositories/order.repository";
import type { FulfillmentJobScheduler } from "./fulfillment.scheduler";
import type { WalletService } from "./wallet.service";

const POLL_DELAYS_MS = [5_000, 10_000, 15_000, 30_000, 60_000] as const;
const MAX_POLL_ATTEMPTS = 20;

export interface FulfillmentServiceDeps {
  orderRepo: OrderRepository;
  suppliers: SupplierRegistry;
  walletService: WalletService;
  scheduler: FulfillmentJobScheduler;
}

export class FulfillmentService {
  constructor(private readonly deps: FulfillmentServiceDeps) {}

  private async failFulfillmentAndMaybeRefund(params: {
    entry: OrderWithDetails;
    fulfillmentId: string;
    attemptCount?: number;
    failCode?: SupplierFailCode | null;
    failureReason: string;
    lastPolledAt?: Date;
    rawPayload?: Record<string, unknown> | null;
  }): Promise<void> {
    const { order } = params.entry;
    let nextOrderStatus: "FAILED" | "REFUNDED" = "FAILED";

    if (order.paymentMethod === "WALLET" && order.userId) {
      await this.deps.walletService.refundOrder({
        userId: order.userId,
        orderId: order.id,
        currency: order.currency,
        amountMinor: order.totalPriceMinor,
        note: `Automatic refund: ${params.failureReason}`,
      });
      nextOrderStatus = "REFUNDED";
    }

    await this.deps.orderRepo.updateFulfillmentAndOrder(
      params.fulfillmentId,
      {
        status: "FAILED",
        ...(params.attemptCount !== undefined ? { attemptCount: params.attemptCount } : {}),
        failCode: params.failCode ?? null,
        failureReason: params.failureReason,
        ...(params.lastPolledAt !== undefined ? { lastPolledAt: params.lastPolledAt } : {}),
        ...(params.rawPayload !== undefined ? { rawPayload: params.rawPayload } : {}),
      },
      {
        status: nextOrderStatus,
      },
    );
  }

  async processFulfillmentJob(job: FulfillOrderJob): Promise<void> {
    const entry = await this.deps.orderRepo.getOrderById(job.orderId);
    if (!entry) {
      throw new NotFoundError(`Order "${job.orderId}" not found for fulfillment`, {
        orderId: job.orderId,
      });
    }

    const fulfillment =
      entry.fulfillment ?? (await this.deps.orderRepo.getFulfillmentByOrderId(job.orderId));
    if (!fulfillment) {
      throw new NotFoundError(`Fulfillment record missing for order "${job.orderId}"`, {
        orderId: job.orderId,
      });
    }

    if (fulfillment.status === "DELIVERED" || fulfillment.status === "FAILED") {
      return;
    }

    if (fulfillment.status === "SUBMITTED" && fulfillment.supplierOrderId) {
      await this.deps.scheduler.enqueueStatusPoll(
        {
          orderId: entry.order.id,
          fulfillmentId: fulfillment.id,
          supplierCode: fulfillment.supplierCode,
          supplierOrderId: fulfillment.supplierOrderId,
          pollAttempt: 0,
        },
        POLL_DELAYS_MS[0],
      );
      return;
    }

    const adapter = this.deps.suppliers.get(fulfillment.supplierCode);
    const nextAttempt = fulfillment.attemptCount + 1;

    try {
      const response = await adapter.submitFulfillment({
        orderId: entry.order.id,
        idempotencyKey: fulfillment.idempotencyKey,
        productType: entry.order.productType,
        externalCategoryId: entry.order.externalCategoryId,
        externalSku: entry.order.externalOfferId,
        quantity: entry.order.quantity,
        targetAccount: entry.order.targetAccount,
      });

      const now = new Date();
      if (response.status === "DELIVERED") {
        await this.deps.orderRepo.updateFulfillmentAndOrder(
          fulfillment.id,
          {
            status: "DELIVERED",
            supplierOrderId: response.supplierOrderId,
            attemptCount: nextAttempt,
            rawPayload: response.rawPayload ?? null,
            submittedAt: fulfillment.submittedAt ?? now,
            completedAt: now,
          },
          {
            status: "COMPLETED",
            completedAt: now,
          },
        );
        return;
      }

      if (response.status === "FAILED") {
        await this.failFulfillmentAndMaybeRefund({
          entry,
          fulfillmentId: fulfillment.id,
          attemptCount: nextAttempt,
          failureReason: "Supplier rejected fulfillment submission",
          rawPayload: response.rawPayload ?? null,
        });
        return;
      }

      await this.deps.orderRepo.updateFulfillmentAndOrder(
        fulfillment.id,
        {
          status: "SUBMITTED",
          supplierOrderId: response.supplierOrderId,
          attemptCount: nextAttempt,
          rawPayload: response.rawPayload ?? null,
          submittedAt: fulfillment.submittedAt ?? now,
        },
        {
          status: "PROCESSING",
        },
      );

      await this.deps.scheduler.enqueueStatusPoll(
        {
          orderId: entry.order.id,
          fulfillmentId: fulfillment.id,
          supplierCode: fulfillment.supplierCode,
          supplierOrderId: response.supplierOrderId,
          pollAttempt: 0,
        },
        POLL_DELAYS_MS[0],
      );
    } catch (error) {
      if (error instanceof SupplierAdapterError && !error.retryable) {
        await this.failFulfillmentAndMaybeRefund({
          entry,
          fulfillmentId: fulfillment.id,
          attemptCount: nextAttempt,
          failureReason: error.message,
        });
        return;
      }

      await this.deps.orderRepo.updateFulfillmentAndOrder(fulfillment.id, {
        attemptCount: nextAttempt,
        failureReason: error instanceof Error ? error.message : "Transient fulfillment failure",
      });
      throw error;
    }
  }

  async pollFulfillmentStatus(job: PollFulfillmentStatusJob): Promise<void> {
    const entry = await this.deps.orderRepo.getOrderById(job.orderId);
    if (!entry) {
      return;
    }

    const fulfillment = entry.fulfillment;
    if (!fulfillment) {
      return;
    }

    if (fulfillment.status === "DELIVERED" || fulfillment.status === "FAILED") {
      return;
    }

    const adapter = this.deps.suppliers.get(fulfillment.supplierCode);
    const statusResponse = await adapter.getFulfillmentStatus(job.supplierOrderId);
    const now = new Date();

    if (statusResponse.status === "DELIVERED") {
      await this.deps.orderRepo.updateFulfillmentAndOrder(
        fulfillment.id,
        {
          status: "DELIVERED",
          deliveredPayload: statusResponse.deliveredPayload ?? null,
          lastPolledAt: now,
          completedAt: now,
        },
        {
          status: "COMPLETED",
          completedAt: now,
        },
      );
      return;
    }

    if (statusResponse.status === "FAILED") {
      await this.failFulfillmentAndMaybeRefund({
        entry,
        fulfillmentId: fulfillment.id,
        failCode: statusResponse.failCode ?? null,
        failureReason:
          statusResponse.failureReason ??
          (statusResponse.failCode
            ? `Supplier failed (${statusResponse.failCode})`
            : "Supplier fulfillment failed"),
        lastPolledAt: now,
      });
      return;
    }

    await this.deps.orderRepo.updateFulfillmentAndOrder(fulfillment.id, {
      lastPolledAt: now,
    });

    if (job.pollAttempt < MAX_POLL_ATTEMPTS) {
      const nextAttempt = job.pollAttempt + 1;
      const delayIndex = Math.min(job.pollAttempt, POLL_DELAYS_MS.length - 1);
      const delayMs = POLL_DELAYS_MS[delayIndex] ?? 60_000;

      await this.deps.scheduler.enqueueStatusPoll(
        {
          ...job,
          pollAttempt: nextAttempt,
        },
        delayMs,
      );
    }
  }
}
