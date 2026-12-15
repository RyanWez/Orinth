import { describe, expect, it } from "vitest";
import { ConflictError } from "../errors";
import { FakeWalletRepository } from "./fake-wallet.repository";
import { WalletService } from "./wallet.service";

describe("WalletService", () => {
  it("credits wallet idempotently and returns ledger history", async () => {
    const repo = new FakeWalletRepository();
    const wallet = new WalletService({ repo });

    const first = await wallet.adminAdjustBalance(
      {
        userId: "user_1",
        currency: "MMK",
        amountMinor: 25_000,
        type: "TOPUP_CREDIT",
        referenceId: "topup-001",
        note: "KBZPay cash topup",
      },
      "admin_1",
    );

    expect(first.account.balanceMinor).toBe(25_000);
    expect(first.entries).toHaveLength(1);
    expect(first.entries[0]?.referenceId).toBe("admin:topup-001");

    // Replaying the same referenceId must not double-credit
    const replay = await wallet.adminAdjustBalance(
      {
        userId: "user_1",
        currency: "MMK",
        amountMinor: 25_000,
        type: "TOPUP_CREDIT",
        referenceId: "topup-001",
      },
      "admin_1",
    );

    expect(replay.account.balanceMinor).toBe(25_000);
    expect(replay.entries).toHaveLength(1);
  });

  it("debits atomically with idempotency, guards insufficient balance, and refunds once", async () => {
    const repo = new FakeWalletRepository();
    const wallet = new WalletService({ repo });

    await wallet.adminAdjustBalance(
      {
        userId: "user_2",
        currency: "MMK",
        amountMinor: 10_000,
        type: "TOPUP_CREDIT",
        referenceId: "init-10k",
      },
      "admin_1",
    );

    await expect(
      wallet.debitForOrder({
        userId: "user_2",
        orderId: "ord_too_high",
        currency: "MMK",
        amountMinor: 15_000,
      }),
    ).rejects.toBeInstanceOf(ConflictError);

    const afterFailedDebit = await wallet.getWalletSummary("user_2", "MMK");
    expect(afterFailedDebit.account.balanceMinor).toBe(10_000);

    const debit1 = await wallet.debitForOrder({
      userId: "user_2",
      orderId: "ord_ok_1",
      currency: "MMK",
      amountMinor: 8_500,
    });
    expect(debit1.alreadyApplied).toBe(false);
    expect(debit1.account.balanceMinor).toBe(1_500);

    const debitReplay = await wallet.debitForOrder({
      userId: "user_2",
      orderId: "ord_ok_1",
      currency: "MMK",
      amountMinor: 8_500,
    });
    expect(debitReplay.alreadyApplied).toBe(true);
    expect(debitReplay.account.balanceMinor).toBe(1_500);

    const refund1 = await wallet.refundOrder({
      userId: "user_2",
      orderId: "ord_ok_1",
      currency: "MMK",
      amountMinor: 8_500,
      note: "Fulfillment failed",
    });
    expect(refund1.alreadyApplied).toBe(false);
    expect(refund1.account.balanceMinor).toBe(10_000);

    const refundReplay = await wallet.refundOrder({
      userId: "user_2",
      orderId: "ord_ok_1",
      currency: "MMK",
      amountMinor: 8_500,
    });
    expect(refundReplay.alreadyApplied).toBe(true);
    expect(refundReplay.account.balanceMinor).toBe(10_000);
  });
});
