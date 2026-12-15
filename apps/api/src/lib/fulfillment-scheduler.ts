import { Queue } from "bullmq";
import type Redis from "ioredis";
import { QUEUE_NAMES } from "@orinth/config";
import type { FulfillmentJobScheduler } from "@orinth/core";
import type { FulfillOrderJob, PollFulfillmentStatusJob } from "@orinth/types";

export class BullMqFulfillmentScheduler implements FulfillmentJobScheduler {
  public readonly fulfillmentQueue: Queue<FulfillOrderJob>;
  public readonly pollQueue: Queue<PollFulfillmentStatusJob>;

  constructor(connection: Redis) {
    this.fulfillmentQueue = new Queue<FulfillOrderJob>(QUEUE_NAMES.ORDER_FULFILLMENT, {
      connection,
    });
    this.pollQueue = new Queue<PollFulfillmentStatusJob>(QUEUE_NAMES.FULFILLMENT_POLL, {
      connection,
    });
  }

  async enqueueFulfillment(job: FulfillOrderJob): Promise<void> {
    const jobId = `fulfill_${job.orderId}_${job.attempt}`;
    const existing = await this.fulfillmentQueue.getJob(jobId);
    if (existing && (await existing.isFailed())) {
      await existing.remove();
    }

    await this.fulfillmentQueue.add("fulfill-order", job, {
      jobId,
      attempts: 5,
      backoff: {
        type: "exponential",
        delay: 3_000,
      },
      removeOnComplete: 500,
      removeOnFail: 500,
    });
  }

  async enqueueStatusPoll(job: PollFulfillmentStatusJob, delayMs: number): Promise<void> {
    const jobId = `poll_${job.fulfillmentId}_${job.pollAttempt}`;
    await this.pollQueue.add("poll-fulfillment-status", job, {
      jobId,
      delay: Math.max(0, delayMs),
      attempts: 3,
      backoff: {
        type: "exponential",
        delay: 2_000,
      },
      removeOnComplete: true,
      removeOnFail: 200,
    });
  }

  async close(): Promise<void> {
    await Promise.all([this.fulfillmentQueue.close(), this.pollQueue.close()]);
  }
}
