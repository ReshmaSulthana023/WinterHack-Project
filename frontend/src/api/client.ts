import type {
  AuthSession,
  CompareResponse,
  CopilotResponse,
  DataSourcesResponse,
  LiveWeatherResponse,
  MitigationAction,
  NetworkResponse,
  NodeDetailResponse,
  SimulateResponse,
  SimulationAssumptions,
  WeatherCityOption,
  WinterHazardInputs,
  WorkspaceLoadResponse,
} from '../types/nexus';

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? '';
const IS_STATIC_PREVIEW = import.meta.env.VITE_STATIC_PREVIEW === 'true';

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  if (IS_STATIC_PREVIEW) {
    throw new Error(
      'This GitHub Pages preview hosts the frontend only. Sign-in and simulation require a separately deployed backend.',
    );
  }
  const res = await fetch(`${API_BASE}${url}`, init);
  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const body = await res.json();
      detail = body.detail || detail;
    } catch {
      // ignore non-json error
    }
    throw new Error(detail);
  }
  return res.json() as Promise<T>;
}

export const nexusApi = {
  getNetwork: () => requestJson<NetworkResponse>('/api/network'),

  getScenarioPresets: () =>
    requestJson<{ presets: Array<{ preset_id: string; name: string; description: string; hazard: WinterHazardInputs }>; rule_version: string }>(
      '/api/scenarios/presets',
    ),

  getNodeDetail: (nodeId: string) =>
    requestJson<NodeDetailResponse>(`/api/nodes/${encodeURIComponent(nodeId)}`),

  simulate: (
    failedNodeIds: string[],
    assumptions: SimulationAssumptions,
    scenarioName?: string,
    hazard?: WinterHazardInputs,
    mitigations: MitigationAction[] = [],
  ) =>
    requestJson<SimulateResponse>('/api/simulate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        failed_node_ids: failedNodeIds,
        assumptions,
        scenario_name: scenarioName,
        hazard,
        mitigations,
      }),
    }),

  copilot: (payload: {
    prompt: string;
    current_failed_node_ids: string[];
    current_hazard?: WinterHazardInputs;
    current_assumptions?: SimulationAssumptions;
    current_mitigations?: MitigationAction[];
  }) =>
    requestJson<CopilotResponse>('/api/copilot', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  getWeatherCities: () =>
    requestJson<{ cities: WeatherCityOption[] }>('/api/weather/cities'),

  getLiveWeather: (cityId: string) =>
    requestJson<LiveWeatherResponse>(
      `/api/weather/live?city=${encodeURIComponent(cityId)}`,
    ),

  login: (email: string, password: string) =>
    requestJson<AuthSession>('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    }),

  loadWorkspaceDataset: (
    file: File,
    opts: {
      workspaceName?: string;
      replaceExisting: boolean;
      autoConnect: boolean;
    },
  ) => {
    const form = new FormData();
    form.append('file', file);
    const params = new URLSearchParams();
    if (opts.workspaceName?.trim()) {
      params.set('workspace_name', opts.workspaceName.trim());
    }
    params.set('replace_existing', String(opts.replaceExisting));
    params.set('auto_connect', String(opts.autoConnect));
    return requestJson<WorkspaceLoadResponse>(
      `/api/workspace/load-dataset?${params.toString()}`,
      {
        method: 'POST',
        body: form,
      },
    );
  },

  sampleElectricalCsvUrl: `${API_BASE}/api/workspace/sample-electrical-csv`,

  compare: (
    scenarioA: {
      failed_node_ids: string[];
      assumptions: SimulationAssumptions;
      scenario_name?: string;
    },
    scenarioB: {
      failed_node_ids: string[];
      assumptions: SimulationAssumptions;
      scenario_name?: string;
    },
  ) =>
    requestJson<CompareResponse>('/api/compare', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        scenario_a: scenarioA,
        scenario_b: scenarioB,
      }),
    }),

  resetNetwork: () =>
    requestJson<NetworkResponse>('/api/reset', { method: 'POST' }),

  getDataSources: () => requestJson<DataSourcesResponse>('/api/data-sources'),

  triggerIngestion: (
    connectorId: string,
    adminKey: string,
    useOfflineFallback: boolean,
  ) =>
    requestJson<{ run: unknown; quarantined: unknown[]; warnings: string[] }>(
      `/api/admin/ingest/${encodeURIComponent(connectorId)}?use_offline_fallback=${useOfflineFallback}`,
      {
        method: 'POST',
        headers: { 'X-Admin-Key': adminKey },
      },
    ),

  importFile: (file: File, adminKey: string, sourceName?: string) => {
    const form = new FormData();
    form.append('file', file);
    const qs = sourceName ? `?source_name=${encodeURIComponent(sourceName)}` : '';
    return requestJson<{ run: unknown; quarantined: unknown[]; warnings: string[] }>(
      `/api/admin/import${qs}`,
      {
        method: 'POST',
        headers: { 'X-Admin-Key': adminKey },
        body: form,
      },
    );
  },

  sampleCsvUrl: `${API_BASE}/api/admin/sample-csv`,
};
