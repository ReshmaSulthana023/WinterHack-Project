"""AI Emergency Commander / Copilot for natural-language scenario planning and dispatch briefings."""

from __future__ import annotations

import json
import os
import re
from typing import Optional

import httpx

from nexus.engine.graph_engine import run_simulation
from nexus.engine.winter_engine import get_preset
from nexus.models import (
    CopilotRequest,
    CopilotResponse,
    DependencyEdge,
    InfrastructureNode,
    MitigationAction,
    SimulateRequest,
    SimulateResponse,
    SimulationAssumptions,
    WinterHazardInputs,
)

NODE_KEYWORD_ALIASES: dict[str, list[str]] = {
    "elec-feeder-north": ["grid feeder", "feeder north", "220kv", "transmission"],
    "elec-substation-a": ["substation a", "central substation", "66/11kv"],
    "elec-substation-b": ["substation b", "south substation"],
    "elec-microgrid-east": ["microgrid", "solar microgrid"],
    "hlth-city-general": ["city general", "general hospital", "hospital"],
    "hlth-trauma-center": ["trauma center", "trauma"],
    "hlth-community-clinic": ["community clinic", "clinic"],
    "tel-core-exchange": ["core exchange", "fiber hub", "telecom exchange"],
    "tel-mobile-tower-b": ["mobile tower b", "tower b", "cell tower"],
    "tel-dispatch-relay": ["dispatch relay", "emergency dispatch", "911 relay"],
    "wat-pump-station": ["water pump", "pump station", "treatment plant"],
    "wat-reservoir-ctrl": ["reservoir", "water reservoir"],
    "wat-wastewater-lift": ["wastewater", "sewage lift"],
    "trn-metro-hub": ["metro hub", "transit hub", "subway"],
    "trn-arterial-bridge": ["arterial bridge", "bridge", "hill bridge"],
    "trn-rail-signal": ["rail signal", "railway", "signal control"],
    "trn-bus-depot": ["bus depot", "ev bus"],
}


def _parse_prompt_to_request(
    prompt: str,
    nodes: list[InfrastructureNode],
    req: CopilotRequest,
) -> tuple[SimulateRequest, str]:
    lower = prompt.lower()
    base_hazard = (req.current_hazard or WinterHazardInputs()).model_copy(deep=True)
    assumptions = (req.current_assumptions or SimulationAssumptions()).model_copy(deep=True)
    failed_ids = list(req.current_failed_node_ids)
    intent_parts: list[str] = []

    if "ice storm" in lower or "icestorm" in lower or "freezing rain" in lower:
        base_hazard = WinterHazardInputs(**get_preset("icestorm-grid-crisis")["hazard"])
        intent_parts.append("Loaded IceStorm Grid Crisis profile")
    elif "extreme cold" in lower or "polar vortex" in lower or "freeze" in lower:
        base_hazard = WinterHazardInputs(**get_preset("extreme-cold-emergency")["hazard"])
        intent_parts.append("Loaded Extreme Cold Emergency profile")
    elif "snowstorm" in lower or "blizzard" in lower or "snow" in lower:
        base_hazard = WinterHazardInputs(**get_preset("snowstorm-cascade")["hazard"])
        intent_parts.append("Loaded Snowstorm Cascade profile")

    # Parse explicit temperature like "-18C", "-20 °C", "minus 15"
    temp_match = re.search(r"(-?\d+(?:\.\d+)?)\s*(?:°?\s*c\b|celsius)", lower)
    if temp_match:
        temp_val = max(-50.0, min(50.0, float(temp_match.group(1))))
        base_hazard.temperature_c = temp_val
        base_hazard.preset_id = None
        intent_parts.append(f"Set temperature to {temp_val:g}°C")
    else:
        minus_match = re.search(r"minus\s+(\d+(?:\.\d+)?)", lower)
        if minus_match:
            temp_val = max(-50.0, -float(minus_match.group(1)))
            base_hazard.temperature_c = temp_val
            base_hazard.preset_id = None
            intent_parts.append(f"Set temperature to {temp_val:g}°C")

    # Parse duration like "18 hours", "24h", "36 hr"
    dur_match = re.search(r"(\d+)\s*(?:hours?|hrs?|h\b)", lower)
    if dur_match:
        hours = float(dur_match.group(1))
        base_hazard.duration_hours = max(1.0, min(24.0, hours))
        assumptions.outage_duration_hours = max(1.0, min(168.0, hours))
        intent_parts.append(f"Set outage/event window to {hours:g}h")

    # Parse wind speed like "75 km/h" or "80 kmh"
    wind_match = re.search(r"(\d+(?:\.\d+)?)\s*(?:km/h|kmh|kph)", lower)
    if wind_match:
        wind = max(0.0, min(200.0, float(wind_match.group(1))))
        base_hazard.wind_speed_kmh = wind
        intent_parts.append(f"Set wind speed to {wind:g} km/h")

    # Match facility names / aliases mentioned in prompt
    matched_nodes: list[str] = []
    node_ids_available = {n.node_id for n in nodes}
    for node in nodes:
        if node.name.lower() in lower or node.node_id.lower() in lower:
            matched_nodes.append(node.node_id)
    for nid, aliases in NODE_KEYWORD_ALIASES.items():
        if nid in node_ids_available and any(alias in lower for alias in aliases):
            if nid not in matched_nodes:
                matched_nodes.append(nid)

    if matched_nodes:
        if any(w in lower for w in ("restore", "reset", "clear")):
            failed_ids = [fid for fid in failed_ids if fid not in matched_nodes]
        else:
            for nid in matched_nodes:
                if nid not in failed_ids:
                    failed_ids.append(nid)
        names = [n.name for n in nodes if n.node_id in matched_nodes]
        intent_parts.append(f"Targeted {', '.join(names)}")
    elif not failed_ids and ("fail" in lower or "knock" in lower or "outage" in lower or "what if" in lower):
        if "elec-substation-a" in node_ids_available:
            failed_ids = ["elec-substation-a"]
            intent_parts.append("Defaulted root failure to Substation A")

    if not intent_parts:
        intent_parts.append("Analyzed active city simulation state")

    sim_req = SimulateRequest(
        failed_node_ids=failed_ids,
        assumptions=assumptions,
        scenario_name=f"AI Copilot: {prompt[:46].strip()}",
        hazard=base_hazard,
        mitigations=list(req.current_mitigations),
    )
    return sim_req, " • ".join(intent_parts)


def _suggest_mitigations(sim: SimulateResponse) -> list[MitigationAction]:
    suggestions: list[MitigationAction] = []
    # 1. Harden top directly failed node (emergency crew dispatch)
    for item in sim.recovery_priorities:
        if item.is_directly_failed:
            suggestions.append(
                MitigationAction(
                    action_type="harden_node",
                    target_id=item.node_id,
                    label=f"Dispatch emergency restoration crew to {item.name}",
                )
            )
            break

    # 2. Deploy mobile backup generator to highest-risk vulnerable downstream node
    for item in sim.impacted_nodes:
        if (
            not item.is_directly_failed
            and item.risk_band.value in ("critical", "high")
            and item.backup_availability.value in ("none", "unknown", "partial")
        ):
            suggestions.append(
                MitigationAction(
                    action_type="add_backup",
                    target_id=item.node_id,
                    extra_backup_hours=24.0,
                    label=f"Deploy 24h mobile backup generator to {item.name}",
                )
            )
            if len(suggestions) >= 2:
                break

    # 3. Clear worst winter-blocked road
    if sim.road_accessibility:
        worst_road = min(sim.road_accessibility, key=lambda r: r.passability)
        if worst_road.passability < 75.0:
            suggestions.append(
                MitigationAction(
                    action_type="clear_road",
                    target_id=worst_road.road_id,
                    label=f"Dispatch snowplow & salt crew to {worst_road.name}",
                )
            )

    return suggestions[:3]


def _build_deterministic_briefing(
    prompt: str,
    sim: SimulateResponse,
    suggested: list[MitigationAction],
) -> tuple[str, list[str]]:
    top_priority = sim.recovery_priorities[0] if sim.recovery_priorities else None
    worst_road = (
        min(sim.road_accessibility, key=lambda r: r.passability)
        if sim.road_accessibility
        else None
    )
    high_or_crit = [
        n for n in sim.impacted_nodes if n.risk_band.value in ("failed", "critical", "high")
    ]
    pop = sim.summary.total_estimated_population_exposed

    summary = (
        f"Under {sim.hazard_inputs.temperature_c:g}°C, {sim.hazard_inputs.snowfall_intensity:g}% snow, "
        f"and {sim.hazard_inputs.ice_accumulation:g}% ice ({sim.assumptions_used.outage_duration_hours:g}h window), "
        f"{sim.summary.failed_count} node(s) failed and {sim.summary.affected_count} downstream facilities "
        f"face elevated risk, exposing an estimated {pop:,} residents."
    )
    if top_priority:
        summary += f" Priority #1 restoration anchor: {top_priority.name} ({top_priority.priority_score:.1f} pts)."

    actions: list[str] = []
    if top_priority:
        actions.append(
            f"[Priority #1] Restore {top_priority.name} first — supports {top_priority.downstream_count} downstream service(s)."
        )
    for node in high_or_crit[:3]:
        if top_priority and node.node_id == top_priority.node_id:
            continue
        if node.backup_availability.value in ("none", "unknown"):
            actions.append(
                f"[Backup Gap] {node.name} ({node.risk_score:.0f}/100) has no verified backup — stage mobile power immediately."
            )
    if worst_road and worst_road.passability < 75:
        actions.append(
            f"[Route Alert] {worst_road.name} passability dropped to {worst_road.passability:.0f}/100 ({worst_road.state}) — deploy snowplows before crew transit."
        )
    if not actions and suggested:
        actions.extend([s.label or s.target_id for s in suggested])
    if not actions:
        actions.append("Network stable under modeled inputs; continue winter telemetry monitoring.")

    return summary, actions


def _try_gemini_refinement(
    prompt: str,
    sim: SimulateResponse,
    fallback_summary: str,
    fallback_actions: list[str],
) -> Optional[tuple[str, list[str]]]:
    api_key = os.getenv("NEXUS_GEMINI_API_KEY") or os.getenv("GEMINI_API_KEY")
    if not api_key:
        return None

    context = {
        "user_prompt": prompt,
        "scenario": sim.scenario_name,
        "hazard": sim.hazard_inputs.model_dump(),
        "summary": sim.summary.model_dump(),
        "top_impacted": [
            {
                "name": n.name,
                "category": n.category.value,
                "risk_score": n.risk_score,
                "risk_band": n.risk_band.value,
                "backup": n.backup_availability.value,
            }
            for n in sim.impacted_nodes[:6]
        ],
        "top_recovery": [
            {"rank": r.rank, "name": r.name, "score": r.priority_score, "downstream": r.downstream_count}
            for r in sim.recovery_priorities[:4]
        ],
        "roads": [
            {"name": r.name, "passability": r.passability, "state": r.state}
            for r in sim.road_accessibility
        ],
    }

    system_prompt = (
        "You are NEXUS WinterGuard AI Incident Commander. Respond ONLY with valid JSON: "
        '{"summary": "<2 sentence executive summary citing numbers from context>", '
        '"recommended_actions": ["<action 1>", "<action 2>", "<action 3>"]}. '
        "Never invent facilities or metrics outside the JSON context."
    )

    try:
        url = (
            "https://generativelanguage.googleapis.com/v1beta/models/"
            f"gemini-2.0-flash:generateContent?key={api_key}"
        )
        body = {
            "contents": [
                {
                    "role": "user",
                    "parts": [{"text": f"{system_prompt}\n\nCONTEXT:\n{json.dumps(context)}"}],
                }
            ],
            "generationConfig": {"temperature": 0.2, "maxOutputTokens": 350},
        }
        with httpx.Client(timeout=6.0) as client:
            resp = client.post(url, json=body)
            resp.raise_for_status()
            data = resp.json()
            text = data["candidates"][0]["content"]["parts"][0]["text"]
            cleaned = re.sub(r"^```json\s*|\s*```$", "", text.strip())
            parsed = json.loads(cleaned)
            summary = str(parsed.get("summary") or fallback_summary)
            actions = [str(a) for a in (parsed.get("recommended_actions") or fallback_actions)][:4]
            return summary, actions
    except Exception:
        return None


def _build_markdown_report(
    prompt: str,
    summary: str,
    actions: list[str],
    sim: SimulateResponse,
) -> str:
    lines = [
        f"# NEXUS WinterGuard — Incident Briefing",
        f"**Scenario:** {sim.scenario_name}",
        f"**Query:** {prompt}",
        "",
        "## Executive Summary",
        summary,
        "",
        "## Key Metrics (Simulated Estimates)",
        f"- Failed Nodes: **{sim.summary.failed_count}** | Affected Downstream: **{sim.summary.affected_count}**",
        f"- Estimated Population Exposed: **{sim.summary.total_estimated_population_exposed:,}**",
        f"- Hazard Conditions: **{sim.hazard_inputs.temperature_c:g}°C**, Snow **{sim.hazard_inputs.snowfall_intensity:g}%**, Ice **{sim.hazard_inputs.ice_accumulation:g}%**, Wind **{sim.hazard_inputs.wind_speed_kmh:g} km/h**",
        "",
        "## Recommended Dispatch Actions",
        *[f"- {act}" for act in actions],
        "",
        "## Top Recovery Priorities",
        *[
            f"{r.rank}. **{r.name}** ({r.priority_score:.1f} pts) — {r.reason}"
            for r in sim.recovery_priorities[:5]
        ],
        "",
        "## Road Accessibility",
        *[
            f"- **{road.name}**: {road.state} ({road.passability:.0f}/100)"
            for road in sim.road_accessibility
        ],
        "",
        f"> {sim.safety_disclaimer}",
    ]
    return "\n".join(lines)


def run_copilot(
    nodes: list[InfrastructureNode],
    edges: list[DependencyEdge],
    req: CopilotRequest,
) -> CopilotResponse:
    """Parse natural language incident prompt, run simulation, and generate AI briefing."""
    sim_req, parsed_intent = _parse_prompt_to_request(req.prompt, nodes, req)
    sim_res = run_simulation(nodes, edges, sim_req)
    suggested = _suggest_mitigations(sim_res)
    summary, actions = _build_deterministic_briefing(req.prompt, sim_res, suggested)
    mode = "hybrid_rule_ai"

    gemini_result = _try_gemini_refinement(req.prompt, sim_res, summary, actions)
    if gemini_result is not None:
        summary, actions = gemini_result
        mode = "gemini_api"

    markdown_report = _build_markdown_report(req.prompt, summary, actions, sim_res)
    return CopilotResponse(
        mode=mode,
        summary=summary,
        parsed_intent=parsed_intent,
        recommended_actions=actions,
        suggested_mitigations=suggested,
        simulation=sim_res,
        markdown_report=markdown_report,
    )
