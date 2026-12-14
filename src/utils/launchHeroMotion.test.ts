import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LAUNCH_HERO_MOTION_TIMINGS,
  RIBBON_CARD_COUNT,
  buildLaunchHeroFloatingCards,
  buildRibbonCards,
  getLaunchHeroExitStyle,
  getSplineStageRevealStyle,
  scheduleAfterAnimationFrames,
} from './launchHeroMotion';

test('buildRibbonCards caps to 5 unique 15m crypto cards and deduplicates live tickers by series', () => {
  const defaultCards = buildRibbonCards();
  assert.equal(defaultCards.length, RIBBON_CARD_COUNT);
  assert.equal(RIBBON_CARD_COUNT, 5);
  assert.deepEqual(
    defaultCards.map((c) => c.ticker),
    ['KXBTC15M', 'KXETH15M', 'KXSOL15M', 'KXDOGE15M', 'KXXRP15M']
  );

  const customCards = buildRibbonCards(
    [
      { ticker: 'KXBTC15M-LIVE1', priceCents: 64, edgeCents: 6.2 },
      { ticker: 'KXBTC15M-DUP', priceCents: 73, edgeCents: 5.1 },
      { ticker: 'KXETH15M-LIVE', priceCents: 52, edgeCents: 4.8 },
    ],
    12
  );
  assert.equal(customCards.length, 5);
  assert.equal(customCards[0].ticker, 'KXBTC15M-LIVE1');
  assert.equal(customCards[1].ticker, 'KXETH15M-LIVE');
  // Ensure no duplicate BTC/ETH series cards exist
  const baseSeries = customCards.map((c) => c.ticker.split('-')[0]);
  assert.equal(new Set(baseSeries).size, 5);
});

test('buildRibbonCards syncs canonical Signals YES/NO ask price and flags qualified vs subthreshold vs out-of-band chips', () => {
  const cards = buildRibbonCards([
    // Qualified YES inside 25c-68c with >= +3.5c edge
    { ticker: 'KXBTC15M', priceCents: 62, yesAskCents: 62, noAskCents: 38, edgeCents: 4.2, side: 'YES' },
    // Qualified NO (yesAsk < 50 -> NO ask is 64c, inside 25c-68c, >= +3.5c)
    { ticker: 'KXETH15M', priceCents: 36, yesAskCents: 36, noAskCents: 64, edgeCents: 3.5 },
    // Sub-threshold edge (< +3.5c) inside 25c-68c -> muted slate
    { ticker: 'KXSOL15M', priceCents: 55, yesAskCents: 55, noAskCents: 45, edgeCents: 2.8, side: 'YES' },
    // Out-of-band price (> 68c) even with high edge -> muted amber
    { ticker: 'KXDOGE15M', priceCents: 74, yesAskCents: 74, noAskCents: 26, edgeCents: 5.1, side: 'YES' },
    // Out-of-band low price (< 25c) -> muted amber
    { ticker: 'KXXRP15M', priceCents: 21, side: 'NO', edgeCents: 4.5 },
  ]);

  assert.equal(cards[0].side, 'YES');
  assert.equal(cards[0].priceCents, 62);
  assert.equal(cards[0].qualifies, true);
  assert.equal(cards[0].edgeTone, 'qualified');

  assert.equal(cards[1].side, 'NO');
  assert.equal(cards[1].priceCents, 64);
  assert.equal(cards[1].qualifies, true);
  assert.equal(cards[1].edgeTone, 'qualified');

  assert.equal(cards[2].qualifies, false);
  assert.equal(cards[2].inPriceBand, true);
  assert.equal(cards[2].meetsEdgeGate, false);
  assert.equal(cards[2].edgeTone, 'subthreshold');

  assert.equal(cards[3].qualifies, false);
  assert.equal(cards[3].inPriceBand, false);
  assert.equal(cards[3].edgeTone, 'out_of_band');

  assert.equal(cards[4].qualifies, false);
  assert.equal(cards[4].inPriceBand, false);
  assert.equal(cards[4].edgeTone, 'out_of_band');
});

test('buildLaunchHeroFloatingCards frames 3 cards on left margin and 2 on right margin without vertical overlap', () => {
  const slots = buildLaunchHeroFloatingCards();
  assert.equal(slots.length, 5);

  const left = slots.filter((s) => s.column === 'left').sort((a, b) => a.topPct - b.topPct);
  const right = slots.filter((s) => s.column === 'right').sort((a, b) => a.topPct - b.topPct);

  assert.equal(left.length, 3);
  assert.equal(right.length, 2);

  for (const col of [left, right]) {
    for (let i = 0; i < col.length; i++) {
      assert.ok(col[i].insetPct <= 8, 'card stays cleanly on outer margin away from center 3D robot');
      assert.ok(col[i].topPct >= 14 && col[i].topPct <= 78, 'card clears top header and bottom dock');
      if (i > 0) {
        assert.ok(
          col[i].topPct - col[i - 1].topPct >= 16,
          `vertical separation too tight: ${col[i].topPct - col[i - 1].topPct}%`
        );
      }
    }
  }
});

test('getSplineStageRevealStyle uses GPU-only opacity/transform easing without blur', () => {
  const hidden = getSplineStageRevealStyle(false);
  assert.equal(hidden.opacity, 0);
  assert.equal(hidden.transform, 'scale(0.97)');
  assert.match(hidden.transition, /opacity 750ms cubic-bezier\(0\.16, 1, 0\.3, 1\)/);
  assert.match(hidden.transition, /transform 900ms cubic-bezier\(0\.16, 1, 0\.3, 1\)/);
  assert.equal(hidden.transition.includes('filter'), false);

  const visible = getSplineStageRevealStyle(true);
  assert.equal(visible.opacity, 1);
  assert.equal(visible.transform, 'scale(1)');
});

test('getLaunchHeroExitStyle disables pointer events and scales out in 320ms on GPU only', () => {
  const idle = getLaunchHeroExitStyle(false);
  assert.equal(idle.opacity, 1);
  assert.equal(idle.transform, 'scale(1)');
  assert.equal(idle.pointerEvents, 'auto');

  const exiting = getLaunchHeroExitStyle(true);
  assert.equal(exiting.opacity, 0);
  assert.equal(exiting.transform, 'scale(1.035)');
  assert.equal(exiting.pointerEvents, 'none');
  assert.equal(exiting.willChange, 'transform, opacity');
  assert.match(exiting.transition, /320ms cubic-bezier\(0\.22, 1, 0\.36, 1\)/);
  assert.equal(exiting.transition.includes('filter'), false);
});

test('scheduleAfterAnimationFrames waits exact N frames and supports cancellation', () => {
  const queue: { id: number; cb: FrameRequestCallback }[] = [];
  let nextId = 1;
  const mockRaf = (cb: FrameRequestCallback) => {
    const id = nextId++;
    queue.push({ id, cb });
    return id;
  };
  const mockCancel = (id: number) => {
    const idx = queue.findIndex((item) => item.id === id);
    if (idx !== -1) queue.splice(idx, 1);
  };

  let readyCount = 0;
  scheduleAfterAnimationFrames(
    LAUNCH_HERO_MOTION_TIMINGS.splineSettleFrames,
    () => {
      readyCount += 1;
    },
    mockRaf,
    mockCancel
  );

  assert.equal(readyCount, 0);
  assert.equal(queue.length, 1);

  // Frame 1 executes -> schedules Frame 2, still not ready
  queue.shift()!.cb(16);
  assert.equal(readyCount, 0);
  assert.equal(queue.length, 1);

  // Frame 2 executes -> flips ready
  queue.shift()!.cb(32);
  assert.equal(readyCount, 1);
  assert.equal(queue.length, 0);

  // Cancellation before frame 2 prevents callback
  let cancelledReady = 0;
  const cancel = scheduleAfterAnimationFrames(
    2,
    () => {
      cancelledReady += 1;
    },
    mockRaf,
    mockCancel
  );
  queue.shift()!.cb(48);
  cancel();
  assert.equal(queue.length, 0);
  assert.equal(cancelledReady, 0);
});

test('computeIdleRobotChoreographyFrame drives 15s market inspection, 35s zero-G figure-8 patrol, and 60s curious lean-in', async () => {
  const {
    LAUNCH_HERO_IDLE_THRESHOLDS_MS,
    computeIdleRobotChoreographyFrame,
    formatRobotChoreographyTransform,
  } = await import('./launchHeroMotion');

  assert.equal(LAUNCH_HERO_IDLE_THRESHOLDS_MS.marketInspectionMs, 15_000);
  assert.equal(LAUNCH_HERO_IDLE_THRESHOLDS_MS.zeroGPatrolMs, 35_000);
  assert.equal(LAUNCH_HERO_IDLE_THRESHOLDS_MS.curiousLeanInMs, 60_000);

  // Stage 0 (awake): strictly neutral
  const awake = computeIdleRobotChoreographyFrame(0, 5);
  assert.equal(awake.tx, 0);
  assert.equal(awake.ty, 0);
  assert.equal(awake.rotDeg, 0);
  assert.equal(awake.scale, 1);
  assert.equal(awake.visorGlow, false);
  assert.equal(formatRobotChoreographyTransform(awake), 'translate3d(0.00px, 0.00px, 0px) rotate(0.00deg) scale(1.0000)');

  // Stage 1 (15s): scans left -> right -> QUORUM wordmark -> locks back on user
  const scanLeft = computeIdleRobotChoreographyFrame(1, 2.0);
  assert.equal(scanLeft.phase, 'scan_left');
  assert.ok(scanLeft.normX < 0.25, `expected left gaze, got ${scanLeft.normX}`);

  const scanRight = computeIdleRobotChoreographyFrame(1, 5.8);
  assert.equal(scanRight.phase, 'scan_right');
  assert.ok(scanRight.normX > 0.75, `expected right gaze, got ${scanRight.normX}`);

  const glanceUp = computeIdleRobotChoreographyFrame(1, 9.2);
  assert.equal(glanceUp.phase, 'glance_wordmark');
  assert.ok(glanceUp.normY < 0.2, `expected upward glance at QUORUM, got ${glanceUp.normY}`);

  const lockUser = computeIdleRobotChoreographyFrame(1, 11.6);
  assert.equal(lockUser.phase, 'lock_user');
  assert.equal(lockUser.normX, 0.5);

  // Stage 2 (35s): Zero-G figure-8 patrol within ±14px X, ±10px Y, ±2.5deg tilt
  let maxAbsX = 0;
  let maxAbsY = 0;
  let maxAbsRot = 0;
  for (let t = 0; t < 12; t += 0.2) {
    const f = computeIdleRobotChoreographyFrame(2, t);
    assert.equal(f.phase, 'zero_g_patrol');
    maxAbsX = Math.max(maxAbsX, Math.abs(f.tx));
    maxAbsY = Math.max(maxAbsY, Math.abs(f.ty));
    maxAbsRot = Math.max(maxAbsRot, Math.abs(f.rotDeg));
  }
  assert.ok(maxAbsX > 12 && maxAbsX <= 14.01, `expected ±14px X patrol, max=${maxAbsX}`);
  assert.ok(maxAbsY > 8 && maxAbsY <= 10.01, `expected ±10px Y patrol, max=${maxAbsY}`);
  assert.ok(maxAbsRot > 2.0 && maxAbsRot <= 2.51, `expected ±2.5deg tilt, max=${maxAbsRot}`);

  // Stage 3 (60s): Curious lean-in peaks at scale(1.07) with visor glow, then returns to patrol
  const leanPeak = computeIdleRobotChoreographyFrame(3, 3.25);
  assert.equal(leanPeak.phase, 'curious_lean_in');
  assert.ok(Math.abs(leanPeak.scale - 1.07) < 0.005, `expected peak scale ~1.07, got ${leanPeak.scale}`);
  assert.equal(leanPeak.visorGlow, true);

  const postLeanPatrol = computeIdleRobotChoreographyFrame(3, 9.5);
  assert.equal(postLeanPatrol.phase, 'zero_g_patrol');
  assert.equal(postLeanPatrol.visorGlow, false);
});


