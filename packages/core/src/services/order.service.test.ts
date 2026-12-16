import { MockSupplierAdapter, SupplierRegistry } from "@orinth/suppliers";
import type { FulfillOrderJob, PaymentAccountInfo, PollFulfillmentStatusJob } from "@orinth/types";
import { describe, expect, it } from "vitest";
import { ConflictError, ForbiddenError, UnauthorizedError, ValidationError } from "../errors";
import { CatalogSyncService } from "./catalog-sync.service";
import { FakeCatalogRepository } from "./fake-catalog.repository";
import { FakeOrderRepository } from "./fake-order.repository";
import { FakeWalletRepository } from "./fake-wallet.repository";
import type { FulfillmentJobScheduler } from "./fulfillment.scheduler";
import { OrderService } from "./order.service";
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

const PAYMENT_ACCOUNTS: PaymentAccountInfo[] = [
  { method: "KPAY", accountName: "Orinth Digital", accountNumber: "09-790-000-111" },
  { method: "WAVEPAY", accountName: "Orinth Digital", accountNumber: "09-790-000-222" },
];

async function setupOrderTestContext() {
  const catalogRepo = new FakeCatalogRepository();
  const orderRepo = new FakeOrderRepository();
  const walletRepo = new FakeWalletRepository();
  const walletService = new WalletService({ repo: walletRepo });
  const scheduler = new SpyScheduler();
  const suppliers = new SupplierRegistry().register(new MockSupplierAdapter());
  const syncService = new CatalogSyncService({ repo: catalogRepo, suppliers });

  await catalogRepo.upsertExchangeRate({
    baseCurrency: "USD",
    quoteCurrency: "MMK",
    rateScaled4: 45_000_000,
    roundingStepMinor: 50,
  });

  await syncService.syncCatalog({ supplierCode: "mock", scope: "BRANDS", triggeredBy: "ADMIN" });
  await syncService.syncCatalog({
    supplierCode: "mock",
    scope: "CATEGORY_OFFERS",
    externalCategoryId: "mlbb_global",
    triggeredBy: "ADMIN",
  });

  const product = await catalogRepo.getProductByExternalCategory("mock", "mlbb_global");
  const entry = await catalogRepo.getProductById(product!.id);
  await catalogRepo.updateAdminProduct(product!.id, { isPublished: true });
  const offer = entry!.offers[0]!;
  await catalogRepo.updateAdminOffer(offer.id, {
    isPublished: true,
    fixedSellingPriceMinor: 8_500,
    fixedSellingCurrency: "MMK",
  });

  const orderService = new OrderService({
    orderRepo,
    catalogRepo,
    walletService,
    scheduler,
    paymentAccounts: PAYMENT_ACCOUNTS,
  });

  return {
    orderService,
    walletService,
    orderRepo,
    scheduler,
    offerId: offer.id,
  };
}

describe("OrderService", () => {
  it("computes server-side MMK prices, validates fields, omits supplier secrets, and supports idempotent creation", async () => {
    const { orderService, offerId } = await setupOrderTestContext();

    // Missing required target field
    await expect(
      orderService.createOrder({
        offerId,
        quantity: 1,
        currency: "MMK",
        paymentMethod: "KPAY",
        targetAccount: { player_id: "12345678" },
        channel: "WEB",
        idempotencyKey: "order-missing-zone",
      }),
    ).rejects.toBeInstanceOf(ValidationError);

    // Quantity exceeding offer maxQuantity is rejected
    await expect(
      orderService.createOrder({
        offerId,
        quantity: 2,
        currency: "MMK",
        paymentMethod: "KPAY",
        targetAccount: { player_id: "12345678", zone_id: "3005" },
        channel: "WEB",
        idempotencyKey: "order-too-many-qty",
      }),
    ).rejects.toBeInstanceOf(ValidationError);

    const created = await orderService.createOrder({
      offerId,
      quantity: 1,
      currency: "MMK",
      paymentMethod: "KPAY",
      targetAccount: { player_id: "12345678", zone_id: "3005" },
      contactPhone: "09988776655",
      channel: "WEB",
      idempotencyKey: "order-idem-001",
    });

    expect(created.unitPrice.amountMinor).toBe(8_500);
    expect(created.totalPrice.amountMinor).toBe(8_500);
    expect(created.status).toBe("PENDING_PAYMENT");
    expect(created.trackingToken).toBeTruthy();

    // Public DTO must never leak internal wholesale cost or supplier metadata
    const rawRecord = created as unknown as Record<string, unknown>;
    expect(rawRecord["supplierUnitCostUsd4"]).toBeUndefined();
    expect(rawRecord["supplierCode"]).toBeUndefined();
    expect(rawRecord["externalOfferId"]).toBeUndefined();

    // Repeating same idempotencyKey returns existing order without duplicating
    const replay = await orderService.createOrder({
      offerId,
      quantity: 1,
      currency: "MMK",
      paymentMethod: "KPAY",
      targetAccount: { player_id: "12345678", zone_id: "3005" },
      channel: "WEB",
      idempotencyKey: "order-idem-001",
    });
    expect(replay.id).toBe(created.id);
    expect(replay.orderNumber).toBe(created.orderNumber);
  });

  it("handles KPay slip token authorization, amount check, and admin approval/rejection", async () => {
    const { orderService, scheduler, offerId } = await setupOrderTestContext();

    const kpayOrder = await orderService.createOrder({
      offerId,
      quantity: 1,
      currency: "MMK",
      paymentMethod: "KPAY",
      targetAccount: { player_id: "99887766", zone_id: "2001" },
      channel: "WEB",
      idempotencyKey: "kpay-slip-flow-1",
    });

    // Wrong tracking token is rejected
    await expect(
      orderService.getPublicOrder(kpayOrder.orderNumber, { trackingToken: "wrong-token" }),
    ).rejects.toBeInstanceOf(ForbiddenError);

    // Mismatched amount is rejected
    await expect(
      orderService.submitPaymentSlip(
        kpayOrder.id,
        {
          paymentMethod: "KPAY",
          transactionRef: "KP-TX-101",
          senderName: "Kyaw Zin",
          amountMinor: 1_000,
          slipImageUrl: "http://localhost:4000/media/slips/test.png",
        },
        { trackingToken: kpayOrder.trackingToken },
      ),
    ).rejects.toBeInstanceOf(ValidationError);

    const submitted = await orderService.submitPaymentSlip(
      kpayOrder.orderNumber,
      {
        paymentMethod: "KPAY",
        transactionRef: "KP-TX-101",
        senderName: "Kyaw Zin",
        senderPhone: "0912345678",
        amountMinor: 8_500,
        slipImageUrl: "http://localhost:4000/media/slips/test.png",
      },
      { trackingToken: kpayOrder.trackingToken },
    );
    expect(submitted.paymentSubmission?.status).toBe("PENDING_REVIEW");

    const approved = await orderService.reviewPaymentSubmission(
      kpayOrder.id,
      { decision: "APPROVE", reviewNote: "Verified in KBZPay" },
      "admin_1",
    );
    expect(approved.status).toBe("PAID");
    expect(approved.paymentSubmission?.status).toBe("APPROVED");
    expect(scheduler.fulfillJobs).toHaveLength(1);
    expect(scheduler.fulfillJobs[0]?.orderId).toBe(kpayOrder.id);

    // Rejecting another pending slip keeps order PENDING_PAYMENT so customer can re-submit
    const rejectTarget = await orderService.createOrder({
      offerId,
      quantity: 1,
      currency: "MMK",
      paymentMethod: "WAVEPAY",
      targetAccount: { player_id: "55443322", zone_id: "1002" },
      channel: "WEB",
      idempotencyKey: "wave-reject-flow-1",
    });
    await orderService.submitPaymentSlip(
      rejectTarget.id,
      {
        paymentMethod: "WAVEPAY",
        transactionRef: "WV-TX-999",
        senderName: "Mya Mya",
        amountMinor: 8_500,
        slipImageUrl: "http://localhost:4000/media/slips/wave.png",
      },
      { trackingToken: rejectTarget.trackingToken },
    );
    const rejected = await orderService.reviewPaymentSubmission(
      rejectTarget.id,
      { decision: "REJECT", reviewNote: "Blurry receipt" },
      "admin_1",
    );
    expect(rejected.status).toBe("PENDING_PAYMENT");
    expect(rejected.paymentSubmission?.status).toBe("REJECTED");
    expect(rejected.paymentSubmission?.reviewNote).toBe("Blurry receipt");
    expect(scheduler.fulfillJobs).toHaveLength(1);

    // Customer can re-submit a clearer receipt after rejection
    const resubmitted = await orderService.submitPaymentSlip(
      rejectTarget.id,
      {
        paymentMethod: "WAVEPAY",
        transactionRef: "WV-TX-1000",
        senderName: "Mya Mya",
        amountMinor: 8_500,
        slipImageUrl: "http://localhost:4000/media/slips/wave-clear.png",
      },
      { trackingToken: rejectTarget.trackingToken },
    );
    expect(resubmitted.paymentSubmission?.status).toBe("PENDING_REVIEW");
  });

  it("enforces wallet authentication, atomic debit on pay, and cancels on insufficient wallet balance", async () => {
    const { orderService, walletService, orderRepo, scheduler, offerId } =
      await setupOrderTestContext();

    // Guest cannot checkout with WALLET
    await expect(
      orderService.createOrder({
        offerId,
        quantity: 1,
        currency: "MMK",
        paymentMethod: "WALLET",
        targetAccount: { player_id: "11223344", zone_id: "3001" },
        channel: "WEB",
        idempotencyKey: "wallet-guest-attempt",
      }),
    ).rejects.toBeInstanceOf(UnauthorizedError);

    // Insufficient balance cancels order and throws ConflictError
    await expect(
      orderService.createOrder(
        {
          offerId,
          quantity: 1,
          currency: "MMK",
          paymentMethod: "WALLET",
          targetAccount: { player_id: "11223344", zone_id: "3001" },
          channel: "WEB",
          idempotencyKey: "wallet-empty-attempt",
        },
        { userId: "cust_wallet_1" },
      ),
    ).rejects.toBeInstanceOf(ConflictError);

    const failedOrder = await orderRepo.getOrderByIdempotencyKey("wallet-empty-attempt");
    expect(failedOrder?.order.status).toBe("CANCELLED");
    expect(scheduler.fulfillJobs).toHaveLength(0);

    // Credit wallet and pay successfully
    await walletService.adminAdjustBalance(
      {
        userId: "cust_wallet_1",
        currency: "MMK",
        amountMinor: 20_000,
        type: "TOPUP_CREDIT",
        referenceId: "wallet-topup-20k",
      },
      "admin_1",
    );

    const paid = await orderService.createOrder(
      {
        offerId,
        quantity: 1,
        currency: "MMK",
        paymentMethod: "WALLET",
        targetAccount: { player_id: "11223344", zone_id: "3001" },
        channel: "WEB",
        idempotencyKey: "wallet-paid-attempt",
      },
      { userId: "cust_wallet_1" },
    );

    expect(paid.status).toBe("PAID");
    expect(scheduler.fulfillJobs).toHaveLength(1);

    const summary = await walletService.getWalletSummary("cust_wallet_1", "MMK");
    expect(summary.account.balanceMinor).toBe(11_500);
  });

  it("enforces MMK settlement for KPay/WavePay and respects admin payment account overrides", async () => {
    const { orderService, offerId } = await setupOrderTestContext();

    // Non-MMK currency is rejected for KPay
    await expect(
      orderService.createOrder({
        offerId,
        quantity: 1,
        currency: "USD",
        paymentMethod: "KPAY",
        targetAccount: { player_id: "12345678", zone_id: "3005" },
        channel: "WEB",
        idempotencyKey: "kpay-usd-rejected",
      }),
    ).rejects.toBeInstanceOf(ValidationError);

    // Deactivating WAVEPAY hides it from public methods and blocks new WAVEPAY orders
    const updatedWave = await orderService.updatePaymentAccount(
      {
        method: "WAVEPAY",
        accountName: "Orinth Wave",
        accountNumber: "09-888-777-666",
        qrImageUrl: "http://localhost:4000/media/custom/wave-qr.png",
        note: "Use reference number only",
        isActive: false,
      },
      "admin_1",
    );
    expect(updatedWave.accountNumber).toBe("09-888-777-666");
    expect(updatedWave.isActive).toBe(false);

    const activePublic = await orderService.getPaymentMethods();
    expect(activePublic.map((m) => m.method)).toEqual(["KPAY"]);

    const allAdmin = await orderService.listAdminPaymentAccounts();
    expect(allAdmin).toHaveLength(2);
    expect(allAdmin.find((m) => m.method === "WAVEPAY")?.qrImageUrl).toBe(
      "http://localhost:4000/media/custom/wave-qr.png",
    );

    await expect(
      orderService.createOrder({
        offerId,
        quantity: 1,
        currency: "MMK",
        paymentMethod: "WAVEPAY",
        targetAccount: { player_id: "12345678", zone_id: "3005" },
        channel: "WEB",
        idempotencyKey: "wavepay-disabled-rejected",
      }),
    ).rejects.toBeInstanceOf(ValidationError);
  });
});
