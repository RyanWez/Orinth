import { relations } from "drizzle-orm";
import { user } from "./auth";
import { catalogOffer, catalogProduct } from "./catalog";
import { orderFulfillment, orders, paymentSubmission } from "./orders";
import { supplier, supplierSyncRun } from "./suppliers";
import { walletAccount, walletLedger } from "./wallet";

export const supplierRelations = relations(supplier, ({ many }) => ({
  products: many(catalogProduct),
  syncRuns: many(supplierSyncRun),
  orders: many(orders),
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

export const ordersRelations = relations(orders, ({ one }) => ({
  user: one(user, {
    fields: [orders.userId],
    references: [user.id],
  }),
  supplier: one(supplier, {
    fields: [orders.supplierCode],
    references: [supplier.code],
  }),
  product: one(catalogProduct, {
    fields: [orders.productId],
    references: [catalogProduct.id],
  }),
  offer: one(catalogOffer, {
    fields: [orders.offerId],
    references: [catalogOffer.id],
  }),
  paymentSubmission: one(paymentSubmission, {
    fields: [orders.id],
    references: [paymentSubmission.orderId],
  }),
  fulfillment: one(orderFulfillment, {
    fields: [orders.id],
    references: [orderFulfillment.orderId],
  }),
}));

export const paymentSubmissionRelations = relations(paymentSubmission, ({ one }) => ({
  order: one(orders, {
    fields: [paymentSubmission.orderId],
    references: [orders.id],
  }),
}));

export const orderFulfillmentRelations = relations(orderFulfillment, ({ one }) => ({
  order: one(orders, {
    fields: [orderFulfillment.orderId],
    references: [orders.id],
  }),
}));

export const walletAccountRelations = relations(walletAccount, ({ one, many }) => ({
  user: one(user, {
    fields: [walletAccount.userId],
    references: [user.id],
  }),
  entries: many(walletLedger),
}));

export const walletLedgerRelations = relations(walletLedger, ({ one }) => ({
  account: one(walletAccount, {
    fields: [walletLedger.walletAccountId],
    references: [walletAccount.id],
  }),
  order: one(orders, {
    fields: [walletLedger.orderId],
    references: [orders.id],
  }),
}));
