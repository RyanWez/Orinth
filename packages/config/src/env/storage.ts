import { z } from "zod";
import { parseEnv } from "./parse";

function emptyToUndefined(value: unknown): unknown {
  if (typeof value !== "string") {
    return value;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export const storageEnvShape = {
  MEDIA_STORAGE_DRIVER: z.enum(["local", "s3"]).default("local"),
  MEDIA_LOCAL_DIR: z.preprocess(
    emptyToUndefined,
    z.string().trim().min(1).default("./storage/media"),
  ),
  MEDIA_PUBLIC_BASE_URL: z.preprocess(emptyToUndefined, z.url().optional()),
  S3_ENDPOINT: z.preprocess(emptyToUndefined, z.url().optional()),
  S3_REGION: z.preprocess(emptyToUndefined, z.string().trim().min(1).default("auto")),
  S3_BUCKET: z.preprocess(emptyToUndefined, z.string().trim().min(1).optional()),
  S3_ACCESS_KEY_ID: z.preprocess(emptyToUndefined, z.string().trim().min(1).optional()),
  S3_SECRET_ACCESS_KEY: z.preprocess(emptyToUndefined, z.string().trim().min(1).optional()),
};

type StorageConstraintFields = {
  MEDIA_STORAGE_DRIVER: "local" | "s3";
  MEDIA_PUBLIC_BASE_URL?: string;
  S3_ENDPOINT?: string;
  S3_BUCKET?: string;
  S3_ACCESS_KEY_ID?: string;
  S3_SECRET_ACCESS_KEY?: string;
};

export function refineStorageEnv(data: StorageConstraintFields, ctx: z.RefinementCtx): void {
  if (data.MEDIA_STORAGE_DRIVER !== "s3") {
    return;
  }

  const requiredS3Fields = [
    ["S3_ENDPOINT", data.S3_ENDPOINT],
    ["S3_BUCKET", data.S3_BUCKET],
    ["S3_ACCESS_KEY_ID", data.S3_ACCESS_KEY_ID],
    ["S3_SECRET_ACCESS_KEY", data.S3_SECRET_ACCESS_KEY],
    ["MEDIA_PUBLIC_BASE_URL", data.MEDIA_PUBLIC_BASE_URL],
  ] as const;

  for (const [key, value] of requiredS3Fields) {
    if (!value) {
      ctx.addIssue({
        code: "custom",
        path: [key],
        message: `${key} is required when MEDIA_STORAGE_DRIVER is "s3"`,
      });
    }
  }
}

export const storageEnvSchema = z.object(storageEnvShape).superRefine(refineStorageEnv);

export type StorageEnv = z.infer<typeof storageEnvSchema>;

export function parseStorageEnv(source: Record<string, string | undefined>): StorageEnv {
  return parseEnv(storageEnvSchema, source);
}
