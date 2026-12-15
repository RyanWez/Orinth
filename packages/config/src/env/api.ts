import { z } from "zod";
import { parseEnv } from "./parse";
import { paymentEnvShape } from "./payment";
import { refineStorageEnv, storageEnvShape } from "./storage";
import { supplierEnvSchema } from "./supplier";

export const apiEnvSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    API_HOST: z.string().min(1).default("0.0.0.0"),
    API_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    DATABASE_URL: z.string().min(1),
    REDIS_URL: z.string().min(1),
    BETTER_AUTH_SECRET: z.string().min(32),
    BETTER_AUTH_URL: z.url(),
    CORS_ORIGINS: z
      .string()
      .min(1)
      .transform((value) =>
        value
          .split(",")
          .map((origin) => origin.trim())
          .filter(Boolean),
      )
      .refine((origins) => origins.length > 0, {
        message: "At least one CORS origin must be provided",
      }),
    TELEGRAM_WEBHOOK_SECRET: z.string().min(1).optional(),
    ...supplierEnvSchema.shape,
    ...storageEnvShape,
    ...paymentEnvShape,
  })
  .superRefine(refineStorageEnv);

export type ApiEnv = z.infer<typeof apiEnvSchema>;

export function parseApiEnv(source: Record<string, string | undefined>): ApiEnv {
  return parseEnv(apiEnvSchema, source);
}
