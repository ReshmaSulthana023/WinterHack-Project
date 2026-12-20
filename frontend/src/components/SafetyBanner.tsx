import React from 'react';
import { AlertTriangle } from 'lucide-react';

export const SafetyBanner: React.FC<{ text: string }> = ({ text }) => (
  <div className="safety-banner" role="status" aria-live="polite">
    <AlertTriangle size={14} style={{ flexShrink: 0, color: '#f59e0b' }} />
    <span>{text}</span>
  </div>
);
