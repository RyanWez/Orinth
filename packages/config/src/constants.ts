export const APP_NAME = "Orinth";

export const DEFAULT_PORTS = {
  web: 3000,
  admin: 3001,
  api: 4000,
} as const;

export const QUEUE_NAMES = {
  ORDER_FULFILLMENT: "order-fulfillment",
  FULFILLMENT_POLL: "fulfillment-poll",
  NOTIFICATIONS: "notifications",
  SUPPLIER_SYNC: "supplier-sync",
} as const;
