"""Workspace coordinate normalization, auto-modeled grid topology, and population zones."""

from __future__ import annotations

import math
from datetime import datetime, timezone
from typing import Optional

from nexus.models import (
    DataClassification,
    DependencyEdge,
    InfrastructureCategory,
    InfrastructureNode,
    PopulationArea,
    RelationshipStatus,
)


def _haversine_km(
    lat1: float, lon1: float, lat2: float, lon2: float
) -> float:
    r = 6371.0
    p1 = math.radians(lat1)
    p2 = math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2.0 * r * math.atan2(math.sqrt(a), math.sqrt(1.0 - a))


def _node_distance(a: InfrastructureNode, b: InfrastructureNode) -> float:
    if (
        a.latitude is not None
        and a.longitude is not None
        and b.latitude is not None
        and b.longitude is not None
    ):
        return _haversine_km(a.latitude, a.longitude, b.latitude, b.longitude)
    if a.x is not None and a.y is not None and b.x is not None and b.y is not None:
        return math.hypot(a.x - b.x, a.y - b.y) / 100.0
    return 5.0


def normalize_canvas_coordinates(
    nodes: list[InfrastructureNode],
) -> list[InfrastructureNode]:
    """Project nodes onto normalized 110..890 x 90..560 canvas coords and prevent stacking."""
    geo_nodes = [
        n for n in nodes if n.latitude is not None and n.longitude is not None
    ]
    lats = [float(n.latitude) for n in geo_nodes]
    lons = [float(n.longitude) for n in geo_nodes]

    if lats and lons:
        min_lat = min(lats)
        max_lat = max(lats)
        min_lon = min(lons)
        max_lon = max(lons)
        lat_span = max(0.008, max_lat - min_lat)
        lon_span = max(0.010, max_lon - min_lon)
        lat_pad = lat_span * 0.12
        lon_pad = lon_span * 0.12
        min_lat -= lat_pad
        max_lat += lat_pad
        min_lon -= lon_pad
        max_lon += lon_pad
    else:
        min_lat, max_lat = 12.945, 13.005
        min_lon, max_lon = 77.575, 77.660

    n_count = max(1, len(nodes))
    # Adapt anti-overlap spacing so small grids spread nicely while large 10k+ maps keep clear separation
    min_sep = 68.0 if n_count <= 120 else max(5.5, min(32.0, 560.0 / math.sqrt(n_count)))
    cell_size = max(5.5, min_sep)
    grid_buckets: dict[tuple[int, int], list[tuple[float, float]]] = {}
    updated: list[InfrastructureNode] = []

    def has_clash(px_val: float, py_val: float) -> bool:
        gx = int(math.floor(px_val / cell_size))
        gy = int(math.floor(py_val / cell_size))
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                for ox, oy in grid_buckets.get((gx + dx, gy + dy), ()):
                    if math.hypot(px_val - ox, py_val - oy) < min_sep:
                        return True
        return False

    for idx, node in enumerate(nodes):
        if node.x is not None and node.y is not None:
            px, py = float(node.x), float(node.y)
        elif node.latitude is not None and node.longitude is not None:
            px = 120.0 + ((float(node.longitude) - min_lon) / max(0.001, max_lon - min_lon)) * 760.0
            py = 545.0 - ((float(node.latitude) - min_lat) / max(0.001, max_lat - min_lat)) * 450.0
        else:
            cols = max(5, int(math.ceil(math.sqrt(n_count))))
            col = idx % cols
            row = idx // cols
            px = 120.0 + (col / max(1, cols - 1)) * 760.0
            py = 110.0 + (row / max(1, cols - 1)) * 435.0

        max_attempts = 8 if n_count <= 400 else 5
        nudge_x = max(min_sep * 1.15, 7.5)
        nudge_y = max(min_sep * 0.96, 6.5)
        for attempt in range(max_attempts):
            if not has_clash(px, py):
                break
            angle = (attempt * 45.0 + idx * 37.0) * math.pi / 180.0
            px = max(95.0, min(905.0, px + math.cos(angle) * nudge_x))
            py = max(85.0, min(565.0, py + math.sin(angle) * nudge_y))

        gx = int(math.floor(px / cell_size))
        gy = int(math.floor(py / cell_size))
        grid_buckets.setdefault((gx, gy), []).append((px, py))
        updated.append(
            node.model_copy(update={"x": round(px, 2), "y": round(py, 2)})
        )

    return updated


def _is_upstream_power(node: InfrastructureNode) -> bool:
    name_l = node.name.lower()
    return any(
        kw in name_l
        for kw in ("feeder", "220kv", "132kv", "transmission", "plant", "grid", "generation")
    )


class _SpatialNearestIndex:
    """Uniform 2D grid index for O(1) amortized nearest-candidate queries."""

    def __init__(self, candidates: list[InfrastructureNode]) -> None:
        self.candidates = candidates
        self.geo_nodes = [
            c for c in candidates if c.latitude is not None and c.longitude is not None
        ]
        self.use_spatial = len(self.geo_nodes) > 48
        self.cell_deg = 0.02
        self.buckets: dict[tuple[int, int], list[InfrastructureNode]] = {}

        if self.use_spatial:
            lats = [float(c.latitude) for c in self.geo_nodes]
            lons = [float(c.longitude) for c in self.geo_nodes]
            span = max(0.02, max(max(lats) - min(lats), max(lons) - min(lons)))
            grid_dim = max(6.0, min(36.0, math.sqrt(len(self.geo_nodes)) * 0.75))
            self.cell_deg = max(0.005, span / grid_dim)
            for c in self.geo_nodes:
                bx = int(math.floor(float(c.latitude) / self.cell_deg))
                by = int(math.floor(float(c.longitude) / self.cell_deg))
                self.buckets.setdefault((bx, by), []).append(c)

    def nearest(self, target: InfrastructureNode) -> Optional[InfrastructureNode]:
        if not self.candidates:
            return None
        if (
            not self.use_spatial
            or target.latitude is None
            or target.longitude is None
        ):
            filtered = [c for c in self.candidates if c.node_id != target.node_id]
            if not filtered:
                return None
            return min(filtered, key=lambda c: _node_distance(target, c))

        tlat = float(target.latitude)
        tlon = float(target.longitude)
        bx = int(math.floor(tlat / self.cell_deg))
        by = int(math.floor(tlon / self.cell_deg))

        found: list[InfrastructureNode] = []
        max_ring = 8
        for ring in range(0, max_ring + 1):
            for dx in range(-ring, ring + 1):
                for dy in range(-ring, ring + 1):
                    if ring > 0 and abs(dx) != ring and abs(dy) != ring:
                        continue
                    for cand in self.buckets.get((bx + dx, by + dy), ()):
                        if cand.node_id != target.node_id:
                            found.append(cand)
            if found and ring >= 1:
                break

        pool = found if found else [c for c in self.candidates if c.node_id != target.node_id]
        if not pool:
            return None
        return min(pool, key=lambda c: _node_distance(target, c))


def auto_connect_infrastructure(
    nodes: list[InfrastructureNode],
    existing_edges: list[DependencyEdge],
) -> tuple[list[DependencyEdge], int]:
    """Generate transparent modeled power & cross-sector links when edges are absent."""
    now = datetime.now(timezone.utc).isoformat()
    edges = list(existing_edges)
    seen_pairs = {(e.source_node_id, e.target_node_id) for e in edges}
    created = 0

    def add_edge(
        src: InfrastructureNode,
        tgt: InfrastructureNode,
        dep_type: str,
        weight: float,
        desc: str,
    ) -> None:
        nonlocal created
        if src.node_id == tgt.node_id:
            return
        if (src.node_id, tgt.node_id) in seen_pairs:
            return
        seen_pairs.add((src.node_id, tgt.node_id))
        created += 1
        edges.append(
            DependencyEdge(
                edge_id=f"auto-edge-{len(edges) + 1:06d}",
                source_node_id=src.node_id,
                target_node_id=tgt.node_id,
                dependency_type=dep_type,
                relationship_status=RelationshipStatus.modeled,
                evidence_source="Auto-modeled grid & cross-sector topology rule v1",
                confidence=0.68,
                weight=weight,
                rule_description=desc,
                created_at=now,
            )
        )

    elec_nodes = [
        n for n in nodes if n.category == InfrastructureCategory.electricity
    ]
    water_nodes = [n for n in nodes if n.category == InfrastructureCategory.water]
    telecom_nodes = [n for n in nodes if n.category == InfrastructureCategory.telecom]
    health_nodes = [
        n for n in nodes if n.category == InfrastructureCategory.healthcare
    ]
    transport_nodes = [
        n for n in nodes if n.category == InfrastructureCategory.transport
    ]

    # 1. Within electricity: upstream feeders/highest-criticality supply downstream substations
    if len(elec_nodes) >= 2:
        ranked_elec = sorted(
            elec_nodes,
            key=lambda n: (
                1 if _is_upstream_power(n) else 0,
                float(n.criticality or 50.0),
            ),
            reverse=True,
        )
        feeders = [n for n in ranked_elec if _is_upstream_power(n)]
        if not feeders:
            feeders = [ranked_elec[0]]
        feeder_ids = {f.node_id for f in feeders}
        downstream_elec = [n for n in ranked_elec if n.node_id not in feeder_ids]
        feeder_index = _SpatialNearestIndex(feeders)
        for sub in downstream_elec:
            nearest_feeder = feeder_index.nearest(sub) or feeders[0]
            add_edge(
                nearest_feeder,
                sub,
                "bulk_power_feed",
                0.92,
                f"Auto-modeled upstream power feed from {nearest_feeder.name} to {sub.name}.",
            )

    # 2. Power -> All non-electricity sectors (nearest substation/feeder)
    power_targets = [
        n
        for n in elec_nodes
        if not _is_upstream_power(n) or len(elec_nodes) == 1
    ] or elec_nodes

    if power_targets:
        elec_id_set = {en.node_id for en in elec_nodes}
        has_power_in_set = {
            e.target_node_id for e in edges if e.source_node_id in elec_id_set
        }
        power_index = _SpatialNearestIndex(power_targets)
        for asset in [*water_nodes, *telecom_nodes, *health_nodes, *transport_nodes]:
            if asset.node_id in has_power_in_set:
                continue
            provider = power_index.nearest(asset)
            if provider:
                add_edge(
                    provider,
                    asset,
                    "power_supply",
                    0.88 if asset.category != InfrastructureCategory.healthcare else 0.85,
                    f"Auto-modeled power dependency from {provider.name} to {asset.name}.",
                )

    # 3. Water & Telecom -> Healthcare / Water / Transport cross-sector dependencies
    water_index = _SpatialNearestIndex(water_nodes)
    telecom_index = _SpatialNearestIndex(telecom_nodes)

    for hosp in health_nodes:
        if water_nodes:
            w = water_index.nearest(hosp)
            if w:
                add_edge(
                    w,
                    hosp,
                    "potable_water_supply",
                    0.72,
                    f"Auto-modeled clinical water supply from {w.name} to {hosp.name}.",
                )
        if telecom_nodes:
            t = telecom_index.nearest(hosp)
            if t:
                add_edge(
                    t,
                    hosp,
                    "emergency_comms",
                    0.65,
                    f"Auto-modeled EMS telecom link from {t.name} to {hosp.name}.",
                )

    for w in water_nodes:
        if telecom_nodes:
            t = telecom_index.nearest(w)
            if t:
                add_edge(
                    t,
                    w,
                    "scada_telemetry",
                    0.60,
                    f"Auto-modeled SCADA telemetry dependency from {t.name} to {w.name}.",
                )

    for tr in transport_nodes:
        if telecom_nodes:
            t = telecom_index.nearest(tr)
            if t:
                add_edge(
                    t,
                    tr,
                    "dispatch_comms",
                    0.65,
                    f"Auto-modeled transit signal/dispatch link from {t.name} to {tr.name}.",
                )

    return edges, created


def build_dynamic_population_areas(
    nodes: list[InfrastructureNode],
) -> list[PopulationArea]:
    """Build 2-3 representative population exposure zones around major uploaded hubs."""
    if not nodes:
        return []
    ranked = sorted(
        nodes,
        key=lambda n: (n.service_reach or 0, n.criticality or 0),
        reverse=True,
    )
    chosen: list[InfrastructureNode] = []
    for cand in ranked:
        if cand.x is None or cand.y is None:
            continue
        if all(
            math.hypot(float(cand.x) - float(c.x or 0), float(cand.y) - float(c.y or 0)) >= 190.0
            for c in chosen
        ):
            chosen.append(cand)
        if len(chosen) >= 3:
            break

    if not chosen:
        chosen = ranked[: min(2, len(ranked))]

    areas: list[PopulationArea] = []
    for idx, hub in enumerate(chosen, start=1):
        pop = int(hub.service_reach or 85000)
        areas.append(
            PopulationArea(
                area_id=f"pop-zone-{idx}",
                name=f"{hub.name.split('(')[0].strip()} Service Zone",
                center_lat=float(hub.latitude or 12.975),
                center_lon=float(hub.longitude or 77.615),
                x=float(hub.x or 500.0),
                y=float(hub.y or 325.0),
                radius=135.0,
                population_value=pop,
                reference_year=2026,
                geographic_level="Uploaded Service Cluster (Modeled)",
                source_name=hub.source_name,
                data_classification=DataClassification.modeled_assumption,
            )
        )
    return areas
