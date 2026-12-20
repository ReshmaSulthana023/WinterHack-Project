import React, { useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Database,
  Download,
  FileSpreadsheet,
  GitBranch,
  LogOut,
  Upload,
  UserRound,
  Zap,
} from 'lucide-react';
import { nexusApi } from '../api/client';
import type { AuthSession, WorkspaceLoadResponse } from '../types/nexus';

interface DatasetOnboardingPageProps {
  session: AuthSession;
  onBackToIntro: () => void;
  onDatasetLoaded: (res: WorkspaceLoadResponse) => void;
  onUseBuiltInDemo: () => Promise<void>;
  onOpenProfile: () => void;
  onSignOut: () => void;
}

export const DatasetOnboardingPage: React.FC<DatasetOnboardingPageProps> = ({
  session,
  onBackToIntro,
  onDatasetLoaded,
  onUseBuiltInDemo,
  onOpenProfile,
  onSignOut,
}) => {
  const [workspaceName, setWorkspaceName] = useState('');
  const [replaceExisting, setReplaceExisting] = useState(true);
  const [autoConnect, setAutoConnect] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<WorkspaceLoadResponse | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const uploadFile = async (file: File) => {
    setBusy(true);
    setError(null);
    try {
      const res = await nexusApi.loadWorkspaceDataset(file, {
        workspaceName,
        replaceExisting,
        autoConnect,
      });
      setResult(res);
      onDatasetLoaded(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Dataset upload failed');
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) void uploadFile(file);
  };

  const handleLoadElectricalTemplate = async () => {
    setBusy(true);
    setError(null);
    try {
      const resp = await fetch(nexusApi.sampleElectricalCsvUrl);
      if (!resp.ok) throw new Error('Failed to fetch electrical grid template');
      const text = await resp.text();
      const file = new File([text], 'regional_electrical_grid.csv', { type: 'text/csv' });
      const res = await nexusApi.loadWorkspaceDataset(file, {
        workspaceName: workspaceName.trim() || 'Regional 220kV/66kV Electrical Grid',
        replaceExisting,
        autoConnect,
      });
      setResult(res);
      onDatasetLoaded(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load electrical template');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#252a30] text-[#eceff4] flex flex-col">
      {/* Control Room Header */}
      <header className="bg-[#1b1f24] border-b border-[#3a414a] px-6 py-3 flex items-center justify-between shadow-sm">
        <div className="flex items-center gap-3">
          <button type="button" className="btn btn-sm" onClick={onBackToIntro}>
            <ArrowLeft size={12} />
            Overview
          </button>
          <button
            type="button"
            onClick={onBackToIntro}
            aria-label="NEXUS home"
            className="flex items-center gap-2 text-left rounded-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#fbbf24]"
          >
            <div className="w-7 h-7 rounded-md bg-[#b45309] border border-[#f59e0b]/40 flex items-center justify-center">
              <Activity size={15} className="text-[#eceff4]" />
            </div>
            <span className="text-sm font-bold tracking-wide text-[#eceff4]">
              NEXUS <span className="text-[#fbbf24]">Dataset Onboarding</span>
            </span>
          </button>
        </div>

        <div className="flex items-center gap-3 text-xs">
          <span className="text-[#9aa5b1] hidden sm:inline">{session.email}</span>
          <button type="button" className="btn btn-sm" onClick={onOpenProfile}>
            <UserRound size={13} />
            Profile
          </button>
          <button type="button" className="btn btn-danger btn-sm" onClick={onSignOut}>
            <LogOut size={12} />
            Sign Out
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-5xl mx-auto w-full px-6 py-8 flex flex-col gap-6">
        <div className="border-b border-[#434b56] pb-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#fbbf24] mb-1">
            Workspace Data Ingestion
          </div>
          <h1 className="text-2xl font-extrabold text-[#eceff4] m-0">
            Import Electrical Grid &amp; Critical Infrastructure Dataset
          </h1>
          <p className="text-xs text-[#cbd2d9] mt-1.5 mb-0 max-w-3xl leading-relaxed">
            Upload a CSV, JSON, or GeoJSON registry containing your substations, feeders, hospitals,
            water facilities, telecom towers, or transit hubs. Invalid coordinates are quarantined
            automatically, and power-to-service topology links are modeled when explicit edges are
            absent.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Upload Card */}
          <div className="lg:col-span-7 bg-[#30363e] border border-[#434b56] rounded-lg p-5 shadow-md flex flex-col gap-4">
            <label className="flex flex-col gap-1.5 text-xs">
              <span className="font-semibold text-[#cbd2d9]">
                Workspace / Grid Name (optional)
              </span>
              <input
                type="text"
                className="input-field"
                value={workspaceName}
                onChange={(e) => setWorkspaceName(e.target.value)}
                placeholder="e.g., North District 66kV Distribution Grid"
              />
            </label>

            <div className="flex flex-col gap-2.5 text-xs bg-[#262b32] p-3.5 rounded-md border border-[#434b56]">
              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={replaceExisting}
                  onChange={(e) => setReplaceExisting(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  <strong className="text-[#eceff4]">Initialize clean workspace with uploaded grid</strong>
                  <span className="block text-[11px] text-[#9aa5b1]">
                    Replaces the reference city with your uploaded network (uncheck to append to existing assets).
                  </span>
                </span>
              </label>

              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoConnect}
                  onChange={(e) => setAutoConnect(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  <strong className="text-[#eceff4] flex items-center gap-1.5">
                    <GitBranch size={12} className="text-[#fbbf24]" />
                    Auto-model power &amp; cross-sector dependencies
                  </strong>
                  <span className="block text-[11px] text-[#9aa5b1]">
                    Automatically links feeders to substations and nearby civic loads as modeled edges when explicit edges are omitted.
                  </span>
                </span>
              </label>
            </div>

            {/* File Dropzone */}
            <div className="border-2 border-dashed border-[#586370] rounded-lg p-6 bg-[#262b32] text-center flex flex-col items-center gap-3">
              <Upload size={24} className="text-[#fbbf24]" />
              <div>
                <div className="text-sm font-bold text-[#eceff4]">
                  Select CSV, JSON, or GeoJSON File
                </div>
                <div className="text-[11px] text-[#9aa5b1] mt-0.5">
                  Required: <code className="mono text-[#fbbf24] bg-[#21252b] px-1 rounded">source_id, name, category</code>{' '}
                  • Recommended:{' '}
                  <code className="mono text-[#cbd2d9]">
                    latitude, longitude, criticality, backup_availability, service_reach
                  </code>
                </div>
              </div>
              <input
                ref={fileRef}
                type="file"
                accept=".csv,.json,.geojson"
                onChange={handleFileChange}
                className="hidden"
                id="workspace-dataset-file"
              />
              <div className="flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => fileRef.current?.click()}
                  className="btn btn-primary"
                >
                  <Upload size={13} />
                  {busy ? 'Validating & Building Topology...' : 'Upload & Launch Digital Twin'}
                </button>
                <a
                  href={nexusApi.sampleElectricalCsvUrl}
                  download="sample_electrical_grid.csv"
                  className="btn"
                >
                  <Download size={13} />
                  Sample Electrical CSV
                </a>
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="px-3 py-2 rounded-md bg-[#4c1d24] border border-[#b91c1c] text-[#fecaca] text-xs flex items-center gap-2"
              >
                <AlertTriangle size={14} className="shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {result && (
              <div className="p-4 rounded-md bg-[#1f3b31] border border-[#059669] flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#6ee7b7]">
                    <CheckCircle2 size={15} className="text-[#34d399]" />
                    Dataset Loaded: {result.summary.workspace_name}
                  </div>
                  <span className="badge bg-[#172e26] text-[#6ee7b7] border border-[#059669]">
                    {result.summary.nodes_loaded} Nodes • {result.summary.edges_total} Links
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onDatasetLoaded(result)}
                  className="btn btn-primary w-full py-2 mt-1"
                >
                  Open 3D Operations Console
                  <ArrowRight size={14} />
                </button>
              </div>
            )}
          </div>

          {/* Quick-Start & Schema Reference */}
          <div className="lg:col-span-5 flex flex-col gap-4">
            <div className="official-card p-4 flex flex-col gap-3">
              <div className="card-title">
                <Zap size={14} className="text-[#fbbf24]" />
                Reference Datasets
              </div>
              <p className="text-xs text-[#cbd2d9] m-0 leading-relaxed">
                Load the 9-node regional electrical template or open the built-in 17-node Northstar
                municipal reference network.
              </p>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleLoadElectricalTemplate()}
                className="btn btn-primary btn-sm justify-start py-2"
              >
                <FileSpreadsheet size={13} />
                Load 9-Node Electrical Grid Template
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void onUseBuiltInDemo()}
                className="btn btn-sm justify-start py-2"
              >
                <Database size={13} className="text-[#fbbf24]" />
                Open Northstar Reference City (17 Nodes)
              </button>
            </div>

            <div className="official-card p-4 text-xs flex flex-col gap-2">
              <div className="card-title">Sector Auto-Connection Rules</div>
              <ul className="m-0 pl-4 text-[#cbd2d9] space-y-1.5 text-[11px] leading-relaxed">
                <li>
                  <strong className="text-[#fbbf24]">electricity</strong> (feeders, substations,
                  microgrids) → supply downstream substations and nearest civic loads
                </li>
                <li>
                  <strong className="text-[#fda4af]">healthcare</strong> (hospitals, clinics) →
                  linked to nearest power, potable water, and emergency telecom
                </li>
                <li>
                  <strong className="text-[#93c5fd]">water</strong> (treatment, pump stations) →
                  linked to nearest power substation and SCADA telecom
                </li>
                <li>
                  <strong className="text-[#c4b5fd]">telecom</strong> (towers, exchanges) → linked
                  to nearest power substation
                </li>
                <li>
                  <strong className="text-[#6ee7b7]">transport</strong> (transit, rail, bridges)
                  → linked to nearest power and dispatch comms
                </li>
              </ul>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
