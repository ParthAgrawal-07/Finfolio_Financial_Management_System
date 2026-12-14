"""Read-through cache that never takes the service down.

If Redis is slow or unreachable the request is answered from the database and
a warning is logged: the cache is an optimisation, not a dependency.
"""

import json
import logging
from collections.abc import Awaitable, Callable
from typing import Any, Protocol

from redis.asyncio import Redis

log = logging.getLogger("finfolio.analytics.cache")
KEY_PREFIX = "finfolio:analytics:v2:"


class Cache(Protocol):
    async def get_or_load(
        self, key: str, ttl: int, load: Callable[[], Awaitable[Any]]
    ) -> tuple[Any, bool]: ...

    async def close(self) -> None: ...


class NoopCache:
    async def get_or_load(self, key: str, ttl: int, load: Callable[[], Awaitable[Any]]) -> tuple[Any, bool]:
        return await load(), False

    async def close(self) -> None:
        return None


class RedisCache:
    def __init__(self, url: str) -> None:
        self._redis = Redis.from_url(
            url, decode_responses=True, socket_connect_timeout=0.5, socket_timeout=0.5
        )

    async def get_or_load(self, key: str, ttl: int, load: Callable[[], Awaitable[Any]]) -> tuple[Any, bool]:
        full_key = KEY_PREFIX + key
        try:
            raw = await self._redis.get(full_key)
            if raw is not None:
                return json.loads(raw), True
        except Exception as exc:  # noqa: BLE001 - any cache failure falls back to the database
            log.warning("cache read failed; using the database: %s", exc)

        value = await load()
        try:
            await self._redis.set(full_key, json.dumps(value), ex=ttl)
        except Exception as exc:  # noqa: BLE001
            log.warning("cache write failed: %s", exc)
        return value, False

    async def close(self) -> None:
        await self._redis.aclose()


def create_cache(url: str | None) -> Cache:
    return RedisCache(url) if url else NoopCache()
