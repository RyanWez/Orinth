import { randomUUID } from "node:crypto";
import { and, desc, eq, gte, schema, sql, type Database } from "@orinth/db";
import type { CurrencyCode, WalletLedgerType } from "@orinth/types";
import { ConflictError, ValidationError } from "../errors";

export interface WalletAccountRecord {
  id: string;
  userId: string;
  currency: CurrencyCode;
  balanceMinor: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface WalletLedgerEntryRecord {
  id: string;
  walletAccountId: string;
  orderId: string | null;
  type: WalletLedgerType;
  amountMinor: number;
  balanceAfterMinor: number;
  currency: CurrencyCode;
  referenceId: string;
  note: string | null;
  createdBy: string | null;
  createdAt: Date;
}

export interface ApplyLedgerMutationInput {
  userId: string;
  currency: CurrencyCode;
  orderId?: string | null;
  type: WalletLedgerType;
  amountMinor: number;
  referenceId: string;
  note?: string | null;
  createdBy?: string | null;
}

export interface ApplyLedgerMutationResult {
  account: WalletAccountRecord;
  entry: WalletLedgerEntryRecord;
  alreadyApplied: boolean;
}

export interface WalletRepository {
  getOrCreateAccount(userId: string, currency: CurrencyCode): Promise<WalletAccountRecord>;
  listLedgerEntries(walletAccountId: string, limit?: number): Promise<WalletLedgerEntryRecord[]>;
  applyLedgerMutation(input: ApplyLedgerMutationInput): Promise<ApplyLedgerMutationResult>;
}

function mapAccountRow(row: typeof schema.walletAccount.$inferSelect): WalletAccountRecord {
  return {
    ...row,
    currency: row.currency as CurrencyCode,
  };
}

function mapLedgerRow(row: typeof schema.walletLedger.$inferSelect): WalletLedgerEntryRecord {
  return {
    ...row,
    type: row.type as WalletLedgerType,
    currency: row.currency as CurrencyCode,
  };
}

export class DrizzleWalletRepository implements WalletRepository {
  constructor(private readonly db: Database) {}

  async getOrCreateAccount(userId: string, currency: CurrencyCode): Promise<WalletAccountRecord> {
    const now = new Date();
    await this.db
      .insert(schema.walletAccount)
      .values({
        id: randomUUID(),
        userId,
        currency,
        balanceMinor: 0,
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoNothing({
        target: [schema.walletAccount.userId, schema.walletAccount.currency],
      });

    const [row] = await this.db
      .select()
      .from(schema.walletAccount)
      .where(
        and(eq(schema.walletAccount.userId, userId), eq(schema.walletAccount.currency, currency)),
      )
      .limit(1);

    if (!row) {
      throw new Error(`Failed to resolve wallet account for user "${userId}" (${currency})`);
    }

    return mapAccountRow(row);
  }

  async listLedgerEntries(walletAccountId: string, limit = 50): Promise<WalletLedgerEntryRecord[]> {
    const rows = await this.db
      .select()
      .from(schema.walletLedger)
      .where(eq(schema.walletLedger.walletAccountId, walletAccountId))
      .orderBy(desc(schema.walletLedger.createdAt))
      .limit(limit);

    return rows.map(mapLedgerRow);
  }

  async applyLedgerMutation(input: ApplyLedgerMutationInput): Promise<ApplyLedgerMutationResult> {
    if (!Number.isSafeInteger(input.amountMinor) || input.amountMinor === 0) {
      throw new ValidationError("Wallet ledger mutation amountMinor must be a non-zero integer");
    }

    return this.db.transaction(async (tx) => {
      const [existingEntry] = await tx
        .select()
        .from(schema.walletLedger)
        .where(eq(schema.walletLedger.referenceId, input.referenceId))
        .limit(1);

      if (existingEntry) {
        const [existingAccount] = await tx
          .select()
          .from(schema.walletAccount)
          .where(eq(schema.walletAccount.id, existingEntry.walletAccountId))
          .limit(1);

        if (!existingAccount) {
          throw new Error(
            `Wallet account "${existingEntry.walletAccountId}" missing for ledger entry`,
          );
        }

        return {
          account: mapAccountRow(existingAccount),
          entry: mapLedgerRow(existingEntry),
          alreadyApplied: true,
        };
      }

      const now = new Date();
      await tx
        .insert(schema.walletAccount)
        .values({
          id: randomUUID(),
          userId: input.userId,
          currency: input.currency,
          balanceMinor: 0,
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoNothing({
          target: [schema.walletAccount.userId, schema.walletAccount.currency],
        });

      const [accountRow] = await tx
        .select()
        .from(schema.walletAccount)
        .where(
          and(
            eq(schema.walletAccount.userId, input.userId),
            eq(schema.walletAccount.currency, input.currency),
          ),
        )
        .limit(1);

      if (!accountRow) {
        throw new Error(`Failed to initialize wallet account for user "${input.userId}"`);
      }

      let updatedAccountRow: typeof schema.walletAccount.$inferSelect | undefined;
      if (input.amountMinor < 0) {
        const requiredMinor = Math.abs(input.amountMinor);
        const [debited] = await tx
          .update(schema.walletAccount)
          .set({
            balanceMinor: sql`${schema.walletAccount.balanceMinor} + ${input.amountMinor}`,
            updatedAt: now,
          })
          .where(
            and(
              eq(schema.walletAccount.id, accountRow.id),
              gte(schema.walletAccount.balanceMinor, requiredMinor),
            ),
          )
          .returning();

        if (!debited) {
          throw new ConflictError("Insufficient wallet balance", {
            currency: input.currency,
            requiredMinor,
            availableMinor: accountRow.balanceMinor,
          });
        }
        updatedAccountRow = debited;
      } else {
        const [credited] = await tx
          .update(schema.walletAccount)
          .set({
            balanceMinor: sql`${schema.walletAccount.balanceMinor} + ${input.amountMinor}`,
            updatedAt: now,
          })
          .where(eq(schema.walletAccount.id, accountRow.id))
          .returning();
        updatedAccountRow = credited;
      }

      if (!updatedAccountRow) {
        throw new Error(`Failed to update wallet account "${accountRow.id}"`);
      }

      const [insertedEntry] = await tx
        .insert(schema.walletLedger)
        .values({
          id: randomUUID(),
          walletAccountId: updatedAccountRow.id,
          orderId: input.orderId ?? null,
          type: input.type,
          amountMinor: input.amountMinor,
          balanceAfterMinor: updatedAccountRow.balanceMinor,
          currency: input.currency,
          referenceId: input.referenceId,
          note: input.note ?? null,
          createdBy: input.createdBy ?? null,
          createdAt: now,
        })
        .returning();

      return {
        account: mapAccountRow(updatedAccountRow),
        entry: mapLedgerRow(insertedEntry!),
        alreadyApplied: false,
      };
    });
  }
}
