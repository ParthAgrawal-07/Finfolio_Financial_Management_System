/**
 * Read-through cache that fails open.
 *
 * Redis is an optimisation, not a dependency: if it is missing, slow or down,
 * reads go straight to PostgreSQL and the error is logged. Keys carry a schema
 * version prefix so a deploy that changes a response shape never serves a
 * stale shape from the cache.
 */
import { Redis } from "ioredis";
import type { Logger } from "../lib/logger";

const KEY_PREFIX = "finfolio:v2:";

const errorMessage = (err: unknown) => (err instanceof Error ? err.message : String(err));

export interface Cache {
  getOrLoad<T>(key: string, ttlSeconds: number, load: () => Promise<T>): Promise<{ value: T; hit: boolean }>;
  delete(key: string): Promise<void>;
  close(): Promise<void>;
}

export class NoopCache implements Cache {
  async getOrLoad<T>(_key: string, _ttl: number, load: () => Promise<T>) {
    return { value: await load(), hit: false };
  }
  async delete(): Promise<void> {}
  async close(): Promise<void> {}
}

export class RedisCache implements Cache {
  private readonly redis: Redis;

  constructor(url: string, private readonly logger: Logger) {
    this.redis = new Redis(url, {
      lazyConnect: true,
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
      connectTimeout: 2_000,
      retryStrategy: (attempt) => Math.min(attempt * 500, 10_000),
    });
    this.redis.on("error", (err) => this.logger.warn({ err: err.message }, "redis unavailable"));
    this.redis.connect().catch(() => undefined);
  }

  async getOrLoad<T>(key: string, ttlSeconds: number, load: () => Promise<T>) {
    const fullKey = KEY_PREFIX + key;
    try {
      const cached = await this.redis.get(fullKey);
      if (cached !== null) return { value: JSON.parse(cached) as T, hit: true };
    } catch (err) {
      this.logger.warn({ err: errorMessage(err), key: fullKey }, "cache read failed; falling back to the database");
    }

    const value = await load();
    this.redis.set(fullKey, JSON.stringify(value), "EX", ttlSeconds).catch((err: unknown) => {
      this.logger.warn({ err: errorMessage(err), key: fullKey }, "cache write failed");
    });
    return { value, hit: false };
  }

  async delete(key: string): Promise<void> {
    await this.redis.del(KEY_PREFIX + key).catch(() => undefined);
  }

  async close(): Promise<void> {
    this.redis.disconnect();
  }
}
