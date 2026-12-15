import { randomUUID } from "node:crypto";
import type { CurrencyCode } from "@orinth/types";
import { ConflictError, ValidationError } from "../errors";
import type {
  ApplyLedgerMutationInput,
  ApplyLedgerMutationResult,
  WalletAccountRecord,
  WalletLedgerEntryRecord,
  WalletRepository,
} from "../repositories/wallet.repository";

export class FakeWalletRepository implements WalletRepository {
  public readonly accounts = new Map<string, WalletAccountRecord>();
  public readonly entries = new Map<string, WalletLedgerEntryRecord>();

  private accountKey(userId: string, currency: CurrencyCode): string {
    return `${userId}:${currency}`;
  }

  async getOrCreateAccount(userId: string, currency: CurrencyCode): Promise<WalletAccountRecord> {
    const key = this.accountKey(userId, currency);
    const existing = this.accounts.get(key);
    if (existing) {
      return existing;
    }
    const now = new Date();
    const created: WalletAccountRecord = {
      id: randomUUID(),
      userId,
      currency,
      balanceMinor: 0,
      createdAt: now,
      updatedAt: now,
    };
    this.accounts.set(key, created);
    return created;
  }

  async listLedgerEntries(walletAccountId: string, limit = 50): Promise<WalletLedgerEntryRecord[]> {
    return Array.from(this.entries.values())
      .filter((entry) => entry.walletAccountId === walletAccountId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, limit);
  }

  async applyLedgerMutation(input: ApplyLedgerMutationInput): Promise<ApplyLedgerMutationResult> {
    if (!Number.isSafeInteger(input.amountMinor) || input.amountMinor === 0) {
      throw new ValidationError("Wallet ledger mutation amountMinor must be a non-zero integer");
    }

    const existingByRef = Array.from(this.entries.values()).find(
      (entry) => entry.referenceId === input.referenceId,
    );
    if (existingByRef) {
      const account = Array.from(this.accounts.values()).find(
        (acc) => acc.id === existingByRef.walletAccountId,
      )!;
      return {
        account,
        entry: existingByRef,
        alreadyApplied: true,
      };
    }

    const account = await this.getOrCreateAccount(input.userId, input.currency);
    const nextBalance = account.balanceMinor + input.amountMinor;
    if (nextBalance < 0) {
      throw new ConflictError("Insufficient wallet balance", {
        currency: input.currency,
        requiredMinor: Math.abs(input.amountMinor),
        availableMinor: account.balanceMinor,
      });
    }

    const now = new Date();
    const updatedAccount: WalletAccountRecord = {
      ...account,
      balanceMinor: nextBalance,
      updatedAt: now,
    };
    this.accounts.set(this.accountKey(input.userId, input.currency), updatedAccount);

    const entry: WalletLedgerEntryRecord = {
      id: randomUUID(),
      walletAccountId: updatedAccount.id,
      orderId: input.orderId ?? null,
      type: input.type,
      amountMinor: input.amountMinor,
      balanceAfterMinor: updatedAccount.balanceMinor,
      currency: input.currency,
      referenceId: input.referenceId,
      note: input.note ?? null,
      createdBy: input.createdBy ?? null,
      createdAt: now,
    };
    this.entries.set(entry.id, entry);

    return {
      account: updatedAccount,
      entry,
      alreadyApplied: false,
    };
  }
}
