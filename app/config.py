"""Application configuration loaded via pydantic-settings."""

from functools import lru_cache

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Runtime settings sourced from environment variables and `.env`."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "pfm-v-agent"
    app_env: str = "development"
    debug: bool = False
    cors_origins: list[str] = Field(default_factory=lambda: ["*"])
    serve_frontend: bool = True
    frontend_dist_dir: str = "frontend/dist"

    gemini_api_key: str | None = Field(default=None, repr=False)
    gemini_base_url: str | None = None
    gemini_api_version: str = "v1beta"
    gemini_interaction_model: str = "gemini-2.5-flash"
    gemini_live_model: str = "gemini-live-1"
    gemini_default_voice: str = "Puck"
    gemini_live_connect_timeout: float = Field(default=30.0, gt=0)
    gemini_default_token_ttl_seconds: int = Field(default=1800, ge=60, le=86400)


@lru_cache
def get_settings() -> Settings:
    """Return a cached Settings instance."""
    return Settings()
