import React, { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Bot, Cpu, MessageSquareQuote, Volume2, VolumeX } from 'lucide-react';
import { resolvePersonaBatchSelectionMotion } from '../../utils/personaBatchSelectionMotion';
import { kryptSecureFetch } from '../../lib/botctlClient';
import { PersonaHistoricalLatencyD3Overlay } from '../PersonaHistoricalLatencyD3Overlay';
import { LiveAgentChatConsole } from '../LiveAgentChatConsole';
import { DataSourceVerificationBanner, useTelemetry } from '../../context/TelemetryContext';
import { emitGlobalToast } from '../ToastProvider';
import {
  formatHonestModelLabel,
  roundDisplayFloat,
} from '../../utils/telemetryHelpers';
import {
  ManualSpikeEventHistoryMap,
  projectSpikeMarkersToSparklineD3,
  recordManualSpikeToggleEvent,
  summarizePersonaRecentSpikeIndicator,
} from '../../utils/spikeInjectionMarkers';
import {
  buildCouncilHudLatencySnapshot,
  COUNCIL_HUD_KEYBOARD_SHORTCUTS,
  COUNCIL_MEMBERS,
  COUNCIL_MODEL_OPTIONS,
  CouncilAgentEvaluationItem,
  CouncilAgentTuning,
  CouncilDeliberationResult,
  CouncilModelId,
  DEFAULT_PERSONA_LATENCY_THRESHOLD_MS,
  DEFAULT_PERSONA_MODEL_ROUTING,
  evaluateCouncilDeliberation,
  executeCouncilHudKeyboardShortcut,
  getCouncilModelShortName,
  HubMode,
  KryptAppConfig,
  resolveCouncilHudKeyboardShortcut,
  SimulationState,
  triggerCouncilLatencyJsonDownload,
  triggerCouncilSelectedPersonasLatencyJsonDownload,
  togglePersonaLatencySpikeBoost,
  toggleCouncilPersonaSelection,
  selectAllVisibleCouncilPersonas,
  summarizeCouncilPersonaSelection,
  applyCouncilPersonaBatchAction,
  CouncilHudBatchAction,
  CouncilBatchUndoSnapshot,
  recordCouncilBatchActionUndoSnapshot,
  undoLastCouncilBatchAction,
  buildCouncilSelectedPersonasLatencyAndCostSummary,
  CouncilHudDensityMode,
  DEFAULT_COUNCIL_HUD_DENSITY_MODE,
  toggleCouncilHudDensityMode,
  buildCouncilHudCompactModeModel,
  toggleCouncilPinnedComparePersona,
  swapCouncilPinnedComparePersonas,
  clearCouncilPinnedComparePersonas,
  buildCouncilPinnedPersonasLiveComparison,
  PinnedJitterHeatmapResizeTriggerReason,
  triggerCouncilPinnedJitterHeatmapCsvDownload,
  toggleCouncilLatencyAnomalyAlert,
  syncCouncilLatencyAnomalyAutoPause,
} from '../../simulation/engine';

interface AIAgentsViewProps {
  simState: SimulationState;
  config: KryptAppConfig;
  onUpdateConfig: (updater: (prev: KryptAppConfig) => KryptAppConfig) => void;
  onNavigateToHub: (mode: HubMode) => void;
}

interface AgentPersonaMeta {
  id: string;
  color: string;
  accuracy: number;
  yesBiasPct: number;
  dimensionTag: string;
  tagline: string;
  sampleLine: string;
}

const AGENT_PERSONAS: AgentPersonaMeta[] = [
  ...COUNCIL_MEMBERS.map((m) => ({
    id: m.id,
    color: m.color,
    accuracy: m.accuracy,
    yesBiasPct:
      m.id === 'GREED'
        ? 88
        : m.id === 'FOMO'
          ? 82
          : m.id === 'THE QUANT'
            ? 61
            : m.id === 'RISK'
              ? 48
              : m.id === 'DOUBT'
                ? 24
                : 18,
    dimensionTag:
      m.id === 'DOUBT'
        ? 'Coding & Architecture Audit'
        : m.id === 'PANIC'
          ? 'Open-Source Reasoner (MATH-500)'
          : m.id === 'GREED'
            ? 'Overall General Intellect (BenchLM #1)'
            : m.id === 'FOMO'
              ? 'Multi-Step Agentic Execution'
              : m.id === 'THE QUANT'
                ? 'Hard Science & Logic (~96% GPQA)'
                : 'Multi-Step Agentic Risk Guard',
    tagline:
      m.id === 'DOUBT'
        ? 'Skeptical contrarian · fades over-hyped late moves'
        : m.id === 'PANIC'
          ? 'Spread & volatility sentinel · vetoes wide orderbooks'
          : m.id === 'GREED'
            ? 'Aggressive EV maximizer · presses high-payout setups'
            : m.id === 'FOMO'
              ? 'Momentum & whale follower · rides smart-money flow'
              : m.id === 'THE QUANT'
                ? 'Post-fee Kelly & Bayesian fair-probability engine'
                : 'Tail-risk & drawdown guardian · enforces portfolio caps',
    sampleLine:
      m.id === 'THE QUANT'
        ? '> KXBTC15M YES @ 64¢ clears +9.2¢ post-fee bar. Execute.'
        : m.id === 'GREED'
          ? 'Edge is fat (+9.2¢). Size up to 25 contracts. ALL IN.'
          : m.id === 'FOMO'
            ? '$14.2K whale just swept 66¢! We ride with the flow!'
            : m.id === 'RISK'
              ? 'Drawdown exposure within 1.8% guardrail. Approved.'
              : m.id === 'DOUBT'
                ? 'Seen this late-window headfake before. Reluctant pass.'
                : 'Orderbook spread widened 2¢! My chair is shaking!',
  })),
];

export const AIAgentsView: React.FC<AIAgentsViewProps> = ({
  simState,
  config,
  onUpdateConfig,
  onNavigateToHub,
}) => {
  const telemetry = useTelemetry();
  const prefersReducedMotion = Boolean(useReducedMotion());
  const [testedEval, setTestedEval] = useState<Record<string, CouncilAgentEvaluationItem>>({});
  const [hoveredAgentId, setHoveredAgentId] = useState<string | null>(null);
  const [compareFleetLatency, setCompareFleetLatency] = useState<boolean>(false);
  const [exportedAgentLatencyFile, setExportedAgentLatencyFile] = useState<string | null>(null);
  const [exportedSelectedAgentsJsonMeta, setExportedSelectedAgentsJsonMeta] = useState<{
    filename: string;
    personaCount: number;
    totalSampleCount: number;
  } | null>(null);
  const [selectedAgentIds, setSelectedAgentIds] = useState<string[]>([]);
  const [lastShortcutFeedback, setLastShortcutFeedback] = useState<string | null>(null);
  const [lastShortcutKey, setLastShortcutKey] = useState<string | null>(null);
  const [batchUndoSnapshot, setBatchUndoSnapshot] =
    useState<CouncilBatchUndoSnapshot | null>(null);
  const [simulateDegradedSpikes, setSimulateDegradedSpikes] = useState<boolean>(false);
  const [personaSpikeBoosts, setPersonaSpikeBoosts] = useState<
    Partial<Record<string, number>>
  >({});
  const [manualSpikeEventsByPersona, setManualSpikeEventsByPersona] =
    useState<ManualSpikeEventHistoryMap>({});
  const [active1hOverlayAgentId, setActive1hOverlayAgentId] = useState<string | null>(
    null
  );
  const [compactHudMode, setCompactHudMode] = useState<CouncilHudDensityMode>(
    DEFAULT_COUNCIL_HUD_DENSITY_MODE
  );
  const [pinnedCompareIds, setPinnedCompareIds] = useState<string[]>([]);
  const [showPinnedJitterHeatmap, setShowPinnedJitterHeatmap] =
    useState<boolean>(false);
  const pinnedStripContainerRef = useRef<HTMLDivElement | null>(null);
  const [pinnedHeatmapViewport, setPinnedHeatmapViewport] = useState<{
    widthPx: number;
    heightPx: number;
    resizeSequence: number;
    triggerReason: PinnedJitterHeatmapResizeTriggerReason;
  }>({
    widthPx: 540,
    heightPx: 92,
    resizeSequence: 0,
    triggerReason: 'init',
  });
  const prevPinnedIdsKeyRef = useRef<string>('');
  const prevCompactModeRef = useRef<CouncilHudDensityMode>(compactHudMode);

  useEffect(() => {
    const pinnedKey = pinnedCompareIds.join(',');
    const pinnedChanged = prevPinnedIdsKeyRef.current !== pinnedKey;
    const densityChanged = prevCompactModeRef.current !== compactHudMode;
    prevPinnedIdsKeyRef.current = pinnedKey;
    prevCompactModeRef.current = compactHudMode;

    if (pinnedCompareIds.length === 0) return;

    const measureAndSync = (
      reason: PinnedJitterHeatmapResizeTriggerReason,
      overrideWidthPx?: number,
      overrideHeightPx?: number
    ) => {
      const el = pinnedStripContainerRef.current;
      const rect = el ? el.getBoundingClientRect() : null;
      const measuredW =
        typeof overrideWidthPx === 'number' && overrideWidthPx > 0
          ? overrideWidthPx
          : rect && rect.width > 0
            ? Math.round(rect.width - 24)
            : typeof window !== 'undefined'
              ? Math.max(320, Math.min(1400, Math.round(window.innerWidth - 300)))
              : 540;
      const measuredH =
        typeof overrideHeightPx === 'number' && overrideHeightPx > 0
          ? overrideHeightPx
          : rect && rect.height > 0
            ? Math.round(rect.height)
            : 92;

      setPinnedHeatmapViewport((prev) => {
        if (
          prev.widthPx === measuredW &&
          prev.heightPx === measuredH &&
          reason !== 'pinned-personas-change' &&
          reason !== 'density-mode-change'
        ) {
          return prev;
        }
        return {
          widthPx: measuredW,
          heightPx: measuredH,
          resizeSequence: prev.resizeSequence + 1,
          triggerReason: reason,
        };
      });
    };

    if (pinnedChanged) {
      measureAndSync('pinned-personas-change');
    } else if (densityChanged) {
      measureAndSync('density-mode-change');
    } else {
      measureAndSync('init');
    }

    const el = pinnedStripContainerRef.current;
    let observer: ResizeObserver | null = null;
    if (el && typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver((entries) => {
        for (const entry of entries) {
          const boxW = Math.round(
            (entry.contentRect?.width ?? el.getBoundingClientRect().width) - 24
          );
          const boxH = Math.round(
            entry.contentRect?.height ?? el.getBoundingClientRect().height
          );
          if (boxW > 0) {
            measureAndSync('container-resize', boxW, boxH);
          }
        }
      });
      observer.observe(el);
    }

    const handleWindowResize = () => {
      measureAndSync('window-resize');
    };
    if (typeof window !== 'undefined') {
      window.addEventListener('resize', handleWindowResize);
    }

    return () => {
      if (observer) observer.disconnect();
      if (typeof window !== 'undefined') {
        window.removeEventListener('resize', handleWindowResize);
      }
    };
  }, [pinnedCompareIds, compactHudMode, showPinnedJitterHeatmap]);

  const hudLatency = buildCouncilHudLatencySnapshot(
    config,
    simState.signalsScanned % 60,
    {
      simulateDegradedSpikes,
      personaSpikeBoostsMs: personaSpikeBoosts,
    }
  );
  const allPersonaIds = AGENT_PERSONAS.map((a) => a.id);
  const selectionSummary = summarizeCouncilPersonaSelection(selectedAgentIds, config);
  const selectedTelemetrySummary =
    buildCouncilSelectedPersonasLatencyAndCostSummary({
      selectedIds: selectionSummary.selectedIds,
      config,
      latencySnapshot: hudLatency,
    });
  const compactModel = buildCouncilHudCompactModeModel({
    config,
    densityMode: compactHudMode,
    latencySnapshot: hudLatency,
    selectedIds: selectedAgentIds,
  });
  const pinnedCompareModel = buildCouncilPinnedPersonasLiveComparison({
    pinnedIds: pinnedCompareIds,
    config,
    latencySnapshot: hudLatency,
    heatmapContainerWidthPx: pinnedHeatmapViewport.widthPx,
    heatmapContainerHeightPx: pinnedHeatmapViewport.heightPx,
    isCompactHudMode: compactModel.isCompactMode,
    heatmapResizeSequence: pinnedHeatmapViewport.resizeSequence,
    heatmapResizeTriggerReason: pinnedHeatmapViewport.triggerReason,
  });
  const allAgentsSelected =
    allPersonaIds.length > 0 && allPersonaIds.every((id) => selectedAgentIds.includes(id));

  const handleToggleAgentLatencySpike = (personaId: string) => {
    const tick = simState.signalsScanned % 60;
    const wasActive = (personaSpikeBoosts[personaId] ?? 0) > 0;
    const nextBoosts = togglePersonaLatencySpikeBoost(
      personaSpikeBoosts,
      personaId,
      134
    );
    setPersonaSpikeBoosts(nextBoosts);
    setManualSpikeEventsByPersona((prevEvents) =>
      recordManualSpikeToggleEvent(prevEvents, {
        personaId,
        action: wasActive ? 'cleared' : 'injected',
        boostMs: wasActive ? 0 : nextBoosts[personaId] ?? 134,
        toggledAtTick: tick,
      })
    );
    if (config.latencyAnomalyAlertEnabled) {
      const synced = syncCouncilLatencyAnomalyAutoPause(config, tick, {
        simulateDegradedSpikes,
        personaSpikeBoostsMs: nextBoosts,
      });
      if (synced.didMutate) {
        onUpdateConfig(() => synced.nextConfig);
      }
    }
  };

  const handleToggleAnomalyAlert = () => {
    const toggled = toggleCouncilLatencyAnomalyAlert(
      config,
      simState.signalsScanned % 60,
      {
        simulateDegradedSpikes,
        personaSpikeBoostsMs: personaSpikeBoosts,
      }
    );
    onUpdateConfig(() => toggled.nextConfig);
    setLastShortcutFeedback(toggled.summaryMessage);
  };

  const handleToggleAnomalyAutoPauseMode = () => {
    const nextAutoPause = !(config.latencyAnomalyAutoPause ?? true);
    const updatedCfg: KryptAppConfig = {
      ...config,
      latencyAnomalyAutoPause: nextAutoPause,
      latencyAnomalyAlertEnabled: !Boolean(config.latencyAnomalyAlertEnabled),
    };
    const toggled = toggleCouncilLatencyAnomalyAlert(
      updatedCfg,
      simState.signalsScanned % 60,
      {
        simulateDegradedSpikes,
        personaSpikeBoostsMs: personaSpikeBoosts,
      }
    );
    onUpdateConfig(() => toggled.nextConfig);
    setLastShortcutFeedback(toggled.summaryMessage);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tagName = target?.tagName?.toUpperCase() || '';
      const isEditableTarget =
        Boolean(target?.isContentEditable) ||
        tagName === 'INPUT' ||
        tagName === 'TEXTAREA' ||
        tagName === 'SELECT';

      const resolved = resolveCouncilHudKeyboardShortcut({
        key: e.key,
        ctrlKey: e.ctrlKey,
        metaKey: e.metaKey,
        altKey: e.altKey,
        isEditableTarget,
        councilHudActive: true,
      });

      if (!resolved.matched || !resolved.command) {
        return;
      }

      e.preventDefault();
      const executed = executeCouncilHudKeyboardShortcut({
        command: resolved.command,
        config,
        selectedIds: selectedAgentIds,
        visiblePersonaIds: allPersonaIds,
      });

      if (executed.didMutateConfig && resolved.batchAction) {
        setBatchUndoSnapshot(
          recordCouncilBatchActionUndoSnapshot({
            operationKind: resolved.batchAction,
            affectedPersonaIds: selectedAgentIds,
            previousConfig: config,
            previousPersonaSpikeBoostsMs: personaSpikeBoosts,
          })
        );
        onUpdateConfig(() => executed.nextConfig);
      } else if (executed.didMutateConfig) {
        onUpdateConfig(() => executed.nextConfig);
      }
      if (executed.didMutateSelection) {
        setSelectedAgentIds(executed.nextSelectedIds);
      }
      setLastShortcutKey(executed.keyBadge);
      setLastShortcutFeedback(executed.feedbackMessage);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [config, selectedAgentIds, allPersonaIds, onUpdateConfig, personaSpikeBoosts]);

  const handleBatchAction = (action: CouncilHudBatchAction) => {
    const executed = executeCouncilHudKeyboardShortcut({
      command: action,
      config,
      selectedIds: selectedAgentIds,
      visiblePersonaIds: allPersonaIds,
    });
    if (executed.didMutateConfig) {
      setBatchUndoSnapshot(
        recordCouncilBatchActionUndoSnapshot({
          operationKind: action,
          affectedPersonaIds: selectedAgentIds,
          previousConfig: config,
          previousPersonaSpikeBoostsMs: personaSpikeBoosts,
        })
      );
      onUpdateConfig(() => executed.nextConfig);
    }
    setLastShortcutKey(executed.keyBadge);
    setLastShortcutFeedback(executed.feedbackMessage);
  };

  const handleUndoLastBatchAction = () => {
    const undone = undoLastCouncilBatchAction(batchUndoSnapshot);
    if (!undone.didUndo || !undone.restoredConfig) {
      setLastShortcutFeedback(undone.feedbackMessage);
      return;
    }
    const restoredCfg = undone.restoredConfig;
    onUpdateConfig(() => restoredCfg);
    if (undone.restoredPersonaSpikeBoostsMs) {
      setPersonaSpikeBoosts(undone.restoredPersonaSpikeBoostsMs);
    }
    setBatchUndoSnapshot(undone.nextUndoSnapshot);
    setLastShortcutFeedback(undone.feedbackMessage);
  };

  const updateAgent = (id: string, patch: Partial<CouncilAgentTuning>) => {
    onUpdateConfig((prev) => ({
      ...prev,
      councilWeights: {
        ...prev.councilWeights,
        [id]: {
          ...(prev.councilWeights[id] || {
            weight: 1.0,
            threshold: 60,
            enabled: true,
            modelId: DEFAULT_PERSONA_MODEL_ROUTING[id] || 'claude-opus-5.5',
          }),
          ...patch,
        },
      },
    }));
  };

  const [testingPersonaId, setTestingPersonaId] = useState<string | null>(null);

  const handleTestPersona = async (personaId: string) => {
    setTestingPersonaId(personaId);
    const liveMkt = telemetry.markets?.[0];
    const topEval = simState.recentEvals?.[0];
    const marketTicker = liveMkt?.ticker || topEval?.ticker || 'KXBTC15M';
    const askPriceCents = liveMkt?.yesAskCents || topEval?.price || 50;
    const fairProbPct = Number(
      (
        askPriceCents +
        (liveMkt ? liveMkt.edgeCents + liveMkt.feeCents : (topEval?.edge ?? 4.0) + 1.0)
      ).toFixed(1)
    );

    const applyResult = (found: CouncilAgentEvaluationItem, source: 'server' | 'local') => {
      setTestedEval((prev) => ({ ...prev, [personaId]: found }));
      telemetry.recordSessionEvent(
        '[SESSION]',
        'INFO',
        `Tested ${personaId} on ${marketTicker} @ ${askPriceCents}¢ -> VOTE ${found.vote} (${found.postFeeEdgeCents >= 0 ? '+' : ''}${found.postFeeEdgeCents}¢, ${source})`
      );
      emitGlobalToast({
        kind: found.vote === 'YES' ? 'success' : 'info',
        title: `${personaId} · VOTE ${found.vote}`,
        message: `${marketTicker} @ ${askPriceCents}¢ · Edge ${found.postFeeEdgeCents >= 0 ? '+' : ''}${found.postFeeEdgeCents}¢ (${found.evalLatencyMs ?? 12}ms · ${source === 'server' ? 'API' : 'Simulated'})`,
      });
    };

    try {
      const res = await kryptSecureFetch('/api/council/evaluate', {
        method: 'POST',
        body: JSON.stringify({
          marketTicker,
          askPriceCents,
          fairProbPct,
          activeCouncilModel: config.activeCouncilModel,
          councilWeights: config.councilWeights,
        }),
      });
      if (res.ok) {
        const data: CouncilDeliberationResult = await res.json();
        const found = data.agents.find((a) => a.personaId === personaId);
        if (found) {
          applyResult(found, 'server');
          setTestingPersonaId(null);
          return;
        }
      }
    } catch {
      /* fallback to deterministic local evaluation */
    }

    const fallback = evaluateCouncilDeliberation({
      marketTicker,
      askPriceCents,
      fairProbPct,
      activeCouncilModel: config.activeCouncilModel,
      councilWeights: config.councilWeights,
    });
    const found = fallback.agents.find((a) => a.personaId === personaId);
    if (found) {
      applyResult(found, 'local');
    }
    setTestingPersonaId(null);
  };

  return (
    <section
      aria-label="Council Persona Tuning Studio"
      data-testid="ai-agents-view"
      data-latency-threshold-ms={hudLatency.latencyThresholdMs}
      data-flashing-count={hudLatency.flashingCount}
      data-flashing-personas={hudLatency.flashingPersonaIds.join(',')}
      data-anomaly-alert-enabled={String(Boolean(config.latencyAnomalyAlertEnabled))}
      data-anomaly-auto-pause={String(config.latencyAnomalyAutoPause ?? true)}
      data-anomaly-flagged-count={hudLatency.anomalySummary.anomalousCount}
      data-anomaly-flagged-personas={hudLatency.anomalySummary.flaggedPersonaIds.join(',')}
      data-anomaly-autopaused-count={hudLatency.anomalySummary.autoPausedCount}
      data-anomaly-autopaused-personas={hudLatency.anomalySummary.autoPausedPersonaIds.join(',')}
      className="h-full w-full overflow-y-auto p-4 md:p-5 space-y-4"
    >
      <DataSourceVerificationBanner compact />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <Bot className="w-5 h-5 text-[#A855F7]" />
          <div>
            <h1 className="text-xl font-bold text-white tracking-tight">
              AI Agents · 6-Agent Council Studio
            </h1>
            <p className="text-xs text-[#A78BFA]">
              Tune vote weight multipliers (0.0x – 3.0x), conviction thresholds, and routing for all 6 Council agents (THE QUANT, PANIC, RISK, DOUBT, FOMO, GREED).
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div
            data-testid="ai-agents-engine-status-badge"
            className="px-2.5 py-1 rounded-lg bg-[#120926] border border-[#A855F7]/40 font-mono-num text-[11px] text-[#E9D5FF] flex flex-col leading-tight"
          >
            <span>
              Engine: <strong className={telemetry.aiKeysConfigured ? 'text-[#00F59B]' : 'text-[#FCD34D]'}>{telemetry.aiEngineLabel}</strong>
            </span>
            <span className="text-[10px] leading-tight text-[#A78BFA]/80 tabular-nums">
              6 Agents · Quorum {telemetry.councilSummary.yesCount} YES · {telemetry.councilSummary.noCount} NO · fleet avg {hudLatency.fleetAvgMs}ms
            </span>
          </div>
          <button
            type="button"
            data-testid="ai-agents-spike-sim-toggle"
            aria-pressed={simulateDegradedSpikes || hudLatency.flashingCount > 0}
            onClick={() => {
              const nextSim = !simulateDegradedSpikes;
              setSimulateDegradedSpikes(nextSim);
              setPersonaSpikeBoosts({});
              if (config.latencyAnomalyAlertEnabled) {
                const synced = syncCouncilLatencyAnomalyAutoPause(
                  config,
                  simState.signalsScanned % 60,
                  {
                    simulateDegradedSpikes: nextSim,
                    personaSpikeBoostsMs: {},
                  }
                );
                if (synced.didMutate) {
                  onUpdateConfig(() => synced.nextConfig);
                }
              }
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-mono-num font-bold border cursor-pointer transition-colors inline-flex items-center gap-1.5 ${
              hudLatency.flashingCount > 0
                ? 'bg-[#FF3B5C]/20 border-[#FF3B5C] text-[#FF3B5C] shadow-[0_0_12px_rgba(255,59,92,0.35)]'
                : 'bg-[#120926] border-[#A855F7]/50 text-[#E9D5FF] hover:border-[#A855F7]'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                hudLatency.flashingCount > 0 ? 'bg-[#FF3B5C] animate-ping' : 'bg-[#00F59B]'
              }`}
            />
            <span>
              {hudLatency.flashingCount > 0
                ? `⚡ >${hudLatency.latencyThresholdMs}ms Flash (${hudLatency.flashingCount})`
                : `⚡ >${hudLatency.latencyThresholdMs}ms Nominal`}
            </span>
          </button>
          <button
            type="button"
            data-testid="ai-agents-anomaly-alert-toggle"
            aria-pressed={Boolean(config.latencyAnomalyAlertEnabled)}
            onClick={handleToggleAnomalyAlert}
            title="Toggle 'Latency Anomaly Alert': identifies erratic, non-linear latency spikes via rolling statistical standard deviation (σ) analysis and automatically pauses or flags anomalous personas"
            className={`px-3 py-1.5 rounded-lg text-xs font-mono-num font-bold border cursor-pointer transition-colors inline-flex items-center gap-1.5 whitespace-nowrap ${
              config.latencyAnomalyAlertEnabled
                ? hudLatency.anomalySummary.anomalousCount > 0
                  ? 'bg-[#FF3B5C]/25 border-[#FF3B5C] text-[#FFE4E8] shadow-[0_0_12px_rgba(255,59,92,0.4)]'
                  : 'bg-[#00F59B]/20 border-[#00F59B] text-[#00F59B] shadow-[0_0_12px_rgba(0,245,155,0.28)]'
                : 'bg-[#120926] border-[#A855F7]/50 text-[#E9D5FF] hover:border-[#00F59B]'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                config.latencyAnomalyAlertEnabled
                  ? hudLatency.anomalySummary.anomalousCount > 0
                    ? 'bg-[#FF3B5C] animate-ping'
                    : 'bg-[#00F59B]'
                  : 'bg-[#A855F7]'
              }`}
            />
            <span>
              {config.latencyAnomalyAlertEnabled
                ? hudLatency.anomalySummary.autoPausedCount > 0
                  ? `Latency Anomaly Alert: ON (${hudLatency.anomalySummary.autoPausedCount} Paused)`
                  : `Latency Anomaly Alert: ON (${hudLatency.anomalySummary.anomalousCount} Flagged)`
                : `Latency Anomaly Alert (${hudLatency.anomalySummary.anomalousCount} σ)`}
            </span>
          </button>
          <button
            type="button"
            data-testid="ai-agents-compact-mode-toggle"
            data-density-mode={compactModel.densityMode}
            data-compact-mode={String(compactModel.isCompactMode)}
            aria-pressed={compactModel.isCompactMode}
            onClick={() => {
              const nextMode = toggleCouncilHudDensityMode(compactHudMode);
              setCompactHudMode(nextMode);
              const nextModel = buildCouncilHudCompactModeModel({
                config,
                densityMode: nextMode,
                latencySnapshot: hudLatency,
                selectedIds: selectedAgentIds,
              });
              setLastShortcutFeedback(nextModel.feedbackMessage);
            }}
            title="Toggle Compact View Mode: hides sparkline details and only shows status dots and latency values"
            className={`px-3 py-1.5 rounded-lg text-xs font-mono-num font-bold border cursor-pointer transition-colors ${
              compactModel.isCompactMode
                ? 'bg-[#22D3EE]/25 border-[#22D3EE] text-[#22D3EE] shadow-[0_0_12px_rgba(34,211,238,0.28)]'
                : 'bg-[#120926] border-[#A855F7]/50 text-[#E9D5FF] hover:border-[#22D3EE]'
            }`}
          >
            {compactModel.toggleButtonLabel}
          </button>
          <button
            type="button"
            data-testid="ai-agents-compare-toggle"
            aria-pressed={compareFleetLatency}
            onClick={() => setCompareFleetLatency((prev) => !prev)}
            className={`px-3 py-1.5 rounded-lg text-xs font-mono-num font-bold border cursor-pointer transition-colors ${
              compareFleetLatency
                ? 'bg-[#00F59B]/20 border-[#00F59B] text-[#00F59B] shadow-[0_0_12px_rgba(0,245,155,0.28)]'
                : 'bg-[#120926] border-[#A855F7]/50 text-[#E9D5FF] hover:border-[#A855F7]'
            }`}
          >
            Compare
          </button>
          <button
            type="button"
            data-testid="ai-agents-export-json-btn"
            data-exported-filename={exportedAgentLatencyFile || ''}
            onClick={() => {
              const res = triggerCouncilLatencyJsonDownload(
                config,
                simState.signalsScanned % 60
              );
              setExportedAgentLatencyFile(res.filename);
            }}
            title="Export current persona latency session metrics to a JSON log file"
            className={`px-3 py-1.5 rounded-lg text-xs font-mono-num font-bold border cursor-pointer transition-colors ${
              exportedAgentLatencyFile
                ? 'bg-[#00F59B]/20 border-[#00F59B] text-[#00F59B]'
                : 'bg-[#120926] border-[#06B6D4]/55 text-[#22D3EE] hover:border-[#06B6D4] hover:bg-[#06B6D4]/15'
            }`}
          >
            {exportedAgentLatencyFile ? 'Exported JSON [OK]' : 'Export JSON'}
          </button>
          <button
            type="button"
            onClick={() => onNavigateToHub('council')}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#A855F7]/25 border border-[#A855F7] text-white cursor-pointer"
          >
            ⚖️ Open 3D Council Chamber
          </button>
        </div>
      </div>

      {config.latencyAnomalyAlertEnabled && (
        <div
          data-testid="ai-agents-anomaly-alert-banner"
          data-anomalous-count={hudLatency.anomalySummary.anomalousCount}
          data-autopaused-count={hudLatency.anomalySummary.autoPausedCount}
          className={`krypt-card px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 border font-mono-num text-xs ${
            hudLatency.anomalySummary.anomalousCount > 0
              ? 'bg-[#2A0919]/90 border-[#FF3B5C]/70 text-[#FFE4E8]'
              : 'bg-[#081C18]/90 border-[#00F59B]/50 text-[#D1FAE5]'
          }`}
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-bold uppercase tracking-wide text-[#FF3B5C]">
              {hudLatency.anomalySummary.anomalousCount > 0
                ? '⚠ Rolling σ Anomaly Guard Active:'
                : '✓ Rolling σ Anomaly Guard Nominal:'}
            </span>
            <span className="font-semibold">
              {hudLatency.anomalySummary.autoPausedCount > 0
                ? `Auto-paused & flagged ${hudLatency.anomalySummary.autoPausedCount} erratic non-linear spike personas (${hudLatency.anomalySummary.autoPausedPersonaIds.join(', ')})`
                : hudLatency.anomalySummary.anomalousCount > 0
                  ? `Flagged ${hudLatency.anomalySummary.anomalousCount} anomalous personas (${hudLatency.anomalySummary.flaggedPersonaIds.join(', ')})`
                  : 'All 7 Council personas within nominal rolling σ bounds'}
            </span>
            <span className="text-[11px] text-[#C4B5FD]">
              (Fleet σ avg ±{hudLatency.anomalySummary.fleetRollingStdDevAvgMs}ms · max Z +{hudLatency.anomalySummary.maxZScoreSigma}σ)
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              data-testid="ai-agents-anomaly-mode-toggle"
              aria-pressed={config.latencyAnomalyAutoPause ?? true}
              onClick={handleToggleAnomalyAutoPauseMode}
              className={`px-2.5 py-1 rounded border font-bold text-[11px] cursor-pointer whitespace-nowrap ${
                (config.latencyAnomalyAutoPause ?? true)
                  ? 'bg-[#FF3B5C]/25 border-[#FF3B5C] text-[#FFE4E8]'
                  : 'bg-[#F59E0B]/25 border-[#F59E0B] text-[#FEF3C7]'
              }`}
            >
              Mode: {(config.latencyAnomalyAutoPause ?? true) ? 'Auto-Pause & Flag' : 'Flag Only'}
            </button>
          </div>
        </div>
      )}

      {/* Multi-Select Batch Action Menu with Global Keyboard Shortcuts */}
      <div
        data-testid="ai-agents-batch-action-menu"
        data-selected-count={selectionSummary.selectedCount}
        data-enabled-count={selectionSummary.enabledCount}
        data-muted-count={selectionSummary.mutedCount}
        data-selected-avg-latency-ms={selectedTelemetrySummary.avgLatencyMs}
        data-selected-aggregate-cost-per-1k-usd={
          selectedTelemetrySummary.aggregateCostPer1kTokensUsd
        }
        data-last-shortcut-key={lastShortcutKey || ''}
        className="krypt-card px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 border border-[#A855F7]/40 bg-[#120926]/90 font-mono-num text-xs"
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            data-testid="ai-agents-select-all-btn"
            aria-pressed={allAgentsSelected}
            onClick={() => {
              const executed = executeCouncilHudKeyboardShortcut({
                command: 'select-all-visible',
                config,
                selectedIds: selectedAgentIds,
                visiblePersonaIds: allPersonaIds,
              });
              setSelectedAgentIds(executed.nextSelectedIds);
              setLastShortcutKey('S');
              setLastShortcutFeedback(executed.feedbackMessage);
            }}
            className={`px-2.5 py-1 rounded border font-semibold cursor-pointer transition-colors inline-flex items-center gap-1.5 ${
              selectionSummary.selectedCount > 0
                ? 'bg-[#00F59B]/20 border-[#00F59B] text-[#00F59B]'
                : 'bg-[#080512] border-[#A855F7]/50 text-[#E9D5FF] hover:border-[#00F59B]'
            }`}
          >
            <span>{allAgentsSelected ? 'Deselect All' : 'Select All Personas'}</span>
            <kbd className="px-1 py-0.2 rounded bg-[#080512] border border-[#00F59B]/40 text-[#00F59B] text-[10px] font-bold">
              S
            </kbd>
          </button>
          <span className="text-[#E9D5FF] font-semibold">
            {selectionSummary.selectedCount > 0
              ? `${selectionSummary.selectedCount} Selected (${selectionSummary.enabledCount} Enabled · ${selectionSummary.mutedCount} Muted)`
              : 'Shortcuts:'}
          </span>
          <div
            data-testid="ai-agents-selected-telemetry-summary"
            data-has-selection={String(selectedTelemetrySummary.hasSelection)}
            data-selected-count={selectedTelemetrySummary.selectedCount}
            data-avg-latency-ms={selectedTelemetrySummary.avgLatencyMs}
            data-aggregate-cost-per-1k-usd={
              selectedTelemetrySummary.aggregateCostPer1kTokensUsd
            }
            tabIndex={0}
            aria-label={selectedTelemetrySummary.tooltipTitle}
            title={selectedTelemetrySummary.tooltipLines.join('\n')}
            className={`group relative inline-flex items-center gap-2 px-2.5 py-1 rounded border text-[11px] font-mono tabular-nums transition-all focus:outline-none ${
              selectedTelemetrySummary.hasSelection
                ? 'bg-[#080512] border-[#22D3EE]/70 text-[#ECFEFF] cursor-help'
                : 'bg-[#080512]/60 border-[#8B5CF6]/35 text-[#A78BFA]/75'
            }`}
          >
            <span
              data-testid="ai-agents-selected-avg-latency"
              data-avg-latency-ms={selectedTelemetrySummary.avgLatencyMs}
              className="font-bold"
            >
              Sel Avg Lat:{' '}
              <span className="text-[#00F59B]">
                {selectedTelemetrySummary.hasSelection
                  ? `${selectedTelemetrySummary.avgLatencyMs.toFixed(1)}ms`
                  : '—'}
              </span>
            </span>
            <span className="text-[#8B5CF6]/50">|</span>
            <span
              data-testid="ai-agents-selected-aggregate-cost"
              data-aggregate-cost-per-1k-usd={
                selectedTelemetrySummary.aggregateCostPer1kTokensUsd
              }
              className="font-bold"
            >
              Σ Cost/1k:{' '}
              <span className="text-[#22D3EE]">
                {selectedTelemetrySummary.hasSelection
                  ? selectedTelemetrySummary.formattedCompactAggregateCostPer1k
                  : '$0.0000/1k'}
              </span>
            </span>
          </div>
          <div
            data-testid="ai-agents-shortcut-legend"
            className="inline-flex flex-wrap items-center gap-1.5 text-[10px]"
          >
            {COUNCIL_HUD_KEYBOARD_SHORTCUTS.map((sc) => (
              <span
                key={sc.keyBadge}
                title={sc.description}
                className={`px-1.5 py-0.5 rounded border ${
                  lastShortcutKey === sc.keyBadge
                    ? 'bg-[#00F59B]/20 border-[#00F59B] text-[#00F59B] font-bold'
                    : 'bg-[#080512] border-[#8B5CF6]/35 text-[#C4B5FD]'
                }`}
              >
                <kbd className="font-bold text-white">[{sc.keyBadge}]</kbd> {sc.shortLabel}
              </span>
            ))}
          </div>
          {lastShortcutFeedback && (
            <span
              data-testid="ai-agents-batch-feedback"
              className="px-2 py-0.5 rounded bg-[#00F59B]/15 border border-[#00F59B]/40 text-[#00F59B] text-[10px] font-semibold"
            >
              {lastShortcutFeedback}
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="ai-agents-batch-toggle-enabled"
            disabled={selectionSummary.selectedCount === 0}
            onClick={() => handleBatchAction('toggle-enabled')}
            className={`px-2.5 py-1 rounded border font-semibold transition-colors inline-flex items-center gap-1.5 ${
              selectionSummary.selectedCount > 0
                ? 'bg-[#00F59B]/20 border-[#00F59B] text-[#00F59B] hover:bg-[#00F59B]/30 cursor-pointer'
                : 'bg-[#080512]/50 border-[#8B5CF6]/20 text-[#A78BFA]/40 cursor-not-allowed'
            }`}
          >
            <span>Toggle Enabled/Muted</span>
            <kbd className="px-1 py-0.1 rounded bg-[#080512]/80 border border-current text-[10px] font-bold">
              T
            </kbd>
          </button>
          <button
            type="button"
            data-testid="ai-agents-batch-enable"
            disabled={selectionSummary.selectedCount === 0}
            onClick={() => handleBatchAction('enable-selected')}
            className={`px-2.5 py-1 rounded border font-semibold transition-colors inline-flex items-center gap-1.5 ${
              selectionSummary.selectedCount > 0
                ? 'bg-[#06B6D4]/20 border-[#06B6D4] text-[#22D3EE] hover:bg-[#06B6D4]/30 cursor-pointer'
                : 'bg-[#080512]/50 border-[#8B5CF6]/20 text-[#A78BFA]/40 cursor-not-allowed'
            }`}
          >
            <span>Enable Selected</span>
            <kbd className="px-1 py-0.1 rounded bg-[#080512]/80 border border-current text-[10px] font-bold">
              E
            </kbd>
          </button>
          <button
            type="button"
            data-testid="ai-agents-batch-mute"
            disabled={selectionSummary.selectedCount === 0}
            onClick={() => handleBatchAction('mute-selected')}
            className={`px-2.5 py-1 rounded border font-semibold transition-colors inline-flex items-center gap-1.5 ${
              selectionSummary.selectedCount > 0
                ? 'bg-[#FF3B5C]/20 border-[#FF3B5C] text-[#FF3B5C] hover:bg-[#FF3B5C]/30 cursor-pointer'
                : 'bg-[#080512]/50 border-[#8B5CF6]/20 text-[#A78BFA]/40 cursor-not-allowed'
            }`}
          >
            <span>Mute Selected</span>
            <kbd className="px-1 py-0.1 rounded bg-[#080512]/80 border border-current text-[10px] font-bold">
              M
            </kbd>
          </button>
          <button
            type="button"
            data-testid="ai-agents-batch-reset"
            disabled={selectionSummary.selectedCount === 0}
            onClick={() => handleBatchAction('reset-selected')}
            className={`px-2.5 py-1 rounded border font-semibold transition-colors inline-flex items-center gap-1.5 ${
              selectionSummary.selectedCount > 0
                ? 'bg-[#F59E0B]/20 border-[#F59E0B] text-[#FDE68A] hover:bg-[#F59E0B]/30 cursor-pointer'
                : 'bg-[#080512]/50 border-[#8B5CF6]/20 text-[#A78BFA]/40 cursor-not-allowed'
            }`}
          >
            <span>Reset Selected</span>
            <kbd className="px-1 py-0.1 rounded bg-[#080512]/80 border border-current text-[10px] font-bold">
              R
            </kbd>
          </button>
          <button
            type="button"
            data-testid="ai-agents-batch-undo"
            disabled={!batchUndoSnapshot}
            onClick={handleUndoLastBatchAction}
            title={
              batchUndoSnapshot
                ? `Undo last batch action: ${batchUndoSnapshot.operationLabel} (${batchUndoSnapshot.affectedPersonaIds.length} personas)`
                : 'No previous batch action to undo'
            }
            className={`px-2.5 py-1 rounded border font-semibold transition-colors inline-flex items-center gap-1.5 ${
              batchUndoSnapshot
                ? 'bg-[#10B981]/20 border-[#10B981] text-[#10B981] hover:bg-[#10B981]/30 cursor-pointer'
                : 'bg-[#080512]/50 border-[#8B5CF6]/20 text-[#A78BFA]/40 cursor-not-allowed'
            }`}
          >
            <span>Undo Last Batch Action</span>
          </button>
          <button
            type="button"
            data-testid="ai-agents-batch-export-selected-latency-json"
            data-exported-filename={exportedSelectedAgentsJsonMeta?.filename || ''}
            data-exported-personas={exportedSelectedAgentsJsonMeta?.personaCount || 0}
            data-exported-samples={exportedSelectedAgentsJsonMeta?.totalSampleCount || 0}
            disabled={selectionSummary.selectedCount === 0}
            onClick={() => {
              if (selectionSummary.selectedCount === 0) return;
              const res = triggerCouncilSelectedPersonasLatencyJsonDownload({
                config,
                selectedIds: selectedAgentIds,
                allowVisibleFallback: false,
                tickStep: simState.signalsScanned % 60,
                simulateDegradedSpikes,
                personaSpikeBoostsMs: personaSpikeBoosts,
              });
              setExportedSelectedAgentsJsonMeta({
                filename: res.filename,
                personaCount: res.personaCount,
                totalSampleCount: res.totalSampleCount,
              });
              setLastShortcutFeedback(res.feedbackMessage);
            }}
            title="Bulk export selected persona 1h latency logs & raw session snapshots to a downloadable JSON file for offline debugging"
            className={`px-2.5 py-1 rounded border font-semibold transition-colors inline-flex items-center gap-1.5 ${
              selectionSummary.selectedCount > 0
                ? 'bg-[#00F59B]/20 border-[#00F59B] text-[#00F59B] hover:bg-[#00F59B]/30 cursor-pointer'
                : 'bg-[#080512]/50 border-[#8B5CF6]/20 text-[#A78BFA]/40 cursor-not-allowed'
            }`}
          >
            <span>
              ⬇ Export Selected JSON
              {selectionSummary.selectedCount > 0
                ? ` (${selectionSummary.selectedCount}p)`
                : ''}
            </span>
          </button>
        </div>
      </div>

      {/* Inline Live Pinned Persona Pair Jitter & Volatility Shift Strip */}
      {pinnedCompareModel.pinnedCount > 0 && (
        <div
          ref={pinnedStripContainerRef}
          data-testid="ai-agents-pinned-live-compare-strip"
          data-pinned-count={pinnedCompareModel.pinnedCount}
          data-is-pair-pinned={String(pinnedCompareModel.isPairPinned)}
          data-pinned-personas={pinnedCompareModel.pinnedIds.join(',')}
          className="krypt-card px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 border border-[#22D3EE]/55 bg-[#080512]/95 font-mono-num text-xs"
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2 py-0.5 rounded bg-[#22D3EE]/20 border border-[#22D3EE]/60 text-[#22D3EE] font-bold uppercase text-[10px]">
              📌 Quick-Pin Live Jitter & σ Shift
            </span>
            {pinnedCompareModel.personaA && (
              <span className="px-2 py-0.5 rounded bg-[#120926] border border-[#22D3EE]/50 text-[#ECFEFF] font-bold">
                PIN A: {pinnedCompareModel.personaA.personaId} (
                {pinnedCompareModel.personaA.currentLatencyMs}ms · Jitter{' '}
                {pinnedCompareModel.personaA.jitterP99MinusP50Ms}ms · σ ±
                {pinnedCompareModel.personaA.rollingStdDevMs}ms)
              </span>
            )}
            {pinnedCompareModel.personaB ? (
              <>
                <span className="text-[#A78BFA] font-bold">vs</span>
                <span className="px-2 py-0.5 rounded bg-[#120926] border border-[#F59E0B]/50 text-[#FEF3C7] font-bold">
                  PIN B: {pinnedCompareModel.personaB.personaId} (
                  {pinnedCompareModel.personaB.currentLatencyMs}ms · Jitter{' '}
                  {pinnedCompareModel.personaB.jitterP99MinusP50Ms}ms · σ ±
                  {pinnedCompareModel.personaB.rollingStdDevMs}ms)
                </span>
                <span className="px-2 py-0.5 rounded bg-[#120926] border border-[#8B5CF6]/40 text-[#E9D5FF]">
                  {pinnedCompareModel.formattedJitterComparison}
                </span>
                <span
                  style={{
                    color: pinnedCompareModel.volatilityDivergenceColorHex,
                  }}
                  className="font-bold"
                >
                  {pinnedCompareModel.volatilityDivergenceLabel}
                </span>
              </>
            ) : (
              <span className="text-[#C4B5FD] italic">
                Click 📌 Pin on a second persona card to compare live latency jitter & volatility shifts
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            {pinnedCompareModel.isPairPinned && (
              <button
                type="button"
                data-testid="ai-agents-pinned-jitter-heatmap-btn"
                data-heatmap-open={String(showPinnedJitterHeatmap)}
                aria-pressed={showPinnedJitterHeatmap}
                onClick={() => setShowPinnedJitterHeatmap((prev) => !prev)}
                className={`px-2 py-1 rounded border font-bold text-[10px] cursor-pointer transition-colors ${
                  showPinnedJitterHeatmap
                    ? 'border-[#00F59B] bg-[#00F59B]/20 text-[#00F59B]'
                    : 'border-[#A855F7]/60 bg-[#120926] text-[#E9D5FF] hover:border-[#00F59B]'
                }`}
              >
                🔥 Jitter Heatmap
              </button>
            )}
            {pinnedCompareModel.isPairPinned && (
              <button
                type="button"
                data-testid="ai-agents-pinned-swap-btn"
                onClick={() =>
                  setPinnedCompareIds((prev) =>
                    swapCouncilPinnedComparePersonas(prev)
                  )
                }
                className="px-2 py-1 rounded border border-[#22D3EE]/50 bg-[#120926] text-[#22D3EE] font-bold text-[10px] cursor-pointer"
              >
                ⇄ Swap
              </button>
            )}
            <button
              type="button"
              data-testid="ai-agents-pinned-clear-btn"
              onClick={() => {
                setPinnedCompareIds(clearCouncilPinnedComparePersonas());
                setShowPinnedJitterHeatmap(false);
              }}
              className="px-2 py-1 rounded border border-[#FF3B5C]/50 bg-[#120926] text-[#FF3B5C] font-bold text-[10px] cursor-pointer"
            >
              × Clear Pins
            </button>
          </div>
          {pinnedCompareModel.isPairPinned &&
            showPinnedJitterHeatmap &&
            pinnedCompareModel.jitterHeatmap15m.isPairReady && (() => {
              const hm = pinnedCompareModel.jitterHeatmap15m;
              return (
                <div
                  data-testid="ai-agents-pinned-jitter-heatmap-overlay"
                  data-window-minutes={hm.windowMinutes}
                  data-bucket-count={hm.bucketCount}
                  data-viewbox={hm.viewBox}
                  data-svg-width={hm.svgWidth}
                  data-svg-height={hm.svgHeight}
                  data-responsive-breakpoint={hm.responsiveBreakpoint}
                  data-resize-sequence={hm.resizeSequence}
                  data-resize-trigger={hm.resizeTriggerReason}
                  className="w-full mt-2 pt-2 border-t border-[#22D3EE]/30 flex flex-col gap-1.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[10px]">
                    <span className="text-[#E9D5FF] font-bold">
                      {hm.summaryLabel}
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="text-[#22D3EE]">
                        Peak |Δ| {hm.maxAbsDifferentialMs}ms at {hm.peakMinuteLabel}
                      </span>
                      <button
                        type="button"
                        data-testid="ai-agents-pinned-jitter-heatmap-download-csv-btn"
                        onClick={() => {
                          const res =
                            triggerCouncilPinnedJitterHeatmapCsvDownload({
                              comparisonModel: pinnedCompareModel,
                            });
                          setLastShortcutFeedback(res.feedbackMessage);
                        }}
                        className="px-2 py-0.5 rounded border border-[#00F59B]/60 bg-[#00F59B]/15 hover:bg-[#00F59B]/30 text-[#00F59B] font-bold text-[10px] cursor-pointer"
                      >
                        ⬇ Download Heatmap CSV
                      </button>
                    </div>
                  </div>
                  <svg
                    data-testid="ai-agents-pinned-jitter-heatmap-svg"
                    viewBox={hm.viewBox}
                    preserveAspectRatio="xMidYMid meet"
                    data-viewbox={hm.viewBox}
                    data-svg-width={hm.svgWidth}
                    data-svg-height={hm.svgHeight}
                    data-responsive-breakpoint={hm.responsiveBreakpoint}
                    data-resize-sequence={hm.resizeSequence}
                    data-resize-trigger={hm.resizeTriggerReason}
                    className="w-full h-24 rounded bg-[#070412] border border-[#8B5CF6]/35 overflow-visible"
                  >
                    {hm.buckets.map((b) => (
                      <g key={b.bucketIndex}>
                        <title>{b.tooltipSummary}</title>
                        <rect
                          x={b.cellX}
                          y={b.rowAY}
                          width={b.cellWidth}
                          height={b.rowHeight}
                          rx="2"
                          fill={b.rowAColorHex}
                          fillOpacity={b.rowAAlpha}
                        />
                        <rect
                          x={b.cellX}
                          y={b.rowBY}
                          width={b.cellWidth}
                          height={b.rowHeight}
                          rx="2"
                          fill={b.rowBColorHex}
                          fillOpacity={b.rowBAlpha}
                        />
                        <rect
                          data-testid={`ai-agents-pinned-jitter-heatmap-cell-${b.bucketIndex}`}
                          x={b.cellX}
                          y={b.diffRowY}
                          width={b.cellWidth}
                          height={b.rowHeight}
                          rx="2"
                          fill={b.fillColorHex}
                          fillOpacity={b.fillAlpha}
                        />
                      </g>
                    ))}
                    <path
                      d={hm.differentialTrendLinePath}
                      fill="none"
                      stroke="#FFFFFF"
                      strokeOpacity="0.75"
                      strokeWidth="1.2"
                    />
                  </svg>
                </div>
              );
            })()}
        </div>
      )}

      {/* 7-Card Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
        {AGENT_PERSONAS.map((agent) => {
          const tuning = config.councilWeights[agent.id] || {
            weight: 1.0,
            threshold: 60,
            enabled: true,
            modelId: DEFAULT_PERSONA_MODEL_ROUTING[agent.id] || 'claude-opus-5.5',
          };
          const activeModelId: CouncilModelId =
            tuning.modelId || DEFAULT_PERSONA_MODEL_ROUTING[agent.id] || 'claude-opus-5.5';
          const activeEval = testedEval[agent.id];
          const personaLatency =
            hudLatency.byPersona[agent.id] || hudLatency.byModel[activeModelId];
          const flash = personaLatency.latencyFlash;
          const anomaly = personaLatency.anomalyAnalysis;
          const isAutoPausedByAnomaly = Boolean(
            (config.autoPausedByAnomalyPersonaIds || []).includes(agent.id) &&
              !tuning.enabled
          );

          const isHovered = hoveredAgentId === agent.id;
          const isSelected = selectedAgentIds.includes(agent.id);
          const p50BarPct = Math.min(100, Math.round((personaLatency.p50Ms / 100) * 100));
          const p90BarPct = Math.min(100, Math.round((personaLatency.p90Ms / 100) * 100));
          const p99BarPct = Math.min(100, Math.round((personaLatency.p99Ms / 100) * 100));
          const relStrokeColor =
            personaLatency.relativeToFleetDeltaMs <= -2
              ? '#00F59B'
              : personaLatency.relativeToFleetDeltaMs >= 2
                ? '#F59E0B'
                : '#C084FC';
          const cardFlashClass = flash.shouldFlash
            ? flash.severity === 'critical-flash'
              ? 'krypt-latency-flash-critical'
              : 'krypt-latency-flash-warning'
            : '';
          const agentSpikeEvents = manualSpikeEventsByPersona[agent.id] ?? [];
          const agentSpikeIndicator = summarizePersonaRecentSpikeIndicator({
            events: agentSpikeEvents,
            activeBoostMs: personaSpikeBoosts[agent.id] ?? 0,
          });
          const agentSparklineSpikeMarkers = projectSpikeMarkersToSparklineD3({
            events: agentSpikeEvents,
            windowMinutes: 5,
            currentTick: simState.signalsScanned % 60,
            svgWidth: 100,
            leftPad: 3,
            rightPad: 3,
          });

          const batchSelectMotion = resolvePersonaBatchSelectionMotion({
            isSelected,
            variant: 'studio-card',
            prefersReducedMotion,
          });

          return (
            <motion.div
              key={agent.id}
              initial={false}
              animate={batchSelectMotion.animate}
              transition={batchSelectMotion.transition}
              data-testid={`agent-card-${agent.id}`}
              data-selected={String(isSelected)}
              data-batch-select-motion="active"
              data-batch-select-state={batchSelectMotion.motionState}
              data-batch-select-scale={batchSelectMotion.targetScale}
              data-batch-select-spring={batchSelectMotion.springProfile}
              data-batch-select-damping-ratio={batchSelectMotion.dampingRatio}
              data-latency-ms={personaLatency.currentLatencyMs}
              data-latency-flash={String(flash.shouldFlash)}
              data-latency-flash-severity={flash.severity}
              data-latency-threshold-ms={flash.thresholdMs}
              data-latency-threshold-source={flash.thresholdSource}
              data-latency-custom-override={String(flash.isCustomOverride)}
              data-latency-exceeded-ms={flash.exceededByMs}
              data-anomaly-flagged={String(anomaly.isAnomalous)}
              data-anomaly-severity={anomaly.severity}
              data-anomaly-z-score={anomaly.zScoreSigma}
              data-anomaly-rolling-sigma={anomaly.rollingStdDevMs}
              data-anomaly-auto-paused={String(isAutoPausedByAnomaly)}
              className={`relative krypt-card p-4 flex flex-col justify-between space-y-3 transition-colors overflow-visible will-change-transform ${cardFlashClass} ${
                tuning.enabled ? 'opacity-100' : 'opacity-60'
              } ${
                isSelected
                  ? 'z-10 ring-1 ring-[#00F59B] border-[#00F59B]/80 shadow-[0_10px_28px_rgba(0,245,155,0.16)]'
                  : 'z-0'
              }`}
            >
              {flash.shouldFlash && (
                <div
                  data-testid={`ai-agent-latency-flash-overlay-${agent.id}`}
                  data-flash-severity={flash.severity}
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 rounded-[12px] krypt-latency-flash-overlay"
                  style={{
                    backgroundImage: flash.flashOverlayGradient,
                  }}
                />
              )}
              <div className="relative z-10 space-y-2.5">
                {flash.shouldFlash && (
                  <div
                    role="status"
                    aria-live="polite"
                    data-testid={`ai-agent-latency-flash-badge-${agent.id}`}
                    data-flash-severity={flash.severity}
                    data-exceeded-ms={flash.exceededByMs}
                    onClick={() => handleToggleAgentLatencySpike(agent.id)}
                    title={`${flash.flashDetailText} · Click to clear simulated spike`}
                    className={`px-2.5 py-1 rounded-md border flex items-center justify-between gap-2 font-mono-num text-[10px] font-bold cursor-pointer ${
                      flash.severity === 'critical-flash'
                        ? 'bg-[#FF3B5C]/25 border-[#FF3B5C] text-[#FFE4E8] shadow-[0_0_12px_rgba(255,59,92,0.45)]'
                        : 'bg-[#F59E0B]/25 border-[#F59E0B] text-[#FEF3C7] shadow-[0_0_12px_rgba(245,158,11,0.4)]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <span
                        className="w-2 h-2 rounded-full shrink-0 animate-ping"
                        style={{ backgroundColor: flash.flashColorHex }}
                      />
                      <span>
                        ⚡ LATENCY FLASH: {personaLatency.currentLatencyMs}ms (&gt;{flash.thresholdMs}ms)
                      </span>
                    </span>
                    <span className="shrink-0">+{flash.exceededByMs}ms</span>
                  </div>
                )}
                {(anomaly.isAnomalous || isAutoPausedByAnomaly) && (
                  <div
                    role="status"
                    aria-live="polite"
                    data-testid={`ai-agent-anomaly-badge-${agent.id}`}
                    data-anomaly-severity={anomaly.severity}
                    data-anomaly-z-score={anomaly.zScoreSigma}
                    data-anomaly-rolling-sigma={anomaly.rollingStdDevMs}
                    data-anomaly-auto-paused={String(isAutoPausedByAnomaly)}
                    title={anomaly.formulaSummary}
                    className={`px-2.5 py-1 rounded-md border flex items-center justify-between gap-2 font-mono-num text-[10px] font-bold tabular-nums ${
                      isAutoPausedByAnomaly || anomaly.severity === 'erratic-spike'
                        ? 'bg-[#FF3B5C]/25 border-[#FF3B5C] text-[#FFE4E8]'
                        : 'bg-[#F59E0B]/25 border-[#F59E0B] text-[#FEF3C7]'
                    }`}
                  >
                    <span>
                      {isAutoPausedByAnomaly
                        ? `⏸ AUTO-PAUSED BY σ GUARD (${anomaly.badgeLabel})`
                        : `⚠ ${anomaly.badgeLabel}: Δ² +${anomaly.nonLinearAccelerationMs}ms`}
                    </span>
                    <span className="shrink-0">
                      +{anomaly.zScoreSigma}σ (σ ±{anomaly.rollingStdDevMs}ms)
                    </span>
                  </div>
                )}
                {/* Header & Enabled/Muted Toggle */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <motion.button
                      type="button"
                      initial={false}
                      animate={batchSelectMotion.checkboxAnimate}
                      transition={batchSelectMotion.checkboxTransition}
                      whileTap={prefersReducedMotion ? undefined : { scale: 0.84 }}
                      data-testid={`ai-agent-select-${agent.id}`}
                      aria-pressed={isSelected}
                      onClick={() =>
                        setSelectedAgentIds((prev) =>
                          toggleCouncilPersonaSelection(prev, agent.id)
                        )
                      }
                      title={`Select ${agent.id} for batch action`}
                      className={`w-4 h-4 rounded border flex items-center justify-center text-[10px] font-bold shrink-0 cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-[#00F59B] border-[#00F59B] text-[#070410]'
                          : 'bg-[#080512] border-[#A855F7]/60 text-transparent hover:border-[#00F59B]'
                      }`}
                    >
                      ✓
                    </motion.button>
                    <span
                      className="w-3 h-3 rounded-full shrink-0"
                      style={{ backgroundColor: agent.color }}
                    />
                    <strong className="font-mono-num text-sm font-bold text-white truncate">
                      {agent.id}
                    </strong>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      data-testid={`ai-agent-pin-compare-btn-${agent.id}`}
                      data-pinned={String(
                        Boolean(pinnedCompareModel.slotByPersona[agent.id])
                      )}
                      data-pin-slot={
                        pinnedCompareModel.slotByPersona[agent.id] || ''
                      }
                      aria-pressed={Boolean(
                        pinnedCompareModel.slotByPersona[agent.id]
                      )}
                      onClick={() => {
                        const res = toggleCouncilPinnedComparePersona(
                          pinnedCompareIds,
                          agent.id
                        );
                        setPinnedCompareIds(res.nextPinnedIds);
                        setLastShortcutFeedback(res.statusMessage);
                      }}
                      title="Quick-pin persona to compare live latency jitter & volatility shifts without opening full Compare View"
                      className={`px-2 py-1 rounded-md font-mono-num text-[10px] font-bold border shrink-0 cursor-pointer transition-colors ${
                        pinnedCompareModel.slotByPersona[agent.id] === 'PIN A'
                          ? 'bg-[#22D3EE]/25 border-[#22D3EE] text-[#22D3EE]'
                          : pinnedCompareModel.slotByPersona[agent.id] ===
                              'PIN B'
                            ? 'bg-[#F59E0B]/25 border-[#F59E0B] text-[#FDE68A]'
                            : 'bg-[#080512] border-[#A855F7]/50 text-[#C4B5FD] hover:border-[#22D3EE]'
                      }`}
                    >
                      {pinnedCompareModel.slotByPersona[agent.id] || '📌 Pin'}
                    </button>
                    <button
                      type="button"
                      onClick={() => updateAgent(agent.id, { enabled: !tuning.enabled })}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-mono-num text-[10px] font-bold border shrink-0 cursor-pointer ${
                        tuning.enabled
                          ? 'bg-[#00F59B]/15 border-[#00F59B]/50 text-[#00F59B]'
                          : 'bg-[#FF3B5C]/15 border-[#FF3B5C]/50 text-[#FF3B5C]'
                      }`}
                    >
                      {tuning.enabled ? (
                        <>
                          <Volume2 className="w-3 h-3" />
                          <span>ENABLED</span>
                        </>
                      ) : (
                        <>
                          <VolumeX className="w-3 h-3" />
                          <span>MUTED</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Real-time Model Latency & Threshold Flash HUD Pill */}
                <div
                  tabIndex={0}
                  data-testid={`ai-agent-hud-pill-${agent.id}`}
                  data-density-mode={compactModel.densityMode}
                  data-compact-mode={String(compactModel.isCompactMode)}
                  data-sparkline-hidden={String(compactModel.isCompactMode)}
                  data-latency-flash={String(flash.shouldFlash)}
                  data-latency-flash-severity={flash.severity}
                  data-manual-spike-active={String(agentSpikeIndicator.isActiveSpike)}
                  data-manual-spike-count={agentSpikeIndicator.eventCount}
                  onClick={() => handleToggleAgentLatencySpike(agent.id)}
                  onMouseEnter={() => setHoveredAgentId(agent.id)}
                  onMouseLeave={() =>
                    setHoveredAgentId((prev) => (prev === agent.id ? null : prev))
                  }
                  onFocus={() => setHoveredAgentId(agent.id)}
                  onBlur={() =>
                    setHoveredAgentId((prev) => (prev === agent.id ? null : prev))
                  }
                  className={`relative group w-full px-2.5 py-1.5 rounded-lg border focus:outline-none font-mono-num flex items-center justify-between gap-2 leading-tight cursor-pointer transition-colors ${
                    flash.shouldFlash
                      ? flash.severity === 'critical-flash'
                        ? 'bg-[#FF3B5C]/20 border-[#FF3B5C]'
                        : 'bg-[#F59E0B]/20 border-[#F59E0B]'
                      : 'bg-[#A855F7]/20 border-[#A855F7]/45 hover:border-[#00F59B]/75 focus:border-[#00F59B]'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      data-testid={`ai-agent-status-dot-${agent.id}`}
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{
                        backgroundColor: personaLatency.statusColor,
                        boxShadow: personaLatency.statusGlow,
                      }}
                    />
                    <div className="flex flex-col min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span
                          data-testid={`ai-agent-header-model-${agent.id}`}
                          className="text-[10px] font-bold text-[#E9D5FF] truncate"
                        >
                          {formatHonestModelLabel(getCouncilModelShortName(activeModelId), false)}
                        </span>
                        <span
                          data-testid={`ai-agent-status-label-${agent.id}`}
                          className="text-[10px] leading-tight font-bold shrink-0"
                          style={{ color: personaLatency.statusColor }}
                        >
                          {personaLatency.status}
                        </span>
                      </div>
                      {!compactModel.isCompactMode && (
                        <div className="flex flex-wrap items-center gap-1 mt-0.5">
                          <span className="text-[10px] leading-tight text-[#C4B5FD] font-semibold whitespace-nowrap">
                            Current Latency:
                          </span>
                          <span
                            data-testid={`ai-agent-model-latency-${agent.id}`}
                            className={`text-[10px] leading-tight tabular-nums whitespace-nowrap ${
                              flash.shouldFlash
                                ? flash.severity === 'critical-flash'
                                  ? 'text-[#FF3B5C] font-bold'
                                  : 'text-[#FDE68A] font-bold'
                                : 'text-[#A78BFA]/90'
                            }`}
                          >
                            {personaLatency.currentLatencyMs}ms · p95 {personaLatency.p95Ms}ms
                          </span>
                          <span
                            data-testid={`ai-agent-latency-arrow-${agent.id}`}
                            data-trend-direction={personaLatency.trend5m.direction}
                            data-trend-status={personaLatency.trend5m.statusKind}
                            aria-label={`${agent.id} current latency ${personaLatency.trend5m.shortLabel} (${personaLatency.trend5m.formattedDelta5m})`}
                            title={`Current Latency (${personaLatency.currentLatencyMs}ms) vs last 5m avg (${personaLatency.trend5m.baseline5mAvgMs}ms): ${personaLatency.trend5m.shortLabel} (${personaLatency.trend5m.formattedDelta5m})`}
                            className="inline-flex items-center gap-0.5 px-1 py-0.2 rounded font-bold text-[10px] leading-tight tabular-nums shrink-0"
                            style={{
                              color: personaLatency.trend5m.colorHex,
                              backgroundColor: personaLatency.trend5m.badgeBg,
                            }}
                          >
                            <span>{personaLatency.trend5m.arrowSymbol}</span>
                            <span>
                              {personaLatency.trend5m.delta5mMs > 0
                                ? `+${personaLatency.trend5m.delta5mMs}`
                                : personaLatency.trend5m.delta5mMs}
                              ms (5m)
                            </span>
                          </span>
                          {agentSpikeIndicator.hasEvents && (
                            <span
                              data-testid={`ai-agent-spike-indicator-${agent.id}`}
                              data-spike-active={String(agentSpikeIndicator.isActiveSpike)}
                              data-spike-count={agentSpikeIndicator.eventCount}
                              title={agentSpikeIndicator.tooltipText}
                              className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded border font-bold text-[10px] leading-tight tabular-nums shrink-0"
                              style={{
                                color: agentSpikeIndicator.accentColorHex,
                                backgroundColor: agentSpikeIndicator.bgTintRgba,
                                borderColor: agentSpikeIndicator.borderTintRgba,
                              }}
                            >
                              {agentSpikeIndicator.badgeLabel}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                  {compactModel.isCompactMode ? (
                    <span
                      data-testid={`ai-agent-model-latency-${agent.id}`}
                      className={`px-2 py-0.5 rounded text-xs font-bold tabular-nums whitespace-nowrap shrink-0 ${
                        flash.shouldFlash
                          ? flash.severity === 'critical-flash'
                            ? 'bg-[#FF3B5C]/25 text-[#FF3B5C]'
                            : 'bg-[#F59E0B]/25 text-[#FDE68A]'
                          : 'bg-[#080512] text-[#00F59B]'
                      }`}
                    >
                      {personaLatency.currentLatencyMs}ms
                    </span>
                  ) : (
                    <div className="flex flex-col items-end gap-1 shrink-0">
                      <svg
                        data-testid={`ai-agent-sparkline-${agent.id}`}
                        viewBox="0 0 100 22"
                        preserveAspectRatio="none"
                        className="w-12 h-3.5 overflow-visible shrink-0"
                        aria-label={`${agent.id} latency trend sparkline`}
                      >
                        <path
                          d={personaLatency.sparklineLinePath}
                          fill="none"
                          stroke={flash.shouldFlash ? flash.flashColorHex : '#00F59B'}
                          strokeWidth="1.8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                        <circle
                          cx={personaLatency.sparklineLastPoint.x}
                          cy={personaLatency.sparklineLastPoint.y}
                          r="2.2"
                          fill={flash.shouldFlash ? flash.flashColorHex : '#00F59B'}
                        />
                        {agentSparklineSpikeMarkers.map((marker) => (
                          <g
                            key={marker.eventId}
                            data-testid={`ai-agent-sparkline-spike-marker-${agent.id}-${marker.eventIndex}`}
                            data-spike-action={marker.action}
                            data-spike-time-label={marker.timeLabel}
                          >
                            <title>{marker.tooltipText}</title>
                            <line
                              x1={marker.x}
                              y1="0"
                              x2={marker.x}
                              y2="22"
                              stroke={marker.colorHex}
                              strokeWidth="1.5"
                              strokeDasharray={marker.action === 'injected' ? '2.5 1.5' : '1.5 1.5'}
                              strokeOpacity="0.95"
                            />
                            <polygon
                              points={`${marker.x},0 ${marker.x - 2.6},3.2 ${marker.x},6.4 ${marker.x + 2.6},3.2`}
                              fill={marker.colorHex}
                              stroke="#080512"
                              strokeWidth="0.6"
                            />
                          </g>
                        ))}
                      </svg>
                      {compareFleetLatency && (
                        <div
                          data-testid={`ai-agent-relative-sparkline-box-${agent.id}`}
                          className="flex items-center gap-1 pt-0.5 border-t border-[#8B5CF6]/30"
                        >
                          <span
                            data-testid={`ai-agent-relative-delta-${agent.id}`}
                            className="text-[10px] leading-tight font-bold tabular-nums"
                            style={{ color: relStrokeColor }}
                          >
                            {personaLatency.relativeToFleetDeltaMs > 0
                              ? `+${personaLatency.relativeToFleetDeltaMs}`
                              : personaLatency.relativeToFleetDeltaMs}
                            ms
                          </span>
                          <svg
                            data-testid={`ai-agent-relative-sparkline-${agent.id}`}
                            viewBox="0 0 100 22"
                            preserveAspectRatio="none"
                            className="w-12 h-3 overflow-visible shrink-0"
                            aria-label={`${agent.id} latency trend relative to fleet average sparkline`}
                          >
                            <line
                              x1="0"
                              y1={personaLatency.relativeSparklineBaselineY}
                              x2="100"
                              y2={personaLatency.relativeSparklineBaselineY}
                              stroke="#C084FC"
                              strokeOpacity="0.55"
                              strokeDasharray="2 2"
                              strokeWidth="0.9"
                            />
                            <path
                              d={personaLatency.relativeSparklineLinePath}
                              fill="none"
                              stroke={relStrokeColor}
                              strokeWidth="1.6"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                            <circle
                              cx={personaLatency.relativeSparklineLastPoint.x}
                              cy={personaLatency.relativeSparklineLastPoint.y}
                              r="2"
                              fill={relStrokeColor}
                            />
                          </svg>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Hover-Triggered Raw p50 / p90 / p99 Model Latency Tooltip */}
                  <div
                    role="tooltip"
                    data-testid={`ai-agent-hud-tooltip-${agent.id}`}
                    className={`pointer-events-none absolute top-full left-0 mt-1.5 z-50 w-56 p-2.5 rounded-lg bg-[#080512]/98 border border-[#A855F7]/75 shadow-[0_12px_30px_rgba(0,0,0,0.92),0_0_16px_rgba(168,85,247,0.35)] backdrop-blur-md transition-all duration-150 font-mono-num text-left ${
                      isHovered
                        ? 'opacity-100 visible translate-y-0'
                        : 'opacity-0 invisible -translate-y-1 group-hover:opacity-100 group-hover:visible group-hover:translate-y-0 group-focus-within:opacity-100 group-focus-within:visible group-focus-within:translate-y-0'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5 pb-1 border-b border-[#8B5CF6]/25">
                      <span className="text-[10px] leading-tight font-bold text-white truncate">
                        {agent.id} ·{' '}
                        <span className="text-[#00F59B]">
                          {formatHonestModelLabel(personaLatency.modelBadge, false)}
                        </span>
                      </span>
                      <span
                        className="text-[10px] leading-tight font-bold px-1.5 py-0.5 rounded shrink-0"
                        style={{
                          color: personaLatency.statusColor,
                          backgroundColor: personaLatency.statusBadgeBg,
                        }}
                      >
                        {personaLatency.status}
                      </span>
                    </div>
                    <div className="mt-1.5 space-y-1">
                      <div className="text-[10px] leading-tight uppercase tracking-wide text-[#C084FC] font-bold">
                        Raw Model Latency Percentiles
                      </div>
                      <div className="flex items-center justify-between text-[10px] leading-tight tabular-nums">
                        <span className="text-[#E2E8F0]">p50 (Median)</span>
                        <strong
                          data-testid={`ai-agent-tooltip-p50-${agent.id}`}
                          className="text-[#00F59B] font-bold"
                        >
                          {personaLatency.p50Ms}ms
                        </strong>
                      </div>
                      <div className="w-full h-1 rounded-full bg-[#1E1136] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#00F59B]"
                          style={{ width: `${p50BarPct}%` }}
                        />
                      </div>

                      <div className="flex items-center justify-between text-[10px] leading-tight tabular-nums">
                        <span className="text-[#E2E8F0]">p90 (90th Pct)</span>
                        <strong
                          data-testid={`ai-agent-tooltip-p90-${agent.id}`}
                          className="text-[#22D3EE] font-bold"
                        >
                          {personaLatency.p90Ms}ms
                        </strong>
                      </div>
                      <div className="w-full h-1 rounded-full bg-[#1E1136] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#22D3EE]"
                          style={{ width: `${p90BarPct}%` }}
                        />
                      </div>

                      <div className="flex items-center justify-between text-[10px] leading-tight tabular-nums">
                        <span className="text-[#E2E8F0]">p99 (Tail Max)</span>
                        <strong
                          data-testid={`ai-agent-tooltip-p99-${agent.id}`}
                          className="text-[#F59E0B] font-bold"
                        >
                          {personaLatency.p99Ms}ms
                        </strong>
                      </div>
                      <div className="w-full h-1 rounded-full bg-[#1E1136] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#F59E0B]"
                          style={{ width: `${p99BarPct}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* 1-Hour Historical Latency D3 Trend Interactive Overlay Trigger */}
                <button
                  type="button"
                  data-testid={`ai-agent-1h-trend-btn-${agent.id}`}
                  aria-pressed={active1hOverlayAgentId === agent.id}
                  onClick={() =>
                    setActive1hOverlayAgentId((prev) =>
                      prev === agent.id ? null : agent.id
                    )
                  }
                  className={`w-full px-2.5 py-1 rounded-lg border font-mono-num text-[10px] font-bold flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                    active1hOverlayAgentId === agent.id
                      ? 'bg-[#00F59B]/20 border-[#00F59B] text-[#00F59B] shadow-[0_0_10px_rgba(0,245,155,0.28)]'
                      : 'bg-[#080512]/90 border-[#A855F7]/40 text-[#C4B5FD] hover:border-[#00F59B] hover:text-white'
                  }`}
                >
                  <span>📈 1-Hour Historical Latency Trend (D3)</span>
                  <span>
                    {active1hOverlayAgentId === agent.id ? 'HIDE OVERLAY' : 'DIAGNOSE 1H'}
                  </span>
                </button>

                {active1hOverlayAgentId === agent.id && (
                  <PersonaHistoricalLatencyD3Overlay
                    personaId={agent.id}
                    config={config}
                    tickStep={simState.signalsScanned % 60}
                    simulateDegradedSpikes={simulateDegradedSpikes}
                    personaSpikeBoostsMs={personaSpikeBoosts}
                    manualSpikeEvents={agentSpikeEvents}
                    onClose={() => setActive1hOverlayAgentId(null)}
                    onToggleSpike={handleToggleAgentLatencySpike}
                    onExportCsv={(res) =>
                      setLastShortcutFeedback(res.statusMessage)
                    }
                    testIdPrefix="ai-agent-1h-d3-overlay"
                    compact={true}
                  />
                )}

                <div className="text-[10px] font-mono-num text-[#22D3EE] flex items-center gap-1">
                  <Cpu className="w-3 h-3 text-[#A855F7]" />
                  <span>{agent.dimensionTag}</span>
                </div>

                <p className="text-xs text-[#A78BFA]">{agent.tagline}</p>

                {/* Per-Persona Frontier Model Selector */}
                <div>
                  <label className="flex justify-between text-[10px] font-mono-num uppercase text-[#6D5B97] mb-1">
                    <span>Assigned Frontier Model</span>
                    <span className="text-[#00F59B]">
                      {formatHonestModelLabel(getCouncilModelShortName(activeModelId), false)}
                    </span>
                  </label>
                  <select
                    aria-label={`${agent.id} Assigned Frontier Model`}
                    value={activeModelId}
                    onChange={(e) =>
                      updateAgent(agent.id, { modelId: e.target.value as CouncilModelId })
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg bg-[#080512] border border-[#A855F7]/40 font-mono-num text-xs text-white cursor-pointer"
                  >
                    {COUNCIL_MODEL_OPTIONS.filter((o) => o.id !== 'ensemble-frontier').map(
                      (opt) => (
                        <option key={opt.id} value={opt.id}>
                          {formatHonestModelLabel(opt.shortName, false)}
                        </option>
                      )
                    )}
                  </select>
                </div>

                {/* Historical Call Accuracy Bar */}
                <div>
                  <div className="flex justify-between text-[10px] font-mono-num text-[#6D5B97]">
                    <span>HISTORICAL CALL ACCURACY</span>
                    <strong className="text-white">{agent.accuracy}%</strong>
                  </div>
                  <div className="h-1.5 rounded-full bg-[#8B5CF6]/20 mt-1 overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${agent.accuracy}%`,
                        backgroundColor: agent.color,
                      }}
                    />
                  </div>
                </div>

                {/* YES / NO Vote Bias Bar */}
                <div>
                  <div className="flex justify-between text-[10px] font-mono-num">
                    <span className="text-[#00F59B]">YES BIAS {agent.yesBiasPct}%</span>
                    <span className="text-[#FF3B5C]">NO {100 - agent.yesBiasPct}%</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-[#FF3B5C]/40 mt-1 overflow-hidden flex">
                    <div
                      className="h-full bg-[#00F59B]"
                      style={{ width: `${agent.yesBiasPct}%` }}
                    />
                  </div>
                </div>

                {/* Vote Weight Multiplier Slider (0.0x - 3.0x) */}
                <div>
                  <label className="flex justify-between text-[11px] text-[#E2E8F0]">
                    <span>Vote Weight Multiplier</span>
                    <strong className="font-mono-num text-[#C084FC]">
                      {roundDisplayFloat(tuning.weight, 2)}x
                    </strong>
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={3}
                    step={0.1}
                    aria-label={`${agent.id} Vote Weight Multiplier`}
                    value={Number(roundDisplayFloat(tuning.weight, 2))}
                    onChange={(e) =>
                      updateAgent(agent.id, {
                        weight: Number(Number(e.target.value).toFixed(2)),
                      })
                    }
                    className="w-full mt-1 accent-[#A855F7] cursor-pointer"
                  />
                </div>

                {/* Conviction Threshold Slider */}
                <div>
                  <label className="flex justify-between text-[11px] text-[#E2E8F0]">
                    <span>Conviction Threshold</span>
                    <strong className="font-mono-num text-[#22D3EE]">
                      {Math.round(tuning.threshold)}%
                    </strong>
                  </label>
                  <input
                    type="range"
                    min={25}
                    max={95}
                    step={1}
                    aria-label={`${agent.id} Conviction Threshold`}
                    value={Math.round(tuning.threshold)}
                    onChange={(e) =>
                      updateAgent(agent.id, { threshold: Number(e.target.value) })
                    }
                    className="w-full mt-1 accent-[#22D3EE] cursor-pointer"
                  />
                </div>
              </div>

              {/* Test Agent Speech Bubble via /api/council/evaluate */}
              <div className="pt-2 border-t border-[#8B5CF6]/20 space-y-2">
                {activeEval && (
                  <div
                    data-testid={`agent-test-eval-${agent.id}`}
                    className="p-2.5 rounded-lg bg-[#090514] border border-[#00F59B]/40 font-mono-num text-[11px] space-y-1"
                  >
                    <div className="flex items-start justify-between text-[10px]">
                      <div className="flex flex-col leading-tight">
                        <span className="px-1.5 py-0.5 rounded bg-[#A855F7]/20 text-[#E9D5FF] font-bold">
                          {formatHonestModelLabel(activeEval.modelBadge, false)}
                        </span>
                        <span className="text-[10px] leading-tight text-[#A78BFA]/80 tabular-nums mt-0.5 pl-0.5">
                          {activeEval.evalLatencyMs ?? personaLatency.currentLatencyMs}ms eval
                        </span>
                      </div>
                      <span
                        className={
                          activeEval.vote === 'YES'
                            ? 'text-[#00F59B] font-bold'
                            : 'text-[#FF3B5C] font-bold'
                        }
                      >
                        VOTE: {activeEval.vote} ({activeEval.postFeeEdgeCents >= 0 ? '+' : ''}
                        {activeEval.postFeeEdgeCents}¢)
                      </span>
                    </div>
                    <div className="text-[#00F59B]">“{activeEval.speech}”</div>
                  </div>
                )}

                <button
                  type="button"
                  data-testid={`test-agent-btn-${agent.id}`}
                  disabled={testingPersonaId === agent.id}
                  onClick={() => void handleTestPersona(agent.id)}
                  className="w-full py-1.5 px-3 rounded-lg text-xs font-semibold bg-[#150c2c] border border-[#A855F7]/35 text-[#E9D5FF] hover:border-[#00F59B] hover:text-[#00F59B] flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
                >
                  <MessageSquareQuote className="w-3.5 h-3.5" />
                  <span>
                    {testingPersonaId === agent.id
                      ? 'Evaluating market…'
                      : 'Test Agent on Current Market'}
                  </span>
                </button>
              </div>
            </motion.div>
          );
        })}
      </div>

      {/* Live AI Bot Chat Console wired to /api/agent-chat */}
      <LiveAgentChatConsole title="AI AGENTS CHAT CONSOLE (SIMULATED / ROUTED VIA CONFIGURED API KEYS)" />
    </section>
  );
};

