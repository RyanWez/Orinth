import "dotenv/config";
import { parseWorkerEnv } from "@orinth/config";
import {
  CatalogSyncService,
  createMediaStorage,
  DrizzleCatalogRepository,
  DrizzleOrderRepository,
  DrizzleWalletRepository,
  FulfillmentService,
  MediaService,
  WalletService,
  type FulfillmentJobScheduler,
} from "@orinth/core";
import { createDb } from "@orinth/db";
import { createSupplierRegistry } from "@orinth/suppliers";
import { createRedisConnection } from "./connection";
import { createQueues } from "./queues";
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
  const orderRepo = new DrizzleOrderRepository(db);
  const walletRepo = new DrizzleWalletRepository(db);

  const catalogSyncService = new CatalogSyncService({
    repo: catalogRepo,
    suppliers,
    mediaService,
    defaultMarginBps: env.DEFAULT_MARGIN_BPS,
  });

  const queues = createQueues(connection);
  const scheduler: FulfillmentJobScheduler = {
    async enqueueFulfillment(job) {
      const jobId = `fulfill_${job.orderId}_${job.attempt}`;
      const existing = await queues.orderFulfillment.getJob(jobId);
      if (existing && (await existing.isFailed())) {
        await existing.remove();
      }
      await queues.orderFulfillment.add("fulfill-order", job, {
        jobId,
        attempts: 5,
        backoff: {
          type: "exponential",
          delay: 3_000,
        },
        removeOnComplete: 500,
        removeOnFail: 500,
      });
    },
    async enqueueStatusPoll(job, delayMs) {
      await queues.fulfillmentPoll.add("poll-fulfillment-status", job, {
        jobId: `poll_${job.fulfillmentId}_${job.pollAttempt}`,
        delay: Math.max(0, delayMs),
        attempts: 3,
        backoff: {
          type: "exponential",
          delay: 2_000,
        },
        removeOnComplete: true,
        removeOnFail: 200,
      });
    },
  };

  const walletService = new WalletService({ repo: walletRepo });
  const fulfillmentService = new FulfillmentService({
    orderRepo,
    suppliers,
    walletService,
    scheduler,
  });

  const workers = startWorkers({
    connection,
    concurrency: env.WORKER_CONCURRENCY,
    fulfillmentService,
    catalogSyncService,
  });

  console.log(
    `Orinth workers started (${workers.length} queues, concurrency=${env.WORKER_CONCURRENCY}).`,
  );

  const shutdown = async (signal: string) => {
    console.log(`Received ${signal}, closing BullMQ workers...`);
    await Promise.all(workers.map((worker) => worker.close()));
    await Promise.all([
      queues.orderFulfillment.close(),
      queues.fulfillmentPoll.close(),
      queues.notifications.close(),
      queues.supplierSync.close(),
    ]);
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
