import { bigint, index, pgTable, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { user } from "./auth";
import { orders } from "./orders";

export const walletAccount = pgTable(
  "wallet_accounts",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    currency: text("currency").notNull().default("MMK"),
    balanceMinor: bigint("balance_minor", { mode: "number" }).notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("wallet_accounts_user_currency_uidx").on(table.userId, table.currency)],
);

export const walletLedger = pgTable(
  "wallet_ledger",
  {
    id: text("id").primaryKey(),
    walletAccountId: text("wallet_account_id")
      .notNull()
      .references(() => walletAccount.id, { onDelete: "cascade" }),
    orderId: text("order_id").references(() => orders.id, { onDelete: "set null" }),
    type: text("type").notNull(),
    amountMinor: bigint("amount_minor", { mode: "number" }).notNull(),
    balanceAfterMinor: bigint("balance_after_minor", { mode: "number" }).notNull(),
    currency: text("currency").notNull(),
    referenceId: text("reference_id").notNull().unique(),
    note: text("note"),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("wallet_ledger_account_created_idx").on(table.walletAccountId, table.createdAt),
    index("wallet_ledger_order_idx").on(table.orderId),
  ],
);
