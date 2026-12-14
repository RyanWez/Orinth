import "dotenv/config";
import { parseWorkerEnv } from "@orinth/config";
import { MockSupplierAdapter, SupplierRegistry } from "@orinth/suppliers";
import { createRedisConnection } from "./connection";
import { startWorkers } from "./workers/index";

async function main() {
  const env = parseWorkerEnv(process.env);
  const connection = createRedisConnection(env.REDIS_URL);

  const suppliers = new SupplierRegistry().register(new MockSupplierAdapter());
  const workers = startWorkers({
    connection,
    concurrency: env.WORKER_CONCURRENCY,
    suppliers,
  });

  console.log(
    `Orinth workers started (${workers.length} queues, concurrency=${env.WORKER_CONCURRENCY}).`,
  );

  const shutdown = async (signal: string) => {
    console.log(`Received ${signal}, closing BullMQ workers...`);
    await Promise.all(workers.map((worker) => worker.close()));
    await connection.quit();
    process.exit(0);
  };

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
}

main().catch((error) => {
  console.error("Failed to start worker process:", error);
  process.exit(1);
});
