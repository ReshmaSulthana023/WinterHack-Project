import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Download,
  FileWarning,
  KeyRound,
  RefreshCw,
  Upload,
} from 'lucide-react';
import { nexusApi } from '../api/client';
import type { DataSourcesResponse } from '../types/nexus';
import { formatTimestamp } from '../utils/formatting';

interface DataAdminPanelProps {
  dataSources: DataSourcesResponse | null;
  onRefreshDataSources: () => Promise<void>;
  onNetworkUpdated: () => Promise<void>;
}

export const DataAdminPanel: React.FC<DataAdminPanelProps> = ({
  dataSources,
  onRefreshDataSources,
  onNetworkUpdated,
}) => {
  const [adminKey, setAdminKey] = useState('');
  const [useOfflineFallback, setUseOfflineFallback] = useState(true);
  const [busyMsg, setBusyMsg] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null,
  );
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleRunConnector = async (connectorId: string) => {
    if (!adminKey.trim()) {
      setFeedback({
        type: 'err',
        text: 'Enter the Admin Session Key before triggering an administrative ingestion.',
      });
      return;
    }
    setBusyMsg(`Running ${connectorId}...`);
    setFeedback(null);
    try {
      const res = await nexusApi.triggerIngestion(
        connectorId,
        adminKey.trim(),
        useOfflineFallback,
      );
      const run = res.run as {
        status: string;
        records_accepted: number;
        records_rejected: number;
      };
      setFeedback({
        type: run.status === 'failed' ? 'err' : 'ok',
        text: `${connectorId} finished (${run.status}): ${run.records_accepted} accepted, ${run.records_rejected} quarantined.`,
      });
      await onNetworkUpdated();
      await onRefreshDataSources();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Connector run failed',
      });
    } finally {
      setBusyMsg(null);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!adminKey.trim()) {
      setFeedback({
        type: 'err',
        text: 'Enter the Admin Session Key before uploading a dataset.',
      });
      return;
    }
    setBusyMsg(`Validating & importing ${file.name}...`);
    setFeedback(null);
    try {
      const res = await nexusApi.importFile(file, adminKey.trim());
      const run = res.run as {
        status: string;
        records_accepted: number;
        records_rejected: number;
      };
      setFeedback({
        type: run.status === 'failed' ? 'err' : 'ok',
        text: `Imported ${file.name} (${run.status}): ${run.records_accepted} accepted, ${run.records_rejected} quarantined.`,
      });
      await onNetworkUpdated();
      await onRefreshDataSources();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Upload failed',
      });
    } finally {
      setBusyMsg(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const statusStyle = (status: string) => {
    switch (status) {
      case 'healthy':
        return { color: '#34d399', label: 'CONNECTED / HEALTHY' };
      case 'degraded':
        return { color: '#fbbf24', label: 'PARTIAL / QUARANTINED' };
      case 'error':
        return { color: '#f87171', label: 'ERROR' };
      case 'not_run':
        return { color: '#38bdf8', label: 'READY (NOT YET RUN)' };
      default:
        return { color: '#64748b', label: 'NOT CONNECTED' };
    }
  };

  const integrationTypeBadge = (type: string) => {
    if (type === 'api') {
      return { label: 'API CONNECTOR', color: '#38bdf8', bg: 'rgba(56,189,248,0.14)' };
    }
    if (type === 'manual_upload') {
      return { label: 'MANUAL UPLOAD', color: '#c084fc', bg: 'rgba(192,132,252,0.14)' };
    }
    return { label: 'PENDING AUTH / REVIEW', color: '#fbbf24', bg: 'rgba(251,191,36,0.14)' };
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {/* Data Quality & Classification Summary */}
      {dataSources && (
        <div className="card">
          <div className="card-header">
            <div className="card-title">
              <Database size={14} color="#38bdf8" />
              Provenance &amp; Data Quality Summary
            </div>
            <button
              type="button"
              className="btn btn-sm"
              onClick={onRefreshDataSources}
            >
              <RefreshCw size={12} />
              Refresh
            </button>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8, fontSize: 11.5 }}>
            <div>
              Total Assets: <strong>{dataSources.data_quality_summary.total_nodes}</strong>
            </div>
            <div>
              Total Links: <strong>{dataSources.data_quality_summary.total_edges}</strong>
            </div>
            <div>
              Real-Source Facts:{' '}
              <strong style={{ color: '#34d399' }}>
                {dataSources.data_quality_summary.node_classification_counts.real_source_fact || 0}
              </strong>
            </div>
            <div>
              Synthetic / Modeled:{' '}
              <strong style={{ color: '#c084fc' }}>
                {(dataSources.data_quality_summary.node_classification_counts.synthetic_value || 0) +
                  (dataSources.data_quality_summary.node_classification_counts.modeled_assumption || 0)}
              </strong>
            </div>
            <div>
              Unknown Criticality:{' '}
              <strong>
                {dataSources.data_quality_summary.nodes_with_unknown_criticality}
              </strong>
            </div>
            <div>
              Unknown Backup:{' '}
              <strong>
                {dataSources.data_quality_summary.nodes_with_unknown_backup}
              </strong>
            </div>
          </div>
        </div>
      )}

      {/* Restricted Admin Authorization */}
      <div className="card">
        <div className="card-title" style={{ marginBottom: 6 }}>
          <KeyRound size={14} color="#f59e0b" />
          Administrative Ingestion Access
        </div>
        <input
          type="password"
          className="input-field"
          placeholder="Enter X-Admin-Key (local dev default: nexus-local-admin-dev-key)"
          value={adminKey}
          onChange={(e) => setAdminKey(e.target.value)}
          aria-label="Administrator API Key"
        />
        <div style={{ fontSize: 10.5, color: '#64748b', marginTop: 5 }}>
          External API credentials stay server-side (Secrets Manager in AWS) and are never
          exposed to the browser. Unintegrated providers remain marked NOT CONNECTED.
        </div>

        <label
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            fontSize: 11.5,
            color: '#cbd5e1',
            marginTop: 8,
            cursor: 'pointer',
          }}
        >
          <input
            type="checkbox"
            checked={useOfflineFallback}
            onChange={(e) => setUseOfflineFallback(e.target.checked)}
          />
          Use bounded offline sample for OSM Overpass (recommended if offline/rate-limited)
        </label>

        {busyMsg && (
          <div style={{ fontSize: 11.5, color: '#38bdf8', marginTop: 8 }}>{busyMsg}</div>
        )}
        {feedback && (
          <div
            style={{
              marginTop: 8,
              padding: 7,
              borderRadius: 6,
              fontSize: 11.5,
              background:
                feedback.type === 'ok'
                  ? 'rgba(16, 185, 129, 0.14)'
                  : 'rgba(239, 68, 68, 0.14)',
              border: `1px solid ${
                feedback.type === 'ok' ? 'rgba(16,185,129,0.4)' : 'rgba(239,68,68,0.45)'
              }`,
              color: feedback.type === 'ok' ? '#6ee7b7' : '#fca5a5',
            }}
          >
            {feedback.text}
          </div>
        )}
      </div>

      {/* Candidate & Active Data Sources (Section 14) */}
      {dataSources && (
        <div className="card">
          <div className="card-title" style={{ marginBottom: 8 }}>
            Data Source Integrations &amp; Registry Status
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {dataSources.connectors.map((c) => {
              const st = statusStyle(c.status);
              const it = integrationTypeBadge(c.integration_type);
              return (
                <div
                  key={c.connector_id}
                  style={{
                    background: 'rgba(15,23,42,0.65)',
                    border: '1px solid rgba(148,163,184,0.16)',
                    borderRadius: 8,
                    padding: 9,
                    fontSize: 11.5,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <strong>{c.display_name}</strong>
                      <span
                        className="badge"
                        style={{
                          color: it.color,
                          background: it.bg,
                          border: `1px solid ${it.color}55`,
                        }}
                      >
                        {it.label}
                      </span>
                    </div>
                    <span
                      className="badge"
                      style={{
                        color: st.color,
                        background: 'rgba(15,23,42,0.9)',
                        border: `1px solid ${st.color}66`,
                      }}
                    >
                      {st.label}
                    </span>
                  </div>
                  <div style={{ fontSize: 10.5, color: '#94a3b8', marginTop: 3 }}>
                    Domain: {c.domain} • {c.method}
                  </div>
                  <div style={{ fontSize: 10.5, color: '#64748b', marginTop: 2 }}>
                    Licence: {c.licence} • {c.freshness_policy}
                  </div>
                  {c.is_implemented && (
                    <div style={{ fontSize: 10.5, color: '#cbd5e1', marginTop: 4 }}>
                      Last update: <strong>{formatTimestamp(c.last_successful_run)}</strong> •
                      Accepted: <strong>{c.last_records_accepted}</strong> • Rejected:{' '}
                      <strong>{c.last_records_rejected}</strong> • Classification:{' '}
                      <strong>{c.default_classification}</strong>
                    </div>
                  )}
                  {c.last_error && (
                    <div style={{ fontSize: 10.5, color: '#fca5a5', marginTop: 3 }}>
                      Error: {c.last_error}
                    </div>
                  )}
                  {c.is_implemented && c.connector_id !== 'manual_import' && (
                    <div style={{ marginTop: 7 }}>
                      <button
                        type="button"
                        className="btn btn-sm"
                        disabled={Boolean(busyMsg)}
                        onClick={() => handleRunConnector(c.connector_id)}
                      >
                        <RefreshCw size={11} />
                        Run {c.connector_id}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Manual File Import (FR-17) */}
      <div className="card">
        <div className="card-header">
          <div className="card-title">
            <Upload size={14} color="#38bdf8" />
            Manual File Import (CSV / JSON / GeoJSON)
          </div>
          <a
            href={nexusApi.sampleCsvUrl}
            download="nexus-sample-import.csv"
            className="btn btn-sm"
            style={{ textDecoration: 'none' }}
          >
            <Download size={11} />
            Sample CSV
          </a>
        </div>
        <p style={{ fontSize: 11, color: '#94a3b8', margin: '0 0 8px' }}>
          Use for CEA reports, Census aggregates, or municipal GeoJSON exports. Raw files
          are preserved unmodified before validation and quarantine.
        </p>
        <input
          ref={fileInputRef}
          type="file"
          accept=".csv,.json,.geojson"
          onChange={handleFileUpload}
          disabled={Boolean(busyMsg)}
          style={{ fontSize: 11.5 }}
        />
      </div>

      {/* Ingestion Runs & Quarantine */}
      {dataSources && dataSources.recent_runs.length > 0 && (
        <div className="card">
          <div className="card-title" style={{ marginBottom: 6 }}>
            <CheckCircle2 size={14} color="#34d399" />
            Recent Ingestion Runs ({dataSources.recent_runs.length})
          </div>
          <table className="table-compact">
            <thead>
              <tr>
                <th>Connector</th>
                <th>Status</th>
                <th>Acc / Rej</th>
                <th>Completed</th>
              </tr>
            </thead>
            <tbody>
              {dataSources.recent_runs.slice(0, 6).map((r) => (
                <tr key={r.run_id}>
                  <td className="mono">{r.connector_id}</td>
                  <td>{r.status}</td>
                  <td className="mono">
                    {r.records_accepted} / {r.records_rejected}
                  </td>
                  <td>{formatTimestamp(r.completed_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {dataSources && dataSources.quarantined_records.length > 0 && (
        <div className="card">
          <div className="card-title" style={{ marginBottom: 6 }}>
            <FileWarning size={14} color="#fbbf24" />
            Quarantined Records ({dataSources.quarantined_records.length})
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {dataSources.quarantined_records.slice(0, 6).map((q) => (
              <div
                key={q.quarantine_id}
                style={{
                  background: 'rgba(239, 68, 68, 0.08)',
                  border: '1px solid rgba(239, 68, 68, 0.25)',
                  borderRadius: 6,
                  padding: 7,
                  fontSize: 11,
                }}
              >
                <div style={{ fontWeight: 700, color: '#fecaca' }}>
                  {q.raw_identifier || 'Unnamed record'} ({q.connector_id})
                </div>
                <div style={{ color: '#fca5a5', marginTop: 2 }}>
                  {q.rejection_reasons.join('; ')}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {dataSources && dataSources.proximity_candidate_suggestions.length > 0 && (
        <div className="card">
          <div className="card-title" style={{ marginBottom: 4 }}>
            <AlertTriangle size={14} color="#f59e0b" />
            Proximity-Only Candidates (Human Review Required)
          </div>
          <p style={{ fontSize: 10.5, color: '#94a3b8', margin: '0 0 6px' }}>
            Geographic proximity does NOT prove operational dependency. Requires domain
            review before adding as a modeled/verified edge.
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11 }}>
            {dataSources.proximity_candidate_suggestions.slice(0, 5).map((s, idx) => (
              <div
                key={`${s.source_node_id}-${s.target_node_id}-${idx}`}
                style={{
                  background: 'rgba(15,23,42,0.55)',
                  padding: '5px 7px',
                  borderRadius: 5,
                  border: '1px solid rgba(148,163,184,0.14)',
                }}
              >
                <strong>{s.source_name}</strong> ↔ <strong>{s.target_name}</strong> ({s.distance_km} km)
                <span style={{ color: '#94a3b8' }}> • {s.suggested_dependency_type}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
