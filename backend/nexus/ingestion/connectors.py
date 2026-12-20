"""Source connectors: OSM Overpass API, curated Open Data snapshot, and CSV/JSON/GeoJSON parser."""

from __future__ import annotations

import csv
import io
import json
import time
from typing import Any

import httpx

from nexus.config import Settings


class ConnectorError(Exception):
    """Raised when an external connector fails after retries."""


# Bounded Overpass QL query for key urban infrastructure tags within a small bounding box
OVERPASS_QUERY_TEMPLATE = """[out:json][timeout:10];
(
  node["power"="substation"]({south},{west},{north},{east});
  way["power"="substation"]({south},{west},{north},{east});
  node["amenity"="hospital"]({south},{west},{north},{east});
  way["amenity"="hospital"]({south},{west},{north},{east});
  node["man_made"="water_works"]({south},{west},{north},{east});
  node["man_made"="water_tower"]({south},{west},{north},{east});
  node["man_made"="communications_tower"]({south},{west},{north},{east});
  node["railway"="station"]({south},{west},{north},{east});
);
out center 25;"""


def _classify_osm_tags(tags: dict[str, Any]) -> str:
    if tags.get("power") in ("substation", "plant", "transformer"):
        return "electricity"
    if tags.get("amenity") in ("hospital", "clinic"):
        return "healthcare"
    if tags.get("man_made") in ("communications_tower", "mast") or tags.get("telecom"):
        return "telecom"
    if tags.get("man_made") in ("water_works", "water_tower", "reservoir_covered"):
        return "water"
    if tags.get("railway") in ("station", "subway_entrance") or tags.get("highway"):
        return "transport"
    return "unknown"


def normalize_osm_overpass_json(raw_bytes: bytes) -> list[dict[str, Any]]:
    """Convert raw Overpass JSON elements into candidate node dicts."""
    payload = json.loads(raw_bytes.decode("utf-8"))
    elements = payload.get("elements", [])
    records: list[dict[str, Any]] = []
    for el in elements:
        tags = el.get("tags") or {}
        lat = el.get("lat") or (el.get("center") or {}).get("lat")
        lon = el.get("lon") or (el.get("center") or {}).get("lon")
        osm_type = el.get("type", "node")
        osm_id = el.get("id")
        name = tags.get("name") or tags.get("operator") or f"OSM {osm_type} {osm_id}"
        category = _classify_osm_tags(tags)
        records.append(
            {
                "source_id": f"osm-{osm_type}-{osm_id}",
                "source_name": "OpenStreetMap (Overpass API)",
                "name": name,
                "category": category,
                "latitude": lat,
                "longitude": lon,
                "data_classification": "real_source_fact",
                "confidence": 0.80,
                "licence": "ODbL 1.0 (OpenStreetMap contributors)",
                "notes": f"Imported from OSM tags: {json.dumps(tags)[:180]}",
            }
        )
    return records


def fetch_osm_overpass(
    settings: Settings,
    bbox: tuple[float, float, float, float] = (12.955, 77.585, 12.990, 77.645),
    use_offline_fallback: bool = False,
) -> tuple[bytes, list[dict[str, Any]], str]:
    """Fetch bounded OSM infrastructure elements with timeout, retry, and backoff.

    Returns (raw_bytes, candidate_dicts, note).
    """
    south, west, north, east = bbox
    query = OVERPASS_QUERY_TEMPLATE.format(
        south=south, west=west, north=north, east=east
    )

    if use_offline_fallback:
        raw_bytes = _get_osm_offline_sample_bytes()
        return (
            raw_bytes,
            normalize_osm_overpass_json(raw_bytes),
            "Used bounded OSM sample response (offline/demo mode).",
        )

    headers = {"User-Agent": settings.user_agent}
    last_exc: Exception | None = None
    for attempt in range(3):
        try:
            with httpx.Client(timeout=settings.connector_timeout_seconds) as client:
                resp = client.post(
                    settings.osm_overpass_url,
                    data={"data": query},
                    headers=headers,
                )
            if resp.status_code in (429, 502, 503, 504):
                last_exc = ConnectorError(
                    f"Overpass returned HTTP {resp.status_code}"
                )
                time.sleep(0.8 * (2**attempt))
                continue
            resp.raise_for_status()
            raw_bytes = resp.content
            records = normalize_osm_overpass_json(raw_bytes)
            return raw_bytes, records, "Live bounded Overpass API query succeeded."
        except (httpx.HTTPError, ValueError, ConnectorError) as exc:
            last_exc = exc
            if attempt < 2:
                time.sleep(0.8 * (2**attempt))

    raise ConnectorError(f"OSM Overpass ingestion failed after retries: {last_exc}")


def _get_osm_offline_sample_bytes() -> bytes:
    """Bounded realistic Overpass JSON structure for offline/rate-limited verification."""
    sample = {
        "version": 0.6,
        "generator": "Overpass API bounded snapshot (offline fallback)",
        "elements": [
            {
                "type": "node",
                "id": 99001001,
                "lat": 12.9795,
                "lon": 77.6010,
                "tags": {"name": "OSM Civic Substation (Real Map Fact)", "power": "substation"},
            },
            {
                "type": "node",
                "id": 99001002,
                "lat": 12.9825,
                "lon": 77.6215,
                "tags": {"name": "OSM Metro District Hospital", "amenity": "hospital"},
            },
            {
                "type": "node",
                "id": 99001003,
                "lat": 12.9685,
                "lon": 77.6145,
                "tags": {"name": "OSM Central Water Works", "man_made": "water_works"},
            },
        ],
    }
    return json.dumps(sample, indent=2).encode("utf-8")


def fetch_open_data_snapshot() -> tuple[bytes, list[dict[str, Any]], str]:
    """Permitted civic open-data snapshot including 1 intentional malformed row to prove quarantine."""
    payload = {
        "dataset": "Civic Public Infrastructure Open Snapshot (Prototype)",
        "licence": "CC-BY-4.0 / Open Government Data Prototype",
        "records": [
            {
                "source_id": "OGD-HLTH-104",
                "source_name": "Civic Health Facility Open Registry",
                "name": "Maternity & Emergency Wing North",
                "category": "healthcare",
                "latitude": 12.9885,
                "longitude": 77.6085,
                "criticality": 86,
                "backup_availability": "partial",
                "backup_duration_hours": 10,
                "service_reach": 64000,
                "data_classification": "real_source_fact",
                "licence": "CC-BY-4.0 (Facility Metadata Only)",
            },
            {
                "source_id": "OGD-WAT-209",
                "source_name": "Municipal Water Open Portal",
                "name": "North Booster Pumping Station",
                "category": "water",
                "latitude": 12.9830,
                "longitude": 77.5890,
                "criticality": 74,
                "backup_availability": "none",
                "service_reach": 52000,
                "data_classification": "real_source_fact",
                "licence": "CC-BY-4.0",
            },
            {
                "source_id": "OGD-BAD-999",
                "source_name": "Municipal Water Open Portal",
                "name": "Corrupt Coordinate Facility",
                "category": "water",
                "latitude": 142.7,
                "longitude": 77.60,
                "data_classification": "real_source_fact",
            },
        ],
    }
    raw_bytes = json.dumps(payload, indent=2).encode("utf-8")
    return raw_bytes, payload["records"], "Curated civic open-data snapshot (includes 1 invalid test record)."


def parse_uploaded_file(
    filename: str, content_bytes: bytes
) -> tuple[str, list[dict[str, Any]], list[dict[str, Any]]]:
    """Parse CSV, JSON, or GeoJSON uploaded by an authorized administrator."""
    lower = filename.lower()
    text = content_bytes.decode("utf-8-sig")

    if lower.endswith(".csv"):
        reader = csv.DictReader(io.StringIO(text))
        rows = [dict(row) for row in reader]
        return "csv", rows, []

    if lower.endswith(".geojson") or lower.endswith(".json"):
        data = json.loads(text)
        # GeoJSON FeatureCollection
        if isinstance(data, dict) and data.get("type") == "FeatureCollection":
            crs = data.get("crs")
            if crs:
                crs_name = str(crs.get("properties", {}).get("name", ""))
                if crs_name and "4326" not in crs_name and "CRS84" not in crs_name:
                    raise ValueError(
                        f"Unsupported GeoJSON CRS '{crs_name}'; WGS84 (EPSG:4326) required."
                    )
            records: list[dict[str, Any]] = []
            for idx, feat in enumerate(data.get("features", [])):
                props = dict(feat.get("properties") or {})
                geom = feat.get("geometry") or {}
                coords = geom.get("coordinates") or []
                if geom.get("type") == "Point" and len(coords) >= 2:
                    props.setdefault("longitude", coords[0])
                    props.setdefault("latitude", coords[1])
                props.setdefault("source_id", feat.get("id") or f"geojson-{idx + 1}")
                props.setdefault("source_name", f"Manual GeoJSON Import ({filename})")
                records.append(props)
            return "geojson", records, []

        # Standard JSON list or {nodes: [...], edges: [...]}
        if isinstance(data, list):
            return "json", data, []
        if isinstance(data, dict):
            nodes = data.get("nodes") or data.get("records") or []
            edges = data.get("edges") or []
            if not isinstance(nodes, list):
                raise ValueError("JSON 'nodes'/'records' field must be an array.")
            return "json", nodes, edges if isinstance(edges, list) else []

    raise ValueError(
        "Unsupported file format. Upload .csv, .json, or .geojson."
    )
