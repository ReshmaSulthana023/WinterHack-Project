import React, { useEffect, useMemo, useState } from 'react';
import { GitCompare, Play, Plus, RotateCcw, Search, Trash2, X } from 'lucide-react';
import type {
  ImpactedNodeResult,
  InfrastructureNode,
  RiskBand,
  SimulateResponse,
  SimulationAssumptions,
  WinterHazardInputs,
} from '../types/nexus';
import type { DatasetScenarioCandidate } from '../utils/datasetScenarios';
import { formatPopulation } from '../utils/formatting';
import { RiskBandBadge } from './ClassificationBadge';

export interface MultiScenarioResult {
  id: string;
  label: string;
  failedNodeIds: string[];
  simulation: SimulateResponse;
}

interface ComparisonPanelProps {
  nodes: InfrastructureNode[];
  networkName?: string;
  assumptions: SimulationAssumptions;
  hazard: WinterHazardInputs;
  activeFailedIds: string[];
  results: MultiScenarioResult[] | null;
  isLoading: boolean;
  onRunCompare: (scenarios: DatasetScenarioCandidate[]) => void;
  onClearResults: () => void;
}

const BAND_SEVERITY_ORDER: Record<RiskBand, number> = {
  unaffected: 0,
  low: 1,
  moderate: 2,
  high: 3,
  critical: 4,
  failed: 5,
};

function nextScenarioLabel(index: number): string {
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const letter = index < letters.length ? letters[index] : String(index + 1);
  return `Scenario ${letter}`;
}

export const ComparisonPanel: React.FC<ComparisonPanelProps> = ({
  nodes,
  networkName,
  assumptions,
  hazard,
  activeFailedIds,
  results,
  isLoading,
  onRunCompare,
  onClearResults,
}) => {
  // Scenario selection starts completely empty — no default pre-populated scenarios
  const [scenarios, setScenarios] = useState<DatasetScenarioCandidate[]>([]);
  const [searchByScenario, setSearchByScenario] = useState<Record<string, string>>({});

  // Add Scenario popup dialog state
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [draftLabel, setDraftLabel] = useState('');
  const [draftSelectedIds, setDraftSelectedIds] = useState<string[]>([]);
  const [draftSearch, setDraftSearch] = useState('');

  // Reset scenarios cleanly whenever the uploaded/active dataset changes
  const datasetSignature = useMemo(
    () => nodes.map((n) => n.node_id).join('|'),
    [nodes],
  );

  useEffect(() => {
    setScenarios([]);
    setSearchByScenario({});
    setAddModalOpen(false);
    onClearResults();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [datasetSignature]);

  const openAddScenarioModal = () => {
    setDraftLabel(nextScenarioLabel(scenarios.length));
    setDraftSelectedIds([]);
    setDraftSearch('');
    setAddModalOpen(true);
  };

  const handleConfirmAddScenario = (e: React.FormEvent) => {
    e.preventDefault();
    const label = draftLabel.trim() || nextScenarioLabel(scenarios.length);
    const id = `scenario-${Date.now()}-${scenarios.length}`;
    const nextList: DatasetScenarioCandidate[] = [
      ...scenarios,
      {
        id,
        label,
        failedNodeIds: [...draftSelectedIds],
      },
    ];
    setScenarios(nextList);
    setSearchByScenario((prev) => ({ ...prev, [id]: '' }));
    setAddModalOpen(false);
    onRunCompare(nextList);
  };

  const handleRemoveScenario = (scenarioId: string) => {
    const next = scenarios.filter((sc) => sc.id !== scenarioId);
    setScenarios(next);
    setSearchByScenario((prev) => {
      const copy = { ...prev };
      delete copy[scenarioId];
      return copy;
    });
    if (next.length === 0) {
      onClearResults();
    } else {
      onRunCompare(next);
    }
  };

  const handleClearAll = () => {
    setScenarios([]);
    setSearchByScenario({});
    onClearResults();
  };

  const toggleNodeInScenario = (scenarioId: string, nodeId: string) => {
    setScenarios((prev) =>
      prev.map((sc) => {
        if (sc.id !== scenarioId) return sc;
        const exists = sc.failedNodeIds.includes(nodeId);
        return {
          ...sc,
          failedNodeIds: exists
            ? sc.failedNodeIds.filter((id) => id !== nodeId)
            : [...sc.failedNodeIds, nodeId],
        };
      }),
    );
  };

  const handleClearScenarioNodes = (scenarioId: string) => {
    setScenarios((prev) =>
      prev.map((sc) => (sc.id === scenarioId ? { ...sc, failedNodeIds: [] } : sc)),
    );
  };

  const handleUseActive = (scenarioId: string) => {
    const idSet = new Set(nodes.map((n) => n.node_id));
    const validActive = activeFailedIds.filter((id) => idSet.has(id));
    setScenarios((prev) =>
      prev.map((sc) =>
        sc.id === scenarioId ? { ...sc, failedNodeIds: validActive } : sc,
      ),
    );
  };

  const filterNodesForList = (query: string, selectedIds: string[]) => {
    const q = query.trim().toLowerCase();
    const selectedSet = new Set(selectedIds);
    const matching = q
      ? nodes.filter(
          (n) =>
            selectedSet.has(n.node_id) ||
            n.name.toLowerCase().includes(q) ||
            n.category.toLowerCase().includes(q) ||
            n.source_id.toLowerCase().includes(q),
        )
      : nodes;
    return matching
      .slice()
      .sort((a, b) => {
        const as = selectedSet.has(a.node_id) ? 1 : 0;
        const bs = selectedSet.has(b.node_id) ? 1 : 0;
        if (as !== bs) return bs - as;
        return (b.criticality ?? 0) - (a.criticality ?? 0);
      })
      .slice(0, 120);
  };

  const modalVisibleNodes = useMemo(
    () => filterNodesForList(draftSearch, draftSelectedIds),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [nodes, draftSearch, draftSelectedIds],
  );

  // Multi-scenario comparison rows relative to the first scenario (index 0)
  const comparisonRows = useMemo(() => {
    if (!results || results.length < 2) return [];
    const baseline = results[0];
    const baselineMap = new Map<string, ImpactedNodeResult>(
      baseline.simulation.impacted_nodes.map((item) => [item.node_id, item]),
    );
    const otherMaps = results.slice(1).map(
      (res) =>
        new Map<string, ImpactedNodeResult>(
          res.simulation.impacted_nodes.map((item) => [item.node_id, item]),
        ),
    );

    const rows: Array<{
      node: InfrastructureNode;
      baseImpact: ImpactedNodeResult;
      others: Array<{
        impact: ImpactedNodeResult;
        delta: number;
        statusLabel: string;
      }>;
      maxAbsDelta: number;
    }> = [];

    for (const node of nodes) {
      const baseImpact = baselineMap.get(node.node_id);
      if (!baseImpact) continue;

      let anyChanged = false;
      let maxAbsDelta = 0;

      const others = otherMaps.map((m) => {
        const cur = m.get(node.node_id) ?? baseImpact;
        const delta = +(cur.risk_score - baseImpact.risk_score).toFixed(1);
        const sevBase = BAND_SEVERITY_ORDER[baseImpact.risk_band];
        const sevCur = BAND_SEVERITY_ORDER[cur.risk_band];

        let statusLabel = 'unchanged';
        if (baseImpact.risk_band === 'unaffected' && cur.risk_band !== 'unaffected') {
          statusLabel = cur.is_directly_failed ? 'newly failed' : 'newly affected';
        } else if (!baseImpact.is_directly_failed && cur.is_directly_failed) {
          statusLabel = 'newly failed';
        } else if (sevCur > sevBase || delta >= 2.0) {
          statusLabel = 'escalated';
        } else if (sevCur < sevBase || delta <= -2.0) {
          statusLabel = 'reduced';
        }

        if (statusLabel !== 'unchanged') anyChanged = true;
        if (Math.abs(delta) > maxAbsDelta) maxAbsDelta = Math.abs(delta);
        return { impact: cur, delta, statusLabel };
      });

      if (anyChanged) {
        rows.push({ node, baseImpact, others, maxAbsDelta });
      }
    }

    return rows.sort((a, b) => b.maxAbsDelta - a.maxAbsDelta);
  }, [results, nodes]);

  // Multi-scenario Recovery Priority Ranking table
  const rankRows = useMemo(() => {
    if (!results || results.length < 2) return [];
    const nodeMap = new Map(nodes.map((n) => [n.node_id, n]));
    const orderedIds: string[] = [];
    const seen = new Set<string>();

    for (let sIdx = results.length - 1; sIdx >= 0; sIdx--) {
      for (const rec of results[sIdx].simulation.recovery_priorities) {
        if (!seen.has(rec.node_id)) {
          seen.add(rec.node_id);
          orderedIds.push(rec.node_id);
        }
      }
    }

    return orderedIds.slice(0, 12).map((nid) => {
      const node = nodeMap.get(nid);
      const ranks = results.map((res) => {
        const found = res.simulation.recovery_priorities.find((r) => r.node_id === nid);
        return found ? found.rank : null;
      });
      return {
        nodeId: nid,
        name: node?.name ?? nid,
        ranks,
      };
    });
  }, [results, nodes]);

  if (nodes.length === 0) {
    return (
      <div className="card p-6 text-center text-xs text-[#9aa5b1]">
        Upload or load an infrastructure dataset to configure scenario comparisons.
      </div>
    );
  }

  const baseResult = results && results.length > 0 ? results[0] : null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="card">
        <div className="card-header" style={{ flexWrap: 'wrap' }}>
          <div className="card-title">
            <GitCompare size={14} color="#fbbf24" />
            Scenario Selection ({scenarios.length}) — {networkName || 'Active Dataset'}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            {scenarios.length > 0 && (
              <button
                type="button"
                className="btn btn-sm"
                onClick={handleClearAll}
                title="Remove all scenarios"
              >
                <RotateCcw size={11} />
                Clear All
              </button>
            )}
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={openAddScenarioModal}
              title="Open popup to add a new scenario"
            >
              <Plus size={12} />
              Add Scenario
            </button>
          </div>
        </div>

        {/* Scenario Selection Box — Empty by default until user clicks + Add Scenario */}
        {scenarios.length === 0 ? (
          <div
            style={{
              background: '#262b32',
              border: '1px dashed #586370',
              borderRadius: 6,
              padding: '24px 16px',
              textAlign: 'center',
              color: '#9aa5b1',
              fontSize: 12,
            }}
          >
            <div style={{ color: '#eceff4', fontWeight: 600, marginBottom: 4 }}>
              No scenarios added yet
            </div>
            <div>
              Scenario selection is empty. Click <strong style={{ color: '#fbbf24' }}>+ Add Scenario</strong>{' '}
              to create a scenario from your uploaded dataset.
            </div>
          </div>
        ) : (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
              gap: 10,
              fontSize: 11,
            }}
          >
            {scenarios.map((sc, idx) => {
              const query = searchByScenario[sc.id] ?? '';
              const visibleList = filterNodesForList(query, sc.failedNodeIds);
              return (
                <div
                  key={sc.id}
                  style={{
                    background: '#262b32',
                    border: '1px solid #434b56',
                    borderRadius: 6,
                    padding: 8,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6,
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 6,
                    }}
                  >
                    <span style={{ fontWeight: 700, color: '#eceff4' }}>
                      {sc.label} ({sc.failedNodeIds.length})
                      {idx === 0 && (
                        <span style={{ color: '#9aa5b1', fontWeight: 500 }}> • Baseline</span>
                      )}
                    </span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                      {activeFailedIds.length > 0 && (
                        <button
                          type="button"
                          onClick={() => handleUseActive(sc.id)}
                          className="text-[10px] px-1.5 py-0.5 rounded bg-[#21252b] border border-[#4c5563] text-[#fbbf24] hover:bg-[#363d47] cursor-pointer"
                          title="Copy active 3D failed nodes into this scenario"
                        >
                          Use Active
                        </button>
                      )}
                      {sc.failedNodeIds.length > 0 && (
                        <button
                          type="button"
                          onClick={() => handleClearScenarioNodes(sc.id)}
                          className="text-[10px] px-1.5 py-0.5 rounded bg-[#21252b] border border-[#4c5563] text-[#cbd2d9] hover:bg-[#363d47] cursor-pointer"
                          title="Clear failures in this scenario"
                        >
                          Clear
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleRemoveScenario(sc.id)}
                        className="p-0.5 rounded text-[#fca5a5] hover:bg-[#5b2126] cursor-pointer"
                        title={`Remove ${sc.label}`}
                        aria-label={`Remove ${sc.label}`}
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </div>

                  {/* Dedicated Search Bar below each Scenario */}
                  <div className="flex items-center gap-1.5 bg-[#21252b] border border-[#4c5563] rounded-md px-2 py-1 focus-within:border-[#d97706]">
                    <Search size={12} className="text-[#9aa5b1] shrink-0" />
                    <input
                      type="search"
                      value={query}
                      onChange={(e) =>
                        setSearchByScenario((prev) => ({
                          ...prev,
                          [sc.id]: e.target.value,
                        }))
                      }
                      placeholder={`Search facilities for ${sc.label}...`}
                      aria-label={`Search facilities for ${sc.label}`}
                      className="bg-transparent text-[11px] text-[#eceff4] placeholder-[#7b8794] outline-none w-full"
                    />
                  </div>

                  <div
                    style={{
                      maxHeight: 145,
                      overflowY: 'auto',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 3,
                      paddingRight: 2,
                    }}
                  >
                    {visibleList.length === 0 ? (
                      <div style={{ fontSize: 10.5, color: '#9aa5b1', padding: 4 }}>
                        No facilities match &ldquo;{query}&rdquo;
                      </div>
                    ) : (
                      visibleList.map((n) => (
                        <label
                          key={`${sc.id}-${n.node_id}`}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 6,
                            cursor: 'pointer',
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={sc.failedNodeIds.includes(n.node_id)}
                            onChange={() => toggleNodeInScenario(sc.id, n.node_id)}
                          />
                          <span className="truncate">{n.name}</span>
                        </label>
                      ))
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <div
          style={{
            marginTop: 10,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 8,
            flexWrap: 'wrap',
          }}
        >
          <span style={{ fontSize: 11, color: '#9aa5b1' }}>
            Evaluated under {assumptions.outage_duration_hours}h outage &amp; active winter hazard (
            {hazard.temperature_c}°C, {hazard.snowfall_intensity}% snow, {hazard.ice_accumulation}% ice)
          </span>
          {scenarios.length > 0 && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={isLoading}
              onClick={() => onRunCompare(scenarios)}
            >
              <Play size={12} />
              {scenarios.length >= 2
                ? `Recalculate & Compare (${scenarios.length})`
                : 'Simulate Scenario'}
            </button>
          )}
        </div>
      </div>

      {/* Add Scenario Popup Modal */}
      {addModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-scenario-title"
          className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/65 backdrop-blur-xs p-4"
        >
          <form
            onSubmit={handleConfirmAddScenario}
            className="w-full max-w-md bg-[#30363e] border border-[#586370] rounded-lg shadow-2xl p-5 flex flex-col gap-3.5"
          >
            <div className="flex items-center justify-between border-b border-[#434b56] pb-2.5">
              <div className="flex items-center gap-2">
                <Plus size={16} className="text-[#fbbf24]" />
                <h2 id="add-scenario-title" className="text-sm font-bold text-[#eceff4] m-0">
                  Add Scenario
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setAddModalOpen(false)}
                className="text-[#9aa5b1] hover:text-[#eceff4] cursor-pointer"
                aria-label="Close Add Scenario dialog"
              >
                <X size={16} />
              </button>
            </div>

            <label className="flex flex-col gap-1 text-xs">
              <span className="font-semibold text-[#cbd2d9]">Scenario Name</span>
              <input
                type="text"
                autoFocus
                required
                className="input-field"
                value={draftLabel}
                onChange={(e) => setDraftLabel(e.target.value)}
                placeholder="e.g., Scenario A — Primary Feeder Outage"
              />
            </label>

            <div className="flex flex-col gap-1.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[#cbd2d9]">
                  Initial Failed Facilities (optional — {draftSelectedIds.length} selected)
                </span>
                {draftSelectedIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setDraftSelectedIds([])}
                    className="text-[10.5px] text-[#fbbf24] hover:underline cursor-pointer"
                  >
                    Clear selection
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1.5 bg-[#21252b] border border-[#4c5563] rounded-md px-2.5 py-1.5 focus-within:border-[#d97706]">
                <Search size={12} className="text-[#9aa5b1] shrink-0" />
                <input
                  type="search"
                  value={draftSearch}
                  onChange={(e) => setDraftSearch(e.target.value)}
                  placeholder={`Search across ${nodes.length.toLocaleString()} facilities...`}
                  className="bg-transparent text-xs text-[#eceff4] placeholder-[#7b8794] outline-none w-full"
                />
              </div>

              <div className="max-h-44 overflow-y-auto flex flex-col gap-1 bg-[#262b32] border border-[#434b56] rounded-md p-2">
                {modalVisibleNodes.map((n) => (
                  <label
                    key={`modal-${n.node_id}`}
                    className="flex items-center gap-2 px-1.5 py-1 rounded hover:bg-[#30363e] cursor-pointer text-[11px]"
                  >
                    <input
                      type="checkbox"
                      checked={draftSelectedIds.includes(n.node_id)}
                      onChange={() =>
                        setDraftSelectedIds((prev) =>
                          prev.includes(n.node_id)
                            ? prev.filter((id) => id !== n.node_id)
                            : [...prev, n.node_id],
                        )
                      }
                    />
                    <span className="truncate text-[#eceff4]">{n.name}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-1 border-t border-[#434b56]">
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setAddModalOpen(false)}
              >
                Cancel
              </button>
              <button type="submit" className="btn btn-primary btn-sm">
                <Plus size={12} />
                Add Scenario
              </button>
            </div>
          </form>
        </div>
      )}

      {results && results.length >= 1 && baseResult && (
        <>
          {/* Scenario Summary Cards */}
          <div className="card">
            <div className="card-title" style={{ marginBottom: 8 }}>
              {results.length >= 2
                ? `Multi-Scenario Impact Summary (vs ${baseResult.label})`
                : `${baseResult.label} Impact Summary`}
            </div>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(195px, 1fr))',
                gap: 8,
              }}
            >
              {results.map((res, idx) => {
                const s = res.simulation.summary;
                const bs = baseResult.simulation.summary;
                const failedDelta = s.failed_count - bs.failed_count;
                const affectedDelta = s.affected_count - bs.affected_count;
                const critHigh = s.critical_risk_count + s.high_risk_count;
                const baseCritHigh = bs.critical_risk_count + bs.high_risk_count;
                const critHighDelta = critHigh - baseCritHigh;

                return (
                  <div
                    key={res.id}
                    className="kpi-box"
                    style={{
                      borderColor: idx === 0 ? '#586370' : '#d97706',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        marginBottom: 6,
                      }}
                    >
                      <strong style={{ fontSize: 12, color: '#eceff4' }}>{res.label}</strong>
                      <span className="mono" style={{ fontSize: 10, color: '#fbbf24' }}>
                        {res.failedNodeIds.length} root fault(s)
                      </span>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, fontSize: 11 }}>
                      <div>
                        <div className="kpi-lbl">Failed</div>
                        <div style={{ fontWeight: 700, color: '#fca5a5' }}>
                          {s.failed_count}
                          {idx > 0 && (
                            <span style={{ fontSize: 10, marginLeft: 4 }}>
                              ({failedDelta >= 0 ? `+${failedDelta}` : failedDelta})
                            </span>
                          )}
                        </div>
                      </div>
                      <div>
                        <div className="kpi-lbl">Affected</div>
                        <div style={{ fontWeight: 700, color: '#fdba74' }}>
                          {s.affected_count}
                          {idx > 0 && (
                            <span style={{ fontSize: 10, marginLeft: 4 }}>
                              ({affectedDelta >= 0 ? `+${affectedDelta}` : affectedDelta})
                            </span>
                          )}
                        </div>
                      </div>
                      <div>
                        <div className="kpi-lbl">Crit / High</div>
                        <div style={{ fontWeight: 700, color: '#f87171' }}>
                          {critHigh}
                          {idx > 0 && (
                            <span style={{ fontSize: 10, marginLeft: 4 }}>
                              ({critHighDelta >= 0 ? `+${critHighDelta}` : critHighDelta})
                            </span>
                          )}
                        </div>
                      </div>
                      <div>
                        <div className="kpi-lbl">Exposed Pop</div>
                        <div style={{ fontWeight: 700, color: '#fbbf24' }}>
                          {formatPopulation(s.total_estimated_population_exposed)}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {results.length >= 2 && (
            <>
              {/* Changed & Escalated Nodes Matrix */}
              <div className="card" style={{ overflowX: 'auto' }}>
                <div className="card-title" style={{ marginBottom: 6 }}>
                  Changed &amp; Escalated Nodes ({comparisonRows.length})
                </div>
                {comparisonRows.length === 0 ? (
                  <div style={{ fontSize: 11.5, color: '#9aa5b1' }}>
                    No risk score changes relative to {baseResult.label}. Adjust node failures above
                    and click Recalculate &amp; Compare.
                  </div>
                ) : (
                  <table className="table-compact">
                    <thead>
                      <tr>
                        <th>Asset</th>
                        <th>{baseResult.label} (Baseline)</th>
                        {results.slice(1).map((res) => (
                          <th key={res.id}>{res.label} (vs Base)</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {comparisonRows.slice(0, 100).map((row) => (
                        <tr key={row.node.node_id}>
                          <td>
                            <div style={{ fontWeight: 600 }}>{row.node.name}</div>
                            <div style={{ fontSize: 9.5, color: '#9aa5b1', textTransform: 'uppercase' }}>
                              {row.others.find((o) => o.statusLabel !== 'unchanged')?.statusLabel ??
                                'changed'}
                            </div>
                          </td>
                          <td>
                            <RiskBandBadge
                              band={row.baseImpact.risk_band}
                              score={row.baseImpact.risk_score}
                            />
                          </td>
                          {row.others.map((o, idx) => (
                            <td key={`${row.node.node_id}-${idx}`}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                <RiskBandBadge
                                  band={o.impact.risk_band}
                                  score={o.impact.risk_score}
                                />
                                <span
                                  className="mono"
                                  style={{
                                    fontSize: 10.5,
                                    fontWeight: 700,
                                    color:
                                      o.delta > 0
                                        ? '#f87171'
                                        : o.delta < 0
                                          ? '#6ee7b7'
                                          : '#9aa5b1',
                                  }}
                                >
                                  {o.delta > 0 ? `+${o.delta.toFixed(1)}` : o.delta.toFixed(1)}
                                </span>
                              </div>
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>

              {/* Recovery Priority Ranking Comparison */}
              <div className="card" style={{ overflowX: 'auto' }}>
                <div className="card-title" style={{ marginBottom: 6 }}>
                  Recovery Priority Ranking Comparison
                </div>
                {rankRows.length === 0 ? (
                  <div style={{ fontSize: 11.5, color: '#9aa5b1' }}>
                    No impacted nodes requiring restoration ranking in the configured scenarios.
                  </div>
                ) : (
                  <table className="table-compact">
                    <thead>
                      <tr>
                        <th>Service</th>
                        {results.map((res) => (
                          <th key={res.id}>{res.label}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {rankRows.map((rc) => {
                        const baseRank = rc.ranks[0];
                        return (
                          <tr key={rc.nodeId}>
                            <td style={{ fontWeight: 600 }}>{rc.name}</td>
                            {rc.ranks.map((rk, idx) => {
                              const delta =
                                idx > 0 && baseRank !== null && rk !== null
                                  ? baseRank - rk
                                  : null;
                              return (
                                <td key={`${rc.nodeId}-r-${idx}`} className="mono">
                                  {rk !== null ? `#${rk}` : '—'}
                                  {idx > 0 && rk !== null && baseRank === null && (
                                    <span style={{ color: '#fbbf24', marginLeft: 5, fontSize: 10 }}>
                                      NEW
                                    </span>
                                  )}
                                  {idx > 0 && delta !== null && delta !== 0 && (
                                    <span
                                      style={{
                                        color: delta > 0 ? '#f87171' : '#6ee7b7',
                                        marginLeft: 5,
                                        fontSize: 10,
                                      }}
                                    >
                                      {delta > 0 ? `▲${delta}` : `▼${Math.abs(delta)}`}
                                    </span>
                                  )}
                                </td>
                              );
                            })}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
};
