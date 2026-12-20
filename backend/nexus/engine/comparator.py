"""Scenario A vs Scenario B comparison engine."""

from __future__ import annotations

from nexus.engine.graph_engine import run_simulation
from nexus.models import (
    CompareRequest,
    CompareResponse,
    DependencyEdge,
    InfrastructureNode,
    NodeDelta,
    RankChange,
    RiskBand,
    SAFETY_DISCLAIMER,
)

BAND_SEVERITY_ORDER: dict[RiskBand, int] = {
    RiskBand.unaffected: 0,
    RiskBand.low: 1,
    RiskBand.moderate: 2,
    RiskBand.high: 3,
    RiskBand.critical: 4,
    RiskBand.failed: 5,
}


def compare_scenarios(
    nodes: list[InfrastructureNode],
    edges: list[DependencyEdge],
    request: CompareRequest,
) -> CompareResponse:
    """Run two scenarios independently and compute exact node & ranking deltas."""
    res_a = run_simulation(nodes, edges, request.scenario_a)
    res_b = run_simulation(nodes, edges, request.scenario_b)

    map_a = {r.node_id: r for r in res_a.impacted_nodes}
    map_b = {r.node_id: r for r in res_b.impacted_nodes}

    newly_affected: list[NodeDelta] = []
    escalated_nodes: list[NodeDelta] = []
    all_changes: list[NodeDelta] = []

    for node in nodes:
        a = map_a[node.node_id]
        b = map_b[node.node_id]
        delta = round(b.risk_score - a.risk_score, 1)
        sev_a = BAND_SEVERITY_ORDER[a.risk_band]
        sev_b = BAND_SEVERITY_ORDER[b.risk_band]

        if a.risk_band == RiskBand.unaffected and b.risk_band != RiskBand.unaffected:
            change_type = "newly_failed" if b.is_directly_failed else "newly_affected"
        elif not a.is_directly_failed and b.is_directly_failed:
            change_type = "newly_failed"
        elif sev_b > sev_a or delta >= 2.0:
            change_type = "escalated"
        elif sev_b < sev_a or delta <= -2.0:
            change_type = "reduced"
        else:
            change_type = "unchanged"

        item = NodeDelta(
            node_id=node.node_id,
            name=node.name,
            category=node.category,
            scenario_a_band=a.risk_band,
            scenario_b_band=b.risk_band,
            scenario_a_score=a.risk_score,
            scenario_b_score=b.risk_score,
            score_delta=delta,
            change_type=change_type,
        )
        if change_type != "unchanged":
            all_changes.append(item)
        if change_type in ("newly_affected", "newly_failed"):
            newly_affected.append(item)
        elif change_type == "escalated":
            escalated_nodes.append(item)

    all_changes.sort(key=lambda d: abs(d.score_delta), reverse=True)

    rank_a = {r.node_id: r for r in res_a.recovery_priorities}
    rank_b = {r.node_id: r for r in res_b.recovery_priorities}
    all_ranked_ids = list(
        dict.fromkeys(
            [r.node_id for r in res_b.recovery_priorities]
            + [r.node_id for r in res_a.recovery_priorities]
        )
    )
    node_lookup = {n.node_id: n for n in nodes}
    rank_changes: list[RankChange] = []
    for nid in all_ranked_ids:
        ra = rank_a.get(nid)
        rb = rank_b.get(nid)
        r_a = ra.rank if ra else None
        r_b = rb.rank if rb else None
        r_delta = (r_a - r_b) if (r_a is not None and r_b is not None) else None
        n = node_lookup[nid]
        rank_changes.append(
            RankChange(
                node_id=nid,
                name=n.name,
                category=n.category,
                rank_a=r_a,
                rank_b=r_b,
                rank_delta=r_delta,
                score_a=ra.priority_score if ra else None,
                score_b=rb.priority_score if rb else None,
            )
        )

    summary_delta = {
        "failed_delta": res_b.summary.failed_count - res_a.summary.failed_count,
        "affected_delta": res_b.summary.affected_count - res_a.summary.affected_count,
        "critical_delta": res_b.summary.critical_risk_count
        - res_a.summary.critical_risk_count,
        "high_delta": res_b.summary.high_risk_count - res_a.summary.high_risk_count,
    }

    narrative = (
        f"Compared '{res_a.scenario_name}' ({res_a.summary.failed_count} failed, "
        f"{res_a.summary.affected_count} downstream affected) against "
        f"'{res_b.scenario_name}' ({res_b.summary.failed_count} failed, "
        f"{res_b.summary.affected_count} downstream affected). "
        f"Scenario B introduces {len(newly_affected)} newly impacted/failed node(s) and "
        f"escalates risk on {len(escalated_nodes)} existing node(s)."
    )

    return CompareResponse(
        scenario_a=res_a,
        scenario_b=res_b,
        newly_affected=newly_affected,
        escalated_nodes=escalated_nodes,
        all_changes=all_changes,
        recovery_rank_changes=rank_changes,
        summary_delta=summary_delta,
        narrative_summary=narrative,
        safety_disclaimer=SAFETY_DISCLAIMER,
    )
