"""Record validation, coordinate checking, quarantine generation, and proximity review suggestions."""

from __future__ import annotations

import math
import uuid
from datetime import datetime, timezone
from typing import Any, Optional

from nexus.models import (
    BackupAvailability,
    CandidateEdgeSuggestion,
    DataClassification,
    DependencyEdge,
    InfrastructureCategory,
    InfrastructureNode,
    NodeStatus,
    QuarantinedRecord,
    RelationshipStatus,
)

CATEGORY_ALIASES: dict[str, InfrastructureCategory] = {
    "electricity": InfrastructureCategory.electricity,
    "power": InfrastructureCategory.electricity,
    "substation": InfrastructureCategory.electricity,
    "grid": InfrastructureCategory.electricity,
    "healthcare": InfrastructureCategory.healthcare,
    "health": InfrastructureCategory.healthcare,
    "hospital": InfrastructureCategory.healthcare,
    "clinic": InfrastructureCategory.healthcare,
    "telecom": InfrastructureCategory.telecom,
    "telecommunications": InfrastructureCategory.telecom,
    "communication": InfrastructureCategory.telecom,
    "tower": InfrastructureCategory.telecom,
    "water": InfrastructureCategory.water,
    "water_supply": InfrastructureCategory.water,
    "wastewater": InfrastructureCategory.water,
    "transport": InfrastructureCategory.transport,
    "transportation": InfrastructureCategory.transport,
    "transit": InfrastructureCategory.transport,
    "rail": InfrastructureCategory.transport,
}


def _to_float(val: Any) -> Optional[float]:
    if val is None or val == "":
        return None
    try:
        num = float(val)
        if math.isnan(num) or math.isinf(num):
            return None
        return num
    except (TypeError, ValueError):
        return None


def _to_int(val: Any) -> Optional[int]:
    if val is None or val == "":
        return None
    try:
        return int(float(val))
    except (TypeError, ValueError):
        return None


def validate_and_normalize_node(
    raw: dict[str, Any],
    connector_id: str,
    run_id: str,
    default_source_name: str,
    default_classification: DataClassification,
    default_licence: Optional[str] = None,
) -> tuple[Optional[InfrastructureNode], Optional[QuarantinedRecord]]:
    """Validate a raw dict into an InfrastructureNode or return a QuarantinedRecord."""
    reasons: list[str] = []
    now = datetime.now(timezone.utc).isoformat()

    raw_name = str(raw.get("name") or "").strip()
    if not raw_name:
        reasons.append("Missing required field: name")

    raw_cat = str(raw.get("category") or "").strip().lower()
    category = CATEGORY_ALIASES.get(raw_cat)
    if category is None:
        reasons.append(
            f"Invalid or unsupported category '{raw.get('category')}'; "
            f"expected one of {[c.value for c in InfrastructureCategory]}"
        )

    source_id = str(
        raw.get("source_id") or raw.get("id") or raw.get("osm_id") or ""
    ).strip()
    if not source_id:
        reasons.append("Missing required source identifier (source_id / id / osm_id)")

    lat_raw = raw.get("latitude", raw.get("lat"))
    lon_raw = raw.get("longitude", raw.get("lon", raw.get("lng")))
    lat = _to_float(lat_raw)
    lon = _to_float(lon_raw)

    if lat_raw not in (None, "") and lat is None:
        reasons.append(f"Non-numeric latitude '{lat_raw}'")
    if lon_raw not in (None, "") and lon is None:
        reasons.append(f"Non-numeric longitude '{lon_raw}'")

    if lat is not None and (lat < -90.0 or lat > 90.0):
        reasons.append(f"Latitude out of WGS84 range [-90, 90]: {lat}")
    if lon is not None and (lon < -180.0 or lon > 180.0):
        reasons.append(f"Longitude out of WGS84 range [-180, 180]: {lon}")
    if lat == 0.0 and lon == 0.0:
        reasons.append("Suspicious (0.0, 0.0) null-island coordinate rejected")

    # Optional criticality — keep None if omitted, reject out-of-range if supplied
    crit_raw = raw.get("criticality")
    crit = _to_float(crit_raw)
    if crit_raw not in (None, "") and (crit is None or crit < 0.0 or crit > 100.0):
        reasons.append(f"Invalid criticality '{crit_raw}'; must be within 0–100")

    # Optional classification override if explicitly provided & valid
    cls = default_classification
    if raw.get("data_classification"):
        try:
            cls = DataClassification(str(raw["data_classification"]).strip().lower())
        except ValueError:
            reasons.append(f"Invalid data_classification '{raw.get('data_classification')}'")

    # Optional backup
    backup = BackupAvailability.unknown
    if raw.get("backup_availability"):
        bval = str(raw["backup_availability"]).strip().lower()
        try:
            backup = BackupAvailability(bval)
        except ValueError:
            reasons.append(f"Invalid backup_availability '{raw.get('backup_availability')}'")

    if reasons:
        return None, QuarantinedRecord(
            quarantine_id=f"quar-{uuid.uuid4().hex[:12]}",
            run_id=run_id,
            connector_id=connector_id,
            raw_identifier=source_id or raw_name or None,
            rejection_reasons=reasons,
            raw_payload=raw,
            quarantined_at=now,
        )

    assert category is not None
    source_name = str(raw.get("source_name") or default_source_name).strip()
    safe_source_slug = "".join(ch if ch.isalnum() else "-" for ch in source_id.lower()).strip("-")
    node_id = str(raw.get("node_id") or f"ing-{category.value[:4]}-{safe_source_slug[:28]}")

    confidence = _to_float(raw.get("confidence"))
    if confidence is None or confidence < 0.0 or confidence > 1.0:
        confidence = 0.78 if cls == DataClassification.real_source_fact else 0.65

    node = InfrastructureNode(
        node_id=node_id,
        name=raw_name,
        category=category,
        latitude=lat,
        longitude=lon,
        x=_to_float(raw.get("x")),
        y=_to_float(raw.get("y")),
        source_id=source_id,
        source_name=source_name,
        collected_at=str(raw.get("collected_at") or now),
        source_updated_at=raw.get("source_updated_at"),
        data_classification=cls,
        confidence=confidence,
        criticality=crit,
        baseline_status=NodeStatus.operational,
        backup_availability=backup,
        backup_duration_hours=_to_float(raw.get("backup_duration_hours")),
        capacity=str(raw["capacity"]) if raw.get("capacity") else None,
        service_reach=_to_int(raw.get("service_reach")),
        recovery_time_assumption=raw.get("recovery_time_assumption"),
        licence=str(raw.get("licence") or default_licence or "Unspecified — verify terms"),
        notes=str(raw["notes"]) if raw.get("notes") else None,
    )
    return node, None


def validate_edge(raw: dict[str, Any]) -> Optional[DependencyEdge]:
    """Validate an optional dependency edge record; operational links stay modeled unless verified."""
    src = str(raw.get("source_node_id") or "").strip()
    tgt = str(raw.get("target_node_id") or "").strip()
    if not src or not tgt or src == tgt:
        return None
    status_str = str(raw.get("relationship_status") or "modeled").strip().lower()
    try:
        status = RelationshipStatus(status_str)
    except ValueError:
        status = RelationshipStatus.modeled

    weight = _to_float(raw.get("weight")) or 0.75
    weight = max(0.1, min(1.0, weight))
    confidence = _to_float(raw.get("confidence")) or 0.65
    confidence = max(0.0, min(1.0, confidence))

    return DependencyEdge(
        edge_id=str(raw.get("edge_id") or f"edge-{uuid.uuid4().hex[:10]}"),
        source_node_id=src,
        target_node_id=tgt,
        dependency_type=str(raw.get("dependency_type") or "modeled_dependency"),
        relationship_status=status,
        evidence_source=str(raw.get("evidence_source") or "Uploaded Edge Record"),
        confidence=confidence,
        weight=weight,
        rule_description=raw.get("rule_description"),
    )


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return r * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def suggest_proximity_candidates(
    nodes: list[InfrastructureNode],
    existing_edges: list[DependencyEdge],
    max_distance_km: float = 2.0,
) -> list[CandidateEdgeSuggestion]:
    """Generate candidate dependency links from proximity for human review ONLY (Section 8.4)."""
    existing_pairs = {(e.source_node_id, e.target_node_id) for e in existing_edges}
    providers = [
        n
        for n in nodes
        if n.category in (InfrastructureCategory.electricity, InfrastructureCategory.water, InfrastructureCategory.telecom)
        and n.latitude is not None
        and n.longitude is not None
    ]
    suggestions: list[CandidateEdgeSuggestion] = []

    for prov in providers:
        for tgt in nodes:
            if prov.node_id == tgt.node_id:
                continue
            if tgt.latitude is None or tgt.longitude is None:
                continue
            if (prov.node_id, tgt.node_id) in existing_pairs:
                continue
            if prov.category == tgt.category:
                continue
            dist = haversine_km(
                prov.latitude or 0.0,
                prov.longitude or 0.0,
                tgt.latitude,
                tgt.longitude,
            )
            if dist <= max_distance_km:
                dep_type = {
                    InfrastructureCategory.electricity: "candidate_power_supply",
                    InfrastructureCategory.water: "candidate_water_supply",
                    InfrastructureCategory.telecom: "candidate_telecom_link",
                }.get(prov.category, "candidate_dependency")
                suggestions.append(
                    CandidateEdgeSuggestion(
                        source_node_id=prov.node_id,
                        source_name=prov.name,
                        target_node_id=tgt.node_id,
                        target_name=tgt.name,
                        distance_km=round(dist, 2),
                        suggested_dependency_type=dep_type,
                    )
                )
    suggestions.sort(key=lambda s: s.distance_km)
    return suggestions[:15]
