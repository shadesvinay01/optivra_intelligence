from __future__ import annotations

import os
from functools import lru_cache
from pathlib import Path
from typing import List

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=Path(__file__).resolve().parents[2] / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_env: str = "development"
    app_name: str = "Optivra Intelligence"
    api_prefix: str = "/api/v1"
    cors_origins: str = "http://localhost:3000"

    jwt_secret_key: str = "dev-only-change-in-production-optivra-secret-key-2026"
    jwt_algorithm: str = "HS256"
    jwt_expire_minutes: int = 720
    credentials_encryption_key: str = ""

    database_url: str = "sqlite:///./data/optivra_dev.db"

    ai_provider: str = "ollama"
    ollama_base_url: str = "http://localhost:11434"
    ollama_model: str = "llama3.1:8b"
    openai_api_key: str = ""
    openai_model: str = "gpt-4o-mini"

    enable_overpass_provider: bool = True
    brave_search_api_key: str = ""
    serper_api_key: str = ""

    smtp_host: str = ""
    smtp_port: int = 587
    smtp_username: str = ""
    smtp_password: str = ""
    smtp_from_name: str = "Optivra"
    smtp_from_email: str = ""
    smtp_use_tls: bool = True
    smtp_daily_limit: int = 50

    crawler_timeout_seconds: int = 12
    crawler_max_pages: int = 6
    crawler_max_bytes: int = 1_500_000
    rate_limit_per_minute: int = 120
    enable_playwright: bool = False

    @property
    def cors_origin_list(self) -> List[str]:
        return [item.strip() for item in self.cors_origins.split(",") if item.strip()]

    @property
    def is_sqlite(self) -> bool:
        return self.database_url.startswith("sqlite")


@lru_cache
def get_settings() -> Settings:
    settings = Settings()
    if settings.is_sqlite:
        os.makedirs("data", exist_ok=True)
    return settings
