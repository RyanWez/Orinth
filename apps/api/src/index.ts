import "dotenv/config";
import { serve } from "@hono/node-server";
import { createAuth } from "@orinth/auth/server";
import { parseApiEnv } from "@orinth/config";
import {
  CatalogService,
  CatalogSyncService,
  createMediaStorage,
  DrizzleCatalogRepository,
  MediaService,
} from "@orinth/core";
import { createDb } from "@orinth/db";
import { createSupplierRegistry } from "@orinth/suppliers";
import { createApp } from "./app";

async function main() {
  const env = parseApiEnv(process.env);
  const { db, pool } = createDb(env.DATABASE_URL);

  const auth = createAuth({
    db,
    secret: env.BETTER_AUTH_SECRET,
    baseURL: env.BETTER_AUTH_URL,
    trustedOrigins: env.CORS_ORIGINS,
  });

  const suppliers = createSupplierRegistry({
    resellCodesApiKey: env.RESELLCODES_API_KEY,
    resellCodesBaseUrl: env.RESELLCODES_API_BASE_URL,
    resellCodesTimeoutMs: env.RESELLCODES_TIMEOUT_MS,
  });

  const mediaPublicBaseUrl =
    env.MEDIA_PUBLIC_BASE_URL ?? `${env.BETTER_AUTH_URL.replace(/\/+$/, "")}/media`;

  const mediaStorage =
    env.MEDIA_STORAGE_DRIVER === "s3"
      ? createMediaStorage({
          driver: "s3",
          endpoint: env.S3_ENDPOINT!,
          region: env.S3_REGION,
          bucket: env.S3_BUCKET!,
          accessKeyId: env.S3_ACCESS_KEY_ID!,
          secretAccessKey: env.S3_SECRET_ACCESS_KEY!,
          publicBaseUrl: mediaPublicBaseUrl,
        })
      : createMediaStorage({
          driver: "local",
          localDir: env.MEDIA_LOCAL_DIR,
          publicBaseUrl: mediaPublicBaseUrl,
        });

  const mediaService = new MediaService({
    storage: mediaStorage,
    publicBaseUrl: mediaPublicBaseUrl,
  });

  const catalogRepo = new DrizzleCatalogRepository(db);
  const catalogSyncService = new CatalogSyncService({
    repo: catalogRepo,
    suppliers,
    mediaService,
    defaultMarginBps: env.DEFAULT_MARGIN_BPS,
  });
  const catalogService = new CatalogService({
    repo: catalogRepo,
    suppliers,
    defaultCurrency: env.DEFAULT_SELLING_CURRENCY,
    defaultMarginBps: env.DEFAULT_MARGIN_BPS,
  });

  const app = createApp({
    db,
    auth,
    corsOrigins: env.CORS_ORIGINS,
    telegramWebhookSecret: env.TELEGRAM_WEBHOOK_SECRET,
    catalogService,
    catalogSyncService,
    mediaService,
  });

  const server = serve(
    {
      fetch: app.fetch,
      hostname: env.API_HOST,
      port: env.API_PORT,
    },
    (info) => {
      console.log(`Orinth API listening on http://${env.API_HOST}:${info.port}`);
    },
  );

  const shutdown = async (signal: string) => {
    console.log(`Received ${signal}, shutting down API server...`);
    await new Promise<void>((resolve) => {
      server.close(() => resolve());
    });
    await pool.end();
    process.exit(0);
  };

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
}

main().catch((error) => {
  console.error("Failed to start API server:", error);
  process.exit(1);
});
