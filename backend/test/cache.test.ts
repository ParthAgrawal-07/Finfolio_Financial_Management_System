import { describe, expect, it, vi } from "vitest";
import { NoopCache, RedisCache } from "../src/cache/cache";
import { createLogger } from "../src/lib/logger";

describe("cache", () => {
  it("falls back to the loader when Redis is unreachable", async () => {
    // Port 9 (discard) refuses connections: the cache must not take the API down.
    const cache = new RedisCache("redis://127.0.0.1:9", createLogger("silent"));
    const load = vi.fn().mockResolvedValue({ answer: 42 });
    try {
      const result = await cache.getOrLoad("k", 60, load);
      expect(result).toEqual({ value: { answer: 42 }, hit: false });
      expect(load).toHaveBeenCalledOnce();
    } finally {
      await cache.close();
    }
  });

  it("NoopCache always loads", async () => {
    const load = vi.fn().mockResolvedValue("fresh");
    expect(await new NoopCache().getOrLoad("k", 60, load)).toEqual({ value: "fresh", hit: false });
  });
});
