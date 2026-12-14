import { bigint, integer, pgTable, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";

export const exchangeRate = pgTable(
  "exchange_rate",
  {
    id: text("id").primaryKey(),
    baseCurrency: text("base_currency").notNull().default("USD"),
    quoteCurrency: text("quote_currency").notNull(),
    rateScaled4: bigint("rate_scaled_4", { mode: "number" }).notNull(),
    roundingStepMinor: integer("rounding_step_minor").notNull().default(1),
    updatedBy: text("updated_by"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("exchange_rate_pair_uidx").on(table.baseCurrency, table.quoteCurrency)],
);
