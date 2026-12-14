import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calcBinarySettlementPnl,
  calcKalshiFee,
  calcKalshiFeeCents,
  calcKalshiOrderCost,
  computeBoundedMeanRevertingTickCents,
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
});
