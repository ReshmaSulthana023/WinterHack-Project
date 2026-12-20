import React, { useMemo, useState } from 'react';
import {
  Download,
  Send,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import type {
  CopilotResponse,
  DependencyEdge,
  InfrastructureNode,
  MitigationAction,
} from '../types/nexus';
import { pickPrimaryAndSecondaryNodes } from '../utils/datasetScenarios';

interface CopilotCardProps {
  nodes?: InfrastructureNode[];
  edges?: DependencyEdge[];
  copilotResponse: CopilotResponse | null;
  isBusy: boolean;
  onAskCopilot: (prompt: string) => Promise<void>;
  onApplyMitigations: (actions: MitigationAction[]) => void;
}

export const CopilotCard: React.FC<CopilotCardProps> = ({
  nodes = [],
  edges = [],
  copilotResponse,
  isBusy,
  onAskCopilot,
  onApplyMitigations,
}) => {
  const [prompt, setPrompt] = useState('');

  const quickPrompts = useMemo(() => {
    const { primary, secondary } = pickPrimaryAndSecondaryNodes(nodes, edges);
    const prompts: string[] = [];
    if (primary) {
      prompts.push(`Ice storm at -16C for 18h knocks out ${primary.name}`);
    }
    if (secondary) {
      prompts.push(`Snowstorm for 24h with ${secondary.name} failure`);
    }
    prompts.push('Extreme cold -22C with 80 km/h wind');
    return prompts;
  }, [nodes, edges]);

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
        borderColor: '#586370',
        background: '#30363e',
      }}
    >
      <div className="card-header">
        <div className="card-title">
          <Terminal size={14} color="#f59e0b" />
          Incident Operations Assistant
        </div>
        {copilotResponse && (
          <span
            className="badge"
            style={{
              background: '#262b32',
              color: '#fbbf24',
              border: '1px solid #926114',
            }}
          >
            {copilotResponse.mode === 'gemini_api' ? 'LLM + Rules' : 'Rule Engine'}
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
          placeholder={
            nodes.length > 0
              ? `Describe scenario e.g. 'Ice storm -16C 18h ${nodes[0].name}'...`
              : "Describe scenario e.g. 'Ice storm -16C 18h knocks out primary feeder'..."
          }
          aria-label="Incident Operations Assistant Query"
        />
        <button
          type="submit"
          className="btn btn-primary btn-sm"
          disabled={isBusy || !prompt.trim()}
          title="Run Contingency Query"
        >
          <Send size={12} />
          Run
        </button>
      </form>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 7 }}>
        {quickPrompts.map((q) => (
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
            borderTop: '1px solid #434b56',
            display: 'flex',
            flexDirection: 'column',
            gap: 6,
            fontSize: 11.5,
          }}
        >
          <div style={{ fontSize: 10.5, color: '#fbbf24', fontWeight: 700 }}>
            Parsed Parameters: {copilotResponse.parsed_intent}
          </div>
          <p style={{ margin: 0, color: '#eceff4', lineHeight: 1.4 }}>
            {copilotResponse.summary}
          </p>
          <ul style={{ margin: 0, paddingLeft: 16, color: '#cbd2d9', fontSize: 11 }}>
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
                Apply Recommended Mitigations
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
