"""FinFolio analytics service.

Read-only reporting on PostgreSQL window functions. Connect it to a read
replica in production so heavy reports never slow down the primary.

Run with: uvicorn app.main:create_app --factory
"""

import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from .cache import create_cache
from .config import Settings, get_settings
from .db import create_pool
from .routers import financial

log = logging.getLogger("finfolio.analytics")


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or get_settings()
    logging.basicConfig(
        level=settings.log_level.upper(), format="%(asctime)s %(levelname)s %(name)s %(message)s"
    )

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        app.state.settings = settings
        app.state.pool = await create_pool(settings)
        app.state.cache = create_cache(settings.redis_url)
        log.info("analytics service started")
        try:
            yield
        finally:
            await app.state.cache.close()
            await app.state.pool.close()
            log.info("analytics service stopped")

    app = FastAPI(
        title="FinFolio Analytics",
        version="2.0.0",
        description="Read-only reporting built on PostgreSQL window functions",
        lifespan=lifespan,
    )
    app.include_router(financial.router, prefix="/analytics", tags=["analytics"])

    @app.get("/health", tags=["ops"])
    async def health() -> dict[str, str]:
        return {"status": "ok", "service": "finfolio-analytics"}

    @app.get("/ready", tags=["ops"])
    async def ready(request: Request) -> JSONResponse:
        try:
            await request.app.state.pool.fetchval("SELECT 1")
        except Exception:  # noqa: BLE001 - any failure means not ready
            return JSONResponse({"status": "unavailable"}, status_code=503)
        return JSONResponse({"status": "ready"})

    @app.exception_handler(Exception)
    async def unhandled(request: Request, exc: Exception) -> JSONResponse:
        log.exception("unhandled error on %s", request.url.path)
        return JSONResponse({"detail": "Internal error"}, status_code=500)

    return app
