import React, { useMemo, useState } from 'react';
import * as d3 from 'd3';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Crosshair,
  RotateCcw,
  ShieldAlert,
  SlidersHorizontal,
} from 'lucide-react';
import {
  buildCouncilLatencyDistributionSnapshot,
  buildHistogramPersona5mSparklineTooltip,
  CouncilHudLatencySnapshot,
  CouncilLatencyDistributionSnapshot,
  CouncilLatencyHistogramBin,
  CouncilLatencyHistogramPersonaEntry,
  HistogramPersona5mSparklineTooltip,
  KryptAppConfig,
} from '../simulation/engine';

export interface CouncilLatencyDistributionPanelD3Props {
  hudLatency: CouncilHudLatencySnapshot;
  config: Pick<
    KryptAppConfig,
    'councilWeights' | 'globalLatencyThresholdMs' | 'personaLatencyThresholds'
  >;
  selectedPersonas: string[];
  initialOutlierThresholdMs?: number | null;
  onOutlierThresholdChange?: (thresholdMs: number | null) => void;
  onSelectPersonas?: (personaIds: string[]) => void;
  onTogglePersonaSelect?: (personaId: string) => void;
  onInspectPersona1h?: (personaId: string) => void;
  onMuteOutliers?: (outlierPersonaIds: string[]) => void;
  onClose?: () => void;
  testIdPrefix?: string;
}

export const CouncilLatencyDistributionPanelD3: React.FC<
  CouncilLatencyDistributionPanelD3Props
> = ({
  hudLatency,
  config,
  selectedPersonas,
  initialOutlierThresholdMs = null,
  onOutlierThresholdChange,
  onSelectPersonas,
  onTogglePersonaSelect,
  onInspectPersona1h,
  onMuteOutliers,
  onClose,
  testIdPrefix = 'council-latency-distribution',
}) => {
  const [binCountMode, setBinCountMode] = useState<8 | 5>(8);
  const [focusedBinIndex, setFocusedBinIndex] = useState<number | null>(null);
  const [hoveredPersonaState, setHoveredPersonaState] = useState<{
    personaId: string;
    binIndex: number | null;
  } | null>(null);
  const [customOutlierThresholdMs, setCustomOutlierThresholdMs] = useState<
    number | null
  >(initialOutlierThresholdMs);

  const handleThresholdUpdate = (nextValue: number | null) => {
    const normalized =
      typeof nextValue === 'number' && Number.isFinite(nextValue)
        ? Math.max(25, Math.min(220, Math.round(nextValue)))
        : null;
    setCustomOutlierThresholdMs(normalized);
    onOutlierThresholdChange?.(normalized);
  };

  const distribution: CouncilLatencyDistributionSnapshot = useMemo(() => {
    if (
      binCountMode === 8 &&
      customOutlierThresholdMs === null &&
      hudLatency.latencyDistribution
    ) {
      return hudLatency.latencyDistribution;
    }
    return buildCouncilLatencyDistributionSnapshot(
      hudLatency.byPersona,
      config,
      {
        binCount: binCountMode,
        globalThresholdMs: hudLatency.latencyThresholdMs,
        outlierThresholdMs: customOutlierThresholdMs,
      }
    );
  }, [hudLatency, config, binCountMode, customOutlierThresholdMs]);

  const sliderValueMs = Math.max(
    25,
    Math.min(220, distribution.statisticalOutlierCutoffMs)
  );

  const chartGeometry = useMemo(() => {
    const width = 560;
    const height = 132;
    const margin = { top: 20, right: 16, bottom: 26, left: 30 };
    const innerWidth = width - margin.left - margin.right;
    const innerHeight = height - margin.top - margin.bottom;

    const xScale = d3
      .scaleLinear()
      .domain([distribution.domainMinMs, distribution.domainMaxMs])
      .range([0, innerWidth]);

    const yMax = Math.max(4, distribution.maxBinCount + 1);
    const yScale = d3
      .scaleLinear()
      .domain([0, yMax])
      .range([innerHeight, 0]);

    // Smooth D3 density envelope line across bin midpoints
    const densityLineGen = d3
      .line<CouncilLatencyHistogramBin>()
      .x((b) => xScale((b.x0 + b.x1) / 2))
      .y((b) => yScale(b.count))
      .curve(d3.curveMonotoneX);

    const densityAreaGen = d3
      .area<CouncilLatencyHistogramBin>()
      .x((b) => xScale((b.x0 + b.x1) / 2))
      .y0(innerHeight)
      .y1((b) => yScale(b.count))
      .curve(d3.curveMonotoneX);

    const densityLinePath = densityLineGen(distribution.bins) || '';
    const densityAreaPath = densityAreaGen(distribution.bins) || '';

    const medianX = xScale(
      Math.min(distribution.domainMaxMs, Math.max(0, distribution.medianMs))
    );
    const meanX = xScale(
      Math.min(distribution.domainMaxMs, Math.max(0, distribution.meanMs))
    );
    const cutoffX = xScale(
      Math.min(
        distribution.domainMaxMs,
        Math.max(0, distribution.statisticalOutlierCutoffMs)
      )
    );

    const xTicks = xScale.ticks(6).map((val) => ({
      val,
      x: xScale(val),
    }));

    const yTicks = d3
      .range(0, yMax + 1, Math.max(1, Math.ceil(yMax / 3)))
      .map((val) => ({
        val,
        y: yScale(val),
      }));

    const barRects = distribution.bins.map((bin) => {
      const xLeft = xScale(bin.x0) + 2;
      const xRight = xScale(bin.x1) - 2;
      const barWidth = Math.max(6, xRight - xLeft);
      const barTop = yScale(bin.count);
      const barHeight = Math.max(
        bin.count > 0 ? 4 : 1.5,
        innerHeight - barTop
      );
      return {
        bin,
        x: xLeft,
        y: bin.count > 0 ? barTop : innerHeight - 1.5,
        width: barWidth,
        height: barHeight,
        centerX: xLeft + barWidth / 2,
      };
    });

    const rugDots = distribution.activePersonas.map((p, idx) => ({
      persona: p,
      cx: xScale(
        Math.min(
          distribution.domainMaxMs - 2,
          Math.max(2, p.currentLatencyMs)
        )
      ),
      cy: innerHeight + 8 + (idx % 2 === 0 ? -1.5 : 1.5),
    }));

    return {
      width,
      height,
      margin,
      innerWidth,
      innerHeight,
      xScale,
      yScale,
      densityLinePath,
      densityAreaPath,
      medianX,
      meanX,
      cutoffX,
      xTicks,
      yTicks,
      barRects,
      rugDots,
    };
  }, [distribution]);

  const focusedBin: CouncilLatencyHistogramBin | null =
    focusedBinIndex !== null
      ? distribution.bins[focusedBinIndex] ?? null
      : null;

  const sparklineTooltip: {
    data: HistogramPersona5mSparklineTooltip;
    anchorLeftPct: number;
  } | null = useMemo(() => {
    if (!hoveredPersonaState) return null;
    const entry = distribution.activePersonas.find(
      (p) => p.personaId === hoveredPersonaState.personaId
    );
    if (!entry) return null;

    const matchingBin =
      hoveredPersonaState.binIndex !== null
        ? distribution.bins[hoveredPersonaState.binIndex] ?? null
        : distribution.bins.find((b) =>
            b.personaIds.includes(entry.personaId)
          ) ?? null;

    const data = buildHistogramPersona5mSparklineTooltip(
      entry,
      distribution.statisticalOutlierCutoffMs,
      {
        width: 186,
        height: 40,
        binRangeLabel: matchingBin?.rangeLabel ?? null,
        binPersonas: matchingBin?.personas ?? [entry],
      }
    );

    const rawXPct =
      ((chartGeometry.margin.left +
        chartGeometry.xScale(
          Math.min(
            distribution.domainMaxMs,
            Math.max(0, entry.currentLatencyMs)
          )
        )) /
        chartGeometry.width) *
      100;
    const anchorLeftPct = Math.max(22, Math.min(78, rawXPct));

    return {
      data,
      anchorLeftPct,
    };
  }, [hoveredPersonaState, distribution, chartGeometry]);

  return (
    <section
      aria-label="Council Fleet Latency Distribution D3 Histogram"
      data-testid={`${testIdPrefix}-panel`}
      data-active-personas={distribution.activePersonaCount}
      data-muted-personas={distribution.mutedPersonaCount}
      data-outlier-count={distribution.outlierCount}
      data-outlier-personas={distribution.outlierPersonaIds.join(',')}
      data-outlier-cutoff-ms={distribution.statisticalOutlierCutoffMs}
      data-outlier-threshold-mode={
        distribution.isCustomOutlierThreshold ? 'custom' : 'auto'
      }
      data-hovered-persona={sparklineTooltip?.data.personaId ?? ''}
      data-median-ms={distribution.medianMs}
      data-mean-ms={distribution.meanMs}
      data-spread-ms={distribution.spreadMs}
      data-bin-count={distribution.bins.length}
      className="w-full rounded-lg bg-[#090416]/95 border border-[#A855F7]/45 px-2.5 py-2 text-[10px] leading-tight font-mono-num text-[#E9D5FF] shadow-[0_8px_24px_rgba(0,0,0,0.65)] space-y-1.5"
    >
      {/* Top Header Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-1 border-b border-[#8B5CF6]/25">
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          <span
            data-testid={`${testIdPrefix}-title`}
            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#A855F7]/20 border border-[#A855F7]/55 text-white font-bold text-[10px] leading-tight uppercase tracking-wide shrink-0"
          >
            <BarChart3 className="w-3 h-3 text-[#00F59B]" />
            <span>Latency Distribution</span>
          </span>

          <span
            data-testid={`${testIdPrefix}-active-summary`}
            className="px-1.5 py-0.5 rounded bg-[#120926] border border-[#8B5CF6]/35 text-[#C4B5FD] text-[10px] leading-tight whitespace-nowrap"
          >
            Active Fleet:{' '}
            <strong className="text-[#00F59B]">
              {distribution.activePersonaCount}/{distribution.totalPersonaCount}
            </strong>
            {distribution.mutedPersonaCount > 0
              ? ` (${distribution.mutedPersonaCount} Muted)`
              : ''}
          </span>

          <span
            data-testid={`${testIdPrefix}-stats-pill`}
            className="px-1.5 py-0.5 rounded bg-[#120926] border border-[#8B5CF6]/35 text-[#E2E8F0] text-[10px] leading-tight whitespace-nowrap"
          >
            Median <strong className="text-[#00F59B]">{distribution.medianMs}ms</strong> · Mean{' '}
            <strong className="text-[#22D3EE]">{distribution.meanMs}ms</strong> · IQR{' '}
            <strong className="text-[#C084FC]">{distribution.iqrMs}ms</strong> · Spread{' '}
            <strong className="text-[#F59E0B]">{distribution.spreadMs}ms</strong>
          </span>

          <span
            data-testid={`${testIdPrefix}-outlier-status-badge`}
            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] leading-tight font-bold whitespace-nowrap ${
              distribution.outlierCount > 0
                ? 'bg-[#FF3B5C]/20 border-[#FF3B5C] text-[#FFE4E8] shadow-[0_0_10px_rgba(255,59,92,0.3)]'
                : 'bg-[#00F59B]/15 border-[#00F59B]/55 text-[#00F59B]'
            }`}
          >
            {distribution.outlierCount > 0 ? (
              <>
                <AlertTriangle className="w-2.5 h-2.5 text-[#FF3B5C] shrink-0" />
                <span>
                  {distribution.outlierCount} Outlier
                  {distribution.outlierCount === 1 ? '' : 's'} (
                  {distribution.outlierPersonaIds.join(', ')})
                </span>
              </>
            ) : (
              <>
                <CheckCircle2 className="w-2.5 h-2.5 text-[#00F59B] shrink-0" />
                <span>0 Outliers (Fleet Nominal)</span>
              </>
            )}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1 shrink-0">
          {/* Dynamic Outlier Threshold (ms) Slider Control */}
          <div
            data-testid={`${testIdPrefix}-threshold-control`}
            className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-[#080512] border border-[#A855F7]/45 text-[10px] leading-tight"
          >
            <span className="inline-flex items-center gap-1 text-[#C4B5FD] font-bold uppercase tracking-wide whitespace-nowrap">
              <SlidersHorizontal className="w-2.5 h-2.5 text-[#F59E0B]" />
              <span>Outlier Cutoff</span>
            </span>
            <input
              type="range"
              min={25}
              max={220}
              step={5}
              value={sliderValueMs}
              aria-label="Outlier Latency Threshold (ms)"
              data-testid={`${testIdPrefix}-threshold-slider`}
              onChange={(e) => handleThresholdUpdate(Number(e.target.value))}
              className="w-20 h-1.5 accent-[#FF3B5C] bg-[#1E1038] rounded-lg cursor-pointer"
            />
            <span
              data-testid={`${testIdPrefix}-threshold-value`}
              className={`px-1 py-0.2 rounded border font-bold whitespace-nowrap ${
                distribution.isCustomOutlierThreshold
                  ? 'bg-[#F59E0B]/20 border-[#F59E0B] text-[#FDE68A]'
                  : 'bg-[#FF3B5C]/20 border-[#FF3B5C]/65 text-[#FFE4E8]'
              }`}
            >
              ≥{distribution.statisticalOutlierCutoffMs}ms{' '}
              <span className="opacity-80 text-[10px] leading-tight">
                ({distribution.isCustomOutlierThreshold ? 'CUSTOM' : 'AUTO'})
              </span>
            </span>
            {distribution.isCustomOutlierThreshold && (
              <button
                type="button"
                data-testid={`${testIdPrefix}-threshold-reset`}
                onClick={() => handleThresholdUpdate(null)}
                title={`Reset to automatic statistical fleet cutoff (${distribution.autoStatisticalOutlierCutoffMs}ms)`}
                className="inline-flex items-center gap-0.5 px-1 py-0.2 rounded bg-[#160B30] border border-[#A855F7]/50 text-[#C4B5FD] hover:text-white hover:border-[#00F59B] cursor-pointer font-bold text-[10px] leading-tight"
              >
                <RotateCcw className="w-2 h-2" />
                <span>Auto</span>
              </button>
            )}
          </div>

          {/* Bin Granularity Selector */}
          <div
            data-testid={`${testIdPrefix}-bin-mode-group`}
            className="inline-flex items-center rounded bg-[#080512] border border-[#8B5CF6]/35 p-0.5 text-[10px] leading-tight"
          >
            <button
              type="button"
              data-testid={`${testIdPrefix}-bin-mode-8`}
              aria-pressed={binCountMode === 8}
              onClick={() => {
                setBinCountMode(8);
                setFocusedBinIndex(null);
              }}
              className={`px-1.5 py-0.5 rounded cursor-pointer font-bold transition-colors ${
                binCountMode === 8
                  ? 'bg-[#A855F7]/35 text-white'
                  : 'text-[#A78BFA] hover:text-white'
              }`}
            >
              8 Bins ({distribution.binStepMs}ms)
            </button>
            <button
              type="button"
              data-testid={`${testIdPrefix}-bin-mode-5`}
              aria-pressed={binCountMode === 5}
              onClick={() => {
                setBinCountMode(5);
                setFocusedBinIndex(null);
              }}
              className={`px-1.5 py-0.5 rounded cursor-pointer font-bold transition-colors ${
                binCountMode === 5
                  ? 'bg-[#A855F7]/35 text-white'
                  : 'text-[#A78BFA] hover:text-white'
              }`}
            >
              5 Bins
            </button>
          </div>

          {distribution.outlierCount > 0 && onSelectPersonas && (
            <button
              type="button"
              data-testid={`${testIdPrefix}-select-outliers-btn`}
              onClick={() => onSelectPersonas(distribution.outlierPersonaIds)}
              title={`Select outlier personas (${distribution.outlierPersonaIds.join(', ')}) for batch actions`}
              className="px-1.5 py-0.5 rounded bg-[#F59E0B]/20 border border-[#F59E0B] text-[#FDE68A] hover:bg-[#F59E0B]/30 cursor-pointer font-bold text-[10px] leading-tight whitespace-nowrap"
            >
              Select Outliers ({distribution.outlierCount})
            </button>
          )}

          {distribution.outlierCount > 0 && onMuteOutliers && (
            <button
              type="button"
              data-testid={`${testIdPrefix}-mute-outliers-btn`}
              onClick={() => onMuteOutliers(distribution.outlierPersonaIds)}
              title={`Immediately mute all ${distribution.outlierCount} outlier persona(s) (${distribution.outlierPersonaIds.join(', ')})`}
              className="px-1.5 py-0.5 rounded bg-[#FF3B5C]/25 border border-[#FF3B5C] text-[#FFE4E8] hover:bg-[#FF3B5C]/35 cursor-pointer font-bold text-[10px] leading-tight whitespace-nowrap"
            >
              Mute Outliers
            </button>
          )}

          {onClose && (
            <button
              type="button"
              data-testid={`${testIdPrefix}-collapse-btn`}
              onClick={onClose}
              title="Collapse Latency Distribution panel"
              className="px-1.5 py-0.5 rounded bg-[#120926] border border-[#8B5CF6]/45 text-[#C4B5FD] hover:text-white hover:border-[#A855F7] cursor-pointer text-[10px] leading-tight font-bold"
            >
              Hide
            </button>
          )}
        </div>
      </div>

      {/* Main Content Grid: Left D3 Histogram SVG + Right Outlier Quick-Identification Panel */}
      <div className="grid grid-cols-12 gap-2 items-stretch">
        {/* Left 8 Columns: Live D3 SVG Histogram */}
        <div
          data-testid={`${testIdPrefix}-histogram-card`}
          onMouseLeave={() => {
            setFocusedBinIndex(null);
            setHoveredPersonaState(null);
          }}
          className="col-span-8 relative rounded bg-[#06030F]/95 border border-[#8B5CF6]/25 p-1.5 flex flex-col justify-between"
        >
          {/* Hover-Triggered D3 5-Minute Persona Latency Sparkline Tooltip */}
          {sparklineTooltip && (
            <div
              role="tooltip"
              aria-label={`${sparklineTooltip.data.personaId} 5-minute latency trend sparkline`}
              data-testid={`${testIdPrefix}-persona-sparkline-tooltip`}
              data-persona-id={sparklineTooltip.data.personaId}
              data-current-ms={sparklineTooltip.data.currentLatencyMs}
              data-min-5m-ms={sparklineTooltip.data.min5mMs}
              data-max-5m-ms={sparklineTooltip.data.max5mMs}
              data-avg-5m-ms={sparklineTooltip.data.avg5mMs}
              data-delta-5m-ms={sparklineTooltip.data.delta5mMs}
              data-predicted-15m-ms={
                sparklineTooltip.data.predictedLatency15m.predictedLatency15mMs
              }
              data-predicted-15m-delta-ms={
                sparklineTooltip.data.predictedLatency15m.projectedDelta15mMs
              }
              data-predicted-15m-exceeds={String(
                sparklineTooltip.data.predictedLatency15m.willExceedThreshold
              )}
              data-latency-highlighted={String(
                sparklineTooltip.data.predictedLatency15m.highlightLatencyValue
              )}
              data-sample-count={sparklineTooltip.data.samples5mMs.length}
              style={{ left: `${sparklineTooltip.anchorLeftPct}%` }}
              className="
                absolute top-1.5 z-30 w-[224px] -translate-x-1/2
                rounded-md bg-[#0B051D]/96 border border-[#A855F7]/75
                px-2 py-1.5 text-[10px] leading-tight font-mono-num text-[#E9D5FF]
                shadow-[0_10px_28px_rgba(0,0,0,0.88),0_0_14px_rgba(168,85,247,0.28)]
                backdrop-blur-md space-y-1
              "
            >
              {/* Tooltip Header: Persona + Model + Current Latency */}
              <div className="flex items-center justify-between gap-1 border-b border-[#8B5CF6]/25 pb-0.5">
                <div className="flex items-center gap-1 min-w-0">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: sparklineTooltip.data.colorHex }}
                  />
                  <span
                    data-testid={`${testIdPrefix}-sparkline-tooltip-persona`}
                    className="font-bold text-[10px] leading-tight text-white truncate"
                  >
                    {sparklineTooltip.data.personaId}
                  </span>
                  <span className="text-[10px] leading-tight text-[#22D3EE] truncate">
                    ({sparklineTooltip.data.modelBadge})
                  </span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <span
                    data-testid={`${testIdPrefix}-sparkline-tooltip-current`}
                    data-latency-highlighted={String(
                      sparklineTooltip.data.predictedLatency15m
                        .highlightLatencyValue
                    )}
                    className={`font-bold text-[10px] leading-tight ${
                      sparklineTooltip.data.predictedLatency15m
                        .highlightLatencyValue
                        ? 'px-1 py-0.1 rounded border'
                        : ''
                    }`}
                    style={
                      sparklineTooltip.data.predictedLatency15m
                        .highlightLatencyValue
                        ? {
                            color:
                              sparklineTooltip.data.predictedLatency15m
                                .highlightColorHex,
                            backgroundColor:
                              sparklineTooltip.data.predictedLatency15m
                                .highlightBadgeBg,
                            borderColor:
                              sparklineTooltip.data.predictedLatency15m
                                .highlightBorderHex,
                            boxShadow:
                              sparklineTooltip.data.predictedLatency15m
                                .highlightGlowCss,
                          }
                        : { color: sparklineTooltip.data.colorHex }
                    }
                  >
                    {sparklineTooltip.data.currentLatencyMs}ms
                  </span>
                  <span className="px-1 py-0.1 rounded bg-[#A855F7]/20 border border-[#A855F7]/50 text-[#E9D5FF] font-bold text-[10px] leading-tight uppercase">
                    5m D3
                  </span>
                </div>
              </div>

              {/* Multi-Persona Bin Switcher Pills (when hovering a bin with >1 persona) */}
              {sparklineTooltip.data.binPersonas.length > 1 && (
                <div
                  data-testid={`${testIdPrefix}-sparkline-tooltip-bin-personas`}
                  className="flex flex-wrap items-center gap-0.5 pb-0.5 border-b border-[#8B5CF6]/20"
                >
                  <span className="text-[10px] leading-tight text-[#A78BFA] mr-0.5">
                    Bin:
                  </span>
                  {sparklineTooltip.data.binPersonas.map((bp) => {
                    const isActive =
                      bp.personaId === sparklineTooltip.data.personaId;
                    return (
                      <button
                        key={bp.personaId}
                        type="button"
                        data-testid={`${testIdPrefix}-tooltip-persona-btn-${bp.personaId}`}
                        onMouseEnter={() =>
                          setHoveredPersonaState((prev) => ({
                            personaId: bp.personaId,
                            binIndex: prev?.binIndex ?? null,
                          }))
                        }
                        onClick={() =>
                          setHoveredPersonaState((prev) => ({
                            personaId: bp.personaId,
                            binIndex: prev?.binIndex ?? null,
                          }))
                        }
                        className={`px-1 py-0.1 rounded border text-[10px] leading-tight font-bold cursor-pointer transition-colors ${
                          isActive
                            ? 'bg-[#A855F7]/35 border-[#00F59B] text-white'
                            : 'bg-[#120926] border-[#8B5CF6]/35 text-[#C4B5FD] hover:text-white'
                        }`}
                      >
                        {bp.shortLabel}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* D3 5-Minute Sparkline SVG */}
              <div className="rounded bg-[#06020E]/90 border border-[#8B5CF6]/25 px-1 py-0.5">
                <svg
                  data-testid={`${testIdPrefix}-persona-sparkline-svg`}
                  viewBox={`0 0 ${sparklineTooltip.data.width} ${sparklineTooltip.data.height}`}
                  className="w-full h-[38px] overflow-visible select-none"
                >
                  <defs>
                    <linearGradient
                      id="d3-persona-5m-spark-grad"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop
                        offset="0%"
                        stopColor={sparklineTooltip.data.colorHex}
                        stopOpacity={0.38}
                      />
                      <stop
                        offset="100%"
                        stopColor={sparklineTooltip.data.colorHex}
                        stopOpacity={0.03}
                      />
                    </linearGradient>
                  </defs>

                  {/* P50 Baseline Reference Line */}
                  <line
                    data-testid={`${testIdPrefix}-sparkline-p50-line`}
                    x1={4}
                    x2={sparklineTooltip.data.width - 4}
                    y1={sparklineTooltip.data.p50LineY}
                    y2={sparklineTooltip.data.p50LineY}
                    stroke="rgba(34, 211, 238, 0.42)"
                    strokeWidth={0.9}
                    strokeDasharray="2,2"
                  />

                  {/* Statistical Outlier Cutoff Reference Line (when within domain) */}
                  {sparklineTooltip.data.cutoffLineY !== null && (
                    <line
                      data-testid={`${testIdPrefix}-sparkline-cutoff-line`}
                      x1={4}
                      x2={sparklineTooltip.data.width - 4}
                      y1={sparklineTooltip.data.cutoffLineY}
                      y2={sparklineTooltip.data.cutoffLineY}
                      stroke="rgba(255, 59, 92, 0.65)"
                      strokeWidth={0.9}
                      strokeDasharray="3,2"
                    />
                  )}

                  {/* D3 Monotone Area & Line Paths */}
                  <path
                    data-testid={`${testIdPrefix}-sparkline-area-path`}
                    d={sparklineTooltip.data.areaPath}
                    fill="url(#d3-persona-5m-spark-grad)"
                  />
                  <path
                    data-testid={`${testIdPrefix}-sparkline-line-path`}
                    d={sparklineTooltip.data.linePath}
                    fill="none"
                    stroke={sparklineTooltip.data.colorHex}
                    strokeWidth={1.6}
                    strokeLinecap="round"
                  />

                  {/* Sample Dots Along 5m Curve */}
                  {sparklineTooltip.data.points.map((pt) => (
                    <circle
                      key={`pt-${pt.index}`}
                      cx={pt.x}
                      cy={pt.y}
                      r={
                        pt.index ===
                        sparklineTooltip.data.points.length - 1
                          ? 2.5
                          : 1.1
                      }
                      fill={
                        pt.isAboveCutoff
                          ? '#FF3B5C'
                          : sparklineTooltip.data.colorHex
                      }
                      stroke="#080512"
                      strokeWidth={0.6}
                    />
                  ))}
                </svg>

                {/* Time Axis Labels (-5m .. Now) */}
                <div className="flex items-center justify-between text-[10px] leading-tight text-[#A78BFA] leading-none pt-0.5">
                  <span>-5.0m</span>
                  <span>
                    P50 {sparklineTooltip.data.p50Ms}ms · p95{' '}
                    {sparklineTooltip.data.p95Ms}ms
                  </span>
                  <span className="text-[#00F59B] font-bold">Now</span>
                </div>
              </div>

              {/* 5m Trend Summary Footer */}
              <div className="flex items-center justify-between gap-1 text-[10px] leading-tight pt-0.5">
                <span
                  data-testid={`${testIdPrefix}-sparkline-tooltip-delta`}
                  className="font-bold"
                  style={{ color: sparklineTooltip.data.trend5mColorHex }}
                >
                  {sparklineTooltip.data.trend5mArrow}{' '}
                  {sparklineTooltip.data.formattedDelta5m}
                </span>
                <span
                  data-testid={`${testIdPrefix}-sparkline-tooltip-range`}
                  className="text-[#C4B5FD]"
                >
                  Min {sparklineTooltip.data.min5mMs} · Avg{' '}
                  {sparklineTooltip.data.avg5mMs} · Max{' '}
                  {sparklineTooltip.data.max5mMs}ms
                </span>
              </div>

              {/* 15-Minute Predicted Latency Row (Projected from Sparkline Trend) */}
              <div
                data-testid={`${testIdPrefix}-sparkline-tooltip-predicted-15m`}
                data-predicted-ms={
                  sparklineTooltip.data.predictedLatency15m
                    .predictedLatency15mMs
                }
                data-projected-delta-ms={
                  sparklineTooltip.data.predictedLatency15m.projectedDelta15mMs
                }
                data-threshold-ms={
                  sparklineTooltip.data.predictedLatency15m.thresholdMs
                }
                data-will-exceed-threshold={String(
                  sparklineTooltip.data.predictedLatency15m.willExceedThreshold
                )}
                data-highlight-latency={String(
                  sparklineTooltip.data.predictedLatency15m
                    .highlightLatencyValue
                )}
                style={
                  sparklineTooltip.data.predictedLatency15m.willExceedThreshold
                    ? {
                        backgroundColor:
                          sparklineTooltip.data.predictedLatency15m
                            .highlightBadgeBg,
                        borderColor:
                          sparklineTooltip.data.predictedLatency15m
                            .highlightBorderHex,
                        boxShadow:
                          sparklineTooltip.data.predictedLatency15m
                            .highlightGlowCss,
                      }
                    : undefined
                }
                className={`rounded border px-1.5 py-0.5 flex items-center justify-between gap-1 text-[10px] leading-tight tabular-nums ${
                  sparklineTooltip.data.predictedLatency15m.willExceedThreshold
                    ? 'font-bold'
                    : 'bg-[#080512]/80 border-[#8B5CF6]/25 text-[#C4B5FD]'
                }`}
              >
                <span className="uppercase tracking-tight text-[#C084FC] font-bold shrink-0">
                  Pred 15m
                </span>
                <span
                  data-testid={`${testIdPrefix}-sparkline-tooltip-predicted-15m-value`}
                  data-highlighted={String(
                    sparklineTooltip.data.predictedLatency15m
                      .highlightLatencyValue
                  )}
                  style={{
                    color:
                      sparklineTooltip.data.predictedLatency15m
                        .highlightColorHex,
                  }}
                  className="font-bold truncate text-right"
                >
                  {
                    sparklineTooltip.data.predictedLatency15m
                      .predictedLatency15mMs
                  }
                  ms (
                  {sparklineTooltip.data.predictedLatency15m.formattedDelta15m})
                  {sparklineTooltip.data.predictedLatency15m.willExceedThreshold
                    ? ` >${sparklineTooltip.data.predictedLatency15m.thresholdMs}ms ⚠`
                    : ''}
                </span>
              </div>
            </div>
          )}

          <svg
            data-testid={`${testIdPrefix}-svg`}
            viewBox={`0 0 ${chartGeometry.width} ${chartGeometry.height}`}
            className="w-full h-[126px] overflow-visible select-none"
          >
            <defs>
              <linearGradient
                id="d3-hist-nominal-grad"
                x1="0"
                y1="0"
                x2="0"
                y2="1"
              >
                <stop offset="0%" stopColor="#00F59B" stopOpacity={0.88} />
                <stop offset="100%" stopColor="#00F59B" stopOpacity={0.22} />
              </linearGradient>
              <linearGradient
                id="d3-hist-warning-grad"
                x1="0"
                y1="0"
                x2="0"
                y2="1"
              >
                <stop offset="0%" stopColor="#F59E0B" stopOpacity={0.9} />
                <stop offset="100%" stopColor="#F59E0B" stopOpacity={0.25} />
              </linearGradient>
              <linearGradient
                id="d3-hist-critical-grad"
                x1="0"
                y1="0"
                x2="0"
                y2="1"
              >
                <stop offset="0%" stopColor="#FF3B5C" stopOpacity={0.92} />
                <stop offset="100%" stopColor="#FF3B5C" stopOpacity={0.28} />
              </linearGradient>
              <linearGradient
                id="d3-hist-density-area"
                x1="0"
                y1="0"
                x2="0"
                y2="1"
              >
                <stop offset="0%" stopColor="#A855F7" stopOpacity={0.22} />
                <stop offset="100%" stopColor="#A855F7" stopOpacity={0.02} />
              </linearGradient>
            </defs>

            <g
              transform={`translate(${chartGeometry.margin.left}, ${chartGeometry.margin.top})`}
            >
              {/* Shaded Outlier Tail Zone */}
              {chartGeometry.cutoffX < chartGeometry.innerWidth && (
                <rect
                  data-testid={`${testIdPrefix}-outlier-zone`}
                  x={chartGeometry.cutoffX}
                  y={0}
                  width={Math.max(
                    0,
                    chartGeometry.innerWidth - chartGeometry.cutoffX
                  )}
                  height={chartGeometry.innerHeight}
                  fill="rgba(255, 59, 92, 0.08)"
                />
              )}

              {/* Horizontal Y Grid Lines */}
              {chartGeometry.yTicks.map((yt) => (
                <g key={`yt-${yt.val}`}>
                  <line
                    x1={0}
                    x2={chartGeometry.innerWidth}
                    y1={yt.y}
                    y2={yt.y}
                    stroke="rgba(139, 92, 246, 0.16)"
                    strokeDasharray={yt.val === 0 ? undefined : '2,2'}
                  />
                  <text
                    x={-6}
                    y={yt.y + 3}
                    textAnchor="end"
                    fill="#A78BFA"
                    fontSize="7.5"
                  >
                    {yt.val}p
                  </text>
                </g>
              ))}

              {/* Smooth D3 Density Curve Backdrop */}
              {distribution.activePersonaCount > 0 && (
                <>
                  <path
                    d={chartGeometry.densityAreaPath}
                    fill="url(#d3-hist-density-area)"
                  />
                  <path
                    d={chartGeometry.densityLinePath}
                    fill="none"
                    stroke="rgba(168, 85, 247, 0.45)"
                    strokeWidth={1.25}
                    strokeDasharray="3,2"
                  />
                </>
              )}

              {/* Fleet Median Reference Line */}
              {distribution.activePersonaCount > 0 && (
                <g data-testid={`${testIdPrefix}-median-line`}>
                  <line
                    x1={chartGeometry.medianX}
                    x2={chartGeometry.medianX}
                    y1={-4}
                    y2={chartGeometry.innerHeight}
                    stroke="#00F59B"
                    strokeWidth={1.2}
                    strokeDasharray="3,2"
                  />
                  <text
                    x={chartGeometry.medianX + 3}
                    y={-6}
                    fill="#00F59B"
                    fontSize="7"
                    fontWeight="bold"
                  >
                    P50 {distribution.medianMs}ms
                  </text>
                </g>
              )}

              {/* Fleet Mean Reference Line */}
              {distribution.activePersonaCount > 0 &&
                Math.abs(chartGeometry.meanX - chartGeometry.medianX) > 22 && (
                  <g data-testid={`${testIdPrefix}-mean-line`}>
                    <line
                      x1={chartGeometry.meanX}
                      x2={chartGeometry.meanX}
                      y1={-4}
                      y2={chartGeometry.innerHeight}
                      stroke="#22D3EE"
                      strokeWidth={1.1}
                      strokeDasharray="2,2"
                    />
                    <text
                      x={chartGeometry.meanX + 3}
                      y={-6}
                      fill="#22D3EE"
                      fontSize="7"
                      fontWeight="bold"
                    >
                      μ {distribution.meanMs}ms
                    </text>
                  </g>
                )}

              {/* Outlier Cutoff / Threshold Reference Line */}
              <g data-testid={`${testIdPrefix}-cutoff-line`}>
                <line
                  x1={chartGeometry.cutoffX}
                  x2={chartGeometry.cutoffX}
                  y1={-4}
                  y2={chartGeometry.innerHeight}
                  stroke="#FF3B5C"
                  strokeWidth={1.3}
                  strokeDasharray="4,2"
                />
                <text
                  x={
                    chartGeometry.cutoffX < 95
                      ? Math.max(2, chartGeometry.cutoffX + 4)
                      : Math.min(
                          chartGeometry.innerWidth - 2,
                          chartGeometry.cutoffX - 3
                        )
                  }
                  y={
                    Math.abs(chartGeometry.cutoffX - chartGeometry.medianX) <
                      65 ||
                    Math.abs(chartGeometry.cutoffX - chartGeometry.meanX) < 65
                      ? 8
                      : -6
                  }
                  textAnchor={chartGeometry.cutoffX < 95 ? 'start' : 'end'}
                  fill="#FF3B5C"
                  fontSize="7"
                  fontWeight="bold"
                >
                  Outlier Cutoff &gt;{distribution.statisticalOutlierCutoffMs}ms
                </text>
              </g>

              {/* D3 Histogram Bars */}
              {chartGeometry.barRects.map(
                ({ bin, x, y, width, height, centerX }) => {
                  const isFocused = focusedBinIndex === bin.binIndex;
                  const fillUrl =
                    bin.count === 0
                      ? 'rgba(59, 29, 112, 0.35)'
                      : bin.maxSeverity === 'critical-outlier'
                        ? 'url(#d3-hist-critical-grad)'
                        : bin.maxSeverity === 'moderate-outlier'
                          ? 'url(#d3-hist-warning-grad)'
                          : 'url(#d3-hist-nominal-grad)';
                  const strokeColor =
                    bin.count === 0
                      ? 'rgba(139, 92, 246, 0.25)'
                      : bin.binColorHex;

                  return (
                    <g
                      key={`bin-${bin.binIndex}`}
                      data-testid={`${testIdPrefix}-bin-${bin.binIndex}`}
                      data-bin-range={bin.compactRangeLabel}
                      data-bin-count={bin.count}
                      data-bin-has-outliers={String(bin.hasOutliers)}
                      data-bin-personas={bin.personaIds.join(',')}
                      onClick={() => {
                        setFocusedBinIndex((prev) =>
                          prev === bin.binIndex ? null : bin.binIndex
                        );
                        if (bin.personas.length > 0) {
                          setHoveredPersonaState({
                            personaId: bin.personas[0].personaId,
                            binIndex: bin.binIndex,
                          });
                        }
                        if (bin.personaIds.length > 0 && onSelectPersonas) {
                          onSelectPersonas(bin.personaIds);
                        }
                      }}
                      onMouseEnter={() => {
                        setFocusedBinIndex(bin.binIndex);
                        if (bin.personas.length > 0) {
                          setHoveredPersonaState((prev) => {
                            if (
                              prev &&
                              bin.personaIds.includes(prev.personaId)
                            ) {
                              return {
                                personaId: prev.personaId,
                                binIndex: bin.binIndex,
                              };
                            }
                            return {
                              personaId: bin.personas[0].personaId,
                              binIndex: bin.binIndex,
                            };
                          });
                        } else {
                          setHoveredPersonaState(null);
                        }
                      }}
                      className="cursor-pointer"
                    >
                      <title>
                        {`${bin.rangeLabel}: ${bin.count} active persona(s)${
                          bin.personaIds.length > 0
                            ? ` (${bin.personas
                                .map(
                                  (p) => `${p.shortLabel} ${p.currentLatencyMs}ms`
                                )
                                .join(', ')})`
                            : ''
                        }`}
                      </title>
                      <rect
                        x={x}
                        y={y}
                        width={width}
                        height={height}
                        rx={2}
                        fill={fillUrl}
                        stroke={isFocused ? '#FFFFFF' : strokeColor}
                        strokeWidth={isFocused ? 1.5 : 1}
                      />

                      {/* Count & Persona Callout Label Above Bar */}
                      {bin.count > 0 && (
                        <>
                          <text
                            x={centerX}
                            y={Math.max(8, y - 3)}
                            textAnchor="middle"
                            fill={bin.hasOutliers ? '#FFE4E8' : '#E9D5FF'}
                            fontSize="7.5"
                            fontWeight="bold"
                          >
                            {bin.count === 1
                              ? `${bin.personas[0].shortLabel} (${bin.personas[0].currentLatencyMs}ms)`
                              : `${bin.count}p (${bin.sharePct}%)`}
                          </text>
                        </>
                      )}
                    </g>
                  );
                }
              )}

              {/* Individual Active Persona Rug-Plot Dots Along Bottom Axis */}
              {chartGeometry.rugDots.map(({ persona, cx, cy }) => {
                const isHoveredDot =
                  sparklineTooltip?.data.personaId === persona.personaId;
                return (
                  <g
                    key={`rug-${persona.personaId}`}
                    data-testid={`${testIdPrefix}-rug-dot-${persona.personaId}`}
                    data-latency-ms={persona.currentLatencyMs}
                    data-is-outlier={String(persona.isOutlier)}
                    onMouseEnter={() => {
                      const binIdx = distribution.bins.findIndex((b) =>
                        b.personaIds.includes(persona.personaId)
                      );
                      setFocusedBinIndex(binIdx >= 0 ? binIdx : null);
                      setHoveredPersonaState({
                        personaId: persona.personaId,
                        binIndex: binIdx >= 0 ? binIdx : null,
                      });
                    }}
                    onClick={() => {
                      setHoveredPersonaState({
                        personaId: persona.personaId,
                        binIndex: null,
                      });
                      onTogglePersonaSelect?.(persona.personaId);
                    }}
                    className="cursor-pointer"
                  >
                    <title>{`${persona.personaId}: ${persona.currentLatencyMs}ms (${persona.outlierReason})`}</title>
                    <circle cx={cx} cy={cy} r={7} fill="transparent" />
                    <circle
                      cx={cx}
                      cy={cy}
                      r={isHoveredDot ? 4.2 : persona.isOutlier ? 3.2 : 2.4}
                      fill={persona.colorHex}
                      stroke={isHoveredDot ? '#FFFFFF' : '#080512'}
                      strokeWidth={isHoveredDot ? 1.3 : 0.9}
                    />
                  </g>
                );
              })}

              {/* X-Axis Tick Labels (ms) */}
              {chartGeometry.xTicks.map((xt) => (
                <g
                  key={`xt-${xt.val}`}
                  transform={`translate(${xt.x}, ${chartGeometry.innerHeight})`}
                >
                  <line y1={0} y2={4} stroke="rgba(167, 139, 250, 0.4)" />
                  <text
                    y={18}
                    textAnchor="middle"
                    fill="#C4B5FD"
                    fontSize="7.5"
                  >
                    {xt.val}ms
                  </text>
                </g>
              ))}
            </g>
          </svg>

          {/* Bottom Legend / Focused Bin Inspector Strip */}
          <div
            data-testid={`${testIdPrefix}-bin-inspector`}
            className="flex flex-wrap items-center justify-between gap-1.5 pt-1 border-t border-[#8B5CF6]/20 text-[10px] leading-tight"
          >
            {focusedBin ? (
              <div className="flex flex-wrap items-center gap-1.5 text-[#E9D5FF]">
                <span className="font-bold text-[#00F59B]">
                  Bin {focusedBin.rangeLabel}:
                </span>
                <span>
                  {focusedBin.count} active persona
                  {focusedBin.count === 1 ? '' : 's'} ({focusedBin.sharePct}% of fleet)
                </span>
                {focusedBin.personas.map((p) => {
                  const isHoveredPill =
                    sparklineTooltip?.data.personaId === p.personaId;
                  return (
                    <button
                      key={p.personaId}
                      type="button"
                      data-testid={`${testIdPrefix}-bin-persona-pill-${p.personaId}`}
                      onMouseEnter={() =>
                        setHoveredPersonaState({
                          personaId: p.personaId,
                          binIndex: focusedBin.binIndex,
                        })
                      }
                      onClick={() => onTogglePersonaSelect?.(p.personaId)}
                      className={`px-1 py-0.2 rounded bg-[#160B30] border font-bold cursor-pointer transition-colors ${
                        isHoveredPill
                          ? 'border-white shadow-[0_0_6px_rgba(168,85,247,0.5)]'
                          : 'border-[#8B5CF6]/40 hover:border-white/70'
                      }`}
                      style={{ color: p.colorHex }}
                    >
                      {p.shortLabel} {p.currentLatencyMs}ms
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2 text-[#C4B5FD]">
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-xs bg-[#00F59B] inline-block" />
                  <span>Nominal Cluster</span>
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-xs bg-[#F59E0B] inline-block" />
                  <span>Moderate Outlier</span>
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-xs bg-[#FF3B5C] inline-block" />
                  <span>Critical Outlier (&gt;{distribution.statisticalOutlierCutoffMs}ms)</span>
                </span>
              </div>
            )}
            <span className="text-[#A78BFA] shrink-0">
              Hover any bar or dot for 5m D3 trend · Click to select
            </span>
          </div>
        </div>

        {/* Right 4 Columns: Outlier Quick-Identification & Action List */}
        <div
          data-testid={`${testIdPrefix}-outlier-list`}
          className="col-span-4 rounded bg-[#06030F]/95 border border-[#8B5CF6]/25 p-1.5 flex flex-col justify-between gap-1"
        >
          <div className="flex items-center justify-between gap-1 pb-1 border-b border-[#8B5CF6]/20">
            <span className="inline-flex items-center gap-1 text-[10px] leading-tight font-bold uppercase tracking-wide text-[#C084FC]">
              <Crosshair className="w-2.5 h-2.5 text-[#FF3B5C]" />
              <span>Fleet Outlier Identification</span>
            </span>
            <span className="text-[10px] leading-tight text-[#A78BFA]">
              Cutoff &gt;{distribution.statisticalOutlierCutoffMs}ms
            </span>
          </div>

          {distribution.outliers.length > 0 ? (
            <div className="space-y-1 flex-1 flex flex-col justify-center">
              {distribution.outliers.map((outlier: CouncilLatencyHistogramPersonaEntry) => {
                const isSelected = selectedPersonas.includes(outlier.personaId);
                return (
                  <div
                    key={outlier.personaId}
                    data-testid={`${testIdPrefix}-outlier-card-${outlier.personaId}`}
                    data-persona-id={outlier.personaId}
                    data-latency-ms={outlier.currentLatencyMs}
                    data-zscore={outlier.zScoreVsActiveFleet}
                    data-severity={outlier.outlierSeverity}
                    onMouseEnter={() => {
                      const binIdx = distribution.bins.findIndex((b) =>
                        b.personaIds.includes(outlier.personaId)
                      );
                      setFocusedBinIndex(binIdx >= 0 ? binIdx : null);
                      setHoveredPersonaState({
                        personaId: outlier.personaId,
                        binIndex: binIdx >= 0 ? binIdx : null,
                      });
                    }}
                    onMouseLeave={() => {
                      setFocusedBinIndex(null);
                      setHoveredPersonaState(null);
                    }}
                    className={`rounded border px-2 py-1 flex flex-col gap-0.5 transition-all ${
                      outlier.outlierSeverity === 'critical-outlier'
                        ? 'bg-[#260818]/90 border-[#FF3B5C]/75'
                        : 'bg-[#241608]/90 border-[#F59E0B]/75'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <div className="flex items-center gap-1 min-w-0">
                        <ShieldAlert
                          className="w-3 h-3 shrink-0"
                          style={{ color: outlier.colorHex }}
                        />
                        <span className="font-bold text-[10px] leading-tight text-white truncate">
                          {outlier.personaId}
                        </span>
                        <span className="text-[10px] leading-tight text-[#00F59B] truncate">
                          ({outlier.modelBadge})
                        </span>
                      </div>
                      <span
                        className="font-bold text-[10px] leading-tight shrink-0"
                        style={{ color: outlier.colorHex }}
                      >
                        {outlier.currentLatencyMs}ms
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-1 text-[10px] leading-tight">
                      <span className="text-[#FFE4E8] truncate">
                        Pred 15m:{' '}
                        <strong
                          data-testid={`${testIdPrefix}-outlier-predicted-15m-${outlier.personaId}`}
                          style={{
                            color:
                              outlier.predictedLatency15m.highlightColorHex,
                          }}
                        >
                          {outlier.predictedLatency15m.predictedLatency15mMs}ms
                        </strong>{' '}
                        ({outlier.predictedLatency15m.formattedDelta15m}) · +
                        {outlier.zScoreVsActiveFleet}σ
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        {onInspectPersona1h && (
                          <button
                            type="button"
                            data-testid={`${testIdPrefix}-outlier-1h-btn-${outlier.personaId}`}
                            onClick={() => onInspectPersona1h(outlier.personaId)}
                            className="px-1.5 py-0.2 rounded bg-[#06B6D4]/20 border border-[#06B6D4]/65 text-[#22D3EE] hover:bg-[#06B6D4]/35 cursor-pointer font-bold text-[10px] leading-tight"
                          >
                            1h D3
                          </button>
                        )}
                        {onTogglePersonaSelect && (
                          <button
                            type="button"
                            data-testid={`${testIdPrefix}-outlier-select-btn-${outlier.personaId}`}
                            onClick={() => onTogglePersonaSelect(outlier.personaId)}
                            className={`px-1.5 py-0.2 rounded border cursor-pointer font-bold text-[10px] leading-tight ${
                              isSelected
                                ? 'bg-[#00F59B] border-[#00F59B] text-[#070410]'
                                : 'bg-[#120926] border-[#A855F7]/50 text-[#E9D5FF] hover:border-[#00F59B]'
                            }`}
                          >
                            {isSelected ? '✓ Selected' : 'Select'}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div
              data-testid={`${testIdPrefix}-no-outliers-state`}
              className="flex-1 rounded bg-[#081C18]/75 border border-[#00F59B]/45 px-2.5 py-2 flex flex-col justify-center gap-1"
            >
              <div className="flex items-center gap-1.5 text-[#00F59B] font-bold text-[10px] leading-tight">
                <Activity className="w-3.5 h-3.5 shrink-0" />
                <span>No Fleet Latency Outliers</span>
              </div>
              <p className="text-[10px] leading-tight text-[#D1FAE5] leading-snug">
                All {distribution.activePersonaCount} active personas are tightly
                clustered between {distribution.minActiveMs}ms and{' '}
                {distribution.maxActiveMs}ms (median {distribution.medianMs}ms).
              </p>
            </div>
          )}

          {/* Bottom Summary Bar */}
          <div
            data-testid={`${testIdPrefix}-summary-footer`}
            className="pt-1 border-t border-[#8B5CF6]/20 flex items-center justify-between text-[10px] leading-tight text-[#C4B5FD]"
          >
            <span>
              Range: {distribution.minActiveMs}–{distribution.maxActiveMs}ms
            </span>
            <span>σ ±{distribution.stdDevMs}ms</span>
          </div>
        </div>
      </div>
    </section>
  );
};
