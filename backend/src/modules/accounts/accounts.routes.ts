import { Router } from "express";
import { z } from "zod";
import type { AccessPolicy } from "../../auth/access";
import { principalOf } from "../../auth/middleware";
import { ValidationError } from "../../lib/errors";
import { isPositiveAmount, normalizeAmount } from "../../lib/money";
import { parse } from "../../lib/validate";
import { AccountIdParams, UserIdParams } from "../shared/params";
import type { AccountsRepository, TransactionCursor } from "./accounts.repository";
import type { LedgerService } from "./ledger.service";

const ListQuery = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  cursor: z.string().max(200).optional(),
});

const PostTransactionBody = z.object({
  txn_type: z.enum(["Deposit", "Withdrawal"]),
  amount: z.union([z.string(), z.number()]).transform((value, ctx) => {
    const amount = normalizeAmount(value);
    if (amount === null || !isPositiveAmount(amount)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "must be a positive amount with at most 2 decimals" });
      return z.NEVER;
    }
    return amount;
  }),
  description: z.string().trim().min(1).max(140).optional(),
  fd_id: z.string().regex(/^FD[A-Za-z0-9_-]{1,40}$/).optional(),
});

const IdempotencyKey = z.string().min(8).max(128).regex(/^[A-Za-z0-9_.:-]+$/).optional();

function encodeCursor(cursor: TransactionCursor): string {
  return Buffer.from(JSON.stringify([cursor.createdAt, cursor.transactionId])).toString("base64url");
}

function decodeCursor(raw: string): TransactionCursor {
  try {
    const [createdAt, transactionId] = JSON.parse(Buffer.from(raw, "base64url").toString("utf8")) as unknown[];
    if (typeof createdAt === "string" && typeof transactionId === "string" && !Number.isNaN(Date.parse(createdAt))) {
      return { createdAt, transactionId };
    }
  } catch {
    // fall through
  }
  throw new ValidationError({ cursor: ["is not a valid cursor"] });
}

export function accountRoutes(accounts: AccountsRepository, ledger: LedgerService, access: AccessPolicy): Router {
  const router = Router();

  router.get("/users/:userId/accounts", async (req, res) => {
    const { userId } = parse(UserIdParams, req.params);
    await access.assertCanReadUser(principalOf(req), userId);
    res.json({ data: await accounts.accountsForUser(userId) });
  });

  router.get("/users/:userId/fixed-deposits", async (req, res) => {
    const { userId } = parse(UserIdParams, req.params);
    await access.assertCanReadUser(principalOf(req), userId);
    res.json({ data: await accounts.fixedDepositsForUser(userId) });
  });

  router.get("/users/:userId/transactions", async (req, res) => {
    const { userId } = parse(UserIdParams, req.params);
    const { limit, cursor } = parse(ListQuery, req.query);
    await access.assertCanReadUser(principalOf(req), userId);

    // Fetch one extra row to learn whether another page exists.
    const rows = await accounts.transactionsForUser(userId, limit + 1, cursor ? decodeCursor(cursor) : undefined);
    const page = rows.slice(0, limit);
    const last = page[page.length - 1];
    const nextCursor =
      rows.length > limit && last ? encodeCursor({ createdAt: last.created_at, transactionId: last.transaction_id }) : null;
    res.json({ data: page, page: { limit, next_cursor: nextCursor } });
  });

  router.post("/accounts/:accountId/transactions", async (req, res) => {
    const { accountId } = parse(AccountIdParams, req.params);
    const body = parse(PostTransactionBody, req.body);
    const idempotencyKey = parse(IdempotencyKey, req.get("Idempotency-Key"));

    const result = await ledger.post(principalOf(req), accountId, body, idempotencyKey);
    if (result.replayed) res.set("Idempotent-Replayed", "true");
    res.status(result.status).json(result.body);
  });

  return router;
}
