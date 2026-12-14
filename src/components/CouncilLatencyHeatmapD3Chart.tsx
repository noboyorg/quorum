import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as d3 from 'd3';
import { Clock, Flame, Layers, RefreshCw } from 'lucide-react';
import {
  buildCouncilLatencyHeatmapData,
  CouncilHourlyLatencyCell,
  CouncilLatencyHeatmapCell,
  FAST_REALTIME_UPDATE_INTERVAL_MS,
  KryptAppConfig,
  LAST_HOUR_LATENCY_SLOTS,
  LATENCY_HEATMAP_BUCKETS,
  resolveJitterHeatmapCellHoverProps,
} from '../simulation/engine';
import { formatHonestModelLabel } from '../utils/telemetryHelpers';

interface CouncilLatencyHeatmapD3ChartProps {
  config: KryptAppConfig;
}

interface UnifiedHeatmapDisplayCell {
  key: string;
  modelId: CouncilLatencyHeatmapCell['modelId'];
  modelBadge: string;
  colLabel: string;
  colIndex: number;
  latencyMs: number;
  p95Ms: number;
  densityPct: number;
  sampleCount: number;
}

export const CouncilLatencyHeatmapD3Chart: React.FC<CouncilLatencyHeatmapD3ChartProps> = ({
  config,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [windowMode, setWindowMode] = useState<'1h' | '24h' | '7d'>('1h');
  const [matrixMode, setMatrixMode] = useState<'hourly-ms' | 'bucket-density'>('hourly-ms');
  const [jitterStep, setJitterStep] = useState<number>(0);
  const [autoPulse, setAutoPulse] = useState<boolean>(true);
  const [selectedCellKey, setSelectedCellKey] = useState<string | null>(null);

  useEffect(() => {
    if (!autoPulse) return;
    const timer = window.setInterval(() => {
      setJitterStep((prev) => prev + 1);
    }, FAST_REALTIME_UPDATE_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [autoPulse]);

  const snapshot = useMemo(
    () => buildCouncilLatencyHeatmapData(config, windowMode, jitterStep),
    [config, windowMode, jitterStep]
  );

  const displayColumns: readonly string[] = useMemo(
    () =>
      matrixMode === 'hourly-ms'
        ? LAST_HOUR_LATENCY_SLOTS
        : LATENCY_HEATMAP_BUCKETS,
    [matrixMode]
  );

  const displayCells: UnifiedHeatmapDisplayCell[] = useMemo(() => {
    if (matrixMode === 'hourly-ms') {
      return snapshot.hourlyCells.map((hc: CouncilHourlyLatencyCell) => ({
        key: hc.key,
        modelId: hc.modelId,
        modelBadge: hc.modelBadge,
        colLabel: hc.slot,
        colIndex: hc.slotIndex,
        latencyMs: hc.latencyMs,
        p95Ms: hc.p95SlotMs,
        densityPct: 0,
        sampleCount: hc.sampleCount,
      }));
    }
    return snapshot.cells.map((bc: CouncilLatencyHeatmapCell) => ({
      key: bc.key,
      modelId: bc.modelId,
      modelBadge: bc.modelBadge,
      colLabel: bc.bucket,
      colIndex: bc.bucketIndex,
      latencyMs: bc.avgBucketMs,
      p95Ms: bc.p95Ms,
      densityPct: bc.densityPct,
      sampleCount: bc.sampleCount,
    }));
  }, [snapshot, matrixMode]);

  const selectedCell: UnifiedHeatmapDisplayCell = useMemo(() => {
    if (selectedCellKey) {
      const found = displayCells.find((c) => c.key === selectedCellKey);
      if (found) return found;
    }
    if (matrixMode === 'hourly-ms') {
      // Default to the 'Now' slot for the active or highest-volume model
      const nowCell = displayCells.find(
        (c) => c.modelId === 'gpt-6-astra' && c.colLabel === 'Now'
      );
      return nowCell ?? displayCells[displayCells.length - 1];
    }
    return displayCells.reduce(
      (best, cell) => (cell.densityPct > best.densityPct ? cell : best),
      displayCells[0]
    );
  }, [displayCells, selectedCellKey, matrixMode]);

  const selectedRow = useMemo(
    () => snapshot.rows.find((r) => r.modelId === selectedCell.modelId) ?? snapshot.rows[0],
    [snapshot, selectedCell]
  );

  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl) return;

    const width = 960;
    const height = 374;
    const margin = { top: 38, right: 215, bottom: 30, left: 175 };
    const innerWidth = width - margin.left - margin.right;
    const innerHeight = height - margin.top - margin.bottom;

    const svg = d3.select(svgEl);
    svg.attr('viewBox', `0 0 ${width} ${height}`);

    let root = svg.select<SVGGElement>('g.d3-heatmap-root');
    if (root.empty()) {
      root = svg
        .append('g')
        .attr('class', 'd3-heatmap-root')
        .attr('transform', `translate(${margin.left},${margin.top})`);
      root.append('g').attr('class', 'd3-col-headers');
      root.append('g').attr('class', 'd3-row-headers');
      root.append('g').attr('class', 'd3-cells-layer');
      root.append('g').attr('class', 'd3-stats-layer');
    }

    const xScale = d3
      .scaleBand<string>()
      .domain([...displayColumns])
      .range([0, innerWidth])
      .paddingInner(0.08)
      .paddingOuter(0.02);

    const yScale = d3
      .scaleBand<string>()
      .domain(snapshot.rows.map((r) => r.modelId))
      .range([0, innerHeight])
      .paddingInner(0.14)
      .paddingOuter(0.04);

    // Sequential color scale ranging from dark-violet (fast / low ms) to neon-purple (slow / high ms)
    const darkVioletToNeonPurple = d3.interpolateRgbBasis([
      '#120824',
      '#220D42',
      '#3B0764',
      '#5B21B6',
      '#7C3AED',
      '#A855F7',
      '#D946EF',
    ]);

    const minMs = Math.min(10, snapshot.minResponseMs);
    const maxMs = Math.max(75, snapshot.maxResponseMs);
    const maxDensityPct = Math.max(36, ...snapshot.cells.map((c) => c.densityPct));

    const colorScaleMs = d3
      .scaleSequential(darkVioletToNeonPurple)
      .domain([minMs, maxMs]);

    const colorScaleDensity = d3
      .scaleSequential(darkVioletToNeonPurple)
      .domain([0, maxDensityPct]);

    // 1. Top Column Headers (Last-Hour 5m Time Slots or Latency Buckets)
    const colHeaderGroup = root.select<SVGGElement>('g.d3-col-headers');
    const colHeaders = colHeaderGroup
      .selectAll<SVGGElement, string>('g.col-header')
      .data([...displayColumns], (d) => d);

    const colHeadersEnter = colHeaders
      .enter()
      .append('g')
      .attr('class', 'col-header');

    colHeadersEnter
      .append('text')
      .attr('class', 'col-header-label')
      .attr('text-anchor', 'middle')
      .attr('font-family', '"JetBrains Mono", monospace')
      .attr('font-size', '10px')
      .attr('font-weight', '700')
      .attr('fill', '#C4B5FD');

    const colHeadersMerged = colHeadersEnter.merge(colHeaders);
    colHeadersMerged.attr(
      'transform',
      (col) => `translate(${(xScale(col) ?? 0) + xScale.bandwidth() / 2}, -12)`
    );
    colHeadersMerged
      .select('text.col-header-label')
      .attr('fill', (col) =>
        selectedCell.colLabel === col ? '#00F59B' : '#C4B5FD'
      )
      .text((col) => col);

    colHeaders.exit().remove();

    // Right-side Stats Column Header
    let rightHeader = colHeaderGroup.select<SVGTextElement>('text.stats-col-header');
    if (rightHeader.empty()) {
      rightHeader = colHeaderGroup
        .append('text')
        .attr('class', 'stats-col-header')
        .attr('font-family', '"JetBrains Mono", monospace')
        .attr('font-size', '10px')
        .attr('font-weight', '700')
        .attr('fill', '#94A3B8');
    }
    rightHeader
      .attr('x', innerWidth + 14)
      .attr('y', -12)
      .text('1H AVG · P50 / P95 / P99');

    // 2. Left Row Headers (Frontier Models)
    const rowHeaderGroup = root.select<SVGGElement>('g.d3-row-headers');
    const rowHeaders = rowHeaderGroup
      .selectAll<SVGGElement, (typeof snapshot.rows)[number]>('g.row-header')
      .data(snapshot.rows, (d) => d.modelId);

    const rowHeadersEnter = rowHeaders
      .enter()
      .append('g')
      .attr('class', 'row-header');

    rowHeadersEnter
      .append('text')
      .attr('class', 'row-model-name')
      .attr('text-anchor', 'end')
      .attr('x', -10)
      .attr('y', -2)
      .attr('font-family', '"JetBrains Mono", monospace')
      .attr('font-size', '11px')
      .attr('font-weight', '700');

    rowHeadersEnter
      .append('text')
      .attr('class', 'row-model-tier')
      .attr('text-anchor', 'end')
      .attr('x', -10)
      .attr('y', 10)
      .attr('font-family', '"JetBrains Mono", monospace')
      .attr('font-size', '9px');

    const rowHeadersMerged = rowHeadersEnter.merge(rowHeaders);
    rowHeadersMerged.attr(
      'transform',
      (row) => `translate(0, ${(yScale(row.modelId) ?? 0) + yScale.bandwidth() / 2})`
    );

    rowHeadersMerged
      .select('text.row-model-name')
      .attr('fill', (row) =>
        row.modelId === selectedCell.modelId
          ? '#00F59B'
          : row.isActiveRouted
            ? '#F8FAFC'
            : '#94A3B8'
      )
      .text((row) => {
        const label = formatHonestModelLabel(row.modelBadge, true);
        return row.isActiveRouted ? `* ${label}` : label;
      });

    rowHeadersMerged
      .select('text.row-model-tier')
      .attr('fill', (row) => (row.isActiveRouted ? '#A78BFA' : '#6D5B97'))
      .text((row) => `${row.minLastHourMs}-${row.maxLastHourMs}ms (${row.totalSamples} calls)`);

    rowHeaders.exit().remove();

    // 3. Heatmap Cells
    const cellsLayer = root.select<SVGGElement>('g.d3-cells-layer');
    const cells = cellsLayer
      .selectAll<SVGGElement, UnifiedHeatmapDisplayCell>('g.heatmap-cell')
      .data(displayCells, (d) => d.key);

    const cellsEnter = cells
      .enter()
      .append('g')
      .attr('class', 'heatmap-cell')
      .style('cursor', 'pointer');

    cellsEnter
      .append('rect')
      .attr('class', 'cell-bg')
      .attr('rx', 5)
      .attr('ry', 5);

    cellsEnter
      .append('text')
      .attr('class', 'cell-pct')
      .attr('text-anchor', 'middle')
      .attr('dominant-baseline', 'central')
      .attr('font-family', '"JetBrains Mono", monospace')
      .attr('font-size', '9.5px')
      .attr('font-weight', '700');

    const cellsMerged = cellsEnter.merge(cells);

    cellsMerged
      .attr(
        'transform',
        (cell) =>
          `translate(${xScale(cell.colLabel) ?? 0}, ${yScale(cell.modelId) ?? 0})`
      )
      .attr('data-hovered', (cell) => String(cell.key === selectedCell.key))
      .on('click', (_event, cell) => {
        setSelectedCellKey(cell.key);
      })
      .on('mouseenter', (_event, cell) => {
        setSelectedCellKey(cell.key);
      });

    cellsMerged
      .select<SVGRectElement>('rect.cell-bg')
      .attr('width', xScale.bandwidth())
      .attr('height', yScale.bandwidth())
      .attr('data-hovered', (cell) => String(cell.key === selectedCell.key))
      .attr('data-hover-scale', (cell) =>
        String(
          resolveJitterHeatmapCellHoverProps({
            isHovered: cell.key === selectedCell.key,
            cellColorHex: '#00F59B',
          }).scale
        )
      )
      .style('transform-box', 'fill-box')
      .style('transform-origin', 'center')
      .style('transform', (cell) =>
        resolveJitterHeatmapCellHoverProps({
          isHovered: cell.key === selectedCell.key,
          cellColorHex: '#00F59B',
        }).transformCss
      )
      .style('filter', (cell) =>
        resolveJitterHeatmapCellHoverProps({
          isHovered: cell.key === selectedCell.key,
          cellColorHex: '#00F59B',
          exceedsThreshold:
            matrixMode === 'hourly-ms'
              ? cell.latencyMs >= 52
              : cell.densityPct >= 28,
        }).filterCss
      )
      .style('transition', (cell) =>
        resolveJitterHeatmapCellHoverProps({
          isHovered: cell.key === selectedCell.key,
          cellColorHex: '#00F59B',
        }).transitionCss
      )
      .transition()
      .duration(380)
      .ease(d3.easeCubicOut)
      .attr('fill', (cell) =>
        matrixMode === 'hourly-ms'
          ? colorScaleMs(cell.latencyMs)
          : colorScaleDensity(cell.densityPct)
      )
      .attr('stroke', (cell) => {
        const isSelected = cell.key === selectedCell.key;
        if (isSelected) return '#00F59B';
        if (matrixMode === 'hourly-ms') {
          return cell.latencyMs >= 52
            ? 'rgba(217,70,239,0.65)'
            : 'rgba(139,92,246,0.28)';
        }
        return cell.densityPct >= 28
          ? 'rgba(217,70,239,0.65)'
          : 'rgba(139,92,246,0.28)';
      })
      .attr('stroke-width', (cell) => (cell.key === selectedCell.key ? 2 : 1));

    cellsMerged
      .select<SVGTextElement>('text.cell-pct')
      .attr('x', xScale.bandwidth() / 2)
      .attr('y', yScale.bandwidth() / 2)
      .attr('fill', (cell) => {
        if (matrixMode === 'hourly-ms') {
          if (cell.latencyMs >= 46) return '#FFFFFF';
          if (cell.latencyMs >= 26) return '#F3E8FF';
          return '#C4B5FD';
        }
        if (cell.densityPct >= 26) return '#FFFFFF';
        if (cell.densityPct >= 10) return '#F3E8FF';
        return '#A78BFA';
      })
      .text((cell) =>
        matrixMode === 'hourly-ms'
          ? `${cell.latencyMs}ms`
          : `${cell.densityPct.toFixed(1)}%`
      );

    cells.exit().remove();

    // 4. Right-Side Percentiles (1H Avg + p50 / p95 / p99) & Persona Routing Summary
    const statsLayer = root.select<SVGGElement>('g.d3-stats-layer');
    const statRows = statsLayer
      .selectAll<SVGGElement, (typeof snapshot.rows)[number]>('g.stat-row')
      .data(snapshot.rows, (d) => d.modelId);

    const statRowsEnter = statRows.enter().append('g').attr('class', 'stat-row');

    statRowsEnter
      .append('text')
      .attr('class', 'stat-percentiles')
      .attr('x', innerWidth + 14)
      .attr('y', -2)
      .attr('font-family', '"JetBrains Mono", monospace')
      .attr('font-size', '10px')
      .attr('font-weight', '700');

    statRowsEnter
      .append('text')
      .attr('class', 'stat-personas')
      .attr('x', innerWidth + 14)
      .attr('y', 10)
      .attr('font-family', '"JetBrains Mono", monospace')
      .attr('font-size', '9px');

    const statRowsMerged = statRowsEnter.merge(statRows);
    statRowsMerged.attr(
      'transform',
      (row) => `translate(0, ${(yScale(row.modelId) ?? 0) + yScale.bandwidth() / 2})`
    );

    statRowsMerged
      .select('text.stat-percentiles')
      .attr('fill', (row) => (row.avgLastHourMs <= 28 ? '#00F59B' : '#E9D5FF'))
      .text(
        (row) =>
          `${row.avgLastHourMs}ms · ${row.p50Ms}/${row.p95Ms}/${row.p99Ms}ms`
      );

    statRowsMerged
      .select('text.stat-personas')
      .attr('fill', (row) => (row.assignedPersonas.length > 0 ? '#C084FC' : '#6D5B97'))
      .text((row) =>
        row.assignedPersonas.length > 0
          ? `-> ${row.assignedPersonas.slice(0, 2).join(', ')}${
              row.assignedPersonas.length > 2 ? ` +${row.assignedPersonas.length - 2}` : ''
            }`
          : 'Standby / Fallback Pool'
      );

    statRows.exit().remove();
  }, [snapshot, displayColumns, displayCells, selectedCell, matrixMode]);

  return (
    <div
      data-testid="council-latency-heatmap-d3-card"
      className="p-4 rounded-xl bg-[#0C071A]/90 border border-[#8B5CF6]/30 space-y-3"
    >
      {/* Header & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-[#A855F7]/15 border border-[#A855F7]/40 flex items-center justify-center">
            <Flame className="w-4 h-4 text-[#C084FC]" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wide text-white">
                D3.js Last-Hour Frontier Model Response Time Distribution Heatmap (ms)
              </span>
              <span className="px-2 py-0.5 rounded bg-[#A855F7]/20 text-[#E9D5FF] border border-[#A855F7]/40 font-mono-num text-[10px] font-bold">
                LAST 1H · 5M INTERVALS (MS)
              </span>
            </div>
            <p className="text-[11px] text-[#A78BFA]">
              Historical response times (in ms) across all 8 frontier Council models over the last hour · Sequential Dark-Violet (Fast) to Neon-Purple (Slow) scale
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Matrix View Mode Toggle: Last Hour (ms) vs Bucket Density (%) */}
          <div
            role="group"
            aria-label="Latency Heatmap Display Mode"
            className="flex items-center rounded-lg bg-[#080512] border border-[#8B5CF6]/30 p-0.5"
          >
            <button
              type="button"
              data-testid="latency-mode-hourly-ms"
              onClick={() => {
                setMatrixMode('hourly-ms');
                setSelectedCellKey(null);
              }}
              className={`px-2.5 py-1 rounded-md font-mono-num text-[10px] font-bold uppercase transition-all cursor-pointer ${
                matrixMode === 'hourly-ms'
                  ? 'bg-[#A855F7] text-white shadow-[0_0_10px_rgba(168,85,247,0.45)]'
                  : 'text-[#A78BFA] hover:text-white'
              }`}
            >
              Last 1H (ms)
            </button>
            <button
              type="button"
              data-testid="latency-mode-bucket-pct"
              onClick={() => {
                setMatrixMode('bucket-density');
                setSelectedCellKey(null);
              }}
              className={`px-2.5 py-1 rounded-md font-mono-num text-[10px] font-bold uppercase transition-all cursor-pointer ${
                matrixMode === 'bucket-density'
                  ? 'bg-[#A855F7] text-white shadow-[0_0_10px_rgba(168,85,247,0.45)]'
                  : 'text-[#A78BFA] hover:text-white'
              }`}
            >
              Buckets (%)
            </button>
          </div>

          <div
            role="group"
            aria-label="Latency Heatmap Window Selector"
            className="flex items-center rounded-lg bg-[#080512] border border-[#8B5CF6]/30 p-0.5"
          >
            {(['1h', '24h', '7d'] as const).map((w) => (
              <button
                key={w}
                type="button"
                data-testid={`latency-window-${w}`}
                onClick={() => setWindowMode(w)}
                className={`px-2.5 py-1 rounded-md font-mono-num text-[10px] font-bold uppercase transition-all cursor-pointer ${
                  windowMode === w
                    ? 'bg-[#8B5CF6] text-white shadow-[0_0_10px_rgba(139,92,246,0.45)]'
                    : 'text-[#A78BFA] hover:text-white'
                }`}
              >
                {w}
              </button>
            ))}
          </div>

          <button
            type="button"
            data-testid="latency-heatmap-sample-btn"
            onClick={() => setJitterStep((prev) => prev + 1)}
            className="px-2.5 py-1.5 rounded-lg font-mono-num text-[11px] font-bold bg-[#A855F7]/15 hover:bg-[#A855F7]/25 text-[#E9D5FF] border border-[#A855F7]/40 flex items-center gap-1.5 transition-all cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Sample RTT Tick</span>
          </button>

          <button
            type="button"
            data-testid="latency-heatmap-live-toggle"
            onClick={() => setAutoPulse((prev) => !prev)}
            className={`px-2.5 py-1.5 rounded-lg font-mono-num text-[11px] font-bold border flex items-center gap-1.5 transition-all cursor-pointer ${
              autoPulse
                ? 'bg-[#00F59B]/15 text-[#00F59B] border-[#00F59B]/40'
                : 'bg-[#160D2E] text-[#94A3B8] border-[#8B5CF6]/30'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>{autoPulse ? 'LIVE DRIFT ON' : 'DRIFT PAUSED'}</span>
          </button>
        </div>
      </div>

      {/* Summary Telemetry Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="p-2.5 rounded-lg bg-[#080512]/90 border border-[#8B5CF6]/20 flex items-center justify-between">
          <div>
            <div className="text-[10px] uppercase tracking-wide text-[#6D5B97]">
              Fastest Model (Dark-Violet)
            </div>
            <div
              data-testid="latency-heatmap-fastest-model"
              className="font-mono-num text-xs font-bold text-[#00F59B] mt-0.5"
            >
              {formatHonestModelLabel(snapshot.fastestModel.modelBadge, true)} · {snapshot.fastestModel.p50Ms}ms
            </div>
          </div>
          <span className="px-1.5 py-0.5 rounded bg-[#00F59B]/15 text-[#00F59B] font-mono-num text-[10px] font-bold">
            1H Min {snapshot.minResponseMs}ms
          </span>
        </div>

        <div className="p-2.5 rounded-lg bg-[#080512]/90 border border-[#8B5CF6]/20 flex items-center justify-between">
          <div>
            <div className="text-[10px] uppercase tracking-wide text-[#6D5B97]">
              Slowest Tail (Neon-Purple)
            </div>
            <div
              data-testid="latency-heatmap-slowest-model"
              className="font-mono-num text-xs font-bold text-[#E879F9] mt-0.5"
            >
              {formatHonestModelLabel(snapshot.slowestModel.modelBadge, true)} · {snapshot.slowestModel.maxLastHourMs}ms
            </div>
          </div>
          <span className="px-1.5 py-0.5 rounded bg-[#A855F7]/20 text-[#E9D5FF] font-mono-num text-[10px] font-bold">
            P99 {snapshot.slowestModel.p99Ms}ms
          </span>
        </div>

        <div className="p-2.5 rounded-lg bg-[#080512]/90 border border-[#8B5CF6]/20 flex items-center justify-between">
          <div>
            <div className="text-[10px] uppercase tracking-wide text-[#6D5B97]">
              Council Fleet P50
            </div>
            <div
              data-testid="latency-heatmap-fleet-p50"
              className="font-mono-num text-xs font-bold text-white mt-0.5"
            >
              {snapshot.fleetMedianMs}ms median RTT
            </div>
          </div>
          <span className="px-1.5 py-0.5 rounded bg-[#8B5CF6]/20 text-[#C4B5FD] font-mono-num text-[10px] font-bold">
            {windowMode.toUpperCase()} WINDOW
          </span>
        </div>

        <div className="p-2.5 rounded-lg bg-[#080512]/90 border border-[#8B5CF6]/20 flex items-center justify-between">
          <div>
            <div className="text-[10px] uppercase tracking-wide text-[#6D5B97]">
              Total Sampled Evaluations
            </div>
            <div
              data-testid="latency-heatmap-total-samples"
              className="font-mono-num text-xs font-bold text-[#FDE047] mt-0.5"
            >
              {snapshot.totalSamples.toLocaleString()} calls
            </div>
          </div>
          <Layers className="w-4 h-4 text-[#FDE047]" />
        </div>
      </div>

      {/* D3 SVG Matrix */}
      <div className="rounded-xl bg-[#070410] border border-[#8B5CF6]/25 p-2.5 overflow-x-auto">
        <svg
          ref={svgRef}
          data-testid="council-latency-heatmap-d3-svg"
          className="w-full h-auto min-w-[740px] block select-none"
          role="img"
          aria-label="D3.js Frontier Model Response Time Distribution Heatmap over the Last Hour"
        />
      </div>

      {/* Interactive Cell Inspector & Sequential Dark-Violet to Neon-Purple Scale Legend */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1 px-1 text-[11px] font-mono-num">
        <div
          data-testid="latency-heatmap-cell-inspector"
          className="flex flex-wrap items-center gap-2 text-[#E9D5FF]"
        >
          <span className="px-2 py-0.5 rounded bg-[#8B5CF6]/20 border border-[#8B5CF6]/40 text-white font-bold">
            {formatHonestModelLabel(selectedCell.modelBadge, true)}
          </span>
          <span className="text-[#A78BFA]">
            {matrixMode === 'hourly-ms' ? 'Time Slot:' : 'Bucket:'}
          </span>
          <span className="text-[#00F59B] font-bold">{selectedCell.colLabel}</span>
          <span className="text-[#6D5B97]">|</span>
          <span>
            Response Time:{' '}
            <strong className="text-white">{selectedCell.latencyMs}ms</strong> (P95{' '}
            {selectedCell.p95Ms}ms · {selectedCell.sampleCount.toLocaleString()} calls)
          </span>
          <span className="text-[#6D5B97]">|</span>
          <span className="text-[#C084FC]">
            1H Avg {selectedRow.avgLastHourMs}ms · P50 {selectedRow.p50Ms}ms · P99{' '}
            {selectedRow.p99Ms}ms
          </span>
        </div>

        {/* Sequential Dark-Violet (Fast) -> Neon-Purple (Slow) Legend */}
        <div
          data-testid="latency-heatmap-color-legend"
          className="flex items-center gap-1.5 text-[10px] text-[#C4B5FD]"
        >
          <span className="text-[#A78BFA] font-bold">
            Fast ({snapshot.minResponseMs}ms · Dark-Violet)
          </span>
          <div className="flex items-center gap-0.5">
            <span className="w-4 h-2.5 rounded-xs bg-[#120824] border border-[#8B5CF6]/30 inline-block" />
            <span className="w-4 h-2.5 rounded-xs bg-[#220D42] inline-block" />
            <span className="w-4 h-2.5 rounded-xs bg-[#3B0764] inline-block" />
            <span className="w-4 h-2.5 rounded-xs bg-[#5B21B6] inline-block" />
            <span className="w-4 h-2.5 rounded-xs bg-[#7C3AED] inline-block" />
            <span className="w-4 h-2.5 rounded-xs bg-[#A855F7] inline-block" />
            <span className="w-4 h-2.5 rounded-xs bg-[#D946EF] inline-block" />
          </div>
          <span className="text-[#E879F9] font-bold">
            Slow ({snapshot.maxResponseMs}ms+ · Neon-Purple)
          </span>
        </div>
      </div>
    </div>
  );
};
