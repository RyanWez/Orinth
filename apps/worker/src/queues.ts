import { Queue } from "bullmq";
import type Redis from "ioredis";
import { QUEUE_NAMES } from "@orinth/config";
import type { FulfillOrderJob, SendNotificationJob, SyncSupplierCatalogJob } from "@orinth/types";

export function createQueues(connection: Redis) {
  return {
    orderFulfillment: new Queue<FulfillOrderJob>(QUEUE_NAMES.ORDER_FULFILLMENT, { connection }),
    notifications: new Queue<SendNotificationJob>(QUEUE_NAMES.NOTIFICATIONS, { connection }),
    supplierSync: new Queue<SyncSupplierCatalogJob>(QUEUE_NAMES.SUPPLIER_SYNC, { connection }),
  };
}
