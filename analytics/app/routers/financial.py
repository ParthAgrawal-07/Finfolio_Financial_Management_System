"""Financial analytics endpoints.

This service sits on the internal network. Authentication and per-user
access checks happen in the API gateway, which is the only public entry point.
"""

from typing import Annotated, Any

import asyncpg
from fastapi import APIRouter, Depends, HTTPException, Path, Request

from .. import queries
from ..cache import Cache
from ..config import Settings
from ..serialize import to_json_rows

router = APIRouter()

UserId = Annotated[str, Path(pattern=r"^U[A-Za-z0-9_-]{1,40}$", description="User id, e.g. U001")]


def get_pool(request: Request) -> asyncpg.Pool:
    return request.app.state.pool


def get_cache(request: Request) -> Cache:
    return request.app.state.cache


def get_settings(request: Request) -> Settings:
    return request.app.state.settings


Pool = Annotated[asyncpg.Pool, Depends(get_pool)]
CacheDep = Annotated[Cache, Depends(get_cache)]
SettingsDep = Annotated[Settings, Depends(get_settings)]


async def _cached_rows(
    pool: asyncpg.Pool, cache: Cache, ttl: int, key: str, sql: str, *args: Any
) -> dict[str, Any]:
    async def load() -> list[dict[str, Any]]:
        return to_json_rows(await pool.fetch(sql, *args))

    rows, hit = await cache.get_or_load(key, ttl, load)
    return {"data": rows, "cached": hit}


@router.get("/revenue-running-total", summary="Quarterly revenue with running totals and QoQ growth")
async def revenue_running_total(pool: Pool, cache: CacheDep, settings: SettingsDep) -> dict[str, Any]:
    return await _cached_rows(
        pool, cache, settings.cache_ttl_seconds, "revenue_running_total", queries.REVENUE_RUNNING_TOTAL
    )


@router.get("/profit-ranking", summary="Companies ranked by net profit within each quarter")
async def profit_ranking(pool: Pool, cache: CacheDep, settings: SettingsDep) -> dict[str, Any]:
    return await _cached_rows(
        pool, cache, settings.cache_ttl_seconds, "profit_ranking", queries.PROFIT_RANKING
    )


@router.get("/pnl-summary/{user_id}", summary="Unrealised P&L across a user's holdings")
async def pnl_summary(user_id: UserId, pool: Pool, cache: CacheDep, settings: SettingsDep) -> dict[str, Any]:
    if not await pool.fetchval(queries.USER_EXISTS, user_id):
        raise HTTPException(status_code=404, detail="User not found")
    result = await _cached_rows(
        pool, cache, settings.cache_ttl_seconds, f"pnl_summary:{user_id}", queries.PNL_SUMMARY, user_id
    )
    return {**result, "user_id": user_id}
