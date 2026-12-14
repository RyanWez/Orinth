import { boolean, index, integer, pgTable, text, timestamp } from "drizzle-orm/pg-core";

export const supplier = pgTable("supplier", {
  code: text("code").primaryKey(),
  name: text("name").notNull(),
  isEnabled: boolean("is_enabled").notNull().default(true),
  defaultMarginBps: integer("default_margin_bps").notNull().default(500),
  healthStatus: text("health_status").notNull().default("UNKNOWN"),
  lastSyncedAt: timestamp("last_synced_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const supplierSyncRun = pgTable(
  "supplier_sync_run",
  {
    id: text("id").primaryKey(),
    supplierCode: text("supplier_code")
      .notNull()
      .references(() => supplier.code, { onDelete: "cascade" }),
    scope: text("scope").notNull(),
    targetCategoryId: text("target_category_id"),
    triggeredBy: text("triggered_by").notNull(),
    status: text("status").notNull(),
    productsUpserted: integer("products_upserted").notNull().default(0),
    offersUpserted: integer("offers_upserted").notNull().default(0),
    offersDeactivated: integer("offers_deactivated").notNull().default(0),
    errorMessage: text("error_message"),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
  },
  (table) => [
    index("supplier_sync_run_supplier_started_idx").on(table.supplierCode, table.startedAt),
  ],
);
