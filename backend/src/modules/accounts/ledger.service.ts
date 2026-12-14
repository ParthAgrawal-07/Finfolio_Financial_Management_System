/**
 * Posting a deposit or withdrawal.
 *
 * Correctness rests on the database (see db/initdb/01_schema.sql):
 *   - the insert and the balance change happen in one transaction (trigger);
 *   - the balance row is locked, so concurrent withdrawals are serialized;
 *   - a CHECK constraint rejects any posting that would overdraw the account.
 *
 * This service adds ownership checks and idempotency: a client that retries
 * with the same Idempotency-Key receives the first response again instead of
 * moving money twice. Only successful postings are remembered, so a request
 * that failed (say, insufficient funds) can be retried with the same key.
 */
import { createHash } from "node:crypto";
import type { Principal } from "../../auth/principal";
import type { Db } from "../../db/pool";
import { isPgError, withTransaction } from "../../db/transaction";
import { ConflictError, NotFoundError, UnprocessableError } from "../../lib/errors";
import type { TransactionRow } from "./accounts.repository";

export interface PostTransactionInput {
  txn_type: "Deposit" | "Withdrawal";
  /** Canonical decimal string, e.g. "1500.00". */
  amount: string;
  description?: string | undefined;
  fd_id?: string | undefined;
}

export interface PostingResult {
  status: number;
  body: { data: { transaction: TransactionRow; balance: string } };
  replayed: boolean;
}

export class LedgerService {
  constructor(private readonly db: Db) {}

  async post(
    principal: Principal,
    accountId: string,
    input: PostTransactionInput,
    idempotencyKey?: string,
  ): Promise<PostingResult> {
    try {
      return await withTransaction(this.db, async (client) => {
        const requestHash = createHash("sha256").update(JSON.stringify({ accountId, ...input })).digest("hex");

        if (idempotencyKey) {
          // If another request holds this key, the INSERT waits for it to
          // finish, then reports a conflict, and we replay its response.
          const claimed = await client.query(
            `INSERT INTO idempotency_key (user_id, idempotency_key, request_hash)
             VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
            [principal.userId, idempotencyKey, requestHash],
          );
          if (claimed.rowCount === 0) {
            const { rows } = await client.query<{
              request_hash: string;
              response_status: number;
              response_body: PostingResult["body"];
            }>(
              `SELECT request_hash, response_status, response_body
                 FROM idempotency_key WHERE user_id = $1 AND idempotency_key = $2`,
              [principal.userId, idempotencyKey],
            );
            const previous = rows[0]!;
            if (previous.request_hash !== requestHash) {
              throw new ConflictError(
                "IDEMPOTENCY_KEY_REUSED",
                "This Idempotency-Key was already used for a different request",
              );
            }
            return { status: previous.response_status, body: previous.response_body, replayed: true };
          }
        }

        // Ownership check. Someone else's account is reported as missing so
        // account IDs cannot be probed.
        const owner = await client.query<{ user_id: string }>(
          "SELECT user_id FROM account WHERE account_id = $1",
          [accountId],
        );
        if (owner.rows[0]?.user_id !== principal.userId) {
          throw new NotFoundError("Account");
        }

        if (input.fd_id) {
          const fd = await client.query("SELECT 1 FROM fixed_deposit WHERE fd_id = $1 AND user_id = $2", [
            input.fd_id,
            principal.userId,
          ]);
          if (fd.rowCount === 0) {
            throw new UnprocessableError("UNKNOWN_FIXED_DEPOSIT", "The fixed deposit does not belong to you");
          }
        }

        const inserted = await client.query<TransactionRow & { balance: string }>(
          `WITH posted AS (
             INSERT INTO cash_transaction (account_id, fd_id, txn_type, amount, description)
             VALUES ($1, $2, $3, $4::numeric, $5)
             RETURNING *
           )
           SELECT p.transaction_id, p.account_id, a.account_type, p.fd_id, p.txn_type, p.amount,
                  p.description,
                  to_char(p.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS created_at
             FROM posted p JOIN account a ON a.account_id = p.account_id`,
          [accountId, input.fd_id ?? null, input.txn_type, input.amount, input.description ?? null],
        );
        // The trigger has already moved the balance; read it in this transaction.
        const balance = await client.query<{ balance: string }>(
          "SELECT balance FROM account WHERE account_id = $1",
          [accountId],
        );

        const body = { data: { transaction: inserted.rows[0]!, balance: balance.rows[0]!.balance } };
        if (idempotencyKey) {
          await client.query(
            `UPDATE idempotency_key SET response_status = 201, response_body = $3
              WHERE user_id = $1 AND idempotency_key = $2`,
            [principal.userId, idempotencyKey, body],
          );
        }
        return { status: 201, body, replayed: false };
      });
    } catch (err) {
      if (isPgError(err) && err.code === "23514" && err.constraint === "account_balance_non_negative") {
        throw new UnprocessableError("INSUFFICIENT_FUNDS", "The account balance is too low for this withdrawal");
      }
      throw err;
    }
  }
}
