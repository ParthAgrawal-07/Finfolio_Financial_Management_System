/**
 * Creates a fresh database for the test run from the same SQL files Docker
 * uses (db/initdb/*.sql), so the tests exercise the real schema, triggers and
 * constraints rather than mocks.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import pg from "pg";

export const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? "postgresql://postgres:postgres@localhost:5432/finfolio_test";

export default async function setup(): Promise<void> {
  const target = new URL(TEST_DATABASE_URL);
  const dbName = target.pathname.slice(1);
  if (!/^[a-z0-9_]+$/.test(dbName) || !dbName.includes("test")) {
    throw new Error(`Refusing to reset "${dbName}": the test database name must contain "test"`);
  }

  const admin = new URL(TEST_DATABASE_URL);
  admin.pathname = "/postgres";
  const adminClient = new pg.Client({ connectionString: admin.toString() });
  await adminClient.connect();
  await adminClient.query(`DROP DATABASE IF EXISTS ${dbName} WITH (FORCE)`);
  await adminClient.query(`CREATE DATABASE ${dbName}`);
  await adminClient.end();

  const client = new pg.Client({ connectionString: TEST_DATABASE_URL });
  await client.connect();
  const initDir = join(__dirname, "..", "..", "..", "db", "initdb");
  for (const file of readdirSync(initDir).filter((name) => name.endsWith(".sql")).sort()) {
    await client.query(readFileSync(join(initDir, file), "utf8"));
  }
  await client.end();
}
