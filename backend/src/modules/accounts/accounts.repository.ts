import type { Queryable } from "../../db/pool";

export interface AccountRow {
  account_id: string;
  account_type: string;
  balance: string;
  opened_on: string;
}

export interface FixedDepositRow {
  fd_id: string;
  principal: string;
  interest_rate: string;
  start_date: string;
  maturity_date: string;
  status: string;
  maturity_value: string;
}

export interface TransactionRow {
  transaction_id: string;
  account_id: string;
  account_type: string;
  fd_id: string | null;
  txn_type: "Deposit" | "Withdrawal";
  amount: string;
  description: string | null;
  created_at: string;
}

export interface TransactionCursor {
  createdAt: string;
  transactionId: string;
}

// ISO-8601 in UTC with microseconds: exact enough to use as a pagination key.
const ISO_TIMESTAMP = `to_char(t.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`;

export class AccountsRepository {
  constructor(private readonly db: Queryable) {}

  async accountsForUser(userId: string): Promise<AccountRow[]> {
    const { rows } = await this.db.query<AccountRow>(
      `SELECT account_id, account_type, balance, to_char(opened_on, 'YYYY-MM-DD') AS opened_on
         FROM account WHERE user_id = $1 ORDER BY account_id`,
      [userId],
    );
    return rows;
  }

  async fixedDepositsForUser(userId: string): Promise<FixedDepositRow[]> {
    // Maturity value with annual compounding over the exact term in years.
    const { rows } = await this.db.query<FixedDepositRow>(
      `SELECT fd_id, principal, interest_rate,
              to_char(start_date, 'YYYY-MM-DD')    AS start_date,
              to_char(maturity_date, 'YYYY-MM-DD') AS maturity_date,
              status,
              round(principal * power(1 + interest_rate / 100,
                    (maturity_date - start_date) / 365.0), 2)::text AS maturity_value
         FROM fixed_deposit WHERE user_id = $1 ORDER BY start_date DESC`,
      [userId],
    );
    return rows;
  }

  /**
   * Keyset pagination on (created_at, transaction_id): stable while new rows
   * arrive and as fast on page 500 as on page 1, unlike LIMIT/OFFSET.
   */
  async transactionsForUser(userId: string, limit: number, after?: TransactionCursor): Promise<TransactionRow[]> {
    const { rows } = await this.db.query<TransactionRow>(
      `SELECT t.transaction_id, t.account_id, a.account_type, t.fd_id, t.txn_type, t.amount,
              t.description, ${ISO_TIMESTAMP} AS created_at
         FROM cash_transaction t
         JOIN account a ON a.account_id = t.account_id
        WHERE a.user_id = $1
          AND ($2::timestamptz IS NULL OR (t.created_at, t.transaction_id) < ($2::timestamptz, $3::text))
        ORDER BY t.created_at DESC, t.transaction_id DESC
        LIMIT $4`,
      [userId, after?.createdAt ?? null, after?.transactionId ?? null, limit],
    );
    return rows;
  }
}
