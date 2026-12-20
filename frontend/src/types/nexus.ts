export type InfrastructureCategory =
  | 'electricity'
  | 'healthcare'
  | 'telecom'
  | 'water'
  | 'transport';

export type DataClassification =
  | 'real_source_fact'
  | 'verified_relationship'
  | 'modeled_assumption'
  | 'synthetic_value';

export type RelationshipStatus = 'verified' | 'modeled' | 'synthetic';

export type BackupAvailability = 'none' | 'partial' | 'full' | 'unknown';

export type RiskBand =
  | 'failed'
  | 'critical'
  | 'high'
  | 'moderate'
  | 'low'
  | 'unaffected';

export interface InfrastructureNode {
  node_id: string;
  name: string;
  category: InfrastructureCategory;
  latitude: number | null;
  longitude: number | null;
  x: number | null;
  y: number | null;
  source_id: string;
  source_name: string;
  collected_at: string;
  source_updated_at: string | null;
  data_classification: DataClassification;
  confidence: number;
  criticality: number | null;
  baseline_status: string;
  backup_availability: BackupAvailability;
  backup_duration_hours: number | null;
  capacity: string | null;
  service_reach: number | null;
  recovery_time_assumption: string | null;
  licence: string | null;
  notes: string | null;
}

export interface DependencyEdge {
  edge_id: string;
  source_node_id: string;
  target_node_id: string;
  dependency_type: string;
  relationship_status: RelationshipStatus;
  evidence_source: string;
  confidence: number;
  weight: number;
  rule_description: string | null;
  created_at: string;
}

export interface PopulationArea {
  area_id: string;
  name: string;
  center_lat: number;
  center_lon: number;
  x: number;
  y: number;
  radius: number;
  population_value: number;
  reference_year: number;
  geographic_level: string;
  source_name: string;
  data_classification: DataClassification;
}

export interface NetworkResponse {
  network_name: string;
  nodes: InfrastructureNode[];
  edges: DependencyEdge[];
  population_areas: PopulationArea[];
  safety_disclaimer: string;
  last_updated_at: string;
}

export interface NodeDetailResponse {
  node: InfrastructureNode;
  upstream_dependencies: Array<{
    edge_id: string;
    node_id: string;
    name: string;
    category: InfrastructureCategory;
    dependency_type: string;
    relationship_status: RelationshipStatus;
    evidence_source: string;
    confidence: number;
  }>;
  downstream_dependents: Array<{
    edge_id: string;
    node_id: string;
    name: string;
    category: InfrastructureCategory;
    dependency_type: string;
    relationship_status: RelationshipStatus;
    evidence_source: string;
    confidence: number;
  }>;
  safety_disclaimer: string;
}

export interface SimulationAssumptions {
  weight_dependency: number;
  weight_criticality: number;
  weight_backup: number;
  weight_exposure: number;
  outage_duration_hours: number;
  failure_severity: number;
}

export interface WinterHazardInputs {
  snowfall_intensity: number;
  temperature_c: number;
  wind_speed_kmh: number;
  ice_accumulation: number;
  duration_hours: number;
  preset_id: string | null;
}

export interface WinterExposureResult {
  exposure_score: number;
  state: 'operational' | 'exposed' | 'degraded' | 'failed' | 'protected';
  rule_ids: string[];
  input_values: Record<string, number>;
  explanation: string;
}

export interface RoadAccessibilityResult {
  road_id: string;
  name: string;
  passability: number;
  passability_penalty: number;
  state: string;
  connected_facility_ids: string[];
  rule_ids: string[];
}

export interface FacilityAccessibilityResult {
  node_id: string;
  name: string;
  label: string;
  road_ids: string[];
  minimum_passability: number;
  explanation: string;
}

export interface DependencyPathInfo {
  path_node_ids: string[];
  path_node_names: string[];
  edge_statuses: RelationshipStatus[];
  dependency_types: string[];
  hop_count: number;
}

export interface ImpactedNodeResult {
  node_id: string;
  name: string;
  category: InfrastructureCategory;
  risk_score: number;
  risk_band: RiskBand;
  is_directly_failed: boolean;
  hop_distance: number;
  dependency_paths: DependencyPathInfo[];
  contributing_factors: {
    dependency_impact: number;
    service_criticality: number;
    lack_of_backup: number;
    exposure: number;
    weights_used: Record<string, number>;
  };
  backup_availability: BackupAvailability;
  backup_mitigation_note: string;
  data_classification: DataClassification;
  uncertainty_notes: string[];
  explanation: string;
  winter_exposure: WinterExposureResult | null;
  service_state: string;
  impact_cause: string;
}

export interface RecoveryPriorityItem {
  rank: number;
  node_id: string;
  name: string;
  category: InfrastructureCategory;
  priority_score: number;
  criticality_component: number;
  downstream_support_component: number;
  no_alternative_component: number;
  downstream_count: number;
  service_reach: number | null;
  is_directly_failed: boolean;
  reason: string;
  assumptions: string[];
}

export interface MitigationAction {
  action_type: 'add_backup' | 'harden_node' | 'clear_road';
  target_id: string;
  extra_backup_hours?: number;
  label?: string | null;
}

export interface MitigationImpactSummary {
  applied_mitigations: string[];
  baseline_exposed_population: number;
  mitigated_exposed_population: number;
  residents_protected: number;
  baseline_affected_count: number;
  mitigated_affected_count: number;
  baseline_avg_risk: number;
  mitigated_avg_risk: number;
  risk_reduction_pct: number;
  stabilized_node_names: string[];
  improved_roads: string[];
}

export interface SimulateResponse {
  scenario_name: string;
  failed_node_ids: string[];
  summary: {
    total_nodes: number;
    failed_count: number;
    exposed_count: number;
    degraded_count: number;
    protected_count: number;
    affected_count: number;
    unaffected_count: number;
    critical_risk_count: number;
    high_risk_count: number;
    moderate_risk_count: number;
    low_risk_count: number;
    total_estimated_population_exposed: number;
  };
  impacted_nodes: ImpactedNodeResult[];
  recovery_priorities: RecoveryPriorityItem[];
  assumptions_used: SimulationAssumptions;
  hazard_inputs: WinterHazardInputs;
  road_accessibility: RoadAccessibilityResult[];
  facility_accessibility: FacilityAccessibilityResult[];
  hazard_rule_version: string;
  model_version: string;
  mitigation_summary?: MitigationImpactSummary | null;
  safety_disclaimer: string;
  computed_at_ms: number;
}

export interface CopilotResponse {
  mode: string;
  summary: string;
  parsed_intent: string;
  recommended_actions: string[];
  suggested_mitigations: MitigationAction[];
  simulation: SimulateResponse;
  markdown_report: string;
  safety_disclaimer: string;
}

export interface WeatherCityOption {
  city_id: string;
  city_name: string;
  country: string;
  latitude: number;
  longitude: number;
}

export interface LiveWeatherResponse {
  city_id: string;
  city_name: string;
  country: string;
  latitude: number;
  longitude: number;
  source: string;
  observed_at: string;
  hazard: WinterHazardInputs;
  raw_metrics: Record<string, number>;
}

export interface AuthSession {
  authenticated: boolean;
  email: string;
  display_name: string;
  role: string;
  admin_api_key: string;
  message: string;
}

export interface WorkspaceLoadResponse {
  run: IngestionRun;
  quarantined: QuarantinedRecord[];
  warnings: string[];
  summary: {
    workspace_name: string;
    replace_existing: boolean;
    auto_connected: boolean;
    nodes_loaded: number;
    edges_total: number;
    auto_edges_created: number;
    quarantined_count: number;
  };
  network: NetworkResponse;
}

export interface NodeDelta {
  node_id: string;
  name: string;
  category: InfrastructureCategory;
  scenario_a_band: RiskBand;
  scenario_b_band: RiskBand;
  scenario_a_score: number;
  scenario_b_score: number;
  score_delta: number;
  change_type: string;
}

export interface RankChange {
  node_id: string;
  name: string;
  category: InfrastructureCategory;
  rank_a: number | null;
  rank_b: number | null;
  rank_delta: number | null;
  score_a: number | null;
  score_b: number | null;
}

export interface CompareResponse {
  scenario_a: SimulateResponse;
  scenario_b: SimulateResponse;
  newly_affected: NodeDelta[];
  escalated_nodes: NodeDelta[];
  all_changes: NodeDelta[];
  recovery_rank_changes: RankChange[];
  summary_delta: Record<string, number>;
  narrative_summary: string;
  safety_disclaimer: string;
}

export interface ConnectorInfo {
  connector_id: string;
  display_name: string;
  domain: string;
  method: string;
  integration_type: string;
  is_implemented: boolean;
  default_classification: string;
  licence: string;
  freshness_policy: string;
  status: string;
  last_successful_run: string | null;
  last_run_status: string | null;
  last_records_accepted: number;
  last_records_rejected: number;
  last_error: string | null;
}

export interface IngestionRun {
  run_id: string;
  connector_id: string;
  started_at: string;
  completed_at: string | null;
  status: string;
  records_received: number;
  records_accepted: number;
  records_rejected: number;
  error_summary: string | null;
  raw_artifact_path: string | null;
  notes: string | null;
}

export interface QuarantinedRecord {
  quarantine_id: string;
  run_id: string;
  connector_id: string;
  raw_identifier: string | null;
  rejection_reasons: string[];
  raw_payload: Record<string, unknown>;
  quarantined_at: string;
}

export interface CandidateEdgeSuggestion {
  source_node_id: string;
  source_name: string;
  target_node_id: string;
  target_name: string;
  distance_km: number;
  suggested_dependency_type: string;
  status: string;
  warning: string;
}

export interface DataSourcesResponse {
  connectors: ConnectorInfo[];
  recent_runs: IngestionRun[];
  quarantined_records: QuarantinedRecord[];
  data_quality_summary: {
    total_nodes: number;
    total_edges: number;
    node_classification_counts: Record<string, number>;
    edge_relationship_counts: Record<string, number>;
    nodes_with_unknown_criticality: number;
    nodes_with_unknown_backup: number;
  };
  proximity_candidate_suggestions: CandidateEdgeSuggestion[];
  safety_disclaimer: string;
}
