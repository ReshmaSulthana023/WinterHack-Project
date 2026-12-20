"""Unified Pydantic data models for NEXUS nodes, edges, provenance, ingestion, and simulation."""

from __future__ import annotations

from datetime import datetime, timezone
from enum import Enum
from typing import Any, Optional

from pydantic import BaseModel, Field, field_validator


SAFETY_DISCLAIMER = (
    "SIMULATED ESTIMATE ONLY: Outputs are prototype decision-support estimates based on "
    "modeled assumptions and synthetic or open-source data. They are not real-time predictions, "
    "engineering assessments, or operational restoration instructions."
)


class InfrastructureCategory(str, Enum):
    electricity = "electricity"
    healthcare = "healthcare"
    telecom = "telecom"
    water = "water"
    transport = "transport"


class DataClassification(str, Enum):
    real_source_fact = "real_source_fact"
    verified_relationship = "verified_relationship"
    modeled_assumption = "modeled_assumption"
    synthetic_value = "synthetic_value"


class RelationshipStatus(str, Enum):
    verified = "verified"
    modeled = "modeled"
    synthetic = "synthetic"


class BackupAvailability(str, Enum):
    none = "none"
    partial = "partial"
    full = "full"
    unknown = "unknown"


class NodeStatus(str, Enum):
    operational = "operational"
    exposed = "exposed"
    degraded = "degraded"
    failed = "failed"
    protected = "protected"
    unknown = "unknown"


class RiskBand(str, Enum):
    failed = "failed"
    critical = "critical"
    high = "high"
    moderate = "moderate"
    low = "low"
    unaffected = "unaffected"


class InfrastructureNode(BaseModel):
    node_id: str = Field(..., min_length=1)
    name: str = Field(..., min_length=1)
    category: InfrastructureCategory
    latitude: Optional[float] = Field(default=None, ge=-90.0, le=90.0)
    longitude: Optional[float] = Field(default=None, ge=-180.0, le=180.0)
    x: Optional[float] = Field(default=None, description="Normalized canvas X (0-1000)")
    y: Optional[float] = Field(default=None, description="Normalized canvas Y (0-650)")
    source_id: str = Field(..., min_length=1)
    source_name: str = Field(..., min_length=1)
    collected_at: str = Field(
        default_factory=lambda: datetime.now(timezone.utc).isoformat()
    )
    source_updated_at: Optional[str] = None
    data_classification: DataClassification = DataClassification.synthetic_value
    confidence: float = Field(default=0.7, ge=0.0, le=1.0)

    # Optional domain attributes — unknown values remain None rather than silently guessed
    criticality: Optional[float] = Field(default=None, ge=0.0, le=100.0)
    baseline_status: NodeStatus = NodeStatus.operational
    backup_availability: BackupAvailability = BackupAvailability.unknown
    backup_duration_hours: Optional[float] = Field(default=None, ge=0.0)
    capacity: Optional[str] = None
    service_reach: Optional[int] = Field(default=None, ge=0)
    recovery_time_assumption: Optional[str] = None
    licence: Optional[str] = None
    notes: Optional[str] = None


class DependencyEdge(BaseModel):
    edge_id: str = Field(..., min_length=1)
    source_node_id: str = Field(..., min_length=1, description="Provider node")
    target_node_id: str = Field(..., min_length=1, description="Dependent node")
    dependency_type: str = Field(..., min_length=1)
    relationship_status: RelationshipStatus = RelationshipStatus.modeled
    evidence_source: str = Field(..., min_length=1)
    confidence: float = Field(default=0.65, ge=0.0, le=1.0)
    weight: float = Field(default=0.85, ge=0.1, le=1.0)
    rule_description: Optional[str] = None
    created_at: str = Field(
        default_factory=lambda: datetime.now(timezone.utc).isoformat()
    )


class PopulationArea(BaseModel):
    area_id: str
    name: str
    center_lat: float
    center_lon: float
    x: float
    y: float
    radius: float
    population_value: int = Field(..., ge=0)
    reference_year: int
    geographic_level: str
    source_name: str
    data_classification: DataClassification = DataClassification.synthetic_value


class QuarantinedRecord(BaseModel):
    quarantine_id: str
    run_id: str
    connector_id: str
    raw_identifier: Optional[str] = None
    rejection_reasons: list[str]
    raw_payload: dict[str, Any]
    quarantined_at: str


class IngestionRun(BaseModel):
    run_id: str
    connector_id: str
    started_at: str
    completed_at: Optional[str] = None
    status: str  # running | success | partial | failed
    records_received: int = 0
    records_accepted: int = 0
    records_rejected: int = 0
    error_summary: Optional[str] = None
    raw_artifact_path: Optional[str] = None
    notes: Optional[str] = None


class ConnectorInfo(BaseModel):
    connector_id: str
    display_name: str
    domain: str
    method: str
    integration_type: str = "api"  # api | manual_upload | pending_authorization
    is_implemented: bool = True
    default_classification: str = "real_source_fact"
    licence: str
    freshness_policy: str
    status: str  # healthy | degraded | error | not_run | not_connected
    last_successful_run: Optional[str] = None
    last_run_status: Optional[str] = None
    last_records_accepted: int = 0
    last_records_rejected: int = 0
    last_error: Optional[str] = None


class NetworkResponse(BaseModel):
    network_name: str
    nodes: list[InfrastructureNode]
    edges: list[DependencyEdge]
    population_areas: list[PopulationArea]
    safety_disclaimer: str = SAFETY_DISCLAIMER
    last_updated_at: str


class NodeDetailResponse(BaseModel):
    node: InfrastructureNode
    upstream_dependencies: list[dict[str, Any]]
    downstream_dependents: list[dict[str, Any]]
    safety_disclaimer: str = SAFETY_DISCLAIMER


class SimulationAssumptions(BaseModel):
    weight_dependency: float = Field(default=0.35, ge=0.0, le=1.0)
    weight_criticality: float = Field(default=0.30, ge=0.0, le=1.0)
    weight_backup: float = Field(default=0.20, ge=0.0, le=1.0)
    weight_exposure: float = Field(default=0.15, ge=0.0, le=1.0)
    outage_duration_hours: float = Field(default=12.0, ge=1.0, le=168.0)
    failure_severity: float = Field(default=1.0, ge=0.2, le=1.0)

    @field_validator("weight_exposure")
    @classmethod
    def check_weights_non_zero(cls, v: float, info: Any) -> float:
        data = info.data
        total = (
            data.get("weight_dependency", 0.35)
            + data.get("weight_criticality", 0.30)
            + data.get("weight_backup", 0.20)
            + v
        )
        if total <= 0:
            raise ValueError("Sum of risk factor weights must be greater than 0")
        return v


class WinterHazardInputs(BaseModel):
    snowfall_intensity: float = Field(default=55.0, ge=0.0, le=100.0)
    temperature_c: float = Field(default=-4.0, ge=-50.0, le=50.0)
    wind_speed_kmh: float = Field(default=35.0, ge=0.0, le=200.0)
    ice_accumulation: float = Field(default=45.0, ge=0.0, le=100.0)
    duration_hours: float = Field(default=12.0, ge=1.0, le=24.0)
    preset_id: Optional[str] = None


class WinterExposureResult(BaseModel):
    exposure_score: float
    state: NodeStatus
    rule_ids: list[str]
    input_values: dict[str, float]
    explanation: str


class RoadSegment(BaseModel):
    road_id: str
    name: str
    baseline_passability: float = Field(ge=0.0, le=100.0)
    node_ids: list[str] = Field(default_factory=list)
    latitude_start: float
    longitude_start: float
    latitude_end: float
    longitude_end: float
    source_id: str = "SYN-ROAD-001"
    data_classification: DataClassification = DataClassification.synthetic_value


class RoadAccessibilityResult(BaseModel):
    road_id: str
    name: str
    passability: float
    passability_penalty: float
    state: str
    connected_facility_ids: list[str]
    rule_ids: list[str]


class FacilityAccessibilityResult(BaseModel):
    node_id: str
    name: str
    label: str
    road_ids: list[str]
    minimum_passability: float
    explanation: str


class MitigationAction(BaseModel):
    action_type: str = Field(..., pattern="^(add_backup|harden_node|clear_road)$")
    target_id: str = Field(..., min_length=1)
    extra_backup_hours: float = Field(default=24.0, ge=1.0, le=168.0)
    label: Optional[str] = None


class MitigationImpactSummary(BaseModel):
    applied_mitigations: list[str]
    baseline_exposed_population: int
    mitigated_exposed_population: int
    residents_protected: int
    baseline_affected_count: int
    mitigated_affected_count: int
    baseline_avg_risk: float
    mitigated_avg_risk: float
    risk_reduction_pct: float
    stabilized_node_names: list[str]
    improved_roads: list[str]


class SimulateRequest(BaseModel):
    failed_node_ids: list[str] = Field(default_factory=list)
    assumptions: SimulationAssumptions = Field(default_factory=SimulationAssumptions)
    scenario_name: Optional[str] = None
    hazard: WinterHazardInputs = Field(default_factory=WinterHazardInputs)
    mitigations: list[MitigationAction] = Field(default_factory=list)


class FactorBreakdown(BaseModel):
    dependency_impact: float
    service_criticality: float
    lack_of_backup: float
    exposure: float
    weights_used: dict[str, float]


class DependencyPathInfo(BaseModel):
    path_node_ids: list[str]
    path_node_names: list[str]
    edge_statuses: list[RelationshipStatus]
    dependency_types: list[str]
    hop_count: int


class ImpactedNodeResult(BaseModel):
    node_id: str
    name: str
    category: InfrastructureCategory
    risk_score: float
    risk_band: RiskBand
    is_directly_failed: bool
    hop_distance: int
    dependency_paths: list[DependencyPathInfo]
    contributing_factors: FactorBreakdown
    backup_availability: BackupAvailability
    backup_mitigation_note: str
    data_classification: DataClassification
    uncertainty_notes: list[str]
    explanation: str
    winter_exposure: Optional[WinterExposureResult] = None
    service_state: NodeStatus = NodeStatus.operational
    impact_cause: str = "none"


class RecoveryPriorityItem(BaseModel):
    rank: int
    node_id: str
    name: str
    category: InfrastructureCategory
    priority_score: float
    criticality_component: float
    downstream_support_component: float
    no_alternative_component: float
    downstream_count: int
    service_reach: Optional[int]
    is_directly_failed: bool
    reason: str
    assumptions: list[str]


class SimulationSummary(BaseModel):
    total_nodes: int
    failed_count: int
    exposed_count: int = 0
    degraded_count: int = 0
    protected_count: int = 0
    affected_count: int
    unaffected_count: int
    critical_risk_count: int
    high_risk_count: int
    moderate_risk_count: int
    low_risk_count: int
    total_estimated_population_exposed: int


class SimulateResponse(BaseModel):
    scenario_name: str
    failed_node_ids: list[str]
    summary: SimulationSummary
    impacted_nodes: list[ImpactedNodeResult]
    recovery_priorities: list[RecoveryPriorityItem]
    assumptions_used: SimulationAssumptions
    hazard_inputs: WinterHazardInputs
    road_accessibility: list[RoadAccessibilityResult] = Field(default_factory=list)
    facility_accessibility: list[FacilityAccessibilityResult] = Field(default_factory=list)
    hazard_rule_version: str = "winter-rules-v1"
    model_version: str = "winterguard-v3.0"
    mitigation_summary: Optional[MitigationImpactSummary] = None
    safety_disclaimer: str = SAFETY_DISCLAIMER
    computed_at_ms: float


class CompareRequest(BaseModel):
    scenario_a: SimulateRequest
    scenario_b: SimulateRequest


class NodeDelta(BaseModel):
    node_id: str
    name: str
    category: InfrastructureCategory
    scenario_a_band: RiskBand
    scenario_b_band: RiskBand
    scenario_a_score: float
    scenario_b_score: float
    score_delta: float
    change_type: str  # newly_failed | newly_affected | escalated | reduced | unchanged


class RankChange(BaseModel):
    node_id: str
    name: str
    category: InfrastructureCategory
    rank_a: Optional[int]
    rank_b: Optional[int]
    rank_delta: Optional[int]
    score_a: Optional[float]
    score_b: Optional[float]


class CompareResponse(BaseModel):
    scenario_a: SimulateResponse
    scenario_b: SimulateResponse
    newly_affected: list[NodeDelta]
    escalated_nodes: list[NodeDelta]
    all_changes: list[NodeDelta]
    recovery_rank_changes: list[RankChange]
    summary_delta: dict[str, int]
    narrative_summary: str
    safety_disclaimer: str = SAFETY_DISCLAIMER


class CandidateEdgeSuggestion(BaseModel):
    source_node_id: str
    source_name: str
    target_node_id: str
    target_name: str
    distance_km: float
    suggested_dependency_type: str
    status: str = "candidate_for_review"
    warning: str = (
        "Geographic proximity only. Must NOT be treated as a verified operational dependency without domain review."
    )


class CopilotRequest(BaseModel):
    prompt: str = Field(..., min_length=1, max_length=1500)
    current_failed_node_ids: list[str] = Field(default_factory=list)
    current_hazard: Optional[WinterHazardInputs] = None
    current_assumptions: Optional[SimulationAssumptions] = None
    current_mitigations: list[MitigationAction] = Field(default_factory=list)


class CopilotResponse(BaseModel):
    mode: str  # gemini_api | hybrid_rule_ai
    summary: str
    parsed_intent: str
    recommended_actions: list[str]
    suggested_mitigations: list[MitigationAction]
    simulation: SimulateResponse
    markdown_report: str
    safety_disclaimer: str = SAFETY_DISCLAIMER


class LiveWeatherResponse(BaseModel):
    city_id: str
    city_name: str
    country: str
    latitude: float
    longitude: float
    source: str
    observed_at: str
    hazard: WinterHazardInputs
    raw_metrics: dict[str, Any] = Field(default_factory=dict)


class LoginRequest(BaseModel):
    email: str = Field(..., min_length=3)
    password: str = Field(..., min_length=4)


class LoginResponse(BaseModel):
    authenticated: bool
    email: str
    display_name: str
    role: str
    admin_api_key: str
    message: str


class WorkspaceLoadSummary(BaseModel):
    workspace_name: str
    replace_existing: bool
    auto_connected: bool
    nodes_loaded: int
    edges_total: int
    auto_edges_created: int
    quarantined_count: int
