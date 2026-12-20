import React, { useMemo, useRef } from 'react';
import { Line } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type {
  DependencyEdge,
  InfrastructureNode,
  SimulateResponse,
} from '../../types/nexus';
import { nodeToWorldPos } from './cityCoords';

interface DependencyLines3DProps {
  nodes: InfrastructureNode[];
  edges: DependencyEdge[];
  worldSpread: number;
  visibleNodeIds: Set<string>;
  selectedNodeId: string | null;
  simulation: SimulateResponse | null;
  activeCascadeHop: number;
  animationSpeed: number;
  isAnimating: boolean;
}

interface PulseTravelerProps {
  curve: THREE.QuadraticBezierCurve3;
  color: string;
  speed: number;
  isAnimating: boolean;
  phaseOffset: number;
}

const PulseTraveler: React.FC<PulseTravelerProps> = ({
  curve,
  color,
  speed,
  isAnimating,
  phaseOffset,
}) => {
  const meshRef = useRef<THREE.Mesh>(null);

  useFrame(({ clock }) => {
    if (!meshRef.current) return;
    const t = isAnimating
      ? (clock.getElapsedTime() * 0.55 * speed + phaseOffset) % 1
      : 0.5;
    const pt = curve.getPoint(t);
    meshRef.current.position.copy(pt);
  });

  return (
    <mesh ref={meshRef}>
      <sphereGeometry args={[0.2, 10, 10]} />
      <meshBasicMaterial color={color} />
    </mesh>
  );
};

export const DependencyLines3D: React.FC<DependencyLines3DProps> = ({
  nodes,
  edges,
  worldSpread,
  visibleNodeIds,
  selectedNodeId,
  simulation,
  activeCascadeHop,
  animationSpeed,
  isAnimating,
}) => {
  const posMap = useMemo(() => {
    const map = new Map<string, [number, number, number]>();
    for (const n of nodes) {
      map.set(n.node_id, nodeToWorldPos(n, worldSpread));
    }
    return map;
  }, [nodes, worldSpread]);

  // Map active causal edges and their hop index from backend simulation paths
  const activeEdgeHops = useMemo(() => {
    const map = new Map<string, number>();
    if (!simulation) return map;
    for (const item of simulation.impacted_nodes) {
      for (const path of item.dependency_paths) {
        for (let i = 0; i < path.path_node_ids.length - 1; i++) {
          const key = `${path.path_node_ids[i]}->${path.path_node_ids[i + 1]}`;
          const hopStep = i + 1;
          const prev = map.get(key);
          if (prev === undefined || hopStep < prev) {
            map.set(key, hopStep);
          }
        }
      }
    }
    return map;
  }, [simulation]);

  const { renderedEdges, backgroundLinePositions } = useMemo(() => {
    const visibleEdges = edges.filter(
      (e) =>
        visibleNodeIds.has(e.source_node_id) &&
        visibleNodeIds.has(e.target_node_id),
    );

    const largeMode = visibleEdges.length > 320;
    let bgPositions: Float32Array | null = null;
    let detailSourceEdges = visibleEdges;

    if (largeMode) {
      const priorityEdges: DependencyEdge[] = [];
      const bgEdges: DependencyEdge[] = [];

      for (const edge of visibleEdges) {
        const causalHop = activeEdgeHops.get(
          `${edge.source_node_id}->${edge.target_node_id}`,
        );
        const isCascadeActive =
          causalHop !== undefined && causalHop <= activeCascadeHop;
        const isSelectedRelated =
          selectedNodeId &&
          (edge.source_node_id === selectedNodeId ||
            edge.target_node_id === selectedNodeId);

        if (isCascadeActive || isSelectedRelated) {
          priorityEdges.push(edge);
        } else {
          bgEdges.push(edge);
        }
      }

      // If few cascade/selected edges, keep a small sample of high-weight backbone arcs
      if (priorityEdges.length < 80) {
        for (const e of bgEdges.slice(0, 80 - priorityEdges.length)) {
          priorityEdges.push(e);
        }
      }
      detailSourceEdges = priorityEdges.slice(0, 220);

      // Batch remaining structural topology into one GPU LineSegments draw call (up to 6,000 edges)
      const bgSample = bgEdges.slice(0, 6000);
      const arr = new Float32Array(bgSample.length * 6);
      let cursor = 0;
      for (const e of bgSample) {
        const p1 = posMap.get(e.source_node_id);
        const p2 = posMap.get(e.target_node_id);
        if (!p1 || !p2) continue;
        arr[cursor++] = p1[0];
        arr[cursor++] = 0.65;
        arr[cursor++] = p1[2];
        arr[cursor++] = p2[0];
        arr[cursor++] = 0.65;
        arr[cursor++] = p2[2];
      }
      bgPositions = arr.subarray(0, cursor);
    }

    const detailed = detailSourceEdges
      .map((edge, idx) => {
        const p1 = posMap.get(edge.source_node_id);
        const p2 = posMap.get(edge.target_node_id);
        if (!p1 || !p2) return null;

        const start = new THREE.Vector3(p1[0], 1.1, p1[2]);
        const end = new THREE.Vector3(p2[0], 1.1, p2[2]);
        const dist = start.distanceTo(end);
        const mid = start
          .clone()
          .add(end)
          .multiplyScalar(0.5)
          .add(new THREE.Vector3(0, Math.min(5.2, 1.4 + dist * 0.14), 0));

        const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
        const points = curve.getPoints(20).map((v) => [v.x, v.y, v.z] as [number, number, number]);

        const causalHop = activeEdgeHops.get(
          `${edge.source_node_id}->${edge.target_node_id}`,
        );
        const isCascadeActive =
          causalHop !== undefined && causalHop <= activeCascadeHop;
        const isSelectedRelated =
          selectedNodeId &&
          (edge.source_node_id === selectedNodeId ||
            edge.target_node_id === selectedNodeId);

        let color = '#475569';
        if (edge.relationship_status === 'verified') color = '#38bdf8';
        else if (edge.relationship_status === 'synthetic') color = '#a78bfa';
        else color = '#64748b';

        if (isSelectedRelated) color = '#38bdf8';
        if (isCascadeActive) {
          color = causalHop === 1 ? '#ef4444' : '#f97316';
        }

        const dashed = edge.relationship_status !== 'verified';
        const dashSize = edge.relationship_status === 'synthetic' ? 0.25 : 0.65;
        const gapSize = edge.relationship_status === 'synthetic' ? 0.35 : 0.4;

        return {
          edge,
          curve,
          points,
          color,
          dashed,
          dashSize,
          gapSize,
          isCascadeActive,
          isSelectedRelated,
          phaseOffset: (idx * 0.17) % 1,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    return { renderedEdges: detailed, backgroundLinePositions: bgPositions };
  }, [edges, visibleNodeIds, posMap, activeEdgeHops, activeCascadeHop, selectedNodeId]);

  return (
    <group>
      {backgroundLinePositions && backgroundLinePositions.length > 0 && (
        <lineSegments>
          <bufferGeometry>
            <bufferAttribute
              attach="attributes-position"
              args={[backgroundLinePositions, 3]}
              count={backgroundLinePositions.length / 3}
            />
          </bufferGeometry>
          <lineBasicMaterial color="#64748b" transparent opacity={0.18} />
        </lineSegments>
      )}
      {renderedEdges.map((item) => (
        <group key={item.edge.edge_id}>
          <Line
            points={item.points}
            color={item.color}
            lineWidth={
              item.isCascadeActive ? 3.2 : item.isSelectedRelated ? 2.4 : 1.3
            }
            transparent
            opacity={
              item.isCascadeActive || item.isSelectedRelated ? 0.95 : 0.45
            }
            dashed={item.dashed}
            dashSize={item.dashSize}
            gapSize={item.gapSize}
          />
          {item.isCascadeActive && (
            <PulseTraveler
              curve={item.curve}
              color={item.color}
              speed={animationSpeed}
              isAnimating={isAnimating}
              phaseOffset={item.phaseOffset}
            />
          )}
        </group>
      ))}
    </group>
  );
};
