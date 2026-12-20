import React, { useMemo } from 'react';
import {
  AlertTriangle,
  BarChart3,
  ListOrdered,
  Play,
  ShieldAlert,
} from 'lucide-react';
import type {
  InfrastructureCategory,
  InfrastructureNode,
  RiskBand,
  SimulateResponse,
} from '../types/nexus';
import { CATEGORY_META, RISK_BAND_META } from '../utils/formatting';
import { RiskBandBadge } from './ClassificationBadge';

interface RiskAnalysisDashboardProps {
  nodes: InfrastructureNode[];
  simulation: SimulateResponse | null;
  onRunDemoScenarioA: () => void;
  onInspectNodeIn3D: (nodeId: string) => void;
}

const CATEGORIES: InfrastructureCategory[] = [
  'electricity',
  'healthcare',
  'telecom',
  'water',
  'transport',
];

export const RiskAnalysisDashboard: React.FC<RiskAnalysisDashboardProps> = ({
  nodes,
  simulation,
  onRunDemoScenarioA,
  onInspectNodeIn3D,
}) => {
  const stats = useMemo(() => {
    if (!simulation) return null;
    const impacted = simulation.impacted_nodes.filter(
      (n) => n.risk_band !== 'unaffected',
    );
    const affectedDomains = new Set(impacted.map((n) => n.category));
    const avgRisk =
      impacted.length > 0
        ? impacted.reduce((acc, cur) => acc + cur.risk_score, 0) / impacted.length
        : 0;

    const bandDistribution: Array<{ band: RiskBand; count: number }> = [
      { band: 'failed', count: simulation.summary.failed_count },
      { band: 'critical', count: simulation.summary.critical_risk_count },
      { band: 'high', count: simulation.summary.high_risk_count },
      { band: 'moderate', count: simulation.summary.moderate_risk_count },
      { band: 'low', count: simulation.summary.low_risk_count },
      { band: 'unaffected', count: simulation.summary.unaffected_count },
    ];

    const domainScores = CATEGORIES.map((cat) => {
      const catItems = simulation.impacted_nodes.filter((n) => n.category === cat);
      const maxScore = catItems.length
        ? Math.max(...catItems.map((n) => n.risk_score))
        : 0;
      const avgDomainScore = catItems.length
        ? catItems.reduce((sum, n) => sum + n.risk_score, 0) / catItems.length
        : 0;
      const impactedCount = catItems.filter((n) => n.risk_band !== 'unaffected').length;
      const affectedRatio = catItems.length ? impactedCount / catItems.length : 0;
      return {
        category: cat,
        maxScore,
        avgDomainScore,
        impactedCount,
        affectedRatio,
        totalCount: catItems.length,
      };
    }).sort(
      (a, b) =>
        b.maxScore - a.maxScore ||
        b.affectedRatio - a.affectedRatio ||
        b.impactedCount - a.impactedCount ||
        b.avgDomainScore - a.avgDomainScore,
    );

    return {
      affectedDomainsCount: affectedDomains.size,
      avgRisk,
      bandDistribution,
      domainScores,
    };
  }, [simulation]);

  if (!simulation || !stats) {
    return (
      <div className="p-6 max-w-4xl mx-auto">
        <div className="card p-6 text-center">
          <BarChart3 size={30} className="text-[#fbbf24] mx-auto mb-3" />
          <h2 className="text-base font-bold text-[#eceff4]">
            No Active Failure Simulation
          </h2>
          <p className="text-xs text-[#9aa5b1] mt-1.5 max-w-lg mx-auto">
            Select any facility in the 3D City or run Scenario A to
            calculate relative risk scores, domain exposure, factor breakdowns, and recovery
            priority rankings.
          </p>
          <button
            type="button"
            className="btn btn-primary mt-4"
            onClick={onRunDemoScenarioA}
          >
            <Play size={13} />
            Run Scenario A Failure Simulation
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="p-5 max-w-7xl mx-auto flex flex-col gap-4 overflow-y-auto h-full">
      {/* Prototype Estimate Notice */}
      <div className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-md bg-[#362d1b] border border-[#926114] text-[#fcd34d] text-xs">
        <AlertTriangle size={15} className="text-[#fbbf24] shrink-0" />
        <span>
          <strong>Relative Simulation Estimates:</strong> All scores (0–100) are weighted
          prototype indicators calculated from graph topology and modeled assumptions—not
          empirical failure probabilities or engineering assessments.
        </span>
      </div>

      {/* Top KPI Row */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <div className="kpi-box">
          <div className="kpi-lbl">Overall Impacted Avg Risk</div>
          <div className="kpi-val text-[#fbbf24]">{stats.avgRisk.toFixed(1)} / 100</div>
        </div>
        <div className="kpi-box">
          <div className="kpi-lbl">Total Facilities</div>
          <div className="kpi-val text-[#eceff4]">{nodes.length}</div>
        </div>
        <div className="kpi-box">
          <div className="kpi-lbl">Failed Facilities</div>
          <div className="kpi-val text-[#fca5a5]">{simulation.summary.failed_count}</div>
        </div>
        <div className="kpi-box">
          <div className="kpi-lbl">Affected Facilities</div>
          <div className="kpi-val text-[#fdba74]">{simulation.summary.affected_count}</div>
        </div>
        <div className="kpi-box">
          <div className="kpi-lbl">Affected Domains</div>
          <div className="kpi-val text-[#fcd34d]">{stats.affectedDomainsCount} / 5</div>
        </div>
      </div>

      {/* Interactive Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Risk Distribution Bar Chart */}
        <div className="card">
          <div className="card-header">
            <div className="card-title">
              <BarChart3 size={14} className="text-[#fbbf24]" />
              Risk Distribution by Severity Band
            </div>
            <span className="text-[11px] text-[#9aa5b1]">
              {simulation.scenario_name}
            </span>
          </div>
          <div className="flex flex-col gap-2.5 mt-2">
            {stats.bandDistribution.map((row) => {
              const meta = RISK_BAND_META[row.band];
              const pct = Math.round((row.count / Math.max(1, nodes.length)) * 100);
              return (
                <div key={row.band} className="text-xs">
                  <div className="flex justify-between mb-1">
                    <span className="font-semibold" style={{ color: meta.color }}>
                      {meta.label}
                    </span>
                    <span className="mono text-[#cbd2d9]">
                      {row.count} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-[#1f242a] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${pct}%`,
                        background: meta.border,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Domain Impact Chart */}
        <div className="card">
          <div className="card-header">
            <div className="card-title">
              <ShieldAlert size={14} className="text-[#fdba74]" />
              Domain Peak Risk &amp; Exposure
            </div>
            <span className="text-[11px] text-[#9aa5b1]">
              Outage: {simulation.assumptions_used.outage_duration_hours}h
            </span>
          </div>
          <div className="flex flex-col gap-3 mt-2">
            {stats.domainScores.map((d) => {
              const cat = CATEGORY_META[d.category];
              return (
                <div key={d.category} className="text-xs">
                  <div className="flex justify-between mb-1">
                    <span className="font-semibold flex items-center gap-1.5">
                      <span
                        className="w-2 h-2 rounded-full"
                        style={{ background: cat.color }}
                      />
                      {cat.label}
                    </span>
                    <span className="mono text-[#cbd2d9]">
                      {d.impactedCount}/{d.totalCount} affected • Peak {d.maxScore.toFixed(1)}
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-[#1f242a] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${Math.min(100, d.maxScore)}%`,
                        background: cat.color,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Risk Formula Transparency + Recovery Ranking Table */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="card">
          <div className="card-title mb-2">
            Risk Score Calculation &amp; Contributing Factors
          </div>
          <p className="text-xs text-[#cbd2d9] mb-3">
            Formula:{' '}
            <code className="mono text-[#fbbf24] bg-[#21252b] border border-[#4c5563] px-1.5 py-0.5 rounded">
              Risk = {simulation.assumptions_used.weight_dependency.toFixed(2)}×Dep +{' '}
              {simulation.assumptions_used.weight_criticality.toFixed(2)}×Crit +{' '}
              {simulation.assumptions_used.weight_backup.toFixed(2)}×LackBackup +{' '}
              {simulation.assumptions_used.weight_exposure.toFixed(2)}×Exposure
            </code>
          </p>
          <div className="overflow-x-auto">
            <table className="table-compact">
              <thead>
                <tr>
                  <th>Facility</th>
                  <th>Band</th>
                  <th>Dep</th>
                  <th>Crit</th>
                  <th>Backup</th>
                  <th>Exp</th>
                </tr>
              </thead>
              <tbody>
                {simulation.impacted_nodes
                  .filter((n) => n.risk_band !== 'unaffected')
                  .slice(0, 100)
                  .map((n) => (
                    <tr
                      key={n.node_id}
                      className="hover:bg-[#38404a] cursor-pointer"
                      onClick={() => onInspectNodeIn3D(n.node_id)}
                    >
                      <td className="font-semibold text-[#eceff4]">{n.name}</td>
                      <td>
                        <RiskBandBadge band={n.risk_band} score={n.risk_score} />
                      </td>
                      <td className="mono">{n.contributing_factors.dependency_impact}</td>
                      <td className="mono">{n.contributing_factors.service_criticality}</td>
                      <td className="mono">{n.contributing_factors.lack_of_backup}</td>
                      <td className="mono">{n.contributing_factors.exposure}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card">
          <div className="card-title mb-2">
            <ListOrdered size={14} className="text-[#fbbf24]" />
            Recommended Recovery Priority Ranking
          </div>
          <div className="flex flex-col gap-2 max-h-96 overflow-y-auto pr-1">
            {simulation.recovery_priorities.slice(0, 100).map((rec) => (
              <div
                key={rec.node_id}
                onClick={() => onInspectNodeIn3D(rec.node_id)}
                className="p-2.5 rounded-md bg-[#262b32] border border-[#434b56] hover:border-[#d97706] cursor-pointer transition"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="badge bg-[#21252b] text-[#fbbf24] border border-[#586370]">
                      #{rec.rank}
                    </span>
                    <span className="text-xs font-bold text-[#eceff4]">{rec.name}</span>
                  </div>
                  <span className="mono text-xs font-bold text-[#fbbf24]">
                    {rec.priority_score.toFixed(1)} pts
                  </span>
                </div>
                <p className="text-[11.5px] text-[#cbd2d9] mt-1">{rec.reason}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
