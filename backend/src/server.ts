import { createApp } from "./app";
import { NoopCache, RedisCache, type Cache } from "./cache/cache";
import { loadConfig } from "./config/env";
import { createPool } from "./db/pool";
import { createLogger } from "./lib/logger";

const config = loadConfig();
const logger = createLogger(config.LOG_LEVEL);
const db = createPool(config.DATABASE_URL, config.DATABASE_POOL_MAX, logger);
const cache: Cache = config.REDIS_URL ? new RedisCache(config.REDIS_URL, logger) : new NoopCache();

const server = createApp({ config, db, cache, logger }).listen(config.PORT, () => {
  logger.info({ port: config.PORT, cache: config.REDIS_URL ? "redis" : "disabled" }, "FinFolio API listening");
});

// Stop taking new connections, let in-flight requests finish, then close pools.
let shuttingDown = false;
function shutdown(signal: string): void {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info({ signal }, "shutting down");
  const force = setTimeout(() => process.exit(1), 10_000);
  force.unref();
  server.close(async () => {
    await Promise.allSettled([db.end(), cache.close()]);
    process.exit(0);
  });
}
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
