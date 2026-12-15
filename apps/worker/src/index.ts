import "dotenv/config";
import { parseWorkerEnv } from "@orinth/config";
import {
  CatalogSyncService,
  createMediaStorage,
  DrizzleCatalogRepository,
  MediaService,
} from "@orinth/core";
import { createDb } from "@orinth/db";
import { createSupplierRegistry } from "@orinth/suppliers";
import { createRedisConnection } from "./connection";
import { startWorkers } from "./workers/index";

async function main() {
  const env = parseWorkerEnv(process.env);
  const connection = createRedisConnection(env.REDIS_URL);
  const { db, pool } = createDb(env.DATABASE_URL);

  const suppliers = createSupplierRegistry({
    resellCodesApiKey: env.RESELLCODES_API_KEY,
    resellCodesBaseUrl: env.RESELLCODES_API_BASE_URL,
    resellCodesTimeoutMs: env.RESELLCODES_TIMEOUT_MS,
  });

  const mediaPublicBaseUrl =
    env.MEDIA_PUBLIC_BASE_URL ?? `${env.API_BASE_URL.replace(/\/+$/, "")}/media`;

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

  const workers = startWorkers({
    connection,
    concurrency: env.WORKER_CONCURRENCY,
    suppliers,
    catalogSyncService,
  });

  console.log(
    `Orinth workers started (${workers.length} queues, concurrency=${env.WORKER_CONCURRENCY}).`,
  );

  const shutdown = async (signal: string) => {
    console.log(`Received ${signal}, closing BullMQ workers...`);
    await Promise.all(workers.map((worker) => worker.close()));
    await connection.quit();
    await pool.end();
    process.exit(0);
  };

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
}

main().catch((error) => {
  console.error("Failed to start worker process:", error);
  process.exit(1);
});
