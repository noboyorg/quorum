import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SAMPLE_STRESS_POSITIONS,
  STRESS_SCENARIO_PRESETS,
  classifyBufferHealth,
  computeRiskStressReport,
  serializeRiskStressReportCsv,
} from './riskStressEngine';
import type { SettledJournalTradeRow } from './telemetryHelpers';

const SAMPLE_JOURNAL: SettledJournalTradeRow[] = [
  { ticker: 'KXBTC15M-1', side: 'YES', price_cents: 55, outcome: 'win', pnl: 0.43 },
  { ticker: 'KXBTC15M-2', side: 'YES', price_cents: 60, outcome: 'loss', pnl: -0.62 },
  { ticker: 'KXETH15M-3', side: 'NO', price_cents: 48, outcome: 'win', pnl: 0.50 },
  { ticker: 'KXSOL15M-4', side: 'YES', price_cents: 52, outcome: 'loss', pnl: -0.54 },
  { ticker: 'KXBTC15M-5', side: 'YES', price_cents: 45, outcome: 'win', pnl: 0.53 },
  { ticker: 'KXETH15M-6', side: 'NO', price_cents: 62, outcome: 'loss', pnl: -0.40 },
  { ticker: 'KXDOGE15M-7', side: 'YES', price_cents: 50, outcome: 'win', pnl: 0.48 },
  { ticker: 'KXXRP15M-8', side: 'YES', price_cents: 64, outcome: 'loss', pnl: -0.66 },
  { ticker: 'KXBTC15M-9', side: 'YES', price_cents: 49, outcome: 'win', pnl: 0.49 },
  { ticker: 'KXETH15M-10', side: 'YES', price_cents: 58, outcome: 'loss', pnl: -0.60 },
];

test('computeRiskStressReport produces bounded VaR <= CVaR <= equity and valid confidence ordering', () => {
  const baseline = STRESS_SCENARIO_PRESETS[0];
  const r90 = computeRiskStressReport({
    equityUsd: 10,
    cashUsd: 7.94,
    stopFloorUsd: 0.5,
    openPositions: SAMPLE_STRESS_POSITIONS,
    settledTrades: SAMPLE_JOURNAL,
    confidenceLevel: 90,
    horizon: '24h',
    methodology: 'parametric',
    scenario: baseline,
  });
  const r99 = computeRiskStressReport({
    equityUsd: 10,
    cashUsd: 7.94,
    stopFloorUsd: 0.5,
    openPositions: SAMPLE_STRESS_POSITIONS,
    settledTrades: SAMPLE_JOURNAL,
    confidenceLevel: 99,
    horizon: '24h',
    methodology: 'parametric',
    scenario: baseline,
  });

  assert.ok(r90.varUsd >= 0 && r90.varUsd <= r90.cvarUsd && r90.cvarUsd <= r90.effectiveEquityUsd);
  assert.ok(r99.varUsd >= r90.varUsd, '99% VaR must be >= 90% VaR');
  assert.ok(r99.cvarUsd >= r99.varUsd, 'CVaR must be >= VaR');
  assert.equal(r99.scenarioMatrix.length, STRESS_SCENARIO_PRESETS.length);
  assert.equal(r99.runwaySeries.length, 9);
  assert.equal(r99.distributionBins.length, 16);
});

test('severe stress scenarios reduce buffer and trigger BREACHED status when equity falls below stop floor', () => {
  const breachPreset = STRESS_SCENARIO_PRESETS.find((s) => s.id === 'floor_breach_tail')!;
  const report = computeRiskStressReport({
    equityUsd: 2.01,
    cashUsd: 0.95,
    stopFloorUsd: 0.5,
    openPositions: SAMPLE_STRESS_POSITIONS,
    settledTrades: SAMPLE_JOURNAL,
    confidenceLevel: 95,
    horizon: '1h',
    methodology: 'historical',
    scenario: breachPreset,
  });

  assert.ok(report.stressedPnlUsd < 0);
  assert.ok(report.stressedEquityUsd < report.effectiveEquityUsd);
  assert.equal(report.bufferStatus, 'BREACHED');
  assert.equal(report.lossesToFloorBreach, 0);
});

test('position attribution sums to 100% risk share and supports sample stress book on flat account', () => {
  const baseline = STRESS_SCENARIO_PRESETS[0];
  const flatReport = computeRiskStressReport({
    equityUsd: 2.01,
    cashUsd: 2.01,
    stopFloorUsd: 0.5,
    openPositions: [],
    settledTrades: SAMPLE_JOURNAL,
    confidenceLevel: 95,
    horizon: '15m',
    methodology: 'monte_carlo',
    scenario: baseline,
    useSamplePositionsWhenFlat: false,
  });
  assert.equal(flatReport.positionAttribution.length, 0);
  assert.equal(flatReport.usingSamplePositions, false);

  const sampleReport = computeRiskStressReport({
    equityUsd: 2.01,
    cashUsd: 2.01,
    stopFloorUsd: 0.5,
    openPositions: [],
    settledTrades: SAMPLE_JOURNAL,
    confidenceLevel: 95,
    horizon: '15m',
    methodology: 'monte_carlo',
    scenario: baseline,
    useSamplePositionsWhenFlat: true,
  });
  assert.equal(sampleReport.usingSamplePositions, true);
  assert.equal(sampleReport.positionAttribution.length, SAMPLE_STRESS_POSITIONS.length);
  const totalShare = sampleReport.positionAttribution.reduce((s, r) => s + r.shareOfRiskPct, 0);
  assert.ok(Math.abs(totalShare - 100) <= 0.2, `Expected share ~100%, got ${totalShare}`);
});

test('classifyBufferHealth and CSV export handle edge cases cleanly', () => {
  assert.equal(classifyBufferHealth(0.45, 0.5, 2.01), 'BREACHED');
  assert.equal(classifyBufferHealth(0.65, 0.5, 2.01), 'CRITICAL');
  assert.equal(classifyBufferHealth(1.2, 0.5, 2.01), 'CAUTION');
  assert.equal(classifyBufferHealth(2.0, 0.5, 2.01), 'SAFE');

  const report = computeRiskStressReport({
    equityUsd: 5.0,
    cashUsd: 5.0,
    stopFloorUsd: 0.5,
    openPositions: [],
    settledTrades: SAMPLE_JOURNAL,
    confidenceLevel: 95,
    horizon: '24h',
    methodology: 'historical',
    scenario: STRESS_SCENARIO_PRESETS[0],
  });
  const csv = serializeRiskStressReportCsv(report);
  assert.ok(csv.startsWith('Scenario,Shock Profile,Projected P&L (USD)'));
  assert.ok(csv.includes('Baseline Live'));
  assert.ok(csv.includes('Stop-Floor Tail Test'));
});
