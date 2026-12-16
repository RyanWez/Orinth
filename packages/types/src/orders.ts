import { z } from "zod";
import { CurrencyCodeSchema, MoneySchema, PaginationQuerySchema } from "./common";
import {
  FulfillmentStatusSchema,
  OrderStatusSchema,
  PaymentMethodSchema,
  PaymentSubmissionStatusSchema,
  ProductTypeSchema,
  SalesChannelSchema,
  SupplierFailCodeSchema,
  WalletLedgerTypeSchema,
} from "./domain";

export const PaymentAccountInfoSchema = z.object({
  method: z.enum(["KPAY", "WAVEPAY"]),
  accountName: z.string(),
  accountNumber: z.string(),
  qrImageUrl: z.string().nullable().optional(),
  note: z.string().optional(),
  isActive: z.boolean().optional(),
});
export type PaymentAccountInfo = z.infer<typeof PaymentAccountInfoSchema>;

export const UpdatePaymentAccountBodySchema = z.object({
  method: z.enum(["KPAY", "WAVEPAY"]),
  accountName: z.string().trim().min(1).max(120),
  accountNumber: z.string().trim().min(3).max(60),
  qrImageUrl: z.string().trim().min(1).max(2000).nullable().optional(),
  note: z.string().trim().max(500).nullable().optional(),
  isActive: z.boolean().default(true),
});
export type UpdatePaymentAccountBody = z.infer<typeof UpdatePaymentAccountBodySchema>;

export const CreateOrderBodySchema = z.object({
  offerId: z.string().trim().min(1),
  quantity: z.number().int().min(1).max(20).default(1),
  currency: CurrencyCodeSchema.default("MMK"),
  paymentMethod: PaymentMethodSchema,
  targetAccount: z.record(z.string().trim().min(1), z.string().trim().min(1).max(200)),
  customerNote: z.string().trim().max(500).optional(),
  contactPhone: z.string().trim().min(5).max(40).optional(),
  channel: SalesChannelSchema.default("WEB"),
  idempotencyKey: z.string().trim().min(8).max(128),
});
export type CreateOrderBody = z.infer<typeof CreateOrderBodySchema>;

export const SubmitPaymentSlipBodySchema = z.object({
  paymentMethod: z.enum(["KPAY", "WAVEPAY"]),
  transactionRef: z.string().trim().min(3).max(120),
  senderName: z.string().trim().min(1).max(120),
  senderPhone: z.string().trim().min(5).max(40).optional(),
  amountMinor: z.number().int().positive(),
  slipImageUrl: z.string().trim().min(1).max(2000),
  note: z.string().trim().max(500).optional(),
});
export type SubmitPaymentSlipBody = z.infer<typeof SubmitPaymentSlipBodySchema>;

export const ReviewPaymentSubmissionBodySchema = z.object({
  decision: z.enum(["APPROVE", "REJECT"]),
  reviewNote: z.string().trim().max(500).optional(),
});
export type ReviewPaymentSubmissionBody = z.infer<typeof ReviewPaymentSubmissionBodySchema>;

export const AdjustWalletBodySchema = z.object({
  userId: z.string().trim().min(1),
  currency: CurrencyCodeSchema.default("MMK"),
  amountMinor: z
    .number()
    .int()
    .refine((value) => value !== 0, { message: "amountMinor must be non-zero" }),
  type: z.enum(["TOPUP_CREDIT", "ADMIN_ADJUSTMENT"]).default("TOPUP_CREDIT"),
  referenceId: z.string().trim().min(1).max(128),
  note: z.string().trim().max(500).optional(),
});
export type AdjustWalletBody = z.infer<typeof AdjustWalletBodySchema>;

export const ListAdminOrdersQuerySchema = PaginationQuerySchema.extend({
  q: z.string().trim().min(1).optional(),
  status: OrderStatusSchema.optional(),
  paymentMethod: PaymentMethodSchema.optional(),
  paymentReviewStatus: PaymentSubmissionStatusSchema.optional(),
});
export type ListAdminOrdersQuery = z.infer<typeof ListAdminOrdersQuerySchema>;

export const PaymentSubmissionDtoSchema = z.object({
  id: z.string(),
  orderId: z.string(),
  paymentMethod: z.enum(["KPAY", "WAVEPAY"]),
  status: PaymentSubmissionStatusSchema,
  amount: MoneySchema,
  transactionRef: z.string(),
  senderName: z.string(),
  senderPhone: z.string().nullable(),
  slipImageUrl: z.string(),
  note: z.string().nullable(),
  reviewedBy: z.string().nullable(),
  reviewNote: z.string().nullable(),
  reviewedAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type PaymentSubmissionDto = z.infer<typeof PaymentSubmissionDtoSchema>;

export const OrderFulfillmentPublicDtoSchema = z.object({
  id: z.string(),
  status: FulfillmentStatusSchema,
  failureReason: z.string().nullable(),
  deliveredPayload: z.record(z.string(), z.unknown()).nullable(),
  submittedAt: z.string().nullable(),
  completedAt: z.string().nullable(),
  updatedAt: z.string(),
});
export type OrderFulfillmentPublicDto = z.infer<typeof OrderFulfillmentPublicDtoSchema>;

export const OrderFulfillmentAdminDtoSchema = OrderFulfillmentPublicDtoSchema.extend({
  supplierCode: z.string(),
  idempotencyKey: z.string(),
  supplierOrderId: z.string().nullable(),
  attemptCount: z.number().int(),
  failCode: SupplierFailCodeSchema.nullable(),
  rawPayload: z.record(z.string(), z.unknown()).nullable(),
  lastPolledAt: z.string().nullable(),
});
export type OrderFulfillmentAdminDto = z.infer<typeof OrderFulfillmentAdminDtoSchema>;

export const PublicOrderDtoSchema = z.object({
  id: z.string(),
  orderNumber: z.string(),
  trackingToken: z.string().optional(),
  status: OrderStatusSchema,
  paymentMethod: PaymentMethodSchema,
  channel: SalesChannelSchema,
  productName: z.string(),
  productSlug: z.string(),
  productType: ProductTypeSchema,
  offerName: z.string(),
  quantity: z.number().int(),
  unitPrice: MoneySchema,
  totalPrice: MoneySchema,
  targetAccount: z.record(z.string(), z.string()),
  customerNote: z.string().nullable(),
  contactPhone: z.string().nullable(),
  paymentSubmission: PaymentSubmissionDtoSchema.nullable(),
  fulfillment: OrderFulfillmentPublicDtoSchema.nullable(),
  paidAt: z.string().nullable(),
  completedAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type PublicOrderDto = z.infer<typeof PublicOrderDtoSchema>;

export const AdminOrderDtoSchema = z.object({
  id: z.string(),
  orderNumber: z.string(),
  userId: z.string().nullable(),
  status: OrderStatusSchema,
  paymentMethod: PaymentMethodSchema,
  channel: SalesChannelSchema,
  productId: z.string(),
  offerId: z.string(),
  supplierCode: z.string(),
  externalCategoryId: z.string(),
  externalOfferId: z.string(),
  productName: z.string(),
  productSlug: z.string(),
  productType: ProductTypeSchema,
  offerName: z.string(),
  quantity: z.number().int(),
  unitPrice: MoneySchema,
  totalPrice: MoneySchema,
  supplierUnitCostUsd4: z.number().int().nonnegative(),
  targetAccount: z.record(z.string(), z.string()),
  customerNote: z.string().nullable(),
  contactPhone: z.string().nullable(),
  paymentSubmission: PaymentSubmissionDtoSchema.nullable(),
  fulfillment: OrderFulfillmentAdminDtoSchema.nullable(),
  paidAt: z.string().nullable(),
  completedAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type AdminOrderDto = z.infer<typeof AdminOrderDtoSchema>;

export const WalletAccountDtoSchema = z.object({
  id: z.string(),
  userId: z.string(),
  currency: CurrencyCodeSchema,
  balanceMinor: z.number().int().nonnegative(),
  updatedAt: z.string(),
});
export type WalletAccountDto = z.infer<typeof WalletAccountDtoSchema>;

export const WalletLedgerEntryDtoSchema = z.object({
  id: z.string(),
  walletAccountId: z.string(),
  orderId: z.string().nullable(),
  type: WalletLedgerTypeSchema,
  amountMinor: z.number().int(),
  balanceAfterMinor: z.number().int().nonnegative(),
  currency: CurrencyCodeSchema,
  referenceId: z.string(),
  note: z.string().nullable(),
  createdBy: z.string().nullable(),
  createdAt: z.string(),
});
export type WalletLedgerEntryDto = z.infer<typeof WalletLedgerEntryDtoSchema>;

export const WalletSummaryDtoSchema = z.object({
  account: WalletAccountDtoSchema,
  entries: z.array(WalletLedgerEntryDtoSchema),
});
export type WalletSummaryDto = z.infer<typeof WalletSummaryDtoSchema>;
