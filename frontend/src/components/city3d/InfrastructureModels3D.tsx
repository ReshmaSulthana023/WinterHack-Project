import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Html } from '@react-three/drei';
import { type ThreeEvent, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type {
  ImpactedNodeResult,
  InfrastructureNode,
  RiskBand,
} from '../../types/nexus';
import { CATEGORY_META } from '../../utils/formatting';
import { getStatusVisual, nodeToWorldPos } from './cityCoords';

interface InfrastructureModels3DProps {
  nodes: InfrastructureNode[];
  worldSpread: number;
  impactMap: Map<string, ImpactedNodeResult>;
  selectedNodeId: string | null;
  failedNodeIds: string[];
  activeCascadeHop: number;
  highlightAffected: boolean;
  showLabels: boolean;
  onSelectNode: (nodeId: string) => void;
  onToggleFailNode: (nodeId: string) => void;
}

interface FacilityModelProps {
  node: InfrastructureNode;
  worldSpread: number;
  effectiveBand: RiskBand | null;
  impact: ImpactedNodeResult | null;
  isSelected: boolean;
  isFailed: boolean;
  highlightAffected: boolean;
  showLabels: boolean;
  onSelectNode: (nodeId: string) => void;
  onToggleFailNode: (nodeId: string) => void;
}

const FacilityNode3D: React.FC<FacilityModelProps> = ({
  node,
  worldSpread,
  effectiveBand,
  impact,
  isSelected,
  isFailed,
  highlightAffected,
  showLabels,
  onSelectNode,
  onToggleFailNode,
}) => {
  const [hovered, setHovered] = useState(false);
  const pulseRingRef = useRef<THREE.Mesh>(null);
  const beaconRef = useRef<THREE.Mesh>(null);
  const skimmerRef = useRef<THREE.Mesh>(null);

  const pos = nodeToWorldPos(node, worldSpread);
  const statusVis = getStatusVisual(effectiveBand, node.baseline_status);
  const catMeta = CATEGORY_META[node.category];

  const isCriticalOrFailed =
    effectiveBand === 'failed' || effectiveBand === 'critical';
  const isImpacted =
    effectiveBand !== null && effectiveBand !== 'unaffected';

  const accentColor = highlightAffected || isFailed ? statusVis.color : catMeta.color;
  const emissiveIntensity = isFailed
    ? 0.9
    : isImpacted && highlightAffected
      ? 0.55
      : hovered || isSelected
        ? 0.45
        : 0.2;

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (pulseRingRef.current && isCriticalOrFailed) {
      const s = 1 + ((t * 1.4) % 1.2);
      pulseRingRef.current.scale.set(s, s, 1);
      const mat = pulseRingRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = Math.max(0, 0.85 - ((t * 1.4) % 1.2) * 0.7);
    }
    if (beaconRef.current) {
      const mat = beaconRef.current.material as THREE.MeshStandardMaterial;
      mat.emissiveIntensity = isCriticalOrFailed
        ? 1.1 + Math.sin(t * 7) * 0.8
        : 0.4 + Math.sin(t * 2.5) * 0.2;
    }
    if (skimmerRef.current && !isFailed) {
      skimmerRef.current.rotation.y = t * 0.45;
    }
  });

  const renderArchitecture = () => {
    const nid = node.node_id;

    // ELECTRICITY
    if (node.category === 'electricity') {
      if (nid.includes('feeder')) {
        // High-voltage transmission pylon
        return (
          <group>
            <mesh position={[0, 1.8, 0]} castShadow>
              <cylinderGeometry args={[0.18, 0.65, 3.6, 4]} />
              <meshStandardMaterial color="#475569" metalness={0.75} roughness={0.35} />
            </mesh>
            <mesh position={[0, 2.9, 0]} castShadow>
              <boxGeometry args={[2.1, 0.14, 0.2]} />
              <meshStandardMaterial color="#64748b" metalness={0.7} roughness={0.3} />
            </mesh>
            <mesh position={[0, 2.2, 0]} castShadow>
              <boxGeometry args={[1.6, 0.12, 0.18]} />
              <meshStandardMaterial color="#64748b" metalness={0.7} roughness={0.3} />
            </mesh>
            <mesh ref={beaconRef} position={[0, 3.75, 0]}>
              <sphereGeometry args={[0.2, 12, 12]} />
              <meshStandardMaterial
                color={accentColor}
                emissive={accentColor}
                emissiveIntensity={0.8}
              />
            </mesh>
          </group>
        );
      }
      if (nid.includes('microgrid')) {
        // Solar microgrid + battery storage container
        return (
          <group>
            <mesh position={[-0.55, 0.45, 0]} castShadow>
              <boxGeometry args={[0.9, 0.8, 1.3]} />
              <meshStandardMaterial color="#1e293b" metalness={0.5} roughness={0.4} />
            </mesh>
            {[-0.35, 0.35].map((zOff, i) => (
              <mesh
                key={i}
                position={[0.55, 0.52, zOff]}
                rotation={[-0.4, 0, 0]}
                castShadow
              >
                <boxGeometry args={[1.1, 0.08, 0.52]} />
                <meshStandardMaterial
                  color="#1d4ed8"
                  emissive={accentColor}
                  emissiveIntensity={emissiveIntensity * 0.6}
                  metalness={0.6}
                  roughness={0.2}
                />
              </mesh>
            ))}
          </group>
        );
      }
      // Electrical Substation: transformer bays + ceramic bushings + busbar
      return (
        <group>
          <mesh position={[-0.55, 0.65, -0.35]} castShadow>
            <boxGeometry args={[0.95, 1.25, 0.85]} />
            <meshStandardMaterial
              color="#334155"
              emissive={accentColor}
              emissiveIntensity={emissiveIntensity * 0.45}
              metalness={0.65}
              roughness={0.35}
            />
          </mesh>
          <mesh position={[0.55, 0.65, -0.35]} castShadow>
            <boxGeometry args={[0.95, 1.25, 0.85]} />
            <meshStandardMaterial
              color="#334155"
              emissive={accentColor}
              emissiveIntensity={emissiveIntensity * 0.45}
              metalness={0.65}
              roughness={0.35}
            />
          </mesh>
          <mesh position={[0, 0.55, 0.65]} castShadow>
            <boxGeometry args={[2.0, 0.95, 0.65]} />
            <meshStandardMaterial color="#1e293b" metalness={0.5} roughness={0.5} />
          </mesh>
          {/* Insulator bushings */}
          {[-0.75, -0.25, 0.25, 0.75].map((bx, idx) => (
            <mesh key={idx} position={[bx, 1.48, -0.35]}>
              <cylinderGeometry args={[0.07, 0.09, 0.45, 8]} />
              <meshStandardMaterial
                color={accentColor}
                emissive={accentColor}
                emissiveIntensity={0.6}
              />
            </mesh>
          ))}
        </group>
      );
    }

    // HEALTHCARE
    if (node.category === 'healthcare') {
      const isMainHosp = nid.includes('city-general');
      const hScale = isMainHosp ? 1.3 : 1.0;
      return (
        <group scale={[hScale, hScale, hScale]}>
          {/* Main medical wing */}
          <mesh position={[0, 0.95, 0]} castShadow>
            <boxGeometry args={[2.1, 1.8, 1.3]} />
            <meshStandardMaterial
              color="#cbd5e1"
              emissive={accentColor}
              emissiveIntensity={emissiveIntensity * 0.35}
              roughness={0.4}
            />
          </mesh>
          {/* Upper ICU tower */}
          <mesh position={[-0.35, 2.05, 0]} castShadow>
            <boxGeometry args={[1.1, 0.6, 0.95]} />
            <meshStandardMaterial color="#e2e8f0" roughness={0.35} />
          </mesh>
          {/* Rooftop Helipad */}
          <mesh position={[0.55, 1.88, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[0.42, 16]} />
            <meshStandardMaterial color="#334155" />
          </mesh>
          {/* Medical Cross Emblem */}
          <mesh position={[0, 1.2, 0.68]}>
            <boxGeometry args={[0.55, 0.16, 0.06]} />
            <meshStandardMaterial
              color={isFailed ? '#ef4444' : '#f43f5e'}
              emissive={isFailed ? '#ef4444' : '#f43f5e'}
              emissiveIntensity={0.85}
            />
          </mesh>
          <mesh position={[0, 1.2, 0.68]}>
            <boxGeometry args={[0.16, 0.55, 0.06]} />
            <meshStandardMaterial
              color={isFailed ? '#ef4444' : '#f43f5e'}
              emissive={isFailed ? '#ef4444' : '#f43f5e'}
              emissiveIntensity={0.85}
            />
          </mesh>
        </group>
      );
    }

    // TELECOM
    if (node.category === 'telecom') {
      if (nid.includes('tower')) {
        // Tall Cellular Monopole / Lattice Tower
        return (
          <group>
            <mesh position={[0, 0.35, 0]} castShadow>
              <boxGeometry args={[1.2, 0.6, 1.2]} />
              <meshStandardMaterial color="#1e293b" roughness={0.6} />
            </mesh>
            <mesh position={[0, 2.15, 0]} castShadow>
              <cylinderGeometry args={[0.1, 0.24, 3.6, 8]} />
              <meshStandardMaterial color="#94a3b8" metalness={0.8} roughness={0.25} />
            </mesh>
            {/* Tri-sector antenna ring */}
            <mesh position={[0, 3.4, 0]}>
              <cylinderGeometry args={[0.52, 0.52, 0.36, 6]} />
              <meshStandardMaterial
                color="#475569"
                emissive={accentColor}
                emissiveIntensity={emissiveIntensity * 0.7}
              />
            </mesh>
            <mesh ref={beaconRef} position={[0, 4.1, 0]}>
              <sphereGeometry args={[0.18, 12, 12]} />
              <meshStandardMaterial
                color={accentColor}
                emissive={accentColor}
                emissiveIntensity={0.95}
              />
            </mesh>
          </group>
        );
      }
      // Core Telecom Exchange / Dispatch Relay with rooftop dishes
      return (
        <group>
          <mesh position={[0, 0.85, 0]} castShadow>
            <boxGeometry args={[1.9, 1.6, 1.5]} />
            <meshStandardMaterial
              color="#1e1b4b"
              emissive={accentColor}
              emissiveIntensity={emissiveIntensity * 0.45}
              metalness={0.45}
              roughness={0.35}
            />
          </mesh>
          <mesh position={[-0.45, 1.9, 0.15]} rotation={[0.4, 0, -0.3]}>
            <coneGeometry args={[0.38, 0.25, 12]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.6} />
          </mesh>
          <mesh position={[0.45, 1.9, -0.15]} rotation={[0.4, 0.5, 0.25]}>
            <coneGeometry args={[0.32, 0.22, 12]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.6} />
          </mesh>
        </group>
      );
    }

    // WATER
    if (node.category === 'water') {
      if (nid.includes('treatment')) {
        // Water Treatment Plant: twin clarifier basins + rotating bridge skimmer
        return (
          <group>
            <mesh position={[-0.68, 0.4, 0]} castShadow>
              <cylinderGeometry args={[0.72, 0.76, 0.72, 20]} />
              <meshStandardMaterial color="#334155" roughness={0.5} />
            </mesh>
            <mesh position={[-0.68, 0.77, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <circleGeometry args={[0.64, 20]} />
              <meshStandardMaterial
                color="#0284c7"
                emissive={accentColor}
                emissiveIntensity={emissiveIntensity * 0.55}
              />
            </mesh>
            <mesh ref={skimmerRef} position={[-0.68, 0.82, 0]}>
              <boxGeometry args={[1.22, 0.08, 0.12]} />
              <meshStandardMaterial color="#cbd5e1" />
            </mesh>
            <mesh position={[0.7, 0.6, 0]} castShadow>
              <boxGeometry args={[0.95, 1.15, 1.4]} />
              <meshStandardMaterial color="#1e293b" roughness={0.5} />
            </mesh>
          </group>
        );
      }
      // Elevated Water Tank / Pumping Station
      return (
        <group>
          <mesh position={[0, 1.0, 0]} castShadow>
            <cylinderGeometry args={[0.38, 0.55, 1.9, 8]} />
            <meshStandardMaterial color="#475569" metalness={0.6} roughness={0.4} />
          </mesh>
          <mesh position={[0, 2.25, 0]} castShadow>
            <cylinderGeometry args={[0.88, 0.82, 1.05, 18]} />
            <meshStandardMaterial
              color="#0369a1"
              emissive={accentColor}
              emissiveIntensity={emissiveIntensity * 0.55}
              roughness={0.35}
            />
          </mesh>
        </group>
      );
    }

    // TRANSPORT
    if (nid.includes('bridge')) {
      // Twin-pylon cable-stayed arterial bridge span
      return (
        <group>
          <mesh position={[0, 0.65, 0]} castShadow>
            <boxGeometry args={[3.2, 0.24, 1.2]} />
            <meshStandardMaterial
              color="#334155"
              emissive={accentColor}
              emissiveIntensity={emissiveIntensity * 0.4}
            />
          </mesh>
          {[-0.95, 0.95].map((px, i) => (
            <mesh key={i} position={[px, 1.55, 0]} castShadow>
              <boxGeometry args={[0.24, 2.1, 1.3]} />
              <meshStandardMaterial color="#64748b" metalness={0.5} />
            </mesh>
          ))}
        </group>
      );
    }

    // Metro Hub / Rail Signal / EV Bus Depot
    return (
      <group>
        <mesh position={[0, 0.65, 0]} castShadow>
          <boxGeometry args={[2.2, 1.1, 1.35]} />
          <meshStandardMaterial
            color="#064e3b"
            emissive={accentColor}
            emissiveIntensity={emissiveIntensity * 0.45}
            roughness={0.35}
            metalness={0.4}
          />
        </mesh>
        <mesh position={[0, 1.32, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.62, 0.62, 2.25, 12, 1, false, 0, Math.PI]} />
          <meshStandardMaterial color="#38bdf8" transparent opacity={0.42} metalness={0.7} />
        </mesh>
      </group>
    );
  };

  return (
    <group
      position={pos}
      onClick={(e) => {
        e.stopPropagation();
        onSelectNode(node.node_id);
      }}
      onDoubleClick={(e) => {
        e.stopPropagation();
        onToggleFailNode(node.node_id);
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        setHovered(false);
        document.body.style.cursor = 'auto';
      }}
    >
      {/* Status Platform Ring */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.04, 0]}>
        <ringGeometry args={[1.38, 1.65, 28]} />
        <meshBasicMaterial color={accentColor} transparent opacity={0.85} />
      </mesh>

      {/* Selected Outer Halo */}
      {(isSelected || hovered) && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.05, 0]}>
          <ringGeometry args={[1.82, 2.04, 32]} />
          <meshBasicMaterial color="#f8fafc" transparent opacity={0.92} />
        </mesh>
      )}

      {/* Animated Failure / Critical Shockwave Ring */}
      {isCriticalOrFailed && (
        <mesh
          ref={pulseRingRef}
          rotation={[-Math.PI / 2, 0, 0]}
          position={[0, 0.06, 0]}
        >
          <ringGeometry args={[1.6, 1.95, 32]} />
          <meshBasicMaterial color="#ef4444" transparent opacity={0.8} />
        </mesh>
      )}

      {/* Procedural Architectural Mesh */}
      {renderArchitecture()}

      {/* Persistent Label OR Hover Tooltip */}
      {(showLabels || hovered || isSelected) && (
        <Html
          position={[0, node.category === 'telecom' && node.node_id.includes('tower') ? 4.7 : 3.1, 0]}
          center
          distanceFactor={26}
          zIndexRange={[20, 0]}
          style={{ pointerEvents: 'none' }}
        >
          <div
            style={{
              background: 'rgba(5, 10, 20, 0.92)',
              border: `1px solid ${isSelected ? '#38bdf8' : statusVis.color}`,
              borderRadius: 7,
              padding: hovered ? '6px 9px' : '3px 7px',
              color: '#f1f5f9',
              fontSize: 10.5,
              whiteSpace: 'nowrap',
              boxShadow: '0 8px 20px rgba(0,0,0,0.55)',
              backdropFilter: 'blur(6px)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span
                style={{
                  fontWeight: 800,
                  fontSize: 9,
                  padding: '1px 4px',
                  borderRadius: 3,
                  background: `${statusVis.color}28`,
                  color: statusVis.color,
                  border: `1px solid ${statusVis.color}88`,
                }}
              >
                {statusVis.shortTag}
                {impact && !isFailed && effectiveBand !== 'unaffected'
                  ? ` ${Math.round(impact.risk_score)}`
                  : ''}
              </span>
              <span style={{ fontWeight: 700 }}>{node.name}</span>
            </div>
            {hovered && (
              <div style={{ fontSize: 9.5, color: '#94a3b8', marginTop: 3 }}>
                {catMeta.label} •{' '}
                {node.data_classification.replace('_', ' ')} • Crit:{' '}
                {node.criticality !== null ? `${node.criticality}/100` : 'Unknown'}
              </div>
            )}
          </div>
        </Html>
      )}
    </group>
  );
};

interface InstancedNodesLayerProps {
  items: Array<{
    node: InfrastructureNode;
    color: string;
    height: number;
  }>;
  worldSpread: number;
  onSelectNode: (nodeId: string) => void;
  onToggleFailNode: (nodeId: string) => void;
}

const InstancedNodesLayer: React.FC<InstancedNodesLayerProps> = ({
  items,
  worldSpread,
  onSelectNode,
  onToggleFailNode,
}) => {
  const meshRef = useRef<THREE.InstancedMesh>(null);

  useLayoutEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    for (let i = 0; i < items.length; i++) {
      const { node, color: hex, height } = items[i];
      const [px, , pz] = nodeToWorldPos(node, worldSpread);
      dummy.position.set(px, height * 0.5, pz);
      dummy.scale.set(0.75, height, 0.75);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      color.set(hex);
      mesh.setColorAt(i, color);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [items, worldSpread]);

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (e.instanceId !== undefined && items[e.instanceId]) {
      onSelectNode(items[e.instanceId].node.node_id);
    }
  };

  const handleDoubleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (e.instanceId !== undefined && items[e.instanceId]) {
      onToggleFailNode(items[e.instanceId].node.node_id);
    }
  };

  if (items.length === 0) return null;

  return (
    <instancedMesh
      ref={meshRef}
      args={[undefined, undefined, items.length]}
      onClick={handleClick}
      onDoubleClick={handleDoubleClick}
    >
      <boxGeometry args={[1, 1, 1]} />
      <meshStandardMaterial metalness={0.35} roughness={0.55} />
    </instancedMesh>
  );
};

export const InfrastructureModels3D: React.FC<InfrastructureModels3DProps> = ({
  nodes,
  worldSpread,
  impactMap,
  selectedNodeId,
  failedNodeIds,
  activeCascadeHop,
  highlightAffected,
  showLabels,
  onSelectNode,
  onToggleFailNode,
}) => {
  const { heroNodes, instancedItems } = useMemo(() => {
    const failedSet = new Set(failedNodeIds);
    const computeBand = (node: InfrastructureNode): RiskBand | null => {
      const impact = impactMap.get(node.node_id) ?? null;
      const isFailed = failedSet.has(node.node_id);
      if (isFailed) return 'failed';
      if (impact && impact.risk_band !== 'unaffected') {
        return impact.hop_distance <= activeCascadeHop ? impact.risk_band : 'unaffected';
      }
      return impact ? 'unaffected' : null;
    };

    // Small/medium networks: render every node as full architectural 3D geometry
    if (nodes.length <= 180) {
      return {
        heroNodes: nodes.map((node) => ({
          node,
          impact: impactMap.get(node.node_id) ?? null,
          isFailed: failedSet.has(node.node_id),
          effectiveBand: computeBand(node),
        })),
        instancedItems: [] as Array<{
          node: InfrastructureNode;
          color: string;
          height: number;
        }>,
      };
    }

    // Large networks (e.g. 10k nodes): render hero models for failed/selected/top critical hubs
    // and GPU InstancedMesh for the remaining thousands at 60 FPS.
    const scored = nodes.map((node) => {
      const impact = impactMap.get(node.node_id) ?? null;
      const isFailed = failedSet.has(node.node_id);
      const isSelected = node.node_id === selectedNodeId;
      const priority =
        (isSelected ? 10000 : 0) +
        (isFailed ? 5000 : 0) +
        (impact ? impact.contributing_factors.dependency_impact : 0) +
        (impact && impact.risk_band !== 'unaffected' ? impact.risk_score * 5 : 0) +
        (node.category === 'electricity' ? 40 : 0) +
        (node.criticality ?? 50);
      return { node, impact, isFailed, priority };
    });
    scored.sort((a, b) => b.priority - a.priority);

    const heroLimit = 96;
    const heroSet = new Set(scored.slice(0, heroLimit).map((s) => s.node.node_id));
    const heroes: Array<{
      node: InfrastructureNode;
      impact: ImpactedNodeResult | null;
      isFailed: boolean;
      effectiveBand: RiskBand | null;
    }> = [];
    const instanced: Array<{
      node: InfrastructureNode;
      color: string;
      height: number;
    }> = [];

    for (const s of scored) {
      const effectiveBand = computeBand(s.node);
      if (heroSet.has(s.node.node_id)) {
        heroes.push({
          node: s.node,
          impact: s.impact,
          isFailed: s.isFailed,
          effectiveBand,
        });
      } else {
        const statusVis = getStatusVisual(effectiveBand, s.node.baseline_status);
        const catMeta = CATEGORY_META[s.node.category];
        const isImpacted = effectiveBand !== null && effectiveBand !== 'unaffected';
        const color =
          (highlightAffected && isImpacted) || s.isFailed ? statusVis.color : catMeta.color;
        const height = 0.85 + ((s.node.criticality ?? 50) / 100) * 1.4;
        instanced.push({ node: s.node, color, height });
      }
    }

    return { heroNodes: heroes, instancedItems: instanced };
  }, [
    nodes,
    impactMap,
    selectedNodeId,
    failedNodeIds,
    activeCascadeHop,
    highlightAffected,
  ]);

  return (
    <group>
      {instancedItems.length > 0 && (
        <InstancedNodesLayer
          items={instancedItems}
          worldSpread={worldSpread}
          onSelectNode={onSelectNode}
          onToggleFailNode={onToggleFailNode}
        />
      )}

      {heroNodes.map((h) => (
        <FacilityNode3D
          key={h.node.node_id}
          node={h.node}
          worldSpread={worldSpread}
          effectiveBand={h.effectiveBand}
          impact={h.impact}
          isSelected={selectedNodeId === h.node.node_id}
          isFailed={h.isFailed}
          highlightAffected={highlightAffected}
          showLabels={showLabels}
          onSelectNode={onSelectNode}
          onToggleFailNode={onToggleFailNode}
        />
      ))}
    </group>
  );
};
