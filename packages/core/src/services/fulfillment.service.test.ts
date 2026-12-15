import {
  MockSupplierAdapter,
  SupplierAdapterError,
  SupplierRegistry,
  type SupplierAdapter,
  type SupplierFulfillmentResponse,
  type SupplierStatusResponse,
} from "@orinth/suppliers";
import type { FulfillOrderJob, PollFulfillmentStatusJob } from "@orinth/types";
import { describe, expect, it, vi } from "vitest";
import { FakeOrderRepository } from "./fake-order.repository";
import { FakeWalletRepository } from "./fake-wallet.repository";
import type { FulfillmentJobScheduler } from "./fulfillment.scheduler";
import { FulfillmentService } from "./fulfillment.service";
import { WalletService } from "./wallet.service";

class SpyScheduler implements FulfillmentJobScheduler {
  public readonly fulfillJobs: FulfillOrderJob[] = [];
  public readonly pollJobs: Array<{ job: PollFulfillmentStatusJob; delayMs: number }> = [];

  async enqueueFulfillment(job: FulfillOrderJob): Promise<void> {
    this.fulfillJobs.push(job);
  }

  async enqueueStatusPoll(job: PollFulfillmentStatusJob, delayMs: number): Promise<void> {
    this.pollJobs.push({ job, delayMs });
  }
}

async function createPaidWalletOrder(params: {
  orderRepo: FakeOrderRepository;
  walletService: WalletService;
  idempotencyKey: string;
}) {
  await params.walletService.adminAdjustBalance(
    {
      userId: "cust_ful_1",
      currency: "MMK",
      amountMinor: 20_000,
      type: "TOPUP_CREDIT",
      referenceId: `topup-${params.idempotencyKey}`,
    },
    "admin_1",
  );

  const created = await params.orderRepo.createOrder({
    orderNumber: `ORN-${params.idempotencyKey.toUpperCase()}`,
    trackingToken: `tok-${params.idempotencyKey}`,
    idempotencyKey: params.idempotencyKey,
    userId: "cust_ful_1",
    productId: "prod_mlbb",
    offerId: "off_mlbb",
    supplierCode: "mock",
    productName: "Mobile Legends (Global)",
    productSlug: "mobile-legends-global",
    productType: "GAME_TOPUP",
    externalCategoryId: "mlbb_global",
    offerName: "Weekly Diamond Pass",
    externalOfferId: "weekly_diamond_pass",
    quantity: 1,
    currency: "MMK",
    unitPriceMinor: 8_500,
    totalPriceMinor: 8_500,
    supplierUnitCostUsd4: 18_000,
    targetAccount: { player_id: "12345678", zone_id: "3005" },
    paymentMethod: "WALLET",
    channel: "WEB",
    status: "PENDING_PAYMENT",
  });

  await params.walletService.debitForOrder({
    userId: "cust_ful_1",
    orderId: created.order.id,
    currency: "MMK",
    amountMinor: 8_500,
  });

  return params.orderRepo.markOrderPaidAndQueueFulfillment(created.order.id, new Date());
}

describe("FulfillmentService", () => {
  it("submits fulfillment idempotently and progresses polling until DELIVERED", async () => {
    const orderRepo = new FakeOrderRepository();
    const walletService = new WalletService({ repo: new FakeWalletRepository() });
    const scheduler = new SpyScheduler();
    const mockAdapter = new MockSupplierAdapter();
    let pollReads = 0;

    const customAdapter: SupplierAdapter = {
      code: mockAdapter.code,
      name: mockAdapter.name,
      supportedProductTypes: mockAdapter.supportedProductTypes,
      checkHealth: () => mockAdapter.checkHealth(),
      getAccountBalance: () => mockAdapter.getAccountBalance(),
      listCatalogCategories: (opts) => mockAdapter.listCatalogCategories(opts),
      getCategoryOffers: (id, pt) => mockAdapter.getCategoryOffers(id, pt),
      verifyWebhookSignature: (p, s) => mockAdapter.verifyWebhookSignature(p, s),
      submitFulfillment: vi.fn((req) => mockAdapter.submitFulfillment(req)),
      getFulfillmentStatus: vi.fn(async (supplierOrderId): Promise<SupplierStatusResponse> => {
        pollReads += 1;
        if (pollReads === 1) {
          return { supplierOrderId, status: "SUBMITTED" };
        }
        return {
          supplierOrderId,
          status: "DELIVERED",
          deliveredPayload: { serial: "MOCK-PASS-999" },
        };
      }),
    };

    const suppliers = new SupplierRegistry().register(customAdapter);
    const service = new FulfillmentService({ orderRepo, suppliers, walletService, scheduler });

    const entry = await createPaidWalletOrder({
      orderRepo,
      walletService,
      idempotencyKey: "ful-success-1",
    });

    await service.processFulfillmentJob({
      orderId: entry.order.id,
      supplierCode: "mock",
      idempotencyKey: entry.fulfillment!.idempotencyKey,
      attempt: 0,
    });

    const submitted = await orderRepo.getOrderById(entry.order.id);
    expect(submitted?.order.status).toBe("PROCESSING");
    expect(submitted?.fulfillment?.status).toBe("SUBMITTED");
    expect(submitted?.fulfillment?.supplierOrderId).toBeTruthy();
    expect(scheduler.pollJobs).toHaveLength(1);
    expect(scheduler.pollJobs[0]?.delayMs).toBe(5_000);

    // Replaying processFulfillmentJob while SUBMITTED must NOT resubmit to supplier
    await service.processFulfillmentJob({
      orderId: entry.order.id,
      supplierCode: "mock",
      idempotencyKey: entry.fulfillment!.idempotencyKey,
      attempt: 1,
    });
    expect(customAdapter.submitFulfillment).toHaveBeenCalledTimes(1);
    expect(scheduler.pollJobs).toHaveLength(2);

    // Poll 0 still SUBMITTED -> schedules Poll 1 with progressive delay
    const firstPoll = scheduler.pollJobs[0]!.job;
    await service.pollFulfillmentStatus(firstPoll);
    expect(scheduler.pollJobs).toHaveLength(3);
    expect(scheduler.pollJobs[2]?.job.pollAttempt).toBe(1);
    expect(scheduler.pollJobs[2]?.delayMs).toBe(5_000);

    // Poll 1 DELIVERED -> completes order & fulfillment
    await service.pollFulfillmentStatus(scheduler.pollJobs[2]!.job);
    const completed = await orderRepo.getOrderById(entry.order.id);
    expect(completed?.order.status).toBe("COMPLETED");
    expect(completed?.fulfillment?.status).toBe("DELIVERED");
    expect(completed?.fulfillment?.deliveredPayload).toEqual({ serial: "MOCK-PASS-999" });
  });

  it("rethrows retryable errors without refunding, and auto-refunds wallet once on failed fulfillment", async () => {
    const orderRepo = new FakeOrderRepository();
    const walletService = new WalletService({ repo: new FakeWalletRepository() });
    const scheduler = new SpyScheduler();
    const mockAdapter = new MockSupplierAdapter();

    let submitCount = 0;
    const flakyAdapter: SupplierAdapter = {
      code: mockAdapter.code,
      name: mockAdapter.name,
      supportedProductTypes: mockAdapter.supportedProductTypes,
      checkHealth: () => mockAdapter.checkHealth(),
      getAccountBalance: () => mockAdapter.getAccountBalance(),
      listCatalogCategories: (opts) => mockAdapter.listCatalogCategories(opts),
      getCategoryOffers: (id, pt) => mockAdapter.getCategoryOffers(id, pt),
      verifyWebhookSignature: (p, s) => mockAdapter.verifyWebhookSignature(p, s),
      async submitFulfillment(): Promise<SupplierFulfillmentResponse> {
        submitCount += 1;
        if (submitCount === 1) {
          throw new SupplierAdapterError("Temporary timeout", {
            supplierCode: "mock",
            retryable: true,
          });
        }
        return {
          supplierOrderId: "sup-fail-001",
          status: "SUBMITTED",
        };
      },
      async getFulfillmentStatus(supplierOrderId): Promise<SupplierStatusResponse> {
        return {
          supplierOrderId,
          status: "FAILED",
          failCode: "account_problem",
          failureReason: "Player ID does not match region",
        };
      },
    };

    const suppliers = new SupplierRegistry().register(flakyAdapter);
    const service = new FulfillmentService({ orderRepo, suppliers, walletService, scheduler });

    const entry = await createPaidWalletOrder({
      orderRepo,
      walletService,
      idempotencyKey: "ful-retry-refund",
    });

    await expect(
      service.processFulfillmentJob({
        orderId: entry.order.id,
        supplierCode: "mock",
        idempotencyKey: entry.fulfillment!.idempotencyKey,
        attempt: 0,
      }),
    ).rejects.toBeInstanceOf(SupplierAdapterError);

    // Wallet still debited after transient retryable error
    const midWallet = await walletService.getWalletSummary("cust_ful_1", "MMK");
    expect(midWallet.account.balanceMinor).toBe(11_500);

    // Second attempt submits successfully, then poll returns FAILED
    await service.processFulfillmentJob({
      orderId: entry.order.id,
      supplierCode: "mock",
      idempotencyKey: entry.fulfillment!.idempotencyKey,
      attempt: 1,
    });
    expect(scheduler.pollJobs).toHaveLength(1);

    await service.pollFulfillmentStatus(scheduler.pollJobs[0]!.job);

    const refundedOrder = await orderRepo.getOrderById(entry.order.id);
    expect(refundedOrder?.order.status).toBe("REFUNDED");
    expect(refundedOrder?.fulfillment?.status).toBe("FAILED");
    expect(refundedOrder?.fulfillment?.failCode).toBe("account_problem");

    const finalWallet = await walletService.getWalletSummary("cust_ful_1", "MMK");
    expect(finalWallet.account.balanceMinor).toBe(20_000);
  });
});
