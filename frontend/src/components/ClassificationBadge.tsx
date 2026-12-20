import React from 'react';
import type { DataClassification, RiskBand } from '../types/nexus';
import { CLASSIFICATION_META, RISK_BAND_META } from '../utils/formatting';

export const ClassificationBadge: React.FC<{
  classification: DataClassification;
}> = ({ classification }) => {
  const meta = CLASSIFICATION_META[classification];
  return (
    <span
      className="badge"
      title={meta.description}
      style={{
        color: meta.color,
        background: meta.bg,
        border: `1px solid ${meta.color}55`,
      }}
    >
      {meta.shortLabel}
    </span>
  );
};

export const RiskBandBadge: React.FC<{
  band: RiskBand;
  score?: number;
}> = ({ band, score }) => {
  const meta = RISK_BAND_META[band];
  return (
    <span
      className="badge"
      style={{
        color: meta.color,
        background: meta.bg,
        border: `1px solid ${meta.border}`,
      }}
    >
      {meta.shortTag}
      {score !== undefined && band !== 'unaffected' ? ` ${score.toFixed(0)}` : ''}
    </span>
  );
};
