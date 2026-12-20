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
    bg: 'rgba(251, 191, 36, 0.14)',
    border: 'rgba(251, 191, 36, 0.45)',
    short: 'PWR',
  },
  healthcare: {
    label: 'Healthcare',
    color: '#F43F5E',
    bg: 'rgba(244, 63, 94, 0.14)',
    border: 'rgba(244, 63, 94, 0.45)',
    short: 'MED',
  },
  telecom: {
    label: 'Telecom',
    color: '#A78BFA',
    bg: 'rgba(167, 139, 250, 0.14)',
    border: 'rgba(167, 139, 250, 0.45)',
    short: 'TEL',
  },
  water: {
    label: 'Water',
    color: '#38BDF8',
    bg: 'rgba(56, 189, 248, 0.14)',
    border: 'rgba(56, 189, 248, 0.45)',
    short: 'H2O',
  },
  transport: {
    label: 'Transport',
    color: '#34D399',
    bg: 'rgba(52, 211, 153, 0.14)',
    border: 'rgba(52, 211, 153, 0.45)',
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
    color: '#FCA5A5',
    bg: 'rgba(220, 38, 38, 0.28)',
    border: '#EF4444',
  },
  critical: {
    label: 'Critical Risk',
    shortTag: 'CRIT',
    color: '#F87171',
    bg: 'rgba(239, 68, 68, 0.22)',
    border: '#F87171',
  },
  high: {
    label: 'High Risk',
    shortTag: 'HIGH',
    color: '#FB923C',
    bg: 'rgba(251, 146, 60, 0.20)',
    border: '#FB923C',
  },
  moderate: {
    label: 'Moderate Risk',
    shortTag: 'MOD',
    color: '#FACC15',
    bg: 'rgba(250, 204, 21, 0.18)',
    border: '#FACC15',
  },
  low: {
    label: 'Low Risk',
    shortTag: 'LOW',
    color: '#60A5FA',
    bg: 'rgba(96, 165, 250, 0.16)',
    border: '#60A5FA',
  },
  unaffected: {
    label: 'Unaffected',
    shortTag: 'OK',
    color: '#94A3B8',
    bg: 'rgba(148, 163, 184, 0.10)',
    border: '#475569',
  },
};

export const CLASSIFICATION_META: Record<
  DataClassification,
  { label: string; shortLabel: string; color: string; bg: string; description: string }
> = {
  real_source_fact: {
    label: 'Real-Source Fact',
    shortLabel: 'REAL SOURCE',
    color: '#34D399',
    bg: 'rgba(52, 211, 153, 0.15)',
    description: 'Supplied directly by an external dataset or open map; not independently verified.',
  },
  verified_relationship: {
    label: 'Verified Relationship',
    shortLabel: 'VERIFIED',
    color: '#38BDF8',
    bg: 'rgba(56, 189, 248, 0.15)',
    description: 'Confirmed by an authorized operator or authoritative record.',
  },
  modeled_assumption: {
    label: 'Modeled Assumption',
    shortLabel: 'MODELED',
    color: '#FBBF24',
    bg: 'rgba(251, 191, 36, 0.15)',
    description: 'Inferred or modeled rule for simulation; not operationally verified.',
  },
  synthetic_value: {
    label: 'Synthetic Value',
    shortLabel: 'SYNTHETIC',
    color: '#C084FC',
    bg: 'rgba(192, 132, 252, 0.15)',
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
    color: '#38BDF8',
  },
  modeled: {
    label: 'Modeled Assumption',
    strokeDasharray: '6 4',
    color: '#94A3B8',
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
