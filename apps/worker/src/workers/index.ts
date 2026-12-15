import { Worker } from "bullmq";
import type Redis from "ioredis";
import { QUEUE_NAMES } from "@orinth/config";
import type { CatalogSyncService, FulfillmentService } from "@orinth/core";
import {
  FulfillOrderJobSchema,
  PollFulfillmentStatusJobSchema,
  SendNotificationJobSchema,
  SyncSupplierCatalogJobSchema,
} from "@orinth/types";

export interface StartWorkersOptions {
  connection: Redis;
  concurrency: number;
  fulfillmentService: FulfillmentService;
  catalogSyncService: CatalogSyncService;
}

export function startWorkers(options: StartWorkersOptions): Worker[] {
  const fulfillmentWorker = new Worker(
    QUEUE_NAMES.ORDER_FULFILLMENT,
    async (job) => {
      const payload = FulfillOrderJobSchema.parse(job.data);
      await options.fulfillmentService.processFulfillmentJob(payload);
      console.log(
        `[worker:${QUEUE_NAMES.ORDER_FULFILLMENT}] Job ${job.id ?? "unknown"} processed for order ${payload.orderId}`,
      );
    },
    {
      connection: options.connection,
      concurrency: options.concurrency,
    },
  );

  const pollWorker = new Worker(
    QUEUE_NAMES.FULFILLMENT_POLL,
    async (job) => {
      const payload = PollFulfillmentStatusJobSchema.parse(job.data);
      await options.fulfillmentService.pollFulfillmentStatus(payload);
      console.log(
        `[worker:${QUEUE_NAMES.FULFILLMENT_POLL}] Job ${job.id ?? "unknown"} polled order ${payload.orderId} (attempt=${payload.pollAttempt})`,
      );
    },
    {
      connection: options.connection,
      concurrency: options.concurrency,
    },
  );

  const notificationWorker = new Worker(
    QUEUE_NAMES.NOTIFICATIONS,
    async (job) => {
      const payload = SendNotificationJobSchema.parse(job.data);
      console.log(
        `[worker:${QUEUE_NAMES.NOTIFICATIONS}] Job ${job.id ?? "unknown"} validated for user ${payload.recipientUserId} (${payload.channel})`,
      );
    },
    {
      connection: options.connection,
      concurrency: options.concurrency,
    },
  );

  const supplierSyncWorker = new Worker(
    QUEUE_NAMES.SUPPLIER_SYNC,
    async (job) => {
      const payload = SyncSupplierCatalogJobSchema.parse(job.data);
      const run = await options.catalogSyncService.syncCatalog({
        supplierCode: payload.supplierCode,
        scope: payload.scope,
        externalCategoryId: payload.externalCategoryId,
        triggeredBy: payload.triggeredBy,
        autoPublishNew: payload.autoPublishNew,
      });
      console.log(
        `[worker:${QUEUE_NAMES.SUPPLIER_SYNC}] Job ${job.id ?? "unknown"} synced ${run.supplierCode} (${run.scope}): products=${run.productsUpserted}, offers=${run.offersUpserted}, deactivated=${run.offersDeactivated}`,
      );
    },
    {
      connection: options.connection,
      concurrency: 1,
    },
  );

  const workers = [fulfillmentWorker, pollWorker, notificationWorker, supplierSyncWorker];
  for (const worker of workers) {
    worker.on("failed", (job, error) => {
      console.error(`[worker:${worker.name}] Job ${job?.id ?? "unknown"} failed:`, error);
    });
  }

  return workers;
}
