import type {
  DataClassification,
  InfrastructureCategory,
  RelationshipStatus,
  RiskBand,
} from '../types/nexus';

export const CATEGORY_META: Record<
  InfrastructureCategory,
  { label: string; color: string; bg: string; border: string; short: string }
> = {
  electricity: {
    label: 'Electricity',
    color: '#FBBF24',
    bg: 'rgba(217, 119, 6, 0.18)',
    border: '#B45309',
    short: 'PWR',
  },
  healthcare: {
    label: 'Healthcare',
    color: '#FDA4AF',
    bg: 'rgba(225, 29, 72, 0.16)',
    border: '#BE123C',
    short: 'MED',
  },
  telecom: {
    label: 'Telecom',
    color: '#C4B5FD',
    bg: 'rgba(124, 58, 237, 0.16)',
    border: '#6D28D9',
    short: 'TEL',
  },
  water: {
    label: 'Water',
    color: '#93C5FD',
    bg: 'rgba(37, 99, 235, 0.16)',
    border: '#2563EB',
    short: 'H2O',
  },
  transport: {
    label: 'Transport',
    color: '#6EE7B7',
    bg: 'rgba(5, 150, 105, 0.16)',
    border: '#047857',
    short: 'TRN',
  },
};

export const RISK_BAND_META: Record<
  RiskBand,
  { label: string; shortTag: string; color: string; bg: string; border: string }
> = {
  failed: {
    label: 'Failed (Root)',
    shortTag: 'FAIL',
    color: '#FECACA',
    bg: 'rgba(185, 28, 28, 0.28)',
    border: '#DC2626',
  },
  critical: {
    label: 'Critical Risk',
    shortTag: 'CRIT',
    color: '#FCA5A5',
    bg: 'rgba(220, 38, 38, 0.20)',
    border: '#EF4444',
  },
  high: {
    label: 'High Risk',
    shortTag: 'HIGH',
    color: '#FDBA74',
    bg: 'rgba(234, 88, 12, 0.20)',
    border: '#EA580C',
  },
  moderate: {
    label: 'Moderate Risk',
    shortTag: 'MOD',
    color: '#FDE047',
    bg: 'rgba(202, 138, 4, 0.18)',
    border: '#CA8A04',
  },
  low: {
    label: 'Low Risk',
    shortTag: 'LOW',
    color: '#93C5FD',
    bg: 'rgba(37, 99, 235, 0.16)',
    border: '#3B82F6',
  },
  unaffected: {
    label: 'Unaffected',
    shortTag: 'OK',
    color: '#CBD2D9',
    bg: '#262B32',
    border: '#52606D',
  },
};

export const CLASSIFICATION_META: Record<
  DataClassification,
  { label: string; shortLabel: string; color: string; bg: string; description: string }
> = {
  real_source_fact: {
    label: 'Real-Source Fact',
    shortLabel: 'REAL SOURCE',
    color: '#6EE7B7',
    bg: 'rgba(5, 150, 105, 0.18)',
    description: 'Supplied directly by an external dataset or open map; not independently verified.',
  },
  verified_relationship: {
    label: 'Verified Relationship',
    shortLabel: 'VERIFIED',
    color: '#93C5FD',
    bg: 'rgba(37, 99, 235, 0.18)',
    description: 'Confirmed by an authorized operator or authoritative record.',
  },
  modeled_assumption: {
    label: 'Modeled Assumption',
    shortLabel: 'MODELED',
    color: '#FBBF24',
    bg: 'rgba(217, 119, 6, 0.18)',
    description: 'Inferred or modeled rule for simulation; not operationally verified.',
  },
  synthetic_value: {
    label: 'Synthetic Value',
    shortLabel: 'SYNTHETIC',
    color: '#C4B5FD',
    bg: 'rgba(124, 58, 237, 0.18)',
    description: 'Artificial prototype data created for demonstration.',
  },
};

export const EDGE_STATUS_META: Record<
  RelationshipStatus,
  { label: string; strokeDasharray: string; color: string }
> = {
  verified: {
    label: 'Verified Link',
    strokeDasharray: 'none',
    color: '#60A5FA',
  },
  modeled: {
    label: 'Modeled Assumption',
    strokeDasharray: '6 4',
    color: '#9AA5B1',
  },
  synthetic: {
    label: 'Synthetic Link',
    strokeDasharray: '2 4',
    color: '#A78BFA',
  },
};

export function formatTimestamp(iso: string | null | undefined): string {
  if (!iso) return 'Never';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatPopulation(pop: number | null | undefined): string {
  if (pop === null || pop === undefined) return 'Unknown';
  if (pop >= 1000) return `${(pop / 1000).toFixed(0)}k`;
  return String(pop);
}
