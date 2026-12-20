import React, { useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  Box,
  Database,
  GitCompare,
  Info,
  Layers,
  LogOut,
  MapPin,
  Search,
  Settings,
  Upload,
  UserRound,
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
  networkName?: string;
  selectedCity: string;
  onChangeCity: (city: string) => void;
  onSelectAndFocusNode: (nodeId: string) => void;
  onOpenSettings: () => void;
  onOpenUploadDataset: () => void;
  onOpenIntro: () => void;
  onOpenProfile: () => void;
  onSignOut: () => void;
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
  networkName,
  selectedCity,
  onChangeCity,
  onSelectAndFocusNode,
  onOpenSettings,
  onOpenUploadDataset,
  onOpenIntro,
  onOpenProfile,
  onSignOut,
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
    <header className="bg-[#1b1f24] border-b border-[#3a414a] px-3.5 py-2 flex flex-wrap items-center justify-between gap-2.5 shrink-0 z-30 shadow-sm">
      {/* Brand Logo */}
      <button
        type="button"
        onClick={onOpenIntro}
        aria-label="NEXUS home"
        className="flex items-center gap-2.5 text-left rounded-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#fbbf24]"
      >
        <div className="w-8 h-8 rounded-md bg-[#b45309] border border-[#f59e0b]/40 flex items-center justify-center">
          <Activity size={17} className="text-[#eceff4]" />
        </div>
        <div>
          <div className="flex items-center gap-1.5 text-sm font-bold tracking-wide text-[#eceff4]">
            NEXUS
            <span className="badge bg-[#262b32] text-[#fbbf24] border border-[#586370]">
              WinterGuard
            </span>
          </div>
          <div className="text-[10.5px] text-[#9aa5b1] leading-tight max-w-[230px] truncate">
            {networkName || 'Municipal Winter Resilience Operations'}
          </div>
        </div>
      </button>

      {/* Primary Navigation */}
      <nav className="flex items-center gap-1 flex-wrap" aria-label="Primary sections">
        {NAV_ITEMS.map((item) => {
          const isActive = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onChangeSection(item.id)}
              className={`px-2.5 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer border ${
                isActive
                  ? 'bg-[#b45309] text-[#eceff4] border-[#d97706]'
                  : 'bg-transparent text-[#cbd2d9] border-transparent hover:text-[#eceff4] hover:bg-[#2b3037]'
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
        <div className="flex items-center gap-1.5 bg-[#262b32] border border-[#4c5563] rounded-md px-2 py-1 text-xs">
          <MapPin size={12} className="text-[#fbbf24] shrink-0" />
          <select
            value={selectedCity}
            onChange={(e) => onChangeCity(e.target.value)}
            aria-label="Select city network"
            className="bg-transparent text-[#eceff4] text-xs outline-none cursor-pointer"
          >
            <option value="metro-district" className="bg-[#262b32] text-[#eceff4]">
              Northstar City (Synthetic Prototype)
            </option>
            <option value="metro-osm" className="bg-[#262b32] text-[#eceff4]">
              Metro District + Ingested Open Data
            </option>
          </select>
        </div>

        {/* Global Facility Search */}
        <div className="relative w-56">
          <div className="flex items-center gap-1.5 bg-[#21252b] border border-[#4c5563] rounded-md px-2.5 py-1 focus-within:border-[#d97706]">
            <Search size={13} className="text-[#9aa5b1] shrink-0" />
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
              className="bg-transparent text-xs text-[#eceff4] placeholder-[#7b8794] outline-none w-full"
            />
          </div>

          {searchFocused && matches.length > 0 && (
            <div className="absolute right-0 mt-1.5 w-72 bg-[#30363e] border border-[#586370] rounded-lg shadow-xl overflow-hidden z-50">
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
                    className="w-full text-left px-3 py-2 text-xs hover:bg-[#3a424d] flex items-center justify-between gap-2 border-b border-[#434b56] last:border-none cursor-pointer"
                  >
                    <span className="font-semibold text-[#eceff4] truncate">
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
          className="btn btn-primary btn-sm"
          onClick={onOpenUploadDataset}
          title="Upload a new electrical or city dataset"
        >
          <Upload size={13} />
          Upload Dataset
        </button>

        <button
          type="button"
          className="btn btn-sm"
          onClick={onOpenIntro}
          title="About NEXUS WinterGuard"
        >
          <Info size={13} />
          About
        </button>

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

        <button
          type="button"
          className="btn btn-sm"
          onClick={onOpenProfile}
          title="Open your profile"
          aria-label="Open profile"
        >
          <UserRound size={13} />
          Profile
        </button>

        <button
          type="button"
          className="btn btn-danger btn-sm"
          onClick={onSignOut}
          title="Sign Out"
          aria-label="Sign out"
        >
          <LogOut size={13} />
          Sign Out
        </button>
      </div>
    </header>
  );
};
