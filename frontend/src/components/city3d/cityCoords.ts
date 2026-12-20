import type { InfrastructureNode, RiskBand } from '../../types/nexus';

export interface CameraPreset {
  id: 'isometric' | 'top' | 'skyline' | 'east';
  label: string;
  position: [number, number, number];
  target: [number, number, number];
}

export const CAMERA_PRESETS: CameraPreset[] = [
  {
    id: 'isometric',
    label: 'Isometric Twin',
    position: [0, 29, 34],
    target: [0, 0, 0],
  },
  {
    id: 'top',
    label: 'Top-Down GIS',
    position: [0, 48, 4],
    target: [0, 0, 0],
  },
  {
    id: 'skyline',
    label: 'Low Skyline',
    position: [-28, 12, 26],
    target: [2, 1.5, 0],
  },
  {
    id: 'east',
    label: 'Medical Sector',
    position: [26, 16, 20],
    target: [12, 1, -2],
  },
];

/** Scale world spread dynamically so dense 500–10,000+ node networks maintain wide open spacing between objects. */
export function getWorldSpread(nodeCount: number): number {
  if (nodeCount <= 120) return 1.0;
  return Math.min(22.0, Math.max(2.0, Math.sqrt(nodeCount / 22)));
}

/** Convert backend node (x: 0..1000, y: 0..650 or lat/lon) to 3D city world coords [x, 0, z]. */
export function nodeToWorldPos(
  node: InfrastructureNode,
  worldSpread: number = 1.0,
): [number, number, number] {
  let cx = node.x;
  let cy = node.y;

  if ((cx === null || cy === null) && node.latitude !== null && node.longitude !== null) {
    const minLat = 12.945;
    const maxLat = 13.005;
    const minLon = 77.575;
    const maxLon = 77.66;
    const clampedLat = Math.max(minLat, Math.min(maxLat, node.latitude));
    const clampedLon = Math.max(minLon, Math.min(maxLon, node.longitude));
    cx = 90 + ((clampedLon - minLon) / (maxLon - minLon)) * 820;
    cy = 585 - ((clampedLat - minLat) / (maxLat - minLat)) * 505;
  }

  const scale = 0.056 * worldSpread;
  const px = ((cx ?? 500) - 500) * scale;
  const pz = ((cy ?? 325) - 325) * scale;
  return [Number(px.toFixed(2)), 0, Number(pz.toFixed(2))];
}

export function areaToWorldPos(
  x: number,
  y: number,
  worldSpread: number = 1.0,
): [number, number, number] {
  const scale = 0.056 * worldSpread;
  return [(x - 500) * scale, 0, (y - 325) * scale];
}

export function getStatusVisual(
  band: RiskBand | null,
  baselineStatus?: string,
): { color: string; emissive: string; label: string; shortTag: string } {
  if (baselineStatus === 'unknown' && !band) {
    return { color: '#64748b', emissive: '#334155', label: 'Unknown', shortTag: 'UNK' };
  }
  switch (band) {
    case 'failed':
      return { color: '#ef4444', emissive: '#dc2626', label: 'Failed', shortTag: 'FAIL' };
    case 'critical':
      return { color: '#ef4444', emissive: '#b91c1c', label: 'Critical Risk', shortTag: 'CRIT' };
    case 'high':
      return { color: '#fb923c', emissive: '#c2410c', label: 'High Risk', shortTag: 'HIGH' };
    case 'moderate':
      return { color: '#facc15', emissive: '#a16207', label: 'Warning / Moderate', shortTag: 'WARN' };
    case 'low':
      return { color: '#facc15', emissive: '#854d0e', label: 'Low Warning', shortTag: 'LOW' };
    case 'unaffected':
    default:
      return { color: '#10b981', emissive: '#047857', label: 'Healthy', shortTag: 'OK' };
  }
}

export function isWebGLAvailable(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext('webgl2') || canvas.getContext('webgl')),
    );
  } catch {
    return false;
  }
}
