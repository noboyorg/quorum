import React, {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  AlertTriangle,
  Crosshair,
  SlidersHorizontal,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  CouncilTrendConfidenceTimelineD3,
  MarketStabilityRegime,
} from '../simulation/engine';
import {
  AxisTickFrequency,
  buildMarketStabilityRegimeProgressionD3Model,
  evaluateLiveStableToVolatileTransition,
  MarketStabilityProgressionPoint,
  StableToVolatileAlertEvent,
} from '../utils/marketStabilityRegimeProgression';
import {
  REGIME_STABLE_TO_VOLATILE_CHIME_SPEC,
  RegimeAudioVolumePreset,
  regimeTransitionAudioService,
} from '../services/regimeTransitionAudioService';

const AXIS_TICK_FREQUENCY_OPTIONS: Array<{
  value: AxisTickFrequency;
  label: string;
}> = [
  { value: 'sparse', label: 'Sparse' },
  { value: 'standard', label: 'Standard' },
  { value: 'dense', label: 'Dense' },
];

const AUDIO_VOLUME_PRESET_OPTIONS: Array<{
  value: RegimeAudioVolumePreset;
  label: string;
}> = [
  { value: 'soft', label: 'Soft' },
  { value: 'medium', label: 'Medium' },
  { value: 'clear', label: 'Clear' },
];

export interface MarketStabilityRegimeProgressionD3ChartProps {
  timelineD3: CouncilTrendConfidenceTimelineD3;
  forecastEnabled: boolean;
  onToggleForecast: () => void;
  hoveredSlotIndex?: number | null;
  onHoverSlotIndex?: (index: number | null) => void;
  hoveredRegime?: MarketStabilityRegime | null;
  onHoverRegime?: (regime: MarketStabilityRegime | null) => void;
  defaultExpanded?: boolean;
}

export const MarketStabilityRegimeProgressionD3Chart: React.FC<
  MarketStabilityRegimeProgressionD3ChartProps
> = ({
  timelineD3,
  forecastEnabled,
  onToggleForecast,
  hoveredSlotIndex = null,
  onHoverSlotIndex,
  hoveredRegime = null,
  onHoverRegime,
  defaultExpanded = true,
}) => {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);
  const rawUid = useId();
  const uid = rawUid.replace(/[^a-zA-Z0-9_-]/g, '');
  const [svgWidth, setSvgWidth] = useState<number>(860);
  const [chartExpanded, setChartExpanded] = useState<boolean>(defaultExpanded);
  const [optionsMenuOpen, setOptionsMenuOpen] = useState<boolean>(false);
  const [showHorizontalGridLines, setShowHorizontalGridLines] =
    useState<boolean>(true);
  const [showVerticalGridLines, setShowVerticalGridLines] =
    useState<boolean>(true);
  const [xTickFrequency, setXTickFrequency] =
    useState<AxisTickFrequency>('standard');
  const [yTickFrequency, setYTickFrequency] =
    useState<AxisTickFrequency>('standard');
  const [localHoveredIndex, setLocalHoveredIndex] = useState<number | null>(
    null
  );
  const [localHoveredRegime, setLocalHoveredRegime] =
    useState<MarketStabilityRegime | null>(null);
  const [liveStableToVolatileAlert, setLiveStableToVolatileAlert] =
    useState<StableToVolatileAlertEvent | null>(null);
  const [dismissedActiveShock, setDismissedActiveShock] =
    useState<boolean>(false);
  const [dismissedProjectedShock, setDismissedProjectedShock] =
    useState<boolean>(false);
  const prevActiveRegimeRef = useRef<MarketStabilityRegime | null>(null);
  const hadStableBaselineRef = useRef<boolean>(false);
  const lastStableStdDevRef = useRef<number | null>(null);
  const liveAlertSeqRef = useRef<number>(0);
  const prefersReducedMotion = useReducedMotion();
  const audioAlertState = useSyncExternalStore(
    regimeTransitionAudioService.subscribe,
    regimeTransitionAudioService.getState,
    regimeTransitionAudioService.getState
  );

  useEffect(() => {
    const el = wrapperRef.current;
    if (!el) return;
    const syncDimensions = () => {
      const nextWidth = Math.max(360, Math.round(el.clientWidth || 860));
      setSvgWidth(nextWidth);
    };
    syncDimensions();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(syncDimensions);
      ro.observe(el);
      return () => ro.disconnect();
    }
  }, []);

  useEffect(() => {
    if (!optionsMenuOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(event.target as Node)
      ) {
        setOptionsMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOptionsMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [optionsMenuOpen]);

  const isDisplayCustomized =
    !showHorizontalGridLines ||
    !showVerticalGridLines ||
    xTickFrequency !== 'standard' ||
    yTickFrequency !== 'standard';

  const handleResetDisplayOptions = () => {
    setShowHorizontalGridLines(true);
    setShowVerticalGridLines(true);
    setXTickFrequency('standard');
    setYTickFrequency('standard');
  };

  const model = useMemo(
    () =>
      buildMarketStabilityRegimeProgressionD3Model({
        timelineD3,
        svgWidth,
        svgHeight: 156,
        displayOptions: {
          showHorizontalGridLines,
          showVerticalGridLines,
          xTickFrequency,
          yTickFrequency,
        },
      }),
    [
      timelineD3,
      svgWidth,
      showHorizontalGridLines,
      showVerticalGridLines,
      xTickFrequency,
      yTickFrequency,
    ]
  );

  const effectiveHoveredIndex =
    localHoveredIndex !== null ? localHoveredIndex : hoveredSlotIndex;
  const effectiveHoveredRegime =
    localHoveredRegime !== null ? localHoveredRegime : hoveredRegime;

  const activeHoverPoint: MarketStabilityProgressionPoint | null =
    useMemo(() => {
      if (effectiveHoveredIndex === null) return null;
      return (
        model.allPoints.find((pt) => pt.index === effectiveHoveredIndex) ?? null
      );
    }, [effectiveHoveredIndex, model.allPoints]);

  const setHoveredSlot = (nextIdx: number | null) => {
    setLocalHoveredIndex(nextIdx);
    onHoverSlotIndex?.(nextIdx);
  };

  const setHoveredRegimeFilter = (nextRegime: MarketStabilityRegime | null) => {
    setLocalHoveredRegime(nextRegime);
    onHoverRegime?.(nextRegime);
  };

  // Re-arm projected shock alert whenever forecast overlay is turned off
  useEffect(() => {
    if (!forecastEnabled) {
      setDismissedProjectedShock(false);
    }
  }, [forecastEnabled]);

  // Watch live active regime transitions to fire an immediate visual alert on STABLE → VOLATILE
  useEffect(() => {
    const lastHistPt =
      model.historicalPoints.length > 0
        ? model.historicalPoints[model.historicalPoints.length - 1]
        : null;
    const evaluation = evaluateLiveStableToVolatileTransition({
      previousRegime: prevActiveRegimeRef.current,
      hadStableBaseline: hadStableBaselineRef.current,
      lastStableStdDevPct: lastStableStdDevRef.current,
      currentRegime: model.activeRegime,
      currentStdDevPct: model.currentStdDevPct,
      currentTimeLabel: lastHistPt?.timeLabel ?? 'Now',
      currentSlotIndex: lastHistPt?.index ?? null,
      currentX: lastHistPt?.x ?? null,
      currentY: lastHistPt?.yVolatility ?? null,
      triggerSequence: liveAlertSeqRef.current + 1,
    });

    prevActiveRegimeRef.current = model.activeRegime;
    hadStableBaselineRef.current = evaluation.nextHadStableBaseline;
    lastStableStdDevRef.current = evaluation.nextLastStableStdDevPct;

    if (evaluation.triggeredAlert) {
      liveAlertSeqRef.current += 1;
      setLiveStableToVolatileAlert(evaluation.triggeredAlert);
      setDismissedActiveShock(false);
    } else if (model.activeRegime === 'STABLE') {
      setLiveStableToVolatileAlert(null);
      setDismissedActiveShock(false);
    } else {
      setDismissedProjectedShock(false);
    }
  }, [
    model.activeRegime,
    model.currentStdDevPct,
    model.historicalPoints,
  ]);

  // Resolve highest-priority non-dismissed STABLE → VOLATILE alert
  const activeAlert: StableToVolatileAlertEvent | null = useMemo(() => {
    if (!dismissedActiveShock) {
      if (liveStableToVolatileAlert) return liveStableToVolatileAlert;
      if (model.stableToVolatileAlert) return model.stableToVolatileAlert;
    }
    if (
      forecastEnabled &&
      !dismissedProjectedShock &&
      model.projectedStableToVolatileAlert
    ) {
      return model.projectedStableToVolatileAlert;
    }
    return null;
  }, [
    dismissedActiveShock,
    dismissedProjectedShock,
    liveStableToVolatileAlert,
    model.stableToVolatileAlert,
    model.projectedStableToVolatileAlert,
    forecastEnabled,
  ]);

  const handleDismissAlert = () => {
    if (!activeAlert) return;
    if (activeAlert.source === 'forecast_projection') {
      setDismissedProjectedShock(true);
      return;
    }
    setDismissedActiveShock(true);
    setLiveStableToVolatileAlert(null);
  };

  const handleInspectAlert = () => {
    if (!activeAlert) return;
    if (!chartExpanded) {
      setChartExpanded(true);
    }
    setHoveredRegimeFilter('VOLATILE');
    if (activeAlert.slotIndex !== null) {
      setHoveredSlot(activeAlert.slotIndex);
    }
  };

  const handleSvgMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (model.allPoints.length === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const pointerX = ((e.clientX - rect.left) / rect.width) * model.svgWidth;
    let nearest = model.allPoints[0];
    let minDist = Math.abs(nearest.x - pointerX);
    for (let i = 1; i < model.allPoints.length; i++) {
      const dist = Math.abs(model.allPoints[i].x - pointerX);
      if (dist < minDist) {
        minDist = dist;
        nearest = model.allPoints[i];
      }
    }
    setHoveredSlot(nearest.index);
  };

  const handleSvgMouseLeave = () => {
    setHoveredSlot(null);
  };

  const histGradId = `regime-prog-hist-grad-${uid}`;
  const thresholdLineGradId = `regime-prog-line-grad-${uid}`;
  const fcConeGradId = `regime-prog-fc-cone-${uid}`;
  const fcHatchId = `regime-prog-fc-hatch-${uid}`;
  const fcAccentColor =
    model.projectedEndRegimeSpec?.colorHex ?? '#22D3EE';

  const stableStopPct = `${Math.max(0, Math.min(100, ((model.plotBottom - model.thresholdStableY) / Math.max(1, model.plotHeight)) * 100)).toFixed(1)}%`;
  const volatileStopPct = `${Math.max(0, Math.min(100, ((model.plotBottom - model.thresholdVolatileY) / Math.max(1, model.plotHeight)) * 100)).toFixed(1)}%`;

  return (
    <section
      ref={wrapperRef}
      data-testid="market-stability-regime-progression-d3"
      data-chart-expanded={String(chartExpanded)}
      data-forecast-enabled={String(forecastEnabled)}
      data-active-regime={model.activeRegime}
      data-projected-regime={model.projectedEndRegime ?? ''}
      data-transition-count={model.historicalTransitionCount}
      data-stable-to-volatile-alert={String(Boolean(activeAlert))}
      data-stable-to-volatile-alert-source={activeAlert?.source ?? ''}
      data-audio-alert-enabled={String(audioAlertState.enabled)}
      data-audio-alert-volume={audioAlertState.volumePreset}
      data-audio-alert-volume-pct={audioAlertState.volumePct}
      data-audio-alert-played-count={audioAlertState.playedCount}
      data-audio-alert-audition-count={audioAlertState.auditionCount}
      data-audio-alert-last-reason={audioAlertState.lastResult?.reason ?? ''}
      aria-label="Historical Market Stability Regime Progression"
      className="w-full rounded border border-[#8B5CF6]/35 bg-[#080415]/95 px-2.5 py-2 flex flex-col gap-1.5 select-none"
    >
      {/* Header Row: Title Toggle · Live Telemetry / Hover Context · Audio, Axes & Forecast Controls */}
      <div className="flex items-center justify-between gap-2 text-[10px] leading-tight font-mono tabular-nums min-w-0">
        <div className="flex items-center gap-x-2 min-w-0 flex-1 overflow-hidden">
          <button
            type="button"
            data-testid="regime-progression-d3-expand-toggle"
            aria-expanded={chartExpanded}
            aria-label={
              chartExpanded
                ? 'Collapse Market Stability Regime Progression chart'
                : 'Expand Market Stability Regime Progression chart'
            }
            onClick={() => setChartExpanded((v) => !v)}
            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#140B29] hover:bg-[#8B5CF6]/25 border border-[#8B5CF6]/45 text-[#EDE9FE] font-bold text-[10px] leading-tight cursor-pointer whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#22D3EE]"
          >
            <span aria-hidden="true">{chartExpanded ? '▾' : '▸'}</span>
            <span>Stability Regime Progression</span>
          </button>

          <span
            data-testid="regime-progression-d3-live-summary"
            className="text-[#CBD5E1] text-[10px] leading-tight truncate min-w-0"
          >
            {activeHoverPoint ? (
              <span>
                <strong
                  style={{
                    color: activeHoverPoint.isForecast
                      ? '#67E8F9'
                      : '#F8FAFC',
                  }}
                >
                  {activeHoverPoint.isForecast
                    ? `Projected ${activeHoverPoint.timeLabel}`
                    : activeHoverPoint.timeLabel}
                </strong>
                {' · '}
                <strong style={{ color: activeHoverPoint.colorHex }}>
                  {activeHoverPoint.compactLabel}
                </strong>
                {' · '}
                <span className="text-white">
                  ±{activeHoverPoint.stdDevPct.toFixed(1)}% σ
                </span>
                {' · '}
                <span className="text-[#94A3B8]">
                  {activeHoverPoint.meanConfidencePct}% conf
                </span>
                {activeHoverPoint.isTransition &&
                  activeHoverPoint.previousRegime && (
                    <span className="text-[#FDE68A]">
                      {' · Shift from '}
                      {activeHoverPoint.previousRegime === 'DRIFTING'
                        ? 'DRIFT'
                        : activeHoverPoint.previousRegime}
                    </span>
                  )}
              </span>
            ) : (
              <span>
                <strong style={{ color: model.activeRegimeSpec.colorHex }}>
                  {model.activeRegimeSpec.shortLabel}
                </strong>
                {' · '}
                <span className="text-white">
                  ±{model.currentStdDevPct.toFixed(1)}% σ
                </span>
                {' · '}
                <span className="text-[#94A3B8]">
                  Peak ±{model.peakHistoricalStdDevPct.toFixed(1)}% σ
                </span>
                {' · '}
                <span className="text-[#C4B5FD]">
                  {model.latestTransitionSummary}
                </span>
              </span>
            )}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {model.hasForecast30m && model.projectedEndRegimeSpec && (
            <span
              data-testid="regime-progression-d3-forecast-context"
              className="hidden xl:inline text-[10px] leading-tight text-[#94A3B8] whitespace-nowrap"
            >
              <span className="text-[#67E8F9]">+30m:</span>{' '}
              <strong
                style={{ color: model.projectedEndRegimeSpec.colorHex }}
              >
                {model.projectedEndRegimeSpec.compactSegmentLabel}
              </strong>{' '}
              <span>
                (±{timelineD3.forecast30m?.projectedEndStdDevPct.toFixed(1)}% σ)
              </span>
            </span>
          )}

          <button
            type="button"
            data-testid="regime-progression-audio-toggle-btn"
            aria-pressed={audioAlertState.enabled}
            aria-label={
              audioAlertState.enabled
                ? 'Mute STABLE to VOLATILE audio alert chime'
                : 'Enable STABLE to VOLATILE audio alert chime'
            }
            title={`STABLE → VOLATILE Audio Chime (${REGIME_STABLE_TO_VOLATILE_CHIME_SPEC.label} · ${
              audioAlertState.enabled
                ? `On · ${audioAlertState.volumePct}%`
                : 'Muted'
            }). Plays even when viewing another tab or panel.`}
            onClick={() => regimeTransitionAudioService.toggleEnabled()}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] leading-tight font-bold cursor-pointer whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#22D3EE] ${
              audioAlertState.enabled
                ? 'bg-[#120926] border-[#8B5CF6]/45 text-[#DDD6FE] hover:border-[#22D3EE] hover:text-white hover:bg-[#22D3EE]/12'
                : 'bg-[#120926]/65 border-[#475569]/50 text-[#94A3B8] hover:border-[#8B5CF6]/60 hover:text-[#E2E8F0]'
            }`}
          >
            {audioAlertState.enabled ? (
              <Volume2
                className="w-2.5 h-2.5 shrink-0 text-[#00F59B]"
                aria-hidden="true"
              />
            ) : (
              <VolumeX
                className="w-2.5 h-2.5 shrink-0 text-[#64748B]"
                aria-hidden="true"
              />
            )}
            <span>{audioAlertState.enabled ? 'Chime: On' : 'Chime: Off'}</span>
          </button>

          <div ref={menuContainerRef} className="relative shrink-0">
            <button
              type="button"
              data-testid="regime-progression-d3-options-btn"
              aria-haspopup="menu"
              aria-expanded={optionsMenuOpen}
              aria-controls={`regime-prog-options-menu-${uid}`}
              aria-label="Configure grid lines, axis tick frequency, and audio chime"
              onClick={() => setOptionsMenuOpen((prev) => !prev)}
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] leading-tight font-bold cursor-pointer whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#22D3EE] ${
                optionsMenuOpen || isDisplayCustomized
                  ? 'bg-[#8B5CF6]/25 border-[#A855F7] text-[#F5F3FF]'
                  : 'bg-[#120926] border-[#8B5CF6]/45 text-[#DDD6FE] hover:border-[#A855F7] hover:text-white hover:bg-[#8B5CF6]/15'
              }`}
            >
              <SlidersHorizontal className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
              <span>Axes &amp; Grid</span>
            </button>

            {optionsMenuOpen && (
              <div
                id={`regime-prog-options-menu-${uid}`}
                role="menu"
                data-testid="regime-progression-d3-options-menu"
                aria-label="Market Stability Regime Progression grid, axis, and audio settings"
                className="absolute right-0 top-[calc(100%+6px)] z-40 w-[252px] rounded border border-[#8B5CF6]/55 bg-[#0C061C]/98 p-2 shadow-2xl flex flex-col gap-2 text-[10px] leading-tight font-mono text-[#E2E8F0]"
              >
                <div className="flex items-center justify-between border-b border-[#8B5CF6]/25 pb-1">
                  <span className="font-bold text-[#F8FAFC] tracking-wide">
                    Chart Grid &amp; Axes
                  </span>
                  <button
                    type="button"
                    data-testid="regime-progression-options-reset-btn"
                    disabled={!isDisplayCustomized}
                    onClick={handleResetDisplayOptions}
                    className="text-[10px] leading-tight font-semibold text-[#67E8F9] hover:text-white disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:underline"
                  >
                    Reset defaults
                  </button>
                </div>

                {/* Grid Line Visibility Toggles (Compact 2-Column) */}
                <div className="flex flex-col gap-1">
                  <span className="text-[10px] leading-tight font-semibold text-[#94A3B8]">
                    Grid lines
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={showHorizontalGridLines}
                      data-testid="regime-progression-toggle-h-grid"
                      onClick={() => setShowHorizontalGridLines((v) => !v)}
                      className="flex items-center justify-between gap-1 px-1.5 py-1 rounded bg-[#140B29]/90 hover:bg-[#8B5CF6]/20 border border-[#8B5CF6]/30 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#22D3EE]"
                    >
                      <span className="text-[#E2E8F0] whitespace-nowrap">
                        Horiz
                      </span>
                      <span
                        className={`font-bold whitespace-nowrap ${
                          showHorizontalGridLines
                            ? 'text-[#00F59B]'
                            : 'text-[#64748B]'
                        }`}
                      >
                        {showHorizontalGridLines ? 'On' : 'Off'}
                      </span>
                    </button>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={showVerticalGridLines}
                      data-testid="regime-progression-toggle-v-grid"
                      onClick={() => setShowVerticalGridLines((v) => !v)}
                      className="flex items-center justify-between gap-1 px-1.5 py-1 rounded bg-[#140B29]/90 hover:bg-[#8B5CF6]/20 border border-[#8B5CF6]/30 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#22D3EE]"
                    >
                      <span className="text-[#E2E8F0] whitespace-nowrap">
                        Vert
                      </span>
                      <span
                        className={`font-bold whitespace-nowrap ${
                          showVerticalGridLines
                            ? 'text-[#00F59B]'
                            : 'text-[#64748B]'
                        }`}
                      >
                        {showVerticalGridLines ? 'On' : 'Off'}
                      </span>
                    </button>
                  </div>
                </div>

                {/* Time Axis (X) Tick Frequency */}
                <div className="flex flex-col gap-1">
                  <div className="flex items-center justify-between text-[10px] leading-tight text-[#94A3B8]">
                    <span className="font-semibold">Time axis (X) ticks</span>
                    <span className="text-[#CBD5E1] tabular-nums">
                      {model.xAxisTicks.length} ticks
                    </span>
                  </div>
                  <div
                    role="group"
                    aria-label="Time axis tick frequency"
                    className="grid grid-cols-3 gap-1 p-0.5 rounded bg-[#070412] border border-[#8B5CF6]/30"
                  >
                    {AXIS_TICK_FREQUENCY_OPTIONS.map((opt) => {
                      const active = xTickFrequency === opt.value;
                      return (
                        <button
                          key={`x-${opt.value}`}
                          type="button"
                          data-testid={`regime-progression-x-freq-${opt.value}`}
                          aria-pressed={active}
                          onClick={() => setXTickFrequency(opt.value)}
                          className={`px-1.5 py-0.5 rounded text-[10px] leading-tight font-bold cursor-pointer whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#22D3EE] ${
                            active
                              ? 'bg-[#8B5CF6]/35 text-white border border-[#A855F7]/70'
                              : 'text-[#94A3B8] hover:text-white border border-transparent'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Volatility Axis (Y) Tick Frequency */}
                <div className="flex flex-col gap-1">
                  <div className="flex items-center justify-between text-[10px] leading-tight text-[#94A3B8]">
                    <span className="font-semibold">
                      Volatility axis (Y) ticks
                    </span>
                    <span className="text-[#CBD5E1] tabular-nums">
                      {model.yAxisTicks.length} ticks
                    </span>
                  </div>
                  <div
                    role="group"
                    aria-label="Volatility axis tick frequency"
                    className="grid grid-cols-3 gap-1 p-0.5 rounded bg-[#070412] border border-[#8B5CF6]/30"
                  >
                    {AXIS_TICK_FREQUENCY_OPTIONS.map((opt) => {
                      const active = yTickFrequency === opt.value;
                      return (
                        <button
                          key={`y-${opt.value}`}
                          type="button"
                          data-testid={`regime-progression-y-freq-${opt.value}`}
                          aria-pressed={active}
                          onClick={() => setYTickFrequency(opt.value)}
                          className={`px-1.5 py-0.5 rounded text-[10px] leading-tight font-bold cursor-pointer whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#22D3EE] ${
                            active
                              ? 'bg-[#8B5CF6]/35 text-white border border-[#A855F7]/70'
                              : 'text-[#94A3B8] hover:text-white border border-transparent'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Subtle STABLE → VOLATILE Audio Alert Chime Controls */}
                <div className="flex flex-col gap-1.5 border-t border-[#8B5CF6]/25 pt-1.5">
                  <div className="flex items-center justify-between text-[10px] leading-tight text-[#94A3B8]">
                    <span className="font-semibold">Regime shift chime</span>
                    <button
                      type="button"
                      data-testid="regime-progression-audio-test-btn"
                      onClick={() => regimeTransitionAudioService.auditionChime()}
                      className="inline-flex items-center gap-1 text-[10px] leading-tight font-bold text-[#67E8F9] hover:text-white cursor-pointer whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:underline"
                    >
                      <Volume2 className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
                      <span>Test chime</span>
                    </button>
                  </div>

                  {/* Continuous Loudness Volume Slider (0% - 100%) */}
                  <div className="flex items-center gap-2 px-1.5 py-1 rounded bg-[#070412] border border-[#8B5CF6]/30">
                    <label
                      htmlFor={`regime-prog-vol-slider-${uid}`}
                      className="sr-only"
                    >
                      Regime stability chime volume
                    </label>
                    <input
                      id={`regime-prog-vol-slider-${uid}`}
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={
                        audioAlertState.enabled ? audioAlertState.volumePct : 0
                      }
                      data-testid="regime-progression-audio-volume-slider"
                      aria-label="Regime stability chime volume"
                      aria-valuetext={
                        audioAlertState.enabled
                          ? `${audioAlertState.volumePct}%`
                          : 'Muted'
                      }
                      onChange={(e) =>
                        regimeTransitionAudioService.setVolumePct(
                          Number(e.target.value)
                        )
                      }
                      className="w-full h-1.5 rounded-lg appearance-none bg-[#1E1338] accent-[#22D3EE] cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#22D3EE]"
                    />
                    <span
                      data-testid="regime-progression-audio-volume-value"
                      className="text-[10px] leading-tight font-bold text-[#E2E8F0] tabular-nums w-8 text-right shrink-0"
                    >
                      {audioAlertState.enabled
                        ? `${audioAlertState.volumePct}%`
                        : '0%'}
                    </span>
                  </div>

                  <div
                    role="group"
                    aria-label="Regime shift audio chime volume presets"
                    className="grid grid-cols-3 gap-1 p-0.5 rounded bg-[#070412] border border-[#8B5CF6]/30"
                  >
                    {AUDIO_VOLUME_PRESET_OPTIONS.map((opt) => {
                      const active =
                        audioAlertState.enabled &&
                        audioAlertState.volumePreset === opt.value;
                      return (
                        <button
                          key={`vol-${opt.value}`}
                          type="button"
                          data-testid={`regime-progression-audio-vol-${opt.value}`}
                          aria-pressed={active}
                          onClick={() => {
                            regimeTransitionAudioService.setVolumePreset(
                              opt.value
                            );
                            if (!audioAlertState.enabled) {
                              regimeTransitionAudioService.setEnabled(true);
                            }
                          }}
                          className={`px-1.5 py-0.5 rounded text-[10px] leading-tight font-bold cursor-pointer whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#22D3EE] ${
                            active
                              ? 'bg-[#8B5CF6]/35 text-white border border-[#A855F7]/70'
                              : 'text-[#94A3B8] hover:text-white border border-transparent'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>

                  {/* Auto-Duck Background Application Sounds Toggle */}
                  <div className="flex items-center justify-between gap-2 px-1.5 py-1 rounded bg-[#070412] border border-[#8B5CF6]/30">
                    <div className="flex flex-col min-w-0">
                      <span className="text-[10px] leading-tight font-semibold text-[#E2E8F0] truncate">
                        Auto-duck other sounds
                      </span>
                      <span className="text-[10px] leading-tight text-[#94A3B8] truncate">
                        {audioAlertState.isDucking
                          ? 'Ducking app audio (-75%)'
                          : 'Dims app audio -75% on chime'}
                      </span>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={audioAlertState.autoDucking}
                      aria-label="Toggle auto-ducking of background application sounds"
                      data-testid="regime-progression-audio-autoduck-switch"
                      onClick={() =>
                        regimeTransitionAudioService.toggleAutoDucking()
                      }
                      className={`px-1.5 py-0.5 rounded border text-[10px] leading-tight font-bold cursor-pointer whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#22D3EE] shrink-0 ${
                        audioAlertState.autoDucking
                          ? audioAlertState.isDucking
                            ? 'bg-[#22D3EE]/25 border-[#22D3EE] text-[#67E8F9]'
                            : 'bg-[#8B5CF6]/35 border-[#A855F7]/70 text-white'
                          : 'bg-[#120926] border-[#8B5CF6]/30 text-[#94A3B8] hover:text-white'
                      }`}
                    >
                      {audioAlertState.autoDucking
                        ? audioAlertState.isDucking
                          ? 'Ducking'
                          : 'On'
                        : 'Off'}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            data-testid="regime-progression-d3-forecast-sync-btn"
            aria-pressed={forecastEnabled}
            aria-label="Toggle Forecast Market Regime 30-minute projection overlay"
            onClick={onToggleForecast}
            className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded border text-[10px] leading-tight font-bold cursor-pointer whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#22D3EE] ${
              forecastEnabled
                ? 'bg-[#22D3EE]/20 border-[#22D3EE] text-[#67E8F9]'
                : 'bg-[#120926] border-[#22D3EE]/45 text-[#BAE6FD] hover:border-[#22D3EE] hover:text-white hover:bg-[#22D3EE]/12'
            }`}
          >
            <span>
              {forecastEnabled ? 'Forecast +30m: On' : 'Forecast Market Regime'}
            </span>
          </button>
        </div>
      </div>

      {/* Visual Alert Notification: STABLE → VOLATILE Regime Transition */}
      <AnimatePresence initial={false}>
        {activeAlert && (
          <motion.div
            key={activeAlert.id}
            role="alert"
            aria-live="assertive"
            data-testid="regime-progression-stable-to-volatile-alert"
            data-alert-source={activeAlert.source}
            initial={
              prefersReducedMotion
                ? { opacity: 1 }
                : { opacity: 0, y: -4, scale: 0.99 }
            }
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, y: -4, scale: 0.99 }
            }
            transition={{
              duration: prefersReducedMotion ? 0.01 : 0.18,
              ease: [0.16, 1, 0.3, 1],
            }}
            className={`w-full rounded px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[10px] leading-tight font-mono tabular-nums border ${
              activeAlert.source === 'forecast_projection'
                ? 'bg-[#1D1206]/95 border-[#F59E0B]/55 text-[#FEF3C7]'
                : 'bg-[#210713]/95 border-[#FF3B5C]/60 text-[#FFE4E6] shadow-[0_0_14px_rgba(255,59,92,0.16)]'
            }`}
          >
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">
              <AlertTriangle
                className={`w-3.5 h-3.5 shrink-0 ${
                  activeAlert.source === 'forecast_projection'
                    ? 'text-[#F59E0B]'
                    : 'text-[#FF3B5C]'
                }`}
                aria-hidden="true"
              />
              <span
                className={`font-bold whitespace-nowrap ${
                  activeAlert.source === 'forecast_projection'
                    ? 'text-[#FCD34D]'
                    : 'text-[#FF6B81]'
                }`}
              >
                {activeAlert.severityLabel}
              </span>
              <span aria-hidden="true" className="text-[#94A3B8]">
                ·
              </span>
              <span className="font-semibold text-white whitespace-nowrap">
                <span className="text-[#00F59B]">STABLE</span>
                {' → '}
                <span className="text-[#FF3B5C]">VOLATILE</span>
              </span>
              <span aria-hidden="true" className="text-[#94A3B8]">
                ·
              </span>
              <span className="text-[#E2E8F0] truncate">
                {activeAlert.detail}
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {activeAlert.source !== 'forecast_projection' && (
                <button
                  type="button"
                  data-testid="regime-progression-alert-replay-chime-btn"
                  aria-label="Replay STABLE to VOLATILE alert chime"
                  title={`Replay chime (${REGIME_STABLE_TO_VOLATILE_CHIME_SPEC.label})`}
                  onClick={() => regimeTransitionAudioService.auditionChime()}
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-[#FF3B5C]/45 bg-[#FF3B5C]/12 text-[#FECDD3] hover:bg-[#FF3B5C]/25 hover:text-white text-[10px] leading-tight font-bold cursor-pointer whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#22D3EE]"
                >
                  <Volume2 className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
                  <span>Chime</span>
                </button>
              )}
              {activeAlert.slotIndex !== null && (
                <button
                  type="button"
                  data-testid="regime-progression-alert-inspect-btn"
                  onClick={handleInspectAlert}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] leading-tight font-bold cursor-pointer whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#22D3EE] ${
                    activeAlert.source === 'forecast_projection'
                      ? 'bg-[#F59E0B]/20 border-[#F59E0B]/60 text-[#FDE68A] hover:bg-[#F59E0B]/30 hover:text-white'
                      : 'bg-[#FF3B5C]/20 border-[#FF3B5C]/60 text-[#FECDD3] hover:bg-[#FF3B5C]/30 hover:text-white'
                  }`}
                >
                  <Crosshair className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
                  <span>Inspect shift</span>
                </button>
              )}
              <button
                type="button"
                data-testid="regime-progression-alert-dismiss-btn"
                aria-label="Dismiss STABLE to VOLATILE regime alert"
                onClick={handleDismissAlert}
                className="inline-flex items-center justify-center p-0.5 rounded text-[#FDA4AF] hover:text-white hover:bg-white/10 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#22D3EE]"
              >
                <X className="w-3 h-3" aria-hidden="true" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main D3 SVG Visualization */}
      {chartExpanded && (
        <div className="w-full flex flex-col gap-1.5">
          <svg
            data-testid="regime-progression-d3-svg"
            data-viewbox={model.viewBox}
            data-has-forecast={String(model.hasForecast30m)}
            data-historical-points={model.historicalPoints.length}
            data-forecast-points={model.forecastPoints.length}
            data-historical-transitions={model.historicalTransitionCount}
            data-show-h-grid={String(model.showHorizontalGridLines)}
            data-show-v-grid={String(model.showVerticalGridLines)}
            data-x-tick-freq={model.xTickFrequency}
            data-y-tick-freq={model.yTickFrequency}
            data-x-tick-count={model.xAxisTicks.length}
            data-y-tick-count={model.yAxisTicks.length}
            viewBox={model.viewBox}
            preserveAspectRatio="xMidYMid meet"
            role="img"
            aria-label={model.ariaSummary}
            onMouseMove={handleSvgMouseMove}
            onMouseLeave={handleSvgMouseLeave}
            className="w-full h-[156px] rounded bg-[#05030D] border border-[#8B5CF6]/25 overflow-visible cursor-crosshair"
          >
            <defs>
              <linearGradient
                id={thresholdLineGradId}
                gradientUnits="userSpaceOnUse"
                x1="0"
                y1={model.plotBottom}
                x2="0"
                y2={model.plotTop}
              >
                <stop offset="0%" stopColor="#00F59B" />
                <stop offset={stableStopPct} stopColor="#00F59B" />
                <stop offset={stableStopPct} stopColor="#F59E0B" />
                <stop offset={volatileStopPct} stopColor="#F59E0B" />
                <stop offset={volatileStopPct} stopColor="#FF3B5C" />
                <stop offset="100%" stopColor="#FF3B5C" />
              </linearGradient>
              <linearGradient id={histGradId} x1="0" y1="0" x2="0" y2="1">
                <stop
                  offset="0%"
                  stopColor={model.activeRegimeSpec.colorHex}
                  stopOpacity="0.28"
                />
                <stop
                  offset="100%"
                  stopColor={model.activeRegimeSpec.colorHex}
                  stopOpacity="0.02"
                />
              </linearGradient>
              <linearGradient id={fcConeGradId} x1="0" y1="0" x2="1" y2="0">
                <stop
                  offset="0%"
                  stopColor={model.activeRegimeSpec.colorHex}
                  stopOpacity="0.24"
                />
                <stop
                  offset="100%"
                  stopColor={fcAccentColor}
                  stopOpacity="0.16"
                />
              </linearGradient>
              <pattern
                id={fcHatchId}
                width="5"
                height="5"
                patternUnits="userSpaceOnUse"
                patternTransform="rotate(45)"
              >
                <line
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="5"
                  stroke={fcAccentColor}
                  strokeOpacity="0.28"
                  strokeWidth="1"
                />
              </pattern>
            </defs>

            {/* 1. Market Stability Regime Threshold Swimlanes (STABLE / DRIFT / VOLATILE) */}
            <g data-testid="regime-progression-swimlanes">
              {model.swimlanes.map((lane) => {
                const isLaneHighlighted =
                  effectiveHoveredRegime === lane.regime;
                const isLaneDimmed =
                  effectiveHoveredRegime !== null &&
                  effectiveHoveredRegime !== lane.regime;
                const labelAnchorY =
                  lane.regime === 'STABLE'
                    ? lane.yBottom - 7
                    : lane.yTop + 8;
                return (
                  <g
                    key={lane.regime}
                    data-testid={`regime-progression-lane-${lane.regime.toLowerCase()}`}
                  >
                    <rect
                      x={model.plotLeft}
                      y={lane.yTop}
                      width={model.plotWidth}
                      height={lane.height}
                      fill={lane.colorHex}
                      fillOpacity={
                        isLaneHighlighted
                          ? 0.16
                          : isLaneDimmed
                            ? 0.025
                            : lane.fillOpacity
                      }
                      style={{ transition: 'fill-opacity 150ms ease-out' }}
                    />
                    {lane.height >= 14 && (
                      <text
                        x={model.plotLeft + 6}
                        y={labelAnchorY}
                        dominantBaseline="central"
                        fill={lane.colorHex}
                        fillOpacity={isLaneDimmed ? 0.3 : 0.82}
                        stroke="#05030D"
                        strokeWidth="3"
                        paintOrder="stroke"
                        fontSize="7.5"
                        fontWeight="700"
                        fontFamily="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace"
                        letterSpacing="0.06em"
                      >
                        {lane.compactLabel} ({lane.thresholdRangeLabel})
                      </text>
                    )}
                  </g>
                );
              })}
            </g>

            {/* 2. Forecast +30m Backdrop Shaded Zone */}
            {model.hasForecast30m && (
              <g data-testid="regime-progression-forecast-zone">
                <rect
                  x={model.nowDividerX}
                  y={model.plotTop}
                  width={Math.max(0, model.plotRight - model.nowDividerX)}
                  height={model.plotHeight}
                  fill="rgba(34, 211, 238, 0.06)"
                />
                <text
                  x={model.plotRight - 6}
                  y={model.plotTop + 8}
                  textAnchor="end"
                  dominantBaseline="central"
                  fill="#67E8F9"
                  fillOpacity="0.9"
                  stroke="#05030D"
                  strokeWidth="3"
                  paintOrder="stroke"
                  fontSize="7.5"
                  fontWeight="700"
                  fontFamily="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace"
                >
                  +30m Projected Regime Band
                </text>
              </g>
            )}

            {/* 3. Configurable Horizontal & Vertical Grid Lines + Y-Axis Baseline & Ticks */}
            <g data-testid="regime-progression-grid-lines">
              {model.horizontalGridLines.map((grid) => (
                <line
                  key={grid.id}
                  data-testid="regime-progression-h-grid-line"
                  x1={model.plotLeft}
                  y1={grid.position}
                  x2={model.plotRight}
                  y2={grid.position}
                  stroke={grid.colorHex ?? '#64748B'}
                  strokeOpacity={grid.isThreshold ? 0.5 : 0.24}
                  strokeWidth={grid.isThreshold ? 0.85 : 0.65}
                  strokeDasharray={grid.isThreshold ? '3 3' : '2 3'}
                />
              ))}
              {model.verticalGridLines.map((grid) => (
                <line
                  key={grid.id}
                  data-testid="regime-progression-v-grid-line"
                  x1={grid.position}
                  y1={model.plotTop}
                  x2={grid.position}
                  y2={model.plotBottom}
                  stroke={grid.colorHex ?? '#64748B'}
                  strokeOpacity={grid.colorHex ? 0.26 : 0.2}
                  strokeWidth="0.65"
                  strokeDasharray="2 3"
                />
              ))}
            </g>

            <g data-testid="regime-progression-y-axis">
              <line
                x1={model.plotLeft}
                y1={model.plotBottom}
                x2={model.plotRight}
                y2={model.plotBottom}
                stroke="#475569"
                strokeOpacity="0.55"
                strokeWidth="0.75"
              />
              {model.yAxisTicks.map((tick) => (
                <text
                  key={tick.label}
                  x={model.plotLeft - 6}
                  y={tick.position}
                  textAnchor="end"
                  dominantBaseline="central"
                  fill={tick.colorHex ?? '#94A3B8'}
                  fontSize="7.5"
                  fontWeight={tick.colorHex ? '700' : '500'}
                  fontFamily="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace"
                >
                  {tick.label}
                </text>
              ))}
            </g>

            {/* 4. Historical Volatility Progression Area, Step Path & Smooth Line (-15m .. Now) */}
            <g data-testid="regime-progression-historical-series">
              {model.historicalVolatilityAreaPath && (
                <path
                  d={model.historicalVolatilityAreaPath}
                  fill={`url(#${histGradId})`}
                />
              )}
              {model.historicalRegimeStepPath && (
                <path
                  data-testid="regime-progression-step-path"
                  d={model.historicalRegimeStepPath}
                  fill="none"
                  stroke="#E2E8F0"
                  strokeOpacity="0.28"
                  strokeWidth="1.2"
                  strokeDasharray="2 2"
                />
              )}
              {model.historicalVolatilityLinePath && (
                <path
                  data-testid="regime-progression-volatility-line"
                  d={model.historicalVolatilityLinePath}
                  fill="none"
                  stroke={`url(#${thresholdLineGradId})`}
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}

              {/* Historical Data Nodes colored by slot regime */}
              {model.historicalPoints.map((pt) => {
                const isPointHighlighted =
                  activeHoverPoint?.index === pt.index ||
                  effectiveHoveredRegime === pt.regime;
                const isDimmed =
                  effectiveHoveredRegime !== null &&
                  effectiveHoveredRegime !== pt.regime;
                return (
                  <circle
                    key={`hist-pt-${pt.index}`}
                    cx={pt.x}
                    cy={pt.yVolatility}
                    r={isPointHighlighted ? 3.3 : pt.isTransition ? 2.6 : 1.8}
                    fill={pt.colorHex}
                    fillOpacity={isDimmed ? 0.25 : 0.95}
                    stroke="#05030D"
                    strokeWidth="0.75"
                  >
                    <title>{pt.tooltipLabel}</title>
                  </circle>
                );
              })}

              {/* Historical Regime Transition Diamond Callouts */}
              {model.historicalTransitions.map((tr) => (
                <g
                  key={`hist-tr-${tr.index}`}
                  data-testid={`regime-progression-transition-${tr.index}`}
                  transform={`translate(${tr.x}, ${tr.y})`}
                >
                  <polygon
                    points="0,-5 4.2,0 0,5 -4.2,0"
                    fill={tr.toColorHex}
                    stroke="#FFFFFF"
                    strokeWidth="0.9"
                  >
                    <title>{tr.summary}</title>
                  </polygon>
                </g>
              ))}
            </g>

            {/* 5. Forecast +30m Volatility Cone, Dashed Line & Projected Shift Markers */}
            {model.hasForecast30m && (
              <g data-testid="regime-progression-forecast-series">
                {model.forecastUncertaintyAreaPath && (
                  <>
                    <path
                      data-testid="regime-progression-forecast-cone"
                      d={model.forecastUncertaintyAreaPath}
                      fill={`url(#${fcConeGradId})`}
                    />
                    <path
                      d={model.forecastUncertaintyAreaPath}
                      fill={`url(#${fcHatchId})`}
                    />
                  </>
                )}
                {model.forecastUpperVolLinePath && (
                  <path
                    d={model.forecastUpperVolLinePath}
                    fill="none"
                    stroke={fcAccentColor}
                    strokeOpacity="0.5"
                    strokeWidth="0.75"
                    strokeDasharray="2 2"
                  />
                )}
                {model.forecastLowerVolLinePath && (
                  <path
                    d={model.forecastLowerVolLinePath}
                    fill="none"
                    stroke={fcAccentColor}
                    strokeOpacity="0.5"
                    strokeWidth="0.75"
                    strokeDasharray="2 2"
                  />
                )}
                {model.forecastVolatilityLinePath && (
                  <path
                    data-testid="regime-progression-forecast-line"
                    d={model.forecastVolatilityLinePath}
                    fill="none"
                    stroke={fcAccentColor}
                    strokeWidth="1.85"
                    strokeDasharray="4 2.5"
                    strokeLinecap="round"
                  />
                )}
                {model.forecastTransitions.map((tr) => (
                  <g
                    key={`fc-tr-${tr.index}`}
                    data-testid={`regime-progression-forecast-transition-${tr.index}`}
                    transform={`translate(${tr.x}, ${tr.y})`}
                  >
                    <polygon
                      points="0,-5 4.2,0 0,5 -4.2,0"
                      fill="#05030D"
                      stroke={tr.toColorHex}
                      strokeWidth="1.4"
                    >
                      <title>{tr.summary}</title>
                    </polygon>
                  </g>
                ))}
                {/* Horizon +30m terminal node */}
                {model.forecastPoints.length > 0 && (() => {
                  const endPt =
                    model.forecastPoints[model.forecastPoints.length - 1];
                  return (
                    <circle
                      data-testid="regime-progression-forecast-end-node"
                      cx={endPt.x}
                      cy={endPt.yVolatility}
                      r="3.2"
                      fill={endPt.colorHex}
                      stroke="#FFFFFF"
                      strokeWidth="1"
                    >
                      <title>{endPt.tooltipLabel}</title>
                    </circle>
                  );
                })()}
              </g>
            )}

            {/* 6. Vertical "Now" Anchor Divider */}
            <g data-testid="regime-progression-now-divider">
              <line
                x1={model.nowDividerX}
                y1={model.plotTop}
                x2={model.nowDividerX}
                y2={model.ribbonTop + model.ribbonHeight}
                stroke="#E9D5FF"
                strokeOpacity={model.hasForecast30m ? 0.85 : 0.45}
                strokeWidth={model.hasForecast30m ? 1.15 : 0.8}
                strokeDasharray={model.hasForecast30m ? '3 2' : undefined}
              />
              {model.historicalPoints.length > 0 && (() => {
                const nowPt =
                  model.historicalPoints[model.historicalPoints.length - 1];
                return (
                  <circle
                    cx={nowPt.x}
                    cy={nowPt.yVolatility}
                    r="3.6"
                    fill={nowPt.colorHex}
                    stroke="#FFFFFF"
                    strokeWidth="1.15"
                  />
                );
              })()}
            </g>

            {/* 7. Bottom Contiguous Regime Progression Ribbon */}
            <g data-testid="regime-progression-ribbon">
              {model.historicalBlocks.map((block) => {
                const isDimmed =
                  effectiveHoveredRegime !== null &&
                  effectiveHoveredRegime !== block.regime;
                const isHovered =
                  effectiveHoveredRegime === block.regime ||
                  (activeHoverPoint !== null &&
                    !activeHoverPoint.isForecast &&
                    activeHoverPoint.index >= block.startIndex &&
                    activeHoverPoint.index <= block.endIndex);
                return (
                  <g
                    key={`hist-block-${block.blockIndex}`}
                    data-testid={`regime-progression-hist-block-${block.blockIndex}`}
                    data-regime={block.regime}
                  >
                    <rect
                      x={block.x}
                      y={model.ribbonTop}
                      width={block.width}
                      height={model.ribbonHeight}
                      rx="2.5"
                      fill={block.colorHex}
                      fillOpacity={isDimmed ? 0.2 : isHovered ? 0.96 : 0.82}
                      stroke={isHovered ? '#FFFFFF' : 'rgba(5, 3, 13, 0.7)'}
                      strokeWidth={isHovered ? 0.9 : 0.5}
                      style={{ transition: 'fill-opacity 150ms ease-out' }}
                    >
                      <title>{block.tooltipLabel}</title>
                    </rect>
                    {block.showInlineLabel && (
                      <text
                        x={block.centerX}
                        y={model.ribbonTop + model.ribbonHeight / 2 + 0.3}
                        textAnchor="middle"
                        dominantBaseline="central"
                        fill={block.inlineTextColorHex}
                        fontSize="7.5"
                        fontWeight="800"
                        fontFamily="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace"
                        style={{ pointerEvents: 'none' }}
                      >
                        {block.inlineLabelText}
                      </text>
                    )}
                  </g>
                );
              })}

              {model.forecastBlocks.map((block) => {
                const isDimmed =
                  effectiveHoveredRegime !== null &&
                  effectiveHoveredRegime !== block.regime;
                const isHovered =
                  effectiveHoveredRegime === block.regime ||
                  (activeHoverPoint !== null &&
                    activeHoverPoint.isForecast &&
                    activeHoverPoint.index >= block.startIndex &&
                    activeHoverPoint.index <= block.endIndex);
                return (
                  <g
                    key={`fc-block-${block.blockIndex}`}
                    data-testid={`regime-progression-fc-block-${block.blockIndex}`}
                    data-regime={block.regime}
                  >
                    <rect
                      x={block.x}
                      y={model.ribbonTop}
                      width={block.width}
                      height={model.ribbonHeight}
                      rx="2.5"
                      fill={block.colorHex}
                      fillOpacity={isDimmed ? 0.14 : isHovered ? 0.65 : 0.38}
                      stroke={isHovered ? '#67E8F9' : block.colorHex}
                      strokeOpacity={isDimmed ? 0.25 : 0.85}
                      strokeWidth="0.9"
                      strokeDasharray="2.5 1.5"
                      style={{ transition: 'fill-opacity 150ms ease-out' }}
                    >
                      <title>{block.tooltipLabel}</title>
                    </rect>
                    {block.showInlineLabel && (
                      <text
                        x={block.centerX}
                        y={model.ribbonTop + model.ribbonHeight / 2 + 0.3}
                        textAnchor="middle"
                        dominantBaseline="central"
                        fill="#F8FAFC"
                        fontSize="7.2"
                        fontWeight="700"
                        fontFamily="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace"
                        style={{ pointerEvents: 'none' }}
                      >
                        {block.inlineLabelText}
                      </text>
                    )}
                  </g>
                );
              })}
            </g>

            {/* 7b. On-Canvas STABLE → VOLATILE Alert Beacon */}
            {activeAlert && (() => {
                const matchedPoint =
                  activeAlert.slotIndex !== null
                    ? model.allPoints.find(
                        (pt) => pt.index === activeAlert.slotIndex
                      ) ?? null
                    : null;
                const beaconX = matchedPoint?.x ?? activeAlert.x;
                const beaconY = matchedPoint?.yVolatility ?? activeAlert.y;
                if (beaconX === null || beaconY === null) return null;
                const markerColor =
                  activeAlert.source === 'forecast_projection'
                    ? '#F59E0B'
                    : '#FF3B5C';
                const labelX = Math.max(
                  model.plotLeft + 46,
                  Math.min(model.plotRight - 46, beaconX)
                );
                const labelY = Math.max(
                  model.plotTop + 10,
                  Math.min(model.plotBottom - 10, beaconY - 11)
                );
                return (
                  <g
                    data-testid="regime-progression-volatile-alert-marker"
                    style={{ pointerEvents: 'none' }}
                  >
                    <line
                      x1={beaconX}
                      y1={model.plotTop}
                      x2={beaconX}
                      y2={model.plotBottom}
                      stroke={markerColor}
                      strokeOpacity="0.45"
                      strokeWidth="1.2"
                      strokeDasharray="3 2"
                    />
                    <circle
                      cx={beaconX}
                      cy={beaconY}
                      r="7.5"
                      fill={markerColor}
                      fillOpacity="0.16"
                      stroke={markerColor}
                      strokeOpacity="0.75"
                      strokeWidth="1"
                    />
                    <circle
                      cx={beaconX}
                      cy={beaconY}
                      r="3.6"
                      fill={markerColor}
                      stroke="#FFFFFF"
                      strokeWidth="1"
                    />
                    <text
                      x={labelX}
                      y={labelY}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fill="#FFE4E6"
                      stroke="#05030D"
                      strokeWidth="3.2"
                      paintOrder="stroke"
                      fontSize="7.2"
                      fontWeight="800"
                      fontFamily="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace"
                    >
                      STABLE → VOLATILE
                    </text>
                  </g>
                );
              })()}

            {/* 8. Interactive Crosshair */}
            {activeHoverPoint && (
              <g
                data-testid="regime-progression-crosshair"
                style={{ pointerEvents: 'none' }}
              >
                <line
                  x1={activeHoverPoint.x}
                  y1={model.plotTop}
                  x2={activeHoverPoint.x}
                  y2={model.ribbonTop + model.ribbonHeight}
                  stroke={
                    activeHoverPoint.isForecast ? '#67E8F9' : '#FFFFFF'
                  }
                  strokeOpacity="0.65"
                  strokeWidth="0.9"
                  strokeDasharray="2 2"
                />
                <circle
                  cx={activeHoverPoint.x}
                  cy={activeHoverPoint.yVolatility}
                  r="4.8"
                  fill="none"
                  stroke={activeHoverPoint.colorHex}
                  strokeWidth="1.4"
                />
              </g>
            )}

            {/* 9. X-Axis Time Labels */}
            <g data-testid="regime-progression-x-axis">
              {model.xAxisTicks.map((tick, idx) => (
                <text
                  key={`${tick.label}-${idx}`}
                  x={tick.position}
                  y={model.svgHeight - 4}
                  textAnchor={
                    idx === 0
                      ? 'start'
                      : idx === model.xAxisTicks.length - 1
                        ? 'end'
                        : 'middle'
                  }
                  fill={tick.colorHex ?? '#94A3B8'}
                  fontSize="7.5"
                  fontWeight={tick.isEmphasized ? '700' : '500'}
                  fontFamily="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace"
                >
                  {tick.label}
                </text>
              ))}
            </g>
          </svg>

          {/* Clean Unboxed Footer Row: Interactive Regime Distribution + Forecast Context Narrative */}
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[10px] leading-tight font-mono tabular-nums text-[#94A3B8]">
            <div
              role="group"
              aria-label="Filter stability regime swimlanes by hovering or selecting a regime"
              className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5"
            >
              <span className="text-[#94A3B8] font-semibold">
                15m Regime Mix:
              </span>
              {model.regimeShares.map((share, idx) => {
                const isSelected = effectiveHoveredRegime === share.regime;
                return (
                  <React.Fragment key={share.regime}>
                    {idx > 0 && (
                      <span aria-hidden="true" className="text-[#475569]">
                        ·
                      </span>
                    )}
                    <button
                      type="button"
                      data-testid={`regime-progression-share-${share.regime.toLowerCase()}`}
                      aria-pressed={isSelected}
                      onMouseEnter={() => setHoveredRegimeFilter(share.regime)}
                      onMouseLeave={() => setHoveredRegimeFilter(null)}
                      onFocus={() => setHoveredRegimeFilter(share.regime)}
                      onBlur={() => setHoveredRegimeFilter(null)}
                      onClick={() =>
                        setHoveredRegimeFilter(isSelected ? null : share.regime)
                      }
                      className={`inline-flex items-center gap-1 py-0.5 cursor-pointer transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:underline ${
                        isSelected ? 'text-white font-bold' : 'hover:text-white'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        style={{ backgroundColor: share.colorHex }}
                        className="w-1.5 h-1.5 rounded-[1px] shrink-0"
                      />
                      <span style={{ color: share.colorHex }} className="font-semibold">
                        {share.compactLabel}
                      </span>
                      <span className="text-[#E2E8F0]">
                        {share.historicalSharePct}%
                      </span>
                      {model.hasForecast30m && share.forecastSlotCount > 0 && (
                        <span className="text-[#67E8F9]">
                          → {share.forecastSharePct}%
                        </span>
                      )}
                    </button>
                  </React.Fragment>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-x-2 text-[#CBD5E1]">
              <span>
                Transitions:{' '}
                <strong className="text-white">
                  {model.historicalTransitionCount}
                </strong>
              </span>
              <span aria-hidden="true" className="text-[#475569]">
                ·
              </span>
              <span
                data-testid="regime-progression-forecast-headline"
                className={
                  model.hasForecast30m ? 'text-[#67E8F9]' : 'text-[#94A3B8]'
                }
              >
                {model.forecastContextHeadline}
              </span>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
