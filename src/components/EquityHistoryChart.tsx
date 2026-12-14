import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  buildEquityChartSeries,
  clampEquityViewportRange,
  EquityChartPoint,
  EquityViewportBounds,
  panEquityViewportRange,
  zoomEquityViewportRange,
} from '../simulation/engine';

export interface EquityHistoryChartProps {
  equitySamples: number[];
  initialCash?: number;
}

type WindowPreset = 'ALL' | 100 | 50 | 25 | 'CUSTOM';
type EquityChartRenderMode = 'line' | 'area';
type ChartDragMode = 'zoom' | 'pan';
type TrendMarkerMode = 'auto' | 'all' | 'off';

const MIN_ZOOM_WINDOW = 8;

const TREND_COLOR_MAP = {
  up: '#10B981',
  down: '#EF4444',
  stable: '#A1A09A',
} as const;

const TREND_TEXT_CLASS_MAP = {
  up: 'text-[#10B981]',
  down: 'text-[#EF4444]',
  stable: 'text-[#A1A09A]',
} as const;

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{
    payload: EquityChartPoint;
  }>;
}

const EquityChartTooltip: React.FC<CustomTooltipProps> = ({ active, payload }) => {
  if (!active || !payload || payload.length === 0) return null;
  const pt = payload[0].payload;
  const isPositive = pt.pnlFromStart >= 0;
  const trendColorClass = TREND_TEXT_CLASS_MAP[pt.trendDirection];
  const smaColorClass = TREND_TEXT_CLASS_MAP[pt.sma12TrendDirection];
  const peakColorClass = TREND_TEXT_CLASS_MAP[pt.peakTrendDirection];
  const windowColorClass = TREND_TEXT_CLASS_MAP[pt.windowTrendDirection];
  const drawdownColorClass = TREND_TEXT_CLASS_MAP[pt.drawdownTrendDirection];

  return (
    <div
      data-testid="equity-chart-tooltip"
      data-step-label={pt.stepLabel}
      data-trend={pt.trendDirection}
      className="rounded-md p-3 bg-[#141413] border border-[#242422] text-xs font-mono-num tabular-nums space-y-1.5"
    >
      <div className="flex items-center justify-between gap-4 text-[11px] text-[#A1A09A] border-b border-[#242422] pb-1">
        <span>
          Sample #{pt.index}{' '}
          <span className="text-[#6E6D68]">(vs #{pt.prevSampleIndex})</span>
        </span>
        <span className="flex items-center gap-1">
          <span>{pt.stepLabel}</span>
          <span className={`${trendColorClass} font-semibold`}>
            {pt.trendArrow} {pt.trendSymbol} {pt.trendLabel}
          </span>
        </span>
      </div>
      <div className="flex items-center justify-between gap-4">
        <span className="text-[#6E6D68]">Equity</span>
        <strong className="text-[#F5F5F3] inline-flex items-center gap-1 font-semibold">
          <span
            data-testid="tooltip-point-arrow-balance"
            data-trend={pt.trendDirection}
            className={`${trendColorClass} font-semibold`}
          >
            {pt.trendArrow}
          </span>
          <span>${pt.balance.toFixed(2)}</span>
          <span className="text-[10px] text-[#A1A09A] font-normal">
            (prev ${pt.prevBalance.toFixed(2)})
          </span>
        </strong>
      </div>
      <div
        data-testid="equity-tooltip-trend"
        data-trend={pt.trendDirection}
        className="flex items-center justify-between gap-4"
      >
        <span className="text-[#6E6D68]">dE/dt (vs prev)</span>
        <strong
          data-testid="equity-tooltip-derivative"
          className={trendColorClass}
        >
          {pt.trendArrow} {pt.trendSymbol} {pt.trendLabel} (
          {pt.derivativeUsd >= 0 ? '+$' : '-$'}
          {Math.abs(pt.derivativeUsd).toFixed(2)} ·{' '}
          {pt.derivativePct >= 0 ? '+' : ''}
          {pt.derivativePct.toFixed(2)}%)
        </strong>
      </div>
      <div className="flex items-center justify-between gap-4">
        <span className="text-[#6E6D68]">SMA-12</span>
        <span className="text-[#A1A09A] inline-flex items-center gap-1">
          <span
            data-testid="tooltip-point-arrow-sma12"
            data-trend={pt.sma12TrendDirection}
            className={`${smaColorClass} font-semibold`}
          >
            {pt.sma12TrendArrow}
          </span>
          <span>${pt.sma12.toFixed(2)}</span>
          <span className={`text-[10px] ${smaColorClass}`}>
            ({pt.sma12DeltaUsd >= 0 ? '+$' : '-$'}
            {Math.abs(pt.sma12DeltaUsd).toFixed(2)})
          </span>
        </span>
      </div>
      <div className="flex items-center justify-between gap-4">
        <span className="text-[#6E6D68]">Peak HWM</span>
        <span className="text-[#10B981] inline-flex items-center gap-1">
          <span
            data-testid="tooltip-point-arrow-peak"
            data-trend={pt.peakTrendDirection}
            className={`${peakColorClass} font-semibold`}
          >
            {pt.peakTrendArrow}
          </span>
          <span>${pt.peakBalance.toFixed(2)}</span>
          <span className={`text-[10px] ${peakColorClass}`}>
            ({pt.peakDeltaUsd >= 0 ? '+$' : '-$'}
            {Math.abs(pt.peakDeltaUsd).toFixed(2)})
          </span>
        </span>
      </div>
      <div className="flex items-center justify-between gap-4">
        <span className="text-[#6E6D68]">Window Δ</span>
        <span
          className={`inline-flex items-center gap-1 ${
            isPositive ? 'text-[#10B981]' : 'text-[#EF4444]'
          }`}
        >
          <span
            data-testid="tooltip-point-arrow-window"
            data-trend={pt.windowTrendDirection}
            className={`${windowColorClass} font-semibold`}
          >
            {pt.windowTrendArrow}
          </span>
          <span>
            {isPositive ? '+$' : '-$'}
            {Math.abs(pt.pnlFromStart).toFixed(2)}
          </span>
        </span>
      </div>
      {pt.drawdownFromPeak > 0 && (
        <div className="flex items-center justify-between gap-4">
          <span className="text-[#6E6D68]">Drawdown</span>
          <span className="text-[#EF4444] inline-flex items-center gap-1">
            <span
              data-testid="tooltip-point-arrow-drawdown"
              data-trend={pt.drawdownTrendDirection}
              className={`${drawdownColorClass} font-semibold`}
            >
              {pt.drawdownTrendArrow}
            </span>
            <span>-${pt.drawdownFromPeak.toFixed(2)}</span>
          </span>
        </div>
      )}
    </div>
  );
};

export const EquityHistoryChart: React.FC<EquityHistoryChartProps> = ({
  equitySamples,
  initialCash,
}) => {
  const totalSamples = equitySamples.length;
  const [windowPreset, setWindowPreset] = useState<WindowPreset>('ALL');
  const [chartMode, setChartMode] = useState<EquityChartRenderMode>('line');
  const [dragMode, setDragMode] = useState<ChartDragMode>('zoom');
  const [trendMarkerMode, setTrendMarkerMode] = useState<TrendMarkerMode>('auto');
  const [showSma, setShowSma] = useState<boolean>(true);
  const [showPeakHwm, setShowPeakHwm] = useState<boolean>(false);
  const [showBaseline, setShowBaseline] = useState<boolean>(true);

  const [viewportBounds, setViewportBounds] = useState<EquityViewportBounds>(() => ({
    startIndex: 0,
    endIndex: Math.max(0, totalSamples - 1),
  }));

  // Keep trailing window anchored to newest sample when not zoomed or when at right edge
  const prevTotalRef = useRef<number>(totalSamples);
  useEffect(() => {
    const prevTotal = prevTotalRef.current;
    if (totalSamples !== prevTotal) {
      prevTotalRef.current = totalSamples;
      setViewportBounds((prev) => {
        if (totalSamples <= 0) return { startIndex: 0, endIndex: 0 };
        if (windowPreset === 'ALL') {
          return { startIndex: 0, endIndex: totalSamples - 1 };
        }
        if (typeof windowPreset === 'number') {
          const count = Math.min(totalSamples, windowPreset);
          return {
            startIndex: Math.max(0, totalSamples - count),
            endIndex: totalSamples - 1,
          };
        }
        const wasAtLatest = prev.endIndex >= Math.max(0, prevTotal - 2);
        if (wasAtLatest) {
          const width = Math.max(MIN_ZOOM_WINDOW, prev.endIndex - prev.startIndex + 1);
          return {
            startIndex: Math.max(0, totalSamples - width),
            endIndex: totalSamples - 1,
          };
        }
        return clampEquityViewportRange(
          totalSamples,
          prev.startIndex,
          prev.endIndex,
          MIN_ZOOM_WINDOW
        );
      });
    }
  }, [totalSamples, windowPreset]);

  const viewport = useMemo(
    () =>
      clampEquityViewportRange(
        totalSamples,
        viewportBounds.startIndex,
        viewportBounds.endIndex,
        MIN_ZOOM_WINDOW
      ),
    [totalSamples, viewportBounds.startIndex, viewportBounds.endIndex]
  );

  const summary = useMemo(
    () =>
      buildEquityChartSeries(equitySamples, {
        startIndex: viewport.startIndex,
        endIndex: viewport.endIndex,
      }),
    [equitySamples, viewport.startIndex, viewport.endIndex]
  );

  // Map stepLabel -> 0-based index in equitySamples for drag-box selection
  const stepLabelToZeroIndex = useMemo(() => {
    const map = new Map<string, number>();
    for (let i = 0; i < totalSamples; i++) {
      map.set(`T-${totalSamples - 1 - i}`, i);
    }
    return map;
  }, [totalSamples]);

  // Drag-to-zoom state (Recharts ReferenceArea)
  const [dragStartLabel, setDragStartLabel] = useState<string | null>(null);
  const [dragEndLabel, setDragEndLabel] = useState<string | null>(null);

  // Drag-to-pan state on chart container
  const chartContainerRef = useRef<HTMLDivElement | null>(null);
  const panDragStateRef = useRef<{
    active: boolean;
    startX: number;
    initialBounds: EquityViewportBounds;
  } | null>(null);

  const applyPreset = (preset: 'ALL' | 100 | 50 | 25) => {
    setWindowPreset(preset);
    setDragStartLabel(null);
    setDragEndLabel(null);
    if (preset === 'ALL' || totalSamples <= preset) {
      setViewportBounds({
        startIndex: 0,
        endIndex: Math.max(0, totalSamples - 1),
      });
    } else {
      setViewportBounds({
        startIndex: Math.max(0, totalSamples - preset),
        endIndex: Math.max(0, totalSamples - 1),
      });
    }
  };

  const handleZoom = (direction: 'in' | 'out', anchorRatio = 0.5) => {
    const next = zoomEquityViewportRange(
      viewport,
      totalSamples,
      direction,
      anchorRatio,
      MIN_ZOOM_WINDOW
    );
    setViewportBounds({ startIndex: next.startIndex, endIndex: next.endIndex });
    setWindowPreset(next.isZoomed ? 'CUSTOM' : 'ALL');
  };

  const handlePan = (direction: 'left' | 'right', stepFraction = 0.25) => {
    const next = panEquityViewportRange(
      viewport,
      totalSamples,
      direction,
      stepFraction,
      MIN_ZOOM_WINDOW
    );
    setViewportBounds({ startIndex: next.startIndex, endIndex: next.endIndex });
    setWindowPreset(next.isZoomed ? 'CUSTOM' : 'ALL');
  };

  const handleResetZoom = () => {
    setDragStartLabel(null);
    setDragEndLabel(null);
    setWindowPreset('ALL');
    setViewportBounds({
      startIndex: 0,
      endIndex: Math.max(0, totalSamples - 1),
    });
  };

  const handleWheelZoom = (e: React.WheelEvent<HTMLDivElement>) => {
    if (totalSamples <= MIN_ZOOM_WINDOW) return;
    e.preventDefault();
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = rect.width > 0 ? (e.clientX - rect.left) / rect.width : 0.5;
    const anchorRatio = Math.max(0.05, Math.min(0.95, relX));
    handleZoom(e.deltaY < 0 ? 'in' : 'out', anchorRatio);
  };

  const handlePointerDownContainer = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragMode !== 'pan' && !e.shiftKey) return;
    if (!viewport.isZoomed) return;
    panDragStateRef.current = {
      active: true,
      startX: e.clientX,
      initialBounds: {
        startIndex: viewport.startIndex,
        endIndex: viewport.endIndex,
      },
    };
  };

  const handlePointerMoveContainer = (e: React.PointerEvent<HTMLDivElement>) => {
    const state = panDragStateRef.current;
    if (!state || !state.active) return;
    const widthPx = chartContainerRef.current?.clientWidth || 500;
    const deltaPx = e.clientX - state.startX;
    const windowSpan =
      state.initialBounds.endIndex - state.initialBounds.startIndex + 1;
    const indexDelta = Math.round((-deltaPx / Math.max(120, widthPx)) * windowSpan);
    const next = clampEquityViewportRange(
      totalSamples,
      state.initialBounds.startIndex + indexDelta,
      state.initialBounds.endIndex + indexDelta,
      MIN_ZOOM_WINDOW
    );
    setViewportBounds({ startIndex: next.startIndex, endIndex: next.endIndex });
    setWindowPreset(next.isZoomed ? 'CUSTOM' : 'ALL');
  };

  const handlePointerUpContainer = () => {
    if (panDragStateRef.current) {
      panDragStateRef.current = null;
    }
  };

  const commitReferenceAreaZoom = () => {
    if (!dragStartLabel || !dragEndLabel || dragStartLabel === dragEndLabel) {
      setDragStartLabel(null);
      setDragEndLabel(null);
      return;
    }
    const idxA = stepLabelToZeroIndex.get(dragStartLabel);
    const idxB = stepLabelToZeroIndex.get(dragEndLabel);
    setDragStartLabel(null);
    setDragEndLabel(null);
    if (idxA === undefined || idxB === undefined) return;
    const next = clampEquityViewportRange(
      totalSamples,
      Math.min(idxA, idxB),
      Math.max(idxA, idxB),
      MIN_ZOOM_WINDOW
    );
    setViewportBounds({ startIndex: next.startIndex, endIndex: next.endIndex });
    setWindowPreset(next.isZoomed ? 'CUSTOM' : 'ALL');
  };

  const fmtUsd = (val: number) =>
    `$${val.toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;

  const fmtSignedUsd = (val: number) =>
    `${val < 0 ? '-' : '+'}$${Math.abs(val).toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;

  const referenceBaseline =
    initialCash &&
    initialCash >= summary.domainMin &&
    initialCash <= summary.domainMax
      ? initialCash
      : summary.startBalance;

  if (summary.points.length === 0) {
    return (
      <div
        data-testid="equity-recharts-empty"
        className="krypt-card p-5 w-full h-full flex flex-col justify-center items-center min-h-[320px] text-center"
      >
        <strong className="text-xs font-medium text-[#A1A09A]">
          Equity curve
        </strong>
        <p className="text-xs text-[#6E6D68] mt-1 font-mono-num">
          No equity samples recorded yet.
        </p>
      </div>
    );
  }

  const firstVisiblePoint = summary.points[0];
  const lastVisiblePoint = summary.points[summary.points.length - 1];
  const scrubberLeftPct =
    totalSamples > 1 ? (viewport.startIndex / (totalSamples - 1)) * 100 : 0;
  const scrubberWidthPct =
    totalSamples > 1
      ? Math.max(4, ((viewport.endIndex - viewport.startIndex) / (totalSamples - 1)) * 100)
      : 100;

  const autoStride =
    summary.points.length <= 55 ? 1 : Math.max(2, Math.floor(summary.points.length / 28));

  const renderEquityTrendDot = (dotProps: {
    cx?: number;
    cy?: number;
    index?: number;
    payload?: EquityChartPoint;
  }) => {
    const { cx, cy, index = 0, payload } = dotProps;
    if (cx === undefined || cy === undefined || !payload || trendMarkerMode === 'off') {
      return <g key={`empty-dot-${index}`} />;
    }

    const isLatest = payload.index === lastVisiblePoint.index;
    const isExtremum =
      payload.stepLabel === summary.peakStepLabel ||
      payload.stepLabel === summary.troughStepLabel;
    const shouldRender =
      trendMarkerMode === 'all' ||
      isLatest ||
      isExtremum ||
      index === 0 ||
      index % autoStride === 0;

    if (!shouldRender) {
      return <g key={`skip-dot-${payload.index}`} />;
    }

    const color = TREND_COLOR_MAP[payload.trendDirection];
    const size = isLatest ? 4.2 : summary.points.length <= 55 ? 3.2 : 2.8;

    return (
      <g
        key={`trend-dot-${payload.index}`}
        data-testid="equity-point-trend-marker"
        data-trend={payload.trendDirection}
        data-sample-index={payload.index}
      >
        {isLatest && (
          <circle
            cx={cx}
            cy={cy}
            r={size + 2.5}
            fill="none"
            stroke={color}
            strokeOpacity={0.4}
            strokeWidth={1}
          />
        )}
        {payload.trendDirection === 'up' ? (
          <polygon
            points={`${cx},${cy - size} ${cx - size * 0.9},${cy + size * 0.85} ${
              cx + size * 0.9
            },${cy + size * 0.85}`}
            fill={color}
            stroke="#141413"
            strokeWidth={0.8}
          />
        ) : payload.trendDirection === 'down' ? (
          <polygon
            points={`${cx},${cy + size} ${cx - size * 0.9},${cy - size * 0.85} ${
              cx + size * 0.9
            },${cy - size * 0.85}`}
            fill={color}
            stroke="#141413"
            strokeWidth={0.8}
          />
        ) : (
          <rect
            x={cx - size * 0.85}
            y={cy - size * 0.55}
            width={size * 1.7}
            height={size * 1.1}
            rx={1}
            fill={color}
            stroke="#141413"
            strokeWidth={0.8}
          />
        )}
      </g>
    );
  };

  const renderEquityTrendActiveDot = (dotProps: {
    cx?: number;
    cy?: number;
    payload?: EquityChartPoint;
  }) => {
    const { cx, cy, payload } = dotProps;
    if (cx === undefined || cy === undefined || !payload) return <g />;
    const color = TREND_COLOR_MAP[payload.trendDirection];
    const size = 5;

    return (
      <g
        data-testid="equity-active-trend-dot"
        data-trend={payload.trendDirection}
        data-sample-index={payload.index}
      >
        <circle
          cx={cx}
          cy={cy}
          r={7.5}
          fill={color}
          fillOpacity={0.14}
          stroke={color}
          strokeWidth={1.2}
        />
        {payload.trendDirection === 'up' ? (
          <polygon
            points={`${cx},${cy - size} ${cx - size * 0.9},${cy + size * 0.85} ${
              cx + size * 0.9
            },${cy + size * 0.85}`}
            fill={color}
            stroke="#F5F5F3"
            strokeWidth={1.2}
          />
        ) : payload.trendDirection === 'down' ? (
          <polygon
            points={`${cx},${cy + size} ${cx - size * 0.9},${cy - size * 0.85} ${
              cx + size * 0.9
            },${cy - size * 0.85}`}
            fill={color}
            stroke="#F5F5F3"
            strokeWidth={1.2}
          />
        ) : (
          <rect
            x={cx - size * 0.9}
            y={cy - size * 0.6}
            width={size * 1.8}
            height={size * 1.2}
            rx={1.5}
            fill={color}
            stroke="#F5F5F3"
            strokeWidth={1.2}
          />
        )}
      </g>
    );
  };

  const cycleTrendMarkerMode = () => {
    setTrendMarkerMode((prev) =>
      prev === 'auto' ? 'all' : prev === 'all' ? 'off' : 'auto'
    );
  };

  const chartMouseHandlers = {
    onMouseDown: (state: { activeLabel?: string | number } | undefined) => {
      if (dragMode !== 'zoom') return;
      if (state && state.activeLabel !== undefined) {
        const lbl = String(state.activeLabel);
        setDragStartLabel(lbl);
        setDragEndLabel(lbl);
      }
    },
    onMouseMove: (state: { activeLabel?: string | number } | undefined) => {
      if (dragMode !== 'zoom' || !dragStartLabel) return;
      if (state && state.activeLabel !== undefined) {
        setDragEndLabel(String(state.activeLabel));
      }
    },
    onMouseUp: () => {
      if (dragMode === 'zoom' && dragStartLabel) {
        commitReferenceAreaZoom();
      }
    },
  };

  const primaryLineStroke = summary.netChangeUsd < 0 ? '#EF4444' : '#10B981';

  const sharedChartChildren = (
    <>
      <defs>
        <linearGradient id="rechartsEquityGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={primaryLineStroke} stopOpacity={0.08} />
          <stop offset="100%" stopColor={primaryLineStroke} stopOpacity={0.0} />
        </linearGradient>
      </defs>

      <CartesianGrid
        stroke="#1F1F1D"
        vertical={false}
      />

      <XAxis
        dataKey="stepLabel"
        stroke="#6E6D68"
        tick={{ fill: '#6E6D68', fontSize: 10, fontFamily: 'JetBrains Mono, monospace' }}
        tickLine={false}
        axisLine={{ stroke: '#242422' }}
        minTickGap={24}
      />

      <YAxis
        domain={[summary.domainMin, summary.domainMax]}
        stroke="#6E6D68"
        tick={{ fill: '#6E6D68', fontSize: 10, fontFamily: 'JetBrains Mono, monospace' }}
        tickLine={false}
        axisLine={false}
        width={56}
        tickFormatter={(val: number) => `$${Number(val).toFixed(2)}`}
      />

      <Tooltip content={<EquityChartTooltip />} />

      {showBaseline && (
        <ReferenceLine
          y={referenceBaseline}
          stroke="#6E6D68"
          strokeDasharray="3 3"
          strokeOpacity={0.6}
        />
      )}

      {dragStartLabel && dragEndLabel && dragStartLabel !== dragEndLabel && (
        <ReferenceArea
          x1={dragStartLabel}
          x2={dragEndLabel}
          stroke="#10B981"
          strokeOpacity={0.7}
          fill="#10B981"
          fillOpacity={0.12}
        />
      )}

      <Area
        type="monotone"
        dataKey="balance"
        name="Equity Area"
        stroke="none"
        fill="url(#rechartsEquityGrad)"
        isAnimationActive={false}
      />

      <Line
        type="monotone"
        dataKey="balance"
        name="Bot Equity ($)"
        stroke={primaryLineStroke}
        strokeWidth={1.5}
        dot={renderEquityTrendDot}
        activeDot={renderEquityTrendActiveDot}
        isAnimationActive={false}
      />

      {showSma && (
        <Line
          type="monotone"
          dataKey="sma12"
          name="SMA-12"
          stroke="#A1A09A"
          strokeWidth={1.25}
          strokeDasharray="4 3"
          dot={false}
          isAnimationActive={false}
        />
      )}

      {showPeakHwm && (
        <Line
          type="stepAfter"
          dataKey="peakBalance"
          name="Peak HWM"
          stroke="#10B981"
          strokeWidth={1.1}
          strokeDasharray="2 3"
          strokeOpacity={0.7}
          dot={false}
          isAnimationActive={false}
        />
      )}
    </>
  );

  return (
    <div
      data-testid="equity-recharts-card"
      data-chart-mode={chartMode}
      data-drag-mode={dragMode}
      data-trend-marker-mode={trendMarkerMode}
      data-latest-trend={summary.latestTrendDirection}
      data-sample-count={summary.points.length}
      data-zoom-factor={viewport.zoomFactor}
      data-is-zoomed={viewport.isZoomed}
      data-start-index={viewport.startIndex}
      data-end-index={viewport.endIndex}
      data-start-balance={summary.startBalance}
      data-end-balance={summary.endBalance}
      className="krypt-card p-5 w-full h-full flex flex-col"
    >
      {/* Top Header & Preset / Series Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#242422]">
        <div className="flex flex-wrap items-center gap-2.5">
          <strong className="text-xs font-medium text-[#A1A09A]">
            Equity curve
          </strong>
          <span className="text-xs text-[#6E6D68]">
            Historical account balance
          </span>
          <span
            data-testid="equity-sample-count"
            className="font-mono-num text-[11px] text-[#6E6D68] tabular-nums"
          >
            · {summary.points.length} samples · σ {fmtUsd(summary.volatilityStdDevUsd)}
          </span>
          <span
            data-testid="equity-latest-trend-badge"
            data-trend={summary.latestTrendDirection}
            className={`font-mono-num text-[11px] tabular-nums ${
              summary.latestTrendDirection === 'up'
                ? 'text-[#10B981]'
                : summary.latestTrendDirection === 'down'
                ? 'text-[#EF4444]'
                : 'text-[#A1A09A]'
            }`}
          >
            {lastVisiblePoint.trendSymbol} {lastVisiblePoint.trendLabel} (
            {fmtSignedUsd(lastVisiblePoint.tickDeltaUsd)})
          </span>
          <span
            data-testid="equity-zoom-status"
            className="font-mono-num text-[11px] text-[#6E6D68] tabular-nums"
          >
            #{firstVisiblePoint.index}–#{lastVisiblePoint.index} ({firstVisiblePoint.stepLabel} →{' '}
            {lastVisiblePoint.stepLabel}) · {viewport.zoomFactor.toFixed(1)}x
          </span>
        </div>

        {/* Timeframe Window & Line Overlay Controls */}
        <div className="flex flex-wrap items-center gap-1 font-mono-num text-[11px] tabular-nums">
          {(['ALL', 100, 50, 25] as const).map((preset) => {
            const active = windowPreset === preset;
            const label = preset === 'ALL' ? `All (${equitySamples.length})` : `${preset}T`;
            return (
              <button
                key={String(preset)}
                type="button"
                aria-label={`Show ${label} equity samples`}
                data-testid={`equity-window-${preset}`}
                onClick={() => applyPreset(preset)}
                className={`px-2 py-0.5 rounded border transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#1C1C1A] border-[#333330] text-[#F5F5F3]'
                    : 'bg-[#141413] border-[#242422] text-[#A1A09A] hover:bg-[#1C1C1A] hover:text-[#F5F5F3]'
                }`}
              >
                {label}
              </button>
            );
          })}

          <button
            type="button"
            aria-label="Toggle Equity Chart Render Mode (Line vs Area)"
            aria-pressed={chartMode === 'line'}
            data-testid="toggle-equity-chart-mode"
            onClick={() => setChartMode((m) => (m === 'line' ? 'area' : 'line'))}
            className={`px-2 py-0.5 rounded border transition-colors cursor-pointer ${
              chartMode === 'line'
                ? 'bg-[#1C1C1A] border-[#333330] text-[#F5F5F3]'
                : 'bg-[#141413] border-[#242422] text-[#A1A09A] hover:text-[#F5F5F3]'
            }`}
          >
            {chartMode === 'line' ? 'Line' : 'Area'}
          </button>

          <button
            type="button"
            aria-label="Cycle Data Point Trend Direction Indicators (Auto, All, Off)"
            data-testid="toggle-equity-trend-markers"
            onClick={cycleTrendMarkerMode}
            className={`px-2 py-0.5 rounded border transition-colors cursor-pointer ${
              trendMarkerMode !== 'off'
                ? 'bg-[#1C1C1A] border-[#333330] text-[#F5F5F3]'
                : 'bg-[#141413] border-[#242422] text-[#6E6D68] hover:text-[#A1A09A]'
            }`}
          >
            Dots: {trendMarkerMode}
          </button>

          <button
            type="button"
            aria-label="Toggle SMA-12 Trend Line"
            aria-pressed={showSma}
            data-testid="toggle-equity-sma"
            onClick={() => setShowSma((v) => !v)}
            className={`px-2 py-0.5 rounded border transition-colors cursor-pointer ${
              showSma
                ? 'bg-[#1C1C1A] border-[#333330] text-[#F5F5F3]'
                : 'bg-[#141413] border-[#242422] text-[#6E6D68] hover:text-[#A1A09A]'
            }`}
          >
            SMA-12
          </button>

          <button
            type="button"
            aria-label="Toggle High-Water Peak Line"
            aria-pressed={showPeakHwm}
            data-testid="toggle-equity-peak-hwm"
            onClick={() => setShowPeakHwm((v) => !v)}
            className={`px-2 py-0.5 rounded border transition-colors cursor-pointer ${
              showPeakHwm
                ? 'bg-[#1C1C1A] border-[#333330] text-[#10B981]'
                : 'bg-[#141413] border-[#242422] text-[#6E6D68] hover:text-[#A1A09A]'
            }`}
          >
            Peak HWM
          </button>

          <button
            type="button"
            aria-label="Toggle Baseline Reference"
            aria-pressed={showBaseline}
            data-testid="toggle-equity-ref-line"
            onClick={() => setShowBaseline((v) => !v)}
            className={`px-2 py-0.5 rounded border transition-colors cursor-pointer ${
              showBaseline
                ? 'bg-[#1C1C1A] border-[#333330] text-[#F5F5F3]'
                : 'bg-[#141413] border-[#242422] text-[#6E6D68] hover:text-[#A1A09A]'
            }`}
          >
            Ref line
          </button>
        </div>
      </div>

      {/* Interactive Zoom & Pan Toolbar */}
      <div
        data-testid="equity-zoom-pan-toolbar"
        className="flex flex-wrap items-center justify-between gap-2 mt-3 px-3 py-1.5 rounded-md bg-[#0D0D0C] border border-[#242422] font-mono-num text-[11px] tabular-nums"
      >
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] text-[#6E6D68] mr-1">
            Viewport:
          </span>

          <button
            type="button"
            aria-label="Zoom in equity time range"
            data-testid="equity-zoom-in"
            disabled={viewport.windowCount <= MIN_ZOOM_WINDOW}
            onClick={() => handleZoom('in', 0.5)}
            className="px-2 py-0.5 rounded border bg-[#141413] border-[#242422] text-[#F5F5F3] hover:bg-[#1C1C1A] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
          >
            + Zoom in
          </button>

          <button
            type="button"
            aria-label="Zoom out equity time range"
            data-testid="equity-zoom-out"
            disabled={!viewport.isZoomed}
            onClick={() => handleZoom('out', 0.5)}
            className="px-2 py-0.5 rounded border bg-[#141413] border-[#242422] text-[#F5F5F3] hover:bg-[#1C1C1A] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
          >
            - Zoom out
          </button>

          <div className="h-3.5 w-[1px] bg-[#242422] mx-0.5" />

          <button
            type="button"
            aria-label="Pan equity chart left to earlier samples"
            data-testid="equity-pan-left"
            disabled={!viewport.canPanLeft}
            onClick={() => handlePan('left', 0.25)}
            className="px-2 py-0.5 rounded border bg-[#141413] border-[#242422] text-[#F5F5F3] hover:bg-[#1C1C1A] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
          >
            ◀ Pan left
          </button>

          <button
            type="button"
            aria-label="Pan equity chart right to newer samples"
            data-testid="equity-pan-right"
            disabled={!viewport.canPanRight}
            onClick={() => handlePan('right', 0.25)}
            className="px-2 py-0.5 rounded border bg-[#141413] border-[#242422] text-[#F5F5F3] hover:bg-[#1C1C1A] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
          >
            Pan right ▶
          </button>

          <div className="h-3.5 w-[1px] bg-[#242422] mx-0.5" />

          <button
            type="button"
            aria-label="Toggle chart drag interaction mode between box zoom and pan"
            aria-pressed={dragMode === 'pan'}
            data-testid="toggle-equity-drag-mode"
            onClick={() => setDragMode((m) => (m === 'zoom' ? 'pan' : 'zoom'))}
            className="px-2 py-0.5 rounded border bg-[#141413] border-[#242422] text-[#A1A09A] hover:text-[#F5F5F3] transition-colors cursor-pointer"
          >
            {dragMode === 'zoom' ? 'Drag: Box zoom' : 'Drag: Pan'}
          </button>

          <button
            type="button"
            aria-label="Reset equity chart zoom and pan"
            data-testid="equity-zoom-reset"
            disabled={!viewport.isZoomed}
            onClick={handleResetZoom}
            className="px-2 py-0.5 rounded border bg-[#141413] border-[#242422] text-[#EF4444] hover:bg-[#1C1C1A] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition-colors"
          >
            Reset (1.0x)
          </button>
        </div>

        <div className="flex items-center gap-2.5 text-[11px] text-[#6E6D68]">
          <span className="text-[#10B981]">▲ Up</span>
          <span className="text-[#EF4444]">▼ Down</span>
          <span className="text-[#A1A09A]">▬ Flat</span>
        </div>
      </div>

      {/* Summary Telemetry Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-3">
        <div className="px-3 py-2 rounded-md bg-[#0D0D0C] border border-[#242422]">
          <span className="text-[11px] font-medium text-[#A1A09A] block">
            Window range
          </span>
          <strong className="font-mono-num text-xs font-semibold text-[#F5F5F3] tabular-nums mt-0.5 block">
            {fmtUsd(summary.startBalance)} → {fmtUsd(summary.endBalance)}
          </strong>
        </div>

        <div className="px-3 py-2 rounded-md bg-[#0D0D0C] border border-[#242422]">
          <span className="text-[11px] font-medium text-[#A1A09A] block">
            Window net change
          </span>
          <strong
            data-testid="equity-window-delta"
            className={`font-mono-num text-xs font-semibold tabular-nums mt-0.5 block ${
              summary.netChangeUsd < 0 ? 'text-[#EF4444]' : 'text-[#10B981]'
            }`}
          >
            {fmtSignedUsd(summary.netChangeUsd)} ({summary.netChangePct >= 0 ? '+' : ''}
            {summary.netChangePct.toFixed(1)}%)
          </strong>
        </div>

        <div className="px-3 py-2 rounded-md bg-[#0D0D0C] border border-[#242422]">
          <span className="text-[11px] font-medium text-[#A1A09A] block">
            High ({summary.peakStepLabel}) / Low ({summary.troughStepLabel})
          </span>
          <strong className="font-mono-num text-xs font-semibold text-[#F5F5F3] tabular-nums mt-0.5 block">
            {fmtUsd(summary.maxBalance)} / {fmtUsd(summary.minBalance)}
          </strong>
        </div>

        <div className="px-3 py-2 rounded-md bg-[#0D0D0C] border border-[#242422]">
          <span className="text-[11px] font-medium text-[#A1A09A] block">
            Max drawdown · Momentum
          </span>
          <strong
            data-testid="equity-momentum-counts"
            className="font-mono-num text-xs font-semibold text-[#EF4444] tabular-nums mt-0.5 flex flex-wrap items-center gap-1.5"
          >
            <span>-{fmtUsd(summary.maxDrawdownUsd)}</span>
            <span className="text-[#10B981] font-normal">▲{summary.upCount}</span>
            <span className="text-[#EF4444] font-normal">▼{summary.downCount}</span>
            <span className="text-[#A1A09A] font-normal">▬{summary.stableCount}</span>
          </strong>
        </div>
      </div>

      {/* Recharts ComposedChart Balance History Plot (1.5px stroke + 8% area fill) */}
      <div
        ref={chartContainerRef}
        data-testid="equity-recharts-container"
        onWheel={handleWheelZoom}
        onDoubleClick={handleResetZoom}
        onPointerDown={handlePointerDownContainer}
        onPointerMove={handlePointerMoveContainer}
        onPointerUp={handlePointerUpContainer}
        onPointerLeave={handlePointerUpContainer}
        className={`w-full flex-1 min-h-[225px] mt-3 select-none ${
          dragMode === 'pan' && viewport.isZoomed
            ? 'cursor-grab active:cursor-grabbing'
            : 'cursor-crosshair'
        }`}
      >
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart
            data={summary.points}
            margin={{ top: 8, right: 12, left: 0, bottom: 2 }}
            onMouseDown={chartMouseHandlers.onMouseDown}
            onMouseMove={chartMouseHandlers.onMouseMove}
            onMouseUp={chartMouseHandlers.onMouseUp}
          >
            {sharedChartChildren}
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      {/* Interactive Timeline Range Scrubber & Pan Navigator */}
      <div
        data-testid="equity-range-scrubber"
        className="mt-3 pt-2.5 border-t border-[#242422] flex flex-col gap-1.5 font-mono-num text-[11px] tabular-nums"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 text-[#A1A09A]">
          <span>
            Timeline: sample #{firstVisiblePoint.index} ({firstVisiblePoint.stepLabel}) → #
            {lastVisiblePoint.index} ({lastVisiblePoint.stepLabel})
          </span>
          <div className="flex items-center gap-3">
            <label className="flex items-center gap-1.5 text-[#6E6D68]">
              <span>Start</span>
              <input
                type="range"
                aria-label="Zoom start sample index"
                data-testid="equity-range-start-slider"
                min={0}
                max={Math.max(0, totalSamples - MIN_ZOOM_WINDOW)}
                value={viewport.startIndex}
                onChange={(e) => {
                  const newStart = Number(e.target.value);
                  const next = clampEquityViewportRange(
                    totalSamples,
                    newStart,
                    Math.max(newStart + MIN_ZOOM_WINDOW - 1, viewport.endIndex),
                    MIN_ZOOM_WINDOW
                  );
                  setViewportBounds({
                    startIndex: next.startIndex,
                    endIndex: next.endIndex,
                  });
                  setWindowPreset(next.isZoomed ? 'CUSTOM' : 'ALL');
                }}
                className="w-20 accent-[#10B981] cursor-pointer"
              />
            </label>
            <label className="flex items-center gap-1.5 text-[#6E6D68]">
              <span>End</span>
              <input
                type="range"
                aria-label="Zoom end sample index"
                data-testid="equity-range-end-slider"
                min={Math.min(totalSamples - 1, MIN_ZOOM_WINDOW - 1)}
                max={Math.max(0, totalSamples - 1)}
                value={viewport.endIndex}
                onChange={(e) => {
                  const newEnd = Number(e.target.value);
                  const next = clampEquityViewportRange(
                    totalSamples,
                    Math.min(viewport.startIndex, newEnd - MIN_ZOOM_WINDOW + 1),
                    newEnd,
                    MIN_ZOOM_WINDOW
                  );
                  setViewportBounds({
                    startIndex: next.startIndex,
                    endIndex: next.endIndex,
                  });
                  setWindowPreset(next.isZoomed ? 'CUSTOM' : 'ALL');
                }}
                className="w-20 accent-[#10B981] cursor-pointer"
              />
            </label>
          </div>
        </div>

        {/* Visual Viewport Window Bar */}
        <div
          data-testid="equity-scrubber-track"
          role="slider"
          aria-label="Equity timeline viewport position"
          aria-valuemin={1}
          aria-valuemax={totalSamples}
          aria-valuenow={firstVisiblePoint.index}
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft') {
              e.preventDefault();
              handlePan('left', 0.15);
            } else if (e.key === 'ArrowRight') {
              e.preventDefault();
              handlePan('right', 0.15);
            } else if (e.key === '+' || e.key === '=') {
              e.preventDefault();
              handleZoom('in', 0.5);
            } else if (e.key === '-') {
              e.preventDefault();
              handleZoom('out', 0.5);
            }
          }}
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            if (rect.width <= 0) return;
            const clickRatio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
            const centerIndex = Math.round(clickRatio * (totalSamples - 1));
            const halfWindow = Math.floor(viewport.windowCount / 2);
            const next = clampEquityViewportRange(
              totalSamples,
              centerIndex - halfWindow,
              centerIndex - halfWindow + viewport.windowCount - 1,
              MIN_ZOOM_WINDOW
            );
            setViewportBounds({ startIndex: next.startIndex, endIndex: next.endIndex });
            setWindowPreset(next.isZoomed ? 'CUSTOM' : 'ALL');
          }}
          className="relative h-2.5 w-full rounded bg-[#0D0D0C] border border-[#242422] overflow-hidden cursor-pointer"
        >
          <div
            data-testid="equity-scrubber-thumb"
            style={{
              left: `${scrubberLeftPct}%`,
              width: `${scrubberWidthPct}%`,
            }}
            className="absolute top-0 bottom-0 rounded bg-[#1C1C1A] border-x border-[#10B981] transition-all duration-75"
          />
        </div>
      </div>
    </div>
  );
};


