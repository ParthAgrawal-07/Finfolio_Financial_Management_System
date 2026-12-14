import pg from "pg";
import type { Logger } from "../lib/logger";

export type Db = pg.Pool;
/** Anything that can run a query: the pool, or a client inside a transaction. */
export type Queryable = Pick<pg.Pool | pg.PoolClient, "query">;

export function createPool(connectionString: string, max: number, logger: Logger): Db {
  const pool = new pg.Pool({
    connectionString,
    max,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
    // Sessions run in UTC so timestamps are formatted the same everywhere.
    options: "-c timezone=UTC",
    application_name: "finfolio-api",
  });
  pool.on("error", (err) => logger.error({ err }, "idle PostgreSQL client error"));
  return pool;
}
