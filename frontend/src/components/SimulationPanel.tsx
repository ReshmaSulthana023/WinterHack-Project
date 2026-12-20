import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  CloudSnow,
  ListOrdered,
  ShieldCheck,
  SlidersHorizontal,
  Snowflake,
  TrendingUp,
} from 'lucide-react';
import type {
  LiveWeatherResponse,
  MitigationAction,
  SimulateResponse,
  SimulationAssumptions,
  WeatherCityOption,
  WinterHazardInputs,
} from '../types/nexus';
import { CATEGORY_META, formatPopulation } from '../utils/formatting';
import { ClassificationBadge, RiskBandBadge } from './ClassificationBadge';

interface SimulationPanelProps {
  simulation: SimulateResponse | null;
  assumptions: SimulationAssumptions;
  onChangeAssumptions: (next: SimulationAssumptions) => void;
  hazard: WinterHazardInputs;
  onChangeHazard: (next: WinterHazardInputs) => void;
  onSelectNode: (nodeId: string) => void;
  weatherCities: WeatherCityOption[];
  selectedWeatherCity: string;
  onChangeWeatherCity: (cityId: string) => void;
  onSyncLiveWeather: () => void;
  liveWeatherMeta: LiveWeatherResponse | null;
  activeMitigations: MitigationAction[];
  onToggleMitigation: (action: MitigationAction) => void;
  onClearMitigations: () => void;
}

export const SimulationPanel: React.FC<SimulationPanelProps> = ({
  simulation,
  assumptions,
  onChangeAssumptions,
  hazard,
  onChangeHazard,
  onSelectNode,
  weatherCities,
  selectedWeatherCity,
  onChangeWeatherCity,
  onSyncLiveWeather,
  liveWeatherMeta,
  activeMitigations,
  onToggleMitigation,
  onClearMitigations,
}) => {
  const [showAssumptions, setShowAssumptions] = useState(false);
  const [subView, setSubView] = useState<'impact' | 'recovery'>('impact');

  return (
    <>
      <div className="card">
        <div className="card-header">
          <div className="card-title">
            <SlidersHorizontal size={14} color="#fbbf24" />
            Winter Hazard Inputs
          </div>
          {liveWeatherMeta && (
            <span className="badge bg-[#262b32] text-[#fbbf24] border border-[#586370]">
              {liveWeatherMeta.source === 'open-meteo-live' ? 'LIVE METEO' : 'OFFLINE CLIMATE'}
            </span>
          )}
        </div>

        {/* Live Weather City Sync */}
        {weatherCities.length > 0 && (
          <div
            style={{
              display: 'flex',
              gap: 6,
              alignItems: 'center',
              marginBottom: 8,
              padding: 6,
              borderRadius: 6,
              background: '#262b32',
              border: '1px solid #434b56',
            }}
          >
            <CloudSnow size={14} color="#fbbf24" className="shrink-0" />
            <select
              value={selectedWeatherCity}
              onChange={(e) => onChangeWeatherCity(e.target.value)}
              aria-label="Select live weather city"
              style={{
                flex: 1,
                background: '#21252b',
                color: '#eceff4',
                border: '1px solid #4c5563',
                borderRadius: 5,
                padding: '3px 6px',
                fontSize: 11,
              }}
            >
              {weatherCities.map((c) => (
                <option key={c.city_id} value={c.city_id}>
                  {c.city_name} ({c.country})
                </option>
              ))}
            </select>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={onSyncLiveWeather}
              title="Fetch live winter weather from Open-Meteo (with offline fallback)"
            >
              Sync Weather
            </button>
          </div>
        )}

        <div style={{ display: 'grid', gap: 9, fontSize: 11.5, marginTop: 4 }}>
          {[
            ['snowfall_intensity', 'Snowfall', '% intensity', 0, 100],
            ['wind_speed_kmh', 'Wind', 'km/h', 0, 200],
            ['ice_accumulation', 'Ice accumulation', '% severity', 0, 100],
          ].map(([key, label, unit, min, max]) => (
            <label key={String(key)}>
              <span style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>{label}</span>
                <strong>{Number(hazard[key as keyof WinterHazardInputs])} {unit}</strong>
              </span>
              <input
                type="range"
                min={Number(min)}
                max={Number(max)}
                value={Number(hazard[key as keyof WinterHazardInputs])}
                onChange={(e) => onChangeHazard({ ...hazard, [key]: Number(e.target.value), preset_id: null })}
                style={{ width: '100%' }}
              />
            </label>
          ))}
          <label>
            <span style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Temperature</span><strong>{hazard.temperature_c} °C</strong>
            </span>
            <input type="range" min={-50} max={50} value={hazard.temperature_c}
              onChange={(e) => onChangeHazard({ ...hazard, temperature_c: Number(e.target.value), preset_id: null })}
              style={{ width: '100%' }} />
          </label>
          <label>
            <span style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Event duration</span><strong>{hazard.duration_hours} hours</strong>
            </span>
            <select value={hazard.duration_hours}
              onChange={(e) => onChangeHazard({ ...hazard, duration_hours: Number(e.target.value), preset_id: null })}
              style={{ width: '100%', background: '#21252b', color: '#eceff4', border: '1px solid #4c5563', borderRadius: 6, padding: 5 }}>
              {[1, 3, 6, 12, 24].map((h) => <option key={h} value={h}>{h} hours</option>)}
            </select>
          </label>
        </div>
      </div>
      {/* Configurable Assumptions Drawer (Section 9.1 & 9.2) */}
      <div className="card">
        <button
          type="button"
          onClick={() => setShowAssumptions((v) => !v)}
          style={{
            width: '100%',
            background: 'none',
            border: 'none',
            color: '#eceff4',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            cursor: 'pointer',
            padding: 0,
            fontSize: 12.5,
            fontWeight: 700,
          }}
        >
          <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <SlidersHorizontal size={14} color="#fbbf24" />
            Model Assumptions ({assumptions.outage_duration_hours}h outage •{' '}
            {Math.round(assumptions.failure_severity * 100)}% severity)
          </span>
          {showAssumptions ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
        </button>

        {showAssumptions && (
          <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 8, fontSize: 11.5 }}>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 2 }}>
                <span>Simulated Outage Duration</span>
                <strong>{assumptions.outage_duration_hours} hours</strong>
              </div>
              <input
                type="range"
                min={2}
                max={48}
                step={2}
                value={assumptions.outage_duration_hours}
                onChange={(e) =>
                  onChangeAssumptions({
                    ...assumptions,
                    outage_duration_hours: Number(e.target.value),
                  })
                }
                style={{ width: '100%' }}
              />
            </div>

            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 2 }}>
                <span>Failure Severity</span>
                <strong>{Math.round(assumptions.failure_severity * 100)}%</strong>
              </div>
              <input
                type="range"
                min={0.3}
                max={1.0}
                step={0.1}
                value={assumptions.failure_severity}
                onChange={(e) =>
                  onChangeAssumptions({
                    ...assumptions,
                    failure_severity: Number(e.target.value),
                  })
                }
                style={{ width: '100%' }}
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, fontSize: 11 }}>
              <label>
                Dependency Weight ({assumptions.weight_dependency.toFixed(2)})
                <input
                  type="range"
                  min={0.05}
                  max={0.7}
                  step={0.05}
                  value={assumptions.weight_dependency}
                  onChange={(e) =>
                    onChangeAssumptions({
                      ...assumptions,
                      weight_dependency: Number(e.target.value),
                    })
                  }
                  style={{ width: '100%' }}
                />
              </label>
              <label>
                Criticality Weight ({assumptions.weight_criticality.toFixed(2)})
                <input
                  type="range"
                  min={0.05}
                  max={0.7}
                  step={0.05}
                  value={assumptions.weight_criticality}
                  onChange={(e) =>
                    onChangeAssumptions({
                      ...assumptions,
                      weight_criticality: Number(e.target.value),
                    })
                  }
                  style={{ width: '100%' }}
                />
              </label>
              <label>
                Lack-of-Backup Weight ({assumptions.weight_backup.toFixed(2)})
                <input
                  type="range"
                  min={0.05}
                  max={0.7}
                  step={0.05}
                  value={assumptions.weight_backup}
                  onChange={(e) =>
                    onChangeAssumptions({
                      ...assumptions,
                      weight_backup: Number(e.target.value),
                    })
                  }
                  style={{ width: '100%' }}
                />
              </label>
              <label>
                Exposure Weight ({assumptions.weight_exposure.toFixed(2)})
                <input
                  type="range"
                  min={0.05}
                  max={0.7}
                  step={0.05}
                  value={assumptions.weight_exposure}
                  onChange={(e) =>
                    onChangeAssumptions({
                      ...assumptions,
                      weight_exposure: Number(e.target.value),
                    })
                  }
                  style={{ width: '100%' }}
                />
              </label>
            </div>
            <div style={{ fontSize: 10.5, color: '#64748b' }}>
              Formula: Risk = w_dep×Dependency + w_crit×Criticality + w_backup×LackOfBackup + w_exp×Exposure
              (automatically normalized). Prototype weights, not empirical probabilities.
            </div>
          </div>
        )}
      </div>

      {!simulation ? (
        <div className="card">
          <div className="card-title">
            <TrendingUp size={14} color="#fbbf24" />
            Ready to Simulate
          </div>
          <p style={{ fontSize: 12, color: '#9aa5b1', margin: '6px 0 0' }}>
            Use <strong>Scenario Presets</strong> on the left or select any facility node and
            click <strong>Simulate Failure</strong> to trace cascading service impacts,
            transparent risk scores, and recovery priority rankings.
          </p>
        </div>
      ) : (
        <>
          {simulation.mitigation_summary && (
            <div
              className="card"
              style={{
                borderColor: '#059669',
                background: '#1f3b31',
              }}
            >
              <div className="card-header">
                <div className="card-title" style={{ color: '#6ee7b7' }}>
                  <ShieldCheck size={14} color="#34d399" />
                  Mitigation ROI (Before vs After)
                </div>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={onClearMitigations}
                >
                  Clear ({activeMitigations.length})
                </button>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 6 }}>
                <div className="kpi-box">
                  <div className="kpi-val" style={{ color: '#6ee7b7', fontSize: 15 }}>
                    {formatPopulation(simulation.mitigation_summary.residents_protected)}
                  </div>
                  <div className="kpi-lbl">Residents Protected</div>
                </div>
                <div className="kpi-box">
                  <div className="kpi-val" style={{ color: '#fbbf24', fontSize: 15 }}>
                    -{simulation.mitigation_summary.risk_reduction_pct.toFixed(1)}%
                  </div>
                  <div className="kpi-lbl">
                    Avg Risk ({simulation.mitigation_summary.baseline_avg_risk} →{' '}
                    {simulation.mitigation_summary.mitigated_avg_risk})
                  </div>
                </div>
              </div>
              {simulation.mitigation_summary.stabilized_node_names.length > 0 && (
                <div style={{ fontSize: 10.5, color: '#a7f3d0', marginBottom: 3 }}>
                  <strong>Stabilized:</strong>{' '}
                  {simulation.mitigation_summary.stabilized_node_names.join(', ')}
                </div>
              )}
              {simulation.mitigation_summary.improved_roads.length > 0 && (
                <div style={{ fontSize: 10.5, color: '#fde68a' }}>
                  <strong>Cleared Routes:</strong>{' '}
                  {simulation.mitigation_summary.improved_roads.join(' • ')}
                </div>
              )}
            </div>
          )}

          {/* Summary KPI Grid (FR-11) */}
          <div className="kpi-grid">
            <div className="kpi-box">
              <div className="kpi-val" style={{ color: '#fca5a5' }}>
                {simulation.summary.failed_count}
              </div>
              <div className="kpi-lbl">Failed</div>
            </div>
            <div className="kpi-box">
              <div className="kpi-val" style={{ color: '#fdba74' }}>
                {simulation.summary.affected_count}
              </div>
              <div className="kpi-lbl">Affected</div>
            </div>
            <div className="kpi-box">
              <div className="kpi-val" style={{ color: '#6ee7b7' }}>
                {simulation.summary.unaffected_count}
              </div>
              <div className="kpi-lbl">Unaffected</div>
            </div>
            <div className="kpi-box">
              <div className="kpi-val" style={{ color: '#f87171' }}>
                {simulation.summary.critical_risk_count + simulation.summary.high_risk_count}
              </div>
              <div className="kpi-lbl">Crit / High</div>
            </div>
          </div>

          {/* Sub-tabs: Impact & Risk vs Recovery Ranking */}
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              type="button"
              className={`chip ${subView === 'impact' ? 'active' : ''}`}
              onClick={() => setSubView('impact')}
            >
              <TrendingUp size={12} />
              Impacted Services &amp; Risk ({simulation.summary.failed_count + simulation.summary.affected_count})
            </button>
            <button
              type="button"
              className={`chip ${subView === 'recovery' ? 'active' : ''}`}
              onClick={() => setSubView('recovery')}
            >
              <ListOrdered size={12} />
              Recovery Priority Ranking ({simulation.recovery_priorities.length})
            </button>
          </div>

          {subView === 'impact' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {simulation.road_accessibility.length > 0 && (
                <div className="card">
                  <div className="card-title">Modelled Road Accessibility</div>
                  {simulation.road_accessibility.map((road) => {
                    const isPlowed = activeMitigations.some(
                      (m) => m.action_type === 'clear_road' && m.target_id === road.road_id,
                    );
                    return (
                      <div
                        key={road.road_id}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: 8,
                          fontSize: 11,
                          padding: '5px 0',
                          borderTop: '1px solid #434b56',
                        }}
                      >
                        <div>
                          <div style={{ color: '#eceff4', fontWeight: 600 }}>{road.name}</div>
                          <strong
                            style={{
                              color:
                                road.state === 'Severely Reduced'
                                  ? '#fca5a5'
                                  : road.state === 'Reduced'
                                    ? '#fcd34d'
                                    : '#6ee7b7',
                            }}
                          >
                            {road.state} • {road.passability}/100
                          </strong>
                        </div>
                        <button
                          type="button"
                          className={`btn btn-sm ${isPlowed ? 'btn-primary' : ''}`}
                          onClick={() =>
                            onToggleMitigation({
                              action_type: 'clear_road',
                              target_id: road.road_id,
                              label: `Snowplow & Salt ${road.name}`,
                            })
                          }
                          title="Test snowplow & salting dispatch"
                        >
                          <Snowflake size={11} />
                          {isPlowed ? 'Plowed' : 'Plow Road'}
                        </button>
                      </div>
                    );
                  })}
                  <div style={{ color: '#9aa5b1', fontSize: 10, marginTop: 5 }}>Graph-based scenario estimate, not live road status or travel ETA.</div>
                </div>
              )}
              {simulation.impacted_nodes
                .filter((item) => item.risk_band !== 'unaffected')
                .slice(0, 80)
                .map((item) => {
                  const catMeta = CATEGORY_META[item.category];
                  return (
                    <div
                      key={item.node_id}
                      className="card"
                      style={{ cursor: 'pointer', padding: 10 }}
                      onClick={() => onSelectNode(item.node_id)}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <strong style={{ fontSize: 12.5 }}>{item.name}</strong>
                          <span style={{ fontSize: 10.5, color: catMeta.color }}>
                            {catMeta.label}
                          </span>
                          <ClassificationBadge classification={item.data_classification} />
                        </div>
                        <RiskBandBadge band={item.risk_band} score={item.risk_score} />
                      </div>

                      <p style={{ fontSize: 11.5, color: '#cbd2d9', margin: '6px 0' }}>
                        {item.explanation}
                      </p>

                      {/* Dependency Path Pill (Acceptance Criteria #4) */}
                      {item.dependency_paths.length > 0 && (
                        <div
                          style={{
                            fontSize: 10.5,
                            color: '#cbd2d9',
                            background: '#262b32',
                            border: '1px solid #434b56',
                            padding: '5px 7px',
                            borderRadius: 6,
                            marginBottom: 7,
                          }}
                        >
                          <strong style={{ color: '#eceff4' }}>Causal Path: </strong>
                          {item.dependency_paths[0].path_node_names.join(' → ')} (
                          {item.dependency_paths[0].edge_statuses.join(', ')})
                        </div>
                      )}

                      {/* 4-Factor Breakdown Bars (FR-06) */}
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, fontSize: 10 }}>
                        <div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', color: '#9aa5b1' }}>
                            <span>Dep. Impact</span>
                            <span>{item.contributing_factors.dependency_impact}</span>
                          </div>
                          <div className="factor-bar-track">
                            <div
                              className="factor-bar-fill"
                              style={{
                                width: `${item.contributing_factors.dependency_impact}%`,
                                background: '#f59e0b',
                              }}
                            />
                          </div>
                        </div>
                        <div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', color: '#9aa5b1' }}>
                            <span>Criticality</span>
                            <span>{item.contributing_factors.service_criticality}</span>
                          </div>
                          <div className="factor-bar-track">
                            <div
                              className="factor-bar-fill"
                              style={{
                                width: `${item.contributing_factors.service_criticality}%`,
                                background: '#60a5fa',
                              }}
                            />
                          </div>
                        </div>
                        <div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', color: '#9aa5b1' }}>
                            <span>Lack of Backup</span>
                            <span>{item.contributing_factors.lack_of_backup}</span>
                          </div>
                          <div className="factor-bar-track">
                            <div
                              className="factor-bar-fill"
                              style={{
                                width: `${item.contributing_factors.lack_of_backup}%`,
                                background: '#f43f5e',
                              }}
                            />
                          </div>
                        </div>
                        <div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', color: '#9aa5b1' }}>
                            <span>Exposure</span>
                            <span>{item.contributing_factors.exposure}</span>
                          </div>
                          <div className="factor-bar-track">
                            <div
                              className="factor-bar-fill"
                              style={{
                                width: `${item.contributing_factors.exposure}%`,
                                background: '#a78bfa',
                              }}
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
            </div>
          )}

          {subView === 'recovery' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ fontSize: 11, color: '#9aa5b1' }}>
                Recovery candidates ranked by Service Criticality (40%), Downstream Support Reach (40%),
                and Lack of Alternatives (20%) + root-failure anchor boost.
              </div>
              {simulation.recovery_priorities.slice(0, 80).map((rec) => (
                <div
                  key={rec.node_id}
                  className="card"
                  style={{ cursor: 'pointer', padding: 10 }}
                  onClick={() => onSelectNode(rec.node_id)}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span
                        className="badge"
                        style={{
                          background: rec.rank <= 2 ? '#362d1b' : '#262b32',
                          color: rec.rank <= 2 ? '#fbbf24' : '#cbd2d9',
                          border: rec.rank <= 2 ? '1px solid #926114' : '1px solid #4c5563',
                        }}
                      >
                        #{rec.rank}
                      </span>
                      <strong style={{ fontSize: 12.5, color: '#eceff4' }}>{rec.name}</strong>
                    </div>
                    <span className="mono" style={{ fontSize: 12, fontWeight: 800, color: '#fbbf24' }}>
                      {rec.priority_score.toFixed(1)} pts
                    </span>
                  </div>
                  <p style={{ fontSize: 11.5, color: '#cbd2d9', margin: '5px 0' }}>
                    {rec.reason}
                  </p>
                  <div style={{ fontSize: 10.5, color: '#9aa5b1', display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                    <span>Crit: {rec.criticality_component}</span>
                    <span>Downstream: {rec.downstream_count} nodes ({rec.downstream_support_component})</span>
                    <span>No-Alt: {rec.no_alternative_component}</span>
                    <span>Reach: {formatPopulation(rec.service_reach)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </>
  );
};
