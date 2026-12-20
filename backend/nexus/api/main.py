"""FastAPI application implementing the NEXUS simulation and data-platform APIs."""

from __future__ import annotations

import os
from typing import Any, Optional

from fastapi import Depends, FastAPI, File, Header, HTTPException, Query, UploadFile, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import PlainTextResponse

from nexus.config import Settings, get_settings
from nexus.engine.comparator import compare_scenarios
from nexus.engine.copilot import run_copilot
from nexus.engine.graph_engine import run_simulation
from nexus.engine.weather_service import fetch_live_winter_weather, list_supported_weather_cities
from nexus.engine.winter_engine import get_scenario_presets
from nexus.ingestion.pipeline import IngestionPipeline
from nexus.ingestion.validator import suggest_proximity_candidates
from nexus.models import (
    CompareRequest,
    CompareResponse,
    CopilotRequest,
    CopilotResponse,
    LiveWeatherResponse,
    LoginRequest,
    LoginResponse,
    NetworkResponse,
    NodeDetailResponse,
    SAFETY_DISCLAIMER,
    SimulateRequest,
    SimulateResponse,
)
from nexus.storage.raw_store import create_raw_store
from nexus.storage.repository import NetworkRepository


class AppContainer:
    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self.repo = NetworkRepository(settings.sqlite_path)
        self.raw_store = create_raw_store(settings)
        self.pipeline = IngestionPipeline(settings, self.repo, self.raw_store)


def create_app(custom_settings: Optional[Settings] = None) -> FastAPI:
    settings = custom_settings or get_settings()
    container = AppContainer(settings)

    app = FastAPI(
        title="NEXUS — Urban Infrastructure Resilience Simulator API",
        version="3.0.0",
        description=(
            "Decision-support and educational infrastructure cascade simulator "
            "with provenance-aware multi-source data ingestion."
        ),
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.state.container = container

    def get_container() -> AppContainer:
        return app.state.container

    def require_admin(
        x_admin_key: Optional[str] = Header(default=None, alias="X-Admin-Key"),
        c: AppContainer = Depends(get_container),
    ) -> None:
        if not x_admin_key or x_admin_key != c.settings.admin_api_key:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Valid X-Admin-Key header is required for administrative ingestion operations.",
            )

    @app.get("/api/health")
    def health(c: AppContainer = Depends(get_container)) -> dict[str, Any]:
        return {
            "status": "ok",
            "service": "nexus-backend",
            "version": "3.0.0",
            "env": c.settings.env,
            "node_count": len(c.repo.list_nodes()),
            "edge_count": len(c.repo.list_edges()),
        }

    @app.post("/api/auth/login", response_model=LoginResponse)
    def login(
        payload: LoginRequest, c: AppContainer = Depends(get_container)
    ) -> LoginResponse:
        email = payload.email.strip().lower()
        if "@" not in email or "." not in email.split("@")[-1]:
            raise HTTPException(status_code=400, detail="Please enter a valid email address.")
        local_part = email.split("@")[0].replace(".", " ").replace("_", " ").strip()
        display_name = " ".join(w.capitalize() for w in local_part.split()) or "Grid Engineer"
        return LoginResponse(
            authenticated=True,
            email=email,
            display_name=display_name,
            role="Grid Resilience Operator",
            admin_api_key=c.settings.admin_api_key,
            message="Authenticated to NEXUS WinterGuard prototype workspace.",
        )

    @app.get("/api/network", response_model=NetworkResponse)
    def get_network(c: AppContainer = Depends(get_container)) -> NetworkResponse:
        return NetworkResponse(
            network_name=c.repo.get_workspace_name(),
            nodes=c.repo.list_nodes(),
            edges=c.repo.list_edges(),
            population_areas=c.repo.list_population_areas(),
            last_updated_at=c.repo.get_last_updated(),
        )

    @app.get("/api/scenarios/presets")
    def list_scenario_presets() -> dict[str, Any]:
        return {"presets": get_scenario_presets(), "rule_version": "winter-rules-v1"}

    @app.get("/api/nodes/{node_id}", response_model=NodeDetailResponse)
    def get_node_detail(
        node_id: str, c: AppContainer = Depends(get_container)
    ) -> NodeDetailResponse:
        node = c.repo.get_node(node_id)
        if not node:
            raise HTTPException(status_code=404, detail=f"Node '{node_id}' not found")
        nodes_by_id = {n.node_id: n for n in c.repo.list_nodes()}
        edges = c.repo.list_edges()

        upstream = []
        downstream = []
        for edge in edges:
            if edge.target_node_id == node_id and edge.source_node_id in nodes_by_id:
                src = nodes_by_id[edge.source_node_id]
                upstream.append(
                    {
                        "edge_id": edge.edge_id,
                        "node_id": src.node_id,
                        "name": src.name,
                        "category": src.category.value,
                        "dependency_type": edge.dependency_type,
                        "relationship_status": edge.relationship_status.value,
                        "evidence_source": edge.evidence_source,
                        "confidence": edge.confidence,
                    }
                )
            if edge.source_node_id == node_id and edge.target_node_id in nodes_by_id:
                tgt = nodes_by_id[edge.target_node_id]
                downstream.append(
                    {
                        "edge_id": edge.edge_id,
                        "node_id": tgt.node_id,
                        "name": tgt.name,
                        "category": tgt.category.value,
                        "dependency_type": edge.dependency_type,
                        "relationship_status": edge.relationship_status.value,
                        "evidence_source": edge.evidence_source,
                        "confidence": edge.confidence,
                    }
                )

        return NodeDetailResponse(
            node=node,
            upstream_dependencies=upstream,
            downstream_dependents=downstream,
        )

    @app.post("/api/simulate", response_model=SimulateResponse)
    def simulate(
        payload: SimulateRequest, c: AppContainer = Depends(get_container)
    ) -> SimulateResponse:
        nodes = c.repo.list_nodes()
        edges = c.repo.list_edges()
        try:
            return run_simulation(nodes, edges, payload)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

    @app.post("/api/compare", response_model=CompareResponse)
    def compare(
        payload: CompareRequest, c: AppContainer = Depends(get_container)
    ) -> CompareResponse:
        nodes = c.repo.list_nodes()
        edges = c.repo.list_edges()
        try:
            return compare_scenarios(nodes, edges, payload)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

    @app.post("/api/copilot", response_model=CopilotResponse)
    def copilot(
        payload: CopilotRequest, c: AppContainer = Depends(get_container)
    ) -> CopilotResponse:
        nodes = c.repo.list_nodes()
        edges = c.repo.list_edges()
        try:
            return run_copilot(nodes, edges, payload)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

    @app.get("/api/weather/cities")
    def weather_cities() -> dict[str, Any]:
        return {"cities": list_supported_weather_cities()}

    @app.get("/api/weather/live", response_model=LiveWeatherResponse)
    def live_weather(
        city: str = Query(default="minneapolis"),
    ) -> LiveWeatherResponse:
        try:
            return fetch_live_winter_weather(city_id=city)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

    @app.post("/api/reset", response_model=NetworkResponse)
    def reset_network(c: AppContainer = Depends(get_container)) -> NetworkResponse:
        updated_at = c.repo.reset_to_baseline()
        return NetworkResponse(
            network_name=c.repo.get_workspace_name(),
            nodes=c.repo.list_nodes(),
            edges=c.repo.list_edges(),
            population_areas=c.repo.list_population_areas(),
            last_updated_at=updated_at,
        )

    @app.get("/api/data-sources")
    def list_data_sources(c: AppContainer = Depends(get_container)) -> dict[str, Any]:
        nodes = c.repo.list_nodes()
        edges = c.repo.list_edges()
        classification_counts: dict[str, int] = {}
        for n in nodes:
            k = n.data_classification.value
            classification_counts[k] = classification_counts.get(k, 0) + 1

        edge_status_counts: dict[str, int] = {}
        for e in edges:
            k = e.relationship_status.value
            edge_status_counts[k] = edge_status_counts.get(k, 0) + 1

        return {
            "connectors": [item.model_dump() for item in c.repo.get_connector_statuses()],
            "recent_runs": [r.model_dump() for r in c.repo.list_ingestion_runs(limit=15)],
            "quarantined_records": [
                q.model_dump() for q in c.repo.list_quarantined(limit=20)
            ],
            "data_quality_summary": {
                "total_nodes": len(nodes),
                "total_edges": len(edges),
                "node_classification_counts": classification_counts,
                "edge_relationship_counts": edge_status_counts,
                "nodes_with_unknown_criticality": sum(
                    1 for n in nodes if n.criticality is None
                ),
                "nodes_with_unknown_backup": sum(
                    1 for n in nodes if n.backup_availability.value == "unknown"
                ),
            },
            "proximity_candidate_suggestions": [
                s.model_dump() for s in suggest_proximity_candidates(nodes, edges)
            ],
            "safety_disclaimer": SAFETY_DISCLAIMER,
        }

    @app.post("/api/admin/ingest/{source}", dependencies=[Depends(require_admin)])
    def trigger_ingestion(
        source: str,
        use_offline_fallback: bool = Query(default=False),
        c: AppContainer = Depends(get_container),
    ) -> dict[str, Any]:
        if source not in ("osm_overpass", "open_data_sample"):
            raise HTTPException(
                status_code=404,
                detail=f"Unknown connector '{source}'. Supported: osm_overpass, open_data_sample",
            )
        run, quarantined, warnings = c.pipeline.run_connector(
            connector_id=source,
            use_offline_fallback=use_offline_fallback,
        )
        return {
            "run": run.model_dump(),
            "quarantined": [q.model_dump() for q in quarantined],
            "warnings": warnings,
        }

    @app.post("/api/admin/import", dependencies=[Depends(require_admin)])
    async def import_dataset(
        file: UploadFile = File(...),
        source_name: Optional[str] = Query(default=None),
        c: AppContainer = Depends(get_container),
    ) -> dict[str, Any]:
        filename = file.filename or "upload.json"
        content_bytes = await file.read()
        if not content_bytes:
            raise HTTPException(status_code=400, detail="Uploaded file is empty.")
        if len(content_bytes) > 25 * 1024 * 1024:
            raise HTTPException(
                status_code=413, detail="Uploaded file exceeds 25 MB limit."
            )
        run, quarantined, warnings = c.pipeline.ingest_manual_upload(
            filename=filename,
            content_bytes=content_bytes,
            default_source_name=source_name,
        )
        return {
            "run": run.model_dump(),
            "quarantined": [q.model_dump() for q in quarantined],
            "warnings": warnings,
        }

    @app.post("/api/workspace/load-dataset")
    async def load_workspace_dataset(
        file: UploadFile = File(...),
        workspace_name: Optional[str] = Query(default=None),
        replace_existing: bool = Query(default=True),
        auto_connect: bool = Query(default=True),
        c: AppContainer = Depends(get_container),
    ) -> dict[str, Any]:
        filename = file.filename or "grid_dataset.csv"
        content_bytes = await file.read()
        if not content_bytes:
            raise HTTPException(status_code=400, detail="Uploaded file is empty.")
        if len(content_bytes) > 25 * 1024 * 1024:
            raise HTTPException(
                status_code=413, detail="Uploaded file exceeds 25 MB limit."
            )
        try:
            run, quarantined, warnings, summary = c.pipeline.load_workspace_dataset(
                filename=filename,
                content_bytes=content_bytes,
                workspace_name=workspace_name,
                replace_existing=replace_existing,
                auto_connect=auto_connect,
            )
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

        return {
            "run": run.model_dump(),
            "quarantined": [q.model_dump() for q in quarantined],
            "warnings": warnings,
            "summary": summary.model_dump(),
            "network": NetworkResponse(
                network_name=c.repo.get_workspace_name(),
                nodes=c.repo.list_nodes(),
                edges=c.repo.list_edges(),
                population_areas=c.repo.list_population_areas(),
                last_updated_at=c.repo.get_last_updated(),
            ).model_dump(),
        }

    @app.get("/api/workspace/sample-electrical-csv", response_class=PlainTextResponse)
    def download_electrical_sample_csv() -> str:
        return (
            "source_id,name,category,latitude,longitude,criticality,backup_availability,backup_duration_hours,service_reach,data_classification,source_name,licence\n"
            "GRID-220-01,North 220kV Bulk Transmission Feeder,electricity,44.9960,-93.2900,97,partial,8,210000,real_source_fact,Regional Grid SCADA Export,CC-BY-4.0\n"
            "SUB-66-A,Central 66/11kV Distribution Substation,electricity,44.9820,-93.2850,94,none,0,135000,real_source_fact,Regional Grid SCADA Export,CC-BY-4.0\n"
            "SUB-66-B,South Industrial 66/11kV Substation,electricity,44.9610,-93.2740,86,partial,4,88000,real_source_fact,Regional Grid SCADA Export,CC-BY-4.0\n"
            "MGRID-01,East Campus Battery Microgrid,electricity,44.9860,-93.2420,68,full,16,36000,real_source_fact,Regional Grid SCADA Export,CC-BY-4.0\n"
            "HLTH-01,Metro General Hospital,healthcare,44.9880,-93.2360,98,partial,12,165000,real_source_fact,State Health Facility Registry,CC-BY-4.0\n"
            "HLTH-02,Riverside Dialysis Clinic,healthcare,44.9680,-93.2380,82,none,0,48000,real_source_fact,State Health Facility Registry,CC-BY-4.0\n"
            "WAT-01,Main Water Pumping Station,water,44.9840,-93.2620,91,partial,6,155000,real_source_fact,Municipal Water Authority,CC-BY-4.0\n"
            "TEL-01,5G Emergency Dispatch Tower,telecom,44.9760,-93.2540,88,none,0,120000,real_source_fact,Public Telecom Registry,CC-BY-4.0\n"
            "TRN-01,Downtown Rail & EV Transit Hub,transport,44.9720,-93.2960,83,partial,2,110000,real_source_fact,Metro Transit Open Data,CC-BY-4.0\n"
        )

    @app.get("/api/admin/sample-csv", response_class=PlainTextResponse)
    def download_sample_csv() -> str:
        return (
            "source_id,name,category,latitude,longitude,criticality,backup_availability,backup_duration_hours,service_reach,data_classification,source_name,licence\n"
            "EXT-HLTH-01,District Fever Hospital,healthcare,12.9890,77.6305,84,partial,10,55000,real_source_fact,Authorized Health Registry,CC-BY-4.0\n"
            "EXT-ELEC-02,East Ring Feeder 33kV,electricity,12.9715,77.6410,80,none,0,48000,real_source_fact,Municipal Power Open Data,CC-BY-4.0\n"
            "EXT-BAD-01,Invalid Coordinate Example,water,195.2,77.60,70,none,0,10000,real_source_fact,Test Upload,CC0\n"
        )

    return app


app = create_app()
