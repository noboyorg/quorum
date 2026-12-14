import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  buildCouncilLatencyBudgetD3ChartModel,
  CouncilLatencyBudgetSnapshot,
} from '../simulation/engine';

export interface CouncilLatencyBudgetD3ChartProps {
  budgetSnapshot: CouncilLatencyBudgetSnapshot;
  historyFleetLatenciesMs?: number[];
  onTogglePersonaEnabled?: (personaId: string, nextEnabled: boolean) => void;
}

export const CouncilLatencyBudgetD3Chart: React.FC<
  CouncilLatencyBudgetD3ChartProps
> = ({ budgetSnapshot, historyFleetLatenciesMs, onTogglePersonaEnabled }) => {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const [svgWidth, setSvgWidth] = useState<number>(860);
  const [chartExpanded, setChartExpanded] = useState<boolean>(true);
  const [hoveredPersonaId, setHoveredPersonaId] = useState<string | null>(null);
  const [hoveredTrajIdx, setHoveredTrajIdx] = useState<number | null>(null);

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

  const d3Model = useMemo(
    () =>
      buildCouncilLatencyBudgetD3ChartModel({
        budgetSnapshot,
        svgWidth,
        svgHeight: 76,
        historyFleetLatenciesMs,
      }),
    [budgetSnapshot, svgWidth, historyFleetLatenciesMs]
  );

  const hoveredSegment = useMemo(
    () =>
      hoveredPersonaId
        ? d3Model.bulletChart.personaSegments.find(
            (s) => s.personaId === hoveredPersonaId
          ) ?? null
        : null,
    [d3Model.bulletChart.personaSegments, hoveredPersonaId]
  );

  const hoveredPoint = useMemo(
    () =>
      hoveredTrajIdx !== null
        ? d3Model.remainingTrajectory.points[hoveredTrajIdx] ?? null
        : null,
    [d3Model.remainingTrajectory.points, hoveredTrajIdx]
  );

  const topConsumer = useMemo(() => {
    if (!budgetSnapshot.topConsumerPersonaId) return null;
    return (
      budgetSnapshot.contributors.find(
        (c) => c.personaId === budgetSnapshot.topConsumerPersonaId && c.enabled
      ) ?? null
    );
  }, [budgetSnapshot.contributors, budgetSnapshot.topConsumerPersonaId]);

  const { radialGauge, bulletChart, remainingTrajectory } = d3Model;

  return (
    <div
      ref={wrapperRef}
      data-testid="council-3d-hud-latency-budget-d3-container"
      data-chart-expanded={String(chartExpanded)}
      data-sla-status={d3Model.slaStatus}
      data-time-remaining-ms={d3Model.timeBudgetRemainingMs}
      data-time-remaining-pct={d3Model.timeBudgetRemainingPct}
      data-over-budget-ms={d3Model.overBudgetByMs}
      className="w-full mt-1 pt-1 border-t border-[#8B5CF6]/25 flex flex-col gap-1"
    >
      {/* D3 Chart Header Bar & Interactive Status / Reclaim Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] leading-tight font-mono-num">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <button
            type="button"
            data-testid="council-3d-hud-latency-budget-d3-toggle"
            aria-expanded={chartExpanded}
            onClick={() => setChartExpanded((v) => !v)}
            className="px-1.5 py-0.5 rounded bg-[#160D2E] hover:bg-[#A855F7]/25 border border-[#A855F7]/45 text-[#E9D5FF] font-bold cursor-pointer transition-colors"
          >
            {chartExpanded ? '▾ D3 Budget Visual' : '▸ D3 Budget Visual'}
          </button>

          <span
            data-testid="council-3d-hud-latency-budget-d3-live-summary"
            className="text-[#C4B5FD] truncate"
          >
            {hoveredSegment ? (
              <span>
                Inspecting{' '}
                <strong style={{ color: hoveredSegment.colorHex }}>
                  {hoveredSegment.personaId}
                </strong>{' '}
                ({hoveredSegment.modelBadge}):{' '}
                <strong className="text-white">
                  {hoveredSegment.latencyMs}ms
                </strong>{' '}
                ({hoveredSegment.shareOfSlaPct.toFixed(1)}% of SLA) · Mute
                reclaims{' '}
                <strong className="text-[#00F59B]">
                  +{hoveredSegment.reclaimableMsIfMuted}ms
                </strong>
              </span>
            ) : hoveredPoint ? (
              <span>
                Horizon{' '}
                <strong className="text-[#22D3EE]">
                  {hoveredPoint.tickOffsetLabel}
                </strong>
                : Fleet{' '}
                <strong className="text-white">
                  {hoveredPoint.fleetLatencyMs}ms
                </strong>{' '}
                vs SLA{' '}
                <strong className="text-[#00F59B]">
                  {d3Model.slaTargetMs}ms
                </strong>{' '}
                →{' '}
                <strong
                  style={{
                    color: hoveredPoint.isBreached ? '#FF3B5C' : '#00F59B',
                  }}
                >
                  {hoveredPoint.isBreached
                    ? `Over by +${Math.abs(hoveredPoint.rawDeltaMs)}ms`
                    : `${hoveredPoint.remainingMs}ms (${hoveredPoint.remainingPct.toFixed(1)}%) remaining`}
                </strong>
              </span>
            ) : (
              <span>
                {d3Model.modeLabel}:{' '}
                <strong className="text-white">
                  {d3Model.aggregateFleetLatencyMs}ms
                </strong>{' '}
                used of{' '}
                <strong className="text-[#00F59B]">
                  {d3Model.slaTargetMs}ms
                </strong>{' '}
                budget ·{' '}
                <strong style={{ color: d3Model.accentColorHex }}>
                  {d3Model.isSlaBreached
                    ? `Over SLA by +${d3Model.overBudgetByMs}ms`
                    : `${d3Model.timeBudgetRemainingMs}ms (${d3Model.timeBudgetRemainingPct.toFixed(1)}%) remaining`}
                </strong>
              </span>
            )}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {topConsumer &&
            topConsumer.reclaimableMsIfMuted > 0 &&
            onTogglePersonaEnabled && (
              <button
                type="button"
                data-testid="council-3d-hud-budget-d3-reclaim-top-btn"
                onClick={() =>
                  onTogglePersonaEnabled(topConsumer.personaId, false)
                }
                title={`Mute slowest active persona (${topConsumer.personaId}) to immediately reclaim +${topConsumer.reclaimableMsIfMuted}ms of latency budget`}
                className="px-1.5 py-0.5 rounded bg-[#00F59B]/15 hover:bg-[#00F59B]/25 border border-[#00F59B]/50 text-[#00F59B] font-bold text-[10px] leading-tight cursor-pointer transition-colors"
              >
                ⚡ Reclaim +{topConsumer.reclaimableMsIfMuted}ms (Mute{' '}
                {topConsumer.personaId === 'THE QUANT'
                  ? 'QUANT'
                  : topConsumer.personaId === 'CHAIR MOGGY'
                    ? 'MOGGY'
                    : topConsumer.personaId}
                )
              </button>
            )}
        </div>
      </div>

      {/* D3 Multi-Panel SVG Visualization: Radial Budget Dial + Stacked Persona vs Remaining Bullet + Dynamic Remaining-Time Trajectory */}
      {chartExpanded && (
        <svg
          data-testid="council-3d-hud-latency-budget-d3-svg"
          data-viewbox={d3Model.viewBox}
          data-svg-width={d3Model.svgWidth}
          data-svg-height={d3Model.svgHeight}
          data-responsive-breakpoint={d3Model.responsiveBreakpoint}
          data-sla-status={d3Model.slaStatus}
          data-remaining-ms={d3Model.timeBudgetRemainingMs}
          data-remaining-pct={d3Model.timeBudgetRemainingPct}
          viewBox={d3Model.viewBox}
          preserveAspectRatio="xMidYMid meet"
          className="w-full h-[76px] rounded bg-[#070412]/95 border border-[#8B5CF6]/35 overflow-visible select-none"
          role="img"
          aria-label={`D3 Council Fleet Latency vs SLA Budget chart: ${d3Model.aggregateFleetLatencyMs}ms used of ${d3Model.slaTargetMs}ms SLA, ${d3Model.timeBudgetRemainingMs}ms remaining`}
        >
          <defs>
            <linearGradient
              id="d3-budget-remaining-grad"
              x1="0%"
              y1="0%"
              x2="100%"
              y2="0%"
            >
              <stop
                offset="0%"
                stopColor={d3Model.accentColorHex}
                stopOpacity="0.32"
              />
              <stop
                offset="100%"
                stopColor={d3Model.accentColorHex}
                stopOpacity="0.12"
              />
            </linearGradient>
            <linearGradient
              id="d3-traj-area-grad"
              x1="0%"
              y1="0%"
              x2="0%"
              y2="100%"
            >
              <stop
                offset="0%"
                stopColor={d3Model.accentColorHex}
                stopOpacity="0.38"
              />
              <stop
                offset="100%"
                stopColor={d3Model.accentColorHex}
                stopOpacity="0.03"
              />
            </linearGradient>
            <pattern
              id="d3-sla-overrun-hatch"
              width="6"
              height="6"
              patternTransform="rotate(45 0 0)"
              patternUnits="userSpaceOnUse"
            >
              <line
                x1="0"
                y1="0"
                x2="0"
                y2="6"
                stroke="#FF3B5C"
                strokeWidth="2.5"
                strokeOpacity="0.85"
              />
            </pattern>
          </defs>

          {/* PANEL 1: D3 Radial Remaining-Time Gauge */}
          <g
            data-testid="council-3d-hud-budget-d3-radial-gauge"
            data-remaining-ms={d3Model.timeBudgetRemainingMs}
            data-remaining-pct={d3Model.timeBudgetRemainingPct}
          >
            <text
              x={radialGauge.cx}
              y={10}
              textAnchor="middle"
              fill="#A78BFA"
              fontSize="7"
              fontWeight="700"
              fontFamily="JetBrains Mono, monospace"
            >
              TIME LEFT
            </text>
            <g transform={`translate(${radialGauge.cx}, ${radialGauge.cy})`}>
              {/* Background Arc */}
              <path
                d={radialGauge.trackArcPath}
                fill="rgba(139, 92, 246, 0.18)"
              />
              {/* Consumed Fleet Latency Arc */}
              <path
                data-testid="council-3d-hud-budget-d3-radial-consumed-arc"
                d={radialGauge.consumedArcPath}
                fill={
                  d3Model.isSlaBreached
                    ? '#FF3B5C'
                    : d3Model.slaStatus === 'WARNING'
                      ? '#F59E0B'
                      : '#8B5CF6'
                }
              />
              {/* Remaining Budget Arc */}
              {radialGauge.remainingArcPath && (
                <path
                  data-testid="council-3d-hud-budget-d3-radial-remaining-arc"
                  d={radialGauge.remainingArcPath}
                  fill="#00F59B"
                  fillOpacity="0.85"
                />
              )}
              {/* Breach Overdrive Arc */}
              {radialGauge.breachArcPath && (
                <path
                  data-testid="council-3d-hud-budget-d3-radial-breach-arc"
                  d={radialGauge.breachArcPath}
                  fill="#FF3B5C"
                />
              )}
            </g>
            {/* 75% Used / 25% Remaining Warning Tick */}
            <line
              x1={radialGauge.warningTickX1}
              y1={radialGauge.warningTickY1}
              x2={radialGauge.warningTickX2}
              y2={radialGauge.warningTickY2}
              stroke="#FACC15"
              strokeWidth="1.2"
            />
            {/* Radial Needle Tip Dot */}
            <circle
              cx={radialGauge.needleX}
              cy={radialGauge.needleY}
              r="2.4"
              fill="#FFFFFF"
              stroke={d3Model.accentColorHex}
              strokeWidth="1.2"
            />
            {/* Radial Center Readouts */}
            <text
              data-testid="council-3d-hud-budget-d3-radial-primary-text"
              x={radialGauge.cx}
              y={radialGauge.cy + 1}
              textAnchor="middle"
              fill={d3Model.accentColorHex}
              fontSize="8.5"
              fontWeight="800"
              fontFamily="JetBrains Mono, monospace"
            >
              {radialGauge.centerPrimaryText}
            </text>
            <text
              data-testid="council-3d-hud-budget-d3-radial-secondary-text"
              x={radialGauge.cx}
              y={radialGauge.cy + 11}
              textAnchor="middle"
              fill="#E9D5FF"
              fontSize="6.5"
              fontWeight="700"
              fontFamily="JetBrains Mono, monospace"
            >
              {radialGauge.centerSecondaryText}
            </text>
          </g>

          {/* PANEL 2: D3 Stacked Fleet Latency vs. Remaining Budget Bullet Chart */}
          <g
            data-testid="council-3d-hud-budget-d3-bullet-group"
            transform={`translate(${bulletChart.x0}, 0)`}
          >
            {/* Top Micro Labels */}
            <text
              x={0}
              y={11}
              fill="#C4B5FD"
              fontSize="7.5"
              fontWeight="700"
              fontFamily="JetBrains Mono, monospace"
            >
              FLEET CONSUMPTION ({d3Model.aggregateFleetLatencyMs}ms /{' '}
              {d3Model.timeBudgetUsedPct.toFixed(0)}%)
            </text>
            <text
              x={bulletChart.width}
              y={11}
              textAnchor="end"
              fill={d3Model.accentColorHex}
              fontSize="7.5"
              fontWeight="700"
              fontFamily="JetBrains Mono, monospace"
            >
              {d3Model.isSlaBreached
                ? `BREACHED BY +${d3Model.overBudgetByMs}ms`
                : `REMAINING: +${d3Model.timeBudgetRemainingMs}ms (${d3Model.timeBudgetRemainingPct.toFixed(1)}%)`}
            </text>

            {/* Full Domain Track */}
            <rect
              x={0}
              y={bulletChart.y0}
              width={bulletChart.width}
              height={bulletChart.barHeight}
              rx={3}
              fill="#120924"
              stroke="rgba(139, 92, 246, 0.32)"
              strokeWidth="1"
            />

            {/* Per-Persona Stacked Latency Segments */}
            {bulletChart.personaSegments.map((seg) => {
              const isHovered = hoveredPersonaId === seg.personaId;
              return (
                <g
                  key={seg.personaId}
                  data-testid={`council-3d-hud-budget-d3-segment-${seg.personaId}`}
                  data-persona-id={seg.personaId}
                  data-latency-ms={seg.latencyMs}
                  data-share-sla-pct={seg.shareOfSlaPct}
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredPersonaId(seg.personaId)}
                  onMouseLeave={() => setHoveredPersonaId(null)}
                  onClick={() => {
                    if (onTogglePersonaEnabled) {
                      onTogglePersonaEnabled(seg.personaId, false);
                    }
                  }}
                >
                  <title>{seg.tooltipText}</title>
                  <rect
                    x={seg.x}
                    y={bulletChart.y0 + 1}
                    width={Math.max(1.5, seg.width - 0.8)}
                    height={bulletChart.barHeight - 2}
                    rx={1.5}
                    fill={seg.colorHex}
                    fillOpacity={isHovered ? 0.98 : 0.82}
                    stroke={isHovered ? '#FFFFFF' : 'rgba(12, 6, 28, 0.8)'}
                    strokeWidth={isHovered ? 1.2 : 0.6}
                  />
                  {seg.width >= 34 && (
                    <text
                      x={seg.x + seg.width * 0.5}
                      y={bulletChart.y0 + bulletChart.barHeight * 0.64}
                      textAnchor="middle"
                      fill="#070412"
                      fontSize="6.8"
                      fontWeight="800"
                      fontFamily="JetBrains Mono, monospace"
                      className="pointer-events-none"
                    >
                      {seg.width >= 56
                        ? `${seg.shortLabel} ${seg.latencyMs}ms`
                        : `${seg.latencyMs}ms`}
                    </text>
                  )}
                </g>
              );
            })}

            {/* Dynamic Remaining Time Budget Segment (Fleet Latency -> SLA Target) */}
            {bulletChart.remainingSegment.visible && (
              <g
                data-testid="council-3d-hud-budget-d3-remaining-segment"
                data-remaining-ms={bulletChart.remainingSegment.remainingMs}
                data-remaining-pct={bulletChart.remainingSegment.remainingPct}
              >
                <rect
                  x={bulletChart.remainingSegment.x}
                  y={bulletChart.y0 + 1}
                  width={bulletChart.remainingSegment.width}
                  height={bulletChart.barHeight - 2}
                  fill="url(#d3-budget-remaining-grad)"
                  stroke={bulletChart.remainingSegment.fillColorHex}
                  strokeWidth="1"
                  strokeDasharray="3 2"
                />
                {bulletChart.remainingSegment.width >= 48 && (
                  <text
                    data-testid="council-3d-hud-budget-d3-remaining-segment-label"
                    x={
                      bulletChart.remainingSegment.x +
                      bulletChart.remainingSegment.width * 0.5
                    }
                    y={bulletChart.y0 + bulletChart.barHeight * 0.64}
                    textAnchor="middle"
                    fill={bulletChart.remainingSegment.fillColorHex}
                    fontSize="7"
                    fontWeight="800"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    +{bulletChart.remainingSegment.remainingMs}ms FREE
                  </text>
                )}
              </g>
            )}

            {/* Overrun Breach Segment (SLA Target -> Fleet Latency when Breached) */}
            {bulletChart.overrunSegment.visible && (
              <g
                data-testid="council-3d-hud-budget-d3-overrun-segment"
                data-over-budget-ms={bulletChart.overrunSegment.overBudgetByMs}
              >
                <rect
                  x={bulletChart.overrunSegment.x}
                  y={bulletChart.y0 + 1}
                  width={bulletChart.overrunSegment.width}
                  height={bulletChart.barHeight - 2}
                  fill="url(#d3-sla-overrun-hatch)"
                  stroke="#FF3B5C"
                  strokeWidth="1.2"
                />
              </g>
            )}

            {/* 75% Used (25% Remaining) Warning Threshold Line */}
            <line
              data-testid="council-3d-hud-budget-d3-warning-line"
              x1={bulletChart.warningLineX}
              y1={bulletChart.y0 - 2}
              x2={bulletChart.warningLineX}
              y2={bulletChart.y0 + bulletChart.barHeight + 2}
              stroke="#F59E0B"
              strokeWidth="1"
              strokeDasharray="2 2"
            />

            {/* User-Defined SLA Budget Ceiling Marker Line */}
            <g
              data-testid="council-3d-hud-budget-d3-sla-line"
              data-sla-target-ms={d3Model.slaTargetMs}
              transform={`translate(${bulletChart.slaLineX}, 0)`}
            >
              <line
                x1={0}
                y1={bulletChart.y0 - 4}
                x2={0}
                y2={bulletChart.y0 + bulletChart.barHeight + 5}
                stroke="#00F59B"
                strokeWidth="2"
              />
              <rect
                x={-26}
                y={bulletChart.y0 + bulletChart.barHeight + 5}
                width={52}
                height={11}
                rx={2}
                fill="#052E24"
                stroke="#00F59B"
                strokeWidth="0.8"
              />
              <text
                x={0}
                y={bulletChart.y0 + bulletChart.barHeight + 13}
                textAnchor="middle"
                fill="#00F59B"
                fontSize="6.8"
                fontWeight="800"
                fontFamily="JetBrains Mono, monospace"
              >
                SLA {d3Model.slaTargetMs}ms
              </text>
            </g>

            {/* D3 Linear Axis Ticks */}
            {bulletChart.axisTicks.map((tick) => {
              if (Math.abs(tick.x - bulletChart.slaLineX) < 32) return null;
              return (
                <g
                  key={tick.valueMs}
                  transform={`translate(${tick.x}, ${bulletChart.y0 + bulletChart.barHeight})`}
                >
                  <line
                    x1={0}
                    y1={0}
                    x2={0}
                    y2={4}
                    stroke="#6D5B97"
                    strokeWidth="0.8"
                  />
                  <text
                    x={0}
                    y={12}
                    textAnchor="middle"
                    fill="#9CA3AF"
                    fontSize="6.5"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {tick.label}
                  </text>
                </g>
              );
            })}
          </g>

          {/* PANEL 3: D3 Dynamic Remaining-Time Horizon Sparkline */}
          <g
            data-testid="council-3d-hud-budget-d3-trajectory-group"
            transform={`translate(${remainingTrajectory.x0}, ${remainingTrajectory.y0})`}
            onMouseLeave={() => setHoveredTrajIdx(null)}
          >
            <text
              x={0}
              y={-5}
              fill="#A78BFA"
              fontSize="7"
              fontWeight="700"
              fontFamily="JetBrains Mono, monospace"
            >
              REMAINING HORIZON (LIVE)
            </text>
            <rect
              x={0}
              y={0}
              width={remainingTrajectory.width}
              height={remainingTrajectory.height}
              rx={2.5}
              fill="#0D071E"
              stroke="rgba(139, 92, 246, 0.28)"
              strokeWidth="0.8"
            />
            {/* 25% Remaining Warning Horizon Line */}
            <line
              x1={0}
              y1={remainingTrajectory.warningBandY}
              x2={remainingTrajectory.width}
              y2={remainingTrajectory.warningBandY}
              stroke="rgba(245, 158, 11, 0.45)"
              strokeWidth="0.8"
              strokeDasharray="2 2"
            />
            {/* D3 Area & MonotoneX Line of Remaining Time Budget */}
            <path
              data-testid="council-3d-hud-budget-d3-trajectory-area"
              d={remainingTrajectory.areaPath}
              fill="url(#d3-traj-area-grad)"
            />
            <path
              data-testid="council-3d-hud-budget-d3-trajectory-line"
              d={remainingTrajectory.linePath}
              fill="none"
              stroke={d3Model.accentColorHex}
              strokeWidth="1.6"
            />
            {/* Interactive Sample Nodes */}
            {remainingTrajectory.points.map((pt) => {
              const isLatest =
                pt.index === remainingTrajectory.points.length - 1;
              const isHovered = hoveredTrajIdx === pt.index;
              return (
                <g
                  key={pt.index}
                  data-testid={`council-3d-hud-budget-d3-trajectory-pt-${pt.index}`}
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredTrajIdx(pt.index)}
                >
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={isLatest || isHovered ? 2.6 : 1.4}
                    fill={
                      pt.isBreached
                        ? '#FF3B5C'
                        : isLatest || isHovered
                          ? '#FFFFFF'
                          : d3Model.accentColorHex
                    }
                    stroke={d3Model.accentColorHex}
                    strokeWidth={isLatest || isHovered ? 1.2 : 0.6}
                  />
                </g>
              );
            })}
            <text
              x={4}
              y={remainingTrajectory.height + 9}
              fill="#6D5B97"
              fontSize="6.2"
              fontFamily="JetBrains Mono, monospace"
            >
              -22s
            </text>
            <text
              x={remainingTrajectory.width - 2}
              y={remainingTrajectory.height + 9}
              textAnchor="end"
              fill={d3Model.accentColorHex}
              fontSize="6.5"
              fontWeight="700"
              fontFamily="JetBrains Mono, monospace"
            >
              NOW ({remainingTrajectory.latestPoint.remainingMs}ms)
            </text>
          </g>
        </svg>
      )}
    </div>
  );
};
