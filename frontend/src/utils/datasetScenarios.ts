import type { DependencyEdge, InfrastructureNode } from '../types/nexus';

export interface DatasetScenarioCandidate {
  id: string;
  label: string;
  failedNodeIds: string[];
}

/**
 * Ranks nodes in the currently loaded/uploaded dataset by topological reach
 * (downstream edges), sector priority, and criticality—without relying on any
 * hardcoded reference-city IDs or facility names.
 */
export function rankDatasetScenarioTargets(
  nodes: InfrastructureNode[],
  edges: DependencyEdge[],
): InfrastructureNode[] {
  if (nodes.length === 0) return [];

  const outDegree = new Map<string, number>();
  for (const edge of edges) {
    outDegree.set(edge.source_node_id, (outDegree.get(edge.source_node_id) ?? 0) + 1);
  }

  return [...nodes].sort((a, b) => {
    const aOut = outDegree.get(a.node_id) ?? 0;
    const bOut = outDegree.get(b.node_id) ?? 0;
    const aScore =
      aOut * 25 +
      (a.category === 'electricity' ? 20 : 0) +
      (a.criticality ?? 50);
    const bScore =
      bOut * 25 +
      (b.category === 'electricity' ? 20 : 0) +
      (b.criticality ?? 50);
    return bScore - aScore || a.name.localeCompare(b.name);
  });
}

/**
 * Picks primary and secondary scenario anchor nodes purely from the active dataset.
 */
export function pickPrimaryAndSecondaryNodes(
  nodes: InfrastructureNode[],
  edges: DependencyEdge[],
): {
  primary: InfrastructureNode | null;
  secondary: InfrastructureNode | null;
} {
  const ranked = rankDatasetScenarioTargets(nodes, edges);
  if (ranked.length === 0) {
    return { primary: null, secondary: null };
  }
  const primary = ranked[0];
  // Prefer a secondary node from a different domain (or next highest ranked asset)
  const secondary =
    ranked.find((n) => n.node_id !== primary.node_id && n.category !== primary.category) ??
    ranked.find((n) => n.node_id !== primary.node_id) ??
    null;

  return { primary, secondary };
}

/**
 * Builds initial comparison scenarios directly from the user's loaded dataset.
 */
export function buildInitialComparisonScenarios(
  nodes: InfrastructureNode[],
  edges: DependencyEdge[],
): DatasetScenarioCandidate[] {
  const ranked = rankDatasetScenarioTargets(nodes, edges);
  if (ranked.length === 0) return [];

  const { primary, secondary } = pickPrimaryAndSecondaryNodes(nodes, edges);
  const scenarioAIds = primary ? [primary.node_id] : [];
  const scenarioBIds =
    primary && secondary
      ? [primary.node_id, secondary.node_id]
      : primary
        ? [primary.node_id]
        : [];

  return [
    {
      id: 'scenario-A',
      label: 'Scenario A',
      failedNodeIds: scenarioAIds,
    },
    {
      id: 'scenario-B',
      label: 'Scenario B',
      failedNodeIds: scenarioBIds,
    },
  ];
}
