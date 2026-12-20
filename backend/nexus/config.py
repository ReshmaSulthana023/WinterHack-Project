"""Application configuration loaded from environment variables."""

from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path


@dataclass(frozen=True)
class Settings:
    env: str = field(default_factory=lambda: os.getenv("NEXUS_ENV", "development"))
    admin_api_key: str = field(
        default_factory=lambda: os.getenv("NEXUS_ADMIN_API_KEY", "nexus-local-admin-dev-key")
    )
    cors_origins: list[str] = field(
        default_factory=lambda: [
            origin.strip()
            for origin in os.getenv(
                "NEXUS_CORS_ORIGINS",
                "http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000",
            ).split(",")
            if origin.strip()
        ]
    )

    storage_backend: str = field(
        default_factory=lambda: os.getenv("NEXUS_STORAGE_BACKEND", "sqlite")
    )
    sqlite_path: Path = field(
        default_factory=lambda: Path(
            os.getenv(
                "NEXUS_SQLITE_PATH",
                str(Path(__file__).resolve().parents[1] / "data" / "nexus.db"),
            )
        )
    )
    database_url: str = field(default_factory=lambda: os.getenv("NEXUS_DATABASE_URL", ""))

    raw_store_backend: str = field(
        default_factory=lambda: os.getenv("NEXUS_RAW_STORE_BACKEND", "local")
    )
    local_raw_dir: Path = field(
        default_factory=lambda: Path(
            os.getenv(
                "NEXUS_LOCAL_RAW_DIR",
                str(Path(__file__).resolve().parents[1] / "data" / "raw"),
            )
        )
    )
    s3_bucket: str = field(default_factory=lambda: os.getenv("NEXUS_S3_BUCKET", ""))
    aws_region: str = field(default_factory=lambda: os.getenv("NEXUS_AWS_REGION", "ap-south-1"))

    osm_overpass_url: str = field(
        default_factory=lambda: os.getenv(
            "NEXUS_OSM_OVERPASS_URL", "https://overpass-api.de/api/interpreter"
        )
    )
    connector_timeout_seconds: float = field(
        default_factory=lambda: float(os.getenv("NEXUS_CONNECTOR_TIMEOUT_SECONDS", "12"))
    )
    user_agent: str = field(
        default_factory=lambda: os.getenv(
            "NEXUS_USER_AGENT", "NEXUS-Resilience-Simulator/2.0 (prototype)"
        )
    )


def get_settings() -> Settings:
    return Settings()
