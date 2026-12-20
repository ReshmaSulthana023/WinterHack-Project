"""Tests for graph traversal, risk scoring, recovery prioritization, and scenario comparison."""

from __future__ import annotations

from nexus.data.baseline_network import get_baseline_edges, get_baseline_nodes
from nexus.engine.comparator import compare_scenarios
from nexus.engine.graph_engine import run_simulation
from nexus.models import CompareRequest, RiskBand, SimulateRequest, SimulationAssumptions
from nexus.models import WinterHazardInputs
from nexus.engine.winter_engine import get_scenario_presets


def test_baseline_network_meets_mvp_scope() -> None:
    nodes = get_baseline_nodes()
    edges = get_baseline_edges()
    assert 12 <= len(nodes) <= 25
    categories = {n.category.value for n in nodes}
    assert categories == {"electricity", "healthcare", "telecom", "water", "transport"}
    assert len(edges) >= 20
    # Section 5.1: operational baseline links labeled modeled or synthetic
    assert all(e.relationship_status.value in ("modeled", "synthetic") for e in edges)


def test_scenario_a_substation_a_cascade() -> None:
    nodes = get_baseline_nodes()
    edges = get_baseline_edges()
    res = run_simulation(
        nodes,
        edges,
        SimulateRequest(failed_node_ids=["elec-substation-a"]),
    )
    by_id = {r.node_id: r for r in res.impacted_nodes}

    assert by_id["elec-substation-a"].risk_band == RiskBand.failed
    assert by_id["elec-substation-a"].is_directly_failed is True

    # Mobile Tower B has no backup -> should score higher risk than City General Hospital (partial backup + microgrid)
    tower_b = by_id["tel-mobile-tower-b"]
    hospital = by_id["hlth-city-general"]
    assert tower_b.risk_score > hospital.risk_score
    assert len(tower_b.dependency_paths) >= 1
    assert any("Substation A" in " ".join(p.path_node_names) for p in tower_b.dependency_paths)

    # Recovery ranking should rank Substation A #1 since it anchors downstream services
    assert res.recovery_priorities[0].node_id == "elec-substation-a"
    assert res.summary.affected_count >= 5


def test_scenario_b_comparison_shows_recalculated_deltas() -> None:
    nodes = get_baseline_nodes()
    edges = get_baseline_edges()
    cmp_res = compare_scenarios(
        nodes,
        edges,
        CompareRequest(
            scenario_a=SimulateRequest(
                failed_node_ids=["elec-substation-a"],
                scenario_name="Scenario A: Substation A Only",
            ),
            scenario_b=SimulateRequest(
                failed_node_ids=["elec-substation-a", "tel-mobile-tower-b"],
                scenario_name="Scenario B: Substation A + Mobile Tower B",
            ),
        ),
    )

    assert cmp_res.summary_delta["failed_delta"] == 1
    # Wastewater lift station & Dispatch relay & Community clinic should escalate or be newly affected
    changed_ids = {d.node_id for d in cmp_res.all_changes}
    assert "tel-mobile-tower-b" in changed_ids
    assert "wat-wastewater-lift" in changed_ids or "tel-dispatch-relay" in changed_ids
    assert cmp_res.scenario_b.computed_at_ms < 2000.0


def test_custom_weights_and_outage_duration_affect_scores() -> None:
    nodes = get_baseline_nodes()
    edges = get_baseline_edges()
    short_outage = run_simulation(
        nodes,
        edges,
        SimulateRequest(
            failed_node_ids=["elec-substation-a"],
            assumptions=SimulationAssumptions(outage_duration_hours=4.0),
        ),
    )
    long_outage = run_simulation(
        nodes,
        edges,
        SimulateRequest(
            failed_node_ids=["elec-substation-a"],
            assumptions=SimulationAssumptions(outage_duration_hours=36.0),
        ),
    )
    s_hosp = next(r for r in short_outage.impacted_nodes if r.node_id == "hlth-city-general")
    l_hosp = next(r for r in long_outage.impacted_nodes if r.node_id == "hlth-city-general")
    assert l_hosp.risk_score > s_hosp.risk_score


def test_winter_presets_are_deterministic_and_change_road_accessibility() -> None:
    nodes = get_baseline_nodes()
    edges = get_baseline_edges()
    presets = get_scenario_presets()
    assert {p["preset_id"] for p in presets} == {
        "snowstorm-cascade",
        "icestorm-grid-crisis",
        "extreme-cold-emergency",
    }

    snow = SimulateRequest(
        failed_node_ids=[],
        hazard=WinterHazardInputs(
            snowfall_intensity=82,
            temperature_c=-4,
            wind_speed_kmh=38,
            ice_accumulation=55,
            duration_hours=12,
            preset_id="snowstorm-cascade",
        ),
        scenario_name="Snowstorm Cascade",
    )
    cold = SimulateRequest(
        failed_node_ids=[],
        hazard=WinterHazardInputs(
            snowfall_intensity=18,
            temperature_c=-18,
            wind_speed_kmh=28,
            ice_accumulation=20,
            duration_hours=24,
            preset_id="extreme-cold-emergency",
        ),
        scenario_name="Extreme Cold Emergency",
    )

    snow_result = run_simulation(nodes, edges, snow)
    cold_result = run_simulation(nodes, edges, cold)
    assert snow_result.road_accessibility
    assert all(road.passability >= 0 for road in snow_result.road_accessibility)
    assert cold_result.hazard_inputs.temperature_c == -18
    assert snow_result.hazard_rule_version == "winter-rules-v1"

    repeat = run_simulation(nodes, edges, snow)
    assert repeat.hazard_inputs == snow_result.hazard_inputs
    assert [
        (item.node_id, item.winter_exposure.exposure_score)
        for item in repeat.impacted_nodes
    ] == [
        (item.node_id, item.winter_exposure.exposure_score)
        for item in snow_result.impacted_nodes
    ]


def test_winter_cascade_traces_dependency_paths_and_mitigations() -> None:
    nodes = get_baseline_nodes()
    edges = get_baseline_edges()

    # Extreme blizzard fails transport/telecom nodes via winter hazard thresholds
    base = run_simulation(
        nodes,
        edges,
        SimulateRequest(
            failed_node_ids=["elec-substation-a"],
            hazard=WinterHazardInputs(
                snowfall_intensity=95,
                temperature_c=-12,
                wind_speed_kmh=70,
                ice_accumulation=85,
                duration_hours=12,
            ),
        ),
    )
    by_id = {n.node_id: n for n in base.impacted_nodes}
    assert by_id["tel-mobile-tower-b"].service_state.value in ("degraded", "failed", "exposed")
    assert "remains unaffected" not in by_id["hlth-city-general"].explanation

    # Apply mitigations under Snowstorm Cascade: restore Substation A + backup on Mobile Tower B + clear Hill Bridge Road
    from nexus.models import MitigationAction

    snow_hazard = WinterHazardInputs(
        snowfall_intensity=82,
        temperature_c=-4,
        wind_speed_kmh=38,
        ice_accumulation=55,
        duration_hours=12,
        preset_id="snowstorm-cascade",
    )
    mitigated = run_simulation(
        nodes,
        edges,
        SimulateRequest(
            failed_node_ids=["elec-substation-a"],
            hazard=snow_hazard,
            mitigations=[
                MitigationAction(action_type="harden_node", target_id="elec-substation-a"),
                MitigationAction(action_type="add_backup", target_id="tel-mobile-tower-b", extra_backup_hours=24.0),
                MitigationAction(action_type="clear_road", target_id="road-hill-bridge"),
            ],
        ),
    )
    assert mitigated.mitigation_summary is not None
    assert mitigated.mitigation_summary.mitigated_avg_risk < mitigated.mitigation_summary.baseline_avg_risk
    assert mitigated.mitigation_summary.residents_protected > 0
    assert any("Hill Bridge Road" in r for r in mitigated.mitigation_summary.improved_roads)
