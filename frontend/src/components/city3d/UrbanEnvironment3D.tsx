import React, { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { InfrastructureNode } from '../../types/nexus';
import { getWorldSpread, nodeToWorldPos } from './cityCoords';

interface UrbanEnvironment3DProps {
  nodes: InfrastructureNode[];
  snowIntensity?: number;
  iceAccumulation?: number;
}

/**
 * Performance-efficient procedural smart city terrain:
 * - District ground plane + subtle grid (adapts cleanly to dataset scale)
 * - Arterial roads, intersections, railway corridor, and urban waterway for compact cities
 * - InstancedMesh skyline buildings & trees placed outside infrastructure node footprints
 */
export const UrbanEnvironment3D: React.FC<UrbanEnvironment3DProps> = ({
  nodes,
  snowIntensity = 0,
  iceAccumulation = 0,
}) => {
  const buildingMeshRef = useRef<THREE.InstancedMesh>(null);
  const treeCanopyRef = useRef<THREE.InstancedMesh>(null);
  const treeTrunkRef = useRef<THREE.InstancedMesh>(null);
  const worldSpread = useMemo(() => getWorldSpread(nodes.length), [nodes.length]);
  const compactDistrict = nodes.length <= 180;

  const nodePositions = useMemo(
    () => (compactDistrict ? nodes.map((n) => nodeToWorldPos(n, worldSpread)) : []),
    [nodes, compactDistrict, worldSpread],
  );

  // Deterministic city blocks avoiding roads, river, and facility footprints (compact cities only)
  const { buildings, trees } = useMemo(() => {
    if (!compactDistrict) {
      return {
        buildings: [] as Array<{ pos: [number, number, number]; scale: [number, number, number] }>,
        trees: [] as Array<{ pos: [number, number, number]; scale: number }>,
      };
    }
    const bList: Array<{ pos: [number, number, number]; scale: [number, number, number] }> = [];
    const tList: Array<{ pos: [number, number, number]; scale: number }> = [];

    const roadXs = [-18, -6, 6, 18];
    const roadZs = [-11, 0, 11];

    const nearFacility = (x: number, z: number, minDist = 3.1) =>
      nodePositions.some(([nx, , nz]) => Math.hypot(x - nx, z - nz) < minDist);

    const nearRoadOrRiver = (x: number, z: number) => {
      if (roadXs.some((rx) => Math.abs(x - rx) < 1.65)) return true;
      if (roadZs.some((rz) => Math.abs(z - rz) < 1.65)) return true;
      // River diagonal band near north-east
      if (Math.abs(z - (-13.2 + (x - 8) * 0.15)) < 1.8 && x > -2) return true;
      return false;
    };

    let seed = 42;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    for (let gx = -26; gx <= 26; gx += 3.2) {
      for (let gz = -16; gz <= 16; gz += 3.2) {
        const jx = gx + (rand() - 0.5) * 1.1;
        const jz = gz + (rand() - 0.5) * 1.1;
        if (nearRoadOrRiver(jx, jz) || nearFacility(jx, jz, 3.2)) continue;

        const r = rand();
        if (r < 0.58) {
          const w = 1.2 + rand() * 1.3;
          const d = 1.2 + rand() * 1.3;
          const h = 1.0 + rand() * 4.4;
          bList.push({ pos: [jx, h / 2, jz], scale: [w, h, d] });
        } else if (r < 0.85) {
          tList.push({ pos: [jx, 0, jz], scale: 0.7 + rand() * 0.5 });
        }
      }
    }
    return { buildings: bList, trees: tList };
  }, [compactDistrict, nodePositions]);

  useLayoutEffect(() => {
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    if (buildingMeshRef.current) {
      buildings.forEach((b, i) => {
        dummy.position.set(...b.pos);
        dummy.scale.set(...b.scale);
        dummy.updateMatrix();
        buildingMeshRef.current!.setMatrixAt(i, dummy.matrix);
        const shade = 0.09 + (b.scale[1] / 6) * 0.1;
        color.setRGB(shade * 0.85, shade * 1.05, shade * 1.45);
        buildingMeshRef.current!.setColorAt(i, color);
      });
      buildingMeshRef.current.instanceMatrix.needsUpdate = true;
      if (buildingMeshRef.current.instanceColor) {
        buildingMeshRef.current.instanceColor.needsUpdate = true;
      }
    }

    if (treeCanopyRef.current && treeTrunkRef.current) {
      trees.forEach((t, i) => {
        dummy.position.set(t.pos[0], 0.32 * t.scale, t.pos[2]);
        dummy.scale.set(t.scale, t.scale, t.scale);
        dummy.updateMatrix();
        treeTrunkRef.current!.setMatrixAt(i, dummy.matrix);

        dummy.position.set(t.pos[0], 0.92 * t.scale, t.pos[2]);
        dummy.scale.set(t.scale, t.scale * 1.15, t.scale);
        dummy.updateMatrix();
        treeCanopyRef.current!.setMatrixAt(i, dummy.matrix);
      });
      treeTrunkRef.current.instanceMatrix.needsUpdate = true;
      treeCanopyRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [buildings, trees]);

  const roadXs = [-18, -6, 6, 18];
  const roadZs = [-11, 0, 11];

  return (
    <group>
      {/* Base Ground Terrain (frosts over as snow/ice increases) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.05, 0]} receiveShadow>
        <planeGeometry args={[92 * worldSpread, 68 * worldSpread]} />
        <meshStandardMaterial
          color={
            snowIntensity >= 65
              ? '#11223a'
              : iceAccumulation >= 55
                ? '#0c1c33'
                : '#070e1c'
          }
          roughness={iceAccumulation >= 55 ? 0.35 : 0.92}
          metalness={iceAccumulation >= 55 ? 0.38 : 0.1}
        />
      </mesh>

      {/* Subtle Geospatial Coordinate Grid */}
      <gridHelper
        args={[
          76 * worldSpread,
          compactDistrict ? 36 : Math.min(90, Math.round(36 * Math.min(2.5, worldSpread))),
          '#1e3a5f',
          '#0f2038',
        ]}
        position={[0, -0.02, 0]}
      />

      {compactDistrict && (
        <>
          {/* Urban Canal / River (under Arterial Bridge Corridor) */}
      <mesh
        rotation={[-Math.PI / 2, 0, -0.15]}
        position={[12, -0.01, -12.6]}
        receiveShadow
      >
        <planeGeometry args={[36, 2.8]} />
        <meshStandardMaterial
          color="#0a2942"
          emissive="#082f49"
          emissiveIntensity={0.35}
          roughness={0.25}
          metalness={0.6}
        />
      </mesh>

      {/* Horizontal Arterial Roads */}
      {roadZs.map((rz) => (
        <group key={`road-z-${rz}`} position={[0, 0.01, rz]}>
          <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <planeGeometry args={[64, 1.8]} />
            <meshStandardMaterial color="#131c2e" roughness={0.85} />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.005, 0]}>
            <planeGeometry args={[64, 0.08]} />
            <meshBasicMaterial color="#334155" />
          </mesh>
        </group>
      ))}

      {/* Vertical Arterial Roads */}
      {roadXs.map((rx) => (
        <group key={`road-x-${rx}`} position={[rx, 0.012, 0]}>
          <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <planeGeometry args={[1.8, 44]} />
            <meshStandardMaterial color="#131c2e" roughness={0.85} />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.005, 0]}>
            <planeGeometry args={[0.08, 44]} />
            <meshBasicMaterial color="#334155" />
          </mesh>
        </group>
      ))}

      {/* Road Intersection Markers */}
      {roadXs.map((rx) =>
        roadZs.map((rz) => (
          <mesh
            key={`int-${rx}-${rz}`}
            rotation={[-Math.PI / 2, 0, 0]}
            position={[rx, 0.018, rz]}
          >
            <planeGeometry args={[2.0, 2.0]} />
            <meshStandardMaterial color="#1e293b" roughness={0.8} />
          </mesh>
        )),
      )}

      {/* Railway Corridor connecting Metro Hub (-21, 2) to Rail Control (18.7, 11.7) */}
      <group position={[-1, 0.03, 7.2]} rotation={[0, -0.24, 0]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[46, 0.75]} />
          <meshStandardMaterial color="#1e293b" roughness={0.9} />
        </mesh>
        <mesh position={[0, 0.03, -0.22]}>
          <boxGeometry args={[46, 0.05, 0.06]} />
          <meshStandardMaterial color="#64748b" metalness={0.8} roughness={0.3} />
        </mesh>
        <mesh position={[0, 0.03, 0.22]}>
          <boxGeometry args={[46, 0.05, 0.06]} />
          <meshStandardMaterial color="#64748b" metalness={0.8} roughness={0.3} />
        </mesh>
      </group>
        </>
      )}

      {/* Instanced City Skyline Context Buildings */}
      {buildings.length > 0 && (
        <instancedMesh
          ref={buildingMeshRef}
          args={[undefined, undefined, buildings.length]}
          castShadow
          receiveShadow
        >
          <boxGeometry args={[1, 1, 1]} />
          <meshStandardMaterial roughness={0.65} metalness={0.25} />
        </instancedMesh>
      )}

      {/* Instanced Urban Trees */}
      {trees.length > 0 && (
        <>
          <instancedMesh
            ref={treeTrunkRef}
            args={[undefined, undefined, trees.length]}
          >
            <cylinderGeometry args={[0.08, 0.11, 0.65, 6]} />
            <meshStandardMaterial color="#452719" roughness={0.9} />
          </instancedMesh>
          <instancedMesh
            ref={treeCanopyRef}
            args={[undefined, undefined, trees.length]}
          >
            <dodecahedronGeometry args={[0.45, 0]} />
            <meshStandardMaterial color="#134e3a" roughness={0.85} />
          </instancedMesh>
        </>
      )}
    </group>
  );
};
