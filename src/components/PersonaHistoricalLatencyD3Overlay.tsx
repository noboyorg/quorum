import React, { useMemo, useState } from 'react';
import * as d3 from 'd3';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Download,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  buildPersonaHistoricalLatency1hTrend,
  COUNCIL_PERSONA_IDS,
  IndividualPersonaLatencyCsvDownloadResult,
  KryptAppConfig,
  PersonaHistoricalLatency1hTrend,
  PersonaHistoricalLatencySample,
  PersonaHistoricalPatternMode,
  triggerIndividualPersonaLatencyCsvDownload,
} from '../simulation/engine';
import {
  ManualSpikeInjectionEvent,
  projectSpikeMarkersTo1hOverlayD3,
  summarizePersonaRecentSpikeIndicator,
} from '../utils/spikeInjectionMarkers';

export interface PersonaHistoricalLatencyD3OverlayProps {
  personaId: string;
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
  manualSpikeEvents?: ManualSpikeInjectionEvent[];
  onClose: () => void;
  onSelectPersona?: (personaId: string) => void;
  onToggleSpike?: (personaId: string) => void;
  onExportCsv?: (result: IndividualPersonaLatencyCsvDownloadResult) => void;
  testIdPrefix?: string;
  compact?: boolean;
}

const PATTERN_MODE_OPTIONS: {
  id: PersonaHistoricalPatternMode;
  label: string;
}[] = [
  { id: 'auto', label: 'Live 1h' },
  { id: 'persistent', label: 'Persistent' },
  { id: 'recurring', label: 'Bursts' },
  { id: 'spike', label: 'Spike Only' },
  { id: 'nominal', label: 'Nominal' },
];

export const PersonaHistoricalLatencyD3Overlay: React.FC<
  PersonaHistoricalLatencyD3OverlayProps
> = ({
  personaId,
  config,
  tickStep,
  simulateDegradedSpikes = true,
  personaSpikeBoostsMs,
  manualSpikeEvents,
  onClose,
  onSelectPersona,
  onToggleSpike,
  onExportCsv,
  testIdPrefix = 'persona-1h-d3-overlay',
  compact = false,
}) => {
  const [patternMode, setPatternMode] =
    useState<PersonaHistoricalPatternMode>('auto');
  const [showP95Envelope, setShowP95Envelope] = useState<boolean>(true);
  const [scrubIndex, setScrubIndex] = useState<number>(59); // Default to 'Now' (index 59)
  const [exportedCsvMeta, setExportedCsvMeta] = useState<{
    personaId: string;
    filename: string;
    rowCount: number;
    patternMode: PersonaHistoricalPatternMode;
  } | null>(null);

  const trend: PersonaHistoricalLatency1hTrend = useMemo(
    () =>
      buildPersonaHistoricalLatency1hTrend(personaId, config, tickStep, {
        simulateDegradedSpikes,
        personaSpikeBoostsMs,
        patternMode,
      }),
    [personaId, config, tickStep, simulateDegradedSpikes, personaSpikeBoostsMs, patternMode]
  );

  const clampedIndex = Math.max(
    0,
    Math.min(trend.samples.length - 1, scrubIndex)
  );
  const activeSample: PersonaHistoricalLatencySample =
    trend.samples[clampedIndex] || trend.samples[trend.samples.length - 1];

  // D3 coordinate geometry & path generation
  const chartGeometry = useMemo(() => {
    const width = compact ? 820 : 860;
    const height = compact ? 146 : 168;
    const margin = { top: 14, right: 18, bottom: 22, left: 42 };
    const innerWidth = width - margin.left - margin.right;
    const innerHeight = height - margin.top - margin.bottom;

    const maxSampleVal =
      d3.max(trend.samples, (d) =>
        showP95Envelope ? Math.max(d.latencyMs, d.p95EnvelopeMs) : d.latencyMs
      ) ?? 180;
    const yMax = Math.max(trend.thresholdMs + 30, maxSampleVal + 14, 100);
    const yMin = 0;

    const xScale = d3
      .scaleLinear()
      .domain([-59, 0])
      .range([0, innerWidth]);

    const yScale = d3
      .scaleLinear()
      .domain([yMin, yMax])
      .range([innerHeight, 0]);

    const lineGen = d3
      .line<PersonaHistoricalLatencySample>()
      .x((d) => xScale(d.minuteOffset))
      .y((d) => yScale(d.latencyMs))
      .curve(d3.curveMonotoneX);

    const areaGen = d3
      .area<PersonaHistoricalLatencySample>()
      .x((d) => xScale(d.minuteOffset))
      .y0(innerHeight)
      .y1((d) => yScale(d.latencyMs))
      .curve(d3.curveMonotoneX);

    const p95LineGen = d3
      .line<PersonaHistoricalLatencySample>()
      .x((d) => xScale(d.minuteOffset))
      .y((d) => yScale(d.p95EnvelopeMs))
      .curve(d3.curveMonotoneX);

    const p95BandGen = d3
      .area<PersonaHistoricalLatencySample>()
      .x((d) => xScale(d.minuteOffset))
      .y0((d) => yScale(d.latencyMs))
      .y1((d) => yScale(d.p95EnvelopeMs))
      .curve(d3.curveMonotoneX);

    const latencyLinePath = lineGen(trend.samples) || '';
    const latencyAreaPath = areaGen(trend.samples) || '';
    const p95LinePath = p95LineGen(trend.samples) || '';
    const p95BandPath = p95BandGen(trend.samples) || '';

    const thresholdY = yScale(trend.thresholdMs);
    const baselineP50Y = yScale(trend.samples[0]?.baselineP50Ms ?? 38);

    const xTicks = [-59, -45, -30, -15, -5, 0].map((offset) => ({
      offset,
      x: xScale(offset),
      label: offset === 0 ? 'Now' : `${offset}m`,
    }));

    const yTicks = yScale.ticks(4).map((val) => ({
      val,
      y: yScale(val),
    }));

    const breachPoints = trend.samples
      .filter((s) => s.isBreach)
      .map((s) => ({
        sample: s,
        cx: xScale(s.minuteOffset),
        cy: yScale(s.latencyMs),
      }));

    return {
      width,
      height,
      margin,
      innerWidth,
      innerHeight,
      xScale,
      yScale,
      latencyLinePath,
      latencyAreaPath,
      p95LinePath,
      p95BandPath,
      thresholdY,
      baselineP50Y,
      xTicks,
      yTicks,
      breachPoints,
    };
  }, [trend, showP95Envelope, compact]);

  const activeX = chartGeometry.xScale(activeSample.minuteOffset);
  const activeY = chartGeometry.yScale(activeSample.latencyMs);
  const gradId = `d3-1h-grad-${personaId.replace(/\s+/g, '-')}`;

  const projectedSpikeMarkers = useMemo(
    () =>
      projectSpikeMarkersTo1hOverlayD3({
        events: manualSpikeEvents,
        currentTick: tickStep,
        innerWidth: chartGeometry.innerWidth,
      }),
    [manualSpikeEvents, tickStep, chartGeometry.innerWidth]
  );

  const spikeIndicator = useMemo(
    () =>
      summarizePersonaRecentSpikeIndicator({
        events: manualSpikeEvents,
        activeBoostMs: personaSpikeBoostsMs?.[personaId] ?? 0,
      }),
    [manualSpikeEvents, personaSpikeBoostsMs, personaId]
  );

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

  const handleDownloadPersonaCsv = () => {
    const dlRes = triggerIndividualPersonaLatencyCsvDownload({
      personaId,
      config,
      tickStep,
      simulateDegradedSpikes,
      personaSpikeBoostsMs,
      patternMode,
      trend,
    });
    setExportedCsvMeta({
      personaId: dlRes.personaId,
      filename: dlRes.filename,
      rowCount: dlRes.rowCount,
      patternMode: dlRes.patternMode,
    });
    onExportCsv?.(dlRes);
  };

  return (
    <div
      role="dialog"
      aria-label={`${personaId} 1-Hour Historical Latency D3 Trend Overlay`}
      data-testid={`${testIdPrefix}-${personaId}`}
      data-persona-id={personaId}
      data-regime={trend.regime}
      data-regime-label={trend.regimeLabel}
      data-threshold-ms={trend.thresholdMs}
      data-threshold-source={trend.thresholdSource}
      data-breach-minutes={trend.breachMinutesCount}
      data-longest-streak-mins={trend.longestBreachStreakMins}
      data-avg-1h-ms={trend.avg1hMs}
      data-max-1h-ms={trend.max1hMs}
      data-scrub-offset={activeSample.minuteOffset}
      data-scrub-latency-ms={activeSample.latencyMs}
      data-exported-csv-filename={
        exportedCsvMeta?.personaId === personaId
          ? exportedCsvMeta.filename
          : ''
      }
      data-exported-csv-rows={
        exportedCsvMeta?.personaId === personaId ? exportedCsvMeta.rowCount : 0
      }
      onClick={(e) => e.stopPropagation()}
      className="w-full rounded-xl bg-[#070412]/98 border border-[#A855F7]/75 shadow-[0_16px_42px_rgba(0,0,0,0.95),0_0_24px_rgba(168,85,247,0.32)] p-2.5 font-mono-num text-[10px] text-[#E9D5FF] space-y-1.5 z-40"
    >
      {/* Top Header Bar: Persona, Model, Regime Badge, and Pattern/Close Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-[#8B5CF6]/25">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-[#A855F7]/20 border border-[#A855F7]/50 text-white font-bold text-[10.5px]">
            <Activity className="w-3.5 h-3.5 text-[#00F59B]" />
            <span>{personaId} · 1H D3 LATENCY TREND</span>
          </span>
          <span className="text-[10px] leading-tight text-[#00F59B] font-semibold">
            {trend.modelBadge}
          </span>
          <span
            data-testid={`${testIdPrefix}-regime-badge-${personaId}`}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] leading-tight font-bold tracking-tight"
            style={{
              color: trend.regimeColorHex,
              borderColor: trend.regimeColorHex,
              backgroundColor: trend.regimeBadgeBg,
            }}
          >
            {trend.regime === 'stable-nominal' ? (
              <CheckCircle2 className="w-3 h-3 shrink-0" />
            ) : (
              <AlertTriangle className="w-3 h-3 shrink-0" />
            )}
            <span>{trend.regimeLabel}</span>
          </span>
          {spikeIndicator.hasEvents && (
            <span
              data-testid={`${testIdPrefix}-spike-badge-${personaId}`}
              data-spike-active={String(spikeIndicator.isActiveSpike)}
              data-spike-count={spikeIndicator.eventCount}
              title={spikeIndicator.tooltipText}
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] leading-tight font-bold tabular-nums"
              style={{
                color: spikeIndicator.accentColorHex,
                borderColor: spikeIndicator.borderTintRgba,
                backgroundColor: spikeIndicator.bgTintRgba,
              }}
            >
              <span>{spikeIndicator.badgeLabel}</span>
            </span>
          )}
          {exportedCsvMeta?.personaId === personaId && (
            <span
              data-testid={`${testIdPrefix}-csv-export-status-${personaId}`}
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#00F59B]/15 border border-[#00F59B]/55 text-[#00F59B] text-[10px] leading-tight font-bold tabular-nums"
            >
              ✓ {exportedCsvMeta.filename} ({exportedCsvMeta.rowCount}r)
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* Quick Persona Switcher Pills when in HUD */}
          {onSelectPersona && (
            <div
              data-testid={`${testIdPrefix}-persona-switcher`}
              className="hidden xl:flex items-center gap-0.5 bg-[#0D071E] p-0.5 rounded border border-[#8B5CF6]/30"
            >
              {COUNCIL_PERSONA_IDS.map((id) => {
                const shortLabel =
                  id === 'CHAIR MOGGY'
                    ? 'MOGGY'
                    : id === 'THE QUANT'
                      ? 'QUANT'
                      : id;
                const active = id === personaId;
                return (
                  <button
                    key={id}
                    type="button"
                    data-testid={`${testIdPrefix}-switch-persona-${id}`}
                    onClick={() => onSelectPersona(id)}
                    className={`px-1.5 py-0.5 rounded text-[10px] leading-tight font-bold cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#00F59B] text-[#070410]'
                        : 'text-[#C4B5FD] hover:text-white hover:bg-[#A855F7]/20'
                    }`}
                  >
                    {shortLabel}
                  </button>
                );
              })}
            </div>
          )}

          {/* Pattern Diagnostic Mode Selector */}
          <div
            data-testid={`${testIdPrefix}-pattern-selector-${personaId}`}
            className="flex items-center gap-0.5 bg-[#0D071E] p-0.5 rounded border border-[#8B5CF6]/30"
          >
            {PATTERN_MODE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                data-testid={`${testIdPrefix}-pattern-${opt.id}-${personaId}`}
                aria-pressed={patternMode === opt.id}
                onClick={() => setPatternMode(opt.id)}
                className={`px-1.5 py-0.5 rounded text-[10px] leading-tight font-bold cursor-pointer transition-colors ${
                  patternMode === opt.id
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
            data-testid={`${testIdPrefix}-p95-toggle-${personaId}`}
            aria-pressed={showP95Envelope}
            onClick={() => setShowP95Envelope((prev) => !prev)}
            className={`px-1.5 py-0.5 rounded border text-[10px] leading-tight font-bold cursor-pointer transition-colors ${
              showP95Envelope
                ? 'bg-[#22D3EE]/15 border-[#22D3EE]/60 text-[#22D3EE]'
                : 'bg-[#0D071E] border-[#8B5CF6]/30 text-[#94A3B8]'
            }`}
          >
            p95 Env
          </button>

          {onToggleSpike && (
            <button
              type="button"
              data-testid={`${testIdPrefix}-spike-toggle-${personaId}`}
              aria-pressed={spikeIndicator.isActiveSpike}
              onClick={() => onToggleSpike(personaId)}
              className={`px-1.5 py-0.5 rounded border text-[10px] leading-tight font-bold cursor-pointer transition-colors ${
                spikeIndicator.isActiveSpike
                  ? 'border-[#F59E0B] bg-[#F59E0B]/30 text-white shadow-[0_0_8px_rgba(245,158,11,0.4)]'
                  : 'border-[#F59E0B]/60 bg-[#F59E0B]/15 text-[#FDE68A] hover:bg-[#F59E0B]/25'
              }`}
              title="Inject or clear manual latency spike on this persona"
            >
              {spikeIndicator.isActiveSpike
                ? `⚡ Clear Spike (+${spikeIndicator.activeBoostMs}ms)`
                : '⚡ Toggle Spike'}
            </button>
          )}

          <button
            type="button"
            data-testid={`${testIdPrefix}-download-csv-${personaId}`}
            data-persona-id={personaId}
            data-pattern-mode={patternMode}
            data-exported-csv-filename={
              exportedCsvMeta?.personaId === personaId
                ? exportedCsvMeta.filename
                : ''
            }
            data-exported-csv-rows={
              exportedCsvMeta?.personaId === personaId
                ? exportedCsvMeta.rowCount
                : 0
            }
            aria-label={`Download ${personaId} 1-hour latency history CSV`}
            title={`Download ${personaId} granular 60-minute timestamped latency history as CSV`}
            onClick={handleDownloadPersonaCsv}
            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-[#00F59B]/60 bg-[#00F59B]/15 text-[#00F59B] hover:bg-[#00F59B]/25 text-[10px] leading-tight font-bold cursor-pointer transition-colors"
          >
            <Download className="w-3 h-3" />
            <span>Download CSV</span>
          </button>

          <button
            type="button"
            data-testid={`${testIdPrefix}-close-${personaId}`}
            aria-label={`Close ${personaId} 1-hour latency trend overlay`}
            onClick={onClose}
            className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#FF3B5C]/15 border border-[#FF3B5C]/55 text-[#FF3B5C] hover:bg-[#FF3B5C]/25 text-[10px] leading-tight font-bold cursor-pointer"
          >
            <X className="w-3 h-3" />
            <span>Close</span>
          </button>
        </div>
      </div>

      {/* KPI Telemetry Strip: 1h Avg, 1h Max, p95 Tail, Breach Duration, Longest Streak, 1h Drift */}
      <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
        <div className="px-2 py-1 rounded bg-[#120926] border border-[#8B5CF6]/25">
          <div className="text-[10px] leading-tight uppercase text-[#A78BFA]">1h Mean / Min</div>
          <div
            data-testid={`${testIdPrefix}-kpi-avg-${personaId}`}
            className="text-[10px] font-bold text-white tabular-nums"
          >
            {trend.avg1hMs}ms{' '}
            <span className="text-[10px] leading-tight text-[#94A3B8] font-normal">
              (min {trend.min1hMs}ms)
            </span>
          </div>
        </div>

        <div className="px-2 py-1 rounded bg-[#120926] border border-[#8B5CF6]/25">
          <div className="text-[10px] leading-tight uppercase text-[#A78BFA]">1h Peak / p95</div>
          <div
            data-testid={`${testIdPrefix}-kpi-max-${personaId}`}
            className="text-[10px] font-bold text-[#F59E0B] tabular-nums"
          >
            {trend.max1hMs}ms{' '}
            <span className="text-[10px] leading-tight text-[#22D3EE] font-normal">
              · p95 {trend.p95WindowMs}ms
            </span>
          </div>
        </div>

        <div className="px-2 py-1 rounded bg-[#120926] border border-[#8B5CF6]/25">
          <div className="text-[10px] leading-tight uppercase text-[#A78BFA]">
            Warn Threshold
          </div>
          <div
            data-testid={`${testIdPrefix}-kpi-threshold-${personaId}`}
            className="text-[10px] font-bold text-[#C084FC] tabular-nums"
          >
            &gt;{trend.thresholdMs}ms{' '}
            <span className="text-[10px] leading-tight uppercase px-1 py-0.2 rounded bg-[#A855F7]/20 text-[#E9D5FF]">
              {trend.isCustomOverride ? 'CUSTOM' : 'GLOBAL'}
            </span>
          </div>
        </div>

        <div className="px-2 py-1 rounded bg-[#120926] border border-[#8B5CF6]/25">
          <div className="text-[10px] leading-tight uppercase text-[#A78BFA]">
            Time &gt; Threshold
          </div>
          <div
            data-testid={`${testIdPrefix}-kpi-breach-mins-${personaId}`}
            className="text-[10px] font-bold tabular-nums"
            style={{ color: trend.regimeColorHex }}
          >
            {trend.breachMinutesCount}/60m ({trend.timeAboveThresholdPct}%)
          </div>
        </div>

        <div className="px-2 py-1 rounded bg-[#120926] border border-[#8B5CF6]/25">
          <div className="text-[10px] leading-tight uppercase text-[#A78BFA]">
            Longest Streak
          </div>
          <div
            data-testid={`${testIdPrefix}-kpi-streak-${personaId}`}
            className="text-[10px] font-bold text-white tabular-nums"
          >
            {trend.longestBreachStreakMins}m continuous
          </div>
        </div>

        <div className="px-2 py-1 rounded bg-[#120926] border border-[#8B5CF6]/25">
          <div className="text-[10px] leading-tight uppercase text-[#A78BFA]">
            1h Regime Drift
          </div>
          <div
            data-testid={`${testIdPrefix}-kpi-drift-${personaId}`}
            className={`text-[10px] font-bold tabular-nums ${
              trend.hourlyDriftDeltaMs >= 10
                ? 'text-[#FF3B5C]'
                : trend.hourlyDriftDeltaMs <= -5
                  ? 'text-[#00F59B]'
                  : 'text-[#22D3EE]'
            }`}
          >
            {trend.hourlyDriftDeltaMs > 0
              ? `+${trend.hourlyDriftDeltaMs}`
              : trend.hourlyDriftDeltaMs}
            ms (recent vs early)
          </div>
        </div>
      </div>

      {/* D3 Interactive 60-Minute SVG Chart */}
      <div className="relative rounded-lg bg-[#090518] border border-[#8B5CF6]/35 p-1.5">
        <svg
          data-testid={`${testIdPrefix}-d3-svg-${personaId}`}
          viewBox={`0 0 ${chartGeometry.width} ${chartGeometry.height}`}
          className="w-full h-32 sm:h-36 overflow-visible select-none cursor-crosshair block"
          onPointerMove={handleSvgPointerMove}
          aria-label={`${personaId} D3 60-minute historical latency trend chart`}
        >
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop
                offset="0%"
                stopColor={trend.regimeColorHex}
                stopOpacity="0.42"
              />
              <stop
                offset="65%"
                stopColor="#A855F7"
                stopOpacity="0.16"
              />
              <stop offset="100%" stopColor="#090518" stopOpacity="0.02" />
            </linearGradient>
          </defs>

          <g
            transform={`translate(${chartGeometry.margin.left},${chartGeometry.margin.top})`}
          >
            {/* Shaded Breach Zone above thresholdMs */}
            {chartGeometry.thresholdY > 0 && (
              <rect
                x={0}
                y={0}
                width={chartGeometry.innerWidth}
                height={Math.max(0, chartGeometry.thresholdY)}
                fill="rgba(255, 59, 92, 0.07)"
              />
            )}

            {/* Horizontal Y-Axis Grid Lines & Labels */}
            {chartGeometry.yTicks.map((t) => (
              <g key={t.val} transform={`translate(0,${t.y})`}>
                <line
                  x1={0}
                  y1={0}
                  x2={chartGeometry.innerWidth}
                  y2={0}
                  stroke="#6D5B97"
                  strokeOpacity="0.22"
                  strokeDasharray="2 3"
                />
                <text
                  x={-6}
                  y={3}
                  textAnchor="end"
                  fill="#94A3B8"
                  fontSize="8.5"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {t.val}ms
                </text>
              </g>
            ))}

            {/* 20-Minute Window Phase Dividers (-40m and -20m) */}
            {[-40, -20].map((phaseMin) => {
              const px = chartGeometry.xScale(phaseMin);
              return (
                <line
                  key={phaseMin}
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

            {/* Baseline p50 Reference Line */}
            <line
              x1={0}
              y1={chartGeometry.baselineP50Y}
              x2={chartGeometry.innerWidth}
              y2={chartGeometry.baselineP50Y}
              stroke="#00F59B"
              strokeOpacity="0.35"
              strokeDasharray="2 2"
              strokeWidth="1"
            />

            {/* Warning Threshold Reference Line */}
            <line
              data-testid={`${testIdPrefix}-threshold-line-${personaId}`}
              x1={0}
              y1={chartGeometry.thresholdY}
              x2={chartGeometry.innerWidth}
              y2={chartGeometry.thresholdY}
              stroke="#FF3B5C"
              strokeWidth="1.3"
              strokeDasharray="4 3"
            />
            <text
              x={6}
              y={Math.max(9, chartGeometry.thresholdY - 4)}
              textAnchor="start"
              fill="#FF6B84"
              fontSize="8"
              fontWeight="700"
              fontFamily="JetBrains Mono, monospace"
            >
              WARN &gt;{trend.thresholdMs}ms (
              {trend.isCustomOverride ? 'CUSTOM' : 'GLOBAL'})
            </text>

            {/* Optional p95 Tail Envelope Band & Dashed Line */}
            {showP95Envelope && (
              <>
                <path
                  d={chartGeometry.p95BandPath}
                  fill="rgba(34, 211, 238, 0.10)"
                />
                <path
                  data-testid={`${testIdPrefix}-p95-path-${personaId}`}
                  d={chartGeometry.p95LinePath}
                  fill="none"
                  stroke="#22D3EE"
                  strokeOpacity="0.65"
                  strokeWidth="1.1"
                  strokeDasharray="2 2"
                />
              </>
            )}

            {/* 60-Minute Latency Area & Monotone Line */}
            <path
              data-testid={`${testIdPrefix}-area-path-${personaId}`}
              d={chartGeometry.latencyAreaPath}
              fill={`url(#${gradId})`}
            />
            <path
              data-testid={`${testIdPrefix}-line-path-${personaId}`}
              d={chartGeometry.latencyLinePath}
              fill="none"
              stroke={trend.regimeColorHex}
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {/* Breach Dots where latencyMs > thresholdMs */}
            {chartGeometry.breachPoints.map((bp) => (
              <circle
                key={bp.sample.minuteOffset}
                className="breach-dot"
                cx={bp.cx}
                cy={bp.cy}
                r="2.2"
                fill="#FF3B5C"
                stroke="#090518"
                strokeWidth="0.8"
              />
            ))}

            {/* Vertical D3 Markers for Manual Latency Spike Injections / Clearances */}
            {projectedSpikeMarkers.map((marker, mIdx) => {
              const alignLeft = marker.x > chartGeometry.innerWidth - 135;
              const pillWidth = Math.max(78, marker.flagLabel.length * 5.2 + 10);
              const pillHeight = 13;
              const pillY = 12 + (mIdx % 3) * 16;
              const pillX = alignLeft ? marker.x - pillWidth - 6 : marker.x + 6;
              return (
                <g
                  key={marker.eventId}
                  data-testid={`${testIdPrefix}-spike-marker-${personaId}-${marker.eventIndex}`}
                  data-spike-action={marker.action}
                  data-spike-boost-ms={marker.boostMs}
                  data-spike-time-label={marker.timeLabel}
                  className="pointer-events-none"
                >
                  <title>{marker.tooltipText}</title>
                  <line
                    x1={marker.x}
                    y1={0}
                    x2={marker.x}
                    y2={chartGeometry.innerHeight}
                    stroke={marker.colorHex}
                    strokeWidth="1.8"
                    strokeDasharray={marker.action === 'injected' ? '3.5 2' : '2 2'}
                    strokeOpacity="0.95"
                  />
                  <polygon
                    points={`${marker.x},0 ${marker.x - 4},5 ${marker.x},10 ${marker.x + 4},5`}
                    fill={marker.colorHex}
                    stroke="#090518"
                    strokeWidth="0.9"
                  />
                  <circle
                    cx={marker.x}
                    cy={chartGeometry.innerHeight - 2}
                    r="2.6"
                    fill={marker.colorHex}
                    stroke="#090518"
                    strokeWidth="0.8"
                  />
                  <rect
                    x={pillX}
                    y={pillY}
                    width={pillWidth}
                    height={pillHeight}
                    rx="3"
                    fill="#090518"
                    fillOpacity="0.92"
                    stroke={marker.colorHex}
                    strokeWidth="0.9"
                  />
                  <text
                    x={pillX + pillWidth / 2}
                    y={pillY + 9.2}
                    textAnchor="middle"
                    fill={marker.colorHex}
                    fontSize="7.8"
                    fontWeight="700"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {marker.flagLabel}
                  </text>
                </g>
              );
            })}

            {/* Interactive Hover / Scrub Crosshair & Active Sample Node */}
            <line
              data-testid={`${testIdPrefix}-crosshair-${personaId}`}
              x1={activeX}
              y1={0}
              x2={activeX}
              y2={chartGeometry.innerHeight}
              stroke="#E9D5FF"
              strokeOpacity="0.65"
              strokeWidth="1"
              strokeDasharray="2 2"
            />
            <circle
              data-testid={`${testIdPrefix}-active-point-${personaId}`}
              cx={activeX}
              cy={activeY}
              r="4"
              fill={activeSample.isBreach ? '#FF3B5C' : '#00F59B'}
              stroke="#FFFFFF"
              strokeWidth="1.4"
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
            data-testid={`${testIdPrefix}-scrub-readout-${personaId}`}
            className="flex flex-wrap items-center gap-2 tabular-nums"
          >
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#A855F7]/20 text-white font-bold">
              <Clock className="w-2.5 h-2.5 text-[#C084FC]" />
              <span>Slot: {activeSample.timeLabel}</span>
            </span>
            <span>
              Latency:{' '}
              <strong
                className={
                  activeSample.isBreach
                    ? 'text-[#FF3B5C] font-bold'
                    : 'text-[#00F59B] font-bold'
                }
              >
                {activeSample.latencyMs}ms
              </strong>
            </span>
            <span className="text-[#22D3EE]">
              p95 Env: <strong>{activeSample.p95EnvelopeMs}ms</strong>
            </span>
            <span
              className={
                activeSample.isBreach ? 'text-[#FF3B5C] font-bold' : 'text-[#94A3B8]'
              }
            >
              {activeSample.isBreach
                ? `BREACH +${activeSample.exceededByMs}ms (> ${activeSample.thresholdMs}ms)`
                : `${activeSample.latencyMs - activeSample.thresholdMs}ms below ${activeSample.thresholdMs}ms warn`}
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
                data-testid={`${testIdPrefix}-jump-${slot.label}-${personaId}`}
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

      {/* Persistent Performance Diagnosis & Actionable Recommendation Footer */}
      <div
        data-testid={`${testIdPrefix}-diagnosis-box-${personaId}`}
        className="px-2.5 py-1.5 rounded-lg bg-[#120926]/95 border border-[#8B5CF6]/35 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[10px] leading-tight"
      >
        <div className="space-y-0.5">
          <div className="flex items-center gap-1.5 font-bold text-white">
            <TrendingUp
              className="w-3 h-3 shrink-0"
              style={{ color: trend.regimeColorHex }}
            />
            <span>1h Pattern Diagnosis:</span>
            <span style={{ color: trend.regimeColorHex }}>
              {trend.diagnosisSummary}
            </span>
          </div>
          <div className="text-[#C4B5FD] text-[10px] leading-tight">
            <strong className="text-[#00F59B]">Action:</strong>{' '}
            {trend.recommendedAction}
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0 tabular-nums text-[10px] leading-tight text-[#A78BFA]">
          <span>Early 20m: {trend.earlyWindowAvgMs}ms</span>
          <span>·</span>
          <span>Mid 20m: {trend.midWindowAvgMs}ms</span>
          <span>·</span>
          <span className="text-white font-bold">
            Recent 20m: {trend.recentWindowAvgMs}ms
          </span>
        </div>
      </div>
    </div>
  );
};
