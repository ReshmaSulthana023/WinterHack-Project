"""SQLite repository for normalized nodes, dependency edges, ingestion runs, and quarantine."""

from __future__ import annotations

import json
import sqlite3
import threading
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

from nexus.data.baseline_network import (
    get_baseline_edges,
    get_baseline_nodes,
    get_baseline_population_areas,
)
from nexus.models import (
    ConnectorInfo,
    DataClassification,
    DependencyEdge,
    InfrastructureNode,
    IngestionRun,
    PopulationArea,
    QuarantinedRecord,
)

CLASSIFICATION_PRECEDENCE: dict[DataClassification, int] = {
    DataClassification.verified_relationship: 4,
    DataClassification.real_source_fact: 3,
    DataClassification.modeled_assumption: 2,
    DataClassification.synthetic_value: 1,
}


CONNECTOR_CATALOG: dict[str, dict[str, object]] = {
    "osm_overpass": {
        "display_name": "OpenStreetMap (Overpass API)",
        "domain": "Multi-domain (Power, Health, Telecom, Water, Transport)",
        "method": "Bounded Overpass Geo-Query (API)",
        "integration_type": "api",
        "is_implemented": True,
        "default_classification": "real_source_fact",
        "licence": "ODbL 1.0 (Attribution required)",
        "freshness_policy": "On-demand or scheduled daily/weekly per Overpass usage policy",
    },
    "open_data_sample": {
        "display_name": "data.gov.in / Civic Open-Data Snapshot",
        "domain": "Healthcare & Water Facilities",
        "method": "Curated Open-Data Snapshot (API/File)",
        "integration_type": "api",
        "is_implemented": True,
        "default_classification": "real_source_fact",
        "licence": "Open Government Data / CC-BY-4.0",
        "freshness_policy": "Periodic snapshot (manual/scheduled refresh)",
    },
    "manual_import": {
        "display_name": "Manual Dataset Import (CSV / JSON / GeoJSON)",
        "domain": "Multi-domain / Authorized Local Uploads",
        "method": "Controlled Admin File Upload",
        "integration_type": "manual_upload",
        "is_implemented": True,
        "default_classification": "real_source_fact",
        "licence": "Provider-specific (preserved per record)",
        "freshness_policy": "Manual administrative upload",
    },
    "abdm_hfr": {
        "display_name": "ABDM / Health Facility Registry",
        "domain": "Healthcare (Facility-level metadata only)",
        "method": "Authenticated Registry API (Onboarding Required)",
        "integration_type": "pending_authorization",
        "is_implemented": False,
        "default_classification": "real_source_fact",
        "licence": "ABDM Terms & Conditions (No patient data)",
        "freshness_policy": "Not connected — requires HFR sandbox/production onboarding & credentials",
    },
    "cea_power": {
        "display_name": "CEA Electricity Datasets",
        "domain": "Electricity (Substations & Sector Capacity)",
        "method": "Periodic Portal Download / Manual Upload",
        "integration_type": "manual_upload",
        "is_implemented": False,
        "default_classification": "real_source_fact",
        "licence": "Central Electricity Authority Open Reports",
        "freshness_policy": "Not connected — no public real-time API; use Manual Dataset Import",
    },
    "nwdp_water": {
        "display_name": "National Water Data Portal / India-WRIS",
        "domain": "Water (Reservoirs & Treatment Assets)",
        "method": "Portal Download / API Review Pending",
        "integration_type": "pending_authorization",
        "is_implemented": False,
        "default_classification": "real_source_fact",
        "licence": "Government Open Water Data Terms",
        "freshness_policy": "Not connected — format & endpoint access verification required",
    },
    "dot_tarang": {
        "display_name": "DoT / Tarang Sanchar",
        "domain": "Telecommunications (Tower Metadata)",
        "method": "Authorized Bulk Access Required",
        "integration_type": "pending_authorization",
        "is_implemented": False,
        "default_classification": "real_source_fact",
        "licence": "Department of Telecommunications Terms",
        "freshness_policy": "Not connected — bulk API not publicly open; authorized access required",
    },
    "census_india": {
        "display_name": "Census of India",
        "domain": "Population (Aggregate Ward/District Exposure)",
        "method": "Published Aggregate CSV/GeoJSON Upload",
        "integration_type": "manual_upload",
        "is_implemented": False,
        "default_classification": "real_source_fact",
        "licence": "Government Open Aggregate Census Data",
        "freshness_policy": "Not connected — decennial aggregate import via Manual Dataset Import",
    },
}


class NetworkRepository:
    """Thread-safe SQLite repository with baseline seeding and provenance-aware upserts."""

    def __init__(self, db_path: Path) -> None:
        self.db_path = db_path
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self._lock = threading.RLock()
        self._init_schema()
        self._ensure_seeded()

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(str(self.db_path), check_same_thread=False)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA journal_mode=WAL;")
        conn.execute("PRAGMA synchronous=NORMAL;")
        return conn

    def _init_schema(self) -> None:
        with self._lock, self._connect() as conn:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS nodes (
                    node_id TEXT PRIMARY KEY,
                    source_name TEXT NOT NULL,
                    source_id TEXT NOT NULL,
                    data_classification TEXT NOT NULL,
                    confidence REAL NOT NULL,
                    payload_json TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );
                CREATE INDEX IF NOT EXISTS idx_nodes_source
                    ON nodes(source_name, source_id);

                CREATE TABLE IF NOT EXISTS edges (
                    edge_id TEXT PRIMARY KEY,
                    source_node_id TEXT NOT NULL,
                    target_node_id TEXT NOT NULL,
                    relationship_status TEXT NOT NULL,
                    payload_json TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS population_areas (
                    area_id TEXT PRIMARY KEY,
                    payload_json TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS ingestion_runs (
                    run_id TEXT PRIMARY KEY,
                    connector_id TEXT NOT NULL,
                    started_at TEXT NOT NULL,
                    completed_at TEXT,
                    status TEXT NOT NULL,
                    records_received INTEGER NOT NULL DEFAULT 0,
                    records_accepted INTEGER NOT NULL DEFAULT 0,
                    records_rejected INTEGER NOT NULL DEFAULT 0,
                    error_summary TEXT,
                    raw_artifact_path TEXT,
                    notes TEXT
                );

                CREATE TABLE IF NOT EXISTS quarantined_records (
                    quarantine_id TEXT PRIMARY KEY,
                    run_id TEXT NOT NULL,
                    connector_id TEXT NOT NULL,
                    raw_identifier TEXT,
                    rejection_reasons_json TEXT NOT NULL,
                    raw_payload_json TEXT NOT NULL,
                    quarantined_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS metadata (
                    key TEXT PRIMARY KEY,
                    value TEXT NOT NULL
                );
                """
            )

    def _ensure_seeded(self) -> None:
        with self._lock, self._connect() as conn:
            count = conn.execute("SELECT COUNT(*) FROM nodes").fetchone()[0]
            if count == 0:
                self.reset_to_baseline()

    def _write_network_rows(
        self,
        workspace_name: str,
        nodes: list[InfrastructureNode],
        edges: list[DependencyEdge],
        population_areas: list[PopulationArea],
    ) -> str:
        """Replace active network tables atomically with the given workspace payload."""
        now = datetime.now(timezone.utc).isoformat()
        with self._lock, self._connect() as conn:
            conn.execute("DELETE FROM nodes")
            conn.execute("DELETE FROM edges")
            conn.execute("DELETE FROM population_areas")

            if nodes:
                conn.executemany(
                    """
                    INSERT INTO nodes (node_id, source_name, source_id, data_classification, confidence, payload_json, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?)
                    """,
                    [
                        (
                            node.node_id,
                            node.source_name,
                            node.source_id,
                            node.data_classification.value,
                            node.confidence,
                            node.model_dump_json(),
                            now,
                        )
                        for node in nodes
                    ],
                )

            if edges:
                conn.executemany(
                    """
                    INSERT INTO edges (edge_id, source_node_id, target_node_id, relationship_status, payload_json, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?)
                    """,
                    [
                        (
                            edge.edge_id,
                            edge.source_node_id,
                            edge.target_node_id,
                            edge.relationship_status.value,
                            edge.model_dump_json(),
                            now,
                        )
                        for edge in edges
                    ],
                )

            if population_areas:
                conn.executemany(
                    "INSERT INTO population_areas (area_id, payload_json) VALUES (?, ?)",
                    [(area.area_id, area.model_dump_json()) for area in population_areas],
                )

            conn.execute(
                "INSERT OR REPLACE INTO metadata (key, value) VALUES ('last_updated_at', ?)",
                (now,),
            )
            conn.execute(
                "INSERT OR REPLACE INTO metadata (key, value) VALUES ('workspace_name', ?)",
                (workspace_name,),
            )
            conn.commit()
        return now

    def reset_to_baseline(self) -> str:
        """Restore the baseline synthetic/modeled network state cleanly."""
        return self._write_network_rows(
            workspace_name="Northstar City — Synthetic Winter Digital Twin",
            nodes=get_baseline_nodes(),
            edges=get_baseline_edges(),
            population_areas=get_baseline_population_areas(),
        )

    def replace_workspace_network(
        self,
        workspace_name: str,
        nodes: list[InfrastructureNode],
        edges: list[DependencyEdge],
        population_areas: list[PopulationArea],
    ) -> str:
        """Replace active workspace nodes, edges, and population areas cleanly."""
        return self._write_network_rows(
            workspace_name=workspace_name,
            nodes=nodes,
            edges=edges,
            population_areas=population_areas,
        )

    def get_workspace_name(self) -> str:
        with self._lock, self._connect() as conn:
            row = conn.execute(
                "SELECT value FROM metadata WHERE key = 'workspace_name'"
            ).fetchone()
            return row[0] if row else "Northstar City — Synthetic Winter Digital Twin"

    def set_workspace_name(self, workspace_name: str) -> None:
        with self._lock, self._connect() as conn:
            conn.execute(
                "INSERT OR REPLACE INTO metadata (key, value) VALUES ('workspace_name', ?)",
                (workspace_name,),
            )
            conn.commit()

    def get_last_updated(self) -> str:
        with self._lock, self._connect() as conn:
            row = conn.execute(
                "SELECT value FROM metadata WHERE key = 'last_updated_at'"
            ).fetchone()
            return row[0] if row else datetime.now(timezone.utc).isoformat()

    def list_nodes(self) -> list[InfrastructureNode]:
        with self._lock, self._connect() as conn:
            rows = conn.execute("SELECT payload_json FROM nodes ORDER BY node_id").fetchall()
            return [InfrastructureNode.model_validate_json(r[0]) for r in rows]

    def get_node(self, node_id: str) -> Optional[InfrastructureNode]:
        with self._lock, self._connect() as conn:
            row = conn.execute(
                "SELECT payload_json FROM nodes WHERE node_id = ?", (node_id,)
            ).fetchone()
            return InfrastructureNode.model_validate_json(row[0]) if row else None

    def list_edges(self) -> list[DependencyEdge]:
        with self._lock, self._connect() as conn:
            rows = conn.execute("SELECT payload_json FROM edges ORDER BY edge_id").fetchall()
            return [DependencyEdge.model_validate_json(r[0]) for r in rows]

    def list_population_areas(self) -> list[PopulationArea]:
        with self._lock, self._connect() as conn:
            rows = conn.execute(
                "SELECT payload_json FROM population_areas ORDER BY area_id"
            ).fetchall()
            return [PopulationArea.model_validate_json(r[0]) for r in rows]

    def upsert_nodes_with_precedence(
        self, incoming_nodes: list[InfrastructureNode]
    ) -> tuple[int, int, list[str]]:
        """Upsert nodes enforcing deduplication by (source_name, source_id) and precedence rules.

        Returns (inserted_or_updated_count, skipped_due_to_precedence_count, warnings).
        """
        now = datetime.now(timezone.utc).isoformat()
        accepted = 0
        skipped = 0
        warnings: list[str] = []

        with self._lock, self._connect() as conn:
            for node in incoming_nodes:
                # Check duplicate by node_id or (source_name, source_id)
                existing = conn.execute(
                    """
                    SELECT node_id, data_classification, confidence
                    FROM nodes
                    WHERE node_id = ? OR (source_name = ? AND source_id = ?)
                    """,
                    (node.node_id, node.source_name, node.source_id),
                ).fetchone()

                if existing:
                    existing_cls = DataClassification(existing["data_classification"])
                    existing_rank = CLASSIFICATION_PRECEDENCE[existing_cls]
                    incoming_rank = CLASSIFICATION_PRECEDENCE[node.data_classification]
                    if incoming_rank < existing_rank or (
                        incoming_rank == existing_rank
                        and node.confidence < float(existing["confidence"])
                    ):
                        skipped += 1
                        warnings.append(
                            f"Skipped {node.node_id}: existing record has higher authority/confidence "
                            f"({existing_cls.value}, {existing['confidence']:.2f})."
                        )
                        continue
                    # Preserve canonical node_id on source match
                    node.node_id = existing["node_id"]

                # Assign deterministic canvas x/y if missing and lat/lon present
                if (node.x is None or node.y is None) and (
                    node.latitude is not None and node.longitude is not None
                ):
                    node.x, node.y = project_lat_lon_to_canvas(
                        node.latitude, node.longitude
                    )

                conn.execute(
                    """
                    INSERT OR REPLACE INTO nodes
                        (node_id, source_name, source_id, data_classification, confidence, payload_json, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        node.node_id,
                        node.source_name,
                        node.source_id,
                        node.data_classification.value,
                        node.confidence,
                        node.model_dump_json(),
                        now,
                    ),
                )
                accepted += 1

            conn.execute(
                "INSERT OR REPLACE INTO metadata (key, value) VALUES ('last_updated_at', ?)",
                (now,),
            )
            conn.commit()
        return accepted, skipped, warnings

    def upsert_edges(self, incoming_edges: list[DependencyEdge]) -> int:
        now = datetime.now(timezone.utc).isoformat()
        count = 0
        with self._lock, self._connect() as conn:
            existing_node_ids = {
                r[0] for r in conn.execute("SELECT node_id FROM nodes").fetchall()
            }
            for edge in incoming_edges:
                if (
                    edge.source_node_id not in existing_node_ids
                    or edge.target_node_id not in existing_node_ids
                ):
                    continue
                conn.execute(
                    """
                    INSERT OR REPLACE INTO edges
                        (edge_id, source_node_id, target_node_id, relationship_status, payload_json, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?)
                    """,
                    (
                        edge.edge_id,
                        edge.source_node_id,
                        edge.target_node_id,
                        edge.relationship_status.value,
                        edge.model_dump_json(),
                        now,
                    ),
                )
                count += 1
            conn.commit()
        return count

    def record_ingestion_run(self, run: IngestionRun) -> None:
        with self._lock, self._connect() as conn:
            conn.execute(
                """
                INSERT OR REPLACE INTO ingestion_runs
                    (run_id, connector_id, started_at, completed_at, status,
                     records_received, records_accepted, records_rejected,
                     error_summary, raw_artifact_path, notes)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    run.run_id,
                    run.connector_id,
                    run.started_at,
                    run.completed_at,
                    run.status,
                    run.records_received,
                    run.records_accepted,
                    run.records_rejected,
                    run.error_summary,
                    run.raw_artifact_path,
                    run.notes,
                ),
            )
            conn.commit()

    def record_quarantined(self, records: list[QuarantinedRecord]) -> None:
        if not records:
            return
        with self._lock, self._connect() as conn:
            conn.executemany(
                """
                INSERT INTO quarantined_records
                    (quarantine_id, run_id, connector_id, raw_identifier,
                     rejection_reasons_json, raw_payload_json, quarantined_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                [
                    (
                        rec.quarantine_id,
                        rec.run_id,
                        rec.connector_id,
                        rec.raw_identifier,
                        json.dumps(rec.rejection_reasons),
                        json.dumps(rec.raw_payload),
                        rec.quarantined_at,
                    )
                    for rec in records
                ],
            )
            conn.commit()

    def list_ingestion_runs(self, limit: int = 25) -> list[IngestionRun]:
        with self._lock, self._connect() as conn:
            rows = conn.execute(
                "SELECT * FROM ingestion_runs ORDER BY started_at DESC LIMIT ?",
                (limit,),
            ).fetchall()
            return [
                IngestionRun(
                    run_id=r["run_id"],
                    connector_id=r["connector_id"],
                    started_at=r["started_at"],
                    completed_at=r["completed_at"],
                    status=r["status"],
                    records_received=r["records_received"],
                    records_accepted=r["records_accepted"],
                    records_rejected=r["records_rejected"],
                    error_summary=r["error_summary"],
                    raw_artifact_path=r["raw_artifact_path"],
                    notes=r["notes"],
                )
                for r in rows
            ]

    def list_quarantined(self, limit: int = 30) -> list[QuarantinedRecord]:
        with self._lock, self._connect() as conn:
            rows = conn.execute(
                "SELECT * FROM quarantined_records ORDER BY quarantined_at DESC LIMIT ?",
                (limit,),
            ).fetchall()
            return [
                QuarantinedRecord(
                    quarantine_id=r["quarantine_id"],
                    run_id=r["run_id"],
                    connector_id=r["connector_id"],
                    raw_identifier=r["raw_identifier"],
                    rejection_reasons=json.loads(r["rejection_reasons_json"]),
                    raw_payload=json.loads(r["raw_payload_json"]),
                    quarantined_at=r["quarantined_at"],
                )
                for r in rows
            ]

    def get_connector_statuses(self) -> list[ConnectorInfo]:
        runs = self.list_ingestion_runs(limit=100)
        infos: list[ConnectorInfo] = []
        for cid, meta in CONNECTOR_CATALOG.items():
            cid_runs = [r for r in runs if r.connector_id == cid]
            last_run = cid_runs[0] if cid_runs else None
            last_success = next(
                (r for r in cid_runs if r.status in ("success", "partial")), None
            )
            is_implemented = bool(meta.get("is_implemented", True))
            status = "not_run" if is_implemented else "not_connected"
            if last_run:
                if last_run.status == "success":
                    status = "healthy"
                elif last_run.status == "partial":
                    status = "degraded"
                elif last_run.status == "failed":
                    status = "error"
            infos.append(
                ConnectorInfo(
                    connector_id=cid,
                    display_name=str(meta["display_name"]),
                    domain=str(meta["domain"]),
                    method=str(meta["method"]),
                    integration_type=str(meta.get("integration_type", "api")),
                    is_implemented=is_implemented,
                    default_classification=str(
                        meta.get("default_classification", "real_source_fact")
                    ),
                    licence=str(meta["licence"]),
                    freshness_policy=str(meta["freshness_policy"]),
                    status=status,
                    last_successful_run=last_success.completed_at if last_success else None,
                    last_run_status=last_run.status if last_run else None,
                    last_records_accepted=last_run.records_accepted if last_run else 0,
                    last_records_rejected=last_run.records_rejected if last_run else 0,
                    last_error=last_run.error_summary if last_run else None,
                )
            )
        return infos


def project_lat_lon_to_canvas(lat: float, lon: float) -> tuple[float, float]:
    """Project lat/lon near the prototype district bounds onto the 1000x650 canvas."""
    min_lat, max_lat = 12.945, 13.005
    min_lon, max_lon = 77.575, 77.660
    clamped_lat = max(min_lat, min(max_lat, lat))
    clamped_lon = max(min_lon, min(max_lon, lon))
    x = 90.0 + ((clamped_lon - min_lon) / (max_lon - min_lon)) * 820.0
    y = 585.0 - ((clamped_lat - min_lat) / (max_lat - min_lat)) * 505.0
    return round(x, 1), round(y, 1)
