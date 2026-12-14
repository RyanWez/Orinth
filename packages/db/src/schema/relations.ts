import { relations } from "drizzle-orm";
import { catalogOffer, catalogProduct } from "./catalog";
import { supplier, supplierSyncRun } from "./suppliers";

export const supplierRelations = relations(supplier, ({ many }) => ({
  products: many(catalogProduct),
  syncRuns: many(supplierSyncRun),
}));

export const supplierSyncRunRelations = relations(supplierSyncRun, ({ one }) => ({
  supplier: one(supplier, {
    fields: [supplierSyncRun.supplierCode],
    references: [supplier.code],
  }),
}));

export const catalogProductRelations = relations(catalogProduct, ({ one, many }) => ({
  primarySupplier: one(supplier, {
    fields: [catalogProduct.primarySupplierCode],
    references: [supplier.code],
  }),
  offers: many(catalogOffer),
}));

export const catalogOfferRelations = relations(catalogOffer, ({ one }) => ({
  product: one(catalogProduct, {
    fields: [catalogOffer.productId],
    references: [catalogProduct.id],
  }),
}));
