import type pg from "pg";
import type { Db } from "./pool";

/**
 * Runs `work` inside BEGIN/COMMIT on a dedicated client and rolls back on any
 * error, so a request can never leave a half-applied change behind.
 */
export async function withTransaction<T>(db: Db, work: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await db.connect();
  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}

/** PostgreSQL error with SQLSTATE and constraint name, as thrown by `pg`. */
export function isPgError(err: unknown): err is { code: string; constraint?: string } {
  return typeof err === "object" && err !== null && typeof (err as { code?: unknown }).code === "string";
}
