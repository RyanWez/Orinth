import { z } from "zod";

export const supplierEnvSchema = z.object({
  RESELLCODES_API_KEY: z.string().min(1).optional(),
  RESELLCODES_API_BASE_URL: z.url().default("https://resell.codes/api/v1"),
  RESELLCODES_TIMEOUT_MS: z.coerce.number().int().min(1000).max(60000).default(15000),
  DEFAULT_SELLING_CURRENCY: z.enum(["MMK", "USD", "THB", "SGD"]).default("MMK"),
  DEFAULT_MARGIN_BPS: z.coerce.number().int().min(0).max(50000).default(500),
});

export type SupplierEnv = z.infer<typeof supplierEnvSchema>;
