import { z } from "zod";
import { parseEnv } from "./parse";
import { refineStorageEnv, storageEnvShape } from "./storage";
import { supplierEnvSchema } from "./supplier";

function emptyToUndefined(value: unknown): unknown {
  if (typeof value !== "string") {
    return value;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export const workerEnvSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    DATABASE_URL: z.string().min(1),
    REDIS_URL: z.string().min(1),
    WORKER_CONCURRENCY: z.coerce.number().int().min(1).max(100).default(5),
    API_BASE_URL: z.preprocess(emptyToUndefined, z.url().default("http://localhost:4000")),
    ...supplierEnvSchema.shape,
    ...storageEnvShape,
  })
  .superRefine(refineStorageEnv);

export type WorkerEnv = z.infer<typeof workerEnvSchema>;

export function parseWorkerEnv(source: Record<string, string | undefined>): WorkerEnv {
  return parseEnv(workerEnvSchema, source);
}
