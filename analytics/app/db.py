"""asyncpg connection pool. Every session is read-only with a statement timeout."""

import asyncpg

from .config import Settings


async def create_pool(settings: Settings) -> asyncpg.Pool:
    return await asyncpg.create_pool(
        dsn=settings.database_url,
        min_size=settings.database_pool_min,
        max_size=settings.database_pool_max,
        server_settings={
            "default_transaction_read_only": "on",
            "statement_timeout": str(settings.statement_timeout_ms),
            "timezone": "UTC",
            "application_name": "finfolio-analytics",
        },
    )
