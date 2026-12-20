import React, { useState } from 'react';
import { ArrowRight, GitCompare, Play } from 'lucide-react';
import type {
  CompareResponse,
  InfrastructureNode,
  SimulationAssumptions,
} from '../types/nexus';
import { RiskBandBadge } from './ClassificationBadge';

interface ComparisonPanelProps {
  nodes: InfrastructureNode[];
  assumptions: SimulationAssumptions;
  activeFailedIds: string[];
  comparison: CompareResponse | null;
  isLoading: boolean;
  onRunCompare: (scenarioAIds: string[], scenarioBIds: string[]) => void;
}

export const ComparisonPanel: React.FC<ComparisonPanelProps> = ({
  nodes,
  assumptions,
  activeFailedIds,
  comparison,
  isLoading,
  onRunCompare,
}) => {
  const [scenarioAIds, setScenarioAIds] = useState<string[]>(['elec-substation-a']);
  const [scenarioBIds, setScenarioBIds] = useState<string[]>([
    'elec-substation-a',
    'tel-mobile-tower-b',
  ]);

  const toggleInList = (
    setList: React.Dispatch<React.SetStateAction<string[]>>,
    nodeId: string,
  ) => {
    setList((prev) =>
      prev.includes(nodeId)
        ? prev.length > 1
          ? prev.filter((id) => id !== nodeId)
          : prev
        : [...prev, nodeId],
    );
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="card">
        <div className="card-header">
          <div className="card-title">
            <GitCompare size={14} color="#38bdf8" />
            Configure Scenario A vs Scenario B
          </div>
          {activeFailedIds.length > 0 && (
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setScenarioBIds(activeFailedIds)}
            >
              Use Current Active as B
            </button>
          )}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, fontSize: 11 }}>
          <div>
            <div style={{ fontWeight: 700, color: '#cbd5e1', marginBottom: 4 }}>
              Scenario A Failures ({scenarioAIds.length})
            </div>
            <div
              style={{
                maxHeight: 120,
                overflowY: 'auto',
                display: 'flex',
                flexDirection: 'column',
                gap: 3,
                background: 'rgba(15,23,42,0.6)',
                padding: 6,
                borderRadius: 6,
              }}
            >
              {nodes.map((n) => (
                <label
                  key={`a-${n.node_id}`}
                  style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}
                >
                  <input
                    type="checkbox"
                    checked={scenarioAIds.includes(n.node_id)}
                    onChange={() => toggleInList(setScenarioAIds, n.node_id)}
                  />
                  <span>{n.name}</span>
                </label>
              ))}
            </div>
          </div>

          <div>
            <div style={{ fontWeight: 700, color: '#cbd5e1', marginBottom: 4 }}>
              Scenario B Failures ({scenarioBIds.length})
            </div>
            <div
              style={{
                maxHeight: 120,
                overflowY: 'auto',
                display: 'flex',
                flexDirection: 'column',
                gap: 3,
                background: 'rgba(15,23,42,0.6)',
                padding: 6,
                borderRadius: 6,
              }}
            >
              {nodes.map((n) => (
                <label
                  key={`b-${n.node_id}`}
                  style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}
                >
                  <input
                    type="checkbox"
                    checked={scenarioBIds.includes(n.node_id)}
                    onChange={() => toggleInList(setScenarioBIds, n.node_id)}
                  />
                  <span>{n.name}</span>
                </label>
              ))}
            </div>
          </div>
        </div>

        <div style={{ marginTop: 10, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontSize: 11, color: '#64748b' }}>
            Evaluated under {assumptions.outage_duration_hours}h outage assumption
          </span>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={isLoading}
            onClick={() => onRunCompare(scenarioAIds, scenarioBIds)}
          >
            <Play size={12} />
            Recalculate &amp; Compare
          </button>
        </div>
      </div>

      {comparison && (
        <>
          <div className="card">
            <div className="card-title" style={{ marginBottom: 6 }}>
              Comparison Summary
            </div>
            <p style={{ fontSize: 12, color: '#cbd5e1', margin: '0 0 10px' }}>
              {comparison.narrative_summary}
            </p>
            <div className="kpi-grid">
              <div className="kpi-box">
                <div className="kpi-val" style={{ color: '#fca5a5' }}>
                  {comparison.summary_delta.failed_delta >= 0 ? '+' : ''}
                  {comparison.summary_delta.failed_delta}
                </div>
                <div className="kpi-lbl">Failed Δ</div>
              </div>
              <div className="kpi-box">
                <div className="kpi-val" style={{ color: '#fb923c' }}>
                  {comparison.summary_delta.affected_delta >= 0 ? '+' : ''}
                  {comparison.summary_delta.affected_delta}
                </div>
                <div className="kpi-lbl">Affected Δ</div>
              </div>
              <div className="kpi-box">
                <div className="kpi-val" style={{ color: '#f87171' }}>
                  {comparison.summary_delta.critical_delta >= 0 ? '+' : ''}
                  {comparison.summary_delta.critical_delta}
                </div>
                <div className="kpi-lbl">Critical Δ</div>
              </div>
              <div className="kpi-box">
                <div className="kpi-val" style={{ color: '#facc15' }}>
                  {comparison.summary_delta.high_delta >= 0 ? '+' : ''}
                  {comparison.summary_delta.high_delta}
                </div>
                <div className="kpi-lbl">High Risk Δ</div>
              </div>
            </div>
          </div>

          <div className="card">
            <div className="card-title" style={{ marginBottom: 6 }}>
              Changed &amp; Escalated Nodes ({comparison.all_changes.length})
            </div>
            {comparison.all_changes.length === 0 ? (
              <div style={{ fontSize: 11.5, color: '#94a3b8' }}>
                No risk score changes between Scenario A and Scenario B.
              </div>
            ) : (
              <table className="table-compact">
                <thead>
                  <tr>
                    <th>Asset</th>
                    <th>Scenario A</th>
                    <th />
                    <th>Scenario B</th>
                    <th>Δ Score</th>
                  </tr>
                </thead>
                <tbody>
                  {comparison.all_changes.map((d) => (
                    <tr key={d.node_id}>
                      <td>
                        <div style={{ fontWeight: 600 }}>{d.name}</div>
                        <div style={{ fontSize: 9.5, color: '#94a3b8', textTransform: 'uppercase' }}>
                          {d.change_type.replace('_', ' ')}
                        </div>
                      </td>
                      <td>
                        <RiskBandBadge band={d.scenario_a_band} score={d.scenario_a_score} />
                      </td>
                      <td>
                        <ArrowRight size={12} color="#64748b" />
                      </td>
                      <td>
                        <RiskBandBadge band={d.scenario_b_band} score={d.scenario_b_score} />
                      </td>
                      <td
                        className="mono"
                        style={{
                          fontWeight: 700,
                          color: d.score_delta > 0 ? '#f87171' : '#34d399',
                        }}
                      >
                        {d.score_delta > 0 ? `+${d.score_delta.toFixed(1)}` : d.score_delta.toFixed(1)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          <div className="card">
            <div className="card-title" style={{ marginBottom: 6 }}>
              Recovery Priority Ranking Changes
            </div>
            <table className="table-compact">
              <thead>
                <tr>
                  <th>Service</th>
                  <th>Rank A</th>
                  <th>Rank B</th>
                  <th>Shift</th>
                </tr>
              </thead>
              <tbody>
                {comparison.recovery_rank_changes.slice(0, 10).map((rc) => (
                  <tr key={rc.node_id}>
                    <td style={{ fontWeight: 600 }}>{rc.name}</td>
                    <td className="mono">{rc.rank_a ? `#${rc.rank_a}` : '—'}</td>
                    <td className="mono">{rc.rank_b ? `#${rc.rank_b}` : '—'}</td>
                    <td className="mono">
                      {rc.rank_delta === null ? (
                        <span style={{ color: '#38bdf8' }}>NEW</span>
                      ) : rc.rank_delta > 0 ? (
                        <span style={{ color: '#f87171' }}>▲ {rc.rank_delta}</span>
                      ) : rc.rank_delta < 0 ? (
                        <span style={{ color: '#34d399' }}>▼ {Math.abs(rc.rank_delta)}</span>
                      ) : (
                        <span style={{ color: '#64748b' }}>=</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
};
