import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  GitMerge,
  Pause,
  Play,
  RotateCcw,
  Scale,
  ShieldAlert,
  Sliders,
  Users,
} from 'lucide-react';
import {
  COUNCIL_MODEL_OPTIONS,
  COUNCIL_SIX_VOTING_PERSONAS,
  CouncilModelId,
  CouncilVotingPersonaId,
  DEFAULT_PERSONA_MODEL_ROUTING,
  KryptAppConfig,
  SimulationState,
  TeamSyncPersonaInfluenceItem,
  TeamSyncPresetScenarioId,
  applyTeamSyncPresetScenarioToConfig,
  buildCouncilTeamSyncConsensusSnapshot,
  computePersonaModelPerformanceScore,
  rebalanceCouncilTeamSyncConsensusWeights,
  triggerCouncilTeamSyncConsensusReportDownload,
  triggerCouncilTeamSyncLedgerCsvDownload,
} from '../../simulation/engine';
import { emitGlobalToast } from '../ToastProvider';
import {
  DataSourceVerificationBanner,
  useTelemetry,
} from '../../context/TelemetryContext';
import {
  formatHonestModelLabel,
  getRealAgentAccuracyPct,
} from '../../utils/telemetryHelpers';
import { useSaaS } from '../../context/SaaSContext';
import { FeatureGate } from '../DataViews';

interface TeamSyncViewProps {
  simState: SimulationState;
  config: KryptAppConfig;
  onUpdateConfig: (updater: (prev: KryptAppConfig) => KryptAppConfig) => void;
  onNavigateToHub?: () => void;
  onNavigateToAgents?: () => void;
}

const PRESET_SCENARIOS: Array<{
  id: TeamSyncPresetScenarioId;
  label: string;
  subtitle: string;
}> = [
  {
    id: 'default-balanced',
    label: 'Balanced Quorum',
    subtitle: 'Default institutional weights (THE QUANT 2.0x · RISK 1.5x)',
  },
  {
    id: 'consensus-lockstep',
    label: 'Execution Lockstep',
    subtitle: 'High conviction YES supermajority (DOUBT & PANIC muted)',
  },
  {
    id: 'contested-split',
    label: 'Contested Split',
    subtitle: 'Near-50% quorum tug-of-war with elevated DOUBT & PANIC weights',
  },
  {
    id: 'tail-risk-veto',
    label: 'Tail-Risk Veto',
    subtitle: 'Defensive override (DOUBT 2.8x · PANIC 3.0x force VETO)',
  },
];

export const TeamSyncView: React.FC<TeamSyncViewProps> = ({
  simState,
  config,
  onUpdateConfig,
  onNavigateToHub,
  onNavigateToAgents,
}) => {
  const telemetry = useTelemetry();
  const { permissions } = useSaaS();

  const recentMarkets = useMemo(() => {
    const fromTelemetry = (telemetry.markets || []).map((mkt) => ({
      ticker: mkt.ticker || mkt.seriesTicker,
      price: mkt.yesAskCents,
      edge: Number(mkt.edgeCents.toFixed(1)),
      decision: mkt.edgeCents >= telemetry.minEdgeThresholdCents ? 'BUY' : 'SKIP',
    }));
    const validEvals = (simState.recentEvals || [])
      .filter(
        (e) =>
          Boolean(e?.ticker) &&
          Number.isFinite(Number(e.price)) &&
          Number(e.price) > 0 &&
          !fromTelemetry.some((t) => t.ticker === e.ticker)
      )
      .slice(0, Math.max(0, 6 - fromTelemetry.length))
      .map((e) => ({
        ticker: e.ticker,
        price: Math.round(Number(e.price)),
        edge: Number((Number(e.edge) || 0).toFixed(1)),
        decision: e.decision || 'SKIP',
      }));
    const combined = [...fromTelemetry, ...validEvals].slice(0, 6);
    if (combined.length > 0) {
      return combined;
    }
    return [
      { ticker: 'KXBTC15M', price: 50, edge: 3.5, decision: 'BUY' },
      { ticker: 'KXETH15M', price: 50, edge: 3.5, decision: 'BUY' },
      { ticker: 'KXSOL15M', price: 50, edge: 2.1, decision: 'SKIP' },
    ];
  }, [telemetry.markets, telemetry.minEdgeThresholdCents, simState.recentEvals]);

  const [selectedMarketIdx, setSelectedMarketIdx] = useState<number>(0);
  const activeMarket = recentMarkets[selectedMarketIdx] || recentMarkets[0];

  const [askPriceOverrideCents, setAskPriceOverrideCents] = useState<number | null>(null);
  const [fairProbDeltaPct, setFairProbDeltaPct] = useState<number>(0);
  const [livePulseRunning, setLivePulseRunning] = useState<boolean>(true);
  const [pulseTick, setPulseTick] = useState<number>(0);
  const [focusedPersonaId, setFocusedPersonaId] =
    useState<CouncilVotingPersonaId | null>(null);
  const [sortByInfluence, setSortByInfluence] = useState<boolean>(true);
  const [activeScenarioId, setActiveScenarioId] =
    useState<TeamSyncPresetScenarioId>('default-balanced');

  useEffect(() => {
    if (!livePulseRunning) return;
    const timer = window.setInterval(() => {
      setPulseTick((t) => t + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [livePulseRunning]);

  const effectiveAskCents = askPriceOverrideCents ?? (activeMarket?.price || 64);
  const baseFairProb = Number(
    (effectiveAskCents + (activeMarket?.edge ?? 8.5) + 0.7).toFixed(1)
  );
  // Subtle micro-oscillation (+/- 0.2%) when live pulse is active so real-time telemetry breathes naturally
  const liveOscillation = livePulseRunning
    ? Number((Math.sin(pulseTick * 0.85) * 0.2).toFixed(1))
    : 0;
  const effectiveFairProbPct = Math.max(
    5,
    Math.min(98, Number((baseFairProb + fairProbDeltaPct + liveOscillation).toFixed(1)))
  );

  const snapshot = useMemo(
    () =>
      buildCouncilTeamSyncConsensusSnapshot({
        config,
        marketTicker: activeMarket?.ticker || 'KXBTC15M',
        question: `${activeMarket?.ticker || 'KXBTC15M'} · 15m strike @ ${effectiveAskCents}¢ YES`,
        askPriceCents: effectiveAskCents,
        fairProbPct: effectiveFairProbPct,
      }),
    [config, activeMarket?.ticker, effectiveAskCents, effectiveFairProbPct]
  );

  const { quorumSummary, personas, pairwiseLinks, pairwiseMatrix } = snapshot;

  const displayedPersonas = useMemo(() => {
    if (!sortByInfluence) return personas;
    return [...personas].sort(
      (a, b) =>
        b.weightedInfluencePct - a.weightedInfluencePct ||
        b.rawWeight - a.rawWeight
    );
  }, [personas, sortByInfluence]);

  const handleUpdatePersonaWeight = (
    personaId: CouncilVotingPersonaId,
    nextWeight: number
  ) => {
    const clamped = Number(Math.max(0.1, Math.min(3.0, nextWeight)).toFixed(1));
    onUpdateConfig((prev) => {
      const current = prev.councilWeights[personaId] || {
        weight: 1.0,
        threshold: 60,
        enabled: true,
        modelId: DEFAULT_PERSONA_MODEL_ROUTING[personaId] || 'claude-opus-5.5',
      };
      return {
        ...prev,
        councilWeights: {
          ...prev.councilWeights,
          [personaId]: {
            ...current,
            weight: clamped,
          },
        },
      };
    });
  };

  const handleTogglePersonaEnabled = (personaId: CouncilVotingPersonaId) => {
    onUpdateConfig((prev) => {
      const current = prev.councilWeights[personaId] || {
        weight: 1.0,
        threshold: 60,
        enabled: true,
        modelId: DEFAULT_PERSONA_MODEL_ROUTING[personaId] || 'claude-opus-5.5',
      };
      return {
        ...prev,
        councilWeights: {
          ...prev.councilWeights,
          [personaId]: {
            ...current,
            enabled: !current.enabled,
          },
        },
      };
    });
  };

  const handleChangePersonaModel = (
    personaId: CouncilVotingPersonaId,
    modelId: CouncilModelId
  ) => {
    onUpdateConfig((prev) => {
      const current = prev.councilWeights[personaId] || {
        weight: 1.0,
        threshold: 60,
        enabled: true,
        modelId: DEFAULT_PERSONA_MODEL_ROUTING[personaId] || 'claude-opus-5.5',
      };
      return {
        ...prev,
        councilWeights: {
          ...prev.councilWeights,
          [personaId]: {
            ...current,
            modelId,
          },
        },
      };
    });
  };

  const [lastExportedReportInfo, setLastExportedReportInfo] = useState<{
    filename: string;
    verdict: 'APPROVED' | 'VETOED';
    exportedAt: string;
  } | null>(null);

  const [lastExportedLedgerInfo, setLastExportedLedgerInfo] = useState<{
    filename: string;
    rowCount: number;
    weightedCompositePerformanceScore: number;
    exportedAt: string;
  } | null>(null);

  const [lastRebalancedInfo, setLastRebalancedInfo] = useState<{
    totalInfluencePct: number;
    activePersonaCount: number;
    rebalancedAt: string;
  } | null>(null);

  const totalNormalizedInfluencePct = useMemo(
    () =>
      Number(
        personas
          .reduce((acc, p) => acc + p.weightedInfluencePct, 0)
          .toFixed(1)
      ),
    [personas]
  );

  const handleApplyScenario = (scenarioId: TeamSyncPresetScenarioId) => {
    setActiveScenarioId(scenarioId);
    onUpdateConfig((prev) => applyTeamSyncPresetScenarioToConfig(prev, scenarioId));
    const found = PRESET_SCENARIOS.find((s) => s.id === scenarioId);
    emitGlobalToast({
      kind: 'info',
      title: `Applied ${found?.label || scenarioId}`,
      message: found?.subtitle || 'Updated 6-persona quorum weights.',
    });
  };

  const handleRebalanceConsensus = () => {
    const result = rebalanceCouncilTeamSyncConsensusWeights(config);
    onUpdateConfig((prev) => rebalanceCouncilTeamSyncConsensusWeights(prev).config);
    const rebalancedAt = new Date().toISOString();
    setLastRebalancedInfo({
      totalInfluencePct: result.totalInfluencePct,
      activePersonaCount: result.activePersonaCount,
      rebalancedAt,
    });
    emitGlobalToast({
      kind: 'success',
      title: 'Consensus weights rebalanced to 100.0%',
      message: `Normalized ${result.activePersonaCount} active Council personas to sum to ${result.totalInfluencePct.toFixed(1)}% quorum influence.`,
    });
  };

  const handleDownloadConsensusReport = () => {
    const exportedAtIso = new Date().toISOString();
    const result = triggerCouncilTeamSyncConsensusReportDownload(
      snapshot,
      exportedAtIso
    );
    setLastExportedReportInfo({
      filename: result.filename,
      verdict: snapshot.quorumSummary.verdict,
      exportedAt: exportedAtIso,
    });
    emitGlobalToast({
      kind: 'success',
      title: 'Consensus report downloaded',
      message: `Saved ${result.filename} (${snapshot.quorumSummary.verdict} · ${snapshot.quorumSummary.yesInfluenceSharePct.toFixed(1)}% YES / ${snapshot.quorumSummary.noInfluenceSharePct.toFixed(1)}% NO).`,
    });
  };

  const handleDownloadCouncilLedger = () => {
    const exportedAtIso = new Date().toISOString();
    const result = triggerCouncilTeamSyncLedgerCsvDownload(
      snapshot,
      exportedAtIso
    );
    setLastExportedLedgerInfo({
      filename: result.filename,
      rowCount: result.rowCount,
      weightedCompositePerformanceScore:
        result.weightedCompositePerformanceScore,
      exportedAt: exportedAtIso,
    });
    emitGlobalToast({
      kind: 'success',
      title: 'Council ledger CSV downloaded',
      message: `Saved ${result.filename} (${result.rowCount} personas · composite perf ${result.weightedCompositePerformanceScore.toFixed(1)}).`,
    });
  };

  // Precompute radial orbital coordinates for the 6 Council personas around Chair Moggy
  const radialTopology = useMemo(() => {
    const cx = 240;
    const cy = 175;
    const radius = 122;
    const nodes = personas.map((p, idx) => {
      const angleRad = -Math.PI / 2 + (idx * 2 * Math.PI) / personas.length;
      return {
        ...p,
        x: Number((cx + Math.cos(angleRad) * radius).toFixed(1)),
        y: Number((cy + Math.sin(angleRad) * radius).toFixed(1)),
        angleRad,
      };
    });
    const nodeMap = new Map<CouncilVotingPersonaId, (typeof nodes)[number]>();
    for (const n of nodes) {
      nodeMap.set(n.personaId, n);
    }
    return { cx, cy, radius, nodes, nodeMap };
  }, [personas]);

  const yesCoalitionPersonas = useMemo(
    () =>
      personas
        .filter((p) => p.enabled && p.vote === 'YES' && p.weightedInfluencePct > 0)
        .sort((a, b) => b.weightedInfluencePct - a.weightedInfluencePct),
    [personas]
  );

  const noCoalitionPersonas = useMemo(
    () =>
      personas
        .filter((p) => p.enabled && p.vote === 'NO' && p.weightedInfluencePct > 0)
        .sort((a, b) => b.weightedInfluencePct - a.weightedInfluencePct),
    [personas]
  );

  return (
    <section
      aria-label="Team Sync Real-Time Council Consensus and Chair Moggy Quorum Influence"
      data-testid="team-sync-view"
      className="h-full w-full overflow-y-auto bg-[var(--bg-canvas)] text-[var(--text-primary)] p-4 md:p-6 space-y-5 font-mono-num"
    >
      <DataSourceVerificationBanner compact />
      <FeatureGate
        allowed={permissions.canUseTeamSync}
        requiredTier="desk"
        title="Team Sync & Council Weight Collaboration Require Desk ($299/mo)"
        description="Upgrade to Desk ($299/mo) for multi-seat Council weight consensus matrices, live scenario stress testing, and downloadable governance ledgers."
        ctaLabel="Upgrade to Desk ($299/mo)"
        testId="team-sync-desk-gate"
      >
      {/* Top Header Bar */}
      <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-[var(--border-subtle)]">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <GitMerge className="w-4 h-4 text-[#10B981]" />
            <h1 className="text-base md:text-lg font-semibold text-[var(--text-primary)] tracking-tight">
              Team Sync · Council consensus &amp; Chair Moggy quorum influence
            </h1>
            <span
              data-testid="team-sync-live-status-badge"
              className={`px-2 py-0.5 rounded border text-[11px] font-medium tabular-nums ${
                livePulseRunning
                  ? 'border-[#10B981]/40 bg-[#10B981]/10 text-[#10B981]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
              }`}
            >
              {livePulseRunning ? 'Live quorum sync' : 'Sync paused'}
            </span>
          </div>
          <p className="text-xs text-[var(--text-secondary)]">
            Real-time pairwise agreement across the 6 quantitative instincts (THE QUANT, RISK, GREED, FOMO, DOUBT, PANIC) and their proportional weight on Chair Moggy&apos;s 50.0% gavel threshold.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {lastRebalancedInfo && (
            <span
              data-testid="team-sync-rebalanced-badge"
              className="px-2.5 py-1 rounded border border-[#10B981]/40 bg-[#10B981]/10 text-[11px] text-[#10B981] tabular-nums"
              title={`Rebalanced at ${lastRebalancedInfo.rebalancedAt}`}
            >
              Normalized {lastRebalancedInfo.totalInfluencePct.toFixed(1)}% ({lastRebalancedInfo.activePersonaCount}/6 active)
            </span>
          )}

          {lastExportedLedgerInfo && (
            <span
              data-testid="team-sync-last-downloaded-ledger-badge"
              className="px-2.5 py-1 rounded border border-[#10B981]/40 bg-[#10B981]/10 text-[11px] text-[#10B981] tabular-nums"
              title={`Exported at ${lastExportedLedgerInfo.exportedAt}`}
            >
              Exported {lastExportedLedgerInfo.filename}
            </span>
          )}

          {lastExportedReportInfo && (
            <span
              data-testid="team-sync-last-downloaded-report-badge"
              className="px-2.5 py-1 rounded border border-[#10B981]/40 bg-[#10B981]/10 text-[11px] text-[#10B981] tabular-nums"
              title={`Exported at ${lastExportedReportInfo.exportedAt}`}
            >
              Exported {lastExportedReportInfo.filename}
            </span>
          )}

          <button
            type="button"
            data-testid="team-sync-rebalance-consensus-btn"
            onClick={handleRebalanceConsensus}
            className="px-3 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] hover:bg-[var(--bg-elevated)] text-xs text-[var(--text-primary)] flex items-center gap-1.5 cursor-pointer"
          >
            <Scale className="w-3.5 h-3.5 text-[#10B981]" />
            <span>Rebalance Consensus</span>
          </button>

          <button
            type="button"
            data-testid="team-sync-download-council-ledger-btn"
            onClick={handleDownloadCouncilLedger}
            className="px-3 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] hover:bg-[var(--bg-elevated)] text-xs text-[var(--text-primary)] flex items-center gap-1.5 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-[#10B981]" />
            <span>Download Council Ledger</span>
          </button>

          <button
            type="button"
            data-testid="team-sync-download-consensus-report-btn"
            onClick={handleDownloadConsensusReport}
            className="px-3 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] hover:bg-[var(--bg-elevated)] text-xs text-[var(--text-primary)] flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#10B981]" />
            <span>Download Consensus Report</span>
          </button>

          <button
            type="button"
            data-testid="team-sync-live-toggle-btn"
            onClick={() => setLivePulseRunning((v) => !v)}
            className="px-3 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] hover:bg-[var(--bg-elevated)] text-xs text-[var(--text-primary)] flex items-center gap-1.5 cursor-pointer"
          >
            {livePulseRunning ? (
              <>
                <Pause className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                <span>Pause sync</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5 text-[#10B981]" />
                <span>Resume sync</span>
              </>
            )}
          </button>

          {onNavigateToAgents && (
            <button
              type="button"
              data-testid="team-sync-open-agents-btn"
              onClick={onNavigateToAgents}
              className="px-3 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] hover:bg-[var(--bg-elevated)] text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              Agent tuning
            </button>
          )}

          {onNavigateToHub && (
            <button
              type="button"
              data-testid="team-sync-open-3d-hub-btn"
              onClick={onNavigateToHub}
              className="px-3 py-1.5 rounded border border-[#10B981]/50 bg-[#10B981]/10 hover:bg-[#10B981]/20 text-xs font-medium text-[#10B981] cursor-pointer"
            >
              3D Council chamber →
            </button>
          )}
        </div>
      </div>

      {/* Market Context & Quorum Preset Scenarios Bar */}
      <div className="krypt-card p-4 flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-wrap items-start gap-4 min-w-0">
          <div className="min-w-[230px]">
            <label
              htmlFor="team-sync-market-select"
              className="block text-[11px] text-[var(--text-muted)] mb-1"
            >
              Evaluated Kalshi 15m contract
            </label>
            <select
              id="team-sync-market-select"
              data-testid="team-sync-market-select"
              value={selectedMarketIdx}
              onChange={(e) => {
                setSelectedMarketIdx(Number(e.target.value));
                setAskPriceOverrideCents(null);
                setFairProbDeltaPct(0);
              }}
              className="w-full min-w-[260px] max-w-[380px] px-3 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-input)] text-xs text-[var(--text-primary)] tabular-nums focus:outline-none focus:border-[#10B981]"
            >
              {recentMarkets.map((m, idx) => {
                const edgeVal = Number((m.edge ?? 0).toFixed(1));
                const shortSeries = String(m.ticker || '').split('-')[0] || m.ticker;
                return (
                  <option key={`${m.ticker}-${idx}`} value={idx}>
                    {shortSeries} · {m.price}¢ · {edgeVal >= 0 ? `+${edgeVal.toFixed(1)}` : edgeVal.toFixed(1)}¢
                  </option>
                );
              })}
            </select>
          </div>

          <div className="min-w-[240px]">
            <label
              htmlFor="team-sync-edge-shift-slider"
              className="block text-[11px] text-[var(--text-muted)] mb-1 tabular-nums"
            >
              Fair probability stress shift ({fairProbDeltaPct >= 0 ? `+${fairProbDeltaPct.toFixed(1)}%` : `${fairProbDeltaPct.toFixed(1)}%`} · Net edge{' '}
              <span
                className={
                  snapshot.postFeeEdgeCents >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'
                }
              >
                {snapshot.postFeeEdgeCents >= 0
                  ? `+${snapshot.postFeeEdgeCents.toFixed(1)}¢`
                  : `${snapshot.postFeeEdgeCents.toFixed(1)}¢`}
              </span>
              )
            </label>
            <div className="flex items-center gap-2">
              <input
                id="team-sync-edge-shift-slider"
                data-testid="team-sync-edge-shift-slider"
                type="range"
                min={-12}
                max={12}
                step={0.5}
                value={fairProbDeltaPct}
                onChange={(e) => setFairProbDeltaPct(Number(e.target.value))}
                className="w-36 accent-[#10B981] cursor-pointer"
              />
              {fairProbDeltaPct !== 0 && (
                <button
                  type="button"
                  onClick={() => setFairProbDeltaPct(0)}
                  className="px-2 py-0.5 rounded border border-[var(--border-subtle)] text-[10px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  Reset
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Quorum Preset Buttons */}
        <div className="space-y-1">
          <div className="text-[11px] text-[var(--text-muted)]">
            Quorum coalition presets
          </div>
          <div
            data-testid="team-sync-scenario-presets"
            className="flex flex-wrap items-center gap-1.5"
          >
            {PRESET_SCENARIOS.map((sc) => {
              const isSelected = activeScenarioId === sc.id;
              return (
                <button
                  key={sc.id}
                  type="button"
                  data-testid={`team-sync-preset-btn-${sc.id}`}
                  title={sc.subtitle}
                  onClick={() => handleApplyScenario(sc.id)}
                  className={`px-2.5 py-1.5 rounded border text-xs transition-colors cursor-pointer ${
                    isSelected
                      ? 'border-[#10B981] bg-[#10B981]/15 text-[var(--text-primary)] font-medium'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {sc.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* 4-Card KPI Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Chair Moggy Quorum Decision */}
        <div
          data-testid="team-sync-kpi-quorum-verdict"
          className="krypt-card p-5 flex flex-col justify-between space-y-2"
        >
          <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
            <span>Chair Moggy quorum verdict</span>
            <Scale className="w-4 h-4 text-[var(--text-muted)]" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span
              data-testid="team-sync-verdict-badge"
              className={`text-2xl font-semibold tracking-tight tabular-nums ${
                quorumSummary.verdict === 'APPROVED'
                  ? 'text-[#10B981]'
                  : 'text-[#EF4444]'
              }`}
            >
              {quorumSummary.verdict}
            </span>
            <span className="text-xs text-[var(--text-secondary)] tabular-nums">
              {quorumSummary.yesInfluenceSharePct.toFixed(1)}% YES vs{' '}
              {quorumSummary.noInfluenceSharePct.toFixed(1)}% NO
            </span>
          </div>
          <div className="pt-2 border-t border-[var(--border-subtle)] flex items-center justify-between text-[11px] text-[var(--text-muted)] tabular-nums">
            <span>Quorum margin (50% line)</span>
            <span
              className={
                quorumSummary.quorumMarginPct >= 0
                  ? 'text-[#10B981] font-medium'
                  : 'text-[#EF4444] font-medium'
              }
            >
              {quorumSummary.quorumMarginPct >= 0
                ? `+${quorumSummary.quorumMarginPct.toFixed(1)}%`
                : `${quorumSummary.quorumMarginPct.toFixed(1)}%`}{' '}
              ({quorumSummary.weightedYesScore.toFixed(2)}w /{' '}
              {quorumSummary.weightedNoScore.toFixed(2)}w)
            </span>
          </div>
        </div>

        {/* Card 2: Real-Time Consensus Index */}
        <div
          data-testid="team-sync-kpi-consensus-index"
          className="krypt-card p-5 flex flex-col justify-between space-y-2"
        >
          <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
            <span>Team consensus index</span>
            <Users className="w-4 h-4 text-[var(--text-muted)]" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span
              data-testid="team-sync-consensus-index-value"
              className="text-2xl font-semibold text-[var(--text-primary)] tabular-nums"
            >
              {quorumSummary.consensusIndexPct}%
            </span>
            <span
              data-testid="team-sync-consensus-regime-badge"
              className="px-2 py-0.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[11px] text-[var(--text-secondary)]"
            >
              {quorumSummary.consensusRegime}
            </span>
          </div>
          <div className="pt-2 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] text-[var(--text-muted)] tabular-nums">
            <span className="whitespace-nowrap">
              Voters: {quorumSummary.yesVoterCount} YES · {quorumSummary.noVoterCount} NO
              {quorumSummary.mutedVoterCount > 0
                ? ` · ${quorumSummary.mutedVoterCount} muted`
                : ''}
            </span>
            <span className="whitespace-nowrap">
              Mean pair sync: {quorumSummary.meanPairwiseAgreementPct}%
            </span>
          </div>
        </div>

        {/* Card 3: Lead Influence Driver */}
        <div
          data-testid="team-sync-kpi-top-influencer"
          className="krypt-card p-5 flex flex-col justify-between space-y-2"
        >
          <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
            <span>Primary quorum driver</span>
            <Sliders className="w-4 h-4 text-[var(--text-muted)]" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span
              data-testid="team-sync-top-influencer-name"
              className="text-xl font-semibold text-[var(--text-primary)] truncate"
            >
              {quorumSummary.topInfluencerPersonaId}
            </span>
            <span
              data-testid="team-sync-top-influencer-share"
              className="text-lg font-semibold text-[#10B981] tabular-nums"
            >
              {quorumSummary.topInfluencerSharePct.toFixed(1)}%
            </span>
          </div>
          <div className="pt-2 border-t border-[var(--border-subtle)] flex items-center justify-between text-[11px] text-[var(--text-muted)] tabular-nums">
            <span>Total active weight pool</span>
            <span>{quorumSummary.totalActiveWeight.toFixed(2)}x combined</span>
          </div>
        </div>

        {/* Card 4: Pivotal Swing Voter Detection */}
        <div
          data-testid="team-sync-kpi-swing-voters"
          className="krypt-card p-5 flex flex-col justify-between space-y-2"
        >
          <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
            <span>Pivotal swing voters</span>
            <Activity className="w-4 h-4 text-[var(--text-muted)]" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span
              data-testid="team-sync-swing-voter-count"
              className="text-2xl font-semibold text-[var(--text-primary)] tabular-nums"
            >
              {quorumSummary.pivotalSwingPersonas.length}
            </span>
            <span className="text-xs text-[var(--text-secondary)] truncate">
              {quorumSummary.pivotalSwingPersonas.length > 0
                ? quorumSummary.pivotalSwingPersonas.join(', ')
                : 'Supermajority locked'}
            </span>
          </div>
          <div className="pt-2 border-t border-[var(--border-subtle)] flex items-center justify-between text-[11px] text-[var(--text-muted)]">
            <span>Single-vote flip sensitivity</span>
            <span>
              {quorumSummary.pivotalSwingPersonas.length > 0
                ? '1 flip reverses gavel'
                : 'Requires >=2 flips'}
            </span>
          </div>
        </div>
      </div>

      {/* Chair Moggy Quorum Tug-of-War Proportional Influence Bar */}
      <div
        data-testid="team-sync-quorum-tug-card"
        className="krypt-card p-5 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Weighted quorum influence on Chair Moggy&apos;s gavel (50.0% threshold)
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Each segment is scaled by the persona&apos;s active weight share (w_i / Σw). Chair Moggy approves execution when weighted YES influence reaches or exceeds 50.0%.
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs tabular-nums">
            <span className="text-[#10B981] font-medium">
              YES coalition: {quorumSummary.yesInfluenceSharePct.toFixed(1)}% (
              {quorumSummary.weightedYesScore.toFixed(2)}w)
            </span>
            <span className="text-[#EF4444] font-medium">
              NO veto coalition: {quorumSummary.noInfluenceSharePct.toFixed(1)}% (
              {quorumSummary.weightedNoScore.toFixed(2)}w)
            </span>
          </div>
        </div>

        {/* Stacked Tug-of-War Bar with 50% Quorum Marker */}
        <div
          data-testid="team-sync-quorum-tug-bar"
          className="relative h-9 w-full rounded-md overflow-hidden border border-[var(--border-subtle)] bg-[var(--bg-input)] flex"
        >
          {/* YES Segments (Left side, Emerald shades) */}
          {yesCoalitionPersonas.map((p, idx) => (
            <button
              key={`yes-seg-${p.personaId}`}
              type="button"
              data-testid={`team-sync-tug-segment-${p.personaId}`}
              aria-pressed={focusedPersonaId === p.personaId}
              aria-label={`${p.personaId} (YES): ${p.weightedInfluencePct.toFixed(1)}% influence (${p.rawWeight.toFixed(1)}x weight)`}
              title={`${p.personaId} (YES): ${p.weightedInfluencePct.toFixed(1)}% influence (${p.rawWeight.toFixed(1)}x weight)`}
              style={{
                width: `${p.weightedInfluencePct}%`,
                backgroundColor: idx % 2 === 0 ? '#10B981' : '#059669',
              }}
              onClick={() =>
                setFocusedPersonaId((curr) =>
                  curr === p.personaId ? null : p.personaId
                )
              }
              className="h-full border-r border-[#0D0D0C]/50 flex items-center justify-center px-1.5 text-[10px] font-semibold text-[#04120a] truncate transition-all cursor-pointer hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#F5F5F3]"
            >
              {p.weightedInfluencePct >= 9
                ? `${p.personaId} ${p.weightedInfluencePct.toFixed(0)}%`
                : ''}
            </button>
          ))}

          {/* NO Segments (Right side, Crimson shades) */}
          {noCoalitionPersonas.map((p, idx) => (
            <button
              key={`no-seg-${p.personaId}`}
              type="button"
              data-testid={`team-sync-tug-segment-${p.personaId}`}
              aria-pressed={focusedPersonaId === p.personaId}
              aria-label={`${p.personaId} (NO VETO): ${p.weightedInfluencePct.toFixed(1)}% influence (${p.rawWeight.toFixed(1)}x weight)`}
              title={`${p.personaId} (NO VETO): ${p.weightedInfluencePct.toFixed(1)}% influence (${p.rawWeight.toFixed(1)}x weight)`}
              style={{
                width: `${p.weightedInfluencePct}%`,
                backgroundColor: idx % 2 === 0 ? '#EF4444' : '#DC2626',
              }}
              onClick={() =>
                setFocusedPersonaId((curr) =>
                  curr === p.personaId ? null : p.personaId
                )
              }
              className="h-full border-l border-[#0D0D0C]/50 flex items-center justify-center px-1.5 text-[10px] font-semibold text-white truncate transition-all cursor-pointer hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#F5F5F3]"
            >
              {p.weightedInfluencePct >= 9
                ? `${p.personaId} ${p.weightedInfluencePct.toFixed(0)}%`
                : ''}
            </button>
          ))}

          {/* 50.0% Quorum Centerline Marker */}
          <div
            aria-hidden="true"
            className="absolute top-0 bottom-0 left-1/2 -translate-x-1/2 w-[2px] bg-[#F5F5F3] z-10 pointer-events-none"
          />
        </div>

        {/* Chair Moggy Synthesis Readout */}
        <div
          data-testid="team-sync-moggy-synthesis-banner"
          className="p-3 rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] flex flex-wrap items-center justify-between gap-2 text-xs"
        >
          <div className="flex items-center gap-2 min-w-0">
            <span className="px-2 py-0.5 rounded bg-[var(--bg-card)] border border-[var(--border-subtle)] text-[11px] font-semibold text-[var(--text-primary)] shrink-0">
              CHAIR MOGGY ({formatHonestModelLabel(quorumSummary.moggyModelBadge, false)})
            </span>
            <span className="text-[var(--text-secondary)] truncate">
              {quorumSummary.moggySpeech.replace(/Claude Opus 5\.5/g, 'Claude Sonnet 4 (Sim)')}
            </span>
          </div>
          <span className="text-[11px] text-[var(--text-muted)] tabular-nums shrink-0">
            Arbiter confidence: {quorumSummary.moggyConfidencePct}%
          </span>
        </div>
      </div>

      {/* Main Two-Column Grid: Left = Radial Consensus & Influence Topology, Right = Interactive 6-Persona Influence & Tuning Table */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left Column (5 cols): 6-Persona Radial Consensus & Chair Moggy Quorum Topology */}
        <div className="lg:col-span-5 krypt-card p-5 flex flex-col justify-between space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Consensus chord &amp; arbiter spoke topology
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Spoke thickness shows weighted influence on Chair Moggy. Outer chords connect personas voting in lockstep.
              </p>
            </div>
            {focusedPersonaId && (
              <button
                type="button"
                onClick={() => setFocusedPersonaId(null)}
                className="px-2 py-1 rounded border border-[var(--border-subtle)] text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                Clear focus ({focusedPersonaId})
              </button>
            )}
          </div>

          <div className="w-full flex items-center justify-center bg-[var(--bg-input)] rounded-md border border-[var(--border-subtle)] p-2">
            <svg
              viewBox="0 0 480 350"
              data-testid="team-sync-consensus-network-svg"
              className="w-full max-w-[460px] h-auto select-none"
              role="img"
              aria-label="Six Council Personas Weighted Quorum Influence and Pairwise Consensus Network"
            >
              {/* Outer Orbital Reference Ring */}
              <circle
                cx={radialTopology.cx}
                cy={radialTopology.cy}
                r={radialTopology.radius}
                fill="none"
                stroke="#242422"
                strokeWidth={1}
                strokeDasharray="3 3"
              />

              {/* Pairwise Consensus Chords between the 6 Personas */}
              {pairwiseLinks.map((link) => {
                const nodeA = radialTopology.nodeMap.get(link.personaA);
                const nodeB = radialTopology.nodeMap.get(link.personaB);
                if (!nodeA || !nodeB || !nodeA.enabled || !nodeB.enabled) {
                  return null;
                }
                const isHighlighted =
                  !focusedPersonaId ||
                  focusedPersonaId === link.personaA ||
                  focusedPersonaId === link.personaB;
                if (!link.sameCurrentVote && !focusedPersonaId) {
                  return null;
                }
                const strokeColor = link.sameCurrentVote
                  ? link.voteA === 'YES'
                    ? '#10B981'
                    : '#EF4444'
                  : '#6E6D68';
                const strokeOpacity = isHighlighted
                  ? link.sameCurrentVote
                    ? 0.35
                    : 0.2
                  : 0.06;
                return (
                  <line
                    key={link.pairId}
                    x1={nodeA.x}
                    y1={nodeA.y}
                    x2={nodeB.x}
                    y2={nodeB.y}
                    stroke={strokeColor}
                    strokeOpacity={strokeOpacity}
                    strokeWidth={link.sameCurrentVote ? 1.5 : 1}
                    strokeDasharray={link.sameCurrentVote ? undefined : '2 3'}
                  />
                );
              })}

              {/* Weighted Influence Spokes from each Persona to Central CHAIR MOGGY Hub */}
              {radialTopology.nodes.map((node) => {
                const isFocused =
                  !focusedPersonaId || focusedPersonaId === node.personaId;
                const strokeWidth = node.enabled
                  ? Math.max(1.5, Math.min(9, (node.weightedInfluencePct / 100) * 22))
                  : 1;
                const strokeColor = !node.enabled
                  ? '#333330'
                  : node.vote === 'YES'
                    ? '#10B981'
                    : '#EF4444';
                const midX = (node.x + radialTopology.cx) / 2;
                const midY = (node.y + radialTopology.cy) / 2;

                return (
                  <g key={`spoke-${node.personaId}`}>
                    <line
                      x1={node.x}
                      y1={node.y}
                      x2={radialTopology.cx}
                      y2={radialTopology.cy}
                      stroke={strokeColor}
                      strokeOpacity={isFocused ? (node.enabled ? 0.82 : 0.25) : 0.18}
                      strokeWidth={strokeWidth}
                    />
                    {node.enabled && (
                      <text
                        x={midX}
                        y={midY - 4}
                        textAnchor="middle"
                        fill="#A1A09A"
                        fontSize="9"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {node.weightedInfluencePct.toFixed(0)}%
                      </text>
                    )}
                  </g>
                );
              })}

              {/* Central CHAIR MOGGY Quorum Arbiter Node */}
              <g
                data-testid="team-sync-central-moggy-node"
                transform={`translate(${radialTopology.cx}, ${radialTopology.cy})`}
              >
                <circle
                  r={36}
                  fill="#141413"
                  stroke={quorumSummary.verdict === 'APPROVED' ? '#10B981' : '#EF4444'}
                  strokeWidth={2}
                />
                <text
                  y={-7}
                  textAnchor="middle"
                  fill="#F5F5F3"
                  fontSize="9.5"
                  fontWeight="600"
                  fontFamily="JetBrains Mono, monospace"
                >
                  CHAIR MOGGY
                </text>
                <text
                  y={7}
                  textAnchor="middle"
                  fill={quorumSummary.verdict === 'APPROVED' ? '#10B981' : '#EF4444'}
                  fontSize="10.5"
                  fontWeight="700"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {quorumSummary.verdict}
                </text>
                <text
                  y={20}
                  textAnchor="middle"
                  fill="#A1A09A"
                  fontSize="8.5"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {quorumSummary.yesInfluenceSharePct.toFixed(0)}% YES
                </text>
              </g>

              {/* 6 Orbital Persona Nodes */}
              {radialTopology.nodes.map((node) => {
                const isSelected = focusedPersonaId === node.personaId;
                const borderColor = !node.enabled
                  ? '#333330'
                  : node.vote === 'YES'
                    ? '#10B981'
                    : '#EF4444';
                return (
                  <g
                    key={`node-${node.personaId}`}
                    data-testid={`team-sync-orbital-node-${node.personaId}`}
                    transform={`translate(${node.x}, ${node.y})`}
                    onClick={() =>
                      setFocusedPersonaId((curr) =>
                        curr === node.personaId ? null : node.personaId
                      )
                    }
                    className="cursor-pointer"
                  >
                    <circle
                      r={isSelected ? 27 : 24}
                      fill="#141413"
                      stroke={borderColor}
                      strokeWidth={isSelected ? 2.5 : 1.5}
                      strokeDasharray={node.enabled ? undefined : '2 2'}
                    />
                    <text
                      y={-5}
                      textAnchor="middle"
                      fill={node.enabled ? '#F5F5F3' : '#6E6D68'}
                      fontSize="8.5"
                      fontWeight="600"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {node.personaId}
                    </text>
                    <text
                      y={7}
                      textAnchor="middle"
                      fill={
                        !node.enabled
                          ? '#6E6D68'
                          : node.vote === 'YES'
                            ? '#10B981'
                            : '#EF4444'
                      }
                      fontSize="9"
                      fontWeight="700"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {node.enabled ? `${node.vote} · ${node.rawWeight.toFixed(1)}x` : 'MUTED'}
                    </text>
                    {node.isPivotalSwingVoter && (
                      <text
                        y={36}
                        textAnchor="middle"
                        fill="#10B981"
                        fontSize="8"
                        fontWeight="600"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        SWING VOTER
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-muted)] pt-1 border-t border-[var(--border-subtle)]">
            <span>Click any persona node to isolate its pairwise consensus chords.</span>
            <span className="tabular-nums">
              Active voters: {quorumSummary.activeVoterCount}/6
            </span>
          </div>
        </div>

        {/* Right Column (7 cols): Interactive 6-Persona Weighted Influence & Live Quorum Tuning Table */}
        <div className="lg:col-span-7 krypt-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Six-persona weighted influence &amp; live quorum tuning
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Adjust any persona&apos;s voting weight (0.1x–3.0x) or mute status to test its real-time impact on Chair Moggy&apos;s quorum decision.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                data-testid="team-sync-table-rebalance-consensus-btn"
                onClick={handleRebalanceConsensus}
                className="px-2.5 py-1 rounded border border-[#10B981]/40 bg-[#10B981]/10 hover:bg-[#10B981]/20 text-xs font-medium text-[#10B981] flex items-center gap-1 cursor-pointer"
              >
                <Scale className="w-3 h-3" />
                <span>Rebalance Consensus (100%)</span>
              </button>
              <button
                type="button"
                data-testid="team-sync-sort-toggle-btn"
                onClick={() => setSortByInfluence((v) => !v)}
                className="px-2.5 py-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                Sort: {sortByInfluence ? 'By influence %' : 'Canonical order'}
              </button>
              <button
                type="button"
                data-testid="team-sync-reset-weights-btn"
                onClick={() => handleApplyScenario('default-balanced')}
                className="px-2.5 py-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto w-full -mx-1 px-1">
            <table
              data-testid="team-sync-persona-influence-table"
              className="w-full text-left border-collapse text-[11px]"
            >
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-[10px] text-[var(--text-muted)]">
                  <th className="py-2 pr-1.5 font-medium whitespace-nowrap">Persona</th>
                  <th className="py-2 px-1 font-medium whitespace-nowrap">Model</th>
                  <th className="py-2 px-1 font-medium text-right whitespace-nowrap">Vote / Edge</th>
                  <th className="py-2 px-1.5 font-medium whitespace-nowrap">Weight</th>
                  <th className="py-2 px-1.5 font-medium text-right whitespace-nowrap min-w-[54px]">Inf %</th>
                  <th className="py-2 pl-1 font-medium text-right whitespace-nowrap">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {displayedPersonas.map((item: TeamSyncPersonaInfluenceItem) => {
                  const isFocused = focusedPersonaId === item.personaId;
                  return (
                    <tr
                      key={item.personaId}
                      data-testid={`team-sync-persona-row-${item.personaId}`}
                      role="button"
                      tabIndex={0}
                      aria-pressed={isFocused}
                      aria-label={`Focus ${item.personaId} (${item.enabled ? item.vote : 'MUTED'}, ${item.weightedInfluencePct.toFixed(1)}% influence)`}
                      onClick={(e) => {
                        const target = e.target as Element | null;
                        if (
                          target?.closest?.(
                            'button, select, input, [data-stop-row-click]'
                          )
                        ) {
                          return;
                        }
                        setFocusedPersonaId((curr) =>
                          curr === item.personaId ? null : item.personaId
                        );
                      }}
                      onKeyDown={(e) => {
                        if (
                          e.target === e.currentTarget &&
                          (e.key === 'Enter' || e.key === ' ')
                        ) {
                          e.preventDefault();
                          setFocusedPersonaId((curr) =>
                            curr === item.personaId ? null : item.personaId
                          );
                        }
                      }}
                      className={`transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-400/80 ${
                        isFocused
                          ? 'bg-[var(--bg-elevated)]'
                          : 'hover:bg-[var(--bg-elevated)]/60'
                      } ${!item.enabled ? 'opacity-60' : ''}`}
                    >
                      {/* Persona & Mandate */}
                      <td className="py-2 pr-1.5">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            data-testid={`team-sync-toggle-${item.personaId}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleTogglePersonaEnabled(item.personaId);
                            }}
                            title={
                              item.enabled
                                ? `Mute ${item.personaId} from Chair Moggy quorum`
                                : `Enable ${item.personaId} in Chair Moggy quorum`
                            }
                            className={`w-4 h-4 shrink-0 rounded border flex items-center justify-center text-[10px] cursor-pointer ${
                              item.enabled
                                ? 'border-[#10B981] bg-[#10B981]/20 text-[#10B981]'
                                : 'border-[var(--border-subtle)] bg-[var(--bg-input)] text-[var(--text-muted)]'
                            }`}
                          >
                            {item.enabled ? '✓' : ''}
                          </button>
                          <div className="min-w-0">
                            <div className="font-semibold text-[var(--text-primary)] whitespace-nowrap">
                              {item.personaId}
                            </div>
                            <div className="text-[10px] text-[var(--text-muted)] truncate max-w-[96px]">
                              {item.roleTitle}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Model Selector & Performance Score */}
                      <td className="py-2 px-1" data-stop-row-click="">
                        <select
                          aria-label={`${item.personaId} assigned model`}
                          data-testid={`team-sync-model-select-${item.personaId}`}
                          value={item.modelId}
                          onChange={(e) =>
                            handleChangePersonaModel(
                              item.personaId,
                              e.target.value as CouncilModelId
                            )
                          }
                          className="max-w-[112px] px-1 py-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-input)] text-[10px] text-[var(--text-secondary)] focus:outline-none focus:border-[#10B981]"
                        >
                          {COUNCIL_MODEL_OPTIONS.filter(
                            (m) => m.id !== 'ensemble-frontier'
                          ).map((m) => (
                            <option key={m.id} value={m.id}>
                              {formatHonestModelLabel(m.shortName, false)}
                            </option>
                          ))}
                        </select>
                        <div
                          data-testid={`team-sync-model-perf-${item.personaId}`}
                          className="text-[10px] text-[var(--text-muted)] mt-1 tabular-nums whitespace-nowrap"
                        >
                          Perf{' '}
                          <span className="text-[var(--text-secondary)] font-semibold">
                            {computePersonaModelPerformanceScore(
                              item
                            ).modelPerformanceScore.toFixed(1)}
                          </span>{' '}
                          · {getRealAgentAccuracyPct(item.personaId).toFixed(1)}%
                        </div>
                      </td>

                      {/* Vote & Post-Fee Edge */}
                      <td className="py-2.5 px-1.5 text-right tabular-nums whitespace-nowrap">
                        <div
                          data-testid={`team-sync-vote-badge-${item.personaId}`}
                          className={`inline-block px-1.5 py-0.5 rounded text-[11px] font-semibold ${
                            !item.enabled
                              ? 'bg-[var(--bg-input)] text-[var(--text-muted)]'
                              : item.vote === 'YES'
                                ? 'bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/40'
                                : 'bg-[#EF4444]/15 text-[#EF4444] border border-[#EF4444]/40'
                          }`}
                        >
                          {item.enabled ? item.vote : 'MUTED'}
                        </div>
                        <div className="text-[10px] text-[var(--text-muted)] mt-0.5">
                          {item.postFeeEdgeCents >= 0
                            ? `+${item.postFeeEdgeCents.toFixed(1)}¢`
                            : `${item.postFeeEdgeCents.toFixed(1)}¢`}{' '}
                          · {item.confidenceScorePct}%
                        </div>
                      </td>

                      {/* Weight Slider */}
                      <td
                        className="py-2 px-1.5 whitespace-nowrap"
                        data-stop-row-click=""
                      >
                        <div className="flex items-center gap-1">
                          <input
                            type="range"
                            min={0.1}
                            max={3.0}
                            step={0.1}
                            disabled={!item.enabled}
                            aria-label={`${item.personaId} quorum weight`}
                            data-testid={`team-sync-weight-slider-${item.personaId}`}
                            value={item.rawWeight}
                            onChange={(e) =>
                              handleUpdatePersonaWeight(
                                item.personaId,
                                Number(e.target.value)
                              )
                            }
                            className="w-12 accent-[#10B981] cursor-pointer disabled:opacity-40"
                          />
                          <span
                            data-testid={`team-sync-weight-value-${item.personaId}`}
                            className="w-7 text-right font-semibold text-[var(--text-primary)] tabular-nums"
                          >
                            {item.rawWeight.toFixed(1)}x
                          </span>
                        </div>
                      </td>

                      {/* Weighted Influence Share % */}
                      <td className="py-2 px-1 text-right tabular-nums whitespace-nowrap">
                        <div
                          data-testid={`team-sync-influence-pct-${item.personaId}`}
                          className="font-semibold text-[var(--text-primary)]"
                        >
                          {item.weightedInfluencePct.toFixed(1)}%
                        </div>
                        <div className="w-11 ml-auto h-1.5 rounded-full bg-[var(--bg-input)] overflow-hidden mt-1 border border-[var(--border-subtle)]">
                          <div
                            style={{ width: `${item.weightedInfluencePct}%` }}
                            className={`h-full ${
                              !item.enabled
                                ? 'bg-[#6E6D68]'
                                : item.vote === 'YES'
                                  ? 'bg-[#10B981]'
                                  : 'bg-[#EF4444]'
                            }`}
                          />
                        </div>
                      </td>

                      {/* Quorum Alignment / Swing Status */}
                      <td className="py-2 pl-1 text-right whitespace-nowrap">
                        {item.alignmentStatus === 'PIVOTAL_SWING' && (
                          <span
                            data-testid={`team-sync-status-${item.personaId}`}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-[#10B981] bg-[#10B981]/15 text-[10px] font-semibold text-[#10B981]"
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            <span>PIVOTAL SWING</span>
                          </span>
                        )}
                        {item.alignmentStatus === 'ALIGNED' && (
                          <span
                            data-testid={`team-sync-status-${item.personaId}`}
                            className="inline-block px-2 py-0.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[10px] text-[var(--text-secondary)]"
                          >
                            ALIGNED
                          </span>
                        )}
                        {item.alignmentStatus === 'DISSENTING' && (
                          <span
                            data-testid={`team-sync-status-${item.personaId}`}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-[#EF4444]/40 bg-[#EF4444]/10 text-[10px] text-[#EF4444]"
                          >
                            <ShieldAlert className="w-3 h-3" />
                            <span>DISSENTING</span>
                          </span>
                        )}
                        {item.alignmentStatus === 'MUTED' && (
                          <span
                            data-testid={`team-sync-status-${item.personaId}`}
                            className="inline-block px-2 py-0.5 rounded border border-[var(--border-subtle)] text-[10px] text-[var(--text-muted)]"
                          >
                            MUTED
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr
                  data-testid="team-sync-influence-total-row"
                  className="border-t border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 text-xs font-semibold tabular-nums"
                >
                  <td colSpan={3} className="py-2.5 pr-3 text-[var(--text-secondary)]">
                    Normalized quorum pool ({quorumSummary.activeVoterCount}/6 active personas)
                  </td>
                  <td
                    data-testid="team-sync-total-active-weight"
                    className="py-2.5 px-3 text-right text-[var(--text-primary)]"
                  >
                    {quorumSummary.totalActiveWeight.toFixed(2)}x pool
                  </td>
                  <td
                    data-testid="team-sync-total-influence-pct"
                    className="py-2.5 px-2 text-right text-[#10B981]"
                  >
                    {totalNormalizedInfluencePct.toFixed(1)}%
                  </td>
                  <td className="py-2.5 pl-2 text-right text-[11px] text-[var(--text-secondary)]">
                    {quorumSummary.yesInfluenceSharePct.toFixed(1)}% YES / {quorumSummary.noInfluenceSharePct.toFixed(1)}% NO
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      </div>

      {/* Bottom Section: 6x6 Pairwise Consensus & Historical Agreement Matrix */}
      <div
        data-testid="team-sync-pairwise-matrix-card"
        className="krypt-card p-5 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Pairwise consensus &amp; historical agreement matrix (6 × 6 Council instincts)
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Cells report empirical agreement percentage across resolved 15m Kalshi outcomes combined with current vote alignment (LOCKSTEP &ge; 75% in emerald).
            </p>
          </div>
          <div className="text-xs text-[var(--text-muted)] tabular-nums">
            Mean pairwise agreement: <strong className="text-[var(--text-primary)]">{quorumSummary.meanPairwiseAgreementPct}%</strong>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table
            data-testid="team-sync-pairwise-matrix"
            className="w-full border-collapse text-xs tabular-nums"
          >
            <thead>
              <tr className="border-b border-[var(--border-subtle)] text-[11px] text-[var(--text-muted)]">
                <th className="py-2 pr-3 text-left font-medium">Persona</th>
                {COUNCIL_SIX_VOTING_PERSONAS.map((colId) => (
                  <th key={`col-${colId}`} className="py-2 px-2 text-center font-medium">
                    {colId}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {COUNCIL_SIX_VOTING_PERSONAS.map((rowId) => (
                <tr key={`row-${rowId}`}>
                  <td className="py-2.5 pr-3 font-semibold text-[var(--text-primary)]">
                    {rowId}
                  </td>
                  {COUNCIL_SIX_VOTING_PERSONAS.map((colId) => {
                    const cell = pairwiseMatrix[rowId]?.[colId] || {
                      agreementPct: 100,
                      sameVote: true,
                    };
                    const isDiagonal = rowId === colId;
                    return (
                      <td
                        key={`${rowId}-${colId}`}
                        data-testid={`team-sync-matrix-cell-${rowId}-${colId}`}
                        className="py-2 px-2 text-center"
                      >
                        <div
                          className={`py-1.5 px-2 rounded border text-[11px] ${
                            isDiagonal
                              ? 'border-[var(--border-subtle)] bg-[var(--bg-input)] text-[var(--text-muted)]'
                              : cell.sameVote && cell.agreementPct >= 75
                                ? 'border-[#10B981]/40 bg-[#10B981]/10 text-[#10B981] font-semibold'
                                : cell.sameVote
                                  ? 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                                  : 'border-[#EF4444]/30 bg-[#EF4444]/10 text-[#EF4444]'
                          }`}
                        >
                          {isDiagonal ? '100% · SELF' : `${cell.agreementPct}% · ${cell.sameVote ? 'SYNC' : 'SPLIT'}`}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      </FeatureGate>
    </section>
  );
};
