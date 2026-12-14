import * as d3 from 'd3';
import {
  CouncilTrendConfidenceTimelineD3,
  MARKET_STABILITY_REGIME_SPECS,
  MarketStabilityCompactLabel,
  MarketStabilityRegime,
  MarketStabilityRegimeSpec,
} from '../simulation/engine';

export const REGIME_STABLE_MAX_STDDEV_PCT = 5.0;
export const REGIME_DRIFT_MAX_STDDEV_PCT = 9.5;

export type AxisTickFrequency = 'sparse' | 'standard' | 'dense';

export interface MarketStabilityChartDisplayOptions {
  showHorizontalGridLines?: boolean;
  showVerticalGridLines?: boolean;
  xTickFrequency?: AxisTickFrequency;
  yTickFrequency?: AxisTickFrequency;
}

export interface MarketStabilityGridLine {
  id: string;
  position: number;
  label: string;
  isThreshold?: boolean;
  colorHex?: string;
}

export interface MarketStabilitySwimlaneBand {
  regime: MarketStabilityRegime;
  label: string;
  compactLabel: MarketStabilityCompactLabel;
  thresholdRangeLabel: string;
  colorHex: string;
  fillOpacity: number;
  yTop: number;
  yBottom: number;
  height: number;
  labelY: number;
}

export interface MarketStabilityProgressionPoint {
  index: number;
  isForecast: boolean;
  minuteOffset: number;
  timeLabel: string;
  x: number;
  yVolatility: number;
  yRegimeStep: number;
  yUpperVol: number;
  yLowerVol: number;
  stdDevPct: number;
  upperStdDevPct: number;
  lowerStdDevPct: number;
  meanConfidencePct: number;
  minPersonaConfidencePct: number;
  maxPersonaConfidencePct: number;
  regime: MarketStabilityRegime;
  compactLabel: MarketStabilityCompactLabel;
  colorHex: string;
  isTransition: boolean;
  previousRegime: MarketStabilityRegime | null;
  transitionDirection: 'escalating' | 'stabilizing' | null;
  tooltipLabel: string;
}

export interface MarketStabilityTransitionEvent {
  index: number;
  isForecast: boolean;
  minuteOffset: number;
  timeLabel: string;
  x: number;
  y: number;
  fromRegime: MarketStabilityRegime;
  toRegime: MarketStabilityRegime;
  fromCompactLabel: MarketStabilityCompactLabel;
  toCompactLabel: MarketStabilityCompactLabel;
  fromColorHex: string;
  toColorHex: string;
  direction: 'escalating' | 'stabilizing';
  stdDevPct: number;
  summary: string;
}

export interface MarketStabilityProgressionBlock {
  blockIndex: number;
  isForecast: boolean;
  startIndex: number;
  endIndex: number;
  slotCount: number;
  durationMinutes: number;
  startTimeLabel: string;
  endTimeLabel: string;
  x: number;
  width: number;
  centerX: number;
  regime: MarketStabilityRegime;
  compactLabel: MarketStabilityCompactLabel;
  colorHex: string;
  inlineTextColorHex: string;
  avgStdDevPct: number;
  includesAnchor: boolean;
  showInlineLabel: boolean;
  inlineLabelText: string;
  tooltipLabel: string;
}

export interface MarketStabilityRegimeShareItem {
  regime: MarketStabilityRegime;
  label: string;
  compactLabel: MarketStabilityCompactLabel;
  thresholdRangeLabel: string;
  colorHex: string;
  bgHex: string;
  borderHex: string;
  historicalSlotCount: number;
  historicalSharePct: number;
  forecastSlotCount: number;
  forecastSharePct: number;
  avgHistoricalStdDevPct: number;
  isActiveNow: boolean;
  isProjectedEnd: boolean;
}

export interface MarketStabilityAxisTick {
  label: string;
  position: number;
  isEmphasized?: boolean;
  colorHex?: string;
}

export type StableToVolatileAlertSource =
  | 'live_transition'
  | 'historical_window'
  | 'forecast_projection';

export interface StableToVolatileAlertEvent {
  id: string;
  source: StableToVolatileAlertSource;
  fromRegime: 'STABLE';
  toRegime: 'VOLATILE';
  timeLabel: string;
  slotIndex: number | null;
  x: number | null;
  y: number | null;
  fromStdDevPct: number;
  toStdDevPct: number;
  stdDevJumpPct: number;
  severityLabel: 'Regime Shock' | 'Projected Shock';
  headline: string;
  detail: string;
}

export interface LiveStableToVolatileTransitionInput {
  previousRegime: MarketStabilityRegime | null;
  hadStableBaseline: boolean;
  lastStableStdDevPct: number | null;
  currentRegime: MarketStabilityRegime;
  currentStdDevPct: number;
  currentTimeLabel: string;
  currentSlotIndex: number | null;
  currentX: number | null;
  currentY: number | null;
  triggerSequence: number;
}

export interface LiveStableToVolatileTransitionResult {
  triggeredAlert: StableToVolatileAlertEvent | null;
  nextHadStableBaseline: boolean;
  nextLastStableStdDevPct: number | null;
}

export interface MarketStabilityRegimeProgressionD3Model {
  svgWidth: number;
  svgHeight: number;
  viewBox: string;
  plotLeft: number;
  plotRight: number;
  plotTop: number;
  plotBottom: number;
  plotWidth: number;
  plotHeight: number;
  ribbonTop: number;
  ribbonHeight: number;
  yDomainMax: number;
  nowDividerX: number;
  thresholdStableY: number;
  thresholdVolatileY: number;
  hasForecast30m: boolean;
  showHorizontalGridLines: boolean;
  showVerticalGridLines: boolean;
  xTickFrequency: AxisTickFrequency;
  yTickFrequency: AxisTickFrequency;
  horizontalGridLines: MarketStabilityGridLine[];
  verticalGridLines: MarketStabilityGridLine[];
  swimlanes: MarketStabilitySwimlaneBand[];
  historicalPoints: MarketStabilityProgressionPoint[];
  forecastPoints: MarketStabilityProgressionPoint[];
  allPoints: MarketStabilityProgressionPoint[];
  historicalVolatilityLinePath: string;
  historicalVolatilityAreaPath: string;
  historicalRegimeStepPath: string;
  forecastVolatilityLinePath: string;
  forecastUncertaintyAreaPath: string;
  forecastUpperVolLinePath: string;
  forecastLowerVolLinePath: string;
  forecastRegimeStepPath: string;
  historicalBlocks: MarketStabilityProgressionBlock[];
  forecastBlocks: MarketStabilityProgressionBlock[];
  historicalTransitions: MarketStabilityTransitionEvent[];
  forecastTransitions: MarketStabilityTransitionEvent[];
  firstProjectedRegimeShift: MarketStabilityTransitionEvent | null;
  xAxisTicks: MarketStabilityAxisTick[];
  yAxisTicks: MarketStabilityAxisTick[];
  regimeShares: MarketStabilityRegimeShareItem[];
  activeRegime: MarketStabilityRegime;
  activeRegimeSpec: MarketStabilityRegimeSpec;
  projectedEndRegime: MarketStabilityRegime | null;
  projectedEndRegimeSpec: MarketStabilityRegimeSpec | null;
  currentStdDevPct: number;
  peakHistoricalStdDevPct: number;
  minHistoricalStdDevPct: number;
  avgHistoricalStdDevPct: number;
  stdDevDelta15mPct: number;
  volatilityMomentumLabel: 'Calm' | 'Rising' | 'Easing' | 'Turbulent';
  historicalTransitionCount: number;
  latestTransitionSummary: string;
  forecastContextHeadline: string;
  stableToVolatileAlert: StableToVolatileAlertEvent | null;
  projectedStableToVolatileAlert: StableToVolatileAlertEvent | null;
  ariaSummary: string;
}

const REGIME_SEVERITY_RANK: Record<MarketStabilityRegime, number> = {
  STABLE: 0,
  DRIFTING: 1,
  VOLATILE: 2,
};

const REGIME_ORDER: MarketStabilityRegime[] = [
  'STABLE',
  'DRIFTING',
  'VOLATILE',
];

function clampNum(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

function getTransitionDirection(
  fromRegime: MarketStabilityRegime,
  toRegime: MarketStabilityRegime
): 'escalating' | 'stabilizing' {
  return REGIME_SEVERITY_RANK[toRegime] > REGIME_SEVERITY_RANK[fromRegime]
    ? 'escalating'
    : 'stabilizing';
}

export function evaluateLiveStableToVolatileTransition(
  input: LiveStableToVolatileTransitionInput
): LiveStableToVolatileTransitionResult {
  const {
    previousRegime,
    hadStableBaseline,
    lastStableStdDevPct,
    currentRegime,
    currentStdDevPct,
    currentTimeLabel,
    currentSlotIndex,
    currentX,
    currentY,
    triggerSequence,
  } = input;

  if (currentRegime === 'STABLE') {
    return {
      triggeredAlert: null,
      nextHadStableBaseline: true,
      nextLastStableStdDevPct: currentStdDevPct,
    };
  }

  if (
    currentRegime === 'VOLATILE' &&
    (previousRegime === 'STABLE' || hadStableBaseline)
  ) {
    const fromStd = Number(
      (lastStableStdDevPct ?? Math.min(4.8, currentStdDevPct)).toFixed(1)
    );
    const toStd = Number(currentStdDevPct.toFixed(1));
    const jumpPct = Number(Math.max(0, toStd - fromStd).toFixed(1));
    return {
      triggeredAlert: {
        id: `live-s2v-${triggerSequence}-${currentTimeLabel}`,
        source: 'live_transition',
        fromRegime: 'STABLE',
        toRegime: 'VOLATILE',
        timeLabel: currentTimeLabel,
        slotIndex: currentSlotIndex,
        x: currentX,
        y: currentY,
        fromStdDevPct: fromStd,
        toStdDevPct: toStd,
        stdDevJumpPct: jumpPct,
        severityLabel: 'Regime Shock',
        headline: 'Regime transitioned STABLE → VOLATILE',
        detail: `${currentTimeLabel} · ±${fromStd.toFixed(1)}% → ±${toStd.toFixed(1)}% σ (+${jumpPct.toFixed(1)}% σ)`,
      },
      nextHadStableBaseline: false,
      nextLastStableStdDevPct: null,
    };
  }

  if (currentRegime === 'DRIFTING') {
    return {
      triggeredAlert: null,
      nextHadStableBaseline: hadStableBaseline,
      nextLastStableStdDevPct: lastStableStdDevPct,
    };
  }

  return {
    triggeredAlert: null,
    nextHadStableBaseline: false,
    nextLastStableStdDevPct: null,
  };
}

function buildProgressionBlocks(
  pts: MarketStabilityProgressionPoint[],
  xStart: number,
  xEnd: number,
  isForecast: boolean,
  stepMinutes: number
): MarketStabilityProgressionBlock[] {
  if (pts.length === 0) return [];
  const totalWidth = Math.max(8, xEnd - xStart);
  const slotWidth = totalWidth / pts.length;
  const gap = slotWidth >= 10 ? 1.5 : 0.75;
  const blocks: MarketStabilityProgressionBlock[] = [];

  let i = 0;
  while (i < pts.length) {
    const startPt = pts[i];
    let j = i;
    while (j + 1 < pts.length && pts[j + 1].regime === startPt.regime) {
      j += 1;
    }
    const endPt = pts[j];
    const slice = pts.slice(i, j + 1);
    const spec = MARKET_STABILITY_REGIME_SPECS[startPt.regime];
    const bx = Number((xStart + i * slotWidth).toFixed(2));
    const bRight = xStart + (j + 1) * slotWidth - gap;
    const bWidth = Number(Math.max(2, bRight - bx).toFixed(2));
    const centerX = Number((bx + bWidth / 2).toFixed(2));
    const avgStdDevPct = Number(
      (
        slice.reduce((acc, p) => acc + p.stdDevPct, 0) /
        Math.max(1, slice.length)
      ).toFixed(1)
    );
    const durationMinutes = slice.length * stepMinutes;
    const includesAnchor = isForecast
      ? j === pts.length - 1
      : j === pts.length - 1;
    const showInlineLabel = bWidth >= 46;
    const inlineLabelText =
      bWidth >= 78
        ? `${spec.compactSegmentLabel} · ${durationMinutes}m`
        : spec.compactSegmentLabel;
    const rangeText =
      startPt.timeLabel === endPt.timeLabel
        ? startPt.timeLabel
        : `${startPt.timeLabel}–${endPt.timeLabel}`;

    blocks.push({
      blockIndex: blocks.length,
      isForecast,
      startIndex: startPt.index,
      endIndex: endPt.index,
      slotCount: slice.length,
      durationMinutes,
      startTimeLabel: startPt.timeLabel,
      endTimeLabel: endPt.timeLabel,
      x: bx,
      width: bWidth,
      centerX,
      regime: startPt.regime,
      compactLabel: spec.compactSegmentLabel,
      colorHex: spec.colorHex,
      inlineTextColorHex: spec.inlineTextColorHex,
      avgStdDevPct,
      includesAnchor,
      showInlineLabel,
      inlineLabelText,
      tooltipLabel: `${isForecast ? 'Projected ' : ''}${rangeText}: ${spec.shortLabel} (${durationMinutes}m · avg ±${avgStdDevPct.toFixed(1)}% σ)`,
    });

    i = j + 1;
  }

  return blocks;
}

export function buildMarketStabilityRegimeProgressionD3Model(params: {
  timelineD3: CouncilTrendConfidenceTimelineD3;
  svgWidth?: number;
  svgHeight?: number;
  displayOptions?: MarketStabilityChartDisplayOptions;
}): MarketStabilityRegimeProgressionD3Model {
  const { timelineD3, displayOptions } = params;
  const showHorizontalGridLines =
    displayOptions?.showHorizontalGridLines ?? true;
  const showVerticalGridLines = displayOptions?.showVerticalGridLines ?? true;
  const xTickFrequency: AxisTickFrequency =
    displayOptions?.xTickFrequency ?? 'standard';
  const yTickFrequency: AxisTickFrequency =
    displayOptions?.yTickFrequency ?? 'standard';
  const svgWidth = Math.max(360, Math.round(params.svgWidth ?? 860));
  const svgHeight = Math.max(132, Math.round(params.svgHeight ?? 156));

  const plotLeft = 44;
  const plotRight = svgWidth - 14;
  const plotTop = 14;
  const ribbonHeight = 16;
  const axisGap = 18;
  const plotBottom = svgHeight - ribbonHeight - axisGap - 10;
  const plotWidth = Math.max(120, plotRight - plotLeft);
  const plotHeight = Math.max(56, plotBottom - plotTop);
  const ribbonTop = plotBottom + 6;

  const fc = timelineD3.forecast30m;
  const hasForecast30m = Boolean(fc && fc.points.length > 0);
  const rawHistPoints = timelineD3.points ?? [];
  const rawForecastPoints = hasForecast30m && fc ? fc.points : [];

  const maxHistStd = rawHistPoints.reduce(
    (acc, pt) => Math.max(acc, pt.localStdDevPct),
    0
  );
  const maxFcStd = rawForecastPoints.reduce(
    (acc, pt) =>
      Math.max(
        acc,
        pt.projectedStdDevPct + Math.sqrt(Math.max(0, pt.minuteOffset)) * 0.45
      ),
    0
  );
  const peakObservedStd = Math.max(maxHistStd, maxFcStd, 12.5);
  const yDomainMax = Number(
    Math.min(30, Math.max(13, Math.ceil((peakObservedStd + 1.5) / 2) * 2)).toFixed(
      1
    )
  );

  // Split X-axis cleanly when Forecast is ON: 48% historical (-15m..Now), 52% forecast (Now..+30m)
  const nowDividerX = hasForecast30m
    ? Number((plotLeft + plotWidth * 0.48).toFixed(2))
    : Number(plotRight.toFixed(2));

  const histSlotCount = Math.max(1, rawHistPoints.length);
  const histXScale = d3
    .scaleLinear()
    .domain([0, Math.max(1, histSlotCount - 1)])
    .range([plotLeft, nowDividerX]);

  const fcHorizonMinutes = fc?.horizonMinutes ?? 30;
  const forecastXScale = d3
    .scaleLinear()
    .domain([0, fcHorizonMinutes])
    .range([nowDividerX, plotRight]);

  const yScale = d3
    .scaleLinear()
    .domain([0, yDomainMax])
    .range([plotBottom, plotTop])
    .clamp(true);

  const thresholdStableY = Number(yScale(REGIME_STABLE_MAX_STDDEV_PCT).toFixed(2));
  const thresholdVolatileY = Number(
    yScale(REGIME_DRIFT_MAX_STDDEV_PCT).toFixed(2)
  );

  // Regime step vertical band centers inside each swimlane
  const stableMidY = Number(((thresholdStableY + plotBottom) / 2).toFixed(2));
  const driftMidY = Number(
    ((thresholdVolatileY + thresholdStableY) / 2).toFixed(2)
  );
  const volatileMidY = Number(((plotTop + thresholdVolatileY) / 2).toFixed(2));
  const regimeMidYMap: Record<MarketStabilityRegime, number> = {
    STABLE: stableMidY,
    DRIFTING: driftMidY,
    VOLATILE: volatileMidY,
  };

  const swimlanes: MarketStabilitySwimlaneBand[] = [
    {
      regime: 'VOLATILE',
      label: MARKET_STABILITY_REGIME_SPECS.VOLATILE.shortLabel,
      compactLabel: MARKET_STABILITY_REGIME_SPECS.VOLATILE.compactSegmentLabel,
      thresholdRangeLabel:
        MARKET_STABILITY_REGIME_SPECS.VOLATILE.thresholdRangeLabel,
      colorHex: MARKET_STABILITY_REGIME_SPECS.VOLATILE.colorHex,
      fillOpacity: 0.085,
      yTop: plotTop,
      yBottom: thresholdVolatileY,
      height: Math.max(0, Number((thresholdVolatileY - plotTop).toFixed(2))),
      labelY: volatileMidY,
    },
    {
      regime: 'DRIFTING',
      label: MARKET_STABILITY_REGIME_SPECS.DRIFTING.shortLabel,
      compactLabel: MARKET_STABILITY_REGIME_SPECS.DRIFTING.compactSegmentLabel,
      thresholdRangeLabel:
        MARKET_STABILITY_REGIME_SPECS.DRIFTING.thresholdRangeLabel,
      colorHex: MARKET_STABILITY_REGIME_SPECS.DRIFTING.colorHex,
      fillOpacity: 0.075,
      yTop: thresholdVolatileY,
      yBottom: thresholdStableY,
      height: Math.max(
        0,
        Number((thresholdStableY - thresholdVolatileY).toFixed(2))
      ),
      labelY: driftMidY,
    },
    {
      regime: 'STABLE',
      label: MARKET_STABILITY_REGIME_SPECS.STABLE.shortLabel,
      compactLabel: MARKET_STABILITY_REGIME_SPECS.STABLE.compactSegmentLabel,
      thresholdRangeLabel:
        MARKET_STABILITY_REGIME_SPECS.STABLE.thresholdRangeLabel,
      colorHex: MARKET_STABILITY_REGIME_SPECS.STABLE.colorHex,
      fillOpacity: 0.07,
      yTop: thresholdStableY,
      yBottom: plotBottom,
      height: Math.max(0, Number((plotBottom - thresholdStableY).toFixed(2))),
      labelY: stableMidY,
    },
  ];

  const historicalTransitions: MarketStabilityTransitionEvent[] = [];
  const historicalPoints: MarketStabilityProgressionPoint[] = rawHistPoints.map(
    (pt, idx) => {
      const prevPt = idx > 0 ? rawHistPoints[idx - 1] : null;
      const isTransition =
        prevPt !== null && prevPt.stabilityRegime !== pt.stabilityRegime;
      const previousRegime = prevPt ? prevPt.stabilityRegime : null;
      const transitionDirection =
        isTransition && previousRegime
          ? getTransitionDirection(previousRegime, pt.stabilityRegime)
          : null;
      const spec = MARKET_STABILITY_REGIME_SPECS[pt.stabilityRegime];
      const x = Number(histXScale(idx).toFixed(2));
      const yVolatility = Number(yScale(pt.localStdDevPct).toFixed(2));
      const yRegimeStep = regimeMidYMap[pt.stabilityRegime];

      if (isTransition && previousRegime && transitionDirection) {
        const fromSpec = MARKET_STABILITY_REGIME_SPECS[previousRegime];
        historicalTransitions.push({
          index: pt.index,
          isForecast: false,
          minuteOffset: pt.minuteOffset,
          timeLabel: pt.timeLabel,
          x,
          y: yVolatility,
          fromRegime: previousRegime,
          toRegime: pt.stabilityRegime,
          fromCompactLabel: fromSpec.compactSegmentLabel,
          toCompactLabel: spec.compactSegmentLabel,
          fromColorHex: fromSpec.colorHex,
          toColorHex: spec.colorHex,
          direction: transitionDirection,
          stdDevPct: pt.localStdDevPct,
          summary: `${fromSpec.compactSegmentLabel} → ${spec.compactSegmentLabel} at ${pt.timeLabel}`,
        });
      }

      return {
        index: pt.index,
        isForecast: false,
        minuteOffset: pt.minuteOffset,
        timeLabel: pt.timeLabel,
        x,
        yVolatility,
        yRegimeStep,
        yUpperVol: yVolatility,
        yLowerVol: yVolatility,
        stdDevPct: pt.localStdDevPct,
        upperStdDevPct: pt.localStdDevPct,
        lowerStdDevPct: pt.localStdDevPct,
        meanConfidencePct: pt.meanConfidencePct,
        minPersonaConfidencePct: pt.minPersonaConfidencePct,
        maxPersonaConfidencePct: pt.maxPersonaConfidencePct,
        regime: pt.stabilityRegime,
        compactLabel: spec.compactSegmentLabel,
        colorHex: spec.colorHex,
        isTransition,
        previousRegime,
        transitionDirection,
        tooltipLabel: `${pt.timeLabel}: ${spec.shortLabel} (±${pt.localStdDevPct.toFixed(1)}% σ · ${pt.meanConfidencePct}% conf${isTransition && previousRegime ? ` · shifted from ${MARKET_STABILITY_REGIME_SPECS[previousRegime].compactSegmentLabel}` : ''})`,
      };
    }
  );

  const lastHistoricalPt =
    historicalPoints.length > 0
      ? historicalPoints[historicalPoints.length - 1]
      : null;

  const forecastTransitions: MarketStabilityTransitionEvent[] = [];
  const forecastPoints: MarketStabilityProgressionPoint[] = rawForecastPoints.map(
    (pt, fIdx) => {
      const prevRegime =
        fIdx === 0
          ? (lastHistoricalPt?.regime ?? timelineD3.stabilityRegime)
          : rawForecastPoints[fIdx - 1].stabilityRegime;
      const isTransition = prevRegime !== pt.stabilityRegime;
      const transitionDirection = isTransition
        ? getTransitionDirection(prevRegime, pt.stabilityRegime)
        : null;
      const spec = MARKET_STABILITY_REGIME_SPECS[pt.stabilityRegime];
      const coneSpread = Number(
        (0.45 + Math.sqrt(Math.max(1, pt.minuteOffset)) * 0.42).toFixed(2)
      );
      const upperStdDevPct = Number(
        clampNum(pt.projectedStdDevPct + coneSpread, 0, yDomainMax).toFixed(1)
      );
      const lowerStdDevPct = Number(
        clampNum(pt.projectedStdDevPct - coneSpread * 0.7, 0, yDomainMax).toFixed(
          1
        )
      );
      const x = Number(forecastXScale(pt.minuteOffset).toFixed(2));
      const yVolatility = Number(yScale(pt.projectedStdDevPct).toFixed(2));
      const yUpperVol = Number(yScale(upperStdDevPct).toFixed(2));
      const yLowerVol = Number(yScale(lowerStdDevPct).toFixed(2));
      const yRegimeStep = regimeMidYMap[pt.stabilityRegime];

      if (isTransition && transitionDirection) {
        const fromSpec = MARKET_STABILITY_REGIME_SPECS[prevRegime];
        forecastTransitions.push({
          index: pt.index,
          isForecast: true,
          minuteOffset: pt.minuteOffset,
          timeLabel: pt.timeLabel,
          x,
          y: yVolatility,
          fromRegime: prevRegime,
          toRegime: pt.stabilityRegime,
          fromCompactLabel: fromSpec.compactSegmentLabel,
          toCompactLabel: spec.compactSegmentLabel,
          fromColorHex: fromSpec.colorHex,
          toColorHex: spec.colorHex,
          direction: transitionDirection,
          stdDevPct: pt.projectedStdDevPct,
          summary: `Projected ${fromSpec.compactSegmentLabel} → ${spec.compactSegmentLabel} at ${pt.timeLabel}`,
        });
      }

      return {
        index: pt.index,
        isForecast: true,
        minuteOffset: pt.minuteOffset,
        timeLabel: pt.timeLabel,
        x,
        yVolatility,
        yRegimeStep,
        yUpperVol,
        yLowerVol,
        stdDevPct: pt.projectedStdDevPct,
        upperStdDevPct,
        lowerStdDevPct,
        meanConfidencePct: pt.projectedConfidencePct,
        minPersonaConfidencePct: pt.lowerBandConfidencePct,
        maxPersonaConfidencePct: pt.upperBandConfidencePct,
        regime: pt.stabilityRegime,
        compactLabel: spec.compactSegmentLabel,
        colorHex: spec.colorHex,
        isTransition,
        previousRegime: prevRegime,
        transitionDirection,
        tooltipLabel: `Projected ${pt.timeLabel}: ${spec.shortLabel} (est ±${pt.projectedStdDevPct.toFixed(1)}% σ · ${pt.projectedConfidencePct}% conf)`,
      };
    }
  );

  // Build D3 paths for historical volatility curve, area, and regime step progression
  const volLineGen = d3
    .line<MarketStabilityProgressionPoint>()
    .x((d) => d.x)
    .y((d) => d.yVolatility)
    .curve(d3.curveMonotoneX);

  const volAreaGen = d3
    .area<MarketStabilityProgressionPoint>()
    .x((d) => d.x)
    .y0(plotBottom)
    .y1((d) => d.yVolatility)
    .curve(d3.curveMonotoneX);

  const stepLineGen = d3
    .line<MarketStabilityProgressionPoint>()
    .x((d) => d.x)
    .y((d) => d.yRegimeStep)
    .curve(d3.curveStepAfter);

  const historicalVolatilityLinePath =
    historicalPoints.length >= 2 ? volLineGen(historicalPoints) || '' : '';
  const historicalVolatilityAreaPath =
    historicalPoints.length >= 2 ? volAreaGen(historicalPoints) || '' : '';
  const historicalRegimeStepPath =
    historicalPoints.length >= 2 ? stepLineGen(historicalPoints) || '' : '';

  // Anchor forecast curves seamlessly onto the last historical ("Now") point
  let forecastVolatilityLinePath = '';
  let forecastUncertaintyAreaPath = '';
  let forecastUpperVolLinePath = '';
  let forecastLowerVolLinePath = '';
  let forecastRegimeStepPath = '';

  if (hasForecast30m && lastHistoricalPt && forecastPoints.length > 0) {
    const anchoredForecast: MarketStabilityProgressionPoint[] = [
      lastHistoricalPt,
      ...forecastPoints,
    ];
    const fcConeAreaGen = d3
      .area<MarketStabilityProgressionPoint>()
      .x((d) => d.x)
      .y0((d) => d.yLowerVol)
      .y1((d) => d.yUpperVol)
      .curve(d3.curveMonotoneX);
    const fcUpperLineGen = d3
      .line<MarketStabilityProgressionPoint>()
      .x((d) => d.x)
      .y((d) => d.yUpperVol)
      .curve(d3.curveMonotoneX);
    const fcLowerLineGen = d3
      .line<MarketStabilityProgressionPoint>()
      .x((d) => d.x)
      .y((d) => d.yLowerVol)
      .curve(d3.curveMonotoneX);

    forecastVolatilityLinePath = volLineGen(anchoredForecast) || '';
    forecastUncertaintyAreaPath = fcConeAreaGen(anchoredForecast) || '';
    forecastUpperVolLinePath = fcUpperLineGen(anchoredForecast) || '';
    forecastLowerVolLinePath = fcLowerLineGen(anchoredForecast) || '';
    forecastRegimeStepPath = stepLineGen(anchoredForecast) || '';
  }

  const historicalBlocks = buildProgressionBlocks(
    historicalPoints,
    plotLeft,
    hasForecast30m ? nowDividerX - 2 : plotRight,
    false,
    1
  );
  const forecastBlocks =
    hasForecast30m && fc
      ? buildProgressionBlocks(
          forecastPoints,
          nowDividerX + 2,
          plotRight,
          true,
          fc.stepMinutes
        )
      : [];

  // Compute historical & forecast share metrics per regime
  const activeRegime = timelineD3.stabilityRegime;
  const activeRegimeSpec = timelineD3.activeStabilityRegimeSpec;
  const projectedEndRegime = fc ? fc.projectedEndRegime : null;
  const projectedEndRegimeSpec = fc ? fc.projectedEndRegimeSpec : null;

  const regimeShares: MarketStabilityRegimeShareItem[] = REGIME_ORDER.map(
    (regime) => {
      const spec = MARKET_STABILITY_REGIME_SPECS[regime];
      const histMatching = historicalPoints.filter((p) => p.regime === regime);
      const fcMatching = forecastPoints.filter((p) => p.regime === regime);
      const historicalSharePct =
        historicalPoints.length > 0
          ? Math.round((histMatching.length / historicalPoints.length) * 100)
          : 0;
      const forecastSharePct =
        forecastPoints.length > 0
          ? Math.round((fcMatching.length / forecastPoints.length) * 100)
          : 0;
      const avgHistoricalStdDevPct =
        histMatching.length > 0
          ? Number(
              (
                histMatching.reduce((acc, p) => acc + p.stdDevPct, 0) /
                histMatching.length
              ).toFixed(1)
            )
          : 0;

      return {
        regime,
        label: spec.label,
        compactLabel: spec.compactSegmentLabel,
        thresholdRangeLabel: spec.thresholdRangeLabel,
        colorHex: spec.colorHex,
        bgHex: spec.bgHex,
        borderHex: spec.borderHex,
        historicalSlotCount: histMatching.length,
        historicalSharePct,
        forecastSlotCount: fcMatching.length,
        forecastSharePct,
        avgHistoricalStdDevPct,
        isActiveNow: activeRegime === regime,
        isProjectedEnd: projectedEndRegime === regime,
      };
    }
  );

  // Normalize rounding so historical shares sum to 100% when points exist
  if (historicalPoints.length > 0) {
    const shareSum = regimeShares.reduce(
      (acc, item) => acc + item.historicalSharePct,
      0
    );
    if (shareSum !== 100) {
      const dominant = [...regimeShares].sort(
        (a, b) => b.historicalSlotCount - a.historicalSlotCount
      )[0];
      if (dominant) {
        dominant.historicalSharePct = Math.max(
          0,
          dominant.historicalSharePct + (100 - shareSum)
        );
      }
    }
  }

  const currentStdDevPct =
    lastHistoricalPt?.stdDevPct ?? timelineD3.historicalStdDevPct;
  const firstStdDevPct =
    historicalPoints[0]?.stdDevPct ?? timelineD3.historicalStdDevPct;
  const stdDevDelta15mPct = Number((currentStdDevPct - firstStdDevPct).toFixed(1));
  const peakHistoricalStdDevPct =
    historicalPoints.length > 0
      ? Number(
          Math.max(...historicalPoints.map((p) => p.stdDevPct)).toFixed(1)
        )
      : timelineD3.historicalStdDevPct;
  const minHistoricalStdDevPct =
    historicalPoints.length > 0
      ? Number(
          Math.min(...historicalPoints.map((p) => p.stdDevPct)).toFixed(1)
        )
      : timelineD3.historicalStdDevPct;
  const avgHistoricalStdDevPct =
    historicalPoints.length > 0
      ? Number(
          (
            historicalPoints.reduce((acc, p) => acc + p.stdDevPct, 0) /
            historicalPoints.length
          ).toFixed(1)
        )
      : timelineD3.historicalStdDevPct;

  const volatilityMomentumLabel: 'Calm' | 'Rising' | 'Easing' | 'Turbulent' =
    activeRegime === 'VOLATILE'
      ? 'Turbulent'
      : stdDevDelta15mPct >= 1.2
        ? 'Rising'
        : stdDevDelta15mPct <= -1.2
          ? 'Easing'
          : 'Calm';

  const latestTransition =
    historicalTransitions.length > 0
      ? historicalTransitions[historicalTransitions.length - 1]
      : null;
  const latestTransitionSummary = latestTransition
    ? latestTransition.summary
    : `Steady ${activeRegimeSpec.compactSegmentLabel} across 15m window`;

  const firstProjectedRegimeShift =
    forecastTransitions.length > 0 ? forecastTransitions[0] : null;

  const forecastContextHeadline =
    hasForecast30m && fc && projectedEndRegimeSpec
      ? firstProjectedRegimeShift
        ? `${activeRegimeSpec.compactSegmentLabel} (±${currentStdDevPct.toFixed(1)}% σ) → ${firstProjectedRegimeShift.toCompactLabel} at ${firstProjectedRegimeShift.timeLabel} · +30m ${projectedEndRegimeSpec.compactSegmentLabel} (±${fc.projectedEndStdDevPct.toFixed(1)}% σ)`
        : `Holds ${projectedEndRegimeSpec.compactSegmentLabel} through +30m (est ±${fc.projectedEndStdDevPct.toFixed(1)}% σ · ${fc.projectedEndConfidencePct}% conf)`
      : `Now ${activeRegimeSpec.compactSegmentLabel} (±${currentStdDevPct.toFixed(1)}% σ · ${volatilityMomentumLabel}) — toggle Forecast Market Regime to project +30m`;

  // X & Y Axis ticks governed by user-configurable tick frequency ('sparse' | 'standard' | 'dense')
  const xAxisTicks: MarketStabilityAxisTick[] = [];
  const seenXLabels = new Set<string>();
  if (historicalPoints.length > 0) {
    const pickHistIdx = (fraction: number) =>
      Math.min(
        historicalPoints.length - 1,
        Math.max(0, Math.round((historicalPoints.length - 1) * fraction))
      );
    const histFractions = hasForecast30m
      ? xTickFrequency === 'sparse'
        ? [0, 1]
        : xTickFrequency === 'dense'
          ? [0, 0.33, 0.67, 1]
          : [0, 0.5, 1]
      : xTickFrequency === 'sparse'
        ? [0, 1]
        : xTickFrequency === 'dense'
          ? [0, 0.2, 0.4, 0.6, 0.8, 1]
          : [0, 0.33, 0.67, 1];
    for (const frac of histFractions) {
      const pt = historicalPoints[pickHistIdx(frac)];
      if (!pt || seenXLabels.has(pt.timeLabel)) continue;
      seenXLabels.add(pt.timeLabel);
      const isNow = frac === 1;
      xAxisTicks.push({
        label: pt.timeLabel,
        position: pt.x,
        isEmphasized: isNow,
        colorHex: isNow ? activeRegimeSpec.colorHex : undefined,
      });
    }
  }
  if (hasForecast30m && fc && projectedEndRegimeSpec) {
    const fcMinuteMarks =
      xTickFrequency === 'sparse'
        ? [30]
        : xTickFrequency === 'dense'
          ? [6, 12, 18, 24, 30]
          : [10, 20, 30];
    for (const minuteMark of fcMinuteMarks) {
      const isEnd = minuteMark === 30;
      xAxisTicks.push({
        label: `+${minuteMark}m`,
        position: Number(forecastXScale(minuteMark).toFixed(2)),
        isEmphasized: isEnd,
        colorHex: isEnd ? projectedEndRegimeSpec.colorHex : '#67E8F9',
      });
    }
  }

  const formatYLabel = (val: number) =>
    Number.isInteger(val) ? `${val}%` : `${val.toFixed(1)}%`;

  const yAxisTicks: MarketStabilityAxisTick[] = [];
  if (yTickFrequency === 'sparse') {
    const sparseValues = [0, REGIME_DRIFT_MAX_STDDEV_PCT, yDomainMax];
    for (const val of sparseValues) {
      yAxisTicks.push({
        label: formatYLabel(val),
        position: Number(yScale(val).toFixed(2)),
        colorHex:
          val === REGIME_DRIFT_MAX_STDDEV_PCT
            ? MARKET_STABILITY_REGIME_SPECS.VOLATILE.colorHex
            : undefined,
      });
    }
  } else if (yTickFrequency === 'dense') {
    const candidateValues = new Set<number>([
      0,
      2.5,
      REGIME_STABLE_MAX_STDDEV_PCT,
      7.5,
      REGIME_DRIFT_MAX_STDDEV_PCT,
      yDomainMax,
    ]);
    for (let v = 12; v < yDomainMax - 0.8; v += 2.5) {
      candidateValues.add(Number(v.toFixed(1)));
    }
    const sortedVals = Array.from(candidateValues).sort((a, b) => a - b);
    const minPxSpacing = 11;
    const pinnedVals = new Set<number>([
      0,
      REGIME_STABLE_MAX_STDDEV_PCT,
      REGIME_DRIFT_MAX_STDDEV_PCT,
      yDomainMax,
    ]);
    for (const val of sortedVals) {
      const pos = Number(yScale(val).toFixed(2));
      const isPinned = pinnedVals.has(val);
      const prev = yAxisTicks[yAxisTicks.length - 1];
      if (!isPinned && prev && Math.abs(prev.position - pos) < minPxSpacing) {
        continue;
      }
      if (isPinned && prev && Math.abs(prev.position - pos) < minPxSpacing) {
        const prevVal = Number.parseFloat(prev.label);
        if (!pinnedVals.has(prevVal)) {
          yAxisTicks.pop();
        }
      }
      yAxisTicks.push({
        label: formatYLabel(val),
        position: pos,
        colorHex:
          val === REGIME_STABLE_MAX_STDDEV_PCT
            ? MARKET_STABILITY_REGIME_SPECS.DRIFTING.colorHex
            : val === REGIME_DRIFT_MAX_STDDEV_PCT
              ? MARKET_STABILITY_REGIME_SPECS.VOLATILE.colorHex
              : undefined,
      });
    }
  } else {
    yAxisTicks.push(
      { label: '0%', position: Number(yScale(0).toFixed(2)) },
      {
        label: '5%',
        position: thresholdStableY,
        colorHex: MARKET_STABILITY_REGIME_SPECS.DRIFTING.colorHex,
      },
      {
        label: '9.5%',
        position: thresholdVolatileY,
        colorHex: MARKET_STABILITY_REGIME_SPECS.VOLATILE.colorHex,
      },
      {
        label: `${Math.round(yDomainMax)}%`,
        position: Number(yScale(yDomainMax).toFixed(2)),
      }
    );
  }

  const horizontalGridLines: MarketStabilityGridLine[] = showHorizontalGridLines
    ? yAxisTicks
        .filter((tick) => tick.label !== '0%')
        .map((tick) => ({
          id: `h-grid-${tick.label}`,
          position: tick.position,
          label: tick.label,
          isThreshold: tick.label === '5%' || tick.label === '9.5%',
          colorHex: tick.colorHex,
        }))
    : [];

  const verticalGridLines: MarketStabilityGridLine[] = showVerticalGridLines
    ? xAxisTicks
        .filter(
          (tick) =>
            tick.position > plotLeft + 1 &&
            tick.position < plotRight - 1 &&
            Math.abs(tick.position - nowDividerX) > 1.5
        )
        .map((tick, idx) => ({
          id: `v-grid-${tick.label}-${idx}`,
          position: tick.position,
          label: tick.label,
          colorHex: tick.colorHex,
        }))
    : [];

  // Detect STABLE → VOLATILE regime transitions inside the historical window and optional +30m forecast
  let stableToVolatileAlert: StableToVolatileAlertEvent | null = null;
  const directStableToVolatileHist = historicalTransitions.filter(
    (tr) => tr.fromRegime === 'STABLE' && tr.toRegime === 'VOLATILE'
  );
  if (directStableToVolatileHist.length > 0) {
    const tr =
      directStableToVolatileHist[directStableToVolatileHist.length - 1];
    const trPos = historicalPoints.findIndex((p) => p.index === tr.index);
    const prevPt = trPos > 0 ? historicalPoints[trPos - 1] : null;
    const fromStd = Number((prevPt?.stdDevPct ?? 4.5).toFixed(1));
    const toStd = Number(tr.stdDevPct.toFixed(1));
    const jumpPct = Number(Math.max(0, toStd - fromStd).toFixed(1));
    stableToVolatileAlert = {
      id: `hist-direct-${tr.index}-${tr.timeLabel}-${toStd}`,
      source: 'historical_window',
      fromRegime: 'STABLE',
      toRegime: 'VOLATILE',
      timeLabel: tr.timeLabel,
      slotIndex: tr.index,
      x: tr.x,
      y: tr.y,
      fromStdDevPct: fromStd,
      toStdDevPct: toStd,
      stdDevJumpPct: jumpPct,
      severityLabel: 'Regime Shock',
      headline: 'Regime transitioned STABLE → VOLATILE',
      detail: `at ${tr.timeLabel} · ±${fromStd.toFixed(1)}% → ±${toStd.toFixed(1)}% σ (+${jumpPct.toFixed(1)}% σ)`,
    };
  } else if (activeRegime === 'VOLATILE') {
    const volatileEntries = historicalTransitions.filter(
      (tr) => tr.toRegime === 'VOLATILE'
    );
    const latestVolatileEntry =
      volatileEntries.length > 0
        ? volatileEntries[volatileEntries.length - 1]
        : null;
    if (latestVolatileEntry) {
      const entryPos = historicalPoints.findIndex(
        (p) => p.index === latestVolatileEntry.index
      );
      let priorStablePt: MarketStabilityProgressionPoint | null = null;
      for (let idx = entryPos - 1; idx >= 0; idx--) {
        if (historicalPoints[idx].regime === 'STABLE') {
          if (!priorStablePt) {
            priorStablePt = historicalPoints[idx];
          }
          if (historicalPoints[idx].stdDevPct > 0) {
            priorStablePt = historicalPoints[idx];
            break;
          }
        }
      }
      if (priorStablePt) {
        const fromStd = Number(priorStablePt.stdDevPct.toFixed(1));
        const toStd = Number(latestVolatileEntry.stdDevPct.toFixed(1));
        const jumpPct = Number(Math.max(0, toStd - fromStd).toFixed(1));
        stableToVolatileAlert = {
          id: `hist-escalated-${latestVolatileEntry.index}-${latestVolatileEntry.timeLabel}-${toStd}`,
          source: 'historical_window',
          fromRegime: 'STABLE',
          toRegime: 'VOLATILE',
          timeLabel: latestVolatileEntry.timeLabel,
          slotIndex: latestVolatileEntry.index,
          x: latestVolatileEntry.x,
          y: latestVolatileEntry.y,
          fromStdDevPct: fromStd,
          toStdDevPct: toStd,
          stdDevJumpPct: jumpPct,
          severityLabel: 'Regime Shock',
          headline: 'Regime escalated STABLE → VOLATILE',
          detail: `breached at ${latestVolatileEntry.timeLabel} · ±${fromStd.toFixed(1)}% → ±${toStd.toFixed(1)}% σ (+${jumpPct.toFixed(1)}% σ)`,
        };
      }
    }
  }

  let projectedStableToVolatileAlert: StableToVolatileAlertEvent | null = null;
  if (hasForecast30m && activeRegime === 'STABLE') {
    const firstProjectedVolatile = forecastTransitions.find(
      (tr) => tr.toRegime === 'VOLATILE'
    );
    if (firstProjectedVolatile) {
      const fromStd = Number(currentStdDevPct.toFixed(1));
      const toStd = Number(firstProjectedVolatile.stdDevPct.toFixed(1));
      const jumpPct = Number(Math.max(0, toStd - fromStd).toFixed(1));
      projectedStableToVolatileAlert = {
        id: `fc-s2v-${firstProjectedVolatile.index}-${firstProjectedVolatile.timeLabel}-${toStd}`,
        source: 'forecast_projection',
        fromRegime: 'STABLE',
        toRegime: 'VOLATILE',
        timeLabel: firstProjectedVolatile.timeLabel,
        slotIndex: firstProjectedVolatile.index,
        x: firstProjectedVolatile.x,
        y: firstProjectedVolatile.y,
        fromStdDevPct: fromStd,
        toStdDevPct: toStd,
        stdDevJumpPct: jumpPct,
        severityLabel: 'Projected Shock',
        headline: 'Projected STABLE → VOLATILE shift',
        detail: `expected by ${firstProjectedVolatile.timeLabel} · ±${fromStd.toFixed(1)}% → ±${toStd.toFixed(1)}% σ (+${jumpPct.toFixed(1)}% σ)`,
      };
    }
  }

  const allPoints = [...historicalPoints, ...forecastPoints];
  const activeAlertSummary = stableToVolatileAlert
    ? ` Alert: ${stableToVolatileAlert.headline} (${stableToVolatileAlert.detail}).`
    : projectedStableToVolatileAlert
      ? ` Alert: ${projectedStableToVolatileAlert.headline} (${projectedStableToVolatileAlert.detail}).`
      : '';
  const ariaSummary = `D3 Market Stability Regime Progression chart (-15m to ${hasForecast30m ? '+30m projected' : 'Now'}): active regime ${activeRegimeSpec.shortLabel} at ±${currentStdDevPct.toFixed(1)}% sigma, ${historicalTransitions.length} historical transition${historicalTransitions.length === 1 ? '' : 's'}.${activeAlertSummary} ${forecastContextHeadline}`;

  return {
    svgWidth,
    svgHeight,
    viewBox: `0 0 ${svgWidth} ${svgHeight}`,
    plotLeft,
    plotRight,
    plotTop,
    plotBottom,
    plotWidth,
    plotHeight,
    ribbonTop,
    ribbonHeight,
    yDomainMax,
    nowDividerX,
    thresholdStableY,
    thresholdVolatileY,
    hasForecast30m,
    showHorizontalGridLines,
    showVerticalGridLines,
    xTickFrequency,
    yTickFrequency,
    horizontalGridLines,
    verticalGridLines,
    swimlanes,
    historicalPoints,
    forecastPoints,
    allPoints,
    historicalVolatilityLinePath,
    historicalVolatilityAreaPath,
    historicalRegimeStepPath,
    forecastVolatilityLinePath,
    forecastUncertaintyAreaPath,
    forecastUpperVolLinePath,
    forecastLowerVolLinePath,
    forecastRegimeStepPath,
    historicalBlocks,
    forecastBlocks,
    historicalTransitions,
    forecastTransitions,
    firstProjectedRegimeShift,
    xAxisTicks,
    yAxisTicks,
    regimeShares,
    activeRegime,
    activeRegimeSpec,
    projectedEndRegime,
    projectedEndRegimeSpec,
    currentStdDevPct,
    peakHistoricalStdDevPct,
    minHistoricalStdDevPct,
    avgHistoricalStdDevPct,
    stdDevDelta15mPct,
    volatilityMomentumLabel,
    historicalTransitionCount: historicalTransitions.length,
    latestTransitionSummary,
    forecastContextHeadline,
    stableToVolatileAlert,
    projectedStableToVolatileAlert,
    ariaSummary,
  };
}
