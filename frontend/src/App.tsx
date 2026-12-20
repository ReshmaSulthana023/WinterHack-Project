import { useCallback, useEffect, useMemo, useState } from 'react';
import { nexusApi } from './api/client';
import { CityScene3D } from './components/city3d/CityScene3D';
import { ComparisonPanel, type MultiScenarioResult } from './components/ComparisonPanel';
import { ConfirmResetModal } from './components/ConfirmResetModal';
import { CopilotCard } from './components/CopilotCard';
import { DataAdminPanel } from './components/DataAdminPanel';
import { DatasetOnboardingPage } from './components/DatasetOnboardingPage';
import { InfrastructureOverview } from './components/InfrastructureOverview';
import { IntroPage } from './components/IntroPage';
import { LeftControlPanel } from './components/LeftControlPanel';
import { LoginPage } from './components/LoginPage';
import { NodeDetailPanel } from './components/NodeDetailPanel';
import { ProfilePage } from './components/ProfilePage';
import { RiskAnalysisDashboard } from './components/RiskAnalysisDashboard';
import { SafetyBanner } from './components/SafetyBanner';
import { SettingsModal } from './components/SettingsModal';
import { SimulationPanel } from './components/SimulationPanel';
import { type NavSection, TopNavBar } from './components/TopNavBar';
import {
  type DatasetScenarioCandidate,
  pickPrimaryAndSecondaryNodes,
} from './utils/datasetScenarios';
import type {
  AuthSession,
  CopilotResponse,
  DataSourcesResponse,
  InfrastructureCategory,
  LiveWeatherResponse,
  MitigationAction,
  NetworkResponse,
  NodeDetailResponse,
  SimulateResponse,
  SimulationAssumptions,
  WeatherCityOption,
  WinterHazardInputs,
  WorkspaceLoadResponse,
} from './types/nexus';

type AppStage = 'home' | 'login' | 'profile' | 'upload' | 'workspace';

const AUTH_STORAGE_KEY = 'nexus_auth_session';

function loadSavedSession(): AuthSession | null {
  try {
    const raw = window.sessionStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthSession;
    return parsed?.authenticated ? parsed : null;
  } catch {
    return null;
  }
}

const DEFAULT_ASSUMPTIONS: SimulationAssumptions = {
  weight_dependency: 0.35,
  weight_criticality: 0.3,
  weight_backup: 0.2,
  weight_exposure: 0.15,
  outage_duration_hours: 12,
  failure_severity: 1.0,
};

const DEFAULT_HAZARD: WinterHazardInputs = {
  snowfall_intensity: 15,
  temperature_c: -2,
  wind_speed_kmh: 15,
  ice_accumulation: 10,
  duration_hours: 6,
  preset_id: null,
};

const ALL_CATEGORIES: InfrastructureCategory[] = [
  'electricity',
  'healthcare',
  'telecom',
  'water',
  'transport',
];

export function App() {
  const [authSession, setAuthSession] = useState<AuthSession | null>(() =>
    loadSavedSession(),
  );
  const [appStage, setAppStage] = useState<AppStage>(() =>
    loadSavedSession() ? 'workspace' : 'home',
  );
  const [activeSection, setActiveSection] = useState<NavSection>('city3d');
  const [selectedCity, setSelectedCity] = useState('metro-district');
  const [network, setNetwork] = useState<NetworkResponse | null>(null);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [nodeDetail, setNodeDetail] = useState<NodeDetailResponse | null>(null);
  const [failedNodeIds, setFailedNodeIds] = useState<string[]>([]);
  const [assumptions, setAssumptions] = useState<SimulationAssumptions>(DEFAULT_ASSUMPTIONS);
  const [hazard, setHazard] = useState<WinterHazardInputs>(DEFAULT_HAZARD);
  const [simulation, setSimulation] = useState<SimulateResponse | null>(null);
  const [comparison, setComparison] = useState<MultiScenarioResult[] | null>(null);
  const [dataSources, setDataSources] = useState<DataSourcesResponse | null>(null);
  const [activeMitigations, setActiveMitigations] = useState<MitigationAction[]>([]);
  const [copilotResponse, setCopilotResponse] = useState<CopilotResponse | null>(null);
  const [copilotBusy, setCopilotBusy] = useState(false);
  const [weatherCities, setWeatherCities] = useState<WeatherCityOption[]>([]);
  const [selectedWeatherCity, setSelectedWeatherCity] = useState('minneapolis');
  const [liveWeatherMeta, setLiveWeatherMeta] = useState<LiveWeatherResponse | null>(null);

  // 3D Layer & Overlay Controls
  const [visibleCategories, setVisibleCategories] = useState<Set<InfrastructureCategory>>(
    () => new Set(ALL_CATEGORIES),
  );
  const [showDependencies, setShowDependencies] = useState(true);
  const [showPopulation, setShowPopulation] = useState(true);
  const [showHeatmap, setShowHeatmap] = useState(true);
  const [highlightAffected, setHighlightAffected] = useState(true);
  const [showLabels, setShowLabels] = useState(false);
  const [force2D, setForce2D] = useState(false);

  // Cascading Animation Controls
  const [isAnimating, setIsAnimating] = useState(true);
  const [animationSpeed, setAnimationSpeed] = useState(1);
  const [activeCascadeHop, setActiveCascadeHop] = useState(0);
  const [cameraFocusTick, setCameraFocusTick] = useState(0);

  // Modals & Status
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);

  const loadNetwork = useCallback(async () => {
    try {
      const data = await nexusApi.getNetwork();
      setNetwork(data);
      setErrorMsg(null);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? `Backend unavailable: ${err.message}`
          : 'Failed to load infrastructure network',
      );
    }
  }, []);

  const loadDataSources = useCallback(async () => {
    try {
      const ds = await nexusApi.getDataSources();
      setDataSources(ds);
    } catch {
      // non-fatal during initial boot
    }
  }, []);

  useEffect(() => {
    void loadNetwork();
    void loadDataSources();
    nexusApi
      .getWeatherCities()
      .then((res) => setWeatherCities(res.cities))
      .catch(() => {
        // non-fatal
      });
  }, [loadNetwork, loadDataSources]);

  useEffect(() => {
    if (!selectedNodeId) {
      setNodeDetail(null);
      return;
    }
    let cancelled = false;
    nexusApi
      .getNodeDetail(selectedNodeId)
      .then((detail) => {
        if (!cancelled) setNodeDetail(detail);
      })
      .catch(() => {
        if (!cancelled) setNodeDetail(null);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedNodeId, network]);

  const maxCascadeHop = useMemo(() => {
    if (!simulation) return 0;
    return simulation.impacted_nodes.reduce(
      (max, item) => (item.hop_distance > max ? item.hop_distance : max),
      0,
    );
  }, [simulation]);

  // Progressive hop-by-hop cascading failure reveal synchronized to actual backend hop_distance
  useEffect(() => {
    if (!simulation || !isAnimating) return;
    if (activeCascadeHop >= maxCascadeHop) return;
    const delayMs = Math.max(250, Math.round(850 / animationSpeed));
    const timer = window.setTimeout(() => {
      setActiveCascadeHop((h) => Math.min(maxCascadeHop, h + 1));
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [simulation, isAnimating, activeCascadeHop, maxCascadeHop, animationSpeed]);

  const runSim = useCallback(
    async (
      ids: string[],
      nextAssumptions: SimulationAssumptions,
      name?: string,
      nextHazard: WinterHazardInputs = hazard,
      nextMitigations: MitigationAction[] = activeMitigations,
    ) => {
      setIsLoading(true);
      try {
        const res = await nexusApi.simulate(
          ids,
          nextAssumptions,
          name,
          nextHazard,
          nextMitigations,
        );
        setSimulation(res);
        setActiveCascadeHop(0);
        setIsAnimating(true);
        setErrorMsg(null);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Simulation failed');
      } finally {
        setIsLoading(false);
      }
    },
    [hazard, activeMitigations],
  );

  const handleToggleMitigation = useCallback(
    (action: MitigationAction) => {
      const exists = activeMitigations.some(
        (m) => m.action_type === action.action_type && m.target_id === action.target_id,
      );
      const next = exists
        ? activeMitigations.filter(
          (m) => !(m.action_type === action.action_type && m.target_id === action.target_id),
        )
        : [...activeMitigations, action];
      setActiveMitigations(next);
      void runSim(failedNodeIds, assumptions, simulation?.scenario_name, hazard, next);
    },
    [activeMitigations, failedNodeIds, assumptions, simulation?.scenario_name, hazard, runSim],
  );

  const handleApplyMitigations = useCallback(
    (actions: MitigationAction[]) => {
      setActiveMitigations(actions);
      void runSim(failedNodeIds, assumptions, simulation?.scenario_name, hazard, actions);
    },
    [failedNodeIds, assumptions, simulation?.scenario_name, hazard, runSim],
  );

  const handleClearMitigations = useCallback(() => {
    setActiveMitigations([]);
    void runSim(failedNodeIds, assumptions, simulation?.scenario_name, hazard, []);
  }, [failedNodeIds, assumptions, simulation?.scenario_name, hazard, runSim]);

  const handleAskCopilot = useCallback(
    async (prompt: string) => {
      setCopilotBusy(true);
      try {
        const res = await nexusApi.copilot({
          prompt,
          current_failed_node_ids: failedNodeIds,
          current_hazard: hazard,
          current_assumptions: assumptions,
          current_mitigations: activeMitigations,
        });
        setCopilotResponse(res);
        setFailedNodeIds(res.simulation.failed_node_ids);
        setHazard(res.simulation.hazard_inputs);
        setAssumptions(res.simulation.assumptions_used);
        setSimulation(res.simulation);
        setActiveCascadeHop(0);
        setIsAnimating(true);
        setActiveSection('city3d');
        setErrorMsg(null);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'AI Copilot request failed');
      } finally {
        setCopilotBusy(false);
      }
    },
    [failedNodeIds, hazard, assumptions, activeMitigations],
  );

  const handleSyncLiveWeather = useCallback(async () => {
    setIsLoading(true);
    try {
      const live = await nexusApi.getLiveWeather(selectedWeatherCity);
      setLiveWeatherMeta(live);
      setHazard(live.hazard);
      await runSim(
        failedNodeIds,
        assumptions,
        `${live.city_name} Live Winter Conditions`,
        live.hazard,
        activeMitigations,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Live weather sync failed');
    } finally {
      setIsLoading(false);
    }
  }, [selectedWeatherCity, failedNodeIds, assumptions, activeMitigations, runSim]);

  const handleSimulateSingle = (nodeId: string) => {
    const next = [nodeId];
    setFailedNodeIds(next);
    setSelectedNodeId(nodeId);
    setActiveSection('city3d');
    void runSim(next, assumptions);
  };

  const handleToggleFailNode = (nodeId: string) => {
    const next = failedNodeIds.includes(nodeId)
      ? failedNodeIds.filter((id) => id !== nodeId)
      : [...failedNodeIds, nodeId];
    setFailedNodeIds(next);
    setSelectedNodeId(nodeId);
    void runSim(next, assumptions);
  };

  const handleChangeAssumptions = (next: SimulationAssumptions) => {
    setAssumptions(next);
    if (failedNodeIds.length > 0) {
      void runSim(failedNodeIds, next);
    }
  };

  const handleDemoScenarioA = () => {
    const nodes = network?.nodes || [];
    const edges = network?.edges || [];
    const { primary } = pickPrimaryAndSecondaryNodes(nodes, edges);
    if (!primary) return;
    const ids = [primary.node_id];
    setFailedNodeIds(ids);
    setSelectedNodeId(primary.node_id);
    setActiveSection('city3d');
    setCameraFocusTick((t) => t + 1);
    void runSim(ids, assumptions, `Scenario A: ${primary.name} Failure`);
  };

  const handleDemoScenarioB = () => {
    const nodes = network?.nodes || [];
    const edges = network?.edges || [];
    const { primary, secondary } = pickPrimaryAndSecondaryNodes(nodes, edges);
    if (!primary || !secondary) return;

    const base = failedNodeIds.includes(primary.node_id)
      ? failedNodeIds
      : [primary.node_id, ...failedNodeIds];
    const ids = base.includes(secondary.node_id) ? base : [...base, secondary.node_id];
    setFailedNodeIds(ids);
    setSelectedNodeId(secondary.node_id);
    setActiveSection('city3d');
    setCameraFocusTick((t) => t + 1);
    void runSim(ids, assumptions, `Scenario B: ${primary.name} + ${secondary.name}`);
  };

  const handlePreset = useCallback(
    async (presetId: 'snowstorm-cascade' | 'icestorm-grid-crisis' | 'extreme-cold-emergency') => {
      try {
        const data = await nexusApi.getScenarioPresets();
        const preset = data.presets.find((item) => item.preset_id === presetId);
        if (!preset) throw new Error(`Preset ${presetId} unavailable`);
        setHazard(preset.hazard);
        setFailedNodeIds([]);
        setSelectedNodeId(null);
        setActiveSection('city3d');
        await runSim([], assumptions, preset.name, preset.hazard);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Failed to load winter preset');
      }
    },
    [assumptions, runSim],
  );

  const handleRunCompare = useCallback(
    async (scenarios: DatasetScenarioCandidate[]) => {
      if (scenarios.length === 0) return;
      setIsLoading(true);
      try {
        const sims = await Promise.all(
          scenarios.map((sc) =>
            nexusApi.simulate(sc.failedNodeIds, assumptions, sc.label, hazard),
          ),
        );
        setComparison(
          scenarios.map((sc, idx) => ({
            id: sc.id,
            label: sc.label,
            failedNodeIds: sc.failedNodeIds,
            simulation: sims[idx],
          })),
        );
        setErrorMsg(null);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Comparison failed');
      } finally {
        setIsLoading(false);
      }
    },
    [assumptions, hazard],
  );

  const performReset = async () => {
    setResetModalOpen(false);
    setIsLoading(true);
    try {
      const data = await nexusApi.resetNetwork();
      setNetwork(data);
      setFailedNodeIds([]);
      setSimulation(null);
      setComparison(null);
      setActiveMitigations([]);
      setCopilotResponse(null);
      setLiveWeatherMeta(null);
      setActiveCascadeHop(0);
      setAssumptions(DEFAULT_ASSUMPTIONS);
      setHazard(DEFAULT_HAZARD);
      setSelectedNodeId(null);
      setErrorMsg(null);
      void loadDataSources();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Reset failed');
    } finally {
      setIsLoading(false);
    }
  };

  const handleToggleCategory = (cat: InfrastructureCategory) => {
    setVisibleCategories((prev) => {
      const next = new Set(prev);
      if (next.has(cat) && next.size > 1) {
        next.delete(cat);
      } else {
        next.add(cat);
      }
      return next;
    });
  };

  const handleSelectAndFocusIn3D = (nodeId: string) => {
    setSelectedNodeId(nodeId);
    setActiveSection('city3d');
    setCameraFocusTick((t) => t + 1);
  };

  const visibleNodeIds = useMemo(() => {
    const nodes = network?.nodes || [];
    const hasSyntheticBaseline = nodes.some(
      (n) => n.data_classification !== 'real_source_fact',
    );
    return new Set(
      nodes
        .filter((n) => {
          if (!visibleCategories.has(n.category)) return false;
          if (
            selectedCity === 'metro-district' &&
            hasSyntheticBaseline &&
            n.data_classification === 'real_source_fact'
          ) {
            return false;
          }
          return true;
        })
        .map((n) => n.node_id),
    );
  }, [network, visibleCategories, selectedCity]);

  const selectedImpact = useMemo(() => {
    if (!simulation || !selectedNodeId) return null;
    return simulation.impacted_nodes.find((n) => n.node_id === selectedNodeId) || null;
  }, [simulation, selectedNodeId]);

  const handleLoginSuccess = (session: AuthSession) => {
    try {
      window.sessionStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
    } catch {
      // ignore storage errors
    }
    setAuthSession(session);
    setSelectedCity('metro-district');
    setActiveSection('city3d');
    setAppStage('workspace');
  };

  const handleCreateAccountSuccess = (session: AuthSession) => {
    try {
      window.sessionStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
    } catch {
      // ignore storage errors
    }
    setAuthSession(session);
    setAppStage('profile');
  };

  const handleSignOut = () => {
    try {
      window.sessionStorage.removeItem(AUTH_STORAGE_KEY);
    } catch {
      // ignore
    }
    setAuthSession(null);
    setAppStage('home');
  };

  const handleWorkspaceDatasetLoaded = (res: WorkspaceLoadResponse) => {
    setNetwork(res.network);
    setSelectedCity('metro-osm');
    setFailedNodeIds([]);
    setSimulation(null);
    setComparison(null);
    setActiveMitigations([]);
    setCopilotResponse(null);
    setLiveWeatherMeta(null);
    setSelectedNodeId(null);
    setActiveSection('city3d');
    const warnNote = res.warnings.length ? ` • ${res.warnings[0]}` : '';
    const quarNote =
      res.summary.quarantined_count > 0
        ? ` • ${res.summary.quarantined_count} invalid row(s) quarantined`
        : '';
    setUploadNotice(
      `Loaded "${res.summary.workspace_name}": ${res.summary.nodes_loaded} facility node(s) & ${res.summary.edges_total} dependency connection(s)${warnNote}${quarNote}`,
    );
    setAppStage('workspace');
    void loadDataSources();
  };

  const handleLaunchBuiltInDemo = async () => {
    await performReset();
    setSelectedCity('metro-district');
    setUploadNotice(null);
    setActiveSection('city3d');
    setAppStage('workspace');
  };

  if (!authSession && appStage === 'login') {
    return (
      <LoginPage
        onLoginSuccess={handleLoginSuccess}
        onCreateAccountSuccess={handleCreateAccountSuccess}
        onBackToHome={() => setAppStage('home')}
      />
    );
  }

  if (authSession && appStage === 'profile') {
    return (
      <ProfilePage
        session={authSession}
        onGoHome={() => setAppStage('home')}
        onGoWorkspace={() => setAppStage('workspace')}
        onSignOut={handleSignOut}
      />
    );
  }

  if (appStage === 'home' || !authSession) {
    return (
      <IntroPage
        session={authSession}
        onSignIn={() => setAppStage('login')}
        onStartUpload={() => setAppStage('upload')}
        onSkipToDemo={() => void handleLaunchBuiltInDemo()}
        onOpenProfile={() => setAppStage('profile')}
        onSignOut={handleSignOut}
      />
    );
  }

  if (appStage === 'upload') {
    return (
      <DatasetOnboardingPage
        session={authSession}
        onBackToIntro={() => setAppStage('home')}
        onDatasetLoaded={handleWorkspaceDatasetLoaded}
        onUseBuiltInDemo={handleLaunchBuiltInDemo}
        onOpenProfile={() => setAppStage('profile')}
        onSignOut={handleSignOut}
      />
    );
  }

  const safetyText =
    network?.safety_disclaimer ||
    'SIMULATED ESTIMATE ONLY: Outputs are prototype decision-support estimates based on modeled assumptions and synthetic/open data — not operational instructions.';

  const show3DCommandLayout =
    activeSection === 'city3d' || activeSection === 'simulation';

  return (
    <div className="flex flex-col h-screen bg-[#252a30] text-[#eceff4] overflow-hidden">
      <SafetyBanner text={safetyText} />

      <TopNavBar
        activeSection={activeSection}
        onChangeSection={(sec) => {
          setActiveSection(sec);
          if (sec === 'datasources') void loadDataSources();
        }}
        nodes={network?.nodes || []}
        networkName={network?.network_name}
        selectedCity={selectedCity}
        onChangeCity={setSelectedCity}
        onSelectAndFocusNode={handleSelectAndFocusIn3D}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenUploadDataset={() => setAppStage('upload')}
        onOpenIntro={() => setAppStage('home')}
        onOpenProfile={() => setAppStage('profile')}
        onSignOut={handleSignOut}
      />

      {errorMsg && (
        <div
          role="alert"
          className="bg-[#4c1d24] border-b border-[#b91c1c] text-[#fecaca] px-4 py-1.5 text-xs"
        >
          {errorMsg}
        </div>
      )}

      {uploadNotice && (
        <div className="bg-[#1f3b31] border-b border-[#059669] text-[#6ee7b7] px-4 py-1.5 text-xs flex items-center justify-between gap-3">
          <span>{uploadNotice}</span>
          <button
            type="button"
            onClick={() => setUploadNotice(null)}
            className="text-[#6ee7b7] hover:text-[#eceff4] font-semibold cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Main Content Area */}
      {show3DCommandLayout ? (
        <div className="flex flex-1 min-h-0 flex-col lg:flex-row">
          <LeftControlPanel
            nodes={network?.nodes || []}
            edges={network?.edges || []}
            visibleCategories={visibleCategories}
            onToggleCategory={handleToggleCategory}
            showPopulation={showPopulation}
            onTogglePopulation={() => setShowPopulation((v) => !v)}
            showDependencies={showDependencies}
            onToggleDependencies={() => setShowDependencies((v) => !v)}
            showHeatmap={showHeatmap}
            onToggleHeatmap={() => setShowHeatmap((v) => !v)}
            highlightAffected={highlightAffected}
            onToggleHighlightAffected={() => setHighlightAffected((v) => !v)}
            showLabels={showLabels}
            onToggleLabels={() => setShowLabels((v) => !v)}
            failedNodeIds={failedNodeIds}
            simulation={simulation}
            isAnimating={isAnimating}
            animationSpeed={animationSpeed}
            onTogglePlayPause={() => setIsAnimating((a) => !a)}
            onChangeSpeed={setAnimationSpeed}
            onDemoScenarioA={handleDemoScenarioA}
            onDemoScenarioB={handleDemoScenarioB}
            onSnowstormPreset={() => void handlePreset('snowstorm-cascade')}
            onIceStormPreset={() => void handlePreset('icestorm-grid-crisis')}
            onExtremeColdPreset={() => void handlePreset('extreme-cold-emergency')}
            onToggleFailNode={handleToggleFailNode}
            onRequestReset={() => {
              if (failedNodeIds.length > 0 || simulation) {
                setResetModalOpen(true);
              } else {
                void performReset();
              }
            }}
          />

          {/* ~70% Center 3D Smart City Digital Twin */}
          <main className="flex-1 min-w-0 min-h-[45vh] relative">
            <CityScene3D
              nodes={network?.nodes || []}
              edges={network?.edges || []}
              populationAreas={network?.population_areas || []}
              visibleNodeIds={visibleNodeIds}
              selectedNodeId={selectedNodeId}
              failedNodeIds={failedNodeIds}
              simulation={simulation}
              hazard={hazard}
              showDependencies={showDependencies}
              showPopulation={showPopulation}
              showHeatmap={showHeatmap}
              highlightAffected={highlightAffected}
              showLabels={showLabels}
              isAnimating={isAnimating}
              animationSpeed={animationSpeed}
              activeCascadeHop={activeCascadeHop}
              maxCascadeHop={maxCascadeHop}
              force2D={force2D}
              cameraFocusTick={cameraFocusTick}
              onSelectNode={setSelectedNodeId}
              onToggleFailNode={handleToggleFailNode}
              onTogglePlayPause={() => setIsAnimating((a) => !a)}
              onChangeSpeed={setAnimationSpeed}
              onRequestReset={() => setResetModalOpen(true)}
            />
          </main>

          {/* Right-Side Intelligence Panel */}
          <aside
            className="w-full lg:w-[395px] xl:w-[425px] bg-[#2b3037] border-l border-[#434b56] flex flex-col min-h-0 shrink-0"
            aria-label="Right-Side Intelligence Panel"
          >
            <div className="px-3.5 py-2.5 border-b border-[#434b56] bg-[#21252b] flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-[#fbbf24]">
                Intelligence &amp; Cascade Analysis
              </span>
              {simulation && (
                <span className="mono text-[10.5px] text-[#9aa5b1]">
                  {simulation.computed_at_ms} ms
                </span>
              )}
            </div>
            <div className="flex-1 overflow-y-auto p-3.5 flex flex-col gap-3.5">
              <CopilotCard
                nodes={network?.nodes || []}
                edges={network?.edges || []}
                copilotResponse={copilotResponse}
                isBusy={copilotBusy}
                onAskCopilot={handleAskCopilot}
                onApplyMitigations={handleApplyMitigations}
              />
              <NodeDetailPanel
                detail={nodeDetail}
                impact={selectedImpact}
                isFailed={selectedNodeId ? failedNodeIds.includes(selectedNodeId) : false}
                hasAnyFailures={failedNodeIds.length > 0}
                activeMitigations={activeMitigations}
                onSimulateSingle={handleSimulateSingle}
                onToggleFailure={handleToggleFailNode}
                onToggleMitigation={handleToggleMitigation}
                onSelectNode={setSelectedNodeId}
              />
              <SimulationPanel
                simulation={simulation}
                assumptions={assumptions}
                onChangeAssumptions={handleChangeAssumptions}
                hazard={hazard}
                onChangeHazard={(next) => {
                  setHazard(next);
                  void runSim(failedNodeIds, assumptions, simulation?.scenario_name, next);
                }}
                onSelectNode={handleSelectAndFocusIn3D}
                weatherCities={weatherCities}
                selectedWeatherCity={selectedWeatherCity}
                onChangeWeatherCity={setSelectedWeatherCity}
                onSyncLiveWeather={() => void handleSyncLiveWeather()}
                liveWeatherMeta={liveWeatherMeta}
                activeMitigations={activeMitigations}
                onToggleMitigation={handleToggleMitigation}
                onClearMitigations={handleClearMitigations}
              />
            </div>
          </aside>
        </div>
      ) : (
        <main className="flex-1 min-h-0 overflow-y-auto bg-[#252a30]">
          {activeSection === 'overview' && (
            <InfrastructureOverview
              nodes={network?.nodes || []}
              edges={network?.edges || []}
              populationAreas={network?.population_areas || []}
              simulation={simulation}
              onFocusIn3D={handleSelectAndFocusIn3D}
              onSimulateSingle={handleSimulateSingle}
            />
          )}

          {activeSection === 'risk' && (
            <RiskAnalysisDashboard
              nodes={network?.nodes || []}
              simulation={simulation}
              onRunDemoScenarioA={handleDemoScenarioA}
              onInspectNodeIn3D={handleSelectAndFocusIn3D}
            />
          )}

          {activeSection === 'compare' && (
            <div className="p-5 max-w-6xl mx-auto">
              <ComparisonPanel
                nodes={network?.nodes || []}
                networkName={network?.network_name}
                assumptions={assumptions}
                hazard={hazard}
                activeFailedIds={failedNodeIds}
                results={comparison}
                isLoading={isLoading}
                onRunCompare={(scenarios) => void handleRunCompare(scenarios)}
                onClearResults={() => setComparison(null)}
              />
            </div>
          )}

          {activeSection === 'datasources' && (
            <div className="p-5 max-w-5xl mx-auto">
              <DataAdminPanel
                dataSources={dataSources}
                onRefreshDataSources={loadDataSources}
                onNetworkUpdated={loadNetwork}
              />
            </div>
          )}
        </main>
      )}

      <ConfirmResetModal
        open={resetModalOpen}
        failedCount={failedNodeIds.length}
        onCancel={() => setResetModalOpen(false)}
        onConfirm={() => void performReset()}
      />

      <SettingsModal
        open={settingsOpen}
        force2D={force2D}
        onToggleForce2D={() => setForce2D((v) => !v)}
        showLabels={showLabels}
        onToggleShowLabels={() => setShowLabels((v) => !v)}
        animationSpeed={animationSpeed}
        onChangeAnimationSpeed={setAnimationSpeed}
        onClose={() => setSettingsOpen(false)}
      />
    </div>
  );
}

export default App;
