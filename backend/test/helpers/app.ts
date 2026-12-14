import type { Express } from "express";
import request from "supertest";
import { createApp } from "../../src/app";
import { NoopCache } from "../../src/cache/cache";
import { loadConfig } from "../../src/config/env";
import { createPool, type Db } from "../../src/db/pool";
import { createLogger } from "../../src/lib/logger";
import { TEST_DATABASE_URL } from "./global-setup";

export const DEMO_PASSWORD = "demo123";

export const USERS = {
  rahul: { id: "U001", email: "rahul.sharma@finfolio.example" }, // client, advised by U011 and U012
  priya: { id: "U002", email: "priya.desai@finfolio.example" }, // client
  vikram: { id: "U003", email: "vikram.singh@finfolio.example" }, // client
  kavita: { id: "U006", email: "kavita.menon@finfolio.example" }, // client, not advised by U011
  amit: { id: "U011", email: "amit.patel@finfolio.example" }, // advisor for U001-U004
} as const;

export interface TestContext {
  app: Express;
  db: Db;
  close: () => Promise<void>;
}

export function createTestContext(overrides: Record<string, string> = {}): TestContext {
  const config = loadConfig({
    NODE_ENV: "test",
    DATABASE_URL: TEST_DATABASE_URL,
    JWT_SECRET: "test-secret-that-is-at-least-32-characters-long",
    LOG_LEVEL: "silent",
    LOGIN_RATE_LIMIT_PER_MINUTE: "1000",
    ...overrides,
  });
  const logger = createLogger(config.LOG_LEVEL);
  const db = createPool(config.DATABASE_URL, 20, logger);
  const app = createApp({ config, db, cache: new NoopCache(), logger });
  return { app, db, close: () => db.end() };
}

export async function loginAs(app: Express, email: string): Promise<string> {
  const res = await request(app).post("/api/v1/auth/login").send({ email, password: DEMO_PASSWORD });
  if (res.status !== 200) throw new Error(`login failed for ${email}: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body.access_token as string;
}

/** Exact decimal arithmetic for assertions: "12.34" -> 1234n cents. */
export function cents(amount: string): bigint {
  const [whole = "0", fraction = ""] = amount.replace("-", "").split(".");
  const value = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0").slice(0, 2));
  return amount.startsWith("-") ? -value : value;
}
