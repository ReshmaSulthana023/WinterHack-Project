import React, { useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  Box,
  Database,
  GitCompare,
  Layers,
  MapPin,
  Search,
  Settings,
  Zap,
} from 'lucide-react';
import type { InfrastructureNode } from '../types/nexus';
import { CATEGORY_META } from '../utils/formatting';

export type NavSection =
  | 'city3d'
  | 'overview'
  | 'simulation'
  | 'risk'
  | 'compare'
  | 'datasources';

interface TopNavBarProps {
  activeSection: NavSection;
  onChangeSection: (section: NavSection) => void;
  nodes: InfrastructureNode[];
  selectedCity: string;
  onChangeCity: (city: string) => void;
  onSelectAndFocusNode: (nodeId: string) => void;
  onOpenSettings: () => void;
}

const NAV_ITEMS: Array<{ id: NavSection; label: string; icon: React.ReactNode }> = [
  { id: 'city3d', label: '3D City', icon: <Box size={13} /> },
  { id: 'overview', label: 'Infrastructure Overview', icon: <Layers size={13} /> },
  { id: 'simulation', label: 'Simulation', icon: <Zap size={13} /> },
  { id: 'risk', label: 'Risk Analysis', icon: <BarChart3 size={13} /> },
  { id: 'compare', label: 'Scenario Comparison', icon: <GitCompare size={13} /> },
  { id: 'datasources', label: 'Data Sources', icon: <Database size={13} /> },
];

export const TopNavBar: React.FC<TopNavBarProps> = ({
  activeSection,
  onChangeSection,
  nodes,
  selectedCity,
  onChangeCity,
  onSelectAndFocusNode,
  onOpenSettings,
}) => {
  const [query, setQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return nodes
      .filter(
        (n) =>
          n.name.toLowerCase().includes(q) ||
          n.category.toLowerCase().includes(q) ||
          n.node_id.toLowerCase().includes(q),
      )
      .slice(0, 7);
  }, [nodes, query]);

  return (
    <header className="bg-[#091121] border-b border-slate-800 px-3.5 py-2 flex flex-wrap items-center justify-between gap-2.5 shrink-0 z-30">
      {/* Brand Logo */}
      <div className="flex items-center gap-2.5">
        <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-sky-500 to-indigo-600 flex items-center justify-center shadow-[0_0_16px_rgba(56,189,248,0.3)]">
          <Activity size={18} className="text-white" />
        </div>
        <div>
          <div className="flex items-center gap-1.5 text-sm font-extrabold tracking-wide text-slate-100">
            NEXUS
            <span className="badge bg-sky-500/15 text-sky-300 border border-sky-400/35">
              WinterGuard
            </span>
          </div>
          <div className="text-[10.5px] text-slate-400 leading-tight">
            Northstar City Winter Resilience Platform
          </div>
        </div>
      </div>

      {/* Primary Navigation */}
      <nav className="flex items-center gap-1 flex-wrap" aria-label="Primary sections">
        {NAV_ITEMS.map((item) => {
          const isActive = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onChangeSection(item.id)}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer border ${
                isActive
                  ? 'bg-sky-500/15 text-sky-300 border-sky-400/50'
                  : 'bg-transparent text-slate-400 border-transparent hover:text-slate-200 hover:bg-slate-800/60'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* City Selector, Global Facility Search & Settings */}
      <div className="flex items-center gap-2 flex-wrap">
        <div className="flex items-center gap-1.5 bg-slate-900/90 border border-slate-700/70 rounded-lg px-2 py-1 text-xs">
          <MapPin size={12} className="text-sky-400 shrink-0" />
          <select
            value={selectedCity}
            onChange={(e) => onChangeCity(e.target.value)}
            aria-label="Select city network"
            className="bg-transparent text-slate-200 text-xs outline-none cursor-pointer"
          >
            <option value="metro-district" className="bg-slate-900">
              Northstar City (Synthetic Prototype)
            </option>
            <option value="metro-osm" className="bg-slate-900">
              Metro District + Ingested Open Data
            </option>
          </select>
        </div>

        {/* Global Facility Search */}
        <div className="relative w-56">
          <div className="flex items-center gap-1.5 bg-slate-950 border border-slate-700/80 rounded-lg px-2.5 py-1 focus-within:border-sky-400">
            <Search size={13} className="text-slate-400 shrink-0" />
            <input
              type="search"
              name="nexus-facility-search"
              autoComplete="off"
              spellCheck={false}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
              placeholder="Search substations, hospitals..."
              aria-label="Global facility search"
              className="bg-transparent text-xs text-slate-100 placeholder-slate-500 outline-none w-full"
            />
          </div>

          {searchFocused && matches.length > 0 && (
            <div className="absolute right-0 mt-1.5 w-72 bg-slate-900 border border-slate-700 rounded-lg shadow-2xl overflow-hidden z-50">
              {matches.map((n) => {
                const cat = CATEGORY_META[n.category];
                return (
                  <button
                    key={n.node_id}
                    type="button"
                    onMouseDown={() => {
                      onSelectAndFocusNode(n.node_id);
                      setQuery('');
                    }}
                    className="w-full text-left px-3 py-2 text-xs hover:bg-slate-800/90 flex items-center justify-between gap-2 border-b border-slate-800/80 last:border-none cursor-pointer"
                  >
                    <span className="font-semibold text-slate-100 truncate">
                      {n.name}
                    </span>
                    <span
                      className="text-[10px] font-bold px-1.5 py-0.5 rounded"
                      style={{ color: cat.color, background: cat.bg }}
                    >
                      {cat.short}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <button
          type="button"
          className="btn btn-sm"
          onClick={onOpenSettings}
          title="Platform Settings"
          aria-label="Open platform settings"
        >
          <Settings size={13} />
          Settings
        </button>
      </div>
    </header>
  );
};
