import React from 'react';
import {
  Activity,
  ArrowRight,
  Box,
  Cloud,
  CloudSnow,
  Database,
  FileSpreadsheet,
  GitCompare,
  HeartPulse,
  Layers,
  LogIn,
  LogOut,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  Upload,
  UserRound,
  Zap,
} from 'lucide-react';
import type { AuthSession } from '../types/nexus';

interface IntroPageProps {
  session: AuthSession | null;
  onSignIn: () => void;
  onStartUpload: () => void;
  onSkipToDemo: () => void;
  onOpenProfile: () => void;
  onSignOut: () => void;
}

export const IntroPage: React.FC<IntroPageProps> = ({
  session,
  onSignIn,
  onStartUpload,
  onSkipToDemo,
  onOpenProfile,
  onSignOut,
}) => {
  return (
    <div className="min-h-screen bg-[#252a30] text-[#eceff4] flex flex-col">
      {/* Control Room Header */}
      <header className="sticky top-0 z-30 bg-[#1b1f24] border-b border-[#3a414a] px-6 py-3 flex items-center justify-between shadow-sm">
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          aria-label="NEXUS home"
          className="flex items-center gap-2.5 text-left rounded-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#fbbf24]"
        >
          <div className="w-8 h-8 rounded-md bg-[#b45309] border border-[#f59e0b]/40 flex items-center justify-center">
            <Activity size={17} className="text-[#eceff4]" />
          </div>
          <div>
            <div className="flex items-center gap-2 text-sm font-bold tracking-wide text-[#eceff4]">
              NEXUS
              <span className="badge bg-[#262b32] text-[#fbbf24] border border-[#586370]">
                WinterGuard v3.0
              </span>
            </div>
            <div className="text-[11px] text-[#9aa5b1]">
              Cross-Sector Winter Infrastructure Resilience &amp; Contingency Platform
            </div>
          </div>
        </button>

        <div className="flex items-center gap-3 text-xs">
          {session ? (
            <>
              <span className="text-[#9aa5b1] hidden sm:inline">
                Operator: <strong className="text-[#eceff4]">{session.email}</strong>
              </span>
              <button type="button" className="btn btn-sm" onClick={onOpenProfile}>
                <UserRound size={13} />
                Profile
              </button>
              <button type="button" className="btn btn-danger btn-sm" onClick={onSignOut}>
                <LogOut size={12} />
                Sign Out
              </button>
            </>
          ) : (
            <button type="button" className="btn btn-primary btn-sm" onClick={onSignIn}>
              <LogIn size={13} />
              Sign In
            </button>
          )}
        </div>
      </header>

      <main className="flex-1 max-w-6xl mx-auto w-full px-6 py-8 flex flex-col gap-8">
        {/* Executive Overview Card */}
        <section className="bg-[#30363e] border border-[#434b56] rounded-lg shadow-md overflow-hidden">
          <div className="h-1 w-full bg-[#d97706]" />
          <div className="p-6 lg:p-8 grid grid-cols-1 lg:grid-cols-12 gap-7 items-center">
            <div className="lg:col-span-7 flex flex-col gap-3.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#fbbf24]">
                Utility Dispatch &amp; Contingency Engineering Suite
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#eceff4] leading-snug m-0">
                Cross-Sector Winter Outage Modeling, Dependency Tracing, &amp; Recovery Prioritization
              </h1>
              <p className="text-xs sm:text-sm text-[#cbd2d9] leading-relaxed m-0">
                Electric utilities, hospital networks, water treatment authorities, telecom
                operators, and transit agencies normally plan contingencies in separate tools.
                During severe snowstorms, ice accretion, or extreme cold events, a single
                substation outage triggers cascading service disruptions across dependent civic
                systems.
              </p>
              <p className="text-xs sm:text-sm text-[#9aa5b1] leading-relaxed m-0">
                <strong className="text-[#eceff4]">NEXUS WinterGuard</strong> ingests any utility or
                municipal asset inventory (CSV, JSON, GeoJSON), builds an explainable directed
                dependency graph, models winter exposure and road passability, and quantifies the
                resident protection ROI of mitigation actions.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                {session ? (
                  <>
                    <button
                      type="button"
                      onClick={onStartUpload}
                      className="btn btn-primary px-4 py-2 text-xs sm:text-sm"
                    >
                      <Upload size={14} />
                      Start — Upload Grid Dataset
                      <ArrowRight size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={onSkipToDemo}
                      className="btn px-4 py-2 text-xs sm:text-sm"
                    >
                      <Box size={14} className="text-[#fbbf24]" />
                      Open Reference City (Northstar)
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={onSignIn}
                    className="btn btn-primary px-4 py-2 text-xs sm:text-sm"
                  >
                    <LogIn size={14} />
                    Sign In to Continue
                    <ArrowRight size={14} />
                  </button>
                )}
              </div>
            </div>

            {/* Key Technical Metrics */}
            <div className="lg:col-span-5 grid grid-cols-2 gap-3">
              <div className="official-card p-4 bg-[#262b32]">
                <Zap size={17} className="text-[#fbbf24] mb-2" />
                <div className="text-xs font-bold text-[#eceff4]">5 Interdependent Sectors</div>
                <p className="text-[11px] text-[#9aa5b1] mt-1 mb-0 leading-relaxed">
                  Electricity, Healthcare, Water, Telecom, and Transport analyzed in one directed graph.
                </p>
              </div>
              <div className="official-card p-4 bg-[#262b32]">
                <CloudSnow size={17} className="text-[#93c5fd] mb-2" />
                <div className="text-xs font-bold text-[#eceff4]">Winter Hazard Engine</div>
                <p className="text-[11px] text-[#9aa5b1] mt-1 mb-0 leading-relaxed">
                  Deterministic category exposure rules, road passability scoring, and live Open-Meteo sync.
                </p>
              </div>
              <div className="official-card p-4 bg-[#262b32]">
                <Terminal size={17} className="text-[#f59e0b] mb-2" />
                <div className="text-xs font-bold text-[#eceff4]">Operations Assistant</div>
                <p className="text-[11px] text-[#9aa5b1] mt-1 mb-0 leading-relaxed">
                  Natural-language contingency scenario builder, dispatch checklist, and Markdown report export.
                </p>
              </div>
              <div className="official-card p-4 bg-[#262b32]">
                <ShieldCheck size={17} className="text-[#6ee7b7] mb-2" />
                <div className="text-xs font-bold text-[#eceff4]">Countermeasure ROI</div>
                <p className="text-[11px] text-[#9aa5b1] mt-1 mb-0 leading-relaxed">
                  Evaluate mobile generators, asset hardening, and snowplow dispatch before deployment.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Core Platform Modules */}
        <section className="flex flex-col gap-3">
          <div className="flex items-center justify-between border-b border-[#434b56] pb-2">
            <h2 className="text-sm font-bold uppercase tracking-wider text-[#eceff4] m-0">
              System Modules &amp; Engineering Methodology
            </h2>
            <span className="text-[11px] text-[#9aa5b1]">
              Deterministic Graph Engine + Provenance Governance
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            <div className="official-card p-4">
              <div className="flex items-center gap-2 mb-2">
                <Database size={16} className="text-[#fbbf24]" />
                <h3 className="text-xs font-bold text-[#eceff4] m-0">
                  Schema Validation &amp; Auto-Topology
                </h3>
              </div>
              <p className="text-[11.5px] text-[#cbd2d9] leading-relaxed m-0">
                Upload CSV, JSON, or GeoJSON asset registries. Invalid coordinates or missing fields
                are quarantined with audit logs while valid substations, feeders, and civic assets
                auto-connect into a modeled power-to-service topology.
              </p>
            </div>

            <div className="official-card p-4">
              <div className="flex items-center gap-2 mb-2">
                <HeartPulse size={16} className="text-[#fda4af]" />
                <h3 className="text-xs font-bold text-[#eceff4] m-0">
                  Transparent 4-Factor Risk Equation
                </h3>
              </div>
              <p className="text-[11.5px] text-[#cbd2d9] leading-relaxed m-0">
                Facility scores (0–100) are calculated transparently from normalized weights:{' '}
                <code className="mono text-[#fbbf24] bg-[#21252b] px-1 rounded">
                  0.35×Dep + 0.30×Crit + 0.20×NoBackup + 0.15×Exposure
                </code>
                , including backup depletion hours and explicit uncertainty notes.
              </p>
            </div>

            <div className="official-card p-4">
              <div className="flex items-center gap-2 mb-2">
                <Layers size={16} className="text-[#93c5fd]" />
                <h3 className="text-xs font-bold text-[#eceff4] m-0">
                  3D Facility &amp; 2D GIS Schematic Views
                </h3>
              </div>
              <p className="text-[11.5px] text-[#cbd2d9] leading-relaxed m-0">
                Inspect 3D facility geometry, hop-by-hop cascade propagation arcs, snowfall and ice
                conditions, and winter road accessibility—or switch to the 2D schematic GIS map at
                any time.
              </p>
            </div>

            <div className="official-card p-4">
              <div className="flex items-center gap-2 mb-2">
                <GitCompare size={16} className="text-[#f59e0b]" />
                <h3 className="text-xs font-bold text-[#eceff4] m-0">
                  Scenario Comparison &amp; Restoration Order
                </h3>
              </div>
              <p className="text-[11.5px] text-[#cbd2d9] leading-relaxed m-0">
                Compare baseline vs compound failure scenarios side by side to inspect risk deltas,
                newly impacted facilities, and an ordered Restoration Priority Ranking weighted by
                downstream population reach.
              </p>
            </div>

            <div className="official-card p-4">
              <div className="flex items-center gap-2 mb-2">
                <ShieldAlert size={16} className="text-[#fbbf24]" />
                <h3 className="text-xs font-bold text-[#eceff4] m-0">
                  Data Classification &amp; Audit Trail
                </h3>
              </div>
              <p className="text-[11.5px] text-[#cbd2d9] leading-relaxed m-0">
                Every asset and link preserves its provenance badge (Real Source Fact, Verified,
                Modeled Assumption, or Synthetic Value) alongside raw uploaded artifacts and
                quarantine inspection.
              </p>
            </div>

            <div className="official-card p-4">
              <div className="flex items-center gap-2 mb-2">
                <Cloud size={16} className="text-[#6ee7b7]" />
                <h3 className="text-xs font-bold text-[#eceff4] m-0">
                  Serverless AWS Deployment Architecture
                </h3>
              </div>
              <p className="text-[11.5px] text-[#cbd2d9] leading-relaxed m-0">
                Operates locally on FastAPI + SQLite and deploys cleanly via AWS SAM (
                <code className="mono text-[#fbbf24] bg-[#21252b] px-1 rounded">infra/template.yaml</code>) onto API
                Gateway, Lambda, encrypted S3 data lake, CloudWatch alarms, and PostGIS RDS.
              </p>
            </div>
          </div>
        </section>

        {/* Operational Workflow */}
        <section className="flex flex-col gap-3">
          <div className="border-b border-[#434b56] pb-2">
            <h2 className="text-sm font-bold uppercase tracking-wider text-[#eceff4] m-0">
              Standard Operating Workflow
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 text-xs">
            <div className="official-card p-4">
              <div className="font-bold text-[#eceff4] mb-1.5 flex items-center gap-2">
                <span className="badge bg-[#262b32] text-[#fbbf24] border border-[#586370]">
                  Step 01
                </span>
                Ingest &amp; Validate Registry
              </div>
              <p className="text-[#cbd2d9] leading-relaxed m-0">
                Upload substations, feeders, hospitals, water stations, or telecom nodes. Invalid
                entries are quarantined and modeled power links are generated automatically.
              </p>
            </div>
            <div className="official-card p-4">
              <div className="font-bold text-[#eceff4] mb-1.5 flex items-center gap-2">
                <span className="badge bg-[#262b32] text-[#fbbf24] border border-[#586370]">
                  Step 02
                </span>
                Simulate Winter Contingencies
              </div>
              <p className="text-[#cbd2d9] leading-relaxed m-0">
                Trigger a substation fault, apply Snowstorm / IceStorm presets, or sync live
                weather to inspect downstream cascades and blocked corridors.
              </p>
            </div>
            <div className="official-card p-4">
              <div className="font-bold text-[#eceff4] mb-1.5 flex items-center gap-2">
                <span className="badge bg-[#1f3b31] text-[#6ee7b7] border border-[#059669]">
                  Step 03
                </span>
                Verify Mitigation &amp; Export
              </div>
              <p className="text-[#cbd2d9] leading-relaxed m-0">
                Test mobile backup units, facility hardening, or road plowing to measure risk
                reduction and export a structured Markdown incident briefing.
              </p>
            </div>
          </div>
        </section>

        {/* Bottom Action Bar */}
        <section className="bg-[#30363e] border border-[#434b56] rounded-lg p-5 shadow-md flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-bold text-[#eceff4] m-0">
              Proceed to Dataset Ingestion or Reference Simulation
            </h3>
            <p className="text-xs text-[#9aa5b1] mt-1 m-0">
              Load your utility CSV/GeoJSON file or inspect the 17-node Northstar reference network.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5 shrink-0">
            {session ? (
              <>
                <button type="button" onClick={onStartUpload} className="btn btn-primary">
                  <FileSpreadsheet size={14} />
                  Upload Grid Dataset
                  <ArrowRight size={14} />
                </button>
                <button type="button" onClick={onSkipToDemo} className="btn">
                  <Box size={14} className="text-[#fbbf24]" />
                  Open Reference City
                </button>
              </>
            ) : (
              <button type="button" onClick={onSignIn} className="btn btn-primary">
                <LogIn size={14} />
                Sign In to Continue
                <ArrowRight size={14} />
              </button>
            )}
          </div>
        </section>
      </main>
    </div>
  );
};
