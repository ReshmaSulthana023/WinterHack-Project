import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ChevronLeft,
  ChevronRight,
  Droplets,
  Eye,
  HeartPulse,
  Layers,
  Pause,
  Play,
  PlusCircle,
  Radio,
  RotateCcw,
  TrainFront,
  Users,
  Zap,
} from 'lucide-react';
import type {
  DependencyEdge,
  InfrastructureCategory,
  InfrastructureNode,
  SimulateResponse,
} from '../types/nexus';
import { pickPrimaryAndSecondaryNodes } from '../utils/datasetScenarios';
import { CATEGORY_META } from '../utils/formatting';

interface LeftControlPanelProps {
  nodes: InfrastructureNode[];
  edges: DependencyEdge[];
  visibleCategories: Set<InfrastructureCategory>;
  onToggleCategory: (cat: InfrastructureCategory) => void;
  showPopulation: boolean;
  onTogglePopulation: () => void;
  showDependencies: boolean;
  onToggleDependencies: () => void;
  showHeatmap: boolean;
  onToggleHeatmap: () => void;
  highlightAffected: boolean;
  onToggleHighlightAffected: () => void;
  showLabels: boolean;
  onToggleLabels: () => void;
  failedNodeIds: string[];
  simulation: SimulateResponse | null;
  isAnimating: boolean;
  animationSpeed: number;
  onTogglePlayPause: () => void;
  onChangeSpeed: (spd: number) => void;
  onDemoScenarioA: () => void;
  onDemoScenarioB: () => void;
  onSnowstormPreset: () => void;
  onIceStormPreset: () => void;
  onExtremeColdPreset: () => void;
  onToggleFailNode: (nodeId: string) => void;
  onRequestReset: () => void;
}

const DOMAIN_ITEMS: Array<{
  id: InfrastructureCategory;
  label: string;
  icon: React.ReactNode;
}> = [
    { id: 'electricity', label: 'Electricity', icon: <Zap size={13} /> },
    { id: 'healthcare', label: 'Healthcare', icon: <HeartPulse size={13} /> },
    { id: 'telecom', label: 'Telecom', icon: <Radio size={13} /> },
    { id: 'water', label: 'Water', icon: <Droplets size={13} /> },
    { id: 'transport', label: 'Transportation', icon: <TrainFront size={13} /> },
  ];

export const LeftControlPanel: React.FC<LeftControlPanelProps> = ({
  nodes,
  edges,
  visibleCategories,
  onToggleCategory,
  showPopulation,
  onTogglePopulation,
  showDependencies,
  onToggleDependencies,
  showHeatmap,
  onToggleHeatmap,
  highlightAffected,
  onToggleHighlightAffected,
  showLabels,
  onToggleLabels,
  failedNodeIds,
  simulation,
  isAnimating,
  animationSpeed,
  onTogglePlayPause,
  onChangeSpeed,
  onDemoScenarioA,
  onDemoScenarioB,
  onSnowstormPreset,
  onIceStormPreset,
  onExtremeColdPreset,
  onToggleFailNode,
  onRequestReset,
}) => {
  const [collapsed, setCollapsed] = useState(false);
  const [nodeFilter, setNodeFilter] = useState('');
  const { primary, secondary } = useMemo(
    () => pickPrimaryAndSecondaryNodes(nodes, edges),
    [nodes, edges],
  );
  const visibleFailedSelectorNodes = useMemo(() => {
    const q = nodeFilter.trim().toLowerCase();
    const failedSet = new Set(failedNodeIds);
    const matching = q
      ? nodes.filter(
          (n) =>
            failedSet.has(n.node_id) ||
            n.name.toLowerCase().includes(q) ||
            n.category.toLowerCase().includes(q),
        )
      : nodes;
    const sorted = [...matching].sort((a, b) => {
      const af = failedSet.has(a.node_id) ? 1 : 0;
      const bf = failedSet.has(b.node_id) ? 1 : 0;
      if (af !== bf) return bf - af;
      return (b.criticality ?? 0) - (a.criticality ?? 0);
    });
    return sorted.slice(0, 120);
  }, [nodes, failedNodeIds, nodeFilter]);

  if (collapsed) {
    return (
      <aside className="bg-[#2b3037] border-r border-[#434b56] flex flex-col items-center py-3 px-1.5 gap-3 shrink-0 z-20">
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          className="btn btn-sm"
          title="Expand Control Panel"
          aria-label="Expand left control panel"
        >
          <ChevronRight size={14} />
        </button>
        <Layers size={15} className="text-[#fbbf24]" />
      </aside>
    );
  }

  return (
    <motion.aside
      initial={{ x: -16, opacity: 0.9 }}
      animate={{ x: 0, opacity: 1 }}
      transition={{ duration: 0.2 }}
      className="w-64 bg-[#2b3037] border-r border-[#434b56] flex flex-col min-h-0 shrink-0 z-20"
      aria-label="Layer and Simulation Controls"
    >
      <div className="px-3 py-2.5 border-b border-[#434b56] bg-[#21252b] flex items-center justify-between">
        <span className="text-xs font-bold uppercase tracking-wider text-[#eceff4] flex items-center gap-1.5">
          <Layers size={13} className="text-[#fbbf24]" />
          Layers &amp; Controls
        </span>
        <button
          type="button"
          onClick={() => setCollapsed(true)}
          className="p-1 rounded hover:bg-[#30363e] text-[#9aa5b1] cursor-pointer"
          title="Collapse Panel"
          aria-label="Collapse left control panel"
        >
          <ChevronLeft size={14} />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3 flex flex-col gap-3.5 text-xs">
        {/* 6 Infrastructure Domains */}
        <div>
          <div className="text-[10.5px] font-bold uppercase tracking-wider text-[#9aa5b1] mb-2">
            Infrastructure Domains (6)
          </div>
          <div className="flex flex-col gap-1.5">
            {DOMAIN_ITEMS.map((dom) => {
              const active = visibleCategories.has(dom.id);
              const meta = CATEGORY_META[dom.id];
              const count = nodes.filter((n) => n.category === dom.id).length;
              return (
                <button
                  key={dom.id}
                  type="button"
                  onClick={() => onToggleCategory(dom.id)}
                  className={`flex items-center justify-between px-2.5 py-1.5 rounded-md border transition cursor-pointer ${
                    active
                      ? 'bg-[#30363e] border-[#4c5563] text-[#eceff4]'
                      : 'bg-[#262b32] border-[#3a414a] text-[#7b8794]'
                  }`}
                >
                  <span className="flex items-center gap-2 font-medium">
                    <span style={{ color: active ? meta.color : '#616e7c' }}>
                      {dom.icon}
                    </span>
                    {dom.label}
                  </span>
                  <span className="mono text-[10px] px-1.5 py-0.5 rounded bg-[#21252b] text-[#cbd2d9]">
                    {count}
                  </span>
                </button>
              );
            })}

            {/* 6th Domain: Population */}
            <button
              type="button"
              onClick={onTogglePopulation}
              className={`flex items-center justify-between px-2.5 py-1.5 rounded-md border transition cursor-pointer ${
                showPopulation
                  ? 'bg-[#362d1b] border-[#926114] text-[#fcd34d]'
                  : 'bg-[#262b32] border-[#3a414a] text-[#7b8794]'
              }`}
            >
              <span className="flex items-center gap-2 font-medium">
                <Users size={13} className={showPopulation ? 'text-[#fbbf24]' : 'text-[#616e7c]'} />
                Population Overlay
              </span>
              <span className="text-[10px] font-bold">
                {showPopulation ? 'ON' : 'OFF'}
              </span>
            </button>
          </div>
        </div>

        {/* Visualization Toggles */}
        <div>
          <div className="text-[10.5px] font-bold uppercase tracking-wider text-[#9aa5b1] mb-2 flex items-center gap-1.5">
            <Eye size={12} />
            3D Twin Overlays
          </div>
          <div className="flex flex-col gap-1.5 bg-[#262b32] p-2.5 rounded-md border border-[#434b56]">
            <label className="flex items-center justify-between cursor-pointer">
              <span className="text-[#cbd2d9]">Dependency connections</span>
              <input
                type="checkbox"
                checked={showDependencies}
                onChange={onToggleDependencies}
              />
            </label>
            <label className="flex items-center justify-between cursor-pointer">
              <span className="text-[#cbd2d9]">Population density</span>
              <input
                type="checkbox"
                checked={showPopulation}
                onChange={onTogglePopulation}
              />
            </label>
            <label className="flex items-center justify-between cursor-pointer">
              <span className="text-[#cbd2d9]">Risk heatmap</span>
              <input
                type="checkbox"
                checked={showHeatmap}
                onChange={onToggleHeatmap}
              />
            </label>
            <label className="flex items-center justify-between cursor-pointer">
              <span className="text-[#cbd2d9]">Affected facilities</span>
              <input
                type="checkbox"
                checked={highlightAffected}
                onChange={onToggleHighlightAffected}
              />
            </label>
            <label className="flex items-center justify-between cursor-pointer">
              <span className="text-[#cbd2d9]">Facility labels</span>
              <input
                type="checkbox"
                checked={showLabels}
                onChange={onToggleLabels}
              />
            </label>
          </div>
        </div>

        {/* Quick Failure Scenarios & Cascade Animation */}
        <div>
          <div className="text-[10.5px] font-bold uppercase tracking-wider text-[#9aa5b1] mb-2">
            Scenario Presets
          </div>
          <div className="flex flex-col gap-1.5">
            <button type="button" className="btn btn-primary btn-sm justify-start" onClick={onSnowstormPreset}>
              <Play size={12} />
              Snowstorm Cascade
            </button>
            <button type="button" className="btn btn-sm justify-start" onClick={onIceStormPreset}>
              <Zap size={12} />
              IceStorm Grid Crisis
            </button>
            <button type="button" className="btn btn-sm justify-start" onClick={onExtremeColdPreset}>
              <Users size={12} />
              Extreme Cold Emergency
            </button>
            {primary && (
              <button
                type="button"
                className="btn btn-primary btn-sm justify-start"
                onClick={onDemoScenarioA}
                title={`Run single outage scenario on ${primary.name}`}
              >
                <Play size={12} className="shrink-0" />
                <span className="truncate">Scenario A: {primary.name}</span>
              </button>
            )}
            {primary && secondary && (
              <button
                type="button"
                className="btn btn-danger btn-sm justify-start"
                onClick={onDemoScenarioB}
                title={`Add secondary outage on ${secondary.name}`}
              >
                <PlusCircle size={12} className="shrink-0" />
                <span className="truncate">Scenario B: + {secondary.name}</span>
              </button>
            )}
            {simulation && (
              <div className="flex items-center gap-1.5 pt-1">
                <button
                  type="button"
                  className="btn btn-sm flex-1"
                  onClick={onTogglePlayPause}
                >
                  {isAnimating ? <Pause size={11} /> : <Play size={11} />}
                  {isAnimating ? 'Pause' : 'Resume'}
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() =>
                    onChangeSpeed(
                      animationSpeed === 1 ? 2 : animationSpeed === 2 ? 0.5 : 1,
                    )
                  }
                  title="Cycle animation speed"
                >
                  {animationSpeed}x
                </button>
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  onClick={onRequestReset}
                >
                  <RotateCcw size={11} />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Multi-Failure Toggle List */}
        <div>
          <div className="text-[10.5px] font-bold uppercase tracking-wider text-[#9aa5b1] mb-1.5">
            Active Failed Nodes ({failedNodeIds.length})
          </div>
          {nodes.length > 40 && (
            <input
              type="search"
              value={nodeFilter}
              onChange={(e) => setNodeFilter(e.target.value)}
              placeholder={`Filter ${nodes.length.toLocaleString()} nodes...`}
              className="input-field mb-1.5"
              style={{ fontSize: 11, padding: '4px 8px' }}
              aria-label="Filter failed nodes list"
            />
          )}
          <div className="max-h-44 overflow-y-auto flex flex-col gap-1 bg-[#262b32] p-2 rounded-md border border-[#434b56]">
            {visibleFailedSelectorNodes.map((n) => {
              const checked = failedNodeIds.includes(n.node_id);
              return (
                <label
                  key={n.node_id}
                  className={`flex items-center gap-2 px-1.5 py-1 rounded cursor-pointer text-[11px] ${
                    checked ? 'bg-[#5b2126] text-[#fecaca] font-semibold' : 'text-[#cbd2d9] hover:bg-[#30363e]'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => onToggleFailNode(n.node_id)}
                  />
                  <span className="truncate">{n.name}</span>
                </label>
              );
            })}
            {nodes.length > 120 && !nodeFilter.trim() && (
              <div className="text-[10px] text-[#9aa5b1] px-1 pt-1">
                Showing top 120 of {nodes.length.toLocaleString()} — search above for any node.
              </div>
            )}
          </div>
        </div>
      </div>
    </motion.aside>
  );
};
