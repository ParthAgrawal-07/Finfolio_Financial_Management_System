import { randomUUID } from "node:crypto";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createTestContext, loginAs, USERS } from "./helpers/app";

const ctx = createTestContext();
const ACCOUNT = "ACC90"; // a fresh account owned by Priya, reset before each test
let token: string;

beforeAll(async () => {
  token = await loginAs(ctx.app, USERS.priya.email);
  await ctx.db.query(
    `INSERT INTO account (account_id, user_id, account_type, balance) VALUES ($1, 'U002', 'Savings', 0)`,
    [ACCOUNT],
  );
});
beforeEach(async () => {
  // The ledger is append-only, so tests set the balance directly instead of
  // deleting old entries; each test asserts on movements from this baseline.
  await ctx.db.query("UPDATE account SET balance = 1000.00 WHERE account_id = $1", [ACCOUNT]);
});
afterAll(() => ctx.close());

function post(body: object, idempotencyKey?: string) {
  const req = request(ctx.app)
    .post(`/api/v1/accounts/${ACCOUNT}/transactions`)
    .set("Authorization", `Bearer ${token}`);
  if (idempotencyKey) req.set("Idempotency-Key", idempotencyKey);
  return req.send(body);
}

async function balance(): Promise<string> {
  const { rows } = await ctx.db.query<{ balance: string }>("SELECT balance FROM account WHERE account_id = $1", [ACCOUNT]);
  return rows[0]!.balance;
}

describe("POST /api/v1/accounts/:accountId/transactions", () => {
  it("posts a deposit and moves the balance with exact decimal arithmetic", async () => {
    const first = await post({ txn_type: "Deposit", amount: "0.10" });
    const second = await post({ txn_type: "Deposit", amount: 0.2, description: "Interest" });

    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    expect(second.body.data.transaction).toMatchObject({ txn_type: "Deposit", amount: "0.20", description: "Interest" });
    expect(second.body.data.transaction.transaction_id).toMatch(/^TXN-[0-9a-f-]{36}$/);
    expect(second.body.data.balance).toBe("1000.30");
    expect(await balance()).toBe("1000.30");
  });

  it("rejects a withdrawal larger than the balance and leaves the balance untouched", async () => {
    const res = await post({ txn_type: "Withdrawal", amount: "1000.01" });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe("INSUFFICIENT_FUNDS");
    expect(await balance()).toBe("1000.00");
  });

  it("serializes concurrent withdrawals so the account is never overdrawn", async () => {
    const attempts = await Promise.all(Array.from({ length: 10 }, () => post({ txn_type: "Withdrawal", amount: "300.00" })));
    const statuses = attempts.map((res) => res.status).sort();

    expect(statuses.filter((s) => s === 201)).toHaveLength(3);
    expect(statuses.filter((s) => s === 422)).toHaveLength(7);
    expect(await balance()).toBe("100.00");
  });

  it("replays the original response for a retried Idempotency-Key", async () => {
    const key = `test-${randomUUID()}`;
    const body = { txn_type: "Withdrawal", amount: "250.00" };

    const first = await post(body, key);
    const retry = await post(body, key);

    expect(first.status).toBe(201);
    expect(retry.status).toBe(201);
    expect(retry.headers["idempotent-replayed"]).toBe("true");
    expect(retry.body).toEqual(first.body);
    expect(await balance()).toBe("750.00");
  });

  it("applies concurrent retries with the same key exactly once", async () => {
    const key = `test-${randomUUID()}`;
    const results = await Promise.all(
      Array.from({ length: 5 }, () => post({ txn_type: "Withdrawal", amount: "100.00" }, key)),
    );
    expect(results.every((res) => res.status === 201)).toBe(true);
    expect(new Set(results.map((res) => res.body.data.transaction.transaction_id)).size).toBe(1);
    expect(await balance()).toBe("900.00");
  });

  it("refuses to reuse an Idempotency-Key for a different request", async () => {
    const key = `test-${randomUUID()}`;
    await post({ txn_type: "Deposit", amount: "5.00" }, key);
    const res = await post({ txn_type: "Deposit", amount: "6.00" }, key);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("IDEMPOTENCY_KEY_REUSED");
  });

  it.each([
    [{ txn_type: "Deposit", amount: "10.001" }],
    [{ txn_type: "Deposit", amount: "-5" }],
    [{ txn_type: "Deposit", amount: "0" }],
    [{ txn_type: "Transfer", amount: "5" }],
    [{ txn_type: "Deposit" }],
  ])("rejects an invalid body %j", async (body) => {
    const res = await post(body);
    expect(res.status).toBe(400);
    expect(await balance()).toBe("1000.00");
  });

  it("refuses a fixed deposit that belongs to someone else", async () => {
    const res = await post({ txn_type: "Deposit", amount: "1.00", fd_id: "FD01" });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe("UNKNOWN_FIXED_DEPOSIT");
  });

  it("keeps the ledger append-only", async () => {
    await expect(ctx.db.query("DELETE FROM cash_transaction WHERE account_id = $1", [ACCOUNT])).rejects.toThrow(
      /append-only/,
    );
  });
});

describe("GET /api/v1/users/:userId/transactions", () => {
  it("pages through the whole history with a stable cursor", async () => {
    const seen: string[] = [];
    const timestamps: string[] = [];
    let cursor: string | null = null;
    do {
      const query: Record<string, string | number> = { limit: 4 };
      if (cursor) query.cursor = cursor;
      const res = await request(ctx.app)
        .get(`/api/v1/users/${USERS.priya.id}/transactions`)
        .query(query)
        .set("Authorization", `Bearer ${token}`);
      expect(res.status).toBe(200);
      expect(res.body.data.length).toBeLessThanOrEqual(4);
      for (const txn of res.body.data) {
        seen.push(txn.transaction_id);
        timestamps.push(txn.created_at);
      }
      cursor = res.body.page.next_cursor;
    } while (cursor);

    const { rows } = await ctx.db.query<{ count: string }>(
      `SELECT count(*) FROM cash_transaction t JOIN account a USING (account_id) WHERE a.user_id = 'U002'`,
    );
    expect(seen).toHaveLength(Number(rows[0]!.count));
    expect(new Set(seen).size).toBe(seen.length);
    expect([...timestamps].sort().reverse()).toEqual(timestamps);
  });

  it("rejects a tampered cursor", async () => {
    const res = await request(ctx.app)
      .get(`/api/v1/users/${USERS.priya.id}/transactions`)
      .query({ cursor: "not-a-cursor" })
      .set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(400);
  });
});
