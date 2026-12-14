import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCouncilHudLatencySnapshot,
  buildCouncilTrendConfidenceTimelineD3,
  CouncilTrendConfidenceTimelineD3,
  createInitialAppConfig,
  MARKET_STABILITY_REGIME_SPECS,
} from '../simulation/engine';
import {
  buildMarketStabilityRegimeProgressionD3Model,
  evaluateLiveStableToVolatileTransition,
  REGIME_DRIFT_MAX_STDDEV_PCT,
  REGIME_STABLE_MAX_STDDEV_PCT,
} from './marketStabilityRegimeProgression';

test('builds historical regime progression D3 paths, swimlanes, and 100% share breakdown without forecast', () => {
  const cfg = createInitialAppConfig();
  const snapshot = buildCouncilHudLatencySnapshot(cfg, 4, {
    simulateDegradedSpikes: false,
  });
  const timelineD3 = buildCouncilTrendConfidenceTimelineD3(snapshot, cfg, {
    zoomLevel: 1,
    includeForecast30m: false,
  });

  const model = buildMarketStabilityRegimeProgressionD3Model({
    timelineD3,
    svgWidth: 820,
    svgHeight: 156,
  });

  assert.equal(model.hasForecast30m, false);
  assert.equal(model.historicalPoints.length, timelineD3.points.length);
  assert.equal(model.forecastPoints.length, 0);
  assert.equal(model.swimlanes.length, 3);
  assert.ok(model.historicalVolatilityLinePath.startsWith('M'));
  assert.ok(model.historicalVolatilityAreaPath.startsWith('M'));
  assert.ok(model.historicalRegimeStepPath.startsWith('M'));
  assert.equal(model.forecastVolatilityLinePath, '');
  assert.equal(model.nowDividerX, model.plotRight);
  assert.ok(model.thresholdVolatileY < model.thresholdStableY);

  const shareTotal = model.regimeShares.reduce(
    (acc, item) => acc + item.historicalSharePct,
    0
  );
  assert.equal(shareTotal, 100);
  assert.ok(model.historicalBlocks.length >= 1);
  assert.equal(
    model.historicalBlocks.reduce((acc, b) => acc + b.slotCount, 0),
    timelineD3.points.length
  );
});

test('splits X-axis at Now and generates anchored +30m forecast paths when Forecast Market Regime is enabled', () => {
  const cfg = createInitialAppConfig();
  const snapshot = buildCouncilHudLatencySnapshot(cfg, 12, {
    simulateDegradedSpikes: true,
  });
  const timelineD3 = buildCouncilTrendConfidenceTimelineD3(snapshot, cfg, {
    zoomLevel: 2,
    includeForecast30m: true,
  });

  const model = buildMarketStabilityRegimeProgressionD3Model({
    timelineD3,
    svgWidth: 920,
    svgHeight: 160,
  });

  assert.equal(model.hasForecast30m, true);
  assert.ok(model.nowDividerX < model.plotRight);
  assert.ok(model.nowDividerX > model.plotLeft);
  assert.equal(
    model.forecastPoints.length,
    timelineD3.forecast30m?.points.length
  );
  assert.ok(model.forecastVolatilityLinePath.startsWith('M'));
  assert.ok(model.forecastUncertaintyAreaPath.startsWith('M'));
  assert.ok(model.forecastRegimeStepPath.startsWith('M'));
  assert.ok(model.forecastBlocks.length >= 1);
  assert.ok(model.projectedEndRegime !== null);
  assert.ok(model.xAxisTicks.some((t) => t.label === '+30m'));
  assert.ok(model.xAxisTicks.some((t) => t.label === 'Now'));

  // Every forecast point must sit strictly to the right of the Now divider
  for (const pt of model.forecastPoints) {
    assert.ok(pt.x > model.nowDividerX);
    assert.ok(pt.upperStdDevPct >= pt.stdDevPct);
    assert.ok(pt.lowerStdDevPct <= pt.stdDevPct);
  }
});

test('detects escalating and stabilizing regime transitions accurately across synthetic volatility sequence', () => {
  const cfg = createInitialAppConfig();
  const snapshot = buildCouncilHudLatencySnapshot(cfg, 2);
  const baseTimeline = buildCouncilTrendConfidenceTimelineD3(snapshot, cfg, {
    includeForecast30m: false,
    slotCount: 8,
  });

  const syntheticStdSequence = [2.1, 3.4, 6.2, 7.8, 11.4, 10.2, 6.5, 3.2];
  const syntheticPoints = baseTimeline.points.map((pt, idx) => {
    const std = syntheticStdSequence[idx] ?? 3.0;
    const regime =
      std < REGIME_STABLE_MAX_STDDEV_PCT
        ? ('STABLE' as const)
        : std < REGIME_DRIFT_MAX_STDDEV_PCT
          ? ('DRIFTING' as const)
          : ('VOLATILE' as const);
    return {
      ...pt,
      localStdDevPct: std,
      stabilityRegime: regime,
      stabilityColorHex: MARKET_STABILITY_REGIME_SPECS[regime].colorHex,
    };
  });

  const syntheticTimeline: CouncilTrendConfidenceTimelineD3 = {
    ...baseTimeline,
    points: syntheticPoints,
    stabilityRegime: 'STABLE',
    activeStabilityRegimeSpec: MARKET_STABILITY_REGIME_SPECS.STABLE,
    historicalStdDevPct: 3.2,
  };

  const model = buildMarketStabilityRegimeProgressionD3Model({
    timelineD3: syntheticTimeline,
    svgWidth: 720,
    svgHeight: 156,
  });

  // Expected transitions: STABLE->DRIFTING (idx 2), DRIFTING->VOLATILE (idx 4), VOLATILE->DRIFTING (idx 6), DRIFTING->STABLE (idx 7)
  assert.equal(model.historicalTransitionCount, 4);
  assert.deepEqual(
    model.historicalTransitions.map((t) => ({
      from: t.fromRegime,
      to: t.toRegime,
      dir: t.direction,
    })),
    [
      { from: 'STABLE', to: 'DRIFTING', dir: 'escalating' },
      { from: 'DRIFTING', to: 'VOLATILE', dir: 'escalating' },
      { from: 'VOLATILE', to: 'DRIFTING', dir: 'stabilizing' },
      { from: 'DRIFTING', to: 'STABLE', dir: 'stabilizing' },
    ]
  );
  assert.equal(model.historicalBlocks.length, 5);
  assert.equal(model.peakHistoricalStdDevPct, 11.4);
  assert.equal(model.minHistoricalStdDevPct, 2.1);
  assert.ok(model.latestTransitionSummary.includes('DRIFT → STABLE'));
});

test('customizes X and Y axis tick frequencies cleanly across sparse, standard, and dense modes', () => {
  const cfg = createInitialAppConfig();
  const snapshot = buildCouncilHudLatencySnapshot(cfg, 8, {
    simulateDegradedSpikes: false,
  });
  const baseTimeline = buildCouncilTrendConfidenceTimelineD3(snapshot, cfg, {
    includeForecast30m: false,
  });
  const forecastTimeline = buildCouncilTrendConfidenceTimelineD3(snapshot, cfg, {
    includeForecast30m: true,
  });

  const sparseHist = buildMarketStabilityRegimeProgressionD3Model({
    timelineD3: baseTimeline,
    svgWidth: 840,
    displayOptions: { xTickFrequency: 'sparse', yTickFrequency: 'sparse' },
  });
  const standardHist = buildMarketStabilityRegimeProgressionD3Model({
    timelineD3: baseTimeline,
    svgWidth: 840,
    displayOptions: { xTickFrequency: 'standard', yTickFrequency: 'standard' },
  });
  const denseHist = buildMarketStabilityRegimeProgressionD3Model({
    timelineD3: baseTimeline,
    svgWidth: 840,
    displayOptions: { xTickFrequency: 'dense', yTickFrequency: 'dense' },
  });

  assert.ok(sparseHist.xAxisTicks.length < standardHist.xAxisTicks.length);
  assert.ok(standardHist.xAxisTicks.length < denseHist.xAxisTicks.length);
  assert.ok(sparseHist.yAxisTicks.length < standardHist.yAxisTicks.length);
  assert.ok(standardHist.yAxisTicks.length < denseHist.yAxisTicks.length);
  assert.ok(denseHist.yAxisTicks.some((t) => t.label === '5%'));
  assert.ok(denseHist.yAxisTicks.some((t) => t.label === '9.5%'));

  const sparseFc = buildMarketStabilityRegimeProgressionD3Model({
    timelineD3: forecastTimeline,
    svgWidth: 840,
    displayOptions: { xTickFrequency: 'sparse' },
  });
  const denseFc = buildMarketStabilityRegimeProgressionD3Model({
    timelineD3: forecastTimeline,
    svgWidth: 840,
    displayOptions: { xTickFrequency: 'dense' },
  });
  assert.ok(sparseFc.xAxisTicks.length < denseFc.xAxisTicks.length);
  assert.ok(denseFc.xAxisTicks.some((t) => t.label === '+6m'));
  assert.ok(denseFc.xAxisTicks.some((t) => t.label === '+30m'));
});

test('toggles horizontal and vertical grid lines cleanly via displayOptions', () => {
  const cfg = createInitialAppConfig();
  const snapshot = buildCouncilHudLatencySnapshot(cfg, 6);
  const timelineD3 = buildCouncilTrendConfidenceTimelineD3(snapshot, cfg, {
    includeForecast30m: true,
  });

  const allOn = buildMarketStabilityRegimeProgressionD3Model({
    timelineD3,
    svgWidth: 840,
    displayOptions: {
      showHorizontalGridLines: true,
      showVerticalGridLines: true,
      xTickFrequency: 'dense',
      yTickFrequency: 'dense',
    },
  });
  assert.ok(allOn.horizontalGridLines.length >= 4);
  assert.ok(allOn.verticalGridLines.length >= 4);

  const allOff = buildMarketStabilityRegimeProgressionD3Model({
    timelineD3,
    svgWidth: 840,
    displayOptions: {
      showHorizontalGridLines: false,
      showVerticalGridLines: false,
      xTickFrequency: 'dense',
      yTickFrequency: 'dense',
    },
  });
  assert.equal(allOff.horizontalGridLines.length, 0);
  assert.equal(allOff.verticalGridLines.length, 0);
});

test('triggers STABLE -> VOLATILE visual alert on direct historical jump and remains silent on stable or stabilizing sequences', () => {
  const cfg = createInitialAppConfig();
  const snapshot = buildCouncilHudLatencySnapshot(cfg, 3);
  const baseTimeline = buildCouncilTrendConfidenceTimelineD3(snapshot, cfg, {
    includeForecast30m: false,
    slotCount: 6,
  });

  const makeTimeline = (stdSeq: number[]): CouncilTrendConfidenceTimelineD3 => {
    const pts = baseTimeline.points.map((pt, idx) => {
      const std = stdSeq[idx] ?? 3.0;
      const regime =
        std < REGIME_STABLE_MAX_STDDEV_PCT
          ? ('STABLE' as const)
          : std < REGIME_DRIFT_MAX_STDDEV_PCT
            ? ('DRIFTING' as const)
            : ('VOLATILE' as const);
      return {
        ...pt,
        localStdDevPct: std,
        stabilityRegime: regime,
        stabilityColorHex: MARKET_STABILITY_REGIME_SPECS[regime].colorHex,
      };
    });
    const last = pts[pts.length - 1];
    return {
      ...baseTimeline,
      points: pts,
      stabilityRegime: last.stabilityRegime,
      activeStabilityRegimeSpec: MARKET_STABILITY_REGIME_SPECS[last.stabilityRegime],
      historicalStdDevPct: last.localStdDevPct,
    };
  };

  // 1. Direct STABLE (2.8%) -> VOLATILE (12.4%) jump triggers alert with exact coordinates and jump delta
  const directJumpModel = buildMarketStabilityRegimeProgressionD3Model({
    timelineD3: makeTimeline([2.4, 2.8, 12.4, 11.8, 10.9, 11.2]),
    svgWidth: 800,
  });
  assert.ok(directJumpModel.stableToVolatileAlert !== null);
  assert.equal(directJumpModel.stableToVolatileAlert?.source, 'historical_window');
  assert.equal(directJumpModel.stableToVolatileAlert?.fromRegime, 'STABLE');
  assert.equal(directJumpModel.stableToVolatileAlert?.toRegime, 'VOLATILE');
  assert.equal(directJumpModel.stableToVolatileAlert?.fromStdDevPct, 2.8);
  assert.equal(directJumpModel.stableToVolatileAlert?.toStdDevPct, 12.4);
  assert.equal(directJumpModel.stableToVolatileAlert?.stdDevJumpPct, 9.6);
  assert.ok(directJumpModel.stableToVolatileAlert?.x !== null);
  assert.ok(directJumpModel.stableToVolatileAlert?.y !== null);

  // 2. Escalated STABLE -> DRIFTING -> VOLATILE ending in active VOLATILE triggers alert
  const escalatedModel = buildMarketStabilityRegimeProgressionD3Model({
    timelineD3: makeTimeline([2.5, 3.1, 6.4, 8.2, 10.8, 11.5]),
    svgWidth: 800,
  });
  assert.ok(escalatedModel.stableToVolatileAlert !== null);
  assert.equal(escalatedModel.stableToVolatileAlert?.fromStdDevPct, 3.1);
  assert.equal(escalatedModel.stableToVolatileAlert?.toStdDevPct, 10.8);

  // 3. Purely STABLE sequence must NOT trigger an alert
  const calmModel = buildMarketStabilityRegimeProgressionD3Model({
    timelineD3: makeTimeline([2.0, 2.6, 3.1, 3.4, 2.9, 2.5]),
    svgWidth: 800,
  });
  assert.equal(calmModel.stableToVolatileAlert, null);

  // 4. Stabilizing VOLATILE -> STABLE sequence must NOT trigger an alert
  const calmingModel = buildMarketStabilityRegimeProgressionD3Model({
    timelineD3: makeTimeline([12.2, 11.1, 8.2, 6.1, 3.5, 2.7]),
    svgWidth: 800,
  });
  assert.equal(calmingModel.stableToVolatileAlert, null);
});

test('evaluateLiveStableToVolatileTransition arms on STABLE, fires once on VOLATILE, and re-arms after returning to STABLE', () => {
  // Step 1: Start in STABLE -> arms baseline, no alert
  const step1 = evaluateLiveStableToVolatileTransition({
    previousRegime: null,
    hadStableBaseline: false,
    lastStableStdDevPct: null,
    currentRegime: 'STABLE',
    currentStdDevPct: 3.4,
    currentTimeLabel: 'Now',
    currentSlotIndex: 14,
    currentX: 720,
    currentY: 98,
    triggerSequence: 1,
  });
  assert.equal(step1.triggeredAlert, null);
  assert.equal(step1.nextHadStableBaseline, true);
  assert.equal(step1.nextLastStableStdDevPct, 3.4);

  // Step 2: Transition to VOLATILE -> triggers live alert & disarms
  const step2 = evaluateLiveStableToVolatileTransition({
    previousRegime: 'STABLE',
    hadStableBaseline: step1.nextHadStableBaseline,
    lastStableStdDevPct: step1.nextLastStableStdDevPct,
    currentRegime: 'VOLATILE',
    currentStdDevPct: 11.9,
    currentTimeLabel: 'Now',
    currentSlotIndex: 14,
    currentX: 720,
    currentY: 28,
    triggerSequence: 1,
  });
  assert.ok(step2.triggeredAlert !== null);
  assert.equal(step2.triggeredAlert?.source, 'live_transition');
  assert.equal(step2.triggeredAlert?.fromStdDevPct, 3.4);
  assert.equal(step2.triggeredAlert?.toStdDevPct, 11.9);
  assert.equal(step2.triggeredAlert?.stdDevJumpPct, 8.5);
  assert.equal(step2.nextHadStableBaseline, false);

  // Step 3: Remaining in VOLATILE -> does NOT re-trigger duplicate alert
  const step3 = evaluateLiveStableToVolatileTransition({
    previousRegime: 'VOLATILE',
    hadStableBaseline: step2.nextHadStableBaseline,
    lastStableStdDevPct: step2.nextLastStableStdDevPct,
    currentRegime: 'VOLATILE',
    currentStdDevPct: 12.6,
    currentTimeLabel: 'Now',
    currentSlotIndex: 14,
    currentX: 720,
    currentY: 22,
    triggerSequence: 2,
  });
  assert.equal(step3.triggeredAlert, null);

  // Step 4: Return to STABLE -> re-arms baseline
  const step4 = evaluateLiveStableToVolatileTransition({
    previousRegime: 'VOLATILE',
    hadStableBaseline: step3.nextHadStableBaseline,
    lastStableStdDevPct: step3.nextLastStableStdDevPct,
    currentRegime: 'STABLE',
    currentStdDevPct: 3.1,
    currentTimeLabel: 'Now',
    currentSlotIndex: 14,
    currentX: 720,
    currentY: 100,
    triggerSequence: 2,
  });
  assert.equal(step4.triggeredAlert, null);
  assert.equal(step4.nextHadStableBaseline, true);

  // Step 5: Escalate STABLE -> DRIFTING -> VOLATILE -> triggers fresh alert
  const step5a = evaluateLiveStableToVolatileTransition({
    previousRegime: 'STABLE',
    hadStableBaseline: step4.nextHadStableBaseline,
    lastStableStdDevPct: step4.nextLastStableStdDevPct,
    currentRegime: 'DRIFTING',
    currentStdDevPct: 6.8,
    currentTimeLabel: 'Now',
    currentSlotIndex: 14,
    currentX: 720,
    currentY: 70,
    triggerSequence: 2,
  });
  assert.equal(step5a.triggeredAlert, null);
  assert.equal(step5a.nextHadStableBaseline, true);

  const step5b = evaluateLiveStableToVolatileTransition({
    previousRegime: 'DRIFTING',
    hadStableBaseline: step5a.nextHadStableBaseline,
    lastStableStdDevPct: step5a.nextLastStableStdDevPct,
    currentRegime: 'VOLATILE',
    currentStdDevPct: 10.6,
    currentTimeLabel: 'Now',
    currentSlotIndex: 14,
    currentX: 720,
    currentY: 36,
    triggerSequence: 2,
  });
  assert.ok(step5b.triggeredAlert !== null);
  assert.equal(step5b.triggeredAlert?.id, 'live-s2v-2-Now');
  assert.equal(step5b.triggeredAlert?.fromStdDevPct, 3.1);
  assert.equal(step5b.triggeredAlert?.toStdDevPct, 10.6);
});


