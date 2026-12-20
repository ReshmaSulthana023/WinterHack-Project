import React from 'react';
import {
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  BatteryCharging,
  Database,
  Plus,
  ShieldCheck,
  Trash2,
  Wrench,
  ZapOff,
} from 'lucide-react';
import type {
  ImpactedNodeResult,
  MitigationAction,
  NodeDetailResponse,
} from '../types/nexus';
import {
  CATEGORY_META,
  formatPopulation,
  formatTimestamp,
} from '../utils/formatting';
import { ClassificationBadge, RiskBandBadge } from './ClassificationBadge';

interface NodeDetailPanelProps {
  detail: NodeDetailResponse | null;
  impact: ImpactedNodeResult | null;
  isFailed: boolean;
  hasAnyFailures: boolean;
  activeMitigations: MitigationAction[];
  onSimulateSingle: (nodeId: string) => void;
  onToggleFailure: (nodeId: string) => void;
  onToggleMitigation: (action: MitigationAction) => void;
  onSelectNode: (nodeId: string) => void;
}

export const NodeDetailPanel: React.FC<NodeDetailPanelProps> = ({
  detail,
  impact,
  isFailed,
  hasAnyFailures,
  activeMitigations,
  onSimulateSingle,
  onToggleFailure,
  onToggleMitigation,
  onSelectNode,
}) => {
  if (!detail) {
    return (
      <div className="card">
        <div className="card-title">Select an Infrastructure Node</div>
        <p style={{ fontSize: 12, color: '#94a3b8', margin: '6px 0 0' }}>
          Click any asset on the city network map to inspect its provenance, backup
          assumptions, upstream/downstream dependencies, and failure simulation controls.
        </p>
      </div>
    );
  }

  const { node, upstream_dependencies, downstream_dependents } = detail;
  const catMeta = CATEGORY_META[node.category];

  return (
    <div className="card">
      <div className="card-header">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <span
              className="badge"
              style={{
                color: catMeta.color,
                background: catMeta.bg,
                border: `1px solid ${catMeta.border}`,
              }}
            >
              {catMeta.label}
            </span>
            <ClassificationBadge classification={node.data_classification} />
            {impact ? (
              <RiskBandBadge band={impact.risk_band} score={impact.risk_score} />
            ) : (
              <RiskBandBadge band={isFailed ? 'failed' : 'unaffected'} />
            )}
          </div>
          <h3 style={{ margin: '6px 0 2px', fontSize: 15, fontWeight: 700 }}>
            {node.name}
          </h3>
          <div className="mono" style={{ fontSize: 10.5, color: '#9aa5b1' }}>
            {node.node_id} • Source ID: {node.source_id}
          </div>
        </div>
      </div>

      {/* Simulation Actions */}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
        <button
          type="button"
          className="btn btn-danger btn-sm"
          onClick={() => onSimulateSingle(node.node_id)}
        >
          <ZapOff size={13} />
          Simulate Failure
        </button>

        {hasAnyFailures && (
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => onToggleFailure(node.node_id)}
          >
            {isFailed ? (
              <>
                <Trash2 size={13} />
                Remove from Failure Set
              </>
            ) : (
              <>
                <Plus size={13} />
                Add as Additional Failure
              </>
            )}
          </button>
        )}

        <button
          type="button"
          className={`btn btn-sm ${activeMitigations.some(
            (m) => m.action_type === 'add_backup' && m.target_id === node.node_id,
          )
            ? 'btn-primary'
            : ''
            }`}
          onClick={() =>
            onToggleMitigation({
              action_type: 'add_backup',
              target_id: node.node_id,
              extra_backup_hours: 24,
              label: `Deploy 24h Mobile Generator to ${node.name}`,
            })
          }
          title="Test adding a 24h mobile backup generator to measure risk reduction"
        >
          <BatteryCharging size={13} />
          {activeMitigations.some(
            (m) => m.action_type === 'add_backup' && m.target_id === node.node_id,
          )
            ? 'Remove 24h Generator'
            : 'Test +24h Backup'}
        </button>

        {(isFailed || (impact && impact.risk_band !== 'unaffected')) && (
          <button
            type="button"
            className={`btn btn-sm ${activeMitigations.some(
              (m) => m.action_type === 'harden_node' && m.target_id === node.node_id,
            )
              ? 'btn-primary'
              : ''
              }`}
            onClick={() =>
              onToggleMitigation({
                action_type: 'harden_node',
                target_id: node.node_id,
                label: `Emergency Restore & Harden ${node.name}`,
              })
            }
            title="Test emergency crew restoration & winter hardening"
          >
            <Wrench size={13} />
            {activeMitigations.some(
              (m) => m.action_type === 'harden_node' && m.target_id === node.node_id,
            )
              ? 'Undo Restoration'
              : 'Test Restore / Harden'}
          </button>
        )}
      </div>

      {/* Domain & Resilience Attributes */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
          gap: 8,
          fontSize: 11.5,
          marginBottom: 10,
          background: '#262b32',
          padding: 9,
          borderRadius: 6,
          border: '1px solid #434b56',
        }}
      >
        <div>
          <span style={{ color: '#9aa5b1' }}>Criticality: </span>
          <strong>
            {node.criticality !== null ? `${node.criticality}/100` : 'Unknown (unrecorded)'}
          </strong>
        </div>
        <div>
          <span style={{ color: '#9aa5b1' }}>Backup: </span>
          <strong style={{ textTransform: 'capitalize' }}>
            {node.backup_availability}
            {node.backup_duration_hours !== null ? ` (${node.backup_duration_hours}h)` : ''}
          </strong>
        </div>
        <div>
          <span style={{ color: '#9aa5b1' }}>Service Reach: </span>
          <strong>{formatPopulation(node.service_reach)}</strong>
        </div>
        <div>
          <span style={{ color: '#9aa5b1' }}>Capacity: </span>
          <strong>{node.capacity || 'Unspecified'}</strong>
        </div>
        <div>
          <span style={{ color: '#9aa5b1' }}>Confidence: </span>
          <strong>{Math.round(node.confidence * 100)}%</strong>
        </div>
        <div>
          <span style={{ color: '#9aa5b1' }}>Coords: </span>
          <strong className="mono" style={{ fontSize: 10.5 }}>
            {node.latitude !== null && node.longitude !== null
              ? `${node.latitude.toFixed(4)}, ${node.longitude.toFixed(4)}`
              : 'Synthetic / None'}
          </strong>
        </div>
      </div>

      {/* Provenance Box (FR-13 & FR-14) */}
      <div
        style={{
          fontSize: 11,
          color: '#cbd2d9',
          background: '#262b32',
          border: '1px solid #586370',
          borderRadius: 6,
          padding: 8,
          marginBottom: 10,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontWeight: 700, color: '#fbbf24', marginBottom: 3 }}>
          <Database size={12} color="#fbbf24" />
          Provenance &amp; Licence
        </div>
        <div>Provider: {node.source_name}</div>
        <div>Collected: {formatTimestamp(node.collected_at)}</div>
        <div>Licence: {node.licence || 'Unspecified'}</div>
        {node.notes && <div style={{ color: '#9aa5b1', marginTop: 3 }}>{node.notes}</div>}
      </div>

      {/* Upstream & Downstream Links */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, fontSize: 11 }}>
        <div>
          <div style={{ fontWeight: 700, color: '#cbd2d9', marginBottom: 4, display: 'flex', alignItems: 'center', gap: 4 }}>
            <ArrowUpRight size={12} /> Upstream Providers ({upstream_dependencies.length})
          </div>
          {upstream_dependencies.length === 0 ? (
            <div style={{ color: '#9aa5b1' }}>None modeled (root tier)</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              {upstream_dependencies.map((u) => (
                <button
                  key={u.edge_id}
                  type="button"
                  onClick={() => onSelectNode(u.node_id)}
                  style={{
                    textAlign: 'left',
                    background: '#262b32',
                    border: '1px solid #4c5563',
                    borderRadius: 6,
                    padding: '4px 7px',
                    color: '#eceff4',
                    cursor: 'pointer',
                    fontSize: 11,
                  }}
                >
                  <div style={{ fontWeight: 600 }}>{u.name}</div>
                  <div style={{ color: '#9aa5b1', fontSize: 10 }}>
                    {u.dependency_type} • <em>{u.relationship_status}</em>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        <div>
          <div style={{ fontWeight: 700, color: '#cbd2d9', marginBottom: 4, display: 'flex', alignItems: 'center', gap: 4 }}>
            <ArrowDownRight size={12} /> Downstream Dependents ({downstream_dependents.length})
          </div>
          {downstream_dependents.length === 0 ? (
            <div style={{ color: '#9aa5b1' }}>None modeled (leaf service)</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              {downstream_dependents.map((d) => (
                <button
                  key={d.edge_id}
                  type="button"
                  onClick={() => onSelectNode(d.node_id)}
                  style={{
                    textAlign: 'left',
                    background: '#262b32',
                    border: '1px solid #4c5563',
                    borderRadius: 6,
                    padding: '4px 7px',
                    color: '#eceff4',
                    cursor: 'pointer',
                    fontSize: 11,
                  }}
                >
                  <div style={{ fontWeight: 600 }}>{d.name}</div>
                  <div style={{ color: '#9aa5b1', fontSize: 10 }}>
                    {d.dependency_type} • <em>{d.relationship_status}</em>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {impact && impact.uncertainty_notes.length > 0 && (
        <div
          style={{
            marginTop: 10,
            padding: 7,
            borderRadius: 6,
            background: '#362d1b',
            border: '1px solid #926114',
            fontSize: 10.5,
            color: '#fcd34d',
            display: 'flex',
            gap: 6,
          }}
        >
          <AlertCircle size={13} style={{ flexShrink: 0, marginTop: 1 }} />
          <div>{impact.uncertainty_notes.join(' ')}</div>
        </div>
      )}

      {!impact && (
        <div style={{ marginTop: 8, fontSize: 11, color: '#9aa5b1', display: 'flex', alignItems: 'center', gap: 5 }}>
          <ShieldCheck size={13} color="#34d399" />
          Baseline operational state. Click &ldquo;Simulate Failure&rdquo; to trace cascading impacts.
        </div>
      )}
    </div>
  );
};
