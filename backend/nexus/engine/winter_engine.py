"""Deterministic winter hazard and synthetic road-accessibility rules."""

from __future__ import annotations

from nexus.models import (
    FacilityAccessibilityResult,
    InfrastructureCategory,
    InfrastructureNode,
    NodeStatus,
    RoadAccessibilityResult,
    RoadSegment,
    WinterExposureResult,
    WinterHazardInputs,
)


WINTER_RULE_VERSION = "winter-rules-v1"


def get_scenario_presets() -> list[dict]:
    return [
        {
            "preset_id": "snowstorm-cascade",
            "name": "Snowstorm Cascade",
            "description": "Heavy snow and cold create road disruption and a substation stress cascade.",
            "hazard": WinterHazardInputs(
                snowfall_intensity=82, temperature_c=-4, wind_speed_kmh=38,
                ice_accumulation=55, duration_hours=12,
                preset_id="snowstorm-cascade",
            ).model_dump(),
        },
        {
            "preset_id": "icestorm-grid-crisis",
            "name": "IceStorm Grid Crisis",
            "description": "Ice and wind stress electricity assets and modeled backup assumptions.",
            "hazard": WinterHazardInputs(
                snowfall_intensity=42, temperature_c=-1, wind_speed_kmh=62,
                ice_accumulation=82, duration_hours=6,
                preset_id="icestorm-grid-crisis",
            ).model_dump(),
        },
        {
            "preset_id": "extreme-cold-emergency",
            "name": "Extreme Cold Emergency",
            "description": "Very low temperature increases simplified cold-demand stress.",
            "hazard": WinterHazardInputs(
                snowfall_intensity=18, temperature_c=-18, wind_speed_kmh=28,
                ice_accumulation=20, duration_hours=24,
                preset_id="extreme-cold-emergency",
            ).model_dump(),
        },
    ]


def get_preset(preset_id: str) -> dict:
    for preset in get_scenario_presets():
        if preset["preset_id"] == preset_id:
            return preset
    raise ValueError(f"Unknown winter preset '{preset_id}'")


def get_synthetic_roads() -> list[RoadSegment]:
    return [
        RoadSegment(
            road_id="road-valley-access",
            name="Valley Access Road",
            baseline_passability=100,
            node_ids=["hlth-city-general", "wat-pump-station"],
            latitude_start=12.972, longitude_start=77.600,
            latitude_end=12.984, longitude_end=77.644,
        ),
        RoadSegment(
            road_id="road-hill-bridge",
            name="Hill Bridge Road",
            baseline_passability=92,
            node_ids=["hlth-community-clinic", "tel-mobile-tower-b", "trn-arterial-bridge"],
            latitude_start=12.978, longitude_start=77.625,
            latitude_end=12.992, longitude_end=77.626,
        ),
        RoadSegment(
            road_id="road-north-ridge",
            name="North Ridge Road",
            baseline_passability=88,
            node_ids=["elec-substation-a", "tel-dispatch-relay", "trn-rail-signal"],
            latitude_start=12.978, longitude_start=77.592,
            latitude_end=12.954, longitude_end=77.638,
        ),
    ]


def calculate_hazard_exposure(
    node: InfrastructureNode, hazard: WinterHazardInputs
) -> WinterExposureResult:
    """Apply category-specific prototype rules; never infer a rule without applicable inputs."""
    snowfall = hazard.snowfall_intensity
    temperature = hazard.temperature_c
    wind = hazard.wind_speed_kmh
    ice = hazard.ice_accumulation
    duration = hazard.duration_hours
    cold_stress = max(0.0, min(100.0, (0.0 - temperature) / 25.0 * 100.0))
    duration_factor = min(100.0, duration / 24.0 * 100.0)

    if node.category == InfrastructureCategory.transport:
        score = 0.35 * snowfall + 0.30 * ice + 0.20 * wind + 0.15 * duration_factor
        rule_ids = ["WR-TRN-01"]
        explanation = "Snow, ice, wind and duration increase the modeled road disruption score."
    elif node.category == InfrastructureCategory.electricity:
        score = 0.30 * ice + 0.25 * wind + 0.25 * cold_stress + 0.20 * duration_factor
        rule_ids = ["WR-ELEC-01"]
        explanation = "Ice, wind, cold-demand stress and duration increase modeled electricity stress."
    elif node.category == InfrastructureCategory.healthcare:
        score = 0.35 * cold_stress + 0.25 * ice + 0.20 * wind + 0.20 * duration_factor
        rule_ids = ["WR-HLTH-01"]
        explanation = "Cold, ice, wind and duration create direct healthcare exposure; utility and road impacts remain separate."
    elif node.category == InfrastructureCategory.telecom:
        score = 0.35 * ice + 0.35 * wind + 0.20 * snowfall + 0.10 * duration_factor
        rule_ids = ["WR-TEL-01"]
        explanation = "Ice, wind, snowfall and duration create direct modeled telecom exposure."
    else:
        score = 0.40 * cold_stress + 0.25 * ice + 0.20 * duration_factor + 0.15 * wind
        rule_ids = ["WR-WTR-01"]
        explanation = "Cold stress, ice, duration and wind create a simplified water-system exposure estimate."

    score = round(max(0.0, min(100.0, score)), 1)
    if score >= 75:
        state = NodeStatus.failed
    elif score >= 55:
        state = NodeStatus.degraded
    elif score >= 25:
        state = NodeStatus.exposed
    else:
        state = NodeStatus.operational

    return WinterExposureResult(
        exposure_score=score,
        state=state,
        rule_ids=rule_ids,
        input_values={
            "snowfall_intensity": snowfall,
            "temperature_c": temperature,
            "wind_speed_kmh": wind,
            "ice_accumulation": ice,
            "duration_hours": duration,
        },
        explanation=explanation,
    )


def _build_dynamic_roads(nodes: list[InfrastructureNode]) -> list[RoadSegment]:
    if not nodes:
        return []
    node_ids = {n.node_id for n in nodes}
    # Use classic Northstar corridors when baseline nodes are present
    if {"hlth-city-general", "elec-substation-a"}.issubset(node_ids):
        return get_synthetic_roads()

    # Otherwise generate up to 3 modeled winter access corridors across the uploaded grid
    ordered = sorted(nodes, key=lambda n: (n.x or 500.0, n.y or 325.0))
    if len(ordered) < 2:
        return []
    roads: list[RoadSegment] = []
    chunk_size = max(2, (len(ordered) + 2) // 3)
    corridor_names = [
        "Primary Substation Access Corridor",
        "Critical Load & Medical Route",
        "Regional Feeder Service Road",
    ]
    for idx in range(0, min(3, (len(ordered) + chunk_size - 1) // chunk_size)):
        subset = ordered[idx * chunk_size : (idx + 1) * chunk_size + 1]
        if len(subset) < 2:
            continue
        # Sample up to 6 representative nodes along the corridor so large datasets stay clean in 3D
        if len(subset) > 6:
            step = max(1, (len(subset) - 1) // 5)
            sampled = subset[::step]
            if sampled[-1].node_id != subset[-1].node_id:
                sampled.append(subset[-1])
            subset = sampled[:6]
        start, end = subset[0], subset[-1]
        roads.append(
            RoadSegment(
                road_id=f"road-custom-{idx + 1}",
                name=corridor_names[idx % len(corridor_names)],
                baseline_passability=96.0 - idx * 4.0,
                node_ids=[n.node_id for n in subset],
                latitude_start=float(start.latitude or 0.0),
                longitude_start=float(start.longitude or 0.0),
                latitude_end=float(end.latitude or 0.0),
                longitude_end=float(end.longitude or 0.0),
            )
        )
    return roads


def calculate_road_accessibility(
    hazard: WinterHazardInputs,
    cleared_road_ids: set[str] | None = None,
    nodes: list[InfrastructureNode] | None = None,
) -> tuple[list[RoadAccessibilityResult], list[FacilityAccessibilityResult]]:
    roads = _build_dynamic_roads(nodes) if nodes is not None else get_synthetic_roads()
    cleared = cleared_road_ids or set()
    road_results: list[RoadAccessibilityResult] = []
    facility_min: dict[str, list[tuple[str, float]]] = {}

    for road in roads:
        raw_penalty = (
            0.38 * hazard.snowfall_intensity
            + 0.32 * hazard.ice_accumulation
            + 0.16 * hazard.wind_speed_kmh
            + 0.14 * min(100.0, hazard.duration_hours / 24.0 * 100.0)
        )
        raw_penalty = round(raw_penalty * 0.72, 1)
        is_cleared = road.road_id in cleared
        penalty = round(raw_penalty * 0.25, 1) if is_cleared else raw_penalty
        passability = round(max(0.0, road.baseline_passability - penalty), 1)
        if passability < 45:
            state = "Severely Reduced"
        elif passability < 75:
            state = "Reduced"
        else:
            state = "Normal"
        rule_ids = ["WR-ROAD-01", "MIT-PLOW-01"] if is_cleared else ["WR-ROAD-01"]
        road_results.append(RoadAccessibilityResult(
            road_id=road.road_id,
            name=road.name,
            passability=passability,
            passability_penalty=penalty,
            state=state,
            connected_facility_ids=road.node_ids,
            rule_ids=rule_ids,
        ))
        for node_id in road.node_ids:
            facility_min.setdefault(node_id, []).append((road.road_id, passability))

    facility_results: list[FacilityAccessibilityResult] = []
    names = {
        n.node_id: n.name for n in (
            # names are recovered by graph engine; placeholders are avoided by caller when possible
        )
    }
    for node_id, road_values in facility_min.items():
        minimum = round(min(value for _, value in road_values), 1)
        if minimum < 45:
            label = "Severely Reduced"
        elif minimum < 75:
            label = "Reduced"
        else:
            label = "Normal"
        facility_results.append(FacilityAccessibilityResult(
            node_id=node_id,
            name=names.get(node_id, node_id),
            label=label,
            road_ids=[road_id for road_id, _ in road_values],
            minimum_passability=minimum,
            explanation="Graph-based modeled facility access estimate; not a live closure or travel ETA.",
        ))
    return road_results, facility_results
