import React, { useState } from 'react';
import {
  Bot,
  Download,
  Send,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type {
  CopilotResponse,
  MitigationAction,
} from '../types/nexus';

interface CopilotCardProps {
  copilotResponse: CopilotResponse | null;
  isBusy: boolean;
  onAskCopilot: (prompt: string) => Promise<void>;
  onApplyMitigations: (actions: MitigationAction[]) => void;
}

const QUICK_PROMPTS = [
  'Ice storm at -16C for 18h knocks out Substation A',
  'Snowstorm for 24h with Mobile Tower B failure',
  'Extreme cold -22C with 80 km/h wind',
];

export const CopilotCard: React.FC<CopilotCardProps> = ({
  copilotResponse,
  isBusy,
  onAskCopilot,
  onApplyMitigations,
}) => {
  const [prompt, setPrompt] = useState('');

  const submit = async (text: string) => {
    const clean = text.trim();
    if (!clean || isBusy) return;
    await onAskCopilot(clean);
  };

  const handleExportReport = () => {
    if (!copilotResponse) return;
    const blob = new Blob([copilotResponse.markdown_report], {
      type: 'text/markdown;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'nexus-incident-briefing.md';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="card"
      style={{
        borderColor: 'rgba(56, 189, 248, 0.35)',
        background: 'linear-gradient(160deg, rgba(14, 30, 58, 0.9), rgba(15, 23, 42, 0.88))',
      }}
    >
      <div className="card-header">
        <div className="card-title">
          <Bot size={14} color="#38bdf8" />
          AI Emergency Commander
        </div>
        {copilotResponse && (
          <span className="badge bg-sky-500/15 text-sky-300 border border-sky-400/35">
            <Sparkles size={10} />
            {copilotResponse.mode === 'gemini_api' ? 'Gemini AI' : 'Hybrid Rule AI'}
          </span>
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit(prompt);
        }}
        style={{ display: 'flex', gap: 6 }}
      >
        <input
          type="text"
          className="input-field"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="Ask e.g. 'Ice storm -16C 18h knocks out Substation A'..."
          aria-label="Ask AI Emergency Commander"
        />
        <button
          type="submit"
          className="btn btn-primary btn-sm"
          disabled={isBusy || !prompt.trim()}
          title="Run AI Scenario & Briefing"
        >
          <Send size={12} />
          Run
        </button>
      </form>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 7 }}>
        {QUICK_PROMPTS.map((q) => (
          <button
            key={q}
            type="button"
            className="chip"
            style={{ fontSize: 10, padding: '2px 7px' }}
            disabled={isBusy}
            onClick={() => {
              setPrompt(q);
              void submit(q);
            }}
          >
            {q}
          </button>
        ))}
      </div>

      {copilotResponse && (
        <div
          style={{
            marginTop: 9,
            paddingTop: 9,
            borderTop: '1px solid rgba(148,163,184,0.18)',
            display: 'flex',
            flexDirection: 'column',
            gap: 6,
            fontSize: 11.5,
          }}
        >
          <div style={{ fontSize: 10.5, color: '#7dd3fc', fontWeight: 600 }}>
            Intent: {copilotResponse.parsed_intent}
          </div>
          <p style={{ margin: 0, color: '#e2e8f0', lineHeight: 1.4 }}>
            {copilotResponse.summary}
          </p>
          <ul style={{ margin: 0, paddingLeft: 16, color: '#cbd5e1', fontSize: 11 }}>
            {copilotResponse.recommended_actions.map((act, idx) => (
              <li key={idx} style={{ marginBottom: 2 }}>
                {act}
              </li>
            ))}
          </ul>

          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 2 }}>
            {copilotResponse.suggested_mitigations.length > 0 && (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => onApplyMitigations(copilotResponse.suggested_mitigations)}
              >
                <ShieldCheck size={12} />
                Apply AI Mitigations &amp; Measure ROI
              </button>
            )}
            <button
              type="button"
              className="btn btn-sm"
              onClick={handleExportReport}
            >
              <Download size={12} />
              Export Briefing (.md)
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
