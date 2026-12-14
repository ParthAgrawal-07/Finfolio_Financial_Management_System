from collections import defaultdict
from decimal import Decimal

import asyncpg
import pytest
from fastapi import FastAPI
from httpx import AsyncClient

from app.cache import NoopCache, RedisCache
from app.config import Settings
from app.db import create_pool
from app.serialize import to_json_rows


async def test_health(client: AsyncClient) -> None:
    assert (await client.get("/health")).json()["status"] == "ok"
    assert (await client.get("/ready")).json()["status"] == "ready"


async def test_revenue_running_total_accumulates_per_company(client: AsyncClient) -> None:
    res = await client.get("/analytics/revenue-running-total")
    assert res.status_code == 200
    rows = res.json()["data"]
    assert rows, "seed data should produce rows"

    by_company: dict[str, list[dict]] = defaultdict(list)
    for row in rows:
        by_company[row["company_id"]].append(row)

    for quarters in by_company.values():
        assert quarters[0]["qoq_revenue_growth_pct"] is None
        running = Decimal(0)
        for index, row in enumerate(quarters, start=1):
            running += Decimal(row["revenue"])
            assert Decimal(row["running_revenue_total"]) == running
            assert row["quarter_index"] == index


async def test_money_is_sent_as_exact_decimal_strings(client: AsyncClient) -> None:
    row = (await client.get("/analytics/revenue-running-total")).json()["data"][0]
    assert isinstance(row["revenue"], str)
    assert Decimal(row["revenue"]) == Decimal(row["revenue"]).quantize(Decimal("0.01"))
    assert isinstance(row["quarter_end_date"], str)


async def test_profit_ranking_puts_the_most_profitable_company_first(client: AsyncClient) -> None:
    rows = (await client.get("/analytics/profit-ranking")).json()["data"]
    by_quarter: dict[str, list[dict]] = defaultdict(list)
    for row in rows:
        by_quarter[row["quarter_end_date"]].append(row)
    for quarter_rows in by_quarter.values():
        best = max(Decimal(r["net_profit"]) for r in quarter_rows)
        leaders = [r for r in quarter_rows if r["profit_rank"] == 1]
        assert leaders and all(Decimal(r["net_profit"]) == best for r in leaders)


async def test_pnl_summary_totals_match_the_rows(client: AsyncClient) -> None:
    body = (await client.get("/analytics/pnl-summary/U001")).json()
    rows = body["data"]
    assert body["user_id"] == "U001"
    assert len(rows) == 4
    total = sum(Decimal(r["market_value"]) for r in rows if r["market_value"] is not None)
    assert all(Decimal(r["total_market_value"]) == total for r in rows)


async def test_pnl_summary_rejects_unknown_and_malformed_users(client: AsyncClient) -> None:
    assert (await client.get("/analytics/pnl-summary/U999")).status_code == 404
    assert (await client.get("/analytics/pnl-summary/robert'); DROP TABLE x;--")).status_code in (404, 422)
    assert (await client.get("/analytics/pnl-summary/X001")).status_code == 422


async def test_sessions_are_read_only(database_url: str) -> None:
    pool = await create_pool(Settings(database_url=database_url))
    try:
        with pytest.raises(asyncpg.ReadOnlySQLTransactionError):
            await pool.execute("DELETE FROM watchlist")
    finally:
        await pool.close()


class MemoryCache:
    def __init__(self) -> None:
        self.store: dict[str, object] = {}

    async def get_or_load(self, key, ttl, load):  # type: ignore[no-untyped-def]
        if key in self.store:
            return self.store[key], True
        self.store[key] = await load()
        return self.store[key], False

    async def close(self) -> None:
        return None


async def test_cached_and_fresh_responses_have_the_same_shape(app: FastAPI, client: AsyncClient) -> None:
    original = app.state.cache
    app.state.cache = MemoryCache()
    try:
        first = (await client.get("/analytics/profit-ranking")).json()
        second = (await client.get("/analytics/profit-ranking")).json()
    finally:
        app.state.cache = original
    assert (first["cached"], second["cached"]) == (False, True)
    assert first["data"] == second["data"]


async def test_redis_outage_falls_back_to_the_loader() -> None:
    cache = RedisCache("redis://127.0.0.1:9")
    calls = 0

    async def load() -> list[int]:
        nonlocal calls
        calls += 1
        return [1, 2, 3]

    try:
        assert await cache.get_or_load("k", 60, load) == ([1, 2, 3], False)
    finally:
        await cache.close()
    assert calls == 1


async def test_noop_cache_always_loads() -> None:
    async def load() -> str:
        return "fresh"

    assert await NoopCache().get_or_load("k", 60, load) == ("fresh", False)


def test_serializer_keeps_decimal_precision() -> None:
    assert to_json_rows([{"amount": Decimal("1234567890.10")}]) == [{"amount": "1234567890.10"}]
