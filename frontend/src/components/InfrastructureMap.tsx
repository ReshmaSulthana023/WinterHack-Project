import React, { useMemo, useRef, useState } from 'react';
import {
  AlertOctagon,
  Droplets,
  HeartPulse,
  Layers,
  Maximize2,
  Radio,
  TrainFront,
  Zap,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  DependencyEdge,
  ImpactedNodeResult,
  InfrastructureCategory,
  InfrastructureNode,
  PopulationArea,
  RiskBand,
  SimulateResponse,
} from '../types/nexus';
import {
  CATEGORY_META,
  CLASSIFICATION_META,
  EDGE_STATUS_META,
  RISK_BAND_META,
  formatPopulation,
} from '../utils/formatting';

interface InfrastructureMapProps {
  nodes: InfrastructureNode[];
  edges: DependencyEdge[];
  populationAreas: PopulationArea[];
  selectedNodeId: string | null;
  failedNodeIds: string[];
  simulation: SimulateResponse | null;
  onSelectNode: (nodeId: string) => void;
  onToggleFailNode: (nodeId: string) => void;
}

const ALL_CATEGORIES: InfrastructureCategory[] = [
  'electricity',
  'healthcare',
  'telecom',
  'water',
  'transport',
];

function CategoryGlyph({
  category,
  x,
  y,
  color,
}: {
  category: InfrastructureCategory;
  x: number;
  y: number;
  color: string;
}) {
  const props = { x: x - 8, y: y - 8, width: 16, height: 16, color, strokeWidth: 2.2 };
  switch (category) {
    case 'electricity':
      return <Zap {...props} />;
    case 'healthcare':
      return <HeartPulse {...props} />;
    case 'telecom':
      return <Radio {...props} />;
    case 'water':
      return <Droplets {...props} />;
    case 'transport':
      return <TrainFront {...props} />;
  }
}

export const InfrastructureMap: React.FC<InfrastructureMapProps> = ({
  nodes,
  edges,
  populationAreas,
  selectedNodeId,
  failedNodeIds,
  simulation,
  onSelectNode,
  onToggleFailNode,
}) => {
  const [viewMode, setViewMode] = useState<'topology' | 'geo'>('topology');
  const [visibleCats, setVisibleCats] = useState<Set<InfrastructureCategory>>(
    () => new Set(ALL_CATEGORIES),
  );
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dragRef = useRef<{ active: boolean; startX: number; startY: number; origX: number; origY: number }>({
    active: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
  });

  const impactMap = useMemo(() => {
    const map = new Map<string, ImpactedNodeResult>();
    if (simulation) {
      for (const item of simulation.impacted_nodes) {
        map.set(item.node_id, item);
      }
    }
    return map;
  }, [simulation]);

  // Identify edges participating in active cascade paths
  const activeCascadeEdges = useMemo(() => {
    const set = new Set<string>();
    if (!simulation) return set;
    for (const item of simulation.impacted_nodes) {
      for (const path of item.dependency_paths) {
        for (let i = 0; i < path.path_node_ids.length - 1; i++) {
          set.add(`${path.path_node_ids[i]}->${path.path_node_ids[i + 1]}`);
        }
      }
    }
    return set;
  }, [simulation]);

  // Compute node positions for topology vs geo projection
  const nodePositions = useMemo(() => {
    const coords = new Map<string, { x: number; y: number }>();
    const geoNodes = nodes.filter(
      (n) => n.latitude !== null && n.longitude !== null,
    );
    const lats = geoNodes.map((n) => n.latitude as number);
    const lons = geoNodes.map((n) => n.longitude as number);
    const minLat = lats.length ? Math.min(...lats) - 0.005 : 12.945;
    const maxLat = lats.length ? Math.max(...lats) + 0.005 : 13.005;
    const minLon = lons.length ? Math.min(...lons) - 0.006 : 77.575;
    const maxLon = lons.length ? Math.max(...lons) + 0.006 : 77.66;

    nodes.forEach((n, idx) => {
      if (viewMode === 'geo' && n.latitude !== null && n.longitude !== null) {
        const px = 90 + ((n.longitude - minLon) / Math.max(0.001, maxLon - minLon)) * 820;
        const py = 580 - ((n.latitude - minLat) / Math.max(0.001, maxLat - minLat)) * 500;
        coords.set(n.node_id, { x: px, y: py });
      } else {
        const fx = n.x ?? 120 + (idx % 6) * 145;
        const fy = n.y ?? 100 + Math.floor(idx / 6) * 150;
        coords.set(n.node_id, { x: fx, y: fy });
      }
    });
    return coords;
  }, [nodes, viewMode]);

  const toggleCategory = (cat: InfrastructureCategory) => {
    setVisibleCats((prev) => {
      const next = new Set(prev);
      if (next.has(cat) && next.size > 1) {
        next.delete(cat);
      } else {
        next.add(cat);
      }
      return next;
    });
  };

  const visibleNodeSet = useMemo(() => {
    return new Set(
      nodes.filter((n) => visibleCats.has(n.category)).map((n) => n.node_id),
    );
  }, [nodes, visibleCats]);

  const handleMouseDown = (e: React.MouseEvent<SVGSVGElement>) => {
    if ((e.target as HTMLElement).closest('[data-node-interactive="true"]')) {
      return;
    }
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origX: pan.x,
      origY: pan.y,
    };
  };

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!dragRef.current.active) return;
    setPan({
      x: dragRef.current.origX + (e.clientX - dragRef.current.startX),
      y: dragRef.current.origY + (e.clientY - dragRef.current.startY),
    });
  };

  const handleMouseUp = () => {
    dragRef.current.active = false;
  };

  const resetViewport = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  return (
    <section className="map-pane" aria-label="City Infrastructure Map">
      <div className="map-toolbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`chip ${viewMode === 'topology' ? 'active' : ''}`}
            onClick={() => setViewMode('topology')}
            title="Show logical dependency topology layout"
          >
            <Layers size={12} />
            Topology View
          </button>
          <button
            type="button"
            className={`chip ${viewMode === 'geo' ? 'active' : ''}`}
            onClick={() => setViewMode('geo')}
            title="Project assets by WGS84 latitude/longitude"
          >
            Geo Coordinates
          </button>

          <span style={{ color: '#475569', margin: '0 2px' }}>|</span>

          {ALL_CATEGORIES.map((cat) => {
            const meta = CATEGORY_META[cat];
            const active = visibleCats.has(cat);
            return (
              <button
                key={cat}
                type="button"
                className={`chip ${active ? 'active' : ''}`}
                onClick={() => toggleCategory(cat)}
                style={
                  active
                    ? { borderColor: meta.border, background: meta.bg, color: meta.color }
                    : undefined
                }
              >
                <span
                  style={{
                    width: 7,
                    height: 7,
                    borderRadius: '50%',
                    background: meta.color,
                    opacity: active ? 1 : 0.35,
                  }}
                />
                {meta.label}
              </button>
            );
          })}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setZoom((z) => Math.min(2.2, +(z + 0.15).toFixed(2)))}
            aria-label="Zoom in"
          >
            <ZoomIn size={13} />
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setZoom((z) => Math.max(0.6, +(z - 0.15).toFixed(2)))}
            aria-label="Zoom out"
          >
            <ZoomOut size={13} />
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={resetViewport}
            aria-label="Reset map zoom and pan"
          >
            <Maximize2 size={13} />
            Fit
          </button>
        </div>
      </div>

      <div className="map-canvas-wrap">
        {simulation && simulation.summary.failed_count > 0 && (
          <div className="incident-overlay">
            <div className="incident-pill" role="alert">
              <AlertOctagon size={15} />
              <span>
                INCIDENT SIMULATION ACTIVE: {simulation.summary.failed_count} Failed •{' '}
                {simulation.summary.affected_count} Downstream Affected • Est. Reach{' '}
                {formatPopulation(simulation.summary.total_estimated_population_exposed)}
              </span>
            </div>
          </div>
        )}

        <svg
          width="100%"
          height="100%"
          viewBox="0 0 1000 650"
          style={{ cursor: 'grab', display: 'block' }}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
        >
          <defs>
            <pattern id="nexus-grid" width="40" height="40" patternUnits="userSpaceOnUse">
              <path
                d="M 40 0 L 0 0 0 40"
                fill="none"
                stroke="rgba(148, 163, 184, 0.07)"
                strokeWidth="1"
              />
            </pattern>
            <marker
              id="arrow-default"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#64748b" />
            </marker>
            <marker
              id="arrow-verified"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#38bdf8" />
            </marker>
            <marker
              id="arrow-cascade"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="7"
              markerHeight="7"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#f97316" />
            </marker>
          </defs>

          <rect width="1000" height="650" fill="url(#nexus-grid)" />

          <g transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
            {/* Aggregate Population Exposure Zones */}
            {viewMode === 'topology' &&
              populationAreas.map((area) => (
                <g key={area.area_id} opacity={0.45}>
                  <circle
                    cx={area.x}
                    cy={area.y}
                    r={area.radius}
                    fill="rgba(56, 189, 248, 0.04)"
                    stroke="rgba(56, 189, 248, 0.16)"
                    strokeDasharray="4 6"
                  />
                  <text
                    x={area.x}
                    y={area.y - area.radius + 16}
                    textAnchor="middle"
                    fontSize="10"
                    fill="#64748b"
                    fontWeight={600}
                  >
                    {area.name} ({formatPopulation(area.population_value)} pop)
                  </text>
                </g>
              ))}

            {/* Directed Dependency Edges (sampled when >300 edges to preserve smooth 2D SVG zoom/pan) */}
            {(edges.length > 300
              ? edges
                  .filter(
                    (edge) =>
                      activeCascadeEdges.has(`${edge.source_node_id}->${edge.target_node_id}`) ||
                      (selectedNodeId !== null &&
                        (edge.source_node_id === selectedNodeId ||
                          edge.target_node_id === selectedNodeId)),
                  )
                  .slice(0, 240)
              : edges
            ).map((edge) => {
              if (
                !visibleNodeSet.has(edge.source_node_id) ||
                !visibleNodeSet.has(edge.target_node_id)
              ) {
                return null;
              }
              const srcPos = nodePositions.get(edge.source_node_id);
              const tgtPos = nodePositions.get(edge.target_node_id);
              if (!srcPos || !tgtPos) return null;

              const dx = tgtPos.x - srcPos.x;
              const dy = tgtPos.y - srcPos.y;
              const dist = Math.hypot(dx, dy) || 1;
              const pad = 28;
              const sx = srcPos.x + (dx / dist) * pad;
              const sy = srcPos.y + (dy / dist) * pad;
              const tx = tgtPos.x - (dx / dist) * pad;
              const ty = tgtPos.y - (dy / dist) * pad;

              // Subtle curve offset so bidirectional/parallel links remain distinct
              const nx = -dy / dist;
              const ny = dx / dist;
              const mx = (sx + tx) / 2 + nx * 16;
              const my = (sy + ty) / 2 + ny * 16;

              const isCascade = activeCascadeEdges.has(
                `${edge.source_node_id}->${edge.target_node_id}`,
              );
              const isRelatedToSelected =
                selectedNodeId &&
                (edge.source_node_id === selectedNodeId ||
                  edge.target_node_id === selectedNodeId);

              const statusStyle = EDGE_STATUS_META[edge.relationship_status];
              const strokeColor = isCascade
                ? '#f97316'
                : isRelatedToSelected
                  ? '#38bdf8'
                  : statusStyle.color;

              const markerEnd = isCascade
                ? 'url(#arrow-cascade)'
                : edge.relationship_status === 'verified' || isRelatedToSelected
                  ? 'url(#arrow-verified)'
                  : 'url(#arrow-default)';

              return (
                <path
                  key={edge.edge_id}
                  d={`M ${sx} ${sy} Q ${mx} ${my} ${tx} ${ty}`}
                  fill="none"
                  stroke={strokeColor}
                  strokeWidth={isCascade ? 2.6 : isRelatedToSelected ? 2.2 : 1.4}
                  strokeOpacity={isCascade || isRelatedToSelected ? 0.95 : 0.48}
                  strokeDasharray={
                    statusStyle.strokeDasharray === 'none'
                      ? undefined
                      : statusStyle.strokeDasharray
                  }
                  markerEnd={markerEnd}
                >
                  <title>
                    {`${edge.dependency_type} (${edge.relationship_status}): ${edge.rule_description ?? edge.evidence_source}`}
                  </title>
                </path>
              );
            })}

            {/* Infrastructure Nodes (lightweight dots for >250 node datasets + full badges for key nodes) */}
            {nodes.map((node, idx) => {
              if (!visibleNodeSet.has(node.node_id)) return null;
              const pos = nodePositions.get(node.node_id);
              if (!pos) return null;

              const catMeta = CATEGORY_META[node.category];
              const impact = impactMap.get(node.node_id);
              const isFailed = failedNodeIds.includes(node.node_id);
              const isSelected = selectedNodeId === node.node_id;

              const band: RiskBand = isFailed
                ? 'failed'
                : impact
                  ? impact.risk_band
                  : 'unaffected';
              const bandMeta = RISK_BAND_META[band];
              const clsMeta = CLASSIFICATION_META[node.data_classification];

              const ringColor =
                band === 'unaffected' ? catMeta.color : bandMeta.border;

              const renderCompactDot =
                nodes.length > 250 &&
                !isSelected &&
                !isFailed &&
                !(impact && impact.dependency_paths.length > 0) &&
                idx % Math.max(1, Math.floor(nodes.length / 80)) !== 0;

              if (renderCompactDot) {
                return (
                  <circle
                    key={node.node_id}
                    data-node-interactive="true"
                    cx={pos.x}
                    cy={pos.y}
                    r={4}
                    fill={ringColor}
                    fillOpacity={0.78}
                    stroke="#0f172a"
                    strokeWidth={0.8}
                    style={{ cursor: 'pointer' }}
                    onClick={() => onSelectNode(node.node_id)}
                  >
                    <title>{`${node.name} (${catMeta.label})`}</title>
                  </circle>
                );
              }

              return (
                <g
                  key={node.node_id}
                  data-node-interactive="true"
                  transform={`translate(${pos.x}, ${pos.y})`}
                  style={{ cursor: 'pointer' }}
                  tabIndex={0}
                  role="button"
                  aria-label={`${node.name}, ${catMeta.label}, status ${bandMeta.label}`}
                  onClick={() => onSelectNode(node.node_id)}
                  onDoubleClick={() => onToggleFailNode(node.node_id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectNode(node.node_id);
                    }
                  }}
                >
                  {/* Animated pulse for directly failed or critical nodes */}
                  {(isFailed || band === 'critical') && (
                    <circle
                      r={27}
                      fill="none"
                      stroke={bandMeta.border}
                      strokeWidth={2.5}
                      className="pulse-ring"
                    />
                  )}

                  {/* Selection Halo */}
                  {isSelected && (
                    <circle
                      r={28}
                      fill="none"
                      stroke="#f8fafc"
                      strokeWidth={2}
                      strokeDasharray="4 3"
                    />
                  )}

                  {/* Node Body */}
                  <circle
                    r={21}
                    fill={isFailed ? '#450a0a' : '#0f172a'}
                    stroke={ringColor}
                    strokeWidth={isFailed || band !== 'unaffected' ? 3 : 2}
                  />

                  <CategoryGlyph
                    category={node.category}
                    x={0}
                    y={0}
                    color={isFailed ? '#fca5a5' : catMeta.color}
                  />

                  {/* Non-color-only Status Tag (top right) */}
                  <g transform="translate(14, -22)">
                    <rect
                      x={0}
                      y={0}
                      width={band === 'unaffected' ? 24 : 44}
                      height={15}
                      rx={4}
                      fill="#0b1120"
                      stroke={bandMeta.border}
                      strokeWidth={1.2}
                    />
                    <text
                      x={band === 'unaffected' ? 12 : 22}
                      y={10.5}
                      textAnchor="middle"
                      fontSize="8.5"
                      fontWeight={800}
                      fill={bandMeta.color}
                    >
                      {band === 'unaffected'
                        ? 'OK'
                        : impact && !isFailed
                          ? `${bandMeta.shortTag} ${Math.round(impact.risk_score)}`
                          : bandMeta.shortTag}
                    </text>
                  </g>

                  {/* Data Classification Micro-tag (top left) */}
                  <g transform="translate(-36, -22)">
                    <rect
                      x={0}
                      y={0}
                      width={26}
                      height={13}
                      rx={3}
                      fill="#0f172a"
                      stroke={`${clsMeta.color}88`}
                      strokeWidth={1}
                    />
                    <text
                      x={13}
                      y={9.5}
                      textAnchor="middle"
                      fontSize="7.5"
                      fontWeight={700}
                      fill={clsMeta.color}
                    >
                      {node.data_classification === 'real_source_fact'
                        ? 'REAL'
                        : node.data_classification === 'modeled_assumption'
                          ? 'MOD'
                          : node.data_classification === 'verified_relationship'
                            ? 'VER'
                            : 'SYN'}
                    </text>
                  </g>

                  {/* Label Pill */}
                  <g transform="translate(0, 27)">
                    <rect
                      x={-68}
                      y={0}
                      width={136}
                      height={18}
                      rx={4}
                      fill="rgba(7, 13, 24, 0.88)"
                      stroke={isSelected ? '#38bdf8' : 'rgba(148,163,184,0.22)'}
                    />
                    <text
                      x={0}
                      y={12}
                      textAnchor="middle"
                      fontSize="9.5"
                      fontWeight={600}
                      fill="#f1f5f9"
                    >
                      {node.name.length > 23 ? `${node.name.slice(0, 21)}…` : node.name}
                    </text>
                  </g>
                </g>
              );
            })}
          </g>
        </svg>

        {/* Accessible Legend */}
        <div className="map-legend" aria-label="Map and provenance legend">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <strong style={{ color: '#cbd5e1' }}>Severity:</strong>
            {(['failed', 'critical', 'high', 'moderate', 'low', 'unaffected'] as RiskBand[]).map(
              (b) => (
                <span key={b} style={{ color: RISK_BAND_META[b].color, fontWeight: 700 }}>
                  [{RISK_BAND_META[b].shortTag}]
                </span>
              ),
            )}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <strong style={{ color: '#cbd5e1' }}>Links:</strong>
            <span style={{ color: '#94a3b8' }}>— — Modeled</span>
            <span style={{ color: '#a78bfa' }}>··· Synthetic</span>
            <span style={{ color: '#38bdf8' }}>─── Verified</span>
            <span style={{ color: '#64748b' }}>(Double-click node to toggle failure)</span>
          </div>
        </div>
      </div>
    </section>
  );
};
