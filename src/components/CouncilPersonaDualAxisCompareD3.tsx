import React, { useMemo, useState } from 'react';
import * as d3 from 'd3';
import {
  Activity,
  AlertTriangle,
  ArrowLeftRight,
  CheckCircle2,
  Clock,
  Download,
  GitCompare,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  buildDualPersonaHistoricalLatencyComparison,
  COUNCIL_FLEET_AVERAGE_COMPARE_ID,
  COUNCIL_PERSONA_IDS,
  DualPersonaLatencyComparisonSnapshot,
  DualPersonaLatencySamplePoint,
  isFleetAverageCompareTarget,
  KryptAppConfig,
  PersonaHistoricalPatternMode,
  triggerDualPersonaLatencyCompareCsvDownload,
} from '../simulation/engine';

export interface CouncilPersonaDualAxisCompareD3Props {
  personaAId: string;
  personaBId: string;
  config: Pick<
    KryptAppConfig,
    | 'activeCouncilModel'
    | 'councilWeights'
    | 'globalLatencyThresholdMs'
    | 'personaLatencyThresholds'
  >;
  tickStep: number;
  simulateDegradedSpikes?: boolean;
  personaSpikeBoostsMs?: Partial<Record<string, number>>;
  onChangePair: (nextPair: [string, string]) => void;
  onSwapPair: () => void;
  onToggleSpike?: (personaId: string) => void;
  onInspectSinglePersona1h?: (personaId: string) => void;
  onClose: () => void;
  initialShowGridlines?: boolean;
  testIdPrefix?: string;
}

const PATTERN_OPTIONS: {
  id: PersonaHistoricalPatternMode;
  label: string;
}[] = [
  { id: 'auto', label: 'Live 1h' },
  { id: 'persistent', label: 'Persistent' },
  { id: 'recurring', label: 'Bursts' },
  { id: 'spike', label: 'Spike' },
  { id: 'nominal', label: 'Nominal' },
];

export const CouncilPersonaDualAxisCompareD3: React.FC<
  CouncilPersonaDualAxisCompareD3Props
> = ({
  personaAId,
  personaBId,
  config,
  tickStep,
  simulateDegradedSpikes = true,
  personaSpikeBoostsMs,
  onChangePair,
  onSwapPair,
  onToggleSpike,
  onInspectSinglePersona1h,
  onClose,
  initialShowGridlines = true,
  testIdPrefix = 'council-dual-axis-compare',
}) => {
  const [patternModeA, setPatternModeA] =
    useState<PersonaHistoricalPatternMode>('auto');
  const [patternModeB, setPatternModeB] =
    useState<PersonaHistoricalPatternMode>('auto');
  const [showGridlines, setShowGridlines] =
    useState<boolean>(initialShowGridlines);
  const [showThresholds, setShowThresholds] = useState<boolean>(true);
  const [showDivergenceBand, setShowDivergenceBand] = useState<boolean>(true);
  const [scrubIndex, setScrubIndex] = useState<number>(59);
  const [exportedCsvFilename, setExportedCsvFilename] = useState<string | null>(
    null
  );
  const [exportedCsvRowCount, setExportedCsvRowCount] = useState<number>(0);

  const comparison: DualPersonaLatencyComparisonSnapshot = useMemo(
    () =>
      buildDualPersonaHistoricalLatencyComparison(
        personaAId,
        personaBId,
        config,
        tickStep,
        {
          simulateDegradedSpikes,
          personaSpikeBoostsMs,
          patternModeA,
          patternModeB,
        }
      ),
    [
      personaAId,
      personaBId,
      config,
      tickStep,
      simulateDegradedSpikes,
      personaSpikeBoostsMs,
      patternModeA,
      patternModeB,
    ]
  );

  const clampedIndex = Math.max(
    0,
    Math.min(comparison.samples.length - 1, scrubIndex)
  );
  const activeSample: DualPersonaLatencySamplePoint =
    comparison.samples[clampedIndex] ||
    comparison.samples[comparison.samples.length - 1];

  // D3 Dual-Axis coordinate geometry:
  // Left Y-Axis = Persona A (ms), Right Y-Axis = Persona B (ms)
  const chartGeometry = useMemo(() => {
    const width = 860;
    const height = 166;
    const margin = { top: 16, right: 48, bottom: 22, left: 46 };
    const innerWidth = width - margin.left - margin.right;
    const innerHeight = height - margin.top - margin.bottom;

    const xScale = d3
      .scaleLinear()
      .domain([-59, 0])
      .range([0, innerWidth]);

    const yScaleLeft = d3
      .scaleLinear()
      .domain(comparison.leftAxisDomainMs)
      .range([innerHeight, 0]);

    const yScaleRight = d3
      .scaleLinear()
      .domain(comparison.rightAxisDomainMs)
      .range([innerHeight, 0]);

    const lineGenA = d3
      .line<DualPersonaLatencySamplePoint>()
      .x((d) => xScale(d.minuteOffset))
      .y((d) => yScaleLeft(d.latencyAMs))
      .curve(d3.curveMonotoneX);

    const lineGenB = d3
      .line<DualPersonaLatencySamplePoint>()
      .x((d) => xScale(d.minuteOffset))
      .y((d) => yScaleRight(d.latencyBMs))
      .curve(d3.curveMonotoneX);

    const areaGenA = d3
      .area<DualPersonaLatencySamplePoint>()
      .x((d) => xScale(d.minuteOffset))
      .y0(innerHeight)
      .y1((d) => yScaleLeft(d.latencyAMs))
      .curve(d3.curveMonotoneX);

    const areaGenB = d3
      .area<DualPersonaLatencySamplePoint>()
      .x((d) => xScale(d.minuteOffset))
      .y0(innerHeight)
      .y1((d) => yScaleRight(d.latencyBMs))
      .curve(d3.curveMonotoneX);

    const divergenceBandGen = d3
      .area<DualPersonaLatencySamplePoint>()
      .x((d) => xScale(d.minuteOffset))
      .y0((d) => yScaleLeft(d.latencyAMs))
      .y1((d) => yScaleRight(d.latencyBMs))
      .curve(d3.curveMonotoneX);

    const linePathA = lineGenA(comparison.samples) || '';
    const linePathB = lineGenB(comparison.samples) || '';
    const areaPathA = areaGenA(comparison.samples) || '';
    const areaPathB = areaGenB(comparison.samples) || '';
    const divergenceBandPath = divergenceBandGen(comparison.samples) || '';

    const thresholdAY = yScaleLeft(comparison.trendA.thresholdMs);
    const thresholdBY = yScaleRight(comparison.trendB.thresholdMs);

    const leftYTicks = yScaleLeft.ticks(4).map((val) => ({
      val,
      y: yScaleLeft(val),
    }));

    const rightYTicks = yScaleRight.ticks(4).map((val) => ({
      val,
      y: yScaleRight(val),
    }));

    const xTicks = [-59, -45, -30, -15, -5, 0].map((offset) => ({
      offset,
      x: xScale(offset),
      label: offset === 0 ? 'Now' : `${offset}m`,
    }));

    const peakX = xScale(comparison.peakDivergenceSample.minuteOffset);
    const peakYA = yScaleLeft(comparison.peakDivergenceSample.latencyAMs);
    const peakYB = yScaleRight(comparison.peakDivergenceSample.latencyBMs);

    return {
      width,
      height,
      margin,
      innerWidth,
      innerHeight,
      xScale,
      yScaleLeft,
      yScaleRight,
      linePathA,
      linePathB,
      areaPathA,
      areaPathB,
      divergenceBandPath,
      thresholdAY,
      thresholdBY,
      leftYTicks,
      rightYTicks,
      xTicks,
      peakX,
      peakYA,
      peakYB,
    };
  }, [comparison]);

  const activeX = chartGeometry.xScale(activeSample.minuteOffset);
  const activeYA = chartGeometry.yScaleLeft(activeSample.latencyAMs);
  const activeYB = chartGeometry.yScaleRight(activeSample.latencyBMs);

  const handleSvgPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const relX =
      ((e.clientX - rect.left) / rect.width) * chartGeometry.width -
      chartGeometry.margin.left;
    const invertedOffset = Math.round(chartGeometry.xScale.invert(relX));
    const nextIdx = Math.max(0, Math.min(59, invertedOffset + 59));
    setScrubIndex(nextIdx);
  };

  const handleSelectPersonaA = (nextA: string) => {
    if (nextA === comparison.personaBId) {
      onChangePair([nextA, comparison.personaAId]);
    } else {
      onChangePair([nextA, comparison.personaBId]);
    }
  };

  const handleSelectPersonaB = (nextB: string) => {
    if (nextB === comparison.personaAId) {
      onChangePair([comparison.personaBId, nextB]);
    } else {
      onChangePair([comparison.personaAId, nextB]);
    }
  };

  const isPersonaAFleet = isFleetAverageCompareTarget(comparison.personaAId);
  const isPersonaBFleet = isFleetAverageCompareTarget(comparison.personaBId);
  const spikeTargetPersonaId = isPersonaBFleet
    ? comparison.personaAId
    : comparison.personaBId;

  return (
    <section
      role="region"
      aria-label={`Dual-Axis Historical Latency Compare Mode: ${comparison.personaAId} vs ${comparison.personaBId}`}
      data-testid={`${testIdPrefix}-panel`}
      data-persona-a={comparison.personaAId}
      data-persona-b={comparison.personaBId}
      data-fleet-compare={String(comparison.isFleetAverageComparison)}
      data-fleet-side={comparison.fleetAverageSide || 'none'}
      data-degrading-persona={comparison.degradingPersonaId || 'none'}
      data-degradation-severity={comparison.degradationSeverity}
      data-mean-spread-ms={comparison.meanSpreadMs}
      data-max-spread-ms={comparison.maxAbsSpreadMs}
      data-correlation={comparison.correlationCoeff}
      data-relative-drift-delta-ms={comparison.relativeDriftDeltaMs}
      data-relative-degradation-ratio={comparison.relativeDegradationRatio}
      data-scrub-offset={activeSample.minuteOffset}
      data-scrub-latency-a-ms={activeSample.latencyAMs}
      data-scrub-latency-b-ms={activeSample.latencyBMs}
      data-scrub-spread-ms={activeSample.spreadMs}
      data-show-gridlines={String(showGridlines)}
      data-exported-csv-filename={exportedCsvFilename || ''}
      data-exported-csv-rows={exportedCsvRowCount}
      onClick={(e) => e.stopPropagation()}
      className="w-full rounded-xl bg-[#070412]/98 border border-[#00F59B]/65 shadow-[0_16px_42px_rgba(0,0,0,0.95),0_0_24px_rgba(0,245,155,0.22)] p-2.5 font-mono-num tabular-nums text-[10px] text-[#E9D5FF] space-y-1.5 z-40"
    >
      {/* Header Row: Title, Persona A & B Selectors, Swap Button, Degradation Status, Close */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-[#8B5CF6]/25">
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-[#00F59B]/18 border border-[#00F59B]/60 text-[#00F59B] font-bold text-[10px]">
            <GitCompare className="w-3.5 h-3.5 shrink-0" />
            <span>
              {comparison.isFleetAverageComparison
                ? 'COMPARE MODE · VS FLEET AVERAGE (1H D3)'
                : 'COMPARE MODE · DUAL-AXIS 1H D3 LATENCY'}
            </span>
          </span>
          {comparison.isFleetAverageComparison && (
            <span
              data-testid={`${testIdPrefix}-fleet-mode-badge`}
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#A855F7]/20 border border-[#C084FC]/70 text-[#E9D5FF] font-bold text-[10px] leading-tight"
            >
              <span>7-PERSONA MEAN BENCHMARK</span>
            </span>
          )}

          {/* Persona A (Left Axis) Selector */}
          <label
            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#0D071E] border text-[10px] leading-tight"
            style={{ borderColor: `${comparison.colorA}8C` }}
          >
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{ backgroundColor: comparison.colorA }}
            />
            <span className="text-[#94A3B8] font-bold uppercase text-[10px] leading-tight">
              Left Y (A):
            </span>
            <select
              aria-label="Select Persona A (Left Y-Axis)"
              data-testid={`${testIdPrefix}-select-persona-a`}
              value={comparison.personaAId}
              onChange={(e) => handleSelectPersonaA(e.target.value)}
              style={{ color: comparison.colorA }}
              className="bg-transparent font-bold focus:outline-none cursor-pointer"
            >
              {COUNCIL_PERSONA_IDS.map((id) => (
                <option key={`a-${id}`} value={id} className="bg-[#0D071E] text-white">
                  {id}
                </option>
              ))}
              <option
                value={COUNCIL_FLEET_AVERAGE_COMPARE_ID}
                className="bg-[#0D071E] text-[#C084FC]"
              >
                FLEET AVG (7p Mean)
              </option>
            </select>
          </label>

          {/* Swap A <-> B Button */}
          <button
            type="button"
            data-testid={`${testIdPrefix}-swap-btn`}
            onClick={onSwapPair}
            title="Swap Left Y-Axis (Persona A) and Right Y-Axis (Persona B)"
            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#120926] border border-[#A855F7]/50 text-[#C4B5FD] hover:border-[#00F59B] hover:text-white text-[10px] leading-tight font-bold cursor-pointer transition-colors"
          >
            <ArrowLeftRight className="w-3 h-3" />
            <span>Swap</span>
          </button>

          {/* Persona B (Right Axis) Selector */}
          <label
            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#0D071E] border text-[10px] leading-tight"
            style={{ borderColor: comparison.colorB }}
          >
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{ backgroundColor: comparison.colorB }}
            />
            <span className="text-[#94A3B8] font-bold uppercase text-[10px] leading-tight">
              Right Y (B):
            </span>
            <select
              aria-label="Select Persona B (Right Y-Axis)"
              data-testid={`${testIdPrefix}-select-persona-b`}
              value={comparison.personaBId}
              onChange={(e) => handleSelectPersonaB(e.target.value)}
              style={{ color: comparison.colorB }}
              className="bg-transparent font-bold focus:outline-none cursor-pointer"
            >
              {COUNCIL_PERSONA_IDS.map((id) => (
                <option key={`b-${id}`} value={id} className="bg-[#0D071E] text-white">
                  {id}
                </option>
              ))}
              <option
                value={COUNCIL_FLEET_AVERAGE_COMPARE_ID}
                className="bg-[#0D071E] text-[#C084FC]"
              >
                FLEET AVG (7p Mean)
              </option>
            </select>
          </label>

          {!comparison.isFleetAverageComparison && (
            <button
              type="button"
              data-testid={`${testIdPrefix}-compare-vs-fleet-btn`}
              onClick={() =>
                onChangePair([
                  comparison.personaAId,
                  COUNCIL_FLEET_AVERAGE_COMPARE_ID,
                ])
              }
              title={`Compare ${comparison.personaAId} directly against the current 7-persona Fleet Average`}
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#A855F7]/20 border border-[#C084FC]/60 text-[#E9D5FF] hover:border-[#00F59B] hover:text-[#00F59B] text-[10px] leading-tight font-bold cursor-pointer transition-colors"
            >
              <span>vs Fleet Avg</span>
            </button>
          )}

          {/* Relative Degradation Badge */}
          <span
            data-testid={`${testIdPrefix}-degradation-badge`}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] leading-tight font-bold tracking-tight"
            style={{
              color: comparison.degradationColorHex,
              borderColor: comparison.degradationColorHex,
              backgroundColor: comparison.degradationBadgeBg,
            }}
          >
            {comparison.degradationSeverity === 'converging-stable' ? (
              <CheckCircle2 className="w-3 h-3 shrink-0" />
            ) : (
              <AlertTriangle className="w-3 h-3 shrink-0" />
            )}
            <span>{comparison.degradationBadgeLabel}</span>
          </span>
        </div>

        {/* Right Controls: Pattern Simulation, Gridlines/Band/Threshold Toggles, Close */}
        <div className="flex flex-wrap items-center gap-1.5">
          <div
            data-testid={`${testIdPrefix}-pattern-b-selector`}
            className="hidden xl:flex items-center gap-0.5 bg-[#0D071E] p-0.5 rounded border border-[#8B5CF6]/30"
            title={`Simulate 1h historical regime on ${comparison.personaBId}`}
          >
            <span className="px-1 text-[10px] leading-tight text-[#94A3B8] font-bold">
              B Regime:
            </span>
            {PATTERN_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                data-testid={`${testIdPrefix}-pattern-b-${opt.id}`}
                aria-pressed={patternModeB === opt.id}
                onClick={() => setPatternModeB(opt.id)}
                className={`px-1.5 py-0.5 rounded text-[10px] leading-tight font-bold cursor-pointer transition-colors ${
                  patternModeB === opt.id
                    ? 'bg-[#A855F7] text-white'
                    : 'text-[#A78BFA] hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            data-testid={`${testIdPrefix}-gridlines-toggle`}
            aria-pressed={showGridlines}
            aria-label={
              showGridlines ? 'Hide chart gridlines' : 'Show chart gridlines'
            }
            onClick={() => setShowGridlines((prev) => !prev)}
            title={
              showGridlines
                ? 'Hide horizontal and vertical D3 gridlines to improve clarity when comparing dense data points'
                : 'Show horizontal and vertical D3 gridlines'
            }
            className={`px-1.5 py-0.5 rounded border text-[10px] leading-tight font-bold cursor-pointer transition-colors ${
              showGridlines
                ? 'bg-[#8B5CF6]/20 border-[#8B5CF6] text-[#E9D5FF]'
                : 'bg-[#0D071E] border-[#8B5CF6]/30 text-[#94A3B8]'
            }`}
          >
            Gridlines
          </button>

          <button
            type="button"
            data-testid={`${testIdPrefix}-divergence-band-toggle`}
            aria-pressed={showDivergenceBand}
            onClick={() => setShowDivergenceBand((prev) => !prev)}
            className={`px-1.5 py-0.5 rounded border text-[10px] leading-tight font-bold cursor-pointer transition-colors ${
              showDivergenceBand
                ? 'bg-[#A855F7]/20 border-[#A855F7] text-[#E9D5FF]'
                : 'bg-[#0D071E] border-[#8B5CF6]/30 text-[#94A3B8]'
            }`}
          >
            Δ Band
          </button>

          <button
            type="button"
            data-testid={`${testIdPrefix}-thresholds-toggle`}
            aria-pressed={showThresholds}
            onClick={() => setShowThresholds((prev) => !prev)}
            className={`px-1.5 py-0.5 rounded border text-[10px] leading-tight font-bold cursor-pointer transition-colors ${
              showThresholds
                ? 'bg-[#22D3EE]/15 border-[#22D3EE]/60 text-[#22D3EE]'
                : 'bg-[#0D071E] border-[#8B5CF6]/30 text-[#94A3B8]'
            }`}
          >
            Warn Lines
          </button>

          {onToggleSpike && !isFleetAverageCompareTarget(spikeTargetPersonaId) && (
            <button
              type="button"
              data-testid={`${testIdPrefix}-spike-b-btn`}
              onClick={() => onToggleSpike(spikeTargetPersonaId)}
              className="px-1.5 py-0.5 rounded border border-[#F59E0B]/60 bg-[#F59E0B]/15 text-[#FDE68A] hover:bg-[#F59E0B]/25 text-[10px] leading-tight font-bold cursor-pointer"
              title={`Inject or clear simulated latency spike on ${spikeTargetPersonaId}`}
            >
              ⚡ Spike {spikeTargetPersonaId}
            </button>
          )}

          <button
            type="button"
            data-testid={`${testIdPrefix}-export-csv-btn`}
            data-exported-filename={exportedCsvFilename || ''}
            data-exported-rows={exportedCsvRowCount}
            onClick={() => {
              const res = triggerDualPersonaLatencyCompareCsvDownload(
                comparison,
                tickStep
              );
              setExportedCsvFilename(res.filename);
              setExportedCsvRowCount(res.rowCount);
            }}
            title={
              exportedCsvFilename
                ? `Downloaded ${exportedCsvFilename} (${exportedCsvRowCount} 1-minute rows) for offline analysis in Excel`
                : `Export ${comparison.personaAId} vs ${comparison.personaBId} 1-hour historical latency data points (60 rows) to CSV for Excel analysis`
            }
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] leading-tight font-bold cursor-pointer transition-colors ${
              exportedCsvFilename
                ? 'bg-[#00F59B]/20 border-[#00F59B] text-[#00F59B] shadow-[0_0_8px_rgba(0,245,155,0.28)]'
                : 'bg-[#120926] border-[#06B6D4]/60 text-[#22D3EE] hover:border-[#06B6D4] hover:bg-[#06B6D4]/15'
            }`}
          >
            <Download className="w-3 h-3 shrink-0" />
            <span>
              {exportedCsvFilename ? 'Exported CSV [OK]' : 'Export CSV'}
            </span>
          </button>

          <button
            type="button"
            data-testid={`${testIdPrefix}-close-btn`}
            aria-label="Close Council Compare Mode"
            onClick={onClose}
            className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#FF3B5C]/15 border border-[#FF3B5C]/55 text-[#FF3B5C] hover:bg-[#FF3B5C]/25 text-[10px] leading-tight font-bold cursor-pointer"
          >
            <X className="w-3 h-3" />
            <span>Close</span>
          </button>
        </div>
      </div>

      {/* Relative Performance Degradation Telemetry Strip (6 KPIs) */}
      <div className="grid grid-cols-2 sm:grid-cols-6 gap-1.5">
        <div
          className="px-2 py-1 rounded bg-[#120926] border"
          style={{ borderColor: `${comparison.colorA}66` }}
        >
          <div
            className="flex items-center justify-between text-[10px] leading-tight uppercase"
            style={{ color: comparison.colorA }}
          >
            <span>Left Y · {comparison.personaAId}</span>
            <span>{comparison.trendA.modelBadge}</span>
          </div>
          <div
            data-testid={`${testIdPrefix}-kpi-persona-a`}
            className="text-[10px] font-bold text-white tabular-nums"
          >
            {comparison.trendA.avg1hMs}ms avg{' '}
            <span className="text-[10px] leading-tight text-[#94A3B8] font-normal">
              (p95 {comparison.trendA.p95WindowMs}ms · {comparison.trendA.breachMinutesCount}m &gt;{comparison.trendA.thresholdMs}ms)
            </span>
          </div>
        </div>

        <div
          className="px-2 py-1 rounded bg-[#120926] border"
          style={{ borderColor: `${comparison.colorB}66` }}
        >
          <div
            className="flex items-center justify-between text-[10px] leading-tight uppercase"
            style={{ color: comparison.colorB }}
          >
            <span>Right Y · {comparison.personaBId}</span>
            <span>{comparison.trendB.modelBadge}</span>
          </div>
          <div
            data-testid={`${testIdPrefix}-kpi-persona-b`}
            className="text-[10px] font-bold text-white tabular-nums"
          >
            {comparison.trendB.avg1hMs}ms avg{' '}
            <span className="text-[10px] leading-tight text-[#94A3B8] font-normal">
              (p95 {comparison.trendB.p95WindowMs}ms · {comparison.trendB.breachMinutesCount}m &gt;{comparison.trendB.thresholdMs}ms)
            </span>
          </div>
        </div>

        <div className="px-2 py-1 rounded bg-[#120926] border border-[#8B5CF6]/25">
          <div className="text-[10px] leading-tight uppercase text-[#A78BFA]">
            Mean / Peak Spread (B − A)
          </div>
          <div
            data-testid={`${testIdPrefix}-kpi-spread`}
            className="text-[10px] font-bold text-white tabular-nums"
          >
            {comparison.meanSpreadMs > 0
              ? `+${comparison.meanSpreadMs}`
              : comparison.meanSpreadMs}
            ms{' '}
            <span className="text-[10px] leading-tight text-[#F59E0B] font-normal">
              (peak Δ {comparison.maxAbsSpreadMs}ms @ {comparison.peakDivergenceSample.timeLabel})
            </span>
          </div>
        </div>

        <div className="px-2 py-1 rounded bg-[#120926] border border-[#8B5CF6]/25">
          <div className="text-[10px] leading-tight uppercase text-[#A78BFA]">
            Relative 1h Drift Δ
          </div>
          <div
            data-testid={`${testIdPrefix}-kpi-relative-drift`}
            className="text-[10px] font-bold tabular-nums"
            style={{ color: comparison.degradationColorHex }}
          >
            {comparison.relativeDriftDeltaMs > 0
              ? `+${comparison.relativeDriftDeltaMs}`
              : comparison.relativeDriftDeltaMs}
            ms{' '}
            <span className="text-[10px] leading-tight text-[#94A3B8] font-normal">
              ({comparison.relativeDegradationRatio}x ratio)
            </span>
          </div>
        </div>

        <div className="px-2 py-1 rounded bg-[#120926] border border-[#8B5CF6]/25">
          <div className="text-[10px] leading-tight uppercase text-[#A78BFA]">
            Breach Exposure Δ
          </div>
          <div
            data-testid={`${testIdPrefix}-kpi-breach-delta`}
            className="text-[10px] font-bold text-[#E9D5FF] tabular-nums"
          >
            {comparison.breachDeltaMins > 0
              ? `+${comparison.breachDeltaMins}`
              : comparison.breachDeltaMins}
            m{' '}
            <span className="text-[10px] leading-tight text-[#94A3B8] font-normal">
              ({comparison.trendA.breachMinutesCount}m vs {comparison.trendB.breachMinutesCount}m)
            </span>
          </div>
        </div>

        <div className="px-2 py-1 rounded bg-[#120926] border border-[#8B5CF6]/25">
          <div className="text-[10px] leading-tight uppercase text-[#A78BFA]">
            Correlation &amp; Crossovers
          </div>
          <div
            data-testid={`${testIdPrefix}-kpi-correlation`}
            className="text-[10px] font-bold text-[#22D3EE] tabular-nums"
          >
            r = {comparison.correlationCoeff}{' '}
            <span className="text-[10px] leading-tight text-[#94A3B8] font-normal">
              · {comparison.crossoverCount} cross
            </span>
          </div>
        </div>
      </div>

      {/* Dual-Axis D3 SVG Chart */}
      <div className="relative rounded-lg bg-[#090518] border border-[#8B5CF6]/35 p-1.5">
        <svg
          data-testid={`${testIdPrefix}-d3-svg`}
          viewBox={`0 0 ${chartGeometry.width} ${chartGeometry.height}`}
          className="w-full h-32 sm:h-36 overflow-visible select-none cursor-crosshair block"
          onPointerMove={handleSvgPointerMove}
          aria-label={`Dual-axis D3 1-hour historical latency chart comparing ${comparison.personaAId} (left axis) and ${comparison.personaBId} (right axis)`}
        >
          <defs>
            <linearGradient id="dual-axis-grad-a" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={comparison.colorA} stopOpacity="0.26" />
              <stop offset="100%" stopColor="#090518" stopOpacity="0.01" />
            </linearGradient>
            <linearGradient id="dual-axis-grad-b" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={comparison.colorB} stopOpacity="0.26" />
              <stop offset="100%" stopColor="#090518" stopOpacity="0.01" />
            </linearGradient>
          </defs>

          <g
            transform={`translate(${chartGeometry.margin.left},${chartGeometry.margin.top})`}
          >
            {/* User-Controllable Interior Gridlines (Horizontal Y-Ticks & Vertical Time Phase Dividers) */}
            {showGridlines && (
              <g data-testid={`${testIdPrefix}-gridlines-group`}>
                {chartGeometry.leftYTicks.map((t) => (
                  <line
                    key={`h-grid-${t.val}`}
                    data-testid={`${testIdPrefix}-horizontal-gridline-${t.val}`}
                    x1={0}
                    y1={t.y}
                    x2={chartGeometry.innerWidth}
                    y2={t.y}
                    stroke="#6D5B97"
                    strokeOpacity="0.22"
                    strokeDasharray="2 3"
                  />
                ))}
                {[-45, -40, -30, -20, -15].map((phaseMin) => {
                  const px = chartGeometry.xScale(phaseMin);
                  return (
                    <line
                      key={`v-grid-${phaseMin}`}
                      data-testid={`${testIdPrefix}-vertical-gridline-${phaseMin}`}
                      x1={px}
                      y1={0}
                      x2={px}
                      y2={chartGeometry.innerHeight}
                      stroke="#8B5CF6"
                      strokeOpacity="0.2"
                      strokeDasharray="3 3"
                    />
                  );
                })}
              </g>
            )}

            {/* Left Y-Axis (Persona A) Spine & Tick Labels */}
            <g data-testid={`${testIdPrefix}-left-y-axis`}>
              <line
                x1={0}
                y1={0}
                x2={0}
                y2={chartGeometry.innerHeight}
                stroke={comparison.colorA}
                strokeOpacity="0.55"
                strokeWidth="1.2"
              />
              {chartGeometry.leftYTicks.map((t) => (
                <g key={`left-${t.val}`} transform={`translate(0,${t.y})`}>
                  <line
                    x1={0}
                    y1={0}
                    x2={4}
                    y2={0}
                    stroke={comparison.colorA}
                    strokeOpacity="0.6"
                  />
                  <text
                    x={-6}
                    y={3}
                    textAnchor="end"
                    fill={comparison.colorA}
                    fontSize="8.5"
                    fontWeight="600"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {t.val}ms
                  </text>
                </g>
              ))}
            </g>

            {/* Right Y-Axis (Persona B) Ticks */}
            <g
              data-testid={`${testIdPrefix}-right-y-axis`}
              transform={`translate(${chartGeometry.innerWidth},0)`}
            >
              <line
                x1={0}
                y1={0}
                x2={0}
                y2={chartGeometry.innerHeight}
                stroke={comparison.colorB}
                strokeOpacity="0.55"
                strokeWidth="1.2"
              />
              {chartGeometry.rightYTicks.map((t) => (
                <g key={`right-${t.val}`} transform={`translate(0,${t.y})`}>
                  <line
                    x1={-4}
                    y1={0}
                    x2={0}
                    y2={0}
                    stroke={comparison.colorB}
                    strokeOpacity="0.6"
                  />
                  <text
                    x={6}
                    y={3}
                    textAnchor="start"
                    fill={comparison.colorB}
                    fontSize="8.5"
                    fontWeight="600"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {t.val}ms
                  </text>
                </g>
              ))}
            </g>

            {/* Optional Shaded Divergence Band between Curve A and Curve B */}
            {showDivergenceBand && (
              <path
                data-testid={`${testIdPrefix}-divergence-band`}
                d={chartGeometry.divergenceBandPath}
                fill="rgba(168, 85, 247, 0.14)"
              />
            )}

            {/* Threshold Reference Lines for Persona A (Left Scale) and Persona B (Right Scale) */}
            {showThresholds && (
              <>
                <line
                  data-testid={`${testIdPrefix}-threshold-line-a`}
                  x1={0}
                  y1={chartGeometry.thresholdAY}
                  x2={chartGeometry.innerWidth}
                  y2={chartGeometry.thresholdAY}
                  stroke={comparison.colorA}
                  strokeOpacity="0.6"
                  strokeWidth="1.1"
                  strokeDasharray="4 3"
                />
                <text
                  x={4}
                  y={Math.max(8, chartGeometry.thresholdAY - 3)}
                  textAnchor="start"
                  fill={comparison.colorA}
                  fontSize="7.5"
                  fontWeight="700"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {comparison.personaAId} WARN &gt;{comparison.trendA.thresholdMs}ms
                </text>

                <line
                  data-testid={`${testIdPrefix}-threshold-line-b`}
                  x1={0}
                  y1={chartGeometry.thresholdBY}
                  x2={chartGeometry.innerWidth}
                  y2={chartGeometry.thresholdBY}
                  stroke={comparison.colorB}
                  strokeOpacity="0.65"
                  strokeWidth="1.1"
                  strokeDasharray="4 3"
                />
                <text
                  x={chartGeometry.innerWidth - 4}
                  y={Math.max(8, chartGeometry.thresholdBY - 3)}
                  textAnchor="end"
                  fill={comparison.colorB}
                  fontSize="7.5"
                  fontWeight="700"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {comparison.personaBId} WARN &gt;{comparison.trendB.thresholdMs}ms
                </text>
              </>
            )}

            {/* Area & Line for Persona A (Left Y-Axis) */}
            <path d={chartGeometry.areaPathA} fill="url(#dual-axis-grad-a)" />
            <path
              data-testid={`${testIdPrefix}-line-a`}
              d={chartGeometry.linePathA}
              fill="none"
              stroke={comparison.colorA}
              strokeWidth="2"
              strokeDasharray={isPersonaAFleet ? '6 3' : undefined}
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {/* Area & Line for Persona B (Right Y-Axis) */}
            <path d={chartGeometry.areaPathB} fill="url(#dual-axis-grad-b)" />
            <path
              data-testid={`${testIdPrefix}-line-b`}
              d={chartGeometry.linePathB}
              fill="none"
              stroke={comparison.colorB}
              strokeWidth="2"
              strokeDasharray={isPersonaBFleet ? '6 3' : undefined}
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {/* Peak Divergence Connector Line */}
            <line
              data-testid={`${testIdPrefix}-peak-divergence-connector`}
              x1={chartGeometry.peakX}
              y1={chartGeometry.peakYA}
              x2={chartGeometry.peakX}
              y2={chartGeometry.peakYB}
              stroke="#F59E0B"
              strokeWidth="1.3"
              strokeDasharray="2 2"
            />

            {/* Interactive Hover / Scrub Crosshair & Dual Active Sample Nodes */}
            <line
              data-testid={`${testIdPrefix}-crosshair`}
              x1={activeX}
              y1={0}
              x2={activeX}
              y2={chartGeometry.innerHeight}
              stroke="#E9D5FF"
              strokeOpacity="0.7"
              strokeWidth="1"
              strokeDasharray="2 2"
            />
            <circle
              data-testid={`${testIdPrefix}-active-point-a`}
              cx={activeX}
              cy={activeYA}
              r="3.8"
              fill={comparison.colorA}
              stroke="#FFFFFF"
              strokeWidth="1.3"
            />
            <circle
              data-testid={`${testIdPrefix}-active-point-b`}
              cx={activeX}
              cy={activeYB}
              r="3.8"
              fill={comparison.colorB}
              stroke="#FFFFFF"
              strokeWidth="1.3"
            />

            {/* X-Axis Time Markers (-59m .. Now) */}
            {chartGeometry.xTicks.map((xt) => (
              <g
                key={xt.offset}
                transform={`translate(${xt.x},${chartGeometry.innerHeight})`}
              >
                <line x1={0} y1={0} x2={0} y2={4} stroke="#8B5CF6" />
                <text
                  x={0}
                  y={14}
                  textAnchor="middle"
                  fill={
                    xt.offset === activeSample.minuteOffset
                      ? '#00F59B'
                      : '#C4B5FD'
                  }
                  fontSize="8.5"
                  fontWeight={
                    xt.offset === activeSample.minuteOffset ? '700' : '500'
                  }
                  fontFamily="JetBrains Mono, monospace"
                >
                  {xt.label}
                </text>
              </g>
            ))}
          </g>
        </svg>

        {/* Interactive Scrubber Readout & Quick Time-Slot Jump Buttons */}
        <div className="mt-1.5 pt-1.5 border-t border-[#8B5CF6]/25 flex flex-wrap items-center justify-between gap-2 text-[10px] leading-tight">
          <div
            data-testid={`${testIdPrefix}-scrub-readout`}
            className="flex flex-wrap items-center gap-2 tabular-nums"
          >
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#A855F7]/20 text-white font-bold">
              <Clock className="w-2.5 h-2.5 text-[#C084FC]" />
              <span>Slot: {activeSample.timeLabel}</span>
            </span>
            <span style={{ color: comparison.colorA }} className="font-bold">
              {comparison.personaAId}: {activeSample.latencyAMs}ms ({activeSample.relChangeAPct >= 0 ? `+${activeSample.relChangeAPct}` : activeSample.relChangeAPct}%)
            </span>
            <span style={{ color: comparison.colorB }} className="font-bold">
              {comparison.personaBId}: {activeSample.latencyBMs}ms ({activeSample.relChangeBPct >= 0 ? `+${activeSample.relChangeBPct}` : activeSample.relChangeBPct}%)
            </span>
            <span className="px-1.5 py-0.2 rounded bg-[#120926] border border-[#8B5CF6]/35 text-white font-bold">
              Δ Spread:{' '}
              {activeSample.spreadMs > 0
                ? `+${activeSample.spreadMs}`
                : activeSample.spreadMs}
              ms (Rel Deg{' '}
              {activeSample.relativeDegradationDeltaPct > 0
                ? `+${activeSample.relativeDegradationDeltaPct}`
                : activeSample.relativeDegradationDeltaPct}
              %)
            </span>
          </div>

          <div className="flex items-center gap-1">
            <span className="text-[10px] leading-tight text-[#94A3B8]">Jump:</span>
            {[
              { label: '-59m', idx: 0 },
              { label: '-45m', idx: 14 },
              { label: '-30m', idx: 29 },
              { label: '-15m', idx: 44 },
              { label: 'Now', idx: 59 },
            ].map((slot) => (
              <button
                key={slot.label}
                type="button"
                data-testid={`${testIdPrefix}-jump-${slot.label}`}
                onClick={() => setScrubIndex(slot.idx)}
                className={`px-1.5 py-0.2 rounded border text-[10px] leading-tight font-bold cursor-pointer tabular-nums ${
                  clampedIndex === slot.idx
                    ? 'bg-[#00F59B]/20 border-[#00F59B] text-[#00F59B]'
                    : 'bg-[#120926] border-[#8B5CF6]/35 text-[#C4B5FD] hover:border-[#00F59B]'
                }`}
              >
                {slot.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Relative Performance Degradation Diagnosis & Single-Persona Drilldown Footer */}
      <div
        data-testid={`${testIdPrefix}-diagnosis-footer`}
        className="px-2.5 py-1.5 rounded-lg bg-[#120926]/95 border border-[#8B5CF6]/35 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[10px] leading-tight"
      >
        <div className="space-y-0.5 min-w-0">
          <div className="flex flex-wrap items-center gap-1.5 font-bold text-white">
            <TrendingUp
              className="w-3 h-3 shrink-0"
              style={{ color: comparison.degradationColorHex }}
            />
            <span>Relative Degradation Diagnosis:</span>
            <span style={{ color: comparison.degradationColorHex }}>
              {comparison.diagnosisHeadline}
            </span>
          </div>
          <div className="text-[#C4B5FD] text-[10px] leading-tight">
            <strong className="text-[#00F59B]">Action:</strong>{' '}
            {comparison.recommendedAction}
          </div>
        </div>

        {onInspectSinglePersona1h && (
          <div className="flex items-center gap-1.5 shrink-0">
            {!isPersonaAFleet && (
              <button
                type="button"
                data-testid={`${testIdPrefix}-inspect-a-btn`}
                onClick={() => onInspectSinglePersona1h(comparison.personaAId)}
                style={{
                  borderColor: `${comparison.colorA}8C`,
                  color: comparison.colorA,
                }}
                className="px-2 py-0.5 rounded bg-[#080512] border hover:bg-[#00F59B]/15 text-[10px] leading-tight font-bold cursor-pointer"
              >
                1h {comparison.personaAId}
              </button>
            )}
            {!isPersonaBFleet && (
              <button
                type="button"
                data-testid={`${testIdPrefix}-inspect-b-btn`}
                onClick={() => onInspectSinglePersona1h(comparison.personaBId)}
                style={{
                  borderColor: comparison.colorB,
                  color: comparison.colorB,
                }}
                className="px-2 py-0.5 rounded bg-[#080512] border hover:bg-[#A855F7]/15 text-[10px] leading-tight font-bold cursor-pointer"
              >
                1h {comparison.personaBId}
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
