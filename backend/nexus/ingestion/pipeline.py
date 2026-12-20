"""Ingestion pipeline orchestrator: raw preservation -> validation -> deduplication -> audit."""

from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Any

from nexus.config import Settings
from nexus.ingestion.connectors import (
    ConnectorError,
    fetch_open_data_snapshot,
    fetch_osm_overpass,
    parse_uploaded_file,
)
from nexus.ingestion.validator import validate_and_normalize_node, validate_edge
from nexus.models import (
    DataClassification,
    DependencyEdge,
    InfrastructureNode,
    IngestionRun,
    QuarantinedRecord,
)
from nexus.storage.raw_store import RawArtifactStore
from nexus.storage.repository import NetworkRepository


class IngestionPipeline:
    def __init__(
        self,
        settings: Settings,
        repo: NetworkRepository,
        raw_store: RawArtifactStore,
    ) -> None:
        self.settings = settings
        self.repo = repo
        self.raw_store = raw_store

    def run_connector(
        self,
        connector_id: str,
        use_offline_fallback: bool = False,
        bbox: tuple[float, float, float, float] | None = None,
    ) -> tuple[IngestionRun, list[QuarantinedRecord], list[str]]:
        run_id = f"run-{uuid.uuid4().hex[:10]}"
        started_at = datetime.now(timezone.utc).isoformat()

        try:
            if connector_id == "osm_overpass":
                effective_bbox = bbox or (12.955, 77.585, 12.990, 77.645)
                raw_bytes, raw_records, note = fetch_osm_overpass(
                    self.settings,
                    bbox=effective_bbox,
                    use_offline_fallback=use_offline_fallback,
                )
                ext = "json"
                default_source = "OpenStreetMap (Overpass API)"
                default_cls = DataClassification.real_source_fact
                default_licence = "ODbL 1.0 (OpenStreetMap contributors)"
            elif connector_id == "open_data_sample":
                raw_bytes, raw_records, note = fetch_open_data_snapshot()
                ext = "json"
                default_source = "Civic Open Data Snapshot"
                default_cls = DataClassification.real_source_fact
                default_licence = "CC-BY-4.0"
            else:
                raise ValueError(f"Unsupported connector '{connector_id}'")

            return self._process_records(
                run_id=run_id,
                connector_id=connector_id,
                started_at=started_at,
                raw_bytes=raw_bytes,
                extension=ext,
                raw_node_dicts=raw_records,
                raw_edge_dicts=[],
                default_source=default_source,
                default_cls=default_cls,
                default_licence=default_licence,
                note=note,
            )

        except (ConnectorError, ValueError, Exception) as exc:
            # Failure must never corrupt the last valid dataset
            failed_run = IngestionRun(
                run_id=run_id,
                connector_id=connector_id,
                started_at=started_at,
                completed_at=datetime.now(timezone.utc).isoformat(),
                status="failed",
                records_received=0,
                records_accepted=0,
                records_rejected=0,
                error_summary=str(exc),
            )
            self.repo.record_ingestion_run(failed_run)
            return failed_run, [], []

    def ingest_manual_upload(
        self,
        filename: str,
        content_bytes: bytes,
        default_source_name: str | None = None,
    ) -> tuple[IngestionRun, list[QuarantinedRecord], list[str]]:
        run_id = f"run-{uuid.uuid4().hex[:10]}"
        started_at = datetime.now(timezone.utc).isoformat()
        connector_id = "manual_import"

        try:
            ext, raw_nodes, raw_edges = parse_uploaded_file(filename, content_bytes)
            return self._process_records(
                run_id=run_id,
                connector_id=connector_id,
                started_at=started_at,
                raw_bytes=content_bytes,
                extension=ext,
                raw_node_dicts=raw_nodes,
                raw_edge_dicts=raw_edges,
                default_source=default_source_name or f"Manual Upload ({filename})",
                default_cls=DataClassification.real_source_fact,
                default_licence="Authorized Administrative Upload",
                note=f"Manual import of '{filename}' ({ext.upper()}).",
            )
        except Exception as exc:
            # Preserve raw upload even on parse failure for audit
            raw_path = self.raw_store.save_raw(
                connector_id, run_id, content_bytes, filename.split(".")[-1]
            )
            failed_run = IngestionRun(
                run_id=run_id,
                connector_id=connector_id,
                started_at=started_at,
                completed_at=datetime.now(timezone.utc).isoformat(),
                status="failed",
                records_received=0,
                records_accepted=0,
                records_rejected=0,
                error_summary=str(exc),
                raw_artifact_path=raw_path,
            )
            self.repo.record_ingestion_run(failed_run)
            return failed_run, [], []

    def _process_records(
        self,
        run_id: str,
        connector_id: str,
        started_at: str,
        raw_bytes: bytes,
        extension: str,
        raw_node_dicts: list[dict[str, Any]],
        raw_edge_dicts: list[dict[str, Any]],
        default_source: str,
        default_cls: DataClassification,
        default_licence: str,
        note: str,
    ) -> tuple[IngestionRun, list[QuarantinedRecord], list[str]]:
        # 1. Preserve unmodified raw response/file first
        raw_path = self.raw_store.save_raw(connector_id, run_id, raw_bytes, extension)

        # 2. Validate & normalize nodes
        valid_nodes: list[InfrastructureNode] = []
        quarantined: list[QuarantinedRecord] = []

        for item in raw_node_dicts:
            if not isinstance(item, dict):
                continue
            node, q = validate_and_normalize_node(
                raw=item,
                connector_id=connector_id,
                run_id=run_id,
                default_source_name=default_source,
                default_classification=default_cls,
                default_licence=default_licence,
            )
            if node:
                valid_nodes.append(node)
            if q:
                quarantined.append(q)

        accepted, skipped, warnings = self.repo.upsert_nodes_with_precedence(valid_nodes)

        # 3. Validate & upsert optional edges
        valid_edges: list[DependencyEdge] = []
        for eraw in raw_edge_dicts:
            if isinstance(eraw, dict):
                edge = validate_edge(eraw)
                if edge:
                    valid_edges.append(edge)
        edges_added = self.repo.upsert_edges(valid_edges) if valid_edges else 0

        self.repo.record_quarantined(quarantined)

        received = len(raw_node_dicts)
        rejected = len(quarantined)
        if accepted == 0 and rejected > 0:
            status = "failed"
        elif rejected > 0 or skipped > 0:
            status = "partial"
        else:
            status = "success"

        err_summary = None
        if rejected > 0:
            err_summary = f"{rejected} record(s) quarantined due to validation errors."

        run = IngestionRun(
            run_id=run_id,
            connector_id=connector_id,
            started_at=started_at,
            completed_at=datetime.now(timezone.utc).isoformat(),
            status=status,
            records_received=received,
            records_accepted=accepted,
            records_rejected=rejected,
            error_summary=err_summary,
            raw_artifact_path=raw_path,
            notes=f"{note} Edges upserted: {edges_added}. Precedence skipped: {skipped}.",
        )
        self.repo.record_ingestion_run(run)
        return run, quarantined, warnings
