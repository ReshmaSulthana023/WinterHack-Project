"""AWS Lambda entrypoints for API Gateway (FastAPI via Mangum) and EventBridge Ingestion."""

from __future__ import annotations

from typing import Any

from nexus.api.main import app, create_app
from nexus.config import get_settings
from nexus.ingestion.pipeline import IngestionPipeline
from nexus.storage.raw_store import create_raw_store
from nexus.storage.repository import NetworkRepository


def api_handler(event: dict[str, Any], context: Any) -> dict[str, Any]:
    """AWS Lambda handler for API Gateway HTTP/REST events."""
    try:
        from mangum import Mangum  # type: ignore
    except ImportError as exc:
        raise RuntimeError("mangum is required for AWS Lambda API execution.") from exc

    handler = Mangum(app, lifespan="off")
    return handler(event, context)


def scheduled_ingestion_handler(event: dict[str, Any], context: Any) -> dict[str, Any]:
    """AWS Lambda handler invoked by EventBridge Scheduler or Step Functions."""
    settings = get_settings()
    repo = NetworkRepository(settings.sqlite_path)
    raw_store = create_raw_store(settings)
    pipeline = IngestionPipeline(settings, repo, raw_store)

    connector_id = str(event.get("connector_id") or "osm_overpass")
    use_offline_fallback = bool(event.get("use_offline_fallback", False))
    run, quarantined, warnings = pipeline.run_connector(
        connector_id=connector_id,
        use_offline_fallback=use_offline_fallback,
    )
    return {
        "run": run.model_dump(),
        "quarantined_count": len(quarantined),
        "warnings": warnings,
    }
