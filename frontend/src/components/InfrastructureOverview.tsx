import React, { useMemo, useState } from 'react';
import { Crosshair, Layers, Search, Users, ZapOff } from 'lucide-react';
import type {
  DependencyEdge,
  ImpactedNodeResult,
  InfrastructureCategory,
  InfrastructureNode,
  PopulationArea,
  SimulateResponse,
} from '../types/nexus';
import { CATEGORY_META, formatPopulation } from '../utils/formatting';
import { ClassificationBadge, RiskBandBadge } from './ClassificationBadge';

interface InfrastructureOverviewProps {
  nodes: InfrastructureNode[];
  edges: DependencyEdge[];
  populationAreas: PopulationArea[];
  simulation: SimulateResponse | null;
  onFocusIn3D: (nodeId: string) => void;
  onSimulateSingle: (nodeId: string) => void;
}

export const InfrastructureOverview: React.FC<InfrastructureOverviewProps> = ({
  nodes,
  edges,
  populationAreas,
  simulation,
  onFocusIn3D,
  onSimulateSingle,
}) => {
  const [catFilter, setCatFilter] = useState<'all' | InfrastructureCategory>('all');
  const [query, setQuery] = useState('');
  const [displayLimit, setDisplayLimit] = useState(120);

  const impactMap = useMemo(() => {
    const map = new Map<string, ImpactedNodeResult>();
    if (simulation) {
      for (const item of simulation.impacted_nodes) {
        map.set(item.node_id, item);
      }
    }
    return map;
  }, [simulation]);

  const filtered = useMemo(() => {
    return nodes.filter((n) => {
      if (catFilter !== 'all' && n.category !== catFilter) return false;
      if (
        query.trim() &&
        !n.name.toLowerCase().includes(query.trim().toLowerCase()) &&
        !n.source_name.toLowerCase().includes(query.trim().toLowerCase())
      ) {
        return false;
      }
      return true;
    });
  }, [nodes, catFilter, query]);

  return (
    <div className="p-5 max-w-7xl mx-auto flex flex-col gap-4 overflow-y-auto h-full">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-[#eceff4] flex items-center gap-2">
            <Layers size={16} className="text-[#fbbf24]" />
            Infrastructure Asset &amp; Provenance Directory
          </h2>
          <p className="text-xs text-[#9aa5b1] mt-0.5">
            {nodes.length} facilities • {edges.length} directed dependency links •{' '}
            {populationAreas.length} aggregate population zones
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 bg-[#21252b] border border-[#4c5563] rounded-md px-2.5 py-1.5 text-xs">
            <Search size={13} className="text-[#9aa5b1]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter facilities or source..."
              className="bg-transparent text-[#eceff4] placeholder-[#7b8794] outline-none w-48"
            />
          </div>

          <select
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value as 'all' | InfrastructureCategory)}
            className="bg-[#21252b] border border-[#4c5563] rounded-md px-2.5 py-1.5 text-xs text-[#eceff4] outline-none"
          >
            <option value="all">All 5 Infrastructure Domains</option>
            <option value="electricity">Electricity</option>
            <option value="healthcare">Healthcare</option>
            <option value="telecom">Telecom</option>
            <option value="water">Water</option>
            <option value="transport">Transportation</option>
          </select>
        </div>
      </div>

      {/* Population Aggregate Zones Card */}
      <div className="card">
        <div className="card-title mb-2">
          <Users size={14} className="text-[#fbbf24]" />
          Population Exposure Zones (Aggregate Only — No Personal Data)
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {populationAreas.map((area) => (
            <div
              key={area.area_id}
              className="p-2.5 rounded-md bg-[#262b32] border border-[#434b56] text-xs"
            >
              <div className="font-bold text-[#eceff4]">{area.name}</div>
              <div className="text-[#fbbf24] font-semibold mt-0.5">
                {area.population_value.toLocaleString()} residents ({area.reference_year})
              </div>
              <div className="text-[10.5px] text-[#9aa5b1] mt-1">
                {area.geographic_level} • {area.source_name}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Facilities Table */}
      <div className="card overflow-x-auto">
        <table className="table-compact">
          <thead>
            <tr>
              <th>Facility Name</th>
              <th>Domain</th>
              <th>Status</th>
              <th>Criticality</th>
              <th>Backup</th>
              <th>Service Reach</th>
              <th>Classification</th>
              <th>Source</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.slice(0, displayLimit).map((n) => {
              const cat = CATEGORY_META[n.category];
              const imp = impactMap.get(n.node_id);
              return (
                <tr key={n.node_id} className="hover:bg-[#38404a]">
                  <td>
                    <div className="font-semibold text-[#eceff4]">{n.name}</div>
                    <div className="mono text-[10px] text-[#9aa5b1]">{n.node_id}</div>
                  </td>
                  <td>
                    <span
                      className="badge"
                      style={{
                        color: cat.color,
                        background: cat.bg,
                        border: `1px solid ${cat.border}`,
                      }}
                    >
                      {cat.label}
                    </span>
                  </td>
                  <td>
                    <RiskBandBadge
                      band={imp ? imp.risk_band : 'unaffected'}
                      score={imp?.risk_score}
                    />
                  </td>
                  <td className="mono">
                    {n.criticality !== null ? `${n.criticality}/100` : 'Unknown'}
                  </td>
                  <td className="capitalize">
                    {n.backup_availability}
                    {n.backup_duration_hours !== null ? ` (${n.backup_duration_hours}h)` : ''}
                  </td>
                  <td>{formatPopulation(n.service_reach)}</td>
                  <td>
                    <ClassificationBadge classification={n.data_classification} />
                  </td>
                  <td className="text-[#9aa5b1] max-w-[180px] truncate">{n.source_name}</td>
                  <td>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => onFocusIn3D(n.node_id)}
                        title="Focus in 3D City"
                      >
                        <Crosshair size={11} />
                        3D
                      </button>
                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        onClick={() => onSimulateSingle(n.node_id)}
                        title="Simulate failure on this facility"
                      >
                        <ZapOff size={11} />
                        Fail
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {filtered.length > displayLimit && (
          <div className="flex items-center justify-between pt-3 border-t border-[#434b56] mt-2 text-xs text-[#9aa5b1]">
            <span>
              Showing {displayLimit.toLocaleString()} of {filtered.length.toLocaleString()} matching facilities
            </span>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setDisplayLimit((lim) => lim + 150)}
            >
              Show More (+150)
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
