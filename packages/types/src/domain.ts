import { z } from "zod";

export const ProductTypeSchema = z.enum(["GAME_TOPUP", "SUBSCRIPTION", "DIGITAL_CODE"]);
export type ProductType = z.infer<typeof ProductTypeSchema>;

export const OrderStatusSchema = z.enum([
  "PENDING_PAYMENT",
  "PAID",
  "PROCESSING",
  "COMPLETED",
  "FAILED",
  "REFUNDED",
  "CANCELLED",
]);
export type OrderStatus = z.infer<typeof OrderStatusSchema>;

export const FulfillmentStatusSchema = z.enum(["QUEUED", "SUBMITTED", "DELIVERED", "FAILED"]);
export type FulfillmentStatus = z.infer<typeof FulfillmentStatusSchema>;

export const SalesChannelSchema = z.enum(["WEB", "TELEGRAM_MINI_APP", "TELEGRAM_BOT", "ADMIN"]);
export type SalesChannel = z.infer<typeof SalesChannelSchema>;

export const UserRoleSchema = z.enum(["CUSTOMER", "RESELLER", "STAFF", "ADMIN"]);
export type UserRole = z.infer<typeof UserRoleSchema>;

export const DeliveryModeSchema = z.enum(["INSTANT", "MANUAL"]);
export type DeliveryMode = z.infer<typeof DeliveryModeSchema>;

export const ProductInputFieldTypeSchema = z.enum(["text", "number", "select", "email"]);
export type ProductInputFieldType = z.infer<typeof ProductInputFieldTypeSchema>;

export const ProductInputFieldOptionSchema = z.object({
  value: z.string(),
  label: z.string(),
});

export const ProductInputFieldSchema = z.object({
  key: z.string().min(1),
  label: z.string().min(1),
  type: ProductInputFieldTypeSchema.default("text"),
  required: z.boolean().default(true),
  placeholder: z.string().optional(),
  options: z.array(ProductInputFieldOptionSchema).optional(),
});
export type ProductInputField = z.infer<typeof ProductInputFieldSchema>;

export const SupplierFailCodeSchema = z.enum([
  "out_of_stock",
  "stock_short",
  "price_changed",
  "offer_gone",
  "account_problem",
  "region_restricted",
  "limit_exceeded",
  "timed_out",
  "cancelled",
  "declined",
]);
export type SupplierFailCode = z.infer<typeof SupplierFailCodeSchema>;

export const SyncScopeSchema = z.enum(["BRANDS", "CATEGORY_OFFERS", "PUBLISHED_OFFERS"]);
export type SyncScope = z.infer<typeof SyncScopeSchema>;

export const SyncRunStatusSchema = z.enum(["RUNNING", "COMPLETED", "FAILED"]);
export type SyncRunStatus = z.infer<typeof SyncRunStatusSchema>;

export const SyncTriggerSourceSchema = z.enum(["SCHEDULE", "ADMIN", "CLI"]);
export type SyncTriggerSource = z.infer<typeof SyncTriggerSourceSchema>;

export const PaymentMethodSchema = z.enum(["KPAY", "WAVEPAY", "WALLET"]);
export type PaymentMethod = z.infer<typeof PaymentMethodSchema>;

export const PaymentSubmissionStatusSchema = z.enum(["PENDING_REVIEW", "APPROVED", "REJECTED"]);
export type PaymentSubmissionStatus = z.infer<typeof PaymentSubmissionStatusSchema>;

export const WalletLedgerTypeSchema = z.enum([
  "TOPUP_CREDIT",
  "ORDER_DEBIT",
  "ORDER_REFUND",
  "ADMIN_ADJUSTMENT",
]);
export type WalletLedgerType = z.infer<typeof WalletLedgerTypeSchema>;
