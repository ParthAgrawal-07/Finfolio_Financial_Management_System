"""Settings are read once from the environment and validated at startup."""

from functools import lru_cache

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = Field(description="PostgreSQL DSN; point it at a read replica in production")
    database_pool_min: int = Field(default=1, ge=1)
    database_pool_max: int = Field(default=5, ge=1)
    statement_timeout_ms: int = Field(default=5000, ge=100)
    redis_url: str | None = Field(default=None, description="Leave unset to run without a cache")
    cache_ttl_seconds: int = Field(default=300, ge=1)
    log_level: str = "info"


@lru_cache
def get_settings() -> Settings:
    return Settings()  # type: ignore[call-arg]  # values come from the environment
