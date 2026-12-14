import { LedgerOpenPosition } from './portfolioLedger';
import { SettledJournalTradeRow } from './telemetryHelpers';

export type VarConfidenceLevel = 90 | 95 | 99;
export type VarHorizonId = '15m' | '1h' | '24h' | '7d';
export type VarMethodology = 'historical' | 'parametric' | 'monte_carlo';
export type BufferHealthStatus = 'SAFE' | 'CAUTION' | 'CRITICAL' | 'BREACHED';

export interface StressScenarioConfig {
  id: string;
  name: string;
  description: string;
  priceShockCents: number; // -40 to +20 cents mark repricing on open binary contracts
  volatilityMultiplier: number; // 0.5x to 3.0x return volatility scaling
  correlationSpike: number; // 0.0 to 1.0 cross-asset correlation
  adverseLossStreak: number; // 0 to 8 consecutive adverse 15m binary settlements
  spreadHaircutCents: number; // 0 to 10 cents liquidity exit slippage
}

export interface RiskStressInput {
  equityUsd: number;
  cashUsd: number;
  stopFloorUsd: number;
  openPositions: readonly LedgerOpenPosition[];
  settledTrades: readonly SettledJournalTradeRow[];
  confidenceLevel: VarConfidenceLevel;
  horizon: VarHorizonId;
  methodology: VarMethodology;
  scenario: StressScenarioConfig;
  useSamplePositionsWhenFlat?: boolean;
}

export interface ReturnDistributionBin {
  label: string;
  minUsd: number;
  maxUsd: number;
  midpointUsd: number;
  count: number;
  isTailBeyondVar: boolean;
  isTailBeyondCvar: boolean;
}

export interface BufferRunwayPoint {
  stepLabel: string;
  stepIndex: number;
  adverseShockCents: number;
  baselineEquityUsd: number;
  stressedEquityUsd: number;
  stopFloorUsd: number;
  bufferRemainingUsd: number;
}

export interface PositionRiskAttributionRow {
  id: string;
  ticker: string;
  series: string;
  side: 'YES' | 'NO';
  qty: number;
  entryCents: number;
  currentMarkCents: number;
  stressedMarkCents: number;
  markValueUsd: number;
  binaryMaxLossUsd: number;
  stressedPnlUsd: number;
  varContributionUsd: number;
  shareOfRiskPct: number;
  isHypothetical: boolean;
}

export interface ScenarioEvaluationRow {
  scenarioId: string;
  name: string;
  shockSummary: string;
  projectedPnlUsd: number;
  stressedEquityUsd: number;
  bufferRemainingUsd: number;
  varUsd: number;
  cvarUsd: number;
  status: BufferHealthStatus;
}

export interface RiskStressReport {
  effectiveEquityUsd: number;
  effectiveCashUsd: number;
  stopFloorUsd: number;
  openMarkValueUsd: number;
  binaryMaxLossUsd: number;
  confidenceLevel: VarConfidenceLevel;
  horizon: VarHorizonId;
  methodology: VarMethodology;
  varUsd: number;
  varPctOfEquity: number;
  cvarUsd: number;
  cvarPctOfEquity: number;
  baselineBufferUsd: number;
  stressedEquityUsd: number;
  stressedPnlUsd: number;
  stressedBufferUsd: number;
  bufferUtilizationPct: number;
  bufferStatus: BufferHealthStatus;
  lossesToFloorBreach: number;
  adverseCentsToBreach: number | null;
  avgLossPerTradeUsd: number;
  historicalSampleSize: number;
  annualizedVolPct: number;
  sharpeProxy: number;
  maxHistoricalDrawdownUsd: number;
  usingSamplePositions: boolean;
  distributionBins: ReturnDistributionBin[];
  runwaySeries: BufferRunwayPoint[];
  positionAttribution: PositionRiskAttributionRow[];
  scenarioMatrix: ScenarioEvaluationRow[];
}

export const STRESS_SCENARIO_PRESETS: readonly StressScenarioConfig[] = [
  {
    id: 'baseline',
    name: 'Baseline Live',
    description: 'Current portfolio & historical return distribution with zero added shock.',
    priceShockCents: 0,
    volatilityMultiplier: 1.0,
    correlationSpike: 0.35,
    adverseLossStreak: 0,
    spreadHaircutCents: 0,
  },
  {
    id: 'flash_crash_15m',
    name: '15m Flash Crash',
    description: 'Sudden -18¢ adverse repricing across 15m crypto strikes with 2.0× volatility.',
    priceShockCents: -18,
    volatilityMultiplier: 2.0,
    correlationSpike: 0.85,
    adverseLossStreak: 1,
    spreadHaircutCents: 2,
  },
  {
    id: 'binary_streak_3',
    name: '3-Loss Binary Streak',
    description: 'Three consecutive 15-minute event contracts expiring against position at 0¢.',
    priceShockCents: -10,
    volatilityMultiplier: 1.4,
    correlationSpike: 0.55,
    adverseLossStreak: 3,
    spreadHaircutCents: 1,
  },
  {
    id: 'liquidity_freeze',
    name: 'Liquidity Freeze',
    description: 'Orderbook depth thins out: 6¢ exit spread haircut, -12¢ mark drop, 2.2× vol.',
    priceShockCents: -12,
    volatilityMultiplier: 2.2,
    correlationSpike: 0.72,
    adverseLossStreak: 1,
    spreadHaircutCents: 6,
  },
  {
    id: 'crypto_cascade',
    name: 'Correlated Cascade',
    description: 'Cross-asset crypto correlation spikes to 0.95 with -28¢ shock and 2 losses.',
    priceShockCents: -28,
    volatilityMultiplier: 2.6,
    correlationSpike: 0.95,
    adverseLossStreak: 2,
    spreadHaircutCents: 4,
  },
  {
    id: 'floor_breach_tail',
    name: 'Stop-Floor Tail Test',
    description: 'Extreme 99.5% tail stress designed to probe the Hard Stop Floor auto-halt limit.',
    priceShockCents: -36,
    volatilityMultiplier: 3.0,
    correlationSpike: 0.98,
    adverseLossStreak: 5,
    spreadHaircutCents: 6,
  },
] as const;

export const SAMPLE_STRESS_POSITIONS: readonly LedgerOpenPosition[] = [
  {
    id: 'sample-btc-yes',
    ticker: 'KXBTC15M-STRESS-YES',
    seriesTicker: 'KXBTC15M',
    side: 'YES',
    qty: 2,
    avgEntryCents: 54,
    currentMarkCents: 56,
    expirySeconds: 420,
    entryFeeUsd: 0.04,
    totalCostUsd: 1.12,
    openedAtIso: '2026-12-08T12:00:00Z',
    mode: 'paper',
  },
  {
    id: 'sample-eth-yes',
    ticker: 'KXETH15M-STRESS-YES',
    seriesTicker: 'KXETH15M',
    side: 'YES',
    qty: 1,
    avgEntryCents: 48,
    currentMarkCents: 49,
    expirySeconds: 480,
    entryFeeUsd: 0.02,
    totalCostUsd: 0.5,
    openedAtIso: '2026-12-08T12:05:00Z',
    mode: 'paper',
  },
  {
    id: 'sample-sol-no',
    ticker: 'KXSOL15M-STRESS-NO',
    seriesTicker: 'KXSOL15M',
    side: 'NO',
    qty: 1,
    avgEntryCents: 42,
    currentMarkCents: 44,
    expirySeconds: 510,
    entryFeeUsd: 0.02,
    totalCostUsd: 0.44,
    openedAtIso: '2026-12-08T12:08:00Z',
    mode: 'paper',
  },
];

const HORIZON_TRADE_FACTOR: Record<VarHorizonId, number> = {
  '15m': 1,
  '1h': 2,
  '24h': 4.8,
  '7d': 10.5,
};

const CONFIDENCE_Z_SCORE: Record<VarConfidenceLevel, number> = {
  90: 1.2816,
  95: 1.6449,
  99: 2.3263,
};

function round2(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Number(v.toFixed(2));
}

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.max(min, Math.min(max, v));
}

/** Deterministic Mulberry32 PRNG so Monte Carlo paths are reproducible without flicker. */
function createSeededPrng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function extractHistoricalTradePnls(trades: readonly SettledJournalTradeRow[]): number[] {
  const out: number[] = [];
  for (const t of trades) {
    const raw = Number(t.pnl ?? t.realizedPnlUsd ?? NaN);
    if (Number.isFinite(raw)) {
      out.push(raw);
    }
  }
  if (out.length >= 8) return out;
  // Deterministic fallback binary return sample when journal is empty
  return [
    0.34, -0.52, 0.41, 0.28, -0.48, 0.36, -0.61, 0.44,
    0.31, -0.45, 0.39, -0.58, 0.33, 0.29, -0.42, 0.47,
    -0.55, 0.38, 0.35, -0.64, 0.42, -0.39, 0.31, -0.51,
  ];
}

export function classifyBufferHealth(
  stressedEquityUsd: number,
  stopFloorUsd: number,
  effectiveEquityUsd: number
): BufferHealthStatus {
  const buffer = stressedEquityUsd - stopFloorUsd;
  if (buffer <= 0.005) return 'BREACHED';
  const baselineBuffer = Math.max(0.01, effectiveEquityUsd - stopFloorUsd);
  const ratio = buffer / baselineBuffer;
  if (ratio < 0.25 || buffer < 0.25) return 'CRITICAL';
  if (ratio < 0.6 || buffer < 0.75) return 'CAUTION';
  return 'SAFE';
}

function computeHistoricalAndTailMetrics(params: {
  basePnls: readonly number[];
  confidenceLevel: VarConfidenceLevel;
  horizon: VarHorizonId;
  methodology: VarMethodology;
  volMult: number;
  correlationSpike: number;
  exposureScale: number;
  meanShiftUsd: number;
}): {
  simulatedPnls: number[];
  varUsd: number;
  cvarUsd: number;
  stdDevUsd: number;
  meanUsd: number;
} {
  const horizonSqrt = Math.sqrt(HORIZON_TRADE_FACTOR[params.horizon]);
  const corrScale = 1 + Math.max(0, params.correlationSpike - 0.35) * 0.65;
  const totalVolScale = clamp(params.volMult, 0.5, 3.0) * horizonSqrt * corrScale * params.exposureScale;

  const n = params.basePnls.length;
  const rawMean = params.basePnls.reduce((s, x) => s + x, 0) / Math.max(1, n);
  const rawVar =
    params.basePnls.reduce((s, x) => s + (x - rawMean) * (x - rawMean), 0) / Math.max(1, n);
  const rawStd = Math.max(0.08, Math.sqrt(rawVar));

  let simulatedPnls: number[];

  if (params.methodology === 'historical') {
    simulatedPnls = params.basePnls.map((x) => {
      const centered = (x - rawMean) * totalVolScale;
      return round2(centered + params.meanShiftUsd);
    });
  } else if (params.methodology === 'parametric') {
    const rand = createSeededPrng(42071 + params.confidenceLevel * 13);
    simulatedPnls = [];
    for (let i = 0; i < 400; i++) {
      // Box-Muller normal sample
      const u1 = Math.max(1e-6, rand());
      const u2 = rand();
      const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
      simulatedPnls.push(round2(params.meanShiftUsd + z * rawStd * totalVolScale));
    }
  } else {
    // Monte Carlo bootstrap + fat-tail Student-t-like jump mixture
    const rand = createSeededPrng(99103 + Math.round(params.volMult * 100));
    simulatedPnls = [];
    for (let i = 0; i < 600; i++) {
      const idx = Math.floor(rand() * n);
      const baseSample = params.basePnls[idx] ?? 0;
      const tailJump = rand() < 0.08 ? -rawStd * (1.2 + rand() * 1.4) : 0;
      const val = (baseSample - rawMean) * totalVolScale + tailJump * clamp(params.volMult, 0.5, 3.0) + params.meanShiftUsd;
      simulatedPnls.push(round2(val));
    }
  }

  const sortedAsc = [...simulatedPnls].sort((a, b) => a - b);
  const alpha = 1 - params.confidenceLevel / 100;
  const cutoffIdx = Math.max(0, Math.min(sortedAsc.length - 1, Math.floor(alpha * sortedAsc.length)));

  let varUsd: number;
  let cvarUsd: number;

  if (params.methodology === 'parametric') {
    const z = CONFIDENCE_Z_SCORE[params.confidenceLevel];
    const scaledStd = rawStd * totalVolScale;
    varUsd = Math.max(0, -(params.meanShiftUsd - z * scaledStd));
    // Closed-form Normal Expected Shortfall: sigma * phi(z) / alpha
    const phiZ = Math.exp(-0.5 * z * z) / Math.sqrt(2 * Math.PI);
    cvarUsd = Math.max(varUsd, -(params.meanShiftUsd - scaledStd * (phiZ / alpha)));
  } else {
    const quantilePnl = sortedAsc[cutoffIdx] ?? 0;
    varUsd = Math.max(0, -quantilePnl);
    const tailSlice = sortedAsc.slice(0, Math.max(1, cutoffIdx + 1));
    const avgTail = tailSlice.reduce((s, x) => s + x, 0) / tailSlice.length;
    cvarUsd = Math.max(varUsd, -avgTail);
  }

  return {
    simulatedPnls,
    varUsd: round2(varUsd),
    cvarUsd: round2(cvarUsd),
    stdDevUsd: round2(rawStd * totalVolScale),
    meanUsd: round2(rawMean),
  };
}

function buildHistogramBins(
  samples: readonly number[],
  varUsd: number,
  cvarUsd: number,
  binCount = 16
): ReturnDistributionBin[] {
  if (samples.length === 0) return [];
  const minVal = Math.min(...samples, -cvarUsd * 1.15);
  const maxVal = Math.max(...samples, Math.abs(minVal) * 0.6, 0.25);
  const span = Math.max(0.2, maxVal - minVal);
  const step = span / binCount;

  const bins: ReturnDistributionBin[] = [];
  for (let i = 0; i < binCount; i++) {
    const lo = minVal + i * step;
    const hi = lo + step;
    const mid = (lo + hi) / 2;
    const label = `${mid < 0 ? '-$' : '+$'}${Math.abs(mid).toFixed(2)}`;
    bins.push({
      label,
      minUsd: round2(lo),
      maxUsd: round2(hi),
      midpointUsd: round2(mid),
      count: 0,
      isTailBeyondVar: mid <= -varUsd + 0.001,
      isTailBeyondCvar: mid <= -cvarUsd + 0.001,
    });
  }

  for (const s of samples) {
    const idx = Math.max(0, Math.min(binCount - 1, Math.floor((s - minVal) / step)));
    bins[idx].count += 1;
  }

  return bins;
}

function evaluateSingleScenario(params: {
  equityUsd: number;
  stopFloorUsd: number;
  positions: readonly LedgerOpenPosition[];
  basePnls: readonly number[];
  avgLossPerTradeUsd: number;
  confidenceLevel: VarConfidenceLevel;
  horizon: VarHorizonId;
  methodology: VarMethodology;
  scenario: StressScenarioConfig;
  isHypothetical: boolean;
}): {
  stressedEquityUsd: number;
  stressedPnlUsd: number;
  stressedBufferUsd: number;
  varUsd: number;
  cvarUsd: number;
  status: BufferHealthStatus;
  simulatedPnls: number[];
  positionAttribution: PositionRiskAttributionRow[];
} {
  const {
    equityUsd,
    stopFloorUsd,
    positions,
    basePnls,
    avgLossPerTradeUsd,
    confidenceLevel,
    horizon,
    methodology,
    scenario,
    isHypothetical,
  } = params;

  const effectiveShockCents = scenario.priceShockCents - Math.abs(scenario.spreadHaircutCents);
  let totalMarkImpactUsd = 0;
  let totalBinaryMaxLossUsd = 0;

  const rawRows = positions.map((pos) => {
    const stressedMarkCents = clamp(Math.round(pos.currentMarkCents + effectiveShockCents), 1, 99);
    const markValueUsd = round2((pos.qty * pos.currentMarkCents) / 100);
    const stressedMarkValueUsd = round2((pos.qty * stressedMarkCents) / 100);
    const stressedPnlUsd = round2(stressedMarkValueUsd - markValueUsd);
    const binaryMaxLossUsd = round2((pos.qty * pos.avgEntryCents) / 100);
    totalMarkImpactUsd += stressedPnlUsd;
    totalBinaryMaxLossUsd += binaryMaxLossUsd;
    return {
      pos,
      stressedMarkCents,
      markValueUsd,
      stressedPnlUsd,
      binaryMaxLossUsd,
    };
  });

  const streakLossUsd = round2(Math.max(0, scenario.adverseLossStreak) * avgLossPerTradeUsd);
  const stressedPnlUsd = round2(totalMarkImpactUsd - streakLossUsd);
  const stressedEquityUsd = round2(Math.max(0, equityUsd + stressedPnlUsd));
  const stressedBufferUsd = round2(stressedEquityUsd - stopFloorUsd);

  const exposureScale =
    positions.length > 0
      ? clamp(Math.max(0.65, totalBinaryMaxLossUsd / Math.max(0.5, avgLossPerTradeUsd)), 0.65, 4.5)
      : clamp(Math.max(0.75, equityUsd / 2.5), 0.75, 4.0);

  const tail = computeHistoricalAndTailMetrics({
    basePnls,
    confidenceLevel,
    horizon,
    methodology,
    volMult: scenario.volatilityMultiplier,
    correlationSpike: scenario.correlationSpike,
    exposureScale,
    meanShiftUsd: round2(stressedPnlUsd * 0.35),
  });

  // Cap VaR & CVaR at effective equity (binary contracts have zero margin debt / cannot lose more than equity)
  const boundedVarUsd = round2(Math.min(equityUsd, tail.varUsd));
  const boundedCvarUsd = round2(Math.min(equityUsd, Math.max(boundedVarUsd, tail.cvarUsd)));

  const status = classifyBufferHealth(stressedEquityUsd, stopFloorUsd, equityUsd);

  const totalRiskWeight = rawRows.reduce((s, r) => s + Math.max(0.01, r.binaryMaxLossUsd), 0);
  const positionAttribution: PositionRiskAttributionRow[] = rawRows.map((r) => {
    const share = totalRiskWeight > 0 ? r.binaryMaxLossUsd / totalRiskWeight : 0;
    return {
      id: r.pos.id,
      ticker: r.pos.ticker,
      series: r.pos.seriesTicker || r.pos.ticker.split('-')[0],
      side: r.pos.side,
      qty: r.pos.qty,
      entryCents: r.pos.avgEntryCents,
      currentMarkCents: r.pos.currentMarkCents,
      stressedMarkCents: r.stressedMarkCents,
      markValueUsd: r.markValueUsd,
      binaryMaxLossUsd: r.binaryMaxLossUsd,
      stressedPnlUsd: r.stressedPnlUsd,
      varContributionUsd: round2(boundedVarUsd * share),
      shareOfRiskPct: round2(share * 100),
      isHypothetical,
    };
  });

  return {
    stressedEquityUsd,
    stressedPnlUsd,
    stressedBufferUsd,
    varUsd: boundedVarUsd,
    cvarUsd: boundedCvarUsd,
    status,
    simulatedPnls: tail.simulatedPnls,
    positionAttribution,
  };
}

export function computeRiskStressReport(input: RiskStressInput): RiskStressReport {
  const safeFloor = round2(clamp(input.stopFloorUsd, 0.1, 100000));
  const safeCash = round2(Math.max(0, Number.isFinite(input.cashUsd) ? input.cashUsd : 0));
  const useSample = input.openPositions.length === 0 && Boolean(input.useSamplePositionsWhenFlat);
  const activePositions: readonly LedgerOpenPosition[] = useSample
    ? SAMPLE_STRESS_POSITIONS
    : input.openPositions;

  const openMarkValueUsd = round2(
    activePositions.reduce((s, p) => s + (p.qty * p.currentMarkCents) / 100, 0)
  );
  const binaryMaxLossUsd = round2(
    activePositions.reduce((s, p) => s + (p.qty * p.avgEntryCents) / 100, 0)
  );

  // If simulating sample positions on a flat wallet, add their mark value to equity so ratios stay realistic
  const rawEquity = Math.max(0, Number.isFinite(input.equityUsd) ? input.equityUsd : 0);
  const effectiveEquityUsd = round2(
    useSample ? Math.max(rawEquity, safeCash + openMarkValueUsd) : Math.max(rawEquity, safeCash)
  );

  const basePnls = extractHistoricalTradePnls(input.settledTrades);
  const negativePnls = basePnls.filter((x) => x < 0).map((x) => Math.abs(x));
  const avgLossPerTradeUsd = round2(
    negativePnls.length > 0
      ? clamp(
          negativePnls.reduce((s, x) => s + x, 0) / negativePnls.length,
          0.15,
          Math.max(0.5, effectiveEquityUsd * 0.6)
        )
      : 0.48
  );

  // Historical peak-to-trough max drawdown from settled sequence
  let cumulative = 0;
  let peak = 0;
  let maxDd = 0;
  for (const pnl of basePnls) {
    cumulative += pnl;
    if (cumulative > peak) peak = cumulative;
    const dd = peak - cumulative;
    if (dd > maxDd) maxDd = dd;
  }

  const meanPnl = basePnls.reduce((s, x) => s + x, 0) / Math.max(1, basePnls.length);
  const variancePnl =
    basePnls.reduce((s, x) => s + (x - meanPnl) * (x - meanPnl), 0) / Math.max(1, basePnls.length);
  const stdPnl = Math.max(0.05, Math.sqrt(variancePnl));
  const sharpeProxy = round2(clamp((meanPnl / stdPnl) * Math.sqrt(Math.min(36, basePnls.length)), -5, 5));
  const annualizedVolPct = round2(
    clamp((stdPnl / Math.max(1, effectiveEquityUsd)) * Math.sqrt(96) * 100, 1, 350)
  );

  const activeEval = evaluateSingleScenario({
    equityUsd: effectiveEquityUsd,
    stopFloorUsd: safeFloor,
    positions: activePositions,
    basePnls,
    avgLossPerTradeUsd,
    confidenceLevel: input.confidenceLevel,
    horizon: input.horizon,
    methodology: input.methodology,
    scenario: input.scenario,
    isHypothetical: useSample,
  });

  const baselineBufferUsd = round2(effectiveEquityUsd - safeFloor);
  const bufferUtilizationPct =
    baselineBufferUsd > 0
      ? round2(clamp(((baselineBufferUsd - activeEval.stressedBufferUsd) / baselineBufferUsd) * 100, 0, 100))
      : 100;

  const lossesToFloorBreach =
    activeEval.stressedBufferUsd <= 0
      ? 0
      : Math.max(0, Math.floor(activeEval.stressedBufferUsd / Math.max(0.05, avgLossPerTradeUsd)));

  const totalOpenContracts = activePositions.reduce((s, p) => s + p.qty, 0);
  const adverseCentsToBreach =
    totalOpenContracts > 0 && baselineBufferUsd > 0
      ? Math.max(0, Math.round((baselineBufferUsd * 100) / totalOpenContracts))
      : null;

  // Build 9-step Liquidation Buffer Runway trajectory (0 to 8 adverse shocks / -5c per step)
  const runwaySeries: BufferRunwayPoint[] = [];
  for (let step = 0; step <= 8; step++) {
    const shockCents = step * -5;
    const perStepLossUsd =
      totalOpenContracts > 0
        ? (totalOpenContracts * Math.abs(shockCents)) / 100
        : step * (avgLossPerTradeUsd * 0.55);
    const baselineEq = round2(Math.max(0, effectiveEquityUsd - perStepLossUsd));
    const stressedStepLoss =
      perStepLossUsd * clamp(input.scenario.volatilityMultiplier, 0.5, 3.0) +
      Math.max(0, -activeEval.stressedPnlUsd) * (step === 0 ? 1 : 0.65);
    const stressedEq = round2(Math.max(0, effectiveEquityUsd - stressedStepLoss));
    runwaySeries.push({
      stepLabel: totalOpenContracts > 0 ? `${shockCents}¢` : `-${step}L`,
      stepIndex: step,
      adverseShockCents: shockCents,
      baselineEquityUsd: baselineEq,
      stressedEquityUsd: stressedEq,
      stopFloorUsd: safeFloor,
      bufferRemainingUsd: round2(stressedEq - safeFloor),
    });
  }

  const scenarioMatrix: ScenarioEvaluationRow[] = STRESS_SCENARIO_PRESETS.map((preset) => {
    const ev = evaluateSingleScenario({
      equityUsd: effectiveEquityUsd,
      stopFloorUsd: safeFloor,
      positions: activePositions,
      basePnls,
      avgLossPerTradeUsd,
      confidenceLevel: input.confidenceLevel,
      horizon: input.horizon,
      methodology: input.methodology,
      scenario: preset,
      isHypothetical: useSample,
    });
    const parts: string[] = [];
    if (preset.priceShockCents !== 0) parts.push(`${preset.priceShockCents}¢ mark`);
    if (preset.volatilityMultiplier !== 1) parts.push(`${preset.volatilityMultiplier.toFixed(1)}× vol`);
    if (preset.adverseLossStreak > 0) parts.push(`${preset.adverseLossStreak}L streak`);
    if (preset.spreadHaircutCents > 0) parts.push(`-${preset.spreadHaircutCents}¢ spread`);
    return {
      scenarioId: preset.id,
      name: preset.name,
      shockSummary: parts.length > 0 ? parts.join(' · ') : 'Unshocked baseline',
      projectedPnlUsd: ev.stressedPnlUsd,
      stressedEquityUsd: ev.stressedEquityUsd,
      bufferRemainingUsd: ev.stressedBufferUsd,
      varUsd: ev.varUsd,
      cvarUsd: ev.cvarUsd,
      status: ev.status,
    };
  });

  const distributionBins = buildHistogramBins(
    activeEval.simulatedPnls,
    activeEval.varUsd,
    activeEval.cvarUsd,
    16
  );

  return {
    effectiveEquityUsd,
    effectiveCashUsd: safeCash,
    stopFloorUsd: safeFloor,
    openMarkValueUsd,
    binaryMaxLossUsd,
    confidenceLevel: input.confidenceLevel,
    horizon: input.horizon,
    methodology: input.methodology,
    varUsd: activeEval.varUsd,
    varPctOfEquity:
      effectiveEquityUsd > 0 ? round2((activeEval.varUsd / effectiveEquityUsd) * 100) : 0,
    cvarUsd: activeEval.cvarUsd,
    cvarPctOfEquity:
      effectiveEquityUsd > 0 ? round2((activeEval.cvarUsd / effectiveEquityUsd) * 100) : 0,
    baselineBufferUsd,
    stressedEquityUsd: activeEval.stressedEquityUsd,
    stressedPnlUsd: activeEval.stressedPnlUsd,
    stressedBufferUsd: activeEval.stressedBufferUsd,
    bufferUtilizationPct,
    bufferStatus: activeEval.status,
    lossesToFloorBreach,
    adverseCentsToBreach,
    avgLossPerTradeUsd,
    historicalSampleSize: basePnls.length,
    annualizedVolPct,
    sharpeProxy,
    maxHistoricalDrawdownUsd: round2(maxDd),
    usingSamplePositions: useSample,
    distributionBins,
    runwaySeries,
    positionAttribution: activeEval.positionAttribution,
    scenarioMatrix,
  };
}

export function serializeRiskStressReportCsv(report: RiskStressReport): string {
  const lines: string[] = [
    'Scenario,Shock Profile,Projected P&L (USD),Stressed Equity (USD),Buffer Left (USD),VaR (USD),CVaR (USD),Floor Status',
  ];
  for (const row of report.scenarioMatrix) {
    lines.push(
      [
        `"${row.name.replace(/"/g, '""')}"`,
        `"${row.shockSummary.replace(/"/g, '""')}"`,
        row.projectedPnlUsd.toFixed(2),
        row.stressedEquityUsd.toFixed(2),
        row.bufferRemainingUsd.toFixed(2),
        row.varUsd.toFixed(2),
        row.cvarUsd.toFixed(2),
        row.status,
      ].join(',')
    );
  }
  return lines.join('\n') + '\n';
}
