import { Worker } from "bullmq";
import type Redis from "ioredis";
import { QUEUE_NAMES } from "@orinth/config";
import type { CatalogSyncService } from "@orinth/core";
import type { SupplierRegistry } from "@orinth/suppliers";
import {
  FulfillOrderJobSchema,
  SendNotificationJobSchema,
  SyncSupplierCatalogJobSchema,
} from "@orinth/types";

export interface StartWorkersOptions {
  connection: Redis;
  concurrency: number;
  suppliers: SupplierRegistry;
  catalogSyncService: CatalogSyncService;
}

export function startWorkers(options: StartWorkersOptions): Worker[] {
  const fulfillmentWorker = new Worker(
    QUEUE_NAMES.ORDER_FULFILLMENT,
    async (job) => {
      const payload = FulfillOrderJobSchema.parse(job.data);
      const adapter = options.suppliers.get(payload.supplierCode);
      console.log(
        `[worker:${QUEUE_NAMES.ORDER_FULFILLMENT}] Job ${job.id ?? "unknown"} validated for order ${payload.orderId} via ${adapter.code}`,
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

  const workers = [fulfillmentWorker, notificationWorker, supplierSyncWorker];
  for (const worker of workers) {
    worker.on("failed", (job, error) => {
      console.error(`[worker:${worker.name}] Job ${job?.id ?? "unknown"} failed:`, error);
    });
  }

  return workers;
}
