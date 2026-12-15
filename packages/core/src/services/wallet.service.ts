import type {
  AdjustWalletBody,
  CurrencyCode,
  WalletAccountDto,
  WalletLedgerEntryDto,
  WalletSummaryDto,
} from "@orinth/types";
import { ValidationError } from "../errors";
import type {
  WalletAccountRecord,
  WalletLedgerEntryRecord,
  WalletRepository,
} from "../repositories/wallet.repository";

export interface WalletServiceDeps {
  repo: WalletRepository;
}

export function mapWalletAccountDto(account: WalletAccountRecord): WalletAccountDto {
  return {
    id: account.id,
    userId: account.userId,
    currency: account.currency,
    balanceMinor: account.balanceMinor,
    updatedAt: account.updatedAt.toISOString(),
  };
}

export function mapWalletLedgerEntryDto(entry: WalletLedgerEntryRecord): WalletLedgerEntryDto {
  return {
    id: entry.id,
    walletAccountId: entry.walletAccountId,
    orderId: entry.orderId,
    type: entry.type,
    amountMinor: entry.amountMinor,
    balanceAfterMinor: entry.balanceAfterMinor,
    currency: entry.currency,
    referenceId: entry.referenceId,
    note: entry.note,
    createdBy: entry.createdBy,
    createdAt: entry.createdAt.toISOString(),
  };
}

export class WalletService {
  constructor(private readonly deps: WalletServiceDeps) {}

  async getWalletSummary(
    userId: string,
    currency: CurrencyCode = "MMK",
    limit = 30,
  ): Promise<WalletSummaryDto> {
    const account = await this.deps.repo.getOrCreateAccount(userId, currency);
    const entries = await this.deps.repo.listLedgerEntries(account.id, limit);

    return {
      account: mapWalletAccountDto(account),
      entries: entries.map(mapWalletLedgerEntryDto),
    };
  }

  async debitForOrder(input: {
    userId: string;
    orderId: string;
    currency: CurrencyCode;
    amountMinor: number;
  }) {
    if (!Number.isSafeInteger(input.amountMinor) || input.amountMinor <= 0) {
      throw new ValidationError("Order debit amount must be a positive integer");
    }

    return this.deps.repo.applyLedgerMutation({
      userId: input.userId,
      currency: input.currency,
      orderId: input.orderId,
      type: "ORDER_DEBIT",
      amountMinor: -input.amountMinor,
      referenceId: `order-debit:${input.orderId}`,
      note: `Order payment for ${input.orderId}`,
      createdBy: input.userId,
    });
  }

  async refundOrder(input: {
    userId: string;
    orderId: string;
    currency: CurrencyCode;
    amountMinor: number;
    note?: string;
    createdBy?: string | null;
  }) {
    if (!Number.isSafeInteger(input.amountMinor) || input.amountMinor <= 0) {
      throw new ValidationError("Order refund amount must be a positive integer");
    }

    return this.deps.repo.applyLedgerMutation({
      userId: input.userId,
      currency: input.currency,
      orderId: input.orderId,
      type: "ORDER_REFUND",
      amountMinor: input.amountMinor,
      referenceId: `order-refund:${input.orderId}`,
      note: input.note ?? `Automatic refund for failed order ${input.orderId}`,
      createdBy: input.createdBy ?? null,
    });
  }

  async adminAdjustBalance(body: AdjustWalletBody, adminUserId: string): Promise<WalletSummaryDto> {
    if (body.type === "TOPUP_CREDIT" && body.amountMinor <= 0) {
      throw new ValidationError("TOPUP_CREDIT adjustment must have a positive amountMinor");
    }

    const result = await this.deps.repo.applyLedgerMutation({
      userId: body.userId,
      currency: body.currency,
      type: body.type,
      amountMinor: body.amountMinor,
      referenceId: `admin:${body.referenceId}`,
      note: body.note ?? null,
      createdBy: adminUserId,
    });

    const entries = await this.deps.repo.listLedgerEntries(result.account.id, 30);
    return {
      account: mapWalletAccountDto(result.account),
      entries: entries.map(mapWalletLedgerEntryDto),
    };
  }
}
