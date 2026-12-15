import type { FulfillOrderJob, PollFulfillmentStatusJob } from "@orinth/types";

export interface FulfillmentJobScheduler {
  enqueueFulfillment(job: FulfillOrderJob): Promise<void>;
  enqueueStatusPoll(job: PollFulfillmentStatusJob, delayMs: number): Promise<void>;
}
