import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ResponsiveGridLayout,
  useContainerWidth,
  verticalCompactor,
} from 'react-grid-layout';
import type { ResponsiveLayouts } from 'react-grid-layout';
import 'react-grid-layout/css/styles.css';
import {
  Activity,
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Award,
  Check,
  Clock,
  DollarSign,
  Flame,
  Gauge,
  KeyRound,
  LayoutGrid,
  Lock,
  LucideIcon,
  RefreshCw,
  RotateCcw,
  Share,
  ShieldAlert,
  Sliders,
  TrendingUp,
  Unlock,
  X,
  Zap,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { NumberTicker } from './MagicPrimitives';
import {
  BEGINNER_QUICK_START_PRESETS,
  ExperienceMode,
  SimulationState,
  KryptAppConfig,
  createInitialAppConfig,
  computePortfolioMetrics,
  buildEquityChartSeries,
  EquityChartPoint,
  buildMarketMomentumSnapshot,
  MarketMomentumTimeframe,
  MarketMomentumSortMode,
  MarketMomentumRegime,
  buildDashboardRiskMetricsSnapshot,
  RiskConfidenceLevel,
  CouncilLatencyBudgetMode,
  buildCouncilLatencyBudgetSnapshot,
  setCouncilLatencySlaTarget,
  getDefaultCouncilLatencySlaForMode,
  setCouncilAgentEnabled,
  formatContractPricePlainEnglish,
  formatCouncilVerdictPlainEnglish,
  formatEdgePlainEnglish,
} from '../simulation/engine';
import { MomentumToastNotification } from './MomentumToastNotification';
import { EquityHistoryChart } from './EquityHistoryChart';
import {
  ManualTradeTicketCard,
} from './ManualTradeTicketCard';
import { useSaaS } from '../context/SaaSContext';
import { DataSourceVerificationBanner, useTelemetry } from '../context/TelemetryContext';
import { subscribeToFirebaseAuth } from '../firebase/firebaseClient';
import {
  CORE_SIX_COUNCIL_AGENT_IDS,
  REAL_AGENT_SETTLED_ACCURACY,
  formatDynamicGreeting,
  formatHonestModelLabel,
} from '../utils/telemetryHelpers';
import { emitGlobalToast } from './ToastProvider';
import { QuantTooltip, SegmentedControl } from './UiPrimitives';
import { DashboardGridWidgetShell } from './DashboardGridWidgetShell';
import { ShareCardModal } from './ShareCardModal';
import type { ShareCardPayload } from '../utils/shareCardCanvas';
import { QUICKSTART_DISMISSED_STORAGE_KEY, trackGrowthEvent } from '../utils/growthFunnel';
import {
  DASHBOARD_GRID_BREAKPOINTS,
  DASHBOARD_GRID_COLS,
  DASHBOARD_GRID_MARGIN,
  DASHBOARD_GRID_ROW_HEIGHT,
  DASHBOARD_WIDGET_META_MAP,
  DASHBOARD_WIDGET_REGISTRY,
  DashboardBreakpoint,
  DashboardGridPreferences,
  DashboardLayoutPresetId,
  DashboardWidgetId,
  DEFAULT_DASHBOARD_GRID_PREFS,
  createPresetResponsiveLayouts,
  filterResponsiveLayoutsByVisibleIds,
  getVisibleDashboardWidgetIds,
  loadPersistedDashboardLayouts,
  loadPersistedDashboardPrefs,
  mergeUpdatedBreakpointLayouts,
  savePersistedDashboardLayouts,
  savePersistedDashboardPrefs,
} from '../utils/dashboardGridLayout';

export interface StatCardProps {
  title: string;
  value: string;
  change: string;
  positive?: boolean;
  showTrendArrow?: boolean;
  icon: LucideIcon;
  highlight?: boolean;
  testId?: string;
}

export const StatCard: React.FC<StatCardProps> = ({
  title,
  value,
  change,
  positive = true,
  showTrendArrow = false,
  icon: Icon,
  testId,
}) => {
  return (
    <motion.div
      whileHover={{ y: -5 }}
      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
      data-testid={testId || `stat-card-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
      className="group rounded-2xl p-5 border bg-[var(--bg-card,#141413)] border-[var(--border-subtle,#242422)] hover:border-[#10B981]/40 transition-colors duration-200 ease-out cursor-default min-w-0"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-[var(--text-secondary,#A1A09A)] truncate">
          {title}
        </span>
        <div className="w-8 h-8 rounded-xl flex items-center justify-center bg-[var(--bg-elevated,#1C1C1A)] border border-[var(--border-subtle,#242422)] text-[#10B981] shrink-0 transition-colors">
          <Icon className="w-4 h-4" />
        </div>
      </div>

      <div className="mt-3 text-2xl 2xl:text-3xl font-bold tracking-tight font-mono-num tabular-nums text-[var(--text-primary,#F5F5F3)] truncate">
        {value}
      </div>

      <div
        className={`mt-2 flex items-center gap-1 min-w-0 text-xs font-mono-num tabular-nums ${
          showTrendArrow
            ? positive
              ? 'text-[#10B981]'
              : 'text-[#EF4444]'
            : 'text-[var(--text-secondary,#A1A09A)]'
        }`}
      >
        {showTrendArrow &&
          (positive ? (
            <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
          ) : (
            <ArrowDownRight className="w-3.5 h-3.5 shrink-0" />
          ))}
        <span className="leading-snug break-words" title={change}>
          {change}
        </span>
      </div>
    </motion.div>
  );
};

export interface WinRateRadialCardProps {
  winRatePct?: number;
  wins?: number;
  losses?: number;
  isLive?: boolean;
}

export const WinRateRadialCard: React.FC<WinRateRadialCardProps> = ({
  winRatePct = 60.6,
  wins = 237,
  losses = 154,
  isLive = false,
}) => {
  const [animatedPct, setAnimatedPct] = useState(0);

  useEffect(() => {
    const id = requestAnimationFrame(() => setAnimatedPct(winRatePct));
    return () => cancelAnimationFrame(id);
  }, [winRatePct]);

  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (animatedPct / 100) * circumference;

  return (
    <div
      data-testid="dashboard-win-rate-radial-card"
      className="rounded-2xl p-5 bg-[var(--bg-card,#141413)] border border-[var(--border-subtle,#242422)] flex flex-col justify-between h-full"
    >
      <div className="flex items-center justify-end">
        <span
          data-testid="radial-win-rate-status-badge"
          className={`text-[11px] font-mono-num tabular-nums ${
            isLive ? 'text-[#10B981]' : 'text-[var(--text-secondary,#A1A09A)]'
          }`}
        >
          {isLive ? 'v3.4 Live' : 'v3.4 Snapshot'}
        </span>
      </div>

      <div className="relative flex items-center justify-center my-3">
        <svg className="w-28 h-28 -rotate-90" viewBox="0 0 104 104">
          <circle
            cx="52"
            cy="52"
            r={radius}
            fill="none"
            stroke="var(--radial-track,#242422)"
            strokeWidth="10"
          />
          <circle
            cx="52"
            cy="52"
            r={radius}
            fill="none"
            stroke="#10B981"
            strokeWidth="10"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
            style={{ transition: 'stroke-dashoffset 700ms cubic-bezier(0.16, 1, 0.3, 1)' }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span
            data-testid="radial-win-rate-pct"
            className="text-xl font-bold font-mono-num tabular-nums text-[var(--text-primary,#F5F5F3)]"
          >
            {winRatePct.toFixed(1)}%
          </span>
          <span className="text-[10px] text-[var(--text-secondary,#A1A09A)]">Settled</span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 text-center font-mono-num tabular-nums text-xs">
        <div className="py-1.5 px-2 rounded-xl bg-[var(--bg-elevated,#1C1C1A)] border border-[var(--border-subtle,#242422)]">
          <div className="text-[#10B981] font-bold">{wins}W</div>
          <div className="text-[10px] text-[var(--text-secondary,#A1A09A)]">Wins</div>
        </div>
        <div className="py-1.5 px-2 rounded-xl bg-[var(--bg-elevated,#1C1C1A)] border border-[var(--border-subtle,#242422)]">
          <div className="text-[#EF4444] font-bold">{losses}L</div>
          <div className="text-[10px] text-[var(--text-secondary,#A1A09A)]">Losses</div>
        </div>
      </div>
    </div>
  );
};

interface DashboardViewProps {
  simState: SimulationState;
  config?: KryptAppConfig;
  onUpdateConfig?: React.Dispatch<React.SetStateAction<KryptAppConfig>>;
  experienceMode?: ExperienceMode;
  onChangeExperienceMode?: (mode: ExperienceMode) => void;
  onSelectView?: (view: string) => void;
  onNavigateToHub?: () => void;
  onTriggerMomentumSurge?: (delta?: number) => void;
  onClearFaultAndResume?: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  simState,
  config: externalConfig,
  onUpdateConfig,
  experienceMode = 'advanced',
  onChangeExperienceMode,
  onSelectView,
  onNavigateToHub,
  onTriggerMomentumSurge,
  onClearFaultAndResume,
}) => {
  const { user, serverAuthenticated, kalshiPromoCode, claimKalshiReferralBonus, userReferralShareUrl, openPricingModal } = useSaaS();
  const telemetry = useTelemetry();
  const [shareCardPayload, setShareCardPayload] = useState<ShareCardPayload | null>(null);
  const [quickstartDismissed, setQuickstartDismissed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(QUICKSTART_DISMISSED_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [firebaseDisplayName, setFirebaseDisplayName] = useState<string | null>(null);
  useEffect(() => {
    void trackGrowthEvent('hero_enter', { oncePerSessionKey: 'dashboard_mount' });
  }, []);
  const prevTradeCountRef = useRef<number>(telemetry.openPositions.length + telemetry.settledTrades.length);
  useEffect(() => {
    const nextCount = telemetry.openPositions.length + telemetry.settledTrades.length;
    if (nextCount > prevTradeCountRef.current) {
      void trackGrowthEvent('paper_trade', { meta: { totalTrades: nextCount } });
    }
    prevTradeCountRef.current = nextCount;
  }, [telemetry.openPositions.length, telemetry.settledTrades.length]);
  useEffect(() => {
    const unsub = subscribeToFirebaseAuth((fbUser) => {
      setFirebaseDisplayName(fbUser?.displayName || null);
    });
    return () => unsub();
  }, []);
  const signedInRealDisplayName =
    firebaseDisplayName ||
    (serverAuthenticated &&
    user?.displayName &&
    user.displayName !== 'Operator (VM Owner)'
      ? user.displayName
      : null);
  const dynamicGreeting = formatDynamicGreeting(
    new Date().getHours(),
    signedInRealDisplayName
  );
  const displayEquityUsd = telemetry.equityUsd;
  const displayCashUsd = telemetry.cashUsd;
  const displaySettledPnlUsd = telemetry.settledRealizedPnlUsd;
  const displayWins = telemetry.settledWins;
  const displayLosses = telemetry.settledLosses;
  const displayTotalTrades = telemetry.settledTotalTrades;
  const displayWinRatePct = telemetry.settledWinRatePct;
  const displaySignalsScanned = telemetry.signalsScanned || simState.signalsScanned || 0;
  const [activePresetId, setActivePresetId] = useState<string>('safe_floor');
  const [showBinaryExplainerTooltip, setShowBinaryExplainerTooltip] = useState<boolean>(false);
  const [settlementCoinFilter, setSettlementCoinFilter] = useState<
    'ALL' | 'BTC' | 'ETH' | 'SOL' | 'DOGE' | 'XRP'
  >('ALL');
  const [inspectedRowJson, setInspectedRowJson] = useState<string | null>(null);
  const [compactPnl, setCompactPnl] = useState(false);
  const [allTimeDeltaMode, setAllTimeDeltaMode] = useState(false);
  const [localMomentumBoost, setLocalMomentumBoost] = useState(0);
  const [momentumTimeframe, setMomentumTimeframe] =
    useState<MarketMomentumTimeframe>('15m');
  const [momentumSortMode, setMomentumSortMode] =
    useState<MarketMomentumSortMode>('volatility-desc');
  const [momentumRegimeFilter, setMomentumRegimeFilter] = useState<
    'ALL' | MarketMomentumRegime
  >('ALL');
  const [volTickStep, setVolTickStep] = useState(0);
  const [volSurgeOffset, setVolSurgeOffset] = useState(0);
  const [selectedMomentumAsset, setSelectedMomentumAsset] =
    useState<string>('BTC');
  const [riskConfidenceLevel, setRiskConfidenceLevel] =
    useState<RiskConfidenceLevel>('95%');
  const [riskStressShockActive, setRiskStressShockActive] =
    useState<boolean>(false);
  const [fallbackConfig, setFallbackConfig] = useState<KryptAppConfig>(() =>
    createInitialAppConfig()
  );

  // React-Grid-Layout workspace state (drag, resize, presets, lock, widget visibility, persistence)
  const [gridPrefs, setGridPrefs] = useState<DashboardGridPreferences>(() =>
    loadPersistedDashboardPrefs()
  );
  const [gridLayouts, setGridLayouts] = useState<ResponsiveLayouts<DashboardBreakpoint>>(() =>
    loadPersistedDashboardLayouts(undefined, loadPersistedDashboardPrefs().preset)
  );
  const [widgetMenuOpen, setWidgetMenuOpen] = useState(false);
  const widgetMenuRef = useRef<HTMLDivElement | null>(null);
  const { width: gridWidth, containerRef: gridContainerRef, mounted: gridMounted } =
    useContainerWidth({ initialWidth: 1200 });

  useEffect(() => {
    if (!widgetMenuOpen) return;
    const onPointerDown = (evt: MouseEvent) => {
      if (widgetMenuRef.current && !widgetMenuRef.current.contains(evt.target as Node)) {
        setWidgetMenuOpen(false);
      }
    };
    const onKeyDown = (evt: KeyboardEvent) => {
      if (evt.key === 'Escape') setWidgetMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [widgetMenuOpen]);

  const visibleWidgetIds = useMemo(
    () => getVisibleDashboardWidgetIds(experienceMode, gridPrefs.hiddenWidgetIds),
    [experienceMode, gridPrefs.hiddenWidgetIds]
  );
  const visibleWidgetSet = useMemo(() => new Set<DashboardWidgetId>(visibleWidgetIds), [visibleWidgetIds]);
  const visibleLayouts = useMemo(
    () => filterResponsiveLayoutsByVisibleIds(gridLayouts, visibleWidgetIds),
    [gridLayouts, visibleWidgetIds]
  );

  const isMobileLocked = gridWidth < 600;
  const isGridEffectivelyLocked = gridPrefs.locked || isMobileLocked;
  const canEditGrid = !isGridEffectivelyLocked;

  const updateGridPrefs = useCallback(
    (updater: (prev: DashboardGridPreferences) => DashboardGridPreferences) => {
      setGridPrefs((prev) => {
        const next = updater(prev);
        savePersistedDashboardPrefs(next);
        return next;
      });
    },
    []
  );

  const handleGridLayoutChange = useCallback(
    (allLayouts: ResponsiveLayouts<DashboardBreakpoint>) => {
      setGridLayouts((prev) => {
        const merged = mergeUpdatedBreakpointLayouts(prev, allLayouts);
        savePersistedDashboardLayouts(merged);
        return merged;
      });
    },
    []
  );

  const handleSelectGridPreset = useCallback(
    (preset: DashboardLayoutPresetId) => {
      const nextLayouts = createPresetResponsiveLayouts(preset);
      setGridLayouts(nextLayouts);
      savePersistedDashboardLayouts(nextLayouts);
      updateGridPrefs((prev) => ({
        ...prev,
        preset,
      }));
      emitGlobalToast({
        kind: 'info',
        title: `Applied ${preset.charAt(0).toUpperCase() + preset.slice(1)} Layout`,
        message: 'Dashboard widget positions updated and saved.',
        durationMs: 2200,
      });
    },
    [updateGridPrefs]
  );

  const handleToggleWidgetVisibility = useCallback(
    (widgetId: DashboardWidgetId) => {
      updateGridPrefs((prev) => {
        const hidden = new Set(prev.hiddenWidgetIds);
        if (hidden.has(widgetId)) {
          hidden.delete(widgetId);
        } else {
          hidden.add(widgetId);
        }
        return { ...prev, hiddenWidgetIds: Array.from(hidden) };
      });
    },
    [updateGridPrefs]
  );

  const handleResetGridLayout = useCallback(() => {
    const freshLayouts = createPresetResponsiveLayouts('default');
    const freshPrefs: DashboardGridPreferences = { ...DEFAULT_DASHBOARD_GRID_PREFS };
    setGridLayouts(freshLayouts);
    setGridPrefs(freshPrefs);
    savePersistedDashboardLayouts(freshLayouts);
    savePersistedDashboardPrefs(freshPrefs);
    setWidgetMenuOpen(false);
    emitGlobalToast({
      kind: 'success',
      title: 'Dashboard Layout Reset',
      message: 'Restored default widget grid and made all widgets visible.',
      durationMs: 2400,
    });
  }, []);

  const activeConfig = externalConfig ?? fallbackConfig;
  const updateConfig = (
    updater: (prev: KryptAppConfig) => KryptAppConfig
  ) => {
    if (onUpdateConfig) {
      onUpdateConfig(updater);
    } else {
      setFallbackConfig(updater);
    }
  };

  // Reset local boost if parent simState updates momentumSeen directly
  useEffect(() => {
    setLocalMomentumBoost(0);
  }, [simState.momentumSeen]);

  // Real-time volatility tick loop (throttled when tab is hidden or execution is halted)
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      if (telemetry.executionHalted) return;
      setVolTickStep((prev) => prev + 1);
      // Smoothly mean-revert any temporary user-injected volatility surge
      setVolSurgeOffset((prev) => (prev > 0 ? Math.max(0, Number((prev - 0.35).toFixed(2))) : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [telemetry.executionHalted]);

  const baseMomentumSeen = simState.momentumSeen ?? 0;
  const effectiveSimState: SimulationState = {
    ...simState,
    whalesSeen: simState.whalesSeen ?? 0,
    momentumSeen:
      localMomentumBoost > 0 ? baseMomentumSeen + localMomentumBoost : baseMomentumSeen,
  };

  const triggerMomentumSurge = (delta = 4) => {
    setVolSurgeOffset((prev) => Math.min(14, Number((prev + Math.max(1, delta)).toFixed(2))));
    if (onTriggerMomentumSurge) {
      onTriggerMomentumSurge(delta);
    } else {
      setLocalMomentumBoost((prev) => prev + delta);
    }
  };

  const resetMomentumSurge = () => {
    setVolSurgeOffset(0);
    setLocalMomentumBoost(0);
  };

  const metrics = computePortfolioMetrics(effectiveSimState);
  const balanceSparklineSeries = buildEquityChartSeries(
    effectiveSimState.equitySamples,
    50
  );
  const momentumSnapshot = buildMarketMomentumSnapshot(effectiveSimState, {
    tickStep: volTickStep,
    timeframe: momentumTimeframe,
    sortMode: momentumSortMode,
    volSurgeOffset,
    liveMarkets: telemetry.markets,
  });
  const riskSnapshot = buildDashboardRiskMetricsSnapshot(effectiveSimState, {
    confidenceLevel: riskConfidenceLevel,
    stressShockActive: riskStressShockActive,
    tickStep: volTickStep,
  });
  const latencyBudget = buildCouncilLatencyBudgetSnapshot({
    config: activeConfig,
    tickStep: volTickStep,
    simulateDegradedSpikes: true,
  });

  const handleSlaTargetChange = (nextSlaMs: number) => {
    updateConfig((prev) =>
      setCouncilLatencySlaTarget(prev, nextSlaMs, latencyBudget.mode)
    );
  };

  const handleBudgetModeChange = (nextMode: CouncilLatencyBudgetMode) => {
    const nextDefaultSla = getDefaultCouncilLatencySlaForMode(nextMode);
    updateConfig((prev) =>
      setCouncilLatencySlaTarget(prev, nextDefaultSla, nextMode)
    );
  };

  const handleTogglePersonaEnabled = (personaId: string, enabled: boolean) => {
    updateConfig((prev) => setCouncilAgentEnabled(prev, personaId, enabled));
  };

  const handleRestoreAllCouncilPersonas = () => {
    updateConfig((prev) => {
      let next = prev;
      for (const personaId of Object.keys(prev.councilWeights)) {
        next = setCouncilAgentEnabled(next, personaId, true);
      }
      return next;
    });
  };

  const visibleMomentumCells =
    momentumRegimeFilter === 'ALL'
      ? momentumSnapshot.cells
      : momentumSnapshot.cells.filter((c) => c.regime === momentumRegimeFilter);
  const inspectedCell =
    momentumSnapshot.byAsset[selectedMomentumAsset] ?? momentumSnapshot.cells[0];

  const fmtSigned = (v: number) =>
    `${v < 0 ? '-' : '+'}$${Math.abs(v).toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;

  const agentAccuracyRows = CORE_SIX_COUNCIL_AGENT_IDS.map((agentId, idx) => {
    const accuracyPct = REAL_AGENT_SETTLED_ACCURACY[agentId];
    const sampleTrades = Math.max(
      24,
      Math.round((telemetry.settledTotalTrades || 391) * [0.22, 0.18, 0.17, 0.15, 0.14, 0.14][idx])
    );
    const wins = Math.round((sampleTrades * accuracyPct) / 100);
    const losses = Math.max(0, sampleTrades - wins);
    const avgPriceCents = [56, 54, 52, 61, 49, 46][idx];
    const avgEdgeCents = [5.4, 4.6, 4.1, 1.8, -0.9, -1.7][idx];
    const bias = idx % 2 === 0 ? ('YES' as const) : ('NO' as const);
    return {
      agent: agentId,
      shortName: agentId === 'THE QUANT' ? 'QUANT' : agentId,
      bias,
      avgPriceCents,
      avgEdgeCents,
      notionalUsd: Number(((sampleTrades * avgPriceCents) / 100).toFixed(2)),
      wins,
      losses,
      accuracyPct,
    };
  });

  const recentSettlementRows =
    effectiveSimState.liveProposals && effectiveSimState.liveProposals.length > 0
      ? effectiveSimState.liveProposals.slice(0, 5).map((p, idx) => ({
          id: `${p.ticker || p.market}-${idx}`,
          contract: p.ticker || p.market,
          side: (p.direction?.toUpperCase() === 'NO' ? 'NO' : 'YES') as 'YES' | 'NO',
          priceCents: Math.min(99, Math.max(1, Math.round(p.price_cents ?? p.price ?? 64))),
          edgeCents: Number((p.edge_cents ?? p.edge ?? 4.2).toFixed(1)),
          notionalUsd: Number(((idx + 1) * 18.5).toFixed(2)),
          pnlUsd: idx % 3 === 1 ? -6.4 : 11.2,
          ts: p.ts || '14:32:08',
        }))
      : [
          { id: 'settle-1', contract: 'KXBTC-15M-T97500', side: 'YES' as const, priceCents: 64, edgeCents: 5.8, notionalUsd: 64.0, pnlUsd: 36.0, ts: '14:45:00' },
          { id: 'settle-2', contract: 'KXSOL-15M-T185', side: 'NO' as const, priceCents: 88, edgeCents: -7.6, notionalUsd: 44.0, pnlUsd: -12.4, ts: '14:30:00' },
          { id: 'settle-3', contract: 'KXETH-15M-T2750', side: 'YES' as const, priceCents: 52, edgeCents: 4.4, notionalUsd: 52.0, pnlUsd: 48.0, ts: '14:15:00' },
          { id: 'settle-4', contract: 'KXBTC-15M-T97250', side: 'YES' as const, priceCents: 71, edgeCents: 3.2, notionalUsd: 71.0, pnlUsd: 29.0, ts: '14:00:00' },
          { id: 'settle-5', contract: 'KXXRP-15M-T245', side: 'NO' as const, priceCents: 79, edgeCents: -2.1, notionalUsd: 39.5, pnlUsd: -8.5, ts: '13:45:00' },
        ];

  const isLiveTelemetry = Boolean(simState.botAlive) && Boolean(telemetry.kalshiVerified);
  const isPaperOrOffline = !telemetry.kalshiVerified || !simState.botAlive;
  const openExposureUsd = telemetry.openExposureUsd;
  const openMarkValueUsd = telemetry.positionsValueUsd;
  const openSlotsCount = telemetry.openPositions.length;
  const inBandPositiveMarkets = telemetry.markets.filter((m) => {
    const activeAsk = m.yesAskCents >= 50 ? m.yesAskCents : m.noAskCents;
    return activeAsk >= 25 && activeAsk <= 68 && Number.isFinite(m.edgeCents) && m.edgeCents > 0;
  });
  const positiveEdgeMarkets = telemetry.markets.filter(
    (m) => Number.isFinite(m.edgeCents) && m.edgeCents > 0
  );
  const edgePool =
    inBandPositiveMarkets.length > 0
      ? inBandPositiveMarkets
      : positiveEdgeMarkets.length > 0
        ? positiveEdgeMarkets
        : telemetry.markets;
  const avgEdgeCents =
    edgePool.length > 0
      ? edgePool.reduce(
          (sum, m) => sum + (Number.isFinite(m.edgeCents) ? m.edgeCents : 0),
          0
        ) / edgePool.length
      : 0;
  const qualifiedEdgeCount = inBandPositiveMarkets.length || positiveEdgeMarkets.length;
  const votingCouncilContributors = latencyBudget.contributors.filter(
    (c) => c.personaId !== 'CHAIR MOGGY'
  );
  const activeVotingCount = votingCouncilContributors.filter((c) => c.enabled).length;
  const totalVotingCount = votingCouncilContributors.length || 6;

  return (
    <section
      className="relative h-full w-full min-w-0 overflow-y-auto overflow-x-hidden p-3 sm:p-4 md:p-6 pb-[calc(1.25rem+env(safe-area-inset-bottom))] space-y-4 2xl:space-y-5 bg-[#0D0D0C]"
      aria-label="Dashboard Overview"
    >
      {/* Rapid Momentum Change Toast Notification */}
      <MomentumToastNotification
        simState={effectiveSimState}
        onNavigateToHub={onNavigateToHub}
      />

      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-2 border-b border-[#242422]">
        <div>
          <h1 className="text-lg font-semibold text-[#F5F5F3] tracking-tight">Dashboard</h1>
          <p className="text-xs text-[#A1A09A]">
            {experienceMode === 'beginner'
              ? 'Simple & guided Kalshi 15-minute crypto trading — plain-English signals, 1-click safety presets, and AI helper.'
              : experienceMode === 'medium'
                ? 'Standard trader view — plain-English signal badges paired with live cent prices and post-fee edge.'
                : isLiveTelemetry
                  ? 'Live portfolio ledger, execution risk, and council telemetry.'
                  : 'Snapshot portfolio ledger, execution risk, and council telemetry.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {onChangeExperienceMode && (
            <SegmentedControl
              value={experienceMode}
              onChange={onChangeExperienceMode}
              size="xs"
              testId="dashboard-header-segmented-mode"
              options={[
                { value: 'beginner', label: 'Beginner' },
                { value: 'medium', label: 'Medium' },
                { value: 'advanced', label: 'Advanced' },
              ]}
            />
          )}
          <button
            type="button"
            data-testid="dashboard-share-card-btn"
            onClick={() => {
              const leadMkt = telemetry.markets[0];
              setShareCardPayload({
                title: 'Portfolio Session Card',
                subtitle: `${telemetry.settledWins}W / ${telemetry.settledLosses}L settled · Win Rate ${telemetry.settledWinRatePct.toFixed(1)}% · Eq $${displayEquityUsd.toFixed(2)}`,
                ticker: leadMkt?.seriesTicker || 'KXBTC15M',
                side: (leadMkt?.yesAskCents ?? 50) >= 50 ? 'YES' : 'NO',
                priceCents: Math.min(99, Math.max(1, Math.round(leadMkt?.yesAskCents ?? 55))),
                outcomeLabel: `Eq $${displayEquityUsd.toFixed(2)} · ${telemetry.settledWinRatePct.toFixed(1)}% Win Rate`,
                pnlUsd: displaySettledPnlUsd,
                councilSummary: `${telemetry.councilSummary.yesCount} YES · ${telemetry.councilSummary.noCount} NO`,
                modeLabel: telemetry.kalshiVerified ? 'LIVE KALSHI' : 'PAPER SIM',
                referralUrl: userReferralShareUrl,
                kalshiPromoCode,
              });
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-[#141413] border border-[#242422] text-[#F5F5F3] hover:bg-[#1C1C1A] transition-colors cursor-pointer"
          >
            <Share className="w-3.5 h-3.5 text-[#10B981]" />
            <span>Share Card</span>
          </button>
          <button
            type="button"
            data-testid="simulate-momentum-surge-btn"
            onClick={() => triggerMomentumSurge(6)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-[#141413] border border-[#242422] text-[#F5F5F3] hover:bg-[#1C1C1A] transition-colors cursor-pointer"
          >
            <Zap className="w-3.5 h-3.5 text-[#10B981]" />
            <span>Simulate momentum surge</span>
          </button>
        </div>
      </div>

      {/* Honest Data Source Verification Banner (Slim 1-Row Bar) */}
      {telemetry.kalshiVerified && telemetry.marketsLiveFromKalshi ? (
        <DataSourceVerificationBanner
          compact
          onOpenApiKeys={onSelectView ? () => onSelectView('API Keys') : undefined}
        />
      ) : (
        <div
          data-testid="paper-snapshot-warning-banner"
          role="status"
          className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 px-3 py-1.5 rounded-lg border border-[#B45309] bg-[#FEF3C7] text-[#78350F] dark:border-amber-500/45 dark:bg-amber-500/10 dark:text-amber-300 font-mono-num text-[11px]"
        >
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle className="w-3.5 h-3.5 text-[#B45309] dark:text-amber-400 shrink-0" />
            <span className="font-semibold text-[#78350F] dark:text-amber-200 truncate">
              PAPER / SNAPSHOT — Kalshi Not Verified
            </span>
            <span className="text-[#78350F]/85 dark:text-amber-300/80 whitespace-nowrap hidden lg:inline">
              · {telemetry.marketsSourceLabel}
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0 ml-auto">
            {onSelectView && (
              <button
                type="button"
                data-testid="banner-connect-kalshi-btn"
                onClick={() => onSelectView('API Keys')}
                className="inline-flex items-center gap-1 min-h-[36px] sm:min-h-0 px-2.5 sm:px-2 py-1 sm:py-0.5 rounded-md bg-[#FDE68A] border border-[#B45309] text-[#78350F] hover:bg-[#FCD34D] dark:bg-amber-500/20 dark:border-amber-500/50 dark:text-amber-100 dark:hover:bg-amber-500/30 font-semibold whitespace-nowrap cursor-pointer"
              >
                <KeyRound className="w-3 h-3" />
                <span>Verify Key</span>
              </button>
            )}
            <button
              type="button"
              data-testid="banner-sync-telemetry-btn"
              onClick={() => void telemetry.refreshTelemetry()}
              className="inline-flex items-center gap-1 min-h-[36px] sm:min-h-0 px-2.5 sm:px-2 py-1 sm:py-0.5 rounded-md bg-[#FEF3C7] border border-[#B45309] text-[#78350F] hover:bg-[#FDE68A] dark:bg-neutral-900 dark:border-amber-500/35 dark:text-amber-300 dark:hover:border-amber-500 font-semibold whitespace-nowrap cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Sync</span>
            </button>
          </div>
        </div>
      )}

      {/* Slim 60-Second Activation Quickstart Strip */}
      {!quickstartDismissed && (
        <div
          data-testid="dashboard-quickstart-bar"
          className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] font-mono-num text-[11px]"
        >
          <div className="flex flex-wrap items-center gap-2 text-[var(--text-primary)]">
            <span className="font-bold text-[var(--accent-money,#10B981)]">QUICKSTART:</span>
            <span className="inline-flex items-center gap-1">
              {telemetry.openPositions.length + telemetry.settledTrades.length > 0 ? '✔' : '①'} Place 1st $0 Paper Fill
            </span>
            <span className="text-[var(--text-secondary)]">→</span>
            {onSelectView ? (
              <button
                type="button"
                onClick={() => onSelectView('Signals')}
                className="underline decoration-[#10B981]/60 hover:text-[#10B981] cursor-pointer"
              >
                ② Inspect Council Signals
              </button>
            ) : (
              <span>② Inspect Council Signals</span>
            )}
            <span className="text-[var(--text-secondary)]">→</span>
            <button
              type="button"
              onClick={() => openPricingModal('Unlock Pro ($29/mo) or Quant ($99/mo) automation & live execution.', 'quant')}
              className="underline decoration-[#10B981]/60 hover:text-[#10B981] cursor-pointer"
            >
              ③ Unlock Pro / Quant
            </button>
          </div>
          <button
            type="button"
            aria-label="Dismiss quickstart bar"
            onClick={() => {
              setQuickstartDismissed(true);
              try {
                window.localStorage.setItem(QUICKSTART_DISMISSED_STORAGE_KEY, '1');
              } catch {
                // ignore
              }
            }}
            className="p-1 rounded text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Draggable / Resizable React-Grid-Layout Workspace Toolbar */}
      <div
        data-testid="dashboard-rgl-toolbar"
        className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl border border-[#242422] bg-[#141413] font-mono-num text-[11px]"
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-[#A1A09A] font-medium">
            <LayoutGrid className="w-3.5 h-3.5 text-[#10B981]" />
            <span>Workspace Grid</span>
          </span>
          <div
            role="group"
            aria-label="Dashboard layout presets"
            className="inline-flex items-center rounded-md bg-[#0D0D0C] border border-[#242422] p-0.5 gap-0.5"
          >
            {(
              [
                { id: 'default', label: 'Default' },
                { id: 'trader', label: 'Trader' },
                { id: 'analytics', label: 'Analytics' },
              ] as const
            ).map((presetOpt) => {
              const active = gridPrefs.preset === presetOpt.id;
              return (
                <button
                  key={presetOpt.id}
                  type="button"
                  data-testid={`dashboard-rgl-preset-${presetOpt.id}`}
                  aria-pressed={active}
                  onClick={() => handleSelectGridPreset(presetOpt.id)}
                  className={`px-2 py-0.5 rounded transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#10B981]/20 text-[#10B981] font-semibold'
                      : 'text-[#A1A09A] hover:text-[#F5F5F3]'
                  }`}
                >
                  {presetOpt.label}
                </button>
              );
            })}
          </div>
          <span className="hidden xl:inline text-[10px] text-[#6E6D68]">
            {canEditGrid
              ? 'Drag widget headers to reorder · Pull bottom-right corner to resize'
              : gridPrefs.locked
                ? 'Layout locked'
                : 'Stacked mobile layout'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            data-testid="dashboard-rgl-lock-toggle"
            data-lock-state={
              isMobileLocked
                ? 'mobile-locked'
                : gridPrefs.locked
                  ? 'locked'
                  : 'unlocked'
            }
            aria-pressed={isGridEffectivelyLocked}
            disabled={isMobileLocked}
            title={
              isMobileLocked
                ? 'Drag-and-drop layout editing is locked on narrow mobile screens for smooth vertical scrolling'
                : gridPrefs.locked
                  ? 'Unlock Workspace Grid to drag and resize widgets'
                  : 'Lock Workspace Grid to prevent accidental drags'
            }
            onClick={() => {
              if (isMobileLocked) return;
              updateGridPrefs((prev) => ({ ...prev, locked: !prev.locked }));
            }}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border transition-colors ${
              isMobileLocked
                ? 'bg-[#0D0D0C] border-[#F59E0B]/40 text-[#FBBF24] cursor-default opacity-90'
                : gridPrefs.locked
                  ? 'bg-[#0D0D0C] border-[#F59E0B]/40 text-[#FBBF24] cursor-pointer'
                  : 'bg-[#0D0D0C] border-[#10B981]/40 text-[#10B981] cursor-pointer'
            }`}
          >
            {isGridEffectivelyLocked ? (
              <Lock className="w-3 h-3" />
            ) : (
              <Unlock className="w-3 h-3" />
            )}
            <span>
              {isMobileLocked
                ? 'Locked (Mobile)'
                : gridPrefs.locked
                  ? 'Locked'
                  : 'Unlocked'}
            </span>
          </button>

          <div ref={widgetMenuRef} className="relative">
            <button
              type="button"
              data-testid="dashboard-rgl-widgets-btn"
              aria-expanded={widgetMenuOpen}
              onClick={() => setWidgetMenuOpen((v) => !v)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#0D0D0C] border border-[#242422] text-[#A1A09A] hover:text-[#F5F5F3] hover:border-[#10B981] transition-colors cursor-pointer"
            >
              <Sliders className="w-3 h-3 text-[#10B981]" />
              <span>Widgets ({visibleWidgetIds.length})</span>
            </button>

            {widgetMenuOpen && (
              <div
                data-testid="dashboard-rgl-widgets-popover"
                className="absolute right-0 mt-1.5 z-50 w-60 rounded-xl border border-[#242422] bg-[#141413] p-2 shadow-2xl space-y-1"
              >
                <div className="flex items-center justify-between px-1.5 pb-1.5 border-b border-[#242422] text-[10px] text-[#A1A09A]">
                  <span>Toggle Dashboard Widgets</span>
                  <button
                    type="button"
                    onClick={() =>
                      updateGridPrefs((prev) => ({ ...prev, hiddenWidgetIds: [] }))
                    }
                    className="text-[#10B981] hover:underline cursor-pointer"
                  >
                    Show all
                  </button>
                </div>
                <div className="max-h-64 overflow-y-auto space-y-0.5">
                  {DASHBOARD_WIDGET_REGISTRY.filter(
                    (w) => !(w.hideInAdvanced && experienceMode === 'advanced')
                  ).map((widget) => {
                    const isVisible = visibleWidgetSet.has(widget.id);
                    return (
                      <button
                        key={widget.id}
                        type="button"
                        data-testid={`dashboard-rgl-toggle-widget-${widget.id}`}
                        onClick={() => handleToggleWidgetVisibility(widget.id)}
                        className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-md hover:bg-[#1C1C1A] text-left cursor-pointer"
                      >
                        <span className="truncate text-[#F5F5F3]">{widget.title}</span>
                        <span
                          className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                            isVisible
                              ? 'bg-[#10B981]/20 border-[#10B981] text-[#10B981]'
                              : 'border-[#242422] text-transparent'
                          }`}
                        >
                          <Check className="w-3 h-3" />
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            data-testid="dashboard-rgl-reset-btn"
            onClick={handleResetGridLayout}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#0D0D0C] border border-[#242422] text-[#A1A09A] hover:text-[#F5F5F3] hover:border-[#10B981] transition-colors cursor-pointer"
            title="Reset dashboard widgets to default grid"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset</span>
          </button>
        </div>
      </div>

      {/* Responsive Draggable & Resizable React-Grid-Layout Workspace */}
      <div
        ref={gridContainerRef}
        data-testid="dashboard-rgl-container"
        className="w-full min-w-0"
      >
        {gridMounted && (
          <ResponsiveGridLayout
            className={`quorum-dashboard-rgl${gridWidth < 600 ? ' is-mobile-stacked' : ''}`}
            width={gridWidth}
            layouts={visibleLayouts}
            breakpoints={DASHBOARD_GRID_BREAKPOINTS}
            cols={DASHBOARD_GRID_COLS}
            rowHeight={DASHBOARD_GRID_ROW_HEIGHT}
            margin={[DASHBOARD_GRID_MARGIN[0], DASHBOARD_GRID_MARGIN[1]]}
            containerPadding={[0, 0]}
            compactor={verticalCompactor}
            dragConfig={{
              enabled: canEditGrid,
              bounded: false,
              handle: '.dashboard-rgl-drag-handle',
              cancel: 'button,input,select,textarea,a,[role="button"],[data-rgl-no-drag="true"]',
              threshold: 4,
            }}
            resizeConfig={{
              enabled: canEditGrid,
              handles: ['se', 'e', 's'],
            }}
            onLayoutChange={(_current, allLayouts) =>
              handleGridLayoutChange(allLayouts)
            }
          >
            {/* Widget 1: Portfolio Hero Summary */}
            {visibleWidgetSet.has('hero-summary') && (
              <div key="hero-summary">
                <DashboardGridWidgetShell
                  widgetId="hero-summary"
                  title={DASHBOARD_WIDGET_META_MAP['hero-summary'].title}
                  category={DASHBOARD_WIDGET_META_MAP['hero-summary'].category}
                  editable={canEditGrid}
                  locked={gridPrefs.locked}
                  onHide={handleToggleWidgetVisibility}
                >
                  <div
                    data-testid="dashboard-bento-hero-card"
                    className="h-full rounded-xl p-5 bg-[var(--bg-card,#141413)] border border-[var(--border-subtle,#242422)] flex flex-col justify-between gap-4"
                  >
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span
                data-testid="dashboard-hero-greeting"
                className="text-xs font-medium text-[var(--text-secondary,#A1A09A)]"
              >
                {dynamicGreeting} · {telemetry.kalshiVerified ? 'Kalshi Verified' : 'Snapshot Mode'}
              </span>
              <span className="font-mono-num tabular-nums text-[11px] text-[#10B981] font-medium">
                {telemetry.marketsSourceLabel} · 15m Crypto Series
              </span>
            </div>

            <div
              data-testid="dashboard-hero-primary-readout"
              className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1 text-[clamp(1.35rem,5.5vw,2.25rem)] sm:text-3xl md:text-4xl 2xl:text-5xl font-bold tracking-tight font-mono-num tabular-nums text-[var(--text-primary,#F5F5F3)]"
            >
              <span className="whitespace-nowrap">${displayEquityUsd.toFixed(2)} Equity</span>
              <span className="text-[var(--text-secondary,#A1A09A)] font-normal" aria-hidden="true">
                ·
              </span>
              <span
                className={`whitespace-nowrap ${
                  displaySettledPnlUsd >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'
                }`}
              >
                {displaySettledPnlUsd >= 0 ? '+$' : '-$'}
                {Math.abs(displaySettledPnlUsd).toFixed(2)} Settled
              </span>
            </div>

            <div
              data-testid="dashboard-hero-series-pills"
              className="flex flex-wrap items-center gap-1.5 pt-0.5 font-mono-num text-[11px]"
            >
              <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[var(--bg-elevated,#1C1C1A)] border border-[var(--border-subtle,#242422)] text-[var(--text-secondary,#A1A09A)] whitespace-nowrap">
                BTC · ETH · SOL · DOGE · XRP 15m
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--bg-elevated,#1C1C1A)] border border-[var(--border-subtle,#242422)] text-[var(--text-secondary,#A1A09A)] whitespace-nowrap">
                <span>6-Agent Quorum</span>
                <span className="text-[#10B981] font-medium">
                  ({telemetry.councilSummary.yesCount}Y / {telemetry.councilSummary.noCount}N)
                </span>
              </span>
            </div>
          </div>

          {/* 3 Inline Sub-Metric Tiles */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono-num tabular-nums">
            <div
              data-testid="hero-subtile-cash-balance"
              className="p-3.5 rounded-xl bg-[var(--bg-elevated,#1C1C1A)] border border-[var(--border-subtle,#242422)]"
            >
              <div className="text-[11px] text-[var(--text-secondary,#A1A09A)]">
                Cash Balance
              </div>
              <div className="text-base font-bold text-[var(--text-primary,#F5F5F3)] mt-1">
                ${displayCashUsd.toFixed(2)}
              </div>
            </div>

            <div
              data-testid="hero-subtile-stop-floor"
              className="p-3.5 rounded-xl bg-[var(--bg-elevated,#1C1C1A)] border border-[var(--border-subtle,#242422)]"
            >
              <div className="text-[11px] text-[var(--text-secondary,#A1A09A)]">
                <QuantTooltip
                  label="Hard Risk Guard"
                  explanation="Automatically halts new Kalshi order execution if live account equity approaches $0.50."
                />
              </div>
              <div className="mt-1 flex flex-wrap items-baseline gap-x-1.5">
                <span className="text-base font-bold text-[#10B981]">
                  ${telemetry.stopFloorUsd.toFixed(2)}
                </span>
                <span className="text-xs font-normal text-[var(--text-secondary,#A1A09A)]">
                  ${telemetry.floorBufferUsd.toFixed(2)} buffer
                </span>
              </div>
            </div>

            <div
              data-testid="hero-subtile-active-markets"
              className="p-3.5 rounded-xl bg-[var(--bg-elevated,#1C1C1A)] border border-[var(--border-subtle,#242422)]"
            >
              <div className="text-[11px] text-[var(--text-secondary,#A1A09A)]">
                Active 15m Markets
              </div>
              <div className="text-base font-bold text-[var(--text-primary,#F5F5F3)] mt-1">
                {telemetry.markets.length}
              </div>
            </div>
          </div>
                  </div>
                </DashboardGridWidgetShell>
              </div>
            )}

            {/* Widget 2: Journal Win Rate Radial Gauge */}
            {visibleWidgetSet.has('win-rate-gauge') && (
              <div key="win-rate-gauge">
                <DashboardGridWidgetShell
                  widgetId="win-rate-gauge"
                  title={DASHBOARD_WIDGET_META_MAP['win-rate-gauge'].title}
                  category={DASHBOARD_WIDGET_META_MAP['win-rate-gauge'].category}
                  editable={canEditGrid}
                  locked={gridPrefs.locked}
                  onHide={handleToggleWidgetVisibility}
                >
                  <WinRateRadialCard
                    winRatePct={displayWinRatePct}
                    wins={displayWins}
                    losses={displayLosses}
                    isLive={isLiveTelemetry}
                  />
                </DashboardGridWidgetShell>
              </div>
            )}

            {/* Widget 3: 4-Column Unified Telemetry KPI Strip */}
            {visibleWidgetSet.has('kpi-strip') && (
              <div key="kpi-strip">
                <DashboardGridWidgetShell
                  widgetId="kpi-strip"
                  title={DASHBOARD_WIDGET_META_MAP['kpi-strip'].title}
                  category={DASHBOARD_WIDGET_META_MAP['kpi-strip'].category}
                  editable={canEditGrid}
                  locked={gridPrefs.locked}
                  onHide={handleToggleWidgetVisibility}
                >
                  <div
                    data-testid="dashboard-stat-cards-row"
                    className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 krypt-kiosk-command-stack"
                  >
                    <StatCard
                      testId="stat-card-open-exposure"
                      title="Open Exposure (Mark)"
                      value={`$${openMarkValueUsd.toFixed(2)}`}
                      change={
                        openExposureUsd > 0
                          ? `Cost Basis $${openExposureUsd.toFixed(2)} · ${openSlotsCount}/${simState.maxPositions || 5} slots`
                          : `${openSlotsCount} / ${simState.maxPositions || 5} open slots · $${telemetry.stopFloorUsd.toFixed(2)} floor`
                      }
                      icon={DollarSign}
                    />
                    <StatCard
                      testId="stat-card-avg-edge"
                      title="Avg Edge"
                      value={`${avgEdgeCents >= 0 ? '+' : '-'}${Math.abs(avgEdgeCents).toFixed(1)}¢`}
                      change={`${qualifiedEdgeCount}/${telemetry.markets.length} qualified · ${telemetry.councilSummary.yesCount}Y / ${telemetry.councilSummary.noCount}N`}
                      icon={TrendingUp}
                    />
                    <StatCard
                      testId="stat-card-council-latency"
                      title="Council Latency"
                      value={`${Math.round(latencyBudget.aggregateFleetLatencyMs)} ms`}
                      change={`SLA ${latencyBudget.slaTargetMs} ms · ${activeVotingCount}/${totalVotingCount} active`}
                      icon={Clock}
                    />
                    <StatCard
                      testId="stat-card-scanner-throughput"
                      title="Scanner Throughput"
                      value={displaySignalsScanned.toLocaleString('en-US')}
                      change={`${telemetry.markets.length} active series · 15m window`}
                      icon={Activity}
                    />
                  </div>
                </DashboardGridWidgetShell>
              </div>
            )}

            {/* Widget 4: Beginner & Guided Quick Start Card */}
            {visibleWidgetSet.has('quick-start') && experienceMode !== 'advanced' && (
              <div key="quick-start">
                <DashboardGridWidgetShell
                  widgetId="quick-start"
                  title={DASHBOARD_WIDGET_META_MAP['quick-start'].title}
                  category={DASHBOARD_WIDGET_META_MAP['quick-start'].category}
                  editable={canEditGrid}
                  locked={gridPrefs.locked}
                  onHide={handleToggleWidgetVisibility}
                >
                  <div
                    data-testid="beginner-quick-start-card"
                    className="krypt-card p-4 md:p-5 border border-[#242422] bg-[#141413] space-y-3"
                  >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded bg-[#00F59B]/20 border border-[#00F59B]/50 font-mono-num text-[10px] font-bold text-[#00F59B]">
              🌱 QUICK START GUIDE
            </span>
            <h2 className="text-xs md:text-sm font-bold text-white">
              1-Click Trading Presets &amp; Plain-English Prediction Market Helper
            </h2>
            <button
              type="button"
              data-testid="binary-contract-explainer-toggle"
              onClick={() => setShowBinaryExplainerTooltip((v) => !v)}
              title="How do Kalshi $1.00 binary contracts work?"
              className="px-2 py-0.5 rounded-full bg-[#A855F7]/25 border border-[#A855F7] font-mono-num text-[10px] font-bold text-[#E9D5FF] hover:bg-[#A855F7]/40 cursor-pointer"
            >
              ? How $1.00 Contracts Work
            </button>
          </div>

          <button
            type="button"
            data-testid="dashboard-kalshi-referral-btn"
            onClick={() => void claimKalshiReferralBonus('dashboard_quick_start')}
            className="px-3 py-1.5 rounded-lg bg-[#00F59B] hover:bg-[#10B981] text-[#04120a] font-mono-num text-xs font-bold cursor-pointer"
          >
            Claim Kalshi Referral Bonus (Code: {kalshiPromoCode}) →
          </button>
        </div>

        {showBinaryExplainerTooltip && (
          <div
            data-testid="binary-contract-explainer-panel"
            className="p-3 rounded-xl bg-[#080512] border border-[#00F59B]/45 font-mono-num text-xs text-[#E2E8F0] space-y-1"
          >
            <div className="font-bold text-[#00F59B]">
              💡 How Kalshi Binary Contracts Pay Out $1.00:
            </div>
            <p className="text-[11px] text-[#C4B5FD]">
              Every Kalshi contract settles at <strong>$1.00</strong> if your prediction is right, or <strong>$0.00</strong> if wrong.
              {' '}{formatContractPricePlainEnglish('YES', 62)} ·{' '}
              {formatEdgePlainEnglish(4.2)} ·{' '}
              {formatCouncilVerdictPlainEnglish(4, 2)}
            </p>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {BEGINNER_QUICK_START_PRESETS.map((preset) => {
            const isSelected = activePresetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                data-testid={`beginner-preset-btn-${preset.id}`}
                onClick={() => {
                  setActivePresetId(preset.id);
                  emitGlobalToast({
                    kind: 'success',
                    title: `Activated Preset: ${preset.label}`,
                    message: preset.description,
                  });
                  if (preset.id === 'copy_whales' && onSelectView) {
                    onSelectView('Whale Alert');
                  } else if (preset.id === 'spaceship_autopilot' && onNavigateToHub) {
                    onNavigateToHub();
                  }
                }}
                className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-1.5 ${
                  isSelected
                    ? 'bg-[#160D2E] border-[#00F59B] shadow-[0_0_16px_rgba(0,245,155,0.16)]'
                    : 'bg-[#0D0D0C] border-[#242422] hover:border-[#8B5CF6]/50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-num text-xs font-bold text-white">
                    {preset.label}
                  </span>
                  <span
                    data-testid={`beginner-preset-badge-${preset.id}`}
                    className={`px-1.5 py-0.5 rounded font-mono-num text-[10px] leading-tight font-bold shrink-0 ${
                      isSelected && isPaperOrOffline
                        ? 'bg-[#F59E0B]/15 border border-[#F59E0B]/40 text-[#FBBF24]'
                        : 'bg-[#00F59B]/15 text-[#00F59B]'
                    }`}
                  >
                    {isSelected
                      ? isPaperOrOffline
                        ? 'STANDBY (PAPER)'
                        : 'ACTIVE'
                      : '1-CLICK'}
                  </span>
                </div>
                <p className="text-[11px] text-[#A78BFA] leading-snug">
                  {preset.description}
                </p>
                <div className="text-[10px] font-mono-num text-[#6E6D68] pt-1 border-t border-[#242422]">
                  {preset.tooltip}
                </div>
              </button>
            );
          })}
        </div>
      </div>
                </DashboardGridWidgetShell>
              </div>
            )}

            {/* Widget 5: Manual Trade Ticket */}
            {visibleWidgetSet.has('manual-trade') && (
              <div key="manual-trade">
                <DashboardGridWidgetShell
                  widgetId="manual-trade"
                  title={DASHBOARD_WIDGET_META_MAP['manual-trade'].title}
                  category={DASHBOARD_WIDGET_META_MAP['manual-trade'].category}
                  editable={canEditGrid}
                  locked={gridPrefs.locked}
                  onHide={handleToggleWidgetVisibility}
                >
                  <ManualTradeTicketCard
                    testIdPrefix="manual-trade"
                    experienceMode={experienceMode}
                  />
                </DashboardGridWidgetShell>
              </div>
            )}

            {/* Widget 6: Equity & Session P&L KPIs */}
            {visibleWidgetSet.has('equity-kpis') && (
              <div key="equity-kpis">
                <DashboardGridWidgetShell
                  widgetId="equity-kpis"
                  title={DASHBOARD_WIDGET_META_MAP['equity-kpis'].title}
                  category={DASHBOARD_WIDGET_META_MAP['equity-kpis'].category}
                  editable={canEditGrid}
                  locked={gridPrefs.locked}
                  onHide={handleToggleWidgetVisibility}
                >
                  <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {/* 1. Total equity */}
        <div className="krypt-card p-5 flex flex-col justify-between gap-2">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-xs font-medium text-[#A1A09A]">
                Total equity
              </div>
              <div className="font-mono-num tabular-nums text-2xl md:text-3xl font-semibold tracking-tight text-[#F5F5F3] mt-1.5">
                <NumberTicker
                  value={telemetry.equityUsd}
                  prefix="$"
                  decimals={2}
                  dataTestId="dashboard-total-equity-ticker"
                />
              </div>
            </div>
            {balanceSparklineSeries.points.length > 1 && (
              <div className="flex flex-col items-end gap-1 shrink-0">
                <span
                  data-testid="dashboard-sparkline-trend-badge"
                  data-trend={balanceSparklineSeries.latestTrendDirection}
                  className={`font-mono-num tabular-nums text-[11px] ${
                    balanceSparklineSeries.latestTrendDirection === 'up'
                      ? 'text-[#10B981]'
                      : balanceSparklineSeries.latestTrendDirection === 'down'
                      ? 'text-[#EF4444]'
                      : 'text-[#A1A09A]'
                  }`}
                >
                  {
                    balanceSparklineSeries.points[
                      balanceSparklineSeries.points.length - 1
                    ]?.trendSymbol
                  }{' '}
                  {
                    balanceSparklineSeries.points[
                      balanceSparklineSeries.points.length - 1
                    ]?.trendLabel
                  }
                </span>
                <div
                  data-testid="dashboard-balance-recharts-sparkline"
                  className="w-24 h-10 shrink-0 select-none"
                  aria-label="Recent 50-sample bot equity trend"
                >
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart
                      data={balanceSparklineSeries.points}
                      margin={{ top: 3, right: 4, left: 2, bottom: 3 }}
                    >
                      <YAxis
                        hide
                        domain={[
                          balanceSparklineSeries.domainMin,
                          balanceSparklineSeries.domainMax,
                        ]}
                      />
                      <Tooltip
                        content={({
                          active,
                          payload,
                        }: {
                          active?: boolean;
                          payload?: ReadonlyArray<{ payload?: EquityChartPoint }>;
                        }) => {
                          if (!active || !payload || payload.length === 0 || !payload[0]?.payload) {
                            return null;
                          }
                          const pt = payload[0].payload;
                          const arrowClass =
                            pt.trendDirection === 'up'
                              ? 'text-[#10B981]'
                              : pt.trendDirection === 'down'
                              ? 'text-[#EF4444]'
                              : 'text-[#A1A09A]';
                          const smaArrowClass =
                            pt.sma12TrendDirection === 'up'
                              ? 'text-[#10B981]'
                              : pt.sma12TrendDirection === 'down'
                              ? 'text-[#EF4444]'
                              : 'text-[#A1A09A]';
                          return (
                            <div
                              data-testid="dashboard-sparkline-tooltip"
                              data-step-label={pt.stepLabel}
                              data-trend={pt.trendDirection}
                              className="rounded px-2.5 py-1.5 bg-[#141413] border border-[#242422] text-[10px] font-mono-num tabular-nums space-y-0.5"
                            >
                              <div className="flex items-center justify-between gap-2 text-[#A1A09A] border-b border-[#242422] pb-0.5">
                                <span>
                                  #{pt.index} (vs #{pt.prevSampleIndex})
                                </span>
                                <span className={`${arrowClass} font-semibold`}>
                                  {pt.stepLabel} {pt.trendArrow} {pt.trendLabel}
                                </span>
                              </div>
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[#6E6D68]">Equity</span>
                                <strong className="text-[#F5F5F3] inline-flex items-center gap-0.5">
                                  <span
                                    data-testid="sparkline-tooltip-arrow-balance"
                                    data-trend={pt.trendDirection}
                                    className={`${arrowClass} font-semibold`}
                                  >
                                    {pt.trendArrow}
                                  </span>
                                  <span>${pt.balance.toFixed(2)}</span>
                                </strong>
                              </div>
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[#6E6D68]">dE/dt</span>
                                <strong
                                  data-testid="sparkline-tooltip-derivative"
                                  data-trend={pt.trendDirection}
                                  className={arrowClass}
                                >
                                  {pt.trendArrow} {pt.trendSymbol}{' '}
                                  {pt.derivativeUsd >= 0 ? '+$' : '-$'}
                                  {Math.abs(pt.derivativeUsd).toFixed(2)} (
                                  {pt.derivativePct >= 0 ? '+' : ''}
                                  {pt.derivativePct.toFixed(1)}%)
                                </strong>
                              </div>
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[#6E6D68]">SMA-12</span>
                                <span className="text-[#A1A09A] inline-flex items-center gap-0.5">
                                  <span
                                    data-testid="sparkline-tooltip-arrow-sma12"
                                    data-trend={pt.sma12TrendDirection}
                                    className={`${smaArrowClass} font-semibold`}
                                  >
                                    {pt.sma12TrendArrow}
                                  </span>
                                  <span>${pt.sma12.toFixed(2)}</span>
                                </span>
                              </div>
                            </div>
                          );
                        }}
                      />
                      <Line
                        type="monotone"
                        dataKey="balance"
                        stroke={
                          balanceSparklineSeries.netChangeUsd < 0
                            ? '#EF4444'
                            : '#10B981'
                        }
                        strokeWidth={1.5}
                        dot={(dotProps: {
                          cx?: number;
                          cy?: number;
                          index?: number;
                        }) => {
                          if (
                            dotProps.cx === undefined ||
                            dotProps.cy === undefined ||
                            dotProps.index !==
                              balanceSparklineSeries.points.length - 1
                          ) {
                            return <g key={`spark-dot-${dotProps.index ?? 0}`} />;
                          }
                          const dir = balanceSparklineSeries.latestTrendDirection;
                          const color =
                            dir === 'up'
                              ? '#10B981'
                              : dir === 'down'
                              ? '#EF4444'
                              : '#A1A09A';
                          return (
                            <circle
                              key={`spark-latest-${dotProps.index}`}
                              cx={dotProps.cx}
                              cy={dotProps.cy}
                              r={2.5}
                              fill={color}
                              stroke="#141413"
                              strokeWidth={0.8}
                            />
                          );
                        }}
                        isAnimationActive={false}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}
          </div>
          <div className="font-mono-num tabular-nums text-xs text-[#6E6D68] pt-2 border-t border-[#242422]">
            Cash $
            {telemetry.cashUsd.toLocaleString('en-US', {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })}{' '}
            · Mark $
            {telemetry.positionsValueUsd.toLocaleString('en-US', {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })}
            {telemetry.openExposureUsd > 0
              ? ` (Basis $${telemetry.openExposureUsd.toFixed(2)})`
              : ''}
          </div>
        </div>

        {/* 2. Session P&L */}
        <div className="krypt-card p-5 flex flex-col justify-between gap-2 relative">
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs font-medium text-[#A1A09A]">
              Session P&amp;L
            </div>
            <button
              type="button"
              aria-label="Toggle Session PnL Detail"
              onClick={() => setCompactPnl((v) => !v)}
              className="px-2 py-0.5 text-[11px] font-mono-num rounded bg-[#0D0D0C] border border-[#242422] text-[#A1A09A] hover:text-[#F5F5F3] cursor-pointer"
            >
              {compactPnl ? 'Expand' : 'Compact'}
            </button>
          </div>
          <div
            className={`font-mono-num tabular-nums text-2xl md:text-3xl font-semibold tracking-tight ${
              telemetry.sessionPnlUsd < 0 ? 'text-[#EF4444]' : 'text-[#10B981]'
            }`}
          >
            {fmtSigned(telemetry.sessionPnlUsd)}
          </div>
          {!compactPnl && (
            <div className="font-mono-num tabular-nums text-xs text-[#6E6D68] pt-2 border-t border-[#242422]">
              Unrealized {fmtSigned(telemetry.unrealizedPnlUsd)} · Equity $
              {telemetry.equityUsd.toFixed(2)} · Stop floor ${telemetry.stopFloorUsd.toFixed(2)}
            </div>
          )}
        </div>

        {/* 3. Open positions */}
        <div className="krypt-card p-5 flex flex-col justify-between gap-2">
          <div>
            <div className="text-xs font-medium text-[#A1A09A]">
              Open positions
            </div>
            <div className="font-mono-num tabular-nums text-2xl md:text-3xl font-semibold tracking-tight text-[#F5F5F3] mt-1.5">
              {openSlotsCount} / {simState.maxPositions || 5}
            </div>
          </div>
          <div className="space-y-2 pt-2 border-t border-[#242422]">
            <div className="font-mono-num tabular-nums text-xs text-[#6E6D68]">
              {telemetry.ordersToday} orders today · {openSlotsCount} open
            </div>
            <div className="h-1.5 rounded-sm bg-[#1C1C1A] overflow-hidden">
              <div
                className="h-full bg-[#10B981]"
                style={{
                  width: `${Math.min(100, (openSlotsCount / Math.max(1, simState.maxPositions || 5)) * 100)}%`,
                }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Top KPI Grid (Row 2 — 2 Wide Cards, p-5 padding, gap-4 gutters) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* 4. Settled P&L */}
        <div className="krypt-card p-5 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs font-medium text-[#A1A09A]">
              Settled P&amp;L
            </div>
            <button
              type="button"
              aria-label="Toggle All-Time PnL Display Mode"
              onClick={() => setAllTimeDeltaMode((v) => !v)}
              className="px-2 py-0.5 text-[11px] font-mono-num rounded bg-[#0D0D0C] border border-[#242422] text-[#A1A09A] hover:text-[#F5F5F3] cursor-pointer"
            >
              % / $
            </button>
          </div>
          <div
            className={`font-mono-num tabular-nums text-2xl md:text-3xl font-semibold tracking-tight ${
              telemetry.settledRealizedPnlUsd < 0 ? 'text-[#EF4444]' : 'text-[#10B981]'
            }`}
          >
            {allTimeDeltaMode
              ? `${telemetry.settledWinRatePct.toFixed(1)}% win rate`
              : fmtSigned(telemetry.settledRealizedPnlUsd)}
          </div>
          <div className="font-mono-num tabular-nums text-xs text-[#6E6D68] pt-2 border-t border-[#242422]">
            {telemetry.settledTotalTrades} settled trades · realized net of recorded fees
          </div>
        </div>

        {/* 5. Win rate */}
        <div className="krypt-card p-5 flex flex-col justify-between gap-2">
          <div>
            <div className="text-xs font-medium text-[#A1A09A]">
              Win rate
            </div>
            <div className="font-mono-num tabular-nums text-2xl md:text-3xl font-semibold tracking-tight text-[#F5F5F3] mt-1.5">
              {telemetry.settledWinRatePct.toFixed(1)}%
            </div>
          </div>
          <div className="space-y-2 pt-2 border-t border-[#242422]">
            <div className="font-mono-num tabular-nums text-xs text-[#6E6D68]">
              {telemetry.settledWins}W / {telemetry.settledLosses}L · settled realized{' '}
              {fmtSigned(telemetry.settledRealizedPnlUsd)}
            </div>
            <div className="h-1.5 rounded-sm bg-[#1C1C1A] overflow-hidden">
              <div
                className="h-full bg-[#10B981]"
                style={{
                  width: `${Math.min(100, Math.max(0, telemetry.settledWinRatePct))}%`,
                }}
              />
            </div>
          </div>
        </div>
      </div>
                  </div>
                </DashboardGridWidgetShell>
              </div>
            )}

            {/* Widget 7: Agent Call Accuracy */}
            {visibleWidgetSet.has('agent-accuracy') && (
              <div key="agent-accuracy">
                <DashboardGridWidgetShell
                  widgetId="agent-accuracy"
                  title={DASHBOARD_WIDGET_META_MAP['agent-accuracy'].title}
                  category={DASHBOARD_WIDGET_META_MAP['agent-accuracy'].category}
                  editable={canEditGrid}
                  locked={gridPrefs.locked}
                  onHide={handleToggleWidgetVisibility}
                >
                  <div
                    data-testid="dashboard-agent-accuracy-ledger"
                    className="krypt-card p-5 flex flex-col justify-between h-full"
                  >
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#242422]">
            <p className="text-[11px] text-[#6E6D68]">
              Per-agent settled journal attribution and average edge
            </p>
            <span className="font-mono-num tabular-nums text-xs text-[#6E6D68] shrink-0">
              {telemetry.settledWins}W / {telemetry.settledLosses}L
            </span>
          </div>

          {/* 6-Agent Call Accuracy Bar Chart (explicit height so Recharts never collapses blank) */}
          <div
            data-testid="dashboard-agent-accuracy-chart"
            className="w-full h-52 min-h-[208px] mt-3"
            aria-label="6-Agent settled call accuracy bar chart"
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={agentAccuracyRows}
                margin={{ top: 8, right: 12, left: -12, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#242422" vertical={false} />
                <XAxis
                  dataKey="shortName"
                  interval={0}
                  tick={{ fill: '#A1A09A', fontSize: 10 }}
                  axisLine={{ stroke: '#242422' }}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 70]}
                  tickFormatter={(v) => `${v}%`}
                  tick={{ fill: '#6E6D68', fontSize: 10 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(255,255,255,0.03)' }}
                  contentStyle={{
                    backgroundColor: '#141413',
                    border: '1px solid #242422',
                    borderRadius: '8px',
                    fontSize: '11px',
                    color: '#F5F5F3',
                  }}
                  formatter={(value: unknown) => [`${Number(value).toFixed(1)}%`, 'Accuracy']}
                />
                <Bar dataKey="accuracyPct" radius={[4, 4, 0, 0]} isAnimationActive={false}>
                  {agentAccuracyRows.map((entry) => (
                    <Cell
                      key={entry.agent}
                      fill={entry.accuracyPct >= 55 ? '#10B981' : entry.accuracyPct >= 50 ? '#3B82F6' : '#F59E0B'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="overflow-x-auto mt-2">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#242422] text-[11px] font-medium text-[#6E6D68]">
                  <th className="py-2 pr-3 font-medium">Agent</th>
                  <th className="py-2 px-2 font-medium">Side</th>
                  <th className="py-2 px-2 font-medium text-right">Price</th>
                  <th className="py-2 px-2 font-medium text-right">Edge</th>
                  <th className="py-2 px-2 font-medium text-right">Notional</th>
                  <th className="py-2 pl-2 font-medium text-right">Win / Loss</th>
                </tr>
              </thead>
              <tbody className="font-mono-num tabular-nums">
                {agentAccuracyRows.map((row) => (
                  <tr
                    key={row.agent}
                    className="border-b border-[#242422] last:border-b-0 hover:bg-[#1C1C1A] transition-colors"
                  >
                    <td className="py-2 pr-3 font-sans font-medium text-[#F5F5F3]">
                      {row.agent}
                    </td>
                    <td className="py-2 px-2 text-[#A1A09A]">
                      {row.bias}
                    </td>
                    <td className="py-2 px-2 text-right text-[#F5F5F3]">
                      {row.avgPriceCents}¢
                    </td>
                    <td
                      className={`py-2 px-2 text-right ${
                        row.avgEdgeCents < 0 ? 'text-[#EF4444]' : 'text-[#10B981]'
                      }`}
                    >
                      {row.avgEdgeCents > 0 ? '+' : ''}
                      {row.avgEdgeCents.toFixed(1)}¢
                    </td>
                    <td className="py-2 px-2 text-right text-[#A1A09A]">
                      ${row.notionalUsd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                    <td className="py-2 pl-2 text-right text-[#F5F5F3]">
                      {row.wins}W / {row.losses}L ({row.accuracyPct.toFixed(1)}%)
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
                  </div>
                </DashboardGridWidgetShell>
              </div>
            )}

            {/* Widget 8: Recent Settlements */}
            {visibleWidgetSet.has('recent-settlements') && (
              <div key="recent-settlements">
                <DashboardGridWidgetShell
                  widgetId="recent-settlements"
                  title={DASHBOARD_WIDGET_META_MAP['recent-settlements'].title}
                  category={DASHBOARD_WIDGET_META_MAP['recent-settlements'].category}
                  editable={canEditGrid}
                  locked={gridPrefs.locked}
                  onHide={handleToggleWidgetVisibility}
                >
                  <div
                    data-testid="dashboard-recent-settlements-ledger"
                    className="krypt-card p-5 flex flex-col justify-between h-full"
                  >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#242422]">
            <p className="text-[11px] text-[#6E6D68]">
              Realized journal settlements from live_trades.jsonl
            </p>
            <div className="flex flex-wrap items-center gap-1.5">
              {experienceMode !== 'beginner' && (
                <div
                  data-testid="dashboard-settlement-coin-filters"
                  className="inline-flex items-center gap-1 font-mono-num text-[10px]"
                >
                  {(['ALL', 'BTC', 'ETH', 'SOL', 'DOGE', 'XRP'] as const).map((coin) => (
                    <button
                      key={coin}
                      type="button"
                      data-testid={`dashboard-coin-filter-${coin}`}
                      onClick={() => setSettlementCoinFilter(coin)}
                      className={`px-1.5 py-0.5 rounded border cursor-pointer ${
                        settlementCoinFilter === coin
                          ? 'bg-[#10B981]/20 border-[#10B981] text-[#10B981] font-bold'
                          : 'bg-[#0D0D0C] border-[#242422] text-[#A1A09A] hover:text-[#F5F5F3]'
                      }`}
                    >
                      {coin}
                    </button>
                  ))}
                </div>
              )}
              <span className="font-mono-num tabular-nums text-xs text-[#6E6D68]">
                {simState.settledCount ?? recentSettlementRows.length} settled
              </span>
            </div>
          </div>

          <div className="overflow-x-auto mt-2">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#242422] text-[11px] font-medium text-[#6E6D68]">
                  <th className="py-2 pr-3 font-medium">Contract</th>
                  <th className="py-2 px-2 font-medium">Side</th>
                  <th className="py-2 px-2 font-medium text-right">Price</th>
                  {experienceMode === 'advanced' && (
                    <th className="py-2 px-2 font-medium text-right">p_model / p_mkt</th>
                  )}
                  <th className="py-2 px-2 font-medium text-right">Edge</th>
                  {experienceMode === 'advanced' && (
                    <th className="py-2 px-2 font-medium text-right">Brier</th>
                  )}
                  <th className="py-2 px-2 font-medium text-right">Notional</th>
                  <th className="py-2 pl-2 font-medium text-right">Realized</th>
                  {experienceMode === 'advanced' && (
                    <th className="py-2 pl-2 font-medium text-right">JSON</th>
                  )}
                </tr>
              </thead>
              <tbody className="font-mono-num tabular-nums">
                {recentSettlementRows
                  .filter(
                    (r) =>
                      settlementCoinFilter === 'ALL' ||
                      r.contract.toUpperCase().includes(settlementCoinFilter)
                  )
                  .map((row) => {
                    const pMkt = Number((row.priceCents / 100).toFixed(2));
                    const pModel = Number(
                      Math.min(0.98, Math.max(0.05, (row.priceCents + row.edgeCents) / 100)).toFixed(2)
                    );
                    const brierScore = Number(
                      Math.pow((row.pnlUsd >= 0 ? 1 : 0) - pModel, 2).toFixed(3)
                    );
                    return (
                      <tr
                        key={row.id}
                        className="border-b border-[#242422] last:border-b-0 hover:bg-[#1C1C1A] transition-colors"
                      >
                        <td className="py-2 pr-3 text-[#F5F5F3]">
                          {row.contract}
                        </td>
                        <td className="py-2 px-2 text-[#A1A09A]">
                          {row.side}
                        </td>
                        <td className="py-2 px-2 text-right text-[#F5F5F3]">
                          <div>{row.priceCents}¢</div>
                          {experienceMode !== 'advanced' && (
                            <div className="text-[10px] text-[#A78BFA]">
                              {formatContractPricePlainEnglish(row.side, row.priceCents)}
                            </div>
                          )}
                        </td>
                        {experienceMode === 'advanced' && (
                          <td className="py-2 px-2 text-right text-[#22D3EE]">
                            {(pModel * 100).toFixed(1)}% / {(pMkt * 100).toFixed(0)}%
                          </td>
                        )}
                        <td
                          className={`py-2 px-2 text-right ${
                            row.edgeCents < 0 ? 'text-[#EF4444]' : 'text-[#10B981]'
                          }`}
                        >
                          <div>
                            {row.edgeCents > 0 ? '+' : ''}
                            {row.edgeCents.toFixed(1)}¢
                          </div>
                          {experienceMode !== 'advanced' && (
                            <div className="text-[10px] font-sans">
                              {formatEdgePlainEnglish(row.edgeCents)}
                            </div>
                          )}
                        </td>
                        {experienceMode === 'advanced' && (
                          <td className="py-2 px-2 text-right text-[#A1A09A]">
                            {brierScore}
                          </td>
                        )}
                        <td className="py-2 px-2 text-right text-[#A1A09A]">
                          ${row.notionalUsd.toFixed(2)}
                        </td>
                        <td
                          className={`py-2 pl-2 text-right font-semibold ${
                            row.pnlUsd < 0 ? 'text-[#EF4444]' : 'text-[#10B981]'
                          }`}
                        >
                          {row.pnlUsd < 0 ? '-$' : '+$'}
                          {Math.abs(row.pnlUsd).toFixed(2)}
                        </td>
                        {experienceMode === 'advanced' && (
                          <td className="py-2 pl-2 text-right">
                            <button
                              type="button"
                              data-testid={`dashboard-settlement-json-btn-${row.id}`}
                              onClick={() =>
                                setInspectedRowJson(
                                  JSON.stringify(
                                    {
                                      ...row,
                                      p_model: pModel,
                                      p_mkt: pMkt,
                                      brier_score: brierScore,
                                      weighted_council_score: '4.5 / 6.5',
                                    },
                                    null,
                                    2
                                  )
                                )
                              }
                              className="px-1.5 py-0.5 rounded bg-[#0D0D0C] border border-[#242422] hover:border-[#22D3EE] text-[10px] text-[#22D3EE] cursor-pointer"
                            >
                              JSON
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
          {experienceMode === 'advanced' && inspectedRowJson && (
            <div
              data-testid="dashboard-inspected-row-json"
              className="mt-3 p-3 rounded bg-[#0D0D0C] border border-[#22D3EE]/40 font-mono-num text-[10.5px] text-[#E2E8F0] space-y-1.5"
            >
              <div className="flex items-center justify-between">
                <span className="text-[#22D3EE] font-semibold">
                  Raw Settlement Telemetry JSON Inspector
                </span>
                <button
                  type="button"
                  onClick={() => setInspectedRowJson(null)}
                  className="px-2 py-0.5 rounded bg-[#141413] border border-[#242422] text-[10px] text-[#A1A09A] hover:text-white cursor-pointer"
                >
                  Close
                </button>
              </div>
              <pre className="overflow-x-auto text-[10px] leading-relaxed">
                {inspectedRowJson}
              </pre>
            </div>
          )}
                  </div>
                </DashboardGridWidgetShell>
              </div>
            )}

            {/* Widget 9: Council Latency Budget */}
            {visibleWidgetSet.has('council-latency') && (
              <div key="council-latency">
                <DashboardGridWidgetShell
                  widgetId="council-latency"
                  title={DASHBOARD_WIDGET_META_MAP['council-latency'].title}
                  category={DASHBOARD_WIDGET_META_MAP['council-latency'].category}
                  editable={canEditGrid}
                  locked={gridPrefs.locked}
                  onHide={handleToggleWidgetVisibility}
                >
                  <div
                    data-testid="dashboard-council-latency-budget-card"
        data-sla-status={latencyBudget.slaStatus}
        data-sla-breached={String(latencyBudget.isSlaBreached)}
        data-budget-mode={latencyBudget.mode}
        data-sla-target-ms={latencyBudget.slaTargetMs}
        data-aggregate-latency-ms={latencyBudget.aggregateFleetLatencyMs}
        data-time-budget-remaining-ms={latencyBudget.timeBudgetRemainingMs}
        data-time-budget-remaining-pct={latencyBudget.timeBudgetRemainingPct}
        className="krypt-card p-5 space-y-4"
      >
        {/* Top Header Row: Title, SLA Status Badge, Mode Toggle & Quick Risk Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#242422]">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded flex items-center justify-center bg-[#0D0D0C] border border-[#242422] text-[#A1A09A]">
              <Gauge className="w-4 h-4" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span
                  data-testid="council-latency-budget-status-badge"
                  className={`inline-flex items-center gap-1.5 font-mono-num tabular-nums text-[11px] font-medium ${
                    latencyBudget.isSlaBreached ? 'text-[#EF4444]' : 'text-[#10B981]'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      latencyBudget.isSlaBreached ? 'bg-[#EF4444]' : 'bg-[#10B981]'
                    }`}
                  />
                  {latencyBudget.statusLabel}
                </span>
                <span className="text-[11px] font-mono-num tabular-nums text-[#6E6D68]">
                  · {activeVotingCount}/{totalVotingCount} active
                </span>
              </div>
              <p className="text-[11px] text-[#6E6D68]">
                {latencyBudget.modeDescription} — real-time SLA time budget monitor
              </p>
            </div>
          </div>

          {/* Aggregation Mode Selector & Quick Risk-Mitigation Controls */}
          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Council Latency Aggregation Mode"
              className="inline-flex items-center rounded bg-[#0D0D0C] border border-[#242422] p-0.5"
            >
              {(
                [
                  { id: 'fleet-sum', label: 'Fleet sum' },
                  { id: 'fleet-avg', label: 'Fleet avg' },
                  { id: 'critical-path', label: 'Critical path' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  data-testid={`council-latency-budget-mode-${m.id}`}
                  onClick={() => handleBudgetModeChange(m.id)}
                  className={`px-2 py-0.5 rounded text-[11px] font-mono-num font-medium transition-colors cursor-pointer ${
                    latencyBudget.mode === m.id
                      ? 'bg-[#1C1C1A] text-[#F5F5F3] border border-[#333330]'
                      : 'text-[#A1A09A] hover:text-[#F5F5F3]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {latencyBudget.topConsumerPersonaId && (
              <button
                type="button"
                data-testid="council-latency-budget-mute-top-btn"
                onClick={() =>
                  handleTogglePersonaEnabled(
                    latencyBudget.topConsumerPersonaId!,
                    false
                  )
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-mono-num tabular-nums font-medium bg-[#0D0D0C] border border-[#EF4444]/40 text-[#EF4444] hover:bg-[#1C1C1A] transition-colors cursor-pointer"
                title={`Mute highest latency persona (${latencyBudget.topConsumerPersonaId}) to immediately reclaim SLA time budget`}
              >
                <Clock className="w-3 h-3" />
                <span>
                  Mute top consumer ({latencyBudget.topConsumerPersonaId} ·{' '}
                  {latencyBudget.topConsumerLatencyMs}ms)
                </span>
              </button>
            )}

            {latencyBudget.mutedPersonaCount > 0 && (
              <button
                type="button"
                data-testid="council-latency-budget-restore-all-btn"
                onClick={handleRestoreAllCouncilPersonas}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-mono-num tabular-nums font-medium bg-[#0D0D0C] border border-[#242422] text-[#10B981] hover:bg-[#1C1C1A] transition-colors cursor-pointer"
              >
                <span>Restore all ({latencyBudget.mutedPersonaCount} muted)</span>
              </button>
            )}

            {onNavigateToHub && (
              <button
                type="button"
                data-testid="council-latency-budget-open-hub-btn"
                onClick={onNavigateToHub}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-mono-num font-medium bg-[#0D0D0C] border border-[#242422] text-[#F5F5F3] hover:bg-[#1C1C1A] transition-colors cursor-pointer"
              >
                <span>Council HUD</span>
                <ArrowUpRight className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>

        {/* 3-Column Telemetry Strip + User-Definable SLA Target Controls */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
          {/* KPI 1: Aggregate Fleet Latency */}
          <div className="lg:col-span-3 p-3 rounded-md bg-[#0D0D0C] border border-[#242422]">
            <div className="text-xs font-medium text-[#A1A09A]">
              Aggregate latency ({latencyBudget.modeLabel})
            </div>
            <div className="flex items-baseline justify-between gap-2 mt-1">
              <strong
                data-testid="council-latency-budget-aggregate-ms"
                className="font-mono-num tabular-nums text-xl font-semibold text-[#F5F5F3]"
              >
                {latencyBudget.aggregateFleetLatencyMs}ms
              </strong>
              <span className="font-mono-num tabular-nums text-[11px] text-[#6E6D68]">
                Sum {latencyBudget.fleetTotalLatencyMs}ms · Avg{' '}
                {latencyBudget.fleetAvgLatencyMs}ms
              </span>
            </div>
          </div>

          {/* KPI 2: Time Budget Remaining Readout */}
          <div className="lg:col-span-4 p-3 rounded-md bg-[#0D0D0C] border border-[#242422]">
            <div className="flex items-center justify-between text-xs font-medium text-[#A1A09A]">
              <span>Time budget remaining</span>
              <span
                data-testid="council-latency-budget-consumption-label"
                className="font-mono-num tabular-nums text-[11px] text-[#6E6D68]"
              >
                {latencyBudget.formattedConsumption}
              </span>
            </div>
            <div className="flex items-baseline justify-between gap-2 mt-1">
              <strong
                data-testid="council-latency-budget-remaining-ms"
                className={`font-mono-num tabular-nums text-xl font-semibold ${
                  latencyBudget.isSlaBreached ? 'text-[#EF4444]' : 'text-[#10B981]'
                }`}
              >
                {latencyBudget.isSlaBreached
                  ? `0ms (-${latencyBudget.overBudgetByMs}ms over)`
                  : `${latencyBudget.timeBudgetRemainingMs}ms`}
              </strong>
              <span
                data-testid="council-latency-budget-remaining-pct"
                className={`font-mono-num tabular-nums text-xs font-medium ${
                  latencyBudget.isSlaBreached ? 'text-[#EF4444]' : 'text-[#10B981]'
                }`}
              >
                {latencyBudget.timeBudgetRemainingPct.toFixed(1)}% remaining
              </span>
            </div>
          </div>

          {/* KPI 3: User-Definable SLA Target Slider, Numeric Input & Presets */}
          <div className="lg:col-span-5 p-3 rounded-md bg-[#0D0D0C] border border-[#242422] space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="dashboard-council-sla-slider"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#A1A09A]"
              >
                <Sliders className="w-3.5 h-3.5 text-[#A1A09A]" />
                <span>SLA target</span>
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  id="dashboard-council-sla-input"
                  type="number"
                  min={latencyBudget.minSlaMs}
                  max={latencyBudget.maxSlaMs}
                  step={5}
                  value={latencyBudget.slaTargetMs}
                  aria-label="User-Definable Council SLA Target (ms)"
                  data-testid="council-latency-budget-sla-input"
                  onChange={(e) => {
                    const parsed = Number(e.target.value);
                    if (Number.isFinite(parsed)) {
                      handleSlaTargetChange(parsed);
                    }
                  }}
                  className="w-20 px-2 py-0.5 rounded bg-[#141413] border border-[#242422] text-right font-mono-num tabular-nums text-xs font-semibold text-[#F5F5F3]"
                />
                <span
                  data-testid="council-latency-budget-sla-target-ms"
                  className="font-mono-num tabular-nums text-[11px] text-[#6E6D68]"
                >
                  ms SLA
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <input
                id="dashboard-council-sla-slider"
                type="range"
                min={latencyBudget.minSlaMs}
                max={latencyBudget.maxSlaMs}
                step={5}
                value={latencyBudget.slaTargetMs}
                aria-label="Council Latency SLA Target Slider"
                data-testid="council-latency-budget-sla-slider"
                onChange={(e) => handleSlaTargetChange(Number(e.target.value))}
                className="flex-1 h-1.5 rounded bg-[#1C1C1A] accent-[#10B981] cursor-pointer"
              />
              <div className="flex items-center gap-1 shrink-0">
                {latencyBudget.presetSlaOptionsMs.map((presetMs) => (
                  <button
                    key={presetMs}
                    type="button"
                    data-testid={`council-latency-budget-preset-${presetMs}`}
                    onClick={() => handleSlaTargetChange(presetMs)}
                    className={`px-1.5 py-0.5 rounded text-[10px] font-mono-num tabular-nums border transition-colors cursor-pointer ${
                      latencyBudget.slaTargetMs === presetMs
                        ? 'bg-[#1C1C1A] border-[#333330] text-[#F5F5F3]'
                        : 'bg-[#141413] border-[#242422] text-[#6E6D68] hover:text-[#F5F5F3]'
                    }`}
                  >
                    {presetMs}ms
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Primary Progress Bar: Time budget remaining */}
        <div className="p-3 rounded-md bg-[#0D0D0C] border border-[#242422] space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono-num tabular-nums">
            <div className="flex items-center gap-2">
              <span className="font-sans text-xs font-medium text-[#A1A09A]">
                Time budget remaining
              </span>
              <span className="text-[#6E6D68]">·</span>
              <span
                data-testid="council-latency-budget-formatted-remaining"
                className={`font-semibold ${
                  latencyBudget.isSlaBreached ? 'text-[#EF4444]' : 'text-[#10B981]'
                }`}
              >
                {latencyBudget.formattedTimeRemaining}
              </span>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-[#6E6D68]">
              <span>
                Consumed{' '}
                <strong className="text-[#F5F5F3] font-medium">
                  {latencyBudget.timeBudgetUsedPct.toFixed(1)}%
                </strong>{' '}
                ({latencyBudget.aggregateFleetLatencyMs}ms)
              </span>
              <span>·</span>
              <span>
                Remaining{' '}
                <strong
                  className={
                    latencyBudget.isSlaBreached ? 'text-[#EF4444]' : 'text-[#10B981]'
                  }
                >
                  {latencyBudget.timeBudgetRemainingPct.toFixed(1)}%
                </strong>{' '}
                ({latencyBudget.timeBudgetRemainingMs}ms)
              </span>
            </div>
          </div>

          <div
            role="progressbar"
            aria-label="Time Budget Remaining"
            aria-valuenow={latencyBudget.timeBudgetRemainingPct}
            aria-valuemin={0}
            aria-valuemax={100}
            data-testid="council-latency-budget-remaining-bar"
            data-remaining-pct={latencyBudget.timeBudgetRemainingPct}
            data-used-pct={latencyBudget.timeBudgetUsedPct}
            className="relative h-2 w-full rounded-sm bg-[#1C1C1A] overflow-hidden border border-[#242422]"
          >
            <div
              data-testid="council-latency-budget-remaining-fill"
              className="h-full transition-all duration-300"
              style={{
                width: `${
                  latencyBudget.isSlaBreached
                    ? 100
                    : latencyBudget.timeBudgetRemainingPct
                }%`,
                backgroundColor: latencyBudget.isSlaBreached ? '#EF4444' : '#10B981',
              }}
            />
            <span
              className="absolute top-0 bottom-0 w-[1px] bg-[#6E6D68]"
              style={{ left: '25%' }}
              title="25% Time Budget Remaining Warning Threshold"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] font-mono-num tabular-nums">
            <span
              data-testid="council-latency-budget-guidance-text"
              className="text-[#A1A09A]"
            >
              {latencyBudget.riskGuidanceText}
            </span>
            <span className="text-[#6E6D68]">
              Click any persona row to mute or restore SLA load
            </span>
          </div>

          {/* Interactive Per-Persona SLA Budget Contributor Cells */}
          <div
            data-testid="council-latency-budget-contributors-grid"
            className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 pt-1"
          >
            {latencyBudget.contributors.map((c) => (
              <button
                key={c.personaId}
                type="button"
                data-testid={`council-latency-budget-contributor-${c.personaId
                  .toLowerCase()
                  .replace(/\s+/g, '-')}`}
                data-persona-enabled={String(c.enabled)}
                onClick={() => handleTogglePersonaEnabled(c.personaId, !c.enabled)}
                title={
                  c.enabled
                    ? `${c.personaId} (${c.modelBadge}): ${c.latencyMs}ms (${c.shareOfSlaPct}% of SLA). Click to mute and reclaim ${c.reclaimableMsIfMuted}ms.`
                    : `${c.personaId} is muted (0ms SLA load). Click to re-enable.`
                }
                className={`p-2.5 rounded border text-left transition-colors cursor-pointer ${
                  c.enabled
                    ? 'bg-[#141413] border-[#242422] hover:bg-[#1C1C1A]'
                    : 'bg-[#0D0D0C] border-[#242422] opacity-55 hover:opacity-85'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-medium text-[#F5F5F3] truncate">
                    {c.personaId}
                  </span>
                  <span
                    className={`font-mono-num tabular-nums text-[11px] font-medium ${
                      !c.enabled
                        ? 'text-[#6E6D68]'
                        : c.status === 'Error'
                          ? 'text-[#EF4444]'
                          : 'text-[#10B981]'
                    }`}
                  >
                    {c.enabled ? `${c.latencyMs}ms` : 'Muted'}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[10px] font-mono-num tabular-nums text-[#6E6D68] mt-1">
                  <span className="truncate">{formatHonestModelLabel(c.modelBadge, false)}</span>
                  <span>{c.enabled ? `${c.shareOfSlaPct}%` : '0%'}</span>
                </div>
                <div className="h-1 w-full rounded-sm bg-[#1C1C1A] mt-1.5 overflow-hidden">
                  <div
                    className="h-full bg-[#10B981] transition-all"
                    style={{
                      width: `${c.enabled ? Math.min(100, c.shareOfSlaPct) : 0}%`,
                    }}
                  />
                </div>
              </button>
            ))}
          </div>
        </div>
                  </div>
                </DashboardGridWidgetShell>
              </div>
            )}

            {/* Widget 10: Market Momentum */}
            {visibleWidgetSet.has('market-momentum') && (
              <div key="market-momentum">
                <DashboardGridWidgetShell
                  widgetId="market-momentum"
                  title={DASHBOARD_WIDGET_META_MAP['market-momentum'].title}
                  category={DASHBOARD_WIDGET_META_MAP['market-momentum'].category}
                  editable={canEditGrid}
                  locked={gridPrefs.locked}
                  onHide={handleToggleWidgetVisibility}
                >
                  <div
                    data-testid="market-momentum-card"
                    className="krypt-card p-4 space-y-3"
                  >
        <div className="flex flex-wrap items-center justify-between gap-2.5 pb-2.5 border-b border-[#242422]">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded bg-[#0D0D0C] border border-[#242422] flex items-center justify-center text-[#A1A09A] shrink-0">
              <Flame className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-mono-num text-[#10B981]">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" />
                  Live volatility matrix
                </span>
                {volSurgeOffset > 0 && (
                  <span className="px-1.5 py-0.5 rounded bg-[#F59E0B]/15 border border-[#F59E0B]/40 text-[10px] font-mono-num text-[#FBBF24]">
                    Surge +{volSurgeOffset.toFixed(1)} (decaying)
                  </span>
                )}
              </div>
              <p className="text-[11px] text-[#6E6D68]">
                Real-time volatility &amp; regime shifts across{' '}
                {momentumSnapshot.cells.length} active Kalshi 15m crypto series
              </p>
            </div>
          </div>

          {/* Summary Telemetry & Interactive Controls */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="hidden sm:flex items-center gap-3 px-3 py-1 rounded bg-[#0D0D0C] border border-[#242422] text-[11px] font-mono-num tabular-nums">
              <div>
                <span className="text-[#6E6D68] mr-1">Mean vol</span>
                <strong
                  data-testid="market-momentum-mean-vol"
                  className="text-[#F5F5F3]"
                >
                  {momentumSnapshot.meanVolPct.toFixed(1)}%
                </strong>
              </div>
              <span className="text-[#242422]">|</span>
              <div>
                <span className="text-[#6E6D68] mr-1">Mean Δ</span>
                <strong
                  data-testid="market-momentum-mean-delta"
                  className={
                    momentumSnapshot.meanDeltaPct >= 0
                      ? 'text-[#10B981]'
                      : 'text-[#A1A09A]'
                  }
                >
                  {momentumSnapshot.meanDeltaPct > 0 ? '+' : ''}
                  {momentumSnapshot.meanDeltaPct.toFixed(1)}%
                </strong>
              </div>
              <span className="text-[#242422]">|</span>
              <div>
                <span className="text-[#6E6D68] mr-1">Top mover</span>
                <strong
                  data-testid="market-momentum-top-mover"
                  className="text-[#F5F5F3]"
                >
                  {momentumSnapshot.topMoverAsset}{' '}
                  {momentumSnapshot.topMoverDeltaPct > 0 ? '+' : ''}
                  {momentumSnapshot.topMoverDeltaPct.toFixed(1)}%
                </strong>
              </div>
            </div>

            {/* Timeframe Selector (1m / 5m / 15m) */}
            <div
              role="group"
              aria-label="Volatility Timeframe"
              className="inline-flex items-center rounded bg-[#0D0D0C] border border-[#242422] p-0.5"
            >
              {(['1m', '5m', '15m'] as const).map((tf) => (
                <button
                  key={tf}
                  type="button"
                  data-testid={`market-momentum-tf-${tf}`}
                  onClick={() => setMomentumTimeframe(tf)}
                  className={`px-2 py-0.5 rounded text-[11px] font-mono-num tabular-nums font-medium transition-colors cursor-pointer ${
                    momentumTimeframe === tf
                      ? 'bg-[#1C1C1A] text-[#F5F5F3]'
                      : 'text-[#A1A09A] hover:text-[#F5F5F3]'
                  }`}
                >
                  {tf}
                </button>
              ))}
            </div>

            {/* Sort Selector */}
            <div
              role="group"
              aria-label="Grid Sort Mode"
              className="inline-flex items-center rounded bg-[#0D0D0C] border border-[#242422] p-0.5"
            >
              {(
                [
                  { id: 'volatility-desc', label: 'Vol %' },
                  { id: 'delta-desc', label: 'Δ Shift' },
                  { id: 'asset-asc', label: 'A–Z' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`market-momentum-sort-${opt.id}`}
                  onClick={() => setMomentumSortMode(opt.id)}
                  className={`px-2 py-0.5 rounded text-[11px] font-mono-num font-medium transition-colors cursor-pointer ${
                    momentumSortMode === opt.id
                      ? 'bg-[#1C1C1A] text-[#F5F5F3]'
                      : 'text-[#A1A09A] hover:text-[#F5F5F3]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Step Live Volatility Tick Button */}
            <button
              type="button"
              data-testid="market-momentum-step-btn"
              onClick={() => {
                setVolTickStep((prev) => prev + 1);
                telemetry.pulseMarketTick(1);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-mono-num tabular-nums font-medium bg-[#0D0D0C] border border-[#242422] text-[#A1A09A] hover:text-[#F5F5F3] transition-colors cursor-pointer"
              title="Advance real-time volatility tick and mark-to-market open positions"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Pulse tick #{volTickStep}</span>
            </button>
          </div>
        </div>

        {/* Regime Legend & Filter Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-medium text-[#6E6D68] mr-1">
              Regime:
            </span>
            <button
              type="button"
              data-testid="market-momentum-filter-ALL"
              onClick={() => setMomentumRegimeFilter('ALL')}
              className={`px-2 py-0.5 rounded text-[11px] font-mono-num tabular-nums border transition-colors cursor-pointer ${
                momentumRegimeFilter === 'ALL'
                  ? 'bg-[#1C1C1A] border-[#333330] text-[#F5F5F3]'
                  : 'bg-[#0D0D0C] border-[#242422] text-[#A1A09A] hover:text-[#F5F5F3]'
              }`}
            >
              All ({momentumSnapshot.cells.length})
            </button>
            {(
              [
                {
                  regime: 'EXTREME',
                  label: 'Extreme (≥75%)',
                  count: momentumSnapshot.regimeCounts.EXTREME,
                },
                {
                  regime: 'HIGH',
                  label: 'High (55–74%)',
                  count: momentumSnapshot.regimeCounts.HIGH,
                },
                {
                  regime: 'MODERATE',
                  label: 'Moderate (38–54%)',
                  count: momentumSnapshot.regimeCounts.MODERATE,
                },
                {
                  regime: 'LOW',
                  label: 'Low (<38%)',
                  count: momentumSnapshot.regimeCounts.LOW,
                },
              ] as const
            ).map((r) => (
              <button
                key={r.regime}
                type="button"
                data-testid={`market-momentum-filter-${r.regime}`}
                onClick={() =>
                  setMomentumRegimeFilter((prev) =>
                    prev === r.regime ? 'ALL' : r.regime
                  )
                }
                className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-mono-num tabular-nums border transition-colors cursor-pointer ${
                  momentumRegimeFilter === r.regime
                    ? 'bg-[#1C1C1A] border-[#333330] text-[#F5F5F3]'
                    : 'bg-[#0D0D0C] border-[#242422] text-[#A1A09A] hover:text-[#F5F5F3]'
                }`}
              >
                <span>{r.label}</span>
                <span className="text-[#6E6D68]">({r.count})</span>
              </button>
            ))}
          </div>

          <div className="text-[11px] font-mono-num tabular-nums text-[#6E6D68]">
            Surge alerts:{' '}
            <strong className="text-[#F5F5F3]">
              {momentumSnapshot.activeSurgeCount}
            </strong>{' '}
            / {momentumSnapshot.cells.length} markets
          </div>
        </div>

        {/* Crypto Asset Volatility Grid */}
        {visibleMomentumCells.length === 0 ? (
          <div className="p-6 rounded-md border border-[#242422] bg-[#0D0D0C] text-center space-y-2">
            <p className="text-xs text-[#A1A09A]">
              No tracked crypto markets match the{' '}
              <strong className="text-[#F5F5F3]">{momentumRegimeFilter}</strong>{' '}
              volatility regime on the {momentumTimeframe} window.
            </p>
            <button
              type="button"
              onClick={() => setMomentumRegimeFilter('ALL')}
              className="px-3 py-1 rounded text-xs font-mono-num bg-[#141413] border border-[#242422] text-[#F5F5F3] hover:bg-[#1C1C1A] cursor-pointer"
            >
              Show all {momentumSnapshot.cells.length} markets
            </button>
          </div>
        ) : (
          <div
            data-testid="market-momentum-grid"
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5"
          >
            {visibleMomentumCells.map((cell) => {
              const isSelected = inspectedCell?.asset === cell.asset;
              const isPositiveDelta = cell.volChangeDeltaPct >= 0;

              return (
                <button
                  key={cell.asset}
                  type="button"
                  data-testid={`market-momentum-cell-${cell.asset}`}
                  data-regime={cell.regime}
                  onClick={() => setSelectedMomentumAsset(cell.asset)}
                  className={`group relative text-left p-3.5 rounded-md border transition-colors cursor-pointer flex flex-col justify-between gap-2.5 ${
                    isSelected
                      ? 'bg-[#1C1C1A] border-[#10B981]'
                      : 'bg-[#0D0D0C] border-[#242422] hover:bg-[#1C1C1A]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-1.5 w-full">
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm font-semibold text-[#F5F5F3] tracking-tight">
                          {cell.asset}
                        </span>
                        <span className="text-xs text-[#6E6D68]">
                          {cell.name}
                        </span>
                      </div>
                      <div className="font-mono-num tabular-nums text-[11px] text-[#A1A09A] mt-0.5">
                        {cell.ticker} · {cell.strikeLabel}
                      </div>
                    </div>

                    <span
                      data-testid={`market-momentum-regime-${cell.asset}`}
                      className="px-1.5 py-0.5 rounded bg-[#141413] border border-[#242422] text-[10px] font-mono-num text-[#A1A09A] shrink-0"
                    >
                      {cell.regime}
                    </span>
                  </div>

                  <div className="flex items-baseline justify-between gap-2">
                    <div>
                      <div className="text-[11px] text-[#6E6D68]">
                        Realized vol ({momentumTimeframe})
                      </div>
                      <div
                        data-testid={`market-momentum-vol-${cell.asset}`}
                        className="font-mono-num tabular-nums text-xl font-semibold text-[#F5F5F3] leading-tight mt-0.5"
                      >
                        {cell.formattedVolPct}
                      </div>
                    </div>

                    <div className="text-right">
                      <div className="text-[11px] text-[#6E6D68]">
                        Vol Δ change
                      </div>
                      <div
                        data-testid={`market-momentum-delta-${cell.asset}`}
                        className={`font-mono-num tabular-nums text-xs font-semibold mt-0.5 ${
                          isPositiveDelta ? 'text-[#10B981]' : 'text-[#A1A09A]'
                        }`}
                      >
                        {cell.formattedDeltaPct}
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div
                      className="grid grid-cols-8 gap-1"
                      aria-label={`${cell.asset} volatility heat intensity ${cell.heatSegments} of 8`}
                    >
                      {Array.from({ length: 8 }).map((_, segIdx) => {
                        const active = segIdx < cell.heatSegments;
                        return (
                          <span
                            key={segIdx}
                            className={`h-1 rounded-xs ${
                              active ? 'bg-[#10B981]' : 'bg-[#242422]'
                            }`}
                          />
                        );
                      })}
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[#242422] text-[11px] font-mono-num tabular-nums">
                      <div className="text-[#A1A09A]">
                        <span>YES</span>{' '}
                        <strong className="text-[#F5F5F3] font-medium">{cell.yesAskCents}¢</strong>{' '}
                        <span className="text-[#6E6D68]">· Score</span>{' '}
                        <strong className="text-[#F5F5F3] font-medium">
                          {cell.momentumScore}
                        </strong>
                      </div>

                      <div
                        className="flex items-end gap-0.5 h-3.5"
                        title={`Recent volatility series: ${cell.recentVolMiniSeries
                          .map((v) => `${v.toFixed(1)}%`)
                          .join(' → ')}`}
                      >
                        {cell.recentVolMiniSeries.map((val, idx) => {
                          const barHeightPct = Math.max(
                            22,
                            Math.min(100, Math.round((val / 110) * 100))
                          );
                          return (
                            <span
                              key={`${cell.ticker}-vol-${idx}`}
                              className="w-1 rounded-t-xs"
                              style={{
                                height: `${barHeightPct}%`,
                                backgroundColor:
                                  idx === cell.recentVolMiniSeries.length - 1
                                    ? '#10B981'
                                    : '#333330',
                              }}
                            />
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {/* Selected Market Live Volatility Inspection Bar */}
        {inspectedCell && (
          <div
            data-testid="market-momentum-inspector"
            className="flex flex-wrap items-center justify-between gap-3 px-3 py-2 rounded-md border border-[#242422] bg-[#0D0D0C] text-xs"
          >
            <div className="flex flex-wrap items-center gap-3 font-mono-num tabular-nums">
              <div className="flex items-center gap-1.5">
                <Activity className="w-3.5 h-3.5 text-[#10B981]" />
                <strong className="text-[#F5F5F3] font-medium">
                  {inspectedCell.asset} ({inspectedCell.ticker})
                </strong>
                <span className="text-[11px] text-[#6E6D68]">
                  {inspectedCell.colorTheme.label}
                </span>
              </div>
              <span className="text-[#242422]">|</span>
              <span className="text-[#A1A09A]">
                Prev vol{' '}
                <strong className="text-[#F5F5F3] font-medium">
                  {inspectedCell.previousVolPct.toFixed(1)}%
                </strong>{' '}
                → Now{' '}
                <strong className="text-[#F5F5F3] font-medium">
                  {inspectedCell.formattedVolPct}
                </strong>{' '}
                ({inspectedCell.formattedDeltaPct})
              </span>
              <span className="text-[#242422]">|</span>
              <span className="text-[#A1A09A]">
                Spot{' '}
                <strong className="text-[#F5F5F3] font-medium">
                  $
                  {inspectedCell.spotPriceUsd.toLocaleString('en-US', {
                    minimumFractionDigits:
                      inspectedCell.spotPriceUsd >= 100 ? 2 : 4,
                    maximumFractionDigits:
                      inspectedCell.spotPriceUsd >= 100 ? 2 : 4,
                  })}
                </strong>{' '}
                · Spread <strong className="text-[#F5F5F3] font-medium">{inspectedCell.spreadCents}¢</strong>
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="market-momentum-surge-action"
                onClick={() => triggerMomentumSurge(4)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-mono-num font-medium bg-[#141413] border border-[#242422] text-[#F5F5F3] hover:bg-[#1C1C1A] transition-colors cursor-pointer"
              >
                <Zap className="w-3 h-3 text-[#10B981]" />
                <span>Inject vol surge (+4)</span>
              </button>
              {volSurgeOffset > 0 && (
                <button
                  type="button"
                  data-testid="market-momentum-reset-surge-btn"
                  onClick={resetMomentumSurge}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-mono-num font-medium bg-[#141413] border border-[#F59E0B]/45 text-[#FBBF24] hover:bg-[#1C1C1A] transition-colors cursor-pointer"
                >
                  <span>Reset surge</span>
                </button>
              )}
              {onNavigateToHub && (
                <button
                  type="button"
                  data-testid="market-momentum-open-hub-btn"
                  onClick={onNavigateToHub}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-mono-num font-medium bg-[#141413] border border-[#242422] text-[#10B981] hover:bg-[#1C1C1A] transition-colors cursor-pointer"
                >
                  <span>Inspect in 3D Hub</span>
                  <ArrowUpRight className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>
        )}
                  </div>
                </DashboardGridWidgetShell>
              </div>
            )}

            {/* Widget 11: Risk Metrics & VaR */}
            {visibleWidgetSet.has('risk-metrics') && (
              <div key="risk-metrics">
                <DashboardGridWidgetShell
                  widgetId="risk-metrics"
                  title={DASHBOARD_WIDGET_META_MAP['risk-metrics'].title}
                  category={DASHBOARD_WIDGET_META_MAP['risk-metrics'].category}
                  editable={canEditGrid}
                  locked={gridPrefs.locked}
                  onHide={handleToggleWidgetVisibility}
                >
                  <div
                    data-testid="risk-metrics-card"
                    className="krypt-card p-5 space-y-4"
                  >
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#242422]">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded bg-[#0D0D0C] border border-[#242422] flex items-center justify-center text-[#A1A09A]">
              <ShieldAlert className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span
                  data-testid="risk-metrics-overall-badge"
                  className={`inline-flex items-center gap-1.5 text-[11px] font-mono-num tabular-nums font-medium ${
                    riskSnapshot.overallSeverity === 'CRITICAL'
                      ? 'text-[#EF4444]'
                      : 'text-[#10B981]'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      riskSnapshot.overallSeverity === 'CRITICAL'
                        ? 'bg-[#EF4444]'
                        : 'bg-[#10B981]'
                    }`}
                  />
                  {riskSnapshot.overallSeverity} · Score{' '}
                  {riskSnapshot.overallRiskScore}/100
                </span>
              </div>
              <p className="text-[11px] text-[#6E6D68]">
                Exposure ratios, leverage utilization &amp;{' '}
                {riskSnapshot.confidenceLevel} parametric Value at Risk (VaR)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="hidden md:flex items-center gap-3 px-3 py-1 rounded bg-[#0D0D0C] border border-[#242422] text-[11px] font-mono-num tabular-nums">
              <div>
                <span className="text-[#6E6D68] mr-1">Gross exp</span>
                <strong
                  data-testid="risk-summary-gross-exposure"
                  className="text-[#F5F5F3]"
                >
                  {riskSnapshot.grossExposureRatioPct.toFixed(1)}%
                </strong>
              </div>
              <span className="text-[#242422]">|</span>
              <div>
                <span className="text-[#6E6D68] mr-1">Leverage</span>
                <strong
                  data-testid="risk-summary-leverage"
                  className="text-[#F5F5F3]"
                >
                  {riskSnapshot.effectiveLeverage.toFixed(2)}x /{' '}
                  {riskSnapshot.maxLeverageCap.toFixed(1)}x
                </strong>
              </div>
              <span className="text-[#242422]">|</span>
              <div>
                <span className="text-[#6E6D68] mr-1">
                  1D VaR ({riskSnapshot.confidenceLevel})
                </span>
                <strong
                  data-testid="risk-summary-var"
                  className="text-[#EF4444]"
                >
                  ${riskSnapshot.varUsd.toFixed(2)} ({riskSnapshot.varPct.toFixed(2)}%)
                </strong>
              </div>
            </div>

            <div
              role="group"
              aria-label="VaR Confidence Interval"
              className="inline-flex items-center rounded bg-[#0D0D0C] border border-[#242422] p-0.5"
            >
              {(['95%', '99%'] as const).map((conf) => (
                <button
                  key={conf}
                  type="button"
                  data-testid={`risk-confidence-${conf.replace('%', '')}`}
                  onClick={() => setRiskConfidenceLevel(conf)}
                  className={`px-2.5 py-0.5 rounded text-[11px] font-mono-num tabular-nums font-medium transition-colors cursor-pointer ${
                    riskConfidenceLevel === conf
                      ? 'bg-[#1C1C1A] text-[#F5F5F3]'
                      : 'text-[#A1A09A] hover:text-[#F5F5F3]'
                  }`}
                >
                  {conf} VaR
                </button>
              ))}
            </div>

            <button
              type="button"
              data-testid="risk-stress-shock-toggle"
              aria-pressed={riskStressShockActive}
              onClick={() => setRiskStressShockActive((prev) => !prev)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-mono-num font-medium border transition-colors cursor-pointer ${
                riskStressShockActive
                  ? 'bg-[#1C1C1A] border-[#EF4444]/50 text-[#EF4444]'
                  : 'bg-[#0D0D0C] border-[#242422] text-[#A1A09A] hover:text-[#F5F5F3]'
              }`}
            >
              <AlertTriangle className="w-3 h-3" />
              <span>
                {riskStressShockActive ? 'Stress shock: on' : 'Simulate stress shock'}
              </span>
            </button>
          </div>
        </div>

        {/* Composite Portfolio Risk Utilization Progress Bar */}
        <div className="p-3 rounded-md bg-[#0D0D0C] border border-[#242422] space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono-num tabular-nums">
            <div className="flex items-center gap-2">
              <span className="font-sans text-xs font-medium text-[#A1A09A]">
                Composite risk utilization
              </span>
              <span className="text-[#6E6D68]">·</span>
              <span className="text-[#6E6D68]">
                Notional{' '}
                <strong className="text-[#F5F5F3] font-medium">
                  $
                  {riskSnapshot.portfolioNotionalUsd.toLocaleString('en-US', {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </strong>
              </span>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-[#6E6D68]">
                Tail buffer remaining:{' '}
                <strong className="text-[#10B981] font-medium">
                  {riskSnapshot.tailBufferRemainingPct.toFixed(1)}%
                </strong>
              </span>
              <strong
                data-testid="risk-composite-score-pct"
                className="text-[#F5F5F3] font-semibold"
              >
                {riskSnapshot.overallRiskScore}% used
              </strong>
            </div>
          </div>
          <div
            role="progressbar"
            aria-label="Composite Risk Budget Utilization"
            aria-valuenow={riskSnapshot.overallRiskScore}
            aria-valuemin={0}
            aria-valuemax={100}
            className="relative h-1.5 w-full rounded-sm bg-[#1C1C1A] overflow-hidden"
          >
            <div
              className="h-full transition-all duration-300"
              style={{
                width: `${riskSnapshot.overallRiskScore}%`,
                backgroundColor:
                  riskSnapshot.overallSeverity === 'CRITICAL'
                    ? '#EF4444'
                    : '#10B981',
              }}
            />
            <span
              className="absolute top-0 bottom-0 w-[1px] bg-[#6E6D68]"
              style={{ left: '80%' }}
              title="80% Risk Budget Warning Threshold"
            />
          </div>
        </div>

        {/* 3-Column Progress-Bar Grid: Exposure Ratios | Leverage Utilization | Value at Risk (VaR) */}
        <div
          data-testid="risk-metrics-columns"
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4"
        >
          {(
            [
              {
                groupId: 'exposure',
                title: 'Exposure ratios',
                subtitle: 'Gross, net directional & sector concentration',
                items: riskSnapshot.exposureMetrics,
              },
              {
                groupId: 'leverage',
                title: 'Leverage utilization',
                subtitle: 'Book multiplier, collateral margin & slot load',
                items: riskSnapshot.leverageMetrics,
              },
              {
                groupId: 'var',
                title: `Value at Risk (${riskSnapshot.confidenceLevel} VaR)`,
                subtitle: 'Parametric VaR, CVaR tail loss & stop proximity',
                items: riskSnapshot.varMetrics,
              },
            ] as const
          ).map((column) => (
            <div
              key={column.groupId}
              data-testid={`risk-column-${column.groupId}`}
              className="p-3.5 rounded-md bg-[#0D0D0C] border border-[#242422] space-y-3 flex flex-col justify-between"
            >
              <div className="border-b border-[#242422] pb-2">
                <div className="text-xs font-medium text-[#A1A09A]">
                  {column.title}
                </div>
                <div className="text-[11px] text-[#6E6D68]">
                  {column.subtitle}
                </div>
              </div>

              <div className="space-y-3">
                {column.items.map((item) => (
                  <div
                    key={item.id}
                    data-testid={`risk-metric-row-${item.id}`}
                    className="space-y-1.5"
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-[#F5F5F3] truncate">
                          {item.label}
                        </div>
                        <div className="text-[11px] text-[#6E6D68] truncate">
                          {item.sublabel}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <strong
                          data-testid={`risk-metric-value-${item.id}`}
                          className="font-mono-num tabular-nums text-xs font-semibold text-[#F5F5F3]"
                        >
                          {item.formattedValue}
                        </strong>
                        <span
                          data-testid={`risk-metric-severity-${item.id}`}
                          className="px-1.5 py-0.5 rounded bg-[#141413] border border-[#242422] text-[10px] font-mono-num text-[#A1A09A]"
                        >
                          {item.severity}
                        </span>
                      </div>
                    </div>

                    <div
                      role="progressbar"
                      aria-label={item.label}
                      aria-valuenow={item.progressPct}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      data-testid={`risk-progress-bar-${item.id}`}
                      className="relative h-1.5 w-full rounded-sm bg-[#1C1C1A] overflow-hidden"
                    >
                      <div
                        data-testid={`risk-progress-fill-${item.id}`}
                        className="h-full transition-all duration-300"
                        style={{
                          width: `${item.progressPct}%`,
                          backgroundColor:
                            item.severity === 'CRITICAL' ? '#EF4444' : '#10B981',
                        }}
                      />
                      <span
                        className="absolute top-0 bottom-0 w-[1px] bg-[#6E6D68]"
                        style={{ left: `${item.limitThresholdPct}%` }}
                        title={`Threshold: ${item.limitLabel} (${item.limitThresholdPct}%)`}
                      />
                    </div>

                    <div className="flex items-center justify-between gap-2 text-[11px] font-mono-num tabular-nums text-[#6E6D68]">
                      <span>{item.secondaryValue}</span>
                      <span>
                        Fill{' '}
                        <strong className="text-[#A1A09A] font-medium">
                          {item.progressPct.toFixed(1)}%
                        </strong>{' '}
                        · {item.limitLabel}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
                  </div>
                </DashboardGridWidgetShell>
              </div>
            )}

            {/* Widget 12: Equity Curve */}
            {visibleWidgetSet.has('equity-curve') && (
              <div key="equity-curve">
                <DashboardGridWidgetShell
                  widgetId="equity-curve"
                  title={DASHBOARD_WIDGET_META_MAP['equity-curve'].title}
                  category={DASHBOARD_WIDGET_META_MAP['equity-curve'].category}
                  editable={canEditGrid}
                  locked={gridPrefs.locked}
                  onHide={handleToggleWidgetVisibility}
                >
                  <EquityHistoryChart
                    equitySamples={effectiveSimState.equitySamples}
                    initialCash={effectiveSimState.initialCash}
                  />
                </DashboardGridWidgetShell>
              </div>
            )}

            {/* Widget 13: System Status */}
            {visibleWidgetSet.has('system-status') && (
              <div key="system-status">
                <DashboardGridWidgetShell
                  widgetId="system-status"
                  title={DASHBOARD_WIDGET_META_MAP['system-status'].title}
                  category={DASHBOARD_WIDGET_META_MAP['system-status'].category}
                  editable={canEditGrid}
                  locked={gridPrefs.locked}
                  onHide={handleToggleWidgetVisibility}
                >
                  <div className="krypt-card p-5 space-y-3 h-full">

          <div
            className={`px-3 py-2 rounded-md border text-xs font-mono-num ${
              telemetry.kalshiVerified
                ? 'bg-[#0D0D0C] border-[#242422] text-[#10B981]'
                : 'bg-[#0D0D0C] border-[#F59E0B]/40 text-[#F59E0B]'
            }`}
          >
            {telemetry.kalshiVerified
              ? 'Kalshi API verified (Live Execution Ready)'
              : 'Kalshi API not verified (Paper / Demo Mode)'}
          </div>
          <div
            className={`px-3 py-2 rounded-md border text-xs font-mono-num ${
              simState.botAlive
                ? 'bg-[#0D0D0C] border-[#242422] text-[#10B981]'
                : 'bg-[#0D0D0C] border-[#EF4444]/40 text-[#EF4444]'
            }`}
          >
            {simState.botAlive
              ? 'Bot online and watching'
              : `${simState.botStatus || 'Bot is down'}`}
          </div>

          {!simState.botAlive && onClearFaultAndResume && (
            <button
              type="button"
              data-testid="dashboard-clear-fault-btn"
              onClick={onClearFaultAndResume}
              className="w-full py-2 px-3 rounded-md font-mono-num text-xs font-medium bg-[#141413] border border-[#10B981] text-[#10B981] hover:bg-[#1C1C1A] transition-colors cursor-pointer"
            >
              Clear fault &amp; resume bot
            </button>
          )}

          {/* 2x3 Telemetry Grid */}
          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <div className="p-2.5 rounded-md border border-[#242422] bg-[#0D0D0C]">
              <span className="text-[11px] font-medium text-[#A1A09A] block">
                Evals (24h)
              </span>
              <strong className="font-mono-num tabular-nums text-sm font-semibold text-[#F5F5F3] mt-0.5 block">
                {simState.whalesSeen}
              </strong>
            </div>
            <div className="p-2.5 rounded-md border border-[#242422] bg-[#0D0D0C]">
              <span className="text-[11px] font-medium text-[#A1A09A] block">
                Settled fills
              </span>
              <strong className="font-mono-num tabular-nums text-sm font-semibold text-[#10B981] mt-0.5 block">
                {telemetry.settledTotalTrades}
              </strong>
            </div>
            <div className="p-2.5 rounded-md border border-[#242422] bg-[#0D0D0C]">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] font-medium text-[#A1A09A] block">
                  Council evals
                </span>
                <button
                  type="button"
                  aria-label="Burst Momentum Seen"
                  onClick={() => triggerMomentumSurge(4)}
                  className="text-[10px] font-mono-num px-1.5 py-0.5 rounded bg-[#141413] border border-[#242422] text-[#A1A09A] hover:text-[#F5F5F3] cursor-pointer"
                >
                  +4
                </button>
              </div>
              <strong
                data-testid="dashboard-momentum-seen"
                className="font-mono-num tabular-nums text-sm font-semibold text-[#F5F5F3] mt-0.5 block"
              >
                {(effectiveSimState.momentumSeen ?? 0).toLocaleString('en-US')}
              </strong>
            </div>
            <div className="p-2.5 rounded-md border border-[#242422] bg-[#0D0D0C]">
              <span className="text-[11px] font-medium text-[#A1A09A] block">
                Council vetoes
              </span>
              <strong className="font-mono-num tabular-nums text-sm font-semibold text-[#F5F5F3] mt-0.5 block">
                {simState.vetoesTotal ?? 0}
              </strong>
            </div>
            <div className="p-2.5 rounded-md border border-[#242422] bg-[#0D0D0C]">
              <span className="text-[11px] font-medium text-[#A1A09A] block">
                Markets (24h)
              </span>
              <strong className="font-mono-num tabular-nums text-sm font-semibold text-[#F5F5F3] mt-0.5 block">
                {simState.marketsTracked}
              </strong>
            </div>
            <div className="p-2.5 rounded-md border border-[#242422] bg-[#0D0D0C]">
              <span className="text-[11px] font-medium text-[#A1A09A] block">
                {telemetry.marketsLiveFromKalshi ? 'Live feed updated' : 'Session synced'}
              </span>
              <strong
                data-testid="dashboard-data-timestamp"
                className="font-mono-num tabular-nums text-xs font-semibold text-[#A1A09A] mt-0.5 block"
              >
                {telemetry.lastUpdatedIso
                  ? `${new Date(telemetry.lastUpdatedIso).toLocaleString('en-US', {
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })} (${telemetry.marketsLiveFromKalshi ? 'Live' : 'Paper/Sim'})`
                  : 'Paper / Simulation Session'}
              </strong>
            </div>
          </div>

          {/* 6-Item Diagnostic List (Strictly synchronized to real runtime verification state) */}
          <div className="pt-2 border-t border-[#242422]">
            <div className="flex items-center justify-between text-xs">
              <strong className="font-medium text-[#A1A09A]">Execution checks</strong>
              <span
                className={`font-mono-num text-[11px] ${
                  simState.botAlive && telemetry.kalshiVerified
                    ? 'text-[#10B981]'
                    : 'text-[#F59E0B]'
                }`}
              >
                {simState.botAlive && telemetry.kalshiVerified
                  ? 'All checks passed'
                  : simState.botStatus || 'Paper / Standby (Offline)'}
              </span>
            </div>
            <ul className="mt-2 space-y-1 text-xs text-[#F5F5F3]">
              {[
                {
                  label: telemetry.kalshiVerified
                    ? 'Kalshi API verified (RSA-PSS)'
                    : 'Kalshi API not verified (Paper mode locked)',
                  ok: telemetry.kalshiVerified,
                },
                {
                  label: simState.botAlive
                    ? 'Supervisor engine running'
                    : 'Bot offline / standby (Kill-switch safe)',
                  ok: Boolean(simState.botAlive),
                },
                {
                  label: telemetry.marketsLiveFromKalshi
                    ? '15m crypto feed streaming (Kalshi v2)'
                    : '15m crypto quotes using local simulation snapshot',
                  ok: telemetry.marketsLiveFromKalshi,
                },
                {
                  label: `Minimum net edge gate: +${telemetry.minEdgeThresholdCents.toFixed(1)}¢`,
                  ok: true,
                },
                {
                  label: '$0.50 stop-floor guard active',
                  ok: true,
                },
                {
                  label:
                    String(simState.botStatus || '').toUpperCase().includes('KILL') ||
                    String(simState.botStatus || '').toUpperCase().includes('FAULT')
                      ? 'Emergency kill-switch / fault latch active'
                      : 'No fault latch',
                  ok:
                    !String(simState.botStatus || '').toUpperCase().includes('KILL') &&
                    !String(simState.botStatus || '').toUpperCase().includes('FAULT'),
                },
              ].map((c) => (
                <li key={c.label} className="flex items-center gap-2">
                  <span
                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                      c.ok ? 'bg-[#10B981]' : 'bg-[#F59E0B]'
                    }`}
                  />
                  <span className="text-[#A1A09A]">{c.label}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Bottom Sub-Card: 15-minute crypto */}
          <div className="p-3 rounded-md border border-[#242422] bg-[#0D0D0C]">
            <div className="text-xs font-medium text-[#A1A09A]">
              15-minute crypto strike engine
            </div>
            <div
              className={`text-xs font-mono-num font-medium mt-0.5 ${
                simState.botAlive ? 'text-[#10B981]' : 'text-[#EF4444]'
              }`}
            >
              {simState.botAlive ? 'Live — entries armed' : simState.botStatus || 'Bot down'}
            </div>
            <div className="text-[11px] font-mono-num tabular-nums text-[#6E6D68] mt-1">
              Checkpoint: {simState.checkpointTrades ?? 0}/300 fixed-model trades ·
              Synthetic veto delta: {fmtSigned(simState.syntheticTotal ?? 0)} over{' '}
              {simState.syntheticResolved ?? 0} resolved vetoes
            </div>
          </div>
                  </div>
                </DashboardGridWidgetShell>
              </div>
            )}
          </ResponsiveGridLayout>
        )}
      </div>

      <ShareCardModal
        open={Boolean(shareCardPayload)}
        onClose={() => setShareCardPayload(null)}
        payload={shareCardPayload}
      />
    </section>
  );
};
