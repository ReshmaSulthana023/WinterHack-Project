"""Integration tests for FastAPI endpoints including auth, simulate, compare, and reset."""

from __future__ import annotations

from pathlib import Path

from fastapi.testclient import TestClient

from nexus.api.main import create_app
from nexus.config import Settings


def _make_client(tmp_path: Path) -> TestClient:
    settings = Settings(
        sqlite_path=tmp_path / "api_test.db",
        local_raw_dir=tmp_path / "raw",
        admin_api_key="test-secret-key",
    )
    app = create_app(settings)
    return TestClient(app)


def test_network_simulate_compare_reset_cycle(tmp_path: Path) -> None:
    client = _make_client(tmp_path)

    r_net = client.get("/api/network")
    assert r_net.status_code == 200
    data = r_net.json()
    assert len(data["nodes"]) == 17
    assert "SIMULATED ESTIMATE ONLY" in data["safety_disclaimer"]

    r_node = client.get("/api/nodes/elec-substation-a")
    assert r_node.status_code == 200
    assert len(r_node.json()["downstream_dependents"]) >= 5

    r_sim = client.post(
        "/api/simulate", json={"failed_node_ids": ["elec-substation-a"]}
    )
    assert r_sim.status_code == 200
    sim_data = r_sim.json()
    assert sim_data["summary"]["failed_count"] == 1
    assert sim_data["summary"]["affected_count"] >= 5

    r_cmp = client.post(
        "/api/compare",
        json={
            "scenario_a": {"failed_node_ids": ["elec-substation-a"]},
            "scenario_b": {
                "failed_node_ids": ["elec-substation-a", "tel-mobile-tower-b"]
            },
        },
    )
    assert r_cmp.status_code == 200
    cmp_data = r_cmp.json()
    assert cmp_data["summary_delta"]["failed_delta"] == 1

    r_reset = client.post("/api/reset")
    assert r_reset.status_code == 200
    assert len(r_reset.json()["nodes"]) == 17


def test_winter_presets_and_hazard_simulation(tmp_path: Path) -> None:
    client = _make_client(tmp_path)

    presets = client.get("/api/scenarios/presets")
    assert presets.status_code == 200
    assert len(presets.json()["presets"]) == 3

    result = client.post(
        "/api/simulate",
        json={
            "failed_node_ids": [],
            "scenario_name": "Snowstorm Cascade",
            "hazard": {
                "snowfall_intensity": 82,
                "temperature_c": -4,
                "wind_speed_kmh": 38,
                "ice_accumulation": 55,
                "duration_hours": 12,
                "preset_id": "snowstorm-cascade",
            },
        },
    )
    assert result.status_code == 200
    data = result.json()
    assert data["hazard_rule_version"] == "winter-rules-v1"
    assert len(data["road_accessibility"]) == 3


def test_admin_endpoints_require_auth_and_support_import(tmp_path: Path) -> None:
    client = _make_client(tmp_path)

    # Unauthorized without X-Admin-Key
    r_unauth = client.post("/api/admin/ingest/open_data_sample")
    assert r_unauth.status_code == 401

    # Authorized ingestion
    r_auth = client.post(
        "/api/admin/ingest/open_data_sample",
        headers={"X-Admin-Key": "test-secret-key"},
    )
    assert r_auth.status_code == 200
    assert r_auth.json()["run"]["records_accepted"] == 2
    assert r_auth.json()["run"]["records_rejected"] == 1

    # GeoJSON manual import
    geojson = (
        '{"type":"FeatureCollection","features":['
        '{"type":"Feature","id":"GJ-1","geometry":{"type":"Point","coordinates":[77.62,12.97]},'
        '"properties":{"name":"GeoJSON Substation","category":"electricity"}}'
        "]}"
    )
    r_imp = client.post(
        "/api/admin/import",
        headers={"X-Admin-Key": "test-secret-key"},
        files={"file": ("sample.geojson", geojson.encode("utf-8"), "application/geo+json")},
    )
    assert r_imp.status_code == 200
    assert r_imp.json()["run"]["records_accepted"] == 1

    # Verify /api/data-sources shows runs, quarantined records, and honest connector statuses
    r_ds = client.get("/api/data-sources")
    assert r_ds.status_code == 200
    ds = r_ds.json()
    assert len(ds["recent_runs"]) == 2
    assert len(ds["quarantined_records"]) == 1
    by_cid = {c["connector_id"]: c for c in ds["connectors"]}
    assert "osm_overpass" in by_cid
    assert by_cid["abdm_hfr"]["status"] == "not_connected"
    assert by_cid["cea_power"]["status"] == "not_connected"
    assert by_cid["nwdp_water"]["status"] == "not_connected"
    assert by_cid["dot_tarang"]["status"] == "not_connected"
    assert by_cid["census_india"]["status"] == "not_connected"
    assert by_cid["open_data_sample"]["status"] == "degraded"


def test_copilot_and_weather_endpoints(tmp_path: Path) -> None:
    client = _make_client(tmp_path)

    r_cities = client.get("/api/weather/cities")
    assert r_cities.status_code == 200
    assert len(r_cities.json()["cities"]) >= 3

    r_cop = client.post(
        "/api/copilot",
        json={"prompt": "Ice storm at -16C for 18 hours knocking out Substation A"},
    )
    assert r_cop.status_code == 200
    cop = r_cop.json()
    assert "elec-substation-a" in cop["simulation"]["failed_node_ids"]
    assert cop["simulation"]["hazard_inputs"]["temperature_c"] == -16.0
    assert len(cop["recommended_actions"]) >= 1
    assert "# NEXUS WinterGuard" in cop["markdown_report"]


def test_login_and_workspace_electrical_dataset_upload_auto_topology(tmp_path: Path) -> None:
    client = _make_client(tmp_path)

    # 1. Login endpoint
    r_login = client.post(
        "/api/auth/login",
        json={"email": "engineer@northstar-grid.org", "password": "WinterGuard@2026"},
    )
    assert r_login.status_code == 200
    assert r_login.json()["authenticated"] is True

    # 2. Sample electrical CSV download + workspace upload with auto-connect
    r_sample = client.get("/api/workspace/sample-electrical-csv")
    assert r_sample.status_code == 200
    csv_bytes = r_sample.text.encode("utf-8")

    r_up = client.post(
        "/api/workspace/load-dataset?workspace_name=Minneapolis%20Grid&replace_existing=true&auto_connect=true",
        files={"file": ("minneapolis_grid.csv", csv_bytes, "text/csv")},
    )
    assert r_up.status_code == 200
    up_data = r_up.json()
    assert up_data["summary"]["nodes_loaded"] == 9
    assert up_data["summary"]["auto_edges_created"] >= 6
    assert up_data["network"]["network_name"] == "Minneapolis Grid"

    # 3. Verify simulation & cascade works on the newly uploaded electrical grid
    feeder_id = next(
        n["node_id"]
        for n in up_data["network"]["nodes"]
        if "Feeder" in n["name"]
    )
    r_sim = client.post("/api/simulate", json={"failed_node_ids": [feeder_id]})
    assert r_sim.status_code == 200
    sim_data = r_sim.json()
    assert sim_data["summary"]["failed_count"] >= 1
    assert sim_data["summary"]["affected_count"] >= 3
    assert len(sim_data["road_accessibility"]) >= 1
