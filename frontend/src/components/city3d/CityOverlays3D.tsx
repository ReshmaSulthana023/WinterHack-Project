import React from 'react';
import { Html } from '@react-three/drei';
import type {
  ImpactedNodeResult,
  InfrastructureNode,
  PopulationArea,
} from '../../types/nexus';
import { formatPopulation } from '../../utils/formatting';
import { areaToWorldPos, nodeToWorldPos } from './cityCoords';

interface CityOverlays3DProps {
  populationAreas: PopulationArea[];
  nodes: InfrastructureNode[];
  impactMap: Map<string, ImpactedNodeResult>;
  activeCascadeHop: number;
  showPopulation: boolean;
  showHeatmap: boolean;
  showLabels: boolean;
}

export const CityOverlays3D: React.FC<CityOverlays3DProps> = ({
  populationAreas,
  nodes,
  impactMap,
  activeCascadeHop,
  showPopulation,
  showHeatmap,
  showLabels,
}) => {
  return (
    <group>
      {/* Population Density Zone Overlay */}
      {showPopulation &&
        populationAreas.map((area) => {
          const [ax, , az] = areaToWorldPos(area.x, area.y);
          const worldRadius = area.radius * 0.056;
          const height = Math.max(1.2, (area.population_value / 200000) * 4.5);

          return (
            <group key={area.area_id} position={[ax, 0, az]}>
              <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]}>
                <ringGeometry args={[worldRadius - 0.18, worldRadius, 48]} />
                <meshBasicMaterial color="#38bdf8" transparent opacity={0.35} />
              </mesh>
              <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
                <circleGeometry args={[worldRadius, 48]} />
                <meshBasicMaterial color="#0284c7" transparent opacity={0.07} />
              </mesh>
              <mesh position={[0, height / 2, 0]}>
                <cylinderGeometry args={[0.85, 1.1, height, 6]} />
                <meshStandardMaterial
                  color="#38bdf8"
                  emissive="#0284c7"
                  emissiveIntensity={0.3}
                  transparent
                  opacity={0.22}
                />
              </mesh>
              {showLabels && (
                <Html position={[0, height + 0.5, 0]} center distanceFactor={32} zIndexRange={[20, 0]} style={{ pointerEvents: 'none' }}>
                  <div
                    style={{
                      background: 'rgba(2, 132, 199, 0.22)',
                      border: '1px solid rgba(56, 189, 248, 0.45)',
                      color: '#bae6fd',
                      borderRadius: 6,
                      padding: '2px 7px',
                      fontSize: 10,
                      fontWeight: 600,
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {area.name} • {formatPopulation(area.population_value)} pop
                  </div>
                </Html>
              )}
            </group>
          );
        })}

      {/* Risk Heatmap Overlay */}
      {showHeatmap &&
        nodes.map((node) => {
          const imp = impactMap.get(node.node_id);
          if (!imp || imp.risk_band === 'unaffected') return null;
          if (!imp.is_directly_failed && imp.hop_distance > activeCascadeHop) {
            return null;
          }
          const [nx, , nz] = nodeToWorldPos(node);
          const radius = 2.6 + (imp.risk_score / 100) * 4.2;
          const color =
            imp.is_directly_failed || imp.risk_band === 'critical'
              ? '#ef4444'
              : imp.risk_band === 'high'
                ? '#fb923c'
                : '#facc15';

          return (
            <group key={`heat-${node.node_id}`} position={[nx, 0.035, nz]}>
              <mesh rotation={[-Math.PI / 2, 0, 0]}>
                <circleGeometry args={[radius, 32]} />
                <meshBasicMaterial color={color} transparent opacity={0.14} />
              </mesh>
              <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.005, 0]}>
                <circleGeometry args={[radius * 0.55, 32]} />
                <meshBasicMaterial color={color} transparent opacity={0.22} />
              </mesh>
            </group>
          );
        })}
    </group>
  );
};
