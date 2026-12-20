import React, { useEffect, useMemo, useRef, useState } from 'react';
import { OrbitControls } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import {
  AlertOctagon,
  Compass,
  Crosshair,
  Eye,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import type {
  DependencyEdge,
  ImpactedNodeResult,
  InfrastructureNode,
  PopulationArea,
  SimulateResponse,
  WinterHazardInputs,
} from '../../types/nexus';
import { formatPopulation } from '../../utils/formatting';
import { InfrastructureMap } from '../InfrastructureMap';
import { CityOverlays3D } from './CityOverlays3D';
import {
  CAMERA_PRESETS,
  type CameraPreset,
  getWorldSpread,
  isWebGLAvailable,
  nodeToWorldPos,
} from './cityCoords';
import { DependencyLines3D } from './DependencyLines3D';
import { InfrastructureModels3D } from './InfrastructureModels3D';
import { UrbanEnvironment3D } from './UrbanEnvironment3D';
import { WinterWeather3D } from './WinterWeather3D';

interface CityScene3DProps {
  nodes: InfrastructureNode[];
  edges: DependencyEdge[];
  populationAreas: PopulationArea[];
  visibleNodeIds: Set<string>;
  selectedNodeId: string | null;
  failedNodeIds: string[];
  simulation: SimulateResponse | null;
  hazard: WinterHazardInputs;
  showDependencies: boolean;
  showPopulation: boolean;
  showHeatmap: boolean;
  highlightAffected: boolean;
  showLabels: boolean;
  isAnimating: boolean;
  animationSpeed: number;
  activeCascadeHop: number;
  maxCascadeHop: number;
  force2D: boolean;
  cameraFocusTick: number;
  onSelectNode: (nodeId: string | null) => void;
  onToggleFailNode: (nodeId: string) => void;
  onTogglePlayPause: () => void;
  onChangeSpeed: (speed: number) => void;
  onRequestReset: () => void;
}

interface CameraRigProps {
  preset: CameraPreset;
  presetTick: number;
  worldSpread: number;
  focusTarget: [number, number, number] | null;
  focusTick: number;
}

const CameraRig: React.FC<CameraRigProps> = ({
  preset,
  presetTick,
  worldSpread,
  focusTarget,
  focusTick,
}) => {
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const { camera } = useThree();
  const camScale = worldSpread <= 1.2 ? 1.0 : Math.min(4.2, Math.max(1.6, worldSpread * 0.24));
  const desiredPos = useRef(
    new THREE.Vector3(
      preset.position[0] * camScale,
      preset.position[1] * camScale,
      preset.position[2] * camScale,
    ),
  );
  const desiredTarget = useRef(
    new THREE.Vector3(
      preset.target[0] * camScale,
      preset.target[1],
      preset.target[2] * camScale,
    ),
  );
  const animatingCamera = useRef(false);

  useEffect(() => {
    desiredPos.current.set(
      preset.position[0] * camScale,
      preset.position[1] * camScale,
      preset.position[2] * camScale,
    );
    desiredTarget.current.set(
      preset.target[0] * camScale,
      preset.target[1],
      preset.target[2] * camScale,
    );
    animatingCamera.current = true;
  }, [preset, presetTick, camScale]);

  useEffect(() => {
    if (!focusTarget || focusTick === 0) return;
    desiredTarget.current.set(focusTarget[0], 0.8, focusTarget[2]);
    desiredPos.current.set(
      focusTarget[0] + 10.5,
      11.5,
      focusTarget[2] + 12.5,
    );
    animatingCamera.current = true;
  }, [focusTarget, focusTick]);

  useFrame((_, delta) => {
    if (!animatingCamera.current || !controlsRef.current) return;
    const step = Math.min(1, delta * 3.8);
    camera.position.lerp(desiredPos.current, step);
    controlsRef.current.target.lerp(desiredTarget.current, step);
    controlsRef.current.update();

    if (
      camera.position.distanceTo(desiredPos.current) < 0.15 &&
      controlsRef.current.target.distanceTo(desiredTarget.current) < 0.1
    ) {
      animatingCamera.current = false;
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      enableDamping
      dampingFactor={0.07}
      maxPolarAngle={Math.PI / 2.15}
      minDistance={4}
      maxDistance={Math.max(68, 85 * worldSpread)}
      onStart={() => {
        animatingCamera.current = false;
      }}
    />
  );
};

export const CityScene3D: React.FC<CityScene3DProps> = ({
  nodes,
  edges,
  populationAreas,
  visibleNodeIds,
  selectedNodeId,
  failedNodeIds,
  simulation,
  hazard,
  showDependencies,
  showPopulation,
  showHeatmap,
  highlightAffected,
  showLabels,
  isAnimating,
  animationSpeed,
  activeCascadeHop,
  maxCascadeHop,
  force2D,
  cameraFocusTick,
  onSelectNode,
  onToggleFailNode,
  onTogglePlayPause,
  onChangeSpeed,
  onRequestReset,
}) => {
  const [webglSupported] = useState(() => isWebGLAvailable());
  const [view2DFallback, setView2DFallback] = useState(false);
  const [activePreset, setActivePreset] = useState<CameraPreset>(CAMERA_PRESETS[0]);
  const [presetTick, setPresetTick] = useState(0);
  const [localFocusTick, setLocalFocusTick] = useState(0);
  const [isFullWindow, setIsFullWindow] = useState(false);

  useEffect(() => {
    if (!isFullWindow) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsFullWindow(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFullWindow]);

  const worldSpread = useMemo(() => getWorldSpread(nodes.length), [nodes.length]);

  const visibleNodes = useMemo(
    () => nodes.filter((n) => visibleNodeIds.has(n.node_id)),
    [nodes, visibleNodeIds],
  );

  const impactMap = useMemo(() => {
    const map = new Map<string, ImpactedNodeResult>();
    if (simulation) {
      for (const item of simulation.impacted_nodes) {
        map.set(item.node_id, item);
      }
    }
    return map;
  }, [simulation]);

  const selectedFocusCoords = useMemo(() => {
    if (!selectedNodeId) return null;
    const node = nodes.find((n) => n.node_id === selectedNodeId);
    return node ? nodeToWorldPos(node, worldSpread) : null;
  }, [nodes, selectedNodeId, worldSpread]);

  const use2D = !webglSupported || force2D || view2DFallback;

  if (use2D) {
    return (
      <div
        className={
          isFullWindow
            ? 'fixed inset-0 z-[9990] h-screen w-screen bg-[#0b1117] flex flex-col'
            : 'relative h-full w-full flex flex-col'
        }
      >
        <div className="flex items-center justify-between px-3 py-1.5 bg-slate-900/90 border-b border-slate-700/60 text-xs text-slate-300">
          <span>
            {!webglSupported
              ? 'WebGL unavailable in this browser — showing 2D Schematic Fallback.'
              : '2D GIS Schematic Mode'}
          </span>
          <div className="flex items-center gap-2">
            {webglSupported && !force2D && (
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setView2DFallback(false)}
              >
                Switch to 3D Digital Twin
              </button>
            )}
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => setIsFullWindow((v) => !v)}
              title={isFullWindow ? 'Exit full window (Esc)' : 'Expand map to full window'}
            >
              {isFullWindow ? <Minimize2 size={12} /> : <Maximize2 size={12} />}
              {isFullWindow ? 'Exit Full Window' : 'Full Window'}
            </button>
          </div>
        </div>
        <div className="flex-1 min-h-0">
          <InfrastructureMap
            nodes={visibleNodes}
            edges={showDependencies ? edges : []}
            populationAreas={showPopulation ? populationAreas : []}
            selectedNodeId={selectedNodeId}
            failedNodeIds={failedNodeIds}
            simulation={simulation}
            onSelectNode={onSelectNode}
            onToggleFailNode={onToggleFailNode}
          />
        </div>
      </div>
    );
  }

  return (
    <div
      className={
        isFullWindow
          ? 'fixed inset-0 z-[9990] h-screen w-screen bg-[#0b1117] overflow-hidden'
          : 'relative h-full w-full bg-[#0b1117] overflow-hidden'
      }
    >
      {/* Top-left Incident Banner & Cascade Timeline */}
      <div className="absolute top-3 left-3 right-3 z-10 flex flex-wrap items-start justify-between gap-2 pointer-events-none">
        <div className="flex flex-col gap-2 pointer-events-auto">
          {simulation && simulation.summary.failed_count > 0 && (
            <div
              role="alert"
              className="flex items-center gap-2.5 px-3 py-2 rounded-lg bg-red-950/85 border border-red-500/65 text-red-100 text-xs font-semibold shadow-xl backdrop-blur-md"
            >
              <AlertOctagon size={15} className="text-red-400 shrink-0" />
              <span>
                CASCADE SIMULATION: {simulation.summary.failed_count} Failed •{' '}
                {simulation.summary.affected_count} Affected • Est. Reach{' '}
                {formatPopulation(simulation.summary.total_estimated_population_exposed)}
                {' '}• Hop {Math.min(activeCascadeHop, maxCascadeHop)}/{maxCascadeHop}
              </span>
            </div>
          )}

          {simulation && (
            <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-slate-900/88 border border-slate-700/70 backdrop-blur-md text-xs">
              <button
                type="button"
                className="btn btn-sm"
                onClick={onTogglePlayPause}
                title={isAnimating ? 'Pause cascading animation' : 'Resume cascading animation'}
              >
                {isAnimating ? <Pause size={12} /> : <Play size={12} />}
                {isAnimating ? 'Pause' : 'Resume'}
              </button>
              <div className="flex items-center gap-1">
                {[0.5, 1, 2].map((spd) => (
                  <button
                    key={spd}
                    type="button"
                    className={`chip ${animationSpeed === spd ? 'active' : ''}`}
                    onClick={() => onChangeSpeed(spd)}
                  >
                    {spd}x
                  </button>
                ))}
              </div>
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={onRequestReset}
              >
                <RotateCcw size={12} />
                Reset
              </button>
            </div>
          )}
        </div>

        {/* Top-right Camera Presets & Focus Controls */}
        <div className="flex flex-wrap items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900/85 border border-slate-700/70 backdrop-blur-md pointer-events-auto">
          <Compass size={13} className="text-sky-400 mr-0.5" />
          {CAMERA_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              className={`chip ${activePreset.id === preset.id ? 'active' : ''}`}
              onClick={() => {
                setActivePreset(preset);
                setPresetTick((t) => t + 1);
              }}
            >
              {preset.label}
            </button>
          ))}
          {selectedNodeId && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => setLocalFocusTick((t) => t + 1)}
              title="Smoothly focus 3D camera on selected asset"
            >
              <Crosshair size={12} />
              Focus
            </button>
          )}
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setView2DFallback(true)}
            title="Switch to 2D schematic view"
          >
            <Eye size={12} />
            2D View
          </button>
          <button
            type="button"
            className={`btn btn-sm ${isFullWindow ? 'btn-primary' : ''}`}
            onClick={() => setIsFullWindow((v) => !v)}
            title={isFullWindow ? 'Exit full window (Esc)' : 'Expand 3D view to full window'}
          >
            {isFullWindow ? <Minimize2 size={12} /> : <Maximize2 size={12} />}
            {isFullWindow ? 'Exit Full Window' : 'Full Window'}
          </button>
        </div>
      </div>

      {/* Three.js Canvas */}
      <Canvas
        shadows
        dpr={[1, 1.75]}
        camera={{
          position: CAMERA_PRESETS[0].position,
          fov: 44,
          near: 0.5,
          far: Math.max(220, 220 * worldSpread),
        }}
        onPointerMissed={() => {
          onSelectNode(null);
        }}
      >
        <color attach="background" args={['#0b1117']} />
        <fog attach="fog" args={['#0b1117', 75 * worldSpread, 220 * worldSpread]} />

        <ambientLight intensity={0.62} color="#b8d4f4" />
        <hemisphereLight args={['#38bdf8', '#0f172a', 0.45]} />
        <directionalLight
          position={[26, 38, 22]}
          intensity={1.35}
          color="#f8fafc"
          castShadow
          shadow-mapSize-width={1024}
          shadow-mapSize-height={1024}
        />
        <pointLight position={[-18, 12, -12]} intensity={0.55} color="#0284c7" />

        <CameraRig
          preset={activePreset}
          presetTick={presetTick}
          worldSpread={worldSpread}
          focusTarget={selectedFocusCoords}
          focusTick={cameraFocusTick + localFocusTick}
        />

        <UrbanEnvironment3D
          nodes={nodes}
          snowIntensity={hazard.snowfall_intensity}
          iceAccumulation={hazard.ice_accumulation}
        />

        <WinterWeather3D
          hazard={hazard}
          nodes={nodes}
          worldSpread={worldSpread}
          roadAccessibility={simulation?.road_accessibility || []}
          selectedNodeId={selectedNodeId}
          showLabels={showLabels}
        />

        <CityOverlays3D
          populationAreas={populationAreas}
          nodes={visibleNodes}
          worldSpread={worldSpread}
          impactMap={impactMap}
          activeCascadeHop={activeCascadeHop}
          showPopulation={showPopulation}
          showHeatmap={showHeatmap}
          showLabels={showLabels}
        />

        {showDependencies && (
          <DependencyLines3D
            nodes={nodes}
            edges={edges}
            worldSpread={worldSpread}
            visibleNodeIds={visibleNodeIds}
            selectedNodeId={selectedNodeId}
            simulation={simulation}
            activeCascadeHop={activeCascadeHop}
            animationSpeed={animationSpeed}
            isAnimating={isAnimating}
          />
        )}

        <InfrastructureModels3D
          nodes={visibleNodes}
          worldSpread={worldSpread}
          impactMap={impactMap}
          selectedNodeId={selectedNodeId}
          failedNodeIds={failedNodeIds}
          activeCascadeHop={activeCascadeHop}
          highlightAffected={highlightAffected}
          showLabels={showLabels}
          onSelectNode={onSelectNode}
          onToggleFailNode={onToggleFailNode}
        />
      </Canvas>

      {/* Bottom 3D Legend & Interaction Hint */}
      <div className="absolute bottom-3 left-3 z-10 flex flex-wrap items-center gap-3 px-3 py-1.5 rounded-lg bg-slate-900/88 border border-slate-700/60 backdrop-blur-md text-[11px] text-slate-300 pointer-events-none">
        <span className="font-semibold text-slate-200">Status:</span>
        <span className="text-emerald-400 font-bold">[OK] Healthy</span>
        <span className="text-yellow-400 font-bold">[WARN] Low/Mod</span>
        <span className="text-orange-400 font-bold">[HIGH] High</span>
        <span className="text-red-400 font-bold">[FAIL/CRIT] Critical</span>
        <span className="text-slate-500">|</span>
        <span>── Verified</span>
        <span>- - Modeled</span>
        <span>··· Synthetic</span>
        <span className="text-slate-500">|</span>
        <span className="text-sky-300 font-semibold">
          {hazard.temperature_c}°C • Snow {hazard.snowfall_intensity}% • Ice {hazard.ice_accumulation}%
        </span>
        <span className="text-slate-500 hidden sm:inline">
          • Drag: Rotate • Right-drag: Pan • Scroll: Zoom • Double-click asset: Toggle Failure
        </span>
      </div>
    </div>
  );
};
