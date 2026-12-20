"""Explainable NetworkX-based cascading failure, risk, and recovery engine."""

from __future__ import annotations

import time
from typing import Optional

import networkx as nx

from nexus.models import (
    BackupAvailability,
    DependencyEdge,
    DependencyPathInfo,
    FactorBreakdown,
    ImpactedNodeResult,
    InfrastructureNode,
    MitigationImpactSummary,
    NodeStatus,
    RecoveryPriorityItem,
    RelationshipStatus,
    RiskBand,
    SAFETY_DISCLAIMER,
    SimulateRequest,
    SimulateResponse,
    SimulationAssumptions,
    SimulationSummary,
)
from nexus.engine.winter_engine import calculate_hazard_exposure, calculate_road_accessibility


def build_graph(
    nodes: list[InfrastructureNode], edges: list[DependencyEdge]
) -> nx.DiGraph:
    """Construct a directed dependency graph (source provides -> target depends)."""
    graph = nx.DiGraph()
    for node in nodes:
        graph.add_node(node.node_id, data=node)
    for edge in edges:
        if edge.source_node_id in graph and edge.target_node_id in graph:
            graph.add_edge(edge.source_node_id, edge.target_node_id, data=edge)
    return graph


def _band_from_score(score: float, is_failed: bool, dep_impact: float) -> RiskBand:
    if is_failed:
        return RiskBand.failed
    if dep_impact <= 0.0:
        return RiskBand.unaffected
    if score >= 75.0:
        return RiskBand.critical
    if score >= 50.0:
        return RiskBand.high
    if score >= 25.0:
        return RiskBand.moderate
    return RiskBand.low


def _compute_lack_of_backup(
    node: InfrastructureNode, outage_duration_hours: float
) -> tuple[float, str, list[str]]:
    """Return (lack_of_backup_0_to_100, mitigation_note, uncertainty_notes)."""
    uncertainty: list[str] = []
    avail = node.backup_availability
    dur = node.backup_duration_hours

    if avail == BackupAvailability.none:
        return (
            100.0,
            "No modeled backup power or alternative supply.",
            uncertainty,
        )

    if avail == BackupAvailability.unknown:
        uncertainty.append(
            "Backup capability is unknown in source data; assumed 75/100 lack-of-backup for safety."
        )
        return (
            75.0,
            "Backup status unknown (treated conservatively as limited).",
            uncertainty,
        )

    if avail == BackupAvailability.partial:
        if dur is None:
            uncertainty.append(
                "Partial backup duration not specified; assumed 6h effective buffer."
            )
            dur = 6.0
        if dur >= outage_duration_hours:
            score = 32.0
            note = f"Partial backup (~{dur:g}h) covers modeled {outage_duration_hours:g}h outage, but single-point vulnerabilities remain."
        else:
            ratio = max(0.0, min(1.0, dur / max(1.0, outage_duration_hours)))
            score = round(35.0 + 60.0 * (1.0 - ratio), 1)
            note = (
                f"Partial backup (~{dur:g}h) mitigates initial impact but depletes before "
                f"the modeled {outage_duration_hours:g}h outage ends."
            )
        return score, note, uncertainty

    # BackupAvailability.full
    if dur is None:
        return (
            18.0,
            "Full modeled backup reduces outage risk (duration unverified).",
            ["Backup endurance hours not recorded; assumed adequate for typical outages."],
        )
    if dur >= outage_duration_hours:
        return (
            12.0,
            f"Full backup (~{dur:g}h) exceeds modeled {outage_duration_hours:g}h outage.",
            uncertainty,
        )
    ratio = max(0.0, min(1.0, dur / max(1.0, outage_duration_hours)))
    score = round(15.0 + 65.0 * (1.0 - ratio), 1)
    return (
        score,
        f"Full backup (~{dur:g}h) buffers early outage hours before exhaustion at {outage_duration_hours:g}h.",
        uncertainty,
    )


def _compute_dependency_impacts(
    graph: nx.DiGraph,
    failed_set: set[str],
    failure_severity: float,
) -> tuple[dict[str, float], dict[str, int]]:
    """Propagate failure severity through directed dependencies with redundancy attenuation."""
    impacts: dict[str, float] = {nid: 0.0 for nid in graph.nodes}
    hops: dict[str, int] = {nid: -1 for nid in graph.nodes}

    for fid in failed_set:
        impacts[fid] = 100.0 * failure_severity
        hops[fid] = 0

    # Iterative relaxation supports DAGs and safely converges on cyclic graphs
    max_iters = max(1, graph.number_of_nodes())
    for _ in range(max_iters):
        changed = False
        for node_id in graph.nodes:
            if node_id in failed_set:
                continue
            in_edges = list(graph.in_edges(node_id, data=True))
            if not in_edges:
                continue

            total_weight = sum(float(edata["data"].weight) for _, _, edata in in_edges)
            if total_weight <= 0:
                continue

            disrupted_weighted_sum = 0.0
            min_upstream_hop: Optional[int] = None
            max_single_direct_contribution = 0.0

            for u, _, edata in in_edges:
                u_impact = impacts[u]
                if u_impact <= 0.0:
                    continue
                edge: DependencyEdge = edata["data"]
                # Attenuate slightly per hop so 1-hop is stronger than 3-hop
                attenuation = 0.94 if u in failed_set else 0.78
                contrib = (u_impact / 100.0) * float(edge.weight) * attenuation
                disrupted_weighted_sum += contrib
                max_single_direct_contribution = max(
                    max_single_direct_contribution, contrib
                )
                if hops[u] >= 0:
                    candidate_hop = hops[u] + 1
                    if min_upstream_hop is None or candidate_hop < min_upstream_hop:
                        min_upstream_hop = candidate_hop

            if disrupted_weighted_sum <= 0:
                continue

            # Blend weighted proportion (captures redundancy when another feed stays up)
            # with strongest single dependency severity (prevents critical single feed from vanishing)
            proportional = (disrupted_weighted_sum / total_weight) * 100.0
            peak_single = max_single_direct_contribution * 100.0
            new_impact = round(min(100.0, 0.60 * proportional + 0.40 * peak_single), 2)

            if abs(new_impact - impacts[node_id]) > 0.05:
                impacts[node_id] = new_impact
                changed = True
            if min_upstream_hop is not None and (
                hops[node_id] < 0 or min_upstream_hop < hops[node_id]
            ):
                hops[node_id] = min_upstream_hop
                changed = True

        if not changed:
            break

    return impacts, hops


def _compute_descendant_counts(graph: nx.DiGraph) -> dict[str, int]:
    """Compute exact downstream reachable node counts in linear/bitset time even for 10k+ nodes."""
    n = graph.number_of_nodes()
    if n <= 250:
        return {nid: len(nx.descendants(graph, nid)) for nid in graph.nodes}

    cond = nx.condensation(graph)
    members: dict[int, list[str]] = {
        scc_id: list(data["members"]) for scc_id, data in cond.nodes(data=True)
    }
    scc_size = {scc_id: len(m) for scc_id, m in members.items()}

    # Assign contiguous bit index per SCC
    scc_ids = list(cond.nodes)
    scc_bit = {scc_id: (1 << i) for i, scc_id in enumerate(scc_ids)}
    scc_reach_mask: dict[int, int] = {scc_id: 0 for scc_id in scc_ids}

    for scc_id in reversed(list(nx.topological_sort(cond))):
        mask = 0
        for succ in cond.successors(scc_id):
            mask |= scc_bit[succ] | scc_reach_mask[succ]
        scc_reach_mask[scc_id] = mask

    # Decode mask counts
    scc_downstream_count: dict[int, int] = {}
    if all(size == 1 for size in scc_size.values()):
        for scc_id in scc_ids:
            scc_downstream_count[scc_id] = scc_reach_mask[scc_id].bit_count()
    else:
        for scc_id in scc_ids:
            mask = scc_reach_mask[scc_id]
            cnt = scc_size[scc_id] - 1
            for other_id in scc_ids:
                if mask & scc_bit[other_id]:
                    cnt += scc_size[other_id]
            scc_downstream_count[scc_id] = cnt

    counts: dict[str, int] = {}
    for scc_id, node_list in members.items():
        val = scc_downstream_count[scc_id]
        for nid in node_list:
            counts[nid] = val
    return counts


def _collect_dependency_paths(
    graph: nx.DiGraph,
    node_map: dict[str, InfrastructureNode],
    failed_ids: list[str],
    target_id: str,
    max_paths: int = 4,
    fast_mode: bool = False,
) -> list[DependencyPathInfo]:
    """Collect shortest/simple causal paths from any failed node to target_id."""
    if target_id in failed_ids:
        return []
    collected: list[DependencyPathInfo] = []
    for fid in failed_ids:
        if fast_mode:
            try:
                shortest = nx.shortest_path(graph, fid, target_id)
                paths = [shortest] if len(shortest) <= 7 else []
            except nx.NetworkXNoPath:
                continue
        else:
            if not nx.has_path(graph, fid, target_id):
                continue
            try:
                paths = list(nx.all_simple_paths(graph, fid, target_id, cutoff=5))
            except nx.NetworkXNoPath:
                continue
            paths.sort(key=len)
            paths = paths[:2]

        for p in paths:
            statuses: list[RelationshipStatus] = []
            dep_types: list[str] = []
            for idx in range(len(p) - 1):
                edge: DependencyEdge = graph[p[idx]][p[idx + 1]]["data"]
                statuses.append(edge.relationship_status)
                dep_types.append(edge.dependency_type)
            collected.append(
                DependencyPathInfo(
                    path_node_ids=p,
                    path_node_names=[node_map[nid].name for nid in p],
                    edge_statuses=statuses,
                    dependency_types=dep_types,
                    hop_count=len(p) - 1,
                )
            )
    collected.sort(key=lambda item: item.hop_count)
    return collected[:max_paths]


def _build_node_explanation(
    node: InfrastructureNode,
    is_failed: bool,
    risk_score: float,
    risk_band: RiskBand,
    paths: list[DependencyPathInfo],
    backup_note: str,
    outage_hours: float,
    exposure_score: float = 0.0,
) -> str:
    if is_failed:
        return (
            f"{node.name} ({node.category.value}) is marked FAILED in this scenario "
            f"(modeled {outage_hours:g}h outage). Downstream dependents are traced via graph links."
        )
    if not paths:
        if exposure_score >= 25.0:
            return (
                f"{node.name} has no upstream outage path, but carries {risk_band.value.upper()} "
                f"risk ({risk_score:.1f}/100) from direct winter hazard exposure. {backup_note}"
            )
        return (
            f"{node.name} has no traced dependency path from the failed node(s) "
            f"and remains unaffected in this modeled scenario."
        )
    primary = paths[0]
    chain = " -> ".join(primary.path_node_names)
    rel_labels = ", ".join(sorted({s.value for s in primary.edge_statuses}))
    return (
        f"Estimated {risk_band.value.upper()} risk ({risk_score:.1f}/100) via {primary.hop_count}-hop "
        f"path [{chain}] using {rel_labels} dependency link(s). {backup_note}"
    )


def _apply_mitigations(
    nodes: list[InfrastructureNode],
    failed_ids: list[str],
    request: SimulateRequest,
) -> tuple[
    list[InfrastructureNode],
    list[str],
    set[str],
    set[str],
    list[str],
]:
    """Apply requested mitigation countermeasures to working copies for what-if ROI."""
    working_nodes = [n.model_copy(deep=True) for n in nodes]
    node_map = {n.node_id: n for n in working_nodes}
    working_failed = list(failed_ids)
    hardened_ids: set[str] = set()
    cleared_road_ids: set[str] = set()
    applied_labels: list[str] = []

    for mit in request.mitigations:
        if mit.action_type == "add_backup" and mit.target_id in node_map:
            node = node_map[mit.target_id]
            prev_dur = node.backup_duration_hours or 0.0
            new_dur = max(prev_dur, mit.extra_backup_hours)
            node.backup_availability = BackupAvailability.full
            node.backup_duration_hours = new_dur
            applied_labels.append(
                mit.label or f"Mobile Backup Generator (+{new_dur:g}h) on {node.name}"
            )
        elif mit.action_type == "harden_node" and mit.target_id in node_map:
            node = node_map[mit.target_id]
            hardened_ids.add(mit.target_id)
            if mit.target_id in working_failed:
                working_failed = [fid for fid in working_failed if fid != mit.target_id]
            applied_labels.append(
                mit.label or f"Emergency Restoration & Winter Hardening on {node.name}"
            )
        elif mit.action_type == "clear_road":
            cleared_road_ids.add(mit.target_id)
            applied_labels.append(
                mit.label or f"Priority Snowplow & Salting on {mit.target_id}"
            )

    return working_nodes, working_failed, hardened_ids, cleared_road_ids, applied_labels


def run_simulation(
    nodes: list[InfrastructureNode],
    edges: list[DependencyEdge],
    request: SimulateRequest,
) -> SimulateResponse:
    """Execute deterministic graph traversal, risk scoring, and recovery prioritization."""
    t0 = time.perf_counter()
    node_map = {n.node_id: n for n in nodes}

    unknown_ids = [nid for nid in request.failed_node_ids if nid not in node_map]
    if unknown_ids:
        raise ValueError(f"Unknown node_id(s): {', '.join(unknown_ids)}")

    baseline_response: Optional[SimulateResponse] = None
    if request.mitigations:
        baseline_response = run_simulation(
            nodes,
            edges,
            request.model_copy(update={"mitigations": []}),
        )

    # Deduplicate preserving order
    failed_ids = list(dict.fromkeys(request.failed_node_ids))
    nodes, failed_ids, hardened_ids, cleared_road_ids, applied_labels = _apply_mitigations(
        nodes, failed_ids, request
    )
    node_map = {n.node_id: n for n in nodes}
    failed_set = set(failed_ids)
    assumptions: SimulationAssumptions = request.assumptions
    hazard_exposures = {}
    for nid, node in node_map.items():
        exp = calculate_hazard_exposure(node, request.hazard)
        if nid in hardened_ids:
            reduced_score = round(exp.exposure_score * 0.35, 1)
            exp = exp.model_copy(
                update={
                    "exposure_score": reduced_score,
                    "state": NodeStatus.protected,
                    "rule_ids": [*exp.rule_ids, "MIT-HARDEN-01"],
                    "explanation": (
                        f"Winter hardening & emergency restoration reduced exposure to {reduced_score}/100."
                    ),
                }
            )
        hazard_exposures[nid] = exp

    hazard_failed_ids = [
        nid for nid, exposure in hazard_exposures.items()
        if exposure.state.value == "failed" and nid not in hardened_ids
    ]
    all_failed_source_ids = list(dict.fromkeys([*failed_ids, *hazard_failed_ids]))
    cascade_source_ids = set(all_failed_source_ids)

    # Normalize weights to sum to 1.0
    w_sum = (
        assumptions.weight_dependency
        + assumptions.weight_criticality
        + assumptions.weight_backup
        + assumptions.weight_exposure
    )
    w_dep = assumptions.weight_dependency / w_sum
    w_crit = assumptions.weight_criticality / w_sum
    w_backup = assumptions.weight_backup / w_sum
    w_exp = assumptions.weight_exposure / w_sum
    normalized_weights = {
        "dependency_impact": round(w_dep, 3),
        "service_criticality": round(w_crit, 3),
        "lack_of_backup": round(w_backup, 3),
        "exposure": round(w_exp, 3),
    }

    graph = build_graph(nodes, edges)
    dep_impacts, hop_distances = _compute_dependency_impacts(
        graph, cascade_source_ids, assumptions.failure_severity
    )
    large_graph = len(nodes) > 250
    descendant_counts = (
        _compute_descendant_counts(graph)
        if any(
            nid in failed_set or nid in hazard_failed_ids or dep_impacts[nid] > 0.0
            for nid in graph.nodes
        )
        else {}
    )

    impacted_results: list[ImpactedNodeResult] = []
    recovery_candidates: list[tuple[float, RecoveryPriorityItem]] = []

    band_counts = {
        RiskBand.failed: 0,
        RiskBand.critical: 0,
        RiskBand.high: 0,
        RiskBand.moderate: 0,
        RiskBand.low: 0,
        RiskBand.unaffected: 0,
    }
    total_exposed_pop = 0

    for node in nodes:
        nid = node.node_id
        winter_exposure = hazard_exposures[nid]
        is_failed = nid in failed_set or nid in hazard_failed_ids
        is_direct_winter_degraded = (
            winter_exposure.state.value in ("exposed", "degraded")
        )
        dep_impact = dep_impacts[nid]
        uncertainty: list[str] = []

        if node.criticality is None:
            crit = 50.0
            uncertainty.append(
                "Criticality missing in source record; conservative 50/100 placeholder applied."
            )
        else:
            crit = float(node.criticality)

        lack_backup, backup_note, backup_uncertainty = _compute_lack_of_backup(
            node, assumptions.outage_duration_hours
        )
        uncertainty.extend(backup_uncertainty)

        exposure = winter_exposure.exposure_score
        if node.service_reach is None:
            uncertainty.append(
                "Service reach population unknown; direct impact cannot estimate population."
            )

        if is_failed:
            risk_score = round(100.0 * assumptions.failure_severity, 1)
        elif dep_impact <= 0.0 and exposure < 25.0:
            risk_score = 0.0
        else:
            risk_score = round(
                min(
                    100.0,
                    w_dep * max(dep_impact, exposure if dep_impact <= 0.0 else 0.0)
                    + w_crit * crit
                    + w_backup * lack_backup
                    + w_exp * exposure,
                ),
                1,
            )

        has_direct_or_dependency_impact = (
            is_failed or dep_impact > 0.0 or exposure >= 25.0
        )
        band = _band_from_score(
            risk_score,
            is_failed,
            dep_impact if dep_impact > 0.0 else (exposure if has_direct_or_dependency_impact else 0.0),
        )
        band_counts[band] += 1

        paths = (
            _collect_dependency_paths(
                graph,
                node_map,
                all_failed_source_ids,
                nid,
                fast_mode=large_graph,
            )
            if (not is_failed and dep_impact > 0.0 and hop_distances[nid] >= 0)
            else []
        )
        if not is_failed and paths:
            edge_statuses = {s for p in paths for s in p.edge_statuses}
            if RelationshipStatus.verified not in edge_statuses:
                uncertainty.append(
                    "Impact traced via modeled/synthetic links (not operationally verified)."
                )

        if (is_failed or dep_impact > 0.0) and node.service_reach:
            total_exposed_pop += node.service_reach

        explanation = _build_node_explanation(
            node=node,
            is_failed=is_failed,
            risk_score=risk_score,
            risk_band=band,
            paths=paths,
            backup_note=backup_note,
            outage_hours=assumptions.outage_duration_hours,
            exposure_score=exposure,
        )
        if not is_failed:
            explanation += (
                f" {winter_exposure.explanation} "
                f"Hazard exposure: {winter_exposure.exposure_score:.1f}/100 "
                f"(rules: {', '.join(winter_exposure.rule_ids)})."
            )
        if is_failed:
            if nid in failed_set:
                impact_cause = "manual_failure"
            else:
                impact_cause = "winter_hazard_threshold"
        elif dep_impact > 0.0:
            impact_cause = "propagated_dependency"
        elif is_direct_winter_degraded:
            impact_cause = "direct_winter_exposure"
        else:
            impact_cause = "none"

        if is_failed:
            service_state = NodeStatus.failed
        elif nid in hardened_ids:
            service_state = NodeStatus.protected
        elif dep_impact >= 60.0 or winter_exposure.state == NodeStatus.degraded:
            service_state = NodeStatus.degraded
        elif dep_impact >= 20.0 or winter_exposure.state == NodeStatus.exposed:
            service_state = NodeStatus.exposed
        else:
            service_state = winter_exposure.state

        impacted_results.append(
            ImpactedNodeResult(
                node_id=nid,
                name=node.name,
                category=node.category,
                risk_score=risk_score,
                risk_band=band,
                is_directly_failed=is_failed,
                hop_distance=hop_distances[nid],
                dependency_paths=paths,
                contributing_factors=FactorBreakdown(
                    dependency_impact=round(dep_impact, 1),
                    service_criticality=round(crit, 1),
                    lack_of_backup=round(lack_backup, 1),
                    exposure=round(exposure, 1),
                    weights_used=normalized_weights,
                ),
                backup_availability=node.backup_availability,
                backup_mitigation_note=backup_note,
                data_classification=node.data_classification,
                uncertainty_notes=uncertainty,
                explanation=explanation,
                winter_exposure=winter_exposure,
                service_state=service_state,
                impact_cause=impact_cause,
            )
        )

        # Recovery priority calculation for failed or impacted nodes (Section 9.3)
        if is_failed or dep_impact > 0.0:
            downstream_count = descendant_counts.get(nid, 0)
            downstream_reach_score = min(
                100.0,
                (downstream_count / max(1, len(nodes) - 1)) * 185.0
                + (exposure * 0.30),
            )
            # Direct failure gets a restoration-anchor boost because fixing it unblocks downstream services
            anchor_boost = 12.0 if is_failed else 0.0
            priority_score = round(
                min(
                    100.0,
                    0.40 * crit
                    + 0.40 * downstream_reach_score
                    + 0.20 * lack_backup
                    + anchor_boost,
                ),
                1,
            )

            reason_parts = []
            if is_failed:
                reason_parts.append("Directly failed root node")
            else:
                reason_parts.append(f"Downstream exposed ({risk_score:.0f}/100 risk)")
            reason_parts.append(f"criticality {crit:.0f}/100")
            reason_parts.append(f"supports {downstream_count} downstream service(s)")
            if lack_backup >= 70:
                reason_parts.append("lacks effective backup")
            elif lack_backup <= 35:
                reason_parts.append("partially buffered by backup")

            item = RecoveryPriorityItem(
                rank=0,
                node_id=nid,
                name=node.name,
                category=node.category,
                priority_score=priority_score,
                criticality_component=round(crit, 1),
                downstream_support_component=round(downstream_reach_score, 1),
                no_alternative_component=round(lack_backup, 1),
                downstream_count=downstream_count,
                service_reach=node.service_reach,
                is_directly_failed=is_failed,
                reason="; ".join(reason_parts).capitalize() + ".",
                assumptions=[
                    "Weights: 40% Service Criticality, 40% Downstream Support, 20% Lack of Alternatives (+12 root-failure anchor).",
                    f"Evaluated for {assumptions.outage_duration_hours:g}h simulated outage.",
                ],
            )
            recovery_candidates.append((priority_score, item))

    # Sort impacted nodes: failed first, then descending risk_score
    impacted_results.sort(
        key=lambda r: (1 if r.is_directly_failed else 0, r.risk_score), reverse=True
    )

    # Rank recovery candidates
    recovery_candidates.sort(
        key=lambda pair: (pair[0], pair[1].downstream_count, pair[1].criticality_component),
        reverse=True,
    )
    ranked_recovery: list[RecoveryPriorityItem] = []
    for idx, (_, item) in enumerate(recovery_candidates, start=1):
        item.rank = idx
        ranked_recovery.append(item)

    affected_count = (
        band_counts[RiskBand.critical]
        + band_counts[RiskBand.high]
        + band_counts[RiskBand.moderate]
        + band_counts[RiskBand.low]
    )
    scenario_name = request.scenario_name or (
        " + ".join(node_map[fid].name for fid in failed_ids)
    )

    elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 2)
    road_accessibility, facility_accessibility = calculate_road_accessibility(
        request.hazard,
        cleared_road_ids=cleared_road_ids,
        nodes=nodes,
    )
    node_name_map = {node.node_id: node.name for node in nodes}
    facility_accessibility = [
        item.model_copy(update={"name": node_name_map.get(item.node_id, item.node_id)})
        for item in facility_accessibility
    ]

    mitigation_summary: Optional[MitigationImpactSummary] = None
    if baseline_response is not None:
        base_by_id = {n.node_id: n for n in baseline_response.impacted_nodes}
        base_scores = [
            n.risk_score for n in baseline_response.impacted_nodes if n.risk_band != RiskBand.unaffected
        ]
        mit_scores = [
            n.risk_score for n in impacted_results if n.risk_band != RiskBand.unaffected
        ]
        base_avg = round(sum(base_scores) / len(base_scores), 1) if base_scores else 0.0
        mit_avg = round(sum(mit_scores) / len(mit_scores), 1) if mit_scores else 0.0
        reduction_pct = (
            round(((base_avg - mit_avg) / base_avg) * 100.0, 1) if base_avg > 0 else 0.0
        )
        stabilized = [
            r.name
            for r in impacted_results
            if r.node_id in base_by_id
            and r.risk_score <= base_by_id[r.node_id].risk_score - 10.0
        ]
        base_roads = {r.road_id: r for r in baseline_response.road_accessibility}
        improved_roads = [
            f"{r.name}: {base_roads[r.road_id].passability:.0f} → {r.passability:.0f}/100 ({r.state})"
            for r in road_accessibility
            if r.road_id in base_roads and r.passability > base_roads[r.road_id].passability + 1.0
        ]
        base_pop = baseline_response.summary.total_estimated_population_exposed
        mitigation_summary = MitigationImpactSummary(
            applied_mitigations=applied_labels,
            baseline_exposed_population=base_pop,
            mitigated_exposed_population=total_exposed_pop,
            residents_protected=max(0, base_pop - total_exposed_pop),
            baseline_affected_count=(
                baseline_response.summary.failed_count + baseline_response.summary.affected_count
            ),
            mitigated_affected_count=band_counts[RiskBand.failed] + affected_count,
            baseline_avg_risk=base_avg,
            mitigated_avg_risk=mit_avg,
            risk_reduction_pct=max(0.0, reduction_pct),
            stabilized_node_names=stabilized,
            improved_roads=improved_roads,
        )

    return SimulateResponse(
        scenario_name=scenario_name,
        failed_node_ids=failed_ids,
        summary=SimulationSummary(
            total_nodes=len(nodes),
            failed_count=band_counts[RiskBand.failed],
            exposed_count=sum(
                1 for r in impacted_results
                if r.winter_exposure and r.winter_exposure.state.value == "exposed"
            ),
            degraded_count=sum(
                1 for r in impacted_results
                if r.winter_exposure and r.winter_exposure.state.value == "degraded"
            ),
            protected_count=sum(
                1 for r in impacted_results
                if (
                    r.service_state == NodeStatus.protected
                    or (
                        r.backup_availability.value in ("partial", "full")
                        and r.risk_band.value not in ("failed", "critical")
                    )
                )
            ),
            affected_count=affected_count,
            unaffected_count=band_counts[RiskBand.unaffected],
            critical_risk_count=band_counts[RiskBand.critical],
            high_risk_count=band_counts[RiskBand.high],
            moderate_risk_count=band_counts[RiskBand.moderate],
            low_risk_count=band_counts[RiskBand.low],
            total_estimated_population_exposed=total_exposed_pop,
        ),
        impacted_nodes=impacted_results,
        recovery_priorities=ranked_recovery,
        assumptions_used=assumptions,
        hazard_inputs=request.hazard,
        road_accessibility=road_accessibility,
        facility_accessibility=facility_accessibility,
        mitigation_summary=mitigation_summary,
        safety_disclaimer=SAFETY_DISCLAIMER,
        computed_at_ms=elapsed_ms,
    )
