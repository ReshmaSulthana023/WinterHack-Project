import React from 'react';
import { AlertTriangle, RotateCcw, X } from 'lucide-react';

interface ConfirmResetModalProps {
  open: boolean;
  failedCount: number;
  onCancel: () => void;
  onConfirm: () => void;
}

export const ConfirmResetModal: React.FC<ConfirmResetModalProps> = ({
  open,
  failedCount,
  onCancel,
  onConfirm,
}) => {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="reset-dialog-title"
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/65 backdrop-blur-xs p-4"
    >
      <div className="w-full max-w-md bg-[#30363e] border border-[#586370] rounded-lg shadow-2xl p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-md bg-[#362d1b] text-[#fbbf24] border border-[#926114]">
              <AlertTriangle size={18} />
            </div>
            <div>
              <h2 id="reset-dialog-title" className="text-sm font-bold text-[#eceff4]">
                Confirm Simulation Reset
              </h2>
              <p className="text-xs text-[#cbd2d9] mt-0.5">
                This will clear {failedCount} active failure(s), reset cascade animations,
                and restore the baseline network state.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="text-[#9aa5b1] hover:text-[#eceff4] cursor-pointer"
            aria-label="Close confirmation"
          >
            <X size={16} />
          </button>
        </div>

        <div className="mt-5 flex justify-end gap-2">
          <button type="button" className="btn btn-sm" onClick={onCancel}>
            Cancel
          </button>
          <button type="button" className="btn btn-danger btn-sm" onClick={onConfirm}>
            <RotateCcw size={12} />
            Restore Baseline
          </button>
        </div>
      </div>
    </div>
  );
};
