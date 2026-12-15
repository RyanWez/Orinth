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
import type { ProductInputField } from "@orinth/types";
import { supplier } from "./suppliers";

export const catalogProduct = pgTable(
  "catalog_product",
  {
    id: text("id").primaryKey(),
    slug: text("slug").notNull().unique(),
    productType: text("product_type").notNull(),
    brand: text("brand").notNull(),
    name: text("name").notNull(),
    customName: text("custom_name"),
    region: text("region").notNull().default("GLOBAL"),
    deliveryMode: text("delivery_mode").notNull().default("INSTANT"),
    note: text("note"),
    imageUrl: text("image_url"),
    customImageUrl: text("custom_image_url"),
    inputFields: jsonb("input_fields").$type<ProductInputField[]>().notNull().default([]),
    primarySupplierCode: text("primary_supplier_code")
      .notNull()
      .references(() => supplier.code),
    externalCategoryId: text("external_category_id").notNull(),
    defaultMarginBps: integer("default_margin_bps"),
    isFeatured: boolean("is_featured").notNull().default(false),
    isPublished: boolean("is_published").notNull().default(false),
    supplierActive: boolean("supplier_active").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
    syncedAt: timestamp("synced_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("catalog_product_supplier_category_uidx").on(
      table.primarySupplierCode,
      table.externalCategoryId,
    ),
    index("catalog_product_public_list_idx").on(
      table.isPublished,
      table.supplierActive,
      table.sortOrder,
    ),
    index("catalog_product_brand_idx").on(table.brand),
  ],
);

export const catalogOffer = pgTable(
  "catalog_offer",
  {
    id: text("id").primaryKey(),
    productId: text("product_id")
      .notNull()
      .references(() => catalogProduct.id, { onDelete: "cascade" }),
    supplierCode: text("supplier_code").notNull(),
    externalOfferId: text("external_offer_id").notNull(),
    name: text("name").notNull(),
    customName: text("custom_name"),
    groupName: text("group_name"),
    supplierCostUsd4: bigint("supplier_cost_usd4", { mode: "number" }).notNull(),
    marginBpsOverride: integer("margin_bps_override"),
    fixedSellingPriceMinor: bigint("fixed_selling_price_minor", { mode: "number" }),
    fixedSellingCurrency: text("fixed_selling_currency"),
    stock: integer("stock"),
    minQuantity: integer("min_quantity").notNull().default(1),
    maxQuantity: integer("max_quantity").notNull().default(1),
    isPublished: boolean("is_published").notNull().default(true),
    supplierActive: boolean("supplier_active").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
    syncedAt: timestamp("synced_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("catalog_offer_product_supplier_offer_uidx").on(
      table.productId,
      table.supplierCode,
      table.externalOfferId,
    ),
    index("catalog_offer_product_active_idx").on(
      table.productId,
      table.isPublished,
      table.supplierActive,
      table.sortOrder,
    ),
  ],
);
