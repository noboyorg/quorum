import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeSettlementGlowIntensity,
  detectTradeSettlementPulse,
  formatSettlementDeltaLabel,
  formatSignedPnlUsd,
  resolveSettlementTone,
} from './pnlSettlementPulse';

test('ignores initial mount snapshot even if a ledger pulse exists', () => {
  const result = detectTradeSettlementPulse(null, {
    lastLedgerPulse: {
      id: 'pulse-1',
      kind: 'win',
      ticker: 'KXBTC15M',
      amountUsd: 1.25,
      ts: 1000,
    },
    settledTotalTrades: 391,
    settledRealizedPnlUsd: 37.1,
    nowTs: 1000,
  });

  assert.equal(result.pulse, null);
  assert.equal(result.nextSnapshot.lastPulseId, 'pulse-1');
  assert.equal(result.nextSnapshot.settledTotalTrades, 391);
});

test('emits win pulse on explicit win settlement pulse', () => {
  const prev = {
    lastPulseId: 'pulse-0',
    settledTotalTrades: 391,
    settledRealizedPnlUsd: 37.1,
  };
  const result = detectTradeSettlementPulse(prev, {
    lastLedgerPulse: {
      id: 'pulse-2',
      kind: 'win',
      ticker: 'KXBTC15M',
      side: 'YES',
      amountUsd: 0.84,
      ts: 2000,
    },
    settledTotalTrades: 392,
    settledRealizedPnlUsd: 37.94,
    nowTs: 2000,
  });

  assert.ok(result.pulse);
  assert.equal(result.pulse.id, 'pulse-2');
  assert.equal(result.pulse.tone, 'win');
  assert.equal(result.pulse.deltaUsd, 0.84);
  assert.equal(result.pulse.ticker, 'KXBTC15M');
  assert.equal(result.pulse.side, 'YES');
  assert.ok(result.pulse.intensity >= 0.35 && result.pulse.intensity <= 1);
});

test('emits loss pulse on explicit loss settlement pulse', () => {
  const prev = {
    lastPulseId: 'pulse-2',
    settledTotalTrades: 392,
    settledRealizedPnlUsd: 37.94,
  };
  const result = detectTradeSettlementPulse(prev, {
    lastLedgerPulse: {
      id: 'pulse-3',
      kind: 'loss',
      ticker: 'KXETH15M',
      side: 'NO',
      amountUsd: -1.42,
      ts: 3000,
    },
    settledTotalTrades: 393,
    settledRealizedPnlUsd: 36.52,
    nowTs: 3000,
  });

  assert.ok(result.pulse);
  assert.equal(result.pulse.tone, 'loss');
  assert.equal(result.pulse.deltaUsd, -1.42);
  assert.equal(result.pulse.ticker, 'KXETH15M');
});

test('ignores order, tick, reset, and duplicate pulse ids', () => {
  const prev = {
    lastPulseId: 'pulse-1',
    settledTotalTrades: 391,
    settledRealizedPnlUsd: 37.1,
  };

  for (const kind of ['order', 'tick', 'reset'] as const) {
    const res = detectTradeSettlementPulse(prev, {
      lastLedgerPulse: {
        id: `pulse-${kind}`,
        kind,
        ticker: 'KXSOL15M',
        amountUsd: 0.5,
        ts: 4000,
      },
      settledTotalTrades: 391,
      settledRealizedPnlUsd: 37.1,
      nowTs: 4000,
    });
    assert.equal(res.pulse, null, `Expected no pulse for kind=${kind}`);
  }

  const dup = detectTradeSettlementPulse(prev, {
    lastLedgerPulse: {
      id: 'pulse-1',
      kind: 'win',
      ticker: 'KXBTC15M',
      amountUsd: 0.5,
      ts: 4500,
    },
    settledTotalTrades: 391,
    settledRealizedPnlUsd: 37.6,
    nowTs: 4500,
  });
  assert.equal(dup.pulse, null);
});

test('detects live sync settlement when settledTotalTrades increases without local pulse', () => {
  const prev = {
    lastPulseId: null,
    settledTotalTrades: 391,
    settledRealizedPnlUsd: 37.1,
  };

  const winSync = detectTradeSettlementPulse(prev, {
    lastLedgerPulse: null,
    settledTotalTrades: 392,
    settledRealizedPnlUsd: 38.25,
    nowTs: 5000,
  });
  assert.ok(winSync.pulse);
  assert.equal(winSync.pulse.tone, 'win');
  assert.equal(winSync.pulse.deltaUsd, 1.15);

  const lossSync = detectTradeSettlementPulse(winSync.nextSnapshot, {
    lastLedgerPulse: null,
    settledTotalTrades: 393,
    settledRealizedPnlUsd: 36.1,
    nowTs: 6000,
  });
  assert.ok(lossSync.pulse);
  assert.equal(lossSync.pulse.tone, 'loss');
  assert.equal(lossSync.pulse.deltaUsd, -2.15);
});

test('does not emit sync settlement pulse on reset pulse even if count shifts', () => {
  const prev = {
    lastPulseId: 'pulse-1',
    settledTotalTrades: 390,
    settledRealizedPnlUsd: 30,
  };
  const res = detectTradeSettlementPulse(prev, {
    lastLedgerPulse: {
      id: 'pulse-reset',
      kind: 'reset',
      ticker: 'LEDGER',
      amountUsd: 100,
      ts: 7000,
    },
    settledTotalTrades: 391,
    settledRealizedPnlUsd: 37.1,
    nowTs: 7000,
  });
  assert.equal(res.pulse, null);
});

test('scales glow intensity monotonically and stays clamped', () => {
  const zero = computeSettlementGlowIntensity(0);
  const small = computeSettlementGlowIntensity(0.25);
  const medium = computeSettlementGlowIntensity(2.5);
  const large = computeSettlementGlowIntensity(25);
  assert.ok(zero >= 0.35 && zero <= 1);
  assert.ok(small < medium);
  assert.ok(medium < large);
  assert.equal(large, 1);
});

test('formats signed PnL and settlement deltas cleanly including non-finite values', () => {
  assert.equal(formatSignedPnlUsd(37.1), '+$37.10');
  assert.equal(formatSignedPnlUsd(-12.5), '-$12.50');
  assert.equal(formatSignedPnlUsd(1234.5), '+$1,234.50');
  assert.equal(formatSignedPnlUsd(Number.NaN), '+$0.00');
  assert.equal(formatSettlementDeltaLabel(0.42), '+$0.42');
  assert.equal(formatSettlementDeltaLabel(-0.69), '-$0.69');
  assert.equal(formatSettlementDeltaLabel(0.001), '$0.00');
  assert.equal(resolveSettlementTone(-0.01), 'loss');
  assert.equal(resolveSettlementTone(0), 'win');
});
