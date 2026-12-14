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
