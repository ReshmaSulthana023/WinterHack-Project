import React from 'react';
import { Activity, GitCompare, Play, PlusCircle, RotateCcw, ShieldAlert } from 'lucide-react';

interface HeaderBarProps {
  failedCount: number;
  isLoading: boolean;
  onDemoScenarioA: () => void;
  onDemoScenarioB: () => void;
  onOpenCompare: () => void;
  onReset: () => void;
}

export const HeaderBar: React.FC<HeaderBarProps> = ({
  failedCount,
  isLoading,
  onDemoScenarioA,
  onDemoScenarioB,
  onOpenCompare,
  onReset,
}) => {
  return (
    <header className="header-bar">
      <div className="brand-group">
        <div className="brand-logo" aria-hidden="true">
          <Activity size={19} />
        </div>
        <div>
          <div className="brand-title">
            NEXUS
            <span
              className="badge"
              style={{
                background: 'rgba(56, 189, 248, 0.14)',
                color: '#7dd3fc',
                border: '1px solid rgba(56, 189, 248, 0.35)',
              }}
            >
              v2.0 Prototype
            </span>
          </div>
          <div className="brand-sub">
            Urban Infrastructure Resilience &amp; Provenance Simulator
          </div>
        </div>
      </div>

      <div className="demo-controls" aria-label="Three-minute demonstration controls">
        <span style={{ fontSize: 11, color: '#94a3b8', marginRight: 2 }}>
          3-Min Demo Flow:
        </span>
        <button
          type="button"
          className="btn btn-primary btn-sm"
          onClick={onDemoScenarioA}
          disabled={isLoading}
          title="Step 1: Simulate failure of Substation A"
        >
          <Play size={12} />
          1. Scenario A (Substation A)
        </button>
        <button
          type="button"
          className="btn btn-danger btn-sm"
          onClick={onDemoScenarioB}
          disabled={isLoading}
          title="Step 2: Keep Substation A failed and add Mobile Tower B"
        >
          <PlusCircle size={12} />
          2. + Mobile Tower B
        </button>
        <button
          type="button"
          className="btn btn-sm"
          onClick={onOpenCompare}
          disabled={isLoading}
          title="Step 3: Compare Scenario A vs Scenario B"
        >
          <GitCompare size={12} />
          3. Compare A vs B
        </button>
        <button
          type="button"
          className="btn btn-sm"
          onClick={onReset}
          disabled={isLoading}
          title="Restore baseline operational state"
        >
          <RotateCcw size={12} />
          Reset
        </button>
        {failedCount > 0 && (
          <span
            className="badge"
            style={{
              background: 'rgba(239, 68, 68, 0.2)',
              color: '#fca5a5',
              border: '1px solid rgba(239, 68, 68, 0.5)',
            }}
          >
            <ShieldAlert size={11} />
            {failedCount} Failed
          </span>
        )}
      </div>
    </header>
  );
};
