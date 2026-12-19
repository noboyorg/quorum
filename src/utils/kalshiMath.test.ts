import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calcBinarySettlementPnl,
  calcKalshiFee,
  calcKalshiFeeCents,
  calcKalshiOrderCost,
  clampContractCents,
  computeBoundedMeanRevertingTickCents,
  computeCanonicalContractEdge,
  normalizeKalshiQuoteCents,
} from './kalshiMath';

test('calcKalshiFee matches exact parabolic ceil formula ceil(0.07 * count * p * (1 - p) * 100) / 100', () => {
  // 1 contract @ 50c: 0.07 * 1 * 0.5 * 0.5 * 100 = 1.75 -> ceil = 2c -> $0.02
  assert.equal(calcKalshiFeeCents(50, 1), 2);
  assert.equal(calcKalshiFee(50, 1), 0.02);

  // 10 contracts @ 50c: 0.07 * 10 * 0.25 * 100 = 17.5 -> ceil = 18c -> $0.18
  assert.equal(calcKalshiFeeCents(50, 10), 18);
  assert.equal(calcKalshiFee(50, 10), 0.18);

  // 1 contract @ 64c: 0.07 * 1 * 0.64 * 0.36 * 100 = 1.6128 -> ceil = 2c -> $0.02
  assert.equal(calcKalshiFeeCents(64, 1), 2);
  assert.equal(calcKalshiFee(64, 1), 0.02);

  // 25 contracts @ 40c: 0.07 * 25 * 0.4 * 0.6 * 100 = 42 -> 42c -> $0.42
  assert.equal(calcKalshiFeeCents(40, 25), 42);
  assert.equal(calcKalshiFee(40, 25), 0.42);

  // Settlement boundaries 0c and 100c carry $0 fee
  assert.equal(calcKalshiFee(0, 5), 0);
  assert.equal(calcKalshiFee(100, 5), 0);
  assert.equal(calcKalshiFee(50, 0), 0);
});

test('calcKalshiOrderCost combines contract cost and canonical fee cleanly', () => {
  const cost = calcKalshiOrderCost(52, 2);
  assert.equal(cost.priceCents, 52);
  assert.equal(cost.qty, 2);
  assert.equal(cost.contractCostUsd, 1.04);
  // 0.07 * 2 * 0.52 * 0.48 * 100 = 3.4944 -> ceil = 4c = $0.04
  assert.equal(cost.entryFeeUsd, 0.04);
  assert.equal(cost.totalCostUsd, 1.08);
});

test('calcBinarySettlementPnl enforces exact YES/NO binary win and loss math', () => {
  // 1 contract bought at 60c: fee = ceil(0.07 * 1 * 0.6 * 0.4 * 100)/100 = 0.02
  // Win (100c): (1 - 0.60) * 1 - 0.02 = +0.38
  assert.equal(
    calcBinarySettlementPnl({ entryPriceCents: 60, count: 1, outcomeWon: true }),
    0.38
  );
  // Loss (0c): -0.60 * 1 - 0.02 = -0.62
  assert.equal(
    calcBinarySettlementPnl({ entryPriceCents: 60, count: 1, outcomeWon: false }),
    -0.62
  );
  // Explicit 5 contracts bought at 48c winning -> fee = ceil(0.07*5*0.48*0.52*100)/100 = 0.09
  // Win = (1 - 0.48) * 5 - 0.09 = 2.60 - 0.09 = 2.51
  assert.equal(
    calcBinarySettlementPnl({ entryPriceCents: 48, count: 5, settlementCents: 100 }),
    2.51
  );
  // Explicit custom fee override
  assert.equal(
    calcBinarySettlementPnl({ entryPriceCents: 50, count: 1, settlementCents: 0, feeUsd: 0.02 }),
    -0.52
  );
});

test('clampContractCents strictly clamps invalid and boundary inputs to [1, 99]', () => {
  assert.equal(clampContractCents(-50), 1);
  assert.equal(clampContractCents(0), 1);
  assert.equal(clampContractCents(1), 1);
  assert.equal(clampContractCents(52.6), 53);
  assert.equal(clampContractCents(99), 99);
  assert.equal(clampContractCents(100), 99);
  assert.equal(clampContractCents(999), 99);
  assert.equal(clampContractCents(Number.NaN, 54), 54);
  assert.equal(clampContractCents(Number.POSITIVE_INFINITY, 999), 99);
  assert.equal(clampContractCents(Number.NaN, Number.NaN), 50);
});

test('normalizeKalshiQuoteCents enforces [1, 99], bid <= ask, dollar fractions, and YES+NO parity', () => {
  // Invalid extremes collapse strictly into [1, 99]
  const extremeLow = normalizeKalshiQuoteCents({
    yesBid: -50,
    yesAsk: 0,
    noBid: 100,
    noAsk: 250,
    lastPrice: 0,
  });
  assert.deepEqual(extremeLow, {
    yesBidCents: 1,
    yesAskCents: 1,
    noBidCents: 99,
    noAskCents: 99,
    lastPriceCents: 1,
  });

  // Inverted bids/asks are corrected to bid <= ask
  const inverted = normalizeKalshiQuoteCents({
    yesBid: 62,
    yesAsk: 58,
    noBid: 45,
    noAsk: 41,
  });
  assert.equal(inverted.yesBidCents, 58);
  assert.equal(inverted.yesAskCents, 62);
  assert.equal(inverted.noBidCents, 41);
  assert.equal(inverted.noAskCents, 45);
  assert.equal(inverted.lastPriceCents, 62);

  // Dollar fractions (0 < n < 1) convert cleanly to integer cents
  const dollars = normalizeKalshiQuoteCents({
    yesBid: 0.52,
    yesAsk: 0.54,
    lastPrice: 0.53,
  });
  assert.deepEqual(dollars, {
    yesBidCents: 52,
    yesAskCents: 54,
    noBidCents: 46,
    noAskCents: 48,
    lastPriceCents: 53,
  });

  // Missing fields fall back cleanly to valid complementary parity
  const fallback = normalizeKalshiQuoteCents({ fallbackYesAsk: Number.NaN });
  assert.deepEqual(fallback, {
    yesBidCents: 49,
    yesAskCents: 50,
    noBidCents: 50,
    noAskCents: 51,
    lastPriceCents: 50,
  });
});

test('computeCanonicalContractEdge clamps ask [1,99], fair [2,98], and computes net post-fee edge', () => {
  const std = computeCanonicalContractEdge({ askCents: 52, edgeOffsetCents: 5.5 });
  assert.equal(std.askCents, 52);
  assert.equal(std.fairValueCents, 57.5);
  assert.equal(std.feeCents, 2);
  // net = (57.5 - 52) - 2 = 3.5
  assert.equal(std.edgeCents, 3.5);

  const clampedHigh = computeCanonicalContractEdge({ askCents: 150, fairValueCents: 100 });
  assert.equal(clampedHigh.askCents, 99);
  assert.equal(clampedHigh.fairValueCents, 98);
  assert.equal(clampedHigh.feeCents, 1);
  assert.equal(clampedHigh.edgeCents, -2);

  const clampedLow = computeCanonicalContractEdge({ askCents: 0, fairValueCents: -10 });
  assert.equal(clampedLow.askCents, 1);
  assert.equal(clampedLow.fairValueCents, 2);
  assert.equal(clampedLow.feeCents, 1);
  assert.equal(clampedLow.edgeCents, 0);
});

test('computeBoundedMeanRevertingTickCents stays within ±1..±2c per step and mean-reverts cleanly', () => {
  let price = 52;
  const anchor = 52;
  for (let step = 0; step < 200; step += 1) {
    const next = computeBoundedMeanRevertingTickCents({
      currentCents: price,
      anchorCents: anchor,
      stepIndex: step,
      seedOffset: 1,
      maxDeviationCents: 6,
    });
    assert.ok(next >= 1 && next <= 99, `price out of [1,99]: ${next}`);
    assert.ok(Math.abs(next - price) <= 2, `step jump > 2c: ${price} -> ${next}`);
    assert.ok(Math.abs(next - anchor) <= 6, `runaway drift beyond maxDev: ${next}`);
    price = next;
  }

  // Recovering from extreme boundary inputs (0c, 1c, 99c, 100c, NaN) pulls smoothly back toward anchor
  for (const start of [0, 1, 99, 100, Number.NaN, -50, 999]) {
    let p = start;
    for (let step = 0; step < 30; step += 1) {
      const next = computeBoundedMeanRevertingTickCents({
        currentCents: p,
        anchorCents: 50,
        stepIndex: step,
        seedOffset: 2,
        maxDeviationCents: 6,
      });
      assert.ok(next >= 1 && next <= 99, `extreme recovery out of [1,99]: ${next}`);
      p = next;
    }
    assert.ok(
      Math.abs(p - 50) <= 6,
      `extreme start ${start} did not mean-revert within ±6c of 50 (ended at ${p})`
    );
  }
});
