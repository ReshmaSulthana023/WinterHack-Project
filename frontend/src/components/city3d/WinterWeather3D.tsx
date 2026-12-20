import React, { useMemo, useRef } from 'react';
import { Html, Line } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type {
  InfrastructureNode,
  RoadAccessibilityResult,
  WinterHazardInputs,
} from '../../types/nexus';
import { nodeToWorldPos } from './cityCoords';

interface WinterWeather3DProps {
  hazard: WinterHazardInputs;
  nodes: InfrastructureNode[];
  worldSpread: number;
  roadAccessibility: RoadAccessibilityResult[];
  selectedNodeId: string | null;
  showLabels: boolean;
}

const MAX_SNOWFLAKES = 900;

export const WinterWeather3D: React.FC<WinterWeather3DProps> = ({
  hazard,
  nodes,
  worldSpread,
  roadAccessibility,
  selectedNodeId,
  showLabels,
}) => {
  const pointsRef = useRef<THREE.Points>(null);

  const nodePosMap = useMemo(() => {
    const map = new Map<string, [number, number, number]>();
    for (const node of nodes) {
      map.set(node.node_id, nodeToWorldPos(node, worldSpread));
    }
    return map;
  }, [nodes, worldSpread]);

  // Deterministic initial snowflake cloud
  const { positions, speeds } = useMemo(() => {
    const pos = new Float32Array(MAX_SNOWFLAKES * 3);
    const spd = new Float32Array(MAX_SNOWFLAKES);
    let seed = 1337;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };
    const spanX = 68 * worldSpread;
    const spanZ = 48 * worldSpread;
    for (let i = 0; i < MAX_SNOWFLAKES; i++) {
      pos[i * 3] = (rand() - 0.5) * spanX;
      pos[i * 3 + 1] = rand() * 26 + 0.5;
      pos[i * 3 + 2] = (rand() - 0.5) * spanZ;
      spd[i] = 0.7 + rand() * 0.9;
    }
    return { positions: pos, speeds: spd };
  }, [worldSpread]);

  const activeCount = useMemo(() => {
    if (hazard.snowfall_intensity <= 4) return 0;
    return Math.min(MAX_SNOWFLAKES, Math.round((hazard.snowfall_intensity / 100) * MAX_SNOWFLAKES));
  }, [hazard.snowfall_intensity]);

  useFrame((_, delta) => {
    if (!pointsRef.current || activeCount === 0) return;
    const geom = pointsRef.current.geometry;
    const attr = geom.getAttribute('position') as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;
    const fallRate = 2.6 + (hazard.snowfall_intensity / 100) * 5.2;
    const windDriftX = (hazard.wind_speed_kmh / 100) * 3.8;
    const windDriftZ = (hazard.wind_speed_kmh / 100) * 1.1;

    for (let i = 0; i < activeCount; i++) {
      const idx = i * 3;
      arr[idx] += windDriftX * speeds[i] * delta;
      arr[idx + 1] -= fallRate * speeds[i] * delta;
      arr[idx + 2] += windDriftZ * speeds[i] * delta;

      if (arr[idx + 1] < 0.1) arr[idx + 1] = 26;
      if (arr[idx] > 34 * worldSpread) arr[idx] = -34 * worldSpread;
      if (arr[idx + 2] > 24 * worldSpread) arr[idx + 2] = -24 * worldSpread;
    }
    attr.needsUpdate = true;
  });

  const roadLines = useMemo(() => {
    return roadAccessibility
      .map((road) => {
        const pts: [number, number, number][] = [];
        for (const fid of road.connected_facility_ids) {
          const p = nodePosMap.get(fid);
          if (p) pts.push([p[0], 0.14, p[2]]);
        }
        if (pts.length < 2) return null;
        const mid = pts[Math.floor(pts.length / 2)];
        const color =
          road.state === 'Severely Reduced'
            ? '#ef4444'
            : road.state === 'Reduced'
              ? '#facc15'
              : '#34d399';
        return { road, pts, mid, color };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [roadAccessibility, nodePosMap]);

  return (
    <group>
      {/* Dynamic 3D Snowfall Particles */}
      {activeCount > 0 && (
        <points ref={pointsRef}>
          <bufferGeometry>
            <bufferAttribute
              attach="attributes-position"
              args={[positions, 3]}
              count={activeCount}
            />
          </bufferGeometry>
          <pointsMaterial
            color={hazard.ice_accumulation >= 60 ? '#bae6fd' : '#e2e8f0'}
            size={0.22}
            transparent
            opacity={Math.min(0.85, 0.28 + (hazard.snowfall_intensity / 100) * 0.55)}
            sizeAttenuation
            depthWrite={false}
          />
        </points>
      )}

      {/* Modeled Road Accessibility Corridors */}
      {roadLines.map(({ road, pts, mid, color }) => (
        <group key={road.road_id}>
          <Line
            points={pts}
            color={color}
            lineWidth={road.state === 'Severely Reduced' ? 4.2 : 2.8}
            dashed={road.state !== 'Normal'}
            dashSize={0.9}
            gapSize={0.45}
            transparent
            opacity={0.85}
          />
          {(showLabels ||
            (selectedNodeId !== null &&
              road.connected_facility_ids.includes(selectedNodeId))) &&
            road.state !== 'Normal' && (
            <Html
              position={[mid[0], 0.85, mid[2]]}
              center
              distanceFactor={36}
              zIndexRange={[20, 0]}
              style={{ pointerEvents: 'none' }}
            >
              <div
                style={{
                  background: 'rgba(15, 23, 42, 0.88)',
                  border: `1px solid ${color}`,
                  color,
                  borderRadius: 5,
                  padding: '1px 6px',
                  fontSize: 9.5,
                  fontWeight: 700,
                  whiteSpace: 'nowrap',
                }}
              >
                {road.name}: {road.passability.toFixed(0)}/100 ({road.state})
              </div>
            </Html>
          )}
        </group>
      ))}
    </group>
  );
};
