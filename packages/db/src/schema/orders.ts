import {
  bigint,
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { user } from "./auth";
import { catalogOffer, catalogProduct } from "./catalog";
import { supplier } from "./suppliers";

export const orders = pgTable(
  "orders",
  {
    id: text("id").primaryKey(),
    orderNumber: text("order_number").notNull().unique(),
    trackingToken: text("tracking_token").notNull(),
    idempotencyKey: text("idempotency_key").notNull().unique(),
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
    productId: text("product_id")
      .notNull()
      .references(() => catalogProduct.id),
    offerId: text("offer_id")
      .notNull()
      .references(() => catalogOffer.id),
    supplierCode: text("supplier_code")
      .notNull()
      .references(() => supplier.code),
    productName: text("product_name").notNull(),
    productSlug: text("product_slug").notNull(),
    productType: text("product_type").notNull(),
    externalCategoryId: text("external_category_id").notNull(),
    offerName: text("offer_name").notNull(),
    externalOfferId: text("external_offer_id").notNull(),
    quantity: integer("quantity").notNull().default(1),
    currency: text("currency").notNull(),
    unitPriceMinor: bigint("unit_price_minor", { mode: "number" }).notNull(),
    totalPriceMinor: bigint("total_price_minor", { mode: "number" }).notNull(),
    supplierUnitCostUsd4: bigint("supplier_unit_cost_usd4", { mode: "number" }).notNull(),
    targetAccount: jsonb("target_account").$type<Record<string, string>>().notNull().default({}),
    customerNote: text("customer_note"),
    contactPhone: text("contact_phone"),
    paymentMethod: text("payment_method").notNull(),
    channel: text("channel").notNull().default("WEB"),
    status: text("status").notNull().default("PENDING_PAYMENT"),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("orders_user_created_idx").on(table.userId, table.createdAt),
    index("orders_status_created_idx").on(table.status, table.createdAt),
    index("orders_created_idx").on(table.createdAt),
  ],
);

export const paymentSubmission = pgTable(
  "payment_submissions",
  {
    id: text("id").primaryKey(),
    orderId: text("order_id")
      .notNull()
      .unique()
      .references(() => orders.id, { onDelete: "cascade" }),
    paymentMethod: text("payment_method").notNull(),
    status: text("status").notNull().default("PENDING_REVIEW"),
    currency: text("currency").notNull(),
    amountMinor: bigint("amount_minor", { mode: "number" }).notNull(),
    transactionRef: text("transaction_ref").notNull(),
    senderName: text("sender_name").notNull(),
    senderPhone: text("sender_phone"),
    slipImageUrl: text("slip_image_url").notNull(),
    note: text("note"),
    reviewedBy: text("reviewed_by").references(() => user.id, { onDelete: "set null" }),
    reviewNote: text("review_note"),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("payment_submissions_status_created_idx").on(table.status, table.createdAt),
    index("payment_submissions_tx_ref_idx").on(table.transactionRef),
  ],
);

export const orderFulfillment = pgTable(
  "order_fulfillments",
  {
    id: text("id").primaryKey(),
    orderId: text("order_id")
      .notNull()
      .unique()
      .references(() => orders.id, { onDelete: "cascade" }),
    supplierCode: text("supplier_code")
      .notNull()
      .references(() => supplier.code),
    idempotencyKey: text("idempotency_key").notNull().unique(),
    supplierOrderId: text("supplier_order_id"),
    status: text("status").notNull().default("QUEUED"),
    attemptCount: integer("attempt_count").notNull().default(0),
    failCode: text("fail_code"),
    failureReason: text("failure_reason"),
    deliveredPayload: jsonb("delivered_payload").$type<Record<string, unknown> | null>(),
    rawPayload: jsonb("raw_payload").$type<Record<string, unknown> | null>(),
    submittedAt: timestamp("submitted_at", { withTimezone: true }),
    lastPolledAt: timestamp("last_polled_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("order_fulfillments_order_uidx").on(table.orderId),
    index("order_fulfillments_status_updated_idx").on(table.status, table.updatedAt),
    index("order_fulfillments_supplier_order_idx").on(table.supplierCode, table.supplierOrderId),
  ],
);

export const paymentAccount = pgTable("payment_accounts", {
  method: text("method").primaryKey(),
  accountName: text("account_name").notNull(),
  accountNumber: text("account_number").notNull(),
  qrImageUrl: text("qr_image_url"),
  note: text("note"),
  isActive: boolean("is_active").notNull().default(true),
  updatedBy: text("updated_by").references(() => user.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
