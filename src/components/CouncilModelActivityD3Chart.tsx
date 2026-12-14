import React, { useEffect, useRef, useState } from 'react';
import * as d3 from 'd3';
import { Activity, BarChart3, Pause, Play, Zap } from 'lucide-react';
import {
  buildCouncilModelActivitySnapshot,
  CouncilModelActivitySnapshot,
  KryptAppConfig,
} from '../simulation/engine';
import { formatHonestModelLabel } from '../utils/telemetryHelpers';

interface CouncilModelActivityD3ChartProps {
  config: KryptAppConfig;
  requestCounts: Record<string, number>;
  liveRunning: boolean;
  onToggleLive: () => void;
  onTriggerBurst: () => void;
}

interface ChartBarDatum {
  key: string;
  primaryLabel: string;
  secondaryBadge: string;
  value: number;
  requestsPerMin: number;
  totalRequests: number;
  sharePct: number;
  latencyMs: number;
  color: string;
  isTop: boolean;
}

export const CouncilModelActivityD3Chart: React.FC<CouncilModelActivityD3ChartProps> = ({
  config,
  requestCounts,
  liveRunning,
  onToggleLive,
  onTriggerBurst,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const [groupBy, setGroupBy] = useState<'persona' | 'model'>('persona');
  const [metricMode, setMetricMode] = useState<'total' | 'rpm'>('total');
  const [chartWidth, setChartWidth] = useState<number>(760);

  const snapshot: CouncilModelActivitySnapshot = buildCouncilModelActivitySnapshot(
    requestCounts,
    config
  );

  useEffect(() => {
    const el = wrapperRef.current;
    if (!el) return;
    const updateSize = () => {
      const w = Math.max(360, el.clientWidth);
      setChartWidth(w);
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const bars: ChartBarDatum[] =
    groupBy === 'persona'
      ? snapshot.personas.map((p, idx) => ({
          key: p.personaId,
          primaryLabel: p.personaId,
          secondaryBadge: formatHonestModelLabel(p.modelBadge, true),
          value: metricMode === 'total' ? p.totalRequests : p.requestsPerMin,
          requestsPerMin: p.requestsPerMin,
          totalRequests: p.totalRequests,
          sharePct: p.sharePct,
          latencyMs: p.avgLatencyMs,
          color: p.color,
          isTop: idx === 0,
        }))
      : snapshot.models.map((m, idx) => ({
          key: m.modelId,
          primaryLabel: formatHonestModelLabel(m.modelBadge, true),
          secondaryBadge: m.assignedPersonas.join(' + '),
          value: metricMode === 'total' ? m.totalRequests : m.requestsPerMin,
          requestsPerMin: m.requestsPerMin,
          totalRequests: m.totalRequests,
          sharePct: m.sharePct,
          latencyMs: m.avgLatencyMs,
          color: idx === 0 ? '#00F59B' : m.color,
          isTop: idx === 0,
        }));

  const rowHeight = 36;
  const margin = { top: 18, right: 185, bottom: 24, left: 215 };
  const svgHeight = margin.top + margin.bottom + bars.length * rowHeight;

  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl) return;

    const innerWidth = Math.max(120, chartWidth - margin.left - margin.right);
    const innerHeight = bars.length * rowHeight;

    const svg = d3.select(svgEl);
    svg.attr('viewBox', `0 0 ${chartWidth} ${svgHeight}`);

    // Initialize root structural groups once
    let root = svg.select<SVGGElement>('g.d3-chart-root');
    if (root.empty()) {
      root = svg.append('g').attr('class', 'd3-chart-root');
      root.append('g').attr('class', 'd3-grid-layer');
      root.append('g').attr('class', 'd3-bars-layer');
      root.append('g').attr('class', 'd3-axis-layer');
    }
    root.attr('transform', `translate(${margin.left},${margin.top})`);

    const maxVal = Math.max(10, d3.max(bars, (d) => d.value) || 100);
    const xScale = d3
      .scaleLinear()
      .domain([0, maxVal * 1.08])
      .range([0, innerWidth]);

    const yScale = d3
      .scaleBand<string>()
      .domain(bars.map((d) => d.key))
      .range([0, innerHeight])
      .paddingInner(0.28)
      .paddingOuter(0.12);

    // 1. Vertical Gridlines
    const ticks = xScale.ticks(5);
    const gridLayer = root.select<SVGGElement>('g.d3-grid-layer');
    const gridLines = gridLayer.selectAll<SVGLineElement, number>('line.grid-line').data(ticks);

    gridLines
      .join(
        (enter) =>
          enter
            .append('line')
            .attr('class', 'grid-line')
            .attr('stroke', 'rgba(139, 92, 246, 0.16)')
            .attr('stroke-dasharray', '3,3'),
        (update) => update,
        (exit) => exit.remove()
      )
      .transition()
      .duration(320)
      .attr('x1', (d) => xScale(d))
      .attr('x2', (d) => xScale(d))
      .attr('y1', 0)
      .attr('y2', innerHeight);

    // Bottom X-axis labels
    const axisLayer = root.select<SVGGElement>('g.d3-axis-layer');
    const tickLabels = axisLayer.selectAll<SVGTextElement, number>('text.axis-tick').data(ticks);
    tickLabels
      .join(
        (enter) =>
          enter
            .append('text')
            .attr('class', 'axis-tick')
            .attr('text-anchor', 'middle')
            .attr('fill', '#6D5B97')
            .attr('font-family', '"JetBrains Mono", monospace')
            .attr('font-size', '9.5px'),
        (update) => update,
        (exit) => exit.remove()
      )
      .transition()
      .duration(320)
      .attr('x', (d) => xScale(d))
      .attr('y', innerHeight + 16)
      .text((d) => (metricMode === 'total' ? `${d}` : `${d}/m`));

    // 2. Data Join for Horizontal Bars
    const barsLayer = root.select<SVGGElement>('g.d3-bars-layer');
    const rowGroups = barsLayer
      .selectAll<SVGGElement, ChartBarDatum>('g.bar-row')
      .data(bars, (d) => d.key);

    const rowEnter = rowGroups
      .enter()
      .append('g')
      .attr('class', 'bar-row')
      .attr('transform', (d) => `translate(0,${yScale(d.key) ?? 0})`);

    // Track background
    rowEnter
      .append('rect')
      .attr('class', 'bar-track')
      .attr('x', 0)
      .attr('rx', 5)
      .attr('ry', 5)
      .attr('fill', 'rgba(18, 9, 38, 0.85)')
      .attr('stroke', 'rgba(139, 92, 246, 0.2)');

    // Animated fill bar
    rowEnter
      .append('rect')
      .attr('class', 'bar-fill')
      .attr('x', 0)
      .attr('width', 0)
      .attr('rx', 5)
      .attr('ry', 5);

    // Glowing tip indicator
    rowEnter
      .append('rect')
      .attr('class', 'bar-cap')
      .attr('width', 3)
      .attr('rx', 1.5);

    // Left persona/model label
    rowEnter
      .append('text')
      .attr('class', 'bar-label-primary')
      .attr('text-anchor', 'end')
      .attr('font-family', '"JetBrains Mono", monospace')
      .attr('font-size', '11px')
      .attr('font-weight', '700');

    // Left secondary model badge label
    rowEnter
      .append('text')
      .attr('class', 'bar-label-secondary')
      .attr('text-anchor', 'end')
      .attr('font-family', '"JetBrains Mono", monospace')
      .attr('font-size', '9.5px');

    // Right value telemetry readout
    rowEnter
      .append('text')
      .attr('class', 'bar-value-text')
      .attr('text-anchor', 'start')
      .attr('font-family', '"JetBrains Mono", monospace')
      .attr('font-size', '10.5px')
      .attr('font-weight', '700');

    const rowMerged = rowEnter.merge(rowGroups);

    rowMerged
      .transition()
      .duration(360)
      .ease(d3.easeCubicOut)
      .attr('transform', (d) => `translate(0,${yScale(d.key) ?? 0})`);

    const bw = Math.max(14, yScale.bandwidth());

    rowMerged
      .select<SVGRectElement>('rect.bar-track')
      .attr('y', 0)
      .attr('width', innerWidth)
      .attr('height', bw);

    rowMerged
      .select<SVGRectElement>('rect.bar-fill')
      .attr('y', 0)
      .attr('height', bw)
      .attr('fill', (d) => d.color)
      .attr('fill-opacity', (d) => (d.isTop ? 0.88 : 0.62))
      .transition()
      .duration(360)
      .ease(d3.easeCubicOut)
      .attr('width', (d) => Math.max(4, xScale(d.value)));

    rowMerged
      .select<SVGRectElement>('rect.bar-cap')
      .attr('y', 0)
      .attr('height', bw)
      .attr('fill', (d) => (d.isTop ? '#FFFFFF' : d.color))
      .transition()
      .duration(360)
      .ease(d3.easeCubicOut)
      .attr('x', (d) => Math.max(2, xScale(d.value) - 3));

    rowMerged
      .select<SVGTextElement>('text.bar-label-primary')
      .attr('x', -10)
      .attr('y', bw * 0.44)
      .attr('fill', (d) => (d.isTop ? '#00F59B' : '#FFFFFF'))
      .text((d) => (d.isTop ? `#1 ${d.primaryLabel}` : d.primaryLabel));

    rowMerged
      .select<SVGTextElement>('text.bar-label-secondary')
      .attr('x', -10)
      .attr('y', bw * 0.88)
      .attr('fill', '#A78BFA')
      .text((d) => `→ ${d.secondaryBadge}`);

    rowMerged
      .select<SVGTextElement>('text.bar-value-text')
      .attr('y', bw * 0.66)
      .attr('fill', (d) => (d.isTop ? '#00F59B' : '#E2E8F0'))
      .transition()
      .duration(360)
      .ease(d3.easeCubicOut)
      .attr('x', (d) => Math.min(innerWidth + 8, Math.max(8, xScale(d.value) + 8)))
      .text((d) =>
        metricMode === 'total'
          ? `${d.totalRequests} req (${d.sharePct}% · ${d.requestsPerMin}/m)`
          : `${d.requestsPerMin} req/m (${d.totalRequests} tot · ${d.sharePct}%)`
      );

    rowGroups.exit().remove();
  }, [bars, chartWidth, svgHeight, metricMode, margin.left, margin.right, margin.top]);

  return (
    <div
      data-testid="council-d3-activity-chart"
      className="p-3.5 rounded-xl bg-[#080512]/95 border border-[#8B5CF6]/35 space-y-3"
    >
      {/* Header & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <BarChart3 className="w-4 h-4 text-[#00F59B]" />
          <div>
            <div className="text-[11px] font-mono-num uppercase tracking-wide text-white font-bold flex items-center gap-2">
              <span>REAL-TIME PERSONA MODEL ACTIVITY FREQUENCY (D3.JS TELEMETRY)</span>
              <span
                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] leading-tight font-bold ${
                  liveRunning
                    ? 'bg-[#00F59B]/15 border border-[#00F59B]/40 text-[#00F59B]'
                    : 'bg-[#F59E0B]/15 border border-[#F59E0B]/40 text-[#FBBF24]'
                }`}
              >
                <Activity className="w-2.5 h-2.5" />
                {liveRunning ? 'LIVE STREAM' : 'PAUSED'}
              </span>
            </div>
            <p className="text-[11px] text-[#A78BFA]">
              Visualizes which Frontier Models and Council personas are handling the highest volume of real-time agent requests.
            </p>
          </div>
        </div>

        {/* Interactive Mode & Burst Controls */}
        <div className="flex flex-wrap items-center gap-1.5 font-mono-num text-[10px]">
          <button
            type="button"
            data-testid="d3-group-persona-btn"
            onClick={() => setGroupBy('persona')}
            className={`px-2.5 py-1 rounded-lg border cursor-pointer ${
              groupBy === 'persona'
                ? 'bg-[#A855F7]/25 border-[#A855F7] text-white font-bold'
                : 'bg-[#120926] border-[#8B5CF6]/30 text-[#A78BFA]'
            }`}
          >
            By Persona (7)
          </button>
          <button
            type="button"
            data-testid="d3-group-model-btn"
            onClick={() => setGroupBy('model')}
            className={`px-2.5 py-1 rounded-lg border cursor-pointer ${
              groupBy === 'model'
                ? 'bg-[#A855F7]/25 border-[#A855F7] text-white font-bold'
                : 'bg-[#120926] border-[#8B5CF6]/30 text-[#A78BFA]'
            }`}
          >
            By Model Aggregate
          </button>

          <button
            type="button"
            data-testid="d3-metric-toggle-btn"
            onClick={() => setMetricMode((m) => (m === 'total' ? 'rpm' : 'total'))}
            className="px-2.5 py-1 rounded-lg border bg-[#120926] border-[#22D3EE]/40 text-[#22D3EE] hover:border-[#22D3EE] cursor-pointer"
          >
            {metricMode === 'total' ? 'Metric: Total Requests' : 'Metric: Req / Min'}
          </button>

          <button
            type="button"
            data-testid="d3-burst-requests-btn"
            onClick={onTriggerBurst}
            className="px-2.5 py-1 rounded-lg border bg-[#00F59B]/15 border-[#00F59B]/50 text-[#00F59B] hover:bg-[#00F59B]/25 font-bold flex items-center gap-1 cursor-pointer"
          >
            <Zap className="w-3 h-3" />
            <span>+Burst Load</span>
          </button>

          <button
            type="button"
            data-testid="d3-toggle-stream-btn"
            onClick={onToggleLive}
            className="px-2 py-1 rounded-lg border bg-[#120926] border-[#8B5CF6]/30 text-[#E9D5FF] cursor-pointer flex items-center gap-1"
          >
            {liveRunning ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
            <span>{liveRunning ? 'Pause' : 'Resume'}</span>
          </button>
        </div>
      </div>

      {/* Top 4 Real-Time Volume KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono-num text-xs">
        <div className="p-2.5 rounded-lg bg-[#120926]/80 border border-[#00F59B]/35">
          <span className="text-[10px] leading-tight uppercase text-[#6D5B97] block">
            HIGHEST VOLUME MODEL
          </span>
          <strong
            data-testid="d3-top-model-badge"
            className="text-[#00F59B] text-xs truncate block"
          >
            {formatHonestModelLabel(snapshot.topModel.modelBadge, true)} ({snapshot.topModel.sharePct}%)
          </strong>
          <span className="text-[10px] text-[#A78BFA]">
            {snapshot.topModel.totalRequests.toLocaleString('en-US')} req ·{' '}
            {snapshot.topModel.assignedPersonas.join(', ')}
          </span>
        </div>

        <div className="p-2.5 rounded-lg bg-[#120926]/80 border border-[#22D3EE]/35">
          <span className="text-[10px] leading-tight uppercase text-[#6D5B97] block">
            TOP PERSONA HANDLER
          </span>
          <strong
            data-testid="d3-top-persona-badge"
            className="text-[#22D3EE] text-xs truncate block"
          >
            {snapshot.topPersona.personaId} → {formatHonestModelLabel(snapshot.topPersona.modelBadge, true)}
          </strong>
          <span className="text-[10px] text-[#A78BFA]">
            {snapshot.topPersona.totalRequests.toLocaleString('en-US')} req (
            {snapshot.topPersona.requestsPerMin}/m)
          </span>
        </div>

        <div className="p-2.5 rounded-lg bg-[#120926]/80 border border-[#8B5CF6]/25">
          <span className="text-[10px] leading-tight uppercase text-[#6D5B97] block">
            TOTAL AGENT REQUESTS
          </span>
          <strong
            data-testid="d3-total-requests"
            className="text-white text-sm"
          >
            {snapshot.totalRequests.toLocaleString('en-US')}
          </strong>
          <span className="text-[10px] text-[#A78BFA] block">
            Across 7 Council personas
          </span>
        </div>

        <div className="p-2.5 rounded-lg bg-[#120926]/80 border border-[#8B5CF6]/25">
          <span className="text-[10px] leading-tight uppercase text-[#6D5B97] block">
            COMBINED THROUGHPUT
          </span>
          <strong className="text-[#C084FC] text-sm">
            {snapshot.totalRpm} req/min
          </strong>
          <span className="text-[10px] text-[#A78BFA] block">
            Avg latency {snapshot.topModel.avgLatencyMs}ms RTT
          </span>
        </div>
      </div>

      {/* D3.js SVG Bar Chart Canvas */}
      <div ref={wrapperRef} className="w-full overflow-x-auto">
        <svg
          ref={svgRef}
          data-testid="council-d3-svg"
          width="100%"
          height={svgHeight}
          className="block select-none"
        />
      </div>
    </div>
  );
};
