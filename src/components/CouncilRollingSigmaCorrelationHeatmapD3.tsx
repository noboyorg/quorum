import React, { useMemo, useState } from 'react';
import * as d3 from 'd3';
import {
  KryptAppConfig,
  CrossPersonaCorrelationSimulationMode,
  CrossPersonaVolatilityEventKind,
  buildCrossPersonaRollingSigmaCorrelation15m,
  formatPearsonCorrelationValue,
} from '../simulation/engine';

export interface CouncilRollingSigmaCorrelationHeatmapD3Props {
  config: KryptAppConfig;
  tickStep?: number;
  simulateDegradedSpikes?: boolean;
  personaSpikeBoostsMs?: Partial<Record<string, number>>;
  selectedPersonas?: string[];
  onSelectPersonas?: (personaIds: string[]) => void;
  onInspectPersona1h?: (personaId: string) => void;
  onClose?: () => void;
}

export const CouncilRollingSigmaCorrelationHeatmapD3: React.FC<
  CouncilRollingSigmaCorrelationHeatmapD3Props
> = ({
  config,
  tickStep = 0,
  simulateDegradedSpikes = true,
  personaSpikeBoostsMs,
  selectedPersonas = [],
  onSelectPersonas,
  onInspectPersona1h,
  onClose,
}) => {
  const [simulationMode, setSimulationMode] =
    useState<CrossPersonaCorrelationSimulationMode>('live-15m');
  const [eventFilter, setEventFilter] = useState<
    'ALL' | CrossPersonaVolatilityEventKind
  >('ALL');
  const [activePair, setActivePair] = useState<[string, string]>([
    'THE QUANT',
    'CHAIR MOGGY',
  ]);
  const [hoveredCellKey, setHoveredCellKey] = useState<string | null>(null);

  const matrixSnapshot = useMemo(
    () =>
      buildCrossPersonaRollingSigmaCorrelation15m({
        config,
        tickStep,
        simulateDegradedSpikes,
        personaSpikeBoostsMs,
        simulationMode,
      }),
    [
      config,
      tickStep,
      simulateDegradedSpikes,
      personaSpikeBoostsMs,
      simulationMode,
    ]
  );

  // Resolve inspected cell (hovered cell takes priority for preview, otherwise locked activePair)
  const inspectedCell = useMemo(() => {
    if (hoveredCellKey && matrixSnapshot.cellMap[hoveredCellKey]) {
      return matrixSnapshot.cellMap[hoveredCellKey];
    }
    const pairKey = `${activePair[0]}__${activePair[1]}`;
    return (
      matrixSnapshot.cellMap[pairKey] ||
      matrixSnapshot.cells.find((c) => !c.isDiagonal) ||
      matrixSnapshot.cells[0]
    );
  }, [hoveredCellKey, activePair, matrixSnapshot]);

  // D3 layout geometry for the 7x7 correlation heatmap SVG
  const heatmapGeometry = useMemo(() => {
    const svgWidth = 374;
    const svgHeight = 310;
    const margin = { top: 40, right: 12, bottom: 38, left: 52 };
    const innerWidth = svgWidth - margin.left - margin.right;
    const innerHeight = svgHeight - margin.top - margin.bottom;

    const xScale = d3
      .scaleBand<string>()
      .domain(matrixSnapshot.personaIds)
      .range([0, innerWidth])
      .paddingInner(0.08)
      .paddingOuter(0.03);

    const yScale = d3
      .scaleBand<string>()
      .domain(matrixSnapshot.personaIds)
      .range([0, innerHeight])
      .paddingInner(0.08)
      .paddingOuter(0.03);

    const cellWidth = xScale.bandwidth();
    const cellHeight = yScale.bandwidth();

    return {
      svgWidth,
      svgHeight,
      margin,
      innerWidth,
      innerHeight,
      xScale,
      yScale,
      cellWidth,
      cellHeight,
    };
  }, [matrixSnapshot.personaIds]);

  // D3 layout geometry for the selected pair's 15-minute rolling σ(t) co-movement comparison chart
  const pairChartGeometry = useMemo(() => {
    const rowId = inspectedCell.rowPersonaId;
    const colId = inspectedCell.colPersonaId;
    const seriesA =
      matrixSnapshot.seriesByPersona[rowId] ||
      Object.values(matrixSnapshot.seriesByPersona)[0];
    const seriesB =
      matrixSnapshot.seriesByPersona[colId] ||
      Object.values(matrixSnapshot.seriesByPersona)[1] ||
      seriesA;

    const svgWidth = 258;
    const svgHeight = 96;
    const pad = { top: 10, right: 10, bottom: 18, left: 26 };
    const plotW = svgWidth - pad.left - pad.right;
    const plotH = svgHeight - pad.top - pad.bottom;

    const allVals = [
      ...seriesA.rollingSigmaSeriesMs,
      ...seriesB.rollingSigmaSeriesMs,
    ];
    const minVal = Math.max(0, Math.min(...allVals) - 0.8);
    const maxVal = Math.max(minVal + 2.5, Math.max(...allVals) + 1.0);

    const xScale = d3
      .scaleLinear()
      .domain([0, Math.max(1, matrixSnapshot.sampleCount - 1)])
      .range([pad.left, pad.left + plotW]);

    const yScale = d3
      .scaleLinear()
      .domain([minVal, maxVal])
      .range([pad.top + plotH, pad.top]);

    const lineGen = d3
      .line<number>()
      .x((_, idx) => Number(xScale(idx).toFixed(2)))
      .y((val) => Number(yScale(val).toFixed(2)))
      .curve(d3.curveMonotoneX);

    const areaGen = d3
      .area<number>()
      .x((_, idx) => Number(xScale(idx).toFixed(2)))
      .y0(pad.top + plotH)
      .y1((val) => Number(yScale(val).toFixed(2)))
      .curve(d3.curveMonotoneX);

    const pathA = lineGen(seriesA.rollingSigmaSeriesMs) || '';
    const pathB = lineGen(seriesB.rollingSigmaSeriesMs) || '';
    const areaA = areaGen(seriesA.rollingSigmaSeriesMs) || '';
    const yTicks = yScale.ticks(3).map((val) => ({
      val: Number(val.toFixed(1)),
      y: Number(yScale(val).toFixed(2)),
    }));

    return {
      svgWidth,
      svgHeight,
      pad,
      plotW,
      plotH,
      seriesA,
      seriesB,
      xScale,
      yScale,
      pathA,
      pathB,
      areaA,
      yTicks,
    };
  }, [inspectedCell, matrixSnapshot]);

  const filteredNodeSummaries = useMemo(() => {
    if (eventFilter === 'ALL') return matrixSnapshot.nodeSummaries;
    return matrixSnapshot.nodeSummaries.filter(
      (node) => node.eventClassification === eventFilter
    );
  }, [matrixSnapshot.nodeSummaries, eventFilter]);

  return (
    <section
      aria-label="15-Minute Cross-Persona Rolling Sigma Correlation Heatmap"
      data-testid="council-rolling-sigma-correlation-heatmap"
      data-window-minutes={matrixSnapshot.windowMinutes}
      data-sample-count={matrixSnapshot.sampleCount}
      data-simulation-mode={matrixSnapshot.simulationMode}
      data-fleet-mean-r={matrixSnapshot.fleetMeanPairwiseCorrelationR}
      data-system-wide-count={matrixSnapshot.systemWideEventPersonaIds.length}
      data-persona-specific-count={
        matrixSnapshot.personaSpecificEventPersonaIds.length
      }
      data-dominant-regime={matrixSnapshot.dominantFleetRegime}
      className="w-full rounded-lg bg-[#090514]/95 border border-[#A855F7]/45 p-2.5 text-[10px] leading-tight font-mono-num text-[#E2E8F0] shadow-xl space-y-2"
    >
      {/* Top Header & Regime Mode Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-[#8B5CF6]/25">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-bold text-[#F8FAFC] uppercase tracking-wide text-[10px]">
            15m Cross-Persona Rolling σ(t) Correlation Heatmap (D3)
          </span>
          <span
            data-testid="council-rolling-sigma-dominant-regime-badge"
            style={{
              color: matrixSnapshot.dominantRegimeColorHex,
              borderColor: `${matrixSnapshot.dominantRegimeColorHex}66`,
              backgroundColor: `${matrixSnapshot.dominantRegimeColorHex}1A`,
            }}
            className="px-1.5 py-0.5 rounded border font-bold text-[10px] leading-tight tracking-wide whitespace-nowrap"
          >
            {matrixSnapshot.dominantFleetRegime}
          </span>
          <span
            data-testid="council-rolling-sigma-fleet-mean-r"
            className="text-[10px] leading-tight text-[#C4B5FD] whitespace-nowrap"
          >
            Fleet r̄ ={' '}
            <strong className="text-white">
              {formatPearsonCorrelationValue(
                matrixSnapshot.fleetMeanPairwiseCorrelationR
              )}
            </strong>{' '}
            · System-Wide:{' '}
            <strong className="text-[#FF3B5C]">
              {matrixSnapshot.systemWideEventPersonaIds.length}
            </strong>{' '}
            · Persona-Specific:{' '}
            <strong className="text-[#F59E0B]">
              {matrixSnapshot.personaSpecificEventPersonaIds.length}
            </strong>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1">
          {/* Regime Simulation Mode Switcher */}
          <div
            role="group"
            aria-label="Volatility Correlation Regime Mode"
            className="inline-flex items-center rounded bg-[#120926] border border-[#8B5CF6]/40 p-0.5 gap-0.5"
          >
            <button
              type="button"
              data-testid="council-rolling-sigma-mode-live"
              aria-pressed={simulationMode === 'live-15m'}
              onClick={() => setSimulationMode('live-15m')}
              title="Live 15-minute rolling σ(t) correlation telemetry across all 7 Council personas"
              className={`px-1.5 py-0.5 rounded text-[10px] leading-tight font-bold whitespace-nowrap cursor-pointer transition-colors ${
                simulationMode === 'live-15m'
                  ? 'bg-[#00F59B]/20 text-[#00F59B] border border-[#00F59B]/60'
                  : 'text-[#C4B5FD] hover:text-white'
              }`}
            >
              Live 15m
            </button>
            <button
              type="button"
              data-testid="council-rolling-sigma-mode-system-wide"
              aria-pressed={simulationMode === 'system-wide-contagion'}
              onClick={() => setSimulationMode('system-wide-contagion')}
              title="Simulate a System-Wide Volatility Event where shared upstream RPC/market shock correlates rolling σ(t) across all personas"
              className={`px-1.5 py-0.5 rounded text-[10px] leading-tight font-bold whitespace-nowrap cursor-pointer transition-colors ${
                simulationMode === 'system-wide-contagion'
                  ? 'bg-[#FF3B5C]/25 text-[#FFE4E8] border border-[#FF3B5C]/70'
                  : 'text-[#C4B5FD] hover:text-white'
              }`}
            >
              System-Wide Shock
            </button>
            <button
              type="button"
              data-testid="council-rolling-sigma-mode-persona-specific"
              aria-pressed={simulationMode === 'persona-specific-spike'}
              onClick={() => setSimulationMode('persona-specific-spike')}
              title="Simulate Persona-Specific Volatility Events where isolated personas spike independently without fleet contagion"
              className={`px-1.5 py-0.5 rounded text-[10px] leading-tight font-bold whitespace-nowrap cursor-pointer transition-colors ${
                simulationMode === 'persona-specific-spike'
                  ? 'bg-[#F59E0B]/25 text-[#FDE68A] border border-[#F59E0B]/70'
                  : 'text-[#C4B5FD] hover:text-white'
              }`}
            >
              Persona-Specific Spike
            </button>
          </div>

          {onClose && (
            <button
              type="button"
              data-testid="council-rolling-sigma-heatmap-close"
              onClick={onClose}
              title="Collapse 15m Cross-Persona Rolling σ(t) Correlation Heatmap"
              className="px-1.5 py-0.5 rounded bg-[#140A29] border border-[#A855F7]/40 text-[#C4B5FD] hover:text-white hover:border-[#A855F7] text-[10px] leading-tight font-bold cursor-pointer"
            >
              Hide ×
            </button>
          )}
        </div>
      </div>

      {/* Main 2-Column Volatility Correlation & Event Classification Grid */}
      <div className="grid grid-cols-12 gap-2.5 items-start">
        {/* Left Column (7 cols): 7x7 D3 Correlation Heatmap SVG */}
        <div className="col-span-7 rounded-lg bg-[#070410]/90 border border-[#8B5CF6]/30 p-1.5 flex flex-col items-center">
          <div className="w-full flex items-center justify-between px-1 pb-1 text-[10px] leading-tight text-[#A78BFA]">
            <span>
              7×7 Pairwise Pearson r (Rolling σ(t), 15m Window · -14m → Now)
            </span>
            <span className="text-[#E9D5FF] font-semibold">
              Max: {matrixSnapshot.maxPairwiseCorrelation.pair[0]}×
              {matrixSnapshot.maxPairwiseCorrelation.pair[1]} (
              {matrixSnapshot.maxPairwiseCorrelation.formattedCorrelation})
            </span>
          </div>

          <svg
            data-testid="council-rolling-sigma-correlation-d3-svg"
            viewBox={`0 0 ${heatmapGeometry.svgWidth} ${heatmapGeometry.svgHeight}`}
            className="w-full h-auto max-h-[295px] select-none overflow-visible"
            role="img"
            aria-label="7 by 7 Cross-Persona Rolling Sigma Correlation Matrix over the last 15 minutes"
          >
            {/* Column Headers */}
            <g
              transform={`translate(${heatmapGeometry.margin.left}, ${heatmapGeometry.margin.top - 6})`}
            >
              {matrixSnapshot.personaIds.map((personaId) => {
                const series = matrixSnapshot.seriesByPersona[personaId];
                const xCenter =
                  (heatmapGeometry.xScale(personaId) ?? 0) +
                  heatmapGeometry.cellWidth / 2;
                const isSelected =
                  inspectedCell.colPersonaId === personaId ||
                  inspectedCell.rowPersonaId === personaId;
                return (
                  <g
                    key={`col-axis-${personaId}`}
                    transform={`translate(${xCenter}, 0)`}
                  >
                    <text
                      x={0}
                      y={-12}
                      textAnchor="middle"
                      fill={isSelected ? '#00F59B' : series.colorHex}
                      fontSize="7.5"
                      fontWeight="700"
                    >
                      {series.shortLabel}
                    </text>
                    <text
                      x={0}
                      y={-2}
                      textAnchor="middle"
                      fill="#A78BFA"
                      fontSize="6.5"
                    >
                      σ {series.currentSigmaMs}m
                    </text>
                  </g>
                );
              })}
            </g>

            {/* Row Headers & Matrix Cells */}
            <g
              transform={`translate(${heatmapGeometry.margin.left}, ${heatmapGeometry.margin.top})`}
            >
              {matrixSnapshot.personaIds.map((rowPersonaId) => {
                const rowSeries = matrixSnapshot.seriesByPersona[rowPersonaId];
                const yPos = heatmapGeometry.yScale(rowPersonaId) ?? 0;
                const yCenter = yPos + heatmapGeometry.cellHeight / 2;
                const isRowActive =
                  inspectedCell.rowPersonaId === rowPersonaId ||
                  inspectedCell.colPersonaId === rowPersonaId;
                return (
                  <g key={`row-axis-${rowPersonaId}`}>
                    <text
                      x={-6}
                      y={yCenter - 2}
                      textAnchor="end"
                      dominantBaseline="middle"
                      fill={isRowActive ? '#00F59B' : rowSeries.colorHex}
                      fontSize="7.5"
                      fontWeight="700"
                    >
                      {rowSeries.shortLabel}
                    </text>
                    <text
                      x={-6}
                      y={yCenter + 7}
                      textAnchor="end"
                      dominantBaseline="middle"
                      fill="#94A3B8"
                      fontSize="6.2"
                    >
                      {rowSeries.currentSigmaMs}ms
                    </text>
                  </g>
                );
              })}

              {/* 49 Heatmap Cells */}
              {matrixSnapshot.cells.map((cell) => {
                const x = heatmapGeometry.xScale(cell.colPersonaId) ?? 0;
                const y = heatmapGeometry.yScale(cell.rowPersonaId) ?? 0;
                const cellKey = `${cell.rowPersonaId}__${cell.colPersonaId}`;
                const isInspected =
                  inspectedCell.rowPersonaId === cell.rowPersonaId &&
                  inspectedCell.colPersonaId === cell.colPersonaId;

                return (
                  <g
                    key={cellKey}
                    data-testid={`council-rolling-sigma-heatmap-cell-${cell.rowShortLabel}-${cell.colShortLabel}`}
                    data-row-persona={cell.rowPersonaId}
                    data-col-persona={cell.colPersonaId}
                    data-correlation-r={cell.correlationR}
                    data-co-movement-regime={cell.coMovementRegime}
                    data-event-attribution={cell.eventAttribution}
                    transform={`translate(${x}, ${y})`}
                    className="cursor-pointer"
                    onMouseEnter={() => setHoveredCellKey(cellKey)}
                    onMouseLeave={() => setHoveredCellKey(null)}
                    onClick={() => {
                      if (cell.isDiagonal) {
                        const node = matrixSnapshot.nodeSummaries.find(
                          (n) => n.personaId === cell.rowPersonaId
                        );
                        const peerId =
                          node?.mostCorrelatedPeerId || 'THE QUANT';
                        setActivePair([cell.rowPersonaId, peerId]);
                        onSelectPersonas?.([cell.rowPersonaId]);
                      } else {
                        setActivePair([cell.rowPersonaId, cell.colPersonaId]);
                        onSelectPersonas?.([
                          cell.rowPersonaId,
                          cell.colPersonaId,
                        ]);
                      }
                    }}
                  >
                    <title>{cell.tooltipText}</title>
                    <rect
                      x={0}
                      y={0}
                      width={heatmapGeometry.cellWidth}
                      height={heatmapGeometry.cellHeight}
                      rx={3.5}
                      fill={cell.cellColorHex}
                      stroke={isInspected ? '#00F59B' : cell.borderColorHex}
                      strokeWidth={isInspected ? 1.8 : 0.9}
                    />
                    <text
                      x={heatmapGeometry.cellWidth / 2}
                      y={
                        cell.isDiagonal
                          ? heatmapGeometry.cellHeight / 2 + 1
                          : heatmapGeometry.cellHeight / 2 - 2
                      }
                      textAnchor="middle"
                      dominantBaseline="middle"
                      fill={cell.textColorHex}
                      fontSize={cell.isDiagonal ? '7.5' : '8'}
                      fontWeight="700"
                    >
                      {cell.formattedCorrelation}
                    </text>
                    {!cell.isDiagonal && (
                      <text
                        x={heatmapGeometry.cellWidth / 2}
                        y={heatmapGeometry.cellHeight - 4.2}
                        textAnchor="middle"
                        fill={
                          cell.eventAttribution === 'SYSTEM-WIDE'
                            ? '#FECDD3'
                            : cell.eventAttribution === 'PERSONA-SPECIFIC'
                              ? '#A5F3FC'
                              : '#E9D5FF'
                        }
                        fontSize="5.6"
                        fontWeight="600"
                      >
                        {cell.eventAttribution === 'SYSTEM-WIDE'
                          ? 'SYS-SYNC'
                          : cell.eventAttribution === 'PERSONA-SPECIFIC'
                            ? 'ISO-DEC'
                            : 'MOD'}
                      </text>
                    )}
                  </g>
                );
              })}
            </g>

            {/* Bottom Diverging Correlation Legend */}
            <g
              transform={`translate(${heatmapGeometry.margin.left}, ${heatmapGeometry.svgHeight - 24})`}
            >
              <defs>
                <linearGradient
                  id="council-sigma-corr-legend-grad"
                  x1="0%"
                  y1="0%"
                  x2="100%"
                  y2="0%"
                >
                  <stop offset="0%" stopColor="#06B6D4" />
                  <stop offset="28%" stopColor="#10B981" />
                  <stop offset="50%" stopColor="#1E1338" />
                  <stop offset="68%" stopColor="#7C3AED" />
                  <stop offset="84%" stopColor="#F59E0B" />
                  <stop offset="100%" stopColor="#FF3B5C" />
                </linearGradient>
              </defs>
              <rect
                x={0}
                y={0}
                width={heatmapGeometry.innerWidth}
                height={6}
                rx={3}
                fill="url(#council-sigma-corr-legend-grad)"
                stroke="rgba(168,85,247,0.35)"
                strokeWidth={0.6}
              />
              <text x={0} y={15} fill="#22D3EE" fontSize="6" fontWeight="600">
                -1.0 Inverse (Isolated)
              </text>
              <text
                x={heatmapGeometry.innerWidth * 0.48}
                y={15}
                textAnchor="middle"
                fill="#C4B5FD"
                fontSize="6"
              >
                0.0 Decoupled
              </text>
              <text
                x={heatmapGeometry.innerWidth}
                y={15}
                textAnchor="end"
                fill="#FF3B5C"
                fontSize="6"
                fontWeight="700"
              >
                +1.0 System-Wide (r≥0.65)
              </text>
            </g>
          </svg>
        </div>

        {/* Right Column (5 cols): Pair Co-Movement 15m D3 Inspector & System-Wide vs Persona-Specific Event Classifier */}
        <div className="col-span-5 flex flex-col gap-2">
          {/* Selected Pair 15m Rolling σ(t) Co-Movement Mini D3 Chart */}
          <div
            data-testid="council-rolling-sigma-pair-inspector"
            data-row-persona={inspectedCell.rowPersonaId}
            data-col-persona={inspectedCell.colPersonaId}
            data-pair-correlation-r={inspectedCell.correlationR}
            data-pair-attribution={inspectedCell.eventAttribution}
            className="rounded-lg bg-[#070410]/90 border border-[#8B5CF6]/35 p-2 space-y-1.5"
          >
            <div className="flex items-center justify-between gap-1">
              <div className="flex items-center gap-1 min-w-0">
                <span
                  style={{ color: pairChartGeometry.seriesA.colorHex }}
                  className="font-bold text-[10px] leading-tight truncate"
                >
                  {pairChartGeometry.seriesA.personaId}
                </span>
                <span className="text-[#A78BFA] text-[10px] leading-tight">×</span>
                <span
                  style={{ color: pairChartGeometry.seriesB.colorHex }}
                  className="font-bold text-[10px] leading-tight truncate"
                >
                  {pairChartGeometry.seriesB.personaId}
                </span>
              </div>
              <span
                data-testid="council-rolling-sigma-pair-r-badge"
                style={{
                  color: inspectedCell.textColorHex,
                  backgroundColor: inspectedCell.cellColorHex,
                  borderColor: inspectedCell.borderColorHex,
                }}
                className="px-1.5 py-0.5 rounded border font-bold text-[10px] leading-tight whitespace-nowrap"
              >
                r = {inspectedCell.formattedCorrelation} ·{' '}
                {inspectedCell.eventAttribution}
              </span>
            </div>

            <div className="text-[10px] leading-tight text-[#C4B5FD] flex items-center justify-between gap-1">
              <span>{inspectedCell.coMovementLabel}</span>
              <span>
                Cov: {inspectedCell.covarianceMs2}ms² · Mean |Δσ|:{' '}
                {inspectedCell.meanAbsSigmaDiffMs}ms
              </span>
            </div>

            {/* Dual 15-minute Rolling σ(t) Line Chart SVG */}
            <svg
              data-testid="council-rolling-sigma-pair-d3-svg"
              viewBox={`0 0 ${pairChartGeometry.svgWidth} ${pairChartGeometry.svgHeight}`}
              className="w-full h-20 rounded bg-[#0C061C] border border-[#8B5CF6]/25 overflow-visible"
            >
              {pairChartGeometry.yTicks.map((t) => (
                <g key={`pair-ytick-${t.val}`}>
                  <line
                    x1={pairChartGeometry.pad.left}
                    y1={t.y}
                    x2={
                      pairChartGeometry.pad.left + pairChartGeometry.plotW
                    }
                    y2={t.y}
                    stroke="rgba(139, 92, 246, 0.16)"
                    strokeDasharray="2 2"
                    strokeWidth={0.7}
                  />
                  <text
                    x={pairChartGeometry.pad.left - 3}
                    y={t.y + 2}
                    textAnchor="end"
                    fill="#94A3B8"
                    fontSize="6"
                  >
                    {t.val}m
                  </text>
                </g>
              ))}

              <path
                d={pairChartGeometry.areaA}
                fill={pairChartGeometry.seriesA.colorHex}
                fillOpacity={0.12}
              />
              <path
                data-testid="council-rolling-sigma-pair-line-a"
                d={pairChartGeometry.pathA}
                fill="none"
                stroke={pairChartGeometry.seriesA.colorHex}
                strokeWidth={1.6}
              />
              <path
                data-testid="council-rolling-sigma-pair-line-b"
                d={pairChartGeometry.pathB}
                fill="none"
                stroke={pairChartGeometry.seriesB.colorHex}
                strokeWidth={1.5}
                strokeDasharray={inspectedCell.isDiagonal ? undefined : '3 1.5'}
              />

              {/* X-Axis 15m Time Labels */}
              <text
                x={pairChartGeometry.pad.left}
                y={pairChartGeometry.svgHeight - 4}
                fill="#94A3B8"
                fontSize="6"
              >
                -14m
              </text>
              <text
                x={pairChartGeometry.pad.left + pairChartGeometry.plotW * 0.5}
                y={pairChartGeometry.svgHeight - 4}
                textAnchor="middle"
                fill="#94A3B8"
                fontSize="6"
              >
                -7m
              </text>
              <text
                x={pairChartGeometry.pad.left + pairChartGeometry.plotW}
                y={pairChartGeometry.svgHeight - 4}
                textAnchor="end"
                fill="#E2E8F0"
                fontSize="6"
                fontWeight="700"
              >
                Now
              </text>
            </svg>
          </div>

          {/* System-Wide vs. Persona-Specific Volatility Event Diagnostics */}
          <div
            data-testid="council-rolling-sigma-event-diagnostics"
            className="rounded-lg bg-[#070410]/90 border border-[#8B5CF6]/35 p-2 space-y-1.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-1">
              <span className="font-bold text-[10px] leading-tight text-white uppercase tracking-wide">
                Volatility Event Attribution (15m)
              </span>
              <div className="inline-flex items-center gap-0.5">
                <button
                  type="button"
                  data-testid="council-rolling-sigma-filter-all"
                  onClick={() => setEventFilter('ALL')}
                  className={`px-1.5 py-0.5 rounded text-[10px] leading-tight font-bold cursor-pointer ${
                    eventFilter === 'ALL'
                      ? 'bg-[#A855F7]/30 text-white border border-[#A855F7]'
                      : 'bg-[#120926] text-[#A78BFA]'
                  }`}
                >
                  All ({matrixSnapshot.nodeSummaries.length})
                </button>
                <button
                  type="button"
                  data-testid="council-rolling-sigma-filter-system-wide"
                  onClick={() => setEventFilter('system-wide')}
                  className={`px-1.5 py-0.5 rounded text-[10px] leading-tight font-bold cursor-pointer ${
                    eventFilter === 'system-wide'
                      ? 'bg-[#FF3B5C]/30 text-[#FFE4E8] border border-[#FF3B5C]'
                      : 'bg-[#120926] text-[#FF3B5C]'
                  }`}
                >
                  Sys ({matrixSnapshot.systemWideEventPersonaIds.length})
                </button>
                <button
                  type="button"
                  data-testid="council-rolling-sigma-filter-persona-specific"
                  onClick={() => setEventFilter('persona-specific')}
                  className={`px-1.5 py-0.5 rounded text-[10px] leading-tight font-bold cursor-pointer ${
                    eventFilter === 'persona-specific'
                      ? 'bg-[#F59E0B]/30 text-[#FDE68A] border border-[#F59E0B]'
                      : 'bg-[#120926] text-[#F59E0B]'
                  }`}
                >
                  Iso ({matrixSnapshot.personaSpecificEventPersonaIds.length})
                </button>
              </div>
            </div>

            <p
              data-testid="council-rolling-sigma-regime-summary-text"
              className="text-[10px] leading-tight text-[#C4B5FD] leading-tight"
            >
              {matrixSnapshot.dominantRegimeSummary}
            </p>

            {/* Per-Persona Event Classification List */}
            <div className="space-y-1 max-h-[126px] overflow-y-auto pr-0.5">
              {filteredNodeSummaries.map((node) => {
                const isSelectedInHud = selectedPersonas.includes(
                  node.personaId
                );
                return (
                  <div
                    key={`sigma-node-${node.personaId}`}
                    data-testid={`council-rolling-sigma-node-${node.shortLabel}`}
                    data-persona-id={node.personaId}
                    data-event-classification={node.eventClassification}
                    data-mean-peer-r={node.meanPeerCorrelationR}
                    onClick={() => {
                      setActivePair([
                        node.personaId,
                        node.mostCorrelatedPeerId,
                      ]);
                      onSelectPersonas?.([node.personaId]);
                    }}
                    title={node.eventDescription}
                    className={`flex items-center justify-between gap-1.5 px-1.5 py-1 rounded border text-[10px] leading-tight cursor-pointer transition-colors ${
                      isSelectedInHud
                        ? 'bg-[#1A0E36] border-[#00F59B]/70'
                        : 'bg-[#110824]/90 border-[#8B5CF6]/25 hover:border-[#A855F7]/60'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        style={{ color: node.colorHex }}
                        className="font-bold truncate"
                      >
                        {node.personaId}
                      </span>
                      <span className="text-[10px] leading-tight text-[#A78BFA] whitespace-nowrap">
                        σ {node.currentSigmaMs}ms (pk {node.maxSigma15mMs}ms)
                      </span>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <span className="text-[10px] leading-tight text-[#E2E8F0]">
                        r̄={formatPearsonCorrelationValue(node.meanPeerCorrelationR)}
                      </span>
                      <span
                        style={{
                          color: node.eventColorHex,
                          borderColor: `${node.eventColorHex}66`,
                          backgroundColor: `${node.eventColorHex}1F`,
                        }}
                        className="px-1 py-0.2 rounded border font-bold text-[10px] leading-tight whitespace-nowrap"
                      >
                        {node.eventBadgeLabel}
                      </span>
                      {onInspectPersona1h && (
                        <button
                          type="button"
                          data-testid={`council-rolling-sigma-inspect-1h-${node.shortLabel}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            onInspectPersona1h(node.personaId);
                          }}
                          title={`Open 1h Historical D3 Overlay for ${node.personaId}`}
                          className="px-1 py-0.2 rounded bg-[#1E113A] border border-[#A855F7]/40 text-[#E9D5FF] hover:border-[#00F59B] text-[10px] leading-tight cursor-pointer"
                        >
                          1h
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Batch Select Action Buttons for System-Wide vs Persona-Specific Events */}
            {onSelectPersonas && (
              <div className="flex flex-wrap items-center justify-between gap-1 pt-1 border-t border-[#8B5CF6]/20">
                <button
                  type="button"
                  data-testid="council-rolling-sigma-select-system-wide-btn"
                  disabled={
                    matrixSnapshot.systemWideEventPersonaIds.length === 0
                  }
                  onClick={() =>
                    onSelectPersonas(matrixSnapshot.systemWideEventPersonaIds)
                  }
                  className="px-1.5 py-0.5 rounded bg-[#FF3B5C]/20 border border-[#FF3B5C]/60 text-[#FFE4E8] hover:bg-[#FF3B5C]/30 disabled:opacity-40 text-[10px] leading-tight font-bold cursor-pointer"
                >
                  Select System-Wide (
                  {matrixSnapshot.systemWideEventPersonaIds.length})
                </button>
                <button
                  type="button"
                  data-testid="council-rolling-sigma-select-persona-specific-btn"
                  disabled={
                    matrixSnapshot.personaSpecificEventPersonaIds.length === 0
                  }
                  onClick={() =>
                    onSelectPersonas(
                      matrixSnapshot.personaSpecificEventPersonaIds
                    )
                  }
                  className="px-1.5 py-0.5 rounded bg-[#F59E0B]/20 border border-[#F59E0B]/60 text-[#FDE68A] hover:bg-[#F59E0B]/30 disabled:opacity-40 text-[10px] leading-tight font-bold cursor-pointer"
                >
                  Select Persona-Specific (
                  {matrixSnapshot.personaSpecificEventPersonaIds.length})
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
