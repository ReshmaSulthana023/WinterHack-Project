"""Tests for ingestion raw preservation, validation, quarantine, and precedence."""

from __future__ import annotations

from pathlib import Path

from nexus.config import Settings
from nexus.ingestion.pipeline import IngestionPipeline
from nexus.storage.raw_store import LocalRawArtifactStore
from nexus.storage.repository import NetworkRepository


def _make_pipeline(tmp_path: Path) -> IngestionPipeline:
    settings = Settings(
        sqlite_path=tmp_path / "test.db",
        local_raw_dir=tmp_path / "raw",
    )
    repo = NetworkRepository(settings.sqlite_path)
    raw_store = LocalRawArtifactStore(settings.local_raw_dir)
    return IngestionPipeline(settings, repo, raw_store)


def test_osm_offline_connector_preserves_raw_and_provenance(tmp_path: Path) -> None:
    pipeline = _make_pipeline(tmp_path)
    run, quarantined, _ = pipeline.run_connector(
        "osm_overpass", use_offline_fallback=True
    )
    assert run.status == "success"
    assert run.records_accepted == 3
    assert run.records_rejected == 0
    assert run.raw_artifact_path is not None
    assert Path(run.raw_artifact_path).exists()
    assert len(quarantined) == 0

    nodes = pipeline.repo.list_nodes()
    osm_nodes = [n for n in nodes if "OpenStreetMap" in n.source_name]
    assert len(osm_nodes) == 3
    assert all(n.data_classification.value == "real_source_fact" for n in osm_nodes)


def test_open_data_snapshot_quarantines_invalid_coordinates(tmp_path: Path) -> None:
    pipeline = _make_pipeline(tmp_path)
    run, quarantined, _ = pipeline.run_connector("open_data_sample")
    assert run.status == "partial"
    assert run.records_accepted == 2
    assert run.records_rejected == 1
    assert len(quarantined) == 1
    assert "Latitude out of WGS84 range" in quarantined[0].rejection_reasons[0]


def test_manual_csv_upload_validation_and_unknown_preservation(tmp_path: Path) -> None:
    pipeline = _make_pipeline(tmp_path)
    csv_bytes = (
        b"source_id,name,category,latitude,longitude,source_name\n"
        b"CSV-001,Rural Clinic North,healthcare,12.991,77.612,District Health CSV\n"
        b"CSV-002,,water,12.98,77.61,District Water CSV\n"
    )
    run, quarantined, _ = pipeline.ingest_manual_upload("facilities.csv", csv_bytes)
    assert run.records_accepted == 1
    assert run.records_rejected == 1
    assert len(quarantined) == 1

    # Unknown criticality must remain None, not silently guessed
    ingested = next(n for n in pipeline.repo.list_nodes() if n.source_id == "CSV-001")
    assert ingested.criticality is None
    assert ingested.backup_availability.value == "unknown"
