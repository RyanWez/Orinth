import { z } from "zod";
import { SyncScopeSchema, SyncTriggerSourceSchema } from "./domain";

export const FulfillOrderJobSchema = z.object({
  orderId: z.string().min(1),
  supplierCode: z.string().min(1),
  idempotencyKey: z.string().min(1),
  attempt: z.number().int().nonnegative().default(0),
});
export type FulfillOrderJob = z.infer<typeof FulfillOrderJobSchema>;

export const SendNotificationJobSchema = z.object({
  recipientUserId: z.string().min(1),
  channel: z.enum(["TELEGRAM", "EMAIL"]),
  template: z.string().min(1),
  payload: z.record(z.string(), z.unknown()),
});
export type SendNotificationJob = z.infer<typeof SendNotificationJobSchema>;

export const SyncSupplierCatalogJobSchema = z.object({
  supplierCode: z.string().min(1),
  scope: SyncScopeSchema.default("PUBLISHED_OFFERS"),
  externalCategoryId: z.string().min(1).optional(),
  triggeredBy: SyncTriggerSourceSchema,
  autoPublishNew: z.boolean().default(false),
});
export type SyncSupplierCatalogJob = z.infer<typeof SyncSupplierCatalogJobSchema>;

export const PollFulfillmentStatusJobSchema = z.object({
  orderId: z.string().min(1),
  fulfillmentId: z.string().min(1),
  supplierCode: z.string().min(1),
  supplierOrderId: z.string().min(1),
  pollAttempt: z.number().int().nonnegative().default(0),
});
export type PollFulfillmentStatusJob = z.infer<typeof PollFulfillmentStatusJobSchema>;
