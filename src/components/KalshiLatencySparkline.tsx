import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Activity, Check, Clock, Download, Trash2 } from 'lucide-react';
import { emitGlobalToast } from './ToastProvider';
import {
  KALSHI_PROXY_HIGH_LATENCY_THRESHOLD_MS,
  type KalshiProxyLatencySeverity,
} from '../utils/kalshiProxyLatency';
import {
  KALSHI_PROXY_LATENCY_HISTORY_LIMIT,
  type KalshiProxyLatencySample,
  buildKalshiLatencySparklineGeometry,
  buildKalshiProxyLatencyCsvFilename,
  computeKalshiProxyLatencyPointStats,
  formatKalshiProxyLatencyHistoryCsv,
  summarizeKalshiProxyLatencyHistory,
} from '../utils/kalshiProxyLatencyHistory';

export interface KalshiLatencySparklineProps {
  history: readonly KalshiProxyLatencySample[];
  testing?: boolean;
  onClear?: () => void;
  onExportCsv?: (payload: { filename: string; csv: string; rowCount: number }) => void;
}

function getSeverityColor(severity: KalshiProxyLatencySeverity): string {
  if (severity === 'severe') return '#F87171';
  if (severity === 'elevated') return '#FBBF24';
  return '#00F59B';
}

function formatSampleClock(iso: string): string {
  try {
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return '';
    return dt.toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return '';
  }
}

function formatExactRoundTripTimestamp(iso: string): string {
  try {
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return iso || '—';
    const datePart = dt.toLocaleDateString([], {
      month: 'short',
      day: 'numeric',
    });
    const hh = String(dt.getHours()).padStart(2, '0');
    const mm = String(dt.getMinutes()).padStart(2, '0');
    const ss = String(dt.getSeconds()).padStart(2, '0');
    const ms = String(dt.getMilliseconds()).padStart(3, '0');
    return `${datePart} · ${hh}:${mm}:${ss}.${ms}`;
  } catch {
    return iso || '—';
  }
}

export const KalshiLatencySparkline: React.FC<KalshiLatencySparklineProps> = ({
  history,
  testing = false,
  onClear,
  onExportCsv,
}) => {
  const gradientId = useId().replace(/:/g, '');
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [justExported, setJustExported] = useState(false);
  const exportResetTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (exportResetTimerRef.current !== null) {
        window.clearTimeout(exportResetTimerRef.current);
      }
    };
  }, []);

  const handleExportCsv = () => {
    if (history.length === 0) return;
    const csv = formatKalshiProxyLatencyHistoryCsv(history);
    const filename = buildKalshiProxyLatencyCsvFilename();

    if (typeof window !== 'undefined' && typeof document !== 'undefined') {
      try {
        const blob = new Blob([`\uFEFF${csv}`], {
          type: 'text/csv;charset=utf-8;',
        });
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = filename;
        anchor.style.display = 'none';
        document.body.appendChild(anchor);
        anchor.click();
        document.body.removeChild(anchor);
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      } catch {
        // Ignore blob download failures in restricted test environments
      }
    }

    onExportCsv?.({ filename, csv, rowCount: history.length });
    setJustExported(true);
    if (exportResetTimerRef.current !== null) {
      window.clearTimeout(exportResetTimerRef.current);
    }
    exportResetTimerRef.current = window.setTimeout(() => {
      setJustExported(false);
    }, 1800);

    emitGlobalToast({
      kind: 'success',
      title: 'Latency History Exported',
      message: `Downloaded ${filename} (${history.length} ${history.length === 1 ? 'test' : 'tests'}).`,
    });
  };

  const summary = useMemo(
    () => summarizeKalshiProxyLatencyHistory(history),
    [history]
  );

  const geometry = useMemo(
    () =>
      buildKalshiLatencySparklineGeometry(history, {
        width: 380,
        height: 56,
        paddingLeft: 8,
        paddingRight: 40,
        paddingTop: 9,
        paddingBottom: 9,
        thresholdMs: KALSHI_PROXY_HIGH_LATENCY_THRESHOLD_MS,
      }),
    [history]
  );

  const latestSample =
    history.length > 0 ? history[history.length - 1] : null;
  const inspectedIndex =
    activeIndex !== null && activeIndex >= 0 && activeIndex < history.length
      ? activeIndex
      : null;
  const inspectedSample =
    inspectedIndex !== null ? history[inspectedIndex] : null;
  const inspectedPoint =
    inspectedIndex !== null ? geometry.points[inspectedIndex] ?? null : null;
  const inspectedStats = useMemo(
    () =>
      inspectedIndex !== null
        ? computeKalshiProxyLatencyPointStats(history, inspectedIndex)
        : null,
    [history, inspectedIndex]
  );

  const strokeColor = latestSample
    ? getSeverityColor(latestSample.severity)
    : '#00F59B';

  const tooltipLeftPct = useMemo(() => {
    if (!inspectedPoint || geometry.width <= 0) return 50;
    const rawPct = (inspectedPoint.x / geometry.width) * 100;
    // Keep the 224px tooltip safely inside left and right bounds of the sparkline container
    return Math.max(28, Math.min(72, rawPct));
  }, [inspectedPoint, geometry.width]);

  const ariaLabel =
    summary.count === 0
      ? 'Kalshi proxy latency history sparkline: no connection tests recorded yet.'
      : `Kalshi proxy latency history sparkline across ${summary.count} of ${KALSHI_PROXY_LATENCY_HISTORY_LIMIT} connection tests. Latest ${summary.latestMs}ms, average ${summary.avgMs}ms, peak ${summary.maxMs}ms.`;

  return (
    <div
      data-testid="kalshi-proxy-latency-sparkline"
      data-sample-count={summary.count}
      data-latest-ms={summary.latestMs ?? ''}
      data-avg-ms={summary.avgMs ?? ''}
      className="relative rounded-lg bg-[#0A0518]/90 border border-[#8B5CF6]/25 px-2.5 py-2 space-y-1.5 overflow-visible"
    >
      <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10px]">
        <div className="inline-flex items-center gap-1.5 text-[#C4B5FD] font-bold">
          <Activity
            className={`w-3 h-3 ${testing ? 'text-[#00F59B] animate-pulse' : 'text-[#A78BFA]'}`}
          />
          <span>RTT History</span>
          <span className="px-1.5 py-0.5 rounded bg-[#1E103C] border border-[#8B5CF6]/30 text-[#DDD6FE] font-mono-num">
            {summary.count}/{KALSHI_PROXY_LATENCY_HISTORY_LIMIT}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono-num">
          {summary.count > 0 ? (
            <>
              <span className="text-[#A78BFA]">
                Avg{' '}
                <strong className="text-[#E9D5FF]">{summary.avgMs}ms</strong>
              </span>
              <span className="text-[#A78BFA]">
                Peak{' '}
                <strong
                  className={
                    (summary.maxMs ?? 0) >= 1200
                      ? 'text-[#F87171]'
                      : (summary.maxMs ?? 0) > KALSHI_PROXY_HIGH_LATENCY_THRESHOLD_MS
                        ? 'text-[#FBBF24]'
                        : 'text-[#00F59B]'
                  }
                >
                  {summary.maxMs}ms
                </strong>
              </span>
            </>
          ) : (
            <span className="text-[#8B5CF6]/80">
              500ms alert threshold
            </span>
          )}

          <button
            type="button"
            data-testid="kalshi-proxy-sparkline-export-csv-btn"
            disabled={summary.count === 0}
            aria-label={
              summary.count === 0
                ? 'Export latency history as CSV (run a connectivity test first)'
                : `Export ${summary.count} latency test ${summary.count === 1 ? 'result' : 'results'} as CSV`
            }
            onClick={handleExportCsv}
            title={
              summary.count === 0
                ? 'Run at least one proxy connectivity test to export CSV'
                : 'Export recorded RTT history as a formatted CSV file'
            }
            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-semibold transition-colors whitespace-nowrap ${
              summary.count === 0
                ? 'bg-[#1E103C]/50 border-[#8B5CF6]/20 text-[#9CA3AF]/60 cursor-not-allowed'
                : justExported
                  ? 'bg-[#00F59B]/20 border-[#00F59B]/70 text-[#00F59B] cursor-pointer'
                  : 'bg-[#00F59B]/10 hover:bg-[#00F59B]/20 border-[#00F59B]/45 text-[#00F59B] cursor-pointer'
            }`}
          >
            {justExported ? (
              <Check className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
            ) : (
              <Download className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
            )}
            <span>{justExported ? 'Exported' : 'Export CSV'}</span>
          </button>

          {summary.count > 0 && onClear && (
            <button
              type="button"
              data-testid="kalshi-proxy-sparkline-clear-btn"
              aria-label="Clear latency history"
              onClick={() => {
                setActiveIndex(null);
                onClear();
              }}
              className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded text-[#9CA3AF] hover:text-[#F3F4F6] hover:bg-[#8B5CF6]/20 transition-colors cursor-pointer"
              title="Clear recorded RTT history"
            >
              <Trash2 className="w-2.5 h-2.5" />
            </button>
          )}
        </div>
      </div>

      <div
        className="relative"
        onMouseLeave={() => setActiveIndex(null)}
        onKeyDown={(evt) => {
          if (evt.key === 'Escape') {
            setActiveIndex(null);
          }
        }}
      >
        {/* Interactive floating hover/focus tooltip anchored cleanly above the sparkline */}
        {inspectedSample && inspectedPoint && inspectedStats && (
          <div
            role="tooltip"
            data-testid="kalshi-proxy-sparkline-tooltip"
            data-point-index={inspectedStats.index}
            data-latency-ms={inspectedStats.latencyMs}
            data-percentile-rank={inspectedStats.percentileRank}
            style={{
              left: `${tooltipLeftPct}%`,
              transform: 'translateX(-50%)',
            }}
            className="pointer-events-none absolute bottom-full mb-2 z-40 w-[236px] rounded-xl bg-[#120826]/95 border border-[#8B5CF6]/55 px-2.5 py-2 shadow-[0_14px_34px_rgba(0,0,0,0.82)] backdrop-blur-md text-[10px] font-mono-num space-y-1.5"
          >
            {/* Header: Test #, Latency & HTTP Status */}
            <div className="flex items-center justify-between gap-1.5 pb-1 border-b border-[#8B5CF6]/25">
              <div className="flex items-center gap-1.5">
                <span className="text-[#C4B5FD] font-bold">
                  Test #{inspectedStats.index + 1}/{inspectedStats.totalCount}
                </span>
                <span
                  className="font-bold text-[11px]"
                  style={{ color: getSeverityColor(inspectedSample.severity) }}
                >
                  {inspectedStats.latencyMs}ms
                </span>
              </div>
              <span
                className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${
                  inspectedSample.reachable
                    ? 'bg-[#00F59B]/15 text-[#00F59B] border border-[#00F59B]/35'
                    : 'bg-[#F59E0B]/15 text-[#FBBF24] border border-[#F59E0B]/35'
                }`}
              >
                {inspectedSample.reachable
                  ? `HTTP ${inspectedSample.statusCode ?? 200}`
                  : inspectedSample.statusCode
                    ? `HTTP ${inspectedSample.statusCode}`
                    : 'UNREACHABLE'}
              </span>
            </div>

            {/* Exact Round-Trip Timestamp */}
            <div
              data-testid="kalshi-proxy-tooltip-timestamp"
              className="flex items-center justify-between gap-1.5 text-[9.5px]"
            >
              <span className="inline-flex items-center gap-1 text-[#A78BFA]">
                <Clock className="w-2.5 h-2.5 shrink-0" />
                <span>RTT Time</span>
              </span>
              <span className="text-[#F3E8FF] tabular-nums">
                {formatExactRoundTripTimestamp(inspectedSample.checkedAt)}
              </span>
            </div>

            {/* Variance & Mean Deviation */}
            <div
              data-testid="kalshi-proxy-tooltip-variance"
              className="grid grid-cols-2 gap-1.5 rounded-lg bg-[#1A0D36]/85 border border-[#8B5CF6]/20 px-2 py-1 text-[9.5px]"
            >
              <div>
                <div className="text-[#9CA3AF] text-[8.5px] uppercase tracking-wider">
                  Δ vs Mean
                </div>
                <div
                  className={`font-bold tabular-nums ${
                    inspectedStats.deltaFromMeanMs > 0
                      ? 'text-[#FBBF24]'
                      : inspectedStats.deltaFromMeanMs < 0
                        ? 'text-[#00F59B]'
                        : 'text-[#E9D5FF]'
                  }`}
                >
                  {inspectedStats.deltaFromMeanMs > 0 ? '+' : ''}
                  {inspectedStats.deltaFromMeanMs}ms
                </div>
              </div>
              <div className="text-right">
                <div className="text-[#9CA3AF] text-[8.5px] uppercase tracking-wider">
                  Variance (<span className="normal-case">σ</span>)
                </div>
                <div className="font-bold text-[#E9D5FF] tabular-nums">
                  {inspectedStats.varianceMs2.toLocaleString()}ms²
                  <span className="text-[#A78BFA] font-normal">
                    {' '}
                    ({inspectedStats.stdDevMs}ms)
                  </span>
                </div>
              </div>
            </div>

            {/* Percentile Breakdown */}
            <div
              data-testid="kalshi-proxy-tooltip-percentiles"
              className="space-y-1 pt-0.5"
            >
              <div className="flex items-center justify-between text-[9px]">
                <span className="text-[#A78BFA] uppercase tracking-wider">
                  Percentile Breakdown
                </span>
                <span className="px-1.5 py-0.5 rounded bg-[#8B5CF6]/20 border border-[#8B5CF6]/40 text-[#E9D5FF] font-bold">
                  Rank P{inspectedStats.percentileRank}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1 text-center text-[9.5px]">
                <div className="rounded bg-[#0A0518]/90 border border-[#8B5CF6]/20 py-0.5 px-1">
                  <div className="text-[8px] text-[#9CA3AF]">P50</div>
                  <div className="font-bold text-[#D1FAE5] tabular-nums">
                    {inspectedStats.p50Ms}ms
                  </div>
                </div>
                <div className="rounded bg-[#0A0518]/90 border border-[#8B5CF6]/20 py-0.5 px-1">
                  <div className="text-[8px] text-[#9CA3AF]">P90</div>
                  <div className="font-bold text-[#FDE68A] tabular-nums">
                    {inspectedStats.p90Ms}ms
                  </div>
                </div>
                <div className="rounded bg-[#0A0518]/90 border border-[#8B5CF6]/20 py-0.5 px-1">
                  <div className="text-[8px] text-[#9CA3AF]">P95</div>
                  <div className="font-bold text-[#FCA5A5] tabular-nums">
                    {inspectedStats.p95Ms}ms
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        <div className="relative overflow-hidden rounded-md">
          {/* Subtle ambient vertical gradient depth glow beneath the sparkline */}
          <div
            aria-hidden="true"
            data-testid="kalshi-proxy-sparkline-depth-glow"
            className={`pointer-events-none absolute inset-x-0 bottom-0 h-10 transition-opacity duration-500 ${
              geometry.points.length > 0
                ? testing
                  ? 'quorum-sparkline-area-fade-fast'
                  : 'quorum-sparkline-area-fade'
                : 'opacity-25'
            }`}
            style={{
              background: `radial-gradient(ellipse 75% 90% at 50% 100%, ${strokeColor}26 0%, ${strokeColor}0D 52%, transparent 82%)`,
            }}
          />

          <svg
            role="img"
            aria-label={ariaLabel}
            viewBox={`0 0 ${geometry.width} ${geometry.height}`}
            className="relative z-[1] w-full h-14 block overflow-visible select-none"
          >
            <defs>
              <linearGradient
                id={`spark-fill-${gradientId}`}
                x1="0"
                y1="0"
                x2="0"
                y2="1"
              >
                <stop offset="0%" stopColor={strokeColor} stopOpacity="0.42" />
                <stop offset="55%" stopColor={strokeColor} stopOpacity="0.16" />
                <stop offset="100%" stopColor={strokeColor} stopOpacity="0" />
              </linearGradient>
              <linearGradient
                id={`spark-sweep-${gradientId}`}
                x1="0"
                y1="0"
                x2="1"
                y2="0"
              >
                <stop offset="0%" stopColor={strokeColor} stopOpacity="0" />
                <stop offset="50%" stopColor={strokeColor} stopOpacity="0.32" />
                <stop offset="100%" stopColor={strokeColor} stopOpacity="0" />
              </linearGradient>
              {geometry.areaPath && (
                <clipPath id={`spark-area-clip-${gradientId}`}>
                  <path d={geometry.areaPath} />
                </clipPath>
              )}
            </defs>

            {/* Bottom baseline */}
            <line
              x1={geometry.plotLeft}
              y1={geometry.height - 9}
              x2={geometry.plotRight}
              y2={geometry.height - 9}
              stroke="#8B5CF6"
              strokeOpacity="0.22"
              strokeWidth="1"
            />

            {/* 500ms warning threshold reference line */}
            <line
              data-testid="kalshi-proxy-sparkline-threshold-line"
              x1={geometry.plotLeft}
              y1={geometry.thresholdY}
              x2={geometry.plotRight}
              y2={geometry.thresholdY}
              stroke="#F59E0B"
              strokeOpacity="0.55"
              strokeWidth="1"
              strokeDasharray="3 3"
            />
            <text
              x={geometry.width - 2}
              y={geometry.thresholdY}
              textAnchor="end"
              dominantBaseline="middle"
              fill="#FBBF24"
              fillOpacity="0.85"
              fontSize="8.5"
              fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
            >
              {KALSHI_PROXY_HIGH_LATENCY_THRESHOLD_MS}ms
            </text>

            {geometry.points.length === 0 ? (
              <text
                x={(geometry.plotLeft + geometry.plotRight) / 2}
                y={geometry.height / 2 + 7}
                textAnchor="middle"
                fill="#A78BFA"
                fillOpacity="0.8"
                fontSize="9.5"
                fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
              >
                {testing
                  ? 'Measuring proxy round-trip…'
                  : 'Run Test Demo Proxy to plot last 10 RTT tests'}
              </text>
            ) : (
              <>
                {geometry.areaPath && (
                  <g
                    key={`area-${latestSample?.id ?? 'empty'}`}
                    className="quorum-sparkline-area-enter"
                  >
                    <path
                      data-testid="kalshi-proxy-sparkline-area-fade"
                      d={geometry.areaPath}
                      fill={`url(#spark-fill-${gradientId})`}
                      className={
                        testing
                          ? 'quorum-sparkline-area-fade-fast'
                          : 'quorum-sparkline-area-fade'
                      }
                    />
                    {/* Smooth luminous horizontal sweep clipped strictly underneath the sparkline curve */}
                    <g clipPath={`url(#spark-area-clip-${gradientId})`}>
                      <rect
                        x={geometry.plotLeft}
                        y={0}
                        width={Math.max(1, geometry.plotRight - geometry.plotLeft)}
                        height={geometry.height}
                        fill={`url(#spark-sweep-${gradientId})`}
                        className="quorum-sparkline-depth-sweep"
                      />
                    </g>
                  </g>
                )}

                {geometry.linePath && (
                  <path
                    data-testid="kalshi-proxy-sparkline-path"
                    d={geometry.linePath}
                    fill="none"
                    stroke={strokeColor}
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )}

                {/* Vertical crosshair guide connecting hovered/focused point to tooltip */}
                {inspectedPoint && (
                  <line
                    x1={inspectedPoint.x}
                    y1={4}
                    x2={inspectedPoint.x}
                    y2={geometry.height - 9}
                    stroke={getSeverityColor(inspectedPoint.sample.severity)}
                    strokeOpacity="0.55"
                    strokeWidth="1"
                    strokeDasharray="2 2"
                  />
                )}

                {geometry.points.map((pt) => {
                  const pointColor = getSeverityColor(pt.sample.severity);
                  const isLatest = pt.index === geometry.points.length - 1;
                  const isActive = inspectedIndex === pt.index;

                  return (
                    <g
                      key={pt.sample.id}
                      data-testid="kalshi-proxy-sparkline-point"
                      data-latency-ms={pt.sample.latencyMs}
                      data-severity={pt.sample.severity}
                      tabIndex={0}
                      role="button"
                      aria-label={`Test ${pt.index + 1}: ${pt.sample.latencyMs}ms${pt.sample.reachable ? '' : ' (unreachable)'}`}
                      onMouseEnter={() => setActiveIndex(pt.index)}
                      onFocus={() => setActiveIndex(pt.index)}
                      onBlur={() => setActiveIndex(null)}
                      className="cursor-pointer outline-none"
                    >
                      {(isLatest || isActive) && (
                        <circle
                          cx={pt.x}
                          cy={pt.y}
                          r={isActive ? 7.5 : 6.5}
                          fill={pointColor}
                          fillOpacity={isActive ? '0.28' : '0.18'}
                        />
                      )}
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={isActive ? 4.25 : isLatest ? 3.25 : 2.5}
                        fill={pt.sample.reachable ? pointColor : '#0A0518'}
                        stroke={pointColor}
                        strokeWidth={pt.sample.reachable ? (isActive ? 1.5 : 1) : 1.75}
                      />
                      {/* Larger invisible hit area for effortless hover/focus */}
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={10}
                        fill="transparent"
                      />
                    </g>
                  );
                })}
              </>
            )}
          </svg>
        </div>
      </div>

      <div
        data-testid="kalshi-proxy-sparkline-readout"
        className="flex flex-wrap items-center justify-between gap-1.5 text-[10px] font-mono-num text-[#A78BFA] pt-0.5 border-t border-[#8B5CF6]/15 min-h-[16px]"
      >
        {inspectedSample && inspectedIndex !== null ? (
          <>
            <span>
              Test #{inspectedIndex + 1}:{' '}
              <strong
                style={{ color: getSeverityColor(inspectedSample.severity) }}
              >
                {inspectedSample.latencyMs}ms
              </strong>{' '}
              ·{' '}
              {inspectedSample.reachable
                ? `HTTP ${inspectedSample.statusCode ?? 200}`
                : inspectedSample.statusCode
                  ? `HTTP ${inspectedSample.statusCode}`
                  : 'Unreachable'}
            </span>
            <span className="text-[#C4B5FD]">
              {formatSampleClock(inspectedSample.checkedAt)}
            </span>
          </>
        ) : latestSample ? (
          <>
            <span>
              Latest:{' '}
              <strong style={{ color: strokeColor }}>
                {summary.latestMs}ms
              </strong>
              {summary.trendDeltaMs !== null && (
                <span
                  className={
                    summary.trendDeltaMs > 0
                      ? ' text-[#FBBF24]'
                      : summary.trendDeltaMs < 0
                        ? ' text-[#00F59B]'
                        : ' text-[#9CA3AF]'
                  }
                >
                  {' '}
                  ({summary.trendDeltaMs > 0 ? '+' : ''}
                  {summary.trendDeltaMs}ms)
                </span>
              )}
            </span>
            <span>
              Min {summary.minMs}ms · Max {summary.maxMs}ms
            </span>
          </>
        ) : (
          <>
            <span>Live sparkline tracks last {KALSHI_PROXY_LATENCY_HISTORY_LIMIT} proxy checks</span>
            <span>0 samples</span>
          </>
        )}
      </div>
    </div>
  );
};
