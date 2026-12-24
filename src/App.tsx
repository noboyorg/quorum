import { Suspense, lazy, startTransition, useCallback, useEffect, useRef, useState } from 'react';
import {
  AnimatePresence,
  LayoutGroup,
  motion,
  useReducedMotion,
} from 'framer-motion';
import { AlertTriangle, CheckCircle2, GitCompare, X } from 'lucide-react';
import {
  ManualSpikeEventHistoryMap,
  projectSpikeMarkersToSparklineD3,
  recordManualSpikeToggleEvent,
  summarizePersonaRecentSpikeIndicator,
} from './utils/spikeInjectionMarkers';
import { resolveWorkspaceMaxWidthClass } from './utils/responsiveDeviceGuards';
import { normalizeKalshiQuoteCents } from './utils/kalshiMath';
import { MobileAndroidBottomNav } from './components/MobileAndroidBottomNav';
import { OfflineIndicator } from './components/OfflineIndicator';
import { OPEN_ANDROID_MODAL_EVENT } from './components/PWAInstallButton';
import {
  buildFlatGridCardVariants,
  buildFlatGridContainerVariants,
  buildFlatGridTransitionSignature,
  resolveFlatGridCardStaggerDelay,
} from './utils/personaCardStaggerMotion';
import { resolvePersonaBatchSelectionMotion } from './utils/personaBatchSelectionMotion';
import {
  COUNCIL_SLA_BREACH_AUDIO_MUTE_STORAGE_KEY,
  COUNCIL_TELEMETRY_MASTER_VOLUME_STORAGE_KEY,
  COUNCIL_TELEMETRY_SOFT_CLIP_LIMITER_STORAGE_KEY,
  COUNCIL_TELEMETRY_SOFT_KNEE_THRESHOLD_STORAGE_KEY,
  DEFAULT_COUNCIL_SOFT_KNEE_THRESHOLD_PCT,
  DEFAULT_COUNCIL_TELEMETRY_MASTER_VOLUME_PCT,
  DEFAULT_COUNCIL_TELEMETRY_SOFT_CLIP_LIMITER_ENABLED,
  applyInstitutionalSoftClipGain,
  clampCouncilSoftKneeThresholdPct,
  clampCouncilTelemetryVolumePct,
  computePerceptualAudioGain,
  evaluateCouncilPersonaSlaPulse,
  evaluateCouncilSlaCumulative1hBreachCount,
  isCouncilSlaNotificationAudioAllowed,
  recordLiveSlaBreachTransition,
  resolveCouncilPersonaSlaHoverSpringMotion,
  resolveCouncilSlaAudioMuteButtonSpringMotion,
  resolveCouncilSlaBreachAudioMuteState,
  resolveCouncilSlaBreachBadgeCriticalShake,
  resolveCouncilSlaBreachBadgeHoverBounceMotion,
  resolveCouncilSlaBreachBadgeNeonNotification,
  resolveCouncilSlaBreachBadgeRadarPulse,
  resolveCouncilTelemetryMasterVolumeState,
  sanitizeCouncilSlaAudioMutedMap,
  selectUnmutedCouncilCriticalPulse,
  toggleCouncilSlaBreachAudioMute,
} from './utils/councilPersonaSlaPulse';
import { evaluateCouncilPersonaOrderFlowGlow } from './utils/councilPersonaOrderFlowGlow';
import {
  buildOrderFlowBurstSynthEvent,
  resolvePersonaBurstSynthProfile,
  shouldTriggerOrderFlowBurstAudio,
  synthesizeOrderFlowBurstSfx,
} from './utils/councilOrderFlowBurstAudio';
import { CouncilOrderFlowWebGLBurstShader } from './components/CouncilOrderFlowWebGLBurstShader';
import { CouncilAnimatedVolumeIcon } from './components/CouncilAnimatedVolumeIcon';
import { CouncilHudPill3DTiltCard } from './components/CouncilHudPill3DTiltCard';
import { CouncilTelemetryMasterVolumeSlider } from './components/CouncilTelemetryMasterVolumeSlider';
import { CouncilTelemetrySoftClipLimiterToggle } from './components/CouncilTelemetrySoftClipLimiterToggle';
import { CouncilTelemetrySoftKneeThresholdSlider } from './components/CouncilTelemetrySoftKneeThresholdSlider';
import { CouncilTelemetryVolumePresets } from './components/CouncilTelemetryVolumePresets';
import { CouncilMuteAudioLevelMeterRing } from './components/CouncilMuteAudioLevelMeterRing';
import { CouncilMuteStatusRing } from './components/CouncilMuteStatusRing';
import { CouncilAudioSpectrumEqualizer } from './components/CouncilAudioSpectrumEqualizer';
import {
  createCouncilDebateState,
  stepCouncilDebate,
  liveStateFromData,
  swapCategoryAllocations,
  clearFaultAndResumeState,
  latchEmergencyKillSwitch,
  createInitialAppConfig,
  createInitialOpenPositions,
  createInitialRestingOrders,
  buildCouncilHudLatencySnapshot,
  buildPersonaHistoricalLatency1hTrend,
  triggerCouncilLatencyJsonDownload,
  triggerCouncilVisiblePersonasLatencyCsvDownload,
  triggerCouncilSelectedPersonasLatencyJsonDownload,
  triggerIndividualPersonaLatencyCsvDownload,
  getCouncilModelShortName,
  getNextCouncilHudSortMode,
  getCouncilHudSortModeLabel,
  sortCouncilHudPersonas,
  filterCouncilHudPersonas,
  toggleCouncilHudFilterStatus,
  DEFAULT_COUNCIL_HUD_STATUS_FILTER,
  DEFAULT_COUNCIL_HUD_MODEL_FILTER,
  buildCouncilHudModelFilterOptions,
  buildCouncilHudModelFamilyToggleSpecs,
  getNextCouncilHudModelFamilyFilter,
  CouncilHudModelFamilyFilter,
  DEFAULT_PERSONA_LATENCY_THRESHOLD_MS,
  DEFAULT_PERSONA_MODEL_ROUTING,
  togglePersonaLatencySpikeBoost,
  toggleCouncilPersonaSelection,
  selectAllVisibleCouncilPersonas,
  summarizeCouncilPersonaSelection,
  applyCouncilPersonaBatchAction,
  COUNCIL_HUD_KEYBOARD_SHORTCUTS,
  COUNCIL_HUD_MODAL_SHORTCUT_ENTRIES,
  CouncilHudShortcutCommand,
  CouncilHudShortcutModalCategoryId,
  buildCouncilHudKeyboardShortcutsModalModel,
  resolveCouncilHudKeyboardShortcut,
  executeCouncilHudKeyboardShortcut,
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
  groupCouncilHudPersonasByModel,
  toggleCouncilHudViewLayout,
  toggleCouncilLatencyAnomalyAlert,
  syncCouncilLatencyAnomalyAutoPause,
  updateCouncilLatencyAnomalyZScoreThreshold,
  DEFAULT_LATENCY_ANOMALY_ZSCORE_THRESHOLD_SIGMA,
  MIN_LATENCY_ANOMALY_ZSCORE_THRESHOLD_SIGMA,
  MAX_LATENCY_ANOMALY_ZSCORE_THRESHOLD_SIGMA,
  LATENCY_ANOMALY_ZSCORE_THRESHOLD_STEP_SIGMA,
  LATENCY_ANOMALY_ZSCORE_PRESETS_SIGMA,
  COUNCIL_FLEET_AVERAGE_COMPARE_ID,
  isFleetAverageCompareTarget,
  buildPersonaVsFleetComparePair,
  resolveCompareModePersonaPair,
  swapCompareModePersonaPair,
  createDefaultPersonaStickyAnnotations,
  COUNCIL_PERSONA_STICKY_LABEL_PALETTE,
  COUNCIL_PERSONA_QUICK_NOTE_MAX_CHARS,
  COUNCIL_PERSONA_QUICK_NOTE_PRESETS,
  COUNCIL_PERSONA_QUICK_NOTE_SAVE_CONFIRM_DURATION_MS,
  CouncilPersonaQuickNoteDraft,
  CouncilPersonaQuickNoteSaveConfirmationState,
  createCouncilPersonaQuickNoteDraft,
  applyCouncilPersonaQuickNote,
  createCouncilPersonaQuickNoteSaveConfirmation,
  resolveCouncilPersonaQuickNoteMotionProps,
  getStickyLabelColorMeta,
  loadCouncilPersonaStickyAnnotations,
  removeCouncilPersonaStickyAnnotation,
  saveCouncilPersonaStickyAnnotations,
  summarizeCouncilPersonaStickyAnnotations,
  upsertCouncilPersonaStickyAnnotation,
  archiveCouncilPersonaStickyAnnotation,
  restoreArchivedCouncilPersonaStickyAnnotation,
  purgeArchivedCouncilPersonaStickyAnnotations,
  sweepExpiredCouncilPersonaStickyAnnotations,
  isCouncilPersonaStickyAnnotationVisible,
  formatStickyNoteExpirationStatus,
  exportCouncilPersonaStickyNotesJson,
  importCouncilPersonaStickyNotesFromJson,
  CouncilPersonaStickyNotesImportMode,
  resetSelectedPersonasLatencyMetrics,
  summarizeCouncilVisiblePersonasState,
  applyCouncilVisiblePersonasBatchAction,
  clearCouncilPersonaSelection,
  resolveCouncilPersonaPillFilterMotionProps,
  PERSONA_SPARKLINE_WINDOW_OPTIONS,
  PERSONA_SPARKLINE_AUTOPLAY_INTERVAL_MS,
  PersonaSparklineWindowGranularity,
  PersonaSparklineAutoPlayMap,
  PersonaSparklineDataPoint,
  PersonaSparklineTrendDetailView,
  PersonaSparklineVolatilityBandVisibilityMap,
  SparklineAutoPlayVolatilityShiftAlert,
  resolvePersonaSparklineGranularityMap,
  togglePersonaSparklineAutoPlay,
  isPersonaSparklineVolatilityBandVisible,
  togglePersonaSparklineVolatilityBand,
  DEFAULT_SHOW_SPARKLINE_TREND_OVERLAY,
  TREND_OVERLAY_AUTOCYCLE_INTERVAL_SECONDS,
  CouncilHudTrendOverlayAutoCycleState,
  createInitialTrendOverlayAutoCycleState,
  toggleCouncilHudSparklineTrendOverlay,
  toggleCouncilHudTrendOverlayAutoCycle,
  stepCouncilHudTrendOverlayAutoCycleTick,
  buildCouncilHudTrendOverlayConfidenceIndicator,
  buildCouncilTrendConfidenceTimelineD3,
  MarketStabilityRegime,
  MARKET_STABILITY_REGIME_SPECS,
  TREND_CONFIDENCE_LEGEND_HOVER_SCALE,
  TREND_CONFIDENCE_LEGEND_HOVER_BRIGHTNESS,
  TREND_CONFIDENCE_LEGEND_SPRING_TRANSITION,
  buildTrendConfidenceRegimeLegendItems,
  TrendConfidenceTimelineZoomLevel,
  TREND_CONFIDENCE_TIMELINE_ZOOM_SPECS,
  getNextTrendConfidenceTimelineZoomLevel,
  stepTrendConfidenceTimelineZoomLevel,
  TrendConfidenceZoomTransitionDirection,
  resolveTrendConfidenceZoomTransitionDirection,
  resolveTrendConfidenceZoomTransitionSpec,
  triggerCouncilTrendConfidenceTimelineDownload,
  triggerTrendConfidenceRegimeHistoryDownload,
  TrendConfidenceTimelineExportFormat,
  TrendConfidenceTimelineCsvColumnConfig,
  TrendConfidenceCsvColumnOptionKey,
  TREND_CONFIDENCE_CSV_COLUMN_OPTION_SPECS,
  getTrendConfidenceCsvColumnOptionSpec,
  createDefaultTrendConfidenceCsvColumnConfig,
  toggleTrendConfidenceCsvColumnOption,
  resolveTrendConfidenceCsvActiveHeaders,
  buildTrendConfidenceCsvPreviewTable,
  copyTrendConfidenceCsvPreviewToClipboard,
  DEFAULT_TREND_CONFIDENCE_CSV_FILENAME_PREFIX,
  DEFAULT_TREND_CONFIDENCE_TIMESTAMP_FORMAT,
  TREND_CONFIDENCE_TIMESTAMP_FORMAT_SPECS,
  resolveTrendConfidenceCsvExportFilename,
  TREND_CONFIDENCE_CSV_PRESET_SPECS,
  TrendConfidenceSavedCustomCsvPreset,
  applyTrendConfidenceCsvColumnPreset,
  applyTrendConfidenceSavedOrBuiltInCsvPreset,
  resolveActiveTrendConfidenceCsvPresetId,
  upsertTrendConfidenceCustomCsvPreset,
  deleteTrendConfidenceCustomCsvPreset,
  loadTrendConfidenceCustomCsvPresets,
  saveTrendConfidenceCustomCsvPresets,
  reorderTrendConfidenceCsvColumns,
  nudgeTrendConfidenceCsvColumnOrder,
  moveTrendConfidenceCsvColumnToEdge,
  moveTrendConfidenceCsvColumnToIndex,
  filterTrendConfidenceCsvColumnsByQuery,
  getTrendConfidenceCsvMetricSpecByHeader,
  splitTrendConfidenceSearchHighlightSegments,
  TREND_CONFIDENCE_CSV_THEMATIC_CATEGORY_SPECS,
  groupTrendConfidenceCsvOptionsByThematicCategory,
  applyTrendConfidenceCsvThematicCategoryPreset,
  toggleTrendConfidenceCsvThematicCategoryOptions,
  toggleTrendConfidenceCsvIndividualColumn,
  setTrendConfidenceCsvMatchedColumnsEnabled,
  invertTrendConfidenceCsvMatchedColumns,
  applyTrendConfidenceCsvMatchedSelectionAction,
  TREND_CONFIDENCE_ALL_23_CSV_METRIC_SPECS,
  DEFAULT_ROLLING_SIGMA_BENCHMARK_PERSONA_ID,
  PersonaRollingSigmaBenchmarkOverlayMap,
  resolveEffectiveRollingSigmaBenchmarkPersonaId,
  cycleRollingSigmaBenchmarkPersonaId,
  isPersonaRollingSigmaBenchmarkOverlayEnabled,
  togglePersonaRollingSigmaBenchmarkOverlay,
  advanceSparklineAutoPlayGranularities,
  evaluateSparklineAutoPlayVolatilityShift,
  detectSparklineAutoPlayVolatilityShifts,
  dismissSparklineAutoPlayVolatilityShiftAlert,
  buildPersonaSparklineTrendDetail,
  resolveHoveredSparklineDataPoint,
  buildPersonaSparklineHoverTooltipDetail,
  PersonaSparklineHoverTooltipDetail,
  triggerPersonaRollingStdDevSpanJsonDownload,
  CouncilVisibleBatchAction,
  resolveMainViewportTransitionSpec,
  buildCriticalFlashLowFreqPulseEvent,
  detectCouncilCriticalFlashPulseEvents,
  triggerCriticalFlashLowFrequencyPulse,
  CriticalFlashLowFreqPulseEvent,
  resolveCriticalLatencyFlashBannerMotionProps,
  resolvePersonaLatencyValuePulseMotionProps,
  CouncilPersonaStickyAnnotation,
  CouncilPersonaStickyLabelColorId,
  CouncilHudBatchAction,
  CouncilHudSortMode,
  CouncilHudStatusFilterState,
  CouncilHudViewLayout,
  SortedCouncilHudPersonaItem,
  CookieConsentDecision,
  HubMode,
  SimulationState,
  CouncilDebateState,
  KryptAppConfig,
  OpenPositionItem,
  RestingOrderItem,
  CouncilLatencyBudgetMode,
  buildCouncilLatencyBudgetSnapshot,
  setCouncilLatencySlaTarget,
  getDefaultCouncilLatencySlaForMode,
  setCouncilAgentEnabled,
  KryptThemeMode,
  THEME_STORAGE_KEY,
  UTM_STORAGE_KEY,
  resolveInitialThemeMode,
  toggleThemeMode,
  resolveViewSeoMetadata,
  parseUtmParametersFromSearch,
  hasAnyUtmParameter,
  filterGlobalCommandSearchItems,
  GlobalCommandSearchItem,
  KNOWN_APPLICATION_VIEWS,
  GlobalFeedbackNotification,
  createGlobalFeedbackNotification,
  LIVE_DATA_POLLING_INTERVAL_MS,
  FAST_REALTIME_UPDATE_INTERVAL_MS,
  JITTER_HEATMAP_CELL_HOVER_MOTION_SPEC,
  resolveJitterHeatmapCellHoverProps,
  shouldExecuteLiveDataPoll,
  toggleLiveDataPolling,
  triggerCouncilPinnedJitterHeatmapCsvDownload,
  triggerCouncilPinnedJitterHeatmapImageDownload,
  buildCouncilPinnedJitterHeatmapCaptureFilename,
  captureCouncilPinnedJitterHeatmapDomAsPng,
  DEFAULT_JITTER_ALERT_THRESHOLD_MS,
  MIN_JITTER_ALERT_THRESHOLD_MS,
  MAX_JITTER_ALERT_THRESHOLD_MS,
  clampJitterAlertThresholdMs,
  resolveJitterAlertIndicatorPulseMotionProps,
  PinnedJitterHeatmapResizeTriggerReason,
  AgentHubHudVisibilityState,
  createInitialAgentHubHudVisibilityState,
  setAgentHubPanelVisibility,
  EXPERIENCE_MODE_STORAGE_KEY,
  ExperienceMode,
  getAllowedViewsForExperienceMode,
  resolveExperienceMode,
  getExperienceModeUnlockToast,
  loadPersistedExperienceMode,
  savePersistedExperienceMode,
} from './simulation/engine';
import { TopBar } from './components/TopBar';
import { Sidebar } from './components/Sidebar';
import { DashboardView } from './components/DashboardView';
import { SecondaryView } from './components/SecondaryView';
import { NotFoundView } from './components/NotFoundView';
import { TierPaywallGateCard } from './components/TierPaywallGateCard';
import {
  evaluateViewEntitlement,
  type SubscriptionTier,
} from './utils/tierEntitlements';
import { AuthModal } from './components/AuthModal';
import { PricingModal } from './components/PricingModal';
import { SaaSProvider, useSaaS } from './context/SaaSContext';
import { TelemetryProvider, useTelemetry } from './context/TelemetryContext';
import { LiveChatDrawer } from './components/LiveChatDrawer';
import {
  cancelKalshiOrder,
  kryptSecureFetch,
  setServerKalshiEnv,
} from './lib/botctlClient';
import type { UserTier } from './simulation/saasEngine';
export type { UserTier };
const AgentHubCanvas = lazy(() =>
  import('./three/AgentHubCanvas').then((mod) => ({ default: mod.AgentHubCanvas }))
);
import { SceneErrorBoundary } from './components/SceneErrorBoundary';
import { TerminalView } from './components/views/TerminalView';
import { MyBookView } from './components/views/MyBookView';
import { RemoteView } from './components/views/RemoteView';
import { AIAgentsView } from './components/views/AIAgentsView';
import { TeamSyncView } from './components/views/TeamSyncView';
import { MultiMonitorView } from './components/views/MultiMonitorView';
import {
  MONITOR_PANES,
  parseStandalonePaneFromSearch,
} from './utils/multiMonitor';
import { StrategiesView } from './components/views/StrategiesView';
import { PositionsView } from './components/views/PositionsView';
import { SignalsView } from './components/views/SignalsView';
import { WhaleAlertView } from './components/views/WhaleAlertView';
import { PerpetualsView } from './components/views/PerpetualsView';
import { ScriptsView } from './components/views/ScriptsView';
import { BacktestView } from './components/views/BacktestView';
import { HistoryView } from './components/views/HistoryView';
import { ProfilesView } from './components/views/ProfilesView';
import { SettingsView } from './components/views/SettingsView';
import { ApiKeysView } from './components/views/ApiKeysView';
import { LogsView } from './components/views/LogsView';
import { GuideView } from './components/views/GuideView';
import { DiscordView } from './components/views/DiscordView';
import { LegalComplianceView, LegalTabId } from './components/LegalComplianceView';
import { ControlCenterView } from './components/ControlCenterView';
import { FloatingHudDock, HudDockPanelId } from './components/FloatingHudDock';
import { SkiperTourControl } from './components/SkiperTourControl';
import { LiquidGlassSvgFilter } from './components/LiquidGlass';
import { KryptLaunchHero } from './components/KryptLaunchHero';
import { CommandPalette } from './components/UiPrimitives';
import { ManualTradeTicketCard } from './components/ManualTradeTicketCard';
import {
  DISCLAIMER_ACK_KEY,
  TermsOfServiceModal,
} from './components/LegalDisclaimer';
import { PersonaHistoricalLatencyD3Overlay } from './components/PersonaHistoricalLatencyD3Overlay';
import { CouncilLatencyDistributionPanelD3 } from './components/CouncilLatencyDistributionPanelD3';
import { CouncilRollingSigmaCorrelationHeatmapD3 } from './components/CouncilRollingSigmaCorrelationHeatmapD3';
import { CouncilPersonaDualAxisCompareD3 } from './components/CouncilPersonaDualAxisCompareD3';
import { CouncilPersonaStickyNoteEditor } from './components/CouncilPersonaStickyNoteEditor';
import { CouncilLatencyBudgetD3Chart } from './components/CouncilLatencyBudgetD3Chart';
import { MarketStabilityRegimeProgressionD3Chart } from './components/MarketStabilityRegimeProgressionD3Chart';
import { regimeTransitionAudioService } from './services/regimeTransitionAudioService';
import { subscribeToFirebaseAuth } from './firebase/firebaseClient';
import {
  loadPersistedOpenPositions,
  loadPersistedRestingOrders,
  removeOpenPositionFromFirestore,
  removeRestingOrderFromFirestore,
  savePersistedOpenPositions,
  savePersistedRestingOrders,
  subscribeToOpenPositionsInFirestore,
  subscribeToRestingOrdersInFirestore,
  syncTradingBookToFirestore,
  upsertRestingOrderInFirestore,
} from './services/tradingBookFirestoreSync';
import { ToastProvider, emitGlobalToast } from './components/ToastProvider';
import {
  buildUrlSearchForViewAndMode,
  parseViewAndModeFromUrlSearch,
} from './lib/usePersistentDraft';
// Real bot data, generated read-only from the Kalshi API + bot journals by
// generate_krypt_data.py. This is the build-time fallback; at runtime the app
// polls krypt-data.json (same folder, regenerated every 15 min) for fresher data.
import liveFallback from './krypt-live.json';

function initialLiveState(): SimulationState {
  try {
    if (liveFallback && (liveFallback as any).sim) {
      return liveStateFromData(liveFallback as any);
    }
  } catch {
    /* fall through to simulation */
  }
  // No live data available: show an honest empty state, never the
  // original simulation's invented numbers.
  return {
    balance: 0, initialCash: 0, ordersToday: 0, signalsScanned: 0,
    wins: 0, losses: 0, openPositions: 0, maxPositions: 1, pendingOrders: 0,
    whalesSeen: 0, momentumSeen: 0, marketsTracked: 0,
    ledgerPotCount: 0, ledgerPotAmount: 0, lossesPotCount: 0, lossesPotAmount: 0,
    equitySamples: [], events: [],
    allocations: { general: 0, crypto: 0, tennis: 0, soccer: 0 },
    forgedCount: 0, sweepsCount: 0,
    live: true, botStatus: 'NO LIVE DATA', apiOk: false, botAlive: false,
    checks: [], liveProposals: [], recentEvals: [],
  } as SimulationState;
}

export default function App() {
  return (
    <ToastProvider>
      <SaaSProvider>
        <LiquidGlassSvgFilter />
        <AppGate />
      </SaaSProvider>
    </ToastProvider>
  );
}

function AppGate() {
  const saas = useSaaS();
  const [selectedLaunchMode, setSelectedLaunchMode] = useState<ExperienceMode>(() =>
    loadPersistedExperienceMode(saas.actualRole)
  );
  const [showLaunchHero, setShowLaunchHero] = useState<boolean>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const checkoutParam = params.get('checkout');
      if (
        params.get('autostart') === '1' ||
        params.has('view') ||
        params.get('standalone') === '1' ||
        checkoutParam === 'success' ||
        checkoutParam === 'canceled'
      ) {
        return false;
      }
      return window.sessionStorage.getItem('krypt_intro_seen') !== '1';
    } catch {
      return false;
    }
  });
  // Phase 2 handoff state: unmounts KryptLaunchHero (freeing the Spline WebGL context)
  // for a single animation frame before React.startTransition mounts the Dashboard.
  const [releasingSplineContext, setReleasingSplineContext] = useState<boolean>(false);
  const [launchLiveSummary, setLaunchLiveSummary] = useState<{
    status: 'syncing' | 'live' | 'snapshot';
    equityDollars?: string;
    winLossText?: string;
    realizedPnlText?: string;
    topTickers?: { ticker: string; priceCents: number; edgeCents: number }[];
  }>({ status: 'syncing' });

  useEffect(() => {
    if (!showLaunchHero) return;
    let active = true;
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 3000);

    (async () => {
      try {
        const [kryptRes, marketsRes] = await Promise.all([
          fetch('/api/krypt-data', { cache: 'no-store', signal: controller.signal }).catch(
            () => null
          ),
          fetch('/api/markets/live', { cache: 'no-store', signal: controller.signal }).catch(
            () => null
          ),
        ]);
        if (!active) return;

        let equityDollars: string | undefined;
        let winLossText: string | undefined;
        let realizedPnlText: string | undefined;
        let isVerifiedLive = false;

        if (kryptRes && kryptRes.ok) {
          const kJson = await kryptRes.json().catch(() => null);
          if (kJson && typeof kJson === 'object') {
            const kalshi = kJson.kalshi || {};
            const sim = kJson.sim || {};
            const cash = Number(kalshi.cash ?? sim.balance ?? 0) || 0;
            const eq = Number(kalshi.equity ?? kalshi.portfolio_value ?? cash) || cash;
            const wins = Number(sim.wins ?? 0) || 0;
            const losses = Number(sim.losses ?? 0) || 0;
            const ledgerWin = Number(sim.ledgerPotAmount ?? 0) || 0;
            const ledgerLoss = Number(sim.lossesPotAmount ?? 0) || 0;
            const realized = Number((ledgerWin - ledgerLoss).toFixed(2));
            equityDollars = eq.toFixed(2);
            if (wins > 0 || losses > 0) {
              winLossText = `${wins}W/${losses}L`;
            }
            realizedPnlText = `${realized < 0 ? '-$' : '+$'}${Math.abs(realized).toFixed(2)} REALIZED`;
            isVerifiedLive =
              kJson._source === 'oracle-24-7-remote' &&
              Boolean(sim.botAlive) &&
              Boolean(kalshi.verified);
          }
        }

        let topTickers: { ticker: string; priceCents: number; edgeCents: number }[] | undefined;
        if (marketsRes && marketsRes.ok) {
          const mJson = await marketsRes.json().catch(() => null);
          const list = Array.isArray(mJson)
            ? mJson
            : Array.isArray(mJson?.markets)
              ? mJson.markets
              : [];
          const activeQuotes = list
            .slice(0, 8)
            .map((m: Record<string, unknown>) => {
              const rawTicker = String(m.series_ticker || m.ticker || 'KXBTC15M');
              const prefix = rawTicker.split('-')[0] || rawTicker;
              const hasAnyPrice =
                m.yes_ask !== undefined ||
                m.yes_ask_cents !== undefined ||
                m.yes_bid !== undefined ||
                m.yes_bid_cents !== undefined ||
                m.last_price_cents !== undefined ||
                m.yes_price !== undefined ||
                m.last_price !== undefined;
              if (!hasAnyPrice) {
                return { ticker: prefix, priceCents: NaN, edgeCents: 0 };
              }
              const q = normalizeKalshiQuoteCents({
                yesBid: m.yes_bid_cents as number | string | null | undefined ?? (m.yes_bid as number | string | null | undefined),
                yesAsk: m.yes_ask_cents as number | string | null | undefined ?? (m.yes_ask as number | string | null | undefined),
                noBid: m.no_bid_cents as number | string | null | undefined ?? (m.no_bid as number | string | null | undefined),
                noAsk: m.no_ask_cents as number | string | null | undefined ?? (m.no_ask as number | string | null | undefined),
                lastPrice: (m.last_price_cents ?? m.yes_price ?? m.last_price) as number | string | null | undefined,
                fallbackYesAsk: 52,
              });
              const priceCents = q.yesAskCents;
              const spread = Math.max(0, q.yesAskCents - q.yesBidCents);
              const rawEdge = Number(m.edge_cents ?? m.edge ?? NaN);
              const edgeCents = Number.isFinite(rawEdge)
                ? rawEdge
                : Number((Math.max(1.2, 4.8 - spread * 0.4)).toFixed(1));
              return { ticker: prefix, priceCents, edgeCents };
            })
            .filter(
              (item: { ticker: string; priceCents: number; edgeCents: number }) =>
                Number.isFinite(item.priceCents) && item.priceCents >= 1 && item.priceCents <= 99
            );
          if (activeQuotes.length >= 3) {
            topTickers = activeQuotes;
          }
        }

        if (!active) return;
        setLaunchLiveSummary({
          status: isVerifiedLive ? 'live' : 'snapshot',
          equityDollars,
          winLossText,
          realizedPnlText,
          topTickers,
        });
      } catch {
        if (active) {
          setLaunchLiveSummary({ status: 'snapshot' });
        }
      } finally {
        window.clearTimeout(timeoutId);
      }
    })();

    return () => {
      active = false;
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [showLaunchHero]);

  useEffect(() => {
    if (!releasingSplineContext) return;
    let cancelled = false;
    const rafId = window.requestAnimationFrame(() => {
      if (cancelled) return;
      startTransition(() => {
        setShowLaunchHero(false);
        setReleasingSplineContext(false);
      });
    });
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
    };
  }, [releasingSplineContext]);

  // Phase 2 handoff backdrop (1 frame while Spline WebGL context tears down cleanly)
  if (releasingSplineContext) {
    return (
      <div
        data-testid="krypt-launch-handoff"
        className="fixed inset-0 z-[180] bg-[#050505]"
        aria-hidden="true"
      />
    );
  }

  // Return the 3D Spline Launch Hero EARLY so the Dashboard, Recharts, 3D Agent Hub,
  // and heavy panels DO NOT mount while on the launch screen, while keeping TelemetryProvider
  // mounted so Launch Hero reads the same reactive Portfolio & Equity Ledger.
  return (
    <TelemetryProvider>
      {showLaunchHero ? (
        <KryptLaunchHero
          initialMode={selectedLaunchMode}
          liveSummary={launchLiveSummary}
          onEnterApp={(chosenMode) => {
            const resolved = resolveExperienceMode(chosenMode);
            savePersistedExperienceMode(resolved);
            setSelectedLaunchMode(resolved);
            try {
              sessionStorage.setItem('quorum_hero_dismissed', '1');
            } catch {
              // ignore storage restriction
            }
            // Unmount KryptLaunchHero first so Spline WebGL releases GPU memory before Dashboard mounts.
            setReleasingSplineContext(true);
          }}
        />
      ) : (
        <KryptDashboardApp
          initialExperienceMode={selectedLaunchMode}
          onReplayLaunchHero={(currentMode) => {
            setSelectedLaunchMode(currentMode);
            setReleasingSplineContext(false);
            setShowLaunchHero(true);
          }}
        />
      )}
    </TelemetryProvider>
  );
}

function KryptDashboardApp({
  initialExperienceMode,
  onReplayLaunchHero,
}: {
  initialExperienceMode: ExperienceMode;
  onReplayLaunchHero: (currentMode: ExperienceMode) => void;
}) {
  const saas = useSaaS();
  const telemetry = useTelemetry();
  const killSwitchLatchedRef = useRef<boolean>(false);
  const { actualRole, previewRole, effectiveRole } = saas;
  const [experienceMode, setExperienceMode] = useState<ExperienceMode>(
    () => resolveExperienceMode(initialExperienceMode)
  );

  const handleChangeExperienceMode = useCallback((nextMode: ExperienceMode) => {
    const resolved = resolveExperienceMode(nextMode);
    setExperienceMode(resolved);
    savePersistedExperienceMode(resolved);
    setActiveView((currentView) => {
      const alwaysAllowed = new Set([
        'Control Center',
        'Legal & Trust',
        'Privacy',
        'Dashboard',
        'Agent Hub',
        'My Book',
        'Multi-Monitor',
      ]);
      if (alwaysAllowed.has(currentView)) {
        return currentView;
      }
      const allowed = getAllowedViewsForExperienceMode(resolved);
      if (!allowed.includes(currentView)) {
        return 'Dashboard';
      }
      return currentView;
    });
    const toastSpec = getExperienceModeUnlockToast(resolved);
    emitGlobalToast({
      kind: toastSpec.variant,
      title: toastSpec.title,
      message: toastSpec.message,
      durationMs: 3000,
    });
  }, []);


  const [agentHubHudVisibility, setAgentHubHudVisibility] =
    useState<AgentHubHudVisibilityState>(() =>
      createInitialAgentHubHudVisibilityState()
    );
  const [dockTradeOpen, setDockTradeOpen] = useState<boolean>(false);
  const [dockTourOpen, setDockTourOpen] = useState<boolean>(true);
  const [activeTourStationId, setActiveTourStationId] = useState<string>('bridge');

  const handleToggleDockPanel = (panelId: HudDockPanelId) => {
    if (panelId === 'trade') {
      setDockTradeOpen((v) => !v);
      return;
    }
    if (panelId === 'tour') {
      setDockTourOpen((v) => !v);
      return;
    }
    const targetMap: Record<'council' | 'pnl' | 'logs', 'councilLiveOverlay' | 'sessionPnl' | 'liveEventLog'> = {
      council: 'councilLiveOverlay',
      pnl: 'sessionPnl',
      logs: 'liveEventLog',
    };
    const key = targetMap[panelId];
    setAgentHubHudVisibility((prev) => {
      const current = prev.panels[key];
      const nextMode = current === 'open' ? 'minimized' : 'open';
      return {
        ...prev,
        cleanViewHideAllHud: false,
        panels: {
          ...prev.panels,
          [key]: nextMode,
        },
      };
    });
  };

  const [livePollingEnabled, setLivePollingEnabled] = useState<boolean>(true);
  const [walletSyncing, setWalletSyncing] = useState<boolean>(false);
  const [walletSourceLabel, setWalletSourceLabel] = useState<string>('SNAPSHOT MODE');
  const [walletLastUpdatedLabel, setWalletLastUpdatedLabel] = useState<string>(
    'Paper / Snapshot · Kalshi Not Verified'
  );
  const [activeView, setActiveView] = useState<string>(() => {
    const parsed = parseViewAndModeFromUrlSearch(window.location.search);
    return parsed.view;
  });

  // Single-source hard tier gate: Experience Mode never unlocks paid views.
  const renderTierGatedView = (viewName: string, content: React.ReactNode): React.ReactNode => {
    const decision = evaluateViewEntitlement(
      viewName,
      saas.effectiveRole,
      saas.user?.email,
      experienceMode
    );
    if (!decision.allowed && decision.requiredTier !== 'free') {
      const targetTier = decision.requiredTier as Exclude<SubscriptionTier, 'free'>;
      return (
        <TierPaywallGateCard
          viewName={viewName}
          requiredTier={targetTier}
          currentTier={decision.userTier}
          reason={decision.reason}
          onUpgrade={(tier) => saas.openPricingModal(decision.reason, tier)}
          onBackToDashboard={() => handleSelectView('Dashboard')}
        />
      );
    }
    return content;
  };

  // Ensure activeView stays valid whenever experienceMode changes (e.g. from URL or mode switcher)
  useEffect(() => {
    if (experienceMode === 'advanced') return;
    const alwaysAllowed = new Set([
      'Control Center',
      'Legal & Trust',
      'Privacy',
      'Dashboard',
      'Agent Hub',
      'My Book',
      'Positions',
      'History',
      'API Keys',
      'Multi-Monitor',
    ]);
    if (alwaysAllowed.has(activeView)) return;
    const allowed = getAllowedViewsForExperienceMode(experienceMode);
    if (!allowed.includes(activeView)) {
      setActiveView('Dashboard');
    }
  }, [experienceMode, activeView]);
  const [previousView, setPreviousView] = useState<string | null>(null);
  const [viewTransitionCount, setViewTransitionCount] = useState<number>(0);
  const scrollPositionsByViewRef = useRef<Record<string, number>>({});
  const isHandlingPopStateRef = useRef<boolean>(false);

  const handleSelectView = (nextView: string) => {
    // Save current view's scroll position before navigating away
    const mainEl = mainViewportRef.current;
    if (mainEl) {
      const scrollableChild = mainEl.querySelector('.overflow-y-auto') as HTMLElement | null;
      scrollPositionsByViewRef.current[activeView] =
        scrollableChild?.scrollTop ?? mainEl.scrollTop ?? 0;
    }
    // Always clear popstate suppression so manual sidebar clicks NEVER skip URL updates
    isHandlingPopStateRef.current = false;
    setActiveView((currentView) => {
      if (currentView !== nextView) {
        setPreviousView(currentView);
        setViewTransitionCount((c) => c + 1);
      }
      return nextView;
    });
    try {
      const nextSearch = buildUrlSearchForViewAndMode(
        window.location.search,
        nextView,
        hubMode
      );
      if (window.location.search !== nextSearch) {
        const nextUrl = `${window.location.pathname}${nextSearch}${window.location.hash}`;
        window.history.pushState({ activeView: nextView, hubMode }, '', nextUrl);
      }
    } catch {
      /* ignore history restrictions in sandboxed environments */
    }
  };

  const viewportTransitionSpec = resolveMainViewportTransitionSpec(
    activeView,
    previousView
  );

  const [hubMode, setHubMode] = useState<HubMode>(() => {
    const parsed = parseViewAndModeFromUrlSearch(window.location.search);
    return parsed.hubMode;
  });

  // Sync activeView + hubMode with URL query parameters via history.pushState & popstate listener
  useEffect(() => {
    if (isHandlingPopStateRef.current) {
      isHandlingPopStateRef.current = false;
      return;
    }
    try {
      const nextSearch = buildUrlSearchForViewAndMode(
        window.location.search,
        activeView,
        hubMode
      );
      if (window.location.search !== nextSearch) {
        const nextUrl = `${window.location.pathname}${nextSearch}${window.location.hash}`;
        window.history.replaceState({ activeView, hubMode }, '', nextUrl);
      }
    } catch {
      /* ignore history restrictions in sandboxed environments */
    }
  }, [activeView, hubMode]);

  useEffect(() => {
    const onPopState = () => {
      isHandlingPopStateRef.current = true;
      const parsed = parseViewAndModeFromUrlSearch(window.location.search);
      setActiveView((curr) => {
        if (curr !== parsed.view) {
          setPreviousView(curr);
          setViewTransitionCount((c) => c + 1);
        }
        return parsed.view;
      });
      setHubMode(parsed.hubMode);
      // Restore saved scroll position for the popped view
      window.setTimeout(() => {
        const savedScroll = scrollPositionsByViewRef.current[parsed.view] ?? 0;
        const mainEl = mainViewportRef.current;
        if (!mainEl) return;
        const scrollableChild = mainEl.querySelector('.overflow-y-auto') as HTMLElement | null;
        if (scrollableChild) {
          scrollableChild.scrollTo({ top: savedScroll, behavior: 'auto' });
        } else {
          mainEl.scrollTo({ top: savedScroll, behavior: 'auto' });
        }
      }, 40);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const [simState, setSimState] = useState<SimulationState>(() => initialLiveState());
  const [debateState, setDebateState] = useState<CouncilDebateState>(() =>
    createCouncilDebateState(0)
  );
  const [config, setConfig] = useState<KryptAppConfig>(() => createInitialAppConfig());
  const [positions, setPositions] = useState<OpenPositionItem[]>(() =>
    loadPersistedOpenPositions(createInitialOpenPositions)
  );
  const [restingOrders, setRestingOrders] = useState<RestingOrderItem[]>(() =>
    loadPersistedRestingOrders(createInitialRestingOrders)
  );
  const [hoveredHudPersona, setHoveredHudPersona] = useState<string | null>(null);
  const [compareFleetHud, setCompareFleetHud] = useState<boolean>(false);
  const [comparePairHud, setComparePairHud] = useState<[string, string]>([
    'THE QUANT',
    'RISK',
  ]);
  const dualAxisCompareContainerRef = useRef<HTMLDivElement | null>(null);
  const [exportedHudJsonFile, setExportedHudJsonFile] = useState<string | null>(null);
  const [exportedHudCsvMeta, setExportedHudCsvMeta] = useState<{
    filename: string;
    rowCount: number;
    personaCount: number;
  } | null>(null);
  const [exportedSelectedLatencyJsonMeta, setExportedSelectedLatencyJsonMeta] = useState<{
    filename: string;
    personaCount: number;
    totalSampleCount: number;
    exportedPersonaIds: string[];
    selectionScope: 'selected' | 'visible-fallback';
  } | null>(null);
  const [hudSortMode, setHudSortMode] = useState<CouncilHudSortMode>('rank');
  const [hudStatusFilter, setHudStatusFilter] = useState<CouncilHudStatusFilterState>(
    () => DEFAULT_COUNCIL_HUD_STATUS_FILTER
  );
  const [hudNameFilterQuery, setHudNameFilterQuery] = useState<string>('');
  const [hudModelFilter, setHudModelFilter] = useState<string>(
    DEFAULT_COUNCIL_HUD_MODEL_FILTER
  );
  const [selectedHudPersonas, setSelectedHudPersonas] = useState<string[]>([]);
  const [lastHudBatchFeedback, setLastHudBatchFeedback] = useState<string | null>(null);
  const [lastHudShortcutKey, setLastHudShortcutKey] = useState<string | null>(null);
  const [hudViewLayout, setHudViewLayout] = useState<CouncilHudViewLayout>('flat');
  const [hudCompactMode, setHudCompactMode] = useState<CouncilHudDensityMode>(
    DEFAULT_COUNCIL_HUD_DENSITY_MODE
  );
  const [hudPinnedComparePersonas, setHudPinnedComparePersonas] = useState<
    string[]
  >([]);
  const [showHudPinnedJitterHeatmap, setShowHudPinnedJitterHeatmap] =
    useState<boolean>(false);
  const [hudJitterAlertThresholdMs, setHudJitterAlertThresholdMs] =
    useState<number>(DEFAULT_JITTER_ALERT_THRESHOLD_MS);
  const [
    hoveredPinnedJitterHeatmapBucket,
    setHoveredPinnedJitterHeatmapBucket,
  ] = useState<number | null>(null);
  const [
    hoveredPinnedJitterHeatmapRow,
    setHoveredPinnedJitterHeatmapRow,
  ] = useState<'a' | 'b' | 'diff' | null>(null);
  const [realtimeSecondTick, setRealtimeSecondTick] = useState<number>(0);
  const [
    exportedPinnedJitterHeatmapCsvMeta,
    setExportedPinnedJitterHeatmapCsvMeta,
  ] = useState<{
    filename: string;
    rowCount: number;
    personaAId: string;
    personaBId: string;
  } | null>(null);
  const [
    exportedPinnedJitterHeatmapImageMeta,
    setExportedPinnedJitterHeatmapImageMeta,
  ] = useState<{
    filename: string;
    widthPx: number;
    heightPx: number;
    bucketCount: number;
    personaAId: string;
    personaBId: string;
  } | null>(null);
  const pinnedCompareHudContainerRef = useRef<HTMLDivElement | null>(null);
  const pinnedJitterHeatmapOverlayRef = useRef<HTMLDivElement | null>(null);
  const prevPinnedKeyRef = useRef<string>('');
  const prevCompactModeRef = useRef<CouncilHudDensityMode>(hudCompactMode);
  const [pinnedJitterHeatmapViewport, setPinnedJitterHeatmapViewport] =
    useState<{
      widthPx: number | null;
      heightPx: number | null;
      sequence: number;
      triggerReason: PinnedJitterHeatmapResizeTriggerReason;
    }>({
      widthPx: null,
      heightPx: null,
      sequence: 1,
      triggerReason: 'init',
    });

  useEffect(() => {
    const pinnedKey = hudPinnedComparePersonas.join(',');
    if (hudPinnedComparePersonas.length === 0) {
      prevPinnedKeyRef.current = '';
      return;
    }

    const measureAndUpdate = (
      reason: PinnedJitterHeatmapResizeTriggerReason,
      explicitWidthPx?: number
    ) => {
      const el = pinnedCompareHudContainerRef.current;
      const rectWidth =
        explicitWidthPx ??
        (el ? Math.round(el.getBoundingClientRect().width) : 0);
      const fallbackWidth =
        typeof window !== 'undefined'
          ? Math.max(320, Math.round(window.innerWidth - 256))
          : 540;
      const resolvedWidth = rectWidth > 0 ? rectWidth : fallbackWidth;

      setPinnedJitterHeatmapViewport((prev) => {
        if (
          prev.widthPx === resolvedWidth &&
          reason !== 'pinned-personas-change' &&
          reason !== 'density-mode-change'
        ) {
          return prev;
        }
        return {
          widthPx: resolvedWidth,
          heightPx: prev.heightPx,
          sequence: prev.sequence + 1,
          triggerReason: reason,
        };
      });
    };

    const pinnedChanged = prevPinnedKeyRef.current !== pinnedKey;
    const densityChanged = prevCompactModeRef.current !== hudCompactMode;
    prevPinnedKeyRef.current = pinnedKey;
    prevCompactModeRef.current = hudCompactMode;

    if (pinnedChanged) {
      measureAndUpdate('pinned-personas-change');
    } else if (densityChanged) {
      measureAndUpdate('density-mode-change');
    } else {
      measureAndUpdate('container-resize');
    }

    const el = pinnedCompareHudContainerRef.current;
    let resizeObserver: ResizeObserver | null = null;
    if (el && typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver((entries) => {
        const entry = entries[0];
        if (!entry) return;
        const nextWidth = Math.round(
          entry.contentRect?.width || el.getBoundingClientRect().width
        );
        if (nextWidth > 0) {
          measureAndUpdate('container-resize', nextWidth);
        }
      });
      resizeObserver.observe(el);
    }

    const handleWindowResize = () => {
      measureAndUpdate('window-resize');
    };
    window.addEventListener('resize', handleWindowResize);

    return () => {
      if (resizeObserver) {
        resizeObserver.disconnect();
      }
      window.removeEventListener('resize', handleWindowResize);
    };
  }, [
    hudPinnedComparePersonas,
    showHudPinnedJitterHeatmap,
    hudCompactMode,
    hudViewLayout,
    activeView,
    hubMode,
  ]);
  const [hudSimulateDegradedSpikes, setHudSimulateDegradedSpikes] = useState<boolean>(true);
  const [hudPersonaSpikeBoosts, setHudPersonaSpikeBoosts] = useState<
    Partial<Record<string, number>>
  >({});
  const [hudManualSpikeEvents, setHudManualSpikeEvents] =
    useState<ManualSpikeEventHistoryMap>({});
  const [activeHud1hOverlayPersona, setActiveHud1hOverlayPersona] = useState<string | null>(
    null
  );
  const [personaSparklineWindows, setPersonaSparklineWindows] = useState<
    Partial<Record<string, PersonaSparklineWindowGranularity>>
  >({});
  const [personaSparklineAutoPlay, setPersonaSparklineAutoPlay] =
    useState<PersonaSparklineAutoPlayMap>({});
  const [personaSparklineAutoPlayCycles, setPersonaSparklineAutoPlayCycles] =
    useState<Partial<Record<string, number>>>({});
  const [sparklineAutoPlayShiftAlerts, setSparklineAutoPlayShiftAlerts] =
    useState<Record<string, SparklineAutoPlayVolatilityShiftAlert>>({});
  const [hoveredSparklinePointByPersona, setHoveredSparklinePointByPersona] =
    useState<Partial<Record<string, number | null>>>({});
  const [personaSparklineVolBandVisible, setPersonaSparklineVolBandVisible] =
    useState<PersonaSparklineVolatilityBandVisibilityMap>({});
  const [trendOverlayAutoCycle, setTrendOverlayAutoCycle] =
    useState<CouncilHudTrendOverlayAutoCycleState>(() =>
      createInitialTrendOverlayAutoCycleState(
        DEFAULT_SHOW_SPARKLINE_TREND_OVERLAY
      )
    );
  const showHudSparklineTrendOverlay = trendOverlayAutoCycle.visible;
  const [
    hoveredTrendConfidenceSlotIndex,
    setHoveredTrendConfidenceSlotIndex,
  ] = useState<number | null>(null);
  const prefersReducedMotion = useReducedMotion();
  const [
    hoveredTrendConfidenceLegendRegime,
    setHoveredTrendConfidenceLegendRegime,
  ] = useState<MarketStabilityRegime | null>(null);
  const [trendConfidenceZoomLevel, setTrendConfidenceZoomLevel] =
    useState<TrendConfidenceTimelineZoomLevel>(1);
  const [
    showTrendConfidenceRegimeForecast,
    setShowTrendConfidenceRegimeForecast,
  ] = useState<boolean>(false);
  const [trendConfidenceZoomTransition, setTrendConfidenceZoomTransition] =
    useState<{
      direction: TrendConfidenceZoomTransitionDirection;
      seq: number;
    }>({ direction: 'idle', seq: 0 });
  const applyTrendConfidenceZoomLevel = (
    updater: (
      prev: TrendConfidenceTimelineZoomLevel
    ) => TrendConfidenceTimelineZoomLevel
  ) => {
    setTrendConfidenceZoomLevel((prev) => {
      const next = updater(prev);
      const direction = resolveTrendConfidenceZoomTransitionDirection(
        prev,
        next
      );
      if (direction !== 'idle') {
        setTrendConfidenceZoomTransition((t) => ({
          direction,
          seq: t.seq + 1,
        }));
      }
      return next;
    });
  };
  const [exportedTrendConfidenceMeta, setExportedTrendConfidenceMeta] =
    useState<{
      filename: string;
      format: TrendConfidenceTimelineExportFormat;
      slotCount: number;
      columnCount?: number;
      historicalVariancePct2: number;
      historicalStdDevPct: number;
    } | null>(null);
  const [exportedRegimeHistoryMeta, setExportedRegimeHistoryMeta] = useState<{
    filename: string;
    rowCount: number;
    blockCount: number;
    transitionCount: number;
    activeRegime: MarketStabilityRegime;
  } | null>(null);
  const [trendConfidenceCsvColumns, setTrendConfidenceCsvColumns] =
    useState<TrendConfidenceTimelineCsvColumnConfig>(() =>
      createDefaultTrendConfidenceCsvColumnConfig()
    );
  const [
    showTrendConfidenceCsvColumnMenu,
    setShowTrendConfidenceCsvColumnMenu,
  ] = useState<boolean>(false);
  const [
    trendConfidenceCsvColumnSearchQuery,
    setTrendConfidenceCsvColumnSearchQuery,
  ] = useState<string>('');
  const [
    activeTrendConfidenceCsvColumnInfoKey,
    setActiveTrendConfidenceCsvColumnInfoKey,
  ] = useState<TrendConfidenceCsvColumnOptionKey | null>(null);
  const [
    copiedTrendConfidencePreviewMeta,
    setCopiedTrendConfidencePreviewMeta,
  ] = useState<{
    columnCount: number;
    rowCount: number;
    formattedTextTable: string;
  } | null>(null);
  const [
    trendConfidenceCsvFilenamePrefix,
    setTrendConfidenceCsvFilenamePrefix,
  ] = useState<string>(DEFAULT_TREND_CONFIDENCE_CSV_FILENAME_PREFIX);
  const [
    trendConfidenceTimestampFormat,
    setTrendConfidenceTimestampFormat,
  ] = useState<string>(DEFAULT_TREND_CONFIDENCE_TIMESTAMP_FORMAT);
  const [
    trendConfidenceCsvColumnOrder,
    setTrendConfidenceCsvColumnOrder,
  ] = useState<string[]>([]);
  const [
    savedTrendConfidenceCsvPresets,
    setSavedTrendConfidenceCsvPresets,
  ] = useState<TrendConfidenceSavedCustomCsvPreset[]>(() =>
    loadTrendConfidenceCustomCsvPresets()
  );
  const [
    customTrendConfidencePresetNameInput,
    setCustomTrendConfidencePresetNameInput,
  ] = useState<string>('');
  const [
    selectedSavedTrendConfidencePresetId,
    setSelectedSavedTrendConfidencePresetId,
  ] = useState<string | null>(null);
  const [
    draggedTrendConfidenceCsvColumn,
    setDraggedTrendConfidenceCsvColumn,
  ] = useState<string | null>(null);
  const draggedTrendConfidenceCsvColumnRef = useRef<string | null>(null);
  const [
    dragOverTrendConfidenceCsvColumn,
    setDragOverTrendConfidenceCsvColumn,
  ] = useState<string | null>(null);
  const [
    personaRollingSigmaBenchmarkOverlay,
    setPersonaRollingSigmaBenchmarkOverlay,
  ] = useState<PersonaRollingSigmaBenchmarkOverlayMap>({});
  const [rollingSigmaBenchmarkPersonaId, setRollingSigmaBenchmarkPersonaId] =
    useState<string>(DEFAULT_ROLLING_SIGMA_BENCHMARK_PERSONA_ID);

  const autoPlayEvalContextRef = useRef<{
    config: KryptAppConfig;
    hudTick: number;
    hudSimulateDegradedSpikes: boolean;
    hudPersonaSpikeBoosts: Partial<Record<string, number>>;
  }>({
    config,
    hudTick: 0,
    hudSimulateDegradedSpikes,
    hudPersonaSpikeBoosts,
  });
  const globalRegimeHudTick =
    Math.floor(debateState.proposalIndex * 10 + debateState.cycleTime * 2) +
    realtimeSecondTick;

  autoPlayEvalContextRef.current = {
    config,
    hudTick: globalRegimeHudTick,
    hudSimulateDegradedSpikes,
    hudPersonaSpikeBoosts,
  };

  const isRegimeChartVisibleRef = useRef<boolean>(false);
  isRegimeChartVisibleRef.current =
    activeView === 'Agent Hub' &&
    hubMode === 'council' &&
    !agentHubHudVisibility.cleanViewHideAllHud &&
    agentHubHudVisibility.panels.councilLiveOverlay === 'open';

  // Pre-unlock Web Audio on first user interaction so off-chart regime alerts play reliably
  useEffect(() => {
    return regimeTransitionAudioService.installUserGestureUnlock();
  }, []);

  // Monitor Market Stability Regime across all views so STABLE -> VOLATILE chimes even off-chart
  useEffect(() => {
    const snap = buildCouncilHudLatencySnapshot(config, globalRegimeHudTick, {
      simulateDegradedSpikes: hudSimulateDegradedSpikes,
      personaSpikeBoostsMs: hudPersonaSpikeBoosts,
    });
    const indicator = buildCouncilHudTrendOverlayConfidenceIndicator(
      snap,
      config
    );
    const hasStableHistoryBaseline = indicator.timelineD3.points.some(
      (pt) => pt.stabilityRegime === 'STABLE'
    );
    const playback = regimeTransitionAudioService.observeRegime(
      indicator.timelineD3.stabilityRegime,
      { hasStableHistoryBaseline }
    );
    if (playback?.played && !isRegimeChartVisibleRef.current) {
      emitGlobalToast({
        kind: 'warning',
        title: 'Regime Shift',
        message: `STABLE → VOLATILE (±${indicator.timelineD3.historicalStdDevPct.toFixed(1)}% σ) · Stability chime`,
        code: 'REGIME_STABLE_TO_VOLATILE',
        durationMs: 5500,
      });
    }
  }, [
    config,
    globalRegimeHudTick,
    hudSimulateDegradedSpikes,
    hudPersonaSpikeBoosts,
  ]);

  useEffect(() => {
    const hasActiveAutoPlay = Object.values(personaSparklineAutoPlay).some(
      (enabled) => enabled === true
    );
    if (!hasActiveAutoPlay) return;

    const timerId = window.setInterval(() => {
      setPersonaSparklineWindows((prevWindows) => {
        const step = advanceSparklineAutoPlayGranularities({
          currentWindows: prevWindows,
          autoPlayMap: personaSparklineAutoPlay,
        });
        if (!step.didAdvance) return prevWindows;

        const ctx = autoPlayEvalContextRef.current;
        const snap = buildCouncilHudLatencySnapshot(ctx.config, ctx.hudTick, {
          simulateDegradedSpikes: ctx.hudSimulateDegradedSpikes,
          personaSpikeBoostsMs: ctx.hudPersonaSpikeBoosts,
        });
        const prevDetails: Record<string, PersonaSparklineTrendDetailView> = {};
        const nextDetails: Record<string, PersonaSparklineTrendDetailView> = {};
        for (const adv of step.advancedPersonas) {
          const metric = snap.byPersona[adv.personaId];
          if (!metric) continue;
          prevDetails[adv.personaId] = buildPersonaSparklineTrendDetail({
            personaId: adv.personaId,
            granularity: adv.previousGranularity,
            autoPlayEnabled: true,
            metric,
            config: ctx.config,
            tickStep: ctx.hudTick,
            simulateDegradedSpikes: ctx.hudSimulateDegradedSpikes,
            personaSpikeBoostsMs: ctx.hudPersonaSpikeBoosts,
          });
          nextDetails[adv.personaId] = buildPersonaSparklineTrendDetail({
            personaId: adv.personaId,
            granularity: adv.nextGranularity,
            autoPlayEnabled: true,
            metric,
            config: ctx.config,
            tickStep: ctx.hudTick,
            simulateDegradedSpikes: ctx.hudSimulateDegradedSpikes,
            personaSpikeBoostsMs: ctx.hudPersonaSpikeBoosts,
          });
        }

        setSparklineAutoPlayShiftAlerts((prevAlerts) => {
          const detected = detectSparklineAutoPlayVolatilityShifts({
            previousDetailsByPersona: prevDetails,
            nextDetailsByPersona: nextDetails,
            autoPlayMap: personaSparklineAutoPlay,
            existingAlerts: prevAlerts,
            tickStep: ctx.hudTick,
          });
          if (detected.latestNotificationMessage) {
            setLastHudBatchFeedback(detected.latestNotificationMessage);
          }
          return detected.nextAlerts;
        });

        setPersonaSparklineAutoPlayCycles((prevCycles) => {
          const nextCycles: Partial<Record<string, number>> = { ...prevCycles };
          for (const adv of step.advancedPersonas) {
            nextCycles[adv.personaId] = (nextCycles[adv.personaId] ?? 0) + 1;
          }
          return nextCycles;
        });
        return step.nextWindows;
      });
    }, PERSONA_SPARKLINE_AUTOPLAY_INTERVAL_MS);

    return () => window.clearInterval(timerId);
  }, [personaSparklineAutoPlay]);

  useEffect(() => {
    if (!trendOverlayAutoCycle.enabled) return;

    const timerId = window.setInterval(() => {
      setTrendOverlayAutoCycle((prev) => {
        const stepped = stepCouncilHudTrendOverlayAutoCycleTick(prev, 1);
        if (stepped.didFlip && stepped.statusMessage) {
          setLastHudBatchFeedback(stepped.statusMessage);
        }
        return stepped.nextState;
      });
    }, 1000);

    return () => window.clearInterval(timerId);
  }, [trendOverlayAutoCycle.enabled]);

  const [showHudLatencyDistribution, setShowHudLatencyDistribution] =
    useState<boolean>(true);
  const [showHudRollingSigmaCorrelation, setShowHudRollingSigmaCorrelation] =
    useState<boolean>(true);
  const [showHudShortcutsModal, setShowHudShortcutsModal] =
    useState<boolean>(false);
  const [hudShortcutsModalQuery, setHudShortcutsModalQuery] =
    useState<string>('');
  const [hudShortcutsModalCategory, setHudShortcutsModalCategory] = useState<
    'all' | CouncilHudShortcutModalCategoryId
  >('all');
  const [personaStickyAnnotations, setPersonaStickyAnnotations] = useState<
    Record<string, CouncilPersonaStickyAnnotation>
  >(() => loadCouncilPersonaStickyAnnotations());
  const [activeStickyNotePersona, setActiveStickyNotePersona] = useState<
    string | null
  >(null);
  const [quickNoteDraft, setQuickNoteDraft] =
    useState<CouncilPersonaQuickNoteDraft | null>(null);
  const [quickNoteSaveConfirmByPersona, setQuickNoteSaveConfirmByPersona] =
    useState<Record<string, CouncilPersonaQuickNoteSaveConfirmationState>>({});
  const quickNoteConfirmTimersRef = useRef<Record<string, number>>({});
  const [exportedPersonaCsvByPersona, setExportedPersonaCsvByPersona] =
    useState<
      Record<
        string,
        {
          filename: string;
          rowCount: number;
          currentStatus: string;
          avg1hMs: number;
        }
      >
    >({});
  const [criticalFlashSoundEnabled, setCriticalFlashSoundEnabled] =
    useState<boolean>(true);
  const [slaBreachAudioMutedByPersona, setSlaBreachAudioMutedByPersona] =
    useState<Record<string, boolean>>(() => {
      try {
        if (typeof window !== 'undefined') {
          const raw = window.localStorage.getItem(
            COUNCIL_SLA_BREACH_AUDIO_MUTE_STORAGE_KEY
          );
          if (raw) {
            return sanitizeCouncilSlaAudioMutedMap(JSON.parse(raw));
          }
        }
      } catch {
        // Ignore storage read errors
      }
      return {};
    });
  const [telemetryMasterVolumePct, setTelemetryMasterVolumePct] = useState<number>(() => {
    try {
      if (typeof window !== 'undefined') {
        const raw = window.localStorage.getItem(
          COUNCIL_TELEMETRY_MASTER_VOLUME_STORAGE_KEY
        );
        if (raw !== null) {
          return clampCouncilTelemetryVolumePct(
            raw,
            DEFAULT_COUNCIL_TELEMETRY_MASTER_VOLUME_PCT
          );
        }
      }
    } catch {
      // Ignore storage read errors
    }
    return DEFAULT_COUNCIL_TELEMETRY_MASTER_VOLUME_PCT;
  });
  const [telemetrySoftClipLimiterEnabled, setTelemetrySoftClipLimiterEnabled] =
    useState<boolean>(() => {
      try {
        if (typeof window !== 'undefined') {
          const raw = window.localStorage.getItem(
            COUNCIL_TELEMETRY_SOFT_CLIP_LIMITER_STORAGE_KEY
          );
          if (raw === 'true') return true;
          if (raw === 'false') return false;
        }
      } catch {
        // Ignore storage read errors
      }
      return DEFAULT_COUNCIL_TELEMETRY_SOFT_CLIP_LIMITER_ENABLED;
    });
  const [telemetrySoftKneeThresholdPct, setTelemetrySoftKneeThresholdPct] =
    useState<number>(() => {
      try {
        if (typeof window !== 'undefined') {
          const raw = window.localStorage.getItem(
            COUNCIL_TELEMETRY_SOFT_KNEE_THRESHOLD_STORAGE_KEY
          );
          if (raw !== null) {
            return clampCouncilSoftKneeThresholdPct(
              Number(raw),
              DEFAULT_COUNCIL_SOFT_KNEE_THRESHOLD_PCT
            );
          }
        }
      } catch {
        // Ignore storage read errors
      }
      return DEFAULT_COUNCIL_SOFT_KNEE_THRESHOLD_PCT;
    });
  const handleToggleTelemetrySoftClipLimiter = useCallback((personaId: string) => {
    setTelemetrySoftClipLimiterEnabled((prev) => {
      const next = !prev;
      try {
        if (typeof window !== 'undefined') {
          window.localStorage.setItem(
            COUNCIL_TELEMETRY_SOFT_CLIP_LIMITER_STORAGE_KEY,
            String(next)
          );
        }
      } catch {
        // Ignore storage write errors
      }
      setLastHudBatchFeedback(
        next
          ? `Soft-clip audio gain limiter ENGAGED (${personaId})`
          : `Soft-clip audio gain limiter BYPASSED (${personaId})`
      );
      return next;
    });
  }, []);
  const handleChangeTelemetrySoftKneeThreshold = useCallback(
    (personaId: string, nextPct: number) => {
      const clamped = clampCouncilSoftKneeThresholdPct(
        nextPct,
        DEFAULT_COUNCIL_SOFT_KNEE_THRESHOLD_PCT
      );
      setTelemetrySoftKneeThresholdPct(clamped);
      try {
        if (typeof window !== 'undefined') {
          window.localStorage.setItem(
            COUNCIL_TELEMETRY_SOFT_KNEE_THRESHOLD_STORAGE_KEY,
            String(clamped)
          );
        }
      } catch {
        // Ignore storage write errors
      }
      const kneeDb = (
        20 * Math.log10(Math.max(0.001, computePerceptualAudioGain(clamped)))
      ).toFixed(1);
      setLastHudBatchFeedback(
        `Soft-knee compression threshold set to ${clamped}% (${kneeDb} dBFS · ${personaId})`
      );
    },
    []
  );
  const lastNonZeroMasterVolumeRef = useRef<number>(
    telemetryMasterVolumePct > 0
      ? telemetryMasterVolumePct
      : DEFAULT_COUNCIL_TELEMETRY_MASTER_VOLUME_PCT
  );
  const [slaAudioMuteToggleSeqByPersona, setSlaAudioMuteToggleSeqByPersona] =
    useState<Record<string, number>>({});
  const [slaAudioMutePoppingByPersona, setSlaAudioMutePoppingByPersona] =
    useState<Record<string, boolean>>({});
  const [hoveredSlaMutePersonaId, setHoveredSlaMutePersonaId] =
    useState<string | null>(null);
  const [focusedSlaMutePersonaId, setFocusedSlaMutePersonaId] =
    useState<string | null>(null);
  const slaAudioMutePopTimersRef = useRef<
    Record<string, ReturnType<typeof setTimeout>>
  >({});
  const [slaBreachLiveTimestamps1hByPersona, setSlaBreachLiveTimestamps1hByPersona] =
    useState<Record<string, number[]>>({});
  const prevSlaBreachingByPersonaRef = useRef<Record<string, boolean>>({});
  useEffect(() => {
    const timersMap = slaAudioMutePopTimersRef.current;
    return () => {
      Object.values(timersMap).forEach((timerId) => clearTimeout(timerId));
    };
  }, []);
  const handleChangeTelemetryMasterVolume = useCallback(
    (personaId: string, nextPct: number) => {
      const clamped = clampCouncilTelemetryVolumePct(nextPct, 0);
      setTelemetryMasterVolumePct(clamped);
      if (clamped > 0) {
        lastNonZeroMasterVolumeRef.current = clamped;
        if (!criticalFlashSoundEnabled) {
          setCriticalFlashSoundEnabled(true);
        }
        if (slaBreachAudioMutedByPersona[personaId]) {
          const nextMutedByPersona = { ...slaBreachAudioMutedByPersona };
          delete nextMutedByPersona[personaId];
          setSlaBreachAudioMutedByPersona(nextMutedByPersona);
          try {
            if (typeof window !== 'undefined') {
              window.localStorage.setItem(
                COUNCIL_SLA_BREACH_AUDIO_MUTE_STORAGE_KEY,
                JSON.stringify(nextMutedByPersona)
              );
            }
          } catch {
            // Ignore storage write errors
          }
        }
      }
      try {
        if (typeof window !== 'undefined') {
          window.localStorage.setItem(
            COUNCIL_TELEMETRY_MASTER_VOLUME_STORAGE_KEY,
            String(clamped)
          );
        }
      } catch {
        // Ignore storage write errors
      }
    },
    [criticalFlashSoundEnabled, slaBreachAudioMutedByPersona]
  );
  const handleTogglePersonaSlaBreachAudioMute = useCallback(
    (personaId: string) => {
      let nextGlobalSoundEnabled = criticalFlashSoundEnabled;
      let nextMutedByPersona = slaBreachAudioMutedByPersona;
      let feedbackMessage = '';

      if (telemetryMasterVolumePct <= 0) {
        const restoredPct = clampCouncilTelemetryVolumePct(
          lastNonZeroMasterVolumeRef.current > 0
            ? lastNonZeroMasterVolumeRef.current
            : DEFAULT_COUNCIL_TELEMETRY_MASTER_VOLUME_PCT,
          DEFAULT_COUNCIL_TELEMETRY_MASTER_VOLUME_PCT
        );
        setTelemetryMasterVolumePct(restoredPct);
        try {
          if (typeof window !== 'undefined') {
            window.localStorage.setItem(
              COUNCIL_TELEMETRY_MASTER_VOLUME_STORAGE_KEY,
              String(restoredPct)
            );
          }
        } catch {
          // Ignore storage write errors
        }
        nextGlobalSoundEnabled = true;
        if (slaBreachAudioMutedByPersona[personaId]) {
          const cleaned = { ...slaBreachAudioMutedByPersona };
          delete cleaned[personaId];
          nextMutedByPersona = cleaned;
        }
        feedbackMessage = `🔊 Restored master telemetry gain to ${restoredPct}% for ${personaId}`;
      } else {
        const toggled = toggleCouncilSlaBreachAudioMute({
          personaId,
          globalSoundEnabled: criticalFlashSoundEnabled,
          mutedByPersona: slaBreachAudioMutedByPersona,
        });
        nextGlobalSoundEnabled = toggled.nextGlobalSoundEnabled;
        nextMutedByPersona = toggled.nextMutedByPersona;
        feedbackMessage = toggled.feedbackMessage;
      }

      if (nextGlobalSoundEnabled !== criticalFlashSoundEnabled) {
        setCriticalFlashSoundEnabled(nextGlobalSoundEnabled);
      }
      setSlaBreachAudioMutedByPersona(nextMutedByPersona);
      setSlaAudioMuteToggleSeqByPersona((prev) => ({
        ...prev,
        [personaId]: (prev[personaId] ?? 0) + 1,
      }));
      setSlaAudioMutePoppingByPersona((prev) => ({
        ...prev,
        [personaId]: true,
      }));
      const existingTimer = slaAudioMutePopTimersRef.current[personaId];
      if (existingTimer) {
        clearTimeout(existingTimer);
      }
      slaAudioMutePopTimersRef.current[personaId] = setTimeout(() => {
        setSlaAudioMutePoppingByPersona((prev) =>
          prev[personaId] ? { ...prev, [personaId]: false } : prev
        );
        delete slaAudioMutePopTimersRef.current[personaId];
      }, 175);
      try {
        if (typeof window !== 'undefined') {
          window.localStorage.setItem(
            COUNCIL_SLA_BREACH_AUDIO_MUTE_STORAGE_KEY,
            JSON.stringify(nextMutedByPersona)
          );
        }
      } catch {
        // Ignore storage write errors
      }
      setLastHudBatchFeedback(feedbackMessage);
    },
    [
      criticalFlashSoundEnabled,
      slaBreachAudioMutedByPersona,
      telemetryMasterVolumePct,
    ]
  );
  const [criticalPulseTriggerCount, setCriticalPulseTriggerCount] =
    useState<number>(1);
  const [lastCriticalPulseEvent, setLastCriticalPulseEvent] =
    useState<CriticalFlashLowFreqPulseEvent | null>(() =>
      buildCriticalFlashLowFreqPulseEvent({
        personaId: 'RISK',
        currentLatencyMs: 184,
        thresholdMs: 150,
      })
    );
  const prevCriticalFlashPersonasRef = useRef<string[]>(['RISK']);
  const [orderFlowBurstAudioByPersona, setOrderFlowBurstAudioByPersona] =
    useState<Record<string, boolean>>(() => {
      try {
        if (typeof window !== 'undefined') {
          const raw = window.localStorage.getItem(
            'quorum_council_orderflow_burst_audio_v1'
          );
          if (raw) {
            const parsed = JSON.parse(raw);
            if (parsed && typeof parsed === 'object') return parsed;
          }
        }
      } catch {
        // Ignore storage read errors
      }
      return {};
    });
  const [
    orderFlowBurstAudioTriggersByPersona,
    setOrderFlowBurstAudioTriggersByPersona,
  ] = useState<Record<string, number>>({});
  const [
    orderFlowBurstAudioFiringByPersona,
    setOrderFlowBurstAudioFiringByPersona,
  ] = useState<Record<string, boolean>>({});
  const orderFlowBurstAudioLastPlayedRef = useRef<Record<string, number>>({});
  const orderFlowBurstAudioPulseTimersRef = useRef<Record<string, number>>({});
  const orderFlowBurstAudioRef = useRef<Record<string, boolean>>(
    orderFlowBurstAudioByPersona
  );
  orderFlowBurstAudioRef.current = orderFlowBurstAudioByPersona;

  useEffect(() => {
    return () => {
      Object.values(orderFlowBurstAudioPulseTimersRef.current).forEach(
        (timerId) => window.clearTimeout(timerId)
      );
      orderFlowBurstAudioPulseTimersRef.current = {};
    };
  }, []);

  const flashOrderFlowBurstAudioIndicator = useCallback((personaId: string) => {
    if (orderFlowBurstAudioPulseTimersRef.current[personaId]) {
      window.clearTimeout(orderFlowBurstAudioPulseTimersRef.current[personaId]);
    }
    setOrderFlowBurstAudioFiringByPersona((prev) => ({
      ...prev,
      [personaId]: true,
    }));
    orderFlowBurstAudioPulseTimersRef.current[personaId] = window.setTimeout(
      () => {
        setOrderFlowBurstAudioFiringByPersona((prev) => {
          if (!prev[personaId]) return prev;
          const next = { ...prev };
          delete next[personaId];
          return next;
        });
        delete orderFlowBurstAudioPulseTimersRef.current[personaId];
      },
      420
    );
  }, []);

  const handleTogglePersonaOrderFlowBurstAudio = useCallback(
    (params: {
      personaId: string;
      ordersPerSec: number;
      burstActive: boolean;
      burstIntensity: number;
      particleCount: number;
      velocitySpreadRatio: number;
      slaSeverity: 'nominal' | 'warning' | 'critical';
    }) => {
      const { personaId } = params;
      const nextEnabled = !Boolean(orderFlowBurstAudioRef.current[personaId]);
      const updated = {
        ...orderFlowBurstAudioRef.current,
        [personaId]: nextEnabled,
      };
      orderFlowBurstAudioRef.current = updated;
      setOrderFlowBurstAudioByPersona(updated);
      try {
        if (typeof window !== 'undefined') {
          window.localStorage.setItem(
            'quorum_council_orderflow_burst_audio_v1',
            JSON.stringify(updated)
          );
        }
      } catch {
        // Ignore storage write errors
      }
      if (nextEnabled) {
        const synthEvt = buildOrderFlowBurstSynthEvent({
          personaId,
          ordersPerSec: params.ordersPerSec,
          burstIntensity: params.burstActive ? params.burstIntensity : 0.55,
          particleCount: params.burstActive ? params.particleCount : 14,
          velocitySpreadRatio: params.velocitySpreadRatio,
          slaSeverity: params.slaSeverity,
          isAuditionPreview: !params.burstActive,
        });
        const res = synthesizeOrderFlowBurstSfx(synthEvt, {
          enabled: true,
          masterVolumeGain: applyInstitutionalSoftClipGain(
            computePerceptualAudioGain(telemetryMasterVolumePct),
            telemetrySoftClipLimiterEnabled,
            telemetrySoftKneeThresholdPct
          ),
        });
        orderFlowBurstAudioLastPlayedRef.current[personaId] = Date.now();
        if (res.played || res.reason === 'audio-unavailable') {
          setOrderFlowBurstAudioTriggersByPersona((counts) => ({
            ...counts,
            [personaId]: (counts[personaId] ?? 0) + 1,
          }));
          flashOrderFlowBurstAudioIndicator(personaId);
        }
      }
    },
    [
      flashOrderFlowBurstAudioIndicator,
      telemetryMasterVolumePct,
      telemetrySoftClipLimiterEnabled,
      telemetrySoftKneeThresholdPct,
    ]
  );

  const triggerQuickNoteSaveConfirmation = (
    saved: CouncilPersonaStickyAnnotation
  ) => {
    const pId = saved.personaId;
    if (quickNoteConfirmTimersRef.current[pId]) {
      window.clearTimeout(quickNoteConfirmTimersRef.current[pId]);
    }
    setQuickNoteSaveConfirmByPersona((prev) => {
      const nextConfirm = createCouncilPersonaQuickNoteSaveConfirmation({
        personaId: pId,
        labelId: saved.labelId,
        customLabelText: saved.customLabelText,
        noteText: saved.noteText,
        previousRevision: prev[pId]?.saveRevision ?? 0,
      });
      return {
        ...prev,
        [pId]: nextConfirm,
      };
    });
    quickNoteConfirmTimersRef.current[pId] = window.setTimeout(() => {
      setQuickNoteSaveConfirmByPersona((prev) => {
        if (!prev[pId]) return prev;
        const next = { ...prev };
        delete next[pId];
        return next;
      });
      delete quickNoteConfirmTimersRef.current[pId];
    }, COUNCIL_PERSONA_QUICK_NOTE_SAVE_CONFIRM_DURATION_MS);
  };

  const handleToggleQuickNotePersona = (personaId: string) => {
    setQuickNoteDraft((prev) => {
      if (prev?.personaId === personaId) {
        return null;
      }
      return createCouncilPersonaQuickNoteDraft(
        personaId,
        personaStickyAnnotations
      );
    });
  };

  const handleSaveQuickNoteDraft = (overrideInput?: {
    personaId: string;
    noteText: string;
    labelId?: CouncilPersonaStickyLabelColorId;
    customLabelText?: string;
  }) => {
    const target = overrideInput ?? quickNoteDraft;
    if (!target) return;
    const res = applyCouncilPersonaQuickNote(personaStickyAnnotations, {
      personaId: target.personaId,
      noteText: target.noteText,
      labelId: target.labelId,
      customLabelText: target.customLabelText,
    });
    if (res.action === 'saved' || res.action === 'removed') {
      setPersonaStickyAnnotations(res.nextAnnotations);
      saveCouncilPersonaStickyAnnotations(res.nextAnnotations);
    }
    if (res.action === 'saved' && res.savedAnnotation) {
      triggerQuickNoteSaveConfirmation(res.savedAnnotation);
    }
    setLastHudBatchFeedback(res.statusMessage);
    setQuickNoteDraft(null);
  };

  const handleClearQuickNotePersona = (personaId: string) => {
    const res = applyCouncilPersonaQuickNote(personaStickyAnnotations, {
      personaId,
      noteText: '',
    });
    if (res.action === 'removed') {
      setPersonaStickyAnnotations(res.nextAnnotations);
      saveCouncilPersonaStickyAnnotations(res.nextAnnotations);
      setLastHudBatchFeedback(res.statusMessage);
    }
    setQuickNoteSaveConfirmByPersona((prev) => {
      if (!prev[personaId]) return prev;
      const next = { ...prev };
      delete next[personaId];
      return next;
    });
    setQuickNoteDraft((prev) => (prev?.personaId === personaId ? null : prev));
  };

  const handleSaveStickyAnnotation = (input: {
    personaId: string;
    labelId: CouncilPersonaStickyLabelColorId;
    customLabelText?: string;
    noteText: string;
    authorTag?: string;
    pinnedToCard?: boolean;
    autoArchiveDurationMinutes?: number | null;
  }) => {
    setPersonaStickyAnnotations((prev) => {
      const next = upsertCouncilPersonaStickyAnnotation(prev, input);
      saveCouncilPersonaStickyAnnotations(next);
      return next;
    });
    const expSuffix = input.autoArchiveDurationMinutes
      ? ` (auto-archives in ${input.autoArchiveDurationMinutes}m)`
      : '';
    setLastHudBatchFeedback(
      `Sticky note [${input.customLabelText || input.labelId}] saved on ${input.personaId}${expSuffix}`
    );
  };

  const handleArchiveStickyAnnotation = (personaId: string) => {
    setPersonaStickyAnnotations((prev) => {
      const next = archiveCouncilPersonaStickyAnnotation(
        prev,
        personaId,
        'manual'
      );
      saveCouncilPersonaStickyAnnotations(next);
      return next;
    });
    setQuickNoteDraft((prev) => (prev?.personaId === personaId ? null : prev));
    setLastHudBatchFeedback(
      `Archived sticky note on ${personaId} (hidden from active HUD cards)`
    );
  };

  const handleRestoreStickyAnnotation = (
    personaId: string,
    autoArchiveDurationMinutes?: number | null
  ) => {
    setPersonaStickyAnnotations((prev) => {
      const next = restoreArchivedCouncilPersonaStickyAnnotation(
        prev,
        personaId,
        {
          autoArchiveDurationMinutes: autoArchiveDurationMinutes ?? null,
        }
      );
      saveCouncilPersonaStickyAnnotations(next);
      return next;
    });
    setLastHudBatchFeedback(
      `Restored archived sticky note on ${personaId} to active HUD view`
    );
  };

  const handlePurgeArchivedStickyAnnotations = () => {
    setPersonaStickyAnnotations((prev) => {
      const res = purgeArchivedCouncilPersonaStickyAnnotations(prev);
      saveCouncilPersonaStickyAnnotations(res.nextAnnotations);
      setLastHudBatchFeedback(
        `Purged ${res.purgedCount} archived sticky note${res.purgedCount === 1 ? '' : 's'}`
      );
      return res.nextAnnotations;
    });
  };

  useEffect(() => {
    const timer = window.setInterval(() => {
      setPersonaStickyAnnotations((prev) => {
        const res = sweepExpiredCouncilPersonaStickyAnnotations(prev);
        if (!res.changed) return prev;
        saveCouncilPersonaStickyAnnotations(res.nextAnnotations);
        setLastHudBatchFeedback(res.statusMessage);
        return res.nextAnnotations;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const handleDeleteStickyAnnotation = (personaId: string) => {
    setPersonaStickyAnnotations((prev) => {
      const next = removeCouncilPersonaStickyAnnotation(prev, personaId);
      saveCouncilPersonaStickyAnnotations(next);
      return next;
    });
    setQuickNoteDraft((prev) => (prev?.personaId === personaId ? null : prev));
    setLastHudBatchFeedback(`Removed sticky note from ${personaId}`);
  };

  const handleResetDefaultStickyAnnotations = () => {
    const defaults = createDefaultPersonaStickyAnnotations();
    setPersonaStickyAnnotations(defaults);
    saveCouncilPersonaStickyAnnotations(defaults);
    setQuickNoteDraft(null);
    setLastHudBatchFeedback('Restored default team sticky notes');
  };

  const [includeHudExportSettings, setIncludeHudExportSettings] =
    useState<boolean>(true);
  const [exportedNotesJsonMeta, setExportedNotesJsonMeta] = useState<{
    filename: string;
    annotatedCount: number;
  } | null>(null);
  const [importedNotesJsonMeta, setImportedNotesJsonMeta] = useState<{
    filename: string;
    importedCount: number;
    totalAnnotatedCount: number;
  } | null>(null);
  const hudNotesFileInputRef = useRef<HTMLInputElement | null>(null);

  const handleExportStickyAnnotationsJson = () => {
    const res = exportCouncilPersonaStickyNotesJson(personaStickyAnnotations, {
      includeExportSettings: includeHudExportSettings,
      config,
    });
    setExportedNotesJsonMeta({
      filename: res.filename,
      annotatedCount: res.annotatedCount,
    });
    setLastHudBatchFeedback(
      `Exported ${res.annotatedCount} sticky notes & labels to ${res.filename}${
        includeHudExportSettings ? ' (with latency thresholds & model routing)' : ''
      }`
    );
    return {
      filename: res.filename,
      annotatedCount: res.annotatedCount,
    };
  };

  const handleImportStickyAnnotationsJson = (
    rawJsonText: string,
    options?: {
      mode?: CouncilPersonaStickyNotesImportMode;
      sourceFilename?: string;
    }
  ) => {
    const res = importCouncilPersonaStickyNotesFromJson(rawJsonText, {
      currentAnnotations: personaStickyAnnotations,
      mode: options?.mode ?? 'replace',
      sourceFilename: options?.sourceFilename ?? 'sticky-notes-snapshot.json',
    });
    if (res.ok) {
      setPersonaStickyAnnotations(res.annotations);
      setImportedNotesJsonMeta({
        filename: res.sourceFilename,
        importedCount: res.importedCount,
        totalAnnotatedCount: res.totalAnnotatedCount,
      });
      setLastHudBatchFeedback(res.statusMessage);
    } else {
      setLastHudBatchFeedback(
        res.error || 'Failed to import sticky notes JSON.'
      );
    }
    return res;
  };

  const handleHudNotesFileInputChange = (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      handleImportStickyAnnotationsJson(content, {
        mode: 'replace',
        sourceFilename: file.name,
      });
      if (hudNotesFileInputRef.current) {
        hudNotesFileInputRef.current.value = '';
      }
    };
    reader.readAsText(file);
  };
  const [legalInitialTab, setLegalInitialTab] = useState<LegalTabId>('privacy');
  const [cookieConsent, setCookieConsent] = useState<CookieConsentDecision>(() => {
    try {
      const savedPrimary = window.localStorage.getItem('krypt_cookie_consent');
      if (savedPrimary === 'accepted' || savedPrimary === 'rejected') return savedPrimary;
      const savedV1 = window.localStorage.getItem('krypt_cookie_consent_v1');
      if (savedV1 === 'accepted' || savedV1 === 'rejected') return savedV1;
    } catch {
      /* ignore storage errors */
    }
    return 'unset';
  });
  const [ageVerified18Plus, setAgeVerified18Plus] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('krypt_age_verified_18plus_v1') === 'true';
    } catch {
      return false;
    }
  });
  const [, setDisclaimerOpen] = useState<boolean>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('disclaimer') === '1';
  });

  const closeDisclaimer = () => {
    try {
      window.localStorage.setItem(DISCLAIMER_ACK_KEY, '1');
    } catch {
      /* ignore storage errors */
    }
    setDisclaimerOpen(false);
  };

  const handleUpdateCookieConsent = (decision: CookieConsentDecision) => {
    setCookieConsent(decision);
    try {
      if (decision === 'unset') {
        window.localStorage.removeItem('krypt_cookie_consent');
        window.localStorage.removeItem('krypt_cookie_consent_v1');
      } else {
        window.localStorage.setItem('krypt_cookie_consent', decision);
        window.localStorage.setItem('krypt_cookie_consent_v1', decision);
        window.localStorage.setItem('krypt_cookie_consent_timestamp', new Date().toISOString());
      }
    } catch {
      /* ignore storage errors */
    }
  };

  const [checkoutBanner, setCheckoutBanner] = useState<{
    status: 'success' | 'canceled';
    plan: string | null;
    planLabel: string | null;
  } | null>(null);

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const status = params.get('checkout');
      if (status !== 'success' && status !== 'canceled') return;

      const rawPlan = params.get('plan')?.trim() || null;
      const rawCycle = params.get('cycle')?.trim().toLowerCase() || null;
      const planLabelMap: Record<string, string> = {
        pro: 'Pro',
        quant: 'Quant',
        desk: 'Desk',
        credits_250: '+250 AI Credits',
        credits_1000: '+1,000 AI Credits',
      };
      const basePlanLabel = rawPlan
        ? planLabelMap[rawPlan.toLowerCase()] ?? rawPlan.slice(0, 40)
        : null;
      const cycleSuffix =
        rawCycle === 'annual' || rawCycle === 'monthly'
          ? ` (${rawCycle})`
          : '';
      setCheckoutBanner({
        status,
        plan: rawPlan,
        planLabel: basePlanLabel ? `${basePlanLabel}${cycleSuffix}` : null,
      });

      params.delete('checkout');
      params.delete('plan');
      params.delete('cycle');
      const nextSearch = params.toString();
      const nextUrl = `${window.location.pathname}${
        nextSearch ? `?${nextSearch}` : ''
      }${window.location.hash}`;
      window.history.replaceState(window.history.state, '', nextUrl);
    } catch {
      /* ignore URL/history restrictions in sandboxed environments */
    }
  }, []);

  useEffect(() => {
    const onNavigateEvent = (ev: Event) => {
      const customEv = ev as CustomEvent<{ view?: string; tab?: LegalTabId }>;
      if (customEv.detail?.tab) {
        setLegalInitialTab(customEv.detail.tab);
      }
      if (customEv.detail?.view) {
        handleSelectView(customEv.detail.view);
      }
    };
    window.addEventListener('krypt:navigate-view', onNavigateEvent);
    return () => window.removeEventListener('krypt:navigate-view', onNavigateEvent);
  }, []);

  const handleVerifyAge18Plus = (verified: boolean) => {
    setAgeVerified18Plus(verified);
    try {
      if (verified) {
        window.localStorage.setItem('krypt_age_verified_18plus_v1', 'true');
      } else {
        window.localStorage.removeItem('krypt_age_verified_18plus_v1');
      }
    } catch {
      /* ignore storage errors */
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setHoveredHudPersona(null);
        if (showHudShortcutsModal) {
          e.preventDefault();
          setShowHudShortcutsModal(false);
          setLastHudShortcutKey('Esc');
          setLastHudBatchFeedback(
            'Closed Council HUD Keyboard Shortcuts Modal [Esc]'
          );
          return;
        }
      }
      const target = e.target as HTMLElement | null;
      const tagName = target?.tagName?.toUpperCase() || '';
      const isEditableTarget =
        Boolean(target?.isContentEditable) ||
        tagName === 'INPUT' ||
        tagName === 'TEXTAREA' ||
        tagName === 'SELECT';

      const councilHudActive = activeView === 'Agent Hub' && hubMode === 'council';
      const resolved = resolveCouncilHudKeyboardShortcut({
        key: e.key,
        shiftKey: e.shiftKey,
        ctrlKey: e.ctrlKey,
        metaKey: e.metaKey,
        altKey: e.altKey,
        isEditableTarget,
        councilHudActive,
      });

      if (!resolved.matched || !resolved.command) {
        return;
      }

      e.preventDefault();
      const hudTick = Math.floor(
        debateState.proposalIndex * 10 + debateState.cycleTime * 2
      );
      const hudLatency = buildCouncilHudLatencySnapshot(config, hudTick);
      const sortedPersonas = sortCouncilHudPersonas(
        hudLatency,
        hudSortMode,
        config
      );
      const filteredHud = filterCouncilHudPersonas(
        sortedPersonas,
        hudStatusFilter
      );
      const visiblePersonaIds = filteredHud.visiblePersonas.map(
        (item) => item.personaId
      );

      const executed = executeCouncilHudKeyboardShortcut({
        command: resolved.command,
        config,
        selectedIds: selectedHudPersonas,
        visiblePersonaIds,
      });

      if (executed.shouldToggleShortcutsModal) {
        setShowHudShortcutsModal((prev) => !prev);
      }
      if (executed.didMutateConfig && resolved.batchAction) {
        setHudBatchUndoSnapshot(
          recordCouncilBatchActionUndoSnapshot({
            operationKind: resolved.batchAction,
            affectedPersonaIds: selectedHudPersonas,
            previousConfig: config,
            previousPersonaSpikeBoostsMs: hudPersonaSpikeBoosts,
          })
        );
        setConfig(executed.nextConfig);
      } else if (executed.didMutateConfig) {
        setConfig(executed.nextConfig);
      }
      if (executed.didMutateSelection) {
        setSelectedHudPersonas(executed.nextSelectedIds);
      }
      setLastHudShortcutKey(executed.keyBadge);
      setLastHudBatchFeedback(executed.feedbackMessage);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeView,
    hubMode,
    config,
    hudSortMode,
    hudStatusFilter,
    selectedHudPersonas,
    showHudShortcutsModal,
    debateState.proposalIndex,
    debateState.cycleTime,
  ]);

  useEffect(() => {
    if (activeView !== 'Agent Hub' || hubMode !== 'council') return;
    const hudTick = Math.floor(
      debateState.proposalIndex * 10 + debateState.cycleTime * 2
    );
    const snap = buildCouncilHudLatencySnapshot(config, hudTick, {
      simulateDegradedSpikes: hudSimulateDegradedSpikes,
      personaSpikeBoostsMs: hudPersonaSpikeBoosts,
    });
    const detection = detectCouncilCriticalFlashPulseEvents(
      snap,
      prevCriticalFlashPersonasRef.current,
      criticalFlashSoundEnabled
    );
    prevCriticalFlashPersonasRef.current = detection.activeCriticalPersonaIds;
    if (detection.primaryPulse) {
      const unmutedSelection = selectUnmutedCouncilCriticalPulse({
        pulseEvents: detection.pulseEvents,
        globalSoundEnabled: criticalFlashSoundEnabled,
        mutedByPersona: slaBreachAudioMutedByPersona,
      });
      setLastCriticalPulseEvent(
        unmutedSelection.primaryPulse ?? detection.primaryPulse
      );
      if (
        detection.shouldPlayPulse &&
        unmutedSelection.shouldPlay &&
        unmutedSelection.primaryPulse
      ) {
        triggerCriticalFlashLowFrequencyPulse(unmutedSelection.primaryPulse, {
          soundEnabled: true,
          masterVolumeGain: applyInstitutionalSoftClipGain(
            computePerceptualAudioGain(telemetryMasterVolumePct),
            telemetrySoftClipLimiterEnabled,
            telemetrySoftKneeThresholdPct
          ),
        });
        setCriticalPulseTriggerCount((c) => c + unmutedSelection.playableCount);
      }
    }
  }, [
    activeView,
    hubMode,
    config,
    hudSimulateDegradedSpikes,
    hudPersonaSpikeBoosts,
    criticalFlashSoundEnabled,
    slaBreachAudioMutedByPersona,
    telemetryMasterVolumePct,
    telemetrySoftClipLimiterEnabled,
    telemetrySoftKneeThresholdPct,
    debateState.proposalIndex,
    debateState.cycleTime,
  ]);

  useEffect(() => {
    if (activeView !== 'Agent Hub' || hubMode !== 'council') return;
    const hudTick = Math.floor(
      debateState.proposalIndex * 10 + debateState.cycleTime * 2
    );
    const snap = buildCouncilHudLatencySnapshot(config, hudTick, {
      simulateDegradedSpikes: hudSimulateDegradedSpikes,
      personaSpikeBoostsMs: hudPersonaSpikeBoosts,
    });
    const activePersonaCount = Math.max(
      1,
      Object.values(config.councilWeights).filter((w) => w?.enabled !== false).length
    );
    const nextBreachingByPersona: Record<string, boolean> = {};
    for (const [pId, pLat] of Object.entries(snap.byPersona)) {
      const isEnabled = config.councilWeights[pId]?.enabled ?? true;
      const pulse = evaluateCouncilPersonaSlaPulse({
        personaId: pId,
        currentLatencyMs: pLat.currentLatencyMs,
        enabled: isEnabled,
        slaTargetMs: config.councilLatencySlaMs ?? 600,
        budgetMode: 'fleet-sum',
        activePersonaCount,
        prefersReducedMotion: Boolean(prefersReducedMotion),
      });
      nextBreachingByPersona[pId] = pulse.exceedsDynamicSla;
    }
    const prevBreaching = prevSlaBreachingByPersonaRef.current;
    prevSlaBreachingByPersonaRef.current = nextBreachingByPersona;
    setSlaBreachLiveTimestamps1hByPersona((prevTimestamps) => {
      const transition = recordLiveSlaBreachTransition({
        prevBreachingByPersona: prevBreaching,
        nextBreachingByPersona,
        timestampsByPersona: prevTimestamps,
        nowMs: Date.now(),
      });
      return transition.didChange
        ? transition.nextTimestampsByPersona
        : prevTimestamps;
    });
  }, [
    activeView,
    hubMode,
    config,
    hudSimulateDegradedSpikes,
    hudPersonaSpikeBoosts,
    prefersReducedMotion,
    debateState.proposalIndex,
    debateState.cycleTime,
  ]);

  useEffect(() => {
    if (activeView !== 'Agent Hub' || hubMode !== 'council') return;
    const enabledPersonaIds = Object.keys(orderFlowBurstAudioByPersona).filter(
      (id) => Boolean(orderFlowBurstAudioByPersona[id])
    );
    if (enabledPersonaIds.length === 0) return;

    const hudTick = Math.floor(
      debateState.proposalIndex * 10 + debateState.cycleTime * 2
    );
    const snap = buildCouncilHudLatencySnapshot(config, hudTick, {
      simulateDegradedSpikes: hudSimulateDegradedSpikes,
      personaSpikeBoostsMs: hudPersonaSpikeBoosts,
    });
    const nowMs = Date.now();

    for (const pId of enabledPersonaIds) {
      const pLat = snap.byPersona[pId];
      if (!pLat) continue;
      const isPersonaEnabled = config.councilWeights[pId]?.enabled ?? true;
      const activePersonaCount = Object.values(config.councilWeights).filter(
        (w) => w?.enabled !== false
      ).length;
      const slaPulse = evaluateCouncilPersonaSlaPulse({
        personaId: pId,
        currentLatencyMs: pLat.currentLatencyMs,
        enabled: isPersonaEnabled,
        slaTargetMs: config.councilLatencySlaMs ?? 600,
        budgetMode: 'fleet-sum',
        activePersonaCount: Math.max(1, activePersonaCount),
        prefersReducedMotion: Boolean(prefersReducedMotion),
      });
      const orderFlow = evaluateCouncilPersonaOrderFlowGlow({
        personaId: pId,
        enabled: isPersonaEnabled,
        tickStep: hudTick,
        ordersToday: simState.ordersToday,
        pendingOrders: simState.pendingOrders,
        restingOrdersCount: restingOrders.length,
        signalsScanned: simState.signalsScanned,
        whalesSeen: simState.whalesSeen,
        momentumSeen: simState.momentumSeen,
        marketsTracked: simState.marketsTracked,
        councilWeight: config.councilWeights[pId]?.weight ?? 1,
        hasActiveVote: debateState.votes[pId] != null,
        hasActiveSpeech: Boolean(debateState.speeches[pId]),
        gavelSlammed: debateState.gavelSlammed,
        proposalEdgeCents: parseFloat(debateState.proposal.edge) || 0,
        jitterDeltaMs: pLat.jitterDeltaMs,
        slaSeverity: slaPulse.severity,
        prefersReducedMotion: Boolean(prefersReducedMotion),
      });

      const gate = shouldTriggerOrderFlowBurstAudio({
        audioEnabled: true,
        personaEnabled: isPersonaEnabled,
        burstActive: orderFlow.particleBurst.active,
        nowMs,
        lastPlayedMs: orderFlowBurstAudioLastPlayedRef.current[pId],
      });
      if (!gate.shouldTrigger) continue;

      const synthEvt = buildOrderFlowBurstSynthEvent({
        personaId: pId,
        ordersPerSec: orderFlow.ordersPerSec,
        burstIntensity: orderFlow.particleBurst.burstIntensity,
        particleCount: orderFlow.particleBurst.particleCount,
        velocitySpreadRatio: orderFlow.particleBurst.velocitySpreadRatio,
        slaSeverity: slaPulse.severity,
      });
      const res = synthesizeOrderFlowBurstSfx(synthEvt, {
        enabled: true,
        masterVolumeGain: applyInstitutionalSoftClipGain(
          computePerceptualAudioGain(telemetryMasterVolumePct),
          telemetrySoftClipLimiterEnabled,
          telemetrySoftKneeThresholdPct
        ),
      });
      orderFlowBurstAudioLastPlayedRef.current[pId] = nowMs;
      if (res.played || res.reason === 'audio-unavailable') {
        setOrderFlowBurstAudioTriggersByPersona((counts) => ({
          ...counts,
          [pId]: (counts[pId] ?? 0) + 1,
        }));
        flashOrderFlowBurstAudioIndicator(pId);
      }
    }
  }, [
    activeView,
    hubMode,
    config,
    hudSimulateDegradedSpikes,
    hudPersonaSpikeBoosts,
    orderFlowBurstAudioByPersona,
    telemetryMasterVolumePct,
    telemetrySoftClipLimiterEnabled,
    telemetrySoftKneeThresholdPct,
    debateState.proposalIndex,
    debateState.cycleTime,
    debateState.votes,
    debateState.speeches,
    debateState.gavelSlammed,
    debateState.proposal.edge,
    simState.ordersToday,
    simState.pendingOrders,
    simState.signalsScanned,
    simState.whalesSeen,
    simState.momentumSeen,
    simState.marketsTracked,
    restingOrders.length,
    prefersReducedMotion,
    flashOrderFlowBurstAudioIndicator,
  ]);

  const handleToggleHudPersonaEnabled = (personaId: string) => {
    setConfig((prev) => {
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

  const handleToggleSelectHudPersona = (personaId: string) => {
    setSelectedHudPersonas((prev) => {
      const next = toggleCouncilPersonaSelection(prev, personaId);
      if (next.length >= 1) {
        setComparePairHud((prevPair) =>
          resolveCompareModePersonaPair(next, prevPair)
        );
      }
      return next;
    });
    setLastHudBatchFeedback(null);
  };

  const handleSelectAllHudPersonas = (visiblePersonaIds: string[]) => {
    const executed = executeCouncilHudKeyboardShortcut({
      command: 'select-all-visible',
      config,
      selectedIds: selectedHudPersonas,
      visiblePersonaIds,
    });
    setSelectedHudPersonas(executed.nextSelectedIds);
    setLastHudShortcutKey('S');
    setLastHudBatchFeedback(executed.feedbackMessage);
  };

  const handleSelectNoneHudPersonas = () => {
    const res = clearCouncilPersonaSelection(selectedHudPersonas);
    setSelectedHudPersonas(res.nextSelectedIds);
    setLastHudBatchFeedback(res.feedbackMessage);
  };

  const [lastLatencyResetPersonas, setLastLatencyResetPersonas] = useState<
    string[]
  >([]);
  const [hudBatchUndoSnapshot, setHudBatchUndoSnapshot] =
    useState<CouncilBatchUndoSnapshot | null>(null);

  const handleApplyHudBatchAction = (action: CouncilHudBatchAction) => {
    const executed = executeCouncilHudKeyboardShortcut({
      command: action,
      config,
      selectedIds: selectedHudPersonas,
      visiblePersonaIds: [],
    });
    if (executed.didMutateConfig) {
      setHudBatchUndoSnapshot(
        recordCouncilBatchActionUndoSnapshot({
          operationKind: action,
          affectedPersonaIds: selectedHudPersonas,
          previousConfig: config,
          previousPersonaSpikeBoostsMs: hudPersonaSpikeBoosts,
        })
      );
      setConfig(executed.nextConfig);
    }
    setLastHudShortcutKey(executed.keyBadge);
    setLastHudBatchFeedback(executed.feedbackMessage);
  };

  const handleResetSelectedLatencyMetrics = () => {
    const hudTick = Math.floor(
      debateState.proposalIndex * 10 + debateState.cycleTime * 2
    );
    const result = resetSelectedPersonasLatencyMetrics({
      config,
      selectedIds: selectedHudPersonas,
      currentSpikeBoostsMs: hudPersonaSpikeBoosts,
      tickStep: hudTick,
      simulateDegradedSpikes: hudSimulateDegradedSpikes,
    });
    if (!result.didReset) {
      setLastHudBatchFeedback(result.feedbackMessage);
      return;
    }
    setHudBatchUndoSnapshot(
      recordCouncilBatchActionUndoSnapshot({
        operationKind: 'reset-selected-latency',
        affectedPersonaIds: result.resetPersonaIds,
        previousConfig: config,
        previousPersonaSpikeBoostsMs: hudPersonaSpikeBoosts,
      })
    );
    setConfig(result.nextConfig);
    setHudPersonaSpikeBoosts(result.nextPersonaSpikeBoostsMs);
    setLastLatencyResetPersonas(result.resetPersonaIds);
    setLastHudBatchFeedback(result.feedbackMessage);
  };

  const handleApplyHudVisibleBatchAction = (
    action: CouncilVisibleBatchAction,
    visiblePersonaIds: readonly string[]
  ) => {
    const result = applyCouncilVisiblePersonasBatchAction({
      config,
      visiblePersonaIds,
      action,
    });
    if (result.didMutateConfig) {
      setHudBatchUndoSnapshot(
        recordCouncilBatchActionUndoSnapshot({
          operationKind: action,
          affectedPersonaIds: visiblePersonaIds,
          previousConfig: config,
          previousPersonaSpikeBoostsMs: hudPersonaSpikeBoosts,
        })
      );
      setConfig(result.nextConfig);
    }
    setLastHudBatchFeedback(result.feedbackMessage);
  };

  const handleUndoLastHudBatchAction = () => {
    const undone = undoLastCouncilBatchAction(hudBatchUndoSnapshot);
    if (!undone.didUndo || !undone.restoredConfig) {
      setLastHudBatchFeedback(undone.feedbackMessage);
      return;
    }
    setConfig(undone.restoredConfig);
    if (undone.restoredPersonaSpikeBoostsMs) {
      setHudPersonaSpikeBoosts(undone.restoredPersonaSpikeBoostsMs);
    }
    setHudBatchUndoSnapshot(undone.nextUndoSnapshot);
    setLastHudBatchFeedback(undone.feedbackMessage);
  };

  const applyLiveWalletSnapshotToSim = useCallback(
    (walletPayload: {
      totalEquityDollars?: number;
      cashDollars?: number;
      positionsValueDollars?: number;
      openPositionsCount?: number;
      restingOrdersCount?: number;
      source?: string;
      updatedAt?: string;
    }) => {
      if (typeof walletPayload?.totalEquityDollars !== 'number') return;
      const totalEquity = Number(walletPayload.totalEquityDollars.toFixed(2));
      const cashDollars = Number((walletPayload.cashDollars ?? totalEquity).toFixed(2));
      const positionsDollars = Number(
        (walletPayload.positionsValueDollars ?? Math.max(0, totalEquity - cashDollars)).toFixed(2)
      );
      setSimState((prev) => {
        const nextSamples =
          prev.equitySamples.length > 0
            ? [...prev.equitySamples.slice(0, -1), totalEquity]
            : [totalEquity];
        return {
          ...prev,
          balance: totalEquity,
          openPositions:
            typeof walletPayload.openPositionsCount === 'number'
              ? walletPayload.openPositionsCount
              : prev.openPositions,
          pendingOrders:
            typeof walletPayload.restingOrdersCount === 'number'
              ? walletPayload.restingOrdersCount
              : prev.pendingOrders,
          allocations: {
            ...prev.allocations,
            general: cashDollars,
            crypto: positionsDollars,
          },
          equitySamples: nextSamples,
          live: true,
          apiOk: true,
        };
      });
      if (walletPayload.source === 'kalshi-api-v2-authenticated') {
        setWalletSourceLabel('KALSHI API v2');
      } else {
        setWalletSourceLabel('KALSHI LIVE');
      }
      const timeStr = new Date(walletPayload.updatedAt || Date.now()).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
      setWalletLastUpdatedLabel(`Live · Kalshi Synced ${timeStr}`);
    },
    []
  );

  const handleSyncKalshiWallet = useCallback(
    async (silent = false) => {
      setWalletSyncing(true);
      const startedAt = performance.now();
      try {
        const [walletRes, dataRes] = await Promise.all([
          saas.serverAuthenticated
            ? kryptSecureFetch('/api/kalshi/wallet-sync', {
                method: 'POST',
              }).catch(() => null)
            : Promise.resolve(null),
          fetch('/api/krypt-data', { cache: 'no-store' })
            .then((r) => (r.ok ? r : fetch('krypt-data.json', { cache: 'no-store' })))
            .catch(() => null),
        ]);
        await telemetry.refreshTelemetry();
        const elapsedMs = Math.max(1, Math.round(performance.now() - startedAt));

        if (dataRes && dataRes.ok) {
          const data = await dataRes.json().catch(() => null);
          if (data?.sim) {
            setSimState((prev) => {
              const incoming = liveStateFromData(data);
              return {
                ...incoming,
                pendingOrders: prev.pendingOrders,
                botAlive: killSwitchLatchedRef.current ? false : incoming.botAlive,
                botStatus: killSwitchLatchedRef.current
                  ? 'KILL SWITCH LATCHED — Stopped'
                  : incoming.botStatus,
              };
            });
          }
        }

        const walletData =
          walletRes && walletRes.ok
            ? await walletRes.json().catch(() => null)
            : null;
        if (walletRes && walletRes.ok && walletData && typeof walletData === 'object') {
          applyLiveWalletSnapshotToSim(walletData);
          const isFallbackSnapshot = Boolean((walletData as Record<string, unknown>).fallback);
          telemetry.recordSessionEvent(
            '[SYNC]',
            isFallbackSnapshot ? 'WARN' : 'INFO',
            `${isFallbackSnapshot ? 'Fallback' : 'Live'} Kalshi wallet synced (HTTP ${walletRes.status}, ${elapsedMs}ms): equity $${Number(
              walletData.totalEquityDollars ?? walletData.balanceUsd ?? 0
            ).toFixed(2)}.`
          );
          if (!silent) {
            triggerGlobalFeedbackToast(
              isFallbackSnapshot ? 'info' : 'success',
              isFallbackSnapshot
                ? `Kalshi Wallet Snapshot Fallback (${elapsedMs}ms)`
                : `Kalshi Wallet Synced (${elapsedMs}ms)`,
              typeof (walletData as Record<string, unknown>).warning === 'string'
                ? String((walletData as Record<string, unknown>).warning)
                : `HTTP ${walletRes.status} · Live equity $${Number(
                    walletData.totalEquityDollars ?? walletData.balanceUsd ?? 0
                  ).toFixed(2)} ($${Number(
                    walletData.cashDollars ?? walletData.cashUsd ?? 0
                  ).toFixed(2)} cash · $${Number(
                    walletData.positionsValueDollars ?? walletData.openPositionsCostUsd ?? 0
                  ).toFixed(2)} contracts).`
            );
          }
        } else if (!silent) {
          const statusLabel = walletRes ? `HTTP ${walletRes.status}` : 'Offline Fallback';
          telemetry.recordSessionEvent(
            '[SYNC]',
            'WARN',
            `Wallet synced: $${telemetry.equityUsd.toFixed(2)} (${statusLabel}) in ${elapsedMs}ms.`
          );
          triggerGlobalFeedbackToast(
            'info',
            `Wallet synced: $${telemetry.equityUsd.toFixed(2)} (Snapshot)`,
            `${statusLabel} · $${telemetry.cashUsd.toFixed(2)} cash · Verify Kalshi key in API Keys for live account sync.`
          );
        }
        const remainingSpinMs = Math.max(0, 350 - (performance.now() - startedAt));
        if (remainingSpinMs > 0) {
          await new Promise((resolve) => window.setTimeout(resolve, remainingSpinMs));
        }
      } catch (err) {
        const elapsedMs = Math.max(1, Math.round(performance.now() - startedAt));
        const reason = err instanceof Error ? err.message : 'Network error';
        telemetry.recordSessionEvent('[SYNC]', 'FAULT', `Wallet sync error (${elapsedMs}ms): ${reason}`);
        if (!silent) {
          triggerGlobalFeedbackToast(
            'error',
            `Wallet Sync Failed (${elapsedMs}ms)`,
            reason
          );
        }
      } finally {
        setWalletSyncing(false);
      }
    },
    [applyLiveWalletSnapshotToSim, saas.serverAuthenticated, telemetry]
  );

  const handleToggleLivePolling = () => {
    const next = !livePollingEnabled;
    setLivePollingEnabled(next);
    telemetry.setTradingPaused(!next);
    setSimState((s) => toggleLiveDataPolling(s, next));
    telemetry.recordSessionEvent(
      '[SESSION]',
      'INFO',
      next ? 'Live telemetry polling resumed.' : 'Live telemetry polling paused by operator.'
    );
    triggerGlobalFeedbackToast(
      'info',
      next ? 'Live Data Polling Resumed' : 'Live Data Polling Paused',
      next
        ? 'Automatic Kalshi wallet and telemetry polling is active.'
        : 'Automatic Kalshi wallet and telemetry polling is paused. Order execution halted until resumed.'
    );
  };

  // Stable telemetry polling (15s cadence, merges safely without mutating local restingOrders or resetting kill switch)
  useEffect(() => {
    if (!shouldExecuteLiveDataPoll(livePollingEnabled)) {
      return;
    }
    let cancelled = false;
    const load = async () => {
      if (!shouldExecuteLiveDataPoll(livePollingEnabled)) return;
      try {
        const [res, walletRes] = await Promise.all([
          fetch('/api/krypt-data', { cache: 'no-store' })
            .then((r) => (r.ok ? r : fetch('krypt-data.json', { cache: 'no-store' })))
            .catch(() => null),
          saas.serverAuthenticated
            ? kryptSecureFetch('/api/kalshi/portfolio', { cache: 'no-store' }).catch(() => null)
            : Promise.resolve(null),
        ]);
        if (cancelled) return;
        if (res && res.ok) {
          const data = await res.json().catch(() => null);
          if (!cancelled && data?.sim) {
            setSimState((prev) => {
              const incoming = liveStateFromData(data);
              return {
                ...incoming,
                pendingOrders: prev.pendingOrders,
                botAlive: killSwitchLatchedRef.current ? false : incoming.botAlive,
                botStatus: killSwitchLatchedRef.current
                  ? 'KILL SWITCH LATCHED — Stopped'
                  : incoming.botStatus,
              };
            });
            setDebateState((prev) =>
              prev.proposal.header.startsWith('REAL VOTE')
                ? prev
                : createCouncilDebateState(prev.proposalIndex)
            );
          }
        }
        if (!cancelled && walletRes && walletRes.ok) {
          const walletData = await walletRes.json().catch(() => null);
          if (!cancelled && walletData && typeof walletData === 'object') {
            applyLiveWalletSnapshotToSim(walletData);
          }
        }
      } catch {
        /* file:// or offline: keep the embedded fallback */
      }
    };
    load();
    const id = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      void load();
    }, 15000);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [livePollingEnabled, saas.serverAuthenticated, applyLiveWalletSnapshotToSim]);

  // 1-second real-time telemetry & HUD tick cadence (throttled when tab is backgrounded or halted)
  useEffect(() => {
    const id = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      if (killSwitchLatchedRef.current || !livePollingEnabled) return;
      setRealtimeSecondTick((prev) => prev + 1);
    }, FAST_REALTIME_UPDATE_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [livePollingEnabled]);

  // Council debate cycle: replays REAL recorded votes from the journal (paused when tab is backgrounded).
  useEffect(() => {
    const id = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      setDebateState((prev) => stepCouncilDebate(prev, 0.2));
    }, 200);
    return () => window.clearInterval(id);
  }, []);

  const handleKillSwitch = useCallback(() => {
    killSwitchLatchedRef.current = true;
    telemetry.setKillSwitchActive(true);
    telemetry.setTradingPaused(true);
    setLivePollingEnabled(false);
    setConfig((prev) => ({
      ...prev,
      executionMode: 'paper',
      kalshiEnv: 'demo',
    }));
    setSimState((prev) => ({
      ...latchEmergencyKillSwitch(prev),
      botAlive: false,
      botStatus: 'KILL SWITCH LATCHED — Stopped',
      live: false,
    }));
    telemetry.recordSessionEvent(
      '[KILL-SWITCH]',
      'FAULT',
      'Emergency Kill Switch triggered — bot halted, live execution disarmed, polling paused.'
    );
    triggerGlobalFeedbackToast(
      'error',
      'Kill Switch Activated — Bot Stopped',
      'Bot execution halted, polling paused, and mode forced to Paper / Demo safety lock.'
    );
  }, [telemetry]);

  const handleRestart = () => {
    killSwitchLatchedRef.current = false;
    telemetry.setKillSwitchActive(false);
    telemetry.setTradingPaused(false);
    setLivePollingEnabled(true);
    fetch('/api/krypt-data', { cache: 'no-store' })
      .then((r) => (r.ok ? r : fetch('krypt-data.json', { cache: 'no-store' })))
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.sim) {
          setSimState(liveStateFromData(data));
          setDebateState(createCouncilDebateState(0));
        } else {
          setSimState(initialLiveState());
        }
      })
      .catch(() => setSimState(initialLiveState()));
    setConfig(createInitialAppConfig());
    setPositions(createInitialOpenPositions());
    setRestingOrders(createInitialRestingOrders());
    telemetry.recordSessionEvent(
      '[SESSION]',
      'INFO',
      'Session reset completed — restored default paper order book and Demo safety defaults.'
    );
    triggerGlobalFeedbackToast(
      'success',
      'Telemetry & Session Reset',
      'Reloaded telemetry snapshot and restored default resting order book.'
    );
  };

  const handleSwapAllocations = () => {
    setSimState((prev) => swapCategoryAllocations(prev));
    triggerGlobalFeedbackToast(
      'info',
      'Category Allocations Swapped',
      'Rotated General and Crypto capital allocation weights in portfolio display.'
    );
  };

  const handleForgeStrategy = () => {
    setSimState((prev) => ({
      ...prev,
      forgedCount: prev.forgedCount + 1,
    }));
  };

  const handleSpawnVaultCoins = () => {};
  const handleSettleOrbitalTrade = (win: boolean, amount: number) => {
    telemetry.recordOrbitalSettlement(win, amount);
  };
  const handleTriggerMomentumSurge = (delta = 6) => {
    telemetry.pulseMarketTick(delta > 0 ? 1 : -1);
    setSimState((prev) => ({
      ...prev,
      momentumSeen: prev.momentumSeen + delta,
      signalsScanned: prev.signalsScanned + delta,
    }));
  };

  const handleClearFaultAndResume = () => {
    killSwitchLatchedRef.current = false;
    setSimState((prev) => clearFaultAndResumeState(prev));
    telemetry.recordSessionEvent(
      '[SESSION]',
      'INFO',
      'Fault latch cleared — operator resumed standby monitoring.'
    );
  };

  const [firebaseOperatorUid, setFirebaseOperatorUid] = useState<string | null>(null);

  useEffect(() => {
    savePersistedOpenPositions(positions);
  }, [positions]);

  useEffect(() => {
    savePersistedRestingOrders(restingOrders);
  }, [restingOrders]);

  useEffect(() => {
    const unsubAuth = subscribeToFirebaseAuth((user) => {
      if (user && user.emailVerified) {
        setFirebaseOperatorUid(user.uid);
      } else {
        setFirebaseOperatorUid(null);
      }
    });
    return () => unsubAuth();
  }, []);

  useEffect(() => {
    if (!firebaseOperatorUid) return;
    let initialSynced = false;
    const unsubPos = subscribeToOpenPositionsInFirestore(
      firebaseOperatorUid,
      (cloudPositions) => {
        if (cloudPositions.length > 0) {
          setPositions(cloudPositions);
        } else if (!initialSynced) {
          initialSynced = true;
          void syncTradingBookToFirestore({
            operatorId: firebaseOperatorUid,
            positions,
            restingOrders,
          });
        }
      }
    );
    const unsubOrd = subscribeToRestingOrdersInFirestore(
      firebaseOperatorUid,
      (cloudOrders) => {
        if (cloudOrders.length > 0) {
          setRestingOrders(cloudOrders);
        }
      }
    );
    return () => {
      unsubPos();
      unsubOrd();
    };
  }, [firebaseOperatorUid]);

  const handleAddRestingOrder = (order: RestingOrderItem) => {
    setRestingOrders((prev) => {
      const next = [order, ...prev];
      setSimState((s) => ({
        ...s,
        pendingOrders: next.length,
        ordersToday: s.ordersToday + 1,
      }));
      return next;
    });
    if (firebaseOperatorUid) {
      void upsertRestingOrderInFirestore(firebaseOperatorUid, order);
    }
    telemetry.recordSessionEvent(
      '[ORDER]',
      'EXEC',
      `Queued ${order.side} ${order.qty}x ${order.ticker} @ ${order.limitPriceCents}¢ (${telemetry.kalshiVerified ? 'Live' : 'Paper'}).`
    );
  };

  const handleCancelRestingOrder = async (id: string) => {
    const targetOrder = restingOrders.find((o) => o.id === id);
    const envArg = config.kalshiEnv === 'demo' ? 'demo' : 'prod';

    // Always call DELETE /api/kalshi/orders/:id and ONLY remove the order from state when res.ok is true.
    const result = await cancelKalshiOrder(id, envArg);
    if (!result.ok) {
      telemetry.recordSessionEvent(
        '[ORDER]',
        'WARN',
        `Cancel rejected for ${id}: ${result.error || 'Authentication required'}`
      );
      emitGlobalToast({
        kind: 'error',
        title: 'Cancel Order Failed',
        message:
          result.error ||
          `Server rejected cancellation for ${id}; order kept active in resting book.`,
        durationMs: 4200,
      });
      return;
    }

    setRestingOrders((prev) => {
      const next = prev.filter((o) => o.id !== id);
      setSimState((s) => ({
        ...s,
        pendingOrders: next.length,
      }));
      return next;
    });
    if (firebaseOperatorUid) {
      void removeRestingOrderFromFirestore(firebaseOperatorUid, id);
    }
    telemetry.recordSessionEvent('[ORDER]', 'EXEC', `Cancelled order ${id}.`);
    void telemetry.syncLivePortfolioNow();
    emitGlobalToast({
      kind: 'success',
      title: 'Order Cancelled',
      message: `Cancelled order ${targetOrder ? `${targetOrder.id} (${targetOrder.ticker})` : id}`,
      durationMs: 3200,
    });
  };

  const handleBumpRestingOrder = (id: string, deltaCents: number) => {
    setRestingOrders((prev) =>
      prev.map((o) => {
        if (o.id !== id) return o;
        const bumped: RestingOrderItem = {
          ...o,
          limitPriceCents: Math.max(1, Math.min(99, o.limitPriceCents + deltaCents)),
        };
        if (firebaseOperatorUid) {
          void upsertRestingOrderInFirestore(firebaseOperatorUid, bumped);
        }
        return bumped;
      })
    );
  };

  const handleCancelAllRestingOrders = () => {
    const toRemove = [...restingOrders];
    setRestingOrders([]);
    if (firebaseOperatorUid) {
      for (const ord of toRemove) {
        void removeRestingOrderFromFirestore(firebaseOperatorUid, ord.id);
      }
    }
    setSimState((prev) => ({
      ...prev,
      pendingOrders: 0,
    }));
  };

  const handleClosePosition = (id: string) => {
    const ledgerRes = telemetry.sellClosePosition(id);
    if (!ledgerRes.ok) {
      const pos = positions.find((p) => p.id === id);
      setPositions((prev) => prev.filter((p) => p.id !== id));
      if (firebaseOperatorUid) {
        void removeOpenPositionFromFirestore(firebaseOperatorUid, id);
      }
      setSimState((prev) => ({
        ...prev,
        openPositions: Math.max(0, prev.openPositions - 1),
        balance: pos ? Number((prev.balance + (pos.unrealizedPnlUsd ?? 0)).toFixed(2)) : prev.balance,
        wins: pos && (pos.unrealizedPnlUsd ?? 0) >= 0 ? prev.wins + 1 : prev.wins,
        losses: pos && (pos.unrealizedPnlUsd ?? 0) < 0 ? prev.losses + 1 : prev.losses,
      }));
    } else if (firebaseOperatorUid) {
      void removeOpenPositionFromFirestore(firebaseOperatorUid, id);
    }
  };

  const [liveChatOpen, setLiveChatOpen] = useState(false);
  const [liveChatUnreadCount, setLiveChatUnreadCount] = useState(0);

  // Phase 2 & 3 & 4 UX State: Theme, Mobile Drawer, Cmd+K Search, Terms Modal, Quick Contact, Scroll Progress
  const [themeMode, setThemeMode] = useState<KryptThemeMode>(() => {
    try {
      return resolveInitialThemeMode(localStorage.getItem(THEME_STORAGE_KEY));
    } catch {
      return 'dark';
    }
  });
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [cmdkOpen, setCmdkOpen] = useState<boolean>(false);
  const [cmdkQuery, setCmdkQuery] = useState<string>('');
  const [cmdkActiveIndex, setCmdkActiveIndex] = useState<number>(0);
  const [termsOpen, setTermsOpen] = useState<boolean>(false);
  const [quickContactOpen, setQuickContactOpen] = useState<boolean>(false);
  const [copiedContactEmail, setCopiedContactEmail] = useState<boolean>(false);
  const [scrollProgressPct, setScrollProgressPct] = useState<number>(0);
  const [showBackToTop, setShowBackToTop] = useState<boolean>(false);
  const [globalToast, setGlobalToast] =
    useState<GlobalFeedbackNotification | null>(null);
  const mainViewportRef = useRef<HTMLElement | null>(null);

  const triggerGlobalFeedbackToast = (
    kind: 'success' | 'error' | 'info',
    title: string,
    message: string
  ) => {
    setGlobalToast(
      createGlobalFeedbackNotification({
        type: kind === 'error' ? 'error' : 'success',
        title,
        message,
      })
    );
    emitGlobalToast({
      kind,
      title,
      message,
    });
  };

  useEffect(() => {
    if (!globalToast) return;
    const timer = window.setTimeout(() => {
      setGlobalToast((prev) => (prev?.id === globalToast.id ? null : prev));
    }, 5000);
    return () => window.clearTimeout(timer);
  }, [globalToast]);

  const handleToggleTheme = () => {
    const next = toggleThemeMode(themeMode);
    setThemeMode(next);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      /* ignore storage restrictions */
    }
    triggerGlobalFeedbackToast(
      'success',
      `Switched to ${next === 'light' ? 'Light' : 'Dark'} Mode`,
      `Theme preference (${next}) saved to local storage.`
    );
  };

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-theme', themeMode);
    if (themeMode === 'light') {
      root.classList.add('light');
      root.classList.remove('dark');
    } else {
      root.classList.add('dark');
      root.classList.remove('light');
    }
  }, [themeMode]);

  // Mobile Virtual Keyboard VisualViewport handler & auto-scroll focused inputs into view
  useEffect(() => {
    const updateVisualViewportOffset = () => {
      const vv = window.visualViewport;
      if (!vv) return;
      const kbOffset = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
      document.documentElement.style.setProperty(
        '--visual-viewport-kb-offset',
        `${kbOffset}px`
      );
    };

    const handleFocusIn = (e: FocusEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      const tag = target.tagName?.toUpperCase();
      if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') return;
      updateVisualViewportOffset();
      const isMobile = window.innerWidth < 768;
      if (isMobile) {
        window.setTimeout(() => {
          try {
            target.scrollIntoView({ behavior: 'smooth', block: 'center' });
          } catch {
            /* ignore if element detached */
          }
        }, 150);
      }
    };

    const vv = window.visualViewport;
    if (vv) {
      vv.addEventListener('resize', updateVisualViewportOffset);
      vv.addEventListener('scroll', updateVisualViewportOffset);
    }
    window.addEventListener('focusin', handleFocusIn);

    return () => {
      if (vv) {
        vv.removeEventListener('resize', updateVisualViewportOffset);
        vv.removeEventListener('scroll', updateVisualViewportOffset);
      }
      window.removeEventListener('focusin', handleFocusIn);
    };
  }, []);

  // Dynamic per-route <title>, <meta name="description">, OpenGraph, and canonical URL
  useEffect(() => {
    const seo = resolveViewSeoMetadata(
      activeView,
      (import.meta as any).env?.VITE_SITE_URL || 'https://quorums.ai.studio'
    );
    const rebrand = (s: string) => s.replace(/KRYPT TRADER/gi, 'QUORUM');
    const title = `QUORUM · ${activeView || 'Dashboard'}`;
    const description = rebrand(seo.description);
    const ogTitle = rebrand(seo.ogTitle);
    const ogDescription = rebrand(seo.ogDescription);
    document.title = title;
    const setMeta = (selector: string, content: string) => {
      const el = document.querySelector(selector);
      if (el) el.setAttribute('content', content);
    };
    setMeta('meta[name="description"]', description);
    setMeta('meta[property="og:title"]', ogTitle);
    setMeta('meta[property="og:description"]', ogDescription);
    setMeta('meta[property="og:url"]', seo.canonicalUrl);
    setMeta('meta[name="twitter:title"]', ogTitle);
    setMeta('meta[name="twitter:description"]', ogDescription);
    const canonicalEl = document.getElementById('canonical-link');
    if (canonicalEl) canonicalEl.setAttribute('href', seo.canonicalUrl);
  }, [activeView]);

  // Automatic UTM parameter capture into sessionStorage
  useEffect(() => {
    try {
      const parsed = parseUtmParametersFromSearch(
        window.location.search,
        new Date().toISOString()
      );
      if (hasAnyUtmParameter(parsed)) {
        sessionStorage.setItem(UTM_STORAGE_KEY, JSON.stringify(parsed));
      }
    } catch {
      /* ignore sessionStorage restrictions */
    }
  }, []);

  // Global Cmd+K / Ctrl+K & Escape keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tagName = target?.tagName?.toUpperCase() || '';
      const isEditableTarget =
        Boolean(target?.isContentEditable) ||
        tagName === 'INPUT' ||
        tagName === 'TEXTAREA' ||
        tagName === 'SELECT';

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        if (isEditableTarget) return;
        e.preventDefault();
        setCmdkOpen((prev) => !prev);
        setCmdkActiveIndex(0);
      } else if (e.key === 'Escape') {
        if (isEditableTarget && !cmdkOpen) return;
        if (cmdkOpen) setCmdkOpen(false);
        if (mobileMenuOpen) setMobileMenuOpen(false);
        if (termsOpen) setTermsOpen(false);
        if (quickContactOpen) setQuickContactOpen(false);
        if (showHudShortcutsModal) setShowHudShortcutsModal(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [cmdkOpen, mobileMenuOpen, termsOpen, quickContactOpen, showHudShortcutsModal]);

  const lastScrolledContainerRef = useRef<HTMLElement | null>(null);

  // Scroll listener on main viewport & window for Top Scroll Progress Bar & Scroll-Back-to-Top
  useEffect(() => {
    const mainEl = mainViewportRef.current;
    if (!mainEl) return;
    lastScrolledContainerRef.current = null;
    setShowBackToTop(false);
    setScrollProgressPct(0);
    const handleScroll = (e: Event) => {
      const target = e.target as HTMLElement;
      if (!target || typeof target.scrollTop !== 'number') return;
      // Ignore small inner chat/log boxes so page-level ↑ Top only shows when the main view scrolls
      if (target !== mainEl && target.clientHeight < window.innerHeight * 0.5) return;
      lastScrolledContainerRef.current = target;
      const maxScroll = Math.max(1, target.scrollHeight - target.clientHeight);
      const pct =
        target.scrollHeight > target.clientHeight + 8
          ? Math.min(100, Math.max(0, Math.round((target.scrollTop / maxScroll) * 100)))
          : 0;
      setScrollProgressPct(pct);
      setShowBackToTop(target.scrollTop > 320);
    };
    const handleWindowScroll = () => {
      const y = window.scrollY || document.documentElement.scrollTop || 0;
      if (y > 320) {
        setShowBackToTop(true);
      } else if (!lastScrolledContainerRef.current || lastScrolledContainerRef.current.scrollTop <= 320) {
        setShowBackToTop(false);
      }
    };
    mainEl.addEventListener('scroll', handleScroll, true);
    window.addEventListener('scroll', handleWindowScroll, { passive: true });
    return () => {
      mainEl.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('scroll', handleWindowScroll);
    };
  }, [activeView]);

  const filteredCmdkItems = filterGlobalCommandSearchItems(cmdkQuery);

  const handleExecuteCmdkItem = (item: GlobalCommandSearchItem) => {
    if (item.actionId === 'toggle-theme') {
      handleToggleTheme();
    } else if (item.actionId === 'open-terms') {
      setTermsOpen(true);
    } else if (item.actionId === 'open-disclaimer') {
      setDisclaimerOpen(true);
    } else {
      if (item.hubMode) {
        setHubMode(item.hubMode);
      }
      handleSelectView(item.targetView);
    }
    setCmdkOpen(false);
    setCmdkQuery('');
  };

  const handleScrollBackToTop = () => {
    const mainEl = mainViewportRef.current;
    if (mainEl) {
      mainEl.scrollTo({ top: 0, behavior: 'smooth' });
      const scrollables = mainEl.querySelectorAll<HTMLElement>('.overflow-y-auto');
      scrollables.forEach((el) => {
        if (el.scrollTop > 0) {
          el.scrollTo({ top: 0, behavior: 'smooth' });
        }
      });
    }
    if (lastScrolledContainerRef.current && lastScrolledContainerRef.current.scrollTop > 0) {
      lastScrolledContainerRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    }
    setShowBackToTop(false);
    setScrollProgressPct(0);
  };

  const standalonePane =
    typeof window !== 'undefined'
      ? parseStandalonePaneFromSearch(window.location.search)
      : null;

  if (standalonePane) {
    const paneMeta =
      MONITOR_PANES.find((pane) => pane.id === standalonePane) ?? MONITOR_PANES[0];
    return (
      <div
        data-testid={`standalone-monitor-${standalonePane}`}
        data-theme-mode={themeMode}
        className="h-[100dvh] w-screen max-w-[100vw] flex flex-col overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)]"
      >
        <header className="h-10 shrink-0 flex items-center justify-between gap-3 px-3 border-b border-[var(--border-subtle)] bg-[var(--bg-surface-1)]">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-[11px] font-semibold tracking-wide uppercase text-emerald-400 shrink-0">
              QUORUM
            </span>
            <span className="text-[var(--text-muted)]">·</span>
            <span className="text-[11px] font-medium text-[var(--text-primary)] truncate">
              {paneMeta.title}
            </span>
            <span className="hidden sm:inline text-[11px] text-[var(--text-muted)] truncate">
              · Standalone Monitor
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <a
              href="/?autostart=1&view=Multi-Monitor"
              data-testid="standalone-open-workspace-link"
              className="px-2.5 py-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-3)] text-[11px] font-medium text-[var(--text-primary)] whitespace-nowrap shrink-0 transition-colors"
            >
              Open Full Workspace
            </a>
          </div>
        </header>
        <main className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden">
          {standalonePane === 'council' &&
            renderTierGatedView(
              'Team Sync',
              <TeamSyncView
                simState={simState}
                config={config}
                onUpdateConfig={setConfig}
                onNavigateToHub={() => {
                  window.location.assign('/?autostart=1&view=Agent+Hub');
                }}
                onNavigateToAgents={() => {
                  window.location.assign('/?autostart=1&view=AI+Agents');
                }}
              />
            )}
          {standalonePane === 'mybook' &&
            renderTierGatedView(
              'My Book',
              <MyBookView
                simState={simState}
                restingOrders={restingOrders}
                onAddRestingOrder={handleAddRestingOrder}
                onCancelRestingOrder={handleCancelRestingOrder}
                onBumpRestingOrder={handleBumpRestingOrder}
                experienceMode={experienceMode}
                onChangeExperienceMode={handleChangeExperienceMode}
              />
            )}
          {standalonePane === 'terminal' && (
            <TerminalView
              simState={simState}
              onUpdateSimState={setSimState}
              onAddRestingOrder={handleAddRestingOrder}
              onNavigateToHub={() => {
                window.location.assign('/?autostart=1&view=Agent+Hub');
              }}
            />
          )}
        </main>
      </div>
    );
  }

  return (
    <div
      data-testid="krypt-viewport-overscan-frame"
      className="h-[100dvh] w-full max-w-[100vw] overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)] 2xl:px-8 2xl:py-5"
    >
      <div
        data-testid="krypt-dashboard-shell"
        className={`${resolveWorkspaceMaxWidthClass(activeView)} h-full w-full flex overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)] krypt-dashboard-enter`}
        data-active-view={activeView}
        data-hub-mode={hubMode}
        data-theme-mode={themeMode}
      >
        {/* Phase 3 Requirement #12: Accessible "Skip to Content" Link */}
        <a
          href="#main-content"
          data-testid="skip-to-content-link"
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:px-3 focus:py-1.5 focus:rounded-md focus:bg-[#10B981] focus:text-[#04120a] focus:font-semibold focus:text-xs"
        >
          Skip to main content
        </a>

        {/* Phase 3 Requirement #8: Top Scroll Progress Bar */}
        <div
          data-testid="top-scroll-progress-bar"
          data-scroll-progress={scrollProgressPct}
          aria-hidden="true"
          className="fixed top-0 left-0 right-0 h-[2px] z-50 pointer-events-none bg-transparent"
        >
          <div
            className="h-full bg-[#10B981] transition-all duration-150"
            style={{ width: `${scrollProgressPct}%` }}
          />
        </div>

        {/* Persistent Desktop Left Sidebar (220px wide on lg+ >= 1024px; slide-over drawer below lg) */}
        <div className="hidden lg:flex h-full shrink-0">
          <Sidebar
            activeView={activeView}
            onSelectView={handleSelectView}
            simState={simState}
            streamerMode={config.streamerMode}
            experienceMode={experienceMode}
            onChangeExperienceMode={handleChangeExperienceMode}
            onSyncKalshiWallet={() => handleSyncKalshiWallet(false)}
            walletSyncing={walletSyncing}
            walletSourceLabel={walletSourceLabel}
          />
        </div>

        {/* Accessible Mobile & Tablet Slide-Over Navigation Drawer (< 1024px) */}
        {mobileMenuOpen && (
          <div
            data-testid="mobile-nav-drawer"
            role="dialog"
            aria-modal="true"
            aria-label="Mobile Navigation Menu"
            className="fixed inset-0 z-50 lg:hidden flex"
          >
            <div
              data-testid="mobile-nav-backdrop"
              onClick={() => setMobileMenuOpen(false)}
              className="fixed inset-0 bg-black/70 backdrop-blur-[2px]"
            />
            <div className="relative z-10 h-full w-[260px] max-w-[85vw] flex flex-col bg-[#0D0D0C] border-r border-[#242422] shadow-2xl krypt-drawer-slide-in pb-[env(safe-area-inset-bottom)]">
              <div className="flex items-center justify-between px-3 py-2 border-b border-[#242422] bg-[#141413]">
                <span className="font-mono-num text-xs font-medium text-[#A1A09A]">
                  Navigation
                </span>
                <button
                  type="button"
                  data-testid="mobile-menu-close-btn"
                  onClick={() => setMobileMenuOpen(false)}
                  className="min-h-[44px] sm:min-h-[34px] px-3 py-1 rounded border border-[#242422] text-xs text-[#F5F5F3] hover:bg-[#1C1C1A] cursor-pointer"
                >
                  Close (Esc)
                </button>
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto">
                <Sidebar
                  activeView={activeView}
                  onSelectView={(v) => {
                    handleSelectView(v);
                    setMobileMenuOpen(false);
                  }}
                  simState={simState}
                  streamerMode={config.streamerMode}
                  experienceMode={experienceMode}
                  onChangeExperienceMode={handleChangeExperienceMode}
                  onSyncKalshiWallet={() => handleSyncKalshiWallet(false)}
                  walletSyncing={walletSyncing}
                  walletSourceLabel={walletSourceLabel}
                />
              </div>
            </div>
          </div>
        )}

      {/* Right Column: Top Telemetry Header + Main Viewport */}
      <div
        className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden"
        data-actual-role={actualRole}
        data-preview-role={previewRole}
        data-effective-role={effectiveRole}
        data-experience-mode={experienceMode}
      >
        <TopBar
          simState={simState}
          activeView={activeView}
          onSwapAllocations={handleSwapAllocations}
          onRestart={handleRestart}
          onKillSwitch={handleKillSwitch}
          onSelectView={handleSelectView}
          streamerMode={config.streamerMode}
          themeMode={themeMode}
          experienceMode={experienceMode}
          onChangeExperienceMode={handleChangeExperienceMode}
          lastUpdatedTimeLabel={walletLastUpdatedLabel}
          onToggleTheme={handleToggleTheme}
          livePollingEnabled={livePollingEnabled}
          onToggleLivePolling={handleToggleLivePolling}
          onSyncKalshiWallet={() => handleSyncKalshiWallet(false)}
          walletSyncing={walletSyncing}
          onOpenSearch={() => {
            setCmdkOpen(true);
            setCmdkActiveIndex(0);
          }}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onOpenTerms={() => setTermsOpen(true)}
          onReplayLaunchIntro={() => onReplayLaunchHero(experienceMode)}
          kalshiEnv={config.kalshiEnv}
          onToggleLiveChat={() => setLiveChatOpen((prev) => !prev)}
          liveChatUnreadCount={liveChatUnreadCount}
        />
        <LiveChatDrawer
          open={liveChatOpen}
          onClose={() => setLiveChatOpen(false)}
          themeMode={themeMode}
          onOpenControlCenter={() => handleSelectView('Control Center')}
          onUnreadChange={setLiveChatUnreadCount}
        />

        {checkoutBanner && (
          <div
            role="status"
            aria-live="polite"
            data-testid="checkout-status-banner"
            data-checkout-status={checkoutBanner.status}
            data-checkout-plan={checkoutBanner.plan || undefined}
            className={`shrink-0 flex items-center justify-between gap-3 px-3 sm:px-4 py-2 border-b text-xs transition-colors ${
              checkoutBanner.status === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-950 dark:bg-emerald-950/60 dark:border-emerald-500/35 dark:text-emerald-50'
                : 'bg-amber-50 border-amber-200 text-amber-950 dark:bg-amber-950/50 dark:border-amber-500/35 dark:text-amber-50'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              {checkoutBanner.status === 'success' ? (
                <CheckCircle2
                  className="w-4 h-4 shrink-0 text-emerald-700 dark:text-emerald-400"
                  aria-hidden="true"
                />
              ) : (
                <AlertTriangle
                  className="w-4 h-4 shrink-0 text-amber-700 dark:text-amber-400"
                  aria-hidden="true"
                />
              )}
              <p className="min-w-0 leading-snug">
                {checkoutBanner.status === 'success' ? (
                  <>
                    <span className="font-semibold">
                      Thank you — checkout confirmed
                      {checkoutBanner.planLabel
                        ? ` for ${checkoutBanner.planLabel}`
                        : ''}
                      .
                    </span>{' '}
                    <span className="text-emerald-900/80 dark:text-emerald-100/80">
                      Your plan access updates as soon as payment settles.
                    </span>
                  </>
                ) : (
                  <>
                    <span className="font-semibold">
                      Checkout canceled — no charge was made.
                    </span>{' '}
                    <span className="text-amber-900/80 dark:text-amber-100/80">
                      You can upgrade or manage billing anytime.
                    </span>
                  </>
                )}
              </p>
            </div>
            <button
              type="button"
              data-testid="checkout-status-dismiss-btn"
              aria-label="Dismiss checkout status banner"
              onClick={() => setCheckoutBanner(null)}
              className={`shrink-0 inline-flex items-center justify-center rounded-md p-1 transition-colors cursor-pointer ${
                checkoutBanner.status === 'success'
                  ? 'text-emerald-800 hover:bg-emerald-200/70 dark:text-emerald-200 dark:hover:bg-emerald-800/60'
                  : 'text-amber-800 hover:bg-amber-200/70 dark:text-amber-200 dark:hover:bg-amber-800/60'
              }`}
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        )}

        <main
          id="main-content"
          ref={mainViewportRef}
          tabIndex={-1}
          className="flex-1 relative min-w-0 min-h-0 overflow-hidden"
        >
          <div
            key={viewportTransitionSpec.viewKey}
            data-testid="main-viewport-transition-stage"
            data-active-view={activeView}
            data-previous-view={previousView || 'none'}
            data-transition-direction={viewportTransitionSpec.direction}
            data-transition-count={viewTransitionCount}
            className="w-full h-full relative min-w-0 min-h-0 overflow-hidden krypt-view-enter"
          >
          {activeView === 'Dashboard' && (
            <DashboardView
              simState={simState}
              config={config}
              onUpdateConfig={setConfig}
              experienceMode={experienceMode}
              onChangeExperienceMode={handleChangeExperienceMode}
              onSelectView={handleSelectView}
              onNavigateToHub={() => handleSelectView('Agent Hub')}
              onTriggerMomentumSurge={handleTriggerMomentumSurge}
              onClearFaultAndResume={handleClearFaultAndResume}
            />
          )}

          {activeView === 'Agent Hub' && (
            <SceneErrorBoundary
              sceneName="3D Agent Hub"
              onBackToDashboard={() => handleSelectView('Dashboard')}
            >
              <div
                className="w-full h-full"
                data-testid="agent-hub-motion-wrapper"
              >
                <Suspense
                  fallback={
                    <div className="w-full h-full flex items-center justify-center bg-[#0A0A09] font-mono-num text-xs text-[#A1A09A]">
                      Initializing 3D Agent Hub...
                    </div>
                  }
                >
                  <AgentHubCanvas
                    mode={hubMode}
                    onModeChange={setHubMode}
                    simState={simState}
                    debateState={debateState}
                    onForgeStrategy={handleForgeStrategy}
                    onSpawnVaultCoins={handleSpawnVaultCoins}
                    onSettleOrbitalTrade={handleSettleOrbitalTrade}
                    hudVisibility={agentHubHudVisibility}
                    onUpdateHudVisibility={setAgentHubHudVisibility}
                    experienceMode={experienceMode}
                    activeStationId={activeTourStationId}
                    onBackToDashboard={() => handleSelectView('Dashboard')}
                    livePollingEnabled={livePollingEnabled}
                    onToggleLivePolling={() => setLivePollingEnabled((v) => !v)}
                    onKillSwitch={handleKillSwitch}
                    onRestartBot={handleRestart}
                    onSelectStation={(st) => {
                      setActiveTourStationId(st.id);
                      window.dispatchEvent(
                        new CustomEvent('krypt:camera-tour-target', {
                          detail: { stationId: st.id, hubMode },
                        })
                      );
                    }}
                  />
                </Suspense>
              </div>

              {/* Quick Trade Ticket Overlay toggled from Floating Dock */}
              {dockTradeOpen && !agentHubHudVisibility.cleanViewHideAllHud && (
                <div
                  data-testid="agent-hub-dock-quick-trade-drawer"
                  className="fixed bottom-20 left-1/2 -translate-x-1/2 z-40 w-[94vw] max-w-2xl max-h-[70vh] overflow-y-auto rounded-2xl bg-[#141413]/98 border border-[#242422] p-3 shadow-2xl"
                >
                  <ManualTradeTicketCard
                    testIdPrefix="hub-dock-trade"
                    experienceMode={experienceMode}
                    onChangeExperienceMode={handleChangeExperienceMode}
                  />
                </div>
              )}
              {hubMode === 'council' && (() => {
                const hudTick =
                  Math.floor(
                    debateState.proposalIndex * 10 + debateState.cycleTime * 2
                  ) + realtimeSecondTick;
                const hudLatency = buildCouncilHudLatencySnapshot(config, hudTick, {
                  simulateDegradedSpikes: hudSimulateDegradedSpikes,
                  personaSpikeBoostsMs: hudPersonaSpikeBoosts,
                });
                const hudTrendOverlayConfidence =
                  buildCouncilHudTrendOverlayConfidenceIndicator(
                    hudLatency,
                    config,
                    {
                      zoomLevel: trendConfidenceZoomLevel,
                      includeForecast30m: showTrendConfidenceRegimeForecast,
                    }
                  );
                const hudLatencyBudget = buildCouncilLatencyBudgetSnapshot({
                  snapshot: hudLatency,
                  config,
                  tickStep: hudTick,
                  simulateDegradedSpikes: hudSimulateDegradedSpikes,
                  personaSpikeBoostsMs: hudPersonaSpikeBoosts,
                });
                const sortedPersonas = sortCouncilHudPersonas(
                  hudLatency,
                  hudSortMode,
                  config
                );
                const hudModelFilterOptions =
                  buildCouncilHudModelFilterOptions(sortedPersonas);
                const hudModelFamilyToggle =
                  buildCouncilHudModelFamilyToggleSpecs(
                    sortedPersonas,
                    hudModelFilter
                  );
                const handleSelectHudModelFamily = (
                  nextFamily: CouncilHudModelFamilyFilter
                ) => {
                  setHudModelFilter(nextFamily);
                  const nextRes = filterCouncilHudPersonas(
                    sortedPersonas,
                    hudStatusFilter,
                    hudNameFilterQuery,
                    nextFamily
                  );
                  setLastHudBatchFeedback(
                    nextRes.isModelFilterActive
                      ? `Model Family Filter: ${nextRes.modelFilterLabel} (${nextRes.visibleCount}/${nextRes.totalCount} personas${
                          nextRes.formattedModelDiscrepancy
                            ? ` · ${nextRes.formattedModelDiscrepancy}`
                            : ''
                        })`
                      : `Model Family Filter: All Models (${nextRes.totalCount}/${nextRes.totalCount} personas)`
                  );
                };
                const filteredHud = filterCouncilHudPersonas(
                  sortedPersonas,
                  hudStatusFilter,
                  hudNameFilterQuery,
                  hudModelFilter
                );
                const groupedHud = groupCouncilHudPersonasByModel(
                  filteredHud.visiblePersonas,
                  hudSortMode
                );
                const visiblePersonaIds = filteredHud.visiblePersonas.map(
                  (item) => item.personaId
                );
                const selectionSummary = summarizeCouncilPersonaSelection(
                  selectedHudPersonas,
                  config
                );
                const visibleSummary = summarizeCouncilVisiblePersonasState(
                  visiblePersonaIds,
                  config
                );
                const isFleetCompareActivePair =
                  isFleetAverageCompareTarget(comparePairHud[0]) ||
                  isFleetAverageCompareTarget(comparePairHud[1]);
                const activeComparePair =
                  compareFleetHud && isFleetCompareActivePair
                    ? resolveCompareModePersonaPair([], comparePairHud)
                    : resolveCompareModePersonaPair(
                        selectedHudPersonas,
                        comparePairHud
                      );
                const handleTriggerPersonaVsFleetCompare = (
                  personaId: string
                ) => {
                  const alreadyComparingThisVsFleet =
                    compareFleetHud &&
                    ((activeComparePair[0] === personaId &&
                      isFleetAverageCompareTarget(activeComparePair[1])) ||
                      (activeComparePair[1] === personaId &&
                        isFleetAverageCompareTarget(activeComparePair[0])));

                  if (alreadyComparingThisVsFleet) {
                    setCompareFleetHud(false);
                    setLastHudBatchFeedback(
                      `Closed direct comparison: ${personaId} vs ${COUNCIL_FLEET_AVERAGE_COMPARE_ID}`
                    );
                    return;
                  }

                  const nextPair = buildPersonaVsFleetComparePair(personaId);
                  setComparePairHud(nextPair);
                  setSelectedHudPersonas([personaId]);
                  setHoveredHudPersona(null);
                  setCompareFleetHud(true);
                  setLastHudBatchFeedback(
                    `Direct Dual-Axis Compare active: ${personaId} (Left Y) vs Fleet Average (${hudLatency.fleetAvgMs}ms, Right Y)`
                  );
                  if (typeof window !== 'undefined') {
                    window.requestAnimationFrame(() => {
                      dualAxisCompareContainerRef.current?.scrollIntoView({
                        behavior: 'smooth',
                        block: 'nearest',
                      });
                    });
                  }
                };
                const allVisibleSelected =
                  visiblePersonaIds.length > 0 &&
                  visiblePersonaIds.every((id) => selectedHudPersonas.includes(id));
                const hudCompactModel = buildCouncilHudCompactModeModel({
                  config,
                  densityMode: hudCompactMode,
                  latencySnapshot: hudLatency,
                  visiblePersonas: filteredHud.visiblePersonas,
                  selectedIds: selectedHudPersonas,
                });
                const pinnedCompareModel =
                  buildCouncilPinnedPersonasLiveComparison({
                    pinnedIds: hudPinnedComparePersonas,
                    config,
                    latencySnapshot: hudLatency,
                    heatmapContainerWidthPx:
                      pinnedJitterHeatmapViewport.widthPx,
                    heatmapContainerHeightPx:
                      pinnedJitterHeatmapViewport.heightPx,
                    isCompactHudMode: hudCompactMode === 'compact',
                    heatmapResizeSequence: pinnedJitterHeatmapViewport.sequence,
                    heatmapResizeTriggerReason:
                      pinnedJitterHeatmapViewport.triggerReason,
                    jitterAlertThresholdMs: hudJitterAlertThresholdMs,
                  });

                const criticalPulseDetection = detectCouncilCriticalFlashPulseEvents(
                  hudLatency,
                  prevCriticalFlashPersonasRef.current,
                  criticalFlashSoundEnabled
                );
                const activeOrLastCriticalPulse =
                  criticalPulseDetection.activePrimaryPulse ?? lastCriticalPulseEvent;

                const handleTriggerCriticalFlashPulse = (
                  targetPersonaId?: string
                ) => {
                  const chosenId =
                    targetPersonaId ||
                    criticalPulseDetection.activeCriticalPersonaIds[0] ||
                    hudLatency.flashingPersonaIds[0] ||
                    'RISK';
                  const metric =
                    hudLatency.byPersona[chosenId] || hudLatency.byPersona['RISK'];
                  const pulseEvt = buildCriticalFlashLowFreqPulseEvent({
                    personaId: chosenId,
                    currentLatencyMs: Math.max(
                      metric.currentLatencyMs,
                      metric.latencyFlash.thresholdMs + 34
                    ),
                    thresholdMs: metric.latencyFlash.thresholdMs,
                  });
                  const personaAudioAllowed =
                    isCouncilSlaNotificationAudioAllowed({
                      personaId: chosenId,
                      globalSoundEnabled: criticalFlashSoundEnabled,
                      mutedByPersona: slaBreachAudioMutedByPersona,
                    });
                  triggerCriticalFlashLowFrequencyPulse(pulseEvt, {
                    soundEnabled: personaAudioAllowed,
                    masterVolumeGain: applyInstitutionalSoftClipGain(
                      computePerceptualAudioGain(telemetryMasterVolumePct),
                      telemetrySoftClipLimiterEnabled,
                      telemetrySoftKneeThresholdPct
                    ),
                  });
                  setLastCriticalPulseEvent(pulseEvt);
                  if (personaAudioAllowed) {
                    setCriticalPulseTriggerCount((c) => c + 1);
                  }
                  setLastHudBatchFeedback(
                    personaAudioAllowed
                      ? `🔊 Low-Frequency Critical Flash Pulse (${pulseEvt.startFreqHz}Hz→${pulseEvt.endFreqHz}Hz) triggered for ${chosenId}`
                      : `🔇 Critical Flash Pulse muted (${pulseEvt.startFreqHz}Hz→${pulseEvt.endFreqHz}Hz for ${chosenId})`
                  );
                };

                const handleTogglePersonaLatencySpike = (personaId: string) => {
                  const prevMetric = hudLatency.byPersona[personaId];
                  const activeWin = personaSparklineWindows[personaId] ?? '5m';
                  const isAutoPlayOn = Boolean(personaSparklineAutoPlay[personaId]);
                  const prevDetail = prevMetric
                    ? buildPersonaSparklineTrendDetail({
                        personaId,
                        granularity: activeWin,
                        autoPlayEnabled: isAutoPlayOn,
                        metric: prevMetric,
                        config,
                        tickStep: hudTick,
                        simulateDegradedSpikes: hudSimulateDegradedSpikes,
                        personaSpikeBoostsMs: hudPersonaSpikeBoosts,
                      })
                    : null;

                  const wasSpikeActive = (hudPersonaSpikeBoosts[personaId] ?? 0) > 0;
                  const nextBoosts = togglePersonaLatencySpikeBoost(
                    hudPersonaSpikeBoosts,
                    personaId,
                    134
                  );
                  setHudPersonaSpikeBoosts(nextBoosts);
                  setHudManualSpikeEvents((prevEvents) =>
                    recordManualSpikeToggleEvent(prevEvents, {
                      personaId,
                      action: wasSpikeActive ? 'cleared' : 'injected',
                      boostMs: wasSpikeActive ? 0 : nextBoosts[personaId] ?? 134,
                      toggledAtTick: hudTick,
                    })
                  );
                  const nextSnap = buildCouncilHudLatencySnapshot(config, hudTick, {
                    simulateDegradedSpikes: hudSimulateDegradedSpikes,
                    personaSpikeBoostsMs: nextBoosts,
                  });
                  const nextMetric = nextSnap.byPersona[personaId];
                  if (isAutoPlayOn && prevDetail && nextMetric) {
                    const nextDetail = buildPersonaSparklineTrendDetail({
                      personaId,
                      granularity: activeWin,
                      autoPlayEnabled: true,
                      metric: nextMetric,
                      config,
                      tickStep: hudTick,
                      simulateDegradedSpikes: hudSimulateDegradedSpikes,
                      personaSpikeBoostsMs: nextBoosts,
                    });
                    const shift = evaluateSparklineAutoPlayVolatilityShift({
                      personaId,
                      autoPlayEnabled: true,
                      previousGrade: prevDetail.volatilityGrade,
                      currentGrade: nextDetail.volatilityGrade,
                      previousGranularity: prevDetail.granularity,
                      currentGranularity: nextDetail.granularity,
                      previousSigmaMs: prevDetail.volatilityStdDevMs,
                      currentSigmaMs: nextDetail.volatilityStdDevMs,
                      spreadMs: nextDetail.spreadMs,
                      tickStep: hudTick,
                    });
                    if (shift.triggered) {
                      setSparklineAutoPlayShiftAlerts((prev) => ({
                        ...prev,
                        [personaId]: shift,
                      }));
                      setLastHudBatchFeedback(shift.alertMessage);
                    }
                  }
                  if (
                    nextMetric &&
                    nextMetric.latencyFlash.shouldFlash &&
                    nextMetric.latencyFlash.severity === 'critical-flash'
                  ) {
                    const pulseEvt = buildCriticalFlashLowFreqPulseEvent({
                      personaId,
                      currentLatencyMs: nextMetric.currentLatencyMs,
                      thresholdMs: nextMetric.latencyFlash.thresholdMs,
                    });
                    prevCriticalFlashPersonasRef.current = Array.from(
                      new Set([
                        ...prevCriticalFlashPersonasRef.current,
                        personaId,
                      ])
                    );
                    const personaAudioAllowed =
                      isCouncilSlaNotificationAudioAllowed({
                        personaId,
                        globalSoundEnabled: criticalFlashSoundEnabled,
                        mutedByPersona: slaBreachAudioMutedByPersona,
                      });
                    triggerCriticalFlashLowFrequencyPulse(pulseEvt, {
                      soundEnabled: personaAudioAllowed,
                      masterVolumeGain: applyInstitutionalSoftClipGain(
                        computePerceptualAudioGain(telemetryMasterVolumePct),
                        telemetrySoftClipLimiterEnabled,
                        telemetrySoftKneeThresholdPct
                      ),
                    });
                    setLastCriticalPulseEvent(pulseEvt);
                    if (personaAudioAllowed) {
                      setCriticalPulseTriggerCount((c) => c + 1);
                    }
                    setLastHudBatchFeedback(
                      personaAudioAllowed
                        ? `🔊 Critical Flash (${nextMetric.currentLatencyMs}ms > ${nextMetric.latencyFlash.thresholdMs}ms): Low-frequency pulse (${pulseEvt.startFreqHz}Hz→${pulseEvt.endFreqHz}Hz) played for ${personaId}`
                        : `⚡ Critical Flash (${nextMetric.currentLatencyMs}ms > ${nextMetric.latencyFlash.thresholdMs}ms) on ${personaId} (sound muted)`
                    );
                  }
                  if (config.latencyAnomalyAlertEnabled) {
                    const synced = syncCouncilLatencyAnomalyAutoPause(
                      config,
                      hudTick,
                      {
                        simulateDegradedSpikes: hudSimulateDegradedSpikes,
                        personaSpikeBoostsMs: nextBoosts,
                      }
                    );
                    if (synced.didMutate) {
                      setConfig(synced.nextConfig);
                    }
                  }
                };

                const handleToggleHudAnomalyAlert = () => {
                  const res = toggleCouncilLatencyAnomalyAlert(config, hudTick, {
                    simulateDegradedSpikes: hudSimulateDegradedSpikes,
                    personaSpikeBoostsMs: hudPersonaSpikeBoosts,
                  });
                  setConfig(res.nextConfig);
                  setLastHudBatchFeedback(res.summaryMessage);
                };

                const handleToggleHudAnomalyAutoPauseMode = () => {
                  const nextAutoPause = !(config.latencyAnomalyAutoPause ?? true);
                  setConfig((prev) => {
                    const updated: KryptAppConfig = {
                      ...prev,
                      latencyAnomalyAutoPause: nextAutoPause,
                    };
                    if (!prev.latencyAnomalyAlertEnabled) {
                      return updated;
                    }
                    if (nextAutoPause) {
                      const synced = syncCouncilLatencyAnomalyAutoPause(
                        updated,
                        hudTick,
                        {
                          simulateDegradedSpikes: hudSimulateDegradedSpikes,
                          personaSpikeBoostsMs: hudPersonaSpikeBoosts,
                        }
                      );
                      return synced.nextConfig;
                    }
                    // Switching to Flag-Only restores any auto-paused personas while keeping alert active
                    const previouslyPaused = prev.autoPausedByAnomalyPersonaIds || [];
                    const nextWeights = { ...prev.councilWeights };
                    for (const pId of previouslyPaused) {
                      if (nextWeights[pId]) {
                        nextWeights[pId] = { ...nextWeights[pId], enabled: true };
                      }
                    }
                    return {
                      ...updated,
                      autoPausedByAnomalyPersonaIds: [],
                      councilWeights: nextWeights,
                    };
                  });
                  setLastHudBatchFeedback(
                    nextAutoPause
                      ? 'Anomaly Alert Mode: Auto-Pause & Flag erratic non-linear spikes'
                      : 'Anomaly Alert Mode: Flag Only (auto-paused personas restored)'
                  );
                };

                const handleUpdateHudAnomalyZScoreThreshold = (
                  nextZScoreSigma: number
                ) => {
                  const res = updateCouncilLatencyAnomalyZScoreThreshold(
                    config,
                    nextZScoreSigma,
                    hudTick,
                    {
                      simulateDegradedSpikes: hudSimulateDegradedSpikes,
                      personaSpikeBoostsMs: hudPersonaSpikeBoosts,
                    }
                  );
                  setConfig(res.nextConfig);
                  setLastHudBatchFeedback(res.summaryMessage);
                };

                const hudFlatGridTransitionKey = buildFlatGridTransitionSignature({
                  viewLayout: hudViewLayout,
                  filterState: hudStatusFilter,
                  nameQuery: hudNameFilterQuery,
                  modelFilter: hudModelFilter,
                  sortMode: hudSortMode,
                });
                const hudFlatGridContainerVariants =
                  buildFlatGridContainerVariants(Boolean(prefersReducedMotion));
                const hudFlatGridCardVariants =
                  buildFlatGridCardVariants(Boolean(prefersReducedMotion));

                const renderHudPersonaCard = (
                  sortedItem: SortedCouncilHudPersonaItem,
                  pIdx: number,
                  useFlatStagger = false
                ) => {
                  const pId = sortedItem.personaId;
                  const pLat = sortedItem.metric;
                  const flash = pLat.latencyFlash;
                  const pred15m = pLat.predictedLatency15m;
                  const anom = pLat.anomalyAnalysis;
                  const anomaly = anom;
                  const isAutoPausedByAnomaly = anom.isAutoPaused;
                  const isSelected = selectedHudPersonas.includes(pId);
                  const isComparingVsFleet =
                    compareFleetHud &&
                    ((activeComparePair[0] === pId &&
                      isFleetAverageCompareTarget(activeComparePair[1])) ||
                      (activeComparePair[1] === pId &&
                        isFleetAverageCompareTarget(activeComparePair[0])));
                  const isPersonaEnabled =
                    config.councilWeights[pId]?.enabled !== false;
                  const shortPersona =
                    pId === 'CHAIR MOGGY'
                      ? 'MOGGY'
                      : pId === 'THE QUANT'
                        ? 'QUANT'
                        : pId;
                  const gradId = `hud3d-spark-${pId.replace(/\s+/g, '-')}`;
                  const relGradId = `hud3d-rel-spark-${pId.replace(/\s+/g, '-')}`;
                  const strokeColor = flash.shouldFlash
                    ? flash.flashColorHex
                    : pLat.trendDirection === 'improving'
                      ? '#00F59B'
                      : pLat.trendDirection === 'rising'
                        ? '#F59E0B'
                        : '#22D3EE';
                  const relStrokeColor =
                    pLat.relativeToFleetDeltaMs <= -2
                      ? '#00F59B'
                      : pLat.relativeToFleetDeltaMs >= 2
                        ? '#F59E0B'
                        : '#C084FC';
                  const isHovered = hoveredHudPersona === pId;
                  const rawStickyNote = personaStickyAnnotations[pId];
                  const stickyNote = isCouncilPersonaStickyAnnotationVisible(
                    rawStickyNote
                  )
                    ? rawStickyNote
                    : undefined;
                  const stickyMeta = stickyNote
                    ? getStickyLabelColorMeta(stickyNote.labelId)
                    : null;
                  const stickyExpStatus = stickyNote
                    ? formatStickyNoteExpirationStatus(stickyNote)
                    : null;
                  const p50BarPct = Math.min(100, Math.round((pLat.p50Ms / 100) * 100));
                  const p90BarPct = Math.min(100, Math.round((pLat.p90Ms / 100) * 100));
                  const p99BarPct = Math.min(100, Math.round((pLat.p99Ms / 100) * 100));
                  const flashAnimationClass = flash.shouldFlash
                    ? flash.severity === 'critical-flash'
                      ? 'krypt-latency-flash-critical'
                      : 'krypt-latency-flash-warning'
                    : '';
                  const slaPulse = evaluateCouncilPersonaSlaPulse({
                    personaId: pId,
                    currentLatencyMs: pLat.currentLatencyMs,
                    enabled: isPersonaEnabled,
                    slaTargetMs: hudLatencyBudget.slaTargetMs,
                    budgetMode: hudLatencyBudget.mode,
                    activePersonaCount: hudLatencyBudget.activePersonaCount,
                    customThresholdMs: flash.thresholdMs,
                    isCustomOverride: flash.isCustomOverride,
                    prefersReducedMotion: Boolean(prefersReducedMotion),
                  });
                  const orderFlowGlow = evaluateCouncilPersonaOrderFlowGlow({
                    personaId: pId,
                    enabled: isPersonaEnabled,
                    tickStep: hudTick,
                    ordersToday: simState.ordersToday,
                    pendingOrders: simState.pendingOrders,
                    restingOrdersCount: restingOrders.length,
                    signalsScanned: simState.signalsScanned,
                    whalesSeen: simState.whalesSeen,
                    momentumSeen: simState.momentumSeen,
                    marketsTracked: simState.marketsTracked,
                    councilWeight: config.councilWeights[pId]?.weight ?? 1,
                    hasActiveVote: debateState.votes[pId] != null,
                    hasActiveSpeech: Boolean(debateState.speeches[pId]),
                    gavelSlammed: debateState.gavelSlammed,
                    proposalEdgeCents: parseFloat(debateState.proposal.edge) || 0,
                    jitterDeltaMs: pLat.jitterDeltaMs,
                    slaSeverity: slaPulse.severity,
                    prefersReducedMotion: Boolean(prefersReducedMotion),
                  });
                  const latencyValuePulse =
                    resolvePersonaLatencyValuePulseMotionProps({
                      personaId: pId,
                      currentLatencyMs: pLat.currentLatencyMs,
                      thresholdMs: flash.thresholdMs,
                      severity: flash.severity,
                      isCompact: hudCompactModel.isCompactMode,
                    });
                  const activeSparklineWindow: PersonaSparklineWindowGranularity =
                    personaSparklineWindows[pId] ?? '5m';
                  const isSparklineAutoPlayEnabled = Boolean(
                    personaSparklineAutoPlay[pId]
                  );
                  const sparklineAutoPlayCycleCount =
                    personaSparklineAutoPlayCycles[pId] ?? 0;
                  const activeShiftAlert =
                    sparklineAutoPlayShiftAlerts[pId] ?? null;
                  const isVolBandVisible =
                    isPersonaSparklineVolatilityBandVisible(
                      personaSparklineVolBandVisible,
                      pId
                    );
                  const isBenchmarkOverlayVisible =
                    isPersonaRollingSigmaBenchmarkOverlayEnabled(
                      personaRollingSigmaBenchmarkOverlay,
                      pId
                    );
                  const effectiveBenchmarkPersonaId =
                    resolveEffectiveRollingSigmaBenchmarkPersonaId(
                      pId,
                      rollingSigmaBenchmarkPersonaId
                    );
                  const sparklineDetail = buildPersonaSparklineTrendDetail({
                    personaId: pId,
                    granularity: activeSparklineWindow,
                    autoPlayEnabled: isSparklineAutoPlayEnabled,
                    showVolatilityBand: isVolBandVisible,
                    showTrendOverlay: showHudSparklineTrendOverlay,
                    showBenchmarkOverlay: isBenchmarkOverlayVisible,
                    benchmarkPersonaId: effectiveBenchmarkPersonaId,
                    benchmarkMetric:
                      hudLatency.byPersona[effectiveBenchmarkPersonaId] ?? null,
                    volatilityShiftAlert: activeShiftAlert,
                    metric: pLat,
                    config,
                    tickStep: hudTick,
                    simulateDegradedSpikes: hudSimulateDegradedSpikes,
                    personaSpikeBoostsMs: hudPersonaSpikeBoosts,
                    svgWidth: 100,
                    svgHeight: 24,
                  });
                  const personaManualSpikeEvents = hudManualSpikeEvents[pId] ?? [];
                  const personaSpikeIndicator = summarizePersonaRecentSpikeIndicator({
                    events: personaManualSpikeEvents,
                    activeBoostMs: hudPersonaSpikeBoosts[pId] ?? 0,
                  });
                  const sparklineSpikeMarkers = projectSpikeMarkersToSparklineD3({
                    events: personaManualSpikeEvents,
                    windowMinutes: sparklineDetail.windowMinutes,
                    currentTick: hudTick,
                    svgWidth: 100,
                    leftPad: 3,
                    rightPad: 3,
                  });
                  const hoveredSparklinePointIndex =
                    hoveredSparklinePointByPersona[pId] ?? null;
                  const hoveredSparklinePoint: PersonaSparklineDataPoint | null =
                    resolveHoveredSparklineDataPoint(
                      sparklineDetail,
                      hoveredSparklinePointIndex !== null
                        ? { index: hoveredSparklinePointIndex }
                        : null
                    );
                  const hoveredSparklineTooltip: PersonaSparklineHoverTooltipDetail | null =
                    buildPersonaSparklineHoverTooltipDetail(
                      sparklineDetail,
                      hoveredSparklinePoint
                    );
                  const pillMotion = resolveCouncilPersonaPillFilterMotionProps({
                    personaId: pId,
                    index: pIdx,
                    status: pLat.status,
                    filterState: hudStatusFilter,
                    sortMode: hudSortMode,
                    nameQuery: hudNameFilterQuery,
                    modelFilter: hudModelFilter,
                    viewLayout: hudViewLayout,
                  });
                  const flatStaggerDelay = resolveFlatGridCardStaggerDelay(
                    pIdx,
                    Boolean(prefersReducedMotion)
                  );
                  const batchSelectMotion = resolvePersonaBatchSelectionMotion({
                    isSelected,
                    variant: 'hud-compact',
                    prefersReducedMotion: Boolean(prefersReducedMotion),
                  });
                  const slaHoverMotion = resolveCouncilPersonaSlaHoverSpringMotion({
                    slaPulse,
                    isSelected,
                    prefersReducedMotion: Boolean(prefersReducedMotion),
                  });
                  const slaBadgeHoverBounce =
                    resolveCouncilSlaBreachBadgeHoverBounceMotion({
                      slaPulse,
                      prefersReducedMotion: Boolean(prefersReducedMotion),
                    });
                  const slaBadgeRadarPulse =
                    resolveCouncilSlaBreachBadgeRadarPulse({
                      slaPulse,
                      prefersReducedMotion: Boolean(prefersReducedMotion),
                    });
                  const slaBadgeCriticalShake =
                    resolveCouncilSlaBreachBadgeCriticalShake({
                      slaPulse,
                      activeSpikeBoostMs: hudPersonaSpikeBoosts[pId] ?? 0,
                      latencyStatus: pLat.status,
                      prefersReducedMotion: Boolean(prefersReducedMotion),
                    });
                  const slaAudioMuteState =
                    resolveCouncilSlaBreachAudioMuteState({
                      personaId: pId,
                      globalSoundEnabled: criticalFlashSoundEnabled,
                      mutedByPersona: slaBreachAudioMutedByPersona,
                    });
                  const slaAudioMuteSpring =
                    resolveCouncilSlaAudioMuteButtonSpringMotion({
                      isMuted: slaAudioMuteState.isMuted,
                      severity: slaPulse.severity,
                      prefersReducedMotion: Boolean(prefersReducedMotion),
                    });
                  const slaBadgeNeonNotification =
                    resolveCouncilSlaBreachBadgeNeonNotification({
                      slaPulse,
                      isAudioMuted: slaAudioMuteState.isMuted,
                      prefersReducedMotion: Boolean(prefersReducedMotion),
                    });
                  const slaHistorical1hTrend = slaPulse.exceedsDynamicSla
                    ? buildPersonaHistoricalLatency1hTrend(pId, config, hudTick, {
                        simulateDegradedSpikes: hudSimulateDegradedSpikes,
                        personaSpikeBoostsMs: hudPersonaSpikeBoosts,
                        thresholdMs: slaPulse.dynamicSlaThresholdMs,
                      })
                    : null;
                  const manualSpikeInjections1h = personaManualSpikeEvents.filter(
                    (evt) => evt.action === 'injected'
                  ).length;
                  const slaBreach1hCounter =
                    evaluateCouncilSlaCumulative1hBreachCount({
                      personaId: pId,
                      dynamicSlaThresholdMs: slaPulse.dynamicSlaThresholdMs,
                      exceedsDynamicSla: slaPulse.exceedsDynamicSla,
                      samples1h: slaHistorical1hTrend?.samples ?? [],
                      liveSessionIncrements: (
                        slaBreachLiveTimestamps1hByPersona[pId] ?? []
                      ).length,
                      manualSpikeInjections1h,
                      prefersReducedMotion: Boolean(prefersReducedMotion),
                    });
                  const slaMasterVolumeState =
                    resolveCouncilTelemetryMasterVolumeState({
                      personaId: pId,
                      masterVolumePct: telemetryMasterVolumePct,
                      isMuted: slaAudioMuteState.isMuted,
                    });
                  const slaAudioMuteToggleSeq =
                    slaAudioMuteToggleSeqByPersona[pId] ?? 0;
                  const isSlaAudioMutePopping =
                    slaAudioMuteSpring.isActive &&
                    Boolean(slaAudioMutePoppingByPersona[pId]);
                  const orderFlowSynthProfile =
                    resolvePersonaBurstSynthProfile(pId);
                  const isOrderFlowBurstAudioEnabled = Boolean(
                    orderFlowBurstAudioByPersona[pId]
                  );
                  const orderFlowBurstAudioTriggers =
                    orderFlowBurstAudioTriggersByPersona[pId] ?? 0;
                  const isOrderFlowBurstAudioFiring = Boolean(
                    orderFlowBurstAudioFiringByPersona[pId]
                  );
                  const pillTiltAccentGlowRgba = isSelected
                    ? 'rgba(0, 245, 155, 0.30)'
                    : slaPulse.exceedsDynamicSla
                      ? slaPulse.severity === 'critical'
                        ? 'rgba(255, 59, 92, 0.32)'
                        : 'rgba(245, 158, 11, 0.28)'
                      : orderFlowGlow.isHighFrequency
                        ? 'rgba(34, 211, 238, 0.28)'
                        : 'rgba(168, 85, 247, 0.24)';
                  return (
                    <motion.div
                      key={pId}
                      layout={useFlatStagger ? 'position' : pillMotion.layout}
                      layoutId={useFlatStagger ? undefined : pillMotion.layoutId}
                      variants={useFlatStagger ? hudFlatGridCardVariants : undefined}
                      initial={useFlatStagger ? undefined : pillMotion.initial}
                      animate={useFlatStagger ? undefined : pillMotion.animate}
                      exit={useFlatStagger ? undefined : pillMotion.exit}
                      transition={
                        useFlatStagger
                          ? {
                              layout: pillMotion.transition.layout,
                            }
                          : pillMotion.transition
                      }
                      style={{ perspective: 860 }}
                      className={`min-w-0 flex flex-col ${
                        isHovered
                          ? 'relative z-20'
                          : isSelected
                            ? 'relative z-10'
                            : 'relative z-0'
                      }`}
                    >
                    <CouncilHudPill3DTiltCard
                      personaId={pId}
                      accentGlowRgba={pillTiltAccentGlowRgba}
                      prefersReducedMotion={Boolean(prefersReducedMotion)}
                      initial={false}
                      animate={batchSelectMotion.animate}
                      whileHover={slaHoverMotion.whileHover}
                      whileTap={batchSelectMotion.whileTap}
                      transition={batchSelectMotion.transition}
                      tabIndex={0}
                      data-testid={`council-3d-hud-pill-${pId}`}
                      data-density-mode={hudCompactModel.densityMode}
                      data-compact-mode={String(hudCompactModel.isCompactMode)}
                      data-sparkline-hidden={String(hudCompactModel.isCompactMode)}
                      data-pinned-compare={String(
                        Boolean(pinnedCompareModel.slotByPersona[pId])
                      )}
                      data-pin-slot={pinnedCompareModel.slotByPersona[pId] || ''}
                      data-pill-motion="active"
                      data-pill-layout-id={pillMotion.layoutId}
                      data-pill-motion-duration={pillMotion.transition.duration}
                      data-pill-motion-delay={
                        useFlatStagger ? flatStaggerDelay : pillMotion.transition.delay
                      }
                      data-flat-stagger-active={String(useFlatStagger)}
                      data-flat-stagger-index={pIdx}
                      data-batch-select-motion="active"
                      data-batch-select-state={batchSelectMotion.motionState}
                      data-batch-select-scale={batchSelectMotion.targetScale}
                      data-batch-select-spring={batchSelectMotion.springProfile}
                      data-batch-select-damping-ratio={batchSelectMotion.dampingRatio}
                      data-pill-sort-mode={pillMotion.sortMode}
                      data-pill-resorted={String(pillMotion.isResorted)}
                      data-pill-filter-active={String(pillMotion.isFilteringActive)}
                      data-persona-id={pId}
                      data-model-id={pLat.modelId}
                      data-model-badge={pLat.modelBadge}
                      data-persona-status={pLat.status}
                      data-persona-enabled={String(isPersonaEnabled)}
                      data-selected={String(isSelected)}
                      data-vs-fleet-compare-active={String(isComparingVsFleet)}
                      aria-selected={isSelected}
                      data-performance-rank={sortedItem.performanceRank}
                      data-latency-ms={pLat.currentLatencyMs}
                      data-sparkline-window={sparklineDetail.granularity}
                      data-sparkline-autoplay={String(sparklineDetail.autoPlayEnabled)}
                      data-sparkline-autoplay-cycles={sparklineAutoPlayCycleCount}
                      data-sparkline-volatility-shift-alert={String(
                        sparklineDetail.volatilityShiftAlertActive
                      )}
                      data-sparkline-volatility-sigma={sparklineDetail.volatilityStdDevMs}
                      data-sparkline-volatility-grade={sparklineDetail.volatilityGrade}
                      data-sparkline-spread-ms={sparklineDetail.spreadMs}
                      data-latency-flash={String(flash.shouldFlash)}
                      data-latency-flash-severity={flash.severity}
                      data-latency-threshold-ms={flash.thresholdMs}
                      data-latency-threshold-source={flash.thresholdSource}
                      data-latency-custom-override={String(flash.isCustomOverride)}
                      data-latency-exceeded-ms={flash.exceededByMs}
                      data-latency-just-crossed={String(flash.justCrossedThreshold)}
                      data-sla-threshold-ms={slaPulse.dynamicSlaThresholdMs}
                      data-sla-exceeded={String(slaPulse.exceedsDynamicSla)}
                      data-sla-exceeded-by-ms={slaPulse.exceededByMs}
                      data-sla-pulse-active={String(slaPulse.pulseActive)}
                      data-sla-pulse-severity={slaPulse.severity}
                      data-sla-pulse-duration-sec={slaPulse.pulseDurationSec}
                      data-sla-neon-glow-intensity={slaPulse.neonGlowIntensity}
                      data-sla-neon-glow-tier={slaPulse.neonGlowTier}
                      data-sla-neon-glow-blur-peak-px={slaPulse.neonGlowBlurPeakPx}
                      data-sla-hover-spring-active={String(slaHoverMotion.isActive)}
                      data-sla-hover-spring-profile={slaHoverMotion.springProfile}
                      data-sla-hover-scale={slaHoverMotion.hoverScale}
                      data-sla-hover-spring-stiffness={slaHoverMotion.springStiffness}
                      data-sla-hover-spring-damping={slaHoverMotion.springDamping}
                      data-sla-hover-spring-damping-ratio={slaHoverMotion.dampingRatio}
                      data-sla-hovered={String(isHovered)}
                      data-orderflow-rate-ops={orderFlowGlow.ordersPerSec}
                      data-orderflow-tier={orderFlowGlow.tier}
                      data-orderflow-intensity={orderFlowGlow.intensity}
                      data-orderflow-high-freq={String(orderFlowGlow.isHighFrequency)}
                      data-orderflow-border-active={String(orderFlowGlow.isActive)}
                      data-orderflow-rotation-sec={orderFlowGlow.rotationDurationSec}
                      data-orderflow-particle-burst={String(
                        orderFlowGlow.particleBurst.active
                      )}
                      data-orderflow-particle-count={
                        orderFlowGlow.particleBurst.particleCount
                      }
                      data-orderflow-particle-intensity={
                        orderFlowGlow.particleBurst.burstIntensity
                      }
                      data-orderflow-burst-colors={
                        orderFlowGlow.particleBurst.distinctColorCount
                      }
                      data-orderflow-velocity-spread={
                        orderFlowGlow.particleBurst.velocitySpreadRatio
                      }
                      data-orderflow-audio-enabled={String(
                        isOrderFlowBurstAudioEnabled
                      )}
                      data-orderflow-audio-voice={orderFlowSynthProfile.voiceId}
                      data-orderflow-audio-triggers={orderFlowBurstAudioTriggers}
                      data-orderflow-audio-firing={String(
                        isOrderFlowBurstAudioFiring
                      )}
                      data-orderflow-webgl-overdrive={String(
                        orderFlowGlow.webglShader.active
                      )}
                      data-orderflow-bloom-strength={
                        orderFlowGlow.webglShader.bloomStrength
                      }
                      data-orderflow-chromatic-aberration={
                        orderFlowGlow.webglShader.chromaticAberration
                      }
                      data-predicted-15m-ms={pred15m.predictedLatency15mMs}
                      data-predicted-15m-delta-ms={pred15m.projectedDelta15mMs}
                      data-predicted-15m-exceeds={String(pred15m.willExceedThreshold)}
                      data-predicted-15m-status={pred15m.status}
                      data-latency-highlighted={String(pred15m.highlightLatencyValue)}
                      data-anomaly-severity={anom.severity}
                      data-anomaly-flagged={String(anom.isFlagged)}
                      data-anomaly-auto-paused={String(anom.isAutoPaused)}
                      data-rolling-stddev-ms={anom.rollingStdDevMs}
                      data-rolling-zscore-sigma={anom.zScoreSigma}
                      data-nonlinear-accel-ms={anom.nonLinearAccelerationMs}
                      data-fleet-avg-ms={hudLatency.fleetAvgMs}
                      data-relative-fleet-delta-ms={pLat.fleetHeatmap.deltaFromFleetMs}
                      data-relative-fleet-ratio={pLat.fleetHeatmap.relativeRatio}
                      data-heatmap-zone={pLat.fleetHeatmap.heatZone}
                      data-heatmap-intensity={pLat.fleetHeatmap.intensity}
                      data-heatmap-alpha={pLat.fleetHeatmap.backgroundAlpha}
                      data-has-sticky-note={String(Boolean(stickyNote))}
                      data-quick-note-open={String(quickNoteDraft?.personaId === pId)}
                      data-quick-note-save-confirmed={String(
                        Boolean(quickNoteSaveConfirmByPersona[pId])
                      )}
                      data-sticky-label-id={stickyNote?.labelId || 'none'}
                      data-sticky-label-text={stickyNote?.customLabelText || ''}
                      data-sticky-note-text={stickyNote?.noteText || ''}
                      onClick={() => handleToggleSelectHudPersona(pId)}
                      onMouseEnter={() => setHoveredHudPersona(pId)}
                      onMouseLeave={() =>
                        setHoveredHudPersona((prev) => (prev === pId ? null : prev))
                      }
                      onFocus={() => setHoveredHudPersona(pId)}
                      onBlur={() =>
                        setHoveredHudPersona((prev) => (prev === pId ? null : prev))
                      }
                      style={
                        {
                          backgroundImage: flash.shouldFlash
                            ? flash.flashOverlayGradient
                            : pLat.fleetHeatmap.backgroundGradient,
                          ...slaPulse.neonGlowCssVars,
                          ...orderFlowGlow.cssVars,
                        } as React.CSSProperties
                      }
                      className={`relative group flex-1 px-1.5 pt-2 pb-1 rounded border focus:outline-none text-[#E9D5FF] flex flex-col leading-tight min-w-0 cursor-pointer transition-colors will-change-transform ${flashAnimationClass} ${slaPulse.pulseClassName} ${
                        isSelected
                          ? 'bg-[#00F59B]/14 border-[#00F59B] shadow-[0_6px_18px_rgba(0,245,155,0.28)]'
                          : flash.shouldFlash
                            ? flash.severity === 'critical-flash'
                              ? 'bg-[#1A081C]/95 border-[#FF3B5C]'
                              : 'bg-[#1A1016]/95 border-[#F59E0B]'
                            : slaPulse.exceedsDynamicSla
                              ? slaPulse.severity === 'critical'
                                ? 'bg-[#1A081C]/95 border-[#FF3B5C]'
                                : 'bg-[#1A1016]/95 border-[#F59E0B]'
                              : isPersonaEnabled
                                ? 'bg-[#120926]/95 border-[#A855F7]/35 hover:border-[#00F59B]/75 focus:border-[#00F59B]'
                                : 'bg-[#120926]/75 border-[#FF3B5C]/45 opacity-80 hover:border-[#FF3B5C]'
                      }`}
                    >
                      {orderFlowGlow.isActive && (
                        <>
                          <span
                            data-testid={`council-3d-hud-orderflow-aura-${pId}`}
                            data-orderflow-tier={orderFlowGlow.tier}
                            data-orderflow-intensity={orderFlowGlow.intensity}
                            aria-hidden="true"
                            className={`pointer-events-none absolute -inset-[2px] rounded-[5px] council-pill-orderflow-aura ${
                              orderFlowGlow.isAnimated
                                ? 'council-pill-orderflow-aura-animated'
                                : ''
                            }`}
                          />
                          <span
                            data-testid={`council-3d-hud-orderflow-border-${pId}`}
                            data-orderflow-tier={orderFlowGlow.tier}
                            data-orderflow-intensity={orderFlowGlow.intensity}
                            aria-hidden="true"
                            className={`pointer-events-none absolute -inset-[1px] rounded-[5px] council-pill-orderflow-border ${
                              orderFlowGlow.isAnimated
                                ? 'council-pill-orderflow-border-animated'
                                : ''
                            } ${
                              orderFlowGlow.particleBurst.active
                                ? 'council-pill-orderflow-border-burst'
                                : ''
                            }`}
                          />
                          {orderFlowGlow.particleBurst.active && (
                            <span
                              data-testid={`council-3d-hud-orderflow-particles-${pId}`}
                              data-orderflow-burst-ops={orderFlowGlow.ordersPerSec}
                              data-orderflow-burst-count={
                                orderFlowGlow.particleBurst.particleCount
                              }
                              data-orderflow-burst-intensity={
                                orderFlowGlow.particleBurst.burstIntensity
                              }
                              aria-hidden="true"
                              className="pointer-events-none absolute -inset-[2px] rounded-[5px] overflow-visible z-20"
                            >
                              {orderFlowGlow.particleBurst.particles.map((pt) => (
                                <span
                                  key={pt.id}
                                  data-testid={`council-3d-hud-orderflow-particle-${pId}`}
                                  data-particle-edge={pt.edge}
                                  data-particle-shape={pt.shape}
                                  data-particle-velocity={pt.velocityPxPerSec}
                                  className={`council-pill-orderflow-particle council-pill-orderflow-particle-${pt.shape} ${
                                    orderFlowGlow.particleBurst.animated
                                      ? 'council-pill-orderflow-particle-animated'
                                      : ''
                                  }`}
                                  style={
                                    {
                                      left: `${pt.originXPercent}%`,
                                      top: `${pt.originYPercent}%`,
                                      width: `${
                                        pt.shape === 'spark'
                                          ? Number((pt.sizePx * 1.45).toFixed(1))
                                          : pt.sizePx
                                      }px`,
                                      height: `${
                                        pt.shape === 'spark'
                                          ? Number((pt.sizePx * 0.65).toFixed(1))
                                          : pt.sizePx
                                      }px`,
                                      backgroundColor: pt.colorHex,
                                      boxShadow: `0 0 9px ${pt.glowRgba}, 0 0 16px ${pt.secondaryGlowRgba}, 0 0 3px #ffffff`,
                                      '--oflow-p-mid-tx': `${pt.midTxPx}px`,
                                      '--oflow-p-mid-ty': `${pt.midTyPx}px`,
                                      '--oflow-p-tx': `${pt.txPx}px`,
                                      '--oflow-p-ty': `${pt.tyPx}px`,
                                      '--oflow-p-rot': `${pt.rotationDeg}deg`,
                                      '--oflow-p-scale': String(pt.scalePeak),
                                      '--oflow-p-duration': `${pt.durationSec}s`,
                                      '--oflow-p-delay': `${pt.delaySec}s`,
                                    } as React.CSSProperties
                                  }
                                />
                              ))}
                            </span>
                          )}
                          {orderFlowGlow.webglShader.active && (
                            <CouncilOrderFlowWebGLBurstShader
                              personaId={pId}
                              shaderState={orderFlowGlow.webglShader}
                            />
                          )}
                        </>
                      )}
                      {slaPulse.pulseActive && (
                        <span
                          data-testid={`council-3d-hud-sla-pulse-ring-${pId}`}
                          data-sla-pulse-severity={slaPulse.severity}
                          data-sla-neon-glow-intensity={slaPulse.neonGlowIntensity}
                          aria-hidden="true"
                          className={`pointer-events-none absolute -inset-[2px] rounded-[5px] border ${
                            slaPulse.pulseAnimated ? 'council-pill-sla-pulse-ring' : ''
                          }`}
                          style={
                            {
                              borderColor: slaPulse.accentColorHex,
                              boxShadow: `0 0 ${slaPulse.neonGlowBlurPeakPx}px ${slaPulse.ringColorRgba}, 0 0 ${slaPulse.neonGlowOuterPeakPx}px rgba(${
                                slaPulse.severity === 'critical'
                                  ? '255, 59, 92'
                                  : '245, 158, 11'
                              }, ${Number((slaPulse.neonGlowAlphaPeak * 0.55).toFixed(3))})`,
                              ...slaPulse.neonGlowCssVars,
                            } as React.CSSProperties
                          }
                        />
                      )}
                      <AnimatePresence initial={false}>
                        {flash.shouldFlash && (() => {
                          const overlayMotion =
                            resolveCriticalLatencyFlashBannerMotionProps({
                              personaId: pId,
                              severity: flash.severity,
                              exceededByMs: flash.exceededByMs,
                              index: pIdx,
                              variant: 'card-overlay',
                            });
                          return (
                            <motion.div
                              key={overlayMotion.motionKey}
                              initial={overlayMotion.initial}
                              animate={overlayMotion.animate}
                              exit={overlayMotion.exit}
                              transition={overlayMotion.transition}
                              data-testid={`council-3d-hud-latency-flash-overlay-${pId}`}
                              data-flash-severity={flash.severity}
                              data-motion-entrance="framer-spring"
                              aria-hidden="true"
                              className="pointer-events-none absolute inset-0 rounded krypt-latency-flash-overlay"
                              style={{
                                backgroundImage: flash.flashOverlayGradient,
                              }}
                            />
                          );
                        })()}
                      </AnimatePresence>
                      <div
                        data-testid={`council-3d-hud-heatmap-bg-${pId}`}
                        data-heatmap-zone={pLat.fleetHeatmap.heatZone}
                        data-heatmap-intensity={pLat.fleetHeatmap.intensity}
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-0 bottom-0 h-0.5 rounded-b overflow-hidden opacity-85"
                      >
                        <div
                          className="h-full transition-all duration-300"
                          style={{
                            width: `${pLat.fleetHeatmap.intensityPct}%`,
                            backgroundColor: flash.shouldFlash
                              ? flash.flashColorHex
                              : pLat.fleetHeatmap.heatColorHex,
                          }}
                        />
                      </div>
                      <motion.button
                        type="button"
                        whileHover={{ scale: 1.06, y: -1 }}
                        whileTap={{ scale: 0.96 }}
                        transition={{ type: 'spring', stiffness: 520, damping: 28 }}
                        data-testid={`council-3d-hud-vs-fleet-overlay-btn-${pId}`}
                        data-persona-id={pId}
                        data-vs-fleet-active={String(isComparingVsFleet)}
                        aria-pressed={isComparingVsFleet}
                        aria-label={
                          isComparingVsFleet
                            ? `Close ${pId} vs Fleet Average comparison in Dual-Axis D3 chart`
                            : `Compare ${pId} vs Fleet Average in Dual-Axis D3 chart`
                        }
                        onClick={(e) => {
                          e.stopPropagation();
                          handleTriggerPersonaVsFleetCompare(pId);
                        }}
                        title={
                          isComparingVsFleet
                            ? `Active: ${pId} vs Fleet Average (${hudLatency.fleetAvgMs}ms) in Dual-Axis D3 Chart · Click to close`
                            : `Direct Compare: open ${pId} vs current Fleet Average (${hudLatency.fleetAvgMs}ms) in Dual-Axis D3 Chart`
                        }
                        className={`absolute -top-3 right-1 z-30 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-[4px] border text-[10px] leading-tight font-bold tracking-tight leading-none whitespace-nowrap cursor-pointer backdrop-blur-md transition-colors ${
                          isComparingVsFleet
                            ? 'bg-[#00F59B] border-[#00F59B] text-[#070410] opacity-100 shadow-[0_0_12px_rgba(0,245,155,0.65)]'
                            : 'bg-[#0B061A]/95 border-[#C084FC]/70 text-[#E9D5FF] opacity-85 group-hover:opacity-100 group-focus-within:opacity-100 hover:bg-[#0D1E1B]/95 hover:border-[#00F59B] hover:text-[#00F59B] shadow-[0_3px_10px_rgba(0,0,0,0.75)]'
                        }`}
                      >
                        <GitCompare
                          className="w-2.5 h-2.5 shrink-0"
                          aria-hidden="true"
                        />
                        <span>{isComparingVsFleet ? 'vs Fleet ✓' : 'vs Fleet'}</span>
                      </motion.button>
                      <div className="relative z-10 flex items-center justify-between gap-1">
                        <span className="inline-flex items-center gap-1 min-w-0">
                          <motion.button
                            type="button"
                            initial={false}
                            animate={batchSelectMotion.checkboxAnimate}
                            transition={batchSelectMotion.checkboxTransition}
                            whileTap={prefersReducedMotion ? undefined : { scale: 0.84 }}
                            data-testid={`council-3d-hud-select-${pId}`}
                            aria-label={`Select ${pId} for batch actions`}
                            aria-pressed={isSelected}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleToggleSelectHudPersona(pId);
                            }}
                            title={
                              isSelected
                                ? `${pId} selected for batch action (click to deselect)`
                                : `Select ${pId} for batch Enabled/Muted or Reset`
                            }
                            className={`w-3 h-3 rounded-[3px] border flex items-center justify-center text-[10px] leading-tight font-bold leading-none shrink-0 cursor-pointer transition-colors ${
                              isSelected
                                ? 'bg-[#00F59B] border-[#00F59B] text-[#070410]'
                                : 'bg-[#080512] border-[#A855F7]/60 text-transparent hover:border-[#00F59B]'
                            }`}
                          >
                            ✓
                          </motion.button>
                          <span
                            data-testid={`council-3d-hud-status-dot-${pId}`}
                            aria-label={`${pId} status ${pLat.status}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleToggleHudPersonaEnabled(pId);
                            }}
                            title={`Status: ${pLat.status} (${pLat.statusReason}) · Click to toggle mute/halt`}
                            className={`w-2 h-2 rounded-full shrink-0 cursor-pointer ${
                              flash.shouldFlash ? 'animate-ping' : ''
                            }`}
                            style={{
                              backgroundColor: pLat.statusColor,
                              boxShadow: pLat.statusGlow,
                            }}
                          />
                          <span className="text-[10px] leading-tight font-bold text-white truncate">
                            {shortPersona}
                          </span>
                        </span>
                        <span className="inline-flex items-center gap-0.5 shrink-0">
                          {!isPersonaEnabled && (
                            <span
                              data-testid={`council-3d-hud-muted-badge-${pId}`}
                              className="px-1 rounded bg-[#FF3B5C]/20 border border-[#FF3B5C]/60 text-[#FF3B5C] text-[10px] leading-tight font-bold uppercase tracking-tighter"
                            >
                              MUTED
                            </span>
                          )}
                          {!hudCompactModel.isCompactMode && (
                            <>
                              <span
                                data-testid={`council-3d-hud-rank-badge-${pId}`}
                                className="text-[10px] leading-tight font-bold text-[#C084FC] tabular-nums"
                                title={`Model Performance Rank #${sortedItem.performanceRank} (${sortedItem.performanceScore} pts)`}
                              >
                                #{sortedItem.performanceRank}
                              </span>
                              <span
                                data-testid={`council-3d-hud-status-label-${pId}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleToggleHudPersonaEnabled(pId);
                                }}
                                title={`Click to toggle ${pId} enabled / Error (muted)`}
                                className="text-[10px] leading-tight font-semibold tracking-tight shrink-0 cursor-pointer hover:underline"
                                style={{ color: pLat.statusColor }}
                              >
                                {pLat.status}
                              </span>
                            </>
                          )}
                          {hudCompactModel.isCompactMode && (
                            <motion.span
                              key={latencyValuePulse.motionKey}
                              animate={latencyValuePulse.animate}
                              transition={latencyValuePulse.transition}
                              data-testid={`council-3d-hud-model-latency-${pId}`}
                              data-compact-latency-ms={pLat.currentLatencyMs}
                              data-latency-pulse-active={String(
                                latencyValuePulse.pulseActive
                              )}
                              data-latency-pulse-severity={
                                latencyValuePulse.severity
                              }
                              data-latency-pulse-scale-peak={
                                latencyValuePulse.scalePeak
                              }
                              data-latency-pulse-duration-sec={
                                latencyValuePulse.durationSec
                              }
                              data-exceeded-ms={latencyValuePulse.exceededByMs}
                              data-latency-highlighted={String(
                                pred15m.highlightLatencyValue
                              )}
                              data-predicted-15m-ms={
                                pred15m.predictedLatency15mMs
                              }
                              data-predicted-15m-exceeds={String(
                                pred15m.willExceedThreshold
                              )}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleTogglePersonaLatencySpike(pId);
                              }}
                              title={`${pId} (${pLat.modelBadge}) · Status: ${pLat.status} · Latency: ${pLat.currentLatencyMs}ms (p95 ${pLat.p95Ms}ms) · Click to toggle spike`}
                              className={`inline-block origin-center px-1 py-0.2 rounded text-[10px] leading-tight font-bold tabular-nums whitespace-nowrap hover:underline ${
                                flash.shouldFlash
                                  ? flash.severity === 'critical-flash'
                                    ? 'bg-[#FF3B5C]/25 text-[#FF3B5C] border border-[#FF3B5C]/60'
                                    : 'bg-[#F59E0B]/25 text-[#FDE68A] border border-[#F59E0B]/60'
                                  : 'bg-[#080512]/80 text-[#00F59B]'
                              }`}
                            >
                              {pLat.currentLatencyMs}ms
                            </motion.span>
                          )}
                          <button
                            type="button"
                            data-testid={`council-3d-hud-pin-compare-btn-${pId}`}
                            data-pinned={String(
                              Boolean(pinnedCompareModel.slotByPersona[pId])
                            )}
                            data-pin-slot={
                              pinnedCompareModel.slotByPersona[pId] || ''
                            }
                            aria-pressed={Boolean(
                              pinnedCompareModel.slotByPersona[pId]
                            )}
                            aria-label={
                              pinnedCompareModel.slotByPersona[pId]
                                ? `Unpin ${pId} (${pinnedCompareModel.slotByPersona[pId]}) from live jitter and volatility comparison`
                                : `Pin ${pId} for live latency jitter and volatility shift comparison without opening full Compare View`
                            }
                            onClick={(e) => {
                              e.stopPropagation();
                              const res = toggleCouncilPinnedComparePersona(
                                hudPinnedComparePersonas,
                                pId
                              );
                              setHudPinnedComparePersonas(res.nextPinnedIds);
                              setLastHudBatchFeedback(res.statusMessage);
                            }}
                            title={
                              pinnedCompareModel.slotByPersona[pId]
                                ? `${pId} pinned as ${pinnedCompareModel.slotByPersona[pId]} for live latency jitter & volatility shift comparison (click to unpin)`
                                : `Quick-pin ${pId} to compare live latency jitter (p99−p50) & rolling volatility shifts (σ) without opening full Compare View`
                            }
                            className={`px-1 py-0.2 rounded border text-[10px] leading-tight font-bold tracking-tighter leading-none shrink-0 cursor-pointer transition-colors ${
                              pinnedCompareModel.slotByPersona[pId] === 'PIN A'
                                ? 'bg-[#22D3EE]/25 border-[#22D3EE] text-[#22D3EE] shadow-[0_0_8px_rgba(34,211,238,0.35)]'
                                : pinnedCompareModel.slotByPersona[pId] ===
                                    'PIN B'
                                  ? 'bg-[#F59E0B]/25 border-[#F59E0B] text-[#FDE68A] shadow-[0_0_8px_rgba(245,158,11,0.35)]'
                                  : 'bg-[#080512]/90 border-[#8B5CF6]/40 text-[#C4B5FD] hover:border-[#22D3EE] hover:text-white'
                            }`}
                          >
                            {pinnedCompareModel.slotByPersona[pId]
                              ? pinnedCompareModel.slotByPersona[pId]
                              : '📌Pin'}
                          </button>
                          <button
                            type="button"
                            data-testid={`council-3d-hud-quick-note-btn-${pId}`}
                            data-has-note={String(Boolean(stickyNote))}
                            aria-pressed={quickNoteDraft?.personaId === pId}
                            aria-label={
                              stickyNote
                                ? `Quick-edit note for ${pId} without opening Sticky Note Editor`
                                : `Attach quick note to ${pId} without opening Sticky Note Editor`
                            }
                            onClick={(e) => {
                              e.stopPropagation();
                              handleToggleQuickNotePersona(pId);
                            }}
                            title={
                              stickyNote
                                ? `Quick-edit note on ${pId}: "${stickyNote.noteText}" (inline HUD editor)`
                                : `Quick-note: attach a brief note to ${pId} directly from the HUD`
                            }
                            style={
                              stickyMeta && quickNoteDraft?.personaId !== pId
                                ? {
                                    borderColor: stickyMeta.colorHex,
                                    backgroundColor: stickyMeta.bgHex,
                                    color: stickyMeta.textHex,
                                  }
                                : undefined
                            }
                            className={`px-0.5 py-0.2 rounded border text-[10px] leading-tight font-bold tracking-tighter leading-none shrink-0 cursor-pointer transition-colors ${
                              quickNoteDraft?.personaId === pId
                                ? 'bg-[#00F59B]/25 border-[#00F59B] text-[#00F59B] shadow-[0_0_8px_rgba(0,245,155,0.35)]'
                                : stickyMeta
                                  ? 'hover:brightness-110'
                                  : 'bg-[#080512]/90 border-[#8B5CF6]/40 text-[#C4B5FD] hover:border-[#00F59B] hover:text-white'
                            }`}
                          >
                            {stickyNote ? '📝' : '✎'}
                          </button>
                          <button
                            type="button"
                            data-testid={`council-3d-hud-compact-download-csv-btn-${pId}`}
                            data-persona-id={pId}
                            data-exported-filename={
                              exportedPersonaCsvByPersona[pId]?.filename || ''
                            }
                            data-exported-rows={
                              exportedPersonaCsvByPersona[pId]?.rowCount ?? 0
                            }
                            aria-label={`Download ${pId} persona-specific latency metrics CSV (timestamp, latency, status)`}
                            onClick={(e) => {
                              e.stopPropagation();
                              const dlRes =
                                triggerIndividualPersonaLatencyCsvDownload({
                                  personaId: pId,
                                  config,
                                  tickStep: hudTick,
                                  simulateDegradedSpikes:
                                    hudSimulateDegradedSpikes,
                                  personaSpikeBoostsMs: hudPersonaSpikeBoosts,
                                });
                              setExportedPersonaCsvByPersona((prev) => ({
                                ...prev,
                                [pId]: {
                                  filename: dlRes.filename,
                                  rowCount: dlRes.rowCount,
                                  currentStatus: dlRes.currentStatus,
                                  avg1hMs: dlRes.avg1hMs,
                                },
                              }));
                              setLastHudBatchFeedback(dlRes.statusMessage);
                            }}
                            title={`Download ${pId} persona-specific latency metrics as CSV (timestamp_iso, latency_ms, status, p95, threshold)`}
                            className={`px-0.5 py-0.2 rounded border text-[10px] leading-tight font-bold tracking-tighter leading-none shrink-0 cursor-pointer transition-colors ${
                              exportedPersonaCsvByPersona[pId]
                                ? 'bg-[#00F59B]/25 border-[#00F59B] text-[#00F59B]'
                                : 'bg-[#080512]/90 border-[#00F59B]/45 text-[#00F59B] hover:border-[#00F59B] hover:text-white'
                            }`}
                          >
                            {exportedPersonaCsvByPersona[pId] ? '✓CSV' : '⬇CSV'}
                          </button>
                        </span>
                      </div>

                      {slaPulse.exceedsDynamicSla && (
                        <div
                          data-testid={`council-3d-hud-sla-breach-badge-${pId}`}
                          data-sla-pulse-severity={slaPulse.severity}
                          data-sla-neon-glow-intensity={slaPulse.neonGlowIntensity}
                          data-sla-neon-glow-tier={slaPulse.neonGlowTier}
                          data-sla-badge-hover-bounce={String(slaBadgeHoverBounce.isActive)}
                          data-sla-badge-hover-profile={slaBadgeHoverBounce.springProfile}
                          data-sla-badge-hover-scale={slaBadgeHoverBounce.hoverScale}
                          data-sla-badge-hover-damping-ratio={slaBadgeHoverBounce.dampingRatio}
                          data-sla-radar-active={String(slaBadgeRadarPulse.active)}
                          data-sla-radar-rings={slaBadgeRadarPulse.ringCount}
                          data-sla-radar-duration-sec={slaBadgeRadarPulse.cycleDurationSec}
                          data-sla-critical-shake={String(slaBadgeCriticalShake.animated)}
                          data-sla-critical-shake-tier={slaBadgeCriticalShake.tier}
                          data-sla-critical-shake-amplitude-px={slaBadgeCriticalShake.amplitudePx}
                          data-sla-critical-shake-duration-sec={slaBadgeCriticalShake.cycleDurationSec}
                          data-sla-audio-muted={String(slaAudioMuteState.isMuted)}
                          data-sla-audio-scope={slaAudioMuteState.muteScope}
                          data-sla-neon-notify-tier={slaBadgeNeonNotification.tier}
                          data-sla-neon-notify-animated={String(slaBadgeNeonNotification.animated)}
                          data-sla-neon-notify-intensity={slaBadgeNeonNotification.intensity}
                          data-sla-neon-notify-duration-sec={slaBadgeNeonNotification.cycleDurationSec}
                          data-sla-neon-notify-sweep={String(slaBadgeNeonNotification.showNeonSweep)}
                          data-sla-breach-count-1h={slaBreach1hCounter.totalBreachCount1h}
                          data-sla-breach-1h-tier={slaBreach1hCounter.tier}
                          title={`${slaPulse.tooltipSummary} · ${slaBreach1hCounter.tooltipSummary}`}
                          style={
                            {
                              ...slaBadgeHoverBounce.cssVars,
                              ...slaBadgeRadarPulse.cssVars,
                              ...slaBadgeCriticalShake.cssVars,
                              ...slaBadgeNeonNotification.cssVars,
                            } as React.CSSProperties
                          }
                          className={`relative z-10 hover:z-20 mt-1 px-1 py-0.5 rounded border text-[8.5px] leading-none tracking-tight font-bold font-mono tabular-nums flex flex-col gap-0.5 min-w-0 overflow-visible origin-center will-change-transform ${
                            slaBadgeHoverBounce.isActive
                              ? 'council-sla-breach-badge-bounce'
                              : ''
                          } ${slaBadgeCriticalShake.shakeClassName} ${
                            slaBadgeNeonNotification.neonClassName
                          } ${
                            slaPulse.severity === 'critical'
                              ? 'bg-[#FF3B5C]/22 border-[#FF3B5C]/80 text-[#FF5C7C]'
                              : 'bg-[#F59E0B]/20 border-[#F59E0B]/80 text-[#FBBF24]'
                          }`}
                        >
                          {slaBadgeNeonNotification.showNeonSweep && (
                            <span
                              aria-hidden="true"
                              className="pointer-events-none absolute inset-0 rounded-[3px] overflow-hidden"
                            >
                              <span
                                data-testid={`council-3d-hud-sla-neon-sweep-${pId}`}
                                className="council-sla-badge-neon-sweep"
                              />
                            </span>
                          )}
                          {slaBadgeRadarPulse.active &&
                            slaBadgeRadarPulse.ringDelaysSec.map((delaySec, ringIdx) => (
                              <span
                                key={`outer-radar-${ringIdx}`}
                                data-testid={`council-3d-hud-sla-radar-wave-${pId}`}
                                data-radar-ring-index={ringIdx}
                                aria-hidden="true"
                                className={`council-sla-radar-outer-wave ${
                                  slaBadgeRadarPulse.animated
                                    ? 'council-sla-radar-outer-wave-animated'
                                    : ''
                                }`}
                                style={{
                                  animationDelay: `${delaySec}s`,
                                }}
                              />
                            ))}
                          <div className="relative z-10 flex items-center justify-between gap-1 min-w-0 w-full">
                            <span className="relative z-10 inline-flex items-center gap-1 min-w-0 flex-1 overflow-visible">
                              <span
                                aria-hidden="true"
                                className="relative inline-flex items-center justify-center w-1.5 h-1.5 shrink-0 overflow-visible"
                              >
                                {slaBadgeRadarPulse.active &&
                                  slaBadgeRadarPulse.ringDelaysSec.map((delaySec, ringIdx) => (
                                    <span
                                      key={`beacon-radar-${ringIdx}`}
                                      data-testid={`council-3d-hud-sla-radar-ring-${pId}`}
                                      data-radar-ring-index={ringIdx}
                                      className={`council-sla-radar-beacon-ring ${
                                        slaBadgeRadarPulse.animated
                                          ? 'council-sla-radar-beacon-ring-animated'
                                          : ''
                                      }`}
                                      style={{
                                        animationDelay: `${delaySec}s`,
                                      }}
                                    />
                                  ))}
                                <span
                                  className={`relative z-10 w-1.5 h-1.5 rounded-full ${
                                    slaPulse.pulseAnimated ? 'animate-pulse' : ''
                                  } ${
                                    slaPulse.severity === 'critical'
                                      ? 'bg-[#FF3B5C]'
                                      : 'bg-[#F59E0B]'
                                  }`}
                                />
                              </span>
                              <span className="truncate whitespace-nowrap">
                                SLA&gt;{slaPulse.dynamicSlaThresholdMs}ms
                              </span>
                            </span>
                            <span className="relative z-10 whitespace-nowrap shrink-0">
                              +{slaPulse.exceededByMs}ms
                            </span>
                          </div>
                          <div className="relative z-10 flex flex-col gap-[4px] min-w-0 w-full py-[3.5px] border-t border-current/25 text-[7.5px] leading-none">
                            <div className="relative flex items-center gap-[5px] min-w-0 w-full py-[1px]">
                              <motion.button
                                type="button"
                                data-testid={`council-3d-hud-sla-audio-mute-btn-${pId}`}
                                data-sla-audio-muted={String(
                                  slaMasterVolumeState.isEffectivelyMuted
                                )}
                                data-sla-audio-scope={slaAudioMuteState.muteScope}
                                data-spring-active={String(slaAudioMuteSpring.isActive)}
                                data-spring-profile={slaAudioMuteSpring.springProfile}
                                data-spring-hover-scale={slaAudioMuteSpring.hoverScale}
                                data-spring-toggle-scale={slaAudioMuteSpring.togglePopScale}
                                data-spring-toggle-seq={slaAudioMuteToggleSeq}
                                data-spring-toggling={String(isSlaAudioMutePopping)}
                                aria-pressed={slaMasterVolumeState.isEffectivelyMuted}
                                aria-label={slaAudioMuteState.ariaLabel}
                                title={`${slaAudioMuteState.title} · Gain ${slaMasterVolumeState.effectiveVolumePct}% (${slaMasterVolumeState.gainDbLabel}) · scroll wheel to nudge gain`}
                                animate={
                                  slaAudioMuteSpring.isActive
                                    ? {
                                        scale: isSlaAudioMutePopping
                                          ? slaAudioMuteSpring.togglePopScale
                                          : 1,
                                        y: 0,
                                      }
                                    : undefined
                                }
                                whileHover={
                                  slaAudioMuteSpring.whileHover
                                    ? {
                                        ...slaAudioMuteSpring.whileHover,
                                        scale: isSlaAudioMutePopping
                                          ? slaAudioMuteSpring.togglePopScale
                                          : slaAudioMuteSpring.hoverScale,
                                      }
                                    : undefined
                                }
                                whileTap={slaAudioMuteSpring.whileTap}
                                transition={slaAudioMuteSpring.transition}
                                onMouseEnter={() => setHoveredSlaMutePersonaId(pId)}
                                onMouseLeave={() =>
                                  setHoveredSlaMutePersonaId((prev) =>
                                    prev === pId ? null : prev
                                  )
                                }
                                onFocus={() => setFocusedSlaMutePersonaId(pId)}
                                onBlur={() =>
                                  setFocusedSlaMutePersonaId((prev) =>
                                    prev === pId ? null : prev
                                  )
                                }
                                onWheel={(e) => {
                                  e.stopPropagation();
                                  const delta = e.deltaY < 0 ? 5 : -5;
                                  handleChangeTelemetryMasterVolume(
                                    pId,
                                    slaMasterVolumeState.effectiveVolumePct + delta
                                  );
                                }}
                                onMouseDown={(e) => e.stopPropagation()}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' || e.key === ' ') {
                                    e.stopPropagation();
                                  }
                                }}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleTogglePersonaSlaBreachAudioMute(pId);
                                }}
                                className={`council-sla-breach-audio-mute-btn relative ml-[3px] mr-[1px] overflow-visible origin-center will-change-transform inline-flex items-center justify-center w-[15px] h-[15px] rounded-full border transition-colors cursor-pointer shrink-0 focus:outline-none focus-visible:ring-1 focus-visible:ring-white/90 ${
                                  slaMasterVolumeState.isEffectivelyMuted
                                    ? 'bg-[#080512]/90 border-slate-500/70 text-slate-400 hover:border-slate-300 hover:text-white'
                                    : slaPulse.severity === 'critical'
                                      ? 'bg-[#17040F]/85 border-[#FF3B5C]/65 text-[#FFD1DA] hover:bg-[#FF3B5C]/40 hover:border-[#FF3B5C] hover:text-white'
                                      : 'bg-[#190F03]/85 border-[#F59E0B]/65 text-[#FEF3C7] hover:bg-[#F59E0B]/40 hover:border-[#F59E0B] hover:text-white'
                                }`}
                              >
                                <CouncilMuteStatusRing
                                  personaId={pId}
                                  volumeState={slaMasterVolumeState}
                                  isHovered={hoveredSlaMutePersonaId === pId}
                                  isFocused={focusedSlaMutePersonaId === pId}
                                  isToggling={isSlaAudioMutePopping}
                                  prefersReducedMotion={Boolean(prefersReducedMotion)}
                                />
                                <CouncilMuteAudioLevelMeterRing
                                  personaId={pId}
                                  volumeState={slaMasterVolumeState}
                                  severity={slaPulse.severity}
                                  isHovered={hoveredSlaMutePersonaId === pId}
                                  isFocused={focusedSlaMutePersonaId === pId}
                                  isToggling={isSlaAudioMutePopping}
                                  prefersReducedMotion={Boolean(prefersReducedMotion)}
                                />
                                {slaAudioMuteSpring.showToggleRing &&
                                  slaAudioMuteToggleSeq > 0 && (
                                    <motion.span
                                      key={`sla-mute-ring-${slaAudioMuteToggleSeq}`}
                                      aria-hidden="true"
                                      initial={{ scale: 0.82, opacity: 0.85 }}
                                      animate={{ scale: 1.72, opacity: 0 }}
                                      transition={{
                                        type: 'spring',
                                        stiffness: 290,
                                        damping: 22,
                                        mass: 0.65,
                                      }}
                                      className={`pointer-events-none absolute -inset-[2px] rounded-full border ${
                                        slaMasterVolumeState.isEffectivelyMuted
                                          ? 'border-slate-300/80'
                                          : slaPulse.severity === 'critical'
                                            ? 'border-[#FF3B5C]'
                                            : 'border-[#F59E0B]'
                                      }`}
                                    />
                                  )}
                                <CouncilAnimatedVolumeIcon
                                  isMuted={slaMasterVolumeState.isEffectivelyMuted}
                                  prefersReducedMotion={Boolean(prefersReducedMotion)}
                                  testId={`council-3d-hud-sla-mute-icon-${pId}`}
                                />
                              </motion.button>
                              <CouncilAudioSpectrumEqualizer
                                personaId={pId}
                                volumeState={slaMasterVolumeState}
                                severity={slaPulse.severity}
                                overshootIntensity={slaPulse.neonGlowIntensity}
                                hasActiveSpeech={Boolean(debateState.speeches[pId])}
                                hasActiveVote={debateState.votes[pId] != null}
                                jitterDeltaMs={pLat.jitterDeltaMs}
                                ordersPerSec={orderFlowGlow.ordersPerSec}
                                prefersReducedMotion={Boolean(prefersReducedMotion)}
                              />
                            </div>
                            <div className="relative flex items-center min-w-0 w-full">
                              <CouncilTelemetrySoftClipLimiterToggle
                                personaId={pId}
                                volumeState={slaMasterVolumeState}
                                isLimiterEnabled={telemetrySoftClipLimiterEnabled}
                                thresholdPct={telemetrySoftKneeThresholdPct}
                                severity={slaPulse.severity}
                                overshootIntensity={slaPulse.neonGlowIntensity}
                                hasActiveSpeech={Boolean(debateState.speeches[pId])}
                                jitterDeltaMs={pLat.jitterDeltaMs}
                                ordersPerSec={orderFlowGlow.ordersPerSec}
                                prefersReducedMotion={Boolean(prefersReducedMotion)}
                                onToggleLimiter={() =>
                                  handleToggleTelemetrySoftClipLimiter(pId)
                                }
                                volumeSliderSlot={
                                  <CouncilTelemetryMasterVolumeSlider
                                    personaId={pId}
                                    volumeState={slaMasterVolumeState}
                                    severity={slaPulse.severity}
                                    prefersReducedMotion={Boolean(prefersReducedMotion)}
                                    isSoftClipLimiterEnabled={
                                      telemetrySoftClipLimiterEnabled
                                    }
                                    softKneeThresholdPct={
                                      telemetrySoftKneeThresholdPct
                                    }
                                    onChangeVolumePct={(nextPct) =>
                                      handleChangeTelemetryMasterVolume(pId, nextPct)
                                    }
                                  />
                                }
                              />
                            </div>
                            <CouncilTelemetrySoftKneeThresholdSlider
                              personaId={pId}
                              volumeState={slaMasterVolumeState}
                              isLimiterEnabled={telemetrySoftClipLimiterEnabled}
                              thresholdPct={telemetrySoftKneeThresholdPct}
                              prefersReducedMotion={Boolean(prefersReducedMotion)}
                              onChangeThresholdPct={(nextPct) =>
                                handleChangeTelemetrySoftKneeThreshold(pId, nextPct)
                              }
                            />
                            <CouncilTelemetryVolumePresets
                              personaId={pId}
                              volumeState={slaMasterVolumeState}
                              severity={slaPulse.severity}
                              prefersReducedMotion={Boolean(prefersReducedMotion)}
                              onSelectPresetPct={(nextPct) =>
                                handleChangeTelemetryMasterVolume(pId, nextPct)
                              }
                            />
                          </div>
                          <div className="relative z-10 flex items-center justify-between gap-1 min-w-0 w-full pt-0.5 border-t border-current/20 text-[7.5px] leading-none">
                            <span className="uppercase tracking-wider font-semibold text-white/85 [text-shadow:none] text-[7px] truncate">
                              1H BREACHES
                            </span>
                            <span
                              data-testid={`council-3d-hud-sla-breach-1h-counter-${pId}`}
                              data-breach-count-1h={slaBreach1hCounter.totalBreachCount1h}
                              data-breach-1h-tier={slaBreach1hCounter.tier}
                              data-breach-1h-rate-pct={slaBreach1hCounter.breachRatePct1h}
                              data-counter-animated={String(
                                slaBreach1hCounter.animateCountTransition
                              )}
                              aria-label={slaBreach1hCounter.ariaLabel}
                              title={slaBreach1hCounter.tooltipSummary}
                              className={`council-sla-1h-counter-badge inline-flex items-center gap-[1.5px] px-1 py-[1.5px] rounded-[3px] border tabular-nums font-bold shrink-0 overflow-hidden leading-none [text-shadow:none] ${
                                slaBreach1hCounter.tier === 'chronic'
                                  ? 'bg-[#2A0614]/85 border-[#FF5C8D]/95 text-[#FFF0F5]'
                                  : slaBreach1hCounter.tier === 'recurring'
                                    ? 'bg-[#2B1703]/85 border-[#FBBF24]/95 text-[#FFFBEB]'
                                    : 'bg-[#080512]/85 border-current/60 text-white'
                              }`}
                            >
                              <span className="relative inline-flex items-center justify-center overflow-hidden h-[10px] text-[8.5px] leading-none">
                                <AnimatePresence mode="popLayout" initial={false}>
                                  <motion.span
                                    key={slaBreach1hCounter.totalBreachCount1h}
                                    data-testid={`council-3d-hud-sla-breach-1h-counter-value-${pId}`}
                                    initial={
                                      slaBreach1hCounter.animateCountTransition
                                        ? { y: -10, opacity: 0, scale: 0.75 }
                                        : false
                                    }
                                    animate={{ y: 0, opacity: 1, scale: 1 }}
                                    exit={
                                      slaBreach1hCounter.animateCountTransition
                                        ? { y: 10, opacity: 0, scale: 0.75 }
                                        : undefined
                                    }
                                    transition={
                                      slaBreach1hCounter.springTransition ?? {
                                        duration: 0,
                                      }
                                    }
                                    className="inline-block leading-none"
                                  >
                                    {slaBreach1hCounter.formattedCount}
                                  </motion.span>
                                </AnimatePresence>
                              </span>
                              <span className="text-[6.5px] opacity-85 font-semibold leading-none translate-y-[0.5px]">
                                /1h
                              </span>
                            </span>
                          </div>
                        </div>
                      )}

                      {orderFlowGlow.isHighFrequency && (
                        <div
                          data-testid={`council-3d-hud-orderflow-badge-${pId}`}
                          data-orderflow-tier={orderFlowGlow.tier}
                          data-orderflow-rate-ops={orderFlowGlow.ordersPerSec}
                          title={orderFlowGlow.tooltipSummary}
                          className={`relative z-10 mt-1 px-1 py-0.5 rounded border text-[9px] leading-none font-bold font-mono tabular-nums flex items-center justify-between gap-1 min-w-0 ${
                            orderFlowGlow.webglShader.active
                              ? 'bg-gradient-to-r from-[#00F59B]/20 via-[#00E5FF]/18 to-[#FF2E97]/20 border-[#00E5FF]/85 text-[#E0F2FE] shadow-[0_0_10px_rgba(0,229,255,0.38),-1.5px_0_4px_rgba(255,46,151,0.55),1.5px_0_4px_rgba(0,229,255,0.55)]'
                              : orderFlowGlow.tier === 'surge'
                                ? 'bg-[#00F59B]/16 border-[#00F59B]/65 text-[#00F59B]'
                                : 'bg-[#22D3EE]/14 border-[#22D3EE]/55 text-[#22D3EE]'
                          }`}
                        >
                          <span className="truncate inline-flex items-center gap-1 min-w-0">
                            <span className="truncate">
                              {orderFlowGlow.tier === 'surge' ? 'HFT SURGE' : 'HFT FLOW'}
                            </span>
                            {orderFlowGlow.webglShader.active && (
                              <span
                                data-testid={`council-3d-hud-orderflow-webgl-tag-${pId}`}
                                className="px-0.5 rounded-[2px] bg-[#FF2E97]/25 border border-[#00E5FF]/70 text-[7px] leading-tight text-[#67E8F9] shrink-0"
                              >
                                {orderFlowGlow.webglShader.badgeTag}
                              </span>
                            )}
                          </span>
                          <span className="shrink-0 whitespace-nowrap">
                            {orderFlowGlow.badgeText}
                          </span>
                        </div>
                      )}

                      <button
                        type="button"
                        data-testid={`council-3d-hud-orderflow-audio-toggle-${pId}`}
                        data-synth-voice={orderFlowSynthProfile.voiceId}
                        data-synth-label={orderFlowSynthProfile.label}
                        data-burst-active={String(
                          orderFlowGlow.particleBurst.active
                        )}
                        data-trigger-count={orderFlowBurstAudioTriggers}
                        data-audio-firing={String(isOrderFlowBurstAudioFiring)}
                        aria-pressed={isOrderFlowBurstAudioEnabled}
                        aria-label={
                          isOrderFlowBurstAudioEnabled
                            ? `Disable ${orderFlowSynthProfile.label} audio synthesis for ${pId} high-frequency order flow particle bursts`
                            : `Enable ${orderFlowSynthProfile.label} audio synthesis for ${pId} high-frequency order flow particle bursts`
                        }
                        title={
                          isOrderFlowBurstAudioEnabled
                            ? `${orderFlowSynthProfile.label} Synth ON (${orderFlowSynthProfile.baseFreqHz}Hz ${orderFlowSynthProfile.waveform}) · ${
                                orderFlowGlow.particleBurst.active
                                  ? `Live >50 ops burst (${orderFlowGlow.ordersPerSec}/s)`
                                  : `Armed for >50 ops bursts (${orderFlowGlow.ordersPerSec}/s)`
                              } · ${orderFlowBurstAudioTriggers} triggered · Click to mute`
                            : `Enable ${orderFlowSynthProfile.label} Web Audio synth (${orderFlowSynthProfile.baseFreqHz}Hz ${orderFlowSynthProfile.waveform}) for ${pId} >50 ops particle bursts`
                        }
                        onClick={(e) => {
                          e.stopPropagation();
                          handleTogglePersonaOrderFlowBurstAudio({
                            personaId: pId,
                            ordersPerSec: orderFlowGlow.ordersPerSec,
                            burstActive: orderFlowGlow.particleBurst.active,
                            burstIntensity:
                              orderFlowGlow.particleBurst.burstIntensity,
                            particleCount:
                              orderFlowGlow.particleBurst.particleCount,
                            velocitySpreadRatio:
                              orderFlowGlow.particleBurst.velocitySpreadRatio,
                            slaSeverity: slaPulse.severity,
                          });
                        }}
                        className={`relative z-10 mt-1 w-full px-1 py-0.5 rounded border text-[9px] leading-none font-bold font-mono tabular-nums flex items-center justify-between gap-1 min-w-0 cursor-pointer transition-all ${
                          isOrderFlowBurstAudioEnabled
                            ? orderFlowGlow.particleBurst.active
                              ? 'bg-[#00E5FF]/16 border-[#00E5FF]/75 text-[#67E8F9] shadow-[0_0_10px_rgba(0,229,255,0.32)] hover:brightness-115'
                              : 'bg-[#A855F7]/18 border-[#C084FC]/65 text-[#E9D5FF] hover:border-[#00E5FF]/70'
                            : 'bg-[#0B061A]/85 border-[#A855F7]/30 text-[#C4B5FD]/80 hover:border-[#00E5FF]/65 hover:text-[#67E8F9]'
                        } ${
                          isOrderFlowBurstAudioFiring
                            ? 'council-oflow-audio-toggle-firing'
                            : ''
                        }`}
                      >
                        <span className="inline-flex items-center gap-1 min-w-0 truncate">
                          <CouncilAnimatedVolumeIcon
                            isMuted={!isOrderFlowBurstAudioEnabled}
                            prefersReducedMotion={Boolean(prefersReducedMotion)}
                            testId={`council-3d-hud-orderflow-audio-icon-${pId}`}
                            activeIconClassName="w-2.5 h-2.5 shrink-0 text-[#00F59B]"
                            mutedIconClassName="w-2.5 h-2.5 shrink-0 opacity-75"
                          />
                          <span className="truncate">
                            {isOrderFlowBurstAudioEnabled
                              ? orderFlowGlow.particleBurst.active
                                ? `SFX · ${orderFlowSynthProfile.label}`
                                : 'SFX Armed'
                              : 'Burst SFX'}
                          </span>
                        </span>
                        <span className="inline-flex items-center gap-1 shrink-0">
                          {isOrderFlowBurstAudioEnabled &&
                            orderFlowGlow.particleBurst.active && (
                              <span
                                aria-hidden="true"
                                className={`council-oflow-audio-eq ${
                                  !prefersReducedMotion
                                    ? 'council-oflow-audio-eq-animated'
                                    : ''
                                }`}
                              >
                                <span className="council-oflow-audio-eq-bar" />
                                <span className="council-oflow-audio-eq-bar" />
                                <span className="council-oflow-audio-eq-bar" />
                              </span>
                            )}
                          {isOrderFlowBurstAudioEnabled ? (
                            <span className="text-[8px] font-bold text-[#00F59B]">
                              {orderFlowBurstAudioTriggers > 0
                                ? `×${orderFlowBurstAudioTriggers}`
                                : 'ON'}
                            </span>
                          ) : (
                            <span className="text-[8px] opacity-60">OFF</span>
                          )}
                        </span>
                      </button>

                      {/* Compact Mode Sticky/Quick-Note Preview Badge */}
                      {hudCompactModel.isCompactMode &&
                        stickyNote &&
                        stickyMeta &&
                        stickyNote.pinnedToCard &&
                        quickNoteDraft?.personaId !== pId && (
                          <div
                            data-testid={`council-3d-hud-compact-note-badge-${pId}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleToggleQuickNotePersona(pId);
                            }}
                            title={`[${stickyNote.customLabelText}] ${stickyNote.noteText} · Click to quick-edit`}
                            style={{
                              borderColor: stickyMeta.borderHex,
                              backgroundColor: stickyMeta.bgHex,
                              color: stickyMeta.textHex,
                            }}
                            className="relative z-10 mt-1 px-1 py-0.5 rounded border text-[10px] leading-tight flex items-center justify-between gap-1 truncate cursor-pointer hover:brightness-110"
                          >
                            <span className="truncate">
                              <strong style={{ color: stickyMeta.colorHex }}>
                                {stickyNote.customLabelText}:
                              </strong>{' '}
                              {stickyNote.noteText}
                            </span>
                            <span className="shrink-0 opacity-75">✎</span>
                          </div>
                        )}

                      {/* Animated Quick-Note Save Confirmation State */}
                      <AnimatePresence initial={false}>
                        {quickNoteSaveConfirmByPersona[pId] && (() => {
                          const confirmState = quickNoteSaveConfirmByPersona[pId];
                          const confirmMotion =
                            resolveCouncilPersonaQuickNoteMotionProps({
                              personaId: pId,
                              variant: 'save-confirmation',
                              labelId: confirmState.labelId,
                              saveRevision: confirmState.saveRevision,
                            });
                          return (
                            <motion.div
                              key={confirmMotion.motionKey}
                              initial={confirmMotion.initial}
                              animate={confirmMotion.animate}
                              exit={confirmMotion.exit}
                              transition={confirmMotion.transition}
                              role="status"
                              aria-live="polite"
                              data-testid={`council-3d-hud-quick-note-save-confirm-${pId}`}
                              data-motion-entrance="framer-spring"
                              data-motion-variant={confirmMotion.variant}
                              data-save-revision={confirmState.saveRevision}
                              data-confirmed-label-id={confirmState.labelId}
                              style={{
                                boxShadow: confirmMotion.confirmationGlowShadow,
                              }}
                              className="relative z-20 mt-1 px-1.5 py-0.5 rounded border border-[#00F59B] bg-[#00F59B]/20 text-[#00F59B] text-[10px] leading-tight font-bold tracking-tight flex items-center justify-between gap-1 tabular-nums"
                            >
                              <span className="truncate">
                                {confirmState.confirmationBadgeText}
                              </span>
                              <span className="shrink-0 text-[10px] leading-tight text-[#D1FAE5]">
                                PINNED
                              </span>
                            </motion.div>
                          );
                        })()}
                      </AnimatePresence>

                      {/* Inline Quick-Note Composer Popover inside Persona Card (Framer Motion entrance/exit) */}
                      <AnimatePresence initial={false}>
                        {quickNoteDraft?.personaId === pId && (() => {
                          const draftMotion =
                            resolveCouncilPersonaQuickNoteMotionProps({
                              personaId: pId,
                              variant: 'draft-form',
                              labelId: quickNoteDraft.labelId,
                            });
                          return (
                            <motion.div
                              key={draftMotion.motionKey}
                              initial={draftMotion.initial}
                              animate={draftMotion.animate}
                              exit={draftMotion.exit}
                              transition={draftMotion.transition}
                              data-testid={`council-3d-hud-quick-note-form-${pId}`}
                              data-motion-entrance="framer-spring"
                              data-motion-variant={draftMotion.variant}
                              onClick={(e) => e.stopPropagation()}
                              onKeyDown={(e) => e.stopPropagation()}
                              style={{
                                boxShadow: draftMotion.confirmationGlowShadow,
                              }}
                              className="relative z-20 mt-1 p-1.5 rounded border border-[#00F59B]/65 bg-[#080512]/98 space-y-1 text-left cursor-default"
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span className="text-[10px] leading-tight font-bold uppercase tracking-wide text-[#00F59B]">
                                  ⚡ Quick Note · {shortPersona}
                                </span>
                                <div className="inline-flex items-center gap-0.5">
                                  {COUNCIL_PERSONA_STICKY_LABEL_PALETTE.map((opt) => {
                                    const isColorActive =
                                      quickNoteDraft.labelId === opt.id;
                                    return (
                                      <button
                                        key={opt.id}
                                        type="button"
                                        data-testid={`council-3d-hud-quick-note-color-${pId}-${opt.id}`}
                                        aria-label={`Set quick note color ${opt.name} for ${pId}`}
                                        aria-pressed={isColorActive}
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setQuickNoteDraft((prev) =>
                                            prev && prev.personaId === pId
                                              ? {
                                                  ...prev,
                                                  labelId: opt.id,
                                                  customLabelText:
                                                    prev.customLabelText ===
                                                      'QUICK NOTE' ||
                                                    COUNCIL_PERSONA_STICKY_LABEL_PALETTE.some(
                                                      (p) =>
                                                        p.shortBadge ===
                                                        prev.customLabelText
                                                    )
                                                      ? opt.shortBadge
                                                      : prev.customLabelText,
                                                }
                                              : prev
                                          );
                                        }}
                                        title={`${opt.name} (${opt.shortBadge})`}
                                        style={{
                                          backgroundColor: opt.colorHex,
                                          boxShadow: isColorActive
                                            ? `0 0 6px ${opt.colorHex}`
                                            : undefined,
                                        }}
                                        className={`w-2.5 h-2.5 rounded-full cursor-pointer transition-transform ${
                                          isColorActive
                                            ? 'scale-125 ring-1 ring-white'
                                            : 'opacity-65 hover:opacity-100'
                                        }`}
                                      />
                                    );
                                  })}
                                </div>
                              </div>

                              <input
                                type="text"
                                autoFocus
                                data-testid={`council-3d-hud-quick-note-input-${pId}`}
                                aria-label={`Quick note text for ${pId}`}
                                maxLength={COUNCIL_PERSONA_QUICK_NOTE_MAX_CHARS}
                                value={quickNoteDraft.noteText}
                                placeholder={`Brief note for ${shortPersona}... (Enter to save)`}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setQuickNoteDraft((prev) =>
                                    prev && prev.personaId === pId
                                      ? { ...prev, noteText: val }
                                      : prev
                                  );
                                }}
                                onKeyDown={(e) => {
                                  e.stopPropagation();
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    handleSaveQuickNoteDraft();
                                  } else if (e.key === 'Escape') {
                                    e.preventDefault();
                                    setQuickNoteDraft(null);
                                  }
                                }}
                                className="w-full px-1.5 py-1 rounded bg-[#120926] border border-[#A855F7]/50 focus:border-[#00F59B] focus:outline-none text-[10px] leading-tight text-white placeholder-[#A78BFA]/50 font-mono-num"
                              />

                              {/* 1-Click Quick Preset Chips */}
                              <div className="flex flex-wrap items-center gap-0.5">
                                {COUNCIL_PERSONA_QUICK_NOTE_PRESETS.map((preset) => (
                                  <button
                                    key={preset.id}
                                    type="button"
                                    data-testid={`council-3d-hud-quick-note-preset-${pId}-${preset.id}`}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleSaveQuickNoteDraft({
                                        personaId: pId,
                                        noteText: preset.noteText,
                                        labelId: preset.labelId,
                                        customLabelText: preset.customLabelText,
                                      });
                                    }}
                                    title={`1-click attach: "${preset.noteText}"`}
                                    className="px-1 py-0.2 rounded bg-[#160D2E] border border-[#8B5CF6]/35 hover:border-[#00F59B] text-[10px] leading-tight text-[#C4B5FD] hover:text-white cursor-pointer transition-colors"
                                  >
                                    +{preset.shortLabel}
                                  </button>
                                ))}
                              </div>

                              <div className="flex items-center justify-between gap-1 pt-0.5">
                                <span
                                  data-testid={`council-3d-hud-quick-note-char-count-${pId}`}
                                  className="text-[10px] leading-tight text-[#A78BFA]/75 tabular-nums"
                                >
                                  {quickNoteDraft.noteText.length}/
                                  {COUNCIL_PERSONA_QUICK_NOTE_MAX_CHARS}
                                </span>
                                <div className="inline-flex items-center gap-1">
                                  {stickyNote && (
                                    <button
                                      type="button"
                                      data-testid={`council-3d-hud-quick-note-clear-${pId}`}
                                      aria-label={`Clear quick note for ${pId}`}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleClearQuickNotePersona(pId);
                                      }}
                                      className="px-1 py-0.5 rounded bg-[#FF3B5C]/20 border border-[#FF3B5C]/50 text-[#FF3B5C] hover:bg-[#FF3B5C]/30 text-[10px] leading-tight font-bold cursor-pointer"
                                    >
                                      Clear
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    data-testid={`council-3d-hud-quick-note-cancel-${pId}`}
                                    aria-label={`Cancel quick note for ${pId}`}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setQuickNoteDraft(null);
                                    }}
                                    className="px-1 py-0.5 rounded bg-[#120926] border border-[#8B5CF6]/40 text-[#C4B5FD] hover:text-white text-[10px] leading-tight font-bold cursor-pointer"
                                  >
                                    Esc
                                  </button>
                                  <button
                                    type="button"
                                    data-testid={`council-3d-hud-quick-note-save-${pId}`}
                                    aria-label={`Save quick note for ${pId}`}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleSaveQuickNoteDraft();
                                    }}
                                    className="px-1.5 py-0.5 rounded bg-[#00F59B] text-[#070410] hover:brightness-110 text-[10px] leading-tight font-bold cursor-pointer"
                                  >
                                    Save
                                  </button>
                                </div>
                              </div>
                            </motion.div>
                          );
                        })()}
                      </AnimatePresence>
                      {!hudCompactModel.isCompactMode && (
                        <>
                      <AnimatePresence initial={false} mode="popLayout">
                        {flash.shouldFlash && (() => {
                          const personaCriticalPulse =
                            flash.severity === 'critical-flash'
                              ? buildCriticalFlashLowFreqPulseEvent({
                                  personaId: pId,
                                  currentLatencyMs: pLat.currentLatencyMs,
                                  thresholdMs: flash.thresholdMs,
                                })
                              : null;
                          const flashBannerMotion =
                            resolveCriticalLatencyFlashBannerMotionProps({
                              personaId: pId,
                              severity: flash.severity,
                              exceededByMs: flash.exceededByMs,
                              index: pIdx,
                              variant: 'persona-badge',
                            });
                          return (
                            <motion.div
                              key={flashBannerMotion.motionKey}
                              initial={flashBannerMotion.initial}
                              animate={flashBannerMotion.animate}
                              exit={flashBannerMotion.exit}
                              transition={flashBannerMotion.transition}
                              role="status"
                              aria-live="polite"
                              data-testid={`council-3d-hud-latency-flash-badge-${pId}`}
                              data-flash-severity={flash.severity}
                              data-threshold-ms={flash.thresholdMs}
                              data-exceeded-ms={flash.exceededByMs}
                              data-motion-entrance="framer-spring"
                              data-motion-variant={flashBannerMotion.variant}
                              data-motion-scale-peak={
                                flashBannerMotion.attentionScalePeak
                              }
                              data-critical-pulse-hz={
                                personaCriticalPulse
                                  ? `${personaCriticalPulse.startFreqHz}->${personaCriticalPulse.endFreqHz}`
                                  : ''
                              }
                              onClick={(e) => {
                                e.stopPropagation();
                                if (flash.severity === 'critical-flash') {
                                  handleTriggerCriticalFlashPulse(pId);
                                } else {
                                  handleTogglePersonaLatencySpike(pId);
                                }
                              }}
                              title={
                                personaCriticalPulse
                                  ? `${flash.flashDetailText} · Low-frequency pulse ${personaCriticalPulse.startFreqHz}Hz→${personaCriticalPulse.endFreqHz}Hz · Click to audition pulse`
                                  : `${flash.flashDetailText} · Click to toggle simulated spike`
                              }
                              style={{
                                boxShadow: flashBannerMotion.attentionGlowShadow,
                              }}
                              className={`relative z-10 mt-0.5 px-1 py-0.5 rounded border flex items-center justify-between gap-0.5 text-[10px] leading-tight font-bold tracking-tight tabular-nums ${
                                flash.severity === 'critical-flash'
                                  ? 'bg-[#FF3B5C]/28 border-[#FF3B5C] text-[#FFE4E8]'
                                  : 'bg-[#F59E0B]/28 border-[#F59E0B] text-[#FEF3C7]'
                              }`}
                            >
                              <span className="inline-flex items-center gap-0.5 truncate">
                                <span
                                  className="w-1.5 h-1.5 rounded-full shrink-0 animate-pulse"
                                  style={{ backgroundColor: flash.flashColorHex }}
                                />
                                <span className="truncate">
                                  ⚡ &gt;{flash.thresholdMs}ms FLASH
                                </span>
                              </span>
                              <span className="inline-flex items-center gap-1 shrink-0">
                                {personaCriticalPulse && (
                                  <span
                                    data-testid={`council-3d-hud-critical-pulse-tag-${pId}`}
                                    className="px-0.5 rounded bg-[#080512]/70 border border-[#FF3B5C]/60 text-[10px] leading-tight text-[#FFE4E8]"
                                  >
                                    {criticalFlashSoundEnabled ? '🔊' : '🔇'}{' '}
                                    {personaCriticalPulse.startFreqHz}Hz
                                  </span>
                                )}
                                <span>+{flash.exceededByMs}ms</span>
                              </span>
                            </motion.div>
                          );
                        })()}
                      </AnimatePresence>
                      {(anomaly.isAnomalous || isAutoPausedByAnomaly) && (
                        <div
                          role="status"
                          aria-live="polite"
                          data-testid={`council-3d-hud-anomaly-badge-${pId}`}
                          data-anomaly-severity={anomaly.severity}
                          data-anomaly-z-score={anomaly.zScoreSigma}
                          data-anomaly-effective-z-score={anomaly.effectiveZScoreSigma}
                          data-anomaly-zscore-threshold={anomaly.zScoreThresholdSigma}
                          data-anomaly-rolling-sigma={anomaly.rollingStdDevMs}
                          data-anomaly-auto-paused={String(isAutoPausedByAnomaly)}
                          title={`${anomaly.formulaSummary}${
                            isAutoPausedByAnomaly
                              ? ' · Automatically paused by Latency Anomaly Alert'
                              : ''
                          }`}
                          className={`relative z-10 mt-0.5 px-1 py-0.5 rounded border flex items-center justify-between gap-0.5 text-[10px] leading-tight font-bold tracking-tight tabular-nums whitespace-nowrap ${
                            isAutoPausedByAnomaly || anomaly.severity === 'erratic-spike'
                              ? 'bg-[#FF3B5C]/25 border-[#FF3B5C] text-[#FFE4E8]'
                              : 'bg-[#F59E0B]/25 border-[#F59E0B] text-[#FEF3C7]'
                          }`}
                        >
                          <span className="shrink-0">
                            {isAutoPausedByAnomaly
                              ? '⏸ PAUSED'
                              : anomaly.severity === 'erratic-spike'
                                ? '⚠ σ SPIKE'
                                : '⚠ σ FLAG'}
                          </span>
                          <span className="shrink-0">
                            +{(anomaly.isCustomZScoreThreshold ? anomaly.effectiveZScoreSigma : anomaly.zScoreSigma).toFixed(1)}σ{anomaly.isCustomZScoreThreshold ? `≥${anomaly.zScoreThresholdSigma.toFixed(1)}σ` : ` · ±${Math.round(anomaly.rollingStdDevMs)}ms`}
                          </span>
                        </div>
                      )}
                      <div className="relative z-10 flex items-center justify-between gap-0.5 mt-0.5">
                        <span
                          data-testid={`council-3d-hud-model-name-${pId}`}
                          className="text-[#00F59B] font-semibold text-[10px] leading-tight truncate"
                        >
                          {pLat.modelBadge}
                        </span>
                        <span
                          className="text-[10px] leading-tight tabular-nums shrink-0"
                          style={{ color: strokeColor }}
                        >
                          {pLat.trendDeltaMs > 0 ? `+${pLat.trendDeltaMs}` : pLat.trendDeltaMs}ms
                        </span>
                      </div>
                      <div
                        data-testid={`council-3d-hud-current-latency-row-${pId}`}
                        className="relative z-10 flex items-center justify-between gap-1 mt-0.5 pt-0.5 border-t border-[#8B5CF6]/15"
                      >
                        <span
                          data-testid={`council-3d-hud-current-latency-label-${pId}`}
                          className="text-[10px] leading-tight text-[#C4B5FD] font-semibold tracking-tight whitespace-nowrap"
                        >
                          Current Latency
                        </span>
                        <span
                          data-testid={`council-3d-hud-latency-arrow-${pId}`}
                          data-trend-direction={pLat.trend5m.direction}
                          data-trend-status={pLat.trend5m.statusKind}
                          data-delta-5m-ms={pLat.trend5m.delta5mMs}
                          aria-label={`${pId} current latency ${pLat.trend5m.shortLabel} (${pLat.trend5m.formattedDelta5m})`}
                          title={`Current Latency (${pLat.currentLatencyMs}ms) vs last 5m avg (${pLat.trend5m.baseline5mAvgMs}ms): ${pLat.trend5m.shortLabel} (${pLat.trend5m.formattedDelta5m})`}
                          className="inline-flex items-center gap-0.5 px-1 py-0.2 rounded font-bold text-[10px] leading-tight tabular-nums shrink-0"
                          style={{
                            color: pLat.trend5m.colorHex,
                            backgroundColor: pLat.trend5m.badgeBg,
                          }}
                        >
                          <svg
                            viewBox="0 0 12 12"
                            className="w-2.5 h-2.5 shrink-0"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2.2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            aria-hidden="true"
                          >
                            {pLat.trend5m.direction === 'trending-down' ? (
                              <path d="M6 2v8M3 7l3 3 3-3" />
                            ) : pLat.trend5m.direction === 'trending-up' ? (
                              <path d="M6 10V2M3 5l3-3 3 3" />
                            ) : (
                              <path d="M2 6h8M7 3l3 3-3 3" />
                            )}
                          </svg>
                          <span className="sr-only">{pLat.trend5m.arrowSymbol}</span>
                          <span>
                            {pLat.trend5m.delta5mMs > 0
                              ? `+${pLat.trend5m.delta5mMs}`
                              : pLat.trend5m.delta5mMs}
                            ms (5m)
                          </span>
                        </span>
                      </div>
                      <motion.span
                        key={latencyValuePulse.motionKey}
                        animate={latencyValuePulse.animate}
                        transition={latencyValuePulse.transition}
                        data-testid={`council-3d-hud-model-latency-${pId}`}
                        data-latency-pulse-active={String(
                          latencyValuePulse.pulseActive
                        )}
                        data-latency-pulse-severity={latencyValuePulse.severity}
                        data-latency-pulse-scale-peak={
                          latencyValuePulse.scalePeak
                        }
                        data-latency-pulse-duration-sec={
                          latencyValuePulse.durationSec
                        }
                        data-exceeded-ms={latencyValuePulse.exceededByMs}
                        data-latency-highlighted={String(pred15m.highlightLatencyValue)}
                        data-predicted-15m-ms={pred15m.predictedLatency15mMs}
                        data-predicted-15m-exceeds={String(pred15m.willExceedThreshold)}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleTogglePersonaLatencySpike(pId);
                        }}
                        title={`${pred15m.tooltipSummary} · Click to inject/clear >${flash.thresholdMs}ms latency degradation spike on ${pId}`}
                        style={
                          pred15m.highlightLatencyValue
                            ? {
                                color: pred15m.highlightColorHex,
                                backgroundColor: pred15m.highlightBadgeBg,
                                borderColor: pred15m.highlightBorderHex,
                                boxShadow: pred15m.highlightGlowCss,
                              }
                            : undefined
                        }
                        className={`relative z-10 origin-left text-[10px] leading-tight tabular-nums mt-0.5 hover:underline whitespace-nowrap ${
                          pred15m.highlightLatencyValue
                            ? 'px-1 py-0.5 rounded border font-bold flex items-center justify-between gap-0.5'
                            : flash.shouldFlash
                              ? flash.severity === 'critical-flash'
                                ? 'text-[#FF3B5C] font-bold flex items-center justify-between gap-0.5'
                                : 'text-[#FDE68A] font-bold flex items-center justify-between gap-0.5'
                              : 'text-[#A78BFA]/85 flex items-center justify-between gap-0.5'
                        }`}
                      >
                        <span
                          data-testid={`council-3d-hud-latency-value-text-${pId}`}
                        >
                          {pLat.currentLatencyMs}ms · p95 {pLat.p95Ms}ms
                        </span>
                        {pred15m.highlightLatencyValue && (
                          <span
                            data-testid={`council-3d-hud-model-latency-highlight-tag-${pId}`}
                            className="text-[10px] leading-tight font-bold uppercase tracking-tighter shrink-0"
                          >
                            &gt;{pred15m.thresholdMs}ms
                          </span>
                        )}
                      </motion.span>
                      {/* In-Card Sparkline Trend Detail View with 5m / 30m / 1h Granularities & 5s Auto-Play */}
                      <div
                        data-testid={`council-3d-hud-sparkline-trend-view-${pId}`}
                        data-sparkline-window={sparklineDetail.granularity}
                        data-sparkline-autoplay={String(sparklineDetail.autoPlayEnabled)}
                        data-sparkline-autoplay-interval-ms={
                          sparklineDetail.autoPlayIntervalMs
                        }
                        data-sparkline-autoplay-cycles={sparklineAutoPlayCycleCount}
                        data-volatility-shift-alert={String(
                          sparklineDetail.volatilityShiftAlertActive
                        )}
                        data-volatility-shift-from={
                          sparklineDetail.volatilityShiftAlert?.fromGrade || ''
                        }
                        data-volatility-shift-to={
                          sparklineDetail.volatilityShiftAlert?.toGrade || ''
                        }
                        data-sample-count={sparklineDetail.sampleCount}
                        data-volatility-sigma={sparklineDetail.volatilityStdDevMs}
                        data-volatility-grade={sparklineDetail.volatilityGrade}
                        data-stability-assessment={sparklineDetail.volatilityStabilityAssessment}
                        data-spread-ms={sparklineDetail.spreadMs}
                        data-min-ms={sparklineDetail.minLatencyMs}
                        data-max-ms={sparklineDetail.maxLatencyMs}
                        data-avg-ms={sparklineDetail.avgLatencyMs}
                        data-p95-ms={sparklineDetail.p95LatencyMs}
                        data-breach-count={sparklineDetail.breachCount}
                        data-vol-band-visible={String(sparklineDetail.showVolatilityBand)}
                        data-show-trend-overlay={String(sparklineDetail.showTrendOverlay)}
                        data-predicted-trend-15m-ms={
                          sparklineDetail.predictedTrendOverlay.predictedLatency15mMs
                        }
                        data-hovered-point-index={
                          hoveredSparklinePoint ? hoveredSparklinePoint.index : ''
                        }
                        data-hovered-latency-ms={
                          hoveredSparklinePoint ? hoveredSparklinePoint.latencyMs : ''
                        }
                        data-hovered-time-label={
                          hoveredSparklinePoint ? hoveredSparklinePoint.timeLabel : ''
                        }
                        data-manual-spike-active={String(
                          personaSpikeIndicator.isActiveSpike
                        )}
                        data-manual-spike-count={personaSpikeIndicator.eventCount}
                        title={
                          hoveredSparklinePoint
                            ? hoveredSparklinePoint.tooltipLabel
                            : sparklineDetail.summaryText
                        }
                        onClick={(e) => e.stopPropagation()}
                        onMouseLeave={() =>
                          setHoveredSparklinePointByPersona((prev) =>
                            prev[pId] != null ? { ...prev, [pId]: null } : prev
                          )
                        }
                        className={`relative z-20 mt-1 p-1 rounded border flex flex-col gap-0.5 transition-colors ${
                          sparklineDetail.volatilityShiftAlertActive
                            ? 'bg-[#220714]/90 border-[#FF3B5C]/80 shadow-[0_0_8px_rgba(255,59,92,0.3)]'
                            : personaSpikeIndicator.isActiveSpike
                              ? 'bg-[#190F05]/90 border-[#F59E0B]/75 shadow-[0_0_8px_rgba(245,158,11,0.28)]'
                              : 'bg-[#080512]/85 border-[#8B5CF6]/30'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-0.5">
                          <span className="inline-flex items-center gap-0.5 min-w-0 shrink-0">
                            <span
                              data-testid={`council-3d-hud-sparkline-trend-label-${pId}`}
                              title="Sparkline Trend"
                              className="text-[10px] leading-tight font-bold uppercase tracking-tighter text-[#C4B5FD] whitespace-nowrap shrink-0"
                            >
                              Trend
                            </span>
                            {personaSpikeIndicator.hasEvents && (
                              <span
                                data-testid={`council-3d-hud-sparkline-spike-indicator-${pId}`}
                                data-spike-active={String(
                                  personaSpikeIndicator.isActiveSpike
                                )}
                                data-spike-count={personaSpikeIndicator.eventCount}
                                title={personaSpikeIndicator.tooltipText}
                                style={{
                                  color: personaSpikeIndicator.accentColorHex,
                                  backgroundColor: personaSpikeIndicator.bgTintRgba,
                                  borderColor: personaSpikeIndicator.borderTintRgba,
                                }}
                                className="px-0.5 py-0.05 rounded-[2px] border text-[10px] leading-tight font-bold tabular-nums uppercase tracking-tighter leading-none shrink-0"
                              >
                                {personaSpikeIndicator.compactBadgeLabel}
                              </span>
                            )}
                          </span>
                          <div className="inline-flex items-center gap-0.5 shrink-0">
                            <button
                              type="button"
                              data-testid={`council-3d-hud-sparkline-vol-band-toggle-${pId}`}
                              data-vol-band-visible={String(
                                sparklineDetail.showVolatilityBand
                              )}
                              aria-label={`${pId} Toggle 5m Volatility Band`}
                              aria-pressed={sparklineDetail.showVolatilityBand}
                              title={
                                sparklineDetail.showVolatilityBand
                                  ? `Hide historical 5m ±${sparklineDetail.volatilityRangeBand.baseline5mStdDevMs}ms volatility band for ${pId} to focus purely on latency trend`
                                  : `Show historical 5m ±${sparklineDetail.volatilityRangeBand.baseline5mStdDevMs}ms volatility band for ${pId}`
                              }
                              onClick={(e) => {
                                e.stopPropagation();
                                const toggleBandRes =
                                  togglePersonaSparklineVolatilityBand(
                                    personaSparklineVolBandVisible,
                                    pId
                                  );
                                setPersonaSparklineVolBandVisible(
                                  toggleBandRes.nextMap
                                );
                                setLastHudBatchFeedback(
                                  toggleBandRes.statusMessage
                                );
                              }}
                              className={`px-0.5 py-0.1 rounded border text-[10px] leading-tight font-bold tabular-nums cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                                sparklineDetail.showVolatilityBand
                                  ? 'bg-[#A855F7]/25 border-[#C084FC] text-[#E9D5FF]'
                                  : 'bg-[#120926]/70 border-[#8B5CF6]/30 text-[#6D5B97] hover:text-[#C4B5FD]'
                              }`}
                            >
                              ±σ
                            </button>
                            <button
                              type="button"
                              data-testid={`council-3d-hud-sparkline-autoplay-btn-${pId}`}
                              data-autoplay-active={String(sparklineDetail.autoPlayEnabled)}
                              data-autoplay-interval-ms={
                                sparklineDetail.autoPlayIntervalMs
                              }
                              data-autoplay-cycle-count={sparklineAutoPlayCycleCount}
                              aria-label={`${pId} Sparkline Trend Auto-Play (5s cycle)`}
                              aria-pressed={sparklineDetail.autoPlayEnabled}
                              title={sparklineDetail.autoPlayTooltip}
                              onClick={(e) => {
                                e.stopPropagation();
                                const toggleRes = togglePersonaSparklineAutoPlay(
                                  personaSparklineAutoPlay,
                                  pId
                                );
                                setPersonaSparklineAutoPlay(toggleRes.nextMap);
                                if (!toggleRes.isEnabled) {
                                  setSparklineAutoPlayShiftAlerts((prev) =>
                                    dismissSparklineAutoPlayVolatilityShiftAlert(
                                      prev,
                                      pId
                                    )
                                  );
                                }
                                setLastHudBatchFeedback(toggleRes.statusMessage);
                              }}
                              className={`px-0.5 py-0.1 rounded border text-[10px] leading-tight font-bold tabular-nums cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                                sparklineDetail.autoPlayEnabled
                                  ? 'bg-[#22D3EE]/25 border-[#22D3EE] text-[#22D3EE]'
                                  : 'bg-[#120926] border-[#8B5CF6]/40 text-[#C4B5FD] hover:text-white hover:bg-[#8B5CF6]/25'
                              }`}
                            >
                              {sparklineDetail.autoPlayEnabled ? '⟳ 5s' : '▶ Auto'}
                            </button>
                            <div
                              role="group"
                              aria-label={`${pId} Sparkline Trend time-window granularity`}
                              data-testid={`council-3d-hud-sparkline-window-group-${pId}`}
                              className="inline-flex items-center rounded bg-[#120926] border border-[#8B5CF6]/40 overflow-hidden shrink-0"
                            >
                              {PERSONA_SPARKLINE_WINDOW_OPTIONS.map((winOpt) => {
                                const isActiveWin =
                                  sparklineDetail.granularity === winOpt;
                                return (
                                  <button
                                    key={winOpt}
                                    type="button"
                                    data-testid={`council-3d-hud-sparkline-window-btn-${pId}-${winOpt}`}
                                    aria-label={`${pId} Sparkline Trend ${winOpt} window`}
                                    aria-pressed={isActiveWin}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      const nextDetail =
                                        buildPersonaSparklineTrendDetail({
                                          personaId: pId,
                                          granularity: winOpt,
                                          autoPlayEnabled:
                                            sparklineDetail.autoPlayEnabled,
                                          metric: pLat,
                                          config,
                                          tickStep: hudTick,
                                          simulateDegradedSpikes:
                                            hudSimulateDegradedSpikes,
                                          personaSpikeBoostsMs:
                                            hudPersonaSpikeBoosts,
                                        });
                                      setPersonaSparklineWindows((prev) =>
                                        resolvePersonaSparklineGranularityMap(
                                          prev,
                                          pId,
                                          winOpt
                                        )
                                      );
                                      if (sparklineDetail.autoPlayEnabled) {
                                        const manualShift =
                                          evaluateSparklineAutoPlayVolatilityShift({
                                            personaId: pId,
                                            autoPlayEnabled: true,
                                            previousGrade:
                                              sparklineDetail.volatilityGrade,
                                            currentGrade:
                                              nextDetail.volatilityGrade,
                                            previousGranularity:
                                              sparklineDetail.granularity,
                                            currentGranularity:
                                              nextDetail.granularity,
                                            previousSigmaMs:
                                              sparklineDetail.volatilityStdDevMs,
                                            currentSigmaMs:
                                              nextDetail.volatilityStdDevMs,
                                            spreadMs: nextDetail.spreadMs,
                                            tickStep: hudTick,
                                          });
                                        if (manualShift.triggered) {
                                          setSparklineAutoPlayShiftAlerts(
                                            (prev) => ({
                                              ...prev,
                                              [pId]: manualShift,
                                            })
                                          );
                                          setLastHudBatchFeedback(
                                            manualShift.alertMessage
                                          );
                                          return;
                                        }
                                      }
                                      setLastHudBatchFeedback(
                                        `Sparkline Trend (${pId}) set to ${winOpt} window · σ=${nextDetail.volatilityStdDevMs}ms [${nextDetail.volatilityGrade} · ${nextDetail.volatilityStabilityAssessment}]`
                                      );
                                    }}
                                    title={`View ${winOpt} latency volatility history inside ${pId} card`}
                                    className={`px-0.5 py-0.1 text-[10px] leading-tight font-bold tabular-nums cursor-pointer transition-colors ${
                                      isActiveWin
                                        ? 'bg-[#00F59B] text-[#070410]'
                                        : 'text-[#C4B5FD] hover:text-white hover:bg-[#8B5CF6]/25'
                                    }`}
                                  >
                                    {winOpt}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        </div>

                        <div className="relative w-full">
                          {hoveredSparklinePoint && hoveredSparklineTooltip && (
                            <div
                              role="tooltip"
                              data-testid={`council-3d-hud-sparkline-hover-tooltip-${pId}`}
                              data-point-index={hoveredSparklineTooltip.sampleIndex}
                              data-latency-ms={hoveredSparklineTooltip.latencyMs}
                              data-rolling-sigma-ms={
                                hoveredSparklineTooltip.rollingStdDevMs
                              }
                              data-window-sigma-ms={
                                hoveredSparklineTooltip.windowStdDevMs
                              }
                              data-baseline-5m-sigma-ms={
                                hoveredSparklineTooltip.baseline5mStdDevMs
                              }
                              data-delta-vs-window-sigma-ms={
                                hoveredSparklineTooltip.deltaVsWindowStdDevMs
                              }
                              data-delta-vs-5m-sigma-ms={
                                hoveredSparklineTooltip.deltaVsBaseline5mStdDevMs
                              }
                              data-zscore-vs-avg={
                                hoveredSparklineTooltip.zScoreVsHistoricalAvg
                              }
                              data-time-label={hoveredSparklineTooltip.timeLabel}
                              data-historical-avg-ms={
                                hoveredSparklineTooltip.historicalAvgLatencyMs
                              }
                              data-historical-1h-avg-ms={
                                hoveredSparklineTooltip.historical1hAvgLatencyMs
                              }
                              data-delta-hist-avg-ms={
                                hoveredSparklineTooltip.deltaFromHistoricalAvgMs
                              }
                              data-delta-hist-avg-pct={
                                hoveredSparklineTooltip.deltaFromHistoricalAvgPct
                              }
                              data-delta-1h-avg-ms={
                                hoveredSparklineTooltip.deltaFrom1hAvgMs
                              }
                              data-delta-1h-avg-pct={
                                hoveredSparklineTooltip.deltaFrom1hAvgPct
                              }
                              data-comparative-avg-status={
                                hoveredSparklineTooltip.comparativeVsHistoricalAvgStatus
                              }
                              data-delta-p50-ms={hoveredSparklineTooltip.deltaFromP50Ms}
                              data-delta-p95-ms={hoveredSparklineTooltip.deltaFromP95Ms}
                              data-percentile-rank-pct={
                                hoveredSparklineTooltip.windowPercentileRankPct
                              }
                              data-is-breach={String(hoveredSparklineTooltip.isBreach)}
                              className="pointer-events-none absolute bottom-full left-0 right-0 mb-1 z-50 px-1 py-1 rounded bg-[#080512]/98 border border-[#00F59B]/85 shadow-[0_8px_22px_rgba(0,0,0,0.95),0_0_12px_rgba(0,245,155,0.3)] flex flex-col gap-0.5 text-[10px] leading-tight leading-tight font-mono-num tabular-nums tracking-tighter overflow-hidden"
                            >
                              {/* Row 1: Sample Timestamp, Exact Latency & Status/Percentile Badge */}
                              <div className="flex items-center justify-between gap-0.5 border-b border-[#8B5CF6]/25 pb-0.5">
                                <span
                                  data-testid={`council-3d-hud-sparkline-hover-time-${pId}`}
                                  className="text-[#C4B5FD] font-bold uppercase truncate"
                                >
                                  {sparklineDetail.granularity} · {hoveredSparklineTooltip.timeLabel}{' '}
                                  <span className="text-[#A78BFA] font-normal">
                                    ({hoveredSparklineTooltip.formattedPercentileBadge})
                                  </span>
                                </span>
                                <span className="inline-flex items-center gap-0.5 shrink-0">
                                  <strong
                                    data-testid={`council-3d-hud-sparkline-hover-latency-${pId}`}
                                    style={{
                                      color: hoveredSparklineTooltip.isBreach
                                        ? '#FF3B5C'
                                        : '#00F59B',
                                    }}
                                    className="text-[10px] leading-tight font-bold"
                                  >
                                    {hoveredSparklineTooltip.latencyMs}ms
                                  </strong>
                                  <span
                                    data-testid={`council-3d-hud-sparkline-hover-status-${pId}`}
                                    style={{
                                      color: hoveredSparklineTooltip.statusColorHex,
                                    }}
                                    className="text-[10px] leading-tight font-bold"
                                  >
                                    {hoveredSparklineTooltip.statusBadgeLabel}
                                  </span>
                                </span>
                              </div>

                              {/* Row 2: Standard Deviation Breakdown (Rolling σ(t), Window σ, 5m Baseline σ & Z-Score) */}
                              <div
                                data-testid={`council-3d-hud-sparkline-hover-stddev-row-${pId}`}
                                className="flex items-center justify-between gap-0.5 text-[10px] leading-tight"
                              >
                                <span
                                  data-testid={`council-3d-hud-sparkline-hover-stddev-${pId}`}
                                  className="text-[#E2E8F0] truncate"
                                >
                                  σ(t){' '}
                                  <strong className="text-[#22D3EE]">
                                    {hoveredSparklineTooltip.rollingStdDevMs}ms
                                  </strong>{' '}
                                  · Win σ{' '}
                                  <strong className="text-white">
                                    {hoveredSparklineTooltip.windowStdDevMs}ms
                                  </strong>
                                </span>
                                <span
                                  data-testid={`council-3d-hud-sparkline-hover-zscore-${pId}`}
                                  className="text-[#C4B5FD] shrink-0"
                                >
                                  5m±{hoveredSparklineTooltip.baseline5mStdDevMs} · Z{' '}
                                  <strong className="text-[#F59E0B]">
                                    {hoveredSparklineTooltip.formattedZScoreVsHistoricalAvg}
                                  </strong>
                                </span>
                              </div>

                              {/* Row 3: Comparative vs. Persona Window Historical Average */}
                              <div
                                data-testid={`council-3d-hud-sparkline-hover-hist-avg-row-${pId}`}
                                className="flex items-center justify-between gap-0.5 text-[10px] leading-tight"
                              >
                                <span className="text-[#A78BFA] truncate">
                                  vs {sparklineDetail.granularity} Avg (
                                  <strong className="text-[#E9D5FF]">
                                    {hoveredSparklineTooltip.historicalAvgLatencyMs}ms
                                  </strong>
                                  ):
                                </span>
                                <strong
                                  data-testid={`council-3d-hud-sparkline-hover-hist-avg-delta-${pId}`}
                                  style={{
                                    color: hoveredSparklineTooltip.comparativeColorHex,
                                  }}
                                  className="shrink-0"
                                >
                                  {hoveredSparklineTooltip.formattedDeltaFromHistoricalAvg} ·{' '}
                                  {hoveredSparklineTooltip.comparativeVsHistoricalAvgLabel}
                                </strong>
                              </div>

                              {/* Row 4: Comparative vs. 1h Historical Average, p50 Median & p95 Tail */}
                              <div
                                data-testid={`council-3d-hud-sparkline-hover-comparative-row-${pId}`}
                                className="flex items-center justify-between gap-0.5 text-[10px] leading-tight border-t border-[#8B5CF6]/20 pt-0.5"
                              >
                                <span
                                  data-testid={`council-3d-hud-sparkline-hover-delta-${pId}`}
                                  className="text-[#E2E8F0] truncate"
                                >
                                  1h Avg ({hoveredSparklineTooltip.historical1hAvgLatencyMs}ms):{' '}
                                  <strong className="text-[#22D3EE]">
                                    {hoveredSparklineTooltip.deltaFrom1hAvgMs > 0
                                      ? `+${hoveredSparklineTooltip.deltaFrom1hAvgMs}ms`
                                      : `${hoveredSparklineTooltip.deltaFrom1hAvgMs}ms`}
                                  </strong>
                                </span>
                                <span
                                  data-testid={`council-3d-hud-sparkline-hover-p50-p95-${pId}`}
                                  className="text-[#C4B5FD] shrink-0"
                                >
                                  p50 {hoveredSparklineTooltip.formattedDeltaFromP50} · p95{' '}
                                  {hoveredSparklineTooltip.formattedDeltaFromP95}
                                </span>
                              </div>
                            </div>
                          )}

                          <svg
                            data-testid={`council-3d-hud-sparkline-${pId}`}
                            data-sparkline-window={sparklineDetail.granularity}
                            data-point-count={sparklineDetail.points.length}
                            data-vol-band-visible={String(
                              sparklineDetail.showVolatilityBand
                            )}
                            data-show-trend-overlay={String(
                              sparklineDetail.showTrendOverlay
                            )}
                            data-predicted-trend-15m-ms={
                              sparklineDetail.predictedTrendOverlay
                                .predictedLatency15mMs
                            }
                            data-baseline-5m-sigma-ms={
                              sparklineDetail.volatilityRangeBand.baseline5mStdDevMs
                            }
                            viewBox="0 0 100 24"
                            preserveAspectRatio="none"
                            onMouseMove={(e) => {
                              const rect = e.currentTarget.getBoundingClientRect();
                              if (rect.width > 0) {
                                const normalizedX =
                                  (e.clientX - rect.left) / rect.width;
                                const resolved = resolveHoveredSparklineDataPoint(
                                  sparklineDetail,
                                  { normalizedX }
                                );
                                if (resolved) {
                                  setHoveredSparklinePointByPersona((prev) =>
                                    prev[pId] === resolved.index
                                      ? prev
                                      : { ...prev, [pId]: resolved.index }
                                  );
                                }
                              }
                            }}
                            className="w-full h-3.5 mt-0.5 overflow-visible block cursor-crosshair"
                            aria-label={`${pId} ${sparklineDetail.granularity} latency trend sparkline`}
                          >
                            <defs>
                              <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%" stopColor={strokeColor} stopOpacity="0.34" />
                                <stop offset="100%" stopColor={strokeColor} stopOpacity="0.03" />
                              </linearGradient>
                            </defs>
                            {/* Secondary 'Volatility Range' visual marker: subtle shaded band indicating historical 5-minute ±1σ standard deviation around p50 baseline (user-toggleable) */}
                            {sparklineDetail.showVolatilityBand && (
                              <g
                                data-testid={`council-3d-hud-sparkline-vol-range-band-${pId}`}
                                data-baseline-5m-sigma-ms={
                                  sparklineDetail.volatilityRangeBand.baseline5mStdDevMs
                                }
                                data-lower-ms={
                                  sparklineDetail.volatilityRangeBand.lowerLatencyMs
                                }
                                data-upper-ms={
                                  sparklineDetail.volatilityRangeBand.upperLatencyMs
                                }
                                data-band-top-y={sparklineDetail.volatilityRangeBand.topY}
                                data-band-bottom-y={
                                  sparklineDetail.volatilityRangeBand.bottomY
                                }
                                data-band-height={
                                  sparklineDetail.volatilityRangeBand.bandHeight
                                }
                                data-expanded-above-5m={String(
                                  sparklineDetail.volatilityRangeBand
                                    .isExpandedAbove5mBaseline
                                )}
                              >
                                <title>
                                  {sparklineDetail.volatilityRangeBand.tooltipText}
                                </title>
                                <rect
                                  data-testid={`council-3d-hud-sparkline-vol-range-rect-${pId}`}
                                  x="0"
                                  y={sparklineDetail.volatilityRangeBand.topY}
                                  width="100"
                                  height={sparklineDetail.volatilityRangeBand.bandHeight}
                                  rx="1"
                                  fill={sparklineDetail.volatilityRangeBand.fillColorHex}
                                  fillOpacity="0.2"
                                />
                                <line
                                  x1="0"
                                  y1={sparklineDetail.volatilityRangeBand.topY}
                                  x2="100"
                                  y2={sparklineDetail.volatilityRangeBand.topY}
                                  stroke={
                                    sparklineDetail.volatilityRangeBand.strokeColorHex
                                  }
                                  strokeOpacity="0.45"
                                  strokeDasharray="1.5 1.5"
                                  strokeWidth="0.45"
                                />
                                <line
                                  x1="0"
                                  y1={sparklineDetail.volatilityRangeBand.bottomY}
                                  x2="100"
                                  y2={sparklineDetail.volatilityRangeBand.bottomY}
                                  stroke={
                                    sparklineDetail.volatilityRangeBand.strokeColorHex
                                  }
                                  strokeOpacity="0.45"
                                  strokeDasharray="1.5 1.5"
                                  strokeWidth="0.45"
                                />
                              </g>
                            )}
                            <line
                              x1="0"
                              y1={sparklineDetail.sparklineBaselineY}
                              x2="100"
                              y2={sparklineDetail.sparklineBaselineY}
                              stroke="#6D5B97"
                              strokeOpacity="0.45"
                              strokeDasharray="2 2"
                              strokeWidth="0.8"
                            />
                            {sparklineDetail.sparklineThresholdY !== null && (
                              <line
                                x1="0"
                                y1={sparklineDetail.sparklineThresholdY}
                                x2="100"
                                y2={sparklineDetail.sparklineThresholdY}
                                stroke="#FF3B5C"
                                strokeOpacity="0.55"
                                strokeDasharray="1.5 1.5"
                                strokeWidth="0.75"
                              />
                            )}
                            <path
                              d={sparklineDetail.sparklineAreaPath}
                              fill={`url(#${gradId})`}
                            />
                            <path
                              d={sparklineDetail.sparklineLinePath}
                              fill="none"
                              stroke={strokeColor}
                              strokeWidth="1.6"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                            <circle
                              cx={sparklineDetail.sparklinePeakPoint.x}
                              cy={sparklineDetail.sparklinePeakPoint.y}
                              r="1.4"
                              fill={sparklineDetail.volatilityColorHex}
                            />
                            <circle
                              cx={sparklineDetail.sparklineLastPoint.x}
                              cy={sparklineDetail.sparklineLastPoint.y}
                              r="2"
                              fill={strokeColor}
                            />
                            {/* Predicted Latency Trend Overlay (Global 'Show Trend Overlay' HUD switch) */}
                            {sparklineDetail.showTrendOverlay && (
                              <g
                                data-testid={`council-3d-hud-sparkline-predicted-trend-overlay-${pId}`}
                                data-predicted-15m-ms={
                                  sparklineDetail.predictedTrendOverlay
                                    .predictedLatency15mMs
                                }
                                data-projected-delta-ms={
                                  sparklineDetail.predictedTrendOverlay
                                    .projectedDelta15mMs
                                }
                                data-slope-ms-per-5m={
                                  sparklineDetail.predictedTrendOverlay
                                    .slopeMsPer5m
                                }
                                data-will-exceed-threshold={String(
                                  sparklineDetail.predictedTrendOverlay
                                    .willExceedThreshold
                                )}
                                data-status={
                                  sparklineDetail.predictedTrendOverlay.status
                                }
                                data-trend-confidence-pct={
                                  sparklineDetail.predictedTrendOverlay
                                    .confidencePct
                                }
                                data-trend-confidence-tier={
                                  sparklineDetail.predictedTrendOverlay
                                    .confidenceTier
                                }
                                data-visual-intensity-alpha={
                                  sparklineDetail.predictedTrendOverlay
                                    .visualIntensityAlpha
                                }
                              >
                                <title>
                                  {
                                    sparklineDetail.predictedTrendOverlay
                                      .tooltipText
                                  }
                                </title>
                                <path
                                  data-testid={`council-3d-hud-sparkline-predicted-trend-line-${pId}`}
                                  d={
                                    sparklineDetail.predictedTrendOverlay
                                      .fullTrendPath
                                  }
                                  fill="none"
                                  stroke={
                                    sparklineDetail.predictedTrendOverlay
                                      .strokeColorHex
                                  }
                                  strokeOpacity={Number(
                                    (
                                      sparklineDetail.predictedTrendOverlay
                                        .visualIntensityAlpha * 0.72
                                    ).toFixed(2)
                                  )}
                                  strokeWidth="0.95"
                                  strokeDasharray="2.4 1.6"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                />
                                <path
                                  data-testid={`council-3d-hud-sparkline-predicted-forecast-path-${pId}`}
                                  d={
                                    sparklineDetail.predictedTrendOverlay
                                      .forecastSegmentPath
                                  }
                                  fill="none"
                                  stroke={
                                    sparklineDetail.predictedTrendOverlay
                                      .strokeColorHex
                                  }
                                  strokeOpacity={
                                    sparklineDetail.predictedTrendOverlay
                                      .visualIntensityAlpha
                                  }
                                  strokeWidth="1.35"
                                  strokeDasharray="1.8 1.2"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                />
                                {sparklineDetail.predictedTrendOverlay.forecastPoints.map(
                                  (fp) => (
                                    <circle
                                      key={fp.stepIndex}
                                      data-testid={
                                        fp.stepIndex === 3
                                          ? `council-3d-hud-sparkline-predicted-target-dot-${pId}`
                                          : `council-3d-hud-sparkline-predicted-step-dot-${pId}-${fp.stepIndex}`
                                      }
                                      data-horizon={fp.horizonLabel}
                                      data-predicted-ms={fp.latencyMs}
                                      cx={fp.x}
                                      cy={fp.y}
                                      r={fp.stepIndex === 3 ? '1.85' : '1.15'}
                                      fill={
                                        sparklineDetail.predictedTrendOverlay
                                          .strokeColorHex
                                      }
                                      stroke="#080512"
                                      strokeWidth="0.45"
                                    >
                                      <title>{`${pId} ${fp.horizonLabel} predicted latency: ${fp.latencyMs}ms`}</title>
                                    </circle>
                                  )
                                )}
                              </g>
                            )}
                            {/* Vertical D3 Markers for Manual Latency Spike Injections */}
                            {sparklineSpikeMarkers.map((marker) => (
                              <g
                                key={marker.eventId}
                                data-testid={`council-3d-hud-sparkline-spike-marker-${pId}-${marker.eventIndex}`}
                                data-spike-action={marker.action}
                                data-spike-boost-ms={marker.boostMs}
                                data-spike-time-label={marker.timeLabel}
                                className="pointer-events-none"
                              >
                                <title>{marker.tooltipText}</title>
                                <line
                                  x1={marker.x}
                                  y1="0"
                                  x2={marker.x}
                                  y2="24"
                                  stroke={marker.colorHex}
                                  strokeOpacity="0.95"
                                  strokeDasharray={
                                    marker.action === 'injected' ? '2 1.2' : '1.2 1.2'
                                  }
                                  strokeWidth="1.2"
                                />
                                <polygon
                                  points={`${marker.x},0 ${marker.x - 2.1},2.6 ${marker.x},5.2 ${marker.x + 2.1},2.6`}
                                  fill={marker.colorHex}
                                  stroke="#080512"
                                  strokeWidth="0.45"
                                />
                              </g>
                            ))}
                            {hoveredSparklinePoint && (
                              <g
                                data-testid={`council-3d-hud-sparkline-hover-marker-${pId}`}
                                data-point-index={hoveredSparklinePoint.index}
                                data-latency-ms={hoveredSparklinePoint.latencyMs}
                                className="pointer-events-none"
                              >
                                <line
                                  x1={hoveredSparklinePoint.x}
                                  y1="0"
                                  x2={hoveredSparklinePoint.x}
                                  y2="24"
                                  stroke="#00F59B"
                                  strokeOpacity="0.75"
                                  strokeDasharray="1.5 1.5"
                                  strokeWidth="0.85"
                                />
                                <circle
                                  cx={hoveredSparklinePoint.x}
                                  cy={hoveredSparklinePoint.y}
                                  r="2.6"
                                  fill={
                                    hoveredSparklinePoint.isBreach
                                      ? '#FF3B5C'
                                      : '#00F59B'
                                  }
                                  stroke="#080512"
                                  strokeWidth="0.8"
                                />
                              </g>
                            )}
                            {sparklineDetail.points.map((pt) => (
                              <circle
                                key={pt.index}
                                data-testid={`council-3d-hud-sparkline-point-${pId}-${pt.index}`}
                                data-point-index={pt.index}
                                data-latency-ms={pt.latencyMs}
                                data-time-label={pt.timeLabel}
                                cx={pt.x}
                                cy={pt.y}
                                r="3.4"
                                fill="transparent"
                                className="cursor-crosshair"
                                onMouseEnter={() =>
                                  setHoveredSparklinePointByPersona((prev) => ({
                                    ...prev,
                                    [pId]: pt.index,
                                  }))
                                }
                              >
                                <title>{pt.tooltipLabel}</title>
                              </circle>
                            ))}
                          </svg>

                          {/* Secondary small D3 line chart plotting rolling standard deviation σ(t) over time with 5m threshold regime-change shading & crossover markers */}
                          <div
                            data-testid={`council-3d-hud-rolling-sigma-chart-box-${pId}`}
                            data-sigma-trend={
                              sparklineDetail.rollingStdDevChart.trendDirection
                            }
                            data-current-rolling-sigma-ms={
                              sparklineDetail.rollingStdDevChart.currentSigmaMs
                            }
                            data-sigma-delta-ms={
                              sparklineDetail.rollingStdDevChart.sigmaDeltaMs
                            }
                            data-sigma-min-ms={
                              sparklineDetail.rollingStdDevChart.minSigmaMs
                            }
                            data-sigma-max-ms={
                              sparklineDetail.rollingStdDevChart.maxSigmaMs
                            }
                            data-baseline-5m-sigma-ms={
                              sparklineDetail.rollingStdDevChart
                                .baseline5mSigmaMs
                            }
                            data-regime-state={
                              sparklineDetail.rollingStdDevChart
                                .regimeStateLabel
                            }
                            data-regime-shift-active={String(
                              sparklineDetail.rollingStdDevChart.regimeSpans
                                .length > 0
                            )}
                            data-regime-span-count={
                              sparklineDetail.rollingStdDevChart.regimeSpans
                                .length
                            }
                            data-crossover-count={
                              sparklineDetail.rollingStdDevChart
                                .crossoverMarkers.length
                            }
                            data-above-baseline-count={
                              sparklineDetail.rollingStdDevChart
                                .aboveBaselineSampleCount
                            }
                            data-currently-above-5m-sigma={String(
                              sparklineDetail.rollingStdDevChart
                                .isCurrentlyAboveBaseline5m
                            )}
                            data-benchmark-overlay-enabled={String(
                              sparklineDetail.rollingStdDevChart
                                .benchmarkOverlay.enabled
                            )}
                            data-benchmark-persona-id={
                              sparklineDetail.rollingStdDevChart
                                .benchmarkOverlay.benchmarkPersonaId
                            }
                            data-benchmark-sigma-ms={
                              sparklineDetail.rollingStdDevChart
                                .benchmarkOverlay.currentBenchmarkSigmaMs
                            }
                            data-sigma-spread-vs-benchmark-ms={
                              sparklineDetail.rollingStdDevChart
                                .benchmarkOverlay.currentSigmaSpreadMs
                            }
                            data-comparative-assessment={
                              sparklineDetail.rollingStdDevChart
                                .benchmarkOverlay.comparativeAssessment
                            }
                            title={
                              sparklineDetail.rollingStdDevChart.summaryTooltip
                            }
                            className="mt-0.5 pt-0.5 border-t border-[#8B5CF6]/15 flex flex-col gap-0.5"
                          >
                            <div className="flex items-center justify-between gap-0.5 text-[10px] leading-tight tabular-nums leading-none whitespace-nowrap overflow-hidden">
                              <span className="inline-flex items-center gap-0.5 min-w-0 shrink-0">
                                <span
                                  data-testid={`council-3d-hud-rolling-sigma-label-${pId}`}
                                  className="text-[#A78BFA] font-semibold uppercase tracking-tighter"
                                >
                                  σ(t)
                                </span>
                                {(sparklineDetail.rollingStdDevChart.regimeSpans
                                  .length > 0 ||
                                  sparklineDetail.rollingStdDevChart
                                    .crossoverMarkers.length > 0) && (
                                  <span
                                    data-testid={`council-3d-hud-rolling-sigma-regime-badge-${pId}`}
                                    data-regime-state={
                                      sparklineDetail.rollingStdDevChart
                                        .regimeStateLabel
                                    }
                                    data-crossover-count={
                                      sparklineDetail.rollingStdDevChart
                                        .crossoverMarkers.length
                                    }
                                    style={{
                                      color:
                                        sparklineDetail.rollingStdDevChart
                                          .regimeAccentColorHex,
                                      borderColor: `${sparklineDetail.rollingStdDevChart.regimeAccentColorHex}66`,
                                      backgroundColor: `${sparklineDetail.rollingStdDevChart.regimeAccentColorHex}1F`,
                                    }}
                                    className="px-0.5 py-0.05 rounded-[2px] border font-bold text-[10px] leading-tight uppercase tracking-tighter"
                                  >
                                    {sparklineDetail.rollingStdDevChart
                                      .isCurrentlyAboveBaseline5m
                                      ? `⚡>5m(${sparklineDetail.rollingStdDevChart.aboveBaselineSampleCount})`
                                      : `▲${sparklineDetail.rollingStdDevChart.crossoverMarkers.length}x`}
                                  </span>
                                )}
                              </span>
                              <span className="inline-flex items-center gap-0.5 min-w-0 shrink-0">
                                <span
                                  data-testid={`council-3d-hud-rolling-sigma-trend-badge-${pId}`}
                                  data-trend-direction={
                                    sparklineDetail.rollingStdDevChart
                                      .trendDirection
                                  }
                                  data-trend-label={
                                    sparklineDetail.rollingStdDevChart
                                      .trendLabel
                                  }
                                  title={`${sparklineDetail.rollingStdDevChart.trendLabel} (${sparklineDetail.rollingStdDevChart.trendShortBadge})`}
                                  style={{
                                    color:
                                      sparklineDetail.rollingStdDevChart
                                        .strokeColorHex,
                                  }}
                                  className="font-bold tracking-tighter"
                                >
                                  {
                                    sparklineDetail.rollingStdDevChart
                                      .trendShortBadge
                                  }
                                </span>
                                <button
                                  type="button"
                                  data-testid={`council-3d-hud-rolling-sigma-benchmark-toggle-${pId}`}
                                  data-benchmark-enabled={String(
                                    sparklineDetail.rollingStdDevChart
                                      .benchmarkOverlay.enabled
                                  )}
                                  data-benchmark-persona-id={
                                    sparklineDetail.rollingStdDevChart
                                      .benchmarkOverlay.benchmarkPersonaId
                                  }
                                  data-benchmark-sigma-ms={
                                    sparklineDetail.rollingStdDevChart
                                      .benchmarkOverlay.currentBenchmarkSigmaMs
                                  }
                                  data-sigma-spread-ms={
                                    sparklineDetail.rollingStdDevChart
                                      .benchmarkOverlay.currentSigmaSpreadMs
                                  }
                                  data-comparative-assessment={
                                    sparklineDetail.rollingStdDevChart
                                      .benchmarkOverlay.comparativeAssessment
                                  }
                                  aria-label={`Overlay ${sparklineDetail.rollingStdDevChart.benchmarkOverlay.benchmarkPersonaId} benchmark rolling standard deviation on ${pId} volatility chart`}
                                  aria-pressed={
                                    sparklineDetail.rollingStdDevChart
                                      .benchmarkOverlay.enabled
                                  }
                                  title={
                                    sparklineDetail.rollingStdDevChart
                                      .benchmarkOverlay.summaryTooltip
                                  }
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    if (e.shiftKey) {
                                      const nextBenchId =
                                        cycleRollingSigmaBenchmarkPersonaId(
                                          rollingSigmaBenchmarkPersonaId,
                                          pId
                                        );
                                      setRollingSigmaBenchmarkPersonaId(
                                        nextBenchId
                                      );
                                      setPersonaRollingSigmaBenchmarkOverlay(
                                        (prevMap) => {
                                          const toggleRes =
                                            togglePersonaRollingSigmaBenchmarkOverlay(
                                              prevMap,
                                              pId,
                                              nextBenchId,
                                              true
                                            );
                                          setLastHudBatchFeedback(
                                            `Cycled Rolling σ(t) Benchmark to ${toggleRes.benchmarkPersonaId} (${pId} vs ${toggleRes.benchmarkPersonaId})`
                                          );
                                          return toggleRes.nextMap;
                                        }
                                      );
                                      return;
                                    }
                                    setPersonaRollingSigmaBenchmarkOverlay(
                                      (prevMap) => {
                                        const toggleRes =
                                          togglePersonaRollingSigmaBenchmarkOverlay(
                                            prevMap,
                                            pId,
                                            rollingSigmaBenchmarkPersonaId
                                          );
                                        setLastHudBatchFeedback(
                                          toggleRes.statusMessage
                                        );
                                        return toggleRes.nextMap;
                                      }
                                    );
                                  }}
                                  className={`px-0.5 py-0.05 rounded-[2px] border font-bold text-[10px] leading-tight uppercase tracking-tighter leading-none cursor-pointer transition-colors shrink-0 ${
                                    sparklineDetail.rollingStdDevChart
                                      .benchmarkOverlay.enabled
                                      ? 'bg-[#FACC15]/22 border-[#FACC15] text-[#FEF08A] shadow-[0_0_6px_rgba(250,204,21,0.35)]'
                                      : 'border-[#8B5CF6]/35 bg-[#120926]/80 text-[#C4B5FD] hover:text-[#FEF08A] hover:border-[#FACC15]/75 hover:bg-[#1E103A]'
                                  }`}
                                >
                                  {
                                    sparklineDetail.rollingStdDevChart
                                      .benchmarkOverlay.badgeText
                                  }
                                </button>
                                <button
                                  type="button"
                                  data-testid={`council-3d-hud-rolling-sigma-export-json-${pId}`}
                                  data-sparkline-window={
                                    sparklineDetail.granularity
                                  }
                                  data-regime-state={
                                    sparklineDetail.rollingStdDevChart
                                      .regimeStateLabel
                                  }
                                  aria-label={`Download ${pId} ${sparklineDetail.granularity} rolling standard deviation volatility span JSON`}
                                  title={`Download visible ${sparklineDetail.granularity} rolling σ(t) volatility span data as JSON (timestamps, stdDev values, and regime classification labels)`}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    const dlRes =
                                      triggerPersonaRollingStdDevSpanJsonDownload(
                                        sparklineDetail
                                      );
                                    setLastHudBatchFeedback(
                                      `Exported ${dlRes.filename} (${pId} ${sparklineDetail.granularity} · ${dlRes.sampleCount} pts · ${dlRes.regimeSpanCount} regime span(s) · ${dlRes.overallRegimeClassification})`
                                    );
                                  }}
                                  className="px-0.5 py-0.05 rounded-[2px] border border-[#8B5CF6]/35 bg-[#120926]/80 text-[#C4B5FD] hover:text-[#F3E8FF] hover:border-[#A855F7] hover:bg-[#1E103A] font-bold text-[10px] leading-tight uppercase tracking-tighter leading-none cursor-pointer transition-colors shrink-0"
                                >
                                  ⇩JSON
                                </button>
                                <button
                                  type="button"
                                  data-testid={`council-3d-hud-sparkline-export-csv-${pId}`}
                                  data-persona-id={pId}
                                  aria-label={`Download ${pId} granular latency history CSV`}
                                  title={`Download ${pId} granular 60-minute timestamped latency history as CSV`}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    const dlRes =
                                      triggerIndividualPersonaLatencyCsvDownload(
                                        {
                                          personaId: pId,
                                          config,
                                          tickStep: hudTick,
                                          simulateDegradedSpikes:
                                            hudSimulateDegradedSpikes,
                                          personaSpikeBoostsMs:
                                            hudPersonaSpikeBoosts,
                                        }
                                      );
                                    setLastHudBatchFeedback(
                                      dlRes.statusMessage
                                    );
                                  }}
                                  className="px-0.5 py-0.05 rounded-[2px] border border-[#00F59B]/45 bg-[#00F59B]/12 text-[#00F59B] hover:text-white hover:border-[#00F59B] hover:bg-[#00F59B]/25 font-bold text-[10px] leading-tight uppercase tracking-tighter leading-none cursor-pointer transition-colors shrink-0"
                                >
                                  ⇩CSV
                                </button>
                              </span>
                            </div>

                            <svg
                              data-testid={`council-3d-hud-rolling-sigma-svg-${pId}`}
                              data-sparkline-window={sparklineDetail.granularity}
                              data-point-count={
                                sparklineDetail.rollingStdDevChart.points.length
                              }
                              data-trend-direction={
                                sparklineDetail.rollingStdDevChart.trendDirection
                              }
                              data-regime-span-count={
                                sparklineDetail.rollingStdDevChart.regimeSpans
                                  .length
                              }
                              data-crossover-count={
                                sparklineDetail.rollingStdDevChart
                                  .crossoverMarkers.length
                              }
                              data-extrema-count={
                                sparklineDetail.rollingStdDevChart
                                  .extremaMarkers.length
                              }
                              data-peak-extrema-count={
                                sparklineDetail.rollingStdDevChart
                                  .peakExtremaCount
                              }
                              data-valley-extrema-count={
                                sparklineDetail.rollingStdDevChart
                                  .valleyExtremaCount
                              }
                              data-benchmark-overlay-enabled={String(
                                sparklineDetail.rollingStdDevChart
                                  .benchmarkOverlay.enabled
                              )}
                              data-benchmark-persona-id={
                                sparklineDetail.rollingStdDevChart
                                  .benchmarkOverlay.benchmarkPersonaId
                              }
                              viewBox="0 0 100 16"
                              preserveAspectRatio="none"
                              onMouseMove={(e) => {
                                const rect =
                                  e.currentTarget.getBoundingClientRect();
                                if (rect.width > 0) {
                                  const normalizedX =
                                    (e.clientX - rect.left) / rect.width;
                                  const resolved =
                                    resolveHoveredSparklineDataPoint(
                                      sparklineDetail,
                                      { normalizedX }
                                    );
                                  if (resolved) {
                                    setHoveredSparklinePointByPersona((prev) =>
                                      prev[pId] === resolved.index
                                        ? prev
                                        : { ...prev, [pId]: resolved.index }
                                    );
                                  }
                                }
                              }}
                              className="w-full h-3.5 overflow-visible block cursor-crosshair"
                              aria-label={`${pId} ${sparklineDetail.granularity} rolling standard deviation D3 trend chart`}
                            >
                              <defs>
                                <linearGradient
                                  id={`${gradId}-rolling-sigma`}
                                  x1="0"
                                  y1="0"
                                  x2="0"
                                  y2="1"
                                >
                                  <stop
                                    offset="0%"
                                    stopColor={
                                      sparklineDetail.rollingStdDevChart
                                        .belowThresholdStrokeHex
                                    }
                                    stopOpacity="0.28"
                                  />
                                  <stop
                                    offset="100%"
                                    stopColor={
                                      sparklineDetail.rollingStdDevChart
                                        .belowThresholdStrokeHex
                                    }
                                    stopOpacity="0.03"
                                  />
                                </linearGradient>
                                <linearGradient
                                  id={`${gradId}-rolling-sigma-above`}
                                  x1="0"
                                  y1="0"
                                  x2="0"
                                  y2="1"
                                >
                                  <stop
                                    offset="0%"
                                    stopColor={
                                      sparklineDetail.rollingStdDevChart
                                        .aboveThresholdFillHex
                                    }
                                    stopOpacity="0.52"
                                  />
                                  <stop
                                    offset="100%"
                                    stopColor={
                                      sparklineDetail.rollingStdDevChart
                                        .aboveThresholdFillHex
                                    }
                                    stopOpacity="0.14"
                                  />
                                </linearGradient>
                                <clipPath id={`${gradId}-sigma-above-clip`}>
                                  <rect
                                    x="0"
                                    y="0"
                                    width="100"
                                    height={
                                      sparklineDetail.rollingStdDevChart
                                        .baseline5mSigmaY
                                    }
                                  />
                                </clipPath>
                                <clipPath id={`${gradId}-sigma-below-clip`}>
                                  <rect
                                    x="0"
                                    y={
                                      sparklineDetail.rollingStdDevChart
                                        .baseline5mSigmaY
                                    }
                                    width="100"
                                    height={Math.max(
                                      0,
                                      16 -
                                        sparklineDetail.rollingStdDevChart
                                          .baseline5mSigmaY
                                    )}
                                  />
                                </clipPath>
                              </defs>

                              {/* Shaded market regime-change intervals where rolling σ(t) > 5m historical average threshold */}
                              {sparklineDetail.rollingStdDevChart.regimeSpans.map(
                                (span) => (
                                  <g
                                    key={span.spanIndex}
                                    data-testid={`council-3d-hud-rolling-sigma-regime-span-${pId}-${span.spanIndex}`}
                                    data-start-index={span.startIndex}
                                    data-end-index={span.endIndex}
                                    data-peak-sigma-ms={span.peakSigmaMs}
                                  >
                                    <title>{span.labelText}</title>
                                    <rect
                                      x={span.startX}
                                      y="0.5"
                                      width={span.width}
                                      height="15"
                                      rx="0.8"
                                      fill={span.fillColorHex}
                                      fillOpacity="0.18"
                                      stroke={span.strokeColorHex}
                                      strokeOpacity="0.42"
                                      strokeWidth="0.35"
                                    />
                                  </g>
                                )
                              )}

                              <line
                                data-testid={`council-3d-hud-rolling-sigma-baseline-${pId}`}
                                x1="0"
                                y1={
                                  sparklineDetail.rollingStdDevChart
                                    .baseline5mSigmaY
                                }
                                x2="100"
                                y2={
                                  sparklineDetail.rollingStdDevChart
                                    .baseline5mSigmaY
                                }
                                stroke="#A855F7"
                                strokeOpacity="0.55"
                                strokeDasharray="1.5 1.5"
                                strokeWidth="0.65"
                              />

                              {/* Base D3 area below/within 5m historical threshold */}
                              <path
                                data-testid={`council-3d-hud-rolling-sigma-area-${pId}`}
                                d={sparklineDetail.rollingStdDevChart.areaPath}
                                fill={`url(#${gradId}-rolling-sigma)`}
                              />

                              {/* Highlighted regime-shift D3 area shading above 5m historical threshold */}
                              {sparklineDetail.rollingStdDevChart
                                .aboveBaselineSampleCount > 0 && (
                                <path
                                  data-testid={`council-3d-hud-rolling-sigma-above-area-${pId}`}
                                  d={
                                    sparklineDetail.rollingStdDevChart
                                      .aboveBaselineAreaPath
                                  }
                                  fill={`url(#${gradId}-rolling-sigma-above)`}
                                />
                              )}

                              {/* Below-threshold D3 curve stroke */}
                              <path
                                data-testid={`council-3d-hud-rolling-sigma-line-${pId}`}
                                d={sparklineDetail.rollingStdDevChart.linePath}
                                fill="none"
                                stroke={
                                  sparklineDetail.rollingStdDevChart
                                    .belowThresholdStrokeHex
                                }
                                strokeWidth="1.2"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                clipPath={`url(#${gradId}-sigma-below-clip)`}
                              />

                              {/* Above-threshold regime-shift D3 curve stroke */}
                              <path
                                data-testid={`council-3d-hud-rolling-sigma-above-line-${pId}`}
                                d={sparklineDetail.rollingStdDevChart.linePath}
                                fill="none"
                                stroke={
                                  sparklineDetail.rollingStdDevChart
                                    .aboveThresholdStrokeHex
                                }
                                strokeWidth="1.45"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                clipPath={`url(#${gradId}-sigma-above-clip)`}
                              />

                              {/* Comparative benchmark persona rolling σ(t) D3 overlay curve */}
                              {sparklineDetail.rollingStdDevChart
                                .benchmarkOverlay.enabled && (
                                <g
                                  data-testid={`council-3d-hud-rolling-sigma-benchmark-group-${pId}`}
                                  data-benchmark-persona-id={
                                    sparklineDetail.rollingStdDevChart
                                      .benchmarkOverlay.benchmarkPersonaId
                                  }
                                  data-benchmark-sigma-ms={
                                    sparklineDetail.rollingStdDevChart
                                      .benchmarkOverlay.currentBenchmarkSigmaMs
                                  }
                                  data-sigma-spread-ms={
                                    sparklineDetail.rollingStdDevChart
                                      .benchmarkOverlay.currentSigmaSpreadMs
                                  }
                                  data-comparative-assessment={
                                    sparklineDetail.rollingStdDevChart
                                      .benchmarkOverlay.comparativeAssessment
                                  }
                                >
                                  <title>
                                    {
                                      sparklineDetail.rollingStdDevChart
                                        .benchmarkOverlay.summaryTooltip
                                    }
                                  </title>
                                  <path
                                    data-testid={`council-3d-hud-rolling-sigma-benchmark-line-${pId}`}
                                    d={
                                      sparklineDetail.rollingStdDevChart
                                        .benchmarkOverlay.linePath
                                    }
                                    fill="none"
                                    stroke={
                                      sparklineDetail.rollingStdDevChart
                                        .benchmarkOverlay.strokeColorHex
                                    }
                                    strokeOpacity="0.92"
                                    strokeWidth="1.15"
                                    strokeDasharray="2.2 1.4"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                  />
                                  <circle
                                    data-testid={`council-3d-hud-rolling-sigma-benchmark-last-dot-${pId}`}
                                    cx={
                                      sparklineDetail.rollingStdDevChart
                                        .benchmarkOverlay.lastPoint.x
                                    }
                                    cy={
                                      sparklineDetail.rollingStdDevChart
                                        .benchmarkOverlay.lastPoint.y
                                    }
                                    r="1.35"
                                    fill={
                                      sparklineDetail.rollingStdDevChart
                                        .benchmarkOverlay.strokeColorHex
                                    }
                                    stroke="#080512"
                                    strokeWidth="0.4"
                                  />
                                  {hoveredSparklinePoint &&
                                    sparklineDetail.rollingStdDevChart
                                      .benchmarkOverlay.points[
                                      hoveredSparklinePoint.index
                                    ] && (
                                      <circle
                                        data-testid={`council-3d-hud-rolling-sigma-benchmark-hover-dot-${pId}`}
                                        cx={
                                          sparklineDetail.rollingStdDevChart
                                            .benchmarkOverlay.points[
                                            hoveredSparklinePoint.index
                                          ].x
                                        }
                                        cy={
                                          sparklineDetail.rollingStdDevChart
                                            .benchmarkOverlay.points[
                                            hoveredSparklinePoint.index
                                          ].y
                                        }
                                        r="1.75"
                                        fill={
                                          sparklineDetail.rollingStdDevChart
                                            .benchmarkOverlay.strokeColorHex
                                        }
                                        stroke="#080512"
                                        strokeWidth="0.5"
                                      />
                                    )}
                                </g>
                              )}

                              {/* Visual threshold-crossover markers (▲ breakout above 5m avg / ▼ cooldown below 5m avg) */}
                              {sparklineDetail.rollingStdDevChart.crossoverMarkers.map(
                                (marker) => (
                                  <g
                                    key={marker.markerIndex}
                                    data-testid={`council-3d-hud-rolling-sigma-crossover-${pId}-${marker.markerIndex}`}
                                    data-crossover-direction={marker.direction}
                                    data-sample-index={marker.sampleIndex}
                                    data-rolling-sigma-ms={
                                      marker.rollingStdDevMs
                                    }
                                  >
                                    <title>{marker.tooltipLabel}</title>
                                    <line
                                      x1={marker.crossingX}
                                      y1="1"
                                      x2={marker.crossingX}
                                      y2="15"
                                      stroke={marker.colorHex}
                                      strokeOpacity="0.6"
                                      strokeDasharray="1 1"
                                      strokeWidth="0.55"
                                    />
                                    <polygon
                                      points={
                                        marker.direction === 'breakout-up'
                                          ? `${marker.x},${Math.max(0.8, marker.y - 2.1)} ${marker.x - 1.7},${Math.min(15.2, marker.y + 1.3)} ${marker.x + 1.7},${Math.min(15.2, marker.y + 1.3)}`
                                          : `${marker.x},${Math.min(15.2, marker.y + 2.1)} ${marker.x - 1.7},${Math.max(0.8, marker.y - 1.3)} ${marker.x + 1.7},${Math.max(0.8, marker.y - 1.3)}`
                                      }
                                      fill={marker.colorHex}
                                      stroke="#080512"
                                      strokeWidth="0.35"
                                    />
                                  </g>
                                )
                              )}

                              <circle
                                cx={
                                  sparklineDetail.rollingStdDevChart.peakPoint.x
                                }
                                cy={
                                  sparklineDetail.rollingStdDevChart.peakPoint.y
                                }
                                r="1.2"
                                fill={
                                  sparklineDetail.rollingStdDevChart
                                    .strokeColorHex
                                }
                              />

                              <circle
                                cx={
                                  sparklineDetail.rollingStdDevChart.lastPoint.x
                                }
                                cy={
                                  sparklineDetail.rollingStdDevChart.lastPoint.y
                                }
                                r="1.6"
                                fill={
                                  sparklineDetail.rollingStdDevChart
                                    .isCurrentlyAboveBaseline5m
                                    ? sparklineDetail.rollingStdDevChart
                                        .aboveThresholdStrokeHex
                                    : sparklineDetail.rollingStdDevChart
                                        .belowThresholdStrokeHex
                                }
                              />

                              {/* Local extrema (peaks/valleys) markers with small text labels showing exact latency values */}
                              {sparklineDetail.rollingStdDevChart.extremaMarkers.map(
                                (extrema) => (
                                  <g
                                    key={extrema.extremaIndex}
                                    data-testid={`council-3d-hud-rolling-sigma-extrema-${pId}-${extrema.extremaIndex}`}
                                    data-extrema-type={extrema.type}
                                    data-sample-index={extrema.sampleIndex}
                                    data-latency-ms={extrema.latencyMs}
                                    data-rolling-sigma-ms={
                                      extrema.rollingStdDevMs
                                    }
                                    className="pointer-events-none"
                                  >
                                    <title>{extrema.tooltipLabel}</title>
                                    <line
                                      x1={extrema.x}
                                      y1={extrema.y}
                                      x2={extrema.labelX}
                                      y2={extrema.labelY}
                                      stroke={extrema.colorHex}
                                      strokeOpacity="0.45"
                                      strokeWidth="0.35"
                                    />
                                    <circle
                                      cx={extrema.x}
                                      cy={extrema.y}
                                      r={
                                        extrema.isGlobalExtremum ? '1.35' : '1.1'
                                      }
                                      fill={extrema.colorHex}
                                      stroke="#080512"
                                      strokeWidth="0.35"
                                    />
                                    <g
                                      transform={`translate(${extrema.labelX}, ${extrema.labelY}) scale(0.62, 1)`}
                                    >
                                      <text
                                        data-testid={`council-3d-hud-rolling-sigma-extrema-label-${pId}-${extrema.extremaIndex}`}
                                        data-extrema-type={extrema.type}
                                        data-latency-ms={extrema.latencyMs}
                                        x="0"
                                        y="0"
                                        textAnchor={extrema.textAnchor}
                                        dominantBaseline="central"
                                        fill={extrema.colorHex}
                                        stroke="#080512"
                                        strokeWidth="1.2"
                                        paintOrder="stroke fill"
                                        fontSize="4.6"
                                        fontWeight="700"
                                        fontFamily="'JetBrains Mono', monospace"
                                      >
                                        {extrema.labelText}
                                      </text>
                                    </g>
                                  </g>
                                )
                              )}

                              {/* Vertical D3 Markers for Manual Latency Spike Injections aligned on Rolling σ(t) graph */}
                              {sparklineSpikeMarkers.map((marker) => (
                                <g
                                  key={marker.eventId}
                                  data-testid={`council-3d-hud-rolling-sigma-spike-marker-${pId}-${marker.eventIndex}`}
                                  data-spike-action={marker.action}
                                  data-spike-boost-ms={marker.boostMs}
                                  data-spike-time-label={marker.timeLabel}
                                  className="pointer-events-none"
                                >
                                  <title>{marker.tooltipText}</title>
                                  <line
                                    x1={marker.x}
                                    y1="0"
                                    x2={marker.x}
                                    y2="16"
                                    stroke={marker.colorHex}
                                    strokeOpacity="0.92"
                                    strokeDasharray={
                                      marker.action === 'injected' ? '1.8 1.1' : '1.1 1.1'
                                    }
                                    strokeWidth="1.05"
                                  />
                                  <polygon
                                    points={`${marker.x},0 ${marker.x - 1.7},2.1 ${marker.x},4.2 ${marker.x + 1.7},2.1`}
                                    fill={marker.colorHex}
                                    stroke="#080512"
                                    strokeWidth="0.35"
                                  />
                                </g>
                              ))}

                              {hoveredSparklinePoint &&
                                sparklineDetail.rollingStdDevChart.points[
                                  hoveredSparklinePoint.index
                                ] && (
                                  <g
                                    data-testid={`council-3d-hud-rolling-sigma-hover-marker-${pId}`}
                                    className="pointer-events-none"
                                  >
                                    <line
                                      x1={
                                        sparklineDetail.rollingStdDevChart
                                          .points[hoveredSparklinePoint.index].x
                                      }
                                      y1="0"
                                      x2={
                                        sparklineDetail.rollingStdDevChart
                                          .points[hoveredSparklinePoint.index].x
                                      }
                                      y2="16"
                                      stroke="#00F59B"
                                      strokeOpacity="0.7"
                                      strokeDasharray="1.2 1.2"
                                      strokeWidth="0.7"
                                    />
                                    <circle
                                      cx={
                                        sparklineDetail.rollingStdDevChart
                                          .points[hoveredSparklinePoint.index].x
                                      }
                                      cy={
                                        sparklineDetail.rollingStdDevChart
                                          .points[hoveredSparklinePoint.index].y
                                      }
                                      r="2.1"
                                      fill={
                                        sparklineDetail.rollingStdDevChart
                                          .points[hoveredSparklinePoint.index]
                                          .isAboveBaseline5m
                                          ? sparklineDetail.rollingStdDevChart
                                              .aboveThresholdStrokeHex
                                          : sparklineDetail.rollingStdDevChart
                                              .belowThresholdStrokeHex
                                      }
                                      stroke="#080512"
                                      strokeWidth="0.6"
                                    />
                                  </g>
                                )}

                              {sparklineDetail.rollingStdDevChart.points.map(
                                (sigmaPt) => (
                                  <circle
                                    key={sigmaPt.index}
                                    data-testid={`council-3d-hud-rolling-sigma-point-${pId}-${sigmaPt.index}`}
                                    data-point-index={sigmaPt.index}
                                    data-latency-ms={sigmaPt.latencyMs}
                                    data-rolling-sigma-ms={
                                      sigmaPt.rollingStdDevMs
                                    }
                                    data-above-5m-sigma={String(
                                      sigmaPt.isAboveBaseline5m
                                    )}
                                    data-regime-crossover={String(
                                      sigmaPt.isRegimeCrossover
                                    )}
                                    data-extrema-type={
                                      sigmaPt.extremaType ?? 'none'
                                    }
                                    cx={sigmaPt.x}
                                    cy={sigmaPt.y}
                                    r="2.8"
                                    fill="transparent"
                                    className="cursor-crosshair"
                                    onMouseEnter={() =>
                                      setHoveredSparklinePointByPersona(
                                        (prev) => ({
                                          ...prev,
                                          [pId]: sigmaPt.index,
                                        })
                                      )
                                    }
                                  >
                                    <title>{sigmaPt.tooltipLabel}</title>
                                  </circle>
                                )
                              )}
                            </svg>
                          </div>
                        </div>

                        <div
                          data-testid={`council-3d-hud-sparkline-volatility-strip-${pId}`}
                          className="flex items-center justify-between gap-0.5 pt-0.5 border-t border-[#8B5CF6]/20 text-[10px] leading-tight tabular-nums whitespace-nowrap"
                        >
                          <span className="inline-flex items-center gap-0.5 min-w-0 shrink-0">
                            <span
                              data-testid={`council-3d-hud-sparkline-vol-badge-${pId}`}
                              style={{ color: sparklineDetail.volatilityColorHex }}
                              className="font-bold shrink-0"
                            >
                              σ {sparklineDetail.volatilityStdDevMs}ms
                            </span>
                            <span
                              data-testid={`council-3d-hud-sparkline-vol-grade-badge-${pId}`}
                              data-volatility-grade={sparklineDetail.volatilityGrade}
                              data-stability-assessment={
                                sparklineDetail.volatilityStabilityAssessment
                              }
                              title={sparklineDetail.volatilityGradeTooltip}
                              style={{
                                color: sparklineDetail.volatilityColorHex,
                                backgroundColor: sparklineDetail.volatilityGradeBgHex,
                                borderColor: sparklineDetail.volatilityGradeBorderHex,
                              }}
                              className="px-0.5 py-0.05 rounded-[2px] border font-bold text-[10px] leading-tight uppercase tracking-tighter leading-tight shrink-0"
                            >
                              {sparklineDetail.volatilityGrade}
                            </span>
                            <button
                              type="button"
                              data-testid={`council-3d-hud-sparkline-vol-range-marker-${pId}`}
                              data-vol-band-visible={String(
                                sparklineDetail.showVolatilityBand
                              )}
                              data-baseline-5m-sigma-ms={
                                sparklineDetail.volatilityRangeBand.baseline5mStdDevMs
                              }
                              aria-pressed={sparklineDetail.showVolatilityBand}
                              title={sparklineDetail.volatilityRangeBand.tooltipText}
                              onClick={(e) => {
                                e.stopPropagation();
                                const toggleBandRes =
                                  togglePersonaSparklineVolatilityBand(
                                    personaSparklineVolBandVisible,
                                    pId
                                  );
                                setPersonaSparklineVolBandVisible(
                                  toggleBandRes.nextMap
                                );
                                setLastHudBatchFeedback(
                                  toggleBandRes.statusMessage
                                );
                              }}
                              className={`inline-flex items-center gap-0.5 px-0.5 py-0.05 rounded-[2px] border text-[10px] leading-tight font-semibold leading-tight shrink-0 cursor-pointer transition-colors ${
                                sparklineDetail.showVolatilityBand
                                  ? 'border-[#A855F7]/50 bg-[#A855F7]/15 text-[#D8B4FE] hover:border-[#C084FC]'
                                  : 'border-[#8B5CF6]/25 bg-[#120926]/50 text-[#6D5B97] line-through hover:text-[#C4B5FD]'
                              }`}
                            >
                              <span
                                aria-hidden="true"
                                className={`w-1 h-1.5 rounded-[1px] inline-block ${
                                  sparklineDetail.showVolatilityBand
                                    ? 'bg-[#A855F7]/45 border-y border-[#C084FC]/80'
                                    : 'bg-white/10 border-y border-white/25'
                                }`}
                              />
                              <span>
                                ±{sparklineDetail.volatilityRangeBand.baseline5mStdDevMs}ms
                              </span>
                            </button>
                          </span>
                          <span
                            data-testid={`council-3d-hud-sparkline-range-${pId}`}
                            className="text-[#E2E8F0] shrink-0"
                          >
                            {sparklineDetail.minLatencyMs}–{sparklineDetail.maxLatencyMs}ms
                          </span>
                        </div>
                        {sparklineDetail.volatilityShiftAlertActive &&
                          sparklineDetail.volatilityShiftAlert && (
                            <div
                              role="alert"
                              data-testid={`council-3d-hud-sparkline-vol-shift-alert-${pId}`}
                              data-shift-from={
                                sparklineDetail.volatilityShiftAlert.fromGrade
                              }
                              data-shift-to={
                                sparklineDetail.volatilityShiftAlert.toGrade
                              }
                              data-from-window={
                                sparklineDetail.volatilityShiftAlert
                                  .fromGranularity
                              }
                              data-to-window={
                                sparklineDetail.volatilityShiftAlert
                                  .toGranularity
                              }
                              title={
                                sparklineDetail.volatilityShiftAlert.alertMessage
                              }
                              className="flex items-center justify-between gap-0.5 px-1 py-0.5 rounded bg-[#FF3B5C]/25 border border-[#FF3B5C]/80 text-[#FFE4E8] text-[10px] leading-tight font-bold uppercase tracking-tighter tabular-nums"
                            >
                              <span className="truncate">
                                {sparklineDetail.volatilityShiftAlert.badgeLabel}{' '}
                                ({sparklineDetail.volatilityShiftAlert.fromGranularity}→
                                {sparklineDetail.volatilityShiftAlert.toGranularity})
                              </span>
                              <button
                                type="button"
                                data-testid={`council-3d-hud-sparkline-vol-shift-dismiss-${pId}`}
                                aria-label={`Dismiss ${pId} Low to High volatility shift alert`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSparklineAutoPlayShiftAlerts((prev) =>
                                    dismissSparklineAutoPlayVolatilityShiftAlert(
                                      prev,
                                      pId
                                    )
                                  );
                                }}
                                className="px-0.5 rounded hover:bg-[#FF3B5C]/40 text-[#FFE4E8] cursor-pointer shrink-0 leading-none"
                              >
                                ×
                              </button>
                            </div>
                          )}
                      </div>

                      {/* 15-Minute Predicted Latency Row (Projected from Sparkline Trend) */}
                      <div
                        data-testid={`council-3d-hud-predicted-15m-${pId}`}
                        data-predicted-ms={pred15m.predictedLatency15mMs}
                        data-projected-delta-ms={pred15m.projectedDelta15mMs}
                        data-threshold-ms={pred15m.thresholdMs}
                        data-will-exceed-threshold={String(pred15m.willExceedThreshold)}
                        data-highlight-latency={String(pred15m.highlightLatencyValue)}
                        data-predicted-status={pred15m.status}
                        title={pred15m.tooltipSummary}
                        style={
                          pred15m.willExceedThreshold
                            ? {
                                backgroundColor: pred15m.highlightBadgeBg,
                                borderColor: pred15m.highlightBorderHex,
                                boxShadow: pred15m.highlightGlowCss,
                              }
                            : undefined
                        }
                        className={`relative z-10 mt-0.5 px-1 py-0.5 rounded border flex items-center justify-between gap-0.5 text-[10px] leading-tight tabular-nums whitespace-nowrap transition-all ${
                          pred15m.willExceedThreshold
                            ? 'font-bold'
                            : 'bg-[#080512]/80 border-[#8B5CF6]/25 text-[#C4B5FD]'
                        }`}
                      >
                        <span className="text-[10px] leading-tight uppercase tracking-tight text-[#C4B5FD] shrink-0">
                          Pred 15m
                        </span>
                        <span
                          data-testid={`council-3d-hud-predicted-15m-value-${pId}`}
                          data-highlighted={String(pred15m.highlightLatencyValue)}
                          style={{ color: pred15m.highlightColorHex }}
                          className="font-bold shrink-0 text-right"
                        >
                          {pred15m.predictedLatency15mMs}ms (
                          {pred15m.projectedDelta15mMs > 0
                            ? `+${pred15m.projectedDelta15mMs}`
                            : pred15m.projectedDelta15mMs}
                          ms){pred15m.willExceedThreshold ? ' ⚠' : ''}
                        </span>
                      </div>

                      {compareFleetHud && (
                        <div
                          data-testid={`council-3d-hud-relative-sparkline-box-${pId}`}
                          className="relative z-10 mt-1 pt-1 border-t border-[#8B5CF6]/25 flex flex-col"
                        >
                          <div className="flex items-center justify-between gap-0.5 text-[10px] leading-tight tabular-nums">
                            <span className="text-[#C084FC] uppercase tracking-tight">
                              vs Fleet ({hudLatency.fleetAvgMs}ms)
                            </span>
                            <span
                              data-testid={`council-3d-hud-relative-delta-${pId}`}
                              className="font-bold shrink-0"
                              style={{ color: relStrokeColor }}
                            >
                              {pLat.relativeToFleetDeltaMs > 0
                                ? `+${pLat.relativeToFleetDeltaMs}`
                                : pLat.relativeToFleetDeltaMs}
                              ms
                            </span>
                          </div>
                          <svg
                            data-testid={`council-3d-hud-relative-sparkline-${pId}`}
                            viewBox="0 0 100 22"
                            preserveAspectRatio="none"
                            className="w-full h-3 mt-0.5 overflow-visible block"
                            aria-label={`${pId} latency trend relative to fleet average sparkline`}
                          >
                            <defs>
                              <linearGradient id={relGradId} x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%" stopColor={relStrokeColor} stopOpacity="0.28" />
                                <stop offset="100%" stopColor={relStrokeColor} stopOpacity="0.02" />
                              </linearGradient>
                            </defs>
                            <line
                              x1="0"
                              y1={pLat.relativeSparklineBaselineY}
                              x2="100"
                              y2={pLat.relativeSparklineBaselineY}
                              stroke="#C084FC"
                              strokeOpacity="0.55"
                              strokeDasharray="2 2"
                              strokeWidth="0.9"
                            />
                            <path d={pLat.relativeSparklineAreaPath} fill={`url(#${relGradId})`} />
                            <path
                              d={pLat.relativeSparklineLinePath}
                              fill="none"
                              stroke={relStrokeColor}
                              strokeWidth="1.5"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                            <circle
                              cx={pLat.relativeSparklineLastPoint.x}
                              cy={pLat.relativeSparklineLastPoint.y}
                              r="1.9"
                              fill={relStrokeColor}
                            />
                          </svg>
                        </div>
                      )}

                      <div className="relative z-10 mt-1 flex items-center gap-0.5">
                        <button
                          type="button"
                          data-testid={`council-3d-hud-1h-trend-btn-${pId}`}
                          aria-pressed={activeHud1hOverlayPersona === pId}
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveHud1hOverlayPersona((prev) =>
                              prev === pId ? null : pId
                            );
                          }}
                          title={`Open interactive 1-hour D3 historical latency trend overlay for ${pId}`}
                          className={`flex-1 px-1 py-0.5 rounded border text-[10px] leading-tight font-bold tracking-tight flex items-center justify-between gap-0.5 cursor-pointer transition-colors min-w-0 ${
                            activeHud1hOverlayPersona === pId
                              ? 'bg-[#00F59B]/20 border-[#00F59B] text-[#00F59B] shadow-[0_0_8px_rgba(0,245,155,0.3)]'
                              : 'bg-[#080512]/90 border-[#A855F7]/40 text-[#C4B5FD] hover:border-[#00F59B] hover:text-white'
                          }`}
                        >
                          <span className="truncate">📈 1h D3</span>
                          <span className="shrink-0">
                            {activeHud1hOverlayPersona === pId ? 'ON' : 'VIEW'}
                          </span>
                        </button>

                        <button
                          type="button"
                          data-testid={`council-3d-hud-bottom-quick-note-btn-${pId}`}
                          aria-label={`Inline quick note for ${pId}`}
                          aria-pressed={quickNoteDraft?.personaId === pId}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleToggleQuickNotePersona(pId);
                          }}
                          title={`Attach or edit a brief quick note on ${pId} directly from the HUD without opening the full Sticky Note Editor`}
                          className={`px-1 py-0.5 rounded border text-[10px] leading-tight font-bold tracking-tight shrink-0 cursor-pointer transition-colors ${
                            quickNoteDraft?.personaId === pId
                              ? 'bg-[#00F59B]/25 border-[#00F59B] text-[#00F59B]'
                              : 'bg-[#080512]/90 border-[#00F59B]/45 text-[#00F59B] hover:border-[#00F59B] hover:bg-[#00F59B]/15'
                          }`}
                        >
                          {stickyNote ? '✎Quick' : '+Quick'}
                        </button>

                        <button
                          type="button"
                          data-testid={`council-3d-hud-note-btn-${pId}`}
                          aria-label={
                            stickyNote
                              ? `Edit sticky note and label for ${pId}`
                              : `Add sticky note or color-coded label to ${pId}`
                          }
                          aria-pressed={activeStickyNotePersona === pId}
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveStickyNotePersona((prev) =>
                              prev === pId ? null : pId
                            );
                          }}
                          title={
                            stickyNote
                              ? `Sticky Note (${stickyNote.customLabelText}): "${stickyNote.noteText}" · Click to open full Sticky Note Editor`
                              : `Open full Sticky Note Editor for ${pId}`
                          }
                          style={
                            stickyMeta
                              ? {
                                  borderColor: stickyMeta.colorHex,
                                  backgroundColor: stickyMeta.bgHex,
                                  color: stickyMeta.textHex,
                                }
                              : undefined
                          }
                          className={`px-1 py-0.5 rounded border text-[10px] leading-tight font-bold tracking-tight shrink-0 cursor-pointer transition-colors ${
                            stickyMeta
                              ? 'hover:brightness-110'
                              : activeStickyNotePersona === pId
                                ? 'bg-[#A855F7]/25 border-[#A855F7] text-white'
                                : 'bg-[#080512]/90 border-[#A855F7]/40 text-[#C4B5FD] hover:border-[#F59E0B] hover:text-white'
                          }`}
                        >
                          {stickyNote ? '📌' : '+Note'}
                        </button>

                        <button
                          type="button"
                          data-testid={`council-3d-hud-persona-download-csv-btn-${pId}`}
                          data-persona-id={pId}
                          data-exported-filename={
                            exportedPersonaCsvByPersona[pId]?.filename || ''
                          }
                          data-exported-rows={
                            exportedPersonaCsvByPersona[pId]?.rowCount ?? 0
                          }
                          data-exported-status={
                            exportedPersonaCsvByPersona[pId]?.currentStatus ||
                            pLat.status
                          }
                          aria-label={`Download ${pId} persona-specific latency metrics CSV`}
                          onClick={(e) => {
                            e.stopPropagation();
                            const dlRes =
                              triggerIndividualPersonaLatencyCsvDownload({
                                personaId: pId,
                                config,
                                tickStep: hudTick,
                                simulateDegradedSpikes:
                                  hudSimulateDegradedSpikes,
                                personaSpikeBoostsMs: hudPersonaSpikeBoosts,
                              });
                            setExportedPersonaCsvByPersona((prev) => ({
                              ...prev,
                              [pId]: {
                                filename: dlRes.filename,
                                rowCount: dlRes.rowCount,
                                currentStatus: dlRes.currentStatus,
                                avg1hMs: dlRes.avg1hMs,
                              },
                            }));
                            setLastHudBatchFeedback(dlRes.statusMessage);
                          }}
                          title={`Download ${pId} persona-specific latency metrics as CSV (timestamp_iso, latency_ms, status=${pLat.status}, p95=${pLat.p95Ms}ms) for offline performance analysis`}
                          className={`px-1 py-0.5 rounded border text-[10px] leading-tight font-bold tracking-tight shrink-0 cursor-pointer transition-colors ${
                            exportedPersonaCsvByPersona[pId]
                              ? 'bg-[#00F59B]/25 border-[#00F59B] text-[#00F59B] shadow-[0_0_8px_rgba(0,245,155,0.28)]'
                              : 'bg-[#080512]/90 border-[#22D3EE]/50 text-[#22D3EE] hover:border-[#00F59B] hover:text-[#00F59B] hover:bg-[#00F59B]/15'
                          }`}
                        >
                          {exportedPersonaCsvByPersona[pId] ? '✓CSV' : '⬇CSV'}
                        </button>
                      </div>

                      {/* Persistent Sticky Note & Color-Coded Label Banner on Card (Framer Motion entrance & save-confirm pulse) */}
                      <AnimatePresence initial={false}>
                        {stickyNote && stickyMeta && stickyNote.pinnedToCard && (() => {
                          const activeConfirm = quickNoteSaveConfirmByPersona[pId];
                          const cardNoteMotion =
                            resolveCouncilPersonaQuickNoteMotionProps({
                              personaId: pId,
                              variant: 'saved-note-card',
                              labelId: stickyNote.labelId,
                              saveRevision: activeConfirm?.saveRevision ?? 0,
                              isConfirmingSave: Boolean(activeConfirm),
                            });
                          return (
                            <motion.div
                              key={cardNoteMotion.motionKey}
                              initial={cardNoteMotion.initial}
                              animate={cardNoteMotion.animate}
                              exit={cardNoteMotion.exit}
                              transition={cardNoteMotion.transition}
                              data-testid={`council-3d-hud-sticky-note-card-${pId}`}
                              data-motion-entrance="framer-spring"
                              data-motion-variant={cardNoteMotion.variant}
                              data-save-confirmed={String(Boolean(activeConfirm))}
                              data-sticky-label-id={stickyNote.labelId}
                              data-sticky-label-text={stickyNote.customLabelText}
                              onClick={(e) => {
                                e.stopPropagation();
                                setActiveStickyNotePersona(pId);
                              }}
                              title={`[${stickyNote.customLabelText}] ${stickyNote.noteText} (by ${stickyNote.authorTag}) · Click to edit`}
                              style={{
                                borderColor: activeConfirm
                                  ? '#00F59B'
                                  : stickyMeta.borderHex,
                                backgroundColor: stickyMeta.bgHex,
                                boxShadow:
                                  cardNoteMotion.confirmationGlowShadow !== 'none'
                                    ? cardNoteMotion.confirmationGlowShadow
                                    : undefined,
                              }}
                              className="relative z-10 mt-1 p-1 rounded border text-left space-y-0.5 cursor-pointer hover:brightness-110 transition-colors"
                            >
                              <div className="flex items-center justify-between gap-0.5">
                                <span
                                  data-testid={`council-3d-hud-sticky-label-chip-${pId}`}
                                  style={{
                                    color: stickyMeta.colorHex,
                                  }}
                                  className="text-[10px] leading-tight font-bold uppercase tracking-tight truncate"
                                >
                                  📌 {stickyNote.customLabelText}
                                </span>
                                <span className="inline-flex items-center gap-0.5 shrink-0">
                                  {stickyExpStatus?.hasExpiration && (
                                    <span
                                      data-testid={`council-3d-hud-sticky-note-exp-${pId}`}
                                      title={stickyExpStatus.detailText}
                                      className="px-0.5 rounded bg-[#080512]/80 border border-[#F59E0B]/55 text-[#FDE68A] text-[10px] leading-tight font-bold tabular-nums"
                                    >
                                      {stickyExpStatus.badgeText}
                                    </span>
                                  )}
                                  <button
                                    type="button"
                                    aria-label={`Remove sticky note from ${pId}`}
                                    data-testid={`council-3d-hud-sticky-note-delete-${pId}`}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleDeleteStickyAnnotation(pId);
                                    }}
                                    title={`Remove sticky note from ${pId}`}
                                    className="text-[10px] leading-tight text-[#E2E8F0]/75 hover:text-[#FF3B5C] font-bold leading-none px-0.5 cursor-pointer shrink-0"
                                  >
                                    ×
                                  </button>
                                </span>
                              </div>
                              <p
                                data-testid={`council-3d-hud-sticky-note-text-${pId}`}
                                style={{ color: stickyMeta.textHex }}
                                className="text-[10px] leading-tight leading-tight line-clamp-2 break-words"
                              >
                                {stickyNote.noteText}
                              </p>
                            </motion.div>
                          );
                        })()}
                      </AnimatePresence>
                        </>
                      )}

                      {/* Hover-Triggered Raw p50 / p90 / p99 Model Latency Tooltip */}
                      <div
                        role="tooltip"
                        data-testid={`council-3d-hud-tooltip-${pId}`}
                        className={`pointer-events-none absolute top-full mt-1.5 z-50 w-56 p-2.5 rounded-lg bg-[#080512]/98 border border-[#A855F7]/75 shadow-[0_12px_30px_rgba(0,0,0,0.92),0_0_16px_rgba(168,85,247,0.35)] backdrop-blur-md transition-all duration-150 font-mono-num text-left ${
                          pIdx >= 4 ? 'right-0' : 'left-0'
                        } ${
                          hoveredSparklinePoint || isComparingVsFleet || compareFleetHud
                            ? 'opacity-0 invisible -translate-y-1'
                            : isHovered && activeHud1hOverlayPersona !== pId
                              ? 'opacity-100 visible translate-y-0'
                              : 'opacity-0 invisible -translate-y-1 group-hover:opacity-100 group-hover:visible group-hover:translate-y-0 group-focus-within:opacity-100 group-focus-within:visible group-focus-within:translate-y-0'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1.5 pb-1.5 border-b border-[#8B5CF6]/25">
                          <span className="text-[10px] leading-tight font-bold text-white truncate">
                            {pId} · <span className="text-[#00F59B]">{pLat.modelBadge}</span>
                          </span>
                          <span
                            className="text-[10px] leading-tight font-bold px-1.5 py-0.5 rounded shrink-0"
                            style={{
                              color: pLat.statusColor,
                              backgroundColor: pLat.statusBadgeBg,
                            }}
                          >
                            {pLat.status}
                          </span>
                        </div>

                        <div className="text-[10px] leading-tight text-[#A78BFA] truncate mt-1">
                          Dim: {pLat.dimension}
                        </div>

                        {stickyNote && stickyMeta && (
                          <div
                            data-testid={`council-3d-hud-tooltip-sticky-note-${pId}`}
                            style={{
                              borderColor: stickyMeta.borderHex,
                              backgroundColor: stickyMeta.bgHex,
                            }}
                            className="mt-1 px-1.5 py-1 rounded border text-[10px] leading-tight space-y-0.5"
                          >
                            <div className="flex items-center justify-between gap-1 font-bold">
                              <span style={{ color: stickyMeta.colorHex }}>
                                📌 {stickyNote.customLabelText}
                              </span>
                              <span className="text-[10px] leading-tight text-[#C4B5FD]">
                                {stickyNote.authorTag}
                              </span>
                            </div>
                            <div
                              style={{ color: stickyMeta.textHex }}
                              className="leading-snug"
                            >
                              {stickyNote.noteText}
                            </div>
                          </div>
                        )}

                        <AnimatePresence initial={false}>
                          {flash.shouldFlash && (() => {
                            const tooltipFlashMotion =
                              resolveCriticalLatencyFlashBannerMotionProps({
                                personaId: pId,
                                severity: flash.severity,
                                exceededByMs: flash.exceededByMs,
                                index: pIdx,
                                variant: 'tooltip-alert',
                              });
                            return (
                              <motion.div
                                key={tooltipFlashMotion.motionKey}
                                initial={tooltipFlashMotion.initial}
                                animate={tooltipFlashMotion.animate}
                                exit={tooltipFlashMotion.exit}
                                transition={tooltipFlashMotion.transition}
                                data-testid={`council-3d-hud-tooltip-flash-alert-${pId}`}
                                data-motion-entrance="framer-spring"
                                data-flash-severity={flash.severity}
                                className="mt-1 px-1.5 py-0.5 rounded border text-[10px] leading-tight font-bold tabular-nums"
                                style={{
                                  color: flash.flashColorHex,
                                  borderColor: flash.flashBorderHex,
                                  backgroundColor: flash.flashBadgeBg,
                                  boxShadow:
                                    tooltipFlashMotion.attentionGlowShadow,
                                }}
                              >
                                ⚡ {flash.flashDetailText}
                              </motion.div>
                            );
                          })()}
                        </AnimatePresence>

                        <div
                          data-testid={`council-3d-hud-tooltip-predicted-15m-${pId}`}
                          className="mt-1 px-1.5 py-1 rounded border text-[10px] leading-tight tabular-nums space-y-0.5"
                          style={{
                            backgroundColor: pred15m.willExceedThreshold
                              ? pred15m.highlightBadgeBg
                              : '#120926',
                            borderColor: pred15m.willExceedThreshold
                              ? pred15m.highlightBorderHex
                              : 'rgba(139, 92, 246, 0.35)',
                          }}
                        >
                          <div className="flex items-center justify-between gap-1 font-bold">
                            <span className="text-[#C084FC] uppercase">Predicted Latency (15m)</span>
                            <span style={{ color: pred15m.highlightColorHex }}>
                              {pred15m.predictedLatency15mMs}ms ({pred15m.formattedDelta15m})
                            </span>
                          </div>
                          <div className="flex items-center justify-between text-[#E2E8F0]">
                            <span>Slope {pred15m.slopeMsPer5m >= 0 ? `+${pred15m.slopeMsPer5m}` : pred15m.slopeMsPer5m}ms/5m</span>
                            <span style={{ color: pred15m.highlightColorHex }}>
                              {pred15m.willExceedThreshold
                                ? `⚠ Exceeds ${pred15m.thresholdMs}ms (+${pred15m.projectedExceededByMs}ms)`
                                : `≤ ${pred15m.thresholdMs}ms OK`}
                            </span>
                          </div>
                        </div>

                        <div
                          data-testid={`council-3d-hud-tooltip-anomaly-${pId}`}
                          className="mt-1 px-1.5 py-1 rounded bg-[#120926] border border-[#8B5CF6]/35 text-[10px] leading-tight tabular-nums space-y-0.5"
                        >
                          <div className="flex items-center justify-between gap-1 font-bold">
                            <span className="text-[#C084FC] uppercase">Rolling σ Analysis</span>
                            <span style={{ color: anomaly.colorHex }}>
                              {anomaly.badgeLabel} ({anomaly.zScoreSigma >= 0 ? `+${anomaly.zScoreSigma}` : anomaly.zScoreSigma}σ)
                            </span>
                          </div>
                          <div className="flex items-center justify-between text-[#E2E8F0]">
                            <span>μ {anomaly.rollingMeanMs}ms · σ ±{anomaly.rollingStdDevMs}ms</span>
                            <span>Δ² {anomaly.nonLinearAccelerationMs >= 0 ? `+${anomaly.nonLinearAccelerationMs}` : anomaly.nonLinearAccelerationMs}ms</span>
                          </div>
                        </div>

                        <div className="mt-1.5 space-y-1">
                          <div className="text-[10px] leading-tight uppercase tracking-wide text-[#C084FC] font-bold">
                            Raw Model Latency Percentiles
                          </div>

                          {/* p50 */}
                          <div className="space-y-0.5">
                            <div className="flex items-center justify-between text-[10px] leading-tight tabular-nums">
                              <span className="text-[#E2E8F0]">p50 (Median)</span>
                              <strong
                                data-testid={`council-3d-hud-tooltip-p50-${pId}`}
                                className="text-[#00F59B] font-bold"
                              >
                                {pLat.p50Ms}ms
                              </strong>
                            </div>
                            <div className="w-full h-1 rounded-full bg-[#1E1136] overflow-hidden">
                              <div
                                className="h-full rounded-full bg-[#00F59B]"
                                style={{ width: `${p50BarPct}%` }}
                              />
                            </div>
                          </div>

                          {/* p90 */}
                          <div className="space-y-0.5">
                            <div className="flex items-center justify-between text-[10px] leading-tight tabular-nums">
                              <span className="text-[#E2E8F0]">p90 (90th Pct)</span>
                              <strong
                                data-testid={`council-3d-hud-tooltip-p90-${pId}`}
                                className="text-[#22D3EE] font-bold"
                              >
                                {pLat.p90Ms}ms
                              </strong>
                            </div>
                            <div className="w-full h-1 rounded-full bg-[#1E1136] overflow-hidden">
                              <div
                                className="h-full rounded-full bg-[#22D3EE]"
                                style={{ width: `${p90BarPct}%` }}
                              />
                            </div>
                          </div>

                          {/* p99 */}
                          <div className="space-y-0.5">
                            <div className="flex items-center justify-between text-[10px] leading-tight tabular-nums">
                              <span className="text-[#E2E8F0]">p99 (Tail Max)</span>
                              <strong
                                data-testid={`council-3d-hud-tooltip-p99-${pId}`}
                                className="text-[#F59E0B] font-bold"
                              >
                                {pLat.p99Ms}ms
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

                        <div className="mt-1.5 pt-1 border-t border-[#8B5CF6]/20 flex items-center justify-between text-[10px] leading-tight text-[#A78BFA]/90 tabular-nums">
                          <motion.span
                            key={`${latencyValuePulse.motionKey}-tooltip-live`}
                            animate={latencyValuePulse.animate}
                            transition={latencyValuePulse.transition}
                            data-testid={`council-3d-hud-tooltip-live-latency-${pId}`}
                            data-latency-pulse-active={String(
                              latencyValuePulse.pulseActive
                            )}
                            className={`inline-block origin-left ${
                              flash.shouldFlash
                                ? flash.severity === 'critical-flash'
                                  ? 'text-[#FF3B5C] font-bold'
                                  : 'text-[#FDE68A] font-bold'
                                : ''
                            }`}
                          >
                            Live: {pLat.currentLatencyMs}ms
                          </motion.span>
                          <span>p95: {pLat.p95Ms}ms</span>
                          <span className="text-[#C4B5FD]">
                            Δ{pLat.p99Ms - pLat.p50Ms}ms
                          </span>
                        </div>
                      </div>
                    </CouncilHudPill3DTiltCard>
                    </motion.div>
                  );
                };

                const stickySummary = summarizeCouncilPersonaStickyAnnotations(
                  personaStickyAnnotations
                );
                const selectedTelemetrySummary =
                  buildCouncilSelectedPersonasLatencyAndCostSummary({
                    selectedIds: selectionSummary.selectedIds,
                    config,
                    latencySnapshot: hudLatency,
                  });

                const councilOverlayStatus =
                  agentHubHudVisibility.panels.councilLiveOverlay;
                const isCouncilOverlayHidden =
                  agentHubHudVisibility.cleanViewHideAllHud ||
                  councilOverlayStatus === 'closed';
                const isCouncilOverlayMinimized =
                  councilOverlayStatus === 'minimized';

                return (
                  <div
                    data-testid="council-3d-routing-hud"
                    data-panel-visibility={
                      isCouncilOverlayHidden ? 'closed' : councilOverlayStatus
                    }
                    data-view-layout={hudViewLayout}
                    data-density-mode={hudCompactModel.densityMode}
                    data-compact-mode={String(hudCompactModel.isCompactMode)}
                    data-model-group-count={groupedHud.groupCount}
                    data-sort-mode={hudSortMode}
                    data-hide-throttled={String(hudStatusFilter.hideThrottled)}
                    data-hide-error={String(hudStatusFilter.hideError)}
                    data-active-only-filter={String(filteredHud.isActiveOnlyFilter)}
                    data-visible-personas={filteredHud.visibleCount}
                    data-hidden-personas={filteredHud.hiddenCount}
                    data-selected-count={selectionSummary.selectedCount}
                    data-selected-personas={selectionSummary.selectedIds.join(',')}
                    data-last-shortcut-key={lastHudShortcutKey || ''}
                    data-latency-threshold-ms={hudLatency.latencyThresholdMs}
                    data-flashing-count={hudLatency.flashingCount}
                    data-flashing-personas={hudLatency.flashingPersonaIds.join(',')}
                    data-anomaly-alert-enabled={String(
                      Boolean(config.latencyAnomalyAlertEnabled)
                    )}
                    data-anomaly-auto-pause={String(
                      config.latencyAnomalyAutoPause ?? true
                    )}
                    data-anomaly-zscore-threshold={
                      hudLatency.anomalySummary.zScoreThresholdSigma
                    }
                    data-anomaly-sensitivity-tier={
                      hudLatency.anomalySummary.sensitivityTier
                    }
                    data-anomaly-flagged-count={hudLatency.anomalySummary.anomalousCount}
                    data-anomaly-flagged-personas={hudLatency.anomalySummary.flaggedPersonaIds.join(
                      ','
                    )}
                    data-anomaly-autopaused-count={
                      hudLatency.anomalySummary.autoPausedCount
                    }
                    data-anomaly-autopaused-personas={hudLatency.anomalySummary.autoPausedPersonaIds.join(
                      ','
                    )}
                    data-annotated-personas-count={stickySummary.totalAnnotatedCount}
                    data-annotated-personas={stickySummary.annotatedPersonaIds.join(',')}
                    data-critical-flash-sound-enabled={String(
                      criticalFlashSoundEnabled
                    )}
                    data-critical-flash-count={
                      criticalPulseDetection.activeCriticalPersonaIds.length
                    }
                    data-critical-flash-personas={criticalPulseDetection.activeCriticalPersonaIds.join(
                      ','
                    )}
                    data-critical-pulse-trigger-count={criticalPulseTriggerCount}
                    data-last-critical-pulse-persona={
                      activeOrLastCriticalPulse?.personaId || ''
                    }
                    data-last-critical-pulse-hz={
                      activeOrLastCriticalPulse
                        ? `${activeOrLastCriticalPulse.startFreqHz}->${activeOrLastCriticalPulse.endFreqHz}`
                        : ''
                    }
                    data-exported-csv-filename={exportedHudCsvMeta?.filename || ''}
                    data-exported-csv-rows={exportedHudCsvMeta?.rowCount || 0}
                    data-exported-csv-personas={
                      exportedHudCsvMeta?.personaCount || 0
                    }
                    data-exported-selected-latency-json-filename={
                      exportedSelectedLatencyJsonMeta?.filename || ''
                    }
                    data-exported-selected-latency-json-personas={
                      exportedSelectedLatencyJsonMeta?.personaCount || 0
                    }
                    data-exported-selected-latency-json-samples={
                      exportedSelectedLatencyJsonMeta?.totalSampleCount || 0
                    }
                    data-exported-notes-json-filename={
                      exportedNotesJsonMeta?.filename || ''
                    }
                    data-exported-notes-json-count={
                      exportedNotesJsonMeta?.annotatedCount ?? 0
                    }
                    data-name-filter-query={filteredHud.nameQuery}
                    style={{
                      transition: 'all 220ms cubic-bezier(0.16, 1, 0.3, 1)',
                    }}
                    className={`krypt-card hidden lg:flex flex-col items-end gap-1.5 px-3 py-2 absolute right-4 top-13 z-30 font-mono-num text-[10px] !bg-[#0D071E]/95 shadow-2xl ${
                      isCouncilOverlayHidden
                        ? 'opacity-0 pointer-events-none translate-y-2 max-h-0 overflow-hidden !py-0 !border-0'
                        : isCouncilOverlayMinimized
                          ? 'pointer-events-auto w-auto max-w-[640px]'
                          : 'pointer-events-auto w-full max-w-[930px]'
                    }`}
                  >
                    <div className="w-full flex flex-wrap items-center justify-between gap-2 border-b border-[#8B5CF6]/20 pb-1">
                      <div className="flex items-center gap-1.5 whitespace-nowrap min-w-0">
                        <button
                          type="button"
                          data-testid="council-3d-hud-minimize-btn"
                          title={
                            isCouncilOverlayMinimized
                              ? 'Expand Council Live Overlay Table'
                              : 'Minimize Council Live Overlay Table to view 3D Council unobstructed'
                          }
                          onClick={() =>
                            setAgentHubHudVisibility((prev) =>
                              setAgentHubPanelVisibility(
                                prev,
                                'councilLiveOverlay',
                                prev.panels.councilLiveOverlay === 'minimized'
                                  ? 'open'
                                  : 'minimized'
                              )
                            )
                          }
                          className="px-1.5 py-0.5 rounded bg-[#00F59B]/15 border border-[#00F59B]/50 text-[#00F59B] hover:bg-[#00F59B]/25 text-[10px] leading-tight font-bold cursor-pointer"
                        >
                          {isCouncilOverlayMinimized
                            ? '+ Expand Council Table'
                            : '— Minimize'}
                        </button>
                        <button
                          type="button"
                          data-testid="council-3d-hud-close-btn"
                          title="Close Council Live Overlay Table (reopen from bottom-right HUD Dock)"
                          onClick={() =>
                            setAgentHubHudVisibility((prev) =>
                              setAgentHubPanelVisibility(
                                prev,
                                'councilLiveOverlay',
                                'closed'
                              )
                            )
                          }
                          className="px-1.5 py-0.5 rounded bg-[#120926] border border-[#FF3B5C]/45 text-[#FF3B5C] hover:bg-[#FF3B5C]/20 text-[10px] leading-tight font-bold cursor-pointer"
                        >
                          ✕
                        </button>
                        <span className="text-[#A78BFA] font-bold uppercase tracking-wide text-[10px] leading-tight truncate">
                          Council Routing ({getCouncilModelShortName(config.activeCouncilModel)})
                        </span>
                        <span
                          data-testid="council-3d-hud-active-model-latency"
                          className="text-[10px] leading-tight text-[#A78BFA]/75 tabular-nums shrink-0"
                        >
                          {hudLatency.activeModelMetric.currentLatencyMs}ms eval · fleet avg {hudLatency.fleetAvgMs}ms
                        </span>
                        <button
                          type="button"
                          data-testid="council-3d-hud-spike-sim-toggle"
                          aria-pressed={hudSimulateDegradedSpikes || hudLatency.flashingCount > 0}
                          onClick={() => {
                            const nextSim = !hudSimulateDegradedSpikes;
                            setHudSimulateDegradedSpikes(nextSim);
                            setHudPersonaSpikeBoosts({});
                            if (config.latencyAnomalyAlertEnabled) {
                              const synced = syncCouncilLatencyAnomalyAutoPause(
                                config,
                                hudTick,
                                {
                                  simulateDegradedSpikes: nextSim,
                                  personaSpikeBoostsMs: {},
                                }
                              );
                              if (synced.didMutate) {
                                setConfig(synced.nextConfig);
                              }
                            }
                          }}
                          title={`Latency Flash Alert Threshold: >${hudLatency.latencyThresholdMs}ms. Click to toggle degraded latency spike simulation (${hudLatency.flashingPersonaIds.join(', ') || 'None'})`}
                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] leading-tight font-bold tabular-nums shrink-0 cursor-pointer transition-all ${
                            hudLatency.flashingCount > 0
                              ? 'bg-[#FF3B5C]/20 border-[#FF3B5C] text-[#FF3B5C] shadow-[0_0_10px_rgba(255,59,92,0.35)]'
                              : 'bg-[#120926] border-[#8B5CF6]/45 text-[#C4B5FD] hover:border-[#00F59B]'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                              hudLatency.flashingCount > 0
                                ? 'bg-[#FF3B5C] animate-ping'
                                : 'bg-[#00F59B]'
                            }`}
                          />
                          <span>
                            {hudLatency.flashingCount > 0
                              ? `⚡ >${hudLatency.latencyThresholdMs}ms Flash (${hudLatency.flashingCount})`
                              : `⚡ >${hudLatency.latencyThresholdMs}ms OK`}
                          </span>
                        </button>
                        <div
                          data-testid="council-3d-hud-critical-flash-sound-group"
                          className="inline-flex items-center rounded border border-[#FF3B5C]/55 bg-[#120926] overflow-hidden shrink-0"
                        >
                          <button
                            type="button"
                            data-testid="council-3d-hud-critical-flash-sound-toggle"
                            aria-pressed={criticalFlashSoundEnabled}
                            onClick={() => {
                              const nextEnabled = !criticalFlashSoundEnabled;
                              setCriticalFlashSoundEnabled(nextEnabled);
                              setLastHudBatchFeedback(
                                nextEnabled
                                  ? '🔊 Critical Flash low-frequency pulse sound trigger: ARMED'
                                  : '🔇 Critical Flash low-frequency pulse sound trigger: MUTED'
                              );
                            }}
                            title="Toggle low-frequency audio pulse notification when a persona experiences a Critical Flash latency event"
                            className={`inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] leading-tight font-bold tabular-nums cursor-pointer transition-all ${
                              criticalFlashSoundEnabled
                                ? criticalPulseDetection.activeCriticalPersonaIds.length > 0
                                  ? 'bg-[#FF3B5C]/25 text-[#FFE4E8]'
                                  : 'bg-[#00F59B]/15 text-[#00F59B]'
                                : 'bg-[#0C071A] text-[#A78BFA]/60 line-through'
                            }`}
                          >
                            <span>
                              {criticalFlashSoundEnabled ? '🔊' : '🔇'} Critical Pulse
                              {activeOrLastCriticalPulse
                                ? ` (${activeOrLastCriticalPulse.startFreqHz}Hz→${activeOrLastCriticalPulse.endFreqHz}Hz)`
                                : ''}
                            </span>
                          </button>
                          <button
                            type="button"
                            data-testid="council-3d-hud-critical-flash-pulse-test-btn"
                            onClick={() => handleTriggerCriticalFlashPulse()}
                            title="Synthesize and audition the Critical Flash low-frequency pulse immediately"
                            className="px-1.5 py-0.5 border-l border-[#FF3B5C]/40 bg-[#FF3B5C]/15 hover:bg-[#FF3B5C]/30 text-[#FFE4E8] text-[10px] leading-tight font-bold tabular-nums cursor-pointer transition-colors"
                          >
                            ⚡ Pulse ({criticalPulseTriggerCount})
                          </button>
                        </div>
                        <button
                          type="button"
                          data-testid="council-3d-hud-anomaly-alert-toggle"
                          aria-pressed={Boolean(config.latencyAnomalyAlertEnabled)}
                          onClick={handleToggleHudAnomalyAlert}
                          title={`Toggle 'Latency Anomaly Alert' (Z-Score Threshold ≥${hudLatency.anomalySummary.zScoreThresholdSigma.toFixed(1)}σ · ${hudLatency.anomalySummary.sensitivityLabel}): identifies erratic latency spikes via rolling statistical standard deviation (σ) analysis and automatically pauses or flags anomalous personas`}
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] leading-tight font-bold tabular-nums shrink-0 whitespace-nowrap cursor-pointer transition-all ${
                            config.latencyAnomalyAlertEnabled
                              ? hudLatency.anomalySummary.anomalousCount > 0
                                ? 'bg-[#FF3B5C]/25 border-[#FF3B5C] text-[#FFE4E8] shadow-[0_0_12px_rgba(255,59,92,0.45)]'
                                : 'bg-[#00F59B]/20 border-[#00F59B] text-[#00F59B] shadow-[0_0_10px_rgba(0,245,155,0.3)]'
                              : 'bg-[#120926] border-[#A855F7]/55 text-[#E9D5FF] hover:border-[#00F59B]'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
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
                                ? `Latency Anomaly Alert: ON (${hudLatency.anomalySummary.autoPausedCount} Paused · ≥${hudLatency.anomalySummary.zScoreThresholdSigma.toFixed(1)}σ)`
                                : `Latency Anomaly Alert: ON (${hudLatency.anomalySummary.anomalousCount} Flagged · ≥${hudLatency.anomalySummary.zScoreThresholdSigma.toFixed(1)}σ)`
                              : `Latency Anomaly Alert (${hudLatency.anomalySummary.anomalousCount} σ · ≥${hudLatency.anomalySummary.zScoreThresholdSigma.toFixed(1)}σ)`}
                          </span>
                        </button>
                        <button
                          type="button"
                          data-testid="council-3d-hud-latency-distribution-toggle"
                          aria-pressed={showHudLatencyDistribution}
                          onClick={() =>
                            setShowHudLatencyDistribution((prev) => !prev)
                          }
                          title="Toggle live D3 Latency Distribution histogram across all active Council personas to identify outliers"
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] leading-tight font-bold tabular-nums shrink-0 whitespace-nowrap cursor-pointer transition-all ${
                            showHudLatencyDistribution
                              ? 'bg-[#00F59B]/20 border-[#00F59B] text-[#00F59B] shadow-[0_0_8px_rgba(0,245,155,0.28)]'
                              : 'bg-[#120926] border-[#A855F7]/55 text-[#E9D5FF] hover:border-[#00F59B]'
                          }`}
                        >
                          <span>
                            Latency Distribution ({hudLatency.latencyDistribution.outlierCount} Outliers)
                          </span>
                        </button>
                        <button
                          type="button"
                          data-testid="council-3d-hud-sigma-correlation-toggle"
                          aria-pressed={showHudRollingSigmaCorrelation}
                          onClick={() =>
                            setShowHudRollingSigmaCorrelation((prev) => !prev)
                          }
                          title="Toggle 15-Minute Cross-Persona Rolling σ(t) Correlation D3 Heatmap to identify system-wide vs. persona-specific volatility events"
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] leading-tight font-bold tabular-nums shrink-0 whitespace-nowrap cursor-pointer transition-all ${
                            showHudRollingSigmaCorrelation
                              ? 'bg-[#00F59B]/20 border-[#00F59B] text-[#00F59B] shadow-[0_0_8px_rgba(0,245,155,0.28)]'
                              : 'bg-[#120926] border-[#A855F7]/55 text-[#E9D5FF] hover:border-[#00F59B]'
                          }`}
                        >
                          <span>15m σ Correlation Heatmap</span>
                        </button>
                        {filteredHud.isFilteringActive && (
                          <span
                            data-testid="council-3d-hud-filter-summary"
                            className="px-1.5 py-0.5 rounded bg-[#00F59B]/15 border border-[#00F59B]/45 text-[#00F59B] text-[10px] leading-tight font-bold tabular-nums shrink-0"
                          >
                            {filteredHud.filterSummaryLabel}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <div
                          data-testid="council-3d-hud-name-filter-wrapper"
                          className="relative inline-flex items-center rounded bg-[#080512] border border-[#A855F7]/50 focus-within:border-[#00F59B] focus-within:shadow-[0_0_8px_rgba(0,245,155,0.28)] transition-all"
                        >
                          <span
                            aria-hidden="true"
                            className="pl-1.5 pr-1 text-[10px] leading-tight text-[#A78BFA] select-none"
                          >
                            ⌕
                          </span>
                          <input
                            type="text"
                            data-testid="council-3d-hud-name-filter-input"
                            aria-label="Filter visible Council personas by name"
                            value={hudNameFilterQuery}
                            onChange={(e) => setHudNameFilterQuery(e.target.value)}
                            placeholder="Filter persona..."
                            className="w-28 bg-transparent py-0.5 pr-4 text-[10px] leading-tight text-[#F8FAFC] placeholder-[#A78BFA]/55 focus:outline-none tabular-nums"
                          />
                          {hudNameFilterQuery.trim().length > 0 && (
                            <button
                              type="button"
                              data-testid="council-3d-hud-name-filter-clear"
                              aria-label="Clear persona name filter"
                              onClick={() => setHudNameFilterQuery('')}
                              title="Clear persona name filter"
                              className="absolute right-1 top-1/2 -translate-y-1/2 text-[10px] leading-tight text-[#A78BFA] hover:text-[#00F59B] cursor-pointer px-0.5 leading-none"
                            >
                              ×
                            </button>
                          )}
                        </div>
                        <div
                          data-testid="council-3d-hud-model-family-toggle-group"
                          data-active-model-family={
                            hudModelFamilyToggle.activeFamily
                          }
                          className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded bg-[#080512] border border-[#A855F7]/50 text-[10px] leading-tight tabular-nums shrink-0"
                        >
                          <button
                            type="button"
                            data-testid="council-3d-hud-model-family-toggle-btn"
                            data-model-family={
                              hudModelFamilyToggle.activeFamily
                            }
                            data-matching-count={
                              hudModelFamilyToggle.activeSpec.matchingCount
                            }
                            data-visible-count={filteredHud.visibleCount}
                            aria-label={`Cycle Model Family filter (currently ${hudModelFamilyToggle.activeSpec.shortLabel})`}
                            title="Cycle Model Family filter: All Models → Claude Only → GPT Only → DeepSeek/Llama"
                            onClick={() => {
                              const nextFamily =
                                getNextCouncilHudModelFamilyFilter(
                                  hudModelFilter
                                );
                              handleSelectHudModelFamily(nextFamily);
                            }}
                            className={`px-1.5 py-0.5 rounded border font-bold text-[10px] leading-tight cursor-pointer transition-colors whitespace-nowrap ${
                              hudModelFamilyToggle.activeFamily !== 'ALL'
                                ? 'bg-[#00F59B]/20 border-[#00F59B] text-[#00F59B] shadow-[0_0_8px_rgba(0,245,155,0.25)]'
                                : 'bg-[#120926] border-[#8B5CF6]/55 text-[#E9D5FF] hover:border-[#00F59B] hover:text-white'
                            }`}
                          >
                            {hudModelFamilyToggle.activeSpec.badgeLabel}
                          </button>
                          <div
                            role="group"
                            aria-label="Model Family Quick Switch"
                            className="inline-flex items-center gap-0.5 pl-0.5"
                          >
                            {hudModelFamilyToggle.specs.map((spec) => (
                              <button
                                key={spec.filterValue}
                                type="button"
                                data-testid={`council-3d-hud-model-family-pill-${spec.filterValue}`}
                                data-model-family={spec.filterValue}
                                data-matching-count={spec.matchingCount}
                                aria-pressed={spec.isActive}
                                onClick={() =>
                                  handleSelectHudModelFamily(spec.filterValue)
                                }
                                title={`Show ${spec.shortLabel} (${spec.matchingCount} Council persona${
                                  spec.matchingCount === 1 ? '' : 's'
                                })`}
                                className={`px-1 py-0.5 rounded text-[10px] leading-tight font-bold cursor-pointer transition-colors whitespace-nowrap ${
                                  spec.isActive
                                    ? 'bg-[#A855F7] text-white'
                                    : 'text-[#C4B5FD] hover:text-white hover:bg-[#1E103A]'
                                }`}
                              >
                                {spec.pillLabel} ({spec.matchingCount})
                              </button>
                            ))}
                          </div>
                        </div>
                        <div
                          data-testid="council-3d-hud-model-filter-wrapper"
                          data-active-model-filter={filteredHud.modelFilter}
                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] leading-tight tabular-nums transition-all ${
                            filteredHud.isModelFilterActive
                              ? 'bg-[#00F59B]/15 border-[#00F59B] text-[#00F59B] shadow-[0_0_8px_rgba(0,245,155,0.25)]'
                              : 'bg-[#080512] border-[#A855F7]/50 text-[#E9D5FF] hover:border-[#00F59B]'
                          }`}
                        >
                          <label
                            htmlFor="council-3d-hud-model-filter-select"
                            className="font-bold uppercase tracking-wide text-[10px] leading-tight text-[#C4B5FD] select-none shrink-0"
                          >
                            Model:
                          </label>
                          <select
                            id="council-3d-hud-model-filter-select"
                            data-testid="council-3d-hud-model-filter-select"
                            aria-label="Filter Council personas by LLM model"
                            value={hudModelFilter}
                            onChange={(e) => {
                              const nextVal = e.target.value;
                              setHudModelFilter(nextVal);
                              const nextRes = filterCouncilHudPersonas(
                                sortedPersonas,
                                hudStatusFilter,
                                hudNameFilterQuery,
                                nextVal
                              );
                              setLastHudBatchFeedback(
                                nextRes.isModelFilterActive
                                  ? `Model Filter: Isolated ${nextRes.modelFilterLabel} (${nextRes.visibleCount}/${nextRes.totalCount} personas · ${nextRes.formattedModelDiscrepancy || ''})`
                                  : `Model Filter: Showing All ${nextRes.totalCount} Council personas across all LLM models`
                              );
                            }}
                            title="Isolate Council personas by LLM model family (Claude, GPT, DeepSeek/Llama) or specific routed LLM to analyze cross-model latency discrepancies"
                            className="bg-[#080512] text-[#F8FAFC] font-semibold text-[10px] leading-tight focus:outline-none cursor-pointer pr-1 tabular-nums"
                          >
                            {hudModelFilterOptions.map((opt) => (
                              <option
                                key={opt.value}
                                value={opt.value}
                                data-testid={`council-3d-hud-model-filter-option-${opt.value}`}
                                className="bg-[#080512] text-[#F8FAFC]"
                              >
                                {opt.label}
                              </option>
                            ))}
                          </select>
                          {filteredHud.isModelFilterActive &&
                            filteredHud.formattedModelDiscrepancy && (
                              <span
                                data-testid="council-3d-hud-model-discrepancy-badge"
                                data-isolated-avg-ms={
                                  filteredHud.isolatedModelAvgLatencyMs ?? ''
                                }
                                data-delta-vs-fleet-ms={
                                  filteredHud.isolatedModelDeltaVsFleetMs ?? ''
                                }
                                title={`Cross-model latency discrepancy for ${filteredHud.modelFilterLabel}: ${filteredHud.formattedModelDiscrepancy}`}
                                className={`px-1 py-0.1 rounded text-[10px] leading-tight font-bold shrink-0 ${
                                  (filteredHud.isolatedModelDeltaVsFleetMs ?? 0) <= 0
                                    ? 'bg-[#00F59B]/20 text-[#00F59B]'
                                    : 'bg-[#F59E0B]/25 text-[#FDE68A]'
                                }`}
                              >
                                {filteredHud.formattedModelDiscrepancy}
                              </span>
                            )}
                          {filteredHud.isModelFilterActive && (
                            <button
                              type="button"
                              data-testid="council-3d-hud-model-filter-clear"
                              aria-label="Clear LLM model filter"
                              onClick={() =>
                                setHudModelFilter(DEFAULT_COUNCIL_HUD_MODEL_FILTER)
                              }
                              title="Reset LLM model filter to All Models"
                              className="text-[10px] leading-tight text-[#00F59B] hover:text-white cursor-pointer px-0.5 leading-none font-bold"
                            >
                              ×
                            </button>
                          )}
                        </div>
                        <div
                          data-testid="council-3d-hud-status-legend"
                          className="flex items-center gap-1.5 px-2 py-0.5 rounded bg-[#080512] border border-[#8B5CF6]/30 text-[10px] leading-tight tabular-nums whitespace-nowrap"
                        >
                          <span className="inline-flex items-center gap-1 text-[#00F59B] whitespace-nowrap">
                            <span
                              className="w-1.5 h-1.5 rounded-full shrink-0"
                              style={{
                                backgroundColor: '#00F59B',
                                boxShadow:
                                  '0 0 8px rgba(0, 245, 155, 0.85), 0 0 12px rgba(0, 245, 155, 0.4)',
                              }}
                            />
                            Active ({hudLatency.statusCounts.Active})
                          </span>
                          <button
                            type="button"
                            data-testid="council-3d-hud-filter-throttled"
                            aria-pressed={hudStatusFilter.hideThrottled}
                            onClick={() =>
                              setHudStatusFilter((prev) =>
                                toggleCouncilHudFilterStatus(prev, 'Throttled')
                              )
                            }
                            title={
                              hudStatusFilter.hideThrottled
                                ? 'Throttled personas are hidden. Click to show Throttled personas.'
                                : 'Click to hide Throttled personas and reduce visual clutter.'
                            }
                            className={`inline-flex items-center gap-1 px-1.5 py-0.2 rounded border cursor-pointer transition-all whitespace-nowrap ${
                              hudStatusFilter.hideThrottled
                                ? 'bg-[#F59E0B]/10 border-[#F59E0B]/60 text-[#F59E0B]/60 line-through'
                                : 'bg-transparent border-transparent text-[#F59E0B] hover:border-[#F59E0B]/45 hover:bg-[#F59E0B]/10'
                            }`}
                          >
                            <span
                              className="w-1.5 h-1.5 rounded-full shrink-0"
                              style={{
                                backgroundColor: '#F59E0B',
                                opacity: hudStatusFilter.hideThrottled ? 0.4 : 1,
                                boxShadow: hudStatusFilter.hideThrottled
                                  ? 'none'
                                  : '0 0 8px rgba(245, 158, 11, 0.85), 0 0 12px rgba(245, 158, 11, 0.4)',
                              }}
                            />
                            Throttled ({hudLatency.statusCounts.Throttled})
                          </button>
                          <button
                            type="button"
                            data-testid="council-3d-hud-filter-error"
                            aria-pressed={hudStatusFilter.hideError}
                            onClick={() =>
                              setHudStatusFilter((prev) =>
                                toggleCouncilHudFilterStatus(prev, 'Error')
                              )
                            }
                            title={
                              hudStatusFilter.hideError
                                ? 'Error personas are hidden. Click to show Error personas.'
                                : 'Click to hide Error personas and reduce visual clutter.'
                            }
                            className={`inline-flex items-center gap-1 px-1.5 py-0.2 rounded border cursor-pointer transition-all whitespace-nowrap ${
                              hudStatusFilter.hideError
                                ? 'bg-[#FF3B5C]/10 border-[#FF3B5C]/60 text-[#FF3B5C]/60 line-through'
                                : 'bg-transparent border-transparent text-[#FF3B5C] hover:border-[#FF3B5C]/45 hover:bg-[#FF3B5C]/10'
                            }`}
                          >
                            <span
                              className="w-1.5 h-1.5 rounded-full shrink-0"
                              style={{
                                backgroundColor: '#FF3B5C',
                                opacity: hudStatusFilter.hideError ? 0.4 : 1,
                                boxShadow: hudStatusFilter.hideError
                                  ? 'none'
                                  : '0 0 8px rgba(255, 59, 92, 0.9), 0 0 12px rgba(255, 59, 92, 0.45)',
                              }}
                            />
                            Error ({hudLatency.statusCounts.Error})
                          </button>
                        </div>
                        <button
                          type="button"
                          data-testid="council-3d-hud-filter-active-only"
                          aria-pressed={filteredHud.isActiveOnlyFilter}
                          onClick={() =>
                            setHudStatusFilter((prev) =>
                              toggleCouncilHudFilterStatus(prev, 'ActiveOnly')
                            )
                          }
                          title="Hide both Error and Throttled personas to show only Active Council personas"
                          className={`px-2 py-0.5 rounded border cursor-pointer font-semibold text-[10px] leading-tight shrink-0 whitespace-nowrap transition-colors ${
                            filteredHud.isActiveOnlyFilter
                              ? 'bg-[#00F59B]/25 border-[#00F59B] text-[#00F59B] shadow-[0_0_8px_rgba(0,245,155,0.28)]'
                              : hudStatusFilter.hideThrottled || hudStatusFilter.hideError
                                ? 'bg-[#F59E0B]/20 border-[#F59E0B] text-[#FDE68A]'
                                : 'bg-[#120926] border-[#8B5CF6]/50 text-[#E9D5FF] hover:border-[#00F59B]'
                          }`}
                        >
                          {filteredHud.isActiveOnlyFilter
                            ? `Active Only (${filteredHud.visibleCount}/${filteredHud.totalCount})`
                            : 'Active Only'}
                        </button>
                        {filteredHud.isFilteringActive && (
                          <button
                            type="button"
                            data-testid="council-3d-hud-filter-reset"
                            onClick={() => {
                              setHudStatusFilter((prev) =>
                                toggleCouncilHudFilterStatus(prev, 'Reset')
                              );
                              setHudNameFilterQuery('');
                              setHudModelFilter(DEFAULT_COUNCIL_HUD_MODEL_FILTER);
                            }}
                            title="Reset status, model, and name filters to show all 7 Council personas"
                            className="px-1.5 py-0.5 rounded border border-[#A855F7]/60 bg-[#A855F7]/15 text-[#E9D5FF] hover:bg-[#A855F7]/30 cursor-pointer font-semibold text-[10px] leading-tight shrink-0 whitespace-nowrap"
                          >
                            Show All
                          </button>
                        )}
                        <button
                          type="button"
                          data-testid="council-3d-hud-group-by-model-toggle"
                          data-view-layout={hudViewLayout}
                          aria-pressed={hudViewLayout === 'grouped'}
                          onClick={() =>
                            setHudViewLayout((prev) => toggleCouncilHudViewLayout(prev))
                          }
                          title="Toggle between Flat Persona Grid and Group-by-Model LLM Category View"
                          className={`px-2 py-0.5 rounded border cursor-pointer font-semibold text-[10px] leading-tight shrink-0 whitespace-nowrap transition-colors ${
                            hudViewLayout === 'grouped'
                              ? 'bg-[#00F59B]/25 border-[#00F59B] text-[#00F59B] shadow-[0_0_10px_rgba(0,245,155,0.3)]'
                              : 'bg-[#120926] border-[#A855F7]/55 text-[#E9D5FF] hover:border-[#00F59B]'
                          }`}
                        >
                          {hudViewLayout === 'grouped'
                            ? `Grouped by Model (${groupedHud.groupCount})`
                            : 'Group by Model'}
                        </button>
                        <button
                          type="button"
                          data-testid="council-3d-hud-compact-mode-toggle"
                          data-density-mode={hudCompactModel.densityMode}
                          data-compact-mode={String(hudCompactModel.isCompactMode)}
                          aria-pressed={hudCompactModel.isCompactMode}
                          onClick={() => {
                            const nextMode =
                              toggleCouncilHudDensityMode(hudCompactMode);
                            setHudCompactMode(nextMode);
                            const nextModel = buildCouncilHudCompactModeModel({
                              config,
                              densityMode: nextMode,
                              latencySnapshot: hudLatency,
                              visiblePersonas: filteredHud.visiblePersonas,
                              selectedIds: selectedHudPersonas,
                            });
                            setLastHudBatchFeedback(nextModel.feedbackMessage);
                          }}
                          title="Toggle Compact View Mode: hides sparkline details and only shows status dots and latency values to maximize workspace for larger persona fleets"
                          className={`px-2 py-0.5 rounded border cursor-pointer font-semibold text-[10px] leading-tight shrink-0 whitespace-nowrap transition-colors ${
                            hudCompactModel.isCompactMode
                              ? 'bg-[#22D3EE]/25 border-[#22D3EE] text-[#22D3EE] shadow-[0_0_10px_rgba(34,211,238,0.3)]'
                              : 'bg-[#120926] border-[#A855F7]/55 text-[#E9D5FF] hover:border-[#22D3EE]'
                          }`}
                        >
                          {hudCompactModel.toggleButtonLabel}
                        </button>
                        <button
                          type="button"
                          data-testid="council-3d-hud-sort-toggle"
                          data-sort-mode={hudSortMode}
                          onClick={() =>
                            setHudSortMode((prev) => getNextCouncilHudSortMode(prev))
                          }
                          title="Cycle persona grid sort order: Model Performance Rank, Current Latency (Asc), or Current Latency (Desc)"
                          className={`px-2 py-0.5 rounded border cursor-pointer font-semibold text-[10px] leading-tight shrink-0 whitespace-nowrap transition-colors ${
                            hudSortMode === 'rank'
                              ? 'bg-[#A855F7]/20 border-[#A855F7]/70 text-[#E9D5FF] hover:border-[#A855F7]'
                              : hudSortMode === 'latency-asc'
                                ? 'bg-[#00F59B]/20 border-[#00F59B] text-[#00F59B] shadow-[0_0_8px_rgba(0,245,155,0.25)]'
                                : 'bg-[#F59E0B]/20 border-[#F59E0B] text-[#F59E0B] shadow-[0_0_8px_rgba(245,158,11,0.25)]'
                          }`}
                        >
                          {getCouncilHudSortModeLabel(hudSortMode)}
                        </button>
                        <button
                          type="button"
                          data-testid="council-3d-hud-compare-toggle"
                          data-compare-active={String(compareFleetHud)}
                          data-compare-persona-a={activeComparePair[0]}
                          data-compare-persona-b={activeComparePair[1]}
                          aria-pressed={compareFleetHud}
                          onClick={() => {
                            setCompareFleetHud((prev) => {
                              const next = !prev;
                              if (next) {
                                setComparePairHud((currPair) =>
                                  resolveCompareModePersonaPair(
                                    selectedHudPersonas,
                                    currPair
                                  )
                                );
                              }
                              return next;
                            });
                          }}
                          title="Toggle Compare Mode: visualize two Council personas side-by-side in a dual-axis 1h D3 latency chart to diagnose relative performance degradation"
                          className={`px-2 py-0.5 rounded border cursor-pointer font-semibold text-[10px] leading-tight shrink-0 whitespace-nowrap transition-colors ${
                            compareFleetHud
                              ? 'bg-[#00F59B]/25 border-[#00F59B] text-[#00F59B] shadow-[0_0_10px_rgba(0,245,155,0.3)]'
                              : 'bg-[#120926] border-[#8B5CF6]/50 text-[#E9D5FF] hover:border-[#A855F7]'
                          }`}
                        >
                          {compareFleetHud
                            ? `Compare Mode: ${activeComparePair[0]} vs ${activeComparePair[1]}`
                            : 'Compare Mode'}
                        </button>
                        <div
                          data-testid="council-3d-hud-trend-overlay-control-group"
                          data-show-trend-overlay={String(
                            showHudSparklineTrendOverlay
                          )}
                          data-autocycle-enabled={String(
                            trendOverlayAutoCycle.enabled
                          )}
                          data-autocycle-interval-seconds={
                            trendOverlayAutoCycle.intervalSeconds
                          }
                          data-autocycle-remaining-seconds={
                            trendOverlayAutoCycle.remainingSeconds
                          }
                          data-autocycle-cycle-count={
                            trendOverlayAutoCycle.cycleCount
                          }
                          data-trend-confidence-pct={
                            hudTrendOverlayConfidence.confidencePct
                          }
                          data-trend-confidence-tier={
                            hudTrendOverlayConfidence.tier
                          }
                          data-trend-confidence-min-pct={
                            hudTrendOverlayConfidence.minPersonaConfidencePct
                          }
                          data-trend-confidence-max-pct={
                            hudTrendOverlayConfidence.maxPersonaConfidencePct
                          }
                          data-visual-intensity-opacity={
                            hudTrendOverlayConfidence.visualIntensityOpacity
                          }
                          data-historical-variance-pct2={
                            hudTrendOverlayConfidence.timelineD3
                              .historicalVariancePct2
                          }
                          data-historical-stddev-pct={
                            hudTrendOverlayConfidence.timelineD3
                              .historicalStdDevPct
                          }
                          data-stability-regime={
                            hudTrendOverlayConfidence.timelineD3.stabilityRegime
                          }
                          data-zoom-level={
                            hudTrendOverlayConfidence.timelineD3.zoomLevel
                          }
                          className="inline-flex flex-wrap items-center rounded border border-[#A855F7]/50 bg-[#080512] max-w-full shrink-0 tabular-nums"
                        >
                          <button
                            type="button"
                            role="switch"
                            data-testid="council-3d-hud-show-trend-overlay-toggle"
                            data-show-trend-overlay={String(
                              showHudSparklineTrendOverlay
                            )}
                            data-autocycle-enabled={String(
                              trendOverlayAutoCycle.enabled
                            )}
                            data-trend-confidence-pct={
                              hudTrendOverlayConfidence.confidencePct
                            }
                            data-trend-confidence-tier={
                              hudTrendOverlayConfidence.tier
                            }
                            data-visual-intensity-opacity={
                              hudTrendOverlayConfidence.visualIntensityOpacity
                            }
                            aria-checked={showHudSparklineTrendOverlay}
                            aria-pressed={showHudSparklineTrendOverlay}
                            onClick={() => {
                              const toggleRes =
                                toggleCouncilHudSparklineTrendOverlay(
                                  showHudSparklineTrendOverlay
                                );
                              setTrendOverlayAutoCycle((prev) => ({
                                ...prev,
                                visible: toggleRes.visible,
                                remainingSeconds:
                                  TREND_OVERLAY_AUTOCYCLE_INTERVAL_SECONDS,
                              }));
                              setLastHudBatchFeedback(toggleRes.statusMessage);
                            }}
                            title={`Global Show Trend Overlay switch: dynamically toggle predicted 15m latency trend lines and forecast markers across all Council persona sparklines · ${hudTrendOverlayConfidence.tooltipSummary}`}
                            className={`px-2 py-0.5 cursor-pointer font-semibold text-[10px] leading-tight shrink-0 whitespace-nowrap transition-colors inline-flex items-center gap-1.5 ${
                              showHudSparklineTrendOverlay
                                ? 'bg-[#00F59B]/20 text-[#00F59B]'
                                : 'bg-[#120926] text-[#94A3B8] hover:text-[#E9D5FF]'
                            }`}
                          >
                            <span>
                              {showHudSparklineTrendOverlay
                                ? 'Show Trend Overlay: ON'
                                : 'Show Trend Overlay: OFF'}
                            </span>
                            <span
                              data-testid="council-3d-hud-trend-overlay-confidence-indicator"
                              data-confidence-pct={
                                hudTrendOverlayConfidence.confidencePct
                              }
                              data-confidence-tier={
                                hudTrendOverlayConfidence.tier
                              }
                              data-min-persona-confidence-pct={
                                hudTrendOverlayConfidence.minPersonaConfidencePct
                              }
                              data-max-persona-confidence-pct={
                                hudTrendOverlayConfidence.maxPersonaConfidencePct
                              }
                              data-visual-intensity-opacity={
                                hudTrendOverlayConfidence.visualIntensityOpacity
                              }
                              title={hudTrendOverlayConfidence.tooltipSummary}
                              style={{
                                borderColor:
                                  hudTrendOverlayConfidence.badgeBorderHex,
                                backgroundColor:
                                  hudTrendOverlayConfidence.badgeBgHex,
                                boxShadow: showHudSparklineTrendOverlay
                                  ? hudTrendOverlayConfidence.glowShadowCss
                                  : 'none',
                                opacity: showHudSparklineTrendOverlay
                                  ? hudTrendOverlayConfidence.visualIntensityOpacity
                                  : 0.55,
                              }}
                              className="inline-flex items-center gap-1 px-1 py-[1px] rounded border text-[10px] leading-tight font-mono font-bold tabular-nums transition-all"
                            >
                              <span
                                className="w-6 h-1.5 rounded-[2px] bg-[#080512]/90 border border-[#A855F7]/30 overflow-hidden inline-flex items-center"
                                aria-hidden="true"
                              >
                                <span
                                  data-testid="council-3d-hud-trend-overlay-confidence-bar"
                                  data-bar-fill-pct={
                                    hudTrendOverlayConfidence.barFillWidthPct
                                  }
                                  style={{
                                    width: `${hudTrendOverlayConfidence.barFillWidthPct}%`,
                                    backgroundColor:
                                      hudTrendOverlayConfidence.colorHex,
                                  }}
                                  className="h-full transition-all duration-200"
                                />
                              </span>
                              <span
                                data-testid="council-3d-hud-trend-overlay-confidence-pct"
                                style={{
                                  color: hudTrendOverlayConfidence.colorHex,
                                }}
                              >
                                {hudTrendOverlayConfidence.shortBadgeText}
                              </span>
                            </span>
                          </button>

                          {/* D3-Based 15m Trend Confidence Timeline, Color-Coded Market Stability Regime Strip & Historical Variance Indicator */}
                          {(() => {
                            const tl = hudTrendOverlayConfidence.timelineD3;
                            const fc = tl.forecast30m;
                            const hoveredHistoricalPt =
                              hoveredTrendConfidenceSlotIndex !== null &&
                              hoveredTrendConfidenceSlotIndex < tl.points.length
                                ? tl.points[hoveredTrendConfidenceSlotIndex] ??
                                  null
                                : null;
                            const hoveredForecastPt =
                              fc &&
                              hoveredTrendConfidenceSlotIndex !== null &&
                              hoveredTrendConfidenceSlotIndex >= tl.points.length
                                ? fc.points[
                                    hoveredTrendConfidenceSlotIndex -
                                      tl.points.length
                                  ] ?? null
                                : null;
                            const hoveredPt = hoveredHistoricalPt
                              ? {
                                  isForecast: false as const,
                                  x: hoveredHistoricalPt.x,
                                  yMean: hoveredHistoricalPt.yMean,
                                  timeLabel: hoveredHistoricalPt.timeLabel,
                                  meanConfidencePct:
                                    hoveredHistoricalPt.meanConfidencePct,
                                  localStdDevPct:
                                    hoveredHistoricalPt.localStdDevPct,
                                  colorHex: hoveredHistoricalPt.colorHex,
                                  stabilityRegime:
                                    hoveredHistoricalPt.stabilityRegime,
                                }
                              : hoveredForecastPt
                                ? {
                                    isForecast: true as const,
                                    x: hoveredForecastPt.x,
                                    yMean: hoveredForecastPt.yMean,
                                    timeLabel: hoveredForecastPt.timeLabel,
                                    meanConfidencePct:
                                      hoveredForecastPt.projectedConfidencePct,
                                    localStdDevPct:
                                      hoveredForecastPt.projectedStdDevPct,
                                    colorHex:
                                      hoveredForecastPt.stabilityColorHex,
                                    stabilityRegime:
                                      hoveredForecastPt.stabilityRegime,
                                  }
                                : null;
                            const displayedRegimeSpec = hoveredTrendConfidenceLegendRegime
                              ? MARKET_STABILITY_REGIME_SPECS[
                                  hoveredTrendConfidenceLegendRegime
                                ]
                              : hoveredPt
                                ? MARKET_STABILITY_REGIME_SPECS[
                                    hoveredPt.stabilityRegime
                                  ]
                                : tl.activeStabilityRegimeSpec;
                            const legendItems =
                              buildTrendConfidenceRegimeLegendItems(
                                tl,
                                hoveredTrendConfidenceLegendRegime ??
                                  hoveredPt?.stabilityRegime ??
                                  null
                              );
                            const zoomTransitionSpec =
                              resolveTrendConfidenceZoomTransitionSpec(
                                trendConfidenceZoomTransition.direction
                              );
                            const zoomStageKey = `z${tl.zoomLevel}-f${fc ? 1 : 0}-s${trendConfidenceZoomTransition.seq}`;
                            return (
                              <div
                                data-testid="council-3d-hud-trend-confidence-timeline"
                                data-historical-mean-pct={
                                  tl.historicalMeanConfidencePct
                                }
                                data-historical-variance-pct2={
                                  tl.historicalVariancePct2
                                }
                                data-historical-stddev-pct={
                                  tl.historicalStdDevPct
                                }
                                data-stability-regime={tl.stabilityRegime}
                                data-regime-transitions={
                                  tl.regimeTransitionCount
                                }
                                data-min-timeline-pct={
                                  tl.minTimelineConfidencePct
                                }
                                data-max-timeline-pct={
                                  tl.maxTimelineConfidencePct
                                }
                                data-slot-count={tl.slotCount}
                                data-zoom-level={tl.zoomLevel}
                                data-is-zoomed-in={String(tl.isZoomedIn)}
                                data-forecast-enabled={String(Boolean(fc))}
                                data-forecast-horizon-minutes={
                                  fc ? fc.horizonMinutes : 0
                                }
                                data-projected-regime={
                                  fc ? fc.projectedEndRegime : ''
                                }
                                data-zoom-transition-direction={
                                  zoomTransitionSpec.direction
                                }
                                data-zoom-transition-seq={
                                  trendConfidenceZoomTransition.seq
                                }
                                title={`${tl.tooltipSummary} · Zoom ${TREND_CONFIDENCE_TIMELINE_ZOOM_SPECS[tl.zoomLevel].label} (click chart or +/- to zoom and inspect inline STABLE / DRIFT / VOLATILE regime labels)`}
                                onMouseLeave={() => {
                                  setHoveredTrendConfidenceSlotIndex(null);
                                  setHoveredTrendConfidenceLegendRegime(null);
                                }}
                                className="inline-flex flex-col gap-1 px-1.5 py-0.5 border-l border-[#A855F7]/40 bg-[#0A0518] max-w-full shrink-0 select-none"
                              >
                                <div className="inline-flex flex-wrap items-center gap-1.5 max-w-full">
                                <div
                                  data-testid="council-3d-hud-trend-confidence-chart-stack"
                                  data-zoom-transition-direction={
                                    zoomTransitionSpec.direction
                                  }
                                  data-forecast-enabled={String(Boolean(fc))}
                                  className="flex flex-col gap-[2px] shrink-0 cursor-zoom-in"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    applyTrendConfidenceZoomLevel((prev) =>
                                      getNextTrendConfidenceTimelineZoomLevel(
                                        prev
                                      )
                                    );
                                  }}
                                  onMouseMove={(e) => {
                                    const rect =
                                      e.currentTarget.getBoundingClientRect();
                                    const relX = Math.max(
                                      0,
                                      Math.min(
                                        1,
                                        (e.clientX - rect.left) /
                                          Math.max(1, rect.width)
                                      )
                                    );
                                    const pointerX = relX * tl.width;
                                    const allXPoints = fc
                                      ? [
                                          ...tl.points.map((p) => ({
                                            index: p.index,
                                            x: p.x,
                                          })),
                                          ...fc.points.map((p) => ({
                                            index: p.index,
                                            x: p.x,
                                          })),
                                        ]
                                      : tl.points.map((p) => ({
                                          index: p.index,
                                          x: p.x,
                                        }));
                                    let nearestIdx = 0;
                                    let minDist = Infinity;
                                    for (const candidate of allXPoints) {
                                      const dist = Math.abs(
                                        candidate.x - pointerX
                                      );
                                      if (dist < minDist) {
                                        minDist = dist;
                                        nearestIdx = candidate.index;
                                      }
                                    }
                                    setHoveredTrendConfidenceSlotIndex(
                                      nearestIdx
                                    );
                                  }}
                                >
                                  <svg
                                    data-testid="council-3d-hud-trend-confidence-timeline-svg"
                                    data-slot-count={tl.slotCount}
                                    data-zoom-level={tl.zoomLevel}
                                    data-forecast-enabled={String(Boolean(fc))}
                                    data-now-divider-x={
                                      fc ? fc.nowDividerX : ''
                                    }
                                    data-zoom-animation-class={
                                      zoomTransitionSpec.chartAnimationClass
                                    }
                                    data-high-threshold-y={tl.highTierThresholdY}
                                    data-moderate-threshold-y={
                                      tl.moderateTierThresholdY
                                    }
                                    width={tl.width}
                                    height={tl.height}
                                    viewBox={`0 0 ${tl.width} ${tl.height}`}
                                    role="img"
                                    aria-label={tl.tooltipSummary}
                                    className="block box-content overflow-visible rounded-t-[2px] bg-[#06030D] border border-[#8B5CF6]/30 shrink-0 transition-[width,height] duration-200 ease-out"
                                  >
                                    <g
                                      key={`chart-stage-${zoomStageKey}`}
                                      className={
                                        zoomTransitionSpec.chartAnimationClass
                                      }
                                    >
                                    <defs>
                                      <linearGradient
                                        id="council-hud-trend-conf-area-grad"
                                        x1="0"
                                        y1="0"
                                        x2="0"
                                        y2="1"
                                      >
                                        <stop
                                          offset="0%"
                                          stopColor={
                                            hudTrendOverlayConfidence.colorHex
                                          }
                                          stopOpacity="0.28"
                                        />
                                        <stop
                                          offset="100%"
                                          stopColor={
                                            hudTrendOverlayConfidence.colorHex
                                          }
                                          stopOpacity="0.02"
                                        />
                                      </linearGradient>
                                      {fc && (
                                        <>
                                          <linearGradient
                                            id="council-hud-trend-forecast-band-grad"
                                            x1="0"
                                            y1="0"
                                            x2="1"
                                            y2="0"
                                          >
                                            <stop
                                              offset="0%"
                                              stopColor={tl.stabilityColorHex}
                                              stopOpacity="0.28"
                                            />
                                            <stop
                                              offset="100%"
                                              stopColor={
                                                fc.projectedEndRegimeSpec
                                                  .colorHex
                                              }
                                              stopOpacity="0.22"
                                            />
                                          </linearGradient>
                                          <pattern
                                            id="council-hud-trend-forecast-hatch"
                                            width="4"
                                            height="4"
                                            patternUnits="userSpaceOnUse"
                                            patternTransform="rotate(45)"
                                          >
                                            <line
                                              x1="0"
                                              y1="0"
                                              x2="0"
                                              y2="4"
                                              stroke={
                                                fc.projectedEndRegimeSpec
                                                  .colorHex
                                              }
                                              strokeOpacity="0.34"
                                              strokeWidth="1"
                                            />
                                          </pattern>
                                        </>
                                      )}
                                    </defs>

                                    {/* Projected +30m Horizon Backdrop Shaded Zone */}
                                    {fc && (
                                      <rect
                                        data-testid="council-3d-hud-trend-confidence-forecast-zone"
                                        x={fc.nowDividerX}
                                        y={0}
                                        width={Math.max(
                                          0,
                                          tl.width - fc.nowDividerX
                                        )}
                                        height={tl.height}
                                        fill="rgba(34, 211, 238, 0.055)"
                                      />
                                    )}

                                    {/* Full Persona Min–Max Confidence Span Envelope */}
                                    <path
                                      data-testid="council-3d-hud-trend-confidence-minmax-area"
                                      d={tl.minMaxRangeAreaPath}
                                      fill="#8B5CF6"
                                      fillOpacity="0.14"
                                    />

                                    {/* ±1σ Historical Confidence Variance Band */}
                                    <path
                                      data-testid="council-3d-hud-trend-confidence-variance-band"
                                      d={tl.varianceBandAreaPath}
                                      fill={tl.stabilityColorHex}
                                      fillOpacity="0.24"
                                    />
                                    <path
                                      data-testid="council-3d-hud-trend-confidence-upper-band-line"
                                      d={tl.upperVarianceLinePath}
                                      fill="none"
                                      stroke={tl.stabilityColorHex}
                                      strokeOpacity="0.45"
                                      strokeWidth="0.65"
                                      strokeDasharray="1.5 1.5"
                                    />
                                    <path
                                      data-testid="council-3d-hud-trend-confidence-lower-band-line"
                                      d={tl.lowerVarianceLinePath}
                                      fill="none"
                                      stroke={tl.stabilityColorHex}
                                      strokeOpacity="0.45"
                                      strokeWidth="0.65"
                                      strokeDasharray="1.5 1.5"
                                    />

                                    {/* 30m Extrapolated Projected Stability Regime Band & Dashed Trajectory */}
                                    {fc && (
                                      <g data-testid="council-3d-hud-trend-confidence-forecast-layer">
                                        <path
                                          data-testid="council-3d-hud-trend-confidence-forecast-band"
                                          d={fc.varianceBandAreaPath}
                                          fill="url(#council-hud-trend-forecast-band-grad)"
                                        />
                                        <path
                                          d={fc.varianceBandAreaPath}
                                          fill="url(#council-hud-trend-forecast-hatch)"
                                        />
                                        <path
                                          data-testid="council-3d-hud-trend-confidence-forecast-upper-band-line"
                                          d={fc.upperVarianceLinePath}
                                          fill="none"
                                          stroke={
                                            fc.projectedEndRegimeSpec.colorHex
                                          }
                                          strokeOpacity="0.65"
                                          strokeWidth="0.7"
                                          strokeDasharray="2 1.5"
                                        />
                                        <path
                                          data-testid="council-3d-hud-trend-confidence-forecast-lower-band-line"
                                          d={fc.lowerVarianceLinePath}
                                          fill="none"
                                          stroke={
                                            fc.projectedEndRegimeSpec.colorHex
                                          }
                                          strokeOpacity="0.65"
                                          strokeWidth="0.7"
                                          strokeDasharray="2 1.5"
                                        />
                                        <path
                                          data-testid="council-3d-hud-trend-confidence-forecast-mean-line"
                                          d={fc.meanLinePath}
                                          fill="none"
                                          stroke={
                                            fc.projectedEndRegimeSpec.colorHex
                                          }
                                          strokeWidth={
                                            tl.isZoomedIn ? '1.4' : '1.15'
                                          }
                                          strokeDasharray="3 2"
                                          strokeLinecap="round"
                                          strokeLinejoin="round"
                                        />
                                      </g>
                                    )}

                                    {/* 75% HIGH & 50% MODERATE Confidence Reference Lines */}
                                    <line
                                      data-testid="council-3d-hud-trend-confidence-threshold-75-line"
                                      x1="0"
                                      y1={tl.highTierThresholdY}
                                      x2={tl.width}
                                      y2={tl.highTierThresholdY}
                                      stroke="#00F59B"
                                      strokeOpacity="0.32"
                                      strokeWidth="0.6"
                                      strokeDasharray="2 2"
                                    />
                                    <line
                                      data-testid="council-3d-hud-trend-confidence-threshold-50-line"
                                      x1="0"
                                      y1={tl.moderateTierThresholdY}
                                      x2={tl.width}
                                      y2={tl.moderateTierThresholdY}
                                      stroke="#F59E0B"
                                      strokeOpacity="0.28"
                                      strokeWidth="0.6"
                                      strokeDasharray="1.5 2"
                                    />

                                    {/* Vertical Now Divider (Historical -15m..Now | Forecast Now..+30m) */}
                                    {fc && (
                                      <line
                                        data-testid="council-3d-hud-trend-confidence-now-divider"
                                        x1={fc.nowDividerX}
                                        y1="0"
                                        x2={fc.nowDividerX}
                                        y2={tl.height}
                                        stroke="#E9D5FF"
                                        strokeOpacity="0.72"
                                        strokeWidth="0.85"
                                        strokeDasharray="2 1.5"
                                      />
                                    )}

                                    {/* D3 Mean Confidence Area & Curve */}
                                    <path
                                      data-testid="council-3d-hud-trend-confidence-mean-area"
                                      d={tl.meanAreaPath}
                                      fill="url(#council-hud-trend-conf-area-grad)"
                                    />
                                    <path
                                      data-testid="council-3d-hud-trend-confidence-mean-line"
                                      d={tl.meanLinePath}
                                      fill="none"
                                      stroke={hudTrendOverlayConfidence.colorHex}
                                      strokeWidth={tl.isZoomedIn ? '1.5' : '1.25'}
                                      strokeLinecap="round"
                                      strokeLinejoin="round"
                                    />

                                    {/* Current Now Confidence Anchor Dot */}
                                    <circle
                                      data-testid="council-3d-hud-trend-confidence-now-dot"
                                      cx={tl.lastPoint.x}
                                      cy={tl.lastPoint.yMean}
                                      r={tl.isZoomedIn ? '2.2' : '1.7'}
                                      fill={hudTrendOverlayConfidence.colorHex}
                                      stroke="#080512"
                                      strokeWidth="0.5"
                                    />

                                    {/* Projected +30m Horizon End Ring Dot */}
                                    {fc && fc.points.length > 0 && (
                                      <circle
                                        data-testid="council-3d-hud-trend-confidence-forecast-end-dot"
                                        cx={
                                          fc.points[fc.points.length - 1].x
                                        }
                                        cy={
                                          fc.points[fc.points.length - 1].yMean
                                        }
                                        r={tl.isZoomedIn ? '2.1' : '1.6'}
                                        fill="#06030D"
                                        stroke={
                                          fc.projectedEndRegimeSpec.colorHex
                                        }
                                        strokeWidth="1"
                                      />
                                    )}

                                    {/* Interactive Hover Scrubber Marker */}
                                    {hoveredPt && (
                                      <g
                                        data-testid="council-3d-hud-trend-confidence-hover-marker"
                                        data-is-forecast={String(
                                          hoveredPt.isForecast
                                        )}
                                      >
                                        <line
                                          x1={hoveredPt.x}
                                          y1="0"
                                          x2={hoveredPt.x}
                                          y2={tl.height}
                                          stroke={
                                            hoveredPt.isForecast
                                              ? '#67E8F9'
                                              : '#E9D5FF'
                                          }
                                          strokeOpacity="0.75"
                                          strokeWidth="0.75"
                                          strokeDasharray={
                                            hoveredPt.isForecast
                                              ? '2 1.5'
                                              : undefined
                                          }
                                        />
                                        <circle
                                          cx={hoveredPt.x}
                                          cy={hoveredPt.yMean}
                                          r="2"
                                          fill={
                                            hoveredPt.isForecast
                                              ? '#06030D'
                                              : hoveredPt.colorHex
                                          }
                                          stroke={
                                            hoveredPt.isForecast
                                              ? hoveredPt.colorHex
                                              : '#FFFFFF'
                                          }
                                          strokeWidth={
                                            hoveredPt.isForecast ? '1' : '0.6'
                                          }
                                        />
                                        </g>
                                      )}
                                    </g>
                                  </svg>

                                  {/* Color-Coded 15m Market Stability Regime Timeline Strip (with inline STABLE / DRIFT / VOLATILE labels when zoomed in) */}
                                  <svg
                                    data-testid="council-3d-hud-trend-confidence-regime-strip"
                                    data-active-regime={tl.stabilityRegime}
                                    data-active-regime-color={
                                      tl.stabilityColorHex
                                    }
                                    data-segment-count={
                                      tl.stabilityRegimeStripSegments.length
                                    }
                                    data-block-count={
                                      tl.stabilityRegimeBlocks.length
                                    }
                                    data-regime-transitions={
                                      tl.regimeTransitionCount
                                    }
                                    data-zoom-level={tl.zoomLevel}
                                    data-is-zoomed-in={String(tl.isZoomedIn)}
                                    data-forecast-enabled={String(Boolean(fc))}
                                    data-forecast-segment-count={
                                      fc ? fc.regimeStripSegments.length : 0
                                    }
                                    data-forecast-block-count={
                                      fc ? fc.regimeBlocks.length : 0
                                    }
                                    data-zoom-transition-direction={
                                      zoomTransitionSpec.direction
                                    }
                                    data-zoom-animation-class={
                                      zoomTransitionSpec.stripAnimationClass
                                    }
                                    data-inline-labels-visible={String(
                                      tl.isZoomedIn &&
                                        (tl.stabilityRegimeBlocks.some(
                                          (b) => b.showInlineLabel
                                        ) ||
                                          Boolean(
                                            fc?.regimeBlocks.some(
                                              (b) => b.showInlineLabel
                                            )
                                          ))
                                    )}
                                    width={tl.width}
                                    height={tl.stripHeight}
                                    viewBox={`0 0 ${tl.width} ${tl.stripHeight}`}
                                    role="img"
                                    aria-label={`Market stability regime timeline strip (${TREND_CONFIDENCE_TIMELINE_ZOOM_SPECS[tl.zoomLevel].label}): currently ${tl.stabilityRegime} (${tl.stabilityLabel}, ${tl.formattedVarianceBadge})${fc ? ` · Forecast +30m: ${fc.projectedEndRegime}` : ''}`}
                                    className="block box-content overflow-visible rounded-b-[2px] bg-[#06030D] border-x border-b border-[#8B5CF6]/30 shrink-0 transition-[width,height] duration-200 ease-out"
                                  >
                                    {fc && (
                                      <defs>
                                        <pattern
                                          id="council-hud-trend-forecast-strip-hatch"
                                          width="3.5"
                                          height="3.5"
                                          patternUnits="userSpaceOnUse"
                                          patternTransform="rotate(45)"
                                        >
                                          <line
                                            x1="0"
                                            y1="0"
                                            x2="0"
                                            y2="3.5"
                                            stroke="#06030D"
                                            strokeOpacity="0.45"
                                            strokeWidth="1.2"
                                          />
                                        </pattern>
                                      </defs>
                                    )}
                                    <g
                                      key={`strip-stage-${zoomStageKey}`}
                                      data-testid="council-3d-hud-trend-confidence-regime-strip-stage"
                                      className={
                                        zoomTransitionSpec.stripAnimationClass
                                      }
                                    >
                                      {tl.isZoomedIn ? (
                                      <>
                                        {/* Contiguous color-coded historical regime segment bars */}
                                        {tl.stabilityRegimeBlocks.map((block) => {
                                          const isBlockHovered =
                                            (hoveredTrendConfidenceSlotIndex !==
                                              null &&
                                              hoveredTrendConfidenceSlotIndex >=
                                                block.startIndex &&
                                              hoveredTrendConfidenceSlotIndex <=
                                                block.endIndex) ||
                                            hoveredTrendConfidenceLegendRegime ===
                                              block.regime;
                                          const isLegendDimmed =
                                            hoveredTrendConfidenceLegendRegime !==
                                              null &&
                                            hoveredTrendConfidenceLegendRegime !==
                                              block.regime;
                                          return (
                                            <g
                                              key={`block-${block.blockIndex}`}
                                              data-testid={`council-3d-hud-trend-confidence-regime-block-${block.blockIndex}`}
                                              data-regime={block.regime}
                                              data-compact-label={
                                                block.compactSegmentLabel
                                              }
                                              data-slot-span={`${block.startIndex}-${block.endIndex}`}
                                              data-includes-active-now={String(
                                                block.includesActiveNow
                                              )}
                                            >
                                              <rect
                                                x={block.x}
                                                y={1}
                                                width={block.width}
                                                height={Math.max(
                                                  4,
                                                  tl.stripHeight - 2
                                                )}
                                                rx="2"
                                                fill={block.colorHex}
                                                fillOpacity={
                                                  isLegendDimmed
                                                    ? 0.22
                                                    : isBlockHovered ||
                                                        block.includesActiveNow
                                                      ? 0.96
                                                      : 0.88
                                                }
                                                stroke={
                                                  isBlockHovered ||
                                                  (!isLegendDimmed &&
                                                    block.includesActiveNow)
                                                    ? '#FFFFFF'
                                                    : 'rgba(6, 3, 13, 0.55)'
                                                }
                                                strokeWidth={
                                                  isBlockHovered ||
                                                  (!isLegendDimmed &&
                                                    block.includesActiveNow)
                                                    ? 0.65
                                                    : 0.5
                                                }
                                                style={{
                                                  filter:
                                                    isBlockHovered ||
                                                    (!isLegendDimmed &&
                                                      block.includesActiveNow)
                                                      ? `drop-shadow(0 0 2.5px ${block.colorHex})`
                                                      : 'none',
                                                  transition:
                                                    'fill-opacity 150ms ease-out, stroke 150ms ease-out, filter 150ms ease-out',
                                                }}
                                              >
                                                <title>
                                                  {block.tooltipLabel}
                                                </title>
                                              </rect>
                                            </g>
                                          );
                                        })}

                                        {/* Per-slot interactive hover / Now highlight overlays */}
                                        {tl.stabilityRegimeStripSegments.map(
                                          (seg) => {
                                            const isSegHovered =
                                              hoveredTrendConfidenceSlotIndex ===
                                              seg.index;
                                            return (
                                              <rect
                                                key={seg.index}
                                                data-testid={`council-3d-hud-trend-confidence-regime-seg-${seg.index}`}
                                                data-regime={seg.regime}
                                                data-time-label={seg.timeLabel}
                                                data-active-now={String(
                                                  seg.isActiveNow
                                                )}
                                                data-hovered={String(
                                                  isSegHovered
                                                )}
                                                x={seg.x}
                                                y={1}
                                                width={seg.width}
                                                height={Math.max(
                                                  4,
                                                  tl.stripHeight - 2
                                                )}
                                                rx="1.2"
                                                fill={
                                                  isSegHovered
                                                    ? '#FFFFFF'
                                                    : seg.colorHex
                                                }
                                                fillOpacity={
                                                  isSegHovered ? 0.18 : 0.01
                                                }
                                                stroke={
                                                  isSegHovered ||
                                                  seg.isActiveNow
                                                    ? '#FFFFFF'
                                                    : 'rgba(6, 3, 13, 0.14)'
                                                }
                                                strokeWidth={
                                                  isSegHovered
                                                    ? 0.85
                                                    : seg.isActiveNow
                                                      ? 0.75
                                                      : 0.35
                                                }
                                                style={{
                                                  transition:
                                                    'fill-opacity 150ms ease-out, stroke 150ms ease-out',
                                                }}
                                              >
                                                <title>
                                                  {seg.tooltipLabel}
                                                </title>
                                              </rect>
                                            );
                                          }
                                        )}

                                        {/* Inline short text labels (STABLE / DRIFT / VOLATILE) centered inside each historical regime segment */}
                                        {tl.stabilityRegimeBlocks.map((block) => {
                                          if (
                                            !block.showInlineLabel ||
                                            !block.inlineLabelText
                                          ) {
                                            return null;
                                          }
                                          const estimatedWidthPx =
                                            block.inlineLabelText.length *
                                            block.inlineLabelFontSizePx *
                                            0.68;
                                          const needsFitCompress =
                                            estimatedWidthPx >
                                            block.maxTextWidthPx;
                                          return (
                                            <text
                                              key={`label-${block.blockIndex}`}
                                              data-testid={`council-3d-hud-trend-confidence-regime-label-${block.blockIndex}`}
                                              data-regime={block.regime}
                                              data-compact-label={
                                                block.compactSegmentLabel
                                              }
                                              data-slot-span={`${block.startIndex}-${block.endIndex}`}
                                              x={block.centerX}
                                              y={tl.stripHeight / 2 + 0.3}
                                              textAnchor="middle"
                                              dominantBaseline="central"
                                              fill={block.inlineTextColorHex}
                                              fontSize={
                                                block.inlineLabelFontSizePx
                                              }
                                              fontWeight={900}
                                              fontFamily="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace"
                                              letterSpacing="0.06em"
                                              textLength={
                                                needsFitCompress
                                                  ? block.maxTextWidthPx
                                                  : undefined
                                              }
                                              lengthAdjust={
                                                needsFitCompress
                                                  ? 'spacingAndGlyphs'
                                                  : undefined
                                              }
                                              className={
                                                zoomTransitionSpec.labelAnimationClass
                                              }
                                              style={{
                                                pointerEvents: 'none',
                                                userSelect: 'none',
                                                animationDelay:
                                                  zoomTransitionSpec.staggerStepMs >
                                                  0
                                                    ? `${Math.min(120, block.blockIndex * zoomTransitionSpec.staggerStepMs)}ms`
                                                    : undefined,
                                                textShadow:
                                                  block.regime === 'VOLATILE'
                                                    ? '0 0.5px 1.5px rgba(0, 0, 0, 0.7)'
                                                    : 'none',
                                              }}
                                            >
                                              {block.inlineLabelText}
                                            </text>
                                          );
                                        })}

                                        {/* Projected +30m Stability Regime Blocks & Inline Labels (hatched + dashed outline) */}
                                        {fc && (
                                          <g data-testid="council-3d-hud-trend-confidence-forecast-regime-blocks">
                                            {fc.regimeBlocks.map((block) => {
                                              const isBlockHovered =
                                                (hoveredTrendConfidenceSlotIndex !==
                                                  null &&
                                                  hoveredTrendConfidenceSlotIndex >=
                                                    block.startIndex &&
                                                  hoveredTrendConfidenceSlotIndex <=
                                                    block.endIndex) ||
                                                hoveredTrendConfidenceLegendRegime ===
                                                  block.regime;
                                              const isLegendDimmed =
                                                hoveredTrendConfidenceLegendRegime !==
                                                  null &&
                                                hoveredTrendConfidenceLegendRegime !==
                                                  block.regime;
                                              return (
                                                <g
                                                  key={`forecast-block-${block.blockIndex}`}
                                                  data-testid={`council-3d-hud-trend-confidence-forecast-regime-block-${block.blockIndex}`}
                                                  data-regime={block.regime}
                                                  data-compact-label={
                                                    block.compactSegmentLabel
                                                  }
                                                >
                                                  <rect
                                                    x={block.x}
                                                    y={1}
                                                    width={block.width}
                                                    height={Math.max(
                                                      4,
                                                      tl.stripHeight - 2
                                                    )}
                                                    rx="2"
                                                    fill={block.colorHex}
                                                    fillOpacity={
                                                      isLegendDimmed
                                                        ? 0.16
                                                        : isBlockHovered
                                                          ? 0.85
                                                          : 0.64
                                                    }
                                                    stroke={
                                                      isBlockHovered
                                                        ? '#67E8F9'
                                                        : block.colorHex
                                                    }
                                                    strokeWidth="0.7"
                                                    strokeDasharray="2.2 1.4"
                                                    style={{
                                                      transition:
                                                        'fill-opacity 150ms ease-out, stroke 150ms ease-out',
                                                    }}
                                                  >
                                                    <title>
                                                      {block.tooltipLabel}
                                                    </title>
                                                  </rect>
                                                  <rect
                                                    x={block.x}
                                                    y={1}
                                                    width={block.width}
                                                    height={Math.max(
                                                      4,
                                                      tl.stripHeight - 2
                                                    )}
                                                    rx="2"
                                                    fill="url(#council-hud-trend-forecast-strip-hatch)"
                                                    style={{
                                                      pointerEvents: 'none',
                                                    }}
                                                  />
                                                </g>
                                              );
                                            })}
                                            {fc.regimeStripSegments.map(
                                              (seg) => {
                                                const isSegHovered =
                                                  hoveredTrendConfidenceSlotIndex ===
                                                  seg.index;
                                                return (
                                                  <rect
                                                    key={`forecast-seg-${seg.stepIndex}`}
                                                    data-testid={`council-3d-hud-trend-confidence-forecast-regime-seg-${seg.stepIndex}`}
                                                    data-regime={seg.regime}
                                                    data-time-label={
                                                      seg.timeLabel
                                                    }
                                                    data-hovered={String(
                                                      isSegHovered
                                                    )}
                                                    x={seg.x}
                                                    y={1}
                                                    width={seg.width}
                                                    height={Math.max(
                                                      4,
                                                      tl.stripHeight - 2
                                                    )}
                                                    rx="1.2"
                                                    fill={
                                                      isSegHovered
                                                        ? '#67E8F9'
                                                        : seg.colorHex
                                                    }
                                                    fillOpacity={
                                                      isSegHovered ? 0.22 : 0.01
                                                    }
                                                    stroke={
                                                      isSegHovered
                                                        ? '#67E8F9'
                                                        : 'none'
                                                    }
                                                    strokeWidth={
                                                      isSegHovered ? 0.85 : 0
                                                    }
                                                  >
                                                    <title>
                                                      {seg.tooltipLabel}
                                                    </title>
                                                  </rect>
                                                );
                                              }
                                            )}
                                            {fc.regimeBlocks.map((block) => {
                                              if (
                                                !block.showInlineLabel ||
                                                !block.inlineLabelText
                                              ) {
                                                return null;
                                              }
                                              const labelText =
                                                block.width >= 62
                                                  ? `PROJ ${block.inlineLabelText}`
                                                  : block.inlineLabelText;
                                              const estimatedWidthPx =
                                                labelText.length *
                                                block.inlineLabelFontSizePx *
                                                0.68;
                                              const needsFitCompress =
                                                estimatedWidthPx >
                                                block.maxTextWidthPx;
                                              return (
                                                <text
                                                  key={`forecast-label-${block.blockIndex}`}
                                                  data-testid={`council-3d-hud-trend-confidence-forecast-regime-label-${block.blockIndex}`}
                                                  data-regime={block.regime}
                                                  x={block.centerX}
                                                  y={tl.stripHeight / 2 + 0.3}
                                                  textAnchor="middle"
                                                  dominantBaseline="central"
                                                  fill={
                                                    block.inlineTextColorHex
                                                  }
                                                  fontSize={
                                                    block.inlineLabelFontSizePx
                                                  }
                                                  fontWeight={900}
                                                  fontFamily="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace"
                                                  letterSpacing="0.06em"
                                                  textLength={
                                                    needsFitCompress
                                                      ? block.maxTextWidthPx
                                                      : undefined
                                                  }
                                                  lengthAdjust={
                                                    needsFitCompress
                                                      ? 'spacingAndGlyphs'
                                                      : undefined
                                                  }
                                                  style={{
                                                    pointerEvents: 'none',
                                                    userSelect: 'none',
                                                    paintOrder: 'stroke',
                                                    stroke: block.colorHex,
                                                    strokeWidth: '2.2px',
                                                    strokeLinejoin: 'round',
                                                    textShadow:
                                                      block.regime ===
                                                      'VOLATILE'
                                                        ? '0 0.5px 1.5px rgba(0, 0, 0, 0.7)'
                                                        : 'none',
                                                  }}
                                                >
                                                  {labelText}
                                                </text>
                                              );
                                            })}
                                          </g>
                                        )}
                                      </>
                                    ) : (
                                      <>
                                      {tl.stabilityRegimeStripSegments.map(
                                        (seg) => {
                                          const isSegHovered =
                                            hoveredTrendConfidenceSlotIndex ===
                                              seg.index ||
                                            hoveredTrendConfidenceLegendRegime ===
                                              seg.regime;
                                          const isLegendDimmed =
                                            hoveredTrendConfidenceLegendRegime !==
                                              null &&
                                            hoveredTrendConfidenceLegendRegime !==
                                              seg.regime;
                                          return (
                                            <rect
                                              key={seg.index}
                                              data-testid={`council-3d-hud-trend-confidence-regime-seg-${seg.index}`}
                                              data-regime={seg.regime}
                                              data-time-label={seg.timeLabel}
                                              data-active-now={String(
                                                seg.isActiveNow
                                              )}
                                              data-hovered={String(
                                                isSegHovered
                                              )}
                                              x={seg.x}
                                              y={
                                                isSegHovered ||
                                                (!isLegendDimmed &&
                                                  seg.isActiveNow)
                                                  ? 0.5
                                                  : 1.25
                                              }
                                              width={seg.width}
                                              height={
                                                isSegHovered ||
                                                (!isLegendDimmed &&
                                                  seg.isActiveNow)
                                                  ? 5
                                                  : 3.5
                                              }
                                              rx="0.9"
                                              fill={seg.colorHex}
                                              fillOpacity={
                                                isLegendDimmed
                                                  ? 0.2
                                                  : isSegHovered ||
                                                      seg.isActiveNow
                                                    ? 1
                                                    : 0.72
                                              }
                                              stroke={
                                                isSegHovered ||
                                                (!isLegendDimmed &&
                                                  seg.isActiveNow)
                                                  ? '#FFFFFF'
                                                  : 'none'
                                              }
                                              strokeWidth={
                                                isSegHovered ||
                                                (!isLegendDimmed &&
                                                  seg.isActiveNow)
                                                  ? 0.55
                                                  : 0
                                              }
                                              style={{
                                                filter:
                                                  isSegHovered ||
                                                  (!isLegendDimmed &&
                                                    seg.isActiveNow)
                                                    ? `drop-shadow(0 0 2.5px ${seg.colorHex})`
                                                    : 'none',
                                                transition:
                                                  'all 150ms ease-out',
                                              }}
                                            >
                                              <title>{seg.tooltipLabel}</title>
                                            </rect>
                                          );
                                        }
                                      )}
                                      {fc &&
                                        fc.regimeStripSegments.map((seg) => {
                                          const isSegHovered =
                                            hoveredTrendConfidenceSlotIndex ===
                                              seg.index ||
                                            hoveredTrendConfidenceLegendRegime ===
                                              seg.regime;
                                          const isLegendDimmed =
                                            hoveredTrendConfidenceLegendRegime !==
                                              null &&
                                            hoveredTrendConfidenceLegendRegime !==
                                              seg.regime;
                                          return (
                                            <g key={`compact-fc-${seg.stepIndex}`}>
                                              <rect
                                                data-testid={`council-3d-hud-trend-confidence-forecast-regime-seg-${seg.stepIndex}`}
                                                data-regime={seg.regime}
                                                data-time-label={seg.timeLabel}
                                                data-hovered={String(
                                                  isSegHovered
                                                )}
                                                x={seg.x}
                                                y={isSegHovered ? 0.5 : 1.25}
                                                width={seg.width}
                                                height={isSegHovered ? 5 : 3.5}
                                                rx="0.9"
                                                fill={seg.colorHex}
                                                fillOpacity={
                                                  isLegendDimmed
                                                    ? 0.14
                                                    : isSegHovered
                                                      ? 0.88
                                                      : 0.52
                                                }
                                                stroke={
                                                  isSegHovered
                                                    ? '#67E8F9'
                                                    : seg.colorHex
                                                }
                                                strokeOpacity={
                                                  isLegendDimmed ? 0.2 : 0.75
                                                }
                                                strokeWidth="0.4"
                                                strokeDasharray="1.2 0.8"
                                                style={{
                                                  transition:
                                                    'all 150ms ease-out',
                                                }}
                                              >
                                                <title>
                                                  {seg.tooltipLabel}
                                                </title>
                                              </rect>
                                            </g>
                                          );
                                        })}
                                      </>
                                      )}

                                      {/* Strip Now Divider Notch */}
                                      {fc && (
                                        <line
                                          data-testid="council-3d-hud-trend-confidence-strip-now-divider"
                                          x1={fc.nowDividerX}
                                          y1="0"
                                          x2={fc.nowDividerX}
                                          y2={tl.stripHeight}
                                          stroke="#E9D5FF"
                                          strokeOpacity="0.85"
                                          strokeWidth="0.9"
                                        />
                                      )}
                                    </g>
                                  </svg>

                                  {/* Time Axis Ticks (-15m .. Now [.. +15m .. +30m when Forecast is ON]) */}
                                  {(tl.isZoomedIn || Boolean(fc)) && (
                                    <div
                                      key={`axis-stage-${zoomStageKey}`}
                                      data-testid="council-3d-hud-trend-confidence-zoom-axis"
                                      style={{ width: tl.width }}
                                      className={`relative flex items-center justify-between px-0.5 text-[10px] leading-tight font-mono text-[#94A3B8] leading-none tabular-nums ${zoomTransitionSpec.axisAnimationClass}`}
                                    >
                                      {fc ? (
                                        <>
                                          <span>-15m</span>
                                          <span
                                            style={{
                                              position: 'absolute',
                                              left: `${((fc.nowDividerX / Math.max(1, tl.width)) * 100).toFixed(1)}%`,
                                              transform: 'translateX(-50%)',
                                              color: tl.stabilityColorHex,
                                            }}
                                            className="font-bold"
                                          >
                                            Now
                                          </span>
                                          {tl.isZoomedIn && (
                                            <span
                                              style={{
                                                position: 'absolute',
                                                left: `${((((fc.nowDividerX + tl.width) / 2) / Math.max(1, tl.width)) * 100).toFixed(1)}%`,
                                                transform: 'translateX(-50%)',
                                              }}
                                              className="text-[#67E8F9]/80"
                                            >
                                              +15m
                                            </span>
                                          )}
                                          <span
                                            style={{
                                              color:
                                                fc.projectedEndRegimeSpec
                                                  .colorHex,
                                            }}
                                            className="font-bold"
                                          >
                                            +30m
                                          </span>
                                        </>
                                      ) : (
                                        <>
                                          <span>-15m</span>
                                          <span>-10m</span>
                                          <span>-5m</span>
                                          <span
                                            style={{
                                              color: tl.stabilityColorHex,
                                            }}
                                            className="font-bold"
                                          >
                                            Now
                                          </span>
                                        </>
                                      )}
                                    </div>
                                  )}
                                </div>

                                {/* Trend Confidence Timeline Zoom Controls (1× / 2× / 3×) */}
                                <div
                                  data-testid="council-3d-hud-trend-confidence-zoom-controls"
                                  data-zoom-level={tl.zoomLevel}
                                  data-is-zoomed-in={String(tl.isZoomedIn)}
                                  className="inline-flex items-center rounded border border-[#A855F7]/45 bg-[#120926] overflow-hidden shrink-0"
                                >
                                  <button
                                    type="button"
                                    data-testid="council-3d-hud-trend-confidence-zoom-out-btn"
                                    disabled={tl.zoomLevel === 1}
                                    aria-label="Zoom out Trend Confidence timeline"
                                    title="Zoom out Trend Confidence timeline"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      applyTrendConfidenceZoomLevel((prev) =>
                                        stepTrendConfidenceTimelineZoomLevel(
                                          prev,
                                          'out'
                                        )
                                      );
                                    }}
                                    className="px-1 py-[1px] text-[10px] leading-tight font-mono font-bold text-[#E9D5FF] hover:bg-[#A855F7]/25 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition-colors"
                                  >
                                    −
                                  </button>
                                  <button
                                    type="button"
                                    data-testid="council-3d-hud-trend-confidence-zoom-toggle-btn"
                                    data-zoom-level={tl.zoomLevel}
                                    data-is-zoomed-in={String(tl.isZoomedIn)}
                                    aria-pressed={tl.isZoomedIn}
                                    aria-label={`Cycle Trend Confidence timeline zoom (currently ${TREND_CONFIDENCE_TIMELINE_ZOOM_SPECS[tl.zoomLevel].label})`}
                                    title={`Zoom Trend Confidence timeline (${TREND_CONFIDENCE_TIMELINE_ZOOM_SPECS[tl.zoomLevel].label}): zoom to 2× or 3× to display inline STABLE / DRIFT / VOLATILE regime labels inside each strip segment`}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      applyTrendConfidenceZoomLevel((prev) =>
                                        getNextTrendConfidenceTimelineZoomLevel(
                                          prev
                                        )
                                      );
                                    }}
                                    className={`px-1 py-[1px] border-x border-[#A855F7]/35 text-[10px] leading-tight font-mono font-extrabold tabular-nums cursor-pointer transition-colors ${
                                      tl.isZoomedIn
                                        ? 'bg-[#A855F7]/30 text-white'
                                        : 'text-[#C4B5FD] hover:bg-[#A855F7]/20 hover:text-white'
                                    }`}
                                  >
                                    {
                                      TREND_CONFIDENCE_TIMELINE_ZOOM_SPECS[
                                        tl.zoomLevel
                                      ].label
                                    }
                                  </button>
                                  <button
                                    type="button"
                                    data-testid="council-3d-hud-trend-confidence-zoom-in-btn"
                                    disabled={tl.zoomLevel === 3}
                                    aria-label="Zoom in Trend Confidence timeline"
                                    title="Zoom in Trend Confidence timeline to display inline STABLE / DRIFT / VOLATILE regime labels"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      applyTrendConfidenceZoomLevel((prev) =>
                                        stepTrendConfidenceTimelineZoomLevel(
                                          prev,
                                          'in'
                                        )
                                      );
                                    }}
                                    className="px-1 py-[1px] text-[10px] leading-tight font-mono font-bold text-[#E9D5FF] hover:bg-[#A855F7]/25 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition-colors"
                                  >
                                    +
                                  </button>
                                </div>

                                {/* Explicit Active Market Stability Regime Indicator Badge */}
                                <span
                                  data-testid="council-3d-hud-trend-confidence-regime-badge"
                                  data-active-regime={tl.stabilityRegime}
                                  data-displayed-regime={
                                    displayedRegimeSpec.regime
                                  }
                                  data-is-hover-preview={String(
                                    Boolean(hoveredPt)
                                  )}
                                  aria-label={`Active market stability regime: ${displayedRegimeSpec.shortLabel} (${displayedRegimeSpec.varianceLabel})`}
                                  title={`${displayedRegimeSpec.label} (${displayedRegimeSpec.thresholdRangeLabel}) — ${displayedRegimeSpec.description} · Regimes: STABLE (<5.0% σ, Emerald) · DRIFTING (5.0–9.4% σ, Amber) · VOLATILE (≥9.5% σ, Crimson)`}
                                  style={{
                                    color: displayedRegimeSpec.colorHex,
                                    backgroundColor: displayedRegimeSpec.bgHex,
                                    borderColor: displayedRegimeSpec.borderHex,
                                    boxShadow:
                                      displayedRegimeSpec.glowShadowCss,
                                  }}
                                  className="inline-flex items-center gap-1 px-1.5 py-[1px] rounded border text-[10px] leading-tight font-mono font-extrabold tracking-wide uppercase whitespace-nowrap shrink-0 transition-colors"
                                >
                                  <span
                                    aria-hidden="true"
                                    style={{
                                      backgroundColor:
                                        displayedRegimeSpec.colorHex,
                                      boxShadow: `0 0 5px ${displayedRegimeSpec.colorHex}`,
                                    }}
                                    className="w-1.5 h-1.5 rounded-full shrink-0"
                                  />
                                  <span>{displayedRegimeSpec.shortLabel}</span>
                                </span>

                                <span
                                  data-testid="council-3d-hud-trend-confidence-variance-readout"
                                  data-variance-pct2={tl.historicalVariancePct2}
                                  data-stddev-pct={tl.historicalStdDevPct}
                                  data-stability-regime={tl.stabilityRegime}
                                  style={{
                                    color: hoveredPt
                                      ? hoveredPt.colorHex
                                      : tl.stabilityColorHex,
                                  }}
                                  className="text-[10px] leading-tight font-mono font-bold whitespace-nowrap tabular-nums"
                                >
                                  {hoveredPt
                                    ? `${hoveredPt.isForecast ? 'PROJ ' : ''}${hoveredPt.timeLabel} ${hoveredPt.meanConfidencePct}% (±${hoveredPt.localStdDevPct.toFixed(1)}% σ)`
                                    : tl.formattedVarianceBadge}
                                </span>

                                {fc && (
                                  <span
                                    data-testid="council-3d-hud-trend-confidence-forecast-badge"
                                    data-projected-regime={fc.projectedEndRegime}
                                    data-projected-confidence-pct={
                                      fc.projectedEndConfidencePct
                                    }
                                    data-projected-stddev-pct={
                                      fc.projectedEndStdDevPct
                                    }
                                    title={fc.tooltipSummary}
                                    style={{
                                      color: fc.projectedEndRegimeSpec.colorHex,
                                      backgroundColor:
                                        fc.projectedEndRegimeSpec.bgHex,
                                      borderColor:
                                        fc.projectedEndRegimeSpec.borderHex,
                                    }}
                                    className="inline-flex items-center gap-1 px-1.5 py-[1px] rounded border border-dashed text-[10px] leading-tight font-mono font-extrabold tracking-wide whitespace-nowrap shrink-0 tabular-nums"
                                  >
                                    <span className="text-[#67E8F9]">+30m</span>
                                    <span>→</span>
                                    <span className="uppercase">
                                      {
                                        fc.projectedEndRegimeSpec
                                          .compactSegmentLabel
                                      }
                                    </span>
                                    <span className="opacity-85">
                                      (±{fc.projectedEndStdDevPct.toFixed(1)}% σ)
                                    </span>
                                  </span>
                                )}

                                <button
                                  type="button"
                                  data-testid="council-3d-hud-trend-confidence-csv-columns-toggle"
                                  data-menu-open={String(
                                    showTrendConfidenceCsvColumnMenu
                                  )}
                                  data-active-csv-column-count={
                                    resolveTrendConfidenceCsvActiveHeaders(
                                      trendConfidenceCsvColumns
                                    ).length
                                  }
                                  data-include-raw-score={String(
                                    trendConfidenceCsvColumns.includeRawConfidenceScore
                                  )}
                                  data-include-variance={String(
                                    trendConfidenceCsvColumns.includeVarianceMetrics
                                  )}
                                  aria-expanded={
                                    showTrendConfidenceCsvColumnMenu
                                  }
                                  aria-pressed={
                                    showTrendConfidenceCsvColumnMenu
                                  }
                                  aria-label="Configure Trend Confidence Timeline CSV export columns"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setShowTrendConfidenceCsvColumnMenu(
                                      (prev) => !prev
                                    );
                                  }}
                                  title="Configure CSV Export Columns: toggle specific data columns (e.g., exclude variance, include raw confidence score 0.000–1.000, or include per-persona scores) before downloading CSV"
                                  className={`px-1 py-[1px] rounded border cursor-pointer font-mono font-bold text-[10px] leading-tight shrink-0 whitespace-nowrap transition-colors ${
                                    showTrendConfidenceCsvColumnMenu
                                      ? 'bg-[#A855F7]/30 border-[#A855F7] text-white shadow-[0_0_8px_rgba(168,85,247,0.35)]'
                                      : 'bg-[#120926] border-[#A855F7]/50 text-[#E9D5FF] hover:border-[#A855F7] hover:bg-[#A855F7]/20'
                                  }`}
                                >
                                  ⚙ Cols (
                                  {
                                    resolveTrendConfidenceCsvActiveHeaders(
                                      trendConfidenceCsvColumns
                                    ).length
                                  }
                                  )
                                </button>

                                <button
                                  type="button"
                                  data-testid="council-3d-hud-trend-confidence-export-csv-btn"
                                  data-exported-filename={
                                    exportedTrendConfidenceMeta?.format === 'csv'
                                      ? exportedTrendConfidenceMeta.filename
                                      : ''
                                  }
                                  data-exported-slots={
                                    exportedTrendConfidenceMeta?.format === 'csv'
                                      ? exportedTrendConfidenceMeta.slotCount
                                      : 0
                                  }
                                  data-exported-columns={
                                    exportedTrendConfidenceMeta?.format === 'csv'
                                      ? exportedTrendConfidenceMeta.columnCount ??
                                        0
                                      : 0
                                  }
                                  data-active-csv-columns={resolveTrendConfidenceCsvActiveHeaders(
                                    trendConfidenceCsvColumns,
                                    trendConfidenceCsvColumnOrder
                                  ).join(',')}
                                  aria-label="Export 15m Trend Confidence Timeline as CSV"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    const res =
                                      triggerCouncilTrendConfidenceTimelineDownload(
                                        {
                                          format: 'csv',
                                          indicator: hudTrendOverlayConfidence,
                                          includeExportSettings:
                                            includeHudExportSettings,
                                          csvColumnConfig:
                                            trendConfidenceCsvColumns,
                                          csvColumnOrder:
                                            trendConfidenceCsvColumnOrder,
                                          filenamePrefix:
                                            trendConfidenceCsvFilenamePrefix,
                                          timestampFormat:
                                            trendConfidenceTimestampFormat,
                                          config,
                                        }
                                      );
                                    setExportedTrendConfidenceMeta({
                                      filename: res.filename,
                                      format: res.format,
                                      slotCount: res.slotCount,
                                      columnCount: res.columnCount,
                                      historicalVariancePct2:
                                        res.historicalVariancePct2,
                                      historicalStdDevPct:
                                        res.historicalStdDevPct,
                                    });
                                    setLastHudBatchFeedback(res.feedbackMessage);
                                  }}
                                  title={`Export 15m Trend Confidence Timeline (-15m to Now · ${tl.slotCount} slots · ${resolveTrendConfidenceCsvActiveHeaders(trendConfidenceCsvColumns).length} active columns) as CSV for offline performance auditing`}
                                  className={`px-1 py-[1px] rounded border cursor-pointer font-mono font-bold text-[10px] leading-tight shrink-0 whitespace-nowrap transition-colors ${
                                    exportedTrendConfidenceMeta?.format === 'csv'
                                      ? 'bg-[#00F59B]/25 border-[#00F59B] text-[#00F59B]'
                                      : 'bg-[#120926] border-[#00F59B]/45 text-[#00F59B] hover:border-[#00F59B] hover:bg-[#00F59B]/15'
                                  }`}
                                >
                                  {exportedTrendConfidenceMeta?.format === 'csv'
                                    ? `⬇ CSV [OK·${exportedTrendConfidenceMeta.columnCount ?? resolveTrendConfidenceCsvActiveHeaders(trendConfidenceCsvColumns).length}c]`
                                    : '⬇ CSV'}
                                </button>

                                <button
                                  type="button"
                                  data-testid="council-3d-hud-trend-confidence-export-json-btn"
                                  data-exported-filename={
                                    exportedTrendConfidenceMeta?.format ===
                                    'json'
                                      ? exportedTrendConfidenceMeta.filename
                                      : ''
                                  }
                                  data-exported-slots={
                                    exportedTrendConfidenceMeta?.format ===
                                    'json'
                                      ? exportedTrendConfidenceMeta.slotCount
                                      : 0
                                  }
                                  data-include-export-settings={String(
                                    includeHudExportSettings
                                  )}
                                  aria-label="Export 15m Trend Confidence Timeline as JSON"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    const res =
                                      triggerCouncilTrendConfidenceTimelineDownload(
                                        {
                                          format: 'json',
                                          indicator: hudTrendOverlayConfidence,
                                          includeExportSettings:
                                            includeHudExportSettings,
                                          filenamePrefix:
                                            trendConfidenceCsvFilenamePrefix,
                                          timestampFormat:
                                            trendConfidenceTimestampFormat,
                                          config,
                                        }
                                      );
                                    setExportedTrendConfidenceMeta({
                                      filename: res.filename,
                                      format: res.format,
                                      slotCount: res.slotCount,
                                      columnCount: res.columnCount,
                                      historicalVariancePct2:
                                        res.historicalVariancePct2,
                                      historicalStdDevPct:
                                        res.historicalStdDevPct,
                                    });
                                    setLastHudBatchFeedback(res.feedbackMessage);
                                  }}
                                  title={`Export 15m Trend Confidence Timeline (-15m to Now · ${tl.slotCount} slots · ${tl.formattedVarianceBadge}) as JSON for offline performance auditing`}
                                  className={`px-1 py-[1px] rounded border cursor-pointer font-mono font-bold text-[10px] leading-tight shrink-0 whitespace-nowrap transition-colors ${
                                    exportedTrendConfidenceMeta?.format ===
                                    'json'
                                      ? 'bg-[#22D3EE]/25 border-[#22D3EE] text-[#22D3EE]'
                                      : 'bg-[#120926] border-[#22D3EE]/45 text-[#22D3EE] hover:border-[#22D3EE] hover:bg-[#22D3EE]/15'
                                  }`}
                                >
                                  {exportedTrendConfidenceMeta?.format ===
                                  'json'
                                    ? '⬇ JSON [OK]'
                                    : '⬇ JSON'}
                                </button>
                                </div>

                                {/* Dynamic Market Stability Regime Color Legend (Green=Stable · Amber=Drift · Red=Volatile) & Regime History CSV Download */}
                                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 pt-1 pb-0.5 border-t border-[#8B5CF6]/20 text-[10px] leading-tight font-mono leading-none tabular-nums overflow-visible">
                                  <div
                                    data-testid="council-3d-hud-trend-confidence-regime-legend"
                                    data-active-regime={tl.stabilityRegime}
                                    data-highlighted-regime={
                                      hoveredTrendConfidenceLegendRegime ??
                                      hoveredPt?.stabilityRegime ??
                                      tl.stabilityRegime
                                    }
                                    role="list"
                                    aria-label="Market stability regime color legend: Green equals Stable, Amber equals Drift, Red equals Volatile"
                                    className="flex flex-wrap items-center gap-x-2.5 gap-y-1 overflow-visible"
                                  >
                                    <span className="text-[#94A3B8] uppercase tracking-wide font-semibold">
                                      Regime Key:
                                    </span>
                                    {legendItems.map((item) => {
                                      const springTransition =
                                        prefersReducedMotion
                                          ? { duration: 0.1 }
                                          : TREND_CONFIDENCE_LEGEND_SPRING_TRANSITION;
                                      const hoverMotionTarget = {
                                        scale: prefersReducedMotion
                                          ? 1
                                          : TREND_CONFIDENCE_LEGEND_HOVER_SCALE,
                                        y: prefersReducedMotion ? 0 : -0.5,
                                        filter: `brightness(${TREND_CONFIDENCE_LEGEND_HOVER_BRIGHTNESS})`,
                                        color: item.colorHex,
                                        backgroundColor: item.bgHex,
                                        borderColor: item.colorHex,
                                        boxShadow: item.hoverGlowShadowCss,
                                      };
                                      return (
                                        <motion.button
                                          key={item.regime}
                                          type="button"
                                          role="listitem"
                                          data-testid={`council-3d-hud-trend-confidence-legend-${item.regime.toLowerCase()}`}
                                          data-regime={item.regime}
                                          data-slot-count={item.slotCount}
                                          data-share-pct={item.sharePct}
                                          data-active-now={String(
                                            item.isActiveNow
                                          )}
                                          data-hovered={String(item.isHovered)}
                                          data-highlighted={String(
                                            item.isHighlighted
                                          )}
                                          data-motion-spring="true"
                                          data-brightness={String(
                                            item.brightness
                                          )}
                                          initial={false}
                                          animate={{
                                            scale: prefersReducedMotion
                                              ? 1
                                              : item.hoverScale,
                                            y:
                                              prefersReducedMotion ||
                                              !item.isHovered
                                                ? 0
                                                : -0.5,
                                            filter: `brightness(${item.brightness})`,
                                            color: item.isHighlighted
                                              ? item.colorHex
                                              : '#CBD5E1',
                                            backgroundColor: item.isHighlighted
                                              ? item.bgHex
                                              : 'rgba(0, 0, 0, 0)',
                                            borderColor: item.isHovered
                                              ? item.colorHex
                                              : item.isHighlighted
                                                ? item.borderHex
                                                : 'rgba(139, 92, 246, 0.16)',
                                            boxShadow: item.isHovered
                                              ? item.hoverGlowShadowCss
                                              : item.isHighlighted
                                                ? item.glowShadowCss
                                                : '0 0 0px rgba(0, 0, 0, 0)',
                                          }}
                                          whileHover={hoverMotionTarget}
                                          whileFocus={hoverMotionTarget}
                                          whileTap={
                                            prefersReducedMotion
                                              ? undefined
                                              : { scale: 1.01, y: 0 }
                                          }
                                          transition={springTransition}
                                          onMouseEnter={() =>
                                            setHoveredTrendConfidenceLegendRegime(
                                              item.regime
                                            )
                                          }
                                          onMouseLeave={() =>
                                            setHoveredTrendConfidenceLegendRegime(
                                              null
                                            )
                                          }
                                          onFocus={() =>
                                            setHoveredTrendConfidenceLegendRegime(
                                              item.regime
                                            )
                                          }
                                          onBlur={() =>
                                            setHoveredTrendConfidenceLegendRegime(
                                              null
                                            )
                                          }
                                          title={`${item.legendLabel} (${item.thresholdRangeLabel}) — ${item.slotCount}/${tl.slotCount} slots (${item.sharePct}%) · ${item.description}`}
                                          className="tc-regime-legend-item inline-flex items-center gap-1 px-1.5 py-[2px] rounded border cursor-pointer whitespace-nowrap"
                                        >
                                          <motion.span
                                            aria-hidden="true"
                                            initial={false}
                                            animate={{
                                              scale: prefersReducedMotion
                                                ? 1
                                                : item.swatchHoverScale,
                                              boxShadow: item.isHovered
                                                ? `0 0 8px ${item.colorHex}, 0 0 2px #FFFFFF`
                                                : item.isHighlighted
                                                  ? `0 0 4px ${item.colorHex}`
                                                  : '0 0 0px rgba(0, 0, 0, 0)',
                                            }}
                                            transition={springTransition}
                                            style={{
                                              backgroundColor: item.colorHex,
                                            }}
                                            className="tc-regime-legend-swatch w-1.5 h-1.5 rounded-[1.5px] shrink-0"
                                          />
                                          <span className="font-bold">
                                            {item.legendLabel}
                                          </span>
                                          <span className="opacity-75">
                                            ({item.thresholdRangeLabel} ·{' '}
                                            {item.sharePct}%)
                                          </span>
                                          {item.isActiveNow && (
                                            <span
                                              style={{ color: item.colorHex }}
                                              className="font-extrabold uppercase tracking-wide"
                                            >
                                              • NOW
                                            </span>
                                          )}
                                        </motion.button>
                                      );
                                    })}
                                  </div>

                                  <div className="ml-auto flex flex-wrap items-center gap-1.5">
                                    <button
                                      type="button"
                                      data-testid="council-3d-hud-trend-confidence-forecast-toggle"
                                      data-forecast-enabled={String(
                                        showTrendConfidenceRegimeForecast
                                      )}
                                      data-projected-regime={
                                        fc ? fc.projectedEndRegime : ''
                                      }
                                      aria-pressed={
                                        showTrendConfidenceRegimeForecast
                                      }
                                      aria-label="Forecast Market Regime for next 30 minutes"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setHoveredTrendConfidenceSlotIndex(null);
                                        setShowTrendConfidenceRegimeForecast(
                                          (prev) => !prev
                                        );
                                      }}
                                      title={
                                        fc
                                          ? `${fc.tooltipSummary} (click to hide 30m projected stability regime band)`
                                          : 'Extrapolate the current 15m trend into a projected stability regime band for the next 30 minutes (+30m) using the D3 chart'
                                      }
                                      className={`inline-flex items-center gap-1 px-1.5 py-[2px] rounded border cursor-pointer font-mono font-bold text-[10px] leading-tight shrink-0 whitespace-nowrap transition-all ${
                                        showTrendConfidenceRegimeForecast
                                          ? 'bg-[#22D3EE]/20 border-[#22D3EE] text-[#67E8F9] shadow-[0_0_8px_rgba(34,211,238,0.3)]'
                                          : 'bg-[#120926] border-[#22D3EE]/45 text-[#BAE6FD] hover:border-[#22D3EE] hover:text-white hover:bg-[#22D3EE]/12'
                                      }`}
                                    >
                                      <span
                                        aria-hidden="true"
                                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                          showTrendConfidenceRegimeForecast
                                            ? 'bg-[#22D3EE] shadow-[0_0_5px_#22D3EE]'
                                            : 'bg-[#64748B]'
                                        }`}
                                      />
                                      <span>Forecast Market Regime</span>
                                      {showTrendConfidenceRegimeForecast && (
                                        <span className="px-1 py-[0.5px] rounded bg-[#22D3EE]/20 text-[10px] leading-tight font-extrabold text-[#A5F3FC] tracking-wide">
                                          +30M
                                        </span>
                                      )}
                                    </button>

                                    <button
                                      type="button"
                                      data-testid="council-3d-hud-trend-confidence-download-regime-history-btn"
                                      data-exported-filename={
                                        exportedRegimeHistoryMeta?.filename ?? ''
                                      }
                                      data-exported-rows={
                                        exportedRegimeHistoryMeta?.rowCount ?? 0
                                      }
                                      data-exported-blocks={
                                        exportedRegimeHistoryMeta?.blockCount ?? 0
                                      }
                                      data-exported-transitions={
                                        exportedRegimeHistoryMeta?.transitionCount ??
                                        0
                                      }
                                      aria-label="Download Regime History as structured CSV"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        const res =
                                          triggerTrendConfidenceRegimeHistoryDownload(
                                            {
                                              indicator: hudTrendOverlayConfidence,
                                              timestampFormat:
                                                trendConfidenceTimestampFormat,
                                            }
                                          );
                                        setExportedRegimeHistoryMeta({
                                          filename: res.filename,
                                          rowCount: res.rowCount,
                                          blockCount: res.blockCount,
                                          transitionCount: res.transitionCount,
                                          activeRegime: res.activeRegime,
                                        });
                                        setLastHudBatchFeedback(
                                          res.feedbackMessage
                                        );
                                      }}
                                      title={`Download historical market regime sequence (-15m to Now · ${tl.slotCount} slots · ${tl.stabilityRegimeBlocks.length} regime blocks) as a structured CSV file`}
                                      className={`inline-flex items-center gap-1 px-1.5 py-[2px] rounded border cursor-pointer font-mono font-bold text-[10px] leading-tight shrink-0 whitespace-nowrap transition-colors ${
                                        exportedRegimeHistoryMeta
                                          ? 'bg-[#00F59B]/20 border-[#00F59B] text-[#00F59B]'
                                          : 'bg-[#120926] border-[#A78BFA]/50 text-[#DDD6FE] hover:border-[#00F59B] hover:text-[#00F59B] hover:bg-[#00F59B]/10'
                                      }`}
                                    >
                                      <span>⬇</span>
                                      <span>
                                        {exportedRegimeHistoryMeta
                                          ? `Download Regime History [OK · ${exportedRegimeHistoryMeta.rowCount}]`
                                          : 'Download Regime History'}
                                      </span>
                                    </button>
                                  </div>
                                </div>
                              </div>
                            );
                          })()}

                          <button
                            type="button"
                            data-testid="council-3d-hud-trend-overlay-autocycle-toggle"
                            data-autocycle-enabled={String(
                              trendOverlayAutoCycle.enabled
                            )}
                            data-autocycle-interval-seconds={
                              trendOverlayAutoCycle.intervalSeconds
                            }
                            data-autocycle-remaining-seconds={
                              trendOverlayAutoCycle.remainingSeconds
                            }
                            data-autocycle-cycle-count={
                              trendOverlayAutoCycle.cycleCount
                            }
                            aria-label="Toggle 60-second Auto-Cycle mode for Show Trend Overlay"
                            aria-pressed={trendOverlayAutoCycle.enabled}
                            onClick={() => {
                              setTrendOverlayAutoCycle((prev) => {
                                const res =
                                  toggleCouncilHudTrendOverlayAutoCycle(prev);
                                if (res.statusMessage) {
                                  setLastHudBatchFeedback(res.statusMessage);
                                }
                                return res.nextState;
                              });
                            }}
                            title={`Toggle 60-second Auto-Cycle mode for Show Trend Overlay: periodically toggles predicted latency trend line visibility every ${TREND_OVERLAY_AUTOCYCLE_INTERVAL_SECONDS} seconds so you can compare clean vs. forecast sparkline states hands-free`}
                            className={`px-1.5 py-0.5 border-l border-[#A855F7]/40 cursor-pointer font-bold text-[10px] leading-tight shrink-0 whitespace-nowrap transition-colors ${
                              trendOverlayAutoCycle.enabled
                                ? 'bg-[#22D3EE]/25 text-[#22D3EE]'
                                : 'bg-[#120926] text-[#C4B5FD] hover:bg-[#8B5CF6]/25 hover:text-white'
                            }`}
                          >
                            {trendOverlayAutoCycle.enabled
                              ? `⟳ 60s ON (${trendOverlayAutoCycle.remainingSeconds}s)`
                              : '⟳ 60s Auto'}
                          </button>
                          {trendOverlayAutoCycle.enabled && (
                            <button
                              type="button"
                              data-testid="council-3d-hud-trend-overlay-autocycle-step-btn"
                              aria-label="Advance 60-second Show Trend Overlay auto-cycle immediately"
                              onClick={() => {
                                setTrendOverlayAutoCycle((prev) => {
                                  const stepped =
                                    stepCouncilHudTrendOverlayAutoCycleTick(
                                      prev,
                                      TREND_OVERLAY_AUTOCYCLE_INTERVAL_SECONDS
                                    );
                                  if (stepped.statusMessage) {
                                    setLastHudBatchFeedback(
                                      stepped.statusMessage
                                    );
                                  }
                                  return stepped.nextState;
                                });
                              }}
                              title="Trigger the next 60s Auto-Cycle flip immediately and reset the 60s timer"
                              className="px-1.5 py-0.5 border-l border-[#22D3EE]/40 bg-[#080512] text-[#22D3EE] hover:bg-[#22D3EE]/20 cursor-pointer font-bold text-[10px] leading-tight shrink-0 whitespace-nowrap transition-colors"
                            >
                              ⏭ Flip ({trendOverlayAutoCycle.cycleCount})
                            </button>
                          )}
                        </div>
                        <button
                          type="button"
                          data-testid="council-3d-hud-sticky-notes-toggle"
                          data-annotated-count={stickySummary.totalAnnotatedCount}
                          aria-pressed={activeStickyNotePersona !== null}
                          onClick={() =>
                            setActiveStickyNotePersona((prev) =>
                              prev
                                ? null
                                : selectedHudPersonas[0] ||
                                  stickySummary.annotatedPersonaIds[0] ||
                                  'RISK'
                            )
                          }
                          title="Open Team Sticky Notes & Color-Coded Anomaly Labels Manager to document why Council agents were muted or flagged"
                          className={`px-2 py-0.5 rounded border cursor-pointer font-semibold text-[10px] leading-tight shrink-0 whitespace-nowrap transition-colors ${
                            activeStickyNotePersona !== null
                              ? 'bg-[#F59E0B]/25 border-[#F59E0B] text-[#FEF3C7] shadow-[0_0_10px_rgba(245,158,11,0.3)]'
                              : stickySummary.totalAnnotatedCount > 0
                                ? 'bg-[#120926] border-[#F59E0B]/60 text-[#FDE68A] hover:border-[#F59E0B]'
                                : 'bg-[#120926] border-[#8B5CF6]/50 text-[#E9D5FF] hover:border-[#F59E0B]'
                          }`}
                        >
                          📌 Notes ({stickySummary.totalAnnotatedCount})
                        </button>
                        <input
                          ref={hudNotesFileInputRef}
                          type="file"
                          accept=".json,application/json"
                          aria-label="Import Council sticky notes JSON file"
                          data-testid="council-3d-hud-import-notes-file-input"
                          onChange={handleHudNotesFileInputChange}
                          className="hidden"
                        />
                        <button
                          type="button"
                          data-testid="council-3d-hud-import-notes-json-btn"
                          data-imported-notes-filename={
                            importedNotesJsonMeta?.filename || ''
                          }
                          data-imported-notes-count={
                            importedNotesJsonMeta?.importedCount ?? 0
                          }
                          onClick={() => hudNotesFileInputRef.current?.click()}
                          title="Import Council persona sticky notes and color-coded labels from a JSON backup file"
                          className={`px-2 py-0.5 rounded border cursor-pointer font-semibold text-[10px] leading-tight shrink-0 whitespace-nowrap transition-colors ${
                            importedNotesJsonMeta
                              ? 'bg-[#22D3EE]/20 border-[#22D3EE] text-[#22D3EE]'
                              : 'bg-[#120926] border-[#22D3EE]/55 text-[#22D3EE] hover:border-[#22D3EE] hover:bg-[#22D3EE]/15'
                          }`}
                        >
                          {importedNotesJsonMeta
                            ? `Imported Notes (${importedNotesJsonMeta.importedCount})`
                            : 'Import Notes JSON'}
                        </button>
                        <button
                          type="button"
                          data-testid="council-3d-hud-export-notes-json-btn"
                          data-exported-notes-filename={
                            exportedNotesJsonMeta?.filename || ''
                          }
                          data-exported-notes-count={
                            exportedNotesJsonMeta?.annotatedCount ?? 0
                          }
                          onClick={() => handleExportStickyAnnotationsJson()}
                          title="Export all Council persona sticky notes and color-coded labels as a single JSON backup file"
                          className={`px-2 py-0.5 rounded border cursor-pointer font-semibold text-[10px] leading-tight shrink-0 whitespace-nowrap transition-colors ${
                            exportedNotesJsonMeta
                              ? 'bg-[#00F59B]/20 border-[#00F59B] text-[#00F59B]'
                              : 'bg-[#120926] border-[#F59E0B]/55 text-[#FDE68A] hover:border-[#00F59B] hover:text-[#00F59B]'
                          }`}
                        >
                          {exportedNotesJsonMeta
                            ? `Notes JSON (${exportedNotesJsonMeta.annotatedCount})`
                            : 'Export Notes JSON'}
                        </button>
                        <button
                          type="button"
                          data-testid="council-3d-hud-download-csv-btn"
                          data-exported-csv-filename={
                            exportedHudCsvMeta?.filename || ''
                          }
                          data-exported-csv-rows={exportedHudCsvMeta?.rowCount || 0}
                          data-exported-csv-personas={
                            exportedHudCsvMeta?.personaCount || 0
                          }
                          onClick={() => {
                            const res =
                              triggerCouncilVisiblePersonasLatencyCsvDownload({
                                config,
                                visiblePersonas: filteredHud.visiblePersonas,
                                fleetAvgMs: hudLatency.fleetAvgMs,
                                tickStep: hudTick,
                                simulateDegradedSpikes: hudSimulateDegradedSpikes,
                                personaSpikeBoostsMs: hudPersonaSpikeBoosts,
                              });
                            setExportedHudCsvMeta({
                              filename: res.filename,
                              rowCount: res.rowCount,
                              personaCount: res.personaCount,
                            });
                            setLastHudBatchFeedback(
                              `Downloaded ${res.filename} (${res.rowCount} rows · ${res.personaCount} visible personas)`
                            );
                          }}
                          title={`Download full 1h latency history (${filteredHud.visibleCount * 60} rows across ${filteredHud.visibleCount} visible personas) as CSV for offline performance analysis`}
                          className={`px-2 py-0.5 rounded border cursor-pointer font-semibold text-[10px] leading-tight shrink-0 whitespace-nowrap transition-colors ${
                            exportedHudCsvMeta
                              ? 'bg-[#00F59B]/20 border-[#00F59B] text-[#00F59B] shadow-[0_0_8px_rgba(0,245,155,0.25)]'
                              : 'bg-[#120926] border-[#00F59B]/55 text-[#00F59B] hover:border-[#00F59B] hover:bg-[#00F59B]/15'
                          }`}
                        >
                          {exportedHudCsvMeta
                            ? `Download CSV (${exportedHudCsvMeta.rowCount}r)`
                            : 'Download CSV'}
                        </button>
                        <button
                          type="button"
                          data-testid="council-3d-hud-export-settings-toggle-btn"
                          data-include-export-settings={String(
                            includeHudExportSettings
                          )}
                          aria-pressed={includeHudExportSettings}
                          onClick={() => {
                            setIncludeHudExportSettings((prev) => {
                              const next = !prev;
                              setLastHudBatchFeedback(
                                next
                                  ? 'Export Settings: ON — JSON snapshots will include current latency thresholds & model routing configurations'
                                  : 'Export Settings: OFF — JSON snapshots will omit latency threshold & model routing configuration blocks'
                              );
                              return next;
                            });
                          }}
                          title="Toggle including current global/persona latency thresholds and LLM model routing configurations in exported JSON file snapshots"
                          className={`px-2 py-0.5 rounded border cursor-pointer font-semibold text-[10px] leading-tight shrink-0 whitespace-nowrap transition-colors ${
                            includeHudExportSettings
                              ? 'bg-[#00F59B]/20 border-[#00F59B] text-[#00F59B] shadow-[0_0_8px_rgba(0,245,155,0.22)]'
                              : 'bg-[#120926] border-[#8B5CF6]/45 text-[#94A3B8] hover:border-[#A855F7] hover:text-[#E9D5FF]'
                          }`}
                        >
                          {includeHudExportSettings
                            ? 'Export Settings: ON'
                            : 'Export Settings: OFF'}
                        </button>
                        <button
                          type="button"
                          data-testid="council-3d-hud-download-selected-json-btn"
                          data-exported-selected-json-filename={
                            exportedSelectedLatencyJsonMeta?.filename || ''
                          }
                          data-exported-selected-json-personas={
                            exportedSelectedLatencyJsonMeta?.personaCount || 0
                          }
                          data-exported-selected-json-samples={
                            exportedSelectedLatencyJsonMeta?.totalSampleCount || 0
                          }
                          data-selection-scope={
                            exportedSelectedLatencyJsonMeta?.selectionScope || ''
                          }
                          data-include-export-settings={String(
                            includeHudExportSettings
                          )}
                          onClick={() => {
                            const res =
                              triggerCouncilSelectedPersonasLatencyJsonDownload({
                                config,
                                selectedIds: selectedHudPersonas,
                                visiblePersonas: filteredHud.visiblePersonas,
                                allowVisibleFallback: true,
                                tickStep: hudTick,
                                simulateDegradedSpikes: hudSimulateDegradedSpikes,
                                personaSpikeBoostsMs: hudPersonaSpikeBoosts,
                                includeExportSettings: includeHudExportSettings,
                              });
                            setExportedSelectedLatencyJsonMeta({
                              filename: res.filename,
                              personaCount: res.personaCount,
                              totalSampleCount: res.totalSampleCount,
                              exportedPersonaIds: res.exportedPersonaIds,
                              selectionScope: res.selectionScope,
                            });
                            setLastHudBatchFeedback(res.feedbackMessage);
                          }}
                          title={
                            selectionSummary.selectedCount > 0
                              ? `Bulk export raw 1h latency logs & session snapshots (${selectionSummary.selectedCount * 60} samples across ${selectionSummary.selectedCount} selected personas: ${selectionSummary.selectedIds.join(', ')}) as JSON for offline debugging`
                              : `Bulk export raw 1h latency logs & session snapshots (${filteredHud.visibleCount * 60} samples across ${filteredHud.visibleCount} visible personas) as JSON for offline debugging`
                          }
                          className={`px-2 py-0.5 rounded border cursor-pointer font-semibold text-[10px] leading-tight shrink-0 whitespace-nowrap transition-colors ${
                            exportedSelectedLatencyJsonMeta
                              ? 'bg-[#00F59B]/20 border-[#00F59B] text-[#00F59B] shadow-[0_0_8px_rgba(0,245,155,0.25)]'
                              : selectionSummary.selectedCount > 0
                                ? 'bg-[#A855F7]/25 border-[#A855F7] text-[#E9D5FF] hover:border-[#00F59B] hover:text-[#00F59B]'
                                : 'bg-[#120926] border-[#A855F7]/55 text-[#E9D5FF] hover:border-[#00F59B] hover:text-[#00F59B]'
                          }`}
                        >
                          {exportedSelectedLatencyJsonMeta
                            ? `Bulk JSON (${exportedSelectedLatencyJsonMeta.personaCount}p·${exportedSelectedLatencyJsonMeta.totalSampleCount}s)`
                            : selectionSummary.selectedCount > 0
                              ? `Export Selected JSON (${selectionSummary.selectedCount}p)`
                              : 'Bulk Latency JSON'}
                        </button>
                        <button
                          type="button"
                          data-testid="council-3d-hud-export-json-btn"
                          data-exported-filename={exportedHudJsonFile || ''}
                          data-include-export-settings={String(
                            includeHudExportSettings
                          )}
                          onClick={() => {
                            const res = triggerCouncilLatencyJsonDownload(
                              config,
                              hudTick,
                              undefined,
                              { includeExportSettings: includeHudExportSettings }
                            );
                            setExportedHudJsonFile(res.filename);
                            setLastHudBatchFeedback(
                              `Exported ${res.filename} (${
                                res.exportSettingsIncluded
                                  ? 'includes latency thresholds & model routing'
                                  : 'metrics only'
                              })`
                            );
                          }}
                          title="Export current persona latency session metrics to JSON log file"
                          className={`px-2 py-0.5 rounded border cursor-pointer font-semibold text-[10px] leading-tight shrink-0 whitespace-nowrap transition-colors ${
                            exportedHudJsonFile
                              ? 'bg-[#00F59B]/20 border-[#00F59B] text-[#00F59B]'
                              : 'bg-[#120926] border-[#06B6D4]/55 text-[#22D3EE] hover:border-[#06B6D4] hover:bg-[#06B6D4]/15'
                          }`}
                        >
                          {exportedHudJsonFile ? 'Exported [OK]' : 'Export JSON'}
                        </button>
                        <button
                          type="button"
                          data-testid="council-3d-hud-select-all-btn"
                          aria-pressed={allVisibleSelected}
                          onClick={() => handleSelectAllHudPersonas(visiblePersonaIds)}
                          title={
                            allVisibleSelected
                              ? 'Deselect all visible Council personas (Keyboard Shortcut: S)'
                              : 'Select all visible Council personas for batch action (Keyboard Shortcut: S)'
                          }
                          className={`px-2 py-0.5 rounded border cursor-pointer font-semibold text-[10px] leading-tight shrink-0 whitespace-nowrap transition-colors inline-flex items-center gap-1 ${
                            selectionSummary.selectedCount > 0
                              ? 'bg-[#00F59B]/25 border-[#00F59B] text-[#00F59B] shadow-[0_0_8px_rgba(0,245,155,0.28)]'
                              : 'bg-[#120926] border-[#A855F7]/55 text-[#E9D5FF] hover:border-[#00F59B]'
                          }`}
                        >
                          <span>
                            {allVisibleSelected
                              ? 'Deselect All'
                              : selectionSummary.selectedCount > 0
                                ? `Select All (${selectionSummary.selectedCount}/${visiblePersonaIds.length})`
                                : 'Select All'}
                          </span>
                          <kbd className="px-1 py-0.2 rounded bg-[#080512]/90 border border-[#00F59B]/40 text-[#00F59B] text-[10px] leading-tight font-bold">
                            S
                          </kbd>
                        </button>
                        <button
                          type="button"
                          data-testid="council-3d-hud-select-none-btn"
                          disabled={selectionSummary.selectedCount === 0}
                          onClick={handleSelectNoneHudPersonas}
                          title="Select None — quickly clear all currently selected Council personas without relying on the Escape key"
                          className={`px-2 py-0.5 rounded border font-semibold text-[10px] leading-tight shrink-0 whitespace-nowrap transition-colors inline-flex items-center gap-1 ${
                            selectionSummary.selectedCount > 0
                              ? 'bg-[#120926] border-[#A855F7] text-[#E9D5FF] hover:bg-[#A855F7]/25 cursor-pointer'
                              : 'bg-[#120926]/50 border-[#8B5CF6]/20 text-[#A78BFA]/40 cursor-not-allowed'
                          }`}
                        >
                          <span>Select None</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveView('API Keys')}
                          className="px-2 py-0.5 rounded bg-[#A855F7]/25 border border-[#A855F7] text-white hover:bg-[#A855F7]/40 cursor-pointer font-semibold text-[10px] leading-tight shrink-0 whitespace-nowrap"
                        >
                          <span>Route Models</span>
                        </button>
                      </div>
                    </div>

                    <div
                      data-testid="council-3d-hud-collapsible-body"
                      data-collapsed={String(isCouncilOverlayMinimized)}
                      className={
                        isCouncilOverlayMinimized
                          ? 'hidden'
                          : 'w-full flex flex-col items-end gap-1.5'
                      }
                    >
                    <MarketStabilityRegimeProgressionD3Chart
                      timelineD3={hudTrendOverlayConfidence.timelineD3}
                      forecastEnabled={showTrendConfidenceRegimeForecast}
                      onToggleForecast={() => {
                        setHoveredTrendConfidenceSlotIndex(null);
                        setShowTrendConfidenceRegimeForecast((prev) => !prev);
                      }}
                      hoveredSlotIndex={hoveredTrendConfidenceSlotIndex}
                      onHoverSlotIndex={setHoveredTrendConfidenceSlotIndex}
                      hoveredRegime={hoveredTrendConfidenceLegendRegime}
                      onHoverRegime={setHoveredTrendConfidenceLegendRegime}
                    />
                    {showTrendConfidenceCsvColumnMenu && (() => {
                      const csvPreviewTable =
                        buildTrendConfidenceCsvPreviewTable({
                          indicator: hudTrendOverlayConfidence,
                          columnConfig: trendConfidenceCsvColumns,
                          customColumnOrder: trendConfidenceCsvColumnOrder,
                        });
                      const resolvedCsvFilenameSpec =
                        resolveTrendConfidenceCsvExportFilename({
                          customPrefix: trendConfidenceCsvFilenamePrefix,
                          format: 'csv',
                          timestampFormat: trendConfidenceTimestampFormat,
                        });
                      const activeCsvPresetId =
                        resolveActiveTrendConfidenceCsvPresetId(
                          trendConfidenceCsvColumns,
                          savedTrendConfidenceCsvPresets,
                          trendConfidenceCsvColumnOrder,
                          selectedSavedTrendConfidencePresetId
                        );
                      const activeCsvHeaders = csvPreviewTable.headers;
                      const activeInfoSpec =
                        activeTrendConfidenceCsvColumnInfoKey
                          ? getTrendConfidenceCsvColumnOptionSpec(
                              activeTrendConfidenceCsvColumnInfoKey
                            )
                          : null;
                      const csvColumnSearchResult =
                        filterTrendConfidenceCsvColumnsByQuery(
                          trendConfidenceCsvColumnSearchQuery,
                          trendConfidenceCsvColumns
                        );
                      const hasActiveColumnSearchQuery =
                        trendConfidenceCsvColumnSearchQuery.trim().length > 0;
                      const matchedHeaderSet = new Set(
                        csvColumnSearchResult.matchedHeaders
                      );
                      const activePreviewMatchedHeaders =
                        activeCsvHeaders.filter((h) => matchedHeaderSet.has(h));
                      const thematicCategoryGroups =
                        groupTrendConfidenceCsvOptionsByThematicCategory(
                          csvColumnSearchResult.matchedOptionSpecs,
                          trendConfidenceCsvColumns
                        );
                      const activeThematicPresetGroup =
                        thematicCategoryGroups.find(
                          (g) => g.isThematicPresetActive
                        );
                      const effectiveSelectPresetValue =
                        activeCsvPresetId === 'custom' &&
                        activeThematicPresetGroup
                          ? activeThematicPresetGroup.category.thematicPresetId
                          : activeCsvPresetId;
                      const renderCsvSearchHighlightedText = (
                        text: string,
                        highlightTestId?: string
                      ) => {
                        const segments =
                          splitTrendConfidenceSearchHighlightSegments(
                            text,
                            trendConfidenceCsvColumnSearchQuery
                          );
                        return segments.map((seg, segIdx) =>
                          seg.isMatch ? (
                            <mark
                              key={segIdx}
                              data-search-highlight="true"
                              data-testid={
                                highlightTestId
                                  ? `${highlightTestId}-mark-${segIdx}`
                                  : undefined
                              }
                              className="bg-[#F59E0B]/35 text-[#FEF08A] px-0.5 rounded font-bold ring-1 ring-[#F59E0B]/60"
                            >
                              {seg.text}
                            </mark>
                          ) : (
                            <span key={segIdx}>{seg.text}</span>
                          )
                        );
                      };
                      return (
                        <div
                          data-testid="council-3d-hud-trend-confidence-csv-columns-panel"
                          data-active-column-count={activeCsvHeaders.length}
                          data-active-columns={activeCsvHeaders.join(',')}
                          data-active-preset={activeCsvPresetId}
                          data-thematic-category-count={
                            thematicCategoryGroups.length
                          }
                          data-thematic-categories={thematicCategoryGroups
                            .map((g) => g.category.label)
                            .join(',')}
                          data-saved-preset-count={
                            savedTrendConfidenceCsvPresets.length
                          }
                          data-column-search-query={
                            trendConfidenceCsvColumnSearchQuery
                          }
                          data-column-search-match-count={
                            csvColumnSearchResult.totalMatchedCount
                          }
                          data-filename-prefix-input={
                            trendConfidenceCsvFilenamePrefix
                          }
                          data-timestamp-format={
                            resolvedCsvFilenameSpec.timestampFormat
                          }
                          data-sanitized-filename-prefix={
                            resolvedCsvFilenameSpec.sanitizedPrefix
                          }
                          data-resolved-filename-template={
                            resolvedCsvFilenameSpec.templatePattern
                          }
                          data-resolved-csv-filename={
                            resolvedCsvFilenameSpec.csvFilename
                          }
                          data-resolved-json-filename={
                            resolvedCsvFilenameSpec.jsonFilename
                          }
                          data-include-raw-score={String(
                            trendConfidenceCsvColumns.includeRawConfidenceScore
                          )}
                          data-include-variance={String(
                            trendConfidenceCsvColumns.includeVarianceMetrics
                          )}
                          data-include-persona-minmax={String(
                            trendConfidenceCsvColumns.includePersonaMinMax
                          )}
                          data-include-confidence-bands={String(
                            trendConfidenceCsvColumns.includeConfidenceBands
                          )}
                          data-include-per-persona-scores={String(
                            trendConfidenceCsvColumns.includePerPersonaScores
                          )}
                          data-active-info-key={
                            activeTrendConfidenceCsvColumnInfoKey || ''
                          }
                          className="w-full flex flex-col gap-1.5 px-2.5 py-1.5 rounded border border-[#A855F7]/60 bg-[#0E0720]/95 text-[10px] leading-tight tabular-nums shadow-[0_0_14px_rgba(168,85,247,0.22)]"
                        >
                          {/* Search Bar & 1-Click 23-Metric Quick-Toggle Filter */}
                          <div
                            data-testid="council-3d-hud-trend-confidence-csv-column-search-bar"
                            data-match-count={
                              csvColumnSearchResult.totalMatchedCount
                            }
                            data-active-match-count={
                              csvColumnSearchResult.activeMatchedCount
                            }
                            data-total-available-count={
                              csvColumnSearchResult.totalAvailableCount
                            }
                            className="w-full flex flex-col gap-1 px-2 py-1.5 rounded border border-[#A855F7]/45 bg-[#070412]/90 font-mono text-[10px] leading-tight tabular-nums"
                          >
                            <div className="w-full flex flex-wrap items-center justify-between gap-1.5">
                              <div className="flex flex-1 items-center gap-1.5 min-w-[220px]">
                                <label
                                  htmlFor="trend-confidence-csv-column-search-input"
                                  className="font-bold uppercase tracking-wide text-[#22D3EE] shrink-0"
                                >
                                  ⌕ Filter 23 Metrics:
                                </label>
                                <div className="relative flex-1 flex items-center min-w-[160px]">
                                  <input
                                    id="trend-confidence-csv-column-search-input"
                                    type="text"
                                    data-testid="council-3d-hud-trend-confidence-csv-column-search-input"
                                    aria-label="Search CSV metrics by column name, label, or persona"
                                    value={trendConfidenceCsvColumnSearchQuery}
                                    placeholder="Search 23 CSV metrics by name (e.g., doubt, variance, band, raw_confidence)..."
                                    onChange={(e) =>
                                      setTrendConfidenceCsvColumnSearchQuery(
                                        e.target.value
                                      )
                                    }
                                    onKeyDown={(e) => {
                                      if (e.key === 'Escape') {
                                        e.preventDefault();
                                        setTrendConfidenceCsvColumnSearchQuery(
                                          ''
                                        );
                                      } else if (
                                        e.key === 'Enter' &&
                                        csvColumnSearchResult.matchedMetrics
                                          .length > 0
                                      ) {
                                        e.preventDefault();
                                        const topMetric =
                                          csvColumnSearchResult
                                            .matchedMetrics[0];
                                        setCopiedTrendConfidencePreviewMeta(
                                          null
                                        );
                                        setSelectedSavedTrendConfidencePresetId(
                                          null
                                        );
                                        setTrendConfidenceCsvColumns((prev) =>
                                          toggleTrendConfidenceCsvIndividualColumn(
                                            prev,
                                            topMetric.header
                                          )
                                        );
                                        setLastHudBatchFeedback(
                                          `${topMetric.isEnabled ? 'Disabled' : 'Enabled'} CSV column '${topMetric.header}' via search`
                                        );
                                      }
                                    }}
                                    className="w-full px-2 py-0.5 pr-6 rounded border border-[#A855F7]/65 bg-[#120926] text-white placeholder-[#94A3B8]/70 font-mono text-[10px] leading-tight focus:outline-none focus:border-[#00F59B]"
                                  />
                                  {trendConfidenceCsvColumnSearchQuery.trim()
                                    .length > 0 && (
                                    <button
                                      type="button"
                                      data-testid="council-3d-hud-trend-confidence-csv-column-search-clear-btn"
                                      aria-label="Clear CSV column search query"
                                      onClick={() =>
                                        setTrendConfidenceCsvColumnSearchQuery(
                                          ''
                                        )
                                      }
                                      className="absolute right-1 px-1 py-0.2 rounded text-[#F43F5E] hover:bg-[#F43F5E]/20 cursor-pointer font-mono font-bold text-[10px] leading-tight"
                                      title="Clear metric search (Esc)"
                                    >
                                      ✕
                                    </button>
                                  )}
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                <span
                                  data-testid="council-3d-hud-trend-confidence-csv-column-search-count"
                                  className="px-1.5 py-0.5 rounded border border-[#8B5CF6]/40 bg-[#120926] text-[#C4B5FD] font-mono text-[10px] leading-tight"
                                >
                                  Showing{' '}
                                  <strong className="text-[#22D3EE]">
                                    {csvColumnSearchResult.totalMatchedCount}
                                  </strong>{' '}
                                  / {csvColumnSearchResult.totalAvailableCount}{' '}
                                  metrics (
                                  <strong className="text-[#00F59B]">
                                    {csvColumnSearchResult.activeMatchedCount}{' '}
                                    active
                                  </strong>
                                  )
                                </span>
                                <button
                                  type="button"
                                  data-testid="council-3d-hud-trend-confidence-csv-search-select-all-btn"
                                  data-selection-action="selectAll"
                                  data-matched-count={
                                    csvColumnSearchResult.totalMatchedCount
                                  }
                                  disabled={
                                    csvColumnSearchResult.totalMatchedCount ===
                                    0
                                  }
                                  onClick={() => {
                                    setCopiedTrendConfidencePreviewMeta(null);
                                    setSelectedSavedTrendConfidencePresetId(
                                      null
                                    );
                                    const res =
                                      applyTrendConfidenceCsvMatchedSelectionAction(
                                        trendConfidenceCsvColumns,
                                        trendConfidenceCsvColumnSearchQuery,
                                        'selectAll'
                                      );
                                    setTrendConfidenceCsvColumns(
                                      res.nextConfig
                                    );
                                    setLastHudBatchFeedback(
                                      res.feedbackMessage
                                    );
                                  }}
                                  className="px-1.5 py-0.5 rounded border border-[#00F59B]/60 bg-[#00F59B]/15 hover:bg-[#00F59B]/30 disabled:opacity-40 text-[#00F59B] cursor-pointer font-mono font-bold text-[10px] leading-tight"
                                  title="Select All: Enable all CSV columns currently visible in the search results"
                                >
                                  ☑ Select All (
                                  {csvColumnSearchResult.totalMatchedCount})
                                </button>
                                <button
                                  type="button"
                                  data-testid="council-3d-hud-trend-confidence-csv-search-deselect-all-btn"
                                  data-selection-action="deselectAll"
                                  data-matched-count={
                                    csvColumnSearchResult.totalMatchedCount
                                  }
                                  disabled={
                                    csvColumnSearchResult.totalMatchedCount ===
                                    0
                                  }
                                  onClick={() => {
                                    setCopiedTrendConfidencePreviewMeta(null);
                                    setSelectedSavedTrendConfidencePresetId(
                                      null
                                    );
                                    const res =
                                      applyTrendConfidenceCsvMatchedSelectionAction(
                                        trendConfidenceCsvColumns,
                                        trendConfidenceCsvColumnSearchQuery,
                                        'deselectAll'
                                      );
                                    setTrendConfidenceCsvColumns(
                                      res.nextConfig
                                    );
                                    setLastHudBatchFeedback(
                                      res.feedbackMessage
                                    );
                                  }}
                                  className="px-1.5 py-0.5 rounded border border-[#F59E0B]/60 bg-[#F59E0B]/15 hover:bg-[#F59E0B]/30 disabled:opacity-40 text-[#FDE68A] cursor-pointer font-mono font-bold text-[10px] leading-tight"
                                  title="Deselect All: Disable all CSV columns currently visible in the search results"
                                >
                                  ☐ Deselect All (
                                  {csvColumnSearchResult.totalMatchedCount})
                                </button>
                                <button
                                  type="button"
                                  data-testid="council-3d-hud-trend-confidence-csv-search-invert-selection-btn"
                                  data-selection-action="invert"
                                  data-matched-count={
                                    csvColumnSearchResult.totalMatchedCount
                                  }
                                  disabled={
                                    csvColumnSearchResult.totalMatchedCount ===
                                    0
                                  }
                                  onClick={() => {
                                    setCopiedTrendConfidencePreviewMeta(null);
                                    setSelectedSavedTrendConfidencePresetId(
                                      null
                                    );
                                    const res =
                                      applyTrendConfidenceCsvMatchedSelectionAction(
                                        trendConfidenceCsvColumns,
                                        trendConfidenceCsvColumnSearchQuery,
                                        'invert'
                                      );
                                    setTrendConfidenceCsvColumns(
                                      res.nextConfig
                                    );
                                    setLastHudBatchFeedback(
                                      res.feedbackMessage
                                    );
                                  }}
                                  className="px-1.5 py-0.5 rounded border border-[#22D3EE]/65 bg-[#22D3EE]/15 hover:bg-[#22D3EE]/30 disabled:opacity-40 text-[#22D3EE] cursor-pointer font-mono font-bold text-[10px] leading-tight"
                                  title="Invert Selection: Flip the enabled/disabled state of all CSV columns currently visible in the search results"
                                >
                                  ⇄ Invert Selection (
                                  {csvColumnSearchResult.totalMatchedCount})
                                </button>
                              </div>
                            </div>

                            {/* Individual 23-Metric Quick-Toggle Pills (Filtered by Search Query) */}
                            {csvColumnSearchResult.matchedMetrics.length > 0 ? (
                              <div
                                data-testid="council-3d-hud-trend-confidence-csv-metrics-list"
                                data-rendered-metric-count={
                                  csvColumnSearchResult.matchedMetrics.length
                                }
                                className="w-full flex flex-wrap items-center gap-1 pt-0.5 max-h-24 overflow-y-auto"
                              >
                                {csvColumnSearchResult.matchedMetrics.map(
                                  (metric) => (
                                    <button
                                      key={metric.header}
                                      type="button"
                                      role="switch"
                                      aria-checked={metric.isEnabled}
                                      data-testid={`council-3d-hud-trend-confidence-col-metric-pill-${metric.header}`}
                                      data-column-header={metric.header}
                                      data-column-group={metric.groupKey}
                                      data-column-enabled={String(
                                        metric.isEnabled
                                      )}
                                      data-search-match={String(
                                        hasActiveColumnSearchQuery
                                      )}
                                      onClick={() => {
                                        setCopiedTrendConfidencePreviewMeta(
                                          null
                                        );
                                        setSelectedSavedTrendConfidencePresetId(
                                          null
                                        );
                                        setTrendConfidenceCsvColumns((prev) =>
                                          toggleTrendConfidenceCsvIndividualColumn(
                                            prev,
                                            metric.header
                                          )
                                        );
                                        setLastHudBatchFeedback(
                                          `${metric.isEnabled ? 'Excluded' : 'Included'} CSV column '${metric.header}' (${metric.label})`
                                        );
                                      }}
                                      title={`${metric.header} (${metric.label} · ${metric.groupLabel}): ${metric.explanation}`}
                                      className={`px-1.5 py-0.5 rounded border cursor-pointer font-mono text-[10px] leading-tight inline-flex items-center gap-1 transition-colors ${
                                        metric.isEnabled
                                          ? 'border-[#00F59B]/75 bg-[#00F59B]/18 text-[#00F59B] hover:bg-[#00F59B]/28'
                                          : 'border-[#8B5CF6]/35 bg-[#120926] text-[#94A3B8] hover:border-[#A855F7] hover:text-[#E9D5FF]'
                                      }`}
                                    >
                                      <span className="font-bold">
                                        {metric.isEnabled ? '☑' : '☐'}
                                      </span>
                                      <span
                                        data-testid={`council-3d-hud-trend-confidence-col-metric-name-${metric.header}`}
                                        className="font-bold"
                                      >
                                        {renderCsvSearchHighlightedText(
                                          metric.header,
                                          `council-3d-hud-trend-confidence-col-metric-name-${metric.header}`
                                        )}
                                      </span>
                                      <span className="text-[10px] leading-tight opacity-75">
                                        [
                                        {renderCsvSearchHighlightedText(
                                          metric.groupShortLabel
                                        )}
                                        ]
                                      </span>
                                      {hasActiveColumnSearchQuery && (
                                        <span
                                          data-testid={`council-3d-hud-trend-confidence-col-metric-desc-${metric.header}`}
                                          className="text-[10px] leading-tight text-[#C4B5FD] max-w-[220px] truncate"
                                        >
                                          ·{' '}
                                          {renderCsvSearchHighlightedText(
                                            `${metric.label} — ${metric.explanation}`,
                                            `council-3d-hud-trend-confidence-col-metric-desc-${metric.header}`
                                          )}
                                        </span>
                                      )}
                                    </button>
                                  )
                                )}
                              </div>
                            ) : (
                              <div
                                data-testid="council-3d-hud-trend-confidence-csv-metrics-empty"
                                className="w-full py-1 text-center text-[#FDE68A] font-mono text-[10px] leading-tight"
                              >
                                No CSV metrics match "
                                {trendConfidenceCsvColumnSearchQuery}". Try
                                searching "doubt", "variance", "band", or "raw".
                              </div>
                            )}
                          </div>

                          <div className="w-full flex flex-col gap-1.5">
                            <div className="w-full flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                                <span className="font-bold uppercase tracking-wide text-[#E9D5FF] shrink-0">
                                  ⚙ Thematic CSV Column Presets & Groups:
                                </span>
                                <span
                                  data-testid="council-3d-hud-trend-confidence-csv-active-columns-readout"
                                  className="text-[#C4B5FD] font-mono text-[10px] leading-tight"
                                >
                                  Active:{' '}
                                  <strong className="text-white">
                                    {activeCsvHeaders.length} cols
                                  </strong>
                                </span>
                              </div>

                              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                <div className="inline-flex items-center gap-1">
                                  <label
                                    htmlFor="trend-confidence-csv-preset-select"
                                    className="text-[#C4B5FD] font-mono font-bold text-[10px] leading-tight uppercase tracking-wide"
                                  >
                                    Preset:
                                  </label>
                                  <select
                                    id="trend-confidence-csv-preset-select"
                                    data-testid="council-3d-hud-trend-confidence-csv-preset-select"
                                    data-active-preset={activeCsvPresetId}
                                    data-thematic-preset={
                                      effectiveSelectPresetValue
                                    }
                                    aria-label="Select Trend Confidence CSV Column Preset"
                                    value={effectiveSelectPresetValue}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      const applied =
                                        applyTrendConfidenceSavedOrBuiltInCsvPreset(
                                          val,
                                          savedTrendConfidenceCsvPresets
                                        );
                                      if (applied.presetType === 'built-in') {
                                        setCopiedTrendConfidencePreviewMeta(
                                          null
                                        );
                                        setSelectedSavedTrendConfidencePresetId(
                                          null
                                        );
                                        setTrendConfidenceCsvColumns(
                                          applied.config
                                        );
                                        setTrendConfidenceCsvColumnOrder([]);
                                        setLastHudBatchFeedback(
                                          `Applied '${applied.label}' CSV column preset (${applied.columnCount} active columns)`
                                        );
                                      } else if (
                                        applied.presetType === 'saved'
                                      ) {
                                        setCopiedTrendConfidencePreviewMeta(
                                          null
                                        );
                                        setSelectedSavedTrendConfidencePresetId(
                                          applied.id
                                        );
                                        setTrendConfidenceCsvColumns(
                                          applied.config
                                        );
                                        setTrendConfidenceCsvColumnOrder(
                                          applied.customColumnOrder
                                        );
                                        if (applied.filenamePrefix) {
                                          setTrendConfidenceCsvFilenamePrefix(
                                            applied.filenamePrefix
                                          );
                                        }
                                        if (applied.timestampFormat) {
                                          setTrendConfidenceTimestampFormat(
                                            applied.timestampFormat
                                          );
                                        }
                                        setLastHudBatchFeedback(
                                          `Applied saved audit preset '${applied.label}' (${applied.columnCount} active columns)`
                                        );
                                      }
                                    }}
                                    className="px-1.5 py-0.5 rounded border border-[#A855F7]/65 bg-[#120926] text-[#22D3EE] hover:border-[#22D3EE] cursor-pointer font-mono font-bold text-[10px] leading-tight focus:outline-none focus:border-[#00F59B]"
                                  >
                                    {TREND_CONFIDENCE_CSV_THEMATIC_CATEGORY_SPECS.map(
                                      (cat) => {
                                        const catBuiltInPresets =
                                          TREND_CONFIDENCE_CSV_PRESET_SPECS.filter(
                                            (p) =>
                                              p.thematicCategoryId === cat.id
                                          );
                                        return (
                                          <optgroup
                                            key={cat.id}
                                            label={`${cat.icon} ${cat.label}`}
                                            data-testid={`council-3d-hud-trend-confidence-csv-preset-optgroup-${cat.id}`}
                                            data-category-label={cat.label}
                                          >
                                            {catBuiltInPresets.map((preset) => (
                                              <option
                                                key={preset.id}
                                                value={preset.id}
                                                data-testid={`council-3d-hud-trend-confidence-csv-preset-option-${preset.id}`}
                                                data-thematic-category={
                                                  cat.label
                                                }
                                              >
                                                {preset.label}
                                              </option>
                                            ))}
                                            <option
                                              value={cat.thematicPresetId}
                                              data-testid={`council-3d-hud-trend-confidence-csv-preset-option-${cat.thematicPresetId}`}
                                              data-thematic-category={cat.label}
                                            >
                                              {cat.thematicPresetLabel}
                                            </option>
                                          </optgroup>
                                        );
                                      }
                                    )}
                                    {savedTrendConfidenceCsvPresets.length >
                                      0 && (
                                      <optgroup
                                        label="★ Saved Audit Presets"
                                        data-testid="council-3d-hud-trend-confidence-csv-preset-optgroup-saved"
                                      >
                                        {savedTrendConfidenceCsvPresets.map(
                                          (saved) => (
                                            <option
                                              key={saved.id}
                                              value={saved.id}
                                              data-testid={`council-3d-hud-trend-confidence-csv-preset-option-${saved.id}`}
                                            >
                                              ★ {saved.name} (
                                              {saved.columnCount} cols)
                                            </option>
                                          )
                                        )}
                                      </optgroup>
                                    )}
                                    {effectiveSelectPresetValue ===
                                      'custom' && (
                                      <option
                                        value="custom"
                                        data-testid="council-3d-hud-trend-confidence-csv-preset-option-custom"
                                        disabled
                                      >
                                        Custom ({activeCsvHeaders.length} cols)
                                      </option>
                                    )}
                                  </select>
                                </div>
                              <button
                                type="button"
                                data-testid="council-3d-hud-trend-confidence-csv-preset-no-variance-btn"
                                data-preset-id="compact"
                                aria-pressed={activeCsvPresetId === 'compact'}
                                onClick={() => {
                                  setCopiedTrendConfidencePreviewMeta(null);
                                  setSelectedSavedTrendConfidencePresetId(null);
                                  setTrendConfidenceCsvColumnOrder([]);
                                  setTrendConfidenceCsvColumns(
                                    applyTrendConfidenceCsvColumnPreset(
                                      'compact'
                                    )
                                  );
                                  setLastHudBatchFeedback(
                                    "Applied 'Compact' CSV preset (2 columns: Timestamp & Confidence Score)"
                                  );
                                }}
                                title="Compact Preset: Hides all columns except Timestamp (exported_at_iso) and Confidence Score (raw_confidence_score)"
                                className={`px-1.5 py-0.5 rounded border cursor-pointer font-mono font-bold text-[10px] leading-tight transition-colors ${
                                  activeCsvPresetId === 'compact'
                                    ? 'border-[#F59E0B] bg-[#F59E0B]/25 text-[#FEF3C7] shadow-[0_0_8px_rgba(245,158,11,0.28)]'
                                    : 'border-[#F59E0B]/55 bg-[#120926] text-[#FDE68A] hover:border-[#F59E0B]'
                                }`}
                              >
                                Compact (Timestamp & Confidence)
                              </button>
                              <button
                                type="button"
                                data-testid="council-3d-hud-trend-confidence-csv-preset-all-btn"
                                data-preset-id="full"
                                aria-pressed={activeCsvPresetId === 'full'}
                                onClick={() => {
                                  setCopiedTrendConfidencePreviewMeta(null);
                                  setSelectedSavedTrendConfidencePresetId(null);
                                  setTrendConfidenceCsvColumnOrder([]);
                                  setTrendConfidenceCsvColumns(
                                    applyTrendConfidenceCsvColumnPreset('full')
                                  );
                                  setLastHudBatchFeedback(
                                    "Applied 'Full' CSV preset (all 23 available metrics enabled)"
                                  );
                                }}
                                title="Full Preset: Enables all 23 available CSV columns including timestamps, raw confidence score, variance & σ² metrics, persona min/max, ±1σ bands, and all 7 personas"
                                className={`px-1.5 py-0.5 rounded border cursor-pointer font-mono font-bold text-[10px] leading-tight transition-colors ${
                                  activeCsvPresetId === 'full'
                                    ? 'border-[#22D3EE] bg-[#22D3EE]/25 text-[#22D3EE] shadow-[0_0_8px_rgba(34,211,238,0.28)]'
                                    : 'border-[#22D3EE]/55 bg-[#120926] text-[#22D3EE] hover:border-[#22D3EE]'
                                }`}
                              >
                                Full (All 23 Metrics)
                              </button>
                              <button
                                type="button"
                                data-testid="council-3d-hud-trend-confidence-csv-panel-download-btn"
                                data-resolved-filename-template={
                                  resolvedCsvFilenameSpec.templatePattern
                                }
                                data-exported-filename={
                                  exportedTrendConfidenceMeta?.format === 'csv'
                                    ? exportedTrendConfidenceMeta.filename
                                    : ''
                                }
                                onClick={() => {
                                  const res =
                                    triggerCouncilTrendConfidenceTimelineDownload(
                                      {
                                        format: 'csv',
                                        indicator: hudTrendOverlayConfidence,
                                        includeExportSettings:
                                          includeHudExportSettings,
                                        csvColumnConfig:
                                          trendConfidenceCsvColumns,
                                        csvColumnOrder:
                                          trendConfidenceCsvColumnOrder,
                                        filenamePrefix:
                                          trendConfidenceCsvFilenamePrefix,
                                        timestampFormat:
                                          trendConfidenceTimestampFormat,
                                        config,
                                      }
                                    );
                                  setExportedTrendConfidenceMeta({
                                    filename: res.filename,
                                    format: res.format,
                                    slotCount: res.slotCount,
                                    columnCount: res.columnCount,
                                    historicalVariancePct2:
                                      res.historicalVariancePct2,
                                    historicalStdDevPct: res.historicalStdDevPct,
                                  });
                                  setLastHudBatchFeedback(res.feedbackMessage);
                                }}
                                className="px-2 py-0.5 rounded border border-[#00F59B] bg-[#00F59B]/25 hover:bg-[#00F59B]/40 text-[#00F59B] cursor-pointer font-mono font-bold text-[10px] leading-tight"
                              >
                                ⬇ Download CSV ({activeCsvHeaders.length} cols)
                              </button>
                            </div>
                            </div>

                            {/* Thematic Categories Grid ('Risk Analysis', 'Latency Metrics', 'Market Sentiment') */}
                            <div
                              data-testid="council-3d-hud-trend-confidence-thematic-categories-grid"
                              data-category-count={thematicCategoryGroups.length}
                              className="w-full grid grid-cols-1 md:grid-cols-3 gap-1.5"
                            >
                              {thematicCategoryGroups.map((group) => {
                                const { category } = group;
                                return (
                                  <div
                                    key={category.id}
                                    data-testid={`council-3d-hud-trend-confidence-thematic-category-${category.id}`}
                                    data-thematic-category-id={category.id}
                                    data-thematic-category-label={category.label}
                                    data-active-option-count={
                                      group.activeOptionCount
                                    }
                                    data-total-option-count={
                                      group.totalOptionCount
                                    }
                                    data-thematic-preset-active={String(
                                      group.isThematicPresetActive
                                    )}
                                    className={`px-2 py-1 rounded border flex flex-col gap-1 transition-colors ${
                                      group.isThematicPresetActive
                                        ? 'border-[#00F59B]/80 bg-[#0A1818]/90'
                                        : group.isAllCategoryOptionsEnabled
                                          ? 'border-[#22D3EE]/50 bg-[#070412]/90'
                                          : 'border-[#8B5CF6]/35 bg-[#070412]/80'
                                    }`}
                                  >
                                    <div className="flex flex-wrap items-center justify-between gap-1">
                                      <div className="inline-flex items-center gap-1 min-w-0">
                                        <span
                                          data-testid={`council-3d-hud-trend-confidence-thematic-category-title-${category.id}`}
                                          className="font-mono font-bold text-[10px] leading-tight text-[#E9D5FF] uppercase tracking-wide"
                                        >
                                          {category.icon}{' '}
                                          {renderCsvSearchHighlightedText(
                                            category.label
                                          )}
                                        </span>
                                        <span
                                          data-testid={`council-3d-hud-trend-confidence-thematic-category-badge-${category.id}`}
                                          className="px-1 py-0 rounded bg-[#120926] border border-[#8B5CF6]/40 text-[#22D3EE] font-mono text-[10px] leading-tight tabular-nums"
                                        >
                                          {group.activeOptionCount}/
                                          {group.totalOptionCount} groups ·{' '}
                                          {group.activeCategoryColumnCount}/
                                          {group.totalCategoryColumnCount} cols
                                        </span>
                                      </div>
                                      <div className="inline-flex items-center gap-1">
                                        <button
                                          type="button"
                                          data-testid={`council-3d-hud-trend-confidence-thematic-preset-btn-${category.id}`}
                                          data-thematic-preset-id={
                                            category.thematicPresetId
                                          }
                                          aria-pressed={
                                            group.isThematicPresetActive
                                          }
                                          onClick={() => {
                                            const applied =
                                              applyTrendConfidenceCsvThematicCategoryPreset(
                                                category.id
                                              );
                                            setCopiedTrendConfidencePreviewMeta(
                                              null
                                            );
                                            setSelectedSavedTrendConfidencePresetId(
                                              null
                                            );
                                            setTrendConfidenceCsvColumnOrder([]);
                                            setTrendConfidenceCsvColumns(
                                              applied.config
                                            );
                                            setLastHudBatchFeedback(
                                              applied.feedbackMessage
                                            );
                                          }}
                                          title={`Apply '${category.label}' thematic preset: ${category.description}`}
                                          className={`px-1.5 py-0.5 rounded border cursor-pointer font-mono font-bold text-[10px] leading-tight transition-colors ${
                                            group.isThematicPresetActive
                                              ? 'border-[#00F59B] bg-[#00F59B]/25 text-[#00F59B]'
                                              : 'border-[#22D3EE]/55 bg-[#120926] text-[#22D3EE] hover:border-[#22D3EE] hover:bg-[#22D3EE]/20'
                                          }`}
                                        >
                                          Preset
                                        </button>
                                        <button
                                          type="button"
                                          data-testid={`council-3d-hud-trend-confidence-thematic-toggle-btn-${category.id}`}
                                          aria-pressed={
                                            group.isAllCategoryOptionsEnabled
                                          }
                                          onClick={() => {
                                            const toggled =
                                              toggleTrendConfidenceCsvThematicCategoryOptions(
                                                trendConfidenceCsvColumns,
                                                category.id
                                              );
                                            setCopiedTrendConfidencePreviewMeta(
                                              null
                                            );
                                            setSelectedSavedTrendConfidencePresetId(
                                              null
                                            );
                                            setTrendConfidenceCsvColumns(
                                              toggled.nextConfig
                                            );
                                            setLastHudBatchFeedback(
                                              toggled.feedbackMessage
                                            );
                                          }}
                                          title={`Toggle all column groups in '${category.label}'`}
                                          className={`px-1.5 py-0.5 rounded border cursor-pointer font-mono font-bold text-[10px] leading-tight transition-colors ${
                                            group.isAllCategoryOptionsEnabled
                                              ? 'border-[#00F59B]/70 bg-[#00F59B]/15 text-[#00F59B]'
                                              : 'border-[#8B5CF6]/45 bg-[#120926] text-[#C4B5FD] hover:border-[#A855F7]'
                                          }`}
                                        >
                                          {group.isAllCategoryOptionsEnabled
                                            ? '✓ All On'
                                            : '+ Toggle All'}
                                        </button>
                                      </div>
                                    </div>
                                    <span className="text-[10px] leading-tight font-mono text-[#94A3B8] leading-tight">
                                      {renderCsvSearchHighlightedText(
                                        category.description
                                      )}
                                    </span>
                                    <div className="flex flex-wrap items-center gap-1 pt-0.5">
                                      {group.optionSpecs.length > 0 ? (
                                        group.optionSpecs.map((spec) => {
                                          const isChecked =
                                            trendConfidenceCsvColumns[spec.key];
                                          const isInfoActive =
                                            activeTrendConfidenceCsvColumnInfoKey ===
                                            spec.key;
                                          return (
                                            <div
                                              key={spec.key}
                                              data-testid={`council-3d-hud-trend-confidence-col-option-group-${spec.key}`}
                                              data-thematic-category-id={
                                                spec.thematicCategoryId
                                              }
                                              data-thematic-category-label={
                                                spec.thematicCategoryLabel
                                              }
                                              className={`inline-flex items-center rounded border overflow-hidden transition-colors ${
                                                isChecked
                                                  ? 'border-[#00F59B]'
                                                  : 'border-[#8B5CF6]/40 hover:border-[#A855F7]'
                                              }`}
                                            >
                                              <button
                                                type="button"
                                                role="switch"
                                                aria-checked={isChecked}
                                                data-testid={`council-3d-hud-trend-confidence-col-toggle-${spec.key}`}
                                                data-column-option-key={spec.key}
                                                data-thematic-category={
                                                  spec.thematicCategoryLabel
                                                }
                                                data-column-enabled={String(
                                                  isChecked
                                                )}
                                                data-tooltip-summary={
                                                  spec.tooltipSummary
                                                }
                                                data-exported-columns={spec.columns.join(
                                                  ','
                                                )}
                                                onClick={() => {
                                                  setCopiedTrendConfidencePreviewMeta(
                                                    null
                                                  );
                                                  setSelectedSavedTrendConfidencePresetId(
                                                    null
                                                  );
                                                  setTrendConfidenceCsvColumns(
                                                    (prev) =>
                                                      toggleTrendConfidenceCsvColumnOption(
                                                        prev,
                                                        spec.key
                                                      )
                                                  );
                                                }}
                                                title={`${spec.label} (${spec.thematicCategoryLabel}): ${spec.tooltipSummary}`}
                                                className={`px-1.5 py-0.5 cursor-pointer font-mono font-bold text-[10px] leading-tight inline-flex items-center gap-1 transition-colors ${
                                                  isChecked
                                                    ? 'bg-[#00F59B]/20 text-[#00F59B]'
                                                    : 'bg-[#120926] text-[#94A3B8] hover:text-[#E9D5FF]'
                                                }`}
                                              >
                                                <span>
                                                  {isChecked ? '☑' : '☐'}
                                                </span>
                                                <span>
                                                  {renderCsvSearchHighlightedText(
                                                    spec.shortLabel
                                                  )}
                                                </span>
                                                <span className="text-[10px] leading-tight opacity-75">
                                                  ({spec.columns.length})
                                                </span>
                                              </button>
                                              <button
                                                type="button"
                                                data-testid={`council-3d-hud-trend-confidence-col-info-icon-${spec.key}`}
                                                data-column-option-key={spec.key}
                                                data-info-active={String(
                                                  isInfoActive
                                                )}
                                                data-tooltip-summary={
                                                  spec.tooltipSummary
                                                }
                                                data-exported-columns={spec.columns.join(
                                                  ','
                                                )}
                                                aria-label={`Explain exported CSV columns for ${spec.label}`}
                                                aria-expanded={isInfoActive}
                                                title={`${spec.label} — ${spec.tooltipSummary}`}
                                                onMouseEnter={() =>
                                                  setActiveTrendConfidenceCsvColumnInfoKey(
                                                    spec.key
                                                  )
                                                }
                                                onClick={(e) => {
                                                  e.stopPropagation();
                                                  setActiveTrendConfidenceCsvColumnInfoKey(
                                                    (prev) =>
                                                      prev === spec.key
                                                        ? null
                                                        : spec.key
                                                  );
                                                }}
                                                className={`px-1 py-0.5 border-l cursor-pointer font-mono font-bold text-[10px] leading-tight leading-none transition-colors ${
                                                  isInfoActive
                                                    ? 'bg-[#22D3EE]/30 border-[#22D3EE]/60 text-[#22D3EE]'
                                                    : isChecked
                                                      ? 'bg-[#0A1818] border-[#00F59B]/40 text-[#22D3EE] hover:bg-[#22D3EE]/20'
                                                      : 'bg-[#0A0518] border-[#8B5CF6]/35 text-[#A78BFA] hover:text-[#22D3EE] hover:bg-[#22D3EE]/15'
                                                }`}
                                              >
                                                ⓘ
                                              </button>
                                            </div>
                                          );
                                        })
                                      ) : (
                                        <span className="text-[10px] leading-tight font-mono text-[#94A3B8]/60 italic">
                                          No options in {category.label} match "
                                          {trendConfidenceCsvColumnSearchQuery}"
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>

                          {/* Save & Switch Custom Named CSV Export Column Presets Row */}
                          <div
                            data-testid="council-3d-hud-trend-confidence-custom-presets-row"
                            data-saved-preset-count={
                              savedTrendConfidenceCsvPresets.length
                            }
                            data-active-preset={activeCsvPresetId}
                            className="w-full flex flex-wrap items-center justify-between gap-2 px-2 py-1 rounded border border-[#22D3EE]/35 bg-[#070412]/85 font-mono text-[10px] leading-tight tabular-nums"
                          >
                            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                              <label
                                htmlFor="trend-confidence-custom-preset-name-input"
                                className="font-bold uppercase tracking-wide text-[#22D3EE] shrink-0"
                              >
                                ★ Save Audit Preset:
                              </label>
                              <input
                                id="trend-confidence-custom-preset-name-input"
                                type="text"
                                data-testid="council-3d-hud-trend-confidence-custom-preset-name-input"
                                aria-label="Custom CSV export column preset name"
                                value={customTrendConfidencePresetNameInput}
                                placeholder="e.g., Risk Variance Audit"
                                maxLength={48}
                                onChange={(e) =>
                                  setCustomTrendConfidencePresetNameInput(
                                    e.target.value
                                  )
                                }
                                onKeyDown={(e) => {
                                  if (
                                    e.key === 'Enter' &&
                                    customTrendConfidencePresetNameInput.trim()
                                  ) {
                                    e.preventDefault();
                                    const upserted =
                                      upsertTrendConfidenceCustomCsvPreset(
                                        savedTrendConfidenceCsvPresets,
                                        {
                                          name: customTrendConfidencePresetNameInput,
                                          config: trendConfidenceCsvColumns,
                                          customColumnOrder: activeCsvHeaders,
                                          filenamePrefix:
                                            trendConfidenceCsvFilenamePrefix,
                                          timestampFormat:
                                            trendConfidenceTimestampFormat,
                                        }
                                      );
                                    if (upserted.savedPreset) {
                                      setSavedTrendConfidenceCsvPresets(
                                        upserted.nextPresets
                                      );
                                      saveTrendConfidenceCustomCsvPresets(
                                        upserted.nextPresets
                                      );
                                      setSelectedSavedTrendConfidencePresetId(
                                        upserted.savedPreset.id
                                      );
                                      setCustomTrendConfidencePresetNameInput(
                                        ''
                                      );
                                      setLastHudBatchFeedback(
                                        `${upserted.isUpdate ? 'Updated' : 'Saved'} custom CSV export preset '${upserted.savedPreset.name}' (${upserted.savedPreset.columnCount} columns)`
                                      );
                                    }
                                  }
                                }}
                                className="w-44 sm:w-52 px-2 py-0.5 rounded border border-[#22D3EE]/55 bg-[#120926] text-[#F5F5F3] placeholder-[#94A3B8]/50 font-mono text-[10px] leading-tight focus:outline-none focus:border-[#00F59B]"
                              />
                              <button
                                type="button"
                                data-testid="council-3d-hud-trend-confidence-custom-preset-save-btn"
                                disabled={
                                  !customTrendConfidencePresetNameInput.trim()
                                }
                                onClick={() => {
                                  const upserted =
                                    upsertTrendConfidenceCustomCsvPreset(
                                      savedTrendConfidenceCsvPresets,
                                      {
                                        name: customTrendConfidencePresetNameInput,
                                        config: trendConfidenceCsvColumns,
                                        customColumnOrder: activeCsvHeaders,
                                        filenamePrefix:
                                          trendConfidenceCsvFilenamePrefix,
                                        timestampFormat:
                                          trendConfidenceTimestampFormat,
                                      }
                                    );
                                  if (upserted.savedPreset) {
                                    setSavedTrendConfidenceCsvPresets(
                                      upserted.nextPresets
                                    );
                                    saveTrendConfidenceCustomCsvPresets(
                                      upserted.nextPresets
                                    );
                                    setSelectedSavedTrendConfidencePresetId(
                                      upserted.savedPreset.id
                                    );
                                    setCustomTrendConfidencePresetNameInput('');
                                    setLastHudBatchFeedback(
                                      `${upserted.isUpdate ? 'Updated' : 'Saved'} custom CSV export preset '${upserted.savedPreset.name}' (${upserted.savedPreset.columnCount} columns)`
                                    );
                                  }
                                }}
                                title="Save current active CSV columns, column ordering, filename prefix, and timestamp format as a named preset"
                                className={`px-2 py-0.5 rounded border font-mono font-bold text-[10px] leading-tight transition-colors ${
                                  customTrendConfidencePresetNameInput.trim()
                                    ? 'border-[#00F59B] bg-[#00F59B]/20 hover:bg-[#00F59B]/35 text-[#00F59B] cursor-pointer'
                                    : 'border-[#8B5CF6]/30 bg-[#120926]/50 text-[#94A3B8]/50 cursor-not-allowed'
                                }`}
                              >
                                💾 Save Preset ({activeCsvHeaders.length} cols)
                              </button>
                            </div>

                            <div
                              data-testid="council-3d-hud-trend-confidence-saved-presets-list"
                              className="flex flex-wrap items-center gap-1.5"
                            >
                              {savedTrendConfidenceCsvPresets.length === 0 ? (
                                <span
                                  data-testid="council-3d-hud-trend-confidence-saved-presets-empty"
                                  className="text-[#94A3B8] text-[10px] leading-tight"
                                >
                                  No saved custom presets yet — configure columns &amp; save a named report format.
                                </span>
                              ) : (
                                <>
                                  <span className="text-[#94A3B8] text-[10px] leading-tight">
                                    Saved Presets (
                                    {savedTrendConfidenceCsvPresets.length}):
                                  </span>
                                  {savedTrendConfidenceCsvPresets.map(
                                    (saved) => {
                                      const isSavedActive =
                                        activeCsvPresetId === saved.id;
                                      return (
                                        <div
                                          key={saved.id}
                                          data-testid={`council-3d-hud-trend-confidence-saved-preset-group-${saved.id}`}
                                          className={`inline-flex items-center rounded border overflow-hidden transition-colors ${
                                            isSavedActive
                                              ? 'border-[#00F59B] bg-[#00F59B]/20'
                                              : 'border-[#22D3EE]/45 bg-[#120926] hover:border-[#22D3EE]'
                                          }`}
                                        >
                                          <button
                                            type="button"
                                            data-testid={`council-3d-hud-trend-confidence-saved-preset-chip-${saved.id}`}
                                            data-preset-id={saved.id}
                                            data-preset-name={saved.name}
                                            data-preset-column-count={
                                              saved.columnCount
                                            }
                                            aria-pressed={isSavedActive}
                                            onClick={() => {
                                              const applied =
                                                applyTrendConfidenceSavedOrBuiltInCsvPreset(
                                                  saved.id,
                                                  savedTrendConfidenceCsvPresets
                                                );
                                              if (
                                                applied.presetType === 'saved'
                                              ) {
                                                setCopiedTrendConfidencePreviewMeta(
                                                  null
                                                );
                                                setSelectedSavedTrendConfidencePresetId(
                                                  applied.id
                                                );
                                                setTrendConfidenceCsvColumns(
                                                  applied.config
                                                );
                                                setTrendConfidenceCsvColumnOrder(
                                                  applied.customColumnOrder
                                                );
                                                if (applied.filenamePrefix) {
                                                  setTrendConfidenceCsvFilenamePrefix(
                                                    applied.filenamePrefix
                                                  );
                                                }
                                                if (applied.timestampFormat) {
                                                  setTrendConfidenceTimestampFormat(
                                                    applied.timestampFormat
                                                  );
                                                }
                                                setLastHudBatchFeedback(
                                                  `Applied saved audit preset '${applied.label}' (${applied.columnCount} active columns)`
                                                );
                                              }
                                            }}
                                            title={`Switch to saved audit preset '${saved.name}' (${saved.columnCount} columns)`}
                                            className={`px-1.5 py-0.5 cursor-pointer font-mono font-bold text-[10px] leading-tight inline-flex items-center gap-1 ${
                                              isSavedActive
                                                ? 'text-[#00F59B]'
                                                : 'text-[#22D3EE] hover:text-white'
                                            }`}
                                          >
                                            <span>★ {saved.name}</span>
                                            <span className="opacity-75 text-[10px] leading-tight">
                                              ({saved.columnCount}c)
                                            </span>
                                          </button>
                                          <button
                                            type="button"
                                            data-testid={`council-3d-hud-trend-confidence-saved-preset-delete-${saved.id}`}
                                            aria-label={`Delete saved preset ${saved.name}`}
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              const removed =
                                                deleteTrendConfidenceCustomCsvPreset(
                                                  savedTrendConfidenceCsvPresets,
                                                  saved.id
                                                );
                                              setSavedTrendConfidenceCsvPresets(
                                                removed.nextPresets
                                              );
                                              saveTrendConfidenceCustomCsvPresets(
                                                removed.nextPresets
                                              );
                                              if (
                                                selectedSavedTrendConfidencePresetId ===
                                                saved.id
                                              ) {
                                                setSelectedSavedTrendConfidencePresetId(
                                                  null
                                                );
                                              }
                                              if (removed.removedPreset) {
                                                setLastHudBatchFeedback(
                                                  `Deleted saved CSV preset '${removed.removedPreset.name}'`
                                                );
                                              }
                                            }}
                                            title={`Delete saved preset '${saved.name}'`}
                                            className="px-1 py-0.5 border-l border-[#22D3EE]/30 text-[#F43F5E] hover:bg-[#F43F5E]/20 cursor-pointer font-bold text-[10px] leading-tight"
                                          >
                                            ✕
                                          </button>
                                        </div>
                                      );
                                    }
                                  )}
                                </>
                              )}
                            </div>
                          </div>

                          {/* Customizable Filename Prefix & Timestamp Format Input Row */}
                          <div
                            data-testid="council-3d-hud-trend-confidence-csv-filename-row"
                            className="w-full flex flex-wrap items-center justify-between gap-2 px-2 py-1 rounded border border-[#8B5CF6]/35 bg-[#070412]/85 font-mono text-[10px] leading-tight tabular-nums"
                          >
                            <div className="flex flex-wrap items-center gap-1.5 min-w-0 flex-1">
                              <label
                                htmlFor="trend-confidence-csv-filename-prefix-input"
                                className="font-bold uppercase tracking-wide text-[#C4B5FD] shrink-0"
                              >
                                Filename Prefix:
                              </label>
                              <input
                                id="trend-confidence-csv-filename-prefix-input"
                                type="text"
                                data-testid="council-3d-hud-trend-confidence-csv-filename-prefix-input"
                                aria-label="Customize Trend Confidence CSV export filename prefix"
                                value={trendConfidenceCsvFilenamePrefix}
                                placeholder={
                                  DEFAULT_TREND_CONFIDENCE_CSV_FILENAME_PREFIX
                                }
                                onChange={(e) =>
                                  setTrendConfidenceCsvFilenamePrefix(
                                    e.target.value
                                  )
                                }
                                className="w-48 sm:w-56 px-2 py-0.5 rounded border border-[#A855F7]/55 bg-[#120926] text-[#00F59B] placeholder-[#94A3B8]/50 font-mono text-[10px] leading-tight focus:outline-none focus:border-[#00F59B]"
                              />
                              <label
                                htmlFor="trend-confidence-timestamp-format-select"
                                className="font-bold uppercase tracking-wide text-[#C4B5FD] shrink-0 ml-1"
                              >
                                Timestamp Format:
                              </label>
                              <select
                                id="trend-confidence-timestamp-format-select"
                                data-testid="council-3d-hud-trend-confidence-timestamp-format-select"
                                data-timestamp-format={
                                  trendConfidenceTimestampFormat
                                }
                                aria-label="Customize Trend Confidence export timestamp format"
                                value={trendConfidenceTimestampFormat}
                                onChange={(e) => {
                                  const nextFmt = e.target.value;
                                  setTrendConfidenceTimestampFormat(nextFmt);
                                  setLastHudBatchFeedback(
                                    `Set Trend Confidence export timestamp format to '${nextFmt}'`
                                  );
                                }}
                                className="px-1.5 py-0.5 rounded border border-[#A855F7]/65 bg-[#120926] text-[#22D3EE] hover:border-[#22D3EE] cursor-pointer font-mono font-bold text-[10px] leading-tight focus:outline-none focus:border-[#00F59B]"
                              >
                                {TREND_CONFIDENCE_TIMESTAMP_FORMAT_SPECS.map(
                                  (fmtSpec) => (
                                    <option
                                      key={fmtSpec.id}
                                      value={fmtSpec.id}
                                      data-testid={`council-3d-hud-trend-confidence-timestamp-format-option-${fmtSpec.id}`}
                                    >
                                      {fmtSpec.label} (e.g., {fmtSpec.exampleToken})
                                    </option>
                                  )
                                )}
                              </select>
                              {(trendConfidenceCsvFilenamePrefix !==
                                DEFAULT_TREND_CONFIDENCE_CSV_FILENAME_PREFIX ||
                                trendConfidenceTimestampFormat !==
                                  DEFAULT_TREND_CONFIDENCE_TIMESTAMP_FORMAT) && (
                                <button
                                  type="button"
                                  data-testid="council-3d-hud-trend-confidence-csv-filename-reset-btn"
                                  onClick={() => {
                                    setTrendConfidenceCsvFilenamePrefix(
                                      DEFAULT_TREND_CONFIDENCE_CSV_FILENAME_PREFIX
                                    );
                                    setTrendConfidenceTimestampFormat(
                                      DEFAULT_TREND_CONFIDENCE_TIMESTAMP_FORMAT
                                    );
                                  }}
                                  title={`Reset filename prefix (${DEFAULT_TREND_CONFIDENCE_CSV_FILENAME_PREFIX}) and timestamp format (${DEFAULT_TREND_CONFIDENCE_TIMESTAMP_FORMAT}) to defaults`}
                                  className="px-1.5 py-0.5 rounded border border-[#8B5CF6]/45 bg-[#120926] text-[#C4B5FD] hover:text-white hover:border-[#22D3EE] cursor-pointer text-[10px] leading-tight"
                                >
                                  Reset Default
                                </button>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                              <span className="text-[#94A3B8]">
                                Resolved Pattern:
                              </span>
                              <code
                                data-testid="council-3d-hud-trend-confidence-csv-filename-preview"
                                data-sanitized-prefix={
                                  resolvedCsvFilenameSpec.sanitizedPrefix
                                }
                                data-template-pattern={
                                  resolvedCsvFilenameSpec.templatePattern
                                }
                                data-format-template-pattern={
                                  resolvedCsvFilenameSpec.formatTemplatePattern
                                }
                                data-timestamp-format={
                                  resolvedCsvFilenameSpec.timestampFormat
                                }
                                data-csv-filename={
                                  resolvedCsvFilenameSpec.csvFilename
                                }
                                data-json-filename={
                                  resolvedCsvFilenameSpec.jsonFilename
                                }
                                className="px-1.5 py-0.5 rounded bg-[#120926] border border-[#22D3EE]/40 text-[#22D3EE] font-bold text-[10px] leading-tight"
                              >
                                {resolvedCsvFilenameSpec.formatTemplatePattern}
                              </code>
                              <code
                                data-testid="council-3d-hud-trend-confidence-resolved-filenames-badge"
                                className="px-1.5 py-0.5 rounded bg-[#120926] border border-[#00F59B]/35 text-[#00F59B] text-[10px] leading-tight"
                                title={`Sample CSV & JSON export filenames: ${resolvedCsvFilenameSpec.csvFilename} / ${resolvedCsvFilenameSpec.jsonFilename}`}
                              >
                                {resolvedCsvFilenameSpec.csvFilename} · .json
                              </code>
                            </div>
                          </div>

                          {/* Descriptive Column Data-Point Tooltip Card (Hover or Click any ⓘ icon) */}
                          {activeInfoSpec && (
                            <div
                              role="tooltip"
                              data-testid="council-3d-hud-trend-confidence-col-tooltip-card"
                              data-option-key={activeInfoSpec.key}
                              data-column-count={activeInfoSpec.columns.length}
                              data-exported-columns={activeInfoSpec.columns.join(
                                ','
                              )}
                              className="w-full px-2.5 py-1.5 rounded border border-[#22D3EE]/55 bg-[#070412]/95 text-[10px] leading-tight font-mono tabular-nums flex flex-col gap-1"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-1.5">
                                  <span className="text-[#22D3EE] font-bold uppercase tracking-wide">
                                    ⓘ{' '}
                                    {renderCsvSearchHighlightedText(
                                      activeInfoSpec.label
                                    )}{' '}
                                    ({activeInfoSpec.columns.length} CSV Columns)
                                  </span>
                                  <span
                                    data-testid="council-3d-hud-trend-confidence-col-tooltip-summary"
                                    className="text-[#E9D5FF]"
                                  >
                                    —{' '}
                                    {renderCsvSearchHighlightedText(
                                      activeInfoSpec.tooltipSummary
                                    )}
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  data-testid="council-3d-hud-trend-confidence-col-tooltip-close-btn"
                                  onClick={() =>
                                    setActiveTrendConfidenceCsvColumnInfoKey(
                                      null
                                    )
                                  }
                                  className="px-1.5 py-0.2 rounded border border-[#8B5CF6]/40 text-[#C4B5FD] hover:text-white hover:border-[#22D3EE] cursor-pointer text-[10px] leading-tight"
                                >
                                  ✕ Close Info
                                </button>
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1 pt-0.5">
                                {activeInfoSpec.dataPointDetails.map((detail) => (
                                  <div
                                    key={detail.header}
                                    data-testid={`council-3d-hud-trend-confidence-col-tooltip-item-${detail.header}`}
                                    data-column-header={detail.header}
                                    data-unit-type={detail.unitOrType}
                                    className="px-2 py-1 rounded bg-[#120926]/90 border border-[#8B5CF6]/35 flex flex-col gap-0.5"
                                  >
                                    <div className="flex items-center justify-between gap-1">
                                      <code className="text-[#00F59B] font-bold text-[10px] leading-tight">
                                        {renderCsvSearchHighlightedText(
                                          detail.header
                                        )}
                                      </code>
                                      <span className="px-1 py-0 rounded bg-[#080512] border border-[#22D3EE]/35 text-[#22D3EE] text-[10px] leading-tight">
                                        {detail.unitOrType} · e.g.{' '}
                                        {detail.exampleValue}
                                      </span>
                                    </div>
                                    <span className="text-[#C4B5FD] text-[10px] leading-tight leading-snug">
                                      {renderCsvSearchHighlightedText(
                                        detail.explanation
                                      )}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {/* Dynamic 3-Row Sample Preview Table */}
                          <div
                            data-testid="council-3d-hud-trend-confidence-csv-preview-section"
                            data-preview-row-count={csvPreviewTable.sampleRowCount}
                            data-preview-column-count={csvPreviewTable.columnCount}
                            data-preview-total-rows={csvPreviewTable.totalExportRows}
                            data-preview-headers={csvPreviewTable.headers.join(',')}
                            data-search-query={trendConfidenceCsvColumnSearchQuery}
                            data-search-matched-headers={activePreviewMatchedHeaders.join(
                              ','
                            )}
                            data-search-matched-count={
                              activePreviewMatchedHeaders.length
                            }
                            data-custom-column-order={String(
                              csvPreviewTable.isCustomColumnOrder
                            )}
                            data-formatted-text-table={
                              csvPreviewTable.formattedTextTable
                            }
                            className="w-full px-2 py-1.5 rounded border border-[#8B5CF6]/45 bg-[#070412]/90 flex flex-col gap-1"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] leading-tight font-mono tabular-nums">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-bold uppercase tracking-wide text-[#22D3EE]">
                                  Preview (3-Row Sample)
                                </span>
                                <span className="text-[#C4B5FD]">
                                  — Showing rows{' '}
                                  {csvPreviewTable.rows
                                    .map((r) => r.timeLabel)
                                    .join(', ')}{' '}
                                  of {csvPreviewTable.totalExportRows} timeline slots
                                </span>
                                <span
                                  data-testid="council-3d-hud-trend-confidence-csv-preview-drag-hint"
                                  className="px-1.5 py-0.2 rounded bg-[#120926] border border-[#A855F7]/40 text-[#E9D5FF] text-[10px] leading-tight"
                                >
                                  ⠿ Drag column headers to reorder CSV
                                </span>
                                {hasActiveColumnSearchQuery && (
                                  <span
                                    data-testid="council-3d-hud-trend-confidence-csv-preview-search-match-badge"
                                    data-matched-preview-count={
                                      activePreviewMatchedHeaders.length
                                    }
                                    className="px-1.5 py-0.2 rounded bg-[#F59E0B]/20 border border-[#F59E0B]/65 text-[#FEF08A] font-bold text-[10px] leading-tight"
                                  >
                                    🔍 Highlighting "
                                    {trendConfidenceCsvColumnSearchQuery.trim()}" in{' '}
                                    {activePreviewMatchedHeaders.length}/
                                    {csvPreviewTable.columnCount} preview cols
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-1.5">
                                {csvPreviewTable.isCustomColumnOrder && (
                                  <button
                                    type="button"
                                    data-testid="council-3d-hud-trend-confidence-csv-preview-reset-order-btn"
                                    onClick={() => {
                                      setCopiedTrendConfidencePreviewMeta(null);
                                      setTrendConfidenceCsvColumnOrder([]);
                                      setLastHudBatchFeedback(
                                        'Reset Trend Confidence CSV column order to default sequence'
                                      );
                                    }}
                                    title="Reset CSV column sequence back to the default canonical order"
                                    className="px-1.5 py-0.5 rounded border border-[#F59E0B]/60 bg-[#120926] text-[#FDE68A] hover:border-[#F59E0B] cursor-pointer font-mono font-bold text-[10px] leading-tight"
                                  >
                                    ↺ Reset Order
                                  </button>
                                )}
                                <span
                                  data-testid="council-3d-hud-trend-confidence-csv-preview-meta"
                                  className="px-1.5 py-0.5 rounded bg-[#120926] border border-[#8B5CF6]/40 text-[#00F59B] font-bold text-[10px] leading-tight"
                                >
                                  {csvPreviewTable.sampleRowCount} rows ×{' '}
                                  {csvPreviewTable.columnCount} cols
                                </span>
                                <button
                                  type="button"
                                  data-testid="council-3d-hud-trend-confidence-csv-preview-copy-btn"
                                  data-copied={String(
                                    Boolean(
                                      copiedTrendConfidencePreviewMeta &&
                                        copiedTrendConfidencePreviewMeta.columnCount ===
                                          csvPreviewTable.columnCount
                                    )
                                  )}
                                  data-copied-column-count={
                                    copiedTrendConfidencePreviewMeta?.columnCount ??
                                    0
                                  }
                                  data-copied-row-count={
                                    copiedTrendConfidencePreviewMeta?.rowCount ??
                                    0
                                  }
                                  onClick={async () => {
                                    const res =
                                      await copyTrendConfidenceCsvPreviewToClipboard(
                                        {
                                          indicator: hudTrendOverlayConfidence,
                                          columnConfig:
                                            trendConfidenceCsvColumns,
                                          customColumnOrder:
                                            trendConfidenceCsvColumnOrder,
                                        }
                                      );
                                    setCopiedTrendConfidencePreviewMeta({
                                      columnCount: res.columnCount,
                                      rowCount: res.rowCount,
                                      formattedTextTable: res.formattedTextTable,
                                    });
                                    setLastHudBatchFeedback(res.feedbackMessage);
                                  }}
                                  title={`Copy the ${csvPreviewTable.sampleRowCount}-row sample table (${csvPreviewTable.columnCount} active columns) to clipboard as a formatted text table`}
                                  className={`px-2 py-0.5 rounded border cursor-pointer font-mono font-bold text-[10px] leading-tight transition-colors ${
                                    copiedTrendConfidencePreviewMeta &&
                                    copiedTrendConfidencePreviewMeta.columnCount ===
                                      csvPreviewTable.columnCount
                                      ? 'border-[#00F59B] bg-[#00F59B]/25 text-[#00F59B] shadow-[0_0_8px_rgba(0,245,155,0.28)]'
                                      : 'border-[#22D3EE]/60 bg-[#120926] text-[#22D3EE] hover:border-[#22D3EE] hover:bg-[#22D3EE]/20'
                                  }`}
                                >
                                  {copiedTrendConfidencePreviewMeta &&
                                  copiedTrendConfidencePreviewMeta.columnCount ===
                                    csvPreviewTable.columnCount
                                    ? `✓ Copied Table (${csvPreviewTable.columnCount} cols)`
                                    : '📋 Copy to Clipboard'}
                                </button>
                              </div>
                            </div>

                            {/* Wrapped Draggable Active Column Sequence Strip */}
                            <div
                              data-testid="council-3d-hud-trend-confidence-csv-order-strip"
                              data-active-column-sequence={csvPreviewTable.headers.join(
                                ','
                              )}
                              data-custom-column-order={String(
                                csvPreviewTable.isCustomColumnOrder
                              )}
                              className="w-full flex flex-wrap items-center gap-1 px-1.5 py-1 rounded border border-[#A855F7]/35 bg-[#0A0518]/90 font-mono text-[10px] leading-tight tabular-nums"
                            >
                              <span className="font-bold uppercase tracking-wide text-[#C4B5FD] shrink-0 mr-0.5">
                                Sequence ({csvPreviewTable.columnCount}):
                              </span>
                              {csvPreviewTable.headers.map((header, colIdx) => {
                                const isDragging =
                                  draggedTrendConfidenceCsvColumn === header;
                                const isDragOver =
                                  dragOverTrendConfidenceCsvColumn === header &&
                                  draggedTrendConfidenceCsvColumn !== header;
                                const isSearchMatch =
                                  hasActiveColumnSearchQuery &&
                                  matchedHeaderSet.has(header);
                                const metricSpec =
                                  getTrendConfidenceCsvMetricSpecByHeader(
                                    header
                                  );
                                return (
                                  <div
                                    key={header}
                                    draggable={true}
                                    tabIndex={0}
                                    role="button"
                                    aria-label={`CSV Column #${colIdx + 1}: ${header}. Drag and drop or use Left/Right arrow keys to reorder.`}
                                    data-testid={`council-3d-hud-trend-confidence-csv-order-chip-${header}`}
                                    data-column-header={header}
                                    data-column-index={colIdx}
                                    data-dragging={String(isDragging)}
                                    data-drag-over={String(isDragOver)}
                                    data-search-match={String(isSearchMatch)}
                                    onMouseDown={() => {
                                      draggedTrendConfidenceCsvColumnRef.current =
                                        header;
                                    }}
                                    onPointerDown={() => {
                                      draggedTrendConfidenceCsvColumnRef.current =
                                        header;
                                    }}
                                    onDragStart={(e) => {
                                      const sourceCol =
                                        draggedTrendConfidenceCsvColumnRef.current ||
                                        header;
                                      draggedTrendConfidenceCsvColumnRef.current =
                                        sourceCol;
                                      setDraggedTrendConfidenceCsvColumn(
                                        sourceCol
                                      );
                                      try {
                                        e.dataTransfer?.setData(
                                          'text/plain',
                                          sourceCol
                                        );
                                        if (e.dataTransfer) {
                                          e.dataTransfer.effectAllowed = 'move';
                                        }
                                      } catch {
                                        /* ignore synthetic drag restrictions */
                                      }
                                    }}
                                    onDragOver={(e) => {
                                      e.preventDefault();
                                      if (
                                        dragOverTrendConfidenceCsvColumn !==
                                        header
                                      ) {
                                        setDragOverTrendConfidenceCsvColumn(
                                          header
                                        );
                                      }
                                    }}
                                    onDrop={(e) => {
                                      e.preventDefault();
                                      let sourceHeader =
                                        draggedTrendConfidenceCsvColumnRef.current ||
                                        draggedTrendConfidenceCsvColumn;
                                      try {
                                        if (!sourceHeader) {
                                          const dt =
                                            e.dataTransfer?.getData(
                                              'text/plain'
                                            );
                                          if (dt) {
                                            sourceHeader = dt;
                                          }
                                        }
                                      } catch {
                                        /* ignore synthetic drag restrictions */
                                      }
                                      draggedTrendConfidenceCsvColumnRef.current =
                                        null;
                                      setDraggedTrendConfidenceCsvColumn(null);
                                      setDragOverTrendConfidenceCsvColumn(null);
                                      if (
                                        sourceHeader &&
                                        sourceHeader !== header
                                      ) {
                                        setCopiedTrendConfidencePreviewMeta(
                                          null
                                        );
                                        const reordered =
                                          reorderTrendConfidenceCsvColumns(
                                            csvPreviewTable.headers,
                                            sourceHeader,
                                            header
                                          );
                                        setTrendConfidenceCsvColumnOrder(
                                          reordered
                                        );
                                        setLastHudBatchFeedback(
                                          `Reordered CSV column '${sourceHeader}' to position #${reordered.indexOf(sourceHeader) + 1}`
                                        );
                                      }
                                    }}
                                    onDragEnd={() => {
                                      draggedTrendConfidenceCsvColumnRef.current =
                                        null;
                                      setDraggedTrendConfidenceCsvColumn(null);
                                      setDragOverTrendConfidenceCsvColumn(null);
                                    }}
                                    onKeyDown={(e) => {
                                      if (e.key === 'ArrowLeft') {
                                        e.preventDefault();
                                        const nextOrder =
                                          nudgeTrendConfidenceCsvColumnOrder(
                                            csvPreviewTable.headers,
                                            header,
                                            'left'
                                          );
                                        setCopiedTrendConfidencePreviewMeta(
                                          null
                                        );
                                        setTrendConfidenceCsvColumnOrder(
                                          nextOrder
                                        );
                                      } else if (e.key === 'ArrowRight') {
                                        e.preventDefault();
                                        const nextOrder =
                                          nudgeTrendConfidenceCsvColumnOrder(
                                            csvPreviewTable.headers,
                                            header,
                                            'right'
                                          );
                                        setCopiedTrendConfidencePreviewMeta(
                                          null
                                        );
                                        setTrendConfidenceCsvColumnOrder(
                                          nextOrder
                                        );
                                      } else if (e.key === 'Home') {
                                        e.preventDefault();
                                        const nextOrder =
                                          moveTrendConfidenceCsvColumnToEdge(
                                            csvPreviewTable.headers,
                                            header,
                                            'start'
                                          );
                                        setCopiedTrendConfidencePreviewMeta(
                                          null
                                        );
                                        setTrendConfidenceCsvColumnOrder(
                                          nextOrder
                                        );
                                      } else if (e.key === 'End') {
                                        e.preventDefault();
                                        const nextOrder =
                                          moveTrendConfidenceCsvColumnToEdge(
                                            csvPreviewTable.headers,
                                            header,
                                            'end'
                                          );
                                        setCopiedTrendConfidencePreviewMeta(
                                          null
                                        );
                                        setTrendConfidenceCsvColumnOrder(
                                          nextOrder
                                        );
                                      }
                                    }}
                                    title={`#${colIdx + 1} ${header}${metricSpec ? ` (${metricSpec.label} — ${metricSpec.explanation})` : ''} — Drag and drop to reorder exported CSV column sequence`}
                                    className={`px-1.5 py-0.5 rounded border inline-flex items-center gap-1 select-none cursor-grab active:cursor-grabbing transition-colors ${
                                      isDragOver
                                        ? 'border-[#00F59B] bg-[#00F59B]/25 text-[#00F59B] shadow-[0_0_8px_rgba(0,245,155,0.3)]'
                                        : isDragging
                                          ? 'opacity-50 border-[#A855F7] bg-[#A855F7]/25 text-white'
                                          : isSearchMatch
                                            ? 'border-[#F59E0B]/80 bg-[#F59E0B]/15 text-[#FEF08A] hover:border-[#F59E0B]'
                                            : 'border-[#8B5CF6]/40 bg-[#120926] text-[#E9D5FF] hover:border-[#22D3EE]'
                                    }`}
                                  >
                                    <span className="text-[#A855F7]">⠿</span>
                                    <span className="text-[#22D3EE] font-bold">
                                      #{colIdx + 1}
                                    </span>
                                    <span className="font-bold">
                                      {renderCsvSearchHighlightedText(
                                        header,
                                        `council-3d-hud-trend-confidence-csv-order-chip-${header}`
                                      )}
                                    </span>
                                  </div>
                                );
                              })}
                            </div>

                            <div className="w-full overflow-x-auto rounded border border-[#8B5CF6]/35 bg-[#080512]">
                              <table
                                data-testid="council-3d-hud-trend-confidence-csv-preview-table"
                                data-search-query={
                                  trendConfidenceCsvColumnSearchQuery
                                }
                                data-search-matched-headers={activePreviewMatchedHeaders.join(
                                  ','
                                )}
                                className="w-full border-collapse text-left font-mono tabular-nums text-[10px] leading-tight"
                              >
                                <thead
                                  data-testid="council-3d-hud-trend-confidence-csv-preview-thead"
                                  className="bg-[#120926] border-b border-[#8B5CF6]/45 text-[#E9D5FF]"
                                >
                                  <tr>
                                    {csvPreviewTable.headers.map(
                                      (header, colIdx) => {
                                        const isDragging =
                                          draggedTrendConfidenceCsvColumn ===
                                          header;
                                        const isDragOver =
                                          dragOverTrendConfidenceCsvColumn ===
                                            header &&
                                          draggedTrendConfidenceCsvColumn !==
                                            header;
                                        const metricSpec =
                                          getTrendConfidenceCsvMetricSpecByHeader(
                                            header
                                          );
                                        const isSearchMatch =
                                          hasActiveColumnSearchQuery &&
                                          matchedHeaderSet.has(header);
                                        const columnDescriptionText = metricSpec
                                          ? `${metricSpec.label} (${metricSpec.unitOrType}) — ${metricSpec.explanation}`
                                          : header;
                                        return (
                                          <th
                                            key={header}
                                            scope="col"
                                            draggable={true}
                                            tabIndex={0}
                                            data-testid={`council-3d-hud-trend-confidence-csv-preview-th-${header}`}
                                            data-column-header={header}
                                            data-column-index={colIdx}
                                            data-column-description={
                                              columnDescriptionText
                                            }
                                            data-dragging={String(isDragging)}
                                            data-drag-over={String(isDragOver)}
                                            data-search-match={String(
                                              isSearchMatch
                                            )}
                                            onMouseDown={() => {
                                              draggedTrendConfidenceCsvColumnRef.current =
                                                header;
                                            }}
                                            onPointerDown={() => {
                                              draggedTrendConfidenceCsvColumnRef.current =
                                                header;
                                            }}
                                            onDragStart={(e) => {
                                              const sourceCol =
                                                draggedTrendConfidenceCsvColumnRef.current ||
                                                header;
                                              draggedTrendConfidenceCsvColumnRef.current =
                                                sourceCol;
                                              setDraggedTrendConfidenceCsvColumn(
                                                sourceCol
                                              );
                                              try {
                                                e.dataTransfer?.setData(
                                                  'text/plain',
                                                  sourceCol
                                                );
                                                if (e.dataTransfer) {
                                                  e.dataTransfer.effectAllowed =
                                                    'move';
                                                }
                                              } catch {
                                                /* ignore synthetic drag restrictions */
                                              }
                                            }}
                                            onDragOver={(e) => {
                                              e.preventDefault();
                                              if (
                                                dragOverTrendConfidenceCsvColumn !==
                                                header
                                              ) {
                                                setDragOverTrendConfidenceCsvColumn(
                                                  header
                                                );
                                              }
                                            }}
                                            onDrop={(e) => {
                                              e.preventDefault();
                                              let sourceHeader =
                                                draggedTrendConfidenceCsvColumnRef.current ||
                                                draggedTrendConfidenceCsvColumn;
                                              try {
                                                if (!sourceHeader) {
                                                  const dt =
                                                    e.dataTransfer?.getData(
                                                      'text/plain'
                                                    );
                                                  if (dt) {
                                                    sourceHeader = dt;
                                                  }
                                                }
                                              } catch {
                                                /* ignore synthetic drag restrictions */
                                              }
                                              draggedTrendConfidenceCsvColumnRef.current =
                                                null;
                                              setDraggedTrendConfidenceCsvColumn(
                                                null
                                              );
                                              setDragOverTrendConfidenceCsvColumn(
                                                null
                                              );
                                              if (
                                                sourceHeader &&
                                                sourceHeader !== header
                                              ) {
                                                setCopiedTrendConfidencePreviewMeta(
                                                  null
                                                );
                                                const reordered =
                                                  reorderTrendConfidenceCsvColumns(
                                                    csvPreviewTable.headers,
                                                    sourceHeader,
                                                    header
                                                  );
                                                setTrendConfidenceCsvColumnOrder(
                                                  reordered
                                                );
                                                setLastHudBatchFeedback(
                                                  `Reordered CSV column '${sourceHeader}' to position #${reordered.indexOf(sourceHeader) + 1}`
                                                );
                                              }
                                            }}
                                            onDragEnd={() => {
                                              draggedTrendConfidenceCsvColumnRef.current =
                                                null;
                                              setDraggedTrendConfidenceCsvColumn(
                                                null
                                              );
                                              setDragOverTrendConfidenceCsvColumn(
                                                null
                                              );
                                            }}
                                            onKeyDown={(e) => {
                                              if (e.key === 'ArrowLeft') {
                                                e.preventDefault();
                                                const nextOrder =
                                                  nudgeTrendConfidenceCsvColumnOrder(
                                                    csvPreviewTable.headers,
                                                    header,
                                                    'left'
                                                  );
                                                setCopiedTrendConfidencePreviewMeta(
                                                  null
                                                );
                                                setTrendConfidenceCsvColumnOrder(
                                                  nextOrder
                                                );
                                              } else if (
                                                e.key === 'ArrowRight'
                                              ) {
                                                e.preventDefault();
                                                const nextOrder =
                                                  nudgeTrendConfidenceCsvColumnOrder(
                                                    csvPreviewTable.headers,
                                                    header,
                                                    'right'
                                                  );
                                                setCopiedTrendConfidencePreviewMeta(
                                                  null
                                                );
                                                setTrendConfidenceCsvColumnOrder(
                                                  nextOrder
                                                );
                                              }
                                            }}
                                            title={`Drag and drop '${header}' (${columnDescriptionText}) to reorder CSV columns (Position #${colIdx + 1} of ${csvPreviewTable.columnCount})`}
                                            className={`px-1.5 py-1 font-bold whitespace-nowrap border-r border-[#8B5CF6]/25 last:border-r-0 select-none cursor-grab active:cursor-grabbing transition-colors align-top ${
                                              isDragOver
                                                ? 'bg-[#00F59B]/25 text-[#00F59B] border-l-2 border-l-[#00F59B]'
                                                : isDragging
                                                  ? 'opacity-50 bg-[#A855F7]/25 text-white'
                                                  : isSearchMatch
                                                    ? 'bg-[#F59E0B]/15 text-[#FEF08A] border-b-2 border-b-[#F59E0B]'
                                                    : 'text-[#22D3EE] hover:bg-[#1E1038]'
                                            }`}
                                          >
                                            <div className="inline-flex items-center gap-1">
                                              <span
                                                aria-hidden="true"
                                                className="text-[#A855F7] text-[10px] leading-tight"
                                              >
                                                ⠿
                                              </span>
                                              <span
                                                data-testid={`council-3d-hud-trend-confidence-csv-preview-th-index-${header}`}
                                                className="px-1 py-0 rounded bg-[#080512] border border-[#8B5CF6]/40 text-[#C4B5FD] text-[10px] leading-tight"
                                              >
                                                #{colIdx + 1}
                                              </span>
                                              <span
                                                data-testid={`council-3d-hud-trend-confidence-csv-preview-th-label-${header}`}
                                              >
                                                {renderCsvSearchHighlightedText(
                                                  header,
                                                  `council-3d-hud-trend-confidence-csv-preview-th-label-${header}`
                                                )}
                                              </span>
                                              <span className="inline-flex items-center gap-0.5 ml-0.5">
                                                <button
                                                  type="button"
                                                  data-testid={`council-3d-hud-trend-confidence-csv-preview-move-first-${header}`}
                                                  disabled={colIdx === 0}
                                                  aria-label={`Move ${header} column to first position`}
                                                  title={`Move '${header}' to first column (#1)`}
                                                  onClick={(e) => {
                                                    e.stopPropagation();
                                                    setCopiedTrendConfidencePreviewMeta(
                                                      null
                                                    );
                                                    const nextOrder =
                                                      moveTrendConfidenceCsvColumnToEdge(
                                                        csvPreviewTable.headers,
                                                        header,
                                                        'start'
                                                      );
                                                    setTrendConfidenceCsvColumnOrder(
                                                      nextOrder
                                                    );
                                                    setLastHudBatchFeedback(
                                                      `Moved CSV column '${header}' to position #1`
                                                    );
                                                  }}
                                                  className={`px-0.5 rounded text-[10px] leading-tight leading-none ${
                                                    colIdx === 0
                                                      ? 'text-[#64748B]/40 cursor-not-allowed'
                                                      : 'text-[#C4B5FD] hover:text-[#22D3EE] cursor-pointer'
                                                  }`}
                                                >
                                                  ⇤
                                                </button>
                                                <button
                                                  type="button"
                                                  data-testid={`council-3d-hud-trend-confidence-csv-preview-move-left-${header}`}
                                                  disabled={colIdx === 0}
                                                  aria-label={`Move ${header} column left`}
                                                  onClick={(e) => {
                                                    e.stopPropagation();
                                                    setCopiedTrendConfidencePreviewMeta(
                                                      null
                                                    );
                                                    const nextOrder =
                                                      nudgeTrendConfidenceCsvColumnOrder(
                                                        csvPreviewTable.headers,
                                                        header,
                                                        'left'
                                                      );
                                                    setTrendConfidenceCsvColumnOrder(
                                                      nextOrder
                                                    );
                                                  }}
                                                  className={`px-0.5 rounded text-[10px] leading-tight leading-none ${
                                                    colIdx === 0
                                                      ? 'text-[#64748B]/40 cursor-not-allowed'
                                                      : 'text-[#C4B5FD] hover:text-[#00F59B] cursor-pointer'
                                                  }`}
                                                >
                                                  ◀
                                                </button>
                                                <button
                                                  type="button"
                                                  data-testid={`council-3d-hud-trend-confidence-csv-preview-move-right-${header}`}
                                                  disabled={
                                                    colIdx ===
                                                    csvPreviewTable.headers
                                                      .length -
                                                      1
                                                  }
                                                  aria-label={`Move ${header} column right`}
                                                  onClick={(e) => {
                                                    e.stopPropagation();
                                                    setCopiedTrendConfidencePreviewMeta(
                                                      null
                                                    );
                                                    const nextOrder =
                                                      nudgeTrendConfidenceCsvColumnOrder(
                                                        csvPreviewTable.headers,
                                                        header,
                                                        'right'
                                                      );
                                                    setTrendConfidenceCsvColumnOrder(
                                                      nextOrder
                                                    );
                                                  }}
                                                  className={`px-0.5 rounded text-[10px] leading-tight leading-none ${
                                                    colIdx ===
                                                    csvPreviewTable.headers
                                                      .length -
                                                      1
                                                      ? 'text-[#64748B]/40 cursor-not-allowed'
                                                      : 'text-[#C4B5FD] hover:text-[#00F59B] cursor-pointer'
                                                  }`}
                                                >
                                                  ▶
                                                </button>
                                                <button
                                                  type="button"
                                                  data-testid={`council-3d-hud-trend-confidence-csv-preview-move-last-${header}`}
                                                  disabled={
                                                    colIdx ===
                                                    csvPreviewTable.headers
                                                      .length -
                                                      1
                                                  }
                                                  aria-label={`Move ${header} column to last position`}
                                                  title={`Move '${header}' to last column (#${csvPreviewTable.columnCount})`}
                                                  onClick={(e) => {
                                                    e.stopPropagation();
                                                    setCopiedTrendConfidencePreviewMeta(
                                                      null
                                                    );
                                                    const nextOrder =
                                                      moveTrendConfidenceCsvColumnToEdge(
                                                        csvPreviewTable.headers,
                                                        header,
                                                        'end'
                                                      );
                                                    setTrendConfidenceCsvColumnOrder(
                                                      nextOrder
                                                    );
                                                    setLastHudBatchFeedback(
                                                      `Moved CSV column '${header}' to position #${nextOrder.length}`
                                                    );
                                                  }}
                                                  className={`px-0.5 rounded text-[10px] leading-tight leading-none ${
                                                    colIdx ===
                                                    csvPreviewTable.headers
                                                      .length -
                                                      1
                                                      ? 'text-[#64748B]/40 cursor-not-allowed'
                                                      : 'text-[#C4B5FD] hover:text-[#22D3EE] cursor-pointer'
                                                  }`}
                                                >
                                                  ⇥
                                                </button>
                                              </span>
                                            </div>
                                            <div
                                              data-testid={`council-3d-hud-trend-confidence-csv-preview-th-desc-${header}`}
                                              data-search-match={String(
                                                isSearchMatch
                                              )}
                                              className={`mt-0.5 text-[10px] leading-tight font-normal leading-tight max-w-[185px] whitespace-normal ${
                                                isSearchMatch
                                                  ? 'text-[#FDE68A]'
                                                  : 'text-[#94A3B8]/85'
                                              }`}
                                            >
                                              {renderCsvSearchHighlightedText(
                                                columnDescriptionText,
                                                `council-3d-hud-trend-confidence-csv-preview-th-desc-${header}`
                                              )}
                                            </div>
                                          </th>
                                        );
                                      }
                                    )}
                                  </tr>
                                </thead>
                                <tbody
                                  data-testid="council-3d-hud-trend-confidence-csv-preview-tbody"
                                  className="divide-y divide-[#8B5CF6]/20"
                                >
                                  {csvPreviewTable.rows.map((row, rowIdx) => (
                                    <tr
                                      key={row.slotIndex}
                                      data-testid={`council-3d-hud-trend-confidence-csv-preview-row-${rowIdx}`}
                                      data-slot-index={row.slotIndex}
                                      data-time-label={row.timeLabel}
                                      className="hover:bg-[#190D33]/75 transition-colors"
                                    >
                                      {csvPreviewTable.headers.map(
                                        (header, colIdx) => {
                                          const cellValue =
                                            row.cells[header] ?? '';
                                          const isHighlightCol =
                                            header === 'raw_confidence_score' ||
                                            header === 'mean_confidence_pct' ||
                                            header === 'time_label';
                                          const isDragging =
                                            draggedTrendConfidenceCsvColumn ===
                                            header;
                                          const isDragOver =
                                            dragOverTrendConfidenceCsvColumn ===
                                              header &&
                                            draggedTrendConfidenceCsvColumn !==
                                              header;
                                          const isSearchMatch =
                                            hasActiveColumnSearchQuery &&
                                            matchedHeaderSet.has(header);
                                          return (
                                            <td
                                              key={header}
                                              draggable={true}
                                              data-testid={`council-3d-hud-trend-confidence-csv-preview-cell-${rowIdx}-${header}`}
                                              data-column-header={header}
                                              data-column-index={colIdx}
                                              data-dragging={String(isDragging)}
                                              data-drag-over={String(isDragOver)}
                                              data-search-match={String(
                                                isSearchMatch
                                              )}
                                              onMouseDown={() => {
                                                draggedTrendConfidenceCsvColumnRef.current =
                                                  header;
                                              }}
                                              onPointerDown={() => {
                                                draggedTrendConfidenceCsvColumnRef.current =
                                                  header;
                                              }}
                                              onDragStart={(e) => {
                                                const sourceCol =
                                                  draggedTrendConfidenceCsvColumnRef.current ||
                                                  header;
                                                draggedTrendConfidenceCsvColumnRef.current =
                                                  sourceCol;
                                                setDraggedTrendConfidenceCsvColumn(
                                                  sourceCol
                                                );
                                                try {
                                                  e.dataTransfer?.setData(
                                                    'text/plain',
                                                    sourceCol
                                                  );
                                                  if (e.dataTransfer) {
                                                    e.dataTransfer.effectAllowed =
                                                      'move';
                                                  }
                                                } catch {
                                                  /* ignore synthetic drag restrictions */
                                                }
                                              }}
                                              onDragOver={(e) => {
                                                e.preventDefault();
                                                if (
                                                  dragOverTrendConfidenceCsvColumn !==
                                                  header
                                                ) {
                                                  setDragOverTrendConfidenceCsvColumn(
                                                    header
                                                  );
                                                }
                                              }}
                                              onDrop={(e) => {
                                                e.preventDefault();
                                                let sourceHeader =
                                                  draggedTrendConfidenceCsvColumnRef.current ||
                                                  draggedTrendConfidenceCsvColumn;
                                                try {
                                                  if (!sourceHeader) {
                                                    const dt =
                                                      e.dataTransfer?.getData(
                                                        'text/plain'
                                                      );
                                                    if (dt) {
                                                      sourceHeader = dt;
                                                    }
                                                  }
                                                } catch {
                                                  /* ignore synthetic drag restrictions */
                                                }
                                                draggedTrendConfidenceCsvColumnRef.current =
                                                  null;
                                                setDraggedTrendConfidenceCsvColumn(
                                                  null
                                                );
                                                setDragOverTrendConfidenceCsvColumn(
                                                  null
                                                );
                                                if (
                                                  sourceHeader &&
                                                  sourceHeader !== header
                                                ) {
                                                  setCopiedTrendConfidencePreviewMeta(
                                                    null
                                                  );
                                                  const reordered =
                                                    reorderTrendConfidenceCsvColumns(
                                                      csvPreviewTable.headers,
                                                      sourceHeader,
                                                      header
                                                    );
                                                  setTrendConfidenceCsvColumnOrder(
                                                    reordered
                                                  );
                                                  setLastHudBatchFeedback(
                                                    `Reordered CSV column '${sourceHeader}' to position #${reordered.indexOf(sourceHeader) + 1}`
                                                  );
                                                }
                                              }}
                                              onDragEnd={() => {
                                                draggedTrendConfidenceCsvColumnRef.current =
                                                  null;
                                                setDraggedTrendConfidenceCsvColumn(
                                                  null
                                                );
                                                setDragOverTrendConfidenceCsvColumn(
                                                  null
                                                );
                                              }}
                                              className={`px-2 py-0.5 whitespace-nowrap border-r border-[#8B5CF6]/15 last:border-r-0 cursor-grab active:cursor-grabbing transition-colors ${
                                                isDragOver
                                                  ? 'bg-[#00F59B]/20 text-[#00F59B] border-l-2 border-l-[#00F59B]'
                                                  : isDragging
                                                    ? 'opacity-45 bg-[#A855F7]/15'
                                                    : isSearchMatch
                                                      ? 'bg-[#F59E0B]/10 text-[#FEF08A] font-bold'
                                                      : isHighlightCol
                                                        ? 'text-[#00F59B] font-bold'
                                                        : 'text-[#E9D5FF]'
                                              }`}
                                            >
                                              {String(cellValue)}
                                            </td>
                                          );
                                        }
                                      )}
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </div>
                        </div>
                      );
                    })()}

                    <AnimatePresence initial={false}>
                      {criticalPulseDetection.activePulseEvents.length > 0 && (() => {
                        const primaryFlashEvt =
                          criticalPulseDetection.activePrimaryPulse ??
                          criticalPulseDetection.activePulseEvents[0];
                        const hudBannerMotion =
                          resolveCriticalLatencyFlashBannerMotionProps({
                            personaId: primaryFlashEvt.personaId,
                            severity: 'critical-flash',
                            exceededByMs: primaryFlashEvt.exceededByMs,
                            index: 0,
                            variant: 'hud-banner',
                          });
                        return (
                          <motion.div
                            key={hudBannerMotion.motionKey}
                            initial={hudBannerMotion.initial}
                            animate={hudBannerMotion.animate}
                            exit={hudBannerMotion.exit}
                            transition={hudBannerMotion.transition}
                            role="status"
                            aria-live="polite"
                            data-testid="council-3d-hud-critical-latency-flash-banner"
                            data-motion-entrance="framer-spring"
                            data-motion-variant={hudBannerMotion.variant}
                            data-motion-scale-peak={
                              hudBannerMotion.attentionScalePeak
                            }
                            data-critical-flash-count={
                              criticalPulseDetection.activeCriticalPersonaIds
                                .length
                            }
                            data-critical-flash-personas={criticalPulseDetection.activeCriticalPersonaIds.join(
                              ','
                            )}
                            style={{
                              boxShadow: hudBannerMotion.attentionGlowShadow,
                            }}
                            className="w-full flex flex-wrap items-center justify-between gap-2 px-2.5 py-1 rounded border bg-[#2A0919]/92 border-[#FF3B5C] text-[#FFE4E8] text-[10px] leading-tight tabular-nums"
                          >
                            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                              <span className="inline-flex items-center gap-1 font-bold uppercase tracking-wide text-[#FF3B5C] shrink-0">
                                <span className="w-1.5 h-1.5 rounded-full bg-[#FF3B5C] animate-ping" />
                                ⚡ Critical Latency Flash ({criticalPulseDetection.activeCriticalPersonaIds.length}):
                              </span>
                              <span
                                data-testid="council-3d-hud-critical-latency-flash-banner-summary"
                                className="truncate font-semibold"
                              >
                                {criticalPulseDetection.activePulseEvents
                                  .map(
                                    (evt) =>
                                      `${evt.personaId} ${evt.currentLatencyMs}ms (+${evt.exceededByMs}ms over ${evt.thresholdMs}ms · ${evt.startFreqHz}Hz→${evt.endFreqHz}Hz)`
                                  )
                                  .join(' · ')}
                              </span>
                            </div>
                            <div className="inline-flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                data-testid="council-3d-hud-critical-latency-flash-banner-pulse-btn"
                                onClick={() =>
                                  handleTriggerCriticalFlashPulse(
                                    primaryFlashEvt.personaId
                                  )
                                }
                                className="px-2 py-0.5 rounded border border-[#FF3B5C] bg-[#FF3B5C]/25 hover:bg-[#FF3B5C]/40 text-[#FFE4E8] font-bold text-[10px] leading-tight cursor-pointer whitespace-nowrap"
                              >
                                {criticalFlashSoundEnabled ? '🔊' : '🔇'} Audition{' '}
                                {primaryFlashEvt.startFreqHz}Hz Pulse
                              </button>
                            </div>
                          </motion.div>
                        );
                      })()}
                    </AnimatePresence>

                    <AnimatePresence initial={false}>
                      {Object.keys(sparklineAutoPlayShiftAlerts).length > 0 && (() => {
                        const shiftBannerMotion =
                          resolveCriticalLatencyFlashBannerMotionProps({
                            personaId:
                              Object.keys(sparklineAutoPlayShiftAlerts)[0] ||
                              'FLEET',
                            severity: 'critical-flash',
                            exceededByMs: 25,
                            index: 1,
                            variant: 'hud-banner',
                          });
                        return (
                          <motion.div
                            key={shiftBannerMotion.motionKey}
                            initial={shiftBannerMotion.initial}
                            animate={shiftBannerMotion.animate}
                            exit={shiftBannerMotion.exit}
                            transition={shiftBannerMotion.transition}
                            role="status"
                            aria-live="polite"
                            data-testid="council-3d-hud-autoplay-vol-shift-banner"
                            data-motion-entrance="framer-spring"
                            data-shift-alert-count={
                              Object.keys(sparklineAutoPlayShiftAlerts).length
                            }
                            data-shift-alert-personas={Object.keys(
                              sparklineAutoPlayShiftAlerts
                            ).join(',')}
                            style={{
                              boxShadow: shiftBannerMotion.attentionGlowShadow,
                            }}
                            className="w-full flex flex-wrap items-center justify-between gap-2 px-2.5 py-1 rounded border bg-[#2A0919]/90 border-[#FF3B5C]/80 text-[#FFE4E8] text-[10px] leading-tight tabular-nums"
                          >
                            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                              <span className="font-bold uppercase tracking-wide text-[#FF3B5C] shrink-0">
                                ⚡ Auto-Play Volatility Shift Alert:
                              </span>
                              <span
                                data-testid="council-3d-hud-autoplay-vol-shift-summary"
                                className="truncate font-semibold"
                              >
                                {Object.values(sparklineAutoPlayShiftAlerts)
                                  .map(
                                    (a) =>
                                      `${a.personaId} shifted ${a.fromGrade} → ${a.toGrade} (${a.fromGranularity} → ${a.toGranularity} · σ ${a.previousSigmaMs}ms → ${a.currentSigmaMs}ms)`
                                  )
                                  .join(' · ')}
                              </span>
                            </div>
                            <button
                              type="button"
                              data-testid="council-3d-hud-autoplay-vol-shift-clear-btn"
                              aria-label="Dismiss all Auto-Play Low to High volatility shift alerts"
                              onClick={() =>
                                setSparklineAutoPlayShiftAlerts(
                                  dismissSparklineAutoPlayVolatilityShiftAlert({})
                                )
                              }
                              className="px-2 py-0.5 rounded border border-[#FF3B5C] bg-[#FF3B5C]/25 hover:bg-[#FF3B5C]/40 text-[#FFE4E8] font-bold text-[10px] leading-tight cursor-pointer whitespace-nowrap shrink-0"
                            >
                              Dismiss Alert
                            </button>
                          </motion.div>
                        );
                      })()}
                    </AnimatePresence>

                    {/* Dynamic Z-Score Anomaly Threshold Slider & 60m Historical Z-Score Sparkline Control Panel */}
                    <div
                      data-testid="council-3d-hud-anomaly-zscore-control-bar"
                      data-zscore-threshold={hudLatency.anomalySummary.zScoreThresholdSigma}
                      data-sensitivity-tier={hudLatency.anomalySummary.sensitivityTier}
                      data-anomalous-count={hudLatency.anomalySummary.anomalousCount}
                      data-flagged-personas={hudLatency.anomalySummary.flaggedPersonaIds.join(',')}
                      data-breach-minutes-60m={hudLatency.anomalySummary.zScoreTrend60m.breachMinutesCount}
                      data-vol-alignment-pct={hudLatency.anomalySummary.zScoreTrend60m.volatilityAlignmentPct}
                      className="w-full flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 rounded border border-[#8B5CF6]/35 bg-[#120926]/95 text-[10px] leading-tight tabular-nums"
                    >
                      <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                        <span className="font-bold uppercase tracking-wide text-[#E9D5FF] shrink-0">
                          🎚 Anomaly Z-Score Threshold
                        </span>
                        <span
                          data-testid="council-3d-hud-anomaly-sensitivity-badge"
                          style={{
                            borderColor: `${hudLatency.anomalySummary.sensitivityColorHex}88`,
                            color: hudLatency.anomalySummary.sensitivityColorHex,
                            backgroundColor: `${hudLatency.anomalySummary.sensitivityColorHex}1A`,
                          }}
                          className="px-1.5 py-0.2 rounded border font-bold text-[10px] leading-tight uppercase tracking-wide shrink-0"
                        >
                          {hudLatency.anomalySummary.sensitivityLabel}
                        </span>
                        <span
                          data-testid="council-3d-hud-anomaly-zscore-telemetry"
                          className="text-[#C4B5FD] font-semibold truncate"
                        >
                          Flagged:{' '}
                          <strong
                            className={
                              hudLatency.anomalySummary.anomalousCount > 0
                                ? 'text-[#FF3B5C]'
                                : 'text-[#00F59B]'
                            }
                          >
                            {hudLatency.anomalySummary.anomalousCount}/7
                          </strong>
                          {hudLatency.anomalySummary.flaggedPersonaIds.length > 0
                            ? ` (${hudLatency.anomalySummary.flaggedPersonaIds
                                .map((id) =>
                                  id === 'CHAIR MOGGY'
                                    ? 'MOGGY'
                                    : id === 'THE QUANT'
                                      ? 'QUANT'
                                      : id
                                )
                                .join(', ')})`
                            : ' (None)'}{' '}
                          · Max Outlier Z:{' '}
                          <strong className="text-white">
                            +{hudLatency.anomalySummary.maxEffectiveZScoreSigma.toFixed(1)}σ
                          </strong>
                        </span>
                      </div>

                      {/* 60m Historical Z-Score Trend Sparkline & Volatility Alignment Panel */}
                      <div
                        data-testid="council-3d-hud-anomaly-zscore-60m-sparkline-panel"
                        className="flex flex-wrap items-center gap-2 px-2 py-0.5 rounded bg-[#0A0518]/90 border border-[#8B5CF6]/30 shrink-0"
                        title={`60m Historical Z-Score Trend (-59m to Now) · Threshold ≥${hudLatency.anomalySummary.zScoreThresholdSigma.toFixed(1)}σ · Breached ${hudLatency.anomalySummary.zScoreTrend60m.breachMinutesCount}/60m (${hudLatency.anomalySummary.zScoreTrend60m.breachRatioPct}%) · Market Volatility Alignment ${hudLatency.anomalySummary.zScoreTrend60m.volatilityAlignmentPct}% (${hudLatency.anomalySummary.zScoreTrend60m.alignmentRegimeLabel})`}
                      >
                        <div className="flex flex-col justify-between leading-tight">
                          <div className="flex items-center gap-1">
                            <span className="text-[10px] leading-tight uppercase tracking-wide font-bold text-[#A78BFA]">
                              60m Z-Trend
                            </span>
                            <span
                              data-testid="council-3d-hud-anomaly-zscore-60m-alignment-badge"
                              style={{
                                borderColor: `${hudLatency.anomalySummary.zScoreTrend60m.alignmentColorHex}66`,
                                color: hudLatency.anomalySummary.zScoreTrend60m.alignmentColorHex,
                                backgroundColor: `${hudLatency.anomalySummary.zScoreTrend60m.alignmentColorHex}14`,
                              }}
                              className="px-1 py-0 rounded border text-[10px] leading-tight font-bold uppercase tracking-wide"
                            >
                              {hudLatency.anomalySummary.zScoreTrend60m.volatilityAlignmentPct}% Vol Match ·{' '}
                              {hudLatency.anomalySummary.zScoreTrend60m.alignmentRegimeLabel}
                            </span>
                          </div>
                          <span
                            data-testid="council-3d-hud-anomaly-zscore-60m-summary"
                            className="text-[10px] leading-tight text-[#C4B5FD] font-semibold"
                          >
                            Breach:{' '}
                            <strong
                              className={
                                hudLatency.anomalySummary.zScoreTrend60m.breachMinutesCount > 0
                                  ? 'text-[#FF3B5C]'
                                  : 'text-[#00F59B]'
                              }
                            >
                              {hudLatency.anomalySummary.zScoreTrend60m.breachMinutesCount}/60m
                            </strong>{' '}
                            ({hudLatency.anomalySummary.zScoreTrend60m.breachRatioPct}%) · Peak{' '}
                            <strong className="text-white">
                              +{hudLatency.anomalySummary.zScoreTrend60m.maxZScoreSigma.toFixed(1)}σ
                            </strong>{' '}
                            · μ +{hudLatency.anomalySummary.zScoreTrend60m.meanZScoreSigma.toFixed(1)}σ
                          </span>
                        </div>

                        <div className="relative flex items-center">
                          <svg
                            data-testid="council-3d-hud-anomaly-zscore-60m-sparkline"
                            data-threshold-sigma={hudLatency.anomalySummary.zScoreThresholdSigma}
                            data-threshold-line-y={hudLatency.anomalySummary.zScoreTrend60m.thresholdLineY}
                            data-breach-minutes={hudLatency.anomalySummary.zScoreTrend60m.breachMinutesCount}
                            data-min-zscore={hudLatency.anomalySummary.zScoreTrend60m.minZScoreSigma}
                            data-max-zscore={hudLatency.anomalySummary.zScoreTrend60m.maxZScoreSigma}
                            width={hudLatency.anomalySummary.zScoreTrend60m.width}
                            height={hudLatency.anomalySummary.zScoreTrend60m.height}
                            viewBox={`0 0 ${hudLatency.anomalySummary.zScoreTrend60m.width} ${hudLatency.anomalySummary.zScoreTrend60m.height}`}
                            role="img"
                            aria-label={`60-minute historical Z-score trend sparkline from -59m to Now with active threshold line at ${hudLatency.anomalySummary.zScoreThresholdSigma.toFixed(1)} sigma`}
                            className="overflow-visible rounded bg-[#070312] border border-[#8B5CF6]/25"
                          >
                            <defs>
                              <linearGradient
                                id="council-zscore-60m-area-grad"
                                x1="0"
                                y1="0"
                                x2="0"
                                y2="1"
                              >
                                <stop offset="0%" stopColor="#A855F7" stopOpacity="0.32" />
                                <stop offset="100%" stopColor="#A855F7" stopOpacity="0.03" />
                              </linearGradient>
                              <clipPath id="council-zscore-60m-above-threshold-clip">
                                <rect
                                  x="0"
                                  y="0"
                                  width={hudLatency.anomalySummary.zScoreTrend60m.width}
                                  height={Math.max(
                                    0,
                                    hudLatency.anomalySummary.zScoreTrend60m.thresholdLineY
                                  )}
                                />
                              </clipPath>
                            </defs>

                            {/* Base 60m Z-Score Area */}
                            <path
                              d={hudLatency.anomalySummary.zScoreTrend60m.areaPath}
                              fill="url(#council-zscore-60m-area-grad)"
                            />

                            {/* Above-Threshold Shaded Volatility Breach Zone */}
                            <path
                              data-testid="council-3d-hud-anomaly-zscore-60m-breach-area"
                              d={hudLatency.anomalySummary.zScoreTrend60m.areaPath}
                              clipPath="url(#council-zscore-60m-above-threshold-clip)"
                              fill="#FF3B5C"
                              fillOpacity="0.34"
                            />

                            {/* Market Volatility Regime Reference Curve (dashed cyan) */}
                            <path
                              data-testid="council-3d-hud-anomaly-zscore-60m-vol-ref-line"
                              d={hudLatency.anomalySummary.zScoreTrend60m.marketVolatilityLinePath}
                              fill="none"
                              stroke="#22D3EE"
                              strokeWidth="0.9"
                              strokeDasharray="2 2"
                              strokeOpacity="0.55"
                            />

                            {/* 60m Historical Z-Score Trend Curve */}
                            <path
                              data-testid="council-3d-hud-anomaly-zscore-60m-line"
                              d={hudLatency.anomalySummary.zScoreTrend60m.linePath}
                              fill="none"
                              stroke="#A855F7"
                              strokeWidth="1.35"
                            />

                            {/* Above-Threshold Highlighted Z-Score Curve */}
                            <path
                              data-testid="council-3d-hud-anomaly-zscore-60m-breach-line"
                              d={hudLatency.anomalySummary.zScoreTrend60m.linePath}
                              clipPath="url(#council-zscore-60m-above-threshold-clip)"
                              fill="none"
                              stroke="#FF3B5C"
                              strokeWidth="1.55"
                            />

                            {/* Active Z-Score Threshold Horizontal Alignment Line */}
                            <line
                              data-testid="council-3d-hud-anomaly-zscore-60m-threshold-line"
                              x1={0}
                              x2={hudLatency.anomalySummary.zScoreTrend60m.width}
                              y1={hudLatency.anomalySummary.zScoreTrend60m.thresholdLineY}
                              y2={hudLatency.anomalySummary.zScoreTrend60m.thresholdLineY}
                              stroke={hudLatency.anomalySummary.sensitivityColorHex}
                              strokeWidth="1.1"
                              strokeDasharray="3 2"
                            />

                            {/* Min Point Marker */}
                            <circle
                              cx={hudLatency.anomalySummary.zScoreTrend60m.minPoint.x}
                              cy={hudLatency.anomalySummary.zScoreTrend60m.minPoint.y}
                              r="1.7"
                              fill="#00F59B"
                            >
                              <title>
                                {`60m Min (${hudLatency.anomalySummary.zScoreTrend60m.minPoint.minuteOffsetLabel}): +${hudLatency.anomalySummary.zScoreTrend60m.minPoint.zScoreSigma.toFixed(2)}σ`}
                              </title>
                            </circle>

                            {/* Max Peak Marker */}
                            <circle
                              cx={hudLatency.anomalySummary.zScoreTrend60m.maxPoint.x}
                              cy={hudLatency.anomalySummary.zScoreTrend60m.maxPoint.y}
                              r="2.0"
                              fill="#FF3B5C"
                            >
                              <title>
                                {`60m Peak (${hudLatency.anomalySummary.zScoreTrend60m.maxPoint.minuteOffsetLabel}): +${hudLatency.anomalySummary.zScoreTrend60m.maxPoint.zScoreSigma.toFixed(2)}σ`}
                              </title>
                            </circle>

                            {/* Current Live ("Now") Z-Score Marker */}
                            <circle
                              data-testid="council-3d-hud-anomaly-zscore-60m-last-point"
                              cx={hudLatency.anomalySummary.zScoreTrend60m.lastPoint.x}
                              cy={hudLatency.anomalySummary.zScoreTrend60m.lastPoint.y}
                              r="2.2"
                              fill={
                                hudLatency.anomalySummary.zScoreTrend60m.lastPoint
                                  .isAboveThreshold
                                  ? '#FF3B5C'
                                  : '#00F59B'
                              }
                              stroke="#0D071E"
                              strokeWidth="0.8"
                            >
                              <title>
                                {`Now: +${hudLatency.anomalySummary.zScoreTrend60m.lastPoint.zScoreSigma.toFixed(2)}σ vs ≥${hudLatency.anomalySummary.zScoreThresholdSigma.toFixed(1)}σ threshold`}
                              </title>
                            </circle>
                          </svg>
                          <div className="flex flex-col justify-between h-[28px] ml-1 text-[10px] leading-tight text-[#A78BFA] leading-none select-none">
                            <span
                              style={{
                                color: hudLatency.anomalySummary.sensitivityColorHex,
                              }}
                              className="font-bold"
                            >
                              ≥{hudLatency.anomalySummary.zScoreThresholdSigma.toFixed(1)}σ
                            </span>
                            <span className="text-[#94A3B8]">-60m→Now</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <label
                          htmlFor="council-hud-anomaly-zscore-slider-input"
                          className="text-[10px] leading-tight text-[#A78BFA] font-bold shrink-0"
                        >
                          Z-Cutoff:
                        </label>
                        <input
                          id="council-hud-anomaly-zscore-slider-input"
                          type="range"
                          data-testid="council-3d-hud-anomaly-zscore-slider"
                          aria-label="Council Latency Anomaly Z-Score Threshold (σ)"
                          min={MIN_LATENCY_ANOMALY_ZSCORE_THRESHOLD_SIGMA}
                          max={MAX_LATENCY_ANOMALY_ZSCORE_THRESHOLD_SIGMA}
                          step={LATENCY_ANOMALY_ZSCORE_THRESHOLD_STEP_SIGMA}
                          value={hudLatency.anomalySummary.zScoreThresholdSigma}
                          onChange={(e) =>
                            handleUpdateHudAnomalyZScoreThreshold(
                              Number(e.target.value)
                            )
                          }
                          title={`Tune dynamic Z-score threshold (≥${hudLatency.anomalySummary.zScoreThresholdSigma.toFixed(1)}σ · ${hudLatency.anomalySummary.sensitivityLabel}) to adjust sensitivity to extreme latency outliers`}
                          className="w-24 h-1.5 accent-[#A855F7] bg-[#1F123B] rounded-lg cursor-pointer"
                        />
                        <span
                          data-testid="council-3d-hud-anomaly-zscore-value"
                          className="min-w-[36px] text-center px-1 py-0.2 rounded bg-[#1E113A] border border-[#A855F7]/50 text-[#F3E8FF] font-bold text-[10px] leading-tight tabular-nums"
                        >
                          ≥{hudLatency.anomalySummary.zScoreThresholdSigma.toFixed(1)}σ
                        </span>
                        <div
                          role="group"
                          aria-label="Anomaly Z-Score Sensitivity Presets"
                          className="inline-flex items-center gap-0.5"
                        >
                          {LATENCY_ANOMALY_ZSCORE_PRESETS_SIGMA.map((presetSigma) => {
                            const isActivePreset =
                              Math.abs(
                                hudLatency.anomalySummary.zScoreThresholdSigma -
                                  presetSigma
                              ) < 0.05;
                            return (
                              <button
                                key={presetSigma}
                                type="button"
                                data-testid={`council-3d-hud-anomaly-zscore-preset-${presetSigma.toFixed(1)}`}
                                aria-pressed={isActivePreset}
                                onClick={() =>
                                  handleUpdateHudAnomalyZScoreThreshold(
                                    presetSigma
                                  )
                                }
                                title={`Set Anomaly Z-Score Threshold to ≥${presetSigma.toFixed(1)}σ`}
                                className={`px-1.5 py-0.2 rounded border text-[10px] leading-tight font-bold tabular-nums cursor-pointer transition-colors ${
                                  isActivePreset
                                    ? 'bg-[#A855F7]/30 border-[#A855F7] text-white'
                                    : 'bg-[#0D071E] border-[#8B5CF6]/30 text-[#C4B5FD] hover:border-[#00F59B] hover:text-white'
                                }`}
                              >
                                {presetSigma.toFixed(1)}σ
                              </button>
                            );
                          })}
                        </div>
                        {hudLatency.anomalySummary.isCustomZScoreThreshold && (
                          <button
                            type="button"
                            data-testid="council-3d-hud-anomaly-zscore-reset"
                            onClick={() =>
                              handleUpdateHudAnomalyZScoreThreshold(
                                DEFAULT_LATENCY_ANOMALY_ZSCORE_THRESHOLD_SIGMA
                              )
                            }
                            title="Reset Anomaly Z-Score Threshold to default 2.2σ (Balanced)"
                            className="px-1.5 py-0.2 rounded border border-[#00F59B]/55 bg-[#00F59B]/15 text-[#00F59B] hover:bg-[#00F59B]/25 text-[10px] leading-tight font-bold tabular-nums cursor-pointer"
                          >
                            ↺ 2.2σ
                          </button>
                        )}
                      </div>
                    </div>

                    {config.latencyAnomalyAlertEnabled && (
                      <div
                        data-testid="council-3d-hud-anomaly-alert-banner"
                        data-anomalous-count={hudLatency.anomalySummary.anomalousCount}
                        data-autopaused-count={hudLatency.anomalySummary.autoPausedCount}
                        data-auto-pause-mode={String(config.latencyAnomalyAutoPause ?? true)}
                        data-zscore-threshold={hudLatency.anomalySummary.zScoreThresholdSigma}
                        className={`w-full flex flex-wrap items-center justify-between gap-2 px-2.5 py-1 rounded border text-[10px] leading-tight tabular-nums transition-all ${
                          hudLatency.anomalySummary.anomalousCount > 0
                            ? 'bg-[#2A0919]/90 border-[#FF3B5C]/70 text-[#FFE4E8] shadow-[0_0_14px_rgba(255,59,92,0.22)]'
                            : 'bg-[#081C18]/90 border-[#00F59B]/50 text-[#D1FAE5]'
                        }`}
                      >
                        <div className="flex flex-wrap items-center gap-2 min-w-0">
                          <span className="font-bold uppercase tracking-wide text-[#FF3B5C] shrink-0">
                            {hudLatency.anomalySummary.anomalousCount > 0
                              ? `⚠ Rolling σ Anomaly Guard Active (≥${hudLatency.anomalySummary.zScoreThresholdSigma.toFixed(1)}σ):`
                              : `✓ Rolling σ Anomaly Guard Nominal (≥${hudLatency.anomalySummary.zScoreThresholdSigma.toFixed(1)}σ):`}
                          </span>
                          <span
                            data-testid="council-3d-hud-anomaly-banner-summary"
                            className="truncate font-semibold"
                          >
                            {hudLatency.anomalySummary.autoPausedCount > 0
                              ? `Auto-paused & flagged ${hudLatency.anomalySummary.autoPausedCount} erratic non-linear spike personas (${hudLatency.anomalySummary.autoPausedPersonaIds.join(', ')})`
                              : hudLatency.anomalySummary.anomalousCount > 0
                                ? `Flagged ${hudLatency.anomalySummary.anomalousCount} anomalous personas (${hudLatency.anomalySummary.flaggedPersonaIds.join(', ')})`
                                : 'All 7 Council personas within nominal rolling σ bounds'}
                          </span>
                          <span className="text-[10px] leading-tight text-[#C4B5FD] shrink-0">
                            (Fleet σ avg ±{hudLatency.anomalySummary.fleetRollingStdDevAvgMs}ms · max Z +{hudLatency.anomalySummary.maxZScoreSigma}σ)
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            data-testid="council-3d-hud-anomaly-mode-toggle"
                            aria-pressed={config.latencyAnomalyAutoPause ?? true}
                            onClick={handleToggleHudAnomalyAutoPauseMode}
                            title="Switch Latency Anomaly Alert action mode between Auto-Pause & Flag (mutes erratic personas) and Flag Only (keeps personas enabled with visual σ alert)"
                            className={`px-2 py-0.5 rounded border font-bold text-[10px] leading-tight cursor-pointer whitespace-nowrap transition-colors ${
                              (config.latencyAnomalyAutoPause ?? true)
                                ? 'bg-[#FF3B5C]/25 border-[#FF3B5C] text-[#FFE4E8]'
                                : 'bg-[#F59E0B]/25 border-[#F59E0B] text-[#FEF3C7]'
                            }`}
                          >
                            Mode: {(config.latencyAnomalyAutoPause ?? true) ? 'Auto-Pause & Flag' : 'Flag Only'}
                          </button>
                          {hudLatency.anomalySummary.autoPausedCount > 0 && (
                            <button
                              type="button"
                              data-testid="council-3d-hud-anomaly-disarm-btn"
                              onClick={handleToggleHudAnomalyAlert}
                              title="Disarm Latency Anomaly Alert and restore auto-paused personas"
                              className="px-2 py-0.5 rounded border border-[#00F59B]/60 bg-[#00F59B]/15 text-[#00F59B] hover:bg-[#00F59B]/25 font-bold text-[10px] leading-tight cursor-pointer whitespace-nowrap"
                            >
                              Disarm &amp; Restore ({hudLatency.anomalySummary.autoPausedCount})
                            </button>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Council Latency Budget Dashboard Panel — Aggregate Fleet Latency vs User-Definable SLA & Time Budget Remaining */}
                    <div
                      data-testid="council-3d-hud-latency-budget-panel"
                      data-sla-status={hudLatencyBudget.slaStatus}
                      data-sla-breached={String(hudLatencyBudget.isSlaBreached)}
                      data-budget-mode={hudLatencyBudget.mode}
                      data-sla-target-ms={hudLatencyBudget.slaTargetMs}
                      data-aggregate-latency-ms={hudLatencyBudget.aggregateFleetLatencyMs}
                      data-time-budget-remaining-ms={hudLatencyBudget.timeBudgetRemainingMs}
                      data-time-budget-remaining-pct={hudLatencyBudget.timeBudgetRemainingPct}
                      style={{ borderColor: hudLatencyBudget.borderHex }}
                      className="w-full flex flex-col gap-1 px-2.5 py-1.5 rounded border bg-[#0C061C]/95 transition-all"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] leading-tight tabular-nums">
                        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                          <span className="font-bold uppercase tracking-wide text-white">
                            ⏱ Council Latency Budget
                          </span>
                          <span
                            data-testid="council-3d-hud-sla-status-badge"
                            style={{
                              backgroundColor: hudLatencyBudget.badgeBgHex,
                              borderColor: hudLatencyBudget.borderHex,
                              color: hudLatencyBudget.accentColorHex,
                            }}
                            className="px-1.5 py-0.5 rounded border font-bold text-[10px] leading-tight uppercase"
                          >
                            {hudLatencyBudget.statusLabel}
                          </span>
                          <span
                            data-testid="council-3d-hud-budget-consumption"
                            className="text-[#E9D5FF] font-semibold"
                          >
                            Aggregate{' '}
                            <strong className="text-white">
                              {hudLatencyBudget.aggregateFleetLatencyMs}ms
                            </strong>{' '}
                            / SLA{' '}
                            <strong className="text-[#00F59B]">
                              {hudLatencyBudget.slaTargetMs}ms
                            </strong>
                          </span>
                          <span className="text-[#6D5B97]">·</span>
                          <span
                            data-testid="council-3d-hud-time-budget-remaining-label"
                            style={{ color: hudLatencyBudget.accentColorHex }}
                            className="font-bold"
                          >
                            Time Budget Remaining: {hudLatencyBudget.formattedTimeRemaining}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          <div
                            role="group"
                            aria-label="HUD SLA Mode"
                            className="inline-flex items-center rounded bg-[#080512] border border-[#8B5CF6]/35 p-0.5"
                          >
                            {(
                              [
                                { id: 'fleet-sum', label: 'Sum' },
                                { id: 'fleet-avg', label: 'Avg' },
                                { id: 'critical-path', label: 'Max' },
                              ] as { id: CouncilLatencyBudgetMode; label: string }[]
                            ).map((m) => (
                              <button
                                key={m.id}
                                type="button"
                                data-testid={`council-3d-hud-budget-mode-${m.id}`}
                                onClick={() => {
                                  const nextDefault =
                                    getDefaultCouncilLatencySlaForMode(m.id);
                                  setConfig((prev) =>
                                    setCouncilLatencySlaTarget(prev, nextDefault, m.id)
                                  );
                                }}
                                className={`px-1.5 py-0.2 rounded text-[10px] leading-tight font-bold cursor-pointer ${
                                  hudLatencyBudget.mode === m.id
                                    ? 'bg-[#A855F7] text-white'
                                    : 'text-[#C4B5FD] hover:text-white'
                                }`}
                              >
                                {m.label}
                              </button>
                            ))}
                          </div>

                          <label
                            htmlFor="council-3d-hud-sla-slider-input"
                            className="text-[10px] leading-tight text-[#C4B5FD] font-semibold"
                          >
                            SLA:
                          </label>
                          <input
                            id="council-3d-hud-sla-slider-input"
                            type="range"
                            min={hudLatencyBudget.minSlaMs}
                            max={hudLatencyBudget.maxSlaMs}
                            step={5}
                            value={hudLatencyBudget.slaTargetMs}
                            aria-label="Council HUD User-Definable SLA Target (ms)"
                            data-testid="council-3d-hud-sla-slider"
                            onChange={(e) => {
                              const nextVal = Number(e.target.value);
                              setConfig((prev) =>
                                setCouncilLatencySlaTarget(
                                  prev,
                                  nextVal,
                                  hudLatencyBudget.mode
                                )
                              );
                            }}
                            className="w-20 h-1.5 rounded appearance-none bg-[#231442] accent-[#00F59B] cursor-pointer"
                          />
                          {hudLatencyBudget.presetSlaOptionsMs.map((presetMs) => (
                            <button
                              key={presetMs}
                              type="button"
                              data-testid={`council-3d-hud-sla-preset-${presetMs}`}
                              onClick={() =>
                                setConfig((prev) =>
                                  setCouncilLatencySlaTarget(
                                    prev,
                                    presetMs,
                                    hudLatencyBudget.mode
                                  )
                                )
                              }
                              className={`px-1 py-0.2 rounded border text-[10px] leading-tight font-bold cursor-pointer ${
                                hudLatencyBudget.slaTargetMs === presetMs
                                  ? 'bg-[#00F59B]/20 border-[#00F59B] text-[#00F59B]'
                                  : 'bg-[#080512] border-[#8B5CF6]/35 text-[#C4B5FD] hover:text-white'
                              }`}
                            >
                              {presetMs}ms
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Progress Bar of Time Budget Remaining */}
                      <div
                        role="progressbar"
                        aria-label="Council HUD Time Budget Remaining"
                        aria-valuenow={hudLatencyBudget.timeBudgetRemainingPct}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        data-testid="council-3d-hud-time-budget-remaining-bar"
                        data-remaining-pct={hudLatencyBudget.timeBudgetRemainingPct}
                        data-used-pct={hudLatencyBudget.timeBudgetUsedPct}
                        style={{ backgroundColor: hudLatencyBudget.trackBgHex }}
                        className="relative h-2 w-full rounded-full overflow-hidden border border-white/15"
                      >
                        <div
                          data-testid="council-3d-hud-time-budget-remaining-fill"
                          className="h-full rounded-full transition-all duration-300"
                          style={{
                            width: `${
                              hudLatencyBudget.isSlaBreached
                                ? 100
                                : hudLatencyBudget.timeBudgetRemainingPct
                            }%`,
                            background: hudLatencyBudget.isSlaBreached
                              ? 'repeating-linear-gradient(45deg, rgba(255,59,92,0.85), rgba(255,59,92,0.85) 6px, rgba(168,85,247,0.45) 6px, rgba(168,85,247,0.45) 12px)'
                              : hudLatencyBudget.slaStatus === 'WARNING'
                                ? 'linear-gradient(90deg, #F59E0B, #FBBF24)'
                                : 'linear-gradient(90deg, #00F59B, #06B6D4)',
                          }}
                        />
                        <span
                          className="absolute top-0 bottom-0 w-0.5 bg-white/75"
                          style={{ left: '25%' }}
                          title="25% Time Budget Remaining Warning Threshold"
                        />
                      </div>

                      <CouncilLatencyBudgetD3Chart
                        budgetSnapshot={hudLatencyBudget}
                        onTogglePersonaEnabled={(personaId, nextEnabled) => {
                          setConfig((prev) =>
                            setCouncilAgentEnabled(prev, personaId, nextEnabled)
                          );
                          setLastHudBatchFeedback(
                            `${nextEnabled ? 'Enabled' : 'Muted'} ${personaId} from D3 Latency Budget Chart`
                          );
                        }}
                      />
                    </div>

                    {/* Multi-Select Batch Action Menu with Global Keyboard Shortcuts */}
                    <div
                      data-testid="council-3d-hud-batch-action-menu"
                      data-has-selection={String(selectionSummary.selectedCount > 0)}
                      data-selected-count={selectionSummary.selectedCount}
                      data-enabled-count={selectionSummary.enabledCount}
                      data-muted-count={selectionSummary.mutedCount}
                      data-selected-avg-latency-ms={
                        selectedTelemetrySummary.avgLatencyMs
                      }
                      data-selected-aggregate-cost-per-1k-usd={
                        selectedTelemetrySummary.aggregateCostPer1kTokensUsd
                      }
                      data-visible-count={visibleSummary.visibleCount}
                      data-visible-enabled-count={visibleSummary.visibleEnabledCount}
                      data-visible-muted-count={visibleSummary.visibleMutedCount}
                      data-last-shortcut-key={lastHudShortcutKey || ''}
                      data-last-latency-reset-personas={lastLatencyResetPersonas.join(',')}
                      data-can-undo-batch={String(Boolean(hudBatchUndoSnapshot))}
                      data-last-batch-undo-operation={
                        hudBatchUndoSnapshot?.operationKind || ''
                      }
                      className={`w-full flex flex-wrap items-center justify-between gap-2 px-2.5 py-1 rounded border transition-all ${
                        selectionSummary.selectedCount > 0
                          ? 'bg-[#160B30]/95 border-[#00F59B]/60 shadow-[0_0_14px_rgba(0,245,155,0.16)]'
                          : 'bg-[#080512]/80 border-[#8B5CF6]/25'
                      }`}
                    >
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        <span
                          data-testid="council-3d-hud-selection-summary"
                          className={`text-[10px] leading-tight font-bold tracking-tight whitespace-nowrap ${
                            selectionSummary.selectedCount > 0
                              ? 'text-[#00F59B]'
                              : 'text-[#C4B5FD]'
                          }`}
                        >
                          {selectionSummary.selectedCount > 0
                            ? `${selectionSummary.selectedCount} Persona${
                                selectionSummary.selectedCount === 1 ? '' : 's'
                              } Selected (${selectionSummary.enabledCount} Enabled · ${
                                selectionSummary.mutedCount
                              } Muted)`
                            : 'Batch Shortcuts:'}
                        </span>
                        {/* Selected Personas Average Latency & Aggregate Cost-per-1k-Tokens Summary Dashboard + Tooltip */}
                        <div
                          data-testid="council-3d-hud-selected-telemetry-summary"
                          data-has-selection={String(
                            selectedTelemetrySummary.hasSelection
                          )}
                          data-selected-count={
                            selectedTelemetrySummary.selectedCount
                          }
                          data-avg-latency-ms={
                            selectedTelemetrySummary.avgLatencyMs
                          }
                          data-min-latency-ms={
                            selectedTelemetrySummary.minLatencyMs
                          }
                          data-max-latency-ms={
                            selectedTelemetrySummary.maxLatencyMs
                          }
                          data-avg-p95-latency-ms={
                            selectedTelemetrySummary.avgP95LatencyMs
                          }
                          data-aggregate-cost-per-1k-usd={
                            selectedTelemetrySummary.aggregateCostPer1kTokensUsd
                          }
                          data-average-cost-per-1k-usd={
                            selectedTelemetrySummary.averageCostPer1kTokensUsd
                          }
                          data-cost-share-of-fleet-pct={
                            selectedTelemetrySummary.costShareOfFleetPct
                          }
                          tabIndex={0}
                          aria-label={selectedTelemetrySummary.tooltipTitle}
                          title={selectedTelemetrySummary.tooltipLines.join('\n')}
                          className={`group relative inline-flex items-center gap-1.5 px-2 py-0.5 rounded border text-[10px] leading-tight font-mono tabular-nums whitespace-nowrap transition-all focus:outline-none ${
                            selectedTelemetrySummary.hasSelection
                              ? 'bg-[#080512]/95 border-[#22D3EE]/70 text-[#ECFEFF] shadow-[0_0_10px_rgba(34,211,238,0.22)] cursor-help'
                              : 'bg-[#080512]/60 border-[#8B5CF6]/30 text-[#A78BFA]/75'
                          }`}
                        >
                          <span
                            data-testid="council-3d-hud-selected-avg-latency"
                            data-avg-latency-ms={
                              selectedTelemetrySummary.avgLatencyMs
                            }
                            className="inline-flex items-center gap-1 font-bold"
                          >
                            <span className="text-[#A78BFA] uppercase text-[10px] leading-tight">
                              Sel Avg Lat:
                            </span>
                            <span
                              className={
                                selectedTelemetrySummary.hasSelection
                                  ? selectedTelemetrySummary.avgLatencyMs >
                                    hudLatency.latencyThresholdMs
                                    ? 'text-[#FF3B5C]'
                                    : 'text-[#00F59B]'
                                  : 'text-[#C4B5FD]/70'
                              }
                            >
                              {selectedTelemetrySummary.hasSelection
                                ? `${selectedTelemetrySummary.avgLatencyMs.toFixed(1)}ms`
                                : '—'}
                            </span>
                          </span>
                          <span
                            className="text-[#8B5CF6]/50 select-none"
                            aria-hidden="true"
                          >
                            |
                          </span>
                          <span
                            data-testid="council-3d-hud-selected-aggregate-cost"
                            data-aggregate-cost-per-1k-usd={
                              selectedTelemetrySummary.aggregateCostPer1kTokensUsd
                            }
                            className="inline-flex items-center gap-1 font-bold"
                          >
                            <span className="text-[#A78BFA] uppercase text-[10px] leading-tight">
                              Σ Cost/1k:
                            </span>
                            <span
                              className={
                                selectedTelemetrySummary.hasSelection
                                  ? 'text-[#22D3EE]'
                                  : 'text-[#C4B5FD]/70'
                              }
                            >
                              {selectedTelemetrySummary.hasSelection
                                ? selectedTelemetrySummary.formattedCompactAggregateCostPer1k
                                : '$0.0000/1k'}
                            </span>
                          </span>
                          {selectedTelemetrySummary.hasSelection && (
                            <span
                              data-testid="council-3d-hud-selected-cost-share-badge"
                              className="px-1 py-0.1 rounded bg-[#22D3EE]/15 border border-[#22D3EE]/40 text-[#67E8F9] text-[10px] leading-tight font-bold"
                            >
                              {selectedTelemetrySummary.costShareOfFleetPct.toFixed(
                                0
                              )}
                              % fleet
                            </span>
                          )}

                          {/* Hover / Focus Breakdown Tooltip for Selected Personas Only */}
                          <div
                            data-testid="council-3d-hud-selected-telemetry-tooltip"
                            role="tooltip"
                            className="hidden group-hover:flex group-focus-within:flex flex-col gap-1.5 p-2.5 rounded-lg border border-[#22D3EE]/60 bg-[#080512]/98 text-[#F8FAFC] shadow-[0_10px_30px_rgba(0,0,0,0.85)] absolute left-0 bottom-full mb-1.5 z-50 w-[330px] pointer-events-none whitespace-normal"
                          >
                            <div className="flex items-center justify-between gap-2 border-b border-[#8B5CF6]/30 pb-1">
                              <span className="text-[10px] leading-tight font-bold uppercase tracking-wide text-[#22D3EE]">
                                {selectedTelemetrySummary.tooltipTitle}
                              </span>
                              <span className="text-[10px] leading-tight text-[#C4B5FD]">
                                {selectedTelemetrySummary.hasSelection
                                  ? `${selectedTelemetrySummary.enabledSelectedCount} On · ${selectedTelemetrySummary.mutedSelectedCount} Muted`
                                  : '0 Selected'}
                              </span>
                            </div>
                            {selectedTelemetrySummary.hasSelection ? (
                              <>
                                <div className="grid grid-cols-2 gap-1.5 text-[10px] leading-tight bg-[#120926]/90 p-1.5 rounded border border-[#8B5CF6]/25">
                                  <div>
                                    <div className="text-[#A78BFA] text-[10px] leading-tight uppercase">
                                      Selected Avg Latency
                                    </div>
                                    <div className="font-bold text-[#00F59B] text-[10px] leading-tight">
                                      {selectedTelemetrySummary.avgLatencyMs.toFixed(
                                        1
                                      )}
                                      ms{' '}
                                      <span className="text-[10px] leading-tight text-[#C4B5FD] font-normal">
                                        (P95{' '}
                                        {selectedTelemetrySummary.avgP95LatencyMs.toFixed(
                                          1
                                        )}
                                        ms)
                                      </span>
                                    </div>
                                  </div>
                                  <div>
                                    <div className="text-[#A78BFA] text-[10px] leading-tight uppercase">
                                      Aggregate Cost / 1k Tok
                                    </div>
                                    <div className="font-bold text-[#22D3EE] text-[10px] leading-tight">
                                      {
                                        selectedTelemetrySummary.formattedAggregateCostPer1k
                                      }
                                    </div>
                                  </div>
                                </div>
                                <div className="flex flex-col gap-1 max-h-40 overflow-y-auto">
                                  {selectedTelemetrySummary.entries.map(
                                    (entry) => (
                                      <div
                                        key={entry.personaId}
                                        data-testid={`council-3d-hud-selected-telemetry-row-${entry.personaId}`}
                                        className="flex items-center justify-between gap-1.5 text-[10px] leading-tight px-1.5 py-0.5 rounded bg-[#120926]/60 border border-[#8B5CF6]/20"
                                      >
                                        <span className="font-bold text-white truncate">
                                          {entry.personaId}{' '}
                                          <span className="text-[#A78BFA] font-normal">
                                            ({entry.modelShortName})
                                          </span>
                                        </span>
                                        <span className="inline-flex items-center gap-1.5 shrink-0 tabular-nums">
                                          <span className="text-[#00F59B] font-semibold">
                                            {entry.currentLatencyMs}ms
                                          </span>
                                          <span className="text-[#67E8F9] font-semibold">
                                            {entry.formattedCostPer1k}
                                          </span>
                                        </span>
                                      </div>
                                    )
                                  )}
                                </div>
                              </>
                            ) : (
                              <p className="text-[10px] leading-tight text-[#C4B5FD] leading-snug">
                                Select one or more Council personas (or press [S]) to inspect their isolated average latency and aggregate cost-per-1k-tokens.
                              </p>
                            )}
                          </div>
                        </div>
                        <div
                          data-testid="council-3d-hud-shortcut-legend"
                          className="inline-flex items-center gap-1 text-[10px] leading-tight text-[#E2E8F0] whitespace-nowrap"
                        >
                          {COUNCIL_HUD_KEYBOARD_SHORTCUTS.map((sc) => (
                            <span
                              key={sc.keyBadge}
                              data-testid={`council-3d-hud-shortcut-badge-${sc.keyBadge}`}
                              title={sc.description}
                              className={`inline-flex items-center gap-0.5 px-1 py-0.2 rounded border ${
                                lastHudShortcutKey === sc.keyBadge
                                  ? 'bg-[#00F59B]/25 border-[#00F59B] text-[#00F59B] font-bold'
                                  : 'bg-[#080512] border-[#8B5CF6]/35 text-[#C4B5FD]'
                              }`}
                            >
                              <kbd className="font-bold text-white">[{sc.keyBadge}]</kbd>
                              <span>{sc.shortLabel}</span>
                            </span>
                          ))}
                          <button
                            type="button"
                            data-testid="council-3d-hud-shortcuts-modal-trigger-btn"
                            aria-pressed={showHudShortcutsModal}
                            onClick={() => {
                              setShowHudShortcutsModal((prev) => !prev);
                              setLastHudShortcutKey('?');
                              setLastHudBatchFeedback(
                                'Toggled Council HUD Keyboard Shortcuts Modal [?]'
                              );
                            }}
                            title="Open Council HUD Keyboard Shortcuts Modal (Shortcut: ?)"
                            className={`inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded border cursor-pointer transition-colors ${
                              showHudShortcutsModal || lastHudShortcutKey === '?'
                                ? 'bg-[#22D3EE]/25 border-[#22D3EE] text-[#22D3EE] font-bold'
                                : 'bg-[#080512] border-[#22D3EE]/45 text-[#67E8F9] hover:border-[#22D3EE] hover:bg-[#22D3EE]/15'
                            }`}
                          >
                            <kbd className="font-bold text-white">[?]</kbd>
                            <span>Shortcuts</span>
                          </button>
                        </div>
                        {lastHudBatchFeedback && (
                          <span
                            data-testid="council-3d-hud-batch-feedback"
                            className="px-1.5 py-0.5 rounded bg-[#00F59B]/15 border border-[#00F59B]/40 text-[#00F59B] text-[10px] leading-tight font-semibold whitespace-nowrap"
                          >
                            {lastHudBatchFeedback}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          data-testid="council-3d-hud-batch-select-all"
                          aria-pressed={allVisibleSelected}
                          onClick={() => handleSelectAllHudPersonas(visiblePersonaIds)}
                          title="Select all visible Council personas in the HUD (Keyboard Shortcut: S)"
                          className={`px-2 py-0.5 rounded border font-semibold text-[10px] leading-tight whitespace-nowrap transition-colors inline-flex items-center gap-1 cursor-pointer ${
                            allVisibleSelected
                              ? 'bg-[#00F59B]/25 border-[#00F59B] text-[#00F59B]'
                              : 'bg-[#120926] border-[#A855F7]/55 text-[#E9D5FF] hover:border-[#00F59B]'
                          }`}
                        >
                          <span>Select All</span>
                          <kbd className="px-1 py-0.1 rounded bg-[#080512]/80 border border-current text-[10px] leading-tight font-bold">
                            S
                          </kbd>
                        </button>
                        <button
                          type="button"
                          data-testid="council-3d-hud-batch-select-none"
                          disabled={selectionSummary.selectedCount === 0}
                          onClick={handleSelectNoneHudPersonas}
                          title="Select None — quickly clear the current persona selection without relying on the Escape key"
                          className={`px-2 py-0.5 rounded border font-semibold text-[10px] leading-tight whitespace-nowrap transition-colors inline-flex items-center gap-1 ${
                            selectionSummary.selectedCount > 0
                              ? 'bg-[#A855F7]/20 border-[#A855F7] text-[#E9D5FF] hover:bg-[#A855F7]/30 cursor-pointer'
                              : 'bg-[#120926]/50 border-[#8B5CF6]/20 text-[#A78BFA]/40 cursor-not-allowed'
                          }`}
                        >
                          <span>Select None</span>
                        </button>
                        <button
                          type="button"
                          data-testid="council-3d-hud-batch-toggle-enabled"
                          disabled={selectionSummary.selectedCount === 0}
                          onClick={() => handleApplyHudBatchAction('toggle-enabled')}
                          title="Toggle Enabled/Muted state across all selected personas (Keyboard Shortcut: T)"
                          className={`px-2 py-0.5 rounded border font-semibold text-[10px] leading-tight whitespace-nowrap transition-colors inline-flex items-center gap-1 ${
                            selectionSummary.selectedCount > 0
                              ? 'bg-[#00F59B]/20 border-[#00F59B] text-[#00F59B] hover:bg-[#00F59B]/30 cursor-pointer'
                              : 'bg-[#120926]/50 border-[#8B5CF6]/20 text-[#A78BFA]/40 cursor-not-allowed'
                          }`}
                        >
                          <span>
                            Toggle Enabled/Muted
                            {selectionSummary.selectedCount > 0
                              ? ` (${selectionSummary.toggleActionLabel})`
                              : ''}
                          </span>
                          <kbd className="px-1 py-0.1 rounded bg-[#080512]/80 border border-current text-[10px] leading-tight font-bold">
                            T
                          </kbd>
                        </button>
                        <button
                          type="button"
                          data-testid="council-3d-hud-batch-enable"
                          disabled={selectionSummary.selectedCount === 0}
                          onClick={() => handleApplyHudBatchAction('enable-selected')}
                          title="Enable all selected Council personas (Keyboard Shortcut: E)"
                          className={`px-2 py-0.5 rounded border font-semibold text-[10px] leading-tight whitespace-nowrap transition-colors inline-flex items-center gap-1 ${
                            selectionSummary.selectedCount > 0
                              ? 'bg-[#06B6D4]/20 border-[#06B6D4] text-[#22D3EE] hover:bg-[#06B6D4]/30 cursor-pointer'
                              : 'bg-[#120926]/50 border-[#8B5CF6]/20 text-[#A78BFA]/40 cursor-not-allowed'
                          }`}
                        >
                          <span>Enable Selected</span>
                          <kbd className="px-1 py-0.1 rounded bg-[#080512]/80 border border-current text-[10px] leading-tight font-bold">
                            E
                          </kbd>
                        </button>
                        <button
                          type="button"
                          data-testid="council-3d-hud-batch-mute"
                          disabled={selectionSummary.selectedCount === 0}
                          onClick={() => handleApplyHudBatchAction('mute-selected')}
                          title="Mute (disable) all selected Council personas (Keyboard Shortcut: M)"
                          className={`px-2 py-0.5 rounded border font-semibold text-[10px] leading-tight whitespace-nowrap transition-colors inline-flex items-center gap-1 ${
                            selectionSummary.selectedCount > 0
                              ? 'bg-[#FF3B5C]/20 border-[#FF3B5C] text-[#FF3B5C] hover:bg-[#FF3B5C]/30 cursor-pointer'
                              : 'bg-[#120926]/50 border-[#8B5CF6]/20 text-[#A78BFA]/40 cursor-not-allowed'
                          }`}
                        >
                          <span>Mute Selected</span>
                          <kbd className="px-1 py-0.1 rounded bg-[#080512]/80 border border-current text-[10px] leading-tight font-bold">
                            M
                          </kbd>
                        </button>
                        <button
                          type="button"
                          data-testid="council-3d-hud-batch-mute-all-visible"
                          disabled={visibleSummary.visibleCount === 0}
                          onClick={() =>
                            handleApplyHudVisibleBatchAction(
                              'mute-all-visible',
                              visiblePersonaIds
                            )
                          }
                          title={`Rapidly mute all ${visibleSummary.visibleCount} currently visible Council personas during volatile market conditions`}
                          className={`px-2 py-0.5 rounded border font-semibold text-[10px] leading-tight whitespace-nowrap transition-colors inline-flex items-center gap-1 ${
                            visibleSummary.visibleCount > 0
                              ? 'bg-[#FF3B5C]/25 border-[#FF3B5C] text-[#FFE4E8] hover:bg-[#FF3B5C]/35 cursor-pointer'
                              : 'bg-[#120926]/50 border-[#8B5CF6]/20 text-[#A78BFA]/40 cursor-not-allowed'
                          }`}
                        >
                          <span>Mute All Visible</span>
                        </button>
                        <button
                          type="button"
                          data-testid="council-3d-hud-batch-enable-all-visible"
                          disabled={visibleSummary.visibleCount === 0}
                          onClick={() =>
                            handleApplyHudVisibleBatchAction(
                              'enable-all-visible',
                              visiblePersonaIds
                            )
                          }
                          title={`Rapidly enable all ${visibleSummary.visibleCount} currently visible Council personas`}
                          className={`px-2 py-0.5 rounded border font-semibold text-[10px] leading-tight whitespace-nowrap transition-colors inline-flex items-center gap-1 ${
                            visibleSummary.visibleCount > 0
                              ? 'bg-[#00F59B]/20 border-[#00F59B] text-[#00F59B] hover:bg-[#00F59B]/30 cursor-pointer'
                              : 'bg-[#120926]/50 border-[#8B5CF6]/20 text-[#A78BFA]/40 cursor-not-allowed'
                          }`}
                        >
                          <span>Enable All Visible</span>
                        </button>
                        <button
                          type="button"
                          data-testid="council-3d-hud-batch-reset"
                          disabled={selectionSummary.selectedCount === 0}
                          onClick={() => handleApplyHudBatchAction('reset-selected')}
                          title="Reset selected personas to default weight (1.0x), threshold (60%), enabled state, and default model routing (Keyboard Shortcut: R)"
                          className={`px-2 py-0.5 rounded border font-semibold text-[10px] leading-tight whitespace-nowrap transition-colors inline-flex items-center gap-1 ${
                            selectionSummary.selectedCount > 0
                              ? 'bg-[#F59E0B]/20 border-[#F59E0B] text-[#FDE68A] hover:bg-[#F59E0B]/30 cursor-pointer'
                              : 'bg-[#120926]/50 border-[#8B5CF6]/20 text-[#A78BFA]/40 cursor-not-allowed'
                          }`}
                        >
                          <span>Reset Selected</span>
                          <kbd className="px-1 py-0.1 rounded bg-[#080512]/80 border border-current text-[10px] leading-tight font-bold">
                            R
                          </kbd>
                        </button>
                        <button
                          type="button"
                          data-testid="council-3d-hud-batch-reset-latency"
                          disabled={selectionSummary.selectedCount === 0}
                          onClick={handleResetSelectedLatencyMetrics}
                          title="Reset baseline latency tracking, clear latency spike boosts, and restore default warning threshold for selected personas"
                          className={`px-2 py-0.5 rounded border font-semibold text-[10px] leading-tight whitespace-nowrap transition-colors inline-flex items-center gap-1 ${
                            selectionSummary.selectedCount > 0
                              ? 'bg-[#22D3EE]/20 border-[#22D3EE] text-[#67E8F9] hover:bg-[#22D3EE]/30 cursor-pointer'
                              : 'bg-[#120926]/50 border-[#8B5CF6]/20 text-[#A78BFA]/40 cursor-not-allowed'
                          }`}
                        >
                          <span>↺ Reset Latency Metrics</span>
                        </button>
                        <button
                          type="button"
                          data-testid="council-3d-hud-batch-undo"
                          disabled={!hudBatchUndoSnapshot}
                          onClick={handleUndoLastHudBatchAction}
                          title={
                            hudBatchUndoSnapshot
                              ? `Undo last batch action: ${hudBatchUndoSnapshot.operationLabel} (${hudBatchUndoSnapshot.affectedPersonaIds.length} personas)`
                              : 'No previous batch action to undo'
                          }
                          className={`px-2 py-0.5 rounded border font-semibold text-[10px] leading-tight whitespace-nowrap transition-colors inline-flex items-center gap-1 ${
                            hudBatchUndoSnapshot
                              ? 'bg-[#10B981]/20 border-[#10B981] text-[#10B981] hover:bg-[#10B981]/30 cursor-pointer'
                              : 'bg-[#120926]/50 border-[#8B5CF6]/20 text-[#A78BFA]/40 cursor-not-allowed'
                          }`}
                        >
                          <span>Undo Last Batch Action</span>
                        </button>
                        <button
                          type="button"
                          data-testid="council-3d-hud-batch-export-selected-latency-json"
                          data-exported-filename={
                            exportedSelectedLatencyJsonMeta?.filename || ''
                          }
                          data-exported-personas={
                            exportedSelectedLatencyJsonMeta?.personaCount || 0
                          }
                          data-exported-samples={
                            exportedSelectedLatencyJsonMeta?.totalSampleCount || 0
                          }
                          disabled={selectionSummary.selectedCount === 0}
                          onClick={() => {
                            if (selectionSummary.selectedCount === 0) return;
                            const res =
                              triggerCouncilSelectedPersonasLatencyJsonDownload({
                                config,
                                selectedIds: selectedHudPersonas,
                                visiblePersonas: filteredHud.visiblePersonas,
                                allowVisibleFallback: false,
                                tickStep: hudTick,
                                simulateDegradedSpikes: hudSimulateDegradedSpikes,
                                personaSpikeBoostsMs: hudPersonaSpikeBoosts,
                                includeExportSettings: includeHudExportSettings,
                              });
                            setExportedSelectedLatencyJsonMeta({
                              filename: res.filename,
                              personaCount: res.personaCount,
                              totalSampleCount: res.totalSampleCount,
                              exportedPersonaIds: res.exportedPersonaIds,
                              selectionScope: res.selectionScope,
                            });
                            setLastHudBatchFeedback(res.feedbackMessage);
                          }}
                          title="Bulk export selected persona 1h latency logs, percentiles, anomaly Z-scores, and raw session snapshots to a downloadable JSON file for offline debugging"
                          className={`px-2 py-0.5 rounded border font-semibold text-[10px] leading-tight whitespace-nowrap transition-colors inline-flex items-center gap-1 ${
                            selectionSummary.selectedCount > 0
                              ? 'bg-[#00F59B]/20 border-[#00F59B] text-[#00F59B] hover:bg-[#00F59B]/30 cursor-pointer'
                              : 'bg-[#120926]/50 border-[#8B5CF6]/20 text-[#A78BFA]/40 cursor-not-allowed'
                          }`}
                        >
                          <span>
                            ⬇ Export Selected JSON
                            {selectionSummary.selectedCount > 0
                              ? ` (${selectionSummary.selectedCount}p)`
                              : ''}
                          </span>
                        </button>
                        <button
                          type="button"
                          data-testid="council-3d-hud-compare-selected-btn"
                          onClick={() => {
                            const resolved = resolveCompareModePersonaPair(
                              selectedHudPersonas,
                              comparePairHud
                            );
                            setComparePairHud(resolved);
                            setCompareFleetHud(true);
                            setLastHudBatchFeedback(
                              `Compare Mode active: ${resolved[0]} (Left Y) vs ${resolved[1]} (Right Y)`
                            );
                          }}
                          title="Open Dual-Axis D3 Latency Compare Mode for the selected pair of Council personas"
                          className={`px-2 py-0.5 rounded border font-semibold text-[10px] leading-tight whitespace-nowrap transition-colors inline-flex items-center gap-1 cursor-pointer ${
                            compareFleetHud
                              ? 'bg-[#00F59B]/25 border-[#00F59B] text-[#00F59B]'
                              : 'bg-[#A855F7]/20 border-[#A855F7] text-[#E9D5FF] hover:bg-[#A855F7]/30'
                          }`}
                        >
                          <span>
                            ⇄ Compare ({activeComparePair[0]} vs {activeComparePair[1]})
                          </span>
                        </button>
                        {selectionSummary.selectedCount > 0 && (
                          <button
                            type="button"
                            data-testid="council-3d-hud-batch-clear"
                            onClick={() => {
                              setSelectedHudPersonas([]);
                              setLastHudShortcutKey('Esc');
                              setLastHudBatchFeedback('Cleared persona selection [Esc]');
                            }}
                            title="Clear current persona selection (Keyboard Shortcut: Esc)"
                            className="px-1.5 py-0.5 rounded border border-[#A855F7]/50 bg-[#120926] text-[#E9D5FF] hover:border-[#A855F7] cursor-pointer font-semibold text-[10px] leading-tight whitespace-nowrap inline-flex items-center gap-1"
                          >
                            <span>Clear</span>
                            <kbd className="px-1 py-0.1 rounded bg-[#080512]/80 border border-current text-[10px] leading-tight font-bold">
                              Esc
                            </kbd>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Model Group Cost per 1k Tokens & Financial Efficiency Row */}
                    <div
                      data-testid="council-3d-hud-model-cost-row"
                      data-fleet-avg-cost-per-1k={groupedHud.fleetAvgCostPer1kUsd}
                      data-fleet-total-cost-per-1k-cycle={groupedHud.fleetTotalCostPer1kCycleUsd}
                      className="w-full flex flex-wrap items-center justify-between gap-1.5 px-2.5 py-1 rounded bg-[#080512]/90 border border-[#8B5CF6]/30 text-[10px] leading-tight tabular-nums"
                    >
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span
                          data-testid="council-3d-hud-cost-row-label"
                          className="text-[#C084FC] font-bold uppercase tracking-wide text-[10px] leading-tight whitespace-nowrap"
                        >
                          Cost per 1k tokens (Model Groups):
                        </span>
                        <span
                          data-testid="council-3d-hud-fleet-cost-summary"
                          className="px-1.5 py-0.2 rounded bg-[#00F59B]/12 border border-[#00F59B]/35 text-[#00F59B] font-bold text-[10px] leading-tight whitespace-nowrap"
                          title={`Blended 70% input / 30% output token pricing across ${groupedHud.totalPersonas} active Council personas`}
                        >
                          Cycle {groupedHud.formattedFleetTotalCostPer1kCycle} · Avg {groupedHud.formattedFleetAvgCostPer1k}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1 min-w-0">
                        {groupedHud.groups.map((group) => (
                          <div
                            key={`cost-chip-${group.modelId}`}
                            data-testid={`council-3d-hud-cost-group-item-${group.modelId}`}
                            data-model-id={group.modelId}
                            data-cost-per-1k-usd={group.costPer1kTokensUsd}
                            data-group-total-cost-per-1k-usd={group.groupTotalCostPer1kUsd}
                            data-avg-latency-ms={group.avgLatencyMs}
                            data-efficiency-score={group.efficiencyScore}
                            title={`${group.modelBadge} (${group.providerFamily}) — Cost per 1k tokens: ${group.formattedCostPer1k} (Input $${group.inputCostPer1kUsd}/1k · Output $${group.outputCostPer1kUsd}/1k) · Group Cycle (${group.personaCount}p): ${group.formattedGroupTotalCostPer1k} · Avg Latency: ${group.avgLatencyMs}ms · Financial Efficiency: ${group.efficiencyScore}/100`}
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#120926]/95 border border-[#8B5CF6]/35 whitespace-nowrap"
                          >
                            <span
                              style={{ color: group.accentColor }}
                              className="font-bold text-[10px] leading-tight"
                            >
                              {group.modelBadge} ({group.personaCount}p)
                            </span>
                            <span
                              data-testid={`council-3d-hud-group-cost-per-1k-${group.modelId}`}
                              className="text-white font-bold text-[10px] leading-tight"
                            >
                              {group.formattedCompactCostPer1k}
                            </span>
                            <span className="text-[#A78BFA] text-[10px] leading-tight">
                              {group.avgLatencyMs}ms
                            </span>
                            <span
                              style={{ color: group.efficiencyBadgeColor }}
                              className="text-[10px] leading-tight font-bold"
                            >
                              Eff {group.efficiencyScore}%
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div
                      data-testid="council-3d-hud-persona-grid"
                      data-view-layout={hudViewLayout}
                      data-density-mode={hudCompactModel.densityMode}
                      data-compact-mode={String(hudCompactModel.isCompactMode)}
                      data-model-group-count={groupedHud.groupCount}
                      data-sort-mode={hudSortMode}
                      data-visible-count={filteredHud.visibleCount}
                      data-hidden-count={filteredHud.hiddenCount}
                      data-selected-count={selectionSummary.selectedCount}
                      data-name-filter-query={filteredHud.nameQuery}
                      data-model-filter={filteredHud.modelFilter}
                      data-pill-animate-presence="popLayout"
                      className="grid grid-cols-7 gap-1 w-full pt-3.5 overflow-visible"
                    >
                      <LayoutGroup id="council-3d-hud-persona-layout-group">
                        {hudViewLayout === 'flat' ? (
                          filteredHud.visiblePersonas.length > 0 ? (
                            <motion.div
                              key={`hud-flat-${hudFlatGridTransitionKey}`}
                              data-testid="council-3d-hud-flat-stagger-grid"
                              data-flat-grid-stagger="active"
                              data-stagger-signature={hudFlatGridTransitionKey}
                              variants={hudFlatGridContainerVariants}
                              initial="hidden"
                              animate="visible"
                              className="col-span-7 grid grid-cols-7 gap-1 w-full overflow-visible"
                            >
                              {filteredHud.visiblePersonas.map((sortedItem, pIdx) =>
                                renderHudPersonaCard(sortedItem, pIdx, true)
                              )}
                            </motion.div>
                          ) : null
                        ) : (
                          <AnimatePresence mode="popLayout" initial={false}>
                            {groupedHud.groups.map((group, gIdx) => {
                                const spanClass =
                                  group.personaCount >= 4
                                    ? 'col-span-4'
                                    : group.personaCount === 3
                                      ? 'col-span-3'
                                      : group.personaCount === 2
                                        ? 'col-span-2'
                                        : 'col-span-1';
                                const subGridCols =
                                  group.personaCount >= 4
                                    ? 'grid-cols-4'
                                    : group.personaCount === 3
                                      ? 'grid-cols-3'
                                      : group.personaCount === 2
                                        ? 'grid-cols-2'
                                        : 'grid-cols-1';
                                const allGroupSelected =
                                  group.personaIds.length > 0 &&
                                  group.personaIds.every((id) =>
                                    selectedHudPersonas.includes(id)
                                  );
                                return (
                                  <motion.div
                                    key={group.modelId}
                                    layout
                                    initial={{ opacity: 0, y: 8, scale: 0.96 }}
                                    animate={{ opacity: 1, y: 0, scale: 1 }}
                                    exit={{ opacity: 0, y: -6, scale: 0.94 }}
                                    transition={{
                                      duration: 0.22,
                                      ease: [0.22, 1, 0.36, 1],
                                      layout: {
                                        type: 'spring',
                                        stiffness: 440,
                                        damping: 34,
                                        mass: 0.72,
                                      },
                                    }}
                                    data-testid={`council-3d-hud-model-group-${group.modelId}`}
                                    data-model-id={group.modelId}
                                    data-model-badge={group.modelBadge}
                                    data-provider-family={group.providerFamily}
                                    data-persona-count={group.personaCount}
                                    data-avg-latency-ms={group.avgLatencyMs}
                                    data-cost-per-1k-usd={group.costPer1kTokensUsd}
                                    data-group-total-cost-per-1k-usd={group.groupTotalCostPer1kUsd}
                                    data-efficiency-score={group.efficiencyScore}
                                    style={{
                                      borderColor: group.borderColor,
                                    }}
                                    className={`${spanClass} rounded-lg bg-[#080512]/90 border p-1 flex flex-col gap-1 min-w-0`}
                                  >
                                  <div
                                    data-testid={`council-3d-hud-model-group-header-${group.modelId}`}
                                    style={{ backgroundColor: group.badgeBg }}
                                    className="flex flex-col gap-0.5 px-1.5 py-0.5 rounded border border-[#8B5CF6]/25 min-w-0"
                                  >
                                    <div className="flex items-center justify-between gap-1 min-w-0">
                                      <div className="flex flex-col min-w-0 leading-tight">
                                        <span
                                          data-testid={`council-3d-hud-model-group-title-${group.modelId}`}
                                          style={{ color: group.accentColor }}
                                          className="font-bold text-[10px] leading-tight truncate"
                                        >
                                          {group.modelBadge}
                                        </span>
                                        <span
                                          data-testid={`council-3d-hud-model-group-provider-${group.modelId}`}
                                          className="text-[10px] leading-tight text-[#C4B5FD] truncate"
                                        >
                                          {group.providerFamily} · {group.personaCount}p · {group.avgLatencyMs}ms avg
                                        </span>
                                      </div>
                                      <button
                                        type="button"
                                        data-testid={`council-3d-hud-select-model-group-${group.modelId}`}
                                        aria-pressed={allGroupSelected}
                                        onClick={() =>
                                          handleSelectAllHudPersonas(group.personaIds)
                                        }
                                        title={`Select or deselect all ${group.personaCount} persona(s) routed to ${group.modelBadge}`}
                                        className={`px-1 py-0.5 rounded border text-[10px] leading-tight font-bold shrink-0 cursor-pointer transition-colors ${
                                          allGroupSelected
                                            ? 'bg-[#00F59B] border-[#00F59B] text-[#070410]'
                                            : 'bg-[#120926] border-[#A855F7]/50 text-[#E9D5FF] hover:border-[#00F59B]'
                                        }`}
                                      >
                                        {allGroupSelected ? '✓ Grp' : '+Grp'}
                                      </button>
                                    </div>
                                    <div
                                      data-testid={`council-3d-hud-model-group-cost-row-${group.modelId}`}
                                      aria-label={`${group.modelBadge} Cost per 1k tokens ${group.formattedCompactCostPer1k}`}
                                      title={`Cost per 1k tokens: ${group.formattedCostPer1k} (Group total: ${group.formattedGroupTotalCostPer1k})`}
                                      className="flex items-center justify-between gap-1 pt-0.5 border-t border-[#8B5CF6]/20 text-[10px] leading-tight tabular-nums"
                                    >
                                      <span className="text-[#E2E8F0] whitespace-nowrap truncate">
                                        {group.personaCount > 1 ? 'Cost per 1k:' : 'Cost/1k:'}{' '}
                                        <strong className="text-[#00F59B] font-bold">
                                          {group.formattedCompactCostPer1k}
                                        </strong>
                                        {group.personaCount > 1
                                          ? ` (${group.formattedGroupTotalCostPer1k} grp)`
                                          : ''}
                                      </span>
                                      <span
                                        style={{ color: group.efficiencyBadgeColor }}
                                        className="font-bold shrink-0"
                                        title={`Financial & Latency Efficiency Score: ${group.efficiencyScore}/100 (${group.costTier})`}
                                      >
                                        Eff {group.efficiencyScore}%
                                      </span>
                                    </div>
                                  </div>
                                    <div className={`grid ${subGridCols} gap-1 w-full pt-3.5 overflow-visible`}>
                                      <AnimatePresence mode="popLayout" initial={false}>
                                        {group.personas.map((item, idx) =>
                                          renderHudPersonaCard(item, gIdx * 2 + idx)
                                        )}
                                      </AnimatePresence>
                                    </div>
                                  </motion.div>
                                );
                              })}
                          </AnimatePresence>
                        )}
                        {filteredHud.visiblePersonas.length === 0 && (
                          <motion.div
                            key="council-3d-hud-empty-filter-state"
                            initial={{ opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -6 }}
                            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                            data-testid="council-3d-hud-empty-filter-state"
                            className="col-span-7 py-2.5 px-3 rounded bg-[#120926]/90 border border-[#A855F7]/30 flex items-center justify-between text-[10px] leading-tight text-[#A78BFA]"
                          >
                            <span>
                              All {filteredHud.totalCount} Council personas are hidden by current filters
                              {filteredHud.isModelFilterActive
                                ? ` (${filteredHud.modelFilterLabel})`
                                : ''}
                              {filteredHud.isNameFilterActive
                                ? ` ("${filteredHud.nameQuery}")`
                                : ''}
                              .
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setHudStatusFilter((prev) =>
                                  toggleCouncilHudFilterStatus(prev, 'Reset')
                                );
                                setHudNameFilterQuery('');
                                setHudModelFilter(DEFAULT_COUNCIL_HUD_MODEL_FILTER);
                              }}
                              className="px-2 py-0.5 rounded bg-[#00F59B]/20 border border-[#00F59B] text-[#00F59B] font-bold cursor-pointer"
                            >
                              Reset Filters
                            </button>
                          </motion.div>
                        )}
                      </LayoutGroup>
                    </div>

                    {/* Inline Live Pinned Persona Pair Jitter & Volatility Shift Comparison Strip (Without Full Compare View) */}
                    {pinnedCompareModel.pinnedCount > 0 && (
                      <div
                        ref={pinnedCompareHudContainerRef}
                        data-testid="council-3d-hud-pinned-live-compare-strip"
                        data-pinned-count={pinnedCompareModel.pinnedCount}
                        data-is-pair-pinned={String(
                          pinnedCompareModel.isPairPinned
                        )}
                        data-pinned-personas={pinnedCompareModel.pinnedIds.join(
                          ','
                        )}
                        data-pin-a={
                          pinnedCompareModel.personaA?.personaId || ''
                        }
                        data-pin-b={
                          pinnedCompareModel.personaB?.personaId || ''
                        }
                        data-latency-delta-ms={
                          pinnedCompareModel.latencyDeltaMs
                        }
                        data-jitter-delta-ms={
                          pinnedCompareModel.signedJitterDeltaMs
                        }
                        data-sigma-delta-ms={pinnedCompareModel.sigmaDeltaMs}
                        data-volatility-divergence-state={
                          pinnedCompareModel.volatilityDivergenceState
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg border border-[#22D3EE]/55 bg-[#080512]/95 shadow-[0_0_14px_rgba(34,211,238,0.16)] flex flex-wrap items-center justify-between gap-2 text-[10px] leading-tight font-mono tabular-nums"
                      >
                        <div className="flex flex-wrap items-center gap-2 min-w-0">
                          <span className="px-1.5 py-0.5 rounded bg-[#22D3EE]/20 border border-[#22D3EE]/60 text-[#22D3EE] font-bold uppercase tracking-wide text-[10px] leading-tight shrink-0">
                            📌 Quick-Pin Live Jitter & σ Shift
                          </span>
                          {pinnedCompareModel.personaA && (
                            <span
                              data-testid="council-3d-hud-pinned-slot-a"
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#120926] border border-[#22D3EE]/50 text-[#ECFEFF] font-bold"
                            >
                              <span className="text-[#22D3EE]">PIN A:</span>
                              <span>{pinnedCompareModel.personaA.personaId}</span>
                              <span className="text-[#A78BFA] font-normal">
                                ({pinnedCompareModel.personaA.currentLatencyMs}ms · Jitter{' '}
                                {
                                  pinnedCompareModel.personaA
                                    .jitterP99MinusP50Ms
                                }
                                ms · σ ±
                                {pinnedCompareModel.personaA.rollingStdDevMs}ms)
                              </span>
                            </span>
                          )}
                          {pinnedCompareModel.personaB ? (
                            <>
                              <span className="text-[#A78BFA] font-bold">
                                vs
                              </span>
                              <span
                                data-testid="council-3d-hud-pinned-slot-b"
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#120926] border border-[#F59E0B]/50 text-[#FEF3C7] font-bold"
                              >
                                <span className="text-[#F59E0B]">PIN B:</span>
                                <span>
                                  {pinnedCompareModel.personaB.personaId}
                                </span>
                                <span className="text-[#FDE68A]/85 font-normal">
                                  ({pinnedCompareModel.personaB.currentLatencyMs}
                                  ms · Jitter{' '}
                                  {
                                    pinnedCompareModel.personaB
                                      .jitterP99MinusP50Ms
                                  }
                                  ms · σ ±
                                  {pinnedCompareModel.personaB.rollingStdDevMs}
                                  ms)
                                </span>
                              </span>
                              <span
                                data-testid="council-3d-hud-pinned-jitter-comparison"
                                data-jitter-delta-ms={
                                  pinnedCompareModel.signedJitterDeltaMs
                                }
                                data-steadier-persona={
                                  pinnedCompareModel.steadierJitterPersonaId ||
                                  ''
                                }
                                className="px-1.5 py-0.5 rounded bg-[#120926]/90 border border-[#8B5CF6]/40 text-[#E9D5FF] font-semibold"
                              >
                                {pinnedCompareModel.formattedJitterComparison}
                              </span>
                              <span
                                data-testid="council-3d-hud-pinned-volatility-shift"
                                data-sigma-delta-ms={
                                  pinnedCompareModel.sigmaDeltaMs
                                }
                                className="px-1.5 py-0.5 rounded bg-[#120926]/90 border border-[#8B5CF6]/40 text-[#C4B5FD] font-semibold"
                              >
                                {
                                  pinnedCompareModel.formattedVolatilityComparison
                                }
                              </span>
                              <span
                                data-testid="council-3d-hud-pinned-divergence-badge"
                                data-divergence-state={
                                  pinnedCompareModel.volatilityDivergenceState
                                }
                                style={{
                                  color:
                                    pinnedCompareModel.volatilityDivergenceColorHex,
                                  borderColor: `${pinnedCompareModel.volatilityDivergenceColorHex}80`,
                                  backgroundColor: `${pinnedCompareModel.volatilityDivergenceColorHex}1F`,
                                }}
                                className="px-1.5 py-0.5 rounded border font-bold text-[10px] leading-tight"
                              >
                                {pinnedCompareModel.volatilityDivergenceLabel}
                              </span>
                            </>
                          ) : (
                            <span
                              data-testid="council-3d-hud-pinned-awaiting-second"
                              className="text-[#C4B5FD] italic"
                            >
                              Click 📌Pin on any second persona card to compare live latency jitter & volatility shifts
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {pinnedCompareModel.isPairPinned && (
                            <svg
                              data-testid="council-3d-hud-pinned-mini-sparkline"
                              viewBox={`0 0 ${pinnedCompareModel.miniSparklineWidth} ${pinnedCompareModel.miniSparklineHeight}`}
                              className="w-20 h-4 rounded bg-[#120926] border border-[#8B5CF6]/35 px-0.5 overflow-visible"
                              aria-label="Pinned persona pair live latency jitter micro-sparkline"
                            >
                              <path
                                d={pinnedCompareModel.miniSparklinePathA}
                                fill="none"
                                stroke="#22D3EE"
                                strokeWidth="1.5"
                                strokeLinecap="round"
                              />
                              <path
                                d={pinnedCompareModel.miniSparklinePathB}
                                fill="none"
                                stroke="#F59E0B"
                                strokeWidth="1.5"
                                strokeDasharray="2 1"
                                strokeLinecap="round"
                              />
                            </svg>
                          )}
                          {pinnedCompareModel.isPairPinned && (
                            <button
                              type="button"
                              data-testid="council-3d-hud-pinned-jitter-heatmap-btn"
                              data-heatmap-open={String(
                                showHudPinnedJitterHeatmap
                              )}
                              aria-pressed={showHudPinnedJitterHeatmap}
                              onClick={() =>
                                setShowHudPinnedJitterHeatmap((prev) => !prev)
                              }
                              title="Toggle 15-minute D3 intensity heatmap of latency jitter differentials between PIN A and PIN B"
                              className={`px-1.5 py-0.5 rounded border font-bold text-[10px] leading-tight cursor-pointer transition-colors ${
                                showHudPinnedJitterHeatmap
                                  ? 'border-[#00F59B] bg-[#00F59B]/20 text-[#00F59B] shadow-[0_0_8px_rgba(0,245,155,0.3)]'
                                  : 'border-[#A855F7]/60 bg-[#120926] text-[#E9D5FF] hover:border-[#00F59B]'
                              }`}
                            >
                              🔥 Jitter Heatmap
                            </button>
                          )}
                          {pinnedCompareModel.isPairPinned && (
                            <button
                              type="button"
                              data-testid="council-3d-hud-pinned-swap-btn"
                              onClick={() =>
                                setHudPinnedComparePersonas((prev) =>
                                  swapCouncilPinnedComparePersonas(prev)
                                )
                              }
                              title="Swap PIN A and PIN B personas"
                              className="px-1.5 py-0.5 rounded border border-[#22D3EE]/50 bg-[#120926] text-[#22D3EE] hover:bg-[#22D3EE]/20 font-bold text-[10px] leading-tight cursor-pointer"
                            >
                              ⇄ Swap
                            </button>
                          )}
                          <button
                            type="button"
                            data-testid="council-3d-hud-pinned-clear-btn"
                            onClick={() => {
                              setHudPinnedComparePersonas(
                                clearCouncilPinnedComparePersonas()
                              );
                              setShowHudPinnedJitterHeatmap(false);
                              setHoveredPinnedJitterHeatmapBucket(null);
                            }}
                            title="Clear pinned personas"
                            className="px-1.5 py-0.5 rounded border border-[#FF3B5C]/50 bg-[#120926] text-[#FF3B5C] hover:bg-[#FF3B5C]/20 font-bold text-[10px] leading-tight cursor-pointer"
                          >
                            × Clear Pins
                          </button>
                        </div>

                        {/* D3 15-Minute Latency Jitter Differential Intensity Heatmap Overlay */}
                        {pinnedCompareModel.isPairPinned &&
                          showHudPinnedJitterHeatmap &&
                          pinnedCompareModel.jitterHeatmap15m.isPairReady && (() => {
                            const hm = pinnedCompareModel.jitterHeatmap15m;
                            const activeBucket =
                              (hoveredPinnedJitterHeatmapBucket !== null
                                ? hm.buckets[hoveredPinnedJitterHeatmapBucket]
                                : null) || hm.buckets[hm.buckets.length - 1];
                            const summaryAlertPulse =
                              resolveJitterAlertIndicatorPulseMotionProps({
                                isAlertTriggered: hm.isAlertTriggered,
                                severity: hm.alertStatusSeverity,
                                breachBucketCount: hm.anyAboveThresholdBucketCount,
                                thresholdMs: hm.jitterAlertThresholdMs,
                                indicatorId: 'summary',
                              });
                            const personaAAlertPulse =
                              resolveJitterAlertIndicatorPulseMotionProps({
                                isAlertTriggered:
                                  hm.personaACurrentExceedsThreshold ||
                                  hm.personaAAboveThresholdCount > 0,
                                severity: hm.personaACurrentExceedsThreshold
                                  ? 'critical'
                                  : hm.personaAAboveThresholdCount > 0
                                    ? 'warning'
                                    : 'nominal',
                                breachBucketCount: hm.personaAAboveThresholdCount,
                                thresholdMs: hm.jitterAlertThresholdMs,
                                indicatorId: 'pin-a',
                              });
                            const personaBAlertPulse =
                              resolveJitterAlertIndicatorPulseMotionProps({
                                isAlertTriggered:
                                  hm.personaBCurrentExceedsThreshold ||
                                  hm.personaBAboveThresholdCount > 0,
                                severity: hm.personaBCurrentExceedsThreshold
                                  ? 'critical'
                                  : hm.personaBAboveThresholdCount > 0
                                    ? 'warning'
                                    : 'nominal',
                                breachBucketCount: hm.personaBAboveThresholdCount,
                                thresholdMs: hm.jitterAlertThresholdMs,
                                indicatorId: 'pin-b',
                              });
                            return (
                              <div
                                ref={pinnedJitterHeatmapOverlayRef}
                                data-testid="council-3d-hud-pinned-jitter-heatmap-overlay"
                                data-window-minutes={hm.windowMinutes}
                                data-bucket-count={hm.bucketCount}
                                data-mean-diff-ms={hm.meanAbsDifferentialMs}
                                data-max-diff-ms={hm.maxAbsDifferentialMs}
                                data-peak-minute={hm.peakMinuteLabel}
                                data-spike-minutes={hm.spikeMinutesCount}
                                data-jitter-alert-threshold-ms={
                                  hm.jitterAlertThresholdMs
                                }
                                data-jitter-alert-triggered={String(
                                  hm.isAlertTriggered
                                )}
                                data-jitter-alert-severity={
                                  hm.alertStatusSeverity
                                }
                                data-jitter-alert-breach-buckets={
                                  hm.anyAboveThresholdBucketCount
                                }
                                data-viewbox={hm.viewBox}
                                data-svg-width={hm.svgWidth}
                                data-svg-height={hm.svgHeight}
                                data-responsive-breakpoint={
                                  hm.responsiveBreakpoint
                                }
                                data-resize-sequence={hm.resizeSequence}
                                data-resize-trigger={hm.resizeTriggerReason}
                                className="w-full mt-1 pt-1.5 border-t border-[#22D3EE]/30 flex flex-col gap-1"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] leading-tight">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="px-1.5 py-0.5 rounded bg-[#A855F7]/20 border border-[#A855F7]/50 text-[#E9D5FF] font-bold uppercase">
                                      D3 Jitter Differential Heatmap (Last 15m · -14m → Now)
                                    </span>
                                    <span
                                      data-testid="council-3d-hud-pinned-jitter-heatmap-summary"
                                      className="text-[#C4B5FD] font-semibold"
                                    >
                                      {hm.summaryLabel}
                                    </span>
                                  </div>
                                  <div className="flex flex-wrap items-center gap-2">
                                    {activeBucket && (
                                      <span
                                        data-testid="council-3d-hud-pinned-jitter-heatmap-hover-readout"
                                        data-bucket-index={activeBucket.bucketIndex}
                                        data-minute-label={activeBucket.minuteOffsetLabel}
                                        data-abs-diff-ms={activeBucket.absJitterDifferentialMs}
                                        data-intensity-zone={activeBucket.intensityZone}
                                        data-exceeds-threshold={String(
                                          activeBucket.anyExceedsAlertThreshold
                                        )}
                                        className="px-1.5 py-0.5 rounded bg-[#120926] border border-[#22D3EE]/45 text-[#ECFEFF] font-semibold"
                                      >
                                        {activeBucket.tooltipSummary}
                                      </span>
                                    )}
                                    <div
                                      data-testid="council-3d-hud-pinned-jitter-heatmap-legend"
                                      className="inline-flex items-center gap-1 text-[10px] leading-tight text-[#A78BFA]"
                                    >
                                      <span className="inline-flex items-center gap-0.5">
                                        <span className="w-2 h-2 rounded-xs bg-[#00F59B] inline-block" />
                                        Parity
                                      </span>
                                      <span className="inline-flex items-center gap-0.5">
                                        <span className="w-2 h-2 rounded-xs bg-[#22D3EE] inline-block" />
                                        Mod
                                      </span>
                                      <span className="inline-flex items-center gap-0.5">
                                        <span className="w-2 h-2 rounded-xs bg-[#F59E0B] inline-block" />
                                        Shift
                                      </span>
                                      <span className="inline-flex items-center gap-0.5">
                                        <span className="w-2 h-2 rounded-xs bg-[#FF3B5C] inline-block" />
                                        Spike
                                      </span>
                                    </div>
                                    <button
                                      type="button"
                                      data-testid="council-3d-hud-pinned-jitter-heatmap-download-csv-btn"
                                      data-exported-filename={
                                        exportedPinnedJitterHeatmapCsvMeta?.filename ||
                                        ''
                                      }
                                      data-exported-rows={
                                        exportedPinnedJitterHeatmapCsvMeta?.rowCount ||
                                        0
                                      }
                                      data-pin-a={hm.personaAId || ''}
                                      data-pin-b={hm.personaBId || ''}
                                      onClick={() => {
                                        const res =
                                          triggerCouncilPinnedJitterHeatmapCsvDownload(
                                            {
                                              comparisonModel:
                                                pinnedCompareModel,
                                            }
                                          );
                                        setExportedPinnedJitterHeatmapCsvMeta({
                                          filename: res.filename,
                                          rowCount: res.rowCount,
                                          personaAId: res.personaAId,
                                          personaBId: res.personaBId,
                                        });
                                        setLastHudBatchFeedback(
                                          res.feedbackMessage
                                        );
                                      }}
                                      title={`Export 15-minute jitter intensity raw data (${hm.personaAShortLabel} vs ${hm.personaBShortLabel}) as CSV`}
                                      className="px-1.5 py-0.5 rounded border border-[#00F59B]/60 bg-[#00F59B]/15 hover:bg-[#00F59B]/30 text-[#00F59B] font-bold text-[10px] leading-tight cursor-pointer transition-colors"
                                    >
                                      ⬇ Download Heatmap CSV
                                    </button>
                                    <button
                                      type="button"
                                      data-testid="council-3d-hud-pinned-jitter-heatmap-save-image-btn"
                                      data-capture-library="html2canvas"
                                      data-exported-image-filename={
                                        exportedPinnedJitterHeatmapImageMeta?.filename ||
                                        ''
                                      }
                                      data-exported-image-format="png"
                                      data-exported-image-dimensions={
                                        exportedPinnedJitterHeatmapImageMeta
                                          ? `${exportedPinnedJitterHeatmapImageMeta.widthPx}x${exportedPinnedJitterHeatmapImageMeta.heightPx}`
                                          : ''
                                      }
                                      data-exported-image-buckets={
                                        exportedPinnedJitterHeatmapImageMeta?.bucketCount ||
                                        0
                                      }
                                      data-pin-a={hm.personaAId || ''}
                                      data-pin-b={hm.personaBId || ''}
                                      onClick={() => {
                                        const clickDate = new Date();
                                        const filenameMeta =
                                          buildCouncilPinnedJitterHeatmapCaptureFilename(
                                            {
                                              personaAId: hm.personaAId,
                                              personaBId: hm.personaBId,
                                              nowDate: clickDate,
                                            }
                                          );
                                        setExportedPinnedJitterHeatmapImageMeta({
                                          filename: filenameMeta.filename,
                                          widthPx: (hm.svgWidth || 560) * 2,
                                          heightPx: ((hm.svgHeight || 88) + 48) * 2,
                                          bucketCount: hm.buckets.length,
                                          personaAId: hm.personaAId || '',
                                          personaBId: hm.personaBId || '',
                                        });
                                        setLastHudBatchFeedback(
                                          `Capturing high-res Jitter Heatmap PNG via html2canvas (${hm.personaAId} vs ${hm.personaBId}) -> ${filenameMeta.filename}`
                                        );
                                        void captureCouncilPinnedJitterHeatmapDomAsPng(
                                          {
                                            targetElement:
                                              pinnedJitterHeatmapOverlayRef.current,
                                            comparisonModel: pinnedCompareModel,
                                            nowDate: clickDate,
                                            scaleFactor: 2,
                                            triggerDownload: true,
                                          }
                                        ).then((res) => {
                                          setExportedPinnedJitterHeatmapImageMeta({
                                            filename: res.captureFilename,
                                            widthPx: res.widthPx,
                                            heightPx: res.heightPx,
                                            bucketCount: res.bucketCount,
                                            personaAId: res.personaAId,
                                            personaBId: res.personaBId,
                                          });
                                          setLastHudBatchFeedback(
                                            res.feedbackMessage
                                          );
                                        });
                                      }}
                                      title={`Capture 15-minute jitter differential heatmap (${hm.personaAId} vs ${hm.personaBId}) via html2canvas as a high-resolution PNG image`}
                                      className="px-1.5 py-0.5 rounded border border-[#22D3EE]/60 bg-[#22D3EE]/15 hover:bg-[#22D3EE]/30 text-[#22D3EE] font-bold text-[10px] leading-tight cursor-pointer transition-colors"
                                    >
                                      🖼 Save Heatmap PNG
                                    </button>
                                  </div>
                                </div>

                                {/* Jitter Alert Threshold (ms) Configuration Bar & Live Breach Visual Indicators */}
                                <div
                                  data-testid="council-3d-hud-pinned-jitter-threshold-panel"
                                  data-threshold-ms={hm.jitterAlertThresholdMs}
                                  data-alert-triggered={String(hm.isAlertTriggered)}
                                  data-alert-severity={hm.alertStatusSeverity}
                                  className="flex flex-wrap items-center justify-between gap-2 px-2 py-1 rounded bg-[#120926]/90 border border-[#8B5CF6]/35 text-[10px] leading-tight"
                                >
                                  <div className="flex flex-wrap items-center gap-2">
                                    <label
                                      htmlFor="council-3d-hud-pinned-jitter-threshold-slider"
                                      className="font-bold text-[#E9D5FF] uppercase tracking-wide"
                                    >
                                      Jitter Alert Threshold:
                                    </label>
                                    <span
                                      data-testid="council-3d-hud-pinned-jitter-threshold-value"
                                      className="px-1.5 py-0.5 rounded bg-[#080512] border border-[#A855F7]/60 text-[#22D3EE] font-bold font-mono-num"
                                    >
                                      {hm.jitterAlertThresholdMs}ms
                                    </span>
                                    <input
                                      id="council-3d-hud-pinned-jitter-threshold-slider"
                                      type="range"
                                      data-testid="council-3d-hud-pinned-jitter-threshold-slider"
                                      min={MIN_JITTER_ALERT_THRESHOLD_MS}
                                      max={MAX_JITTER_ALERT_THRESHOLD_MS}
                                      step={1}
                                      value={hm.jitterAlertThresholdMs}
                                      aria-label="Jitter Alert Threshold (ms)"
                                      onChange={(e) => {
                                        const nextVal = clampJitterAlertThresholdMs(
                                          Number(e.target.value)
                                        );
                                        setHudJitterAlertThresholdMs(nextVal);
                                        setLastHudBatchFeedback(
                                          `Updated Jitter Alert Threshold to ${nextVal}ms`
                                        );
                                      }}
                                      className="w-28 h-1.5 accent-[#FF3B5C] cursor-pointer"
                                    />
                                    <div className="inline-flex items-center gap-1">
                                      {[15, 25, 40].map((presetMs) => (
                                        <button
                                          key={presetMs}
                                          type="button"
                                          data-testid={`council-3d-hud-pinned-jitter-threshold-preset-${presetMs}`}
                                          aria-pressed={
                                            hm.jitterAlertThresholdMs === presetMs
                                          }
                                          onClick={() => {
                                            setHudJitterAlertThresholdMs(presetMs);
                                            setLastHudBatchFeedback(
                                              `Set Jitter Alert Threshold preset to ${presetMs}ms`
                                            );
                                          }}
                                          className={`px-1 py-0.5 rounded border font-bold font-mono-num cursor-pointer transition-colors ${
                                            hm.jitterAlertThresholdMs === presetMs
                                              ? 'border-[#FF3B5C] bg-[#FF3B5C]/25 text-[#FFE4E6]'
                                              : 'border-[#8B5CF6]/40 bg-[#080512] text-[#C4B5FD] hover:border-[#22D3EE]'
                                          }`}
                                        >
                                          {presetMs}ms
                                        </button>
                                      ))}
                                    </div>
                                  </div>

                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <motion.span
                                      data-testid="council-3d-hud-pinned-jitter-persona-a-alert-pill"
                                      data-exceeds-threshold={String(
                                        hm.personaACurrentExceedsThreshold
                                      )}
                                      data-breach-count={
                                        hm.personaAAboveThresholdCount
                                      }
                                      data-jitter-pulse-active={String(
                                        personaAAlertPulse.pulseActive
                                      )}
                                      data-jitter-pulse-severity={
                                        personaAAlertPulse.severity
                                      }
                                      data-jitter-pulse-scale-peak={
                                        personaAAlertPulse.scalePeak
                                      }
                                      data-jitter-pulse-duration-sec={
                                        personaAAlertPulse.durationSec
                                      }
                                      animate={personaAAlertPulse.animate}
                                      transition={personaAAlertPulse.transition}
                                      className={`inline-block px-1.5 py-0.5 rounded border font-bold font-mono-num ${
                                        hm.personaACurrentExceedsThreshold
                                          ? 'border-[#FF3B5C] bg-[#FF3B5C]/25 text-[#FF3B5C] shadow-[0_0_8px_rgba(255,59,92,0.35)]'
                                          : hm.personaAAboveThresholdCount > 0
                                            ? 'border-[#F59E0B]/70 bg-[#F59E0B]/15 text-[#FDE68A]'
                                            : 'border-[#00F59B]/50 bg-[#00F59B]/10 text-[#00F59B]'
                                      }`}
                                    >
                                      {hm.personaAShortLabel}:{' '}
                                      {
                                        hm.buckets[hm.buckets.length - 1]
                                          .personaAJitterMs
                                      }
                                      ms{' '}
                                      {hm.personaACurrentExceedsThreshold
                                        ? `⚠ BREACH (${hm.personaAAboveThresholdCount}/15m)`
                                        : `(${hm.personaAAboveThresholdCount}/15m >${hm.jitterAlertThresholdMs}ms)`}
                                    </motion.span>

                                    <motion.span
                                      data-testid="council-3d-hud-pinned-jitter-persona-b-alert-pill"
                                      data-exceeds-threshold={String(
                                        hm.personaBCurrentExceedsThreshold
                                      )}
                                      data-breach-count={
                                        hm.personaBAboveThresholdCount
                                      }
                                      data-jitter-pulse-active={String(
                                        personaBAlertPulse.pulseActive
                                      )}
                                      data-jitter-pulse-severity={
                                        personaBAlertPulse.severity
                                      }
                                      data-jitter-pulse-scale-peak={
                                        personaBAlertPulse.scalePeak
                                      }
                                      data-jitter-pulse-duration-sec={
                                        personaBAlertPulse.durationSec
                                      }
                                      animate={personaBAlertPulse.animate}
                                      transition={personaBAlertPulse.transition}
                                      className={`inline-block px-1.5 py-0.5 rounded border font-bold font-mono-num ${
                                        hm.personaBCurrentExceedsThreshold
                                          ? 'border-[#FF3B5C] bg-[#FF3B5C]/25 text-[#FF3B5C] shadow-[0_0_8px_rgba(255,59,92,0.35)]'
                                          : hm.personaBAboveThresholdCount > 0
                                            ? 'border-[#F59E0B]/70 bg-[#F59E0B]/15 text-[#FDE68A]'
                                            : 'border-[#00F59B]/50 bg-[#00F59B]/10 text-[#00F59B]'
                                      }`}
                                    >
                                      {hm.personaBShortLabel}:{' '}
                                      {
                                        hm.buckets[hm.buckets.length - 1]
                                          .personaBJitterMs
                                      }
                                      ms{' '}
                                      {hm.personaBCurrentExceedsThreshold
                                        ? `⚠ BREACH (${hm.personaBAboveThresholdCount}/15m)`
                                        : `(${hm.personaBAboveThresholdCount}/15m >${hm.jitterAlertThresholdMs}ms)`}
                                    </motion.span>

                                    <motion.span
                                      data-testid="council-3d-hud-pinned-jitter-alert-indicator"
                                      data-alert-triggered={String(
                                        hm.isAlertTriggered
                                      )}
                                      data-alert-severity={hm.alertStatusSeverity}
                                      data-breach-buckets={
                                        hm.anyAboveThresholdBucketCount
                                      }
                                      data-pin-a-breaches={
                                        hm.personaAAboveThresholdCount
                                      }
                                      data-pin-b-breaches={
                                        hm.personaBAboveThresholdCount
                                      }
                                      data-jitter-pulse-active={String(
                                        summaryAlertPulse.pulseActive
                                      )}
                                      data-jitter-pulse-severity={
                                        summaryAlertPulse.severity
                                      }
                                      data-jitter-pulse-scale-peak={
                                        summaryAlertPulse.scalePeak
                                      }
                                      data-jitter-pulse-duration-sec={
                                        summaryAlertPulse.durationSec
                                      }
                                      animate={summaryAlertPulse.animate}
                                      transition={summaryAlertPulse.transition}
                                      className={`inline-block px-1.5 py-0.5 rounded border font-bold font-mono-num ${
                                        hm.alertStatusSeverity === 'critical'
                                          ? 'border-[#FF3B5C] bg-[#FF3B5C]/25 text-[#FFE4E6] shadow-[0_0_10px_rgba(255,59,92,0.4)]'
                                          : hm.alertStatusSeverity === 'warning'
                                            ? 'border-[#F59E0B] bg-[#F59E0B]/20 text-[#FDE68A]'
                                            : 'border-[#00F59B]/60 bg-[#00F59B]/15 text-[#00F59B]'
                                      }`}
                                    >
                                      {hm.alertStatusLabel}
                                    </motion.span>
                                  </div>
                                </div>

                                <svg
                                  data-testid="council-3d-hud-pinned-jitter-heatmap-svg"
                                  data-viewbox={hm.viewBox}
                                  data-svg-width={hm.svgWidth}
                                  data-svg-height={hm.svgHeight}
                                  data-responsive-breakpoint={
                                    hm.responsiveBreakpoint
                                  }
                                  data-resize-sequence={hm.resizeSequence}
                                  data-resize-trigger={hm.resizeTriggerReason}
                                  data-hover-scale-target={
                                    JITTER_HEATMAP_CELL_HOVER_MOTION_SPEC.hoverScale
                                  }
                                  data-update-interval-ms={
                                    FAST_REALTIME_UPDATE_INTERVAL_MS
                                  }
                                  viewBox={hm.viewBox}
                                  preserveAspectRatio="xMidYMid meet"
                                  className="w-full h-20 rounded bg-[#070412] border border-[#8B5CF6]/35 overflow-visible select-none"
                                  role="img"
                                  aria-label={`15-minute D3 latency jitter differential intensity heatmap between ${hm.personaAShortLabel} and ${hm.personaBShortLabel}`}
                                  onMouseLeave={() => {
                                    setHoveredPinnedJitterHeatmapBucket(null);
                                    setHoveredPinnedJitterHeatmapRow(null);
                                  }}
                                >
                                  {/* Left Row Axis Labels */}
                                  <text
                                    x="4"
                                    y={hm.buckets[0].rowAY + hm.buckets[0].rowHeight * 0.68}
                                    fill="#22D3EE"
                                    fontSize="7.5"
                                    fontWeight="700"
                                    fontFamily="JetBrains Mono, monospace"
                                  >
                                    {hm.personaAShortLabel} p99-50
                                  </text>
                                  <text
                                    x="4"
                                    y={hm.buckets[0].rowBY + hm.buckets[0].rowHeight * 0.68}
                                    fill="#F59E0B"
                                    fontSize="7.5"
                                    fontWeight="700"
                                    fontFamily="JetBrains Mono, monospace"
                                  >
                                    {hm.personaBShortLabel} p99-50
                                  </text>
                                  <text
                                    x="4"
                                    y={hm.buckets[0].diffRowY + hm.buckets[0].rowHeight * 0.68}
                                    fill="#E9D5FF"
                                    fontSize="7.5"
                                    fontWeight="700"
                                    fontFamily="JetBrains Mono, monospace"
                                  >
                                    |Δ Jitter| 15m
                                  </text>

                                  {/* 15 Minute Columns: PIN A Row, PIN B Row, and Differential Intensity Row */}
                                  {hm.buckets.map((b) => {
                                    const isHoveredCol =
                                      hoveredPinnedJitterHeatmapBucket ===
                                      b.bucketIndex;
                                    const isPeakCol =
                                      hm.peakBucketIndex === b.bucketIndex;
                                    const isRowAHovered =
                                      isHoveredCol &&
                                      (hoveredPinnedJitterHeatmapRow === null ||
                                        hoveredPinnedJitterHeatmapRow === 'a');
                                    const isRowBHovered =
                                      isHoveredCol &&
                                      (hoveredPinnedJitterHeatmapRow === null ||
                                        hoveredPinnedJitterHeatmapRow === 'b');
                                    const isRowDiffHovered =
                                      isHoveredCol &&
                                      (hoveredPinnedJitterHeatmapRow === null ||
                                        hoveredPinnedJitterHeatmapRow ===
                                          'diff');
                                    const cellAHover =
                                      resolveJitterHeatmapCellHoverProps({
                                        isHovered: isRowAHovered,
                                        cellColorHex: b.rowAColorHex,
                                        exceedsThreshold:
                                          b.personaAExceedsAlertThreshold,
                                      });
                                    const cellBHover =
                                      resolveJitterHeatmapCellHoverProps({
                                        isHovered: isRowBHovered,
                                        cellColorHex: b.rowBColorHex,
                                        exceedsThreshold:
                                          b.personaBExceedsAlertThreshold,
                                      });
                                    const cellDiffHover =
                                      resolveJitterHeatmapCellHoverProps({
                                        isHovered: isRowDiffHovered,
                                        cellColorHex: b.fillColorHex,
                                        exceedsThreshold:
                                          b.diffExceedsAlertThreshold,
                                        isPeakColumn: isPeakCol,
                                      });
                                    return (
                                      <g
                                        key={b.bucketIndex}
                                        data-testid={`council-3d-hud-pinned-jitter-heatmap-col-${b.bucketIndex}`}
                                        data-minute-label={b.minuteOffsetLabel}
                                        data-abs-diff-ms={
                                          b.absJitterDifferentialMs
                                        }
                                        data-signed-diff-ms={
                                          b.signedJitterDifferentialMs
                                        }
                                        data-intensity-pct={b.intensityPct}
                                        data-intensity-zone={b.intensityZone}
                                        data-exceeds-threshold={String(
                                          b.anyExceedsAlertThreshold
                                        )}
                                        data-hovered={String(isHoveredCol)}
                                        onMouseEnter={() => {
                                          setHoveredPinnedJitterHeatmapBucket(
                                            b.bucketIndex
                                          );
                                          setHoveredPinnedJitterHeatmapRow(
                                            null
                                          );
                                        }}
                                        className="cursor-crosshair"
                                      >
                                        <title>{b.tooltipSummary}</title>
                                        {/* Row A: PIN A Jitter Intensity Cell */}
                                        <rect
                                          data-testid={`council-3d-hud-pinned-jitter-heatmap-cell-a-${b.bucketIndex}`}
                                          data-exceeds-threshold={String(
                                            b.personaAExceedsAlertThreshold
                                          )}
                                          data-hovered={String(
                                            cellAHover.isHovered
                                          )}
                                          data-hover-scale={cellAHover.scale}
                                          data-hover-glow={cellAHover.filterCss}
                                          onMouseEnter={() => {
                                            setHoveredPinnedJitterHeatmapBucket(
                                              b.bucketIndex
                                            );
                                            setHoveredPinnedJitterHeatmapRow(
                                              'a'
                                            );
                                          }}
                                          style={{
                                            transformBox: 'fill-box',
                                            transformOrigin: 'center',
                                            transform: cellAHover.transformCss,
                                            filter: cellAHover.filterCss,
                                            transition:
                                              cellAHover.transitionCss,
                                          }}
                                          x={b.cellX}
                                          y={b.rowAY}
                                          width={b.cellWidth}
                                          height={b.rowHeight}
                                          rx="2"
                                          fill={b.rowAColorHex}
                                          fillOpacity={Math.min(
                                            1,
                                            b.rowAAlpha +
                                              cellAHover.fillOpacityBoost
                                          )}
                                          stroke={
                                            isHoveredCol
                                              ? '#FFFFFF'
                                              : b.personaAExceedsAlertThreshold
                                                ? '#FF3B5C'
                                                : '#22D3EE'
                                          }
                                          strokeOpacity={
                                            isHoveredCol ||
                                            b.personaAExceedsAlertThreshold
                                              ? 0.95
                                              : 0.25
                                          }
                                          strokeWidth={
                                            isHoveredCol
                                              ? cellAHover.strokeWidth
                                              : b.personaAExceedsAlertThreshold
                                                ? 1.1
                                                : 0.5
                                          }
                                        />
                                        {b.personaAExceedsAlertThreshold && (
                                          <circle
                                            cx={b.cellX + b.cellWidth - 3}
                                            cy={b.rowAY + 3}
                                            r="1.6"
                                            fill="#FF3B5C"
                                          />
                                        )}
                                        <text
                                          x={b.cellX + b.cellWidth / 2}
                                          y={b.rowAY + b.rowHeight * 0.68}
                                          textAnchor="middle"
                                          fill="#F8FAFC"
                                          fontSize="6.5"
                                          fontFamily="JetBrains Mono, monospace"
                                          className="pointer-events-none"
                                        >
                                          {b.personaAJitterMs}
                                        </text>

                                        {/* Row B: PIN B Jitter Intensity Cell */}
                                        <rect
                                          data-testid={`council-3d-hud-pinned-jitter-heatmap-cell-b-${b.bucketIndex}`}
                                          data-exceeds-threshold={String(
                                            b.personaBExceedsAlertThreshold
                                          )}
                                          data-hovered={String(
                                            cellBHover.isHovered
                                          )}
                                          data-hover-scale={cellBHover.scale}
                                          data-hover-glow={cellBHover.filterCss}
                                          onMouseEnter={() => {
                                            setHoveredPinnedJitterHeatmapBucket(
                                              b.bucketIndex
                                            );
                                            setHoveredPinnedJitterHeatmapRow(
                                              'b'
                                            );
                                          }}
                                          style={{
                                            transformBox: 'fill-box',
                                            transformOrigin: 'center',
                                            transform: cellBHover.transformCss,
                                            filter: cellBHover.filterCss,
                                            transition:
                                              cellBHover.transitionCss,
                                          }}
                                          x={b.cellX}
                                          y={b.rowBY}
                                          width={b.cellWidth}
                                          height={b.rowHeight}
                                          rx="2"
                                          fill={b.rowBColorHex}
                                          fillOpacity={Math.min(
                                            1,
                                            b.rowBAlpha +
                                              cellBHover.fillOpacityBoost
                                          )}
                                          stroke={
                                            isHoveredCol
                                              ? '#FFFFFF'
                                              : b.personaBExceedsAlertThreshold
                                                ? '#FF3B5C'
                                                : '#F59E0B'
                                          }
                                          strokeOpacity={
                                            isHoveredCol ||
                                            b.personaBExceedsAlertThreshold
                                              ? 0.95
                                              : 0.25
                                          }
                                          strokeWidth={
                                            isHoveredCol
                                              ? cellBHover.strokeWidth
                                              : b.personaBExceedsAlertThreshold
                                                ? 1.1
                                                : 0.5
                                          }
                                        />
                                        {b.personaBExceedsAlertThreshold && (
                                          <circle
                                            cx={b.cellX + b.cellWidth - 3}
                                            cy={b.rowBY + 3}
                                            r="1.6"
                                            fill="#FF3B5C"
                                          />
                                        )}
                                        <text
                                          x={b.cellX + b.cellWidth / 2}
                                          y={b.rowBY + b.rowHeight * 0.68}
                                          textAnchor="middle"
                                          fill="#F8FAFC"
                                          fontSize="6.5"
                                          fontFamily="JetBrains Mono, monospace"
                                          className="pointer-events-none"
                                        >
                                          {b.personaBJitterMs}
                                        </text>

                                        {/* Row 3: |Δ Jitter| Differential Intensity Cell */}
                                        <rect
                                          data-testid={`council-3d-hud-pinned-jitter-heatmap-cell-${b.bucketIndex}`}
                                          data-intensity-color={b.fillColorHex}
                                          data-intensity-alpha={b.fillAlpha}
                                          data-exceeds-threshold={String(
                                            b.diffExceedsAlertThreshold
                                          )}
                                          data-hovered={String(
                                            cellDiffHover.isHovered
                                          )}
                                          data-hover-scale={cellDiffHover.scale}
                                          data-hover-glow={
                                            cellDiffHover.filterCss
                                          }
                                          onMouseEnter={() => {
                                            setHoveredPinnedJitterHeatmapBucket(
                                              b.bucketIndex
                                            );
                                            setHoveredPinnedJitterHeatmapRow(
                                              'diff'
                                            );
                                          }}
                                          style={{
                                            transformBox: 'fill-box',
                                            transformOrigin: 'center',
                                            transform:
                                              cellDiffHover.transformCss,
                                            filter: cellDiffHover.filterCss,
                                            transition:
                                              cellDiffHover.transitionCss,
                                          }}
                                          x={b.cellX}
                                          y={b.diffRowY}
                                          width={b.cellWidth}
                                          height={b.rowHeight}
                                          rx="2"
                                          fill={b.fillColorHex}
                                          fillOpacity={Math.min(
                                            1,
                                            b.fillAlpha +
                                              cellDiffHover.fillOpacityBoost
                                          )}
                                          stroke={
                                            isHoveredCol
                                              ? '#FFFFFF'
                                              : isPeakCol ||
                                                  b.diffExceedsAlertThreshold
                                                ? '#FF3B5C'
                                                : b.fillColorHex
                                          }
                                          strokeOpacity={
                                            isHoveredCol ||
                                            isPeakCol ||
                                            b.diffExceedsAlertThreshold
                                              ? 1
                                              : 0.45
                                          }
                                          strokeWidth={
                                            isHoveredCol
                                              ? cellDiffHover.strokeWidth
                                              : isPeakCol ||
                                                  b.diffExceedsAlertThreshold
                                                ? 1.2
                                                : 0.6
                                          }
                                        />
                                        <text
                                          x={b.cellX + b.cellWidth / 2}
                                          y={b.diffRowY + b.rowHeight * 0.55}
                                          textAnchor="middle"
                                          fill="#FFFFFF"
                                          fontWeight="700"
                                          fontSize="6.5"
                                          fontFamily="JetBrains Mono, monospace"
                                          className="pointer-events-none"
                                        >
                                          {b.absJitterDifferentialMs}ms
                                        </text>
                                        <text
                                          x={b.cellX + b.cellWidth / 2}
                                          y={b.diffRowY + b.rowHeight * 0.9}
                                          textAnchor="middle"
                                          fill="#E2E8F0"
                                          fontSize="5.5"
                                          fontFamily="JetBrains Mono, monospace"
                                          className="pointer-events-none"
                                        >
                                          {b.minuteOffsetLabel}
                                        </text>
                                      </g>
                                    );
                                  })}

                                  {/* Horizontal Jitter Alert Threshold Reference Line on Row 3 */}
                                  <line
                                    data-testid="council-3d-hud-pinned-jitter-heatmap-threshold-line"
                                    x1={hm.buckets[0]?.cellX ?? hm.leftAxisPad}
                                    y1={hm.thresholdLineY}
                                    x2={
                                      (hm.buckets[hm.buckets.length - 1]?.cellX ??
                                        hm.svgWidth - 8) +
                                      (hm.buckets[hm.buckets.length - 1]
                                        ?.cellWidth ?? 0)
                                    }
                                    y2={hm.thresholdLineY}
                                    stroke="#FF3B5C"
                                    strokeOpacity="0.85"
                                    strokeWidth="1"
                                    strokeDasharray="3 2"
                                    pointerEvents="none"
                                  />

                                  {/* D3 Differential Intensity Trend Line Overlay */}
                                  <path
                                    data-testid="council-3d-hud-pinned-jitter-heatmap-trend-path"
                                    d={hm.differentialTrendLinePath}
                                    fill="none"
                                    stroke="#FFFFFF"
                                    strokeOpacity="0.72"
                                    strokeWidth="1.2"
                                    strokeLinecap="round"
                                    pointerEvents="none"
                                  />
                                </svg>
                              </div>
                            );
                          })()}
                      </div>
                    )}

                    {compareFleetHud && (
                      <div
                        ref={dualAxisCompareContainerRef}
                        data-testid="council-3d-hud-dual-axis-compare-container"
                        className="w-full pt-1"
                      >
                        <CouncilPersonaDualAxisCompareD3
                          personaAId={activeComparePair[0]}
                          personaBId={activeComparePair[1]}
                          config={config}
                          tickStep={hudTick}
                          simulateDegradedSpikes={hudSimulateDegradedSpikes}
                          personaSpikeBoostsMs={hudPersonaSpikeBoosts}
                          onChangePair={(nextPair) => {
                            setComparePairHud(nextPair);
                            const realPersonas = nextPair.filter(
                              (id) => !isFleetAverageCompareTarget(id)
                            );
                            setSelectedHudPersonas(realPersonas);
                          }}
                          onSwapPair={() => {
                            setComparePairHud((curr) => {
                              const basePair =
                                isFleetAverageCompareTarget(curr[0]) ||
                                isFleetAverageCompareTarget(curr[1])
                                  ? resolveCompareModePersonaPair([], curr)
                                  : resolveCompareModePersonaPair(
                                      selectedHudPersonas,
                                      curr
                                    );
                              const swapped = swapCompareModePersonaPair(basePair);
                              const realPersonas = swapped.filter(
                                (id) => !isFleetAverageCompareTarget(id)
                              );
                              setSelectedHudPersonas(realPersonas);
                              return swapped;
                            });
                          }}
                          onToggleSpike={handleTogglePersonaLatencySpike}
                          onInspectSinglePersona1h={(id) =>
                            setActiveHud1hOverlayPersona(id)
                          }
                          onClose={() => setCompareFleetHud(false)}
                        />
                      </div>
                    )}

                    {showHudLatencyDistribution &&
                      !compareFleetHud &&
                      !activeStickyNotePersona && (
                      <CouncilLatencyDistributionPanelD3
                        hudLatency={hudLatency}
                        config={config}
                        selectedPersonas={selectedHudPersonas}
                        onSelectPersonas={(ids) => {
                          setSelectedHudPersonas(ids);
                          if (ids.length >= 1) {
                            setComparePairHud((prevPair) =>
                              resolveCompareModePersonaPair(ids, prevPair)
                            );
                          }
                          setLastHudBatchFeedback(
                            `Selected ${ids.length} persona(s) from Latency Distribution (${ids.join(', ')})`
                          );
                        }}
                        onTogglePersonaSelect={(id) =>
                          handleToggleSelectHudPersona(id)
                        }
                        onInspectPersona1h={(id) =>
                          setActiveHud1hOverlayPersona(id)
                        }
                        onMuteOutliers={(outlierIds) => {
                          const nextCfg = applyCouncilPersonaBatchAction(
                            config,
                            outlierIds,
                            'mute-selected'
                          );
                          setConfig(nextCfg);
                          setLastHudBatchFeedback(
                            `Muted ${outlierIds.length} latency outlier(s): ${outlierIds.join(', ')}`
                          );
                        }}
                        onClose={() => setShowHudLatencyDistribution(false)}
                      />
                    )}

                    {showHudRollingSigmaCorrelation &&
                      !compareFleetHud &&
                      !activeStickyNotePersona && (
                      <CouncilRollingSigmaCorrelationHeatmapD3
                        config={config}
                        tickStep={hudTick}
                        simulateDegradedSpikes={hudSimulateDegradedSpikes}
                        personaSpikeBoostsMs={hudPersonaSpikeBoosts}
                        selectedPersonas={selectedHudPersonas}
                        onSelectPersonas={(ids) => {
                          setSelectedHudPersonas(ids);
                          if (ids.length >= 1) {
                            setComparePairHud((prevPair) =>
                              resolveCompareModePersonaPair(ids, prevPair)
                            );
                          }
                          setLastHudBatchFeedback(
                            `Selected ${ids.length} persona(s) from 15m Rolling σ Correlation Heatmap (${ids.join(', ')})`
                          );
                        }}
                        onInspectPersona1h={(id) =>
                          setActiveHud1hOverlayPersona(id)
                        }
                        onClose={() => setShowHudRollingSigmaCorrelation(false)}
                      />
                    )}

                    {activeStickyNotePersona && (
                      <div
                        data-testid="council-3d-hud-sticky-note-editor-container"
                        className="w-full pt-1"
                      >
                        <CouncilPersonaStickyNoteEditor
                          activePersonaId={activeStickyNotePersona}
                          annotations={personaStickyAnnotations}
                          hudLatency={hudLatency}
                          onSelectPersona={(nextId) =>
                            setActiveStickyNotePersona(nextId)
                          }
                          onSaveAnnotation={handleSaveStickyAnnotation}
                          onDeleteAnnotation={handleDeleteStickyAnnotation}
                          onArchiveAnnotation={handleArchiveStickyAnnotation}
                          onRestoreAnnotation={handleRestoreStickyAnnotation}
                          onPurgeArchivedAnnotations={
                            handlePurgeArchivedStickyAnnotations
                          }
                          onResetDefaults={handleResetDefaultStickyAnnotations}
                          onExportNotesJson={handleExportStickyAnnotationsJson}
                          onImportNotesJson={handleImportStickyAnnotationsJson}
                          onClose={() => setActiveStickyNotePersona(null)}
                        />
                      </div>
                    )}

                    {activeHud1hOverlayPersona && (
                      <div
                        data-testid="council-3d-hud-1h-d3-overlay-container"
                        className="w-full pt-1"
                      >
                        <PersonaHistoricalLatencyD3Overlay
                          personaId={activeHud1hOverlayPersona}
                          config={config}
                          tickStep={hudTick}
                          simulateDegradedSpikes={hudSimulateDegradedSpikes}
                          personaSpikeBoostsMs={hudPersonaSpikeBoosts}
                          manualSpikeEvents={
                            hudManualSpikeEvents[activeHud1hOverlayPersona]
                          }
                          onClose={() => setActiveHud1hOverlayPersona(null)}
                          onSelectPersona={(nextId) =>
                            setActiveHud1hOverlayPersona(nextId)
                          }
                          onToggleSpike={handleTogglePersonaLatencySpike}
                          onExportCsv={(res) =>
                            setLastHudBatchFeedback(res.statusMessage)
                          }
                          testIdPrefix="council-3d-hud-1h-d3-overlay"
                          compact={true}
                        />
                      </div>
                    )}
                    </div>
                  </div>
                );
              })()}
            </SceneErrorBoundary>
          )}

          {activeView === 'Multi-Monitor' &&
            renderTierGatedView(
              'Multi-Monitor',
              <MultiMonitorView
                simState={simState}
                config={config}
                restingOrders={restingOrders}
                experienceMode={experienceMode}
                onUpdateSimState={setSimState}
                onUpdateConfig={setConfig}
                onAddRestingOrder={handleAddRestingOrder}
                onCancelRestingOrder={handleCancelRestingOrder}
                onBumpRestingOrder={handleBumpRestingOrder}
                onChangeExperienceMode={handleChangeExperienceMode}
                onNavigateToView={handleSelectView}
                onOpen3DCouncilHub={() => {
                  setHubMode('council');
                  handleSelectView('Agent Hub');
                }}
              />
            )}

          {activeView === 'Terminal' &&
            renderTierGatedView(
              'Terminal',
              <TerminalView
                simState={simState}
                onUpdateSimState={setSimState}
                onAddRestingOrder={handleAddRestingOrder}
                onNavigateToHub={() => {
                  handleSelectView('Agent Hub');
                }}
              />
            )}

          {activeView === 'My Book' &&
            renderTierGatedView(
              'My Book',
              <MyBookView
                simState={simState}
                restingOrders={restingOrders}
                onAddRestingOrder={handleAddRestingOrder}
                onCancelRestingOrder={handleCancelRestingOrder}
                onBumpRestingOrder={handleBumpRestingOrder}
                experienceMode={experienceMode}
                onChangeExperienceMode={handleChangeExperienceMode}
              />
            )}

          {activeView === 'Remote' &&
            renderTierGatedView(
              'Remote',
              <RemoteView
                simState={simState}
                onUpdateSimState={setSimState}
              />
            )}

          {activeView === 'AI Agents' && (
            <AIAgentsView
              simState={simState}
              config={config}
              onUpdateConfig={setConfig}
              onNavigateToHub={(m) => {
                setHubMode(m);
                handleSelectView('Agent Hub');
              }}
            />
          )}

          {activeView === 'Team Sync' &&
            renderTierGatedView(
              'Team Sync',
              <TeamSyncView
                simState={simState}
                config={config}
                onUpdateConfig={setConfig}
                onNavigateToHub={() => {
                  setHubMode('council');
                  handleSelectView('Agent Hub');
                }}
                onNavigateToAgents={() => handleSelectView('AI Agents')}
              />
            )}

          {activeView === 'Strategies' && (
            <StrategiesView
              simState={simState}
              onNavigateToHub={() => handleSelectView('Agent Hub')}
              experienceMode={experienceMode}
            />
          )}

          {activeView === 'Positions' && (
            <PositionsView
              simState={simState}
              positions={positions}
              restingOrders={restingOrders}
              onClosePosition={handleClosePosition}
              onCancelRestingOrder={handleCancelRestingOrder}
              onCancelAllRestingOrders={handleCancelAllRestingOrders}
            />
          )}

          {activeView === 'Signals' && (
            <SignalsView
              simState={simState}
              onAddRestingOrder={handleAddRestingOrder}
              onUpdateSimState={setSimState}
              experienceMode={experienceMode}
            />
          )}

          {activeView === 'Whale Alert' &&
            renderTierGatedView(
              'Whale Alert',
              <WhaleAlertView
                simState={simState}
                onAddRestingOrder={handleAddRestingOrder}
                onUpdateSimState={setSimState}
                experienceMode={experienceMode}
              />
            )}

          {activeView === 'Perpetuals' &&
            renderTierGatedView(
              'Perpetuals',
              <PerpetualsView
                onAddRestingOrder={handleAddRestingOrder}
              />
            )}

          {activeView === 'Scripts' && renderTierGatedView('Scripts', <ScriptsView />)}

          {activeView === 'Backtest' && renderTierGatedView('Backtest', <BacktestView />)}

          {activeView === 'History' && <HistoryView simState={simState} />}

          {activeView === 'Profiles' && (
            <ProfilesView
              config={config}
              onUpdateConfig={setConfig}
              onUpdateSimState={setSimState}
            />
          )}

          {activeView === 'Control Center' && (
            <ControlCenterView
              simState={simState}
              experienceMode={experienceMode}
              onChangeExperienceMode={handleChangeExperienceMode}
              themeMode={themeMode}
              onToggleTheme={handleToggleTheme}
              onBackToDashboard={() => handleSelectView('Dashboard')}
              onOpenLegalTrust={() => handleSelectView('Legal & Trust')}
              onReplayLaunchIntro={() => onReplayLaunchHero(experienceMode)}
              kalshiEnv={config.kalshiEnv}
              onChangeKalshiEnv={(nextEnv) => {
                setConfig((prev) => ({ ...prev, kalshiEnv: nextEnv }));
                void setServerKalshiEnv(nextEnv);
                emitGlobalToast({
                  kind: 'info',
                  title: nextEnv === 'demo' ? 'KALSHI DEMO Active' : 'KALSHI LIVE Active',
                  message:
                    nextEnv === 'demo'
                      ? 'Switched to Kalshi Demo API (external-api.demo.kalshi.co/trade-api/v2).'
                      : 'Switched to Kalshi Production API (external-api.kalshi.com/trade-api/v2).',
                  durationMs: 3000,
                });
              }}
            />
          )}

          {activeView === 'Settings' && (
            <SettingsView
              simState={simState}
              config={config}
              onUpdateSimState={setSimState}
              onUpdateConfig={setConfig}
              onSelectHubMode={setHubMode}
            />
          )}

          {activeView === 'API Keys' &&
            renderTierGatedView(
              'API Keys',
              <ApiKeysView
                simState={simState}
                config={config}
                onUpdateConfig={setConfig}
                onUpdateSimState={setSimState}
              />
            )}

          {activeView === 'Logs' && <LogsView />}

          {(activeView === 'Legal & Trust' || activeView === 'Privacy') && (
            <LegalComplianceView
              initialTab={legalInitialTab}
              onBackToDashboard={() => handleSelectView('Dashboard')}
              onOpenBillingPortal={() => {
                void saas.openStripeBillingPortal();
                triggerGlobalFeedbackToast(
                  'success',
                  'Stripe Billing Portal Opened',
                  'Manage or cancel your subscription in 1 click.'
                );
              }}
              onExportUserData={() => {
                const payload = {
                  app: 'QUORUM',
                  exportedAt: new Date().toISOString(),
                  operator: 'QUORUM v3.4',
                  experienceMode,
                  themeMode,
                  cookieConsent,
                  ageVerified18Plus,
                  equityUsd: Number(telemetry.equityUsd.toFixed(2)),
                  cashUsd: Number(telemetry.cashUsd.toFixed(2)),
                  settledRecord: `${telemetry.settledWins}W / ${telemetry.settledLosses}L · ${
                    telemetry.settledRealizedPnlUsd >= 0 ? '+$' : '-$'
                  }${Math.abs(telemetry.settledRealizedPnlUsd).toFixed(2)}`,
                };
                try {
                  const blob = new Blob([JSON.stringify(payload, null, 2)], {
                    type: 'application/json',
                  });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `quorum-user-data-export-${new Date().toISOString().slice(0, 10)}.json`;
                  a.click();
                  URL.revokeObjectURL(url);
                } catch {
                  /* ignore download error in headless environments */
                }
                triggerGlobalFeedbackToast(
                  'success',
                  'User Data Exported (JSON)',
                  'Downloaded your complete account, telemetry, and preference snapshot.'
                );
              }}
              onDeleteAccount={() => {
                try {
                  window.localStorage.removeItem('krypt_user_preferences_v1');
                  window.localStorage.removeItem('krypt_cookie_consent');
                  window.localStorage.removeItem('krypt_cookie_consent_v1');
                } catch {
                  /* ignore storage errors */
                }
                triggerGlobalFeedbackToast(
                  'info',
                  'Account & Local Data Purged',
                  'Cleared local preference storage and reset session data.'
                );
              }}
              onReopenCookiePrompt={() => {
                handleUpdateCookieConsent('unset');
                triggerGlobalFeedbackToast(
                  'info',
                  'Cookie Prompt Reopened',
                  'The compact bottom-right cookie consent toast is visible again.'
                );
              }}
            />
          )}

          {activeView === 'Guide' && <GuideView />}

          {activeView === 'Discord' && renderTierGatedView('Discord', <DiscordView />)}

          {!KNOWN_APPLICATION_VIEWS.includes(activeView) && (
            <NotFoundView onNavigateHome={() => handleSelectView('Dashboard')} />
          )}
          </div>

          {/* Floating Scroll-Back-to-Top Button positioned on bottom-right with safe-area clearance */}
          {showBackToTop && (
            <div
              className={`pointer-events-none fixed right-5 z-30 pb-[env(safe-area-inset-bottom)] transition-all duration-150 ${
                cookieConsent === 'unset' ? 'bottom-[4.5rem]' : 'bottom-5'
              }`}
            >
              <button
                type="button"
                data-testid="scroll-back-to-top-btn"
                aria-label="Scroll back to top"
                onClick={handleScrollBackToTop}
                className="pointer-events-auto px-3 py-1.5 rounded-md bg-[#141413]/95 border border-[#10B981]/60 font-mono-num text-xs font-bold text-[#10B981] hover:bg-[#10B981] hover:text-[#04120a] shadow-lg transition-colors cursor-pointer"
              >
                ↑ Top
              </button>
            </div>
          )}

          {/* Global notifications are rendered by ToastProvider (4s auto-dismiss) and DynamicIsland */}

          {/* Compact Bottom-Right Cookie Consent Toast (requires explicit user choice) */}
          {cookieConsent === 'unset' && (
            <aside
              aria-label="Cookie Consent Toast"
              data-testid="cookie-consent-banner"
              className="fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom,0px))] md:bottom-3 right-3 z-50 max-w-[calc(100vw-1.5rem)] sm:max-w-md px-3 py-2 rounded-lg bg-[#141413]/95 border border-[#242422] font-mono-num text-[11px] text-[#F5F5F3] flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 shadow-lg"
            >
              <span className="text-[#A1A09A] min-w-0">
                Cookies &amp; 18+ notice · Zero 3P ads
              </span>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  data-testid="cookie-consent-accept-btn"
                  onClick={() => {
                    handleUpdateCookieConsent('accepted');
                    handleVerifyAge18Plus(true);
                  }}
                  className="px-2 py-0.5 rounded bg-[#10B981] text-[#04120a] font-bold hover:bg-[#059669] cursor-pointer transition-colors"
                >
                  Accept
                </button>
                <button
                  type="button"
                  data-testid="cookie-consent-reject-btn"
                  aria-label="Reject non-essential cookies (essential only)"
                  onClick={() => {
                    handleUpdateCookieConsent('rejected');
                  }}
                  className="px-2 py-0.5 rounded bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)] font-medium hover:bg-[var(--bg-input)] cursor-pointer transition-colors whitespace-nowrap"
                >
                  Essential Only
                </button>
                <button
                  type="button"
                  data-testid="cookie-banner-privacy-link"
                  onClick={() => {
                    setLegalInitialTab('consent');
                    handleSelectView('Legal & Trust');
                  }}
                  className="px-2 py-0.5 rounded bg-[#1C1C1A] border border-[#242422] text-[#A1A09A] hover:text-[#F5F5F3] cursor-pointer transition-colors"
                >
                  Manage
                </button>
              </div>
            </aside>
          )}
        </main>
        <MobileAndroidBottomNav
          activeView={activeView}
          experienceMode={experienceMode}
          onSelectView={handleSelectView}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
        />
      </div>

      {/* Council HUD Power-User Keyboard Shortcuts Modal ([?]) */}
      <AnimatePresence initial={false}>
        {showHudShortcutsModal && (() => {
          const hudTick = Math.floor(
            debateState.proposalIndex * 10 + debateState.cycleTime * 2
          );
          const hudLatency = buildCouncilHudLatencySnapshot(config, hudTick);
          const sortedPersonas = sortCouncilHudPersonas(
            hudLatency,
            hudSortMode,
            config
          );
          const filteredHud = filterCouncilHudPersonas(
            sortedPersonas,
            hudStatusFilter,
            hudNameFilterQuery,
            hudModelFilter
          );
          const visiblePersonaIds = filteredHud.visiblePersonas.map(
            (item) => item.personaId
          );
          const selectionSummary = summarizeCouncilPersonaSelection(
            selectedHudPersonas,
            config
          );

          const shortcutsModalModel =
            buildCouncilHudKeyboardShortcutsModalModel({
              searchQuery: hudShortcutsModalQuery,
              categoryFilter: hudShortcutsModalCategory,
              selectedPersonaCount: selectionSummary.selectedCount,
              visiblePersonaCount: visiblePersonaIds.length,
              lastTriggeredKeyBadge: lastHudShortcutKey,
            });

          const handleExecuteShortcutFromModal = (
            command: CouncilHudShortcutCommand
          ) => {
            const executed = executeCouncilHudKeyboardShortcut({
              command,
              config,
              selectedIds: selectedHudPersonas,
              visiblePersonaIds,
            });
            if (executed.shouldToggleShortcutsModal) {
              setShowHudShortcutsModal(false);
            }
            if (
              executed.didMutateConfig &&
              (command === 'mute-selected' ||
                command === 'enable-selected' ||
                command === 'toggle-enabled' ||
                command === 'reset-selected')
            ) {
              setHudBatchUndoSnapshot(
                recordCouncilBatchActionUndoSnapshot({
                  operationKind: command,
                  affectedPersonaIds: selectedHudPersonas,
                  previousConfig: config,
                  previousPersonaSpikeBoostsMs: hudPersonaSpikeBoosts,
                })
              );
              setConfig(executed.nextConfig);
            } else if (executed.didMutateConfig) {
              setConfig(executed.nextConfig);
            }
            if (executed.didMutateSelection) {
              setSelectedHudPersonas(executed.nextSelectedIds);
            }
            setLastHudShortcutKey(executed.keyBadge);
            setLastHudBatchFeedback(executed.feedbackMessage);
          };

          return (
            <motion.div
              key="council-3d-hud-shortcuts-modal-backdrop"
              data-testid="council-3d-hud-shortcuts-modal-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, transition: { duration: 0.1 } }}
              transition={{ duration: 0.15 }}
              onClick={() => setShowHudShortcutsModal(false)}
              className="fixed inset-0 z-[150] flex items-center justify-center bg-[#05030A]/85 backdrop-blur-md p-4"
            >
              <motion.div
                key="council-3d-hud-shortcuts-modal-dialog"
                data-testid="council-3d-hud-shortcuts-modal"
                role="dialog"
                aria-modal="true"
                aria-labelledby="council-3d-hud-shortcuts-modal-title"
                initial={{ opacity: 0, y: -12, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 6, scale: 0.97, transition: { duration: 0.1 } }}
                transition={{
                  type: 'spring',
                  stiffness: 420,
                  damping: 28,
                }}
                onClick={(ev) => ev.stopPropagation()}
                className="w-full max-w-2xl rounded-xl bg-[#0D071C] border border-[#22D3EE]/55 shadow-[0_0_40px_rgba(34,211,238,0.22)] text-white font-mono overflow-hidden flex flex-col max-h-[86vh]"
              >
                {/* Modal Header */}
                <div className="flex items-center justify-between gap-3 px-4 py-3 bg-[#140B29] border-b border-[#8B5CF6]/35">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="inline-flex items-center justify-center px-2 py-1 rounded bg-[#22D3EE]/20 border border-[#22D3EE] text-[#22D3EE] text-xs font-extrabold tracking-wide">
                      [?]
                    </span>
                    <div className="min-w-0">
                      <h3
                        id="council-3d-hud-shortcuts-modal-title"
                        className="text-xs sm:text-sm font-bold tracking-wide uppercase text-white truncate"
                      >
                        Council HUD Keyboard Shortcuts Reference
                      </h3>
                      <p className="text-[10px] text-[#A78BFA] truncate">
                        Power-User Hotkeys · {shortcutsModalModel.totalCount} Commands ·{' '}
                        <span className="text-[#00F59B] font-semibold">
                          {selectionSummary.selectedCount} Selected
                        </span>{' '}
                        / {visiblePersonaIds.length} Visible Personas
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      data-testid="council-3d-hud-shortcuts-modal-count-badge"
                      className="px-2 py-0.5 rounded bg-[#080512] border border-[#8B5CF6]/40 text-[10px] leading-tight text-[#C4B5FD] tabular-nums"
                    >
                      Showing {shortcutsModalModel.filteredCount}/
                      {shortcutsModalModel.totalCount}
                    </span>
                    <button
                      type="button"
                      data-testid="council-3d-hud-shortcuts-modal-close-btn"
                      onClick={() => setShowHudShortcutsModal(false)}
                      className="px-2.5 py-1 rounded bg-[#1E1136] hover:bg-[#FF3B5C]/25 border border-[#8B5CF6]/45 hover:border-[#FF3B5C] text-[10px] font-bold text-[#E2E8F0] hover:text-[#FF8FA3] cursor-pointer transition-colors"
                    >
                      ESC · Close
                    </button>
                  </div>
                </div>

                {/* Filter & Search Bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-[#090514] border-b border-[#8B5CF6]/25">
                  <div className="flex flex-wrap items-center gap-1">
                    {(
                      [
                        { id: 'all', label: 'All Shortcuts (7)' },
                        {
                          id: 'hud-navigation',
                          label: 'HUD Help & Nav',
                        },
                        {
                          id: 'batch-selection',
                          label: 'Batch Selection',
                        },
                        {
                          id: 'persona-state',
                          label: 'Persona State & Routing',
                        },
                      ] as const
                    ).map((tab) => {
                      const active =
                        hudShortcutsModalCategory === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          data-testid={`council-3d-hud-shortcuts-modal-cat-${tab.id}`}
                          aria-pressed={active}
                          onClick={() =>
                            setHudShortcutsModalCategory(tab.id)
                          }
                          className={`px-2 py-1 rounded text-[10px] leading-tight font-semibold border cursor-pointer transition-colors ${
                            active
                              ? 'bg-[#22D3EE]/20 border-[#22D3EE] text-[#22D3EE]'
                              : 'bg-[#120926] border-[#8B5CF6]/30 text-[#C4B5FD] hover:border-[#22D3EE]/60'
                          }`}
                        >
                          {tab.label}
                        </button>
                      );
                    })}
                  </div>
                  <div className="relative flex items-center">
                    <input
                      type="text"
                      data-testid="council-3d-hud-shortcuts-modal-search-input"
                      value={hudShortcutsModalQuery}
                      onChange={(ev) =>
                        setHudShortcutsModalQuery(ev.target.value)
                      }
                      placeholder="Filter shortcuts (e.g. Mute, R, Esc)..."
                      aria-label="Filter Council HUD keyboard shortcuts"
                      className="w-48 sm:w-56 px-2.5 py-1 rounded bg-[#140B29] border border-[#8B5CF6]/45 focus:border-[#22D3EE] focus:outline-none text-[10px] text-white placeholder-[#94A3B8]"
                    />
                    {hudShortcutsModalQuery && (
                      <button
                        type="button"
                        data-testid="council-3d-hud-shortcuts-modal-clear-search-btn"
                        onClick={() => setHudShortcutsModalQuery('')}
                        className="ml-1.5 px-1.5 py-0.5 rounded bg-[#1E1136] border border-[#8B5CF6]/40 text-[10px] leading-tight text-[#C4B5FD] hover:text-white cursor-pointer"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>

                {/* Categorized Shortcut Cards */}
                <div
                  data-testid="council-3d-hud-shortcuts-modal-body"
                  className="p-4 overflow-y-auto space-y-3.5"
                >
                  {shortcutsModalModel.categories.length === 0 ? (
                    <div
                      data-testid="council-3d-hud-shortcuts-modal-empty"
                      className="py-6 text-center text-xs text-[#94A3B8]"
                    >
                      No Council HUD keyboard shortcuts match &ldquo;
                      {hudShortcutsModalQuery}&rdquo;.
                    </div>
                  ) : (
                    shortcutsModalModel.categories.map((cat) => (
                      <div
                        key={cat.categoryId}
                        data-testid={`council-3d-hud-shortcuts-modal-section-${cat.categoryId}`}
                        className="space-y-1.5"
                      >
                        <div className="flex items-center justify-between text-[10px] leading-tight font-bold uppercase tracking-wide text-[#22D3EE] border-b border-[#8B5CF6]/25 pb-1">
                          <span>{cat.categoryLabel}</span>
                          <span className="text-[#A78BFA] tabular-nums">
                            {cat.entries.length}{' '}
                            {cat.entries.length === 1
                              ? 'Shortcut'
                              : 'Shortcuts'}
                          </span>
                        </div>
                        <div className="grid grid-cols-1 gap-2">
                          {cat.entries.map((entry) => (
                            <div
                              key={entry.id}
                              data-testid={`council-3d-hud-shortcuts-modal-item-${entry.keyBadge}`}
                              className={`rounded-lg p-2.5 border transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                                entry.isLastTriggered
                                  ? 'bg-[#00F59B]/10 border-[#00F59B]/60'
                                  : 'bg-[#120926]/90 border-[#8B5CF6]/30 hover:border-[#22D3EE]/55'
                              }`}
                            >
                              <div className="space-y-1 min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <kbd
                                    data-testid={`council-3d-hud-shortcuts-modal-kbd-${entry.keyBadge}`}
                                    className="px-2 py-0.5 rounded bg-[#080512] border border-[#22D3EE] text-[#22D3EE] text-[10px] font-extrabold shadow-[0_0_8px_rgba(34,211,238,0.25)]"
                                  >
                                    [{entry.keyBadge}]
                                  </kbd>
                                  {entry.alternateKeyBadges.map(
                                    (altKey) => (
                                      <kbd
                                        key={altKey}
                                        className="px-1.5 py-0.5 rounded bg-[#080512] border border-[#8B5CF6]/45 text-[#C4B5FD] text-[10px] leading-tight font-semibold"
                                      >
                                        or [{altKey}]
                                      </kbd>
                                    )
                                  )}
                                  <span className="text-[11px] font-bold text-white">
                                    {entry.title}
                                  </span>
                                  <span
                                    data-testid={`council-3d-hud-shortcuts-modal-readiness-${entry.keyBadge}`}
                                    className={`px-1.5 py-0.2 rounded text-[10px] leading-tight font-semibold border tabular-nums ${
                                      entry.isReadyToExecute
                                        ? 'bg-[#00F59B]/15 border-[#00F59B]/45 text-[#00F59B]'
                                        : 'bg-[#F59E0B]/15 border-[#F59E0B]/45 text-[#FBBF24]'
                                    }`}
                                  >
                                    {entry.readinessLabel}
                                  </span>
                                </div>
                                <p className="text-[10px] leading-tight text-[#CBD5E1] leading-relaxed">
                                  {entry.description}
                                </p>
                                <p className="text-[10px] leading-tight text-[#A78BFA]">
                                  <span className="font-bold text-[#22D3EE]">
                                    Power Tip:
                                  </span>{' '}
                                  {entry.powerUserTip}
                                </p>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  data-testid={`council-3d-hud-shortcuts-modal-run-${entry.keyBadge}`}
                                  onClick={() =>
                                    handleExecuteShortcutFromModal(
                                      entry.command
                                    )
                                  }
                                  className="px-2.5 py-1 rounded bg-[#190D33] hover:bg-[#00F59B]/20 border border-[#A855F7]/50 hover:border-[#00F59B] text-[10px] leading-tight font-bold text-[#E9D5FF] hover:text-[#00F59B] cursor-pointer transition-colors whitespace-nowrap"
                                >
                                  Run [{entry.keyBadge}]
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {/* Modal Footer */}
                <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-[#140B29] border-t border-[#8B5CF6]/35 text-[10px] leading-tight text-[#C4B5FD]">
                  <span>
                    Shortcuts automatically pause when typing inside search or threshold inputs.
                  </span>
                  <span className="text-[#22D3EE] font-semibold">
                    Press [?] or [Esc] anywhere in Council HUD to toggle
                  </span>
                </div>
              </motion.div>
            </motion.div>
          );
        })()}
      </AnimatePresence>

      {/* Phase 3 Requirement #3: Full Site Search (Cmd+K / Ctrl+K) Command Palette Modal */}
      {cmdkOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Full Site Search Command Palette"
          data-testid="cmdk-search-modal"
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/75 pt-16 p-4"
        >
          <div className="w-full max-w-xl rounded-lg border border-[#A855F7]/55 bg-[#0D071E] overflow-hidden flex flex-col font-mono-num">
            <div className="p-3 border-b border-[#8B5CF6]/25 flex items-center gap-2">
              <input
                type="search"
                autoFocus
                data-testid="cmdk-search-input"
                value={cmdkQuery}
                onChange={(e) => {
                  setCmdkQuery(e.target.value);
                  setCmdkActiveIndex(0);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setCmdkActiveIndex((i) =>
                      filteredCmdkItems.length > 0 ? (i + 1) % filteredCmdkItems.length : 0
                    );
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    setCmdkActiveIndex((i) =>
                      filteredCmdkItems.length > 0
                        ? (i - 1 + filteredCmdkItems.length) % filteredCmdkItems.length
                        : 0
                    );
                  } else if (e.key === 'Enter' && filteredCmdkItems[cmdkActiveIndex]) {
                    e.preventDefault();
                    handleExecuteCmdkItem(filteredCmdkItems[cmdkActiveIndex]);
                  }
                }}
                placeholder="Jump to view, Kalshi 15m market, Council persona, or action..."
                aria-label="Search views, markets, or settings"
                className="flex-1 bg-[#150c2c] border border-[#8B5CF6]/40 rounded-md px-3 py-1.5 text-xs text-white placeholder-[#B8A5E6] focus:outline-none focus:border-[#00F59B]"
              />
              <button
                type="button"
                data-testid="cmdk-search-close-btn"
                onClick={() => setCmdkOpen(false)}
                className="px-2.5 py-1.5 rounded-md border border-[#8B5CF6]/40 text-xs text-[#C4B5FD] hover:text-white cursor-pointer"
              >
                Esc
              </button>
            </div>
            <div className="max-h-80 overflow-y-auto divide-y divide-[#8B5CF6]/15">
              {filteredCmdkItems.map((item, idx) => {
                const isActive = idx === cmdkActiveIndex;
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-testid={`cmdk-search-item-${item.id}`}
                    onClick={() => handleExecuteCmdkItem(item)}
                    className={`w-full px-3.5 py-2.5 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-[#A855F7]/25 text-white'
                        : 'bg-transparent text-[#E2E8F0] hover:bg-[#160D2E]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white truncate">
                        {item.title}
                      </div>
                      <div className="text-[10.5px] text-[#C4B5FD] truncate">
                        {item.subtitle}
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-[#120926] border border-[#8B5CF6]/35 text-[10px] leading-tight font-bold text-[#00F59B] uppercase shrink-0">
                      {item.category}
                    </span>
                  </button>
                );
              })}
              {filteredCmdkItems.length === 0 && (
                <div className="p-6 text-center text-xs text-[#B8A5E6]">
                  No views, markets, or actions matched &ldquo;{cmdkQuery}&rdquo;.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <CommandPalette
        actions={[
          ...telemetry.markets.map((mkt) => ({
            id: `market-${mkt.symbol.toLowerCase()}`,
            label: `${mkt.symbol} · ${mkt.seriesTicker} (${mkt.yesAskCents}¢ YES / ${mkt.noAskCents}¢ NO)`,
            category: 'Live Market' as const,
            shortcut: mkt.symbol,
            keywords: `${mkt.symbol} ${mkt.seriesTicker} ${mkt.ticker} ${mkt.title}`,
            onSelect: () => {
              handleSelectView('My Book');
              window.setTimeout(() => {
                window.dispatchEvent(
                  new CustomEvent('krypt-select-market', {
                    detail: { seriesTicker: mkt.seriesTicker, symbol: mkt.symbol },
                  })
                );
              }, 30);
            },
          })),
          {
            id: 'nav-dashboard',
            label: 'Jump to Trade & Portfolio Dashboard',
            category: 'Navigation',
            shortcut: 'G D',
            onSelect: () => handleSelectView('Dashboard'),
          },
          {
            id: 'nav-agent-hub',
            label: 'Open 3D Spaceship & AI Council Hub',
            category: 'Navigation',
            shortcut: 'G H',
            onSelect: () => handleSelectView('Agent Hub'),
          },
          {
            id: 'nav-whale-alert',
            label: 'Open Smart-Money Whale Alert Tape',
            category: 'Navigation',
            shortcut: 'G W',
            onSelect: () => handleSelectView('Whale Alert'),
          },
          {
            id: 'nav-signals',
            label: 'Open Qualified EV Signal Scanner',
            category: 'Navigation',
            shortcut: 'G S',
            onSelect: () => handleSelectView('Signals'),
          },
          {
            id: 'nav-history',
            label: 'Open Settled Journal & CSV Export (live_trades.jsonl)',
            category: 'Navigation',
            shortcut: 'G J',
            onSelect: () => handleSelectView('History'),
          },
          {
            id: 'nav-control-center',
            label: 'Open Settings & Control Center',
            category: 'Navigation',
            shortcut: 'G C',
            onSelect: () => handleSelectView('Control Center'),
          },
          {
            id: 'nav-legal-trust',
            label: 'Open 11-Tab Legal, Risk & Trust Center',
            category: 'Navigation',
            shortcut: 'G L',
            onSelect: () => handleSelectView('Legal & Trust'),
          },
          {
            id: 'mode-beginner',
            label: 'Switch to 1. 🌱 Beginner (Easy) Experience Mode',
            category: 'Experience Mode',
            shortcut: '1',
            onSelect: () => handleChangeExperienceMode('beginner'),
          },
          {
            id: 'mode-medium',
            label: 'Switch to 2. ⚡ Medium Experience Mode',
            category: 'Experience Mode',
            shortcut: '2',
            onSelect: () => handleChangeExperienceMode('medium'),
          },
          {
            id: 'mode-advanced',
            label: 'Switch to 3. 🧠 Advanced Institutional Quant Mode',
            category: 'Experience Mode',
            shortcut: '3',
            onSelect: () => handleChangeExperienceMode('advanced'),
          },
          {
            id: 'bot-toggle-polling',
            label: livePollingEnabled
              ? 'Pause Live Kalshi Telemetry Polling'
              : 'Resume Live Kalshi Telemetry Polling',
            category: 'Bot Control',
            shortcut: 'P',
            onSelect: () => handleToggleLivePolling(),
          },
          {
            id: 'bot-toggle-theme',
            label: `Toggle Light / Dark Theme (Current: ${themeMode})`,
            category: 'Bot Control',
            shortcut: 'T',
            onSelect: () => handleToggleTheme(),
          },
          {
            id: 'android-download-hub',
            label: 'Download QUORUM Android App (.zip) / Install on Phone',
            category: 'Navigation',
            shortcut: 'G A',
            onSelect: () => {
              window.dispatchEvent(new CustomEvent(OPEN_ANDROID_MODAL_EVENT));
            },
          },
        ]}
      />
      {termsOpen && <TermsOfServiceModal onClose={() => setTermsOpen(false)} />}
      <AuthModal />
      <PricingModal themeMode={themeMode} />
      <OfflineIndicator />
      </div>
    </div>
  );
}

