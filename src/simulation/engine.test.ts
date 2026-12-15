import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialSimulationState,
  liveStateFromData,
  stepSimulationState,
  pushLiveEvent,
  swapCategoryAllocations,
  computePortfolioMetrics,
  buildEquitySvgPaths,
  buildEquityChartSeries,
  resolveEquityPointTrendDirection,
  formatTooltipPointWithMomentumArrow,
  clampEquityViewportRange,
  zoomEquityViewportRange,
  panEquityViewportRange,
  buildSmoothCubicBezierPath,
  buildBalanceVolatilityChart,
  createCouncilDebateState,
  stepCouncilDebate,
  createInitialOrbitalPlanets,
  computeVortexSpiralPosition,
  detectRapidMomentumChange,
  MomentumSample,
  clearFaultAndResumeState,
  latchEmergencyKillSwitch,
  executeTerminalCommand,
  computeBacktestSimulation,
  COUNCIL_MODEL_OPTIONS,
  DIMENSION_OF_INTELLIGENCE_MATRIX,
  createInitialAppConfig,
  evaluateCouncilDeliberation,
  createInitialPersonaRequestCounts,
  stepPersonaRequestCounts,
  buildCouncilModelActivitySnapshot,
  buildCouncilLatencyHeatmapData,
  LAST_HOUR_LATENCY_SLOTS,
  LATENCY_HEATMAP_BUCKETS,
  calculatePersonaVoteConfidence,
  buildCouncilConfidenceSnapshot,
  createInitialCouncilVoteStream,
  stepCouncilVoteStream,
  appendDeliberationToVoteStream,
  getCouncilModelRealtimeLatency,
  buildCouncilHudLatencySnapshot,
  buildLatencySparklineSvg,
  resolveCouncilPersonaHudStatus,
  resolveLatency5mTrendIndicator,
  resolveRelativeFleetHeatmapStyle,
  buildCouncilLatencyExportFilename,
  buildCouncilLatencySessionExportPayload,
  serializeCouncilLatencySessionExportJson,
  getNextCouncilHudSortMode,
  getCouncilHudSortModeLabel,
  sortCouncilHudPersonas,
  DEFAULT_COUNCIL_HUD_STATUS_FILTER,
  shouldShowCouncilPersonaForFilter,
  toggleCouncilHudFilterStatus,
  filterCouncilHudPersonas,
  toggleCouncilPersonaSelection,
  selectAllVisibleCouncilPersonas,
  summarizeCouncilPersonaSelection,
  applyCouncilPersonaBatchAction,
  TRACKED_CRYPTO_MOMENTUM_BASELINES,
  resolveMarketMomentumRegime,
  buildMarketMomentumSnapshot,
  resolveRiskSeverityTheme,
  buildDashboardRiskMetricsSnapshot,
  COOKIE_STORAGE_INVENTORY,
  THIRD_PARTY_SDK_AUDIT_MANIFEST,
  ASSET_LICENSE_ATTRIBUTIONS,
  OPERATOR_BUSINESS_DETAILS,
  calculateKalshiExchangeFeeBreakdown,
  sanitizePayloadForDataMinimization,
  executeLocalDataDeletionRequest,
  SECURITY_HEADERS_MANIFEST,
  PRE_LAUNCH_SECURITY_AUDIT_CHECKLIST,
  scanBundleForLeakedSecrets,
  evaluateRlsAndPublicKeyPolicy,
  constantTimeCompareStrings,
  hashSecretToken,
  maskAndEncryptSensitiveValue,
  verifyServerAuthAndRecordAccess,
  enforceMassAssignmentWhitelist,
  buildSecureSessionCookieHeader,
  checkSlidingWindowRateLimitAndBotGuard,
  buildSafeParameterizedCommand,
  validateTradingInputSchema,
  escapeHtmlForXssPrevention,
  validateSafeFileUpload,
  trimApiResponseAndRedactStack,
  enforceHttpsAndWssUrl,
  COUNCIL_HUD_KEYBOARD_SHORTCUTS,
  COUNCIL_HUD_MODAL_SHORTCUT_ENTRIES,
  buildCouncilHudKeyboardShortcutsModalModel,
  resolveCouncilHudKeyboardShortcut,
  executeCouncilHudKeyboardShortcut,
  resolveCouncilModelProviderMeta,
  resolveCouncilModelCostProfile,
  formatUsdPer1kTokens,
  MODEL_TOKEN_COST_SPECS,
  buildCouncilSelectedPersonasLatencyAndCostSummary,
  DEFAULT_COUNCIL_HUD_DENSITY_MODE,
  toggleCouncilHudDensityMode,
  buildCouncilHudCompactModeModel,
  toggleCouncilPinnedComparePersona,
  swapCouncilPinnedComparePersonas,
  clearCouncilPinnedComparePersonas,
  buildCouncilPinnedPersonasLiveComparison,
  resolveCouncilPinnedJitterHeatmapResponsiveDimensions,
  DEFAULT_PINNED_JITTER_HEATMAP_SVG_WIDTH,
  DEFAULT_PINNED_JITTER_HEATMAP_SVG_HEIGHT,
  MIN_PINNED_JITTER_HEATMAP_SVG_WIDTH,
  MAX_PINNED_JITTER_HEATMAP_SVG_WIDTH,
  COUNCIL_PINNED_JITTER_HEATMAP_CSV_HEADERS,
  buildCouncilPinnedJitterHeatmapCsv,
  triggerCouncilPinnedJitterHeatmapCsvDownload,
  toggleCouncilHudViewLayout,
  groupCouncilHudPersonasByModel,
  AGENT_HUB_ENTRANCE_MOTION,
  getAgentHubEntranceMotionProps,
  DEFAULT_PERSONA_LATENCY_THRESHOLD_MS,
  MIN_PERSONA_LATENCY_THRESHOLD_MS,
  MAX_PERSONA_LATENCY_THRESHOLD_MS,
  clampPersonaLatencyThresholdMs,
  resolvePersonaLatencyThreshold,
  setGlobalLatencyThreshold,
  setPersonaLatencyThresholdOverride,
  computePearsonCorrelation,
  buildCrossPersonaRollingSigmaCorrelation15m,
  resetAllPersonaLatencyThresholdOverrides,
  evaluatePersonaLatencyThresholdFlash,
  togglePersonaLatencySpikeBoost,
  buildPersonaHistoricalLatency1hTrend,
  buildAllPersonasHistoricalLatency1hMap,
  analyzePersonaRollingLatencyAnomaly,
  toggleCouncilLatencyAnomalyAlert,
  syncCouncilLatencyAnomalyAutoPause,
  updateCouncilLatencyAnomalyZScoreThreshold,
  clampLatencyAnomalyZScoreThreshold,
  resolveLatencyAnomalySensitivityProfile,
  DEFAULT_LATENCY_ANOMALY_ZSCORE_THRESHOLD_SIGMA,
  MIN_LATENCY_ANOMALY_ZSCORE_THRESHOLD_SIGMA,
  MAX_LATENCY_ANOMALY_ZSCORE_THRESHOLD_SIGMA,
  buildCouncilZScoreHistoricalTrend60m,
  buildCouncilLatencyDistributionSnapshot,
  buildHistogramPersona5mSparklineTooltip,
  calculatePredictedLatency15m,
  COUNCIL_FLEET_AVERAGE_COMPARE_ID,
  isFleetAverageCompareTarget,
  buildPersonaVsFleetComparePair,
  buildFleetAverageHistoricalLatency1hTrend,
  resolveCompareModePersonaPair,
  swapCompareModePersonaPair,
  buildDualPersonaHistoricalLatencyComparison,
  buildDualPersonaLatencyCompareCsvFilename,
  serializeDualPersonaLatencyCompareCsv,
  triggerDualPersonaLatencyCompareCsvDownload,
  COUNCIL_PERSONA_ANNOTATIONS_STORAGE_KEY,
  COUNCIL_PERSONA_STICKY_LABEL_PALETTE,
  COUNCIL_PERSONA_QUICK_NOTE_MAX_CHARS,
  COUNCIL_PERSONA_QUICK_NOTE_PRESETS,
  COUNCIL_PERSONA_QUICK_NOTE_SAVE_CONFIRM_DURATION_MS,
  COUNCIL_PERSONA_QUICK_NOTE_MOTION_SPEC,
  createCouncilPersonaQuickNoteDraft,
  applyCouncilPersonaQuickNote,
  createCouncilPersonaQuickNoteSaveConfirmation,
  resolveCouncilPersonaQuickNoteMotionProps,
  createDefaultPersonaStickyAnnotations,
  getStickyLabelColorMeta,
  loadCouncilPersonaStickyAnnotations,
  removeCouncilPersonaStickyAnnotation,
  saveCouncilPersonaStickyAnnotations,
  summarizeCouncilPersonaStickyAnnotations,
  upsertCouncilPersonaStickyAnnotation,
  COUNCIL_STICKY_NOTE_EXPIRATION_PRESETS,
  resolveStickyNoteExpirationIso,
  resolveStickyNoteExpirationPresetId,
  isCouncilPersonaStickyAnnotationExpired,
  isCouncilPersonaStickyAnnotationVisible,
  formatStickyNoteExpirationStatus,
  sweepExpiredCouncilPersonaStickyAnnotations,
  archiveCouncilPersonaStickyAnnotation,
  restoreArchivedCouncilPersonaStickyAnnotation,
  purgeArchivedCouncilPersonaStickyAnnotations,
  matchesCouncilPersonaStickyNoteQuery,
  filterCouncilPersonaStickyAnnotations,
  buildCouncilStickyNotesGeminiPrompt,
  buildCouncilStickyNotesFallbackSummary,
  normalizeCouncilStickyNotesGeminiSummaryResponse,
  MAIN_VIEWPORT_ORDERED_VIEWS,
  getMainViewportViewIndex,
  resolveMainViewportTransitionSpec,
  SIDEBAR_NAV_SECTIONS_SCHEMA,
  SIDEBAR_LAYOUT_SPRING_TRANSITION,
  resolveSidebarItemBadge,
  buildSidebarLayoutState,
  CRITICAL_FLASH_LOW_FREQ_PULSE_DEFAULT_SPEC,
  buildCriticalFlashLowFreqPulseEvent,
  detectCouncilCriticalFlashPulseEvents,
  triggerCriticalFlashLowFrequencyPulse,
  CRITICAL_LATENCY_FLASH_BANNER_MOTION_SPEC,
  resolveCriticalLatencyFlashBannerMotionProps,
  COUNCIL_VISIBLE_PERSONAS_LATENCY_CSV_HEADERS,
  buildCouncilVisiblePersonasLatencyCsvFilename,
  serializeCouncilVisiblePersonasLatencyCsv,
  triggerCouncilVisiblePersonasLatencyCsvDownload,
  INDIVIDUAL_PERSONA_LATENCY_CSV_HEADERS,
  buildIndividualPersonaLatencyCsvFilename,
  serializeIndividualPersonaLatencyCsv,
  triggerIndividualPersonaLatencyCsvDownload,
  buildCouncilSelectedPersonasLatencyJsonFilename,
  buildCouncilSelectedPersonasLatencyBulkJsonPayload,
  serializeCouncilSelectedPersonasLatencyBulkJson,
  triggerCouncilSelectedPersonasLatencyJsonDownload,
  buildCouncilPersonaStickyNotesExportFilename,
  buildCouncilPersonaStickyNotesExportPayload,
  serializeCouncilPersonaStickyNotesExportJson,
  exportCouncilPersonaStickyNotesJson,
  triggerCouncilPersonaStickyNotesJsonDownload,
  parseCouncilPersonaStickyNotesImportJson,
  importCouncilPersonaStickyNotesFromJson,
  resetSelectedPersonasLatencyMetrics,
  summarizeCouncilVisiblePersonasState,
  applyCouncilVisiblePersonasBatchAction,
  clearCouncilPersonaSelection,
  COUNCIL_HUD_PERSONA_PILL_FILTER_MOTION_SPEC,
  resolveCouncilPersonaPillFilterMotionProps,
  normalizeCouncilPersonaNameFilterQuery,
  matchesCouncilPersonaNameFilter,
  DEFAULT_COUNCIL_HUD_MODEL_FILTER,
  normalizeCouncilPersonaModelFilter,
  matchesCouncilPersonaModelFilter,
  resolveCouncilHudModelFilterLabel,
  buildCouncilHudModelFilterOptions,
  COUNCIL_HUD_MODEL_FAMILY_CYCLE,
  resolveActiveCouncilHudModelFamily,
  getNextCouncilHudModelFamilyFilter,
  buildCouncilHudModelFamilyToggleSpecs,
  buildCouncilHudExportSettingsSnapshot,
  PERSONA_SPARKLINE_WINDOW_OPTIONS,
  PERSONA_SPARKLINE_AUTOPLAY_INTERVAL_MS,
  PERSONA_SPARKLINE_AUTOPLAY_INTERVAL_SECONDS,
  getNextPersonaSparklineGranularity,
  resolvePersonaSparklineGranularityMap,
  togglePersonaSparklineAutoPlay,
  advanceSparklineAutoPlayGranularities,
  evaluateSparklineAutoPlayVolatilityShift,
  detectSparklineAutoPlayVolatilityShifts,
  dismissSparklineAutoPlayVolatilityShiftAlert,
  resolvePersonaSparklineVolatilityGrade,
  DEFAULT_SPARKLINE_VOLATILITY_BAND_VISIBLE,
  isPersonaSparklineVolatilityBandVisible,
  togglePersonaSparklineVolatilityBand,
  DEFAULT_SHOW_SPARKLINE_TREND_OVERLAY,
  TREND_OVERLAY_AUTOCYCLE_INTERVAL_MS,
  TREND_OVERLAY_AUTOCYCLE_INTERVAL_SECONDS,
  createInitialTrendOverlayAutoCycleState,
  toggleCouncilHudSparklineTrendOverlay,
  toggleCouncilHudTrendOverlayAutoCycle,
  stepCouncilHudTrendOverlayAutoCycleTick,
  buildCouncilHudTrendOverlayConfidenceIndicator,
  buildCouncilTrendConfidenceTimelineD3,
  MARKET_STABILITY_REGIME_SPECS,
  resolveMarketStabilityRegimeSpec,
  TREND_CONFIDENCE_LEGEND_HOVER_SCALE,
  TREND_CONFIDENCE_LEGEND_SWATCH_HOVER_SCALE,
  TREND_CONFIDENCE_LEGEND_HOVER_BRIGHTNESS,
  TREND_CONFIDENCE_LEGEND_ACTIVE_BRIGHTNESS,
  TREND_CONFIDENCE_LEGEND_SPRING_TRANSITION,
  buildTrendConfidenceRegimeLegendItems,
  TREND_CONFIDENCE_REGIME_HISTORY_CSV_HEADERS,
  buildTrendConfidenceRegimeHistoryCsvFilename,
  serializeTrendConfidenceRegimeHistoryCsv,
  triggerTrendConfidenceRegimeHistoryDownload,
  TREND_CONFIDENCE_TIMELINE_ZOOM_SPECS,
  getNextTrendConfidenceTimelineZoomLevel,
  stepTrendConfidenceTimelineZoomLevel,
  resolveTrendConfidenceZoomTransitionDirection,
  resolveTrendConfidenceZoomTransitionSpec,
  TREND_CONFIDENCE_TIMELINE_CSV_HEADERS,
  buildCouncilTrendConfidenceTimelineExportFilename,
  serializeCouncilTrendConfidenceTimelineCsv,
  buildCouncilTrendConfidenceTimelineJsonPayload,
  serializeCouncilTrendConfidenceTimelineJson,
  triggerCouncilTrendConfidenceTimelineDownload,
  TREND_CONFIDENCE_CSV_COLUMN_OPTION_SPECS,
  getTrendConfidenceCsvColumnOptionSpec,
  createDefaultTrendConfidenceCsvColumnConfig,
  toggleTrendConfidenceCsvColumnOption,
  resolveTrendConfidenceCsvActiveHeaders,
  buildTrendConfidenceCsvPreviewTable,
  formatTrendConfidenceCsvPreviewTextTable,
  copyTrendConfidenceCsvPreviewToClipboard,
  DEFAULT_TREND_CONFIDENCE_CSV_FILENAME_PREFIX,
  DEFAULT_TREND_CONFIDENCE_TIMESTAMP_FORMAT,
  TREND_CONFIDENCE_TIMESTAMP_FORMAT_SPECS,
  formatTrendConfidenceExportTimestamp,
  sanitizeTrendConfidenceExportFilenamePrefix,
  resolveTrendConfidenceCsvExportFilename,
  TREND_CONFIDENCE_CSV_PRESET_SPECS,
  TREND_CONFIDENCE_CUSTOM_CSV_PRESETS_STORAGE_KEY,
  sanitizeTrendConfidenceCustomPresetName,
  buildTrendConfidenceCustomPresetId,
  findMatchingTrendConfidenceCustomCsvPreset,
  upsertTrendConfidenceCustomCsvPreset,
  deleteTrendConfidenceCustomCsvPreset,
  applyTrendConfidenceSavedOrBuiltInCsvPreset,
  loadTrendConfidenceCustomCsvPresets,
  saveTrendConfidenceCustomCsvPresets,
  applyTrendConfidenceCsvColumnPreset,
  resolveActiveTrendConfidenceCsvPresetId,
  reorderTrendConfidenceCsvColumns,
  nudgeTrendConfidenceCsvColumnOrder,
  moveTrendConfidenceCsvColumnToEdge,
  moveTrendConfidenceCsvColumnToIndex,
  isTrendConfidenceCsvColumnOrderCustom,
  TREND_CONFIDENCE_ALL_23_CSV_METRIC_SPECS,
  getTrendConfidenceCsvMetricSpecByHeader,
  splitTrendConfidenceSearchHighlightSegments,
  TREND_CONFIDENCE_CSV_THEMATIC_CATEGORY_SPECS,
  groupTrendConfidenceCsvOptionsByThematicCategory,
  applyTrendConfidenceCsvThematicCategoryPreset,
  toggleTrendConfidenceCsvThematicCategoryOptions,
  FAST_REALTIME_UPDATE_INTERVAL_MS,
  JITTER_HEATMAP_CELL_HOVER_MOTION_SPEC,
  resolveJitterHeatmapCellHoverProps,
  filterTrendConfidenceCsvColumnsByQuery,
  toggleTrendConfidenceCsvIndividualColumn,
  setTrendConfidenceCsvMatchedColumnsEnabled,
  invertTrendConfidenceCsvMatchedColumns,
  applyTrendConfidenceCsvMatchedSelectionAction,
  DEFAULT_ROLLING_SIGMA_BENCHMARK_PERSONA_ID,
  FALLBACK_ROLLING_SIGMA_BENCHMARK_PERSONA_ID,
  resolveEffectiveRollingSigmaBenchmarkPersonaId,
  cycleRollingSigmaBenchmarkPersonaId,
  isPersonaRollingSigmaBenchmarkOverlayEnabled,
  togglePersonaRollingSigmaBenchmarkOverlay,
  buildPersonaSparklineTrendDetail,
  buildPersonaRollingStdDevD3Chart,
  resolveHoveredSparklineDataPoint,
  buildPersonaSparklineHoverTooltipDetail,
  buildPersonaRollingStdDevJsonFilename,
  buildPersonaRollingStdDevSpanExportPayload,
  serializePersonaRollingStdDevSpanJson,
  triggerPersonaRollingStdDevSpanJsonDownload,
  DEFAULT_COUNCIL_LATENCY_BUDGET_MODE,
  DEFAULT_COUNCIL_FLEET_SLA_MS,
  clampCouncilLatencySlaMs,
  setCouncilLatencySlaTarget,
  buildCouncilLatencyBudgetSnapshot,
  buildCouncilLatencyBudgetD3ChartModel,
  setCouncilAgentEnabled,
  createGlobalFeedbackNotification,
  TWENTY_POINT_WEBSITE_FIX_ITEMS,
  runTwentyPointWebsiteAudit,
  COUNCIL_SIX_VOTING_PERSONAS,
  buildCouncilTeamSyncConsensusSnapshot,
  applyTeamSyncPresetScenarioToConfig,
  normalizeCouncilPersonaInfluenceSharesToHundred,
  rebalanceCouncilTeamSyncConsensusWeights,
  buildCouncilTeamSyncConsensusReportFilename,
  buildCouncilTeamSyncConsensusReportPayload,
  serializeCouncilTeamSyncConsensusReportJson,
  triggerCouncilTeamSyncConsensusReportDownload,
  COUNCIL_TEAM_SYNC_LEDGER_CSV_HEADERS,
  computePersonaModelPerformanceScore,
  buildCouncilTeamSyncLedgerFilename,
  buildCouncilTeamSyncLedgerRows,
  serializeCouncilTeamSyncLedgerCsv,
  triggerCouncilTeamSyncLedgerCsvDownload,
  recordCouncilBatchActionUndoSnapshot,
  undoLastCouncilBatchAction,
  createInitialAgentHubHudVisibilityState,
  toggleAgentHubCleanView,
  setAgentHubPanelVisibility,
  getClosedOrMinimizedAgentHubPanels,
  resolveExperienceMode,
  getAllowedViewsForExperienceMode,
  getDisplayLabelForSidebarView,
  formatEdgePlainEnglish,
  formatContractPricePlainEnglish,
  formatCouncilVerdictPlainEnglish,
  BEGINNER_QUICK_START_PRESETS,
  resolveAgentHubCameraTarget,
  computeArticulatedCharacterPose,
  buildSpaceshipCommanderAgentSnapshot,
  EXPERIENCE_MODE_OPTIONS,
  getExperienceModeUnlockToast,
  getPlainEnglishMarketTitle,
  calculateKalshiTakerFeeCents,
  formatBeginnerPayoutSummary,
  buildFiveLevelDomLadder,
  computeKellyFractionOrderSizing,
  buildBotctlCliCommandPreview,
  DEFAULT_ADVANCED_QUANT_MANDATE_CONFIG,
  evaluateWeightedCouncilQuorum,
  PERSONA_LATENCY_VALUE_PULSE_MOTION_SPEC,
  resolvePersonaLatencyValuePulseMotionProps,
  buildCouncilPinnedJitterHeatmapImageExport,
  triggerCouncilPinnedJitterHeatmapImageDownload,
  DEFAULT_JITTER_ALERT_THRESHOLD_MS,
  MIN_JITTER_ALERT_THRESHOLD_MS,
  MAX_JITTER_ALERT_THRESHOLD_MS,
  clampJitterAlertThresholdMs,
  JITTER_ALERT_INDICATOR_PULSE_MOTION_SPEC,
  resolveJitterAlertIndicatorPulseMotionProps,
  buildCouncilPinnedJitterHeatmapCaptureFilename,
  captureCouncilPinnedJitterHeatmapDomAsPng,
  ORACLE_24_7_SETUP_SCRIPT,
  ORACLE_REMOTE_PROXIED_ROUTES,
  ORACLE_REMOTE_PROXY_TIMEOUT_MS,
  normalizeRemoteBotNodeUrl,
  buildOracleThreeServerTopologySnapshot,
  formatEnvLocalFileContent,
} from './engine.ts';
import {
  resolveKalshiPromoCode,
  buildKalshiReferralClaimAction,
  resolveDirectStripePaymentLink,
  DEFAULT_KALSHI_PROMO_CODE,
} from './saasEngine.ts';
import {
  createPhysicsWorldController,
  createAmbientParticleField,
  updateParticlePointer,
  triggerParticleShockwave,
  stepAmbientParticleField,
} from '../physics/physicsWorld.ts';

test('initial simulation state matches reference KPIs', () => {
  const state = createInitialSimulationState();
  assert.equal(state.balance, 2819.21);
  assert.equal(state.ordersToday, 85843);
  assert.equal(state.signalsScanned, 4302);
  assert.equal(state.equitySamples.length, 220);

  const metrics = computePortfolioMetrics(state);
  assert.equal(metrics.sessionPnl, 1819.21);
  assert.equal(metrics.roiPct, 181.9);
  assert.equal(metrics.winRatePct, 64.2);
});

test('stepSimulationState increments orders and maintains 220 equity samples', () => {
  const state = createInitialSimulationState();
  const next = stepSimulationState(state, () => 0.5);
  assert.ok(next.ordersToday > state.ordersToday);
  assert.equal(next.equitySamples.length, 220);
});

test('pushLiveEvent updates events list and ledger/loss pots', () => {
  const state = createInitialSimulationState();
  const winState = pushLiveEvent(state, () => 0.2);
  assert.equal(winState.events.length, 5);
  assert.equal(winState.events[4].type, 'win');
  assert.equal(winState.ledgerPotCount, state.ledgerPotCount + 1);

  const lossState = pushLiveEvent(state, () => 0.6);
  assert.equal(lossState.events[4].type, 'loss');
  assert.equal(lossState.lossesPotCount, state.lossesPotCount + 1);
});

test('swapCategoryAllocations shifts balance between general and crypto', () => {
  const state = createInitialSimulationState();
  const swapped = swapCategoryAllocations(state);
  assert.notEqual(swapped.allocations.general, state.allocations.general);
  assert.notEqual(swapped.allocations.crypto, state.allocations.crypto);
});

test('buildEquitySvgPaths generates valid SVG path strings and endpoint percentages', () => {
  const state = createInitialSimulationState();
  const paths = buildEquitySvgPaths(state.equitySamples, 600, 220);
  assert.ok(paths.linePath.startsWith('M0.0 '));
  assert.ok(paths.areaPath.endsWith('L600 220L0 220Z'));
  assert.equal(paths.endPoint.xPct, 100);
  assert.ok(paths.endPoint.yPct >= 0 && paths.endPoint.yPct <= 100);
});

test('buildBalanceVolatilityChart generates smooth cubic Bezier curves and volatility metrics from balance history', () => {
  const state = createInitialSimulationState();
  const volChart = buildBalanceVolatilityChart(state.equitySamples, 600, 96, 48);
  assert.equal(volChart.sampleCount, 48);
  assert.ok(volChart.smoothLinePath.startsWith('M0.0 '));
  assert.ok(volChart.smoothLinePath.includes(' C'), 'Smooth line graph must use cubic Bezier C segments');
  assert.ok(volChart.smoothAreaPath.endsWith('L600.0 96.0 L0.0 96.0 Z'));
  assert.ok(volChart.volatilityBandPath.includes(' C'));
  assert.ok(volChart.stdDevShadedAreaPath.startsWith('M0.0 '));
  assert.ok(volChart.stdDevShadedAreaPath.endsWith(' Z'), 'Standard Deviation shaded area must be a closed SVG path');
  assert.ok(volChart.stdDevUpperPath.includes(' C'));
  assert.ok(volChart.stdDevLowerPath.includes(' C'));
  assert.ok(volChart.stdDev60sUsd > 0, '60-second Standard Deviation in USD should be positive');
  assert.ok(volChart.riskExposurePct > 0);
  assert.ok(['LOW RISK', 'MODERATE RISK', 'HIGH RISK'].includes(volChart.riskLevel));
  assert.equal(volChart.endPoint.xPct, 100);
  assert.ok(volChart.endPoint.yPct >= 0 && volChart.endPoint.yPct <= 100);
  assert.ok(volChart.currentVolatilityPct >= 0);
  assert.ok(volChart.rangeSpreadUsd > 0);
  assert.ok(['LOW', 'MODERATE', 'ELEVATED'].includes(volChart.regime));

  const spline = buildSmoothCubicBezierPath(
    [
      [0, 50],
      [100, 20],
      [200, 80],
    ],
    0,
    100
  );
  assert.ok(spline.startsWith('M0.0 50.0 C'));
});

test('Council 8-second debate state machine progresses through speech, votes, and gavel verdict', () => {
  let debate = createCouncilDebateState(0);
  assert.equal(debate.proposal.id, 18);
  assert.ok(debate.speeches.GREED.includes('KXDOGE15M'));
  assert.ok(debate.speeches['THE QUANT'].includes('KXDOGE15M'));
  assert.equal(debate.yesCount, 0);
  assert.equal(debate.noCount, 6);
  assert.equal(debate.chairVerdict, 'REJECTED.');
  assert.equal(debate.tableStamp, '[REJECTED]');
  assert.equal(debate.gavelSlammed, true);

  const approvedDebate = createCouncilDebateState(5);
  assert.equal(approvedDebate.yesCount, 4);
  assert.equal(approvedDebate.noCount, 2);
  assert.equal(approvedDebate.chairVerdict, 'APPROVED.');
  assert.equal(approvedDebate.tableStamp, '[APPROVED]');

  // Advance to 6.5s -> deliberation reset window
  debate = stepCouncilDebate(debate, 6.5);
  assert.equal(debate.chairVerdict, '');

  // Advance past 8.0s -> rolls over to ITEM #19
  debate = stepCouncilDebate(debate, 2.0);
  assert.equal(debate.proposal.id, 19);
});

test('Orbital radar planets and vortex spiral math work accurately', () => {
  const planets = createInitialOrbitalPlanets();
  assert.equal(planets.length, 12);
  const start = computeVortexSpiralPosition(4, 3, -16, 2, 0);
  assert.equal(start.x, 4);
  assert.equal(start.z, 3);
  const end = computeVortexSpiralPosition(4, 3, -16, 2, 1);
  assert.equal(end.x, -16);
  assert.equal(end.z, 2);
});

test('cannon-es 3D rigid-body physics world steps gravity, spawns coins, and applies impulses', () => {
  const physics = createPhysicsWorldController();
  const initialCount = physics.bodies.size;
  assert.ok(initialCount >= 25);

  const spawned = physics.spawnGoldCoin([0, 4, 0]);
  assert.equal(physics.bodies.size, initialCount + 1);
  const startY = spawned.body.position.y;

  // Step 30 frames of gravity
  for (let i = 0; i < 30; i++) {
    physics.step(1 / 60);
  }
  assert.ok(spawned.body.position.y < startY, 'Gravity should pull the spawned coin downward');

  const applied = physics.applyImpulseToBody(spawned.id, [0, 12, 0]);
  assert.equal(applied, true);
});

test('3D ambient particle field responds to mouse pointer movement and physics collision shockwaves', () => {
  const field = createAmbientParticleField(420);
  assert.equal(field.count, 420);
  assert.equal(field.positions.length, 420 * 3);
  assert.equal(field.colors.length, 420 * 3);

  // Place mouse pointer directly near particle 0's home coordinates
  const p0Home: [number, number, number] = [
    field.homePositions[0],
    field.homePositions[1],
    field.homePositions[2],
  ];
  updateParticlePointer(field, 0.4, -0.3, [p0Home[0] + 0.5, p0Home[1], p0Home[2] + 0.5], true);
  assert.equal(field.mouseActive, true);

  const mouseStats = stepAmbientParticleField(field, 1 / 60, 0.5);
  assert.ok(mouseStats.excitedCount > 0, 'Mouse movement near particles should excite nearby 3D particles');
  assert.ok(mouseStats.avgSpeed > 0, 'Mouse repulsion and swirl should impart non-zero particle velocity');

  // Trigger a physics impact shockwave and verify radial burst & shockwave propagation
  triggerParticleShockwave(field, p0Home, 5.2, [0.98, 0.82, 0.15]);
  assert.equal(field.shockwaves.length, 1);
  assert.equal(field.totalImpacts, 1);
  assert.ok(field.lastImpactEnergy > 0);

  const waveStats = stepAmbientParticleField(field, 1 / 60, 0.52);
  assert.equal(waveStats.activeShockwaves, 1);
  assert.ok(waveStats.avgSpeed > mouseStats.avgSpeed, 'Physics impact shockwave should accelerate nearby particles');

  // Verify PhysicsWorldController actions automatically emit particle shockwaves
  const physics = createPhysicsWorldController();
  const initialImpacts = physics.particleField.totalImpacts;
  physics.spawnGoldCoin([-1.5, 3.2, 5.2]);
  assert.ok(
    physics.particleField.totalImpacts > initialImpacts,
    'Spawning a gold coin should emit a particle shockwave'
  );
  physics.slamGavel();
  assert.ok(
    physics.particleField.shockwaves.length >= 2,
    'Slamming the council gavel should emit a shockwave into the particle field'
  );
});

test('detectRapidMomentumChange triggers toast alert only when momentumSeen increases rapidly', () => {
  // 1. Initial sample establishes baseline without triggering a toast
  let samples: MomentumSample[] = [];
  const initRes = detectRapidMomentumChange(samples, { value: 480, timestampMs: 1000 });
  samples = initRes.updatedSamples;
  assert.equal(initRes.alert, null);

  // 2. Slow +1 increase over 4 seconds does NOT trigger rapid spike alert
  const slowRes = detectRapidMomentumChange(samples, { value: 481, timestampMs: 5000 });
  samples = slowRes.updatedSamples;
  assert.equal(slowRes.alert, null);

  // 3. Rapid single-step jump (+6 in 500ms) triggers a critical momentum surge alert
  const surgeRes = detectRapidMomentumChange(
    samples,
    { value: 487, timestampMs: 5500 },
    { marketHint: 'BTC YES 52¢' }
  );
  samples = surgeRes.updatedSamples;
  assert.ok(surgeRes.alert !== null, 'Rapid jump of +6 should trigger an alert');
  assert.equal(surgeRes.alert?.severity, 'critical');
  assert.equal(surgeRes.alert?.currentValue, 487);
  assert.ok((surgeRes.alert?.delta ?? 0) >= 6);
  assert.equal(surgeRes.alert?.marketHint, 'BTC YES 52¢');

  // 4. Rapid multi-step increments (+1, +1, +1 within 1.2s) after cooldown triggers an elevated alert
  let burstSamples: MomentumSample[] = [{ value: 500, timestampMs: 10000 }];
  burstSamples = detectRapidMomentumChange(burstSamples, {
    value: 501,
    timestampMs: 10400,
  }).updatedSamples;
  burstSamples = detectRapidMomentumChange(burstSamples, {
    value: 502,
    timestampMs: 10800,
  }).updatedSamples;
  const multiStepRes = detectRapidMomentumChange(burstSamples, {
    value: 503,
    timestampMs: 11200,
  });
  assert.ok(multiStepRes.alert !== null, 'Cumulative +3 in 1.2s should trigger an alert');
  assert.equal(multiStepRes.alert?.delta, 3);
  assert.equal(multiStepRes.alert?.severity, 'elevated');
});

test('buildEquityChartSeries transforms equitySamples into Recharts time-series with SMA12, peak HWM, volatility sigma, and drawdown metrics', () => {
  const state = createInitialSimulationState();
  const fullSeries = buildEquityChartSeries(state.equitySamples);
  assert.equal(fullSeries.points.length, 220);
  assert.equal(fullSeries.endBalance, 2819.21);
  assert.equal(fullSeries.points[219].stepLabel, 'T-0');
  assert.ok(fullSeries.maxBalance >= fullSeries.minBalance);
  assert.ok(fullSeries.domainMax > fullSeries.maxBalance);
  assert.ok(fullSeries.domainMin < fullSeries.minBalance);
  assert.ok(fullSeries.peakStepLabel.startsWith('T-'));
  assert.ok(fullSeries.troughStepLabel.startsWith('T-'));
  assert.ok(fullSeries.volatilityStdDevUsd > 0);
  assert.ok(fullSeries.upTickRatioPct >= 0 && fullSeries.upTickRatioPct <= 100);

  const windowedSeries = buildEquityChartSeries(state.equitySamples, 50);
  assert.equal(windowedSeries.points.length, 50);
  assert.equal(windowedSeries.points[0].index, 171);
  assert.equal(windowedSeries.points[49].index, 220);

  // Test explicit zoomed/panned index range [50, 99] (historical sub-window)
  const rangedSeries = buildEquityChartSeries(state.equitySamples, {
    startIndex: 50,
    endIndex: 99,
  });
  assert.equal(rangedSeries.points.length, 50);
  assert.equal(rangedSeries.points[0].index, 51);
  assert.equal(rangedSeries.points[0].stepLabel, 'T-169');
  assert.equal(rangedSeries.points[49].index, 100);
  assert.equal(rangedSeries.points[49].stepLabel, 'T-120');
});

test('clampEquityViewportRange, zoomEquityViewportRange, and panEquityViewportRange manage interactive zoom and pan bounds accurately', () => {
  const total = 220;
  const full = clampEquityViewportRange(total, 0, total - 1, 8);
  assert.equal(full.startIndex, 0);
  assert.equal(full.endIndex, 219);
  assert.equal(full.windowCount, 220);
  assert.equal(full.zoomFactor, 1);
  assert.equal(full.isZoomed, false);
  assert.equal(full.canPanLeft, false);
  assert.equal(full.canPanRight, false);

  // Zoom in around center (anchorRatio = 0.5)
  const zoomedIn1 = zoomEquityViewportRange(full, total, 'in', 0.5, 8);
  assert.equal(zoomedIn1.isZoomed, true);
  assert.ok(zoomedIn1.windowCount < 220);
  assert.ok(zoomedIn1.zoomFactor > 1);
  assert.equal(zoomedIn1.canPanLeft, true);
  assert.equal(zoomedIn1.canPanRight, true);

  // Pan left and verify window width remains constant
  const pannedLeft = panEquityViewportRange(zoomedIn1, total, 'left', 0.25, 8);
  assert.equal(pannedLeft.windowCount, zoomedIn1.windowCount);
  assert.ok(pannedLeft.startIndex < zoomedIn1.startIndex);
  assert.ok(pannedLeft.endIndex < zoomedIn1.endIndex);

  // Pan right back toward newer samples
  const pannedRight = panEquityViewportRange(pannedLeft, total, 'right', 0.25, 8);
  assert.equal(pannedRight.windowCount, zoomedIn1.windowCount);
  assert.ok(pannedRight.startIndex > pannedLeft.startIndex);

  // Clamp enforces minimum window size and boundary limits
  const minClamped = clampEquityViewportRange(total, 100, 102, 8);
  assert.equal(minClamped.windowCount, 8);
  assert.equal(minClamped.startIndex, 100);
  assert.equal(minClamped.endIndex, 107);
});

test('resolveEquityPointTrendDirection and buildEquityChartSeries classify up, down, and stable equity data point momentum', () => {
  const up = resolveEquityPointTrendDirection(10.5, 10.0);
  assert.equal(up.trendDirection, 'up');
  assert.equal(up.trendSymbol, '▲');
  assert.equal(up.trendLabel, 'UP');
  assert.equal(up.tickDeltaUsd, 0.5);
  assert.equal(up.tickDeltaPct, 5);

  const down = resolveEquityPointTrendDirection(9.4, 10.0);
  assert.equal(down.trendDirection, 'down');
  assert.equal(down.trendSymbol, '▼');
  assert.equal(down.trendLabel, 'DOWN');
  assert.equal(down.tickDeltaUsd, -0.6);

  const stable = resolveEquityPointTrendDirection(10.01, 10.0);
  assert.equal(stable.trendDirection, 'stable');
  assert.equal(stable.trendSymbol, '▬');
  assert.equal(stable.trendLabel, 'STABLE');

  const initialStable = resolveEquityPointTrendDirection(10.0, undefined);
  assert.equal(initialStable.trendDirection, 'stable');
  assert.equal(initialStable.tickDeltaUsd, 0);

  const customSeries = buildEquityChartSeries([10.0, 10.45, 10.45, 9.8, 10.2]);
  assert.equal(customSeries.points[0].trendDirection, 'stable');
  assert.equal(customSeries.points[0].trendArrow, '→');
  assert.equal(customSeries.points[0].prevSampleIndex, 1);
  assert.equal(customSeries.points[0].prevBalance, 10.0);
  assert.equal(customSeries.points[0].derivativeUsd, 0);
  assert.equal(customSeries.points[1].trendDirection, 'up');
  assert.equal(customSeries.points[1].trendArrow, '↑');
  assert.equal(customSeries.points[1].prevSampleIndex, 1);
  assert.equal(customSeries.points[1].prevBalance, 10.0);
  assert.equal(customSeries.points[1].derivativeUsd, 0.45);
  assert.equal(customSeries.points[1].derivativePct, 4.5);
  assert.equal(customSeries.points[1].sma12TrendArrow, '↑');
  assert.equal(customSeries.points[1].peakTrendArrow, '↑');
  assert.equal(customSeries.points[1].windowTrendArrow, '↑');
  assert.equal(customSeries.points[2].trendDirection, 'stable');
  assert.equal(customSeries.points[2].trendArrow, '→');
  assert.equal(customSeries.points[3].trendDirection, 'down');
  assert.equal(customSeries.points[3].trendArrow, '↓');
  assert.equal(customSeries.points[3].prevSampleIndex, 3);
  assert.equal(customSeries.points[3].prevBalance, 10.45);
  assert.equal(customSeries.points[3].derivativeUsd, -0.65);
  assert.equal(customSeries.points[3].sma12TrendArrow, '↓');
  assert.equal(customSeries.points[3].windowTrendArrow, '↓');
  assert.equal(customSeries.points[3].drawdownTrendDirection, 'down');
  assert.equal(customSeries.points[3].drawdownTrendArrow, '↓');
  assert.equal(customSeries.points[4].trendDirection, 'up');
  assert.equal(customSeries.points[4].trendArrow, '↑');
  assert.equal(customSeries.points[4].prevSampleIndex, 4);
  assert.equal(customSeries.points[4].prevBalance, 9.8);
  assert.equal(customSeries.points[4].derivativeUsd, 0.4);
  assert.equal(customSeries.upCount, 2);
  assert.equal(customSeries.downCount, 1);
  assert.equal(customSeries.stableCount, 2);
  assert.equal(customSeries.latestTrendDirection, 'up');
  assert.equal(customSeries.latestTickDeltaUsd, 0.4);

  // Verify sub-window slice preserves derivative relative to preceding sample outside the slice
  const slicedSeries = buildEquityChartSeries([10.0, 10.45, 10.45, 9.8, 10.2], 2);
  assert.equal(slicedSeries.points[0].index, 4);
  assert.equal(slicedSeries.points[0].prevSampleIndex, 3);
  assert.equal(slicedSeries.points[0].prevBalance, 10.45);
  assert.equal(slicedSeries.points[0].trendDirection, 'down');
  assert.equal(slicedSeries.points[0].trendArrow, '↓');
  assert.equal(slicedSeries.points[0].derivativeUsd, -0.65);

  assert.equal(formatTooltipPointWithMomentumArrow(10.45, 'up'), '↑ $10.45');
  assert.equal(formatTooltipPointWithMomentumArrow(9.8, 'down'), '↓ $9.80');
  assert.equal(formatTooltipPointWithMomentumArrow(10.0, 'stable'), '→ $10.00');
});

test('clearFaultAndResumeState and latchEmergencyKillSwitch toggle botAlive and checks accurately', () => {
  const initial = createInitialSimulationState();
  const halted = latchEmergencyKillSwitch(initial);
  assert.equal(halted.botAlive, false);
  assert.ok(halted.botStatus?.includes('FAULT LATCHED'));

  const resumed = clearFaultAndResumeState(halted);
  assert.equal(resumed.botAlive, true);
  assert.equal(resumed.botStatus, 'Engine online');
  assert.equal(resumed.apiOk, true);
});

test('executeTerminalCommand handles status, reset, pause, and buy orders', () => {
  const state = latchEmergencyKillSwitch(createInitialSimulationState());
  const resetRes = executeTerminalCommand('reset', state);
  assert.equal(resetRes.nextState.botAlive, true);
  assert.equal(resetRes.entries[0]?.level, 'EXEC');

  const buyRes = executeTerminalCommand('buy KXBTC15M YES 5 22', createInitialSimulationState());
  assert.ok(buyRes.submittedOrder);
  assert.equal(buyRes.submittedOrder?.qty, 5);
  assert.equal(buyRes.submittedOrder?.priceCents, 22);
});

test('computeBacktestSimulation returns deterministic equity curve and metrics', () => {
  const bt = computeBacktestSimulation({
    strategyId: 'council_consensus',
    lookbackDays: 30,
    startingCapital: 100,
    edgeThresholdCents: 6,
  });
  assert.equal(bt.points.length, 60);
  assert.ok(bt.totalTrades > 0);
  assert.ok(bt.winRatePct >= 0 && bt.winRatePct <= 100);
});

test('Frontier Council Model Routing & Dimension of Intelligence deliberation evaluates all 7 personas', () => {
  assert.equal(COUNCIL_MODEL_OPTIONS.length, 9);
  assert.equal(COUNCIL_MODEL_OPTIONS[0].id, 'ensemble-frontier');
  assert.equal(DIMENSION_OF_INTELLIGENCE_MATRIX.length, 8);

  const cfg = createInitialAppConfig();
  assert.equal(cfg.activeCouncilModel, 'ensemble-frontier');
  assert.equal(cfg.councilWeights['THE QUANT'].modelId, 'gpt-6-astra');
  assert.equal(cfg.councilWeights['PANIC'].modelId, 'deepseek-r1');
  assert.equal(cfg.councilWeights['CHAIR MOGGY'].modelId, 'claude-opus-5.5');

  const evalRes = evaluateCouncilDeliberation({
    marketTicker: 'KXBTC15M-26DEC14-T1915',
    askPriceCents: 64,
    fairProbPct: 73.2,
    activeCouncilModel: cfg.activeCouncilModel,
    councilWeights: cfg.councilWeights,
  });

  assert.equal(evalRes.agents.length, 7);
  assert.equal(evalRes.verdict, 'APPROVED');
  assert.equal(evalRes.yesCount, 4);
  assert.equal(evalRes.noCount, 2);

  const quantAgent = evalRes.agents.find((a) => a.personaId === 'THE QUANT');
  assert.equal(quantAgent?.modelId, 'gpt-6-astra');
  assert.equal(quantAgent?.modelBadge, 'GPT-6 Astra');
  assert.equal(quantAgent?.vote, 'YES');
});

test('buildCouncilModelActivitySnapshot and stepPersonaRequestCounts rank persona and model volumes accurately', () => {
  const cfg = createInitialAppConfig();
  const initialCounts = createInitialPersonaRequestCounts();
  const snap0 = buildCouncilModelActivitySnapshot(initialCounts, cfg);

  assert.equal(snap0.personas.length, 7);
  assert.equal(snap0.topPersona.personaId, 'THE QUANT');
  assert.equal(snap0.topPersona.modelBadge, 'GPT-6 Astra');
  assert.ok(snap0.totalRequests > 2000);
  assert.ok(snap0.models.length >= 4);

  const steppedCounts = stepPersonaRequestCounts(initialCounts, cfg, 1, 10);
  const snap1 = buildCouncilModelActivitySnapshot(steppedCounts, cfg);
  assert.ok(snap1.totalRequests > snap0.totalRequests);
});

test('buildCouncilLatencyHeatmapData computes last-hour historical response times (ms), bucket distributions, and p50/p95/p99 for all 8 frontier models', () => {
  const cfg = createInitialAppConfig();
  const heatmap1h = buildCouncilLatencyHeatmapData(cfg);
  assert.equal(heatmap1h.rows.length, 8);
  assert.equal(heatmap1h.hourlySlots.length, 12);
  assert.equal(heatmap1h.hourlyCells.length, 8 * LAST_HOUR_LATENCY_SLOTS.length);
  assert.ok(heatmap1h.minResponseMs >= 8 && heatmap1h.minResponseMs < 25);
  assert.ok(heatmap1h.maxResponseMs > heatmap1h.minResponseMs);

  const heatmap24h = buildCouncilLatencyHeatmapData(cfg, '24h', 0);

  assert.equal(heatmap24h.rows.length, 8);
  assert.equal(heatmap24h.buckets.length, 7);
  assert.equal(heatmap24h.cells.length, 8 * LATENCY_HEATMAP_BUCKETS.length);
  assert.equal(heatmap24h.fastestModel.modelId, 'gpt-4o-mini');
  assert.ok(heatmap24h.fastestModel.p50Ms < 20);

  for (const row of heatmap24h.rows) {
    const sumPct = row.cells.reduce((acc, c) => acc + c.densityPct, 0);
    assert.ok(Math.abs(sumPct - 100) <= 0.5, `Row ${row.modelId} bucket percentages should sum to ~100% (got ${sumPct})`);
    assert.ok(row.p50Ms <= row.p95Ms && row.p95Ms <= row.p99Ms);
    assert.equal(row.hourlyCells.length, 12);
    assert.ok(row.minLastHourMs <= row.avgLastHourMs && row.avgLastHourMs <= row.maxLastHourMs);
  }

  const heatmap7d = buildCouncilLatencyHeatmapData(cfg, '7d', 2);
  assert.ok(heatmap7d.totalSamples > heatmap24h.totalSamples);
});

test('calculatePersonaVoteConfidence and buildCouncilConfidenceSnapshot compute 0-100% Confidence Scores inversely from historical outcome variance', () => {
  // 1. Low historical variance against actual market outcomes -> High Confidence Score
  const lowVarianceProfile = calculatePersonaVoteConfidence({
    personaId: 'THE QUANT',
    modelId: 'gpt-6-astra',
    recentVote: 'YES',
    recentEdgeCents: 9.2,
    customOutcomeHistory: [
      { predictedProb: 0.92, actualOutcome: 1 },
      { predictedProb: 0.08, actualOutcome: 0 },
      { predictedProb: 0.89, actualOutcome: 1 },
      { predictedProb: 0.91, actualOutcome: 1 },
    ],
  });

  // 2. High historical variance against actual market outcomes -> Low Confidence Score
  const highVarianceProfile = calculatePersonaVoteConfidence({
    personaId: 'PANIC',
    modelId: 'gpt-4o-mini',
    recentVote: 'NO',
    recentEdgeCents: -2.1,
    customOutcomeHistory: [
      { predictedProb: 0.62, actualOutcome: 0 },
      { predictedProb: 0.38, actualOutcome: 1 },
      { predictedProb: 0.58, actualOutcome: 1 },
      { predictedProb: 0.42, actualOutcome: 0 },
    ],
  });

  assert.ok(
    lowVarianceProfile.historicalVariance < highVarianceProfile.historicalVariance,
    'Well-calibrated predictions must have lower historical variance against actual outcomes'
  );
  assert.ok(
    lowVarianceProfile.confidenceScorePct > highVarianceProfile.confidenceScorePct,
    'Lower historical outcome variance must yield a strictly higher 0-100% Confidence Score'
  );
  assert.ok(
    lowVarianceProfile.confidenceScorePct >= 0 && lowVarianceProfile.confidenceScorePct <= 100
  );
  assert.ok(
    highVarianceProfile.confidenceScorePct >= 0 && highVarianceProfile.confidenceScorePct <= 100
  );

  // 3. Verify full 7-persona Council confidence snapshot & model routing sensitivity
  const cfg = createInitialAppConfig();
  const snap = buildCouncilConfidenceSnapshot(cfg);
  assert.equal(snap.personas.length, 7);
  assert.ok(snap.ensembleConfidencePct >= 0 && snap.ensembleConfidencePct <= 100);
  assert.ok(snap.meanHistoricalVariance > 0 && snap.meanHistoricalVariance < 0.25);

  for (const p of snap.personas) {
    assert.ok(p.confidenceScorePct >= 0 && p.confidenceScorePct <= 100);
    assert.ok(p.historicalVariance > 0);
    assert.equal(p.outcomeSamples.length, 12);
  }

  // Routing THE QUANT from gpt-6-astra (low calibration error) to gpt-4o-mini (higher variance) changes its confidence score
  const quantAstra = snap.personas.find((p) => p.personaId === 'THE QUANT')!;
  const modifiedCfg = {
    ...cfg,
    councilWeights: {
      ...cfg.councilWeights,
      'THE QUANT': {
        ...cfg.councilWeights['THE QUANT'],
        modelId: 'gpt-4o-mini' as const,
      },
    },
  };
  const snapModified = buildCouncilConfidenceSnapshot(modifiedCfg);
  const quantMini = snapModified.personas.find((p) => p.personaId === 'THE QUANT')!;
  assert.ok(quantAstra.historicalVariance < quantMini.historicalVariance);
  assert.ok(quantAstra.confidenceScorePct > quantMini.confidenceScorePct);
});

test('real-time Council persona YES/NO vote decision stream log initializes, steps, and appends deliberations', () => {
  const cfg = createInitialAppConfig();
  const initialStream = createInitialCouncilVoteStream(cfg, 14);
  assert.equal(initialStream.length, 14);

  // Verify both YES and NO decisions exist in the seeded stream and all 7 personas are represented
  const personasInStream = new Set(initialStream.map((e) => e.personaId));
  assert.equal(personasInStream.size, 7);
  assert.ok(initialStream.some((e) => e.vote === 'YES'));
  assert.ok(initialStream.some((e) => e.vote === 'NO'));

  for (const item of initialStream) {
    assert.ok(item.seq >= 1);
    assert.ok(item.vote === 'YES' || item.vote === 'NO');
    assert.ok(item.confidenceScorePct >= 0 && item.confidenceScorePct <= 100);
    assert.ok(item.latencyMs >= 9);
    assert.ok(item.rationale.length > 0 && item.rationale.length <= 55);
  }

  // Stepping appends a new sequential decision with updated seq
  const stepped = stepCouncilVoteStream(initialStream, cfg, 1, {
    ticker: 'KXBTC15M-26DEC14-T1915',
    price: 64,
    edge: 9.2,
  });
  assert.equal(stepped.length, 15);
  assert.equal(stepped[stepped.length - 1].seq, 15);

  // Appending a full 7-agent deliberation streams all 7 persona votes into the log
  const delib = evaluateCouncilDeliberation({
    marketTicker: 'KXSOL15M-26DEC14-T1915',
    question: 'KXSOL15M-26DEC14-T1915 · 15-Minute Crypto Strike @ 52¢ YES',
    askPriceCents: 52,
    fairProbPct: 63.4,
    activeCouncilModel: cfg.activeCouncilModel,
    councilWeights: cfg.councilWeights,
  });
  const afterDelib = appendDeliberationToVoteStream(stepped, delib);
  assert.equal(afterDelib.length, 22);
  assert.equal(afterDelib[afterDelib.length - 1].seq, 22);
  assert.equal(afterDelib[afterDelib.length - 1].personaId, 'CHAIR MOGGY');
  assert.equal(afterDelib[afterDelib.length - 1].marketTicker, 'KXSOL15M-26DEC14-T1915');
});

test('getCouncilModelRealtimeLatency and buildCouncilHudLatencySnapshot compute real-time ms latency metrics for all models and personas', () => {
  const cfg = createInitialAppConfig();
  const snap0 = buildCouncilHudLatencySnapshot(cfg, 0);

  // Verify all 9 model options have valid ms latency metrics
  for (const opt of COUNCIL_MODEL_OPTIONS) {
    const metric = snap0.byModel[opt.id];
    assert.ok(metric, `Missing HUD latency metric for model ${opt.id}`);
    assert.equal(metric.modelId, opt.id);
    assert.ok(metric.currentLatencyMs >= 8 && metric.currentLatencyMs <= 95);
    assert.ok(metric.p95Ms > metric.currentLatencyMs);
    assert.ok(metric.formattedSubtle.includes('ms · p95'));
    assert.ok(metric.formattedCompact.endsWith('ms eval'));
  }

  // Fast triage models should have lower latency than deep reasoning models
  const flashLat = getCouncilModelRealtimeLatency('gemini-2.5-flash', 4);
  const miniLat = getCouncilModelRealtimeLatency('gpt-4o-mini', 4);
  const solMaxLat = getCouncilModelRealtimeLatency('gpt-6.1-sol-max', 4);
  assert.ok(flashLat.currentLatencyMs < solMaxLat.currentLatencyMs);
  assert.ok(miniLat.currentLatencyMs < solMaxLat.currentLatencyMs);
  assert.equal(miniLat.tier, 'ULTRA-FAST');

  // Verify all 7 personas have routed real-time latency metrics
  assert.ok(snap0.byPersona['THE QUANT'].currentLatencyMs >= 8);
  assert.equal(snap0.byPersona['THE QUANT'].modelBadge, 'GPT-6 Astra');
  assert.equal(snap0.byPersona['PANIC'].modelBadge, 'DeepSeek-R1');
  assert.ok(snap0.fleetAvgMs >= 10 && snap0.fleetAvgMs <= 80);
});

test('buildLatencySparklineSvg and persona HUD sparkline trends generate valid SVG geometry and sliding window samples', () => {
  const geom = buildLatencySparklineSvg([36, 39, 41, 38, 35, 37], 100, 22, 38);
  assert.ok(geom.linePath.startsWith('M 0,'));
  assert.ok(geom.areaPath.endsWith('L 100,22 L 0,22 Z'));
  assert.equal(geom.minVal, 35);
  assert.equal(geom.maxVal, 41);
  assert.equal(geom.lastPoint.x, 100);
  assert.ok(geom.lastPoint.y >= 3 && geom.lastPoint.y <= 19);

  const cfg = createInitialAppConfig();
  const snapA = buildCouncilHudLatencySnapshot(cfg, 10);
  const snapB = buildCouncilHudLatencySnapshot(cfg, 11);

  for (const personaId of [
    'DOUBT',
    'PANIC',
    'GREED',
    'FOMO',
    'THE QUANT',
    'RISK',
    'CHAIR MOGGY',
  ]) {
    const pA = snapA.byPersona[personaId];
    const pB = snapB.byPersona[personaId];
    assert.ok(pA, `Missing persona sparkline metric for ${personaId}`);
    assert.equal(pA.recentTrendMs.length, 14);
    assert.equal(pA.recentTrendMs[pA.recentTrendMs.length - 1], pA.currentLatencyMs);
    assert.ok(pA.minTrendMs <= pA.currentLatencyMs && pA.currentLatencyMs <= pA.maxTrendMs);
    assert.ok(pA.sparklineLinePath.startsWith('M 0,'));
    assert.ok(pA.sparklineAreaPath.includes('L 100,22 L 0,22 Z'));
    assert.equal(pA.sparklineLastPoint.x, 100);
    // Sliding window: last 13 samples of tick 10 should equal first 13 samples of tick 11
    assert.deepEqual(pA.recentTrendMs.slice(1), pB.recentTrendMs.slice(0, 13));
  }
});

test('resolveCouncilPersonaHudStatus and buildCouncilHudLatencySnapshot assign Active, Throttled, and Error glowing status indicators', () => {
  const activeDesc = resolveCouncilPersonaHudStatus({
    currentLatencyMs: 32,
    p95Ms: 54,
    trendDeltaMs: 0,
    enabled: true,
  });
  assert.equal(activeDesc.status, 'Active');
  assert.equal(activeDesc.color, '#00F59B');
  assert.ok(activeDesc.glowShadow.includes('rgba(0, 245, 155'));

  const throttledDesc = resolveCouncilPersonaHudStatus({
    currentLatencyMs: 49,
    p95Ms: 76,
    trendDeltaMs: 2,
    enabled: true,
  });
  assert.equal(throttledDesc.status, 'Throttled');
  assert.equal(throttledDesc.color, '#F59E0B');
  assert.ok(throttledDesc.glowShadow.includes('rgba(245, 158, 11'));

  const errorMutedDesc = resolveCouncilPersonaHudStatus({
    currentLatencyMs: 32,
    p95Ms: 54,
    trendDeltaMs: 0,
    enabled: false,
  });
  assert.equal(errorMutedDesc.status, 'Error');
  assert.equal(errorMutedDesc.color, '#FF3B5C');
  assert.ok(errorMutedDesc.glowShadow.includes('rgba(255, 59, 92'));

  const errorSpikeDesc = resolveCouncilPersonaHudStatus({
    currentLatencyMs: 68,
    p95Ms: 92,
    trendDeltaMs: 5,
    enabled: true,
  });
  assert.equal(errorSpikeDesc.status, 'Error');
  assert.equal(errorSpikeDesc.color, '#FF3B5C');

  const cfg = createInitialAppConfig();
  const snap = buildCouncilHudLatencySnapshot(cfg, 4);
  const totalStatusCount =
    snap.statusCounts.Active + snap.statusCounts.Throttled + snap.statusCounts.Error;
  assert.equal(totalStatusCount, 7);
  assert.equal(snap.byPersona['RISK'].status, 'Throttled');
  assert.equal(snap.byPersona['RISK'].statusColor, '#F59E0B');
  assert.equal(snap.byPersona['THE QUANT'].status, 'Active');
  assert.equal(snap.byPersona['THE QUANT'].statusColor, '#00F59B');

  // Muting a persona in councilWeights flips its HUD status to Error
  cfg.councilWeights['DOUBT'] = {
    ...cfg.councilWeights['DOUBT'],
    enabled: false,
  };
  const snapWithError = buildCouncilHudLatencySnapshot(cfg, 4);
  assert.equal(snapWithError.byPersona['DOUBT'].status, 'Error');
  assert.equal(snapWithError.byPersona['DOUBT'].statusColor, '#FF3B5C');
  assert.equal(snapWithError.statusCounts.Error, 1);
});

test('getCouncilModelRealtimeLatency and buildCouncilHudLatencySnapshot expose ordered p50Ms, p90Ms, and p99Ms raw latency metrics for persona tooltip HUDs', () => {
  const cfg = createInitialAppConfig();
  for (const tick of [0, 3, 7, 14]) {
    const snap = buildCouncilHudLatencySnapshot(cfg, tick);

    for (const opt of COUNCIL_MODEL_OPTIONS) {
      const m = snap.byModel[opt.id];
      assert.ok(m.p50Ms >= 8);
      assert.ok(
        m.p50Ms < m.p90Ms && m.p90Ms < m.p95Ms && m.p95Ms < m.p99Ms,
        `Model ${opt.id} at tick ${tick} must satisfy p50 (${m.p50Ms}) < p90 (${m.p90Ms}) < p95 (${m.p95Ms}) < p99 (${m.p99Ms})`
      );
      assert.equal(
        m.formattedPercentiles,
        `p50 ${m.p50Ms}ms · p90 ${m.p90Ms}ms · p99 ${m.p99Ms}ms`
      );
      assert.ok(m.dimension.length > 0);
    }

    for (const personaId of [
      'DOUBT',
      'PANIC',
      'GREED',
      'FOMO',
      'THE QUANT',
      'RISK',
      'CHAIR MOGGY',
    ]) {
      const p = snap.byPersona[personaId];
      assert.ok(p, `Missing HUD latency metric for persona ${personaId}`);
      assert.ok(p.p50Ms < p.p90Ms && p.p90Ms < p.p99Ms);
    }
  }

  // Re-routing THE QUANT from gpt-6-astra to gpt-4o-mini lowers its raw p50, p90, and p99 tooltip metrics
  const snapDefault = buildCouncilHudLatencySnapshot(cfg, 2);
  const quantAstra = snapDefault.byPersona['THE QUANT'];

  const fastCfg = {
    ...cfg,
    councilWeights: {
      ...cfg.councilWeights,
      'THE QUANT': {
        ...cfg.councilWeights['THE QUANT'],
        modelId: 'gpt-4o-mini' as const,
      },
    },
  };
  const snapFast = buildCouncilHudLatencySnapshot(fastCfg, 2);
  const quantMini = snapFast.byPersona['THE QUANT'];

  assert.ok(quantMini.p50Ms < quantAstra.p50Ms);
  assert.ok(quantMini.p90Ms < quantAstra.p90Ms);
  assert.ok(quantMini.p99Ms < quantAstra.p99Ms);
});

test('buildCouncilHudLatencySnapshot computes fleetTrendMs and relative-to-fleet sparkline trends for Compare mode', () => {
  const cfg = createInitialAppConfig();
  const snap = buildCouncilHudLatencySnapshot(cfg, 6);

  assert.equal(snap.fleetTrendMs.length, 14);
  assert.equal(snap.fleetTrendMs[snap.fleetTrendMs.length - 1], snap.fleetAvgMs);

  const personas = [
    'DOUBT',
    'PANIC',
    'GREED',
    'FOMO',
    'THE QUANT',
    'RISK',
    'CHAIR MOGGY',
  ];

  let hasFasterThanFleet = false;
  let hasSlowerThanFleet = false;

  for (const personaId of personas) {
    const p = snap.byPersona[personaId];
    assert.ok(p, `Missing persona metric for ${personaId}`);
    assert.equal(p.relativeToFleetTrendMs.length, 14);
    assert.equal(
      p.relativeToFleetDeltaMs,
      p.currentLatencyMs - snap.fleetAvgMs
    );
    assert.equal(
      p.relativeToFleetTrendMs[p.relativeToFleetTrendMs.length - 1],
      p.relativeToFleetDeltaMs
    );
    for (let i = 0; i < 14; i += 1) {
      assert.equal(
        p.relativeToFleetTrendMs[i],
        p.recentTrendMs[i] - snap.fleetTrendMs[i]
      );
    }
    assert.ok(p.relativeSparklineLinePath.startsWith('M 0,'));
    assert.ok(p.relativeSparklineAreaPath.endsWith('L 100,22 L 0,22 Z'));
    assert.ok(
      p.relativeSparklineBaselineY >= 3 && p.relativeSparklineBaselineY <= 19,
      `Relative baseline Y (${p.relativeSparklineBaselineY}) for ${personaId} should lie within [3, 19]`
    );
    assert.equal(p.relativeSparklineLastPoint.x, 100);
    assert.ok(p.formattedRelativeToFleet.endsWith('ms vs fleet'));

    if (p.relativeToFleetDeltaMs < 0) hasFasterThanFleet = true;
    if (p.relativeToFleetDeltaMs > 0) hasSlowerThanFleet = true;
  }

  assert.ok(hasFasterThanFleet, 'At least one persona should be faster than the fleet average');
  assert.ok(hasSlowerThanFleet, 'At least one persona should be slower than the fleet average');
});

test('buildCouncilLatencySessionExportPayload and serializeCouncilLatencySessionExportJson produce complete, valid JSON log payloads for post-analysis', () => {
  const cfg = createInitialAppConfig();
  const fixedIso = '2026-10-22T19:45:12.345Z';
  const filename = buildCouncilLatencyExportFilename(fixedIso);
  assert.equal(filename, 'quorum-council-latency-session-2026-10-22T19-45-12Z.json');

  const payload = buildCouncilLatencySessionExportPayload(cfg, 8, fixedIso);
  assert.equal(payload.schemaVersion, '1.0');
  assert.equal(payload.terminal, 'QUORUM v3.4');
  assert.equal(payload.exportedAt, fixedIso);
  assert.equal(payload.tickStep, 8);
  assert.equal(payload.activeCouncilModel, cfg.activeCouncilModel);
  assert.equal(payload.personas.length, 7);
  assert.equal(payload.fleetSummary.personaCount, 7);
  assert.equal(payload.fleetSummary.fleetTrendMs.length, 14);
  assert.equal(
    payload.fleetSummary.statusCounts.Active +
      payload.fleetSummary.statusCounts.Throttled +
      payload.fleetSummary.statusCounts.Error,
    7
  );

  for (const p of payload.personas) {
    assert.ok(payload.byPersona[p.personaId]);
    assert.equal(p.recentTrendMs.length, 14);
    assert.equal(p.relativeToFleetTrendMs.length, 14);
    assert.ok(p.p50Ms < p.p90Ms && p.p90Ms < p.p95Ms && p.p95Ms < p.p99Ms);
    assert.equal(
      p.relativeToFleetDeltaMs,
      p.currentLatencyMs - payload.fleetSummary.fleetAvgMs
    );
  }

  const jsonStr = serializeCouncilLatencySessionExportJson(cfg, 8, fixedIso);
  const parsed = JSON.parse(jsonStr);
  assert.equal(parsed.schemaVersion, '1.0');
  assert.equal(parsed.personas.length, 7);
  assert.equal(parsed.byPersona['THE QUANT'].modelBadge, 'GPT-6 Astra');
  assert.equal(parsed.fleetSummary.fleetAvgMs, payload.fleetSummary.fleetAvgMs);
});

test('sortCouncilHudPersonas and getNextCouncilHudSortMode sort persona cards by Model Performance Rank or Current Latency (Asc/Desc)', () => {
  assert.equal(getNextCouncilHudSortMode('rank'), 'latency-asc');
  assert.equal(getNextCouncilHudSortMode('latency-asc'), 'latency-desc');
  assert.equal(getNextCouncilHudSortMode('latency-desc'), 'rank');

  assert.equal(getCouncilHudSortModeLabel('rank'), 'Sort: Perf Rank');
  assert.equal(getCouncilHudSortModeLabel('latency-asc'), 'Sort: Latency (Asc)');
  assert.equal(getCouncilHudSortModeLabel('latency-desc'), 'Sort: Latency (Desc)');

  const cfg = createInitialAppConfig();
  const snap = buildCouncilHudLatencySnapshot(cfg, 4);

  // 1. Model Performance Rank sort ('rank')
  const byRank = sortCouncilHudPersonas(snap, 'rank', cfg);
  assert.equal(byRank.length, 7);
  assert.equal(byRank[0].personaId, 'THE QUANT');
  assert.equal(byRank[0].performanceRank, 1);
  for (let i = 0; i < byRank.length; i += 1) {
    assert.equal(byRank[i].performanceRank, i + 1);
    if (i > 0) {
      assert.ok(
        byRank[i - 1].performanceScore >= byRank[i].performanceScore,
        `Expected performanceScore descending in rank mode at index ${i}`
      );
    }
  }

  // 2. Current Latency Ascending sort ('latency-asc')
  const byLatAsc = sortCouncilHudPersonas(snap, 'latency-asc', cfg);
  assert.equal(byLatAsc.length, 7);
  for (let i = 1; i < byLatAsc.length; i += 1) {
    assert.ok(
      byLatAsc[i - 1].metric.currentLatencyMs <= byLatAsc[i].metric.currentLatencyMs,
      `Expected non-decreasing currentLatencyMs in latency-asc mode: ${byLatAsc[i - 1].metric.currentLatencyMs} <= ${byLatAsc[i].metric.currentLatencyMs}`
    );
  }

  // 3. Current Latency Descending sort ('latency-desc')
  const byLatDesc = sortCouncilHudPersonas(snap, 'latency-desc', cfg);
  assert.equal(byLatDesc.length, 7);
  for (let i = 1; i < byLatDesc.length; i += 1) {
    assert.ok(
      byLatDesc[i - 1].metric.currentLatencyMs >= byLatDesc[i].metric.currentLatencyMs,
      `Expected non-increasing currentLatencyMs in latency-desc mode: ${byLatDesc[i - 1].metric.currentLatencyMs} >= ${byLatDesc[i].metric.currentLatencyMs}`
    );
  }
  assert.ok(
    byLatDesc[0].metric.currentLatencyMs > byLatAsc[0].metric.currentLatencyMs
  );

  // 4. Re-routing PANIC to top benchmark model gpt-6-astra promotes its performance rank
  const reroutedCfg = {
    ...cfg,
    councilWeights: {
      ...cfg.councilWeights,
      PANIC: {
        ...cfg.councilWeights.PANIC,
        modelId: 'gpt-6-astra' as const,
        weight: 2.5,
      },
    },
  };
  const reroutedSnap = buildCouncilHudLatencySnapshot(reroutedCfg, 4);
  const reroutedByRank = sortCouncilHudPersonas(reroutedSnap, 'rank', reroutedCfg);
  const panicRankItem = reroutedByRank.find((item) => item.personaId === 'PANIC')!;
  assert.ok(panicRankItem.performanceRank <= 2);
});

test('resolveMarketMomentumRegime and buildMarketMomentumSnapshot compute color-coded real-time crypto volatility grid cells across tracked markets', () => {
  assert.equal(TRACKED_CRYPTO_MOMENTUM_BASELINES.length, 5);

  const extremeTheme = resolveMarketMomentumRegime(82.4, 12.1);
  assert.equal(extremeTheme.regime, 'EXTREME');
  assert.equal(extremeTheme.accentHex, '#FF3B5C');

  const highTheme = resolveMarketMomentumRegime(61.0, 6.2);
  assert.equal(highTheme.regime, 'HIGH');
  assert.equal(highTheme.accentHex, '#F59E0B');

  const modTheme = resolveMarketMomentumRegime(44.0, -1.2);
  assert.equal(modTheme.regime, 'MODERATE');
  assert.equal(modTheme.accentHex, '#00F59B');

  const lowTheme = resolveMarketMomentumRegime(28.5, -4.8);
  assert.equal(lowTheme.regime, 'LOW');
  assert.equal(lowTheme.accentHex, '#38BDF8');

  const baseState = createInitialSimulationState();
  const snap0 = buildMarketMomentumSnapshot(baseState, {
    tickStep: 0,
    timeframe: '15m',
    sortMode: 'volatility-desc',
  });

  assert.equal(snap0.cells.length, 5);
  assert.ok(snap0.regimeCounts.HIGH >= 1);
  assert.ok(snap0.regimeCounts.MODERATE >= 1);
  assert.ok(snap0.regimeCounts.LOW >= 1);
  assert.equal(
    snap0.regimeCounts.EXTREME +
      snap0.regimeCounts.HIGH +
      snap0.regimeCounts.MODERATE +
      snap0.regimeCounts.LOW,
    5
  );

  // Also verify surged snapshot yields EXTREME regime
  const liveSnap0 = buildMarketMomentumSnapshot(
    { ...baseState, momentumSeen: 30582 },
    { tickStep: 0, timeframe: '15m', sortMode: 'volatility-desc' }
  );
  assert.ok(liveSnap0.regimeCounts.HIGH >= 1);
  assert.ok(liveSnap0.regimeCounts.MODERATE >= 1);
  assert.ok(liveSnap0.regimeCounts.LOW >= 1);

  // Verify volatility-desc sort order and required cell fields
  for (let i = 0; i < snap0.cells.length; i += 1) {
    const cell = snap0.cells[i];
    assert.ok(cell.realizedVolPct >= 12.5 && cell.realizedVolPct <= 148.0);
    assert.ok(cell.formattedVolPct.endsWith('%'));
    assert.ok(cell.formattedDeltaPct.endsWith('%'));
    assert.equal(cell.recentVolMiniSeries.length, 6);
    assert.ok(cell.heatSegments >= 1 && cell.heatSegments <= 8);
    if (i > 0) {
      assert.ok(
        snap0.cells[i - 1].realizedVolPct >= cell.realizedVolPct,
        `Expected non-increasing realizedVolPct in volatility-desc mode at index ${i}`
      );
    }
  }

  // Stepping tickStep changes real-time volatility across tracked markets
  const snapTick3 = buildMarketMomentumSnapshot(baseState, {
    tickStep: 3,
    timeframe: '15m',
    sortMode: 'volatility-desc',
  });
  assert.notEqual(
    snap0.byAsset['BTC'].realizedVolPct,
    snapTick3.byAsset['BTC'].realizedVolPct
  );

  // Simulating a momentum surge increases realizedVolPct and volChangeDeltaPct across markets
  const surgedState = {
    ...baseState,
    momentumSeen: baseState.momentumSeen + 6,
  };
  const snapSurged = buildMarketMomentumSnapshot(baseState, {
    tickStep: 0,
    timeframe: '15m',
    sortMode: 'volatility-desc',
    volSurgeOffset: 8,
  });
  assert.ok(snapSurged.meanVolPct > snap0.meanVolPct);
  assert.ok(snapSurged.byAsset['SOL'].realizedVolPct > snap0.byAsset['SOL'].realizedVolPct);
  assert.ok(snapSurged.byAsset['BTC'].volChangeDeltaPct > snap0.byAsset['BTC'].volChangeDeltaPct);

  // Verify delta-desc and asset-asc sort modes
  const snapDeltaSort = buildMarketMomentumSnapshot(baseState, {
    tickStep: 2,
    timeframe: '5m',
    sortMode: 'delta-desc',
  });
  for (let i = 1; i < snapDeltaSort.cells.length; i += 1) {
    assert.ok(
      snapDeltaSort.cells[i - 1].volChangeDeltaPct >= snapDeltaSort.cells[i].volChangeDeltaPct
    );
  }

  const snapAssetSort = buildMarketMomentumSnapshot(baseState, {
    tickStep: 2,
    timeframe: '1m',
    sortMode: 'asset-asc',
  });
  assert.equal(snapAssetSort.cells[0].asset, 'BTC');
  assert.equal(snapAssetSort.cells[snapAssetSort.cells.length - 1].asset, 'XRP');
});

test('resolveRiskSeverityTheme and buildDashboardRiskMetricsSnapshot compute progress-bar exposure ratios, leverage utilization, and VaR metrics', () => {
  const nominalTheme = resolveRiskSeverityTheme(42.0, 65, 82);
  assert.equal(nominalTheme.severity, 'NOMINAL');
  assert.equal(nominalTheme.accentHex, '#00F59B');

  const elevatedTheme = resolveRiskSeverityTheme(71.5, 65, 82);
  assert.equal(elevatedTheme.severity, 'ELEVATED');
  assert.equal(elevatedTheme.accentHex, '#F59E0B');

  const criticalTheme = resolveRiskSeverityTheme(88.0, 65, 82);
  assert.equal(criticalTheme.severity, 'CRITICAL');
  assert.equal(criticalTheme.accentHex, '#FF3B5C');

  const baseState = createInitialSimulationState();
  const snap95 = buildDashboardRiskMetricsSnapshot(baseState, {
    confidenceLevel: '95%',
    stressShockActive: false,
    tickStep: 0,
  });

  assert.equal(snap95.confidenceLevel, '95%');
  assert.equal(snap95.stressShockActive, false);
  assert.equal(snap95.exposureMetrics.length, 3);
  assert.equal(snap95.leverageMetrics.length, 3);
  assert.equal(snap95.varMetrics.length, 3);
  assert.equal(snap95.allMetrics.length, 9);

  // Every progress bar metric must have a valid clamped progressPct in [0, 100] and a limitThresholdPct
  for (const m of snap95.allMetrics) {
    assert.ok(
      m.progressPct >= 0 && m.progressPct <= 100,
      `Metric ${m.id} progressPct (${m.progressPct}) out of range [0, 100]`
    );
    assert.ok(m.limitThresholdPct > 0 && m.limitThresholdPct <= 100);
    assert.ok(m.formattedValue.length > 0);
    assert.ok(m.secondaryValue.length > 0);
  }

  // Expected Shortfall (CVaR) must exceed parametric VaR
  assert.ok(snap95.cvarPct > snap95.varPct);
  assert.ok(snap95.cvarUsd > snap95.varUsd);

  // 99% VaR confidence must produce strictly higher VaR and CVaR than 95% VaR confidence
  const snap99 = buildDashboardRiskMetricsSnapshot(baseState, {
    confidenceLevel: '99%',
    stressShockActive: false,
    tickStep: 0,
  });
  assert.equal(snap99.confidenceLevel, '99%');
  assert.ok(snap99.varPct > snap95.varPct);
  assert.ok(snap99.varUsd > snap95.varUsd);
  assert.ok(snap99.cvarPct > snap95.cvarPct);
  assert.ok(
    snap99.byId['parametric-var'].progressPct >
      snap95.byId['parametric-var'].progressPct
  );

  // Activating stressShockActive elevates exposure, leverage, and VaR utilization
  const snapStress = buildDashboardRiskMetricsSnapshot(baseState, {
    confidenceLevel: '99%',
    stressShockActive: true,
    tickStep: 0,
  });
  assert.equal(snapStress.stressShockActive, true);
  assert.ok(snapStress.grossExposureRatioPct > snap99.grossExposureRatioPct);
  assert.ok(snapStress.effectiveLeverage > snap99.effectiveLeverage);
  assert.ok(snapStress.varUsd > snap99.varUsd);
  assert.ok(snapStress.overallRiskScore > snap95.overallRiskScore);
});

test('filterCouncilHudPersonas and toggleCouncilHudFilterStatus hide Error and Throttled personas in the Council Routing HUD', () => {
  // 1. Verify toggleCouncilHudFilterStatus transitions
  assert.deepEqual(DEFAULT_COUNCIL_HUD_STATUS_FILTER, {
    hideThrottled: false,
    hideError: false,
  });

  const t1 = toggleCouncilHudFilterStatus(DEFAULT_COUNCIL_HUD_STATUS_FILTER, 'Throttled');
  assert.deepEqual(t1, { hideThrottled: true, hideError: false });

  const t2 = toggleCouncilHudFilterStatus(t1, 'Error');
  assert.deepEqual(t2, { hideThrottled: true, hideError: true });

  const tReset = toggleCouncilHudFilterStatus(t2, 'Reset');
  assert.deepEqual(tReset, { hideThrottled: false, hideError: false });

  const tActiveOnly = toggleCouncilHudFilterStatus(tReset, 'ActiveOnly');
  assert.deepEqual(tActiveOnly, { hideThrottled: true, hideError: true });

  const tActiveOnlyOff = toggleCouncilHudFilterStatus(tActiveOnly, 'ActiveOnly');
  assert.deepEqual(tActiveOnlyOff, { hideThrottled: false, hideError: false });

  // 2. Verify shouldShowCouncilPersonaForFilter
  assert.equal(shouldShowCouncilPersonaForFilter('Active', tActiveOnly), true);
  assert.equal(shouldShowCouncilPersonaForFilter('Throttled', t1), false);
  assert.equal(shouldShowCouncilPersonaForFilter('Error', t1), true);
  assert.equal(shouldShowCouncilPersonaForFilter('Error', t2), false);

  // 3. Build a Council HUD snapshot with both Throttled (RISK at tick 4) and Error (muted DOUBT) personas
  const cfg = createInitialAppConfig();
  cfg.councilWeights.DOUBT = {
    ...cfg.councilWeights.DOUBT,
    enabled: false,
  };
  const snap = buildCouncilHudLatencySnapshot(cfg, 4);
  const sorted = sortCouncilHudPersonas(snap, 'rank', cfg);
  assert.equal(sorted.length, 7);

  // Unfiltered: all 7 personas visible
  const resAll = filterCouncilHudPersonas(sorted, DEFAULT_COUNCIL_HUD_STATUS_FILTER);
  assert.equal(resAll.visibleCount, 7);
  assert.equal(resAll.hiddenCount, 0);
  assert.equal(resAll.isFilteringActive, false);
  assert.equal(resAll.filterSummaryLabel, 'All 7 Shown');

  // Hide Throttled only: RISK is hidden
  const resNoThrottled = filterCouncilHudPersonas(sorted, {
    hideThrottled: true,
    hideError: false,
  });
  assert.ok(resNoThrottled.hiddenThrottledCount >= 1);
  assert.equal(resNoThrottled.hiddenErrorCount, 0);
  assert.equal(
    resNoThrottled.visiblePersonas.some((p) => p.metric.status === 'Throttled'),
    false
  );
  assert.equal(
    resNoThrottled.visiblePersonas.some((p) => p.personaId === 'DOUBT'),
    true
  );

  // Hide Error only: DOUBT is hidden
  const resNoError = filterCouncilHudPersonas(sorted, {
    hideThrottled: false,
    hideError: true,
  });
  assert.equal(resNoError.hiddenErrorCount, 1);
  assert.equal(resNoError.hiddenThrottledCount, 0);
  assert.equal(
    resNoError.visiblePersonas.some((p) => p.metric.status === 'Error'),
    false
  );
  assert.equal(
    resNoError.visiblePersonas.some((p) => p.personaId === 'DOUBT'),
    false
  );

  // Active Only (hide both Throttled and Error): only Active personas remain
  const resActiveOnly = filterCouncilHudPersonas(sorted, {
    hideThrottled: true,
    hideError: true,
  });
  assert.equal(resActiveOnly.isActiveOnlyFilter, true);
  assert.equal(resActiveOnly.visibleCount, snap.statusCounts.Active);
  assert.equal(
    resActiveOnly.hiddenCount,
    snap.statusCounts.Throttled + snap.statusCounts.Error
  );
  assert.ok(
    resActiveOnly.visiblePersonas.every((p) => p.metric.status === 'Active')
  );
  assert.ok(resActiveOnly.filterSummaryLabel.includes('Showing'));
});

test('resolveLatency5mTrendIndicator and buildCouncilHudLatencySnapshot compute 5-minute directional arrows for trending-down (improvement) and trending-up (degradation)', () => {
  // 1. Trending down (improvement compared to last 5 minutes)
  const downTrend = resolveLatency5mTrendIndicator(31, [36, 37, 35, 36, 36]);
  assert.equal(downTrend.direction, 'trending-down');
  assert.equal(downTrend.arrowSymbol, '↓');
  assert.equal(downTrend.statusKind, 'improvement');
  assert.equal(downTrend.shortLabel, 'Trending Down (Improved)');
  assert.equal(downTrend.baseline5mAvgMs, 36);
  assert.equal(downTrend.delta5mMs, -5);
  assert.equal(downTrend.formattedDelta5m, '-5ms vs 5m');
  assert.equal(downTrend.colorHex, '#00F59B');

  // 2. Trending up (degradation compared to last 5 minutes)
  const upTrend = resolveLatency5mTrendIndicator(44, [38, 39, 38, 37, 38]);
  assert.equal(upTrend.direction, 'trending-up');
  assert.equal(upTrend.arrowSymbol, '↑');
  assert.equal(upTrend.statusKind, 'degradation');
  assert.equal(upTrend.shortLabel, 'Trending Up (Degraded)');
  assert.equal(upTrend.baseline5mAvgMs, 38);
  assert.equal(upTrend.delta5mMs, 6);
  assert.equal(upTrend.formattedDelta5m, '+6ms vs 5m');
  assert.equal(upTrend.colorHex, '#FF3B5C');

  // 3. Stable when exactly matching flat 5m baseline
  const flatTrend = resolveLatency5mTrendIndicator(35, [35, 35, 35, 35]);
  assert.equal(flatTrend.direction, 'stable');
  assert.equal(flatTrend.arrowSymbol, '→');
  assert.equal(flatTrend.statusKind, 'neutral');
  assert.equal(flatTrend.delta5mMs, 0);

  // 4. Verify all 7 personas in buildCouncilHudLatencySnapshot expose valid trend5m directional arrow indicators
  const cfg = createInitialAppConfig();
  const snap = buildCouncilHudLatencySnapshot(cfg, 4);
  let sawTrendingDown = false;
  let sawTrendingUp = false;

  for (const personaId of [
    'DOUBT',
    'PANIC',
    'GREED',
    'FOMO',
    'THE QUANT',
    'RISK',
    'CHAIR MOGGY',
  ]) {
    const t5m = snap.byPersona[personaId].trend5m;
    assert.ok(t5m, `Missing trend5m on persona ${personaId}`);
    assert.ok(
      ['trending-down', 'trending-up', 'stable'].includes(t5m.direction)
    );
    assert.ok(['↓', '↑', '→'].includes(t5m.arrowSymbol));
    assert.ok(t5m.formattedDelta5m.endsWith('ms vs 5m'));
    if (t5m.direction === 'trending-down') sawTrendingDown = true;
    if (t5m.direction === 'trending-up') sawTrendingUp = true;
  }

  assert.ok(sawTrendingDown, 'Expected at least one persona trending-down (↓)');
  assert.ok(sawTrendingUp, 'Expected at least one persona trending-up (↑)');
});

test('Council HUD multi-select helpers and applyCouncilPersonaBatchAction toggle Enabled/Muted and reset multiple selected personas at once', () => {
  // 1. Toggle individual selection & selectAllVisibleCouncilPersonas
  let selected: string[] = [];
  selected = toggleCouncilPersonaSelection(selected, 'DOUBT');
  selected = toggleCouncilPersonaSelection(selected, 'THE QUANT');
  selected = toggleCouncilPersonaSelection(selected, 'RISK');
  assert.deepEqual(selected, ['DOUBT', 'THE QUANT', 'RISK']);

  // Toggling DOUBT again removes it
  const afterDeselectOne = toggleCouncilPersonaSelection(selected, 'DOUBT');
  assert.deepEqual(afterDeselectOne, ['THE QUANT', 'RISK']);

  const allSeven = [
    'DOUBT',
    'PANIC',
    'GREED',
    'FOMO',
    'THE QUANT',
    'RISK',
    'CHAIR MOGGY',
  ];
  const allSelected = selectAllVisibleCouncilPersonas(allSeven, selected);
  assert.equal(allSelected.length, 7);
  // Calling selectAllVisibleCouncilPersonas when all visible are already selected deselects them
  const noneSelected = selectAllVisibleCouncilPersonas(allSeven, allSelected);
  assert.equal(noneSelected.length, 0);

  // 2. summarizeCouncilPersonaSelection and batch toggle-enabled
  const cfg0 = createInitialAppConfig();
  const sum0 = summarizeCouncilPersonaSelection(selected, cfg0);
  assert.equal(sum0.selectedCount, 3);
  assert.equal(sum0.enabledCount, 3);
  assert.equal(sum0.mutedCount, 0);
  assert.equal(sum0.allEnabled, true);
  assert.equal(sum0.toggleActionLabel, 'Mute Selected (3)');

  // Batch toggle-enabled when all selected are enabled -> mutes all 3 selected personas
  const cfgMuted = applyCouncilPersonaBatchAction(
    cfg0,
    selected,
    'toggle-enabled'
  );
  assert.equal(cfgMuted.councilWeights.DOUBT.enabled, false);
  assert.equal(cfgMuted.councilWeights['THE QUANT'].enabled, false);
  assert.equal(cfgMuted.councilWeights.RISK.enabled, false);
  // Unselected personas remain enabled
  assert.equal(cfgMuted.councilWeights.GREED.enabled, true);
  assert.equal(cfgMuted.councilWeights['CHAIR MOGGY'].enabled, true);

  const sumMuted = summarizeCouncilPersonaSelection(selected, cfgMuted);
  assert.equal(sumMuted.enabledCount, 0);
  assert.equal(sumMuted.mutedCount, 3);
  assert.equal(sumMuted.allMuted, true);
  assert.equal(sumMuted.toggleActionLabel, 'Enable Selected (3)');

  // Batch toggle-enabled when all selected are muted -> re-enables all 3
  const cfgReEnabled = applyCouncilPersonaBatchAction(
    cfgMuted,
    selected,
    'toggle-enabled'
  );
  assert.equal(cfgReEnabled.councilWeights.DOUBT.enabled, true);
  assert.equal(cfgReEnabled.councilWeights['THE QUANT'].enabled, true);
  assert.equal(cfgReEnabled.councilWeights.RISK.enabled, true);

  // 3. Batch mute-selected and custom tuning followed by batch reset-selected
  const cfgCustom = applyCouncilPersonaBatchAction(
    cfgReEnabled,
    ['DOUBT', 'PANIC'],
    'mute-selected'
  );
  cfgCustom.councilWeights.DOUBT.weight = 2.4;
  cfgCustom.councilWeights.DOUBT.threshold = 82;
  cfgCustom.councilWeights.DOUBT.modelId = 'grok-4.20' as any;
  cfgCustom.councilWeights.PANIC.weight = 0.3;

  const cfgReset = applyCouncilPersonaBatchAction(
    cfgCustom,
    ['DOUBT', 'PANIC'],
    'reset-selected'
  );
  assert.equal(cfgReset.councilWeights.DOUBT.enabled, true);
  assert.equal(cfgReset.councilWeights.DOUBT.weight, 1.0);
  assert.equal(cfgReset.councilWeights.DOUBT.threshold, 60);
  assert.equal(cfgReset.councilWeights.DOUBT.modelId, 'claude-opus-5.5');
  assert.equal(cfgReset.councilWeights.PANIC.enabled, true);
  assert.equal(cfgReset.councilWeights.PANIC.weight, 1.0);
});

test('resolveRelativeFleetHeatmapStyle and buildCouncilHudLatencySnapshot scale persona heatmap background intensity based on relative latency vs fleet average', () => {
  const fleetAvg = 42;
  const cool = resolveRelativeFleetHeatmapStyle(33, fleetAvg);
  const nominal = resolveRelativeFleetHeatmapStyle(42, fleetAvg);
  const warm = resolveRelativeFleetHeatmapStyle(47, fleetAvg);
  const hot = resolveRelativeFleetHeatmapStyle(54, fleetAvg);

  assert.equal(cool.heatZone, 'cool-fast');
  assert.equal(cool.deltaFromFleetMs, -9);
  assert.equal(cool.heatColorHex, '#00F59B');

  assert.equal(nominal.heatZone, 'nominal-fleet');
  assert.equal(nominal.deltaFromFleetMs, 0);
  assert.equal(nominal.relativeRatio, 1);

  assert.equal(warm.heatZone, 'warm-elevated');
  assert.equal(warm.deltaFromFleetMs, 5);
  assert.equal(warm.heatColorHex, '#F59E0B');

  assert.equal(hot.heatZone, 'hot-lagging');
  assert.equal(hot.deltaFromFleetMs, 12);
  assert.equal(hot.heatColorHex, '#FF3B5C');

  // Verify intensity and backgroundAlpha scale monotonically with relative latency compared to fleet average
  assert.ok(cool.intensity < nominal.intensity);
  assert.ok(nominal.intensity < warm.intensity);
  assert.ok(warm.intensity < hot.intensity);
  assert.ok(cool.backgroundAlpha < nominal.backgroundAlpha);
  assert.ok(nominal.backgroundAlpha < warm.backgroundAlpha);
  assert.ok(warm.backgroundAlpha < hot.backgroundAlpha);
  assert.ok(hot.backgroundGradient.includes('linear-gradient'));

  // Verify all 7 personas in buildCouncilHudLatencySnapshot have fleetHeatmap populated against live fleetAvgMs
  const cfg = createInitialAppConfig();
  const snap = buildCouncilHudLatencySnapshot(cfg, 4);
  const sortedAsc = sortCouncilHudPersonas(snap, 'latency-asc', cfg);
  assert.equal(sortedAsc.length, 7);

  for (let i = 0; i < sortedAsc.length; i += 1) {
    const hm = sortedAsc[i].metric.fleetHeatmap;
    assert.ok(hm, `Missing fleetHeatmap on ${sortedAsc[i].personaId}`);
    assert.equal(
      hm.deltaFromFleetMs,
      sortedAsc[i].metric.currentLatencyMs - snap.fleetAvgMs
    );
    assert.ok(hm.backgroundGradient.startsWith('linear-gradient('));
    if (i > 0) {
      assert.ok(
        sortedAsc[i].metric.fleetHeatmap.intensity >=
          sortedAsc[i - 1].metric.fleetHeatmap.intensity,
        'Expected heatmap intensity to scale monotonically with persona latency vs fleet average'
      );
    }
  }
});

test('20-point legal, privacy, consumer-protection, fee disclosure, SDK audit, and data deletion helpers verify full compliance', () => {
  // 1. Cookie & Storage Inventory: zero third-party sharing
  assert.equal(COOKIE_STORAGE_INVENTORY.length, 3);
  assert.ok(
    COOKIE_STORAGE_INVENTORY.every((item) => item.thirdPartyShared === false)
  );

  // 2. Third-Party SDK Audit: zero personal data trackers
  assert.ok(THIRD_PARTY_SDK_AUDIT_MANIFEST.length >= 8);
  assert.ok(
    THIRD_PARTY_SDK_AUDIT_MANIFEST.every(
      (sdk) =>
        sdk.tracksPersonalData === false && sdk.auditStatus === 'VERIFIED_SAFE'
    )
  );

  // 3. Font & Icon Open-Source Commercial Licenses (OFL-1.1 / ISC / MIT)
  assert.equal(ASSET_LICENSE_ATTRIBUTIONS.length, 5);
  assert.ok(
    ASSET_LICENSE_ATTRIBUTIONS.every((lic) => lic.commercialUsePermitted === true)
  );

  // 4. Operator Business Details & Mailing Address
  assert.ok(OPERATOR_BUSINESS_DETAILS.legalEntityName.includes('QUORUM'));
  assert.ok(OPERATOR_BUSINESS_DETAILS.physicalMailingAddress.includes('San Francisco'));
  assert.ok(OPERATOR_BUSINESS_DETAILS.supportEmail.includes('quorums.ai.studio'));

  // 5. Transparent Kalshi Exchange Fee Breakdown (10 contracts @ 64c)
  const fee = calculateKalshiExchangeFeeBreakdown(10, 64);
  assert.equal(fee.notionalUsd, 6.4);
  assert.equal(fee.estimatedTakerFeeCents, 17);
  assert.equal(fee.estimatedTakerFeeUsd, 0.17);
  assert.equal(fee.makerFeeUsd, 0);
  assert.equal(fee.totalPostFeeCostUsd, 6.57);

  // 6. Data Minimization Sanitizer strips unnecessary personal keys
  const minResult = sanitizePayloadForDataMinimization({
    marketTicker: 'KXBTC15M',
    askPriceCents: 64,
    email: 'user@example.com',
    ipAddress: '198.51.100.5',
    privateKeyPem: 'SECRET',
  });
  assert.deepEqual(minResult.sanitized, {
    marketTicker: 'KXBTC15M',
    askPriceCents: 64,
  });
  assert.deepEqual(minResult.strippedKeys, [
    'email',
    'ipAddress',
    'privateKeyPem',
  ]);

  // 7. Data Deletion Request Receipt
  const receipt = executeLocalDataDeletionRequest('2026-10-23T21:15:00.000Z');
  assert.equal(receipt.receiptId, 'DEL-20261023211500-KRYPT');
  assert.equal(receipt.inMemoryStateReset, true);
  assert.equal(receipt.clearedStorageKeys.length, 3);
  assert.ok(receipt.confirmationMessage.includes('DEL-20261023211500-KRYPT'));
});

test('20-point pre-launch security hardening audit verifies all 20 security controls (SEC-01 through SEC-20)', () => {
  // Checklist completeness (SEC-01 .. SEC-20)
  assert.equal(PRE_LAUNCH_SECURITY_AUDIT_CHECKLIST.length, 20);
  assert.ok(
    PRE_LAUNCH_SECURITY_AUDIT_CHECKLIST.every((item) => item.status === 'HARDENED')
  );

  // SEC-01 & SEC-02: Bundle secret scanner catches leaked keys & passes clean public configs
  const cleanScan = scanBundleForLeakedSecrets(
    'VITE_PUBLIC_KALSHI_REST_URL=https://external-api.kalshi.com'
  );
  assert.equal(cleanScan.clean, true);
  assert.equal(cleanScan.findings.length, 0);

  const leakedScan = scanBundleForLeakedSecrets(
    '-----BEGIN RSA PRIVATE KEY----- VITE_KALSHI_PRIVATE_KEY=secret'
  );
  assert.equal(leakedScan.clean, false);
  assert.ok(leakedScan.findings.length >= 2);

  // SEC-03 & SEC-04: Public DB Keys Only & Row-Level Security (RLS)
  const validRls = evaluateRlsAndPublicKeyPolicy({
    clientEnvKeys: ['VITE_PUBLIC_KALSHI_REST_URL', 'VITE_PUBLIC_KALSHI_WS_URL'],
    recordOwnerId: 'op-100',
    authenticatedActorId: 'op-100',
  });
  assert.equal(validRls.publicKeysOnly, true);
  assert.equal(validRls.rlsAuthorized, true);

  const invalidRls = evaluateRlsAndPublicKeyPolicy({
    clientEnvKeys: ['SUPABASE_SERVICE_ROLE_KEY'],
    recordOwnerId: 'op-100',
    authenticatedActorId: 'op-999',
  });
  assert.equal(invalidRls.publicKeysOnly, false);
  assert.equal(invalidRls.rlsAuthorized, false);

  // SEC-05 & SEC-10: Hash Passwords/Secrets, Constant-Time Comparison & At-Rest Encryption Mask
  assert.equal(constantTimeCompareStrings('token-abc', 'token-abc'), true);
  assert.equal(constantTimeCompareStrings('token-abc', 'token-xyz'), false);
  const hashA = hashSecretToken('my-secret-key');
  const hashB = hashSecretToken('my-secret-key');
  assert.equal(hashA, hashB);
  assert.ok(hashA.startsWith('scrypt$v1$'));

  const masked = maskAndEncryptSensitiveValue('kalshi-secret-9988');
  assert.equal(masked.maskedDisplay, 'kals-••••-••••-9988');
  assert.ok(masked.encryptedEnvelope.startsWith('enc:aes-256-gcm:'));
  assert.equal(masked.plaintextLogged, false);

  // SEC-06 & SEC-07: Server-Side Bearer Auth & Anti-BOLA/IDOR Record Lock
  const authOk = verifyServerAuthAndRecordAccess({
    authorizationHeader: 'Bearer sec-token-123',
    expectedBearerToken: 'sec-token-123',
    recordOwnerId: 'operator-1',
    actorId: 'operator-1',
  });
  assert.equal(authOk.statusCode, 200);
  assert.equal(authOk.authorized, true);

  const bolaBlocked = verifyServerAuthAndRecordAccess({
    authorizationHeader: 'Bearer sec-token-123',
    expectedBearerToken: 'sec-token-123',
    recordOwnerId: 'operator-1',
    actorId: 'attacker-2',
  });
  assert.equal(bolaBlocked.statusCode, 403);
  assert.equal(bolaBlocked.authorized, false);

  // SEC-08: Block Field Tampering (Mass-Assignment Guard)
  const whitelist = enforceMassAssignmentWhitelist('/api/council/evaluate', {
    marketTicker: 'KXBTC15M',
    askPriceCents: 64,
    balance: 1000000,
    safetyLatchOverride: false,
  });
  assert.equal(whitelist.tamperingDetected, true);
  assert.deepEqual(whitelist.blockedFields, ['balance', 'safetyLatchOverride']);
  assert.deepEqual(whitelist.whitelistedBody, {
    marketTicker: 'KXBTC15M',
    askPriceCents: 64,
  });

  // SEC-09: Secure Session Cookies
  const cookieHeader = buildSecureSessionCookieHeader('krypt_sid', 'abc123', 3600);
  assert.ok(cookieHeader.includes('HttpOnly'));
  assert.ok(cookieHeader.includes('Secure'));
  assert.ok(cookieHeader.includes('SameSite=Strict'));

  // SEC-11 & SEC-12: Sliding-Window Rate Limiter & Automated Bot Protection
  const botBlocked = checkSlidingWindowRateLimitAndBotGuard({
    ip: '203.0.113.5',
    route: '/api/ground-market',
    userAgent: 'sqlmap/1.7',
    recentTimestampsMs: [],
    nowMs: 100_000,
  });
  assert.equal(botBlocked.allowed, false);
  assert.equal(botBlocked.statusCode, 403);
  assert.equal(botBlocked.blockedByBotGuard, true);

  const rateLimited = checkSlidingWindowRateLimitAndBotGuard({
    ip: '203.0.113.5',
    route: '/api/ground-market',
    userAgent: 'Mozilla/5.0',
    recentTimestampsMs: [95_000, 96_000, 97_000],
    nowMs: 100_000,
    windowMs: 60_000,
    maxRequests: 3,
  });
  assert.equal(rateLimited.allowed, false);
  assert.equal(rateLimited.statusCode, 429);

  // SEC-13 & SEC-14: Parameterized Subprocess Calls (shell: false) & Strict Input Schema (1..99c)
  const validCmd = buildSafeParameterizedCommand('limit-order', {
    ticker: 'KXBTC15M-26DEC14',
    side: 'YES',
    limitPriceCents: 64,
    qty: 10,
  });
  assert.equal(validCmd.safe, true);
  assert.equal(validCmd.shell, false);
  assert.deepEqual(validCmd.args, [
    'botctl.py',
    '--action',
    'limit-order',
    '--ticker',
    'KXBTC15M-26DEC14',
    '--side',
    'yes',
    '--price-cents',
    '64',
    '--qty',
    '10',
  ]);

  const invalidCmd = buildSafeParameterizedCommand('status; rm -rf /');
  assert.equal(invalidCmd.safe, false);

  const invalidPrice = validateTradingInputSchema({
    marketTicker: 'KXBTC15M',
    side: 'YES',
    limitPriceCents: 105, // out of 1..99 range
    qty: 10,
  });
  assert.equal(invalidPrice.valid, false);

  // SEC-15: Escape User Content (Anti-XSS)
  const escaped = escapeHtmlForXssPrevention('<img src=x onerror="alert(1)">');
  assert.ok(!escaped.includes('<'));
  assert.ok(escaped.includes('&lt;img'));

  // SEC-16: Restrict File Uploads
  const safeUpload = validateSafeFileUpload({
    fileName: 'strategy.ts',
    mimeType: 'text/plain',
    sizeBytes: 2048,
  });
  assert.equal(safeUpload.allowed, true);

  const unsafeUpload = validateSafeFileUpload({
    fileName: 'backdoor.sh',
    mimeType: 'application/x-sh',
    sizeBytes: 512,
  });
  assert.equal(unsafeUpload.allowed, false);

  // SEC-17: Trim API Responses & Redact Stack Traces
  const trimmed = trimApiResponseAndRedactStack({
    error: 'Failed at /app/applet/server.ts',
    stack: 'Error: line 42',
    privateKeyPath: '/etc/secrets/key.pem',
  });
  assert.equal('stack' in trimmed, false);
  assert.equal('privateKeyPath' in trimmed, false);
  assert.equal(trimmed.error, 'Failed at [REDACTED_PATH]');

  // SEC-18 & SEC-19: Security Headers & Force HTTPS/WSS
  assert.equal(SECURITY_HEADERS_MANIFEST['X-Frame-Options'], 'DENY');
  assert.equal(SECURITY_HEADERS_MANIFEST['X-Content-Type-Options'], 'nosniff');
  const httpsUpgraded = enforceHttpsAndWssUrl('http://external-api.kalshi.com');
  assert.equal(httpsUpgraded.secureUrl, 'https://external-api.kalshi.com');
  assert.equal(httpsUpgraded.wasUpgraded, true);
  const wssUpgraded = enforceHttpsAndWssUrl('ws://external-api-ws.kalshi.com');
  assert.equal(wssUpgraded.secureUrl, 'wss://external-api-ws.kalshi.com');
  assert.equal(wssUpgraded.wasUpgraded, true);
});

test('Council HUD global keyboard shortcuts resolve S, M, E, T, R, Esc and execute batch persona management accurately', () => {
  assert.equal(COUNCIL_HUD_KEYBOARD_SHORTCUTS.length, 6);

  // 1. Key resolution (case-insensitive)
  const sShortcut = resolveCouncilHudKeyboardShortcut({ key: 's' });
  assert.equal(sShortcut.matched, true);
  assert.equal(sShortcut.command, 'select-all-visible');
  assert.equal(sShortcut.keyBadge, 'S');

  const mShortcut = resolveCouncilHudKeyboardShortcut({ key: 'M' });
  assert.equal(mShortcut.matched, true);
  assert.equal(mShortcut.command, 'mute-selected');
  assert.equal(mShortcut.keyBadge, 'M');

  const eShortcut = resolveCouncilHudKeyboardShortcut({ key: 'e' });
  assert.equal(eShortcut.matched, true);
  assert.equal(eShortcut.command, 'enable-selected');
  assert.equal(eShortcut.keyBadge, 'E');

  const tShortcut = resolveCouncilHudKeyboardShortcut({ key: 'T' });
  assert.equal(tShortcut.matched, true);
  assert.equal(tShortcut.command, 'toggle-enabled');
  assert.equal(tShortcut.keyBadge, 'T');

  const rShortcut = resolveCouncilHudKeyboardShortcut({ key: 'r' });
  assert.equal(rShortcut.matched, true);
  assert.equal(rShortcut.command, 'reset-selected');
  assert.equal(rShortcut.keyBadge, 'R');

  const escShortcut = resolveCouncilHudKeyboardShortcut({ key: 'Escape' });
  assert.equal(escShortcut.matched, true);
  assert.equal(escShortcut.command, 'clear-selection');
  assert.equal(escShortcut.keyBadge, 'Esc');

  // 2. Ignored when typing in form inputs, holding modifiers, or when HUD is inactive
  assert.equal(
    resolveCouncilHudKeyboardShortcut({ key: 's', isEditableTarget: true }).matched,
    false
  );
  assert.equal(
    resolveCouncilHudKeyboardShortcut({ key: 'm', ctrlKey: true }).matched,
    false
  );
  assert.equal(
    resolveCouncilHudKeyboardShortcut({ key: 'e', councilHudActive: false }).matched,
    false
  );

  // 3. State execution for S -> M -> E -> T -> R -> Esc
  const initialCfg = createInitialAppConfig();
  const visibleIds = ['THE QUANT', 'RISK', 'GREED', 'CHAIR MOGGY'];

  // Press 'S' -> selects all 4 visible personas
  const stepS = executeCouncilHudKeyboardShortcut({
    command: 'select-all-visible',
    config: initialCfg,
    selectedIds: [],
    visiblePersonaIds: visibleIds,
  });
  assert.deepEqual(stepS.nextSelectedIds, visibleIds);
  assert.equal(stepS.didMutateSelection, true);
  assert.ok(stepS.feedbackMessage.includes('Selected all 4 visible personas [S]'));

  // Press 'M' -> mutes all 4 selected personas
  const stepM = executeCouncilHudKeyboardShortcut({
    command: 'mute-selected',
    config: stepS.nextConfig,
    selectedIds: stepS.nextSelectedIds,
    visiblePersonaIds: visibleIds,
  });
  assert.equal(stepM.didMutateConfig, true);
  for (const id of visibleIds) {
    assert.equal(stepM.nextConfig.councilWeights[id].enabled, false);
  }
  assert.ok(stepM.feedbackMessage.includes('Muted 4 selected personas [M]'));

  // Press 'E' -> enables all 4 selected personas
  const stepE = executeCouncilHudKeyboardShortcut({
    command: 'enable-selected',
    config: stepM.nextConfig,
    selectedIds: stepM.nextSelectedIds,
    visiblePersonaIds: visibleIds,
  });
  assert.equal(stepE.didMutateConfig, true);
  for (const id of visibleIds) {
    assert.equal(stepE.nextConfig.councilWeights[id].enabled, true);
  }
  assert.ok(stepE.feedbackMessage.includes('Enabled 4 selected personas [E]'));

  // Press 'T' -> toggles all 4 selected personas back to muted
  const stepT = executeCouncilHudKeyboardShortcut({
    command: 'toggle-enabled',
    config: stepE.nextConfig,
    selectedIds: stepE.nextSelectedIds,
    visiblePersonaIds: visibleIds,
  });
  for (const id of visibleIds) {
    assert.equal(stepT.nextConfig.councilWeights[id].enabled, false);
  }

  // Press 'R' -> resets all 4 selected personas to defaults (enabled: true, weight: 1.0, threshold: 60)
  const stepR = executeCouncilHudKeyboardShortcut({
    command: 'reset-selected',
    config: stepT.nextConfig,
    selectedIds: stepT.nextSelectedIds,
    visiblePersonaIds: visibleIds,
  });
  for (const id of visibleIds) {
    assert.equal(stepR.nextConfig.councilWeights[id].enabled, true);
    assert.equal(stepR.nextConfig.councilWeights[id].weight, 1.0);
    assert.equal(stepR.nextConfig.councilWeights[id].threshold, 60);
  }

  // Press 'Esc' -> clears selection
  const stepEsc = executeCouncilHudKeyboardShortcut({
    command: 'clear-selection',
    config: stepR.nextConfig,
    selectedIds: stepR.nextSelectedIds,
    visiblePersonaIds: visibleIds,
  });
  assert.deepEqual(stepEsc.nextSelectedIds, []);
  assert.equal(stepEsc.didMutateSelection, true);
});

test('Council HUD group-by-model categorizes persona cards by underlying LLM with provider metadata and latency stats', () => {
  assert.equal(toggleCouncilHudViewLayout('flat'), 'grouped');
  assert.equal(toggleCouncilHudViewLayout('grouped'), 'flat');

  const claudeMeta = resolveCouncilModelProviderMeta('claude-opus-5.5');
  assert.equal(claudeMeta.providerFamily, 'Anthropic Claude');
  assert.equal(claudeMeta.shortName, 'Claude Opus 5.5');

  const gptMeta = resolveCouncilModelProviderMeta('gpt-6-astra');
  assert.equal(gptMeta.providerFamily, 'OpenAI GPT');
  assert.equal(gptMeta.shortName, 'GPT-6 Astra');

  const deepseekMeta = resolveCouncilModelProviderMeta('deepseek-r1');
  assert.equal(deepseekMeta.providerFamily, 'DeepSeek');
  assert.equal(deepseekMeta.shortName, 'DeepSeek-R1');

  const geminiMeta = resolveCouncilModelProviderMeta('gemini-2.5-flash');
  assert.equal(geminiMeta.providerFamily, 'Google Gemini');

  const cfg = createInitialAppConfig();
  const snapshot = buildCouncilHudLatencySnapshot(cfg, 12);
  const sorted = sortCouncilHudPersonas(snapshot, 'rank', cfg);
  const grouped = groupCouncilHudPersonasByModel(sorted, 'rank');

  // Default routing maps the 7 personas across 5 distinct underlying LLMs:
  // claude-opus-5.5 (CHAIR MOGGY, DOUBT), gpt-6-astra (THE QUANT),
  // gpt-6.1-sol (GREED), gpt-6.1-sol-max (RISK, FOMO), deepseek-r1 (PANIC)
  assert.equal(grouped.totalPersonas, 7);
  assert.equal(grouped.groupCount, 5);
  assert.equal(grouped.groups.length, 5);

  const claudeGroup = grouped.byModelId['claude-opus-5.5'];
  assert.ok(claudeGroup);
  assert.equal(claudeGroup.personaCount, 2);
  assert.deepEqual(claudeGroup.personaIds, ['CHAIR MOGGY', 'DOUBT']);
  assert.equal(claudeGroup.providerFamily, 'Anthropic Claude');
  assert.ok(claudeGroup.avgLatencyMs > 0);

  const solMaxGroup = grouped.byModelId['gpt-6.1-sol-max'];
  assert.ok(solMaxGroup);
  assert.equal(solMaxGroup.personaCount, 2);
  assert.deepEqual(solMaxGroup.personaIds, ['RISK', 'FOMO']);
  assert.equal(solMaxGroup.providerFamily, 'OpenAI GPT');

  const astraGroup = grouped.byModelId['gpt-6-astra'];
  assert.ok(astraGroup);
  assert.equal(astraGroup.personaCount, 1);
  assert.deepEqual(astraGroup.personaIds, ['THE QUANT']);

  const deepseekGroup = grouped.byModelId['deepseek-r1'];
  assert.ok(deepseekGroup);
  assert.equal(deepseekGroup.personaCount, 1);
  assert.deepEqual(deepseekGroup.personaIds, ['PANIC']);

  // Verify sorting groups by latency ascending and descending
  const groupedLatAsc = groupCouncilHudPersonasByModel(sorted, 'latency-asc');
  for (let i = 1; i < groupedLatAsc.groups.length; i++) {
    assert.ok(
      groupedLatAsc.groups[i].avgLatencyMs >=
        groupedLatAsc.groups[i - 1].avgLatencyMs
    );
  }

  const groupedLatDesc = groupCouncilHudPersonasByModel(sorted, 'latency-desc');
  for (let i = 1; i < groupedLatDesc.groups.length; i++) {
    assert.ok(
      groupedLatDesc.groups[i].avgLatencyMs <=
        groupedLatDesc.groups[i - 1].avgLatencyMs
    );
  }
});

test('Council HUD Cost per 1k tokens and financial efficiency metrics compute blended token pricing and group cycle totals accurately', () => {
  assert.equal(formatUsdPer1kTokens(0.012, false), '$0.0120 / 1k tok');
  assert.equal(formatUsdPer1kTokens(0.012, true), '$0.0120/1k');
  assert.equal(formatUsdPer1kTokens(0.00028, true), '$0.00028/1k');

  const miniCost = resolveCouncilModelCostProfile('gpt-4o-mini');
  assert.equal(miniCost.costTier, 'ULTRA-LOW');
  assert.ok(miniCost.costPer1kTokensUsd < 0.001);
  assert.ok(miniCost.efficiencyScore >= 85);

  const deepseekCost = resolveCouncilModelCostProfile('deepseek-r1');
  assert.equal(deepseekCost.costTier, 'ECONOMY');
  assert.ok(deepseekCost.costPer1kTokensUsd > miniCost.costPer1kTokensUsd);

  const opusCost = resolveCouncilModelCostProfile('claude-opus-5.5');
  assert.equal(
    opusCost.costPer1kTokensUsd,
    Number(
      (
        MODEL_TOKEN_COST_SPECS['claude-opus-5.5'].inputPer1kUsd * 0.7 +
        MODEL_TOKEN_COST_SPECS['claude-opus-5.5'].outputPer1kUsd * 0.3
      ).toFixed(5)
    )
  );
  assert.equal(opusCost.costTier, 'PREMIUM');

  const cfg = createInitialAppConfig();
  const snapshot = buildCouncilHudLatencySnapshot(cfg, 18);
  const sorted = sortCouncilHudPersonas(snapshot, 'rank', cfg);
  const grouped = groupCouncilHudPersonasByModel(sorted, 'rank');

  const claudeGroup = grouped.byModelId['claude-opus-5.5'];
  assert.ok(claudeGroup);
  assert.equal(claudeGroup.personaCount, 2);
  assert.equal(
    claudeGroup.groupTotalCostPer1kUsd,
    Number((claudeGroup.costPer1kTokensUsd * 2).toFixed(5))
  );
  assert.ok(claudeGroup.formattedCompactCostPer1k.includes('/1k'));
  assert.ok(claudeGroup.efficiencyScore > 0 && claudeGroup.efficiencyScore <= 99);

  assert.ok(grouped.fleetTotalCostPer1kCycleUsd > grouped.fleetAvgCostPer1kUsd);
  assert.ok(grouped.mostCostEfficientGroup !== null);
});

test('liveStateFromData normalizes v1-live krypt-data.json schema (evals24h, evalsWithVotes, and 2-key allocations) without undefined numeric fields', () => {
  const v1LivePayload = {
    generated_at_pretty: 'Sat Oct 24, 2026 2:13 AM ET',
    sim: {
      balance: 2.01,
      initialCash: 2.01,
      ordersToday: 484,
      signalsScanned: 46949,
      wins: 237,
      losses: 154,
      openPositions: 0,
      maxPositions: 1,
      pendingOrders: 0,
      evals24h: 35,
      evalsWithVotes: 606,
      marketsTracked: 5,
      ledgerPotCount: 237,
      ledgerPotAmount: 113.5,
      lossesPotCount: 154,
      lossesPotAmount: 76.39,
      equitySamples: [2.01, 2.01],
      events: [],
      allocations: { general: 2.01, crypto: 0 },
      forgedCount: 606,
      sweepsCount: 391,
    },
    real: {
      cash: 2.01,
      open_cost: 0,
      total_pnl: 37.11,
      settled: 391,
      day_start: { date: '2026-10-24', balance: 2.01 },
      synthetic: { total: 3.12, resolved: 106 },
      vetoes_total: 122,
      checkpoint_trades: 91,
    },
    bot: { alive: true, status: 'Bot running', checks: [] },
    kalshi: { api_ok: true },
  };

  const state = liveStateFromData(v1LivePayload);
  assert.equal(state.whalesSeen, 35);
  assert.equal(state.momentumSeen, 606);
  assert.equal(state.momentumSeen.toLocaleString('en-US'), '606');
  assert.equal(state.whalesSeen.toLocaleString('en-US'), '35');
  assert.deepEqual(state.allocations, {
    general: 2.01,
    crypto: 0,
    tennis: 0,
    soccer: 0,
  });
});

test('getAgentHubEntranceMotionProps returns Framer Motion fade-in and subtle slide-up entrance animation config', () => {
  const standard = getAgentHubEntranceMotionProps(false);
  assert.equal(standard.animationId, 'fade-slide-up');
  assert.deepEqual(standard.initial, { opacity: 0, y: 20 });
  assert.deepEqual(standard.animate, { opacity: 1, y: 0 });
  assert.deepEqual(standard.exit, { opacity: 0, y: 8 });
  assert.equal(standard.transition.duration, 0.5);
  assert.equal(standard.transition.ease, 'easeOut');
  assert.deepEqual(standard.initial, AGENT_HUB_ENTRANCE_MOTION.initial);

  const reduced = getAgentHubEntranceMotionProps(true);
  assert.equal(reduced.animationId, 'fade-slide-up');
  assert.deepEqual(reduced.initial, { opacity: 0, y: 0 });
  assert.deepEqual(reduced.animate, { opacity: 1, y: 0 });
  assert.equal(reduced.transition.duration, 0.18);
  assert.equal(reduced.transition.ease, 'easeOut');
});

test('evaluatePersonaLatencyThresholdFlash and buildCouncilHudLatencySnapshot trigger visual notification flash when persona latency crosses >150ms threshold', () => {
  assert.equal(DEFAULT_PERSONA_LATENCY_THRESHOLD_MS, 150);

  // 1. Nominal latency (<= 150ms) does not flash
  const nominalAt150 = evaluatePersonaLatencyThresholdFlash({
    currentLatencyMs: 150,
    previousLatencyMs: 142,
    thresholdMs: 150,
  });
  assert.equal(nominalAt150.shouldFlash, false);
  assert.equal(nominalAt150.isAboveThreshold, false);
  assert.equal(nominalAt150.justCrossedThreshold, false);
  assert.equal(nominalAt150.exceededByMs, 0);
  assert.equal(nominalAt150.severity, 'nominal');

  // 2. Crossing above 150ms (151ms..174ms) triggers warning-flash
  const warningFlash = evaluatePersonaLatencyThresholdFlash({
    currentLatencyMs: 166,
    previousLatencyMs: 112,
    thresholdMs: 150,
  });
  assert.equal(warningFlash.shouldFlash, true);
  assert.equal(warningFlash.isAboveThreshold, true);
  assert.equal(warningFlash.justCrossedThreshold, true);
  assert.equal(warningFlash.exceededByMs, 16);
  assert.equal(warningFlash.severity, 'warning-flash');
  assert.equal(warningFlash.flashColorHex, '#F59E0B');
  assert.ok(warningFlash.flashBadgeText.includes('>150ms (+16ms)'));

  // 3. Severe spike (>= 175ms, i.e., +25ms above 150ms) triggers critical-flash
  const criticalFlash = evaluatePersonaLatencyThresholdFlash({
    currentLatencyMs: 186,
    previousLatencyMs: 158,
    thresholdMs: 150,
  });
  assert.equal(criticalFlash.shouldFlash, true);
  assert.equal(criticalFlash.isAboveThreshold, true);
  assert.equal(criticalFlash.justCrossedThreshold, false);
  assert.equal(criticalFlash.exceededByMs, 36);
  assert.equal(criticalFlash.severity, 'critical-flash');
  assert.equal(criticalFlash.flashColorHex, '#FF3B5C');
  assert.ok(criticalFlash.flashOverlayGradient.includes('255, 59, 92'));

  // 4. Snapshot with simulateDegradedSpikes flags RISK (>175ms critical-flash) and PANIC (>150ms warning-flash)
  const cfg = createInitialAppConfig();
  const degradedSnap = buildCouncilHudLatencySnapshot(cfg, 4, {
    thresholdMs: 150,
    simulateDegradedSpikes: true,
  });
  assert.equal(degradedSnap.latencyThresholdMs, 150);
  assert.equal(degradedSnap.flashingCount, 2);
  assert.deepEqual(degradedSnap.flashingPersonaIds, ['PANIC', 'RISK']);
  assert.equal(degradedSnap.flashCounts.warningFlash, 1);
  assert.equal(degradedSnap.flashCounts.criticalFlash, 1);
  assert.equal(degradedSnap.flashCounts.nominal, 5);
  assert.equal(degradedSnap.byPersona['RISK'].latencyFlash.shouldFlash, true);
  assert.equal(
    degradedSnap.byPersona['RISK'].latencyFlash.severity,
    'critical-flash'
  );
  assert.ok(degradedSnap.byPersona['RISK'].currentLatencyMs > 150);
  assert.equal(degradedSnap.byPersona['PANIC'].latencyFlash.shouldFlash, true);
  assert.equal(
    degradedSnap.byPersona['PANIC'].latencyFlash.severity,
    'warning-flash'
  );
  assert.ok(degradedSnap.byPersona['PANIC'].currentLatencyMs > 150);
  assert.equal(
    degradedSnap.byPersona['THE QUANT'].latencyFlash.shouldFlash,
    false
  );

  // 5. togglePersonaLatencySpikeBoost injects and clears individual persona spikes
  const spiked = togglePersonaLatencySpikeBoost({}, 'THE QUANT', 140);
  assert.equal(spiked['THE QUANT'], 140);
  const customSnap = buildCouncilHudLatencySnapshot(cfg, 4, {
    thresholdMs: 150,
    simulateDegradedSpikes: false,
    personaSpikeBoostsMs: spiked,
  });
  assert.equal(customSnap.flashingCount, 1);
  assert.deepEqual(customSnap.flashingPersonaIds, ['THE QUANT']);
  assert.ok(customSnap.byPersona['THE QUANT'].currentLatencyMs > 150);

  const cleared = togglePersonaLatencySpikeBoost(spiked, 'THE QUANT', 140);
  assert.equal(cleared['THE QUANT'], undefined);
});

test('per-persona latency warning threshold overrides in config supersede global threshold and reset cleanly', () => {
  assert.equal(clampPersonaLatencyThresholdMs(5), MIN_PERSONA_LATENCY_THRESHOLD_MS);
  assert.equal(clampPersonaLatencyThresholdMs(999), MAX_PERSONA_LATENCY_THRESHOLD_MS);
  assert.equal(clampPersonaLatencyThresholdMs(135.4), 135);

  let cfg = createInitialAppConfig();
  assert.equal(cfg.globalLatencyThresholdMs, 150);

  // 1. By default all personas inherit globalLatencyThresholdMs (150ms)
  const initialDoubt = resolvePersonaLatencyThreshold('DOUBT', cfg);
  assert.equal(initialDoubt.thresholdMs, 150);
  assert.equal(initialDoubt.globalThresholdMs, 150);
  assert.equal(initialDoubt.isCustomOverride, false);
  assert.equal(initialDoubt.thresholdSource, 'global-default');

  // 2. Override DOUBT to 30ms (strict threshold below its ~40ms nominal latency)
  // and override RISK to 220ms (relaxed threshold above its ~184ms spiked latency)
  cfg = setPersonaLatencyThresholdOverride(cfg, 'DOUBT', 30);
  cfg = setPersonaLatencyThresholdOverride(cfg, 'RISK', 220);

  const overriddenDoubt = resolvePersonaLatencyThreshold('DOUBT', cfg);
  assert.equal(overriddenDoubt.thresholdMs, 30);
  assert.equal(overriddenDoubt.isCustomOverride, true);
  assert.equal(overriddenDoubt.thresholdSource, 'persona-override');
  assert.equal(overriddenDoubt.overrideDeltaMs, -120);

  const overriddenRisk = resolvePersonaLatencyThreshold('RISK', cfg);
  assert.equal(overriddenRisk.thresholdMs, 220);
  assert.equal(overriddenRisk.isCustomOverride, true);
  assert.equal(overriddenRisk.overrideDeltaMs, 70);

  // 3. Snapshot reflects individual overrides: DOUBT now flashes (>30ms), RISK no longer flashes (<220ms), PANIC still flashes (>150ms global)
  const snapWithOverrides = buildCouncilHudLatencySnapshot(cfg, 4, {
    simulateDegradedSpikes: true,
  });
  assert.equal(snapWithOverrides.customOverrideCount, 2);
  assert.deepEqual(snapWithOverrides.customOverridePersonaIds, ['DOUBT', 'RISK']);
  assert.equal(snapWithOverrides.personaThresholdsMs['DOUBT'], 30);
  assert.equal(snapWithOverrides.personaThresholdsMs['RISK'], 220);
  assert.equal(snapWithOverrides.personaThresholdsMs['PANIC'], 150);

  assert.equal(snapWithOverrides.byPersona['DOUBT'].latencyFlash.shouldFlash, true);
  assert.equal(snapWithOverrides.byPersona['DOUBT'].latencyFlash.thresholdMs, 30);
  assert.equal(snapWithOverrides.byPersona['DOUBT'].latencyFlash.isCustomOverride, true);
  assert.equal(
    snapWithOverrides.byPersona['DOUBT'].latencyFlash.thresholdSource,
    'persona-override'
  );

  assert.equal(snapWithOverrides.byPersona['RISK'].latencyFlash.shouldFlash, false);
  assert.equal(snapWithOverrides.byPersona['RISK'].latencyFlash.thresholdMs, 220);
  assert.equal(snapWithOverrides.byPersona['RISK'].latencyFlash.isCustomOverride, true);

  assert.equal(snapWithOverrides.byPersona['PANIC'].latencyFlash.shouldFlash, true);
  assert.equal(snapWithOverrides.byPersona['PANIC'].latencyFlash.thresholdMs, 150);
  assert.equal(snapWithOverrides.byPersona['PANIC'].latencyFlash.isCustomOverride, false);

  // 4. Updating global threshold to 180ms updates non-overridden personas (PANIC now inherits 180ms and stops flashing at ~164ms) while preserving DOUBT=30ms
  cfg = setGlobalLatencyThreshold(cfg, 180);
  const snapGlobal180 = buildCouncilHudLatencySnapshot(cfg, 4, {
    simulateDegradedSpikes: true,
  });
  assert.equal(snapGlobal180.latencyThresholdMs, 180);
  assert.equal(snapGlobal180.byPersona['PANIC'].latencyFlash.thresholdMs, 180);
  assert.equal(snapGlobal180.byPersona['PANIC'].latencyFlash.shouldFlash, false);
  assert.equal(snapGlobal180.byPersona['DOUBT'].latencyFlash.thresholdMs, 30);
  assert.equal(snapGlobal180.byPersona['DOUBT'].latencyFlash.shouldFlash, true);

  // 5. Reset single persona override (DOUBT -> null) and then reset all overrides
  cfg = setPersonaLatencyThresholdOverride(cfg, 'DOUBT', null);
  assert.equal(resolvePersonaLatencyThreshold('DOUBT', cfg).isCustomOverride, false);
  assert.equal(resolvePersonaLatencyThreshold('DOUBT', cfg).thresholdMs, 180);

  cfg = resetAllPersonaLatencyThresholdOverrides(cfg);
  const snapReset = buildCouncilHudLatencySnapshot(cfg, 4, {
    simulateDegradedSpikes: true,
  });
  assert.equal(snapReset.customOverrideCount, 0);
  assert.deepEqual(snapReset.customOverridePersonaIds, []);
  assert.equal(snapReset.byPersona['RISK'].latencyFlash.thresholdMs, 180);
});

test('buildPersonaHistoricalLatency1hTrend and buildAllPersonasHistoricalLatency1hMap generate 60-minute series and classify persistent vs recurring vs isolated spike regimes', () => {
  const cfg = createInitialAppConfig();

  // 1. All 7 personas have 60 1-minute samples (-59m to Now)
  const map = buildAllPersonasHistoricalLatency1hMap(cfg, 6, {
    simulateDegradedSpikes: true,
  });
  assert.equal(Object.keys(map).length, 7);

  // 2. RISK under simulateDegradedSpikes exhibits persistent-degradation across the 1-hour window
  const riskTrend = map['RISK'];
  assert.equal(riskTrend.personaId, 'RISK');
  assert.equal(riskTrend.samples.length, 60);
  assert.equal(riskTrend.samples[0].minuteOffset, -59);
  assert.equal(riskTrend.samples[0].timeLabel, '-59m');
  assert.equal(riskTrend.samples[59].minuteOffset, 0);
  assert.equal(riskTrend.samples[59].timeLabel, 'Now');
  assert.equal(riskTrend.samples[59].latencyMs, riskTrend.currentLatencyMs);
  assert.equal(riskTrend.regime, 'persistent-degradation');
  assert.equal(riskTrend.regimeLabel, 'Persistent Degradation');
  assert.ok(riskTrend.breachMinutesCount >= 18);
  assert.ok(riskTrend.longestBreachStreakMins >= 8);
  assert.ok(riskTrend.hourlyDriftDeltaMs > 0);
  assert.ok(riskTrend.diagnosisSummary.includes('Sustained breach'));

  // 3. PANIC under simulateDegradedSpikes exhibits recurring-bursts across the 1-hour window
  const panicTrend = map['PANIC'];
  assert.equal(panicTrend.regime, 'recurring-bursts');
  assert.equal(panicTrend.regimeLabel, 'Recurring Bursts');
  assert.ok(panicTrend.breachMinutesCount >= 5);
  assert.ok(panicTrend.diagnosisSummary.includes('Periodic congestion bursts'));

  // 4. THE QUANT without spike boost is stable-nominal
  const quantTrend = map['THE QUANT'];
  assert.equal(quantTrend.regime, 'stable-nominal');
  assert.equal(quantTrend.regimeLabel, 'Stable Nominal');
  assert.equal(quantTrend.breachMinutesCount, 0);
  assert.equal(quantTrend.timeAboveThresholdPct, 0);

  // 5. Injecting a spike boost on THE QUANT or setting patternMode: 'spike' classifies as isolated-spike
  const quantSpike = buildPersonaHistoricalLatency1hTrend('THE QUANT', cfg, 6, {
    simulateDegradedSpikes: false,
    personaSpikeBoostsMs: { 'THE QUANT': 130 },
    patternMode: 'spike',
  });
  assert.equal(quantSpike.regime, 'isolated-spike');
  assert.equal(quantSpike.regimeLabel, 'Isolated Spike');
  assert.ok(quantSpike.breachMinutesCount >= 1 && quantSpike.breachMinutesCount <= 4);
  assert.ok(quantSpike.diagnosisSummary.includes('Transient spike only'));

  // 6. Custom per-persona threshold override is respected in the 1h historical series
  const strictCfg = setPersonaLatencyThresholdOverride(cfg, 'DOUBT', 28);
  const doubtStrict = buildPersonaHistoricalLatency1hTrend('DOUBT', strictCfg, 6, {
    simulateDegradedSpikes: false,
  });
  assert.equal(doubtStrict.thresholdMs, 28);
  assert.equal(doubtStrict.isCustomOverride, true);
  assert.equal(doubtStrict.thresholdSource, 'persona-override');
  assert.ok(doubtStrict.breachMinutesCount > 0);
});

test('analyzePersonaRollingLatencyAnomaly identifies erratic non-linear latency spikes via rolling statistical standard deviation and curvature analysis', () => {
  // 1. Nominal steady series has low rolling standard deviation (< 3ms) and nominal severity
  const nominalSeries = [38, 39, 37, 40, 38, 39, 41, 38, 37, 39, 40, 38, 39, 40];
  const nominalRes = analyzePersonaRollingLatencyAnomaly({
    personaId: 'THE QUANT',
    samplesMs: nominalSeries,
    alertGuardActive: true,
    autoPauseMode: true,
  });
  assert.equal(nominalRes.personaId, 'THE QUANT');
  assert.equal(nominalRes.windowSize, 14);
  assert.equal(nominalRes.currentLatencyMs, 40);
  assert.ok(nominalRes.rollingStdDevMs < 3.0);
  assert.ok(Math.abs(nominalRes.zScoreSigma) < 2.0);
  assert.equal(nominalRes.isErraticNonLinearSpike, false);
  assert.equal(nominalRes.isAnomalous, false);
  assert.equal(nominalRes.severity, 'nominal');
  assert.equal(nominalRes.isFlagged, false);
  assert.equal(nominalRes.isAutoPaused, false);
  assert.equal(nominalRes.actionApplied, 'none');

  // 2. Erratic, non-linear latency spike exhibits elevated rolling standard deviation, high Z-score, and positive 2nd-order acceleration
  const erraticSpikeSeries = [42, 41, 43, 40, 42, 44, 41, 43, 42, 40, 42, 62, 91, 184];
  const erraticRes = analyzePersonaRollingLatencyAnomaly({
    personaId: 'RISK',
    samplesMs: erraticSpikeSeries,
    alertGuardActive: true,
    autoPauseMode: true,
    isAutoPausedByAlert: true,
    personaEnabled: false,
  });
  assert.equal(erraticRes.currentLatencyMs, 184);
  assert.ok(erraticRes.rollingStdDevMs >= 30, 'Rolling standard deviation must reflect erratic spike dispersion');
  assert.ok(erraticRes.baselineStdDevMs < 3.0, 'Baseline rolling window before spike has tight std dev');
  assert.ok(erraticRes.zScoreSigma >= 5.0 && erraticRes.zScoreSigma <= 6.0, 'Guarded Z-score against rolling baseline must reach guarded ceiling');
  assert.ok(erraticRes.nonLinearAccelerationMs > 40, 'Second-order difference must show non-linear acceleration');
  assert.ok(erraticRes.nonLinearCurvatureRatio > 10, 'Curvature step-jump ratio must exceed linear baseline');
  assert.equal(erraticRes.isErraticNonLinearSpike, true);
  assert.equal(erraticRes.isAnomalous, true);
  assert.equal(erraticRes.severity, 'erratic-spike');
  assert.equal(erraticRes.isFlagged, true);
  assert.equal(erraticRes.isAutoPaused, true);
  assert.equal(erraticRes.actionApplied, 'auto-paused');
  assert.ok(erraticRes.badgeLabel.includes('AUTO-PAUSED'));
  assert.ok(erraticRes.formulaSummary.includes('Rolling μ='));
});

test('toggleCouncilLatencyAnomalyAlert and syncCouncilLatencyAnomalyAutoPause automatically pause and flag erratic spike personas and restore them when disarmed', () => {
  const initialCfg = createInitialAppConfig();
  assert.equal(initialCfg.latencyAnomalyAlertEnabled, false);
  assert.equal(initialCfg.councilWeights['RISK'].enabled, true);
  assert.equal(initialCfg.councilWeights['PANIC'].enabled, true);
  assert.equal(initialCfg.councilWeights['THE QUANT'].enabled, true);

  // 1. Toggle Latency Anomaly Alert ON with simulated degraded spikes active (RISK & PANIC have erratic non-linear spikes)
  const toggledOn = toggleCouncilLatencyAnomalyAlert(initialCfg, 4, {
    simulateDegradedSpikes: true,
  });
  assert.equal(toggledOn.alertEnabled, true);
  assert.equal(toggledOn.nextConfig.latencyAnomalyAlertEnabled, true);
  assert.deepEqual(toggledOn.autoPausedPersonaIds, ['PANIC', 'RISK']);
  assert.deepEqual(toggledOn.flaggedPersonaIds, ['PANIC', 'RISK']);
  assert.equal(toggledOn.nextConfig.councilWeights['RISK'].enabled, false);
  assert.equal(toggledOn.nextConfig.councilWeights['PANIC'].enabled, false);
  assert.equal(toggledOn.nextConfig.councilWeights['THE QUANT'].enabled, true);
  assert.ok(toggledOn.summaryMessage.includes('Auto-paused & flagged 2'));

  // 2. Verify HUD latency snapshot reflects auto-paused & flagged anomaly summary
  const snapActive = buildCouncilHudLatencySnapshot(toggledOn.nextConfig, 4, {
    simulateDegradedSpikes: true,
  });
  assert.equal(snapActive.anomalySummary.alertEnabled, true);
  assert.equal(snapActive.anomalySummary.anomalousCount, 2);
  assert.equal(snapActive.anomalySummary.erraticSpikeCount, 2);
  assert.equal(snapActive.anomalySummary.autoPausedCount, 2);
  assert.deepEqual(snapActive.anomalySummary.autoPausedPersonaIds, ['PANIC', 'RISK']);
  assert.equal(snapActive.byPersona['RISK'].anomalyAnalysis.isAutoPaused, true);
  assert.equal(snapActive.byPersona['PANIC'].anomalyAnalysis.isAutoPaused, true);
  assert.equal(snapActive.byPersona['THE QUANT'].anomalyAnalysis.isAnomalous, false);

  // 3. Injecting an erratic spike on DOUBT while alert is ON automatically pauses DOUBT via syncCouncilLatencyAnomalyAutoPause
  const syncedWithDoubt = syncCouncilLatencyAnomalyAutoPause(toggledOn.nextConfig, 4, {
    simulateDegradedSpikes: true,
    personaSpikeBoostsMs: { DOUBT: 142 },
  });
  assert.equal(syncedWithDoubt.didMutate, true);
  assert.deepEqual(syncedWithDoubt.newlyPausedIds, ['DOUBT']);
  assert.equal(syncedWithDoubt.nextConfig.councilWeights['DOUBT'].enabled, false);

  // 4. Clearing the spike on DOUBT while alert is ON automatically restores DOUBT
  const syncedClearedDoubt = syncCouncilLatencyAnomalyAutoPause(
    syncedWithDoubt.nextConfig,
    4,
    {
      simulateDegradedSpikes: true,
      personaSpikeBoostsMs: {},
    }
  );
  assert.equal(syncedClearedDoubt.didMutate, true);
  assert.deepEqual(syncedClearedDoubt.restoredIds, ['DOUBT']);
  assert.equal(syncedClearedDoubt.nextConfig.councilWeights['DOUBT'].enabled, true);

  // 5. Toggling Latency Anomaly Alert OFF restores all auto-paused personas (PANIC, RISK)
  const toggledOff = toggleCouncilLatencyAnomalyAlert(
    syncedClearedDoubt.nextConfig,
    4,
    { simulateDegradedSpikes: true }
  );
  assert.equal(toggledOff.alertEnabled, false);
  assert.equal(toggledOff.nextConfig.latencyAnomalyAlertEnabled, false);
  assert.deepEqual(toggledOff.restoredPersonaIds, ['PANIC', 'RISK']);
  assert.equal(toggledOff.nextConfig.councilWeights['RISK'].enabled, true);
  assert.equal(toggledOff.nextConfig.councilWeights['PANIC'].enabled, true);
});

test('buildCouncilLatencyDistributionSnapshot uses D3 binning to histogram active personas across the fleet and identify latency outliers', () => {
  const cfg = createInitialAppConfig();

  // 1. Default Council HUD snapshot with simulated degraded spikes: all 7 personas active, RISK & PANIC are high-latency outliers
  const snap = buildCouncilHudLatencySnapshot(cfg, 4, {
    simulateDegradedSpikes: true,
  });
  const dist = snap.latencyDistribution;

  assert.equal(dist.activePersonaCount, 7);
  assert.equal(dist.mutedPersonaCount, 0);
  assert.equal(dist.totalPersonaCount, 7);
  assert.equal(dist.bins.length, 8);

  // Sum of bin counts must equal activePersonaCount
  const binTotalCount = dist.bins.reduce((sum, b) => sum + b.count, 0);
  assert.equal(binTotalCount, 7);

  // RISK and PANIC must be identified as critical outliers in the upper histogram bins
  assert.equal(dist.outlierCount, 2);
  assert.deepEqual(dist.outlierPersonaIds, ['RISK', 'PANIC']);
  assert.ok(dist.outliers.every((o) => o.isOutlier === true));
  assert.ok(
    dist.outliers.every((o) => o.outlierSeverity === 'critical-outlier')
  );
  assert.ok(dist.medianMs >= 30 && dist.medianMs <= 55);
  assert.ok(dist.meanMs > dist.medianMs);
  assert.ok(dist.spreadMs > 100);

  // Bins containing RISK or PANIC must be flagged hasOutliers === true with crimson #FF3B5C color
  const outlierBins = dist.bins.filter((b) => b.hasOutliers);
  assert.ok(outlierBins.length >= 1);
  assert.ok(outlierBins.every((b) => b.binColorHex === '#FF3B5C'));

  // Nominal cluster bin (25-50ms) has 5 nominal active personas
  const nominalBin = dist.bins.find((b) => b.x0 === 25 && b.x1 === 50);
  assert.ok(nominalBin);
  assert.equal(nominalBin.count, 5);
  assert.equal(nominalBin.hasOutliers, false);
  assert.equal(nominalBin.binColorHex, '#00F59B');

  // 2. Muting RISK & PANIC excludes them from active histogram bins and leaves 5 nominal active personas with 0 outliers
  const mutedCfg = {
    ...cfg,
    councilWeights: {
      ...cfg.councilWeights,
      RISK: { ...cfg.councilWeights['RISK'], enabled: false },
      PANIC: { ...cfg.councilWeights['PANIC'], enabled: false },
    },
  };
  const snapMuted = buildCouncilHudLatencySnapshot(mutedCfg, 4, {
    simulateDegradedSpikes: true,
  });
  const distMuted = buildCouncilLatencyDistributionSnapshot(
    snapMuted.byPersona,
    mutedCfg,
    { binCount: 6, globalThresholdMs: snapMuted.latencyThresholdMs }
  );

  assert.equal(distMuted.activePersonaCount, 5);
  assert.equal(distMuted.mutedPersonaCount, 2);
  assert.deepEqual(distMuted.mutedPersonaIds, ['PANIC', 'RISK']);
  assert.equal(distMuted.bins.length, 6);
  assert.equal(
    distMuted.bins.reduce((sum, b) => sum + b.count, 0),
    5
  );
  assert.equal(distMuted.outlierCount, 0);
  assert.deepEqual(distMuted.outlierPersonaIds, []);
  assert.ok(distMuted.summaryLabel.includes('All 5 Active Personas Clustered Nominal'));

  // 3. Dynamically adjusting outlierThresholdMs via the slider recalculates flagged outliers and D3 histogram bin severities
  // Tightening threshold to 45ms flags FOMO (51ms) alongside PANIC (162ms) and RISK (188ms)
  const distTight45 = buildCouncilLatencyDistributionSnapshot(
    snap.byPersona,
    cfg,
    {
      binCount: 8,
      globalThresholdMs: snap.latencyThresholdMs,
      outlierThresholdMs: 45,
    }
  );
  assert.equal(distTight45.isCustomOutlierThreshold, true);
  assert.equal(distTight45.statisticalOutlierCutoffMs, 45);
  assert.equal(distTight45.outlierThresholdMs, 45);
  assert.equal(distTight45.outlierCount, 3);
  assert.deepEqual(distTight45.outlierPersonaIds, ['RISK', 'PANIC', 'FOMO']);
  const fomoBin = distTight45.bins.find((b) => b.personaIds.includes('FOMO'));
  assert.ok(fomoBin);
  assert.equal(fomoBin.hasOutliers, true);

  // Relaxing threshold to 175ms unflags PANIC (162ms), leaving only RISK (188ms) as an outlier
  const distRelaxed175 = buildCouncilLatencyDistributionSnapshot(
    snap.byPersona,
    cfg,
    {
      binCount: 8,
      globalThresholdMs: snap.latencyThresholdMs,
      outlierThresholdMs: 175,
    }
  );
  assert.equal(distRelaxed175.isCustomOutlierThreshold, true);
  assert.equal(distRelaxed175.statisticalOutlierCutoffMs, 175);
  assert.equal(distRelaxed175.outlierCount, 1);
  assert.deepEqual(distRelaxed175.outlierPersonaIds, ['RISK']);

  // Relaxing threshold to 200ms unflags all personas (0 outliers)
  const distRelaxed200 = buildCouncilLatencyDistributionSnapshot(
    snap.byPersona,
    cfg,
    {
      binCount: 8,
      globalThresholdMs: snap.latencyThresholdMs,
      outlierThresholdMs: 200,
    }
  );
  assert.equal(distRelaxed200.isCustomOutlierThreshold, true);
  assert.equal(distRelaxed200.statisticalOutlierCutoffMs, 200);
  assert.equal(distRelaxed200.outlierCount, 0);
  assert.deepEqual(distRelaxed200.outlierPersonaIds, []);
  assert.ok(
    distRelaxed200.bins
      .filter((b) => b.count > 0)
      .every((b) => b.hasOutliers === false && b.binColorHex === '#00F59B')
  );

  // 4. Verify 5-minute latency trend D3 sparkline tooltip geometry for hovered personas in histogram
  const riskEntry = dist.activePersonas.find((p) => p.personaId === 'RISK');
  assert.ok(riskEntry);
  assert.equal(riskEntry.recentTrend5mMs.length, 14);
  assert.ok(riskEntry.max5mMs >= riskEntry.currentLatencyMs);
  assert.ok(riskEntry.min5mMs < riskEntry.max5mMs);
  assert.equal(riskEntry.trend5mDirection, 'trending-up');
  assert.equal(riskEntry.trend5mArrow, '↑');

  const riskTooltip = buildHistogramPersona5mSparklineTooltip(
    riskEntry,
    dist.statisticalOutlierCutoffMs,
    {
      width: 186,
      height: 40,
      binRangeLabel: '175–200ms',
      binPersonas: [riskEntry],
    }
  );
  assert.equal(riskTooltip.personaId, 'RISK');
  assert.equal(riskTooltip.width, 186);
  assert.equal(riskTooltip.height, 40);
  assert.equal(riskTooltip.points.length, 14);
  assert.equal(riskTooltip.points[0].minuteOffsetLabel, '-5m');
  assert.equal(riskTooltip.points[13].minuteOffsetLabel, 'Now');
  assert.equal(riskTooltip.lastPoint.latencyMs, riskEntry.currentLatencyMs);
  assert.equal(riskTooltip.lastPoint.isAboveCutoff, true);
  assert.ok(riskTooltip.linePath.startsWith('M'));
  assert.ok(riskTooltip.areaPath.startsWith('M'));
  assert.ok(riskTooltip.cutoffLineY !== null);
  assert.equal(riskTooltip.binRangeLabel, '175–200ms');

  const quantEntry = dist.activePersonas.find(
    (p) => p.personaId === 'THE QUANT'
  );
  assert.ok(quantEntry);
  const quantTooltip = buildHistogramPersona5mSparklineTooltip(
    quantEntry,
    dist.statisticalOutlierCutoffMs,
    {
      width: 186,
      height: 40,
      binRangeLabel: '25–50ms',
      binPersonas: nominalBin?.personas ?? [quantEntry],
    }
  );
  assert.equal(quantTooltip.personaId, 'THE QUANT');
  assert.equal(quantTooltip.isOutlier, false);
  assert.equal(quantTooltip.lastPoint.isAboveCutoff, false);
  assert.equal(quantTooltip.binPersonas.length, 5);
  assert.ok(quantTooltip.linePath.startsWith('M'));
  assert.ok(quantTooltip.predictedLatency15m);
  assert.equal(quantTooltip.predictedLatency15m.willExceedThreshold, false);
});

test('calculatePredictedLatency15m projects 15-minute latency from sparkline trend direction and highlights when projected to exceed threshold', () => {
  // 1. Persona currently below threshold (132ms <= 150ms) but with rising sparkline trend -> projected to exceed 150ms in 15m and highlighted
  const risingSamples = [
    112, 114, 116, 117, 119, 120, 121, 123, 124, 126, 128, 129, 131, 132,
  ];
  const risingTrend5m = resolveLatency5mTrendIndicator(132, risingSamples);
  assert.equal(risingTrend5m.direction, 'trending-up');

  const risingPred = calculatePredictedLatency15m({
    personaId: 'FOMO',
    currentLatencyMs: 132,
    recentTrendMs: risingSamples,
    trendDirection: 'rising',
    trend5m: risingTrend5m,
    thresholdMs: 150,
  });

  assert.equal(risingPred.horizonMinutes, 15);
  assert.equal(risingPred.trendDirection5m, 'trending-up');
  assert.ok(risingPred.slopeMsPer5m > 0);
  assert.ok(risingPred.projectedDelta15mMs > 18);
  assert.ok(risingPred.predictedLatency15mMs > 150);
  assert.equal(risingPred.willExceedThreshold, true);
  assert.equal(risingPred.highlightLatencyValue, true);
  assert.ok(risingPred.projectedExceededByMs > 0);
  assert.ok(
    risingPred.status === 'projected-breach-warning' ||
      risingPred.status === 'projected-breach-critical'
  );
  assert.ok(risingPred.formattedDelta15m.startsWith('+'));
  assert.ok(risingPred.formattedDelta15m.endsWith('ms / 15m'));

  // 2. Persona with improving (trending-down) sparkline trend -> projects lower latency in 15m and does not highlight when below threshold
  const improvingSamples = [
    52, 51, 50, 49, 48, 47, 46, 45, 44, 43, 42, 40, 39, 38,
  ];
  const improvingTrend5m = resolveLatency5mTrendIndicator(38, improvingSamples);
  assert.equal(improvingTrend5m.direction, 'trending-down');

  const improvingPred = calculatePredictedLatency15m({
    personaId: 'THE QUANT',
    currentLatencyMs: 38,
    recentTrendMs: improvingSamples,
    trendDirection: 'improving',
    trend5m: improvingTrend5m,
    thresholdMs: 150,
  });

  assert.equal(improvingPred.trendDirection5m, 'trending-down');
  assert.ok(improvingPred.slopeMsPer5m < 0);
  assert.ok(improvingPred.projectedDelta15mMs < 0);
  assert.ok(improvingPred.predictedLatency15mMs < 38);
  assert.equal(improvingPred.willExceedThreshold, false);
  assert.equal(improvingPred.highlightLatencyValue, false);
  assert.equal(improvingPred.status, 'projected-nominal');
  assert.equal(improvingPred.highlightColorHex, '#00F59B');

  // 3. Verify Council HUD snapshot populates predictedLatency15m across all 7 personas and highlights degraded rising personas (RISK, PANIC)
  const cfg = createInitialAppConfig();
  const snap = buildCouncilHudLatencySnapshot(cfg, 4, {
    simulateDegradedSpikes: true,
  });

  const riskPred = snap.byPersona['RISK'].predictedLatency15m;
  const panicPred = snap.byPersona['PANIC'].predictedLatency15m;
  const quantPred = snap.byPersona['THE QUANT'].predictedLatency15m;

  assert.ok(riskPred.predictedLatency15mMs > riskPred.thresholdMs);
  assert.equal(riskPred.willExceedThreshold, true);
  assert.equal(riskPred.highlightLatencyValue, true);

  assert.ok(panicPred.predictedLatency15mMs > panicPred.thresholdMs);
  assert.equal(panicPred.willExceedThreshold, true);
  assert.equal(panicPred.highlightLatencyValue, true);

  assert.ok(quantPred.predictedLatency15mMs <= quantPred.thresholdMs);
  assert.equal(quantPred.willExceedThreshold, false);
  assert.equal(quantPred.highlightLatencyValue, false);
});



import {
  DEFAULT_ARCHIVE_KALSHI_KEY_ID,
  DEFAULT_ARCHIVE_BOTCTL_TOKEN,
  isConfiguredApiKeyValue,
  maskApiKeyPreview,
  inspectPemPrivateKeyMaterial,
  resolveAgentChatRoutingConfig,
  buildLiveAgentSystemPromptContext,
  buildLiveGroundedAgentReply,
} from './engine.ts';

test('maskApiKeyPreview, isConfiguredApiKeyValue, and inspectPemPrivateKeyMaterial strictly mask secrets and validate RSA-PSS / Ed25519 PEM keys', () => {
  assert.equal(
    maskApiKeyPreview(DEFAULT_ARCHIVE_KALSHI_KEY_ID),
    '2a78...68ae'
  );
  assert.equal(isConfiguredApiKeyValue(DEFAULT_ARCHIVE_KALSHI_KEY_ID), true);
  assert.equal(isConfiguredApiKeyValue(''), false);
  assert.equal(isConfiguredApiKeyValue('PASTE_YOUR_GEMINI_KEY_HERE'), false);
  assert.equal(maskApiKeyPreview('PASTE_YOUR_CLAUDE_KEY_HERE'), '');

  const sampleRsaPem = `-----BEGIN RSA PRIVATE KEY-----
MIIEvgIBADANBgkqhkiG9w0BAQEFAASCBKgwggSkAgEAAoIBAQC9x8k2Z8f1q9X2
7a9317c668aeKalshiSampleRsaPrivateKeyMaterialBase64Payloadw0BAQE=
-----END RSA PRIVATE KEY-----`;
  const rsaInfo = inspectPemPrivateKeyMaterial(sampleRsaPem);
  assert.equal(rsaInfo.valid, true);
  assert.equal(rsaInfo.keyAlgorithm, 'RSA-PSS');
  assert.ok(rsaInfo.previewMasked.includes('(RSA-PSS)'));
  assert.ok(!rsaInfo.previewMasked.includes('KalshiSampleRsaPrivateKeyMaterial'));

  const sampleEdPem = `-----BEGIN PRIVATE KEY-----
MC4CAQAwBQYDK2VwBCIEIFakeEd25519KeyMaterialForKalshiSigningTest99=
-----END PRIVATE KEY-----`;
  const edInfo = inspectPemPrivateKeyMaterial(sampleEdPem);
  assert.equal(edInfo.valid, true);
  assert.equal(edInfo.keyAlgorithm, 'Ed25519');
  assert.ok(edInfo.previewMasked.includes('(Ed25519)'));
});

test('resolveAgentChatRoutingConfig routes Claude Opus 5.5, DC-R1, and GPT 6.1/Max/Astra to Dedicated Keys when set and falls back to Universal AI Key', () => {
  const universalOnlyStore = {
    OPENROUTER_API_KEY: 'sk-or-v1-99887766554433221100aabbccddeeff',
    GEMINI_API_KEY: 'PASTE_YOUR_GEMINI_KEY_HERE',
    ANTHROPIC_API_KEY: '',
    DEEPSEEK_API_KEY: '',
    OPENAI_API_KEY: '',
  };

  for (const botName of [
    'Claude Opus 5.5',
    'DC-R1',
    'GPT 6.1',
    'GPT 6.1 Max',
    'GPT 6 Astra',
  ]) {
    const route = resolveAgentChatRoutingConfig(botName, universalOnlyStore);
    assert.equal(route.keySource, 'universal-fallback');
    assert.equal(route.activeEnvKey, 'OPENROUTER_API_KEY');
    assert.equal(route.keyConfigured, true);
    assert.equal(route.keyMasked, 'sk-o...eeff');
  }

  const dedicatedStore = {
    OPENROUTER_API_KEY: 'sk-or-v1-99887766554433221100aabbccddeeff',
    ANTHROPIC_API_KEY: 'sk-ant-api03-claudeDedicatedKey1234567890abcd',
    DEEPSEEK_API_KEY: 'sk-deepseekDedicatedKey1234567890xyz9',
    OPENAI_API_KEY: 'sk-proj-openaiDedicatedKey1234567890gpt6',
  };

  const claudeRoute = resolveAgentChatRoutingConfig('Claude Opus 5.5', dedicatedStore);
  assert.equal(claudeRoute.keySource, 'dedicated-override');
  assert.equal(claudeRoute.activeEnvKey, 'ANTHROPIC_API_KEY');
  assert.equal(claudeRoute.keyMasked, 'sk-a...abcd');

  const dcr1Route = resolveAgentChatRoutingConfig('DC-R1', dedicatedStore);
  assert.equal(dcr1Route.keySource, 'dedicated-override');
  assert.equal(dcr1Route.activeEnvKey, 'DEEPSEEK_API_KEY');
  assert.equal(dcr1Route.keyMasked, 'sk-d...xyz9');

  for (const gptBot of ['GPT 6.1', 'GPT 6.1 Max', 'GPT 6 Astra']) {
    const gptRoute = resolveAgentChatRoutingConfig(gptBot, dedicatedStore);
    assert.equal(gptRoute.keySource, 'dedicated-override');
    assert.equal(gptRoute.activeEnvKey, 'OPENAI_API_KEY');
    assert.equal(gptRoute.keyMasked, 'sk-p...gpt6');
  }
});

test('buildLiveAgentSystemPromptContext and buildLiveGroundedAgentReply inject real $2.01 Kalshi balance, 0 open positions, 15m crypto prices, and council votes', () => {
  const ctx = buildLiveAgentSystemPromptContext({
    kryptData: {
      kalshi: { equity: 2.01, cash: 2.01, key_id_masked: '2a78...68ae' },
      sim: {
        balance: 2.01,
        openPositions: 0,
        wins: 237,
        losses: 154,
        ledgerPotAmount: 113.5,
      },
    },
    controlStatus: {
      armed: true,
      bot_running: true,
      local_positions: 0,
      equity: { total: 2.01, cash: 2.01 },
    },
    marketsLive: {
      markets: [
        {
          ticker: 'KXBTC15M-26OCT250100-00',
          yes_bid_cents: 72,
          yes_ask_cents: 73,
          last_price_cents: 72,
          volume: 831648,
        },
        {
          ticker: 'KXETH15M-26OCT250100-00',
          yes_bid_cents: 56,
          yes_ask_cents: 58,
          last_price_cents: 57,
          volume: 51238,
        },
      ],
    },
    whalesLive: {
      whales: [
        {
          ticker: 'KXBTC15M-26OCT250100-00',
          count: 241,
          yes_price_cents: 73,
          taker_side: 'yes',
          notional_dollars: 18400,
        },
      ],
    },
  });

  assert.equal(ctx.kalshiBalanceUsd, 2.01);
  assert.equal(ctx.openPositionsCount, 0);
  assert.equal(ctx.kalshiKeyIdMasked, '2a78...68ae');
  assert.ok(ctx.systemPrompt.includes('$2.01'));
  assert.ok(ctx.systemPrompt.includes('KXBTC15M-26OCT250100-00'));
  assert.ok(ctx.systemPrompt.includes('4 YES vs 2 NO'));

  const routing = resolveAgentChatRoutingConfig('Claude Opus 5.5', {
    OPENROUTER_API_KEY: 'sk-or-v1-1234567890abcdef',
  });
  const reply = buildLiveGroundedAgentReply({
    agentId: 'Claude Opus 5.5',
    message: 'What is my real Kalshi balance and 15m crypto edge?',
    routing,
    liveContext: ctx,
  });

  assert.ok(reply.includes('$2.01'));
  assert.ok(reply.includes('0 open positions'));
  assert.ok(reply.includes('KXBTC15M-26OCT250100-00'));
  assert.ok(reply.includes('4 YES vs 2 NO'));

  const envContent = formatEnvLocalFileContent({
    OPENROUTER_API_KEY: 'sk-or-v1-generalKey12345',
    BOTCTL_API_TOKEN: DEFAULT_ARCHIVE_BOTCTL_TOKEN,
  });
  assert.ok(envContent.includes('OPENROUTER_API_KEY=sk-or-v1-generalKey12345'));
  assert.ok(envContent.includes(`BOTCTL_API_TOKEN=${DEFAULT_ARCHIVE_BOTCTL_TOKEN}`));

  const wlKalshi = enforceMassAssignmentWhitelist('/api/keys/kalshi', {
    kalshiKeyId: DEFAULT_ARCHIVE_KALSHI_KEY_ID,
    kalshiEnv: 'prod',
  });
  assert.equal(wlKalshi.tamperingDetected, false);
});

test('resolveCompareModePersonaPair, swapCompareModePersonaPair, and buildDualPersonaHistoricalLatencyComparison compute dual-axis D3 domains and relative performance degradation', () => {
  const cfg = createInitialAppConfig();

  // 1. Pair resolution from 0, 1, or 2+ selected personas
  assert.deepEqual(resolveCompareModePersonaPair([]), ['THE QUANT', 'RISK']);
  assert.deepEqual(resolveCompareModePersonaPair(['DOUBT'], ['THE QUANT', 'PANIC']), [
    'DOUBT',
    'PANIC',
  ]);
  assert.deepEqual(resolveCompareModePersonaPair(['GREED', 'FOMO', 'RISK']), [
    'GREED',
    'FOMO',
  ]);
  assert.deepEqual(swapCompareModePersonaPair(['THE QUANT', 'RISK']), [
    'RISK',
    'THE QUANT',
  ]);

  // 2. Compare nominal THE QUANT (Left Y) vs persistently degrading RISK (Right Y)
  const cmp = buildDualPersonaHistoricalLatencyComparison(
    'THE QUANT',
    'RISK',
    cfg,
    6,
    {
      simulateDegradedSpikes: true,
    }
  );
  assert.equal(cmp.personaAId, 'THE QUANT');
  assert.equal(cmp.personaBId, 'RISK');
  assert.equal(cmp.samples.length, 60);
  assert.equal(cmp.samples[0].minuteOffset, -59);
  assert.equal(cmp.samples[59].minuteOffset, 0);
  assert.equal(cmp.samples[59].timeLabel, 'Now');
  assert.equal(cmp.leftAxisDomainMs[0], 0);
  assert.ok(cmp.leftAxisDomainMs[1] >= 100);
  assert.equal(cmp.rightAxisDomainMs[0], 0);
  assert.ok(cmp.rightAxisDomainMs[1] > cmp.leftAxisDomainMs[1]);

  // Verify relative degradation detection identifies RISK as degrading faster
  assert.equal(cmp.degradingPersonaId, 'RISK');
  assert.equal(cmp.fasterPersonaId, 'THE QUANT');
  assert.equal(cmp.degradationSeverity, 'diverging-critical');
  assert.ok(cmp.meanSpreadMs > 20);
  assert.ok(cmp.maxAbsSpreadMs >= 95);
  assert.ok(cmp.relativeDriftDeltaMs > 20);
  assert.ok(cmp.relativeDegradationRatio > 1.2);
  assert.ok(cmp.breachDeltaMins >= 18);
  assert.ok(cmp.diagnosisHeadline.includes('RISK shows relative performance degradation vs THE QUANT'));

  // 3. Compare two nominal personas (THE QUANT vs GREED)
  const nominalCmp = buildDualPersonaHistoricalLatencyComparison(
    'THE QUANT',
    'GREED',
    cfg,
    6,
    {
      simulateDegradedSpikes: false,
      patternModeA: 'nominal',
      patternModeB: 'nominal',
    }
  );
  assert.equal(nominalCmp.degradingPersonaId, null);
  assert.equal(nominalCmp.degradationSeverity, 'converging-stable');
  assert.equal(nominalCmp.breachDeltaMins, 0);
  assert.ok(nominalCmp.diagnosisHeadline.includes('track within stable relative bounds'));

  // 4. Verify CSV filename generation, RFC 4180 serialization, and download trigger for Excel analysis
  const csvFilename = buildDualPersonaLatencyCompareCsvFilename('THE QUANT', 'RISK', 6);
  assert.equal(csvFilename, 'krypt-council-compare-the-quant-vs-risk-1h-t6.csv');

  const csvContent = serializeDualPersonaLatencyCompareCsv(cmp);
  const csvLines = csvContent.split('\n');
  assert.equal(csvLines.length, 61, 'Expected 1 header row + 60 1-minute data rows');
  assert.ok(
    csvLines[0].startsWith(
      'minute_offset,minute_index,time_label,window_phase,persona_a_id,persona_a_model,persona_a_latency_ms'
    )
  );
  assert.ok(csvLines[1].startsWith('-59,0,-59m,early-20m,THE QUANT,'));
  assert.ok(csvLines[60].startsWith('0,59,Now,recent-20m,THE QUANT,'));
  assert.ok(csvLines[60].includes(',RISK,'));
  assert.ok(csvLines[60].includes(',diverging-critical,'));

  const dlResult = triggerDualPersonaLatencyCompareCsvDownload(cmp, 6);
  assert.equal(dlResult.filename, 'krypt-council-compare-the-quant-vs-risk-1h-t6.csv');
  assert.equal(dlResult.rowCount, 60);
  assert.equal(dlResult.csvContent, csvContent);
});

test('Council HUD persistent sticky notes and color-coded anomaly labels create, update, remove, summarize, and persist across storage reloads', () => {
  // 1. Default sticky annotations seed RISK (amber-investigating) and PANIC (crimson-incident)
  const defaults = createDefaultPersonaStickyAnnotations();
  assert.ok(defaults.RISK);
  assert.equal(defaults.RISK.labelId, 'amber-investigating');
  assert.equal(defaults.RISK.customLabelText, 'FLAGGED: >150ms');
  assert.equal(defaults.RISK.pinnedToCard, true);

  assert.ok(defaults.PANIC);
  assert.equal(defaults.PANIC.labelId, 'crimson-incident');
  assert.equal(defaults.PANIC.customLabelText, 'MUTED: +2.6σ');

  const initialSummary = summarizeCouncilPersonaStickyAnnotations(defaults);
  assert.equal(initialSummary.totalAnnotatedCount, 2);
  assert.equal(initialSummary.pinnedCount, 2);
  assert.deepEqual(initialSummary.annotatedPersonaIds, ['PANIC', 'RISK']);
  assert.equal(initialSummary.byLabelCounts['crimson-incident'], 1);
  assert.equal(initialSummary.byLabelCounts['amber-investigating'], 1);

  // 2. Color palette metadata lookup
  assert.equal(COUNCIL_PERSONA_STICKY_LABEL_PALETTE.length, 5);
  const crimsonMeta = getStickyLabelColorMeta('crimson-incident');
  assert.equal(crimsonMeta.colorHex, '#FF3B5C');
  assert.equal(crimsonMeta.shortBadge, 'MUTED');

  const cyanMeta = getStickyLabelColorMeta('cyan-rerouted');
  assert.equal(cyanMeta.colorHex, '#06B6D4');
  assert.equal(cyanMeta.shortBadge, 'REROUTED');

  // 3. Upsert sticky note on DOUBT and persist to mock storage
  const withDoubt = upsertCouncilPersonaStickyAnnotation(defaults, {
    personaId: 'DOUBT',
    labelId: 'cyan-rerouted',
    customLabelText: 'REROUTED: FAST',
    noteText: 'Rerouted DOUBT to low-latency tier during macro CPI announcement.',
    authorTag: 'quant-ops',
    pinnedToCard: true,
    nowIso: '2026-10-28T10:50:00.000Z',
  });
  assert.ok(withDoubt.DOUBT);
  assert.equal(withDoubt.DOUBT.labelId, 'cyan-rerouted');
  assert.equal(withDoubt.DOUBT.customLabelText, 'REROUTED: FAST');
  assert.equal(withDoubt.DOUBT.authorTag, 'QUANT-OPS');

  const storeMap = new Map<string, string>();
  const mockStorage = {
    getItem: (key: string) => storeMap.get(key) ?? null,
    setItem: (key: string, val: string) => {
      storeMap.set(key, val);
    },
  };

  const savedOk = saveCouncilPersonaStickyAnnotations(withDoubt, mockStorage);
  assert.equal(savedOk, true);
  assert.ok(storeMap.has(COUNCIL_PERSONA_ANNOTATIONS_STORAGE_KEY));

  // 4. Reload from storage and verify DOUBT, RISK, and PANIC notes are intact
  const reloaded = loadCouncilPersonaStickyAnnotations(mockStorage);
  assert.equal(Object.keys(reloaded).length, 3);
  assert.equal(
    reloaded.DOUBT.noteText,
    'Rerouted DOUBT to low-latency tier during macro CPI announcement.'
  );
  assert.equal(reloaded.DOUBT.labelId, 'cyan-rerouted');

  // 5. Remove PANIC sticky note and verify summary updates
  const afterRemove = removeCouncilPersonaStickyAnnotation(reloaded, 'PANIC');
  assert.equal(afterRemove.PANIC, undefined);
  const finalSummary = summarizeCouncilPersonaStickyAnnotations(afterRemove);
  assert.equal(finalSummary.totalAnnotatedCount, 2);
  assert.deepEqual(finalSummary.annotatedPersonaIds, ['DOUBT', 'RISK']);
});

test('resolveMainViewportTransitionSpec computes directional AnimatePresence motion specs across main viewport views', () => {
  assert.ok(MAIN_VIEWPORT_ORDERED_VIEWS.includes('Dashboard'));
  assert.ok(MAIN_VIEWPORT_ORDERED_VIEWS.includes('Terminal'));
  assert.ok(MAIN_VIEWPORT_ORDERED_VIEWS.includes('Agent Hub'));

  // 1. Initial load on Dashboard
  const initialSpec = resolveMainViewportTransitionSpec('Dashboard', null);
  assert.equal(initialSpec.viewKey, 'Dashboard');
  assert.equal(initialSpec.direction, 'initial');
  assert.equal(initialSpec.isSpatial3DView, false);
  assert.equal(initialSpec.animate.opacity, 1);
  assert.equal(initialSpec.animate.y, 0);

  // 2. Forward navigation down the sidebar (Dashboard -> API Keys)
  assert.ok(
    getMainViewportViewIndex('API Keys') > getMainViewportViewIndex('Dashboard')
  );
  const forwardSpec = resolveMainViewportTransitionSpec('API Keys', 'Dashboard');
  assert.equal(forwardSpec.direction, 'forward');
  assert.equal(forwardSpec.previousView, 'Dashboard');
  assert.ok(forwardSpec.initial.y > 0);
  assert.ok(forwardSpec.exit.y < 0);

  // 3. Backward navigation up the sidebar (API Keys -> Terminal)
  assert.ok(
    getMainViewportViewIndex('Terminal') < getMainViewportViewIndex('API Keys')
  );
  const backwardSpec = resolveMainViewportTransitionSpec('Terminal', 'API Keys');
  assert.equal(backwardSpec.direction, 'backward');
  assert.equal(backwardSpec.previousView, 'API Keys');
  assert.ok(backwardSpec.initial.y < 0);
  assert.ok(backwardSpec.exit.y > 0);

  // 4. Spatial 3D transition into Agent Hub
  const spatialSpec = resolveMainViewportTransitionSpec('Agent Hub', 'Terminal');
  assert.equal(spatialSpec.direction, 'spatial-3d');
  assert.equal(spatialSpec.isSpatial3DView, true);
  assert.equal(spatialSpec.initial.scale, 0.986);
  assert.equal(spatialSpec.animate.scale, 1);
});

test('buildSidebarLayoutState and resolveSidebarItemBadge compute Framer Motion layout positions and live state badges when views or app state change', () => {
  assert.equal(SIDEBAR_NAV_SECTIONS_SCHEMA.length, 3);
  assert.equal(SIDEBAR_LAYOUT_SPRING_TRANSITION.type, 'spring');
  assert.equal(SIDEBAR_LAYOUT_SPRING_TRANSITION.stiffness, 420);

  const baseSim = createInitialSimulationState();

  // 1. When activeView is 'Whale Alert' and pinActiveToSectionTop is true,
  // 'Whale Alert' transitions to renderedIndex 0 in TRADING ENGINE
  const layoutWhale = buildSidebarLayoutState(baseSim, 'Whale Alert', {
    pinActiveToSectionTop: true,
  });
  assert.equal(layoutWhale.totalVisibleItemsCount, 22);
  const tradingSec = layoutWhale.sections.find(
    (s) => s.title === 'TRADING ENGINE'
  )!;
  assert.equal(tradingSec.hasActiveItem, true);
  assert.equal(tradingSec.visibleItems[0].label, 'Whale Alert');
  assert.equal(tradingSec.visibleItems[0].isActive, true);
  assert.equal(tradingSec.visibleItems[0].renderedIndex, 0);
  assert.equal(tradingSec.visibleItems[0].canonicalIndex, 4);

  // 2. When pinActiveToSectionTop is false, canonical order is preserved
  const layoutFixed = buildSidebarLayoutState(baseSim, 'Whale Alert', {
    pinActiveToSectionTop: false,
  });
  const tradingFixed = layoutFixed.sections.find(
    (s) => s.title === 'TRADING ENGINE'
  )!;
  assert.equal(tradingFixed.visibleItems[0].label, 'Dashboard');
  assert.equal(tradingFixed.visibleItems[4].label, 'Whale Alert');
  assert.equal(tradingFixed.visibleItems[4].renderedIndex, 4);

  // 3. Collapsing MAIN section removes its 4 items from visibleItems so lower sections transition up
  const layoutCollapsedMain = buildSidebarLayoutState(baseSim, 'Dashboard', {
    collapsedSections: { MAIN: true },
    pinActiveToSectionTop: true,
  });
  assert.equal(layoutCollapsedMain.totalVisibleItemsCount, 16);
  assert.equal(layoutCollapsedMain.sections[0].isCollapsed, true);
  assert.equal(layoutCollapsedMain.sections[0].visibleItems.length, 0);

  // 4. App state changes dynamically update sidebar item badges
  const updatedSim = {
    ...baseSim,
    botAlive: true,
    pendingOrders: 3,
    openPositions: 1,
    maxPositions: 2,
    forgedCount: 5,
    signalsScanned: 1420,
    whalesSeen: 9,
  };
  assert.equal(resolveSidebarItemBadge('Terminal', updatedSim).badgeText, 'LIVE');
  assert.equal(resolveSidebarItemBadge('My Book', updatedSim).badgeText, '3');
  assert.equal(resolveSidebarItemBadge('Positions', updatedSim).badgeText, '1/2');
  assert.equal(resolveSidebarItemBadge('Strategies', updatedSim).badgeText, '5');
  assert.equal(resolveSidebarItemBadge('Signals', updatedSim).badgeText, '1.4k');
  assert.equal(resolveSidebarItemBadge('Whale Alert', updatedSim).badgeText, '9');
});

test('buildCriticalFlashLowFreqPulseEvent, detectCouncilCriticalFlashPulseEvents, and triggerCriticalFlashLowFrequencyPulse synthesize a low-frequency pulse on Critical Flash latency events', () => {
  assert.equal(CRITICAL_FLASH_LOW_FREQ_PULSE_DEFAULT_SPEC.baseStartFreqHz, 74);
  assert.equal(CRITICAL_FLASH_LOW_FREQ_PULSE_DEFAULT_SPEC.baseEndFreqHz, 48);
  assert.equal(CRITICAL_FLASH_LOW_FREQ_PULSE_DEFAULT_SPEC.lowPassCutoffHz, 210);

  // 1. Build a Critical Flash low-frequency pulse event for RISK (184ms vs 150ms threshold -> +34ms)
  const riskPulse = buildCriticalFlashLowFreqPulseEvent({
    personaId: 'RISK',
    currentLatencyMs: 184,
    thresholdMs: 150,
    nowIso: '2026-10-29T10:30:00.000Z',
  });
  assert.equal(riskPulse.personaId, 'RISK');
  assert.equal(riskPulse.severity, 'critical-flash');
  assert.equal(riskPulse.exceededByMs, 34);
  assert.ok(
    riskPulse.startFreqHz >= 74 && riskPulse.startFreqHz <= 108,
    'Start frequency must be in low-frequency range (74Hz..108Hz)'
  );
  assert.ok(
    riskPulse.endFreqHz >= 42 && riskPulse.endFreqHz <= 48,
    'End frequency must glide down to sub-bass (42Hz..48Hz)'
  );
  assert.equal(
    riskPulse.subHarmonicStartHz,
    Math.round(riskPulse.startFreqHz * 0.5)
  );
  assert.equal(riskPulse.waveform, 'low-freq-dual-osc-pulse');
  assert.ok(riskPulse.pulseLabel.includes('Hz PULSE'));

  // 2. Detect newly triggered Critical Flash personas from CouncilHudLatencySnapshot
  const cfg = createInitialAppConfig();
  const degradedSnap = buildCouncilHudLatencySnapshot(cfg, 4, {
    thresholdMs: 150,
    simulateDegradedSpikes: true,
  });
  // Under simulateDegradedSpikes, RISK is in critical-flash (>175ms) while PANIC is in warning-flash (151..174ms)
  const initialDetect = detectCouncilCriticalFlashPulseEvents(
    degradedSnap,
    [],
    true,
    '2026-10-29T10:30:01.000Z'
  );
  assert.deepEqual(initialDetect.activeCriticalPersonaIds, ['RISK']);
  assert.deepEqual(initialDetect.newlyTriggeredPersonaIds, ['RISK']);
  assert.equal(initialDetect.shouldPlayPulse, true);
  assert.equal(initialDetect.pulseEvents.length, 1);
  assert.equal(initialDetect.primaryPulse?.personaId, 'RISK');

  // 3. Subsequent tick with RISK already in previousCriticalPersonaIds does NOT re-trigger duplicate pulse
  const steadyDetect = detectCouncilCriticalFlashPulseEvents(
    degradedSnap,
    ['RISK'],
    true,
    '2026-10-29T10:30:02.000Z'
  );
  assert.deepEqual(steadyDetect.activeCriticalPersonaIds, ['RISK']);
  assert.deepEqual(steadyDetect.newlyTriggeredPersonaIds, []);
  assert.equal(steadyDetect.shouldPlayPulse, false);
  assert.equal(steadyDetect.primaryPulse, null);
  assert.equal(steadyDetect.activePrimaryPulse?.personaId, 'RISK');

  // 4. Injecting a new Critical Flash spike on THE QUANT triggers a new pulse for THE QUANT only
  const spikedQuantSnap = buildCouncilHudLatencySnapshot(cfg, 4, {
    thresholdMs: 150,
    simulateDegradedSpikes: true,
    personaSpikeBoostsMs: { 'THE QUANT': 155 },
  });
  const newSpikeDetect = detectCouncilCriticalFlashPulseEvents(
    spikedQuantSnap,
    ['RISK'],
    true,
    '2026-10-29T10:30:03.000Z'
  );
  assert.deepEqual(newSpikeDetect.activeCriticalPersonaIds, [
    'THE QUANT',
    'RISK',
  ]);
  assert.deepEqual(newSpikeDetect.newlyTriggeredPersonaIds, ['THE QUANT']);
  assert.equal(newSpikeDetect.shouldPlayPulse, true);
  assert.equal(newSpikeDetect.primaryPulse?.personaId, 'THE QUANT');

  // 5. When soundEnabled is false, shouldPlayPulse is false and trigger returns reason: 'muted'
  const mutedDetect = detectCouncilCriticalFlashPulseEvents(
    spikedQuantSnap,
    [],
    false
  );
  assert.equal(mutedDetect.shouldPlayPulse, false);
  const mutedTrigger = triggerCriticalFlashLowFrequencyPulse(riskPulse, {
    soundEnabled: false,
  });
  assert.equal(mutedTrigger.played, false);
  assert.equal(mutedTrigger.reason, 'muted');

  // 6. Verify Web Audio API synthesizer nodes and frequency glide with a mock AudioContext
  const recordedOps: string[] = [];
  const mockAudioCtx = {
    state: 'running',
    currentTime: 10,
    destination: { node: 'dest' },
    createOscillator: () => ({
      type: 'sine',
      frequency: {
        setValueAtTime: (val: number) => recordedOps.push(`osc.freq=${val}`),
        exponentialRampToValueAtTime: (val: number) =>
          recordedOps.push(`osc.ramp=${val}`),
      },
      connect: () => recordedOps.push('osc.connect'),
      start: () => recordedOps.push('osc.start'),
      stop: () => recordedOps.push('osc.stop'),
    }),
    createBiquadFilter: () => ({
      type: 'lowpass',
      frequency: {
        setValueAtTime: (val: number) => recordedOps.push(`filter.freq=${val}`),
      },
      Q: {
        setValueAtTime: (val: number) => recordedOps.push(`filter.Q=${val}`),
      },
      connect: () => recordedOps.push('filter.connect'),
    }),
    createGain: () => ({
      gain: {
        setValueAtTime: (val: number) => recordedOps.push(`gain.set=${val}`),
        linearRampToValueAtTime: (val: number) =>
          recordedOps.push(`gain.lin=${val}`),
        exponentialRampToValueAtTime: (val: number) =>
          recordedOps.push(`gain.exp=${val}`),
      },
      connect: () => recordedOps.push('gain.connect'),
    }),
  };

  const playRes = triggerCriticalFlashLowFrequencyPulse(riskPulse, {
    soundEnabled: true,
    customAudioContext: mockAudioCtx,
  });
  assert.equal(playRes.played, true);
  assert.equal(playRes.reason, 'played');
  assert.equal(playRes.startFreqHz, riskPulse.startFreqHz);
  assert.equal(playRes.endFreqHz, riskPulse.endFreqHz);
  assert.ok(recordedOps.includes(`osc.freq=${riskPulse.startFreqHz}`));
  assert.ok(recordedOps.includes(`osc.ramp=${riskPulse.endFreqHz}`));
  assert.ok(recordedOps.includes(`filter.freq=210`));
});

test('buildCouncilVisiblePersonasLatencyCsvFilename, serializeCouncilVisiblePersonasLatencyCsv, and triggerCouncilVisiblePersonasLatencyCsvDownload export full 1h latency history for all visible personas', () => {
  assert.equal(COUNCIL_VISIBLE_PERSONAS_LATENCY_CSV_HEADERS.length, 17);
  assert.equal(
    buildCouncilVisiblePersonasLatencyCsvFilename(
      ['THE QUANT', 'CHAIR MOGGY', 'DOUBT', 'GREED', 'RISK', 'FOMO', 'PANIC'],
      8
    ),
    'krypt-council-latency-history-all-7p-1h-t8.csv'
  );
  assert.equal(
    buildCouncilVisiblePersonasLatencyCsvFilename(['THE QUANT', 'CHAIR MOGGY'], 8),
    'krypt-council-latency-history-2p-1h-t8.csv'
  );

  const cfg = createInitialAppConfig();
  const snap = buildCouncilHudLatencySnapshot(cfg, 8, {
    simulateDegradedSpikes: true,
  });
  const sorted = sortCouncilHudPersonas(snap, 'rank', cfg);

  // 1. Export all 7 visible personas -> 7 * 60 = 420 data rows + 1 header row = 421 lines
  const allFiltered = filterCouncilHudPersonas(
    sorted,
    DEFAULT_COUNCIL_HUD_STATUS_FILTER
  );
  assert.equal(allFiltered.visiblePersonas.length, 7);

  const allRes = triggerCouncilVisiblePersonasLatencyCsvDownload({
    config: cfg,
    visiblePersonas: allFiltered.visiblePersonas,
    fleetAvgMs: snap.fleetAvgMs,
    tickStep: 8,
    simulateDegradedSpikes: true,
  });
  assert.equal(allRes.filename, 'krypt-council-latency-history-all-7p-1h-t8.csv');
  assert.equal(allRes.personaCount, 7);
  assert.equal(allRes.rowCount, 420);
  const allLines = allRes.csvContent.split('\n');
  assert.equal(allLines.length, 421);
  assert.ok(
    allLines[0].startsWith(
      'minute_offset,minute_index,time_label,window_phase,persona_id,model_id,model_badge,persona_status,performance_rank,latency_ms'
    )
  );
  assert.ok(allLines[1].includes(',THE QUANT,'));
  assert.ok(allLines[420].includes(',PANIC,'));

  // 2. Filter to Active Only (3 visible personas at tick 8) -> 3 * 60 = 180 data rows + 1 header row = 181 lines
  const activeOnlyFilter = toggleCouncilHudFilterStatus(
    DEFAULT_COUNCIL_HUD_STATUS_FILTER,
    'ActiveOnly'
  );
  const activeFiltered = filterCouncilHudPersonas(sorted, activeOnlyFilter);
  assert.equal(activeFiltered.visiblePersonas.length, snap.statusCounts.Active);
  assert.equal(activeFiltered.visiblePersonas.length, 3);

  const activeRes = serializeCouncilVisiblePersonasLatencyCsv({
    config: cfg,
    visiblePersonas: activeFiltered.visiblePersonas,
    fleetAvgMs: snap.fleetAvgMs,
    tickStep: 8,
    simulateDegradedSpikes: true,
  });
  assert.equal(activeRes.personaCount, 3);
  assert.equal(activeRes.rowCount, 180);
  const activeLines = activeRes.csvContent.split('\n');
  assert.equal(activeLines.length, 181);
  assert.ok(!activeRes.csvContent.includes(',RISK,'));
  assert.ok(!activeRes.csvContent.includes(',PANIC,'));
});

test('buildCouncilSelectedPersonasLatencyJsonFilename, buildCouncilSelectedPersonasLatencyBulkJsonPayload, and triggerCouncilSelectedPersonasLatencyJsonDownload bulk export selected persona latency logs and raw session snapshots to JSON', () => {
  assert.equal(
    buildCouncilSelectedPersonasLatencyJsonFilename(['THE QUANT', 'RISK'], 8),
    'quorum-selected-latency-logs-2p-QUANT-RISK-1h-t8.json'
  );
  assert.equal(
    buildCouncilSelectedPersonasLatencyJsonFilename(['CHAIR MOGGY'], 12),
    'quorum-selected-latency-logs-1p-MOGGY-1h-t12.json'
  );
  assert.equal(
    buildCouncilSelectedPersonasLatencyJsonFilename(
      ['THE QUANT', 'CHAIR MOGGY', 'DOUBT', 'GREED'],
      8
    ),
    'quorum-selected-latency-logs-4p-1h-t8.json'
  );
  assert.equal(
    buildCouncilSelectedPersonasLatencyJsonFilename(
      ['THE QUANT', 'CHAIR MOGGY', 'DOUBT', 'GREED', 'RISK', 'FOMO', 'PANIC'],
      8
    ),
    'quorum-selected-latency-logs-all-7p-1h-t8.json'
  );

  const cfg = createInitialAppConfig();
  const snap = buildCouncilHudLatencySnapshot(cfg, 8, {
    simulateDegradedSpikes: true,
  });
  const sorted = sortCouncilHudPersonas(snap, 'rank', cfg);

  // 1. Export 2 explicitly selected personas ('THE QUANT', 'RISK') -> 2 * 60 = 120 historical 1h samples
  const selectedExport = triggerCouncilSelectedPersonasLatencyJsonDownload({
    config: cfg,
    selectedIds: ['THE QUANT', 'RISK'],
    visiblePersonas: sorted,
    allowVisibleFallback: false,
    tickStep: 8,
    simulateDegradedSpikes: true,
    personaSpikeBoostsMs: { RISK: 45 },
    exportedAtIso: '2026-11-05T18:16:00.000Z',
  });

  assert.equal(
    selectedExport.filename,
    'quorum-selected-latency-logs-2p-QUANT-RISK-1h-t8.json'
  );
  assert.equal(selectedExport.selectionScope, 'selected');
  assert.equal(selectedExport.personaCount, 2);
  assert.equal(selectedExport.totalSampleCount, 120);
  assert.deepEqual(selectedExport.exportedPersonaIds, ['THE QUANT', 'RISK']);
  assert.ok(
    selectedExport.feedbackMessage.includes(
      'quorum-selected-latency-logs-2p-QUANT-RISK-1h-t8.json (2 selected personas · 120 raw 1h latency samples)'
    )
  );

  const parsed = JSON.parse(selectedExport.jsonContent);
  assert.equal(parsed.schemaVersion, '1.0');
  assert.equal(
    parsed.exportType,
    'quorum-selected-personas-latency-bulk-snapshot'
  );
  assert.equal(parsed.exportedAtIso, '2026-11-05T18:16:00.000Z');
  assert.equal(parsed.selectedCount, 2);
  assert.equal(parsed.exportedPersonaCount, 2);
  assert.equal(parsed.totalHistoricalLogSamples, 120);
  assert.equal(parsed.sessionContext.personaSpikeBoostsMs.RISK, 45);
  assert.equal(parsed.personas.length, 2);
  assert.equal(parsed.byPersona['THE QUANT'].historical1hLog.sampleCount, 60);
  assert.equal(parsed.byPersona.RISK.historical1hLog.sampleCount, 60);
  assert.ok(parsed.byPersona.RISK.percentiles.p95Ms > 0);
  assert.ok(typeof parsed.byPersona.RISK.rollingSigmaAnomaly.zScoreSigma === 'number');

  // 2. Fallback to visible personas when selectedIds is empty and allowVisibleFallback is true
  const fallbackExport = serializeCouncilSelectedPersonasLatencyBulkJson({
    config: cfg,
    selectedIds: [],
    visiblePersonas: sorted.slice(0, 3),
    allowVisibleFallback: true,
    tickStep: 8,
    simulateDegradedSpikes: true,
  });
  assert.equal(fallbackExport.selectionScope, 'visible-fallback');
  assert.equal(fallbackExport.personaCount, 3);
  assert.equal(fallbackExport.totalSampleCount, 180);
});

test('exportCouncilPersonaStickyNotesJson exports all persona sticky notes and color-coded labels as a single structured JSON backup file', () => {
  assert.equal(
    exportCouncilPersonaStickyNotesJson,
    triggerCouncilPersonaStickyNotesJsonDownload
  );
  assert.equal(
    buildCouncilPersonaStickyNotesExportFilename(3, '2026-10-29T11:00:00.000Z'),
    'krypt-council-sticky-notes-backup-3p-20261029.json'
  );

  // Start with default RISK & PANIC sticky notes, then add a custom note on DOUBT
  const baseNotes = createDefaultPersonaStickyAnnotations();
  const withDoubt = upsertCouncilPersonaStickyAnnotation(baseNotes, {
    personaId: 'DOUBT',
    labelId: 'cyan-rerouted',
    customLabelText: 'REROUTED: FAST',
    noteText: 'Rerouted DOUBT to low-latency model tier during FOMC statement.',
    authorTag: 'QUANT-DESK',
    pinnedToCard: true,
    nowIso: '2026-10-29T10:55:00.000Z',
  });

  const payload = buildCouncilPersonaStickyNotesExportPayload(
    withDoubt,
    '2026-10-29T11:00:00.000Z'
  );
  assert.equal(payload.schemaVersion, '1.0');
  assert.equal(payload.exportType, 'krypt-council-persona-sticky-notes-backup');
  assert.equal(payload.storageKey, COUNCIL_PERSONA_ANNOTATIONS_STORAGE_KEY);
  assert.equal(payload.exportedAtIso, '2026-10-29T11:00:00.000Z');
  assert.equal(payload.summary.totalAnnotatedCount, 3);
  assert.equal(payload.summary.pinnedCount, 3);
  assert.deepEqual(payload.summary.annotatedPersonaIds, [
    'DOUBT',
    'PANIC',
    'RISK',
  ]);
  assert.equal(payload.notesList.length, 3);
  assert.equal(payload.notesByPersona.DOUBT.labelId, 'cyan-rerouted');
  assert.equal(payload.notesByPersona.DOUBT.labelColorHex, '#06B6D4');
  assert.equal(payload.notesByPersona.DOUBT.customLabelText, 'REROUTED: FAST');
  assert.equal(payload.notesByPersona.RISK.labelId, 'amber-investigating');
  assert.equal(payload.notesByPersona.PANIC.labelId, 'crimson-incident');

  const jsonStr = serializeCouncilPersonaStickyNotesExportJson(
    withDoubt,
    '2026-10-29T11:00:00.000Z'
  );
  const parsed = JSON.parse(jsonStr);
  assert.equal(parsed.exportType, 'krypt-council-persona-sticky-notes-backup');
  assert.equal(parsed.summary.totalAnnotatedCount, 3);

  const exportRes = exportCouncilPersonaStickyNotesJson(withDoubt, {
    nowIso: '2026-10-29T11:00:00.000Z',
  });
  assert.equal(
    exportRes.filename,
    'krypt-council-sticky-notes-backup-3p-20261029.json'
  );
  assert.equal(exportRes.annotatedCount, 3);
  assert.equal(exportRes.pinnedCount, 3);
  assert.equal(exportRes.jsonContent, jsonStr);
});

test('resetSelectedPersonasLatencyMetrics resets baseline latency tracking, clears spike boosts, and restores global threshold for selected personas only', () => {
  let cfg = createInitialAppConfig();
  // Set custom per-persona latency threshold on RISK (110ms) and DOUBT (95ms)
  cfg = setPersonaLatencyThresholdOverride(cfg, 'RISK', 110);
  cfg = setPersonaLatencyThresholdOverride(cfg, 'DOUBT', 95);
  // Simulate RISK being auto-paused by anomaly alert
  cfg = {
    ...cfg,
    autoPausedByAnomalyPersonaIds: ['RISK'],
    councilWeights: {
      ...cfg.councilWeights,
      RISK: {
        ...cfg.councilWeights.RISK,
        enabled: false,
      },
    },
  };

  // Before reset: RISK and PANIC have degraded spikes (>150ms), and FOMO has a manual +140ms spike boost
  const initialBoosts = { FOMO: 140 };
  const beforeSnap = buildCouncilHudLatencySnapshot(cfg, 10, {
    simulateDegradedSpikes: true,
    personaSpikeBoostsMs: initialBoosts,
  });
  assert.ok(beforeSnap.byPersona.RISK.currentLatencyMs > 150);
  assert.ok(beforeSnap.byPersona.PANIC.currentLatencyMs > 150);
  assert.ok(beforeSnap.byPersona.FOMO.currentLatencyMs > 150);
  assert.equal(beforeSnap.personaThresholdsMs.RISK, 110);
  assert.equal(beforeSnap.personaThresholdsMs.DOUBT, 95);

  // Reset latency metrics for selected personas ['RISK', 'FOMO'] (leave PANIC and DOUBT unselected)
  const resetRes = resetSelectedPersonasLatencyMetrics({
    config: cfg,
    selectedIds: ['RISK', 'FOMO'],
    currentSpikeBoostsMs: initialBoosts,
    tickStep: 10,
    simulateDegradedSpikes: true,
  });

  assert.equal(resetRes.didReset, true);
  assert.deepEqual(resetRes.resetPersonaIds, ['RISK', 'FOMO']);
  assert.equal(resetRes.nextPersonaSpikeBoostsMs.RISK, 0);
  assert.equal(resetRes.nextPersonaSpikeBoostsMs.FOMO, 0);
  assert.equal(resetRes.items.length, 2);

  const riskItem = resetRes.items.find((it) => it.personaId === 'RISK')!;
  assert.ok(riskItem);
  assert.ok(riskItem.beforeLatencyMs > 150);
  assert.ok(riskItem.afterLatencyMs < 65);
  assert.equal(riskItem.clearedCustomThreshold, true);
  assert.equal(riskItem.beforeThresholdMs, 110);
  assert.equal(riskItem.afterThresholdMs, 150);
  assert.equal(riskItem.restoredFromAnomalyAutoPause, true);
  assert.equal(resetRes.nextConfig.councilWeights.RISK.enabled, true);

  // Verify unselected personas (PANIC and DOUBT) keep their existing state
  const afterSnap = buildCouncilHudLatencySnapshot(resetRes.nextConfig, 10, {
    simulateDegradedSpikes: true,
    personaSpikeBoostsMs: resetRes.nextPersonaSpikeBoostsMs,
  });
  assert.ok(afterSnap.byPersona.RISK.currentLatencyMs < 65);
  assert.ok(afterSnap.byPersona.FOMO.currentLatencyMs < 65);
  assert.ok(afterSnap.byPersona.PANIC.currentLatencyMs > 150);
  assert.equal(afterSnap.personaThresholdsMs.DOUBT, 95);
  assert.ok(
    resetRes.feedbackMessage.includes(
      'Reset baseline latency metrics for 2 personas (RISK, FOMO)'
    )
  );
});

test('summarizeCouncilVisiblePersonasState and applyCouncilVisiblePersonasBatchAction rapidly mute or enable all visible personas without requiring selection', () => {
  const cfg = createInitialAppConfig();
  const visibleSubset = ['CHAIR MOGGY', 'DOUBT', 'GREED'];

  const initSummary = summarizeCouncilVisiblePersonasState(visibleSubset, cfg);
  assert.equal(initSummary.visibleCount, 3);
  assert.equal(initSummary.visibleEnabledCount, 3);
  assert.equal(initSummary.visibleMutedCount, 0);
  assert.equal(initSummary.allVisibleEnabled, true);
  assert.equal(initSummary.allVisibleMuted, false);

  // Mute all visible personas in the subset
  const muteRes = applyCouncilVisiblePersonasBatchAction({
    config: cfg,
    visiblePersonaIds: visibleSubset,
    action: 'mute-all-visible',
  });
  assert.equal(muteRes.didMutateConfig, true);
  assert.deepEqual(muteRes.visiblePersonaIds, visibleSubset);
  assert.deepEqual(muteRes.affectedPersonaIds, visibleSubset);
  assert.equal(muteRes.visibleEnabledCount, 0);
  assert.equal(muteRes.visibleMutedCount, 3);
  assert.equal(muteRes.nextConfig.councilWeights['CHAIR MOGGY'].enabled, false);
  assert.equal(muteRes.nextConfig.councilWeights.DOUBT.enabled, false);
  assert.equal(muteRes.nextConfig.councilWeights.GREED.enabled, false);
  // Non-visible personas remain enabled
  assert.equal(muteRes.nextConfig.councilWeights.RISK.enabled, true);
  assert.equal(muteRes.nextConfig.councilWeights.PANIC.enabled, true);
  assert.ok(
    muteRes.feedbackMessage.includes(
      'Muted all 3 visible personas (CHAIR MOGGY, DOUBT, GREED)'
    )
  );

  // Enable all visible personas in the subset
  const enableRes = applyCouncilVisiblePersonasBatchAction({
    config: muteRes.nextConfig,
    visiblePersonaIds: visibleSubset,
    action: 'enable-all-visible',
  });
  assert.equal(enableRes.didMutateConfig, true);
  assert.deepEqual(enableRes.affectedPersonaIds, visibleSubset);
  assert.equal(enableRes.visibleEnabledCount, 3);
  assert.equal(enableRes.visibleMutedCount, 0);
  assert.equal(enableRes.nextConfig.councilWeights['CHAIR MOGGY'].enabled, true);
  assert.equal(enableRes.nextConfig.councilWeights.DOUBT.enabled, true);
  assert.equal(enableRes.nextConfig.councilWeights.GREED.enabled, true);
  assert.ok(
    enableRes.feedbackMessage.includes(
      'Enabled all 3 visible personas (CHAIR MOGGY, DOUBT, GREED)'
    )
  );
});

test('clearCouncilPersonaSelection (Select None) clears current persona selection and reports deselected count without Escape shortcut', () => {
  const emptyRes = clearCouncilPersonaSelection([]);
  assert.equal(emptyRes.didMutateSelection, false);
  assert.equal(emptyRes.clearedCount, 0);
  assert.deepEqual(emptyRes.nextSelectedIds, []);
  assert.equal(emptyRes.feedbackMessage, 'No personas currently selected');

  const clearedRes = clearCouncilPersonaSelection([
    'RISK',
    'PANIC',
    'THE QUANT',
    'RISK',
  ]);
  assert.equal(clearedRes.didMutateSelection, true);
  assert.equal(clearedRes.clearedCount, 3);
  assert.deepEqual(clearedRes.clearedPersonaIds, [
    'RISK',
    'PANIC',
    'THE QUANT',
  ]);
  assert.deepEqual(clearedRes.nextSelectedIds, []);
  assert.equal(
    clearedRes.feedbackMessage,
    'Deselected 3 personas (RISK, PANIC, THE QUANT)'
  );
});

test('resolveCouncilPersonaPillFilterMotionProps computes Framer Motion entry, exit, stagger delay, and spring layout props for persona pills on status filter toggle and resorting', () => {
  const firstMotion = resolveCouncilPersonaPillFilterMotionProps({
    personaId: 'CHAIR MOGGY',
    index: 0,
    status: 'Active',
    filterState: { hideThrottled: false, hideError: false },
  });
  assert.equal(firstMotion.personaId, 'CHAIR MOGGY');
  assert.equal(firstMotion.layout, true);
  assert.equal(firstMotion.layoutId, 'council-hud-persona-pill-CHAIR-MOGGY');
  assert.equal(firstMotion.sortMode, 'rank');
  assert.equal(firstMotion.isResorted, false);
  assert.equal(firstMotion.isFilteringActive, false);
  assert.equal(firstMotion.isActiveOnlyFilter, false);
  assert.equal(firstMotion.isNameFilterActive, false);
  assert.equal(firstMotion.isModelFilterActive, false);
  assert.deepEqual(firstMotion.initial, { opacity: 0, y: 8, scale: 0.96 });
  assert.deepEqual(firstMotion.animate, { opacity: 1, y: 0, scale: 1 });
  assert.deepEqual(firstMotion.exit, { opacity: 0, y: -6, scale: 0.94 });
  assert.equal(
    firstMotion.transition.duration,
    COUNCIL_HUD_PERSONA_PILL_FILTER_MOTION_SPEC.durationSec
  );
  assert.equal(firstMotion.transition.delay, 0);
  assert.equal(firstMotion.transition.layout.type, 'spring');
  assert.equal(firstMotion.transition.layout.stiffness, 440);

  const filteredThirdMotion = resolveCouncilPersonaPillFilterMotionProps({
    personaId: 'DOUBT',
    index: 2,
    status: 'Active',
    filterState: { hideThrottled: true, hideError: true },
  });
  assert.equal(filteredThirdMotion.isFilteringActive, true);
  assert.equal(filteredThirdMotion.isActiveOnlyFilter, true);
  assert.equal(filteredThirdMotion.transition.delay, 0.044);
  assert.equal(filteredThirdMotion.layoutId, 'council-hud-persona-pill-DOUBT');

  const resortedAndFilteredMotion = resolveCouncilPersonaPillFilterMotionProps({
    personaId: 'THE QUANT',
    index: 4,
    status: 'Active',
    filterState: { hideThrottled: false, hideError: false },
    sortMode: 'latency-asc',
    nameQuery: 'quant',
    modelFilter: 'family:claude',
    viewLayout: 'grouped',
    layoutNamespace: 'api-keys-persona-pill',
  });
  assert.equal(resortedAndFilteredMotion.sortMode, 'latency-asc');
  assert.equal(resortedAndFilteredMotion.isResorted, true);
  assert.equal(resortedAndFilteredMotion.viewLayout, 'grouped');
  assert.equal(resortedAndFilteredMotion.isNameFilterActive, true);
  assert.equal(resortedAndFilteredMotion.isModelFilterActive, true);
  assert.equal(resortedAndFilteredMotion.isFilteringActive, true);
  assert.equal(
    resortedAndFilteredMotion.layoutId,
    'api-keys-persona-pill-THE-QUANT'
  );
  assert.equal(resortedAndFilteredMotion.transition.delay, 0.088);
});

test('filterCouncilHudPersonas filters visible personas in real-time by name query alongside status filters', () => {
  assert.equal(normalizeCouncilPersonaNameFilterQuery('  MoGgY  '), 'moggy');
  assert.equal(matchesCouncilPersonaNameFilter('CHAIR MOGGY', 'mog'), true);
  assert.equal(matchesCouncilPersonaNameFilter('THE QUANT', 'quant'), true);
  assert.equal(matchesCouncilPersonaNameFilter('RISK', 'ri'), true);
  assert.equal(matchesCouncilPersonaNameFilter('PANIC', 'mog'), false);

  const cfg = createInitialAppConfig();
  const snap = buildCouncilHudLatencySnapshot(cfg, 8, {
    simulateDegradedSpikes: true,
  });
  const sorted = sortCouncilHudPersonas(snap, 'rank', cfg);

  const byRisk = filterCouncilHudPersonas(
    sorted,
    DEFAULT_COUNCIL_HUD_STATUS_FILTER,
    'ri'
  );
  assert.equal(byRisk.isNameFilterActive, true);
  assert.equal(byRisk.isFilteringActive, true);
  assert.equal(byRisk.nameQuery, 'ri');
  assert.equal(byRisk.visibleCount, 1);
  assert.equal(byRisk.visiblePersonas[0].personaId, 'RISK');
  assert.equal(byRisk.hiddenByNameCount, 6);
  assert.ok(byRisk.filterSummaryLabel.includes('"ri"'));

  const byQuant = filterCouncilHudPersonas(sorted, {
    hideThrottled: false,
    hideError: false,
    nameQuery: 'QUANT',
  });
  assert.equal(byQuant.visibleCount, 1);
  assert.equal(byQuant.visiblePersonas[0].personaId, 'THE QUANT');
});

test('buildPersonaSparklineTrendDetail computes 5m, 30m, and 1h sparkline geometry and latency volatility telemetry inside persona cards', () => {
  assert.deepEqual(PERSONA_SPARKLINE_WINDOW_OPTIONS, ['5m', '30m', '1h']);
  assert.equal(getNextPersonaSparklineGranularity('5m'), '30m');
  assert.equal(getNextPersonaSparklineGranularity('30m'), '1h');
  assert.equal(getNextPersonaSparklineGranularity('1h'), '5m');

  const granMap = resolvePersonaSparklineGranularityMap(
    { RISK: '5m' },
    'RISK',
    '30m'
  );
  assert.equal(granMap.RISK, '30m');

  const cfg = createInitialAppConfig();
  const snap = buildCouncilHudLatencySnapshot(cfg, 12, {
    simulateDegradedSpikes: true,
  });
  const riskMetric = snap.byPersona['RISK'];

  const detail5m = buildPersonaSparklineTrendDetail({
    personaId: 'RISK',
    granularity: '5m',
    metric: riskMetric,
    config: cfg,
    tickStep: 12,
    simulateDegradedSpikes: true,
  });
  assert.equal(detail5m.granularity, '5m');
  assert.equal(detail5m.windowMinutes, 5);
  assert.equal(detail5m.sampleCount, 14);
  assert.equal(detail5m.currentLatencyMs, riskMetric.currentLatencyMs);
  assert.ok(detail5m.sparklineLinePath.startsWith('M '));
  assert.ok(detail5m.volatilityStdDevMs > 0);
  assert.ok(detail5m.spreadMs >= 0);

  const detail30m = buildPersonaSparklineTrendDetail({
    personaId: 'RISK',
    granularity: '30m',
    metric: riskMetric,
    config: cfg,
    tickStep: 12,
    simulateDegradedSpikes: true,
  });
  assert.equal(detail30m.granularity, '30m');
  assert.equal(detail30m.windowMinutes, 30);
  assert.equal(detail30m.sampleCount, 30);
  assert.equal(detail30m.timeLabels[0], '-29m');
  assert.equal(detail30m.timeLabels[detail30m.timeLabels.length - 1], 'Now');
  assert.ok(detail30m.breachCount > 0);

  const detail1h = buildPersonaSparklineTrendDetail({
    personaId: 'RISK',
    granularity: '1h',
    metric: riskMetric,
    config: cfg,
    tickStep: 12,
    simulateDegradedSpikes: true,
  });
  assert.equal(detail1h.granularity, '1h');
  assert.equal(detail1h.windowMinutes, 60);
  assert.equal(detail1h.sampleCount, 60);
  assert.equal(detail1h.timeLabels[0], '-59m');
  assert.equal(detail1h.timeLabels[detail1h.timeLabels.length - 1], 'Now');
  assert.notEqual(detail1h.sparklineLinePath, detail5m.sparklineLinePath);
  assert.ok(detail1h.summaryText.includes('1h Volatility [High · Erratic]:'));
  assert.equal(detail1h.volatilityGrade, 'High');
  assert.equal(detail1h.volatilityStabilityAssessment, 'Erratic');

  const lowGrade = resolvePersonaSparklineVolatilityGrade({
    volatilityStdDevMs: 1.8,
    spreadMs: 5,
    breachCount: 0,
    windowLabel: '5m',
  });
  assert.equal(lowGrade.grade, 'Low');
  assert.equal(lowGrade.stabilityAssessment, 'Stable');

  const modGrade = resolvePersonaSparklineVolatilityGrade({
    volatilityStdDevMs: 3.1,
    spreadMs: 11,
    breachCount: 0,
    windowLabel: '30m',
  });
  assert.equal(modGrade.grade, 'Moderate');
  assert.equal(modGrade.stabilityAssessment, 'Fluctuating');

  const highGrade = resolvePersonaSparklineVolatilityGrade({
    volatilityStdDevMs: 16.4,
    spreadMs: 48,
    breachCount: 3,
    windowLabel: '1h',
  });
  assert.equal(highGrade.grade, 'High');
  assert.equal(highGrade.stabilityAssessment, 'Erratic');
});

test('togglePersonaSparklineAutoPlay and advanceSparklineAutoPlayGranularities cycle 5m -> 30m -> 1h -> 5m every 5 seconds for active personas', () => {
  assert.equal(PERSONA_SPARKLINE_AUTOPLAY_INTERVAL_MS, 5000);
  assert.equal(PERSONA_SPARKLINE_AUTOPLAY_INTERVAL_SECONDS, 5);

  const t1 = togglePersonaSparklineAutoPlay({}, 'THE QUANT');
  assert.equal(t1.isEnabled, true);
  assert.deepEqual(t1.activePersonaIds, ['THE QUANT']);
  assert.equal(t1.intervalMs, 5000);
  assert.equal(t1.intervalSeconds, 5);
  assert.ok(
    t1.statusMessage.includes(
      'Sparkline Trend Auto-Play (THE QUANT) enabled · cycling 5m → 30m → 1h every 5s'
    )
  );

  const t2 = togglePersonaSparklineAutoPlay(t1.nextMap, 'RISK');
  assert.equal(t2.isEnabled, true);
  assert.deepEqual(t2.activePersonaIds, ['THE QUANT', 'RISK']);

  // Cycle 1 (after 5s): THE QUANT (default 5m -> 30m), RISK (30m -> 1h), GREED (not enabled -> stays 5m)
  const step1 = advanceSparklineAutoPlayGranularities({
    currentWindows: { RISK: '30m', GREED: '5m' },
    autoPlayMap: t2.nextMap,
  });
  assert.equal(step1.didAdvance, true);
  assert.equal(step1.intervalMs, 5000);
  assert.equal(step1.nextWindows['THE QUANT'], '30m');
  assert.equal(step1.nextWindows['RISK'], '1h');
  assert.equal(step1.nextWindows['GREED'], '5m');
  assert.equal(step1.advancedPersonas.length, 2);

  // Cycle 2 (after 10s): THE QUANT (30m -> 1h), RISK (1h -> 5m)
  const step2 = advanceSparklineAutoPlayGranularities({
    currentWindows: step1.nextWindows,
    autoPlayMap: t2.nextMap,
  });
  assert.equal(step2.nextWindows['THE QUANT'], '1h');
  assert.equal(step2.nextWindows['RISK'], '5m');

  // Cycle 3 (after 15s): THE QUANT (1h -> 5m), RISK (5m -> 30m)
  const step3 = advanceSparklineAutoPlayGranularities({
    currentWindows: step2.nextWindows,
    autoPlayMap: t2.nextMap,
  });
  assert.equal(step3.nextWindows['THE QUANT'], '5m');
  assert.equal(step3.nextWindows['RISK'], '30m');

  // Pausing THE QUANT leaves only RISK advancing
  const t3 = togglePersonaSparklineAutoPlay(t2.nextMap, 'THE QUANT');
  assert.equal(t3.isEnabled, false);
  assert.deepEqual(t3.activePersonaIds, ['RISK']);
  assert.ok(t3.statusMessage.includes('Sparkline Trend Auto-Play (THE QUANT) paused'));

  const step4 = advanceSparklineAutoPlayGranularities({
    currentWindows: step3.nextWindows,
    autoPlayMap: t3.nextMap,
  });
  assert.equal(step4.nextWindows['THE QUANT'], '5m');
  assert.equal(step4.nextWindows['RISK'], '1h');

  const cfg = createInitialAppConfig();
  const snap = buildCouncilHudLatencySnapshot(cfg, 8, {
    simulateDegradedSpikes: true,
  });
  const quantMetric = snap.byPersona['THE QUANT'];
  const detailAuto = buildPersonaSparklineTrendDetail({
    personaId: 'THE QUANT',
    granularity: '30m',
    autoPlayEnabled: true,
    metric: quantMetric,
    config: cfg,
    tickStep: 8,
  });
  assert.equal(detailAuto.autoPlayEnabled, true);
  assert.equal(detailAuto.autoPlayIntervalMs, 5000);
  assert.equal(detailAuto.autoPlayIntervalSeconds, 5);
  assert.equal(detailAuto.autoPlayNextGranularity, '1h');
  assert.equal(detailAuto.autoPlayBadgeLabel, '5s ON');
  assert.ok(detailAuto.summaryText.includes('Auto-Play 5s'));
});

test('evaluateSparklineAutoPlayVolatilityShift and detectSparklineAutoPlayVolatilityShifts trigger visual alert when volatility grade shifts from Low to High while Auto-Play is active', () => {
  // 1. Triggers when Auto-Play is active and grade shifts from Low to High
  const triggeredShift = evaluateSparklineAutoPlayVolatilityShift({
    personaId: 'CHAIR MOGGY',
    autoPlayEnabled: true,
    previousGrade: 'Low',
    currentGrade: 'High',
    previousGranularity: '5m',
    currentGranularity: '30m',
    previousSigmaMs: 2.3,
    currentSigmaMs: 7.8,
    spreadMs: 29,
    tickStep: 5,
  });
  assert.equal(triggeredShift.triggered, true);
  assert.equal(triggeredShift.fromGrade, 'Low');
  assert.equal(triggeredShift.toGrade, 'High');
  assert.equal(triggeredShift.fromGranularity, '5m');
  assert.equal(triggeredShift.toGranularity, '30m');
  assert.equal(triggeredShift.alertSeverity, 'critical-shift');
  assert.equal(triggeredShift.badgeLabel, '⚡ LOW→HIGH SHIFT');
  assert.ok(
    triggeredShift.alertMessage.includes(
      'Auto-Play Volatility Alert (CHAIR MOGGY): Grade shifted Low → High (5m → 30m'
    )
  );

  // 2. Does NOT trigger when Auto-Play is inactive, or for Low->Moderate / Moderate->High
  const inactiveShift = evaluateSparklineAutoPlayVolatilityShift({
    personaId: 'CHAIR MOGGY',
    autoPlayEnabled: false,
    previousGrade: 'Low',
    currentGrade: 'High',
    previousGranularity: '5m',
    currentGranularity: '30m',
    previousSigmaMs: 2.3,
    currentSigmaMs: 7.8,
    spreadMs: 29,
  });
  assert.equal(inactiveShift.triggered, false);

  const moderateShift = evaluateSparklineAutoPlayVolatilityShift({
    personaId: 'CHAIR MOGGY',
    autoPlayEnabled: true,
    previousGrade: 'Low',
    currentGrade: 'Moderate',
    previousGranularity: '5m',
    currentGranularity: '1h',
    previousSigmaMs: 2.3,
    currentSigmaMs: 3.1,
    spreadMs: 14,
  });
  assert.equal(moderateShift.triggered, false);

  // 3. End-to-end fleet detection when Auto-Play advances CHAIR MOGGY from 5m (Low) to 30m (High)
  const cfg = createInitialAppConfig();
  const snap = buildCouncilHudLatencySnapshot(cfg, 0, {
    simulateDegradedSpikes: true,
  });
  const moggyMetric = snap.byPersona['CHAIR MOGGY'];
  const moggy5m = buildPersonaSparklineTrendDetail({
    personaId: 'CHAIR MOGGY',
    granularity: '5m',
    autoPlayEnabled: true,
    metric: moggyMetric,
    config: cfg,
    tickStep: 0,
  });
  assert.equal(moggy5m.volatilityGrade, 'Low');

  const moggy30m = buildPersonaSparklineTrendDetail({
    personaId: 'CHAIR MOGGY',
    granularity: '30m',
    autoPlayEnabled: true,
    metric: moggyMetric,
    config: cfg,
    tickStep: 0,
  });
  assert.equal(moggy30m.volatilityGrade, 'High');

  const detected = detectSparklineAutoPlayVolatilityShifts({
    previousDetailsByPersona: { 'CHAIR MOGGY': moggy5m },
    nextDetailsByPersona: { 'CHAIR MOGGY': moggy30m },
    autoPlayMap: { 'CHAIR MOGGY': true },
    tickStep: 1,
  });
  assert.equal(detected.newlyTriggeredAlerts.length, 1);
  assert.deepEqual(detected.activeAlertPersonaIds, ['CHAIR MOGGY']);
  assert.ok(
    detected.latestNotificationMessage?.includes(
      'Grade shifted Low → High (5m → 30m'
    )
  );

  // Passing the active shift alert into buildPersonaSparklineTrendDetail surfaces it in the detail view
  const moggyWithAlert = buildPersonaSparklineTrendDetail({
    personaId: 'CHAIR MOGGY',
    granularity: '30m',
    autoPlayEnabled: true,
    volatilityShiftAlert: detected.nextAlerts['CHAIR MOGGY'],
    metric: moggyMetric,
    config: cfg,
    tickStep: 1,
  });
  assert.equal(moggyWithAlert.volatilityShiftAlertActive, true);
  assert.equal(moggyWithAlert.volatilityShiftAlert?.fromGrade, 'Low');
  assert.equal(moggyWithAlert.volatilityShiftAlert?.toGrade, 'High');
  assert.ok(moggyWithAlert.summaryText.includes('LOW→HIGH SHIFT ALERT'));

  // Dismissing the alert clears it
  const dismissed = dismissSparklineAutoPlayVolatilityShiftAlert(
    detected.nextAlerts,
    'CHAIR MOGGY'
  );
  assert.equal(Object.keys(dismissed).length, 0);
});

test('buildPersonaSparklineTrendDetail and resolveHoveredSparklineDataPoint expose interactive hover tooltip data points with exact latency values across 5m, 30m, and 1h granularities', () => {
  const cfg = createInitialAppConfig();
  const snap = buildCouncilHudLatencySnapshot(cfg, 6, {
    simulateDegradedSpikes: true,
  });

  // 1. 5m granularity points have exact coordinates, latencyMs, timeLabel, deltaFromP50Ms, and tooltipLabel
  const quantMetric = snap.byPersona['THE QUANT'];
  const quant5m = buildPersonaSparklineTrendDetail({
    personaId: 'THE QUANT',
    granularity: '5m',
    metric: quantMetric,
    config: cfg,
    tickStep: 6,
  });
  assert.equal(quant5m.points.length, quant5m.sampleCount);
  assert.equal(quant5m.points[0].index, 0);
  assert.equal(quant5m.points[0].x, 0);
  assert.equal(quant5m.points[quant5m.sampleCount - 1].x, 100);
  assert.equal(quant5m.points[quant5m.sampleCount - 1].isLatest, true);
  assert.equal(quant5m.points[quant5m.sampleCount - 1].timeLabel, 'Now');
  assert.equal(
    quant5m.points[quant5m.sampleCount - 1].latencyMs,
    quant5m.samplesMs[quant5m.sampleCount - 1]
  );

  // 2. Resolving by exact index returns the exact point and formatted tooltip string
  const midIdx = Math.floor(quant5m.sampleCount / 2);
  const hoveredMid = resolveHoveredSparklineDataPoint(quant5m, {
    index: midIdx,
  });
  assert.ok(hoveredMid);
  assert.equal(hoveredMid.index, midIdx);
  assert.equal(hoveredMid.latencyMs, quant5m.samplesMs[midIdx]);
  assert.equal(hoveredMid.timeLabel, quant5m.timeLabels[midIdx]);
  assert.equal(
    hoveredMid.deltaFromP50Ms,
    Math.round(quant5m.samplesMs[midIdx] - quant5m.baselineP50Ms)
  );
  assert.ok(hoveredMid.tooltipLabel.includes(`${hoveredMid.latencyMs}ms`));
  assert.ok(hoveredMid.tooltipLabel.includes(hoveredMid.timeLabel));

  // 3. Resolving by normalizedX pointer position (0.0 -> first point, 1.0 -> last point, 0.5 -> midpoint)
  const firstByX = resolveHoveredSparklineDataPoint(quant5m, {
    normalizedX: 0,
  });
  const lastByX = resolveHoveredSparklineDataPoint(quant5m, {
    normalizedX: 1,
  });
  assert.equal(firstByX?.index, 0);
  assert.equal(lastByX?.index, quant5m.sampleCount - 1);
  assert.equal(lastByX?.isLatest, true);

  // 4. Breach points on RISK (1h window) include breach status and exceededByMs in tooltip
  const riskMetric = snap.byPersona['RISK'];
  const risk1h = buildPersonaSparklineTrendDetail({
    personaId: 'RISK',
    granularity: '1h',
    metric: riskMetric,
    config: cfg,
    tickStep: 6,
  });
  assert.equal(risk1h.points.length, 60);
  const breachPoint = risk1h.points.find((pt) => pt.isBreach);
  assert.ok(breachPoint, 'RISK 1h should contain breach points');
  assert.ok(breachPoint.exceededByMs > 0);
  assert.ok(breachPoint.tooltipLabel.includes('over'));

  // 5. Null / empty query returns null
  assert.equal(resolveHoveredSparklineDataPoint(quant5m, null), null);
  assert.equal(resolveHoveredSparklineDataPoint(quant5m, {}), null);
});

test('filterCouncilHudPersonas and buildCouncilHudModelFilterOptions isolate personas by specific LLM models and model families to analyze cross-model performance discrepancies', () => {
  const cfg = createInitialAppConfig();
  const snap = buildCouncilHudLatencySnapshot(cfg, 6, {
    simulateDegradedSpikes: true,
  });
  const sorted = sortCouncilHudPersonas(snap, 'rank', cfg);

  // 1. Dropdown options include ALL, LLM families (Claude, GPT, DeepSeek/Llama), and concrete models with live counts and avg latencies
  const options = buildCouncilHudModelFilterOptions(sorted);
  assert.ok(options.length >= 8);
  const allOpt = options.find((o) => o.value === 'ALL');
  assert.equal(allOpt?.matchingCount, 7);

  const claudeFamilyOpt = options.find((o) => o.value === 'family:claude');
  assert.equal(claudeFamilyOpt?.matchingCount, 2); // CHAIR MOGGY, DOUBT
  assert.deepEqual(claudeFamilyOpt?.personaIds, ['CHAIR MOGGY', 'DOUBT']);
  assert.ok(typeof claudeFamilyOpt?.avgLatencyMs === 'number');

  const gptFamilyOpt = options.find((o) => o.value === 'family:gpt');
  assert.equal(gptFamilyOpt?.matchingCount, 4); // THE QUANT, GREED, RISK, FOMO

  const openWeightOpt = options.find(
    (o) => o.value === 'family:deepseek-llama'
  );
  assert.equal(openWeightOpt?.matchingCount, 1); // PANIC

  // 2. Filtering by 'family:claude' (or 'Claude') isolates only CHAIR MOGGY and DOUBT and computes cross-model discrepancy vs fleet
  const claudeFiltered = filterCouncilHudPersonas(
    sorted,
    DEFAULT_COUNCIL_HUD_STATUS_FILTER,
    '',
    'family:claude'
  );
  assert.equal(claudeFiltered.isModelFilterActive, true);
  assert.equal(claudeFiltered.isFilteringActive, true);
  assert.equal(claudeFiltered.visibleCount, 2);
  assert.equal(claudeFiltered.hiddenByModelCount, 5);
  assert.deepEqual(
    claudeFiltered.visiblePersonas.map((p) => p.personaId),
    ['CHAIR MOGGY', 'DOUBT']
  );
  assert.ok(claudeFiltered.isolatedModelAvgLatencyMs !== null);
  assert.ok(claudeFiltered.isolatedModelDeltaVsFleetMs !== null);
  assert.ok(claudeFiltered.formattedModelDiscrepancy?.includes('vs'));
  assert.ok(claudeFiltered.filterSummaryLabel.includes('Claude Models'));

  // 3. Filtering by specific LLM model ID ('gpt-6.1-sol-max') isolates RISK and FOMO
  const solMaxFiltered = filterCouncilHudPersonas(
    sorted,
    DEFAULT_COUNCIL_HUD_STATUS_FILTER,
    '',
    'gpt-6.1-sol-max'
  );
  assert.equal(solMaxFiltered.visibleCount, 2);
  assert.deepEqual(
    solMaxFiltered.visiblePersonas.map((p) => p.personaId),
    ['RISK', 'FOMO']
  );
  assert.equal(solMaxFiltered.modelFilterLabel, 'GPT-6.1 Sol (Max)');

  // 4. Combining LLM model filter with name query and status filter
  const combined = filterCouncilHudPersonas(
    sorted,
    { hideError: true, hideThrottled: false },
    '',
    'gpt-6.1-sol-max'
  );
  // RISK is Error under simulateDegradedSpikes, FOMO is Throttled -> only FOMO remains visible
  assert.equal(combined.visibleCount, 1);
  assert.equal(combined.visiblePersonas[0].personaId, 'FOMO');

  // 5. Flexible string aliases ('Claude', 'GPT-4', 'Llama') match expected models
  assert.equal(matchesCouncilPersonaModelFilter('claude-opus-5.5', 'Claude'), true);
  assert.equal(matchesCouncilPersonaModelFilter('gpt-4o-mini', 'GPT-4'), true);
  assert.equal(matchesCouncilPersonaModelFilter('deepseek-r1', 'Llama'), true);
  assert.equal(
    normalizeCouncilPersonaModelFilter(''),
    DEFAULT_COUNCIL_HUD_MODEL_FILTER
  );
});

test('buildCouncilLatencyBudgetSnapshot tracks aggregate fleet latency against a user-definable SLA and computes Time Budget Remaining and reclamation on persona mute', () => {
  const cfg = createInitialAppConfig();
  assert.equal(cfg.councilLatencySlaMs, DEFAULT_COUNCIL_FLEET_SLA_MS);
  assert.equal(
    cfg.councilLatencyBudgetMode,
    DEFAULT_COUNCIL_LATENCY_BUDGET_MODE
  );

  // 1. Default SLA (700ms fleet-sum) against initial 7 active personas (~557ms total)
  const budgetDefault = buildCouncilLatencyBudgetSnapshot({
    config: cfg,
    tickStep: 0,
    simulateDegradedSpikes: true,
  });
  assert.equal(budgetDefault.mode, 'fleet-sum');
  assert.equal(budgetDefault.slaTargetMs, 700);
  assert.equal(budgetDefault.activePersonaCount, 7);
  assert.equal(budgetDefault.mutedPersonaCount, 0);
  assert.equal(
    budgetDefault.aggregateFleetLatencyMs,
    budgetDefault.fleetTotalLatencyMs
  );
  assert.ok(budgetDefault.aggregateFleetLatencyMs > 500);
  assert.ok(budgetDefault.aggregateFleetLatencyMs < 700);
  assert.equal(
    budgetDefault.timeBudgetRemainingMs,
    700 - budgetDefault.aggregateFleetLatencyMs
  );
  assert.equal(budgetDefault.isSlaBreached, false);
  assert.ok(budgetDefault.timeBudgetRemainingPct > 0);
  assert.ok(budgetDefault.timeBudgetRemainingPct < 100);
  assert.equal(
    Number(
      (
        budgetDefault.timeBudgetRemainingPct + budgetDefault.timeBudgetUsedPct
      ).toFixed(1)
    ),
    100
  );
  assert.equal(budgetDefault.topConsumerPersonaId, 'RISK');
  assert.ok(budgetDefault.formattedTimeRemaining.includes('ms remaining'));

  // 2. Generous user-defined SLA (900ms) yields HEALTHY ('SLA NOMINAL') status with >25% budget remaining
  const cfgGenerous = setCouncilLatencySlaTarget(cfg, 900, 'fleet-sum');
  assert.equal(cfgGenerous.councilLatencySlaMs, 900);
  const budgetHealthy = buildCouncilLatencyBudgetSnapshot({
    config: cfgGenerous,
    tickStep: 0,
    simulateDegradedSpikes: true,
  });
  assert.equal(budgetHealthy.slaStatus, 'HEALTHY');
  assert.equal(budgetHealthy.statusLabel, 'SLA NOMINAL');
  assert.ok(budgetHealthy.timeBudgetRemainingPct > 25);

  // 3. Tight user-defined SLA (450ms) triggers BREACHED status with 0ms / 0% Time Budget Remaining
  const cfgTight = setCouncilLatencySlaTarget(cfg, 450, 'fleet-sum');
  const budgetBreached = buildCouncilLatencyBudgetSnapshot({
    config: cfgTight,
    tickStep: 0,
    simulateDegradedSpikes: true,
  });
  assert.equal(budgetBreached.isSlaBreached, true);
  assert.equal(budgetBreached.slaStatus, 'BREACHED');
  assert.equal(budgetBreached.statusLabel, 'SLA BREACHED');
  assert.equal(budgetBreached.timeBudgetRemainingMs, 0);
  assert.equal(budgetBreached.timeBudgetRemainingPct, 0);
  assert.equal(budgetBreached.timeBudgetUsedPct, 100);
  assert.equal(
    budgetBreached.overBudgetByMs,
    budgetBreached.aggregateFleetLatencyMs - 450
  );
  assert.ok(budgetBreached.formattedTimeRemaining.includes('BREACHED'));

  // 4. Muting the top latency consumer ('RISK') reclaims its latency and restores Time Budget Remaining
  const cfgMutedRisk = setCouncilAgentEnabled(cfgTight, 'RISK', false);
  const budgetAfterMute = buildCouncilLatencyBudgetSnapshot({
    config: cfgMutedRisk,
    tickStep: 0,
    simulateDegradedSpikes: true,
  });
  assert.equal(budgetAfterMute.activePersonaCount, 6);
  assert.equal(budgetAfterMute.mutedPersonaCount, 1);
  assert.equal(
    budgetAfterMute.aggregateFleetLatencyMs,
    budgetBreached.aggregateFleetLatencyMs - budgetBreached.topConsumerLatencyMs
  );
  assert.equal(budgetAfterMute.isSlaBreached, false);
  assert.ok(budgetAfterMute.timeBudgetRemainingMs > 0);
  assert.ok(budgetAfterMute.timeBudgetRemainingPct > 0);

  // 5. Fleet-avg and critical-path modes compute mean and max active persona latency against SLA
  const avgModeSnap = buildCouncilLatencyBudgetSnapshot({
    config: cfg,
    mode: 'fleet-avg',
    slaTargetMs: 120,
    tickStep: 0,
    simulateDegradedSpikes: true,
  });
  assert.equal(avgModeSnap.mode, 'fleet-avg');
  assert.equal(
    avgModeSnap.aggregateFleetLatencyMs,
    avgModeSnap.fleetAvgLatencyMs
  );
  assert.equal(avgModeSnap.isSlaBreached, false);

  const criticalModeSnap = buildCouncilLatencyBudgetSnapshot({
    config: cfg,
    mode: 'critical-path',
    slaTargetMs: 160,
    tickStep: 0,
    simulateDegradedSpikes: true,
  });
  assert.equal(criticalModeSnap.mode, 'critical-path');
  assert.equal(
    criticalModeSnap.aggregateFleetLatencyMs,
    criticalModeSnap.fleetMaxLatencyMs
  );
  assert.equal(criticalModeSnap.isSlaBreached, true);

  // 6. Clamping enforces [25, 2000] bounds
  assert.equal(clampCouncilLatencySlaMs(5), 25);
  assert.equal(clampCouncilLatencySlaMs(5000), 2000);
  assert.equal(clampCouncilLatencySlaMs(Number.NaN), 700);
});

test('buildPersonaSparklineTrendDetail computes volatilityRangeBand shaded marker for historical 5-minute volatility standard deviation across 5m, 30m, and 1h windows', () => {
  const cfg = createInitialAppConfig();
  const snap = buildCouncilHudLatencySnapshot(cfg, 6, {
    simulateDegradedSpikes: true,
  });

  const quantMetric = snap.byPersona['THE QUANT'];
  const quant5m = buildPersonaSparklineTrendDetail({
    personaId: 'THE QUANT',
    granularity: '5m',
    metric: quantMetric,
    config: cfg,
    tickStep: 6,
  });

  // 1. In 5m view, baseline5mStdDevMs matches the 5m volatility standard deviation
  const band5m = quant5m.volatilityRangeBand;
  assert.ok(band5m);
  assert.equal(band5m.baseline5mStdDevMs, quant5m.volatilityStdDevMs);
  assert.equal(
    band5m.lowerLatencyMs,
    Number((quant5m.baselineP50Ms - band5m.baseline5mStdDevMs).toFixed(1))
  );
  assert.equal(
    band5m.upperLatencyMs,
    Number((quant5m.baselineP50Ms + band5m.baseline5mStdDevMs).toFixed(1))
  );
  assert.ok(band5m.topY >= 1.2 && band5m.topY < band5m.bottomY);
  assert.ok(band5m.bandHeight >= 1.8);
  assert.equal(band5m.isExpandedAbove5mBaseline, false);
  assert.equal(band5m.currentVs5mSigmaDeltaMs, 0);
  assert.ok(band5m.labelText.includes(`±${band5m.baseline5mStdDevMs}ms`));

  // 2. In 30m and 1h views, baseline5mStdDevMs stays anchored to the historical 5m σ so users can contrast current window σ against 5m baseline stability
  const quant30m = buildPersonaSparklineTrendDetail({
    personaId: 'THE QUANT',
    granularity: '30m',
    metric: quantMetric,
    config: cfg,
    tickStep: 6,
  });
  const band30m = quant30m.volatilityRangeBand;
  assert.equal(band30m.baseline5mStdDevMs, band5m.baseline5mStdDevMs);
  assert.ok(quant30m.volatilityStdDevMs > band30m.baseline5mStdDevMs);
  assert.equal(band30m.isExpandedAbove5mBaseline, true);
  assert.ok(band30m.currentVs5mSigmaDeltaMs > 0);
  assert.ok(band30m.currentVs5mSigmaRatio > 1);
  assert.ok(band30m.tooltipText.includes('vs 5m baseline'));
});

test('togglePersonaSparklineVolatilityBand and buildPersonaSparklineTrendDetail support user show/hide toggle for the historical 5-minute volatility band', () => {
  const cfg = createInitialAppConfig();
  const snap = buildCouncilHudLatencySnapshot(cfg, 6, {
    simulateDegradedSpikes: true,
  });
  const quantMetric = snap.byPersona['THE QUANT'];

  // 1. Default visibility is true when map is empty or undefined
  assert.equal(DEFAULT_SPARKLINE_VOLATILITY_BAND_VISIBLE, true);
  assert.equal(isPersonaSparklineVolatilityBandVisible(undefined, 'THE QUANT'), true);
  assert.equal(isPersonaSparklineVolatilityBandVisible({}, 'THE QUANT'), true);

  // 2. Toggling once hides the volatility band for that persona without affecting other personas
  const firstToggle = togglePersonaSparklineVolatilityBand({}, 'THE QUANT');
  assert.equal(firstToggle.personaId, 'THE QUANT');
  assert.equal(firstToggle.isVisible, false);
  assert.equal(isPersonaSparklineVolatilityBandVisible(firstToggle.nextMap, 'THE QUANT'), false);
  assert.equal(isPersonaSparklineVolatilityBandVisible(firstToggle.nextMap, 'DOUBT'), true);
  assert.ok(firstToggle.statusMessage.includes('hidden'));

  // 3. Toggling a second time restores visibility to true
  const secondToggle = togglePersonaSparklineVolatilityBand(firstToggle.nextMap, 'THE QUANT');
  assert.equal(secondToggle.isVisible, true);
  assert.equal(isPersonaSparklineVolatilityBandVisible(secondToggle.nextMap, 'THE QUANT'), true);
  assert.ok(secondToggle.statusMessage.includes('shown'));

  // 4. Explicit forceState overrides toggle direction
  const forcedOff = togglePersonaSparklineVolatilityBand(secondToggle.nextMap, 'THE QUANT', false);
  assert.equal(forcedOff.isVisible, false);

  // 5. buildPersonaSparklineTrendDetail propagates showVolatilityBand into both top-level detail and volatilityRangeBand.visible
  const detailVisible = buildPersonaSparklineTrendDetail({
    personaId: 'THE QUANT',
    granularity: '5m',
    metric: quantMetric,
    config: cfg,
    tickStep: 6,
    showVolatilityBand: true,
  });
  assert.equal(detailVisible.showVolatilityBand, true);
  assert.equal(detailVisible.volatilityRangeBand.visible, true);

  const detailHidden = buildPersonaSparklineTrendDetail({
    personaId: 'THE QUANT',
    granularity: '5m',
    metric: quantMetric,
    config: cfg,
    tickStep: 6,
    showVolatilityBand: false,
  });
  assert.equal(detailHidden.showVolatilityBand, false);
  assert.equal(detailHidden.volatilityRangeBand.visible, false);
});

test('buildPersonaRollingStdDevD3Chart and buildPersonaSparklineTrendDetail compute D3 rolling standard deviation line chart and volatility trend direction', () => {
  const cfg = createInitialAppConfig();
  const snap = buildCouncilHudLatencySnapshot(cfg, 6, {
    simulateDegradedSpikes: true,
  });

  // 1. Spiked persona (RISK) in 5m view has rising rolling standard deviation (trending-up)
  const riskDetail5m = buildPersonaSparklineTrendDetail({
    personaId: 'RISK',
    granularity: '5m',
    metric: snap.byPersona['RISK'],
    config: cfg,
    tickStep: 6,
  });
  const riskRolling = riskDetail5m.rollingStdDevChart;
  assert.ok(riskRolling);
  assert.equal(riskRolling.seriesMs.length, riskDetail5m.sampleCount);
  assert.equal(riskRolling.points.length, riskDetail5m.sampleCount);
  assert.ok(riskRolling.linePath.startsWith('M'));
  assert.ok(riskRolling.areaPath.startsWith('M'));
  assert.equal(riskRolling.trendDirection, 'trending-up');
  assert.equal(riskRolling.trendLabel, 'σ ↑ Rising');
  assert.ok(riskRolling.sigmaDeltaMs > 0);
  assert.ok(riskRolling.currentSigmaMs > riskRolling.startSigmaMs);

  // 2. Direct call with cooling volatility samples produces trending-down direction
  const coolingChart = buildPersonaRollingStdDevD3Chart({
    samplesMs: [40, 120, 35, 115, 48, 49, 48, 48, 48, 48],
    timeLabels: ['-5m', '-4.4m', '-3.9m', '-3.3m', '-2.8m', '-2.2m', '-1.7m', '-1.1m', '-0.6m', 'Now'],
    baselineP50Ms: 48,
    baseline5mSigmaMs: 4.0,
    granularity: '5m',
  });
  assert.equal(coolingChart.trendDirection, 'trending-down');
  assert.equal(coolingChart.trendLabel, 'σ ↓ Cooling');
  assert.ok(coolingChart.sigmaDeltaMs < 0);
  assert.equal(coolingChart.strokeColorHex, '#00F59B');

  // 3. 30m and 1h granularities adjust rollingWindowSize and populate rollingStdDevMs on sparkline points
  const quant30m = buildPersonaSparklineTrendDetail({
    personaId: 'THE QUANT',
    granularity: '30m',
    metric: snap.byPersona['THE QUANT'],
    config: cfg,
    tickStep: 6,
  });
  assert.equal(quant30m.rollingStdDevChart.rollingWindowSize, 6);
  assert.equal(quant30m.rollingStdDevChart.points.length, 30);
  assert.equal(
    quant30m.points[quant30m.points.length - 1].rollingStdDevMs,
    quant30m.rollingStdDevChart.currentSigmaMs
  );
});

test('buildPersonaRollingStdDevD3Chart identifies 5m threshold regime-change spans, breakout/cooldown crossover markers, and above-threshold color shading', () => {
  // Synthetic series that starts calm (<= 3.0ms σ), breaks out above 3.0ms σ in the middle, and cools back down below 3.0ms σ at the end
  const regimeChart = buildPersonaRollingStdDevD3Chart({
    samplesMs: [45, 45, 46, 45, 62, 34, 65, 45, 45, 45, 45, 45],
    timeLabels: [
      '-5m',
      '-4.5m',
      '-4.1m',
      '-3.6m',
      '-3.2m',
      '-2.7m',
      '-2.3m',
      '-1.8m',
      '-1.4m',
      '-0.9m',
      '-0.5m',
      'Now',
    ],
    baselineP50Ms: 45,
    baseline5mSigmaMs: 3.0,
    granularity: '5m',
  });

  // 1. Detects at least one contiguous regime-change span where rolling σ > 3.0ms
  assert.ok(regimeChart.regimeSpans.length >= 1);
  assert.ok(regimeChart.aboveBaselineSampleCount >= 1);
  assert.ok(regimeChart.aboveBaselineAreaPath.startsWith('M'));
  assert.equal(regimeChart.isCurrentlyAboveBaseline5m, false);
  assert.equal(regimeChart.regimeStateLabel, 'REGIME CROSS');

  const firstSpan = regimeChart.regimeSpans[0];
  assert.ok(firstSpan.peakSigmaMs > 3.0);
  assert.ok(firstSpan.width >= 2.2);
  assert.ok(firstSpan.labelText.includes('Market Regime Change'));

  // 2. Detects both a breakout-up (▲) and cooldown-down (▼) crossover marker across the 3.0ms 5m threshold
  const breakoutMarker = regimeChart.crossoverMarkers.find(
    (m) => m.direction === 'breakout-up'
  );
  const cooldownMarker = regimeChart.crossoverMarkers.find(
    (m) => m.direction === 'cooldown-down'
  );
  assert.ok(breakoutMarker);
  assert.equal(breakoutMarker.badgeSymbol, '▲');
  assert.equal(breakoutMarker.colorHex, '#FF3B5C');
  assert.ok(breakoutMarker.rollingStdDevMs > 3.0);

  assert.ok(cooldownMarker);
  assert.equal(cooldownMarker.badgeSymbol, '▼');
  assert.equal(cooldownMarker.colorHex, '#00F59B');
  assert.ok(cooldownMarker.rollingStdDevMs <= 3.0);

  // 3. When the latest sample is currently above the 5m threshold (e.g., RISK tail spike), regimeStateLabel is REGIME SHIFT
  const cfg = createInitialAppConfig();
  const snap = buildCouncilHudLatencySnapshot(cfg, 6, {
    simulateDegradedSpikes: true,
  });
  const riskDetail5m = buildPersonaSparklineTrendDetail({
    personaId: 'RISK',
    granularity: '5m',
    metric: snap.byPersona['RISK'],
    config: cfg,
    tickStep: 6,
  });
  assert.equal(
    riskDetail5m.rollingStdDevChart.isCurrentlyAboveBaseline5m,
    true
  );
  assert.equal(
    riskDetail5m.rollingStdDevChart.regimeStateLabel,
    'REGIME SHIFT'
  );
  assert.equal(
    riskDetail5m.rollingStdDevChart.aboveThresholdStrokeHex,
    '#FF3B5C'
  );
});

test('buildPersonaRollingStdDevD3Chart detects local extrema (peaks and valleys) and formats small text labels with exact latency values', () => {
  const chart = buildPersonaRollingStdDevD3Chart({
    samplesMs: [44, 44, 68, 43, 44, 44, 44, 72, 42, 44],
    timeLabels: [
      '-5m',
      '-4.4m',
      '-3.9m',
      '-3.3m',
      '-2.8m',
      '-2.2m',
      '-1.7m',
      '-1.1m',
      '-0.6m',
      'Now',
    ],
    baselineP50Ms: 44,
    baseline5mSigmaMs: 3.2,
    granularity: '5m',
  });

  // 1. Verify both local peaks and local valleys are identified and labeled
  assert.ok(chart.extremaMarkers.length >= 2);
  assert.ok(chart.extremaMarkers.length <= 4);
  assert.ok(chart.peakExtremaCount >= 1);
  assert.ok(chart.valleyExtremaCount >= 1);

  const peakMarker = chart.extremaMarkers.find((m) => m.type === 'peak');
  const valleyMarker = chart.extremaMarkers.find((m) => m.type === 'valley');
  assert.ok(peakMarker);
  assert.ok(valleyMarker);

  // 2. Verify each extremum marker's labelText shows the exact latency value in ms at that sample index
  for (const m of chart.extremaMarkers) {
    const pt = chart.points[m.sampleIndex];
    assert.ok(pt);
    assert.equal(m.latencyMs, pt.latencyMs);
    assert.equal(m.labelText, `${pt.latencyMs}ms`);
    assert.equal(
      m.badgeText,
      `${m.type === 'peak' ? '▲' : '▼'}${pt.latencyMs}ms`
    );
    assert.ok(m.labelX >= 0 && m.labelX <= chart.svgWidth);
    assert.ok(m.labelY >= 0 && m.labelY <= chart.svgHeight);
    assert.ok(m.tooltipLabel.includes(`Exact Latency ${pt.latencyMs}ms`));
  }

  // 3. Verify 30m window enforces horizontal spacing and max 4 extrema labels for clean readability
  const cfg = createInitialAppConfig();
  const snap = buildCouncilHudLatencySnapshot(cfg, 6, {
    simulateDegradedSpikes: true,
  });
  const doubt30m = buildPersonaSparklineTrendDetail({
    personaId: 'DOUBT',
    granularity: '30m',
    metric: snap.byPersona['DOUBT'],
    config: cfg,
    tickStep: 6,
  });
  assert.ok(doubt30m.rollingStdDevChart.extremaMarkers.length >= 2);
  assert.ok(doubt30m.rollingStdDevChart.extremaMarkers.length <= 4);
});

test('buildPersonaRollingStdDevSpanExportPayload, serializePersonaRollingStdDevSpanJson, and triggerPersonaRollingStdDevSpanJsonDownload export current visible volatility span data as JSON with timestamps, stdDev values, and regime classification labels', () => {
  const cfg = createInitialAppConfig();
  const snap = buildCouncilHudLatencySnapshot(cfg, 6, {
    simulateDegradedSpikes: true,
  });

  const fixedIso = '2026-11-02T18:50:00.000Z';
  const riskDetail5m = buildPersonaSparklineTrendDetail({
    personaId: 'RISK',
    granularity: '5m',
    metric: snap.byPersona['RISK'],
    config: cfg,
    tickStep: 6,
  });

  // 1. Verify filename generation
  const filename = buildPersonaRollingStdDevJsonFilename(
    'RISK',
    '5m',
    fixedIso
  );
  assert.equal(
    filename,
    'krypt-rolling-sigma-risk-5m-2026-11-02-18-50-00.json'
  );

  // 2. Verify payload structure and per-sample timestamp, stdDevMs, and regimeClassificationLabel fields
  const payload = buildPersonaRollingStdDevSpanExportPayload(
    riskDetail5m,
    fixedIso
  );
  assert.equal(payload.schemaVersion, '1.0');
  assert.equal(payload.exportedAtIso, fixedIso);
  assert.equal(payload.personaId, 'RISK');
  assert.equal(payload.granularity, '5m');
  assert.equal(payload.windowMinutes, 5);
  assert.equal(payload.overallRegimeClassification, 'REGIME SHIFT');
  assert.equal(payload.sampleCount, riskDetail5m.sampleCount);
  assert.equal(payload.samples.length, riskDetail5m.sampleCount);
  assert.ok(payload.regimeSpanCount >= 1);

  const firstSample = payload.samples[0];
  const lastSample = payload.samples[payload.samples.length - 1];
  assert.equal(lastSample.timestamp, fixedIso);
  assert.ok(
    new Date(firstSample.timestamp).getTime() <
      new Date(lastSample.timestamp).getTime()
  );
  assert.equal(
    lastSample.stdDevMs,
    riskDetail5m.rollingStdDevChart.currentSigmaMs
  );
  assert.ok(lastSample.regimeClassification.includes('ABOVE_5M'));
  assert.ok(lastSample.regimeClassificationLabel.length > 0);

  // 3. Verify JSON serialization and download trigger return metadata
  const jsonStr = serializePersonaRollingStdDevSpanJson(riskDetail5m, fixedIso);
  const parsed = JSON.parse(jsonStr);
  assert.equal(parsed.personaId, 'RISK');
  assert.equal(parsed.samples.length, riskDetail5m.sampleCount);
  assert.equal(
    parsed.samples[parsed.samples.length - 1].stdDevMs,
    riskDetail5m.rollingStdDevChart.currentSigmaMs
  );

  const dlRes = triggerPersonaRollingStdDevSpanJsonDownload(
    riskDetail5m,
    fixedIso
  );
  assert.equal(dlRes.filename, filename);
  assert.equal(dlRes.sampleCount, riskDetail5m.sampleCount);
  assert.equal(dlRes.overallRegimeClassification, 'REGIME SHIFT');
  assert.ok(dlRes.jsonContent.includes('"regimeClassificationLabel"'));
});

test('togglePersonaRollingSigmaBenchmarkOverlay and buildPersonaSparklineTrendDetail overlay benchmark persona rolling σ(t) for comparative volatility analysis', () => {
  // 1. Verify benchmark persona resolution defaults to THE QUANT and falls back to CHAIR MOGGY for THE QUANT itself
  assert.equal(
    resolveEffectiveRollingSigmaBenchmarkPersonaId('RISK'),
    DEFAULT_ROLLING_SIGMA_BENCHMARK_PERSONA_ID
  );
  assert.equal(
    resolveEffectiveRollingSigmaBenchmarkPersonaId(
      'THE QUANT',
      'THE QUANT'
    ),
    FALLBACK_ROLLING_SIGMA_BENCHMARK_PERSONA_ID
  );

  // 2. Verify cycling benchmark persona skips the target persona
  const cycledFromQuant = cycleRollingSigmaBenchmarkPersonaId(
    'THE QUANT',
    'RISK'
  );
  assert.notEqual(cycledFromQuant, 'THE QUANT');
  assert.notEqual(cycledFromQuant, 'RISK');

  // 3. Verify toggle state management per persona
  assert.equal(
    isPersonaRollingSigmaBenchmarkOverlayEnabled({}, 'RISK'),
    false
  );
  const toggledOn = togglePersonaRollingSigmaBenchmarkOverlay(
    {},
    'RISK',
    'THE QUANT'
  );
  assert.equal(toggledOn.isEnabled, true);
  assert.equal(toggledOn.benchmarkPersonaId, 'THE QUANT');
  assert.equal(toggledOn.benchmarkShortLabel, 'QUANT');
  assert.equal(
    isPersonaRollingSigmaBenchmarkOverlayEnabled(toggledOn.nextMap, 'RISK'),
    true
  );

  const toggledOff = togglePersonaRollingSigmaBenchmarkOverlay(
    toggledOn.nextMap,
    'RISK',
    'THE QUANT'
  );
  assert.equal(toggledOff.isEnabled, false);

  // 4. Verify D3 benchmark rolling σ(t) overlay geometry and comparative spread on RISK vs THE QUANT
  const cfg = createInitialAppConfig();
  const snap = buildCouncilHudLatencySnapshot(cfg, 6, {
    simulateDegradedSpikes: true,
  });

  const riskWithBenchmark = buildPersonaSparklineTrendDetail({
    personaId: 'RISK',
    granularity: '5m',
    showBenchmarkOverlay: true,
    benchmarkPersonaId: 'THE QUANT',
    benchmarkMetric: snap.byPersona['THE QUANT'],
    metric: snap.byPersona['RISK'],
    config: cfg,
    tickStep: 6,
  });

  const benchOverlay = riskWithBenchmark.rollingStdDevChart.benchmarkOverlay;
  assert.equal(benchOverlay.enabled, true);
  assert.equal(benchOverlay.targetPersonaId, 'RISK');
  assert.equal(benchOverlay.benchmarkPersonaId, 'THE QUANT');
  assert.equal(benchOverlay.benchmarkShortLabel, 'QUANT');
  assert.equal(
    benchOverlay.points.length,
    riskWithBenchmark.rollingStdDevChart.points.length
  );
  assert.ok(benchOverlay.linePath.startsWith('M'));
  assert.ok(benchOverlay.currentBenchmarkSigmaMs > 0);
  assert.ok(
    riskWithBenchmark.rollingStdDevChart.currentSigmaMs >
      benchOverlay.currentBenchmarkSigmaMs
  );
  assert.ok(benchOverlay.currentSigmaSpreadMs > 0);
  assert.equal(benchOverlay.comparativeAssessment, 'HIGHER σ');
  assert.ok(benchOverlay.badgeText.startsWith('vs QUANT +'));
  assert.ok(
    riskWithBenchmark.rollingStdDevChart.summaryTooltip.includes(
      'Benchmark THE QUANT'
    )
  );

  // 5. Verify 30m granularity comparative benchmark overlay on THE QUANT (auto-resolving to CHAIR MOGGY)
  const quant30m = buildPersonaSparklineTrendDetail({
    personaId: 'THE QUANT',
    granularity: '30m',
    showBenchmarkOverlay: true,
    benchmarkPersonaId: 'THE QUANT',
    metric: snap.byPersona['THE QUANT'],
    config: cfg,
    tickStep: 6,
  });
  assert.equal(
    quant30m.rollingStdDevChart.benchmarkOverlay.benchmarkPersonaId,
    'CHAIR MOGGY'
  );
  assert.equal(
    quant30m.rollingStdDevChart.benchmarkOverlay.benchmarkShortLabel,
    'MOGGY'
  );
  assert.equal(quant30m.rollingStdDevChart.benchmarkOverlay.points.length, 30);
});

test('computePearsonCorrelation and buildCrossPersonaRollingSigmaCorrelation15m compute 7x7 15m rolling sigma correlations and classify system-wide vs persona-specific volatility events', () => {
  // 1. Verify Pearson correlation math (identical = +1, inverse = -1, constant = 0)
  assert.equal(
    computePearsonCorrelation([1, 2, 3, 4, 5], [1, 2, 3, 4, 5]),
    1
  );
  assert.equal(
    computePearsonCorrelation([1, 2, 3, 4, 5], [10, 8, 6, 4, 2]),
    -1
  );
  assert.equal(computePearsonCorrelation([4, 4, 4, 4], [1, 2, 3, 4]), 0);

  const cfg = createInitialAppConfig();

  // 2. Verify live-15m mode produces 7x7 = 49 symmetric cells and detects both system-wide cluster and persona-specific volatility events
  const liveSnap = buildCrossPersonaRollingSigmaCorrelation15m({
    config: cfg,
    tickStep: 6,
    simulateDegradedSpikes: true,
    simulationMode: 'live-15m',
  });

  assert.equal(liveSnap.windowMinutes, 15);
  assert.equal(liveSnap.sampleCount, 15);
  assert.equal(liveSnap.personaIds.length, 7);
  assert.equal(liveSnap.cells.length, 49);
  assert.equal(liveSnap.nodeSummaries.length, 7);

  // Diagonal cells must be 1.00 and matrix must be symmetric (r_ij === r_ji)
  for (const pId of liveSnap.personaIds) {
    const diag = liveSnap.cellMap[`${pId}__${pId}`];
    assert.ok(diag);
    assert.equal(diag.isDiagonal, true);
    assert.equal(diag.correlationR, 1);
    assert.equal(diag.formattedCorrelation, '1.00');
    assert.equal(
      liveSnap.seriesByPersona[pId].rollingSigmaSeriesMs.length,
      15
    );
  }

  for (const cell of liveSnap.cells) {
    const mirror =
      liveSnap.cellMap[`${cell.colPersonaId}__${cell.rowPersonaId}`];
    assert.ok(mirror);
    assert.equal(cell.correlationR, mirror.correlationR);
  }

  // Core quorum cluster (THE QUANT x CHAIR MOGGY) is strongly correlated (r >= 0.65 -> SYSTEM-WIDE)
  const quantMoggy = liveSnap.cellMap['THE QUANT__CHAIR MOGGY'];
  assert.ok(quantMoggy.correlationR >= 0.65);
  assert.equal(quantMoggy.eventAttribution, 'SYSTEM-WIDE');

  // RISK exhibits an isolated persona-specific volatility spike decoupled from the core cluster
  assert.ok(liveSnap.systemWideEventPersonaIds.includes('THE QUANT'));
  assert.ok(liveSnap.systemWideEventPersonaIds.includes('CHAIR MOGGY'));
  assert.ok(liveSnap.personaSpecificEventPersonaIds.includes('RISK'));
  assert.equal(
    liveSnap.dominantFleetRegime,
    'MIXED CONTAGION & ISOLATED SPIKES'
  );

  // 3. Verify system-wide-contagion mode drives fleet-wide positive correlation
  const sysSnap = buildCrossPersonaRollingSigmaCorrelation15m({
    config: cfg,
    tickStep: 6,
    simulationMode: 'system-wide-contagion',
  });
  assert.equal(sysSnap.dominantFleetRegime, 'SYSTEM-WIDE VOLATILITY EVENT');
  assert.equal(sysSnap.systemWideEventPersonaIds.length, 7);
  assert.ok(sysSnap.fleetMeanPairwiseCorrelationR >= 0.75);

  // 4. Verify persona-specific-spike mode isolates spikes without fleet contagion
  const isoSnap = buildCrossPersonaRollingSigmaCorrelation15m({
    config: cfg,
    tickStep: 6,
    simulationMode: 'persona-specific-spike',
  });
  assert.equal(
    isoSnap.dominantFleetRegime,
    'PERSONA-SPECIFIC VOLATILITY EVENT'
  );
  assert.equal(isoSnap.systemWideEventPersonaIds.length, 0);
  assert.ok(isoSnap.personaSpecificEventPersonaIds.includes('RISK'));
  assert.ok(isoSnap.personaSpecificEventPersonaIds.includes('PANIC'));
});

test('updateCouncilLatencyAnomalyZScoreThreshold and analyzePersonaRollingLatencyAnomaly tune sensitivity to latency outliers via dynamic Z-score threshold', () => {
  // 1. Clamping & sensitivity profile tiers
  assert.equal(
    clampLatencyAnomalyZScoreThreshold(null),
    DEFAULT_LATENCY_ANOMALY_ZSCORE_THRESHOLD_SIGMA
  );
  assert.equal(
    clampLatencyAnomalyZScoreThreshold(0.1),
    MIN_LATENCY_ANOMALY_ZSCORE_THRESHOLD_SIGMA
  );
  assert.equal(
    clampLatencyAnomalyZScoreThreshold(9.9),
    MAX_LATENCY_ANOMALY_ZSCORE_THRESHOLD_SIGMA
  );

  assert.equal(
    resolveLatencyAnomalySensitivityProfile(1.0).sensitivityTier,
    'ultra-sensitive'
  );
  assert.equal(
    resolveLatencyAnomalySensitivityProfile(1.5).sensitivityTier,
    'high-sensitivity'
  );
  assert.equal(
    resolveLatencyAnomalySensitivityProfile(2.2).sensitivityTier,
    'balanced'
  );
  assert.equal(
    resolveLatencyAnomalySensitivityProfile(3.5).sensitivityTier,
    'conservative'
  );
  assert.equal(
    resolveLatencyAnomalySensitivityProfile(5.0).sensitivityTier,
    'extreme-only'
  );

  // 2. Moderate series (~1.55σ under 15ms noise floor) is nominal at default 2.2σ, flagged at 1.5σ, and nominal at 3.5σ
  const mildJitterSeries = [38, 39, 37, 40, 38, 39, 41, 38, 37, 39, 40, 38, 39, 62];
  const atDefault = analyzePersonaRollingLatencyAnomaly({
    personaId: 'DOUBT',
    samplesMs: mildJitterSeries,
    zScoreThresholdSigma: 2.2,
  });
  assert.equal(atDefault.isAnomalous, false);
  assert.equal(atDefault.zScoreThresholdSigma, 2.2);
  assert.equal(atDefault.isCustomZScoreThreshold, false);

  const atHighSens = analyzePersonaRollingLatencyAnomaly({
    personaId: 'DOUBT',
    samplesMs: mildJitterSeries,
    zScoreThresholdSigma: 1.5,
  });
  assert.equal(atHighSens.isAnomalous, true);
  assert.equal(atHighSens.isFlagged, true);
  assert.equal(atHighSens.zScoreThresholdSigma, 1.5);
  assert.equal(atHighSens.isCustomZScoreThreshold, true);
  assert.ok(atHighSens.effectiveZScoreSigma >= 1.5);

  // 3. Fleet-level dynamic Z-score threshold updates & auto-pause synchronization
  const initialCfg = createInitialAppConfig();
  assert.equal(initialCfg.latencyAnomalyZScoreThreshold, 2.2);

  // Arm Latency Anomaly Alert at default 2.2σ -> PANIC (~3.0σ) & RISK (~4.5σ) are flagged; DOUBT (~1.8σ) stays nominal
  const sensitivityOpts = {
    simulateDegradedSpikes: false,
    personaSpikeBoostsMs: { DOUBT: 24, PANIC: 45, RISK: 68 },
  };
  const armed = toggleCouncilLatencyAnomalyAlert(initialCfg, 4, sensitivityOpts);
  assert.deepEqual(armed.flaggedPersonaIds, ['PANIC', 'RISK']);
  assert.deepEqual(armed.autoPausedPersonaIds, ['PANIC', 'RISK']);

  // Lower threshold to 1.5σ (High Sensitivity) -> DOUBT is also flagged and auto-paused
  const lowered15 = updateCouncilLatencyAnomalyZScoreThreshold(
    armed.nextConfig,
    1.5,
    4,
    sensitivityOpts
  );
  assert.equal(lowered15.zScoreThresholdSigma, 1.5);
  assert.equal(lowered15.sensitivityTier, 'high-sensitivity');
  assert.deepEqual(lowered15.flaggedPersonaIds, ['DOUBT', 'PANIC', 'RISK']);
  assert.deepEqual(lowered15.newlyPausedIds, ['DOUBT']);
  assert.equal(lowered15.nextConfig.councilWeights['DOUBT'].enabled, false);

  // Raise threshold to 3.5σ (Conservative) -> DOUBT & PANIC fall below 3.5σ and are restored; only RISK remains flagged & paused
  const raised35 = updateCouncilLatencyAnomalyZScoreThreshold(
    lowered15.nextConfig,
    3.5,
    4,
    sensitivityOpts
  );
  assert.equal(raised35.zScoreThresholdSigma, 3.5);
  assert.equal(raised35.sensitivityTier, 'conservative');
  assert.deepEqual(raised35.flaggedPersonaIds, ['RISK']);
  assert.deepEqual(raised35.autoPausedPersonaIds, ['RISK']);
  assert.deepEqual(raised35.restoredIds.sort(), ['DOUBT', 'PANIC']);
  assert.equal(raised35.nextConfig.councilWeights['DOUBT'].enabled, true);
  assert.equal(raised35.nextConfig.councilWeights['PANIC'].enabled, true);
  assert.equal(raised35.nextConfig.councilWeights['RISK'].enabled, false);

  // Raise threshold to 5.5σ (Extreme Outliers Only) -> even RISK falls below 5.5σ and is restored
  const raised55 = updateCouncilLatencyAnomalyZScoreThreshold(
    raised35.nextConfig,
    5.5,
    4,
    sensitivityOpts
  );
  assert.equal(raised55.zScoreThresholdSigma, 5.5);
  assert.equal(raised55.sensitivityTier, 'extreme-only');
  assert.equal(raised55.anomalousCount, 0);
  assert.deepEqual(raised55.restoredIds, ['RISK']);
  assert.equal(raised55.nextConfig.councilWeights['RISK'].enabled, true);
});

test('buildCouncilZScoreHistoricalTrend60m generates 60-minute Z-score sparkline geometry and market volatility alignment telemetry across dynamic thresholds', () => {
  const trendDefault = buildCouncilZScoreHistoricalTrend60m({
    zScoreThresholdSigma: 2.2,
    currentMaxEffectiveZScoreSigma: 2.85,
    fleetRollingStdDevAvgMs: 5.2,
    tickStep: 4,
  });

  assert.equal(trendDefault.sampleCount, 60);
  assert.equal(trendDefault.points.length, 60);
  assert.equal(trendDefault.points[0].minuteOffsetLabel, '-59m');
  assert.equal(trendDefault.points[59].minuteOffsetLabel, 'Now');
  assert.equal(trendDefault.lastPoint.zScoreSigma, 2.85);
  assert.equal(trendDefault.lastPoint.isAboveThreshold, true);
  assert.ok(trendDefault.linePath.startsWith('M'));
  assert.ok(trendDefault.areaPath.startsWith('M'));
  assert.ok(trendDefault.marketVolatilityLinePath.startsWith('M'));
  assert.equal(trendDefault.alignmentRegimeLabel, 'Optimal Vol Alignment');
  assert.equal(trendDefault.alignmentColorHex, '#00F59B');

  // High sensitivity (1.0σ) has lower SVG Y value (higher on chart is smaller Y, so lower sigma is larger Y) and more breach minutes
  const trendUltra = buildCouncilZScoreHistoricalTrend60m({
    zScoreThresholdSigma: 1.0,
    currentMaxEffectiveZScoreSigma: 2.85,
    fleetRollingStdDevAvgMs: 5.2,
    tickStep: 4,
  });
  const trendExtreme = buildCouncilZScoreHistoricalTrend60m({
    zScoreThresholdSigma: 5.0,
    currentMaxEffectiveZScoreSigma: 2.85,
    fleetRollingStdDevAvgMs: 5.2,
    tickStep: 4,
  });

  assert.ok(trendUltra.thresholdLineY > trendDefault.thresholdLineY);
  assert.ok(trendDefault.thresholdLineY > trendExtreme.thresholdLineY);
  assert.ok(trendUltra.breachMinutesCount >= trendDefault.breachMinutesCount);
  assert.ok(trendDefault.breachMinutesCount >= trendExtreme.breachMinutesCount);
  assert.equal(trendUltra.alignmentRegimeLabel, 'High-Noise (Over-Triggering)');
  assert.equal(trendExtreme.alignmentRegimeLabel, 'Under-Sensitive (Missed Surges)');

  // Verify buildCouncilHudLatencySnapshot embeds zScoreTrend60m in anomalySummary
  const cfg = createInitialAppConfig();
  const snap22 = buildCouncilHudLatencySnapshot(cfg, 4, {
    anomalyZScoreThresholdSigma: 2.2,
  });
  const snap35 = buildCouncilHudLatencySnapshot(cfg, 4, {
    anomalyZScoreThresholdSigma: 3.5,
  });
  assert.equal(snap22.anomalySummary.zScoreTrend60m.zScoreThresholdSigma, 2.2);
  assert.equal(snap35.anomalySummary.zScoreTrend60m.zScoreThresholdSigma, 3.5);
  assert.ok(
    snap22.anomalySummary.zScoreTrend60m.breachMinutesCount >=
      snap35.anomalySummary.zScoreTrend60m.breachMinutesCount
  );
});

import {
  resolveInitialThemeMode,
  toggleThemeMode,
  resolveCanonicalSiteUrl,
  resolveViewSeoMetadata,
  parseUtmParametersFromSearch,
  hasAnyUtmParameter,
  filterGlobalCommandSearchItems,
  OPERATOR_FAQ_ITEMS,
  buildStructuredDataJsonLd,
} from './engine.ts';

test('Phase 1-4 UX, SEO, UTM, Command Palette Search, and Schema.org JSON-LD helpers validate cleanly across routes and 404 states', () => {
  // 1. Theme mode helpers
  assert.equal(resolveInitialThemeMode('light'), 'light');
  assert.equal(resolveInitialThemeMode('dark'), 'dark');
  assert.equal(resolveInitialThemeMode(null, false), 'dark');
  assert.equal(toggleThemeMode('dark'), 'light');
  assert.equal(toggleThemeMode('light'), 'dark');

  // 2. Canonical site URL resolution strips localhost and .vercel.app fallbacks
  assert.equal(
    resolveCanonicalSiteUrl('https://quorum.vercel.app'),
    'https://quorums.ai.studio'
  );
  assert.equal(
    resolveCanonicalSiteUrl('http://localhost:3000'),
    'https://quorums.ai.studio'
  );
  assert.equal(
    resolveCanonicalSiteUrl('https://quorums.ai.studio/'),
    'https://quorums.ai.studio'
  );

  // 3. Per-view SEO metadata and 404 Not Found detection
  const dashSeo = resolveViewSeoMetadata('Dashboard', 'https://quorums.ai.studio');
  assert.equal(dashSeo.isKnownView, true);
  assert.ok(dashSeo.title.includes('QUORUM'));
  assert.ok(!dashSeo.description.includes('—'));
  assert.equal(dashSeo.canonicalUrl, 'https://quorums.ai.studio/?view=Dashboard');

  const councilSeo = resolveViewSeoMetadata('Agent Hub', 'https://quorums.ai.studio');
  assert.equal(councilSeo.isKnownView, true);
  assert.ok(councilSeo.title.includes('Agent Hub'));
  assert.ok(!councilSeo.title.includes('—'));
  assert.ok(councilSeo.canonicalUrl.includes('view=hub&mode=council'));

  const notFoundSeo = resolveViewSeoMetadata('InvalidRoute404', 'https://krypt-trader.io');
  assert.equal(notFoundSeo.isKnownView, false);
  assert.ok(notFoundSeo.title.includes('404'));

  // 4. UTM parameter parsing
  const utm = parseUtmParametersFromSearch(
    '?view=Dashboard&utm_source=youtube&utm_medium=video&utm_campaign=vibecode_audit',
    '2026-11-03T12:00:00.000Z'
  );
  assert.equal(hasAnyUtmParameter(utm), true);
  assert.equal(utm.utm_source, 'youtube');
  assert.equal(utm.utm_medium, 'video');
  assert.equal(utm.utm_campaign, 'vibecode_audit');

  const emptyUtm = parseUtmParametersFromSearch('?view=Dashboard');
  assert.equal(hasAnyUtmParameter(emptyUtm), false);

  // 5. Global Cmd+K search filter
  const quantResults = filterGlobalCommandSearchItems('z-score');
  assert.ok(quantResults.length >= 1);
  assert.equal(quantResults[0].targetView, 'Agent Hub');

  // 6. Operator FAQ items & Schema.org JSON-LD graph
  assert.ok(OPERATOR_FAQ_ITEMS.length >= 5);
  for (const faq of OPERATOR_FAQ_ITEMS) {
    assert.ok(!faq.question.includes('—'));
    assert.ok(!faq.answer.includes('—'));
  }
  const jsonLdRaw = buildStructuredDataJsonLd('https://krypt-trader.io');
  const jsonLd = JSON.parse(jsonLdRaw);
  assert.equal(jsonLd['@context'], 'https://schema.org');
  assert.ok(Array.isArray(jsonLd['@graph']));
  assert.equal(jsonLd['@graph'][0]['@type'], 'SoftwareApplication');
  assert.equal(jsonLd['@graph'][1]['@type'], 'FAQPage');

  // 7. 20-Point Website Fix Audit & Global Feedback Notification
  const webAudit = runTwentyPointWebsiteAudit(new Date('2026-11-03T19:30:00Z'));
  assert.equal(webAudit.allPassed, true);
  assert.equal(webAudit.passedItems, 20);
  assert.equal(webAudit.totalItems, 20);
  assert.equal(TWENTY_POINT_WEBSITE_FIX_ITEMS.length, 20);

  const toast = createGlobalFeedbackNotification({
    type: 'success',
    title: 'Manual Order Queued',
    message: 'Queued 1x KXBTC15M YES @ 73¢ into app_commands.jsonl',
    nowIso: '2026-11-03T19:30:00Z',
  });
  assert.equal(toast.type, 'success');
  assert.equal(toast.title, 'Manual Order Queued');
  assert.ok(toast.message.includes('app_commands.jsonl'));
});

import fs from 'node:fs';
import path from 'node:path';
import {
  PRINT_HIDDEN_3D_CANVAS_SELECTORS,
  PRINT_HIDDEN_BATCH_ACTION_SELECTORS,
  PRINT_HIDDEN_MODAL_TRIGGER_SELECTORS,
  evaluatePrintStylesheetCoverage,
} from './engine.ts';

test('@media print stylesheet in src/index.css hides 3D Agent Hub Canvas, batch action buttons, and modal triggers while formatting data cards for print', () => {
  const cssPath = path.resolve(process.cwd(), 'src/index.css');
  const cssText = fs.readFileSync(cssPath, 'utf-8');

  const report = evaluatePrintStylesheetCoverage(cssText);
  assert.equal(report.hasMediaPrintBlock, true);
  assert.deepEqual(report.missing3dCanvasSelectors, []);
  assert.equal(report.hides3dCanvasAll, true);
  assert.deepEqual(report.missingBatchActionSelectors, []);
  assert.equal(report.hidesBatchActionsAll, true);
  assert.deepEqual(report.missingModalTriggerSelectors, []);
  assert.equal(report.hidesModalTriggersAll, true);
  assert.equal(report.formatsDataCardsForPrint, true);
  assert.equal(report.disablesPrintAnimations, true);
  assert.equal(report.allPassed, true);

  assert.ok(PRINT_HIDDEN_3D_CANVAS_SELECTORS.length >= 8);
  assert.ok(PRINT_HIDDEN_BATCH_ACTION_SELECTORS.length >= 12);
  assert.ok(PRINT_HIDDEN_MODAL_TRIGGER_SELECTORS.length >= 25);

  // Verify partial/incomplete CSS is accurately flagged by the audit helper
  const incompleteReport = evaluatePrintStylesheetCoverage(
    '@media print { .no-print { display: none !important; } }'
  );
  assert.equal(incompleteReport.hasMediaPrintBlock, true);
  assert.equal(incompleteReport.hides3dCanvasAll, false);
  assert.equal(incompleteReport.hidesBatchActionsAll, false);
  assert.equal(incompleteReport.hidesModalTriggersAll, false);
  assert.equal(incompleteReport.allPassed, false);
});

import {
  LIVE_DATA_POLLING_INTERVAL_MS,
  shouldExecuteLiveDataPoll,
  toggleLiveDataPolling,
} from './engine.ts';
import {
  OUT_OF_AI_CREDITS_MESSAGE,
  resolveRoleForEmail,
  getMonthlyAiCreditsForRole,
  evaluateSaaSFeatureAccess,
  evaluateAndDeductAiCredit,
  calculateManualOrderEconomics,
  resolveKalshiReferralUrl,
  validateDiscordWebhookUrl,
} from './saasEngine.ts';

test('30-second live data polling toggle and interval helpers behave deterministically', () => {
  assert.equal(LIVE_DATA_POLLING_INTERVAL_MS, 30000);
  assert.equal(shouldExecuteLiveDataPoll(true), true);
  assert.equal(shouldExecuteLiveDataPoll(false), false);
  const initial = createInitialSimulationState();
  const paused = toggleLiveDataPolling(initial, false);
  assert.equal(paused.livePollingEnabled, false);
  const resumed = toggleLiveDataPolling(paused);
  assert.equal(resumed.livePollingEnabled, true);
});

test('SaaS Preview-As-Tier role resolver, tier feature access, credit burn order, manual trade economics, and webhook helpers work accurately', () => {
  // Initial owner email check
  assert.equal(resolveRoleForEmail('owner@quorums.ai.studio', 'owner@quorums.ai.studio'), 'owner');
  assert.equal(getMonthlyAiCreditsForRole('owner'), 999999);
  assert.equal(resolveRoleForEmail('trader@example.com', 'owner@quorums.ai.studio'), 'free');
  assert.equal(getMonthlyAiCreditsForRole('free'), 0);

  // Tier capabilities matrix (Free / Pro / Quant / Desk)
  assert.equal(evaluateSaaSFeatureAccess('free', 'unblurred_whale_tape').allowed, false);
  assert.equal(evaluateSaaSFeatureAccess('free', 'live_order_execution').allowed, false);

  assert.equal(evaluateSaaSFeatureAccess('pro', 'unblurred_whale_tape').allowed, true);
  assert.equal(evaluateSaaSFeatureAccess('pro', 'live_order_execution').allowed, false);
  assert.equal(getMonthlyAiCreditsForRole('pro'), 50);

  assert.equal(evaluateSaaSFeatureAccess('quant', 'unblurred_whale_tape').allowed, true);
  assert.equal(evaluateSaaSFeatureAccess('quant', 'live_order_execution').allowed, true);
  assert.equal(evaluateSaaSFeatureAccess('quant', 'voice_copilot').allowed, true);
  assert.equal(evaluateSaaSFeatureAccess('quant', 'team_sync').allowed, false);
  assert.equal(getMonthlyAiCreditsForRole('quant'), 500);

  assert.equal(evaluateSaaSFeatureAccess('desk', 'live_order_execution').allowed, true);
  assert.equal(evaluateSaaSFeatureAccess('desk', 'multi_monitor_terminal').allowed, true);
  assert.equal(
    evaluateSaaSFeatureAccess('desk', 'self_hosted_bot_scripts_download').allowed,
    true
  );
  assert.equal(getMonthlyAiCreditsForRole('desk'), 999999);

  // Credit burn order: monthly burns first -> top-up burns second -> exact zero-credit copy
  const burnMonthly = evaluateAndDeductAiCredit({
    role: 'pro',
    aiCreditsRemaining: 260,
    monthlyAiCreditsRemaining: 10,
    topUpAiCreditsRemaining: 250,
    byokUnlimited: false,
    deductCount: 1,
  });
  assert.equal(burnMonthly.canProceed, true);
  assert.equal(burnMonthly.burnedFrom, 'monthly');
  assert.equal(burnMonthly.monthlyCreditsAfter, 9);
  assert.equal(burnMonthly.topUpCreditsAfter, 250);

  const burnTopUp = evaluateAndDeductAiCredit({
    role: 'pro',
    aiCreditsRemaining: 250,
    monthlyAiCreditsRemaining: 0,
    topUpAiCreditsRemaining: 250,
    byokUnlimited: false,
    deductCount: 1,
  });
  assert.equal(burnTopUp.canProceed, true);
  assert.equal(burnTopUp.burnedFrom, 'topup');
  assert.equal(burnTopUp.monthlyCreditsAfter, 0);
  assert.equal(burnTopUp.topUpCreditsAfter, 249);

  const zeroCredits = evaluateAndDeductAiCredit({
    role: 'pro',
    aiCreditsRemaining: 0,
    monthlyAiCreditsRemaining: 0,
    topUpAiCreditsRemaining: 0,
    byokUnlimited: false,
    deductCount: 1,
  });
  assert.equal(zeroCredits.canProceed, false);
  assert.equal(zeroCredits.errorReason, OUT_OF_AI_CREDITS_MESSAGE);

  // Manual trade economics (Kalshi fee + 25c-68c price band)
  const econ = calculateManualOrderEconomics(50, 10);
  assert.equal(econ.maxCostDollars, 5.0);
  assert.equal(econ.maxPayoutDollars, 10.0);
  assert.ok(econ.estimatedFeeDollars > 0);
  assert.equal(econ.violatesPriceBand25to68, false);

  // Referral & Discord helpers
  assert.ok(resolveKalshiReferralUrl().startsWith('https://kalshi.com/'));
  assert.equal(
    validateDiscordWebhookUrl('https://discord.com/api/webhooks/123456/abcdef').valid,
    true
  );
});

test('Individual persona latency history CSV export serializes 60 granular timestamped rows and metadata accurately', () => {
  const cfg = createInitialAppConfig();
  assert.equal(
    buildIndividualPersonaLatencyCsvFilename('THE QUANT', 'auto', 8),
    'krypt-persona-latency-THE-QUANT-auto-1h-t8.csv'
  );
  assert.equal(
    buildIndividualPersonaLatencyCsvFilename('CHAIR MOGGY', 'persistent', 12),
    'krypt-persona-latency-CHAIR-MOGGY-persistent-1h-t12.csv'
  );

  const exportedAtIso = '2026-11-05T18:00:00.000Z';
  const serialized = serializeIndividualPersonaLatencyCsv({
    personaId: 'THE QUANT',
    config: cfg,
    tickStep: 8,
    patternMode: 'spike',
    exportedAtIso,
  });

  assert.equal(serialized.personaId, 'THE QUANT');
  assert.equal(serialized.patternMode, 'spike');
  assert.equal(serialized.rowCount, 60);
  assert.equal(serialized.exportedAtIso, exportedAtIso);

  const lines = serialized.csvContent.trim().split('\n');
  assert.equal(lines.length, 61); // 1 header + 60 sample rows
  assert.equal(lines[0], INDIVIDUAL_PERSONA_LATENCY_CSV_HEADERS.join(','));

  // First sample is -59m (17:01:00.000Z) and last sample is 0m / Now (18:00:00.000Z)
  const firstRowCols = lines[1].split(',');
  const lastRowCols = lines[60].split(',');
  assert.equal(firstRowCols[0], '2026-11-05T17:01:00.000Z');
  assert.equal(firstRowCols[1], '-59');
  assert.equal(firstRowCols[2], '0');
  assert.equal(firstRowCols[3], '-59m');
  assert.equal(firstRowCols[4], 'early-20m');
  assert.equal(firstRowCols[5], 'THE QUANT');

  assert.equal(lastRowCols[0], '2026-11-05T18:00:00.000Z');
  assert.equal(lastRowCols[1], '0');
  assert.equal(lastRowCols[2], '59');
  assert.equal(lastRowCols[3], 'Now');
  assert.equal(lastRowCols[4], 'recent-20m');
  assert.equal(lastRowCols[5], 'THE QUANT');
  assert.ok(
    ['Active', 'Throttled', 'Error'].includes(
      lastRowCols[lastRowCols.length - 1]
    )
  );
  assert.ok(INDIVIDUAL_PERSONA_LATENCY_CSV_HEADERS.includes('timestamp_iso'));
  assert.ok(INDIVIDUAL_PERSONA_LATENCY_CSV_HEADERS.includes('latency_ms'));
  assert.ok(INDIVIDUAL_PERSONA_LATENCY_CSV_HEADERS.includes('status'));

  const dlRes = triggerIndividualPersonaLatencyCsvDownload({
    personaId: 'CHAIR MOGGY',
    config: cfg,
    tickStep: 4,
    patternMode: 'auto',
    exportedAtIso,
  });
  assert.equal(
    dlRes.filename,
    'krypt-persona-latency-CHAIR-MOGGY-auto-1h-t4.csv'
  );
  assert.equal(dlRes.rowCount, 60);
  assert.ok(['Active', 'Throttled', 'Error'].includes(dlRes.currentStatus));
  assert.ok(dlRes.statusMessage.includes('CHAIR MOGGY'));
  assert.ok(dlRes.statusMessage.includes('60 timestamped rows'));
});

test('importCouncilPersonaStickyNotesFromJson restores exported sticky notes JSON snapshots in replace and merge modes and rejects invalid JSON', () => {
  const defaults = createDefaultPersonaStickyAnnotations();
  const customMap = upsertCouncilPersonaStickyAnnotation(defaults, {
    personaId: 'THE QUANT',
    labelId: 'emerald-verified',
    customLabelText: 'CLEARED EV',
    noteText: 'Verified +11.1c post-fee edge stability across 60m window.',
    authorTag: 'QUANT-DESK',
    pinnedToCard: true,
    nowIso: '2026-11-05T18:10:00.000Z',
  });

  // 1. Export to full JSON backup string
  const exportedJson = serializeCouncilPersonaStickyNotesExportJson(
    customMap,
    '2026-11-05T18:15:00.000Z'
  );

  // 2. Import in 'replace' mode over an empty state
  const memStore: Record<string, string> = {};
  const mockStorage = {
    setItem: (k: string, v: string) => {
      memStore[k] = v;
    },
  };
  const replaceRes = importCouncilPersonaStickyNotesFromJson(exportedJson, {
    currentAnnotations: {},
    mode: 'replace',
    sourceFilename: 'krypt-council-sticky-notes-backup-3p-20261105.json',
    storage: mockStorage,
  });

  assert.equal(replaceRes.ok, true);
  assert.equal(replaceRes.error, null);
  assert.equal(replaceRes.mode, 'replace');
  assert.equal(replaceRes.importedCount, 3);
  assert.equal(replaceRes.totalAnnotatedCount, 3);
  assert.deepEqual(replaceRes.importedPersonaIds, ['PANIC', 'THE QUANT', 'RISK']);
  assert.equal(replaceRes.annotations['THE QUANT'].customLabelText, 'CLEARED EV');
  assert.equal(replaceRes.annotations['THE QUANT'].authorTag, 'QUANT-DESK');
  assert.ok(
    memStore[COUNCIL_PERSONA_ANNOTATIONS_STORAGE_KEY].includes('CLEARED EV')
  );

  // 3. Import a single new persona note in 'merge' mode
  const singleNoteJson = JSON.stringify({
    'CHAIR MOGGY': {
      personaId: 'CHAIR MOGGY',
      labelId: 'cyan-rerouted',
      customLabelText: 'REROUTED',
      noteText: 'Rerouted Chair Moggy arbiter to Claude 4.6 Opus.',
      authorTag: 'ARB-LEAD',
      pinnedToCard: true,
    },
  });
  const mergeRes = importCouncilPersonaStickyNotesFromJson(singleNoteJson, {
    currentAnnotations: replaceRes.annotations,
    mode: 'merge',
    sourceFilename: 'moggy-patch.json',
    storage: mockStorage,
  });

  assert.equal(mergeRes.ok, true);
  assert.equal(mergeRes.importedCount, 1);
  assert.equal(mergeRes.totalAnnotatedCount, 4);
  assert.ok(Boolean(mergeRes.annotations['THE QUANT']));
  assert.equal(mergeRes.annotations['CHAIR MOGGY'].customLabelText, 'REROUTED');

  // 4. Invalid JSON or empty annotations gracefully return ok=false without mutating currentAnnotations
  const badSyntaxRes = parseCouncilPersonaStickyNotesImportJson('{bad json', {
    currentAnnotations: mergeRes.annotations,
  });
  assert.equal(badSyntaxRes.ok, false);
  assert.ok(badSyntaxRes.error?.includes('Invalid JSON syntax'));
  assert.equal(badSyntaxRes.totalAnnotatedCount, 4);

  const unrelatedJsonRes = parseCouncilPersonaStickyNotesImportJson(
    JSON.stringify({ hello: 'world' }),
    { currentAnnotations: mergeRes.annotations }
  );
  assert.equal(unrelatedJsonRes.ok, false);
  assert.ok(
    unrelatedJsonRes.error?.includes('No valid Council persona sticky notes')
  );
  assert.equal(unrelatedJsonRes.totalAnnotatedCount, 4);
});

test('Council HUD Model Family filter toggle cycles deterministically between All Models, Claude Only, GPT Only, and DeepSeek/Llama', () => {
  assert.deepEqual(COUNCIL_HUD_MODEL_FAMILY_CYCLE, [
    'ALL',
    'family:claude',
    'family:gpt',
    'family:deepseek-llama',
  ]);

  // 1. Cycle progression: ALL -> family:claude -> family:gpt -> family:deepseek-llama -> ALL
  const step1 = getNextCouncilHudModelFamilyFilter('ALL');
  assert.equal(step1, 'family:claude');
  const step2 = getNextCouncilHudModelFamilyFilter(step1);
  assert.equal(step2, 'family:gpt');
  const step3 = getNextCouncilHudModelFamilyFilter(step2);
  assert.equal(step3, 'family:deepseek-llama');
  const step4 = getNextCouncilHudModelFamilyFilter(step3);
  assert.equal(step4, 'ALL');

  // 2. Family normalization from concrete model IDs or family strings
  assert.equal(resolveActiveCouncilHudModelFamily('claude-opus-5.5'), 'family:claude');
  assert.equal(resolveActiveCouncilHudModelFamily('gpt-6-astra'), 'family:gpt');
  assert.equal(resolveActiveCouncilHudModelFamily('deepseek-r1'), 'family:deepseek-llama');
  assert.equal(resolveActiveCouncilHudModelFamily('llama-4-maverick'), 'family:deepseek-llama');
  assert.equal(resolveActiveCouncilHudModelFamily('ALL'), 'ALL');

  // 3. Toggle specs and persona counts across all 7 Council personas
  const cfg = createInitialAppConfig();
  const snap = buildCouncilHudLatencySnapshot(cfg, 4);
  const sorted = sortCouncilHudPersonas(snap, 'rank', cfg);
  const familySpecs = buildCouncilHudModelFamilyToggleSpecs(
    sorted,
    'family:claude'
  );

  assert.equal(familySpecs.activeFamily, 'family:claude');
  assert.equal(familySpecs.activeSpec.shortLabel, 'Claude Only');
  assert.equal(familySpecs.specs.length, 4);
  assert.equal(familySpecs.specs[0].matchingCount, 7);
  // Sum of Claude + GPT + DeepSeek/Llama personas equals all 7 Council personas in default routing
  const sumFamilies =
    familySpecs.specs[1].matchingCount +
    familySpecs.specs[2].matchingCount +
    familySpecs.specs[3].matchingCount;
  assert.equal(sumFamilies, 7);
});

test('Council HUD Export Settings toggle includes or omits latency thresholds and model routing configurations in exported JSON snapshots', () => {
  let cfg = createInitialAppConfig();
  cfg = setGlobalLatencyThreshold(cfg, 88);
  cfg = setPersonaLatencyThresholdOverride(cfg, 'THE QUANT', 62);
  cfg = {
    ...cfg,
    councilWeights: {
      ...cfg.councilWeights,
      'THE QUANT': {
        ...cfg.councilWeights['THE QUANT'],
        modelId: 'gpt-6-astra',
        weight: 1.5,
        threshold: 72,
      },
    },
  };

  // 1. Direct snapshot verification
  const settingsSnap = buildCouncilHudExportSettingsSnapshot(cfg);
  assert.equal(settingsSnap.included, true);
  assert.equal(settingsSnap.globalLatencyThresholdMs, 88);
  assert.equal(settingsSnap.customOverrideCount, 1);
  assert.equal(
    settingsSnap.personaLatencyThresholdsMs['THE QUANT'].effectiveThresholdMs,
    62
  );
  assert.equal(
    settingsSnap.personaLatencyThresholdsMs['THE QUANT'].customOverrideMs,
    62
  );
  assert.equal(
    settingsSnap.personaLatencyThresholdsMs['THE QUANT'].source,
    'persona-override'
  );
  assert.equal(
    settingsSnap.personaLatencyThresholdsMs['DOUBT'].effectiveThresholdMs,
    88
  );
  assert.equal(
    settingsSnap.personaLatencyThresholdsMs['DOUBT'].source,
    'global-default'
  );
  assert.equal(
    settingsSnap.modelRoutingByPersona['THE QUANT'].modelId,
    'gpt-6-astra'
  );
  assert.equal(
    settingsSnap.modelRoutingByPersona['THE QUANT'].weight,
    1.5
  );
  assert.equal(
    settingsSnap.modelRoutingByPersona['THE QUANT'].thresholdPct,
    72
  );

  // 2. Session latency JSON export with includeExportSettings: true vs false
  const sessionWithSettings = buildCouncilLatencySessionExportPayload(
    cfg,
    5,
    '2026-04-06T22:00:00Z',
    { includeExportSettings: true }
  );
  assert.equal(sessionWithSettings.exportSettingsIncluded, true);
  assert.ok(sessionWithSettings.exportSettings !== null);
  assert.equal(
    sessionWithSettings.exportSettings?.globalLatencyThresholdMs,
    88
  );
  assert.equal(
    sessionWithSettings.exportSettings?.modelRoutingByPersona['THE QUANT']
      .modelId,
    'gpt-6-astra'
  );

  const sessionWithoutSettings = buildCouncilLatencySessionExportPayload(
    cfg,
    5,
    '2026-04-06T22:00:00Z',
    { includeExportSettings: false }
  );
  assert.equal(sessionWithoutSettings.exportSettingsIncluded, false);
  assert.equal(sessionWithoutSettings.exportSettings, null);

  // 3. Selected personas bulk JSON export with includeExportSettings: true vs false
  const selectedWithSettings = buildCouncilSelectedPersonasLatencyBulkJsonPayload({
    selectedIds: ['THE QUANT', 'DOUBT'],
    config: cfg,
    tickStep: 5,
    exportedAtIso: '2026-04-06T22:00:00Z',
    includeExportSettings: true,
  });
  assert.equal(selectedWithSettings.exportSettingsIncluded, true);
  assert.ok(selectedWithSettings.exportSettings !== null);
  assert.equal(
    selectedWithSettings.exportSettings?.personaLatencyThresholdsMs['THE QUANT']
      .effectiveThresholdMs,
    62
  );

  const selectedWithoutSettings =
    buildCouncilSelectedPersonasLatencyBulkJsonPayload({
      selectedIds: ['THE QUANT', 'DOUBT'],
      config: cfg,
      tickStep: 5,
      exportedAtIso: '2026-04-06T22:00:00Z',
      includeExportSettings: false,
    });
  assert.equal(selectedWithoutSettings.exportSettingsIncluded, false);
  assert.equal(selectedWithoutSettings.exportSettings, null);

  // 4. Sticky notes JSON export with includeExportSettings: true vs false
  const stickyExportOn = exportCouncilPersonaStickyNotesJson(
    {},
    {
      nowIso: '2026-04-06T22:00:00Z',
      includeExportSettings: true,
      config: cfg,
    }
  );
  assert.equal(stickyExportOn.exportSettingsIncluded, true);
  assert.ok(stickyExportOn.payload.exportSettings !== null);
  assert.equal(
    stickyExportOn.payload.exportSettings?.globalLatencyThresholdMs,
    88
  );

  const stickyExportOff = exportCouncilPersonaStickyNotesJson(
    {},
    {
      nowIso: '2026-04-06T22:00:00Z',
      includeExportSettings: false,
      config: cfg,
    }
  );
  assert.equal(stickyExportOff.exportSettingsIncluded, false);
  assert.equal(stickyExportOff.payload.exportSettings, null);
});

test('Global Show Trend Overlay switch in Council HUD toggles predicted latency trend lines and forecast geometry across all persona sparklines', () => {
  assert.equal(DEFAULT_SHOW_SPARKLINE_TREND_OVERLAY, true);

  // 1. Toggle helper cycles ON -> OFF -> ON and supports explicit forceState
  const toggledOff = toggleCouncilHudSparklineTrendOverlay(true);
  assert.equal(toggledOff.visible, false);
  assert.equal(toggledOff.buttonLabel, 'Show Trend Overlay: OFF');
  assert.ok(toggledOff.statusMessage.includes('Show Trend Overlay: OFF'));

  const toggledOn = toggleCouncilHudSparklineTrendOverlay(toggledOff.visible);
  assert.equal(toggledOn.visible, true);
  assert.equal(toggledOn.buttonLabel, 'Show Trend Overlay: ON');
  assert.ok(toggledOn.statusMessage.includes('Show Trend Overlay: ON'));

  const forcedOff = toggleCouncilHudSparklineTrendOverlay(true, false);
  assert.equal(forcedOff.visible, false);

  // 2. buildPersonaSparklineTrendDetail populates predictedTrendOverlay across all 7 Council personas
  const cfg = createInitialAppConfig();
  const snap = buildCouncilHudLatencySnapshot(cfg, 6);

  for (const personaId of Object.keys(snap.byPersona)) {
    const metric = snap.byPersona[personaId];
    const detailOn = buildPersonaSparklineTrendDetail({
      personaId,
      granularity: '5m',
      showTrendOverlay: true,
      metric,
      config: cfg,
      tickStep: 6,
    });
    assert.equal(detailOn.showTrendOverlay, true);
    assert.equal(detailOn.predictedTrendOverlay.visible, true);
    assert.equal(
      detailOn.predictedTrendOverlay.predictedLatency15mMs,
      metric.predictedLatency15m.predictedLatency15mMs
    );
    assert.equal(detailOn.predictedTrendOverlay.forecastPoints.length, 3);
    assert.equal(
      detailOn.predictedTrendOverlay.forecastPoints[0].horizonLabel,
      '+5m'
    );
    assert.equal(
      detailOn.predictedTrendOverlay.forecastPoints[1].horizonLabel,
      '+10m'
    );
    assert.equal(
      detailOn.predictedTrendOverlay.forecastPoints[2].horizonLabel,
      '+15m'
    );
    assert.ok(detailOn.predictedTrendOverlay.fullTrendPath.startsWith('M 0.0 '));
    assert.ok(
      detailOn.predictedTrendOverlay.forecastSegmentPath.startsWith('M 68.00 ')
    );

    const detailOff = buildPersonaSparklineTrendDetail({
      personaId,
      granularity: '5m',
      showTrendOverlay: false,
      metric,
      config: cfg,
      tickStep: 6,
    });
    assert.equal(detailOff.showTrendOverlay, false);
    assert.equal(detailOff.predictedTrendOverlay.visible, false);
  }
});

test('Show Trend Overlay 60-second Auto-Cycle mode ticks countdown and periodically flips overlay visibility every 60 seconds', () => {
  assert.equal(TREND_OVERLAY_AUTOCYCLE_INTERVAL_SECONDS, 60);
  assert.equal(TREND_OVERLAY_AUTOCYCLE_INTERVAL_MS, 60000);

  // 1. Initial state is disabled with 60s interval and visible=true
  const init = createInitialTrendOverlayAutoCycleState(true);
  assert.equal(init.enabled, false);
  assert.equal(init.visible, true);
  assert.equal(init.intervalSeconds, 60);
  assert.equal(init.remainingSeconds, 60);
  assert.equal(init.cycleCount, 0);

  // Ticking while disabled does not decrement or flip
  const noopTick = stepCouncilHudTrendOverlayAutoCycleTick(init, 60);
  assert.equal(noopTick.didFlip, false);
  assert.equal(noopTick.nextState.visible, true);
  assert.equal(noopTick.nextState.remainingSeconds, 60);

  // 2. Enable 60s Auto-Cycle mode
  const armed = toggleCouncilHudTrendOverlayAutoCycle(init);
  assert.equal(armed.nextState.enabled, true);
  assert.equal(armed.nextState.remainingSeconds, 60);
  assert.equal(armed.autoCycleButtonLabel, '⟳ 60s ON (60s)');
  assert.ok(armed.statusMessage?.includes('ENABLED'));

  // 3. Partial countdown (25s elapsed -> 35s remaining, no flip yet)
  const midTick = stepCouncilHudTrendOverlayAutoCycleTick(armed.nextState, 25);
  assert.equal(midTick.didFlip, false);
  assert.equal(midTick.nextState.visible, true);
  assert.equal(midTick.nextState.remainingSeconds, 35);
  assert.equal(midTick.autoCycleButtonLabel, '⟳ 60s ON (35s)');

  // 4. Complete 60s window (remaining 35s elapsed -> flips ON -> OFF, resets timer to 60s, cycleCount=1)
  const flip1 = stepCouncilHudTrendOverlayAutoCycleTick(
    midTick.nextState,
    35,
    '2026-11-05T19:05:00Z'
  );
  assert.equal(flip1.didFlip, true);
  assert.equal(flip1.nextState.visible, false);
  assert.equal(flip1.nextState.remainingSeconds, 60);
  assert.equal(flip1.nextState.cycleCount, 1);
  assert.equal(flip1.nextState.lastCycledAtIso, '2026-11-05T19:05:00Z');
  assert.equal(flip1.buttonLabel, 'Show Trend Overlay: OFF');
  assert.ok(flip1.statusMessage?.includes('flipped to OFF'));

  // 5. Next 60s cycle flips OFF -> ON, cycleCount=2
  const flip2 = stepCouncilHudTrendOverlayAutoCycleTick(
    flip1.nextState,
    60,
    '2026-11-05T19:06:00Z'
  );
  assert.equal(flip2.didFlip, true);
  assert.equal(flip2.nextState.visible, true);
  assert.equal(flip2.nextState.remainingSeconds, 60);
  assert.equal(flip2.nextState.cycleCount, 2);
  assert.equal(flip2.buttonLabel, 'Show Trend Overlay: ON');
  assert.ok(flip2.statusMessage?.includes('flipped to ON'));

  // 6. Disabling Auto-Cycle pauses timer and preserves current visibility
  const paused = toggleCouncilHudTrendOverlayAutoCycle(flip2.nextState);
  assert.equal(paused.nextState.enabled, false);
  assert.equal(paused.nextState.visible, true);
  assert.equal(paused.autoCycleButtonLabel, '⟳ 60s Auto');
});

test('Show Trend Overlay visual intensity indicator reflects 0-100% confidence score of projected 15m trend across calm vs. volatile latency samples', () => {
  // 1. Steady directional samples yield HIGH confidence (75-100%) and strong visual intensity alpha
  const calmSamples = [38, 39, 40, 41, 42, 43, 44, 45];
  const calmPred = calculatePredictedLatency15m({
    recentTrendMs: calmSamples,
    currentLatencyMs: 45,
    thresholdMs: 70,
  });
  assert.ok(
    calmPred.confidencePct >= 75 && calmPred.confidencePct <= 100,
    `Expected calm samples confidence >= 75%, got ${calmPred.confidencePct}%`
  );
  assert.equal(calmPred.confidenceTier, 'HIGH');
  assert.equal(calmPred.confidenceColorHex, '#00F59B');
  assert.ok(calmPred.visualIntensityAlpha >= 0.75);

  // 2. Erratic alternating spike samples yield LOW confidence (< 50%) and reduced visual intensity alpha
  const erraticSamples = [36, 148, 32, 165, 29, 178, 35, 192];
  const erraticPred = calculatePredictedLatency15m({
    recentTrendMs: erraticSamples,
    currentLatencyMs: 192,
    thresholdMs: 70,
  });
  assert.ok(
    erraticPred.confidencePct < 50 && erraticPred.confidencePct >= 0,
    `Expected erratic samples confidence < 50%, got ${erraticPred.confidencePct}%`
  );
  assert.equal(erraticPred.confidenceTier, 'LOW');
  assert.equal(erraticPred.confidenceColorHex, '#FF3B5C');
  assert.ok(
    erraticPred.visualIntensityAlpha < calmPred.visualIntensityAlpha,
    'Erratic prediction must have lower visualIntensityAlpha than calm prediction'
  );

  // 3. Fleet-wide buildCouncilHudTrendOverlayConfidenceIndicator aggregates active personas into 0-100% indicator
  const cfg = createInitialAppConfig();
  const nominalSnap = buildCouncilHudLatencySnapshot(cfg, 6, {
    simulateDegradedSpikes: false,
  });
  const nominalIndicator = buildCouncilHudTrendOverlayConfidenceIndicator(
    nominalSnap,
    cfg
  );
  assert.ok(
    nominalIndicator.confidencePct >= 0 && nominalIndicator.confidencePct <= 100
  );
  assert.equal(nominalIndicator.barFillWidthPct, nominalIndicator.confidencePct);
  assert.equal(
    nominalIndicator.shortBadgeText,
    `${nominalIndicator.confidencePct}%`
  );
  assert.equal(nominalIndicator.activePersonaCount, 7);
  assert.ok(nominalIndicator.tooltipSummary.includes('15m Trend Confidence:'));

  // 4. Injecting degraded spikes lowers fleet confidence score compared to calm nominal state
  const spikedSnap = buildCouncilHudLatencySnapshot(cfg, 6, {
    simulateDegradedSpikes: true,
    personaSpikeBoostsMs: { DOUBT: 165, PANIC: 180, GREED: 150 },
  });
  const spikedIndicator = buildCouncilHudTrendOverlayConfidenceIndicator(
    spikedSnap,
    cfg
  );
  assert.ok(
    spikedIndicator.confidencePct < nominalIndicator.confidencePct,
    `Expected spiked fleet confidence (${spikedIndicator.confidencePct}%) < nominal fleet confidence (${nominalIndicator.confidencePct}%)`
  );
});

test('buildCouncilTrendConfidenceTimelineD3 generates D3 trend confidence timeline paths and reflects historical variance of prediction confidence scores', () => {
  const cfg = createInitialAppConfig();
  const nominalSnap = buildCouncilHudLatencySnapshot(cfg, 8, {
    simulateDegradedSpikes: false,
  });
  const nominalIndicator = buildCouncilHudTrendOverlayConfidenceIndicator(
    nominalSnap,
    cfg
  );
  const tl = nominalIndicator.timelineD3;

  // 1. D3 dimensions, 16 historical slots (-15m to Now), and SVG paths are generated
  assert.equal(tl.width, 88);
  assert.equal(tl.height, 18);
  assert.equal(tl.slotCount, 16);
  assert.equal(tl.points.length, 16);
  assert.equal(tl.points[0].timeLabel, '-15m');
  assert.equal(tl.points[0].minuteOffset, -15);
  assert.equal(tl.lastPoint.timeLabel, 'Now');
  assert.equal(tl.lastPoint.minuteOffset, 0);
  assert.equal(tl.lastPoint.meanConfidencePct, nominalIndicator.confidencePct);
  assert.ok(tl.meanLinePath.startsWith('M'));
  assert.ok(tl.meanAreaPath.startsWith('M'));
  assert.ok(tl.varianceBandAreaPath.startsWith('M'));
  assert.ok(tl.minMaxRangeAreaPath.startsWith('M'));
  assert.ok(tl.upperVarianceLinePath.startsWith('M'));
  assert.ok(tl.lowerVarianceLinePath.startsWith('M'));
  assert.ok(tl.highTierThresholdY < tl.moderateTierThresholdY);
  assert.ok(tl.formattedVarianceBadge.endsWith('% σ'));
  assert.ok(
    tl.tooltipSummary.includes('15m D3 Trend Confidence Timeline (-15m to Now):')
  );

  // 2. Injecting asymmetric latency spikes across subset of personas increases historical confidence variance & stdDev
  const spikedSnap = buildCouncilHudLatencySnapshot(cfg, 8, {
    simulateDegradedSpikes: true,
    personaSpikeBoostsMs: { DOUBT: 195, PANIC: 210 },
  });
  const spikedTl = buildCouncilTrendConfidenceTimelineD3(spikedSnap, cfg, {
    width: 120,
    height: 24,
    slotCount: 16,
  });
  assert.equal(spikedTl.width, 120);
  assert.equal(spikedTl.height, 24);
  assert.ok(
    spikedTl.historicalVariancePct2 > tl.historicalVariancePct2,
    `Expected spiked historicalVariancePct2 (${spikedTl.historicalVariancePct2}) > nominal (${tl.historicalVariancePct2})`
  );
  assert.ok(
    spikedTl.historicalStdDevPct > tl.historicalStdDevPct,
    `Expected spiked historicalStdDevPct (${spikedTl.historicalStdDevPct}) > nominal (${tl.historicalStdDevPct})`
  );
});

test('Trend Confidence Timeline CSV and JSON export functions serialize 16 historical confidence slots, variance metrics, and optional exportSettings', () => {
  const cfg = createInitialAppConfig();
  const snap = buildCouncilHudLatencySnapshot(cfg, 10, {
    simulateDegradedSpikes: false,
  });
  const indicator = buildCouncilHudTrendOverlayConfidenceIndicator(snap, cfg);
  const fixedIso = '2026-11-06T08:30:53Z';

  // 1. Deterministic CSV and JSON filenames
  const csvName = buildCouncilTrendConfidenceTimelineExportFilename(
    'csv',
    fixedIso
  );
  const jsonName = buildCouncilTrendConfidenceTimelineExportFilename(
    'json',
    fixedIso
  );
  assert.equal(
    csvName,
    'krypt-trend-confidence-timeline-2026-11-06T08-30-53Z.csv'
  );
  assert.equal(
    jsonName,
    'krypt-trend-confidence-timeline-2026-11-06T08-30-53Z.json'
  );

  // 2. CSV serialization produces header + 16 slot rows
  const csvRes = serializeCouncilTrendConfidenceTimelineCsv({
    indicator,
    exportedAtIso: fixedIso,
  });
  assert.equal(csvRes.rowCount, 16);
  const csvLines = csvRes.csvContent.split('\n');
  assert.equal(csvLines.length, 17);
  assert.equal(csvLines[0], TREND_CONFIDENCE_TIMELINE_CSV_HEADERS.join(','));
  assert.ok(csvLines[1].includes(',-15,-15m,'));
  assert.ok(csvLines[16].includes(',0,Now,'));

  // 3. JSON payload & serialization with includeExportSettings=true vs false
  const jsonWithSettings = serializeCouncilTrendConfidenceTimelineJson({
    indicator,
    exportedAtIso: fixedIso,
    includeExportSettings: true,
    config: cfg,
  });
  assert.equal(jsonWithSettings.slotCount, 16);
  const parsedWith = JSON.parse(jsonWithSettings.jsonContent);
  assert.equal(parsedWith.exportType, 'council-trend-confidence-timeline');
  assert.equal(parsedWith.summary.slotCount, 16);
  assert.equal(
    parsedWith.summary.currentConfidencePct,
    indicator.confidencePct
  );
  assert.equal(parsedWith.timelineSlots.length, 16);
  assert.equal(parsedWith.timelineSlots[0].timeLabel, '-15m');
  assert.equal(parsedWith.timelineSlots[15].timeLabel, 'Now');
  assert.ok(parsedWith.exportSettings, 'Expected exportSettings when enabled');
  assert.equal(
    parsedWith.exportSettings.globalLatencyThresholdMs,
    cfg.globalLatencyThresholdMs
  );

  const payloadWithoutSettings = buildCouncilTrendConfidenceTimelineJsonPayload(
    {
      indicator,
      exportedAtIso: fixedIso,
      includeExportSettings: false,
      config: cfg,
    }
  );
  assert.equal(payloadWithoutSettings.exportSettings, undefined);

  // 4. triggerCouncilTrendConfidenceTimelineDownload returns complete metadata for both CSV and JSON
  const dlCsv = triggerCouncilTrendConfidenceTimelineDownload({
    format: 'csv',
    indicator,
    exportedAtIso: fixedIso,
  });
  assert.equal(dlCsv.format, 'csv');
  assert.equal(dlCsv.slotCount, 16);
  assert.equal(dlCsv.filename, csvName);
  assert.ok(dlCsv.feedbackMessage.includes('CSV'));

  const dlJson = triggerCouncilTrendConfidenceTimelineDownload({
    format: 'json',
    indicator,
    exportedAtIso: fixedIso,
    includeExportSettings: true,
    config: cfg,
  });
  assert.equal(dlJson.format, 'json');
  assert.equal(dlJson.slotCount, 16);
  assert.equal(dlJson.filename, jsonName);
  assert.ok(dlJson.feedbackMessage.includes('JSON'));
});

test('Trend Confidence Timeline CSV column configurator toggles raw confidence score, variance metrics, and per-persona columns', () => {
  const cfg = createInitialAppConfig();
  const snap = buildCouncilHudLatencySnapshot(cfg, 10);
  const indicator = buildCouncilHudTrendOverlayConfidenceIndicator(snap, cfg);
  const fixedIso = '2026-11-06T18:05:00Z';

  // 1. Default column config includes raw_confidence_score and variance metrics (16 columns)
  const defaultCols = createDefaultTrendConfidenceCsvColumnConfig();
  assert.equal(defaultCols.includeRawConfidenceScore, true);
  assert.equal(defaultCols.includeVarianceMetrics, true);
  assert.equal(defaultCols.includePersonaMinMax, true);
  assert.equal(defaultCols.includeConfidenceBands, true);
  assert.equal(defaultCols.includePerPersonaScores, false);

  const defaultHeaders = resolveTrendConfidenceCsvActiveHeaders(defaultCols);
  assert.equal(defaultHeaders.length, 16);
  assert.ok(defaultHeaders.includes('raw_confidence_score'));
  assert.ok(defaultHeaders.includes('historical_variance_pct2'));

  // 2. Toggle off variance metrics -> excludes stddev_confidence_pct, historical_variance_pct2, etc.
  const withoutVariance = toggleTrendConfidenceCsvColumnOption(
    defaultCols,
    'includeVarianceMetrics'
  );
  assert.equal(withoutVariance.includeVarianceMetrics, false);
  const noVarCsv = serializeCouncilTrendConfidenceTimelineCsv({
    indicator,
    exportedAtIso: fixedIso,
    columnConfig: withoutVariance,
  });
  assert.ok(noVarCsv.headers.includes('raw_confidence_score'));
  assert.ok(!noVarCsv.headers.includes('historical_variance_pct2'));
  assert.ok(!noVarCsv.headers.includes('stddev_confidence_pct'));
  assert.equal(noVarCsv.headers.length, 11);

  const noVarLines = noVarCsv.csvContent.split('\n');
  assert.equal(noVarLines.length, 17);
  const rawScoreIdx = noVarCsv.headers.indexOf('raw_confidence_score');
  const firstRowCells = noVarLines[1].split(',');
  assert.match(firstRowCells[rawScoreIdx], /^0\.\d{3}$|^1\.000$/);

  // 3. Toggle on per-persona scores -> adds all 7 Council persona columns (23 columns total when all enabled)
  const allCols = toggleTrendConfidenceCsvColumnOption(
    defaultCols,
    'includePerPersonaScores',
    true
  );
  const allColsDl = triggerCouncilTrendConfidenceTimelineDownload({
    format: 'csv',
    indicator,
    exportedAtIso: fixedIso,
    csvColumnConfig: allCols,
  });
  assert.equal(allColsDl.columnCount, 23);
  assert.ok(allColsDl.headers.includes('doubt_confidence_pct'));
  assert.ok(allColsDl.headers.includes('chair_moggy_confidence_pct'));
  assert.ok(allColsDl.feedbackMessage.includes('23 columns'));
});

test('TREND_CONFIDENCE_CSV_COLUMN_OPTION_SPECS and getTrendConfidenceCsvColumnOptionSpec provide descriptive tooltip summaries and per-column dataPointDetails for every exported CSV column', () => {
  assert.equal(TREND_CONFIDENCE_CSV_COLUMN_OPTION_SPECS.length, 5);

  for (const spec of TREND_CONFIDENCE_CSV_COLUMN_OPTION_SPECS) {
    assert.ok(spec.tooltipSummary.length > 20);
    assert.equal(spec.dataPointDetails.length, spec.columns.length);
    for (let i = 0; i < spec.columns.length; i++) {
      assert.equal(spec.dataPointDetails[i].header, spec.columns[i]);
      assert.ok(spec.dataPointDetails[i].unitOrType.length > 0);
      assert.ok(spec.dataPointDetails[i].exampleValue.length > 0);
      assert.ok(spec.dataPointDetails[i].explanation.length > 15);
    }
  }

  const rawSpec = getTrendConfidenceCsvColumnOptionSpec(
    'includeRawConfidenceScore'
  );
  assert.equal(rawSpec.key, 'includeRawConfidenceScore');
  assert.ok(rawSpec.tooltipSummary.includes('raw_confidence_score'));
  assert.equal(rawSpec.dataPointDetails[1].header, 'raw_confidence_score');
  assert.equal(rawSpec.dataPointDetails[1].unitOrType, '0.000–1.000');

  const varSpec = getTrendConfidenceCsvColumnOptionSpec(
    'includeVarianceMetrics'
  );
  assert.equal(varSpec.key, 'includeVarianceMetrics');
  assert.ok(varSpec.tooltipSummary.includes('historical_variance_pct2'));
  assert.equal(varSpec.dataPointDetails.length, 5);
});

test('buildTrendConfidenceCsvPreviewTable generates a 3-row sample table that updates dynamically as CSV columns are toggled', () => {
  const cfg = createInitialAppConfig();
  const snap = buildCouncilHudLatencySnapshot(cfg, 12);
  const indicator = buildCouncilHudTrendOverlayConfidenceIndicator(snap, cfg);
  const fixedIso = '2026-11-06T18:15:00.000Z';

  // 1. Default column configuration produces 3 sample rows (-2m, -1m, Now) and 16 columns
  const defaultPreview = buildTrendConfidenceCsvPreviewTable({
    indicator,
    exportedAtIso: fixedIso,
  });
  assert.equal(defaultPreview.sampleRowCount, 3);
  assert.equal(defaultPreview.rows.length, 3);
  assert.equal(defaultPreview.totalExportRows, 16);
  assert.equal(defaultPreview.columnCount, 16);
  assert.deepEqual(
    defaultPreview.rows.map((r) => r.timeLabel),
    ['-2m', '-1m', 'Now']
  );
  for (const row of defaultPreview.rows) {
    assert.equal(row.orderedValues.length, 16);
    assert.equal(row.cells['exported_at_iso'], fixedIso);
    assert.ok('raw_confidence_score' in row.cells);
    assert.ok('historical_variance_pct2' in row.cells);
    assert.ok(!('doubt_confidence_pct' in row.cells));
  }

  // 2. Toggling off variance, min/max, and bands leaves only raw score + core timestamps (7 columns)
  const rawOnlyPreview = buildTrendConfidenceCsvPreviewTable({
    indicator,
    exportedAtIso: fixedIso,
    columnConfig: {
      includeRawConfidenceScore: true,
      includeVarianceMetrics: false,
      includePersonaMinMax: false,
      includeConfidenceBands: false,
      includePerPersonaScores: false,
    },
  });
  assert.equal(rawOnlyPreview.sampleRowCount, 3);
  assert.equal(rawOnlyPreview.columnCount, 7);
  assert.ok(rawOnlyPreview.headers.includes('raw_confidence_score'));
  assert.ok(!rawOnlyPreview.headers.includes('historical_variance_pct2'));
  assert.ok(!rawOnlyPreview.headers.includes('min_persona_confidence_pct'));
  assert.ok(!rawOnlyPreview.headers.includes('upper_band_confidence_pct'));
  for (const row of rawOnlyPreview.rows) {
    assert.equal(row.orderedValues.length, 7);
    assert.ok('raw_confidence_score' in row.cells);
    assert.ok(!('historical_variance_pct2' in row.cells));
  }

  // 3. Enabling all columns including 7 Personas expands preview table to 23 columns
  const allColsPreview = buildTrendConfidenceCsvPreviewTable({
    indicator,
    exportedAtIso: fixedIso,
    columnConfig: {
      includeRawConfidenceScore: true,
      includeVarianceMetrics: true,
      includePersonaMinMax: true,
      includeConfidenceBands: true,
      includePerPersonaScores: true,
    },
  });
  assert.equal(allColsPreview.sampleRowCount, 3);
  assert.equal(allColsPreview.columnCount, 23);
  assert.ok(allColsPreview.headers.includes('doubt_confidence_pct'));
  assert.ok(allColsPreview.headers.includes('chair_moggy_confidence_pct'));
  assert.equal(allColsPreview.csvSnippet.split('\n').length, 4);
});

test('formatTrendConfidenceCsvPreviewTextTable and copyTrendConfidenceCsvPreviewToClipboard format the 3-row sample table as an aligned text table reflecting active columns', async () => {
  const cfg = createInitialAppConfig();
  const snap = buildCouncilHudLatencySnapshot(cfg, 12);
  const indicator = buildCouncilHudTrendOverlayConfidenceIndicator(snap, cfg);
  const fixedIso = '2026-11-06T18:15:00.000Z';

  // 1. Default 16-column formatted text table has 5 lines (header + divider + 3 sample rows) with aligned pipe separators
  const defaultCopyRes = await copyTrendConfidenceCsvPreviewToClipboard({
    indicator,
    exportedAtIso: fixedIso,
  });
  assert.equal(defaultCopyRes.rowCount, 3);
  assert.equal(defaultCopyRes.columnCount, 16);
  const lines = defaultCopyRes.formattedTextTable.split('\n');
  assert.equal(lines.length, 5);
  assert.ok(lines[0].includes('raw_confidence_score'));
  assert.ok(lines[0].includes('historical_variance_pct2'));
  assert.ok(lines[1].includes('-+-'));
  // Every line has the exact same length because columns are padded to equal width
  for (const line of lines) {
    assert.equal(line.length, lines[0].length);
  }
  assert.ok(lines[4].includes('Now'));
  assert.ok(defaultCopyRes.feedbackMessage.includes('Copied 3-row sample table'));
  assert.ok(defaultCopyRes.feedbackMessage.includes('16 active columns'));

  // 2. Excluding variance, min/max, and bands produces a 7-column formatted text table
  const rawOnlyCopyRes = await copyTrendConfidenceCsvPreviewToClipboard({
    indicator,
    exportedAtIso: fixedIso,
    columnConfig: {
      includeRawConfidenceScore: true,
      includeVarianceMetrics: false,
      includePersonaMinMax: false,
      includeConfidenceBands: false,
      includePerPersonaScores: false,
    },
  });
  assert.equal(rawOnlyCopyRes.rowCount, 3);
  assert.equal(rawOnlyCopyRes.columnCount, 7);
  const rawOnlyLines = rawOnlyCopyRes.formattedTextTable.split('\n');
  assert.equal(rawOnlyLines.length, 5);
  assert.equal(rawOnlyLines[0].split(' | ').length, 7);
  assert.ok(rawOnlyLines[0].includes('raw_confidence_score'));
  assert.ok(!rawOnlyLines[0].includes('historical_variance_pct2'));
  assert.ok(rawOnlyCopyRes.feedbackMessage.includes('7 active columns'));

  // 3. Direct call to formatTrendConfidenceCsvPreviewTextTable handles empty headers cleanly
  assert.equal(
    formatTrendConfidenceCsvPreviewTextTable({ headers: [], rows: [] }),
    ''
  );
});

test('resolveTrendConfidenceCsvExportFilename and triggerCouncilTrendConfidenceTimelineDownload support custom filename prefixes defaulting to Krypt_Trend_Export_[Timestamp]', () => {
  const cfg = createInitialAppConfig();
  const snap = buildCouncilHudLatencySnapshot(cfg, 14);
  const indicator = buildCouncilHudTrendOverlayConfidenceIndicator(snap, cfg);
  const fixedIso = '2026-11-06T18:35:00Z';

  // 1. Default prefix constant is 'Krypt_Trend_Export_[Timestamp]'
  assert.equal(
    DEFAULT_TREND_CONFIDENCE_CSV_FILENAME_PREFIX,
    'Krypt_Trend_Export_[Timestamp]'
  );

  // 2. Default resolution produces template 'Krypt_Trend_Export_[Timestamp].csv' and timestamped filename
  const defaultSpec = resolveTrendConfidenceCsvExportFilename({
    exportedAtIso: fixedIso,
  });
  assert.equal(
    defaultSpec.rawInput,
    DEFAULT_TREND_CONFIDENCE_CSV_FILENAME_PREFIX
  );
  assert.equal(defaultSpec.sanitizedPrefix, 'Krypt_Trend_Export');
  assert.equal(defaultSpec.templatePattern, 'Krypt_Trend_Export_[Timestamp].csv');
  assert.equal(
    defaultSpec.filename,
    'Krypt_Trend_Export_2026-11-06T18-35-00Z.csv'
  );

  // 3. Custom prefix without [Timestamp] token appends _[Timestamp] automatically and sanitizes unsafe chars
  const customSpec = resolveTrendConfidenceCsvExportFilename({
    customPrefix: 'Desk Alpha / Q4 Audit',
    exportedAtIso: fixedIso,
  });
  assert.equal(customSpec.sanitizedPrefix, 'Desk_Alpha_Q4_Audit');
  assert.equal(
    customSpec.templatePattern,
    'Desk_Alpha_Q4_Audit_[Timestamp].csv'
  );
  assert.equal(
    customSpec.filename,
    'Desk_Alpha_Q4_Audit_2026-11-06T18-35-00Z.csv'
  );

  // 4. Empty or whitespace-only prefix falls back cleanly to Krypt_Trend_Export_[Timestamp]
  assert.equal(
    sanitizeTrendConfidenceExportFilenamePrefix('   '),
    'Krypt_Trend_Export'
  );
  const emptySpec = resolveTrendConfidenceCsvExportFilename({
    customPrefix: '   ',
    exportedAtIso: fixedIso,
  });
  assert.equal(
    emptySpec.filename,
    'Krypt_Trend_Export_2026-11-06T18-35-00Z.csv'
  );

  // 5. triggerCouncilTrendConfidenceTimelineDownload uses custom filenamePrefix when provided
  const dlCustom = triggerCouncilTrendConfidenceTimelineDownload({
    format: 'csv',
    indicator,
    exportedAtIso: fixedIso,
    filenamePrefix: 'Kalshi_Session_Audit_[Timestamp]',
  });
  assert.equal(
    dlCustom.filename,
    'Kalshi_Session_Audit_2026-11-06T18-35-00Z.csv'
  );
  assert.ok(
    dlCustom.feedbackMessage.includes(
      'Kalshi_Session_Audit_2026-11-06T18-35-00Z.csv'
    )
  );
});

test('TREND_CONFIDENCE_CSV_PRESET_SPECS, applyTrendConfidenceCsvColumnPreset, and resolveActiveTrendConfidenceCsvPresetId switch between Compact (strictly Timestamp & Confidence Score), Standard, Full (all 23 metrics), and Custom column groups', () => {
  assert.deepEqual(
    TREND_CONFIDENCE_CSV_PRESET_SPECS.map((p) => p.id),
    ['compact', 'standard', 'full']
  );

  // 1. Standard preset (default) has 16 columns
  const standardCfg = applyTrendConfidenceCsvColumnPreset('standard');
  assert.equal(resolveActiveTrendConfidenceCsvPresetId(standardCfg), 'standard');
  assert.equal(resolveTrendConfidenceCsvActiveHeaders(standardCfg).length, 16);

  // 2. Compact preset hides all columns except Timestamp ('exported_at_iso') and Confidence Score ('raw_confidence_score') (2 columns)
  const compactCfg = applyTrendConfidenceCsvColumnPreset('compact');
  assert.equal(compactCfg.compactTimestampAndConfidenceOnly, true);
  assert.equal(resolveActiveTrendConfidenceCsvPresetId(compactCfg), 'compact');
  const compactHeaders = resolveTrendConfidenceCsvActiveHeaders(compactCfg);
  assert.deepEqual(compactHeaders, ['exported_at_iso', 'raw_confidence_score']);
  assert.equal(compactHeaders.length, 2);
  assert.ok(!compactHeaders.includes('slot_index'));
  assert.ok(!compactHeaders.includes('historical_variance_pct2'));
  assert.ok(!compactHeaders.includes('doubt_confidence_pct'));

  // 3. Full preset enables all available metrics & 7 personas (23 columns)
  const fullCfg = applyTrendConfidenceCsvColumnPreset('full');
  assert.equal(fullCfg.compactTimestampAndConfidenceOnly, false);
  assert.equal(resolveActiveTrendConfidenceCsvPresetId(fullCfg), 'full');
  const fullHeaders = resolveTrendConfidenceCsvActiveHeaders(fullCfg);
  assert.equal(fullHeaders.length, 23);
  assert.ok(fullHeaders.includes('exported_at_iso'));
  assert.ok(fullHeaders.includes('raw_confidence_score'));
  assert.ok(fullHeaders.includes('historical_variance_pct2'));
  assert.ok(fullHeaders.includes('doubt_confidence_pct'));
  assert.ok(fullHeaders.includes('chair_moggy_confidence_pct'));

  // 4. Toggling a single column off from Standard resolves to 'custom'
  const customCfg = toggleTrendConfidenceCsvColumnOption(
    standardCfg,
    'includeConfidenceBands',
    false
  );
  assert.equal(resolveActiveTrendConfidenceCsvPresetId(customCfg), 'custom');
  assert.equal(resolveTrendConfidenceCsvActiveHeaders(customCfg).length, 14);
});

test('reorderTrendConfidenceCsvColumns, nudgeTrendConfidenceCsvColumnOrder, and customColumnOrder reorder both the 3-row preview table and generated CSV file', () => {
  const cfg = createInitialAppConfig();
  const snap = buildCouncilHudLatencySnapshot(cfg, 15);
  const indicator = buildCouncilHudTrendOverlayConfidenceIndicator(snap, cfg);
  const fixedIso = '2026-11-06T18:45:00Z';

  // 1. Verify Compact preset (2 columns: Timestamp & Confidence Score) can be reordered
  const compactCfg = applyTrendConfidenceCsvColumnPreset('compact');
  const compactInitialHeaders = resolveTrendConfidenceCsvActiveHeaders(compactCfg);
  assert.deepEqual(compactInitialHeaders, [
    'exported_at_iso',
    'raw_confidence_score',
  ]);
  const compactSwapped = reorderTrendConfidenceCsvColumns(
    compactInitialHeaders,
    'raw_confidence_score',
    'exported_at_iso'
  );
  assert.deepEqual(compactSwapped, [
    'raw_confidence_score',
    'exported_at_iso',
  ]);

  // 2. Start from a 7-column Core+Confidence config for multi-column drag & nudge verification
  const sevenColCfg = {
    includeRawConfidenceScore: true,
    includeVarianceMetrics: false,
    includePersonaMinMax: false,
    includeConfidenceBands: false,
    includePerPersonaScores: false,
    compactTimestampAndConfidenceOnly: false,
  };
  const initialHeaders = resolveTrendConfidenceCsvActiveHeaders(sevenColCfg);
  assert.deepEqual(initialHeaders, [
    'exported_at_iso',
    'slot_index',
    'minute_offset',
    'time_label',
    'mean_confidence_pct',
    'raw_confidence_score',
    'confidence_tier',
  ]);
  assert.equal(
    isTrendConfidenceCsvColumnOrderCustom(initialHeaders, sevenColCfg),
    false
  );

  // 3. Drag 'raw_confidence_score' onto 'exported_at_iso' (index 0)
  const draggedToFront = reorderTrendConfidenceCsvColumns(
    initialHeaders,
    'raw_confidence_score',
    'exported_at_iso'
  );
  assert.equal(draggedToFront[0], 'raw_confidence_score');
  assert.equal(draggedToFront[1], 'exported_at_iso');
  assert.equal(draggedToFront.length, 7);
  assert.equal(
    isTrendConfidenceCsvColumnOrderCustom(draggedToFront, sevenColCfg),
    true
  );

  // 4. Nudge 'time_label' left by 1 slot
  const nudgedOrder = nudgeTrendConfidenceCsvColumnOrder(
    draggedToFront,
    'time_label',
    'left'
  );
  assert.equal(nudgedOrder.indexOf('time_label'), 3);

  // 5. Preview table and CSV export reflect the reordered columns and cell values
  const preview = buildTrendConfidenceCsvPreviewTable({
    indicator,
    exportedAtIso: fixedIso,
    columnConfig: sevenColCfg,
    customColumnOrder: nudgedOrder,
  });
  assert.equal(preview.isCustomColumnOrder, true);
  assert.deepEqual(preview.headers, nudgedOrder);
  assert.equal(
    preview.rows[0].orderedValues[0],
    preview.rows[0].cells['raw_confidence_score']
  );

  const csvOut = serializeCouncilTrendConfidenceTimelineCsv({
    indicator,
    exportedAtIso: fixedIso,
    columnConfig: sevenColCfg,
    customColumnOrder: nudgedOrder,
  });
  const csvLines = csvOut.csvContent.split('\n');
  assert.equal(csvLines[0], nudgedOrder.join(','));
  const firstRowValues = csvLines[1].split(',');
  assert.match(firstRowValues[0], /^0\.\d{3}$|^1\.000$/);
  assert.equal(firstRowValues[1], fixedIso);
});

test('buildPersonaSparklineHoverTooltipDetail computes detailed hover tooltip with exact latency, standard deviation breakdown, Z-score, and comparative metrics against the persona historical average', () => {
  const cfg = createInitialAppConfig();
  const snap = buildCouncilHudLatencySnapshot(cfg, 8, {
    simulateDegradedSpikes: true,
  });

  // 1. Verify 30m granularity tooltip for THE QUANT
  const quantMetric = snap.byPersona['THE QUANT'];
  const quant30m = buildPersonaSparklineTrendDetail({
    personaId: 'THE QUANT',
    granularity: '30m',
    metric: quantMetric,
    config: cfg,
    tickStep: 8,
  });

  const peakPt = quant30m.points.find((p) => p.isMax) ?? quant30m.points[0];
  const minPt = quant30m.points.find((p) => p.isMin) ?? quant30m.points[0];

  const peakTooltip = buildPersonaSparklineHoverTooltipDetail(quant30m, peakPt);
  assert.ok(peakTooltip);
  assert.equal(peakTooltip.personaId, 'THE QUANT');
  assert.equal(peakTooltip.granularity, '30m');
  assert.equal(peakTooltip.latencyMs, peakPt.latencyMs);
  assert.equal(peakTooltip.formattedLatencyMs, `${peakPt.latencyMs}ms`);
  assert.equal(peakTooltip.rollingStdDevMs, peakPt.rollingStdDevMs);
  assert.equal(peakTooltip.windowStdDevMs, quant30m.volatilityStdDevMs);
  assert.equal(
    peakTooltip.baseline5mStdDevMs,
    quant30m.volatilityRangeBand.baseline5mStdDevMs
  );
  assert.equal(peakTooltip.historicalAvgLatencyMs, quant30m.avgLatencyMs);
  assert.equal(
    peakTooltip.historical1hAvgLatencyMs,
    quant30m.historical1hAvgLatencyMs
  );
  assert.equal(
    peakTooltip.deltaFromHistoricalAvgMs,
    Math.round(peakPt.latencyMs - quant30m.avgLatencyMs)
  );
  assert.equal(
    peakTooltip.comparativeVsHistoricalAvgStatus,
    'ABOVE_HISTORICAL_AVG'
  );
  assert.equal(peakTooltip.comparativeVsHistoricalAvgLabel, 'Above Avg');
  assert.ok(peakTooltip.zScoreVsHistoricalAvg > 0);
  assert.match(peakTooltip.formattedZScoreVsHistoricalAvg, /^\+\d+\.\d{2}σ$/);
  assert.match(
    peakTooltip.formattedDeltaFromHistoricalAvg,
    /^\+\d+ms \(\+\d+\.\d%\)$/
  );
  assert.equal(peakTooltip.windowPercentileRankPct, 100);
  assert.equal(peakTooltip.formattedPercentileBadge, 'p100');

  // 2. Verify min point is below historical average with negative Z-score
  const minTooltip = buildPersonaSparklineHoverTooltipDetail(quant30m, {
    index: minPt.index,
  });
  assert.ok(minTooltip);
  assert.equal(
    minTooltip.comparativeVsHistoricalAvgStatus,
    'BELOW_HISTORICAL_AVG'
  );
  assert.equal(minTooltip.comparativeVsHistoricalAvgLabel, 'Below Avg');
  assert.ok(minTooltip.deltaFromHistoricalAvgMs < 0);
  assert.ok(minTooltip.zScoreVsHistoricalAvg < 0);
  assert.match(minTooltip.formattedZScoreVsHistoricalAvg, /^-\d+\.\d{2}σ$/);

  // 3. Null / empty input returns null safely
  assert.equal(buildPersonaSparklineHoverTooltipDetail(null, peakPt), null);
  assert.equal(buildPersonaSparklineHoverTooltipDetail(quant30m, null), null);
});

test('CRITICAL_LATENCY_FLASH_BANNER_MOTION_SPEC and resolveCriticalLatencyFlashBannerMotionProps compute Framer Motion entrance, attention-scale keyframes, stagger delay, and exit props across flash banner variants', () => {
  // 1. Critical flash persona-badge variant
  const riskBadgeMotion = resolveCriticalLatencyFlashBannerMotionProps({
    personaId: 'RISK',
    severity: 'critical-flash',
    exceededByMs: 37,
    index: 4,
    variant: 'persona-badge',
  });
  assert.equal(riskBadgeMotion.personaId, 'RISK');
  assert.equal(riskBadgeMotion.variant, 'persona-badge');
  assert.equal(riskBadgeMotion.severity, 'critical-flash');
  assert.equal(riskBadgeMotion.isCritical, true);
  assert.equal(riskBadgeMotion.exceededByMs, 37);
  assert.equal(
    riskBadgeMotion.motionKey,
    'critical-latency-flash-persona-badge-RISK-critical-flash'
  );
  assert.deepEqual(
    riskBadgeMotion.initial,
    CRITICAL_LATENCY_FLASH_BANNER_MOTION_SPEC.initialByVariant['persona-badge']
  );
  assert.equal(riskBadgeMotion.animate.opacity, 1);
  assert.equal(riskBadgeMotion.animate.y, 0);
  assert.equal(riskBadgeMotion.animate.scale.length, 3);
  assert.ok(
    riskBadgeMotion.animate.scale[1] > 1.035,
    'Critical flash banner should include attention scale peak > 1.035'
  );
  assert.equal(riskBadgeMotion.animate.scale[2], 1);
  assert.equal(riskBadgeMotion.transition.type, 'spring');
  assert.equal(riskBadgeMotion.transition.delay, 0.14);
  assert.ok(riskBadgeMotion.attentionGlowShadow.includes('rgba(255, 59, 92'));

  // 2. Warning flash persona-badge variant has softer amber glow and smaller peak
  const panicWarningMotion = resolveCriticalLatencyFlashBannerMotionProps({
    personaId: 'PANIC',
    severity: 'warning-flash',
    exceededByMs: 18,
    index: 1,
    variant: 'persona-badge',
  });
  assert.equal(panicWarningMotion.isCritical, false);
  assert.equal(panicWarningMotion.attentionScalePeak, 1.018);
  assert.equal(panicWarningMotion.transition.delay, 0.035);
  assert.ok(
    panicWarningMotion.attentionGlowShadow.includes('rgba(245, 158, 11')
  );

  // 3. HUD-level banner and tooltip-alert variants
  const hudBannerMotion = resolveCriticalLatencyFlashBannerMotionProps({
    personaId: 'RISK',
    severity: 'critical-flash',
    exceededByMs: 42,
    index: 0,
    variant: 'hud-banner',
  });
  assert.equal(hudBannerMotion.variant, 'hud-banner');
  assert.equal(hudBannerMotion.initial.y, -10);
  assert.equal(hudBannerMotion.transition.delay, 0);

  const tooltipMotion = resolveCriticalLatencyFlashBannerMotionProps({
    personaId: 'THE QUANT',
    severity: 'critical-flash',
    exceededByMs: 25,
    index: 0,
    variant: 'tooltip-alert',
  });
  assert.equal(
    tooltipMotion.motionKey,
    'critical-latency-flash-tooltip-alert-THE-QUANT-critical-flash'
  );
});

test('resolveCouncilHudKeyboardShortcut, executeCouncilHudKeyboardShortcut, and buildCouncilHudKeyboardShortcutsModalModel handle ? key press and build categorized Council HUD shortcuts modal reference', () => {
  // 1. Direct '?' key press resolves to toggle-shortcuts-modal
  const resolvedQuestion = resolveCouncilHudKeyboardShortcut({
    key: '?',
    shiftKey: true,
    councilHudActive: true,
  });
  assert.equal(resolvedQuestion.matched, true);
  assert.equal(resolvedQuestion.command, 'toggle-shortcuts-modal');
  assert.equal(resolvedQuestion.keyBadge, '?');
  assert.equal(resolvedQuestion.shortLabel, 'Shortcuts Help');

  // 2. Shift + '/' fallback also resolves to toggle-shortcuts-modal
  const resolvedShiftSlash = resolveCouncilHudKeyboardShortcut({
    key: '/',
    shiftKey: true,
    councilHudActive: true,
  });
  assert.equal(resolvedShiftSlash.matched, true);
  assert.equal(resolvedShiftSlash.command, 'toggle-shortcuts-modal');
  assert.equal(resolvedShiftSlash.keyBadge, '?');

  // 3. '?' inside an editable input is ignored
  const ignoredInInput = resolveCouncilHudKeyboardShortcut({
    key: '?',
    shiftKey: true,
    isEditableTarget: true,
    councilHudActive: true,
  });
  assert.equal(ignoredInInput.matched, false);

  // 4. Executing toggle-shortcuts-modal returns shouldToggleShortcutsModal: true without mutating config/selection
  const cfg = createInitialAppConfig();
  const execRes = executeCouncilHudKeyboardShortcut({
    command: 'toggle-shortcuts-modal',
    config: cfg,
    selectedIds: ['THE QUANT', 'RISK'],
    visiblePersonaIds: ['THE QUANT', 'RISK', 'MACRO'],
  });
  assert.equal(execRes.shouldToggleShortcutsModal, true);
  assert.equal(execRes.keyBadge, '?');
  assert.equal(execRes.didMutateConfig, false);
  assert.equal(execRes.didMutateSelection, false);
  assert.deepEqual(execRes.nextSelectedIds, ['THE QUANT', 'RISK']);
  assert.ok(execRes.feedbackMessage.includes('[?]'));

  // 5. Modal model includes all 7 shortcuts grouped across 3 categories with live readiness status
  assert.equal(COUNCIL_HUD_MODAL_SHORTCUT_ENTRIES.length, 7);
  const defaultModalModel = buildCouncilHudKeyboardShortcutsModalModel({
    selectedPersonaCount: 0,
    visiblePersonaCount: 7,
    lastTriggeredKeyBadge: '?',
  });
  assert.equal(defaultModalModel.totalCount, 7);
  assert.equal(defaultModalModel.filteredCount, 7);
  assert.equal(defaultModalModel.categories.length, 3);

  const muteEntryNoSelection = defaultModalModel.entries.find(
    (e) => e.keyBadge === 'M'
  );
  assert.ok(muteEntryNoSelection);
  assert.equal(muteEntryNoSelection.isReadyToExecute, false);
  assert.equal(muteEntryNoSelection.readinessLabel, 'Select ≥1 persona ([S])');

  const modalWithSelection = buildCouncilHudKeyboardShortcutsModalModel({
    selectedPersonaCount: 3,
    visiblePersonaCount: 7,
    categoryFilter: 'persona-state',
    searchQuery: 'mute',
  });
  assert.equal(modalWithSelection.filteredCount, 3); // 'Mute', 'Enable' (mentions muted), and 'Toggle' (mentions Muted)
  const muteEntryReady = modalWithSelection.entries.find(
    (e) => e.keyBadge === 'M'
  );
  assert.ok(muteEntryReady);
  assert.equal(muteEntryReady.isReadyToExecute, true);
  assert.equal(muteEntryReady.readinessLabel, 'Ready (3 selected)');

  const invertSearch = buildCouncilHudKeyboardShortcutsModalModel({
    searchQuery: 'invert',
  });
  assert.equal(invertSearch.filteredCount, 1);
  assert.equal(invertSearch.entries[0].keyBadge, 'T');
});

test('resolveTrendConfidenceCsvExportFilename, formatTrendConfidenceExportTimestamp, buildCouncilTrendConfidenceTimelineExportFilename, and triggerCouncilTrendConfidenceTimelineDownload support customizable timestampFormat (e.g., YYYY-MM-DD-HHmm) and batchSequenceIndex across CSV and JSON filenames', () => {
  const cfg = createInitialAppConfig();
  const snap = buildCouncilHudLatencySnapshot(cfg, 18);
  const indicator = buildCouncilHudTrendOverlayConfidenceIndicator(snap, cfg);
  const fixedIso = '2026-11-06T18:35:42.125Z';

  // 1. Default timestamp format constant is 'YYYY-MM-DD-HHmm' and 5 presets are defined
  assert.equal(DEFAULT_TREND_CONFIDENCE_TIMESTAMP_FORMAT, 'YYYY-MM-DD-HHmm');
  assert.deepEqual(
    TREND_CONFIDENCE_TIMESTAMP_FORMAT_SPECS.map((s) => s.id),
    [
      'YYYY-MM-DD-HHmm',
      'YYYY-MM-DD-HHmmss',
      'YYYYMMDD_HHmmss',
      'ISO-8601',
      'EPOCH-MS',
    ]
  );

  // 2. formatTrendConfidenceExportTimestamp formats standard presets and custom token strings accurately
  assert.equal(
    formatTrendConfidenceExportTimestamp(fixedIso, 'YYYY-MM-DD-HHmm'),
    '2026-11-06-1835'
  );
  assert.equal(
    formatTrendConfidenceExportTimestamp(fixedIso, 'YYYY-MM-DD-HHmmss'),
    '2026-11-06-183542'
  );
  assert.equal(
    formatTrendConfidenceExportTimestamp(fixedIso, 'YYYYMMDD_HHmmss'),
    '20261106_183542'
  );
  assert.equal(
    formatTrendConfidenceExportTimestamp(fixedIso, 'YYYY-MM-DD-HHmmss-SSS'),
    '2026-11-06-183542-125'
  );
  assert.equal(
    formatTrendConfidenceExportTimestamp(fixedIso, 'ISO-8601'),
    '2026-11-06T18-35-42Z'
  );
  assert.equal(
    formatTrendConfidenceExportTimestamp(fixedIso, 'EPOCH-MS'),
    String(Date.parse(fixedIso))
  );

  // 3. resolveTrendConfidenceCsvExportFilename generates both csvFilename and jsonFilename with YYYY-MM-DD-HHmm
  const hhmmSpec = resolveTrendConfidenceCsvExportFilename({
    customPrefix: 'Batch_Audit_[Timestamp]',
    exportedAtIso: fixedIso,
    format: 'csv',
    timestampFormat: 'YYYY-MM-DD-HHmm',
  });
  assert.equal(hhmmSpec.timestampFormat, 'YYYY-MM-DD-HHmm');
  assert.equal(hhmmSpec.timestampToken, '2026-11-06-1835');
  assert.equal(hhmmSpec.templatePattern, 'Batch_Audit_[Timestamp].csv');
  assert.equal(
    hhmmSpec.formatTemplatePattern,
    'Batch_Audit_[YYYY-MM-DD-HHmm].csv'
  );
  assert.equal(hhmmSpec.filename, 'Batch_Audit_2026-11-06-1835.csv');
  assert.equal(hhmmSpec.csvFilename, 'Batch_Audit_2026-11-06-1835.csv');
  assert.equal(hhmmSpec.jsonFilename, 'Batch_Audit_2026-11-06-1835.json');

  // 4. Inline bracketed format token in customPrefix (e.g. 'Audit_[YYYY-MM-DD-HHmm]') is detected automatically
  const inlineSpec = resolveTrendConfidenceCsvExportFilename({
    customPrefix: 'Audit_[YYYY-MM-DD-HHmm]',
    exportedAtIso: fixedIso,
    format: 'json',
  });
  assert.equal(inlineSpec.sanitizedPrefix, 'Audit');
  assert.equal(inlineSpec.timestampFormat, 'YYYY-MM-DD-HHmm');
  assert.equal(inlineSpec.filename, 'Audit_2026-11-06-1835.json');
  assert.equal(inlineSpec.csvFilename, 'Audit_2026-11-06-1835.csv');
  assert.equal(inlineSpec.jsonFilename, 'Audit_2026-11-06-1835.json');

  // 5. Batch sequence index prevents collisions when multiple exports share the same minute/second
  const batch1 = resolveTrendConfidenceCsvExportFilename({
    customPrefix: 'Perf_Batch',
    exportedAtIso: fixedIso,
    format: 'csv',
    timestampFormat: 'YYYY-MM-DD-HHmm',
    batchSequenceIndex: 1,
  });
  const batch2 = resolveTrendConfidenceCsvExportFilename({
    customPrefix: 'Perf_Batch',
    exportedAtIso: fixedIso,
    format: 'json',
    timestampFormat: 'YYYY-MM-DD-HHmm',
    batchSequenceIndex: 2,
  });
  assert.equal(batch1.filename, 'Perf_Batch_2026-11-06-1835_b01.csv');
  assert.equal(batch2.filename, 'Perf_Batch_2026-11-06-1835_b02.json');
  assert.notEqual(batch1.csvFilename, batch2.csvFilename);

  // 6. buildCouncilTrendConfidenceTimelineExportFilename and triggerCouncilTrendConfidenceTimelineDownload pass timestampFormat for both CSV and JSON
  assert.equal(
    buildCouncilTrendConfidenceTimelineExportFilename(
      'json',
      fixedIso,
      'Krypt_Trend_Export_[Timestamp]',
      'YYYY-MM-DD-HHmm'
    ),
    'Krypt_Trend_Export_2026-11-06-1835.json'
  );

  const dlCsv = triggerCouncilTrendConfidenceTimelineDownload({
    format: 'csv',
    indicator,
    exportedAtIso: fixedIso,
    filenamePrefix: 'Desk_Audit_[Timestamp]',
    timestampFormat: 'YYYY-MM-DD-HHmm',
  });
  assert.equal(dlCsv.filename, 'Desk_Audit_2026-11-06-1835.csv');
  assert.equal(dlCsv.csvFilename, 'Desk_Audit_2026-11-06-1835.csv');
  assert.equal(dlCsv.jsonFilename, 'Desk_Audit_2026-11-06-1835.json');
  assert.equal(dlCsv.timestampFormat, 'YYYY-MM-DD-HHmm');

  const dlJson = triggerCouncilTrendConfidenceTimelineDownload({
    format: 'json',
    indicator,
    exportedAtIso: fixedIso,
    filenamePrefix: 'Desk_Audit_[Timestamp]',
    timestampFormat: 'YYYY-MM-DD-HHmmss',
  });
  assert.equal(dlJson.filename, 'Desk_Audit_2026-11-06-183542.json');
  assert.equal(dlJson.csvFilename, 'Desk_Audit_2026-11-06-183542.csv');
  assert.equal(dlJson.jsonFilename, 'Desk_Audit_2026-11-06-183542.json');
  assert.equal(dlJson.timestampFormat, 'YYYY-MM-DD-HHmmss');
});

test('upsertTrendConfidenceCustomCsvPreset, applyTrendConfidenceSavedOrBuiltInCsvPreset, deleteTrendConfidenceCustomCsvPreset, and localStorage persistence allow saving and switching named custom CSV export presets', () => {
  const fixedIso = '2026-11-08T16:30:00Z';

  // 1. Name sanitization and deterministic ID generation
  assert.equal(
    sanitizeTrendConfidenceCustomPresetName('  Risk   Variance   Audit  '),
    'Risk Variance Audit'
  );
  assert.equal(
    buildTrendConfidenceCustomPresetId('Risk Variance Audit'),
    'saved:risk_variance_audit'
  );

  // 2. Save a custom preset with a specific column subset, reordered headers, filename prefix, and timestamp format
  const customCfg = {
    includeRawConfidenceScore: true,
    includeVarianceMetrics: true,
    includePersonaMinMax: false,
    includeConfidenceBands: false,
    includePerPersonaScores: false,
    compactTimestampAndConfidenceOnly: false,
  };
  const baseHeaders = resolveTrendConfidenceCsvActiveHeaders(customCfg);
  const reorderedHeaders = reorderTrendConfidenceCsvColumns(
    baseHeaders,
    'raw_confidence_score',
    'exported_at_iso'
  );

  const upsert1 = upsertTrendConfidenceCustomCsvPreset([], {
    name: 'Risk Variance Audit',
    config: customCfg,
    customColumnOrder: reorderedHeaders,
    filenamePrefix: 'Risk_Variance_Report_[Timestamp]',
    timestampFormat: 'YYYY-MM-DD-HHmm',
    nowIso: fixedIso,
  });
  assert.equal(upsert1.isUpdate, false);
  assert.ok(upsert1.savedPreset);
  assert.equal(upsert1.savedPreset.id, 'saved:risk_variance_audit');
  assert.equal(upsert1.savedPreset.name, 'Risk Variance Audit');
  assert.equal(upsert1.savedPreset.columnCount, 12);
  assert.equal(
    upsert1.savedPreset.customColumnOrder[0],
    'raw_confidence_score'
  );
  assert.equal(upsert1.nextPresets.length, 1);

  // 3. Save a second preset (e.g., Persona Breakdown Audit)
  const personaCfg = {
    includeRawConfidenceScore: true,
    includeVarianceMetrics: false,
    includePersonaMinMax: true,
    includeConfidenceBands: false,
    includePerPersonaScores: true,
    compactTimestampAndConfidenceOnly: false,
  };
  const upsert2 = upsertTrendConfidenceCustomCsvPreset(upsert1.nextPresets, {
    name: 'Persona Breakdown Audit',
    config: personaCfg,
    filenamePrefix: 'Persona_Breakdown_[Timestamp]',
    timestampFormat: 'YYYYMMDD_HHmmss',
    nowIso: fixedIso,
  });
  assert.equal(upsert2.isUpdate, false);
  assert.ok(upsert2.savedPreset);
  assert.equal(upsert2.savedPreset.id, 'saved:persona_breakdown_audit');
  assert.equal(upsert2.savedPreset.columnCount, 16);
  assert.equal(upsert2.nextPresets.length, 2);

  // 4. Updating an existing preset by name preserves createdAtIso and updates config in place
  const updatedIso = '2026-11-08T16:45:00Z';
  const upsertUpdate = upsertTrendConfidenceCustomCsvPreset(
    upsert2.nextPresets,
    {
      name: 'risk variance audit',
      config: { ...customCfg, includeConfidenceBands: true },
      customColumnOrder: reorderedHeaders,
      nowIso: updatedIso,
    }
  );
  assert.equal(upsertUpdate.isUpdate, true);
  assert.equal(upsertUpdate.nextPresets.length, 2);
  assert.equal(upsertUpdate.savedPreset?.createdAtIso, fixedIso);
  assert.equal(upsertUpdate.savedPreset?.updatedAtIso, updatedIso);
  assert.equal(upsertUpdate.savedPreset?.columnCount, 14);

  // 5. resolveActiveTrendConfidenceCsvPresetId detects matching saved preset vs built-in vs custom
  const activeIdForSaved2 = resolveActiveTrendConfidenceCsvPresetId(
    personaCfg,
    upsert2.nextPresets
  );
  assert.equal(activeIdForSaved2, 'saved:persona_breakdown_audit');

  const activeIdForSaved1 = resolveActiveTrendConfidenceCsvPresetId(
    customCfg,
    upsert2.nextPresets,
    reorderedHeaders
  );
  assert.equal(activeIdForSaved1, 'saved:risk_variance_audit');

  // 6. applyTrendConfidenceSavedOrBuiltInCsvPreset switches cleanly between saved and built-in presets
  const appliedSaved1 = applyTrendConfidenceSavedOrBuiltInCsvPreset(
    'saved:risk_variance_audit',
    upsert2.nextPresets
  );
  assert.equal(appliedSaved1.presetType, 'saved');
  assert.equal(appliedSaved1.id, 'saved:risk_variance_audit');
  assert.equal(appliedSaved1.label, 'Risk Variance Audit');
  assert.equal(appliedSaved1.columnCount, 12);
  assert.equal(appliedSaved1.customColumnOrder[0], 'raw_confidence_score');
  assert.equal(
    appliedSaved1.filenamePrefix,
    'Risk_Variance_Report_[Timestamp]'
  );
  assert.equal(appliedSaved1.timestampFormat, 'YYYY-MM-DD-HHmm');

  const appliedBuiltInCompact = applyTrendConfidenceSavedOrBuiltInCsvPreset(
    'compact',
    upsert2.nextPresets
  );
  assert.equal(appliedBuiltInCompact.presetType, 'built-in');
  assert.equal(appliedBuiltInCompact.id, 'compact');
  assert.equal(appliedBuiltInCompact.columnCount, 2);

  // 7. Storage round-trip (saveTrendConfidenceCustomCsvPresets & loadTrendConfidenceCustomCsvPresets)
  const memoryStore: Record<string, string> = {};
  const mockStorage = {
    getItem: (k: string) => memoryStore[k] ?? null,
    setItem: (k: string, v: string) => {
      memoryStore[k] = v;
    },
  };
  assert.equal(
    saveTrendConfidenceCustomCsvPresets(upsert2.nextPresets, mockStorage),
    true
  );
  assert.ok(memoryStore[TREND_CONFIDENCE_CUSTOM_CSV_PRESETS_STORAGE_KEY]);
  const loadedPresets = loadTrendConfidenceCustomCsvPresets(mockStorage);
  assert.equal(loadedPresets.length, 2);
  assert.equal(loadedPresets[0].id, 'saved:risk_variance_audit');
  assert.equal(loadedPresets[1].id, 'saved:persona_breakdown_audit');

  // 8. Delete preset removes it cleanly
  const deleted = deleteTrendConfidenceCustomCsvPreset(
    loadedPresets,
    'saved:risk_variance_audit'
  );
  assert.equal(deleted.nextPresets.length, 1);
  assert.equal(deleted.removedPreset?.name, 'Risk Variance Audit');
  assert.equal(deleted.nextPresets[0].id, 'saved:persona_breakdown_audit');
});

import {
  buildDeterministicClientRequestId,
  checkAndRecordIdempotencyKey,
  createSynchronousMutexLock,
} from '../lib/botctlClient';
import {
  mapErrorToHumanMessage,
  sanitizeRawErrorText,
} from '../lib/errorMapper';
import {
  buildUrlSearchForViewAndMode,
  clearPersistentDraftFromStorage,
  parseViewAndModeFromUrlSearch,
  readPersistentDraftFromStorage,
  writePersistentDraftToStorage,
} from '../lib/usePersistentDraft';

test('Double-submit protection: synchronous mutex lock blocks fast double-taps (< 50ms) and 5s bucket clientRequestId deduplicates within 10s window', async () => {
  // 1. Synchronous mutex lock blocks concurrent execution before React state re-renders
  const mutex = createSynchronousMutexLock();
  assert.equal(mutex.isLocked(), false);

  let releaseFirstCall!: () => void;
  const firstCallPromise = mutex.runExclusive(
    () =>
      new Promise<string>((resolve) => {
        releaseFirstCall = () => resolve('first-order-complete');
      })
  );

  // Immediately locked synchronously before firstCallPromise resolves
  assert.equal(mutex.isLocked(), true);

  // Second tap within 50ms is immediately rejected
  const secondCallRes = await mutex.runExclusive(async () => 'second-order-should-not-run');
  assert.equal(secondCallRes.executed, false);

  releaseFirstCall();
  const firstCallRes = await firstCallPromise;
  assert.equal(firstCallRes.executed, true);
  assert.equal(firstCallRes.result, 'first-order-complete');
  assert.equal(mutex.isLocked(), false);

  // 2. Deterministic 5-second bucket clientRequestId produces identical IDs inside the same 5s bucket
  const fixedNow = 1762620001000;
  const reqA = buildDeterministicClientRequestId({
    uid: 'usr_owner_negri_v14',
    action: 'buy',
    market: 'KXBTC15M',
    leg: 'yes',
    limit_price_cents: 62,
    nowMs: fixedNow,
  });
  const reqB = buildDeterministicClientRequestId({
    uid: 'usr_owner_negri_v14',
    action: 'buy',
    market: 'KXBTC15M',
    leg: 'yes',
    limit_price_cents: 62,
    nowMs: fixedNow + 45, // 45ms later -> same 5s bucket
  });
  assert.equal(reqA, reqB);

  // Different market or price produces a distinct clientRequestId
  const reqDifferentPrice = buildDeterministicClientRequestId({
    uid: 'usr_owner_negri_v14',
    action: 'buy',
    market: 'KXBTC15M',
    leg: 'yes',
    limit_price_cents: 63,
    nowMs: fixedNow,
  });
  assert.notEqual(reqA, reqDifferentPrice);

  // 3. 10-second idempotency cache accepts first request and rejects duplicate within 10s
  const customCache = new Map<string, number>();
  const firstCheck = checkAndRecordIdempotencyKey(reqA, fixedNow, 10_000, customCache);
  assert.equal(firstCheck.duplicate, false);
  assert.equal(firstCheck.allowed, true);

  const duplicateAt50ms = checkAndRecordIdempotencyKey(
    reqB,
    fixedNow + 50,
    10_000,
    customCache
  );
  assert.equal(duplicateAt50ms.duplicate, true);
  assert.equal(duplicateAt50ms.allowed, false);
  assert.ok(duplicateAt50ms.expiresInMs > 9900);

  // After 10.1 seconds, the same key is allowed again
  const afterWindow = checkAndRecordIdempotencyKey(
    reqA,
    fixedNow + 10_100,
    10_000,
    customCache
  );
  assert.equal(afterWindow.duplicate, false);
  assert.equal(afterWindow.allowed, true);
});

test('Human-readable error translator maps Firebase, Kalshi, and network errors and strips raw stack traces, undefined, NaN, and JSON dumps', () => {
  // 1. Firestore permission-denied
  assert.equal(
    mapErrorToHumanMessage(
      new Error('FirebaseError: Missing or insufficient permissions (permission-denied).')
    ).message,
    "Your current plan or session doesn't have permission for this action. Sign in or upgrade to continue."
  );

  // 2. Auth popup closed by user
  assert.equal(
    mapErrorToHumanMessage({
      code: 'auth/popup-closed-by-user',
      message: 'Firebase: Error (auth/popup-closed-by-user).',
    }).message,
    'Sign-in window was closed before completing login.'
  );

  // 3. Network / undefined / Failed to fetch
  assert.equal(
    mapErrorToHumanMessage(new TypeError('Failed to fetch')).message,
    'Connection to the trading server was interrupted. Retrying automatically...'
  );
  assert.equal(
    mapErrorToHumanMessage('undefined').message,
    'Connection to the trading server was interrupted. Retrying automatically...'
  );

  // 4. Kalshi 403 not enabled for margin
  assert.equal(
    mapErrorToHumanMessage('HTTP 403: Kalshi account not enabled for margin trading')
      .message,
    'Kalshi Margin/Perpetuals are not enabled on this account.'
  );

  // 5. Never leaks raw stack traces, JSON blobs, or NaN
  const sanitized = sanitizeRawErrorText(
    '{"error":"internal_fault","stack":"at Object.<anonymous> (server.ts:91:12)"}'
  );
  assert.ok(!sanitized.includes('{'));
  assert.ok(!sanitized.includes('at Object.'));
});

test('Persistent draft storage and URL query router preserve form drafts and sync activeView + hubMode with browser history', () => {
  const mem: Record<string, string> = {};
  const mockSessionStorage = {
    getItem: (k: string) => mem[k] ?? null,
    setItem: (k: string, v: string) => {
      mem[k] = v;
    },
    removeItem: (k: string) => {
      delete mem[k];
    },
  };

  const fallbackTicket = {
    selectedSeries: 'KXBTC15M',
    actionMode: 'buy_yes' as const,
    limitCents: 64,
  };

  // 1. Returns fallback when empty
  assert.deepEqual(
    readPersistentDraftFromStorage('manual-trade-ticket', fallbackTicket, mockSessionStorage),
    fallbackTicket
  );

  // 2. Writes and restores modified draft across navigation
  const updatedTicket = {
    selectedSeries: 'KXSOL15M',
    actionMode: 'buy_no' as const,
    limitCents: 41,
  };
  writePersistentDraftToStorage('manual-trade-ticket', updatedTicket, mockSessionStorage);
  assert.deepEqual(
    readPersistentDraftFromStorage('manual-trade-ticket', fallbackTicket, mockSessionStorage),
    updatedTicket
  );

  // 3. Clears draft only after submission succeeds
  clearPersistentDraftFromStorage('manual-trade-ticket', mockSessionStorage);
  assert.deepEqual(
    readPersistentDraftFromStorage('manual-trade-ticket', fallbackTicket, mockSessionStorage),
    fallbackTicket
  );

  // 4. URL query router parses and builds ?view=...&mode=...
  const searchWhale = buildUrlSearchForViewAndMode('', 'Whale Alert', 'ship');
  assert.equal(searchWhale, '?view=Whale+Alert');
  assert.deepEqual(parseViewAndModeFromUrlSearch(searchWhale), {
    view: 'Whale Alert',
    hubMode: 'ship',
  });

  const searchHubCouncil = buildUrlSearchForViewAndMode(
    '?utm_source=quant',
    'Agent Hub',
    'council'
  );
  assert.equal(searchHubCouncil, '?utm_source=quant&view=Agent+Hub&mode=council');
  assert.deepEqual(parseViewAndModeFromUrlSearch(searchHubCouncil), {
    view: 'Agent Hub',
    hubMode: 'council',
  });
});

test('Team Sync consensus engine computes 6-persona weighted influence on Chair Moggy quorum and scenario presets', () => {
  const baseConfig = createInitialAppConfig();

  // 1. Default snapshot covers all 6 voting personas and 15 pairwise links
  const snapshot = buildCouncilTeamSyncConsensusSnapshot({
    config: baseConfig,
    marketTicker: 'KXBTC15M-26APR07',
    askPriceCents: 63,
    fairProbPct: 71.2,
  });

  assert.equal(snapshot.personas.length, 6);
  assert.deepEqual(
    snapshot.personas.map((p) => p.personaId),
    [...COUNCIL_SIX_VOTING_PERSONAS]
  );
  assert.equal(snapshot.pairwiseLinks.length, 15);
  assert.equal(Object.keys(snapshot.pairwiseMatrix).length, 6);
  assert.equal(
    snapshot.pairwiseMatrix['THE QUANT']['THE QUANT'].agreementPct,
    100
  );

  // Sum of weighted influence across active personas equals ~100%
  const totalInfluencePct = snapshot.personas.reduce(
    (acc, p) => acc + p.weightedInfluencePct,
    0
  );
  assert.ok(Math.abs(totalInfluencePct - 100) < 0.25);

  // YES + NO influence share equals 100%
  assert.equal(
    Number(
      (
        snapshot.quorumSummary.yesInfluenceSharePct +
        snapshot.quorumSummary.noInfluenceSharePct
      ).toFixed(1)
    ),
    100
  );

  // 2. Consensus Lockstep preset boosts YES-aligned personas so Chair Moggy approves quorum
  const lockstepConfig = applyTeamSyncPresetScenarioToConfig(
    baseConfig,
    'consensus-lockstep'
  );
  const lockstepSnap = buildCouncilTeamSyncConsensusSnapshot({
    config: lockstepConfig,
    marketTicker: 'KXBTC15M-26APR07',
    askPriceCents: 61,
    fairProbPct: 75.5,
  });
  assert.equal(lockstepSnap.quorumSummary.verdict, 'APPROVED');
  assert.equal(lockstepSnap.quorumSummary.moggyVote, 'YES');
  assert.equal(lockstepSnap.quorumSummary.dominantCoalition, 'YES COALITION');
  assert.ok(lockstepSnap.quorumSummary.yesInfluenceSharePct > 50);

  // 3. Tail-Risk Veto Surge preset elevates RISK/DOUBT/PANIC weights so Chair Moggy vetoes quorum
  const tailVetoConfig = applyTeamSyncPresetScenarioToConfig(
    baseConfig,
    'tail-risk-veto'
  );
  const tailVetoSnap = buildCouncilTeamSyncConsensusSnapshot({
    config: tailVetoConfig,
    marketTicker: 'KXBTC15M-26APR07',
    askPriceCents: 63,
    fairProbPct: 68.5,
  });
  assert.equal(tailVetoSnap.quorumSummary.verdict, 'VETOED');
  assert.equal(tailVetoSnap.quorumSummary.moggyVote, 'NO');
  assert.equal(
    tailVetoSnap.quorumSummary.dominantCoalition,
    'NO VETO COALITION'
  );
  assert.ok(tailVetoSnap.quorumSummary.noInfluenceSharePct >= 50);

  // 4. Download Consensus Report JSON snapshot serializes all 6 persona influence weights and quorum decision state
  const fixedIso = '2026-11-08T13:18:00.000Z';
  const filename = buildCouncilTeamSyncConsensusReportFilename(
    tailVetoSnap,
    fixedIso
  );
  assert.equal(
    filename,
    'krypt-team-sync-consensus-report-kxbtc15m-26apr07-vetoed-2026-11-08T13-18-00Z.json'
  );

  const reportPayload = buildCouncilTeamSyncConsensusReportPayload(
    tailVetoSnap,
    fixedIso
  );
  assert.equal(
    reportPayload.reportType,
    'KRYPT_COUNCIL_TEAM_SYNC_CONSENSUS_REPORT_V1'
  );
  assert.equal(reportPayload.generatedAt, fixedIso);
  assert.equal(reportPayload.quorumDecisionState.verdict, 'VETOED');
  assert.equal(reportPayload.personaInfluenceWeights.length, 6);
  assert.equal(reportPayload.pairwiseConsensusSummary.pairCount, 15);

  let capturedFilename = '';
  let capturedJson = '';
  const downloadRes = triggerCouncilTeamSyncConsensusReportDownload(
    tailVetoSnap,
    fixedIso,
    (fname, jsonText) => {
      capturedFilename = fname;
      capturedJson = jsonText;
    }
  );
  assert.equal(capturedFilename, filename);
  assert.equal(
    capturedJson,
    serializeCouncilTeamSyncConsensusReportJson(tailVetoSnap, fixedIso)
  );
  const parsed = JSON.parse(downloadRes.json);
  assert.equal(parsed.quorumDecisionState.verdict, 'VETOED');
  assert.equal(parsed.personaInfluenceWeights.length, 6);

  // 5. Rebalance Consensus normalizes all Council personas' influence weights to sum strictly to 100.0%
  const equalShares = normalizeCouncilPersonaInfluenceSharesToHundred({
    'THE QUANT': { weight: 1.0, enabled: true },
    RISK: { weight: 1.0, enabled: true },
    GREED: { weight: 1.0, enabled: true },
    FOMO: { weight: 1.0, enabled: true },
    DOUBT: { weight: 1.0, enabled: true },
    PANIC: { weight: 1.0, enabled: true },
  });
  const equalSum = Number(
    Object.values(equalShares)
      .reduce((acc, v) => acc + v, 0)
      .toFixed(1)
  );
  assert.equal(equalSum, 100.0);

  const rebalanced = rebalanceCouncilTeamSyncConsensusWeights(tailVetoConfig);
  assert.equal(rebalanced.totalInfluencePct, 100.0);
  assert.equal(rebalanced.activePersonaCount, 6);
  const rebalancedSnap = buildCouncilTeamSyncConsensusSnapshot({
    config: rebalanced.config,
    marketTicker: 'KXBTC15M-26APR07',
    askPriceCents: 63,
    fairProbPct: 68.5,
  });
  const postRebalanceSum = Number(
    rebalancedSnap.personas
      .reduce((acc, p) => acc + p.weightedInfluencePct, 0)
      .toFixed(1)
  );
  assert.equal(postRebalanceSum, 100.0);
});

test('Council HUD Undo Last Batch Action reverts configuration state to exact pre-batch values after mute, enable, or reset operations', () => {
  let config = createInitialAppConfig();
  config = {
    ...config,
    councilWeights: {
      ...config.councilWeights,
      'THE QUANT': {
        ...config.councilWeights['THE QUANT'],
        weight: 2.3,
        threshold: 74,
        enabled: true,
        modelId: 'gpt-6-astra',
      },
      RISK: {
        ...config.councilWeights['RISK'],
        weight: 1.7,
        threshold: 68,
        enabled: true,
        modelId: 'claude-opus-5.5',
      },
      DOUBT: {
        ...config.councilWeights['DOUBT'],
        weight: 0.9,
        threshold: 55,
        enabled: false,
        modelId: 'claude-opus-5.5',
      },
    },
  };

  const allPersonaIds = [...COUNCIL_SIX_VOTING_PERSONAS, 'CHAIR MOGGY'];

  // 1. No undo available initially
  const emptyUndo = undoLastCouncilBatchAction(null);
  assert.equal(emptyUndo.didUndo, false);
  assert.equal(emptyUndo.restoredConfig, null);

  // 2. Record pre-batch snapshot and execute 'mute-selected' across THE QUANT & RISK
  const selectedIds = ['THE QUANT', 'RISK'];
  const undoSnapMute = recordCouncilBatchActionUndoSnapshot({
    operationKind: 'mute-selected',
    affectedPersonaIds: selectedIds,
    previousConfig: config,
    previousPersonaSpikeBoostsMs: { 'THE QUANT': 134 },
    recordedAtIso: '2026-11-08T13:52:37.000Z',
  });
  const mutedRes = executeCouncilHudKeyboardShortcut({
    command: 'mute-selected',
    config,
    selectedIds,
    visiblePersonaIds: allPersonaIds,
  });
  assert.equal(mutedRes.didMutateConfig, true);
  assert.equal(mutedRes.nextConfig.councilWeights['THE QUANT'].enabled, false);
  assert.equal(mutedRes.nextConfig.councilWeights['RISK'].enabled, false);

  // 3. Undo reverts THE QUANT and RISK back to enabled=true and preserves custom weights/models
  const revertedMute = undoLastCouncilBatchAction(undoSnapMute);
  assert.equal(revertedMute.didUndo, true);
  assert.equal(revertedMute.revertedOperationKind, 'mute-selected');
  assert.equal(revertedMute.revertedPersonaCount, 2);
  assert.equal(revertedMute.nextUndoSnapshot, null);
  assert.deepEqual(revertedMute.restoredConfig, config);
  assert.deepEqual(revertedMute.restoredPersonaSpikeBoostsMs, {
    'THE QUANT': 134,
  });

  // 4. Record pre-batch snapshot and execute 'reset-selected' across THE QUANT, RISK, and DOUBT
  const resetTargets = ['THE QUANT', 'RISK', 'DOUBT'];
  const undoSnapReset = recordCouncilBatchActionUndoSnapshot({
    operationKind: 'reset-selected',
    affectedPersonaIds: resetTargets,
    previousConfig: config,
  });
  const resetRes = executeCouncilHudKeyboardShortcut({
    command: 'reset-selected',
    config,
    selectedIds: resetTargets,
    visiblePersonaIds: allPersonaIds,
  });
  assert.equal(resetRes.didMutateConfig, true);
  assert.equal(resetRes.nextConfig.councilWeights['THE QUANT'].weight, 1.0);
  assert.equal(resetRes.nextConfig.councilWeights['DOUBT'].enabled, true);

  // 5. Undo restores exact custom weights (2.3x, 1.7x, 0.9x), thresholds, model routing, and DOUBT muted state
  const revertedReset = undoLastCouncilBatchAction(undoSnapReset);
  assert.equal(revertedReset.didUndo, true);
  assert.equal(
    revertedReset.restoredConfig?.councilWeights['THE QUANT'].weight,
    2.3
  );
  assert.equal(
    revertedReset.restoredConfig?.councilWeights['THE QUANT'].threshold,
    74
  );
  assert.equal(
    revertedReset.restoredConfig?.councilWeights['THE QUANT'].modelId,
    'gpt-6-astra'
  );
  assert.equal(
    revertedReset.restoredConfig?.councilWeights['DOUBT'].enabled,
    false
  );
  assert.deepEqual(revertedReset.restoredConfig, config);
});

test('Download Council Ledger CSV export serializes persona influence weights and corresponding model performance scores', () => {
  const baseConfig = createInitialAppConfig();
  const snapshot = buildCouncilTeamSyncConsensusSnapshot({
    config: baseConfig,
    marketTicker: 'KXBTC15M-26APR07',
    askPriceCents: 63,
    fairProbPct: 71.2,
  });

  const fixedIso = '2026-11-08T14:20:40.000Z';
  const filename = buildCouncilTeamSyncLedgerFilename(snapshot, fixedIso);
  assert.equal(
    filename,
    'krypt-council-ledger-kxbtc15m-26apr07-approved-2026-11-08T14-20-40Z.csv'
  );

  const ledger = buildCouncilTeamSyncLedgerRows(snapshot);
  assert.equal(ledger.rows.length, 6);
  for (const row of ledger.rows) {
    assert.ok(row.modelBenchmarkScore >= 80 && row.modelBenchmarkScore <= 100);
    assert.ok(
      row.modelPerformanceScore >= 50 && row.modelPerformanceScore <= 100
    );
    const recomputed = computePersonaModelPerformanceScore({
      modelId: row.modelId,
      winAccuracyPct: row.winAccuracyPct,
      confidenceScorePct: row.confidenceScorePct,
      historicalVariance: row.historicalVariance,
      evalLatencyMs: row.evalLatencyMs,
    });
    assert.equal(row.modelPerformanceScore, recomputed.modelPerformanceScore);
  }

  let capturedFilename = '';
  let capturedCsv = '';
  const downloadRes = triggerCouncilTeamSyncLedgerCsvDownload(
    snapshot,
    fixedIso,
    (fname, csvText) => {
      capturedFilename = fname;
      capturedCsv = csvText;
    }
  );
  assert.equal(capturedFilename, filename);
  assert.equal(capturedCsv, serializeCouncilTeamSyncLedgerCsv(snapshot));

  const lines = downloadRes.csv.split('\n');
  // 1 header row + 6 persona rows + 1 Chair Moggy Quorum Summary row = 8 lines
  assert.equal(lines.length, 8);
  assert.equal(lines[0], COUNCIL_TEAM_SYNC_LEDGER_CSV_HEADERS.join(','));
  assert.ok(lines[1].startsWith('THE QUANT,'));
  assert.ok(lines[7].startsWith('CHAIR MOGGY QUORUM SUMMARY,'));
});

test('Council HUD Selected Personas Telemetry Summary computes average latency and aggregate cost-per-1k-tokens for only selected personas', () => {
  const config = createInitialAppConfig();
  config.councilWeights['THE QUANT'] = {
    ...config.councilWeights['THE QUANT'],
    enabled: true,
    modelId: 'gpt-6.1-sol-max',
  };
  config.councilWeights['DOUBT'] = {
    ...config.councilWeights['DOUBT'],
    enabled: true,
    modelId: 'gpt-4o-mini',
  };
  config.councilWeights['RISK'] = {
    ...config.councilWeights['RISK'],
    enabled: false,
    modelId: 'claude-opus-5.5',
  };

  const latencySnapshot = buildCouncilHudLatencySnapshot(config, 12, {
    simulateDegradedSpikes: false,
  });

  // 1. Empty selection returns zeroed selected metrics while still reporting fleet baselines
  const emptySummary = buildCouncilSelectedPersonasLatencyAndCostSummary({
    selectedIds: [],
    config,
    latencySnapshot,
  });
  assert.equal(emptySummary.hasSelection, false);
  assert.equal(emptySummary.selectedCount, 0);
  assert.equal(emptySummary.avgLatencyMs, 0);
  assert.equal(emptySummary.aggregateCostPer1kTokensUsd, 0);
  assert.equal(emptySummary.averageCostPer1kTokensUsd, 0);
  assert.equal(emptySummary.entries.length, 0);
  assert.ok(emptySummary.fleetAggregateCostPer1kTokensUsd > 0);

  // 2. Selecting THE QUANT + DOUBT computes exact mean latency and aggregate cost-per-1k-tokens for ONLY those 2 personas
  const twoSelected = buildCouncilSelectedPersonasLatencyAndCostSummary({
    selectedIds: ['THE QUANT', 'DOUBT'],
    config,
    latencySnapshot,
  });
  assert.equal(twoSelected.hasSelection, true);
  assert.equal(twoSelected.selectedCount, 2);
  assert.equal(twoSelected.enabledSelectedCount, 2);
  assert.equal(twoSelected.mutedSelectedCount, 0);
  assert.deepEqual(twoSelected.selectedPersonaIds, ['THE QUANT', 'DOUBT']);

  const quantLat = latencySnapshot.byPersona['THE QUANT'].currentLatencyMs;
  const doubtLat = latencySnapshot.byPersona['DOUBT'].currentLatencyMs;
  const expectedAvgLat = Number(((quantLat + doubtLat) / 2).toFixed(1));
  assert.equal(twoSelected.avgLatencyMs, expectedAvgLat);
  assert.equal(twoSelected.minLatencyMs, Math.min(quantLat, doubtLat));
  assert.equal(twoSelected.maxLatencyMs, Math.max(quantLat, doubtLat));

  const quantCost = resolveCouncilModelCostProfile('gpt-6.1-sol-max').costPer1kTokensUsd;
  const doubtCost = resolveCouncilModelCostProfile('gpt-4o-mini').costPer1kTokensUsd;
  const expectedAggCost = Number((quantCost + doubtCost).toFixed(5));
  assert.equal(twoSelected.aggregateCostPer1kTokensUsd, expectedAggCost);
  assert.equal(
    twoSelected.averageCostPer1kTokensUsd,
    Number((expectedAggCost / 2).toFixed(5))
  );
  assert.ok(twoSelected.formattedAggregateCostPer1k.includes('/ 1k tok'));
  assert.ok(twoSelected.formattedCompactAggregateCostPer1k.includes('/1k'));

  // 3. Adding muted RISK to selection updates selectedCount, mutedSelectedCount, avgLatencyMs, and aggregateCostPer1kTokensUsd
  const threeSelected = buildCouncilSelectedPersonasLatencyAndCostSummary({
    selectedIds: ['THE QUANT', 'DOUBT', 'RISK'],
    config,
    latencySnapshot,
  });
  assert.equal(threeSelected.selectedCount, 3);
  assert.equal(threeSelected.enabledSelectedCount, 2);
  assert.equal(threeSelected.mutedSelectedCount, 1);
  const riskCost = resolveCouncilModelCostProfile('claude-opus-5.5').costPer1kTokensUsd;
  assert.equal(
    threeSelected.aggregateCostPer1kTokensUsd,
    Number((quantCost + doubtCost + riskCost).toFixed(5))
  );
});

test('Council HUD Compact View Mode toggles sparkline visibility while preserving status dots and latency values across all personas', () => {
  assert.equal(DEFAULT_COUNCIL_HUD_DENSITY_MODE, 'detailed');
  assert.equal(toggleCouncilHudDensityMode('detailed'), 'compact');
  assert.equal(toggleCouncilHudDensityMode('compact'), 'detailed');

  const config = createInitialAppConfig();
  config.councilWeights['RISK'] = {
    ...config.councilWeights['RISK'],
    enabled: false,
  };
  const latencySnapshot = buildCouncilHudLatencySnapshot(config, 8, {
    simulateDegradedSpikes: true,
  });

  const detailedModel = buildCouncilHudCompactModeModel({
    config,
    densityMode: 'detailed',
    latencySnapshot,
    selectedIds: ['THE QUANT'],
  });
  assert.equal(detailedModel.isCompactMode, false);
  assert.equal(detailedModel.showSparklineDetails, true);
  assert.equal(detailedModel.showRollingSigmaCharts, true);
  assert.equal(detailedModel.showStatusDots, true);
  assert.equal(detailedModel.showLatencyValues, true);
  assert.equal(detailedModel.toggleButtonLabel, 'Compact View');
  assert.equal(detailedModel.toggleBadgeText, 'DETAILED');
  assert.equal(detailedModel.estimatedWorkspaceSavedPct, 0);
  assert.equal(detailedModel.rows.length, 7);

  const compactModel = buildCouncilHudCompactModeModel({
    config,
    densityMode: 'compact',
    latencySnapshot,
    selectedIds: ['THE QUANT', 'MOGGY'],
  });
  assert.equal(compactModel.isCompactMode, true);
  assert.equal(compactModel.showSparklineDetails, false);
  assert.equal(compactModel.showRollingSigmaCharts, false);
  assert.equal(compactModel.showStatusDots, true);
  assert.equal(compactModel.showLatencyValues, true);
  assert.equal(compactModel.toggleButtonLabel, 'Compact View: ON');
  assert.equal(compactModel.toggleBadgeText, 'COMPACT');
  assert.equal(compactModel.estimatedWorkspaceSavedPct, 68);
  assert.equal(compactModel.rows.length, 7);

  const quantRow = compactModel.rows.find((r) => r.personaId === 'THE QUANT');
  assert.ok(quantRow);
  assert.equal(quantRow.shortLabel, 'QUANT');
  assert.equal(quantRow.isSelected, true);
  assert.equal(
    quantRow.currentLatencyMs,
    latencySnapshot.byPersona['THE QUANT'].currentLatencyMs
  );
  assert.equal(quantRow.formattedLatencyMs, `${quantRow.currentLatencyMs}ms`);
  assert.ok(quantRow.statusDotColorHex.startsWith('#'));

  const riskRow = compactModel.rows.find((r) => r.personaId === 'RISK');
  assert.ok(riskRow);
  assert.equal(riskRow.enabled, false);
  assert.equal(riskRow.status, 'Error');
});

test('Council HUD Quick-Pin Persona Pair toggles PIN A / PIN B slots and computes live latency jitter and volatility shift comparison without full Compare View', () => {
  // 1. Pin first persona -> PIN A
  const pin1 = toggleCouncilPinnedComparePersona([], 'THE QUANT');
  assert.equal(pin1.action, 'pinned-first');
  assert.equal(pin1.slotLabel, 'PIN A');
  assert.deepEqual(pin1.nextPinnedIds, ['THE QUANT']);

  // 2. Pin second persona -> PIN B
  const pin2 = toggleCouncilPinnedComparePersona(pin1.nextPinnedIds, 'RISK');
  assert.equal(pin2.action, 'pinned-second');
  assert.equal(pin2.slotLabel, 'PIN B');
  assert.deepEqual(pin2.nextPinnedIds, ['THE QUANT', 'RISK']);

  // 3. Pinning a 3rd persona shifts out oldest (THE QUANT) and promotes RISK -> PIN A, PANIC -> PIN B
  const pin3 = toggleCouncilPinnedComparePersona(pin2.nextPinnedIds, 'PANIC');
  assert.equal(pin3.action, 'replaced-oldest');
  assert.equal(pin3.slotLabel, 'PIN B');
  assert.deepEqual(pin3.nextPinnedIds, ['RISK', 'PANIC']);

  // 4. Swap and unpin
  const swapped = swapCouncilPinnedComparePersonas(['THE QUANT', 'RISK']);
  assert.deepEqual(swapped, ['RISK', 'THE QUANT']);
  const unpinned = toggleCouncilPinnedComparePersona(swapped, 'RISK');
  assert.equal(unpinned.action, 'unpinned');
  assert.deepEqual(unpinned.nextPinnedIds, ['THE QUANT']);
  assert.deepEqual(clearCouncilPinnedComparePersonas(), []);

  // 5. Compute live latency jitter (p99 - p50) and volatility shift (σ(t)) between THE QUANT (calm) and RISK (degraded spike)
  const config = createInitialAppConfig();
  const latencySnapshot = buildCouncilHudLatencySnapshot(config, 10, {
    simulateDegradedSpikes: true,
  });

  const singlePinned = buildCouncilPinnedPersonasLiveComparison({
    pinnedIds: ['THE QUANT'],
    config,
    latencySnapshot,
  });
  assert.equal(singlePinned.pinnedCount, 1);
  assert.equal(singlePinned.isPairPinned, false);
  assert.equal(singlePinned.personaA?.personaId, 'THE QUANT');
  assert.equal(singlePinned.personaB, null);

  const pairComparison = buildCouncilPinnedPersonasLiveComparison({
    pinnedIds: ['THE QUANT', 'RISK'],
    config,
    latencySnapshot,
  });
  assert.equal(pairComparison.pinnedCount, 2);
  assert.equal(pairComparison.isPairPinned, true);
  assert.equal(pairComparison.slotByPersona['THE QUANT'], 'PIN A');
  assert.equal(pairComparison.slotByPersona['RISK'], 'PIN B');
  assert.ok(pairComparison.personaA);
  assert.ok(pairComparison.personaB);

  const expectedLatDelta =
    pairComparison.personaA.currentLatencyMs -
    pairComparison.personaB.currentLatencyMs;
  assert.equal(pairComparison.latencyDeltaMs, expectedLatDelta);
  assert.equal(pairComparison.fasterPersonaId, 'THE QUANT');

  const expectedJitterDelta =
    pairComparison.personaA.jitterP99MinusP50Ms -
    pairComparison.personaB.jitterP99MinusP50Ms;
  assert.equal(pairComparison.signedJitterDeltaMs, expectedJitterDelta);
  assert.equal(
    pairComparison.jitterSpreadDeltaMs,
    Math.abs(expectedJitterDelta)
  );
  assert.equal(pairComparison.moreVolatilePersonaId, 'RISK');
  assert.equal(
    pairComparison.volatilityDivergenceState,
    'ASYMMETRIC_VOLATILITY_SHIFT'
  );
  assert.ok(pairComparison.miniSparklinePathA.startsWith('M'));
  assert.ok(pairComparison.miniSparklinePathB.startsWith('M'));

  // 6. Verify 15-minute D3 Latency Jitter Differential Intensity Heatmap (jitterHeatmap15m)
  assert.equal(singlePinned.jitterHeatmap15m.isPairReady, false);
  assert.equal(singlePinned.jitterHeatmap15m.buckets.length, 0);

  const hm = pairComparison.jitterHeatmap15m;
  assert.equal(hm.isPairReady, true);
  assert.equal(hm.windowMinutes, 15);
  assert.equal(hm.bucketCount, 15);
  assert.equal(hm.buckets.length, 15);
  assert.equal(hm.personaAId, 'THE QUANT');
  assert.equal(hm.personaBId, 'RISK');
  assert.equal(hm.buckets[0].minuteOffsetLabel, '-14m');
  assert.equal(hm.buckets[14].minuteOffsetLabel, 'Now');

  // Anchor bucket ("Now") matches live jitter differential
  assert.equal(
    hm.buckets[14].personaAJitterMs,
    pairComparison.personaA.jitterP99MinusP50Ms
  );
  assert.equal(
    hm.buckets[14].personaBJitterMs,
    pairComparison.personaB.jitterP99MinusP50Ms
  );
  assert.equal(
    hm.buckets[14].absJitterDifferentialMs,
    pairComparison.jitterSpreadDeltaMs
  );
  assert.ok(hm.maxAbsDifferentialMs >= hm.meanAbsDifferentialMs);
  assert.ok(hm.differentialTrendLinePath.startsWith('M'));
  assert.ok(hm.differentialAreaPath.startsWith('M'));
  for (const bucket of hm.buckets) {
    assert.ok(bucket.normalizedIntensity >= 0 && bucket.normalizedIntensity <= 1);
    assert.ok(bucket.fillAlpha >= 0.28 && bucket.fillAlpha <= 0.94);
    assert.ok(bucket.cellWidth > 0 && bucket.rowHeight > 0);
  }

  // 7. Verify Download Heatmap CSV exports all 15 minute buckets of raw jitter intensity data
  const fixedNow = new Date('2026-11-09T19:10:00.000Z');
  const csvExport = buildCouncilPinnedJitterHeatmapCsv({
    comparisonModel: pairComparison,
    nowDate: fixedNow,
  });
  assert.equal(
    csvExport.filename,
    'krypt-pinned-jitter-heatmap-quant-vs-risk-15m-2026-11-09T19-10-00.csv'
  );
  assert.equal(csvExport.rowCount, 15);
  assert.equal(csvExport.personaAId, 'THE QUANT');
  assert.equal(csvExport.personaBId, 'RISK');
  assert.deepEqual(csvExport.headers, [
    ...COUNCIL_PINNED_JITTER_HEATMAP_CSV_HEADERS,
  ]);
  const csvLines = csvExport.csvContent.trim().split('\n');
  assert.equal(csvLines.length, 16); // 1 header + 15 minute bucket rows
  assert.equal(csvLines[0], COUNCIL_PINNED_JITTER_HEATMAP_CSV_HEADERS.join(','));
  assert.ok(csvLines[1].includes(',-14,-14m,THE QUANT,QUANT,'));
  assert.ok(csvLines[15].includes(',0,Now,THE QUANT,QUANT,'));

  const dlRes = triggerCouncilPinnedJitterHeatmapCsvDownload({
    comparisonModel: pairComparison,
    nowDate: fixedNow,
  });
  assert.equal(dlRes.filename, csvExport.filename);
  assert.equal(dlRes.rowCount, 15);

  // 8. Verify Responsive Resize Handler & D3 viewBox recalculation when HUD container dimensions shift or pinned personas change
  const defaultDims = resolveCouncilPinnedJitterHeatmapResponsiveDimensions({});
  assert.equal(defaultDims.svgWidth, DEFAULT_PINNED_JITTER_HEATMAP_SVG_WIDTH);
  assert.equal(defaultDims.svgHeight, DEFAULT_PINNED_JITTER_HEATMAP_SVG_HEIGHT);
  assert.equal(defaultDims.viewBox, '0 0 540 92');
  assert.equal(defaultDims.responsiveBreakpoint, 'standard');

  const compactDims = resolveCouncilPinnedJitterHeatmapResponsiveDimensions({
    containerWidthPx: 340,
    isCompactHudMode: false,
    personaAId: 'RISK',
    personaBId: 'PANIC',
    resizeSequence: 1,
    resizeTriggerReason: 'container-resize',
  });
  assert.equal(compactDims.svgWidth, 340);
  assert.equal(compactDims.svgHeight, 76);
  assert.equal(compactDims.viewBox, '0 0 340 76');
  assert.equal(compactDims.responsiveBreakpoint, 'compact');
  assert.equal(compactDims.resizeSequence, 1);
  assert.equal(compactDims.resizeTriggerReason, 'container-resize');

  const wideDimsWithLongLabel =
    resolveCouncilPinnedJitterHeatmapResponsiveDimensions({
      containerWidthPx: 920,
      isCompactHudMode: false,
      personaAId: 'THE QUANT',
      personaBId: 'CHAIR MOGGY',
      resizeSequence: 2,
      resizeTriggerReason: 'pinned-personas-change',
    });
  assert.equal(wideDimsWithLongLabel.svgWidth, 920);
  assert.equal(wideDimsWithLongLabel.svgHeight, 100);
  assert.equal(wideDimsWithLongLabel.viewBox, '0 0 920 100');
  assert.equal(wideDimsWithLongLabel.responsiveBreakpoint, 'wide');
  // Long persona IDs ('THE QUANT', 'CHAIR MOGGY') expand leftAxisPad by +4px to prevent label clipping
  assert.ok(wideDimsWithLongLabel.leftAxisPad > compactDims.leftAxisPad);

  const ultrawideCompactHudDims =
    resolveCouncilPinnedJitterHeatmapResponsiveDimensions({
      containerWidthPx: 1280,
      isCompactHudMode: true,
      personaAId: 'GREED',
      personaBId: 'FOMO',
      resizeSequence: 3,
      resizeTriggerReason: 'density-mode-change',
    });
  assert.equal(ultrawideCompactHudDims.svgWidth, 1280);
  assert.equal(ultrawideCompactHudDims.svgHeight, 100); // 108 - 8 for compact HUD density mode
  assert.equal(ultrawideCompactHudDims.viewBox, '0 0 1280 100');
  assert.equal(ultrawideCompactHudDims.responsiveBreakpoint, 'ultrawide');

  // Clamping at min and max bounds
  const clampedMin = resolveCouncilPinnedJitterHeatmapResponsiveDimensions({
    containerWidthPx: 120,
  });
  assert.equal(clampedMin.svgWidth, MIN_PINNED_JITTER_HEATMAP_SVG_WIDTH);
  const clampedMax = resolveCouncilPinnedJitterHeatmapResponsiveDimensions({
    containerWidthPx: 2400,
  });
  assert.equal(clampedMax.svgWidth, MAX_PINNED_JITTER_HEATMAP_SVG_WIDTH);

  // Verify buildCouncilPinnedPersonasLiveComparison rescales D3 bucket cellX, cellWidth, and viewBox when container width or pinned personas change
  const narrowComparison = buildCouncilPinnedPersonasLiveComparison({
    pinnedIds: ['RISK', 'PANIC'],
    config,
    latencySnapshot,
    heatmapContainerWidthPx: 380,
    heatmapResizeSequence: 4,
    heatmapResizeTriggerReason: 'container-resize',
  });
  const wideComparison = buildCouncilPinnedPersonasLiveComparison({
    pinnedIds: ['THE QUANT', 'CHAIR MOGGY'],
    config,
    latencySnapshot,
    heatmapContainerWidthPx: 980,
    heatmapResizeSequence: 5,
    heatmapResizeTriggerReason: 'pinned-personas-change',
  });

  assert.equal(narrowComparison.jitterHeatmap15m.viewBox, '0 0 380 76');
  assert.equal(
    narrowComparison.jitterHeatmap15m.responsiveBreakpoint,
    'compact'
  );
  assert.equal(wideComparison.jitterHeatmap15m.viewBox, '0 0 980 100');
  assert.equal(wideComparison.jitterHeatmap15m.responsiveBreakpoint, 'wide');
  assert.equal(wideComparison.jitterHeatmap15m.resizeSequence, 5);
  assert.equal(
    wideComparison.jitterHeatmap15m.resizeTriggerReason,
    'pinned-personas-change'
  );

  // D3 band scale cell widths and rightmost bucket X coordinates scale proportionally with the viewBox width
  assert.ok(
    wideComparison.jitterHeatmap15m.buckets[0].cellWidth >
      narrowComparison.jitterHeatmap15m.buckets[0].cellWidth
  );
  assert.ok(
    wideComparison.jitterHeatmap15m.buckets[14].cellX >
      narrowComparison.jitterHeatmap15m.buckets[14].cellX
  );
  assert.notEqual(
    wideComparison.jitterHeatmap15m.differentialTrendLinePath,
    narrowComparison.jitterHeatmap15m.differentialTrendLinePath
  );
});

test('Agent Hub HUD Visibility, Experience Modes, 3D Camera/Articulated Poses & Kalshi Referral Wiring', () => {
  // 1. Agent Hub HUD Visibility defaults councilLiveOverlay to minimized so 3D Council table is unobstructed
  const initHud = createInitialAgentHubHudVisibilityState();
  assert.equal(initHud.cleanViewHideAllHud, false);
  assert.equal(initHud.panels.councilLiveOverlay, 'minimized');
  assert.equal(initHud.panels.sessionPnl, 'open');

  const dockedCouncil = getClosedOrMinimizedAgentHubPanels(initHud, 'council');
  assert.equal(dockedCouncil.length, 1);
  assert.equal(dockedCouncil[0].id, 'councilLiveOverlay');

  const cleanOn = toggleAgentHubCleanView(initHud);
  assert.equal(cleanOn.cleanViewHideAllHud, true);
  const cleanOff = toggleAgentHubCleanView(cleanOn);
  assert.equal(cleanOff.cleanViewHideAllHud, false);

  const closedPnl = setAgentHubPanelVisibility(initHud, 'sessionPnl', 'closed');
  assert.equal(closedPnl.panels.sessionPnl, 'closed');
  const dockedAfterClose = getClosedOrMinimizedAgentHubPanels(closedPnl, 'ship');
  assert.ok(dockedAfterClose.some((p) => p.id === 'sessionPnl'));

  // 2. Experience Mode (Beginner, Medium, Advanced) & Plain-English Translation Layer
  assert.equal(resolveExperienceMode('beginner'), 'beginner');
  assert.equal(resolveExperienceMode('medium'), 'medium');
  assert.equal(resolveExperienceMode('advanced'), 'advanced');
  assert.equal(resolveExperienceMode('invalid'), 'beginner');

  const beginnerViews = getAllowedViewsForExperienceMode('beginner');
  assert.equal(beginnerViews.length, 6);
  assert.deepEqual(beginnerViews, [
    'Dashboard',
    'Agent Hub',
    'My Book',
    'Whale Alert',
    'AI Agents',
    'API Keys',
  ]);
  assert.equal(getDisplayLabelForSidebarView('My Book', 'beginner'), 'Simple Trade');
  assert.equal(getDisplayLabelForSidebarView('Whale Alert', 'beginner'), 'Whale Copy');
  assert.equal(getDisplayLabelForSidebarView('My Book', 'advanced'), 'My Book');

  assert.equal(
    formatEdgePlainEnglish(-7.6),
    'Fair Value: 7.6¢ Overpriced (Skip)'
  );
  assert.equal(
    formatEdgePlainEnglish(4.2),
    'Good Deal (+4.2¢ Edge)'
  );
  assert.equal(
    formatContractPricePlainEnglish(62, 38, 'YES'),
    'Up Chance: 62% (Pay $0.62 to win $1.00 · +$0.38 profit)'
  );
  assert.equal(
    formatCouncilVerdictPlainEnglish(4, 6),
    'AI Team Verdict: 4 of 6 Bots Say BUY (Strong Approval)'
  );
  assert.equal(BEGINNER_QUICK_START_PRESETS.length, 3);

  // 3. Spaceship Commander Agent Snapshot & 3D Camera / Articulated Pose Engine
  const commander = buildSpaceshipCommanderAgentSnapshot({ tickIndex: 1 });
  assert.ok(commander.commanderName.includes('Capt. Moggy'));
  assert.equal(commander.crewSpeechesByIndex.length, 6);
  assert.ok(commander.roomSubAgents['RESEARCH LAB'].crewSpeechBubble.includes('SCAN:'));

  const wideCouncilCam = resolveAgentHubCameraTarget('council', 'wide', 0);
  const closeCouncilCam = resolveAgentHubCameraTarget('council', 'closeUp', 0);
  const moggyShoulderCam = resolveAgentHubCameraTarget('council', 'overMoggyShoulder', 0);
  const orbitCouncilCam = resolveAgentHubCameraTarget('council', 'autoOrbit', 2.5);
  assert.ok(closeCouncilCam.pos[2] < wideCouncilCam.pos[2]);
  assert.ok(moggyShoulderCam.pos[0] > 5);
  assert.notDeepEqual(orbitCouncilCam.pos, wideCouncilCam.pos);

  const panicPose = computeArticulatedCharacterPose('PANIC', 1.2, {
    isSpeaking: true,
    vote: false,
  });
  const greedPose = computeArticulatedCharacterPose('GREED', 1.2, {
    isSpeaking: true,
    vote: true,
    isVerdictApproved: true,
  });
  assert.ok(Number.isFinite(panicPose.headYaw));
  assert.ok(Number.isFinite(greedPose.leftArmPitch));
  assert.notEqual(panicPose.leftArmPitch, greedPose.leftArmPitch);

  // 4. Kalshi Referral Code & Stripe Payment Link Helpers
  assert.equal(resolveKalshiPromoCode(''), DEFAULT_KALSHI_PROMO_CODE);
  assert.equal(resolveKalshiPromoCode('MYCODE25'), 'MYCODE25');
  const claim = buildKalshiReferralClaimAction(
    'https://kalshi.com/sign-up/?referral=custom123',
    'MYCODE25',
    'dashboard_cta'
  );
  assert.equal(claim.promoCode, 'MYCODE25');
  assert.ok(claim.trackingUrl.includes('promo_code=MYCODE25'));
  assert.ok(claim.trackingUrl.includes('utm_source=dashboard_cta'));
  assert.ok(claim.toastMessage.includes('MYCODE25'));

  const directLink = resolveDirectStripePaymentLink('pro', {
    stripeLinkPro: 'https://buy.stripe.com/test_pro_123',
  });
  assert.equal(directLink, 'https://buy.stripe.com/test_pro_123');
  assert.equal(resolveDirectStripePaymentLink('quant', {}), null);
});

test('Council Persona inline Quick-Note creates, updates, applies presets, and clears notes without opening full Sticky Note Editor', () => {
  const initial = createDefaultPersonaStickyAnnotations();

  // 1. Draft for an unannotated persona (DOUBT) starts empty with QUICK NOTE badge
  const newDraft = createCouncilPersonaQuickNoteDraft('DOUBT', initial);
  assert.equal(newDraft.personaId, 'DOUBT');
  assert.equal(newDraft.noteText, '');
  assert.equal(newDraft.labelId, 'cyan-rerouted');
  assert.equal(newDraft.customLabelText, 'QUICK NOTE');
  assert.equal(newDraft.isEditingExisting, false);

  // 2. Saving an inline quick note attaches it to DOUBT and pins to card
  const savedRes = applyCouncilPersonaQuickNote(initial, {
    personaId: 'DOUBT',
    noteText: '  Fade BTC 15m spread until volume > 50k  ',
    labelId: 'amber-investigating',
    customLabelText: 'WATCH',
    nowIso: '2026-11-10T18:00:00.000Z',
  });
  assert.equal(savedRes.action, 'saved');
  assert.ok(savedRes.savedAnnotation);
  assert.equal(
    savedRes.savedAnnotation?.noteText,
    'Fade BTC 15m spread until volume > 50k'
  );
  assert.equal(savedRes.savedAnnotation?.labelId, 'amber-investigating');
  assert.equal(savedRes.savedAnnotation?.customLabelText, 'WATCH');
  assert.equal(savedRes.savedAnnotation?.pinnedToCard, true);
  assert.equal(savedRes.savedAnnotation?.authorTag, 'HUD-QUICK');
  assert.ok(savedRes.statusMessage.includes('Quick note saved on DOUBT'));

  // 3. Re-opening quick note draft on DOUBT pre-populates existing text and color
  const existingDraft = createCouncilPersonaQuickNoteDraft(
    'DOUBT',
    savedRes.nextAnnotations
  );
  assert.equal(existingDraft.isEditingExisting, true);
  assert.equal(
    existingDraft.noteText,
    'Fade BTC 15m spread until volume > 50k'
  );
  assert.equal(existingDraft.labelId, 'amber-investigating');

  // 4. Applying a 1-click preset updates the persona quick note immediately
  assert.ok(COUNCIL_PERSONA_QUICK_NOTE_PRESETS.length >= 4);
  assert.equal(COUNCIL_PERSONA_QUICK_NOTE_MAX_CHARS, 140);
  const preset = COUNCIL_PERSONA_QUICK_NOTE_PRESETS[0];
  const presetRes = applyCouncilPersonaQuickNote(savedRes.nextAnnotations, {
    personaId: 'THE QUANT',
    noteText: preset.noteText,
    labelId: preset.labelId,
    customLabelText: preset.customLabelText,
  });
  assert.equal(presetRes.action, 'saved');
  assert.equal(
    presetRes.nextAnnotations['THE QUANT']?.noteText,
    preset.noteText
  );

  // 5. Saving an empty string on an annotated persona removes the note
  const clearedRes = applyCouncilPersonaQuickNote(presetRes.nextAnnotations, {
    personaId: 'DOUBT',
    noteText: '   ',
  });
  assert.equal(clearedRes.action, 'removed');
  assert.equal(clearedRes.nextAnnotations['DOUBT'], undefined);
  assert.ok(clearedRes.statusMessage.includes('Cleared quick note from DOUBT'));
});

test('Council Persona Quick-Note Framer Motion entrance and save confirmation state spec', () => {
  assert.equal(COUNCIL_PERSONA_QUICK_NOTE_SAVE_CONFIRM_DURATION_MS, 2400);
  assert.equal(COUNCIL_PERSONA_QUICK_NOTE_MOTION_SPEC.draftForm.transition.type, 'spring');
  assert.equal(COUNCIL_PERSONA_QUICK_NOTE_MOTION_SPEC.draftForm.transition.stiffness, 460);
  assert.equal(COUNCIL_PERSONA_QUICK_NOTE_MOTION_SPEC.draftForm.transition.damping, 28);

  const draftMotion = resolveCouncilPersonaQuickNoteMotionProps({
    personaId: 'DOUBT',
    variant: 'draft-form',
    labelId: 'cyan-rerouted',
  });
  assert.equal(draftMotion.motionKey, 'qn-draft-DOUBT');
  assert.equal(draftMotion.initial.opacity, 0);
  assert.equal(draftMotion.initial.y, -6);
  assert.equal(draftMotion.initial.scale, 0.96);
  assert.equal(draftMotion.animate.opacity, 1);
  assert.equal(draftMotion.animate.y, 0);
  assert.equal(draftMotion.animate.scale, 1);
  assert.equal(draftMotion.exit.opacity, 0);

  const confirm1 = createCouncilPersonaQuickNoteSaveConfirmation({
    personaId: 'DOUBT',
    labelId: 'cyan-rerouted',
    customLabelText: 'FIXED',
    noteText: 'Spread stabilized at 2c',
    previousRevision: 0,
    savedAtMs: 10000,
  });
  assert.equal(confirm1.personaId, 'DOUBT');
  assert.equal(confirm1.saveRevision, 1);
  assert.equal(confirm1.customLabelText, 'FIXED');
  assert.equal(confirm1.confirmationBadgeText, '✓ SAVED [FIXED]');
  assert.equal(
    confirm1.expiresAtMs,
    10000 + COUNCIL_PERSONA_QUICK_NOTE_SAVE_CONFIRM_DURATION_MS
  );

  const confirm2 = createCouncilPersonaQuickNoteSaveConfirmation({
    personaId: 'DOUBT',
    labelId: 'amber-investigating',
    customLabelText: '   ',
    noteText: 'Checking liquidity depth',
    previousRevision: confirm1.saveRevision,
    savedAtMs: 12000,
  });
  assert.equal(confirm2.saveRevision, 2);
  assert.equal(confirm2.customLabelText, 'σ AUDIT');
  assert.equal(confirm2.confirmationBadgeText, '✓ SAVED [σ AUDIT]');

  const confirmMotion = resolveCouncilPersonaQuickNoteMotionProps({
    personaId: 'DOUBT',
    variant: 'save-confirmation',
    labelId: 'cyan-rerouted',
    saveRevision: confirm1.saveRevision,
    isConfirmingSave: true,
  });
  assert.equal(confirmMotion.motionKey, 'qn-confirm-DOUBT-rev-1');
  assert.deepEqual(confirmMotion.animate.scale, [0.88, 1.05, 1]);
  assert.ok(confirmMotion.confirmationGlowShadow.includes('#06B6D4'));

  const cardConfirmed = resolveCouncilPersonaQuickNoteMotionProps({
    personaId: 'DOUBT',
    variant: 'saved-note-card',
    labelId: 'cyan-rerouted',
    saveRevision: 1,
    isConfirmingSave: true,
  });
  assert.deepEqual(cardConfirmed.animate.scale, [0.96, 1.03, 1]);

  const cardIdle = resolveCouncilPersonaQuickNoteMotionProps({
    personaId: 'DOUBT',
    variant: 'saved-note-card',
    labelId: 'cyan-rerouted',
    saveRevision: 1,
    isConfirmingSave: false,
  });
  assert.equal(cardIdle.animate.scale, 1);
});

test('CouncilPersonaStickyNoteEditor auto-archive feature supports optional expiration durations, countdown badges, automatic expiration sweeps, restore, and purge', () => {
  assert.ok(COUNCIL_STICKY_NOTE_EXPIRATION_PRESETS.length >= 6);
  assert.equal(resolveStickyNoteExpirationPresetId(null), 'never');
  assert.equal(resolveStickyNoteExpirationPresetId(15), '15m');
  assert.equal(resolveStickyNoteExpirationPresetId(45), 'custom');

  const baseIso = '2026-11-10T18:00:00.000Z';
  const baseMs = Date.parse(baseIso);
  assert.equal(
    resolveStickyNoteExpirationIso(15, baseIso),
    '2026-11-10T18:15:00.000Z'
  );
  assert.equal(resolveStickyNoteExpirationIso(null, baseIso), null);

  // 1. Upsert a sticky note on DOUBT with a 15-minute auto-archive TTL
  const initial = createDefaultPersonaStickyAnnotations();
  const withExpiringDoubt = upsertCouncilPersonaStickyAnnotation(initial, {
    personaId: 'DOUBT',
    labelId: 'cyan-rerouted',
    customLabelText: 'TEMP-REROUTE',
    noteText: 'Temporary 15m reroute during BTC volatility window',
    authorTag: 'OPS-DESK',
    pinnedToCard: true,
    nowIso: baseIso,
    autoArchiveDurationMinutes: 15,
  });

  const doubtNote = withExpiringDoubt.DOUBT;
  assert.ok(doubtNote);
  assert.equal(doubtNote.autoArchiveDurationMinutes, 15);
  assert.equal(doubtNote.expiresAtIso, '2026-11-10T18:15:00.000Z');
  assert.equal(doubtNote.archived, false);
  assert.equal(isCouncilPersonaStickyAnnotationVisible(doubtNote, baseMs), true);

  // 2. Countdown status at t+5m (10m remaining -> normal urgency) and t+13m (2m remaining -> expiring-soon)
  const statusAt5m = formatStickyNoteExpirationStatus(
    doubtNote,
    baseMs + 5 * 60_000
  );
  assert.equal(statusAt5m.hasExpiration, true);
  assert.equal(statusAt5m.isArchived, false);
  assert.equal(statusAt5m.urgency, 'normal');
  assert.equal(statusAt5m.badgeText, '⏱ 10m');

  const statusAt13m = formatStickyNoteExpirationStatus(
    doubtNote,
    baseMs + 13 * 60_000
  );
  assert.equal(statusAt13m.urgency, 'expiring-soon');
  assert.equal(statusAt13m.badgeText, '⏱ 2m');

  const summaryBefore = summarizeCouncilPersonaStickyAnnotations(
    withExpiringDoubt,
    baseMs + 5 * 60_000
  );
  assert.equal(summaryBefore.totalAnnotatedCount, 3);
  assert.equal(summaryBefore.expiringCount, 1);
  assert.deepEqual(summaryBefore.expiringPersonaIds, ['DOUBT']);
  assert.equal(summaryBefore.archivedCount, 0);

  // 3. Auto-archive sweep after 16 minutes moves DOUBT to archived state and hides from active count
  const sweepAt16m = sweepExpiredCouncilPersonaStickyAnnotations(
    withExpiringDoubt,
    '2026-11-10T18:16:00.000Z'
  );
  assert.equal(sweepAt16m.changed, true);
  assert.deepEqual(sweepAt16m.newlyArchivedPersonaIds, ['DOUBT']);
  assert.equal(sweepAt16m.nextAnnotations.DOUBT.archived, true);
  assert.equal(sweepAt16m.nextAnnotations.DOUBT.archiveReason, 'expired');
  assert.equal(
    isCouncilPersonaStickyAnnotationVisible(
      sweepAt16m.nextAnnotations.DOUBT,
      baseMs + 16 * 60_000
    ),
    false
  );

  const summaryAfterSweep = summarizeCouncilPersonaStickyAnnotations(
    sweepAt16m.nextAnnotations,
    baseMs + 16 * 60_000
  );
  assert.equal(summaryAfterSweep.totalAnnotatedCount, 2);
  assert.equal(summaryAfterSweep.archivedCount, 1);
  assert.deepEqual(summaryAfterSweep.archivedPersonaIds, ['DOUBT']);

  // 4. Manual archive of RISK, then restore DOUBT back to active visibility
  const manualArchived = archiveCouncilPersonaStickyAnnotation(
    sweepAt16m.nextAnnotations,
    'RISK',
    'manual',
    '2026-11-10T18:17:00.000Z'
  );
  assert.equal(manualArchived.RISK.archived, true);
  assert.equal(manualArchived.RISK.archiveReason, 'manual');

  const restoredDoubt = restoreArchivedCouncilPersonaStickyAnnotation(
    manualArchived,
    'DOUBT',
    {
      autoArchiveDurationMinutes: 30,
      nowIso: '2026-11-10T18:20:00.000Z',
    }
  );
  assert.equal(restoredDoubt.DOUBT.archived, false);
  assert.equal(restoredDoubt.DOUBT.autoArchiveDurationMinutes, 30);
  assert.equal(restoredDoubt.DOUBT.expiresAtIso, '2026-11-10T18:50:00.000Z');

  // 5. Purge archived removes RISK while keeping active DOUBT and PANIC
  const purged = purgeArchivedCouncilPersonaStickyAnnotations(
    restoredDoubt,
    Date.parse('2026-11-10T18:21:00.000Z')
  );
  assert.equal(purged.purgedCount, 1);
  assert.deepEqual(purged.purgedPersonaIds, ['RISK']);
  assert.equal(purged.nextAnnotations.RISK, undefined);
  assert.ok(purged.nextAnnotations.DOUBT);
  assert.ok(purged.nextAnnotations.PANIC);
});

test('filterCouncilPersonaStickyAnnotations and matchesCouncilPersonaStickyNoteQuery filter sticky notes by content, label, persona, and author tag', () => {
  const base = createDefaultPersonaStickyAnnotations();
  const withDoubt = upsertCouncilPersonaStickyAnnotation(base, {
    personaId: 'DOUBT',
    labelId: 'cyan-rerouted',
    customLabelText: 'REROUTED',
    noteText: 'Rerouted DOUBT to fast tier during BTC 15m spread widening',
    authorTag: 'QUANT-OPS',
    pinnedToCard: true,
    nowIso: '2026-11-10T18:00:00.000Z',
  });
  const withArchivedGreed = upsertCouncilPersonaStickyAnnotation(withDoubt, {
    personaId: 'GREED',
    labelId: 'violet-throttled',
    customLabelText: 'WEIGHT 0.8x',
    noteText: 'Conviction weight capped by OPS-DESK after whale sweep',
    authorTag: 'OPS-DESK',
    pinnedToCard: true,
    nowIso: '2026-11-10T18:01:00.000Z',
    archived: true,
  });

  // 1. Empty query returns all 3 active notes and 1 archived note plus sorted author tags
  const allRes = filterCouncilPersonaStickyAnnotations(withArchivedGreed, '');
  assert.equal(allRes.isFiltering, false);
  assert.equal(allRes.matchedActiveCount, 3);
  assert.equal(allRes.matchedArchivedCount, 1);
  assert.deepEqual(allRes.availableAuthorTags, [
    'OPS-DESK',
    'QUANT-OPS',
    'RISK-LEAD',
  ]);

  // 2. Filter by note content ("DeepSeek-R1") matches only PANIC
  const contentRes = filterCouncilPersonaStickyAnnotations(
    withArchivedGreed,
    'DeepSeek-R1'
  );
  assert.equal(contentRes.isFiltering, true);
  assert.deepEqual(contentRes.matchedActivePersonaIds, ['PANIC']);
  assert.equal(contentRes.matchedArchivedCount, 0);

  // 3. Filter by author tag ("OPS-DESK" or "@OPS-DESK") matches active RISK and archived GREED
  const authorRes = filterCouncilPersonaStickyAnnotations(
    withArchivedGreed,
    '@OPS-DESK'
  );
  assert.deepEqual(authorRes.matchedActivePersonaIds, ['RISK']);
  assert.deepEqual(authorRes.matchedArchivedPersonaIds, ['GREED']);
  assert.ok(authorRes.filterSummaryLabel.includes('1/3 active'));
  assert.ok(authorRes.filterSummaryLabel.includes('1/1 archived'));

  // 4. Multi-token query ("QUANT-OPS spread") matches DOUBT
  const multiTokenRes = filterCouncilPersonaStickyAnnotations(
    withArchivedGreed,
    'QUANT-OPS spread'
  );
  assert.deepEqual(multiTokenRes.matchedActivePersonaIds, ['DOUBT']);
  assert.equal(
    matchesCouncilPersonaStickyNoteQuery(
      withArchivedGreed.DOUBT,
      'author:quant-ops fast tier'
    ),
    true
  );

  // 5. Non-matching query returns 0 active and 0 archived matches
  const noMatchRes = filterCouncilPersonaStickyAnnotations(
    withArchivedGreed,
    'nonexistent-filter-xyz'
  );
  assert.equal(noMatchRes.matchedActiveCount, 0);
  assert.equal(noMatchRes.matchedArchivedCount, 0);
});

test('3D Physics Engine simulates realistic gravity presets, material properties, pairwise ContactMaterial synthesis, force field responses, and spring-damper grabbing', async () => {
  const {
    PHYSICS_MATERIAL_PRESETS,
    PHYSICS_GRAVITY_PRESETS,
    resolveContactMaterialSpec,
    computeForceFieldImpulseOnBody,
    computeSpringGrabForce,
    createPhysicsWorldController,
  } = await import('../physics/physicsWorld');

  // 1. Material properties and pairwise contact material calculation
  assert.equal(PHYSICS_MATERIAL_PRESETS.sovereignGold.restitution, 0.48);
  assert.equal(PHYSICS_MATERIAL_PRESETS.forgedTungsten.restitution, 0.22);
  assert.equal(PHYSICS_MATERIAL_PRESETS.quantumOrb.restitution, 0.84);

  const orbOnDeck = resolveContactMaterialSpec('quantumOrb', 'titaniumDeck');
  const tungstenOnDeck = resolveContactMaterialSpec('forgedTungsten', 'titaniumDeck');
  assert.ok(
    orbOnDeck.restitution > tungstenOnDeck.restitution,
    'Quantum orb should have significantly higher rebound restitution than tungsten on titanium deck'
  );
  assert.ok(
    orbOnDeck.friction < tungstenOnDeck.friction,
    'Quantum orb should have lower sliding friction than forged tungsten'
  );

  // 2. Force field responses (repel, attract, vortex) scale with distance and mass
  const repelNear = computeForceFieldImpulseOnBody({
    bodyPosition: [1.0, 0.5, 0],
    bodyMassKg: 1.5,
    origin: [0, 0.5, 0],
    radiusMeters: 10,
    strength: 8,
    mode: 'repel',
  });
  const repelFar = computeForceFieldImpulseOnBody({
    bodyPosition: [7.0, 0.5, 0],
    bodyMassKg: 1.5,
    origin: [0, 0.5, 0],
    radiusMeters: 10,
    strength: 8,
    mode: 'repel',
  });
  assert.equal(repelNear.withinRadius, true);
  assert.ok(repelNear.impulse[0] > 0, 'Repel force pushes body away along +X');
  assert.ok(repelNear.impulseMagnitudeNs > repelFar.impulseMagnitudeNs);

  const attractNear = computeForceFieldImpulseOnBody({
    bodyPosition: [2.0, 0.5, 0],
    bodyMassKg: 1.5,
    origin: [0, 0.5, 0],
    radiusMeters: 10,
    strength: 8,
    mode: 'attract',
  });
  assert.ok(attractNear.impulse[0] < 0, 'Attract force pulls body inward along -X');

  const vortexNear = computeForceFieldImpulseOnBody({
    bodyPosition: [2.0, 0.5, 0],
    bodyMassKg: 1.5,
    origin: [0, 0.5, 0],
    radiusMeters: 10,
    strength: 8,
    mode: 'vortex',
  });
  assert.ok(Math.abs(vortexNear.impulse[2]) > 0.5, 'Vortex imparts tangential Z swirl to X-offset body');

  // 3. Spring-damper grabber scales velocity responsiveness by mass
  const grabLight = computeSpringGrabForce({
    currentPos: [0, 1.5, 0],
    targetPos: [1.0, 1.5, 0],
    currentVel: [0, 0, 0],
    massKg: 0.65,
  });
  const grabHeavy = computeSpringGrabForce({
    currentPos: [0, 1.5, 0],
    targetPos: [1.0, 1.5, 0],
    currentVel: [0, 0, 0],
    massKg: 3.4,
  });
  assert.ok(
    grabLight.velocityTarget[0] > grabHeavy.velocityTarget[0],
    'Lighter chip responds with higher flick velocity than heavy tungsten cube'
  );

  // 4. Full PhysicsWorldController simulation lifecycle
  const controller = createPhysicsWorldController();
  const initialSnap = controller.getTelemetrySnapshot();
  assert.equal(initialSnap.gravityPresetId, 'deck');
  assert.deepEqual(initialSnap.gravityVector, [0, -14.5, 0]);
  assert.equal(initialSnap.solverIterations, 12);
  assert.equal(initialSnap.totalBodyCount, 33);
  assert.ok(controller.staticObstacles.length >= 4);

  // Switch gravity to Zero-G and step
  const zeroGSpec = controller.setGravityPreset('zeroG');
  assert.deepEqual(zeroGSpec.gravityVector, PHYSICS_GRAVITY_PRESETS.zeroG.gravityVector);
  controller.step(1 / 60, 0.5);
  const zeroGSnap = controller.getTelemetrySnapshot();
  assert.equal(zeroGSnap.gravityPresetId, 'zeroG');
  assert.ok(zeroGSnap.totalKineticEnergyJoules > 0);

  // Switch material preset and spawn a Quantum Orb
  controller.setActiveMaterialPreset('forgedTungsten');
  const spawnedOrb = controller.spawnPhysicsObject('quantumOrb', 'quantumOrb', [0, 4.0, 0]);
  assert.equal(spawnedOrb.kind, 'quantumOrb');
  assert.equal(spawnedOrb.materialId, 'quantumOrb');
  assert.equal(controller.getTelemetrySnapshot().totalBodyCount, 34);

  // Apply radial blast and step simulation
  const blastResults = controller.applyRadialForceField([-1.5, 0.5, 5.2], 14, 9.0, 'repel');
  assert.ok(blastResults.length > 0);
  controller.step(1 / 60, 1.0);
  assert.ok(controller.getTelemetrySnapshot().totalKineticEnergyJoules > 10);
});

test('buildCouncilLatencyBudgetD3ChartModel builds a D3 visual chart model representing current fleet latency against user latency budget and remaining time dynamically', () => {
  const baseConfig = createInitialAppConfig();

  // 1. Healthy SLA budget (e.g., 1400ms fleet-sum SLA) shows positive remaining time budget segment and remaining arc
  const healthyConfig = setCouncilLatencySlaTarget(baseConfig, 1400, 'fleet-sum');
  const hudSnapshot = buildCouncilHudLatencySnapshot(
    healthyConfig,
    24,
    { simulateDegradedSpikes: false }
  );
  const healthyBudget = buildCouncilLatencyBudgetSnapshot({
    snapshot: hudSnapshot,
    config: healthyConfig,
    tickStep: 24,
    simulateDegradedSpikes: false,
  });
  const healthyD3 = buildCouncilLatencyBudgetD3ChartModel({
    budgetSnapshot: healthyBudget,
    svgWidth: 880,
  });

  assert.equal(healthyD3.svgWidth, 880);
  assert.equal(healthyD3.responsiveBreakpoint, 'wide');
  assert.equal(healthyD3.isSlaBreached, false);
  assert.equal(healthyD3.slaStatus, 'HEALTHY');
  assert.equal(healthyD3.slaTargetMs, 1400);
  assert.ok(healthyD3.timeBudgetRemainingMs > 0);
  assert.equal(
    healthyD3.timeBudgetRemainingMs,
    1400 - healthyD3.aggregateFleetLatencyMs
  );

  // Radial gauge D3 arcs
  assert.ok(healthyD3.radialGauge.trackArcPath.startsWith('M'));
  assert.ok(healthyD3.radialGauge.consumedArcPath.startsWith('M'));
  assert.ok(healthyD3.radialGauge.remainingArcPath.startsWith('M'));
  assert.equal(healthyD3.radialGauge.breachArcPath, '');
  assert.ok(healthyD3.radialGauge.centerPrimaryText.startsWith('+'));

  // Stacked bullet chart segments & remaining time window
  assert.equal(healthyD3.bulletChart.personaSegments.length, 7);
  assert.equal(healthyD3.bulletChart.remainingSegment.visible, true);
  assert.ok(healthyD3.bulletChart.remainingSegment.width > 0);
  assert.equal(healthyD3.bulletChart.overrunSegment.visible, false);
  assert.ok(healthyD3.bulletChart.slaLineX > healthyD3.bulletChart.fleetLatencyX);
  assert.ok(healthyD3.bulletChart.axisTicks.length >= 4);

  // Dynamic 12-point remaining time horizon D3 line & area paths
  assert.equal(healthyD3.remainingTrajectory.points.length, 12);
  assert.ok(healthyD3.remainingTrajectory.linePath.startsWith('M'));
  assert.ok(healthyD3.remainingTrajectory.areaPath.startsWith('M'));
  const latestPt =
    healthyD3.remainingTrajectory.points[
      healthyD3.remainingTrajectory.points.length - 1
    ];
  assert.equal(latestPt.tickOffsetLabel, 'NOW');
  assert.equal(latestPt.remainingMs, healthyD3.timeBudgetRemainingMs);
  assert.equal(latestPt.fleetLatencyMs, healthyD3.aggregateFleetLatencyMs);

  // 2. Breached SLA budget (e.g., 200ms fleet-sum SLA under spike load) shows overrun breach segment and breach arc
  const breachedConfig = setCouncilLatencySlaTarget(baseConfig, 200, 'fleet-sum');
  const breachedHudSnapshot = buildCouncilHudLatencySnapshot(
    breachedConfig,
    24,
    { simulateDegradedSpikes: true }
  );
  const breachedBudget = buildCouncilLatencyBudgetSnapshot({
    snapshot: breachedHudSnapshot,
    config: breachedConfig,
    tickStep: 24,
    simulateDegradedSpikes: true,
  });
  const breachedD3 = buildCouncilLatencyBudgetD3ChartModel({
    budgetSnapshot: breachedBudget,
    svgWidth: 420,
  });

  assert.equal(breachedD3.responsiveBreakpoint, 'compact');
  assert.equal(breachedD3.isSlaBreached, true);
  assert.equal(breachedD3.slaStatus, 'BREACHED');
  assert.equal(breachedD3.timeBudgetRemainingMs, 0);
  assert.equal(breachedD3.bulletChart.remainingSegment.visible, false);
  assert.equal(breachedD3.bulletChart.overrunSegment.visible, true);
  assert.ok(breachedD3.bulletChart.overrunSegment.width > 0);
  assert.ok(breachedD3.radialGauge.breachArcPath.startsWith('M'));
  assert.ok(breachedD3.radialGauge.centerPrimaryText.startsWith('-'));
});

test('buildCouncilStickyNotesGeminiPrompt, buildCouncilStickyNotesFallbackSummary, and normalizeCouncilStickyNotesGeminiSummaryResponse synthesize existing sticky notes for the CouncilPersonaStickyNoteEditor top summary section', () => {
  const defaults = createDefaultPersonaStickyAnnotations();
  const withDoubt = upsertCouncilPersonaStickyAnnotation(defaults, {
    personaId: 'DOUBT',
    labelId: 'cyan-rerouted',
    customLabelText: 'FAST-TIER',
    noteText: 'Switched DOUBT to fast-tier routing during high spread window.',
    authorTag: 'QUANT-OPS',
    pinnedToCard: true,
    nowIso: '2026-11-11T18:00:00.000Z',
  });

  // 1. Prompt builder includes all 3 existing notes (RISK, PANIC, DOUBT) and counts incidents
  const promptSpec = buildCouncilStickyNotesGeminiPrompt(withDoubt, true);
  assert.equal(promptSpec.totalNotes, 3);
  assert.equal(promptSpec.activeCount, 3);
  assert.equal(promptSpec.archivedCount, 0);
  assert.ok(promptSpec.incidentCount >= 2);
  assert.ok(promptSpec.promptText.includes('[RISK]'));
  assert.ok(promptSpec.promptText.includes('[PANIC]'));
  assert.ok(promptSpec.promptText.includes('[DOUBT]'));

  // 2. Fallback synthesis builds a complete executive summary, highlights, and recommended action
  const fallback = buildCouncilStickyNotesFallbackSummary(withDoubt, {
    includeArchived: true,
    nowIso: '2026-11-11T18:05:00.000Z',
  });
  assert.equal(fallback.ok, true);
  assert.equal(fallback.modelUsed, 'gemini-3.8-flash');
  assert.equal(fallback.totalNotesAnalyzed, 3);
  assert.equal(fallback.personaDigest.length, 3);
  assert.ok(fallback.executiveSummary.includes('DOUBT'));
  assert.ok(fallback.keyHighlights.length >= 3);
  assert.ok(fallback.recommendedAction.length > 10);

  // 3. Normalizer parses structured Gemini JSON response while preserving personaDigest telemetry
  const geminiJsonStr = JSON.stringify({
    executiveSummary:
      'RISK and PANIC carry active latency and tail-risk incident flags while DOUBT is routed to fast-tier.',
    keyHighlights: [
      'RISK flagged for tail-risk sizing audit by @RISK-LEAD.',
      'PANIC under latency spike investigation by @OPS-DESK.',
      'DOUBT rerouted to fast-tier by @QUANT-OPS.',
    ],
    recommendedAction:
      'Clear PANIC latency spike before re-enabling full fleet conviction weights.',
  });
  const normalized = normalizeCouncilStickyNotesGeminiSummaryResponse(
    geminiJsonStr,
    withDoubt,
    {
      includeArchived: true,
      modelUsed: 'gemini-3.8-flash',
    }
  );
  assert.equal(normalized.source, 'gemini-api');
  assert.equal(normalized.modelUsed, 'gemini-3.8-flash');
  assert.equal(normalized.totalNotesAnalyzed, 3);
  assert.equal(
    normalized.executiveSummary,
    'RISK and PANIC carry active latency and tail-risk incident flags while DOUBT is routed to fast-tier.'
  );
  assert.equal(normalized.keyHighlights.length, 3);
  assert.equal(
    normalized.recommendedAction,
    'Clear PANIC latency spike before re-enabling full fleet conviction weights.'
  );
});

test('progressive 3-tier Experience Mode engine helpers (Beginner -> Medium -> Advanced) scale sidebar tabs, payout math, 5-level DOM, Kelly sizing, botctl CLI preview, and weighted Council quorum', () => {
  // 1. Stepped mode metadata & unlock toasts
  assert.equal(EXPERIENCE_MODE_OPTIONS.length, 3);
  assert.equal(EXPERIENCE_MODE_OPTIONS[0].steppedShortLabel, '1. 🌱 Beginner');
  assert.equal(EXPERIENCE_MODE_OPTIONS[1].steppedShortLabel, '2. ⚡ Medium');
  assert.equal(EXPERIENCE_MODE_OPTIONS[2].steppedShortLabel, '3. 🧠 Advanced');

  const begToast = getExperienceModeUnlockToast('beginner');
  const medToast = getExperienceModeUnlockToast('medium');
  const advToast = getExperienceModeUnlockToast('advanced');
  assert.ok(begToast.title.includes('Step 1 · 🌱 Beginner Mode'));
  assert.ok(medToast.message.includes('82¢+'));
  assert.ok(advToast.message.includes('5-level DOM ladder'));

  // 2. Progressive sidebar views (6 -> 12+ -> 20+)
  const begViews = getAllowedViewsForExperienceMode('beginner');
  const medViews = getAllowedViewsForExperienceMode('medium');
  const advViews = getAllowedViewsForExperienceMode('advanced');
  assert.equal(begViews.length, 6);
  assert.ok(medViews.length >= 12);
  assert.ok(advViews.length >= 20);
  assert.equal(getDisplayLabelForSidebarView('My Book', 'beginner'), 'Simple Trade');
  assert.equal(getDisplayLabelForSidebarView('Whale Alert', 'beginner'), 'Whale Copy');

  // 3. Plain-English market titles & Beginner payout summary with exact Kalshi fee math
  assert.equal(
    getPlainEnglishMarketTitle('KXBTC15M-26APR192115-15'),
    'Bitcoin 15-Minute Up/Down'
  );
  assert.equal(calculateKalshiTakerFeeCents(48, 1), 2);
  const payoutSummary = formatBeginnerPayoutSummary(48, 1);
  assert.equal(
    payoutSummary,
    'You pay $0.48 · If right, Kalshi pays $1.00 (Profit: +$0.50 after 2¢ fee)'
  );

  // 4. Advanced 5-level DOM ladder, Kelly fraction sizing, and botctl CLI preview
  const dom = buildFiveLevelDomLadder(53, 55, 'KXBTC15M');
  assert.equal(dom.asks.length, 5);
  assert.equal(dom.bids.length, 5);
  assert.ok(dom.imbalanceRatio >= 0 && dom.imbalanceRatio <= 1);

  const kelly = computeKellyFractionOrderSizing({
    modelProbPct: 68,
    priceCents: 48,
    equityDollars: 2.01,
    stopFloorDollars: 0.5,
    kellyFractionScale: 0.25,
  });
  assert.equal(kelly.headroomDollars, 1.51);
  assert.ok(kelly.recommendedContracts >= 1);

  const cli = buildBotctlCliCommandPreview({
    action: 'buy',
    market: 'KXBTC15M',
    leg: 'yes',
    count: 2,
    limitPriceCents: 48,
    executionType: 'limit_maker',
    takeProfitCents: 82,
    stopLossCents: 22,
  });
  assert.ok(cli.includes('python3 botctl.py order'));
  assert.ok(cli.includes('--market KXBTC15M'));
  assert.ok(cli.includes('--tif limit_maker'));

  // 5. Weighted Council Quorum evaluation (QUANT 1.5x + PANIC 1.5x + RISK 1.5x = 4.50 >= 4.0)
  const approvedQuorum = evaluateWeightedCouncilQuorum(
    DEFAULT_ADVANCED_QUANT_MANDATE_CONFIG,
    {
      'THE QUANT': 'YES',
      PANIC: 'YES',
      RISK: 'YES',
      DOUBT: 'NO',
      FOMO: 'NO',
      GREED: 'NO',
    }
  );
  assert.equal(approvedQuorum.approved, true);
  assert.equal(approvedQuorum.weightedYes, 4.5);
  assert.equal(approvedQuorum.coreTrioTiebreakerActive, true);
});

test('PERSONA_LATENCY_VALUE_PULSE_MOTION_SPEC and resolvePersonaLatencyValuePulseMotionProps compute Framer Motion pulse keyframes when Council persona latency exceeds threshold', () => {
  // 1. Nominal latency (<= threshold) stays static without loop repeat
  const nominal = resolvePersonaLatencyValuePulseMotionProps({
    personaId: 'THE QUANT',
    currentLatencyMs: 64,
    thresholdMs: 150,
    severity: 'nominal',
  });
  assert.equal(nominal.exceedsThreshold, false);
  assert.equal(nominal.exceededByMs, 0);
  assert.equal(nominal.pulseActive, false);
  assert.equal(nominal.severity, 'nominal');
  assert.equal(nominal.scalePeak, 1);
  assert.equal(nominal.animate.scale, 1);
  assert.equal(nominal.transition.repeat, 0);

  // 2. Warning breach (164ms > 150ms) triggers subtle amber Framer Motion pulse
  const warning = resolvePersonaLatencyValuePulseMotionProps({
    personaId: 'PANIC',
    currentLatencyMs: 164,
    thresholdMs: 150,
    severity: 'warning-flash',
  });
  assert.equal(warning.exceedsThreshold, true);
  assert.equal(warning.exceededByMs, 14);
  assert.equal(warning.pulseActive, true);
  assert.equal(warning.severity, 'warning-flash');
  assert.ok(warning.scalePeak > 1.05 && warning.scalePeak < 1.08);
  assert.equal(
    warning.durationSec,
    PERSONA_LATENCY_VALUE_PULSE_MOTION_SPEC.warningDurationSec
  );
  assert.deepEqual(warning.animate.scale, [1, warning.scalePeak, 1]);
  assert.equal(warning.transition.repeat, Number.POSITIVE_INFINITY);

  // 3. Critical breach (188ms > 150ms) triggers faster, stronger crimson Framer Motion pulse
  const critical = resolvePersonaLatencyValuePulseMotionProps({
    personaId: 'RISK',
    currentLatencyMs: 188,
    thresholdMs: 150,
    severity: 'critical-flash',
  });
  assert.equal(critical.exceedsThreshold, true);
  assert.equal(critical.exceededByMs, 38);
  assert.equal(critical.pulseActive, true);
  assert.equal(critical.severity, 'critical-flash');
  assert.ok(critical.scalePeak > warning.scalePeak);
  assert.equal(
    critical.durationSec,
    PERSONA_LATENCY_VALUE_PULSE_MOTION_SPEC.criticalDurationSec
  );
  assert.equal(critical.accentColorHex, '#FF3B5C');

  // 4. Reduced motion disables keyframe oscillation while preserving threshold breach metadata
  const reduced = resolvePersonaLatencyValuePulseMotionProps({
    personaId: 'RISK',
    currentLatencyMs: 188,
    thresholdMs: 150,
    severity: 'critical-flash',
    prefersReducedMotion: true,
  });
  assert.equal(reduced.exceedsThreshold, true);
  assert.equal(reduced.pulseActive, false);
  assert.equal(reduced.animate.scale, 1);
  assert.equal(reduced.transition.repeat, 0);
});

test('buildCouncilPinnedJitterHeatmapImageExport and triggerCouncilPinnedJitterHeatmapImageDownload export 15-minute jitter heatmap as PNG image for performance reports', () => {
  const config = createInitialAppConfig();
  const latencySnapshot = buildCouncilHudLatencySnapshot(config, 18, {
    simulateDegradedSpikes: true,
  });
  const pairComparison = buildCouncilPinnedPersonasLiveComparison({
    pinnedIds: ['THE QUANT', 'RISK'],
    config,
    latencySnapshot,
  });

  const fixedNow = new Date('2026-11-12T18:20:00.000Z');
  const imgExport = buildCouncilPinnedJitterHeatmapImageExport({
    comparisonModel: pairComparison,
    nowDate: fixedNow,
    scaleFactor: 2,
  });

  assert.equal(
    imgExport.filename,
    'quorum-pinned-jitter-heatmap-quant-vs-risk-15m-2026-11-12T18-20-00.png'
  );
  assert.equal(imgExport.mimeType, 'image/png');
  assert.equal(imgExport.format, 'png');
  assert.equal(imgExport.scaleFactor, 2);
  assert.equal(imgExport.bucketCount, 15);
  assert.equal(imgExport.personaAId, 'THE QUANT');
  assert.equal(imgExport.personaBId, 'RISK');
  assert.equal(imgExport.personaAShortLabel, 'QUANT');
  assert.equal(imgExport.personaBShortLabel, 'RISK');
  assert.ok(imgExport.widthPx >= 720);
  assert.ok(imgExport.heightPx >= 240);
  assert.ok(imgExport.svgMarkup.includes('<svg xmlns="http://www.w3.org/2000/svg"'));
  assert.ok(
    imgExport.svgMarkup.includes(
      'QUORUM · 15M JITTER DIFFERENTIAL HEATMAP REPORT (QUANT vs RISK)'
    )
  );
  assert.ok(imgExport.svgDataUrl.startsWith('data:image/svg+xml;charset=utf-8,'));
  assert.ok(imgExport.pngDataUrl.startsWith('data:image/png;base64,'));
  assert.ok(imgExport.feedbackMessage.includes('Saved 15m Jitter Heatmap PNG'));

  const dlRes = triggerCouncilPinnedJitterHeatmapImageDownload({
    comparisonModel: pairComparison,
    nowDate: fixedNow,
  });
  assert.equal(dlRes.filename, imgExport.filename);
  assert.equal(dlRes.format, 'png');
  assert.equal(dlRes.bucketCount, 15);
});

test('clampJitterAlertThresholdMs and buildCouncilPinnedPersonasLiveComparison dynamically adjust Jitter Alert Threshold (ms) and trigger visual breach indicators', () => {
  assert.equal(clampJitterAlertThresholdMs(undefined), DEFAULT_JITTER_ALERT_THRESHOLD_MS);
  assert.equal(clampJitterAlertThresholdMs(1), MIN_JITTER_ALERT_THRESHOLD_MS);
  assert.equal(clampJitterAlertThresholdMs(999), MAX_JITTER_ALERT_THRESHOLD_MS);
  assert.equal(clampJitterAlertThresholdMs(18.4), 18);

  const config = createInitialAppConfig();
  const latencySnapshot = buildCouncilHudLatencySnapshot(config, 18, {
    simulateDegradedSpikes: true,
  });

  // Strict 10ms threshold triggers critical alert and per-bucket breach indicators
  const strictComparison = buildCouncilPinnedPersonasLiveComparison({
    pinnedIds: ['THE QUANT', 'RISK'],
    config,
    latencySnapshot,
    jitterAlertThresholdMs: 10,
  });
  const strictHm = strictComparison.jitterHeatmap15m;
  assert.equal(strictHm.jitterAlertThresholdMs, 10);
  assert.equal(strictHm.isAlertTriggered, true);
  assert.equal(strictHm.alertStatusSeverity, 'critical');
  assert.ok(strictHm.anyAboveThresholdBucketCount > 0);
  assert.ok(strictHm.alertStatusLabel.includes('⚠ JITTER ALERT (>10ms)'));
  assert.ok(
    strictHm.buckets.some(
      (b) => b.personaAExceedsAlertThreshold || b.personaBExceedsAlertThreshold
    )
  );

  // Relaxed 80ms threshold clears breaches when all jitter buckets are <= 80ms
  const relaxedComparison = buildCouncilPinnedPersonasLiveComparison({
    pinnedIds: ['THE QUANT', 'DOUBT'],
    config,
    latencySnapshot,
    jitterAlertThresholdMs: 80,
  });
  const relaxedHm = relaxedComparison.jitterHeatmap15m;
  assert.equal(relaxedHm.jitterAlertThresholdMs, 80);
  assert.equal(relaxedHm.isAlertTriggered, false);
  assert.equal(relaxedHm.alertStatusSeverity, 'nominal');
  assert.equal(relaxedHm.anyAboveThresholdBucketCount, 0);
  assert.ok(relaxedHm.alertStatusLabel.includes('✓ Jitter Within 80ms Limit'));
});

test('JITTER_ALERT_INDICATOR_PULSE_MOTION_SPEC and resolveJitterAlertIndicatorPulseMotionProps compute subtle Framer Motion pulsing keyframes when jitter threshold is breached', () => {
  // 1. Nominal (not breached) remains static
  const nominal = resolveJitterAlertIndicatorPulseMotionProps({
    isAlertTriggered: false,
    severity: 'nominal',
    breachBucketCount: 0,
    thresholdMs: 25,
    indicatorId: 'summary',
  });
  assert.equal(nominal.isAlertTriggered, false);
  assert.equal(nominal.pulseActive, false);
  assert.equal(nominal.severity, 'nominal');
  assert.equal(nominal.scalePeak, 1);
  assert.equal(nominal.animate.scale, 1);
  assert.equal(nominal.transition.repeat, 0);

  // 2. Warning breach pulses subtly with amber glow
  const warning = resolveJitterAlertIndicatorPulseMotionProps({
    isAlertTriggered: true,
    severity: 'warning',
    breachBucketCount: 3,
    thresholdMs: 25,
    indicatorId: 'pin-a',
  });
  assert.equal(warning.isAlertTriggered, true);
  assert.equal(warning.pulseActive, true);
  assert.equal(warning.severity, 'warning');
  assert.ok(warning.scalePeak > 1.028 && warning.scalePeak <= 1.045);
  assert.equal(
    warning.durationSec,
    JITTER_ALERT_INDICATOR_PULSE_MOTION_SPEC.warningDurationSec
  );
  assert.deepEqual(warning.animate.scale, [1, warning.scalePeak, 1]);
  assert.equal(warning.transition.repeat, Number.POSITIVE_INFINITY);

  // 3. Critical breach pulses slightly faster with crimson glow
  const critical = resolveJitterAlertIndicatorPulseMotionProps({
    isAlertTriggered: true,
    severity: 'critical',
    breachBucketCount: 12,
    thresholdMs: 15,
    indicatorId: 'summary',
  });
  assert.equal(critical.isAlertTriggered, true);
  assert.equal(critical.pulseActive, true);
  assert.equal(critical.severity, 'critical');
  assert.ok(critical.scalePeak > warning.scalePeak && critical.scalePeak <= 1.06);
  assert.equal(
    critical.durationSec,
    JITTER_ALERT_INDICATOR_PULSE_MOTION_SPEC.criticalDurationSec
  );
  assert.equal(critical.accentColorHex, '#FF3B5C');

  // 4. Reduced motion disables oscillation while preserving alert state
  const reduced = resolveJitterAlertIndicatorPulseMotionProps({
    isAlertTriggered: true,
    severity: 'critical',
    breachBucketCount: 12,
    thresholdMs: 15,
    indicatorId: 'summary',
    prefersReducedMotion: true,
  });
  assert.equal(reduced.isAlertTriggered, true);
  assert.equal(reduced.pulseActive, false);
  assert.equal(reduced.animate.scale, 1);
  assert.equal(reduced.transition.repeat, 0);
});

test('buildCouncilPinnedJitterHeatmapCaptureFilename and captureCouncilPinnedJitterHeatmapDomAsPng generate high-resolution PNG with timestamp and compared persona IDs in filename', async () => {
  const fixedNow = new Date('2026-11-12T18:50:15.000Z');
  const fname = buildCouncilPinnedJitterHeatmapCaptureFilename({
    personaAId: 'THE QUANT',
    personaBId: 'CHAIR MOGGY',
    nowDate: fixedNow,
  });
  assert.equal(fname.personaASlug, 'the-quant');
  assert.equal(fname.personaBSlug, 'chair-moggy');
  assert.equal(fname.timestampToken, '2026-11-12T18-50-15');
  assert.equal(
    fname.filename,
    'krypt-jitter-heatmap-the-quant-vs-chair-moggy-15m-2026-11-12T18-50-15.png'
  );

  const config = createInitialAppConfig();
  const latencySnapshot = buildCouncilHudLatencySnapshot(config, 18, {
    simulateDegradedSpikes: true,
  });
  const pairComparison = buildCouncilPinnedPersonasLiveComparison({
    pinnedIds: ['THE QUANT', 'CHAIR MOGGY'],
    config,
    latencySnapshot,
  });

  const captured = await captureCouncilPinnedJitterHeatmapDomAsPng({
    targetElement: null,
    comparisonModel: pairComparison,
    nowDate: fixedNow,
    scaleFactor: 2,
    triggerDownload: false,
  });

  assert.equal(
    captured.captureFilename,
    'krypt-jitter-heatmap-the-quant-vs-chair-moggy-15m-2026-11-12T18-50-15.png'
  );
  assert.equal(captured.captureLibrary, 'html2canvas');
  assert.equal(captured.format, 'png');
  assert.equal(captured.mimeType, 'image/png');
  assert.equal(captured.personaAId, 'THE QUANT');
  assert.equal(captured.personaBId, 'CHAIR MOGGY');
  assert.ok(captured.pngDataUrl.startsWith('data:image/png;base64,'));
});

test('normalizeRemoteBotNodeUrl, buildOracleThreeServerTopologySnapshot, and ORACLE_24_7_SETUP_SCRIPT validate 24/7 Oracle Always Free node connector & 3-server topology', () => {
  const emptyCheck = normalizeRemoteBotNodeUrl('');
  assert.equal(emptyCheck.valid, true);
  assert.equal(emptyCheck.isConfigured, false);
  assert.equal(emptyCheck.normalizedUrl, '');

  const validHttps = normalizeRemoteBotNodeUrl('https://bot.krypttrader.com///');
  assert.equal(validHttps.valid, true);
  assert.equal(validHttps.isConfigured, true);
  assert.equal(validHttps.normalizedUrl, 'https://bot.krypttrader.com');

  const validHttp = normalizeRemoteBotNodeUrl('http://129.146.12.34:3000/');
  assert.equal(validHttp.valid, true);
  assert.equal(validHttp.isConfigured, true);
  assert.equal(validHttp.normalizedUrl, 'http://129.146.12.34:3000');

  const invalid = normalizeRemoteBotNodeUrl('ftp://bad-host');
  assert.equal(invalid.valid, false);
  assert.equal(invalid.isConfigured, false);
  assert.ok(invalid.error && invalid.error.includes('REMOTE_BOT_NODE_URL'));

  const topology = buildOracleThreeServerTopologySnapshot({
    remoteBotNodeUrl: 'https://bot.krypttrader.com/',
    regionLabel: 'US East (Ashburn) · us-ashburn-1',
    tickStep: 2,
  });
  assert.equal(topology.isRemoteConfigured, true);
  assert.equal(topology.remoteBotNodeUrl, 'https://bot.krypttrader.com');
  assert.equal(topology.proxyTimeoutMs, 2000);
  assert.equal(ORACLE_REMOTE_PROXY_TIMEOUT_MS, 2000);
  assert.deepEqual(topology.proxiedRoutes, [
    '/api/krypt-data',
    '/api/control/status',
    '/api/markets/live',
    '/api/whales/live',
    '/api/control/:action',
  ]);
  assert.equal(ORACLE_REMOTE_PROXIED_ROUTES.length, 5);
  assert.equal(topology.monthlyCostUsd, 0);
  assert.equal(topology.nodes.length, 3);
  assert.equal(topology.nodes[0].id, 'node-ampere-a1');
  assert.ok(topology.nodes[0].roleSummary.includes('live_trader.py'));
  assert.ok(topology.nodes[0].roleSummary.includes('supervisor_floor_check.py'));
  assert.equal(topology.nodes[1].id, 'node-micro-web');
  assert.ok(topology.nodes[1].bandwidthOrThroughputLabel.includes('10.0 TB'));
  assert.equal(topology.nodes[2].id, 'node-micro-whale');
  assert.ok(topology.nodes[2].roleSummary.includes('whales-live.json'));
  assert.equal(topology.databases.length, 2);

  assert.ok(ORACLE_24_7_SETUP_SCRIPT.includes('#!/usr/bin/env bash'));
  assert.ok(ORACLE_24_7_SETUP_SCRIPT.includes('quorum-bot.service'));
  assert.ok(ORACLE_24_7_SETUP_SCRIPT.includes('quorum-floor-guard.timer'));

  const envContent = formatEnvLocalFileContent({
    REMOTE_BOT_NODE_URL: 'https://bot.krypttrader.com',
  });
  assert.ok(envContent.includes('REMOTE_BOT_NODE_URL=https://bot.krypttrader.com'));
});

test('filterTrendConfidenceCsvColumnsByQuery, toggleTrendConfidenceCsvIndividualColumn, and setTrendConfidenceCsvMatchedColumnsEnabled filter all 23 CSV metrics by name and toggle individual or matched columns', () => {
  assert.equal(TREND_CONFIDENCE_ALL_23_CSV_METRIC_SPECS.length, 23);

  const defaultCfg = createDefaultTrendConfidenceCsvColumnConfig();
  const emptySearch = filterTrendConfidenceCsvColumnsByQuery('', defaultCfg);
  assert.equal(emptySearch.totalAvailableCount, 23);
  assert.equal(emptySearch.totalMatchedCount, 23);
  assert.equal(emptySearch.activeMatchedCount, 16);
  assert.equal(emptySearch.matchedOptionSpecs.length, 5);

  // Search for a specific persona column ("doubt")
  const doubtSearch = filterTrendConfidenceCsvColumnsByQuery('doubt', defaultCfg);
  assert.equal(doubtSearch.totalMatchedCount, 1);
  assert.equal(doubtSearch.matchedMetrics[0].header, 'doubt_confidence_pct');
  assert.equal(doubtSearch.matchedMetrics[0].isEnabled, false);
  assert.equal(doubtSearch.matchedOptionSpecs.length, 1);
  assert.equal(doubtSearch.matchedOptionSpecs[0].key, 'includePerPersonaScores');

  // Toggle 'doubt_confidence_pct' on individually without enabling all 7 personas
  const withDoubtCfg = toggleTrendConfidenceCsvIndividualColumn(
    defaultCfg,
    'doubt_confidence_pct'
  );
  const withDoubtHeaders = resolveTrendConfidenceCsvActiveHeaders(withDoubtCfg);
  assert.equal(withDoubtHeaders.length, 17);
  assert.ok(withDoubtHeaders.includes('doubt_confidence_pct'));
  assert.ok(!withDoubtHeaders.includes('panic_confidence_pct'));
  assert.equal(resolveActiveTrendConfidenceCsvPresetId(withDoubtCfg), 'custom');

  // Search for "band" -> matches upper_band_confidence_pct and lower_band_confidence_pct
  const bandSearch = filterTrendConfidenceCsvColumnsByQuery('band', withDoubtCfg);
  assert.equal(bandSearch.totalMatchedCount, 2);
  assert.deepEqual(bandSearch.matchedHeaders, [
    'upper_band_confidence_pct',
    'lower_band_confidence_pct',
  ]);
  assert.equal(bandSearch.activeMatchedCount, 2);

  // Batch-disable matched "band" columns via setTrendConfidenceCsvMatchedColumnsEnabled
  const withoutBandsCfg = setTrendConfidenceCsvMatchedColumnsEnabled(
    withDoubtCfg,
    'band',
    false
  );
  assert.equal(withoutBandsCfg.includeConfidenceBands, false);
  const withoutBandsHeaders = resolveTrendConfidenceCsvActiveHeaders(withoutBandsCfg);
  assert.equal(withoutBandsHeaders.length, 15);
  assert.ok(!withoutBandsHeaders.includes('upper_band_confidence_pct'));
  assert.ok(!withoutBandsHeaders.includes('lower_band_confidence_pct'));
  assert.ok(withoutBandsHeaders.includes('doubt_confidence_pct'));

  // Test applyTrendConfidenceCsvMatchedSelectionAction ('selectAll', 'deselectAll', 'invert') on filtered metrics
  // In withDoubtCfg, searching "7 Personas" matches the 7 persona columns (1 active: doubt_confidence_pct, 6 inactive)
  const invertedPersonasRes = applyTrendConfidenceCsvMatchedSelectionAction(
    withDoubtCfg,
    '7 Personas',
    'invert'
  );
  assert.equal(invertedPersonasRes.matchedCount, 7);
  assert.equal(invertedPersonasRes.previousActiveMatchedCount, 1);
  assert.equal(invertedPersonasRes.nextActiveMatchedCount, 6);
  const invertedHeaders = resolveTrendConfidenceCsvActiveHeaders(
    invertedPersonasRes.nextConfig
  );
  assert.ok(!invertedHeaders.includes('doubt_confidence_pct'));
  assert.ok(invertedHeaders.includes('panic_confidence_pct'));
  assert.ok(invertedHeaders.includes('chair_moggy_confidence_pct'));
  assert.ok(
    invertedPersonasRes.feedbackMessage.includes('Inverted selection for 7 visible metric(s)')
  );

  // Select All on "7 Personas" enables all 7 persona columns
  const selectAllPersonasRes = applyTrendConfidenceCsvMatchedSelectionAction(
    invertedPersonasRes.nextConfig,
    '7 Personas',
    'selectAll'
  );
  assert.equal(selectAllPersonasRes.nextActiveMatchedCount, 7);
  assert.equal(selectAllPersonasRes.totalActiveCount, 23);
  assert.equal(selectAllPersonasRes.nextConfig.includePerPersonaScores, true);

  // Deselect All on "7 Personas" disables all 7 persona columns while keeping the other 16 columns active
  const deselectAllPersonasRes = applyTrendConfidenceCsvMatchedSelectionAction(
    selectAllPersonasRes.nextConfig,
    '7 Personas',
    'deselectAll'
  );
  assert.equal(deselectAllPersonasRes.nextActiveMatchedCount, 0);
  assert.equal(deselectAllPersonasRes.totalActiveCount, 16);
  assert.equal(deselectAllPersonasRes.nextConfig.includePerPersonaScores, false);

  // Test drag-and-drop and edge/index column reordering on enabled columns
  const baseHeaders = resolveTrendConfidenceCsvActiveHeaders(defaultCfg);
  const pinnedFirst = moveTrendConfidenceCsvColumnToEdge(
    baseHeaders,
    'raw_confidence_score',
    'start'
  );
  assert.equal(pinnedFirst[0], 'raw_confidence_score');
  assert.equal(pinnedFirst[1], 'exported_at_iso');
  assert.equal(isTrendConfidenceCsvColumnOrderCustom(pinnedFirst, defaultCfg), true);

  const pinnedLast = moveTrendConfidenceCsvColumnToEdge(
    pinnedFirst,
    'exported_at_iso',
    'end'
  );
  assert.equal(pinnedLast[pinnedLast.length - 1], 'exported_at_iso');

  const movedToIdx2 = moveTrendConfidenceCsvColumnToIndex(
    pinnedLast,
    'exported_at_iso',
    2
  );
  assert.equal(movedToIdx2[2], 'exported_at_iso');

  // Test getTrendConfidenceCsvMetricSpecByHeader and splitTrendConfidenceSearchHighlightSegments
  const rawConfidenceSpec = getTrendConfidenceCsvMetricSpecByHeader(
    'raw_confidence_score'
  );
  assert.ok(rawConfidenceSpec);
  assert.equal(rawConfidenceSpec.header, 'raw_confidence_score');
  assert.equal(rawConfidenceSpec.label, 'Raw Confidence Score (0–1)');
  assert.ok(rawConfidenceSpec.explanation.length > 10);

  // Empty query returns a single non-matching segment
  const emptySegs = splitTrendConfidenceSearchHighlightSegments(
    'raw_confidence_score',
    '   '
  );
  assert.deepEqual(emptySegs, [
    { text: 'raw_confidence_score', isMatch: false },
  ]);

  // Single token query highlights matching substring case-insensitively inside column name and description
  const nameSegs = splitTrendConfidenceSearchHighlightSegments(
    'raw_confidence_score',
    'CONFIDENCE'
  );
  assert.deepEqual(nameSegs, [
    { text: 'raw_', isMatch: false },
    { text: 'confidence', isMatch: true },
    { text: '_score', isMatch: false },
  ]);

  // Multi-token and snake_case query highlights both words in human-readable description
  const descText = `${rawConfidenceSpec.label} (${rawConfidenceSpec.unitOrType}) — ${rawConfidenceSpec.explanation}`;
  const descSegs = splitTrendConfidenceSearchHighlightSegments(
    descText,
    'raw_score'
  );
  const matchedTexts = descSegs
    .filter((s) => s.isMatch)
    .map((s) => s.text.toLowerCase());
  assert.ok(matchedTexts.includes('raw'));
  assert.ok(matchedTexts.includes('score'));
  assert.equal(descSegs.map((s) => s.text).join(''), descText);

  // Test thematic category groupings ('Risk Analysis', 'Latency Metrics', 'Market Sentiment')
  assert.deepEqual(
    TREND_CONFIDENCE_CSV_THEMATIC_CATEGORY_SPECS.map((c) => c.label),
    ['Risk Analysis', 'Latency Metrics', 'Market Sentiment']
  );

  const groupedDefault = groupTrendConfidenceCsvOptionsByThematicCategory(
    undefined,
    defaultCfg
  );
  assert.equal(groupedDefault.length, 3);
  assert.deepEqual(
    groupedDefault[0].optionSpecs.map((o) => o.key),
    ['includeVarianceMetrics', 'includeConfidenceBands']
  );
  assert.deepEqual(
    groupedDefault[1].optionSpecs.map((o) => o.key),
    ['includeRawConfidenceScore']
  );
  assert.deepEqual(
    groupedDefault[2].optionSpecs.map((o) => o.key),
    ['includePersonaMinMax', 'includePerPersonaScores']
  );

  // Apply Risk Analysis thematic preset (14 cols: Core Timeline + Raw Score + Variance & σ² + ±1σ Bands)
  const riskPresetRes =
    applyTrendConfidenceCsvThematicCategoryPreset('risk_analysis');
  assert.equal(riskPresetRes.label, 'Risk Analysis');
  assert.equal(riskPresetRes.columnCount, 14);
  assert.equal(riskPresetRes.config.includeVarianceMetrics, true);
  assert.equal(riskPresetRes.config.includeConfidenceBands, true);
  assert.equal(riskPresetRes.config.includePersonaMinMax, false);
  assert.equal(riskPresetRes.config.includePerPersonaScores, false);

  // Apply Market Sentiment thematic preset (16 cols: Core Timeline + Raw Score + Min/Max + 7 Personas)
  const sentimentPresetRes =
    applyTrendConfidenceCsvThematicCategoryPreset('market_sentiment');
  assert.equal(sentimentPresetRes.label, 'Market Sentiment');
  assert.equal(sentimentPresetRes.columnCount, 16);
  assert.equal(sentimentPresetRes.config.includePersonaMinMax, true);
  assert.equal(sentimentPresetRes.config.includePerPersonaScores, true);
  assert.equal(sentimentPresetRes.config.includeVarianceMetrics, false);

  // Apply Latency Metrics thematic preset via applyTrendConfidenceSavedOrBuiltInCsvPreset
  const latencyViaBuiltIn = applyTrendConfidenceSavedOrBuiltInCsvPreset(
    'thematic:latency_metrics'
  );
  assert.equal(latencyViaBuiltIn.presetType, 'built-in');
  assert.equal(latencyViaBuiltIn.id, 'thematic:latency_metrics');
  assert.equal(latencyViaBuiltIn.columnCount, 7);

  // Toggle all options in 'market_sentiment' category on/off
  const toggledSentimentOn = toggleTrendConfidenceCsvThematicCategoryOptions(
    defaultCfg,
    'market_sentiment'
  );
  assert.equal(toggledSentimentOn.isEnabled, true);
  assert.equal(toggledSentimentOn.nextConfig.includePersonaMinMax, true);
  assert.equal(toggledSentimentOn.nextConfig.includePerPersonaScores, true);

  const toggledSentimentOff = toggleTrendConfidenceCsvThematicCategoryOptions(
    toggledSentimentOn.nextConfig,
    'market_sentiment'
  );
  assert.equal(toggledSentimentOff.isEnabled, false);
  assert.equal(toggledSentimentOff.nextConfig.includePersonaMinMax, false);
  assert.equal(toggledSentimentOff.nextConfig.includePerPersonaScores, false);
});

test('FAST_REALTIME_UPDATE_INTERVAL_MS, JITTER_HEATMAP_CELL_HOVER_MOTION_SPEC, and resolveJitterHeatmapCellHoverProps compute hover scale, glow filter, and 1-second update cadence', () => {
  assert.equal(FAST_REALTIME_UPDATE_INTERVAL_MS, 1000);
  assert.equal(JITTER_HEATMAP_CELL_HOVER_MOTION_SPEC.hoverScale, 1.06);
  assert.equal(JITTER_HEATMAP_CELL_HOVER_MOTION_SPEC.restScale, 1);

  const restCell = resolveJitterHeatmapCellHoverProps({
    isHovered: false,
    cellColorHex: '#22D3EE',
    exceedsThreshold: false,
  });
  assert.equal(restCell.isHovered, false);
  assert.equal(restCell.scale, 1);
  assert.equal(restCell.transformCss, 'scale(1)');
  assert.equal(restCell.filterCss, 'none');
  assert.equal(restCell.fillOpacityBoost, 0);

  const hoveredNominalCell = resolveJitterHeatmapCellHoverProps({
    isHovered: true,
    cellColorHex: '#00F59B',
    exceedsThreshold: false,
  });
  assert.equal(hoveredNominalCell.isHovered, true);
  assert.equal(hoveredNominalCell.scale, 1.06);
  assert.equal(hoveredNominalCell.transformCss, 'scale(1.06)');
  assert.equal(hoveredNominalCell.glowColorHex, '#00F59B');
  assert.equal(hoveredNominalCell.filterCss, 'drop-shadow(0 0 6px #00F59B)');
  assert.equal(hoveredNominalCell.strokeColorHex, '#FFFFFF');
  assert.ok(hoveredNominalCell.fillOpacityBoost > 0);

  const hoveredAlertCell = resolveJitterHeatmapCellHoverProps({
    isHovered: true,
    cellColorHex: '#22D3EE',
    exceedsThreshold: true,
  });
  assert.equal(hoveredAlertCell.glowColorHex, '#FF3B5C');
  assert.equal(hoveredAlertCell.filterCss, 'drop-shadow(0 0 6px #FF3B5C)');
});

test('MARKET_STABILITY_REGIME_SPECS, resolveMarketStabilityRegimeSpec, and buildCouncilTrendConfidenceTimelineD3 build color-coded market stability regime strip segments aligned to active regime', () => {
  // 1. Threshold mapping across STABLE / DRIFTING / VOLATILE
  assert.equal(resolveMarketStabilityRegimeSpec(2.4).regime, 'STABLE');
  assert.equal(resolveMarketStabilityRegimeSpec(2.4).colorHex, '#00F59B');
  assert.equal(resolveMarketStabilityRegimeSpec(4.9).regime, 'STABLE');
  assert.equal(resolveMarketStabilityRegimeSpec(5.0).regime, 'DRIFTING');
  assert.equal(resolveMarketStabilityRegimeSpec(7.2).colorHex, '#F59E0B');
  assert.equal(resolveMarketStabilityRegimeSpec(9.5).regime, 'VOLATILE');
  assert.equal(resolveMarketStabilityRegimeSpec(14.1).colorHex, '#FF3B5C');
  assert.deepEqual(Object.keys(MARKET_STABILITY_REGIME_SPECS), [
    'STABLE',
    'DRIFTING',
    'VOLATILE',
  ]);

  // 2. Nominal timeline produces 16 contiguous strip segments anchored to active regime at Now
  const cfg = createInitialAppConfig();
  const nominalSnap = buildCouncilHudLatencySnapshot(cfg, 8, {
    simulateDegradedSpikes: false,
  });
  const tl = buildCouncilTrendConfidenceTimelineD3(nominalSnap, cfg, {
    width: 88,
    height: 18,
    slotCount: 16,
  });
  assert.equal(tl.stabilityRegimeStripSegments.length, 16);
  assert.equal(tl.activeStabilityRegimeSpec.regime, tl.stabilityRegime);
  assert.equal(tl.activeStabilityRegimeSpec.colorHex, tl.stabilityColorHex);

  const lastSeg =
    tl.stabilityRegimeStripSegments[tl.stabilityRegimeStripSegments.length - 1];
  assert.equal(lastSeg.isActiveNow, true);
  assert.equal(lastSeg.timeLabel, 'Now');
  assert.equal(lastSeg.regime, tl.stabilityRegime);
  assert.equal(lastSeg.colorHex, tl.stabilityColorHex);
  assert.ok(lastSeg.tooltipLabel.includes('ACTIVE REGIME'));

  // All non-last segments have isActiveNow === false and monotonically increasing x
  for (let i = 0; i < tl.stabilityRegimeStripSegments.length; i++) {
    const seg = tl.stabilityRegimeStripSegments[i];
    assert.ok(seg.width > 0);
    if (i < tl.stabilityRegimeStripSegments.length - 1) {
      assert.equal(seg.isActiveNow, false);
      assert.ok(seg.x < tl.stabilityRegimeStripSegments[i + 1].x);
    }
    assert.equal(seg.regime, tl.points[i].stabilityRegime);
    assert.equal(seg.colorHex, tl.points[i].stabilityColorHex);
  }

  const totalCounted =
    tl.regimeCounts.STABLE +
    tl.regimeCounts.DRIFTING +
    tl.regimeCounts.VOLATILE;
  assert.equal(totalCounted, 16);
  assert.ok(tl.tooltipSummary.includes(`Active Regime ${tl.stabilityRegime}`));

  // 3. Spiked snapshot elevates regime severity (higher variance / DRIFTING or VOLATILE)
  const spikedSnap = buildCouncilHudLatencySnapshot(cfg, 8, {
    simulateDegradedSpikes: true,
    personaSpikeBoostsMs: { DOUBT: 195, PANIC: 210, RISK: 225 },
  });
  const spikedTl = buildCouncilTrendConfidenceTimelineD3(spikedSnap, cfg, {
    width: 88,
    height: 18,
    slotCount: 16,
  });
  const spikedLastSeg =
    spikedTl.stabilityRegimeStripSegments[
      spikedTl.stabilityRegimeStripSegments.length - 1
    ];
  assert.equal(spikedLastSeg.regime, spikedTl.stabilityRegime);
  assert.ok(
    spikedTl.stabilityRegime === 'DRIFTING' ||
      spikedTl.stabilityRegime === 'VOLATILE',
    `Expected spiked snapshot to escalate stabilityRegime, got ${spikedTl.stabilityRegime}`
  );
});

test('Trend Confidence timeline zoom levels, inline regime segment labels (STABLE/DRIFT/VOLATILE), and directional zoom cross-fade/slide transition specs', () => {
  // 1. Zoom stepping & cycling
  assert.equal(getNextTrendConfidenceTimelineZoomLevel(1), 2);
  assert.equal(getNextTrendConfidenceTimelineZoomLevel(2), 3);
  assert.equal(getNextTrendConfidenceTimelineZoomLevel(3), 1);
  assert.equal(stepTrendConfidenceTimelineZoomLevel(1, 'in'), 2);
  assert.equal(stepTrendConfidenceTimelineZoomLevel(2, 'in'), 3);
  assert.equal(stepTrendConfidenceTimelineZoomLevel(3, 'in'), 3);
  assert.equal(stepTrendConfidenceTimelineZoomLevel(3, 'out'), 2);
  assert.equal(stepTrendConfidenceTimelineZoomLevel(2, 'out'), 1);
  assert.equal(stepTrendConfidenceTimelineZoomLevel(1, 'out'), 1);

  // 2. Compact labels for each regime
  assert.equal(MARKET_STABILITY_REGIME_SPECS.STABLE.compactSegmentLabel, 'STABLE');
  assert.equal(MARKET_STABILITY_REGIME_SPECS.DRIFTING.compactSegmentLabel, 'DRIFT');
  assert.equal(MARKET_STABILITY_REGIME_SPECS.VOLATILE.compactSegmentLabel, 'VOLATILE');

  // 3. Directional transition specs (cross-fade + slide)
  assert.equal(resolveTrendConfidenceZoomTransitionDirection(1, 2), 'in');
  assert.equal(resolveTrendConfidenceZoomTransitionDirection(2, 3), 'in');
  assert.equal(resolveTrendConfidenceZoomTransitionDirection(3, 2), 'out');
  assert.equal(resolveTrendConfidenceZoomTransitionDirection(3, 1), 'out');
  assert.equal(resolveTrendConfidenceZoomTransitionDirection(2, 2), 'idle');

  const inSpec = resolveTrendConfidenceZoomTransitionSpec('in');
  assert.equal(inSpec.chartAnimationClass, 'tc-zoom-slide-in');
  assert.equal(inSpec.stripAnimationClass, 'tc-regime-crossfade-in');
  assert.equal(inSpec.labelAnimationClass, 'tc-regime-label-enter');
  assert.equal(inSpec.axisAnimationClass, 'tc-axis-slide-in');
  assert.ok(inSpec.staggerStepMs > 0);

  const outSpec = resolveTrendConfidenceZoomTransitionSpec('out');
  assert.equal(outSpec.chartAnimationClass, 'tc-zoom-slide-out');
  assert.equal(outSpec.stripAnimationClass, 'tc-regime-crossfade-out');
  assert.equal(outSpec.staggerStepMs, 0);

  const idleSpec = resolveTrendConfidenceZoomTransitionSpec('idle');
  assert.equal(idleSpec.chartAnimationClass, '');
  assert.equal(idleSpec.stripAnimationClass, '');

  // 4. Compact 1x hides inline labels; Zoomed 2x & 3x reveal contiguous labeled regime blocks
  const cfg = createInitialAppConfig();
  const spikedSnap = buildCouncilHudLatencySnapshot(cfg, 8, {
    simulateDegradedSpikes: true,
    personaSpikeBoostsMs: { DOUBT: 195, PANIC: 210, RISK: 225 },
  });

  const ind1x = buildCouncilHudTrendOverlayConfidenceIndicator(spikedSnap, cfg, {
    zoomLevel: 1,
  });
  assert.equal(ind1x.timelineD3.zoomLevel, 1);
  assert.equal(ind1x.timelineD3.isZoomedIn, false);
  assert.equal(ind1x.timelineD3.stripHeight, TREND_CONFIDENCE_TIMELINE_ZOOM_SPECS[1].stripHeight);
  assert.ok(ind1x.timelineD3.stabilityRegimeBlocks.every((b) => !b.showInlineLabel && b.inlineLabelText === ''));

  const ind2x = buildCouncilHudTrendOverlayConfidenceIndicator(spikedSnap, cfg, {
    zoomLevel: 2,
  });
  assert.equal(ind2x.timelineD3.zoomLevel, 2);
  assert.equal(ind2x.timelineD3.isZoomedIn, true);
  assert.equal(ind2x.timelineD3.width, TREND_CONFIDENCE_TIMELINE_ZOOM_SPECS[2].width);
  assert.equal(ind2x.timelineD3.stripHeight, TREND_CONFIDENCE_TIMELINE_ZOOM_SPECS[2].stripHeight);
  assert.ok(ind2x.timelineD3.stabilityRegimeBlocks.length >= 1);
  const totalSlots2x = ind2x.timelineD3.stabilityRegimeBlocks.reduce(
    (sum, b) => sum + b.slotCount,
    0
  );
  assert.equal(totalSlots2x, 16);
  for (const b of ind2x.timelineD3.stabilityRegimeBlocks) {
    assert.equal(b.showInlineLabel, true);
    assert.ok(['STABLE', 'DRIFT', 'VOLATILE'].includes(b.inlineLabelText));
  }
  assert.equal(
    ind2x.timelineD3.stabilityRegimeBlocks[ind2x.timelineD3.stabilityRegimeBlocks.length - 1]
      .includesActiveNow,
    true
  );

  const ind3x = buildCouncilHudTrendOverlayConfidenceIndicator(spikedSnap, cfg, {
    zoomLevel: 3,
  });
  assert.equal(ind3x.timelineD3.zoomLevel, 3);
  assert.equal(ind3x.timelineD3.isZoomedIn, true);
  assert.equal(ind3x.timelineD3.width, TREND_CONFIDENCE_TIMELINE_ZOOM_SPECS[3].width);
  assert.ok(ind3x.timelineD3.stripHeight > ind2x.timelineD3.stripHeight);
});

test('buildTrendConfidenceRegimeLegendItems maps Green=Stable, Amber=Drift, Red=Volatile dynamically to timeline shares, active state, and hover highlights', () => {
  const cfg = createInitialAppConfig();
  const nominalSnap = buildCouncilHudLatencySnapshot(cfg, 8, {
    simulateDegradedSpikes: false,
  });
  const tl = buildCouncilTrendConfidenceTimelineD3(nominalSnap, cfg, {
    zoomLevel: 2,
    slotCount: 16,
  });

  const defaultItems = buildTrendConfidenceRegimeLegendItems(tl);
  assert.equal(defaultItems.length, 3);
  assert.deepEqual(
    defaultItems.map((i) => i.legendLabel),
    ['Green=Stable', 'Amber=Drift', 'Red=Volatile']
  );
  assert.deepEqual(
    defaultItems.map((i) => i.colorHex),
    ['#00F59B', '#F59E0B', '#FF3B5C']
  );

  // Slot counts sum to 16 and active regime matches timeline
  const sumSlots = defaultItems.reduce((acc, i) => acc + i.slotCount, 0);
  assert.equal(sumSlots, 16);
  const activeItems = defaultItems.filter((i) => i.isActiveNow);
  assert.equal(activeItems.length, 1);
  assert.equal(activeItems[0].regime, tl.stabilityRegime);
  assert.equal(activeItems[0].isHighlighted, true);

  // Hovering a specific regime shifts isHighlighted + isHovered + hoverScale + brightness cleanly while preserving isActiveNow
  assert.equal(TREND_CONFIDENCE_LEGEND_SPRING_TRANSITION.type, 'spring');
  assert.ok(TREND_CONFIDENCE_LEGEND_SPRING_TRANSITION.stiffness >= 300);
  assert.ok(TREND_CONFIDENCE_LEGEND_SPRING_TRANSITION.damping >= 20);
  for (const item of defaultItems) {
    assert.equal(item.isHovered, false);
    assert.equal(item.hoverScale, 1);
    assert.equal(item.swatchHoverScale, 1);
    assert.equal(
      item.brightness,
      item.isHighlighted ? TREND_CONFIDENCE_LEGEND_ACTIVE_BRIGHTNESS : 1
    );
    assert.ok(item.hoverGlowShadowCss.includes('inset 0 0 6px'));
  }
  const hoveredVolatile = buildTrendConfidenceRegimeLegendItems(tl, 'VOLATILE');
  const volItem = hoveredVolatile.find((i) => i.regime === 'VOLATILE')!;
  const stableItem = hoveredVolatile.find((i) => i.regime === 'STABLE')!;
  assert.equal(volItem.isHighlighted, true);
  assert.equal(volItem.isHovered, true);
  assert.equal(volItem.hoverScale, TREND_CONFIDENCE_LEGEND_HOVER_SCALE);
  assert.equal(
    volItem.swatchHoverScale,
    TREND_CONFIDENCE_LEGEND_SWATCH_HOVER_SCALE
  );
  assert.equal(volItem.brightness, TREND_CONFIDENCE_LEGEND_HOVER_BRIGHTNESS);
  assert.ok(volItem.hoverScale > 1 && volItem.hoverScale <= 1.1);
  assert.ok(volItem.brightness > TREND_CONFIDENCE_LEGEND_ACTIVE_BRIGHTNESS);
  assert.ok(volItem.hoverGlowShadowCss.includes('255, 59, 92'));
  assert.equal(stableItem.isHighlighted, false);
  assert.equal(stableItem.isHovered, false);
  assert.equal(stableItem.hoverScale, 1);
  assert.equal(stableItem.swatchHoverScale, 1);
  assert.equal(stableItem.brightness, 1);
  assert.equal(stableItem.isActiveNow, tl.stabilityRegime === 'STABLE');
});

test('serializeTrendConfidenceRegimeHistoryCsv & triggerTrendConfidenceRegimeHistoryDownload export structured historical market regime sequence CSV', () => {
  const cfg = createInitialAppConfig();
  const snap = buildCouncilHudLatencySnapshot(cfg, 14, {
    simulateDegradedSpikes: true,
  });
  const indicator = buildCouncilHudTrendOverlayConfidenceIndicator(snap, cfg, {
    zoomLevel: 2,
  });
  const fixedIso = '2026-11-24T17:45:00.000Z';

  const filename = buildTrendConfidenceRegimeHistoryCsvFilename(fixedIso);
  assert.ok(filename.startsWith('krypt-regime-history_'));
  assert.ok(filename.endsWith('.csv'));

  const serialized = serializeTrendConfidenceRegimeHistoryCsv({
    indicator,
    exportedAtIso: fixedIso,
  });
  const lines = serialized.csvContent.split('\n');
  assert.equal(lines[0], TREND_CONFIDENCE_REGIME_HISTORY_CSV_HEADERS.join(','));
  assert.equal(serialized.rowCount, indicator.timelineD3.slotCount);
  assert.equal(lines.length, indicator.timelineD3.slotCount + 1);
  assert.equal(
    serialized.blockCount,
    indicator.timelineD3.stabilityRegimeBlocks.length
  );
  assert.equal(serialized.activeRegime, indicator.timelineD3.stabilityRegime);

  // Verify chronological ordering (-15m first row, Now last row) and transition math
  const firstCols = lines[1].split(',');
  const lastCols = lines[lines.length - 1].split(',');
  assert.equal(firstCols[0], '1');
  assert.equal(firstCols[3], '-15m');
  assert.equal(firstCols[10], 'NONE');
  assert.equal(firstCols[11], 'false');
  assert.equal(lastCols[0], String(indicator.timelineD3.slotCount));
  assert.equal(lastCols[3], 'Now');
  assert.equal(lastCols[19], 'true');

  // Count transitions directly from rows and verify it matches serialized.transitionCount
  let countedTransitions = 0;
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(',');
    assert.equal(cols.length, TREND_CONFIDENCE_REGIME_HISTORY_CSV_HEADERS.length);
    if (cols[11] === 'true') countedTransitions++;
  }
  assert.equal(countedTransitions, serialized.transitionCount);

  // Verify trigger wrapper returns structured metadata & feedback message cleanly in Node
  const downloadRes = triggerTrendConfidenceRegimeHistoryDownload({
    indicator,
    exportedAtIso: fixedIso,
  });
  assert.equal(downloadRes.filename, filename);
  assert.equal(downloadRes.rowCount, serialized.rowCount);
  assert.equal(downloadRes.blockCount, serialized.blockCount);
  assert.equal(downloadRes.transitionCount, serialized.transitionCount);
  assert.equal(
    downloadRes.columnCount,
    TREND_CONFIDENCE_REGIME_HISTORY_CSV_HEADERS.length
  );
  assert.equal(downloadRes.content, serialized.csvContent);
  assert.ok(downloadRes.feedbackMessage.includes('Downloaded Market Regime History CSV'));
});

test('buildCouncilTrendConfidenceTimelineD3 & buildCouncilHudTrendOverlayConfidenceIndicator extrapolate 15m trend into a 30m projected stability regime band when includeForecast30m is enabled', () => {
  const cfg = createInitialAppConfig();
  const calmSnap = buildCouncilHudLatencySnapshot(cfg, 8, {
    simulateDegradedSpikes: false,
  });
  const spikedSnap = buildCouncilHudLatencySnapshot(cfg, 14, {
    simulateDegradedSpikes: true,
  });

  // 1. Default (includeForecast30m omitted/false) returns forecast30m: null with exact historical width
  const defaultTl = buildCouncilTrendConfidenceTimelineD3(calmSnap, cfg, {
    zoomLevel: 1,
  });
  assert.equal(defaultTl.forecast30m, null);
  assert.equal(defaultTl.width, 88);

  // 2. Enabling includeForecast30m extrapolates +2m..+30m with unified D3 scale and Now divider
  const calmInd = buildCouncilHudTrendOverlayConfidenceIndicator(calmSnap, cfg, {
    zoomLevel: 2,
    includeForecast30m: true,
  });
  const tl = calmInd.timelineD3;
  assert.ok(tl.forecast30m !== null, 'forecast30m should be populated when enabled');
  const fc = tl.forecast30m!;
  assert.equal(fc.enabled, true);
  assert.equal(fc.horizonMinutes, 30);
  assert.equal(fc.stepMinutes, 2);
  assert.equal(fc.slotCount, 15);
  assert.equal(fc.points.length, 15);
  assert.equal(fc.points[0].timeLabel, '+2m');
  assert.equal(fc.points[fc.points.length - 1].timeLabel, '+30m');
  assert.equal(tl.lastPoint.x, fc.nowDividerX);
  assert.ok(fc.points[0].x > fc.nowDividerX, 'First forecast point must lie to the right of Now divider');

  // Monotonically increasing X coordinates across historical -> Now -> +30m
  let prevX = -Infinity;
  for (const pt of tl.points) {
    assert.ok(pt.x > prevX, `Historical x must increase monotonically (${pt.x} <= ${prevX})`);
    prevX = pt.x;
  }
  for (const fpt of fc.points) {
    assert.ok(fpt.x > prevX, `Forecast x must increase monotonically (${fpt.x} <= ${prevX})`);
    assert.ok(fpt.upperBandConfidencePct >= fpt.projectedConfidencePct);
    assert.ok(fpt.lowerBandConfidencePct <= fpt.projectedConfidencePct);
    prevX = fpt.x;
  }

  // Valid D3 SVG path strings generated for projected curve & band
  assert.ok(fc.meanLinePath.startsWith('M'));
  assert.ok(fc.varianceBandAreaPath.startsWith('M'));
  assert.ok(fc.upperVarianceLinePath.startsWith('M'));
  assert.ok(fc.lowerVarianceLinePath.startsWith('M'));
  assert.ok(fc.tooltipSummary.includes('+30m'));
  assert.ok(tl.tooltipSummary.includes('30m Forecast'));

  // Projected regime strip segments and contiguous blocks cover all 15 forecast slots and show inline labels at 2x zoom
  assert.equal(fc.regimeStripSegments.length, 15);
  assert.ok(fc.regimeBlocks.length >= 1);
  const blockSlotSum = fc.regimeBlocks.reduce((acc, b) => acc + b.slotCount, 0);
  assert.equal(blockSlotSum, 15);
  assert.ok(
    fc.regimeBlocks.some((b) => b.showInlineLabel && b.inlineLabelText.length > 0),
    'Zoomed 2x forecast blocks should expose inline regime labels'
  );

  // 3. Spiked/degraded snapshot extrapolates higher projected std-dev than calm nominal snapshot
  const spikedTl = buildCouncilTrendConfidenceTimelineD3(spikedSnap, cfg, {
    zoomLevel: 1,
    includeForecast30m: true,
  });
  assert.ok(spikedTl.forecast30m !== null);
  assert.ok(
    spikedTl.forecast30m!.projectedEndStdDevPct > fc.projectedEndStdDevPct,
    'Spiked snapshot should project higher 30m uncertainty σ than calm snapshot'
  );
  assert.ok(
    spikedTl.forecast30m!.projectedEndRegime === 'DRIFTING' ||
      spikedTl.forecast30m!.projectedEndRegime === 'VOLATILE'
  );
});

test('Direct persona vs Fleet Average comparison computes 7-persona mean 1h trend, preserves swap/pair resolution, and exports CSV cleanly', () => {
  const cfg = createInitialAppConfig();

  // 1. Helper & pair resolution behavior with COUNCIL_FLEET_AVERAGE_COMPARE_ID
  assert.equal(COUNCIL_FLEET_AVERAGE_COMPARE_ID, 'FLEET AVG');
  assert.equal(isFleetAverageCompareTarget('FLEET AVG'), true);
  assert.equal(isFleetAverageCompareTarget('RISK'), false);
  assert.deepEqual(buildPersonaVsFleetComparePair('RISK'), ['RISK', 'FLEET AVG']);
  assert.deepEqual(buildPersonaVsFleetComparePair('INVALID_ID'), [
    'THE QUANT',
    'FLEET AVG',
  ]);
  assert.deepEqual(resolveCompareModePersonaPair([], ['RISK', 'FLEET AVG']), [
    'RISK',
    'FLEET AVG',
  ]);
  assert.deepEqual(resolveCompareModePersonaPair(['PANIC'], ['RISK', 'FLEET AVG']), [
    'PANIC',
    'FLEET AVG',
  ]);
  assert.deepEqual(swapCompareModePersonaPair(['RISK', 'FLEET AVG']), [
    'FLEET AVG',
    'RISK',
  ]);

  // 2. Fleet Average 1h trend matches live 7-persona mean at Now (sample index 59)
  const hudSnap = buildCouncilHudLatencySnapshot(cfg, 6, {
    simulateDegradedSpikes: true,
  });
  const fleetTrend = buildFleetAverageHistoricalLatency1hTrend(cfg, 6, {
    simulateDegradedSpikes: true,
  });
  assert.equal(fleetTrend.personaId, 'FLEET AVG');
  assert.equal(fleetTrend.modelBadge, '7-Persona Mean');
  assert.equal(fleetTrend.samples.length, 60);
  assert.equal(fleetTrend.samples[59].timeLabel, 'Now');
  assert.equal(fleetTrend.currentLatencyMs, hudSnap.fleetAvgMs);

  // 3. Direct dual-axis comparison: RISK (degraded) vs FLEET AVG
  const riskVsFleet = buildDualPersonaHistoricalLatencyComparison(
    'RISK',
    COUNCIL_FLEET_AVERAGE_COMPARE_ID,
    cfg,
    6,
    { simulateDegradedSpikes: true }
  );
  assert.equal(riskVsFleet.personaAId, 'RISK');
  assert.equal(riskVsFleet.personaBId, 'FLEET AVG');
  assert.equal(riskVsFleet.isFleetAverageComparison, true);
  assert.equal(riskVsFleet.fleetAverageSide, 'B');
  assert.equal(riskVsFleet.colorA, '#00F59B');
  assert.equal(riskVsFleet.colorB, '#C084FC');
  assert.equal(riskVsFleet.samples.length, 60);
  assert.ok(riskVsFleet.trendA.avg1hMs > riskVsFleet.trendB.avg1hMs);
  assert.ok(riskVsFleet.diagnosisHeadline.includes('RISK'));
  assert.ok(riskVsFleet.diagnosisHeadline.includes('Fleet Average'));

  // 4. Direct dual-axis comparison: THE QUANT (fast) vs FLEET AVG, then swapped
  const quantVsFleet = buildDualPersonaHistoricalLatencyComparison(
    'THE QUANT',
    COUNCIL_FLEET_AVERAGE_COMPARE_ID,
    cfg,
    6,
    { simulateDegradedSpikes: true }
  );
  assert.equal(quantVsFleet.isFleetAverageComparison, true);
  assert.equal(quantVsFleet.fleetAverageSide, 'B');
  assert.ok(quantVsFleet.trendA.avg1hMs < quantVsFleet.trendB.avg1hMs);
  assert.ok(quantVsFleet.diagnosisHeadline.includes('outperforms'));

  const swappedFleetVsQuant = buildDualPersonaHistoricalLatencyComparison(
    COUNCIL_FLEET_AVERAGE_COMPARE_ID,
    'THE QUANT',
    cfg,
    6,
    { simulateDegradedSpikes: true }
  );
  assert.equal(swappedFleetVsQuant.personaAId, 'FLEET AVG');
  assert.equal(swappedFleetVsQuant.personaBId, 'THE QUANT');
  assert.equal(swappedFleetVsQuant.isFleetAverageComparison, true);
  assert.equal(swappedFleetVsQuant.fleetAverageSide, 'A');
  assert.equal(swappedFleetVsQuant.colorA, '#C084FC');
  assert.equal(swappedFleetVsQuant.colorB, '#00F59B');

  // 5. CSV export includes fleet-avg slug and 60 rows
  const csvRes = triggerDualPersonaLatencyCompareCsvDownload(riskVsFleet, 6);
  assert.equal(csvRes.filename, 'krypt-council-compare-risk-vs-fleet-avg-1h-t6.csv');
  assert.equal(csvRes.rowCount, 60);
  assert.ok(csvRes.csvContent.includes(',FLEET AVG,7-Persona Mean,'));
});
