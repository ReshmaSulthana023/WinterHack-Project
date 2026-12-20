import React from 'react';
import { Settings, ShieldAlert, X } from 'lucide-react';

interface SettingsModalProps {
  open: boolean;
  force2D: boolean;
  onToggleForce2D: () => void;
  showLabels: boolean;
  onToggleShowLabels: () => void;
  animationSpeed: number;
  onChangeAnimationSpeed: (speed: number) => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  force2D,
  onToggleForce2D,
  showLabels,
  onToggleShowLabels,
  animationSpeed,
  onChangeAnimationSpeed,
  onClose,
}) => {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-title"
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
    >
      <div className="w-full max-w-lg bg-slate-900 border border-slate-700 rounded-xl shadow-2xl p-5 flex flex-col gap-4">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <Settings size={16} className="text-sky-400" />
            <h2 id="settings-title" className="text-sm font-bold text-slate-100">
              Platform &amp; Visualization Settings
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-200 cursor-pointer"
            aria-label="Close settings"
          >
            <X size={16} />
          </button>
        </div>

        <div className="flex flex-col gap-3 text-xs">
          <label className="flex items-center justify-between p-2.5 rounded-lg bg-slate-950/70 border border-slate-800 cursor-pointer">
            <div>
              <div className="font-semibold text-slate-100">Force 2D Schematic Mode</div>
              <div className="text-slate-400 text-[11px]">
                Use simplified 2D GIS map instead of Three.js 3D city twin.
              </div>
            </div>
            <input type="checkbox" checked={force2D} onChange={onToggleForce2D} />
          </label>

          <label className="flex items-center justify-between p-2.5 rounded-lg bg-slate-950/70 border border-slate-800 cursor-pointer">
            <div>
              <div className="font-semibold text-slate-100">Show 3D Facility Labels</div>
              <div className="text-slate-400 text-[11px]">
                Display persistent status tags above infrastructure models.
              </div>
            </div>
            <input type="checkbox" checked={showLabels} onChange={onToggleShowLabels} />
          </label>

          <div className="p-2.5 rounded-lg bg-slate-950/70 border border-slate-800">
            <div className="font-semibold text-slate-100 mb-1.5">
              Cascading Animation Speed
            </div>
            <div className="flex gap-2">
              {[0.5, 1, 2].map((s) => (
                <button
                  key={s}
                  type="button"
                  className={`chip ${animationSpeed === s ? 'active' : ''}`}
                  onClick={() => onChangeAnimationSpeed(s)}
                >
                  {s}x
                </button>
              ))}
            </div>
          </div>

          <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-400/30 text-amber-200 text-[11px] flex gap-2">
            <ShieldAlert size={14} className="shrink-0 text-amber-400 mt-0.5" />
            <span>
              NEXUS is a decision-support prototype. No connection to operational utility
              SCADA/grid control systems exists.
            </span>
          </div>
        </div>

        <div className="flex justify-end">
          <button type="button" className="btn btn-primary btn-sm" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
