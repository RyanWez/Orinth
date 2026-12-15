import { Queue } from "bullmq";
import type Redis from "ioredis";
import { QUEUE_NAMES } from "@orinth/config";
import type {
  FulfillOrderJob,
  PollFulfillmentStatusJob,
  SendNotificationJob,
  SyncSupplierCatalogJob,
} from "@orinth/types";

export function createQueues(connection: Redis) {
  return {
    orderFulfillment: new Queue<FulfillOrderJob>(QUEUE_NAMES.ORDER_FULFILLMENT, { connection }),
    fulfillmentPoll: new Queue<PollFulfillmentStatusJob>(QUEUE_NAMES.FULFILLMENT_POLL, {
      connection,
    }),
    notifications: new Queue<SendNotificationJob>(QUEUE_NAMES.NOTIFICATIONS, { connection }),
    supplierSync: new Queue<SyncSupplierCatalogJob>(QUEUE_NAMES.SUPPLIER_SYNC, { connection }),
  };
}

export type WorkerQueues = ReturnType<typeof createQueues>;
