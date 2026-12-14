"""Build a throwaway database from db/initdb and run the app against it."""

import os
from collections.abc import AsyncIterator
from pathlib import Path
from urllib.parse import urlsplit, urlunsplit

import asyncpg
import pytest
from asgi_lifespan import LifespanManager
from fastapi import FastAPI
from httpx import ASGITransport, AsyncClient

from app.config import Settings
from app.main import create_app

INITDB = Path(__file__).resolve().parents[2] / "db" / "initdb"
TEST_DATABASE_URL = os.environ.get(
    "TEST_DATABASE_URL", "postgresql://postgres:postgres@localhost:5432/finfolio_analytics_test"
)


def _admin_url(url: str) -> tuple[str, str]:
    parts = urlsplit(url)
    name = parts.path.lstrip("/")
    if "test" not in name:
        raise RuntimeError(f"Refusing to recreate {name!r}: the test database name must contain 'test'")
    return urlunsplit(parts._replace(path="/postgres")), name


@pytest.fixture(scope="session")
async def database_url() -> str:
    admin_url, name = _admin_url(TEST_DATABASE_URL)
    admin = await asyncpg.connect(admin_url)
    try:
        await admin.execute(f'DROP DATABASE IF EXISTS "{name}" WITH (FORCE)')
        await admin.execute(f'CREATE DATABASE "{name}"')
    finally:
        await admin.close()

    conn = await asyncpg.connect(TEST_DATABASE_URL)
    try:
        for script in sorted(INITDB.glob("*.sql")):
            await conn.execute(script.read_text())
    finally:
        await conn.close()
    return TEST_DATABASE_URL


@pytest.fixture(scope="session")
async def app(database_url: str) -> AsyncIterator[FastAPI]:
    application = create_app(Settings(database_url=database_url, redis_url=None))
    async with LifespanManager(application):
        yield application


@pytest.fixture(scope="session")
async def client(app: FastAPI) -> AsyncIterator[AsyncClient]:
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as http:
        yield http
