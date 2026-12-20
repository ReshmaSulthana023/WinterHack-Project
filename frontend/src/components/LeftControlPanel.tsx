import React, { useState } from 'react';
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
  InfrastructureCategory,
  InfrastructureNode,
  SimulateResponse,
} from '../types/nexus';
import { CATEGORY_META } from '../utils/formatting';

interface LeftControlPanelProps {
  nodes: InfrastructureNode[];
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

  if (collapsed) {
    return (
      <aside className="bg-[#091121] border-r border-slate-800 flex flex-col items-center py-3 px-1.5 gap-3 shrink-0 z-20">
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          className="btn btn-sm"
          title="Expand Control Panel"
          aria-label="Expand left control panel"
        >
          <ChevronRight size={14} />
        </button>
        <Layers size={15} className="text-sky-400" />
      </aside>
    );
  }

  return (
    <motion.aside
      initial={{ x: -16, opacity: 0.9 }}
      animate={{ x: 0, opacity: 1 }}
      transition={{ duration: 0.2 }}
      className="w-64 bg-[#091121]/95 border-r border-slate-800 flex flex-col min-h-0 shrink-0 z-20"
      aria-label="Layer and Simulation Controls"
    >
      <div className="px-3 py-2.5 border-b border-slate-800 flex items-center justify-between">
        <span className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
          <Layers size={13} className="text-sky-400" />
          Layers &amp; Controls
        </span>
        <button
          type="button"
          onClick={() => setCollapsed(true)}
          className="p-1 rounded hover:bg-slate-800 text-slate-400 cursor-pointer"
          title="Collapse Panel"
          aria-label="Collapse left control panel"
        >
          <ChevronLeft size={14} />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3 flex flex-col gap-3.5 text-xs">
        {/* 6 Infrastructure Domains */}
        <div>
          <div className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400 mb-2">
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
                  className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg border transition cursor-pointer ${
                    active
                      ? 'bg-slate-800/80 border-slate-600/80 text-slate-100'
                      : 'bg-slate-900/40 border-slate-800/60 text-slate-500'
                  }`}
                >
                  <span className="flex items-center gap-2 font-medium">
                    <span style={{ color: active ? meta.color : '#64748b' }}>
                      {dom.icon}
                    </span>
                    {dom.label}
                  </span>
                  <span className="mono text-[10px] px-1.5 py-0.5 rounded bg-slate-950/80 text-slate-400">
                    {count}
                  </span>
                </button>
              );
            })}

            {/* 6th Domain: Population */}
            <button
              type="button"
              onClick={onTogglePopulation}
              className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg border transition cursor-pointer ${
                showPopulation
                  ? 'bg-sky-950/50 border-sky-500/50 text-sky-200'
                  : 'bg-slate-900/40 border-slate-800/60 text-slate-500'
              }`}
            >
              <span className="flex items-center gap-2 font-medium">
                <Users size={13} className={showPopulation ? 'text-sky-400' : 'text-slate-500'} />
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
          <div className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400 mb-2 flex items-center gap-1.5">
            <Eye size={12} />
            3D Twin Overlays
          </div>
          <div className="flex flex-col gap-1.5 bg-slate-900/60 p-2.5 rounded-lg border border-slate-800">
            <label className="flex items-center justify-between cursor-pointer">
              <span className="text-slate-300">Dependency connections</span>
              <input
                type="checkbox"
                checked={showDependencies}
                onChange={onToggleDependencies}
              />
            </label>
            <label className="flex items-center justify-between cursor-pointer">
              <span className="text-slate-300">Population density</span>
              <input
                type="checkbox"
                checked={showPopulation}
                onChange={onTogglePopulation}
              />
            </label>
            <label className="flex items-center justify-between cursor-pointer">
              <span className="text-slate-300">Risk heatmap</span>
              <input
                type="checkbox"
                checked={showHeatmap}
                onChange={onToggleHeatmap}
              />
            </label>
            <label className="flex items-center justify-between cursor-pointer">
              <span className="text-slate-300">Affected facilities</span>
              <input
                type="checkbox"
                checked={highlightAffected}
                onChange={onToggleHighlightAffected}
              />
            </label>
            <label className="flex items-center justify-between cursor-pointer">
              <span className="text-slate-300">Facility labels</span>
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
          <div className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400 mb-2">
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
            <button
              type="button"
              className="btn btn-primary btn-sm justify-start"
              onClick={onDemoScenarioA}
            >
              <Play size={12} />
              Scenario A: Substation A
            </button>
            <button
              type="button"
              className="btn btn-danger btn-sm justify-start"
              onClick={onDemoScenarioB}
            >
              <PlusCircle size={12} />
              Scenario B: + Mobile Tower B
            </button>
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
          <div className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
            Active Failed Nodes ({failedNodeIds.length})
          </div>
          <div className="max-h-44 overflow-y-auto flex flex-col gap-1 bg-slate-900/60 p-2 rounded-lg border border-slate-800">
            {nodes.map((n) => {
              const checked = failedNodeIds.includes(n.node_id);
              return (
                <label
                  key={n.node_id}
                  className={`flex items-center gap-2 px-1.5 py-1 rounded cursor-pointer text-[11px] ${
                    checked ? 'bg-red-950/60 text-red-200 font-semibold' : 'text-slate-300 hover:bg-slate-800/60'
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
          </div>
        </div>
      </div>
    </motion.aside>
  );
};
