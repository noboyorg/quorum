import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calcBinarySettlementPnl,
  calcKalshiFeeDollars,
  calcNetEdgeCents,
  evaluateContractGuardrails,
  shouldTriggerEarlyTakeProfit,
} from './kalshiMath.ts';

test('shared/kalshiMath implements exact Kalshi parabolic fee, binary P&L, and net edge math', () => {
  assert.equal(calcKalshiFeeDollars(50, 1), 0.02);
  assert.equal(calcKalshiFeeDollars(40, 25), 0.42);
  assert.equal(calcKalshiFeeDollars(52, 2), 0.04);

  const win = calcBinarySettlementPnl(60, 1, 'WIN');
  assert.equal(win.feeDollars, 0.02);
  assert.equal(win.realizedPnlDollars, 0.38);

  const loss = calcBinarySettlementPnl(60, 1, 'LOSS');
  assert.equal(loss.feeDollars, 0.02);
  assert.equal(loss.realizedPnlDollars, -0.62);

  const earlyTp = calcBinarySettlementPnl(45, 2, 'WIN', 84);
  assert.equal(earlyTp.feeDollars, 0.04);
  assert.equal(earlyTp.realizedPnlDollars, 0.74);

  // 58.0% model probability at 50c ask: 58 - 50 - 2 = +6.0c net edge
  assert.equal(calcNetEdgeCents(58, 50), 6.0);
});

test('evaluateContractGuardrails enforces 25c-68c band, +3.5c edge, $0.50 floor, blackout, and Council rules', () => {
  const valid = evaluateContractGuardrails({
    priceCents: 52,
    netEdgeCents: 4.5,
    spreadCents: 2,
    secondsIntoWindow: 120,
    secondsUntilClose: 420,
    cashAfterOrder: 1.5,
    equityDollars: 2.04,
    weightedCouncilScore: 4.5,
    quantYes: true,
    riskYes: true,
    killSwitchActive: false,
    paused: false,
  });
  assert.equal(valid.qualified, true);

  // 3-3 Core Trio tiebreaker passes when QUANT + PANIC + RISK vote YES
  const tiebreaker = evaluateContractGuardrails({
    priceCents: 52,
    netEdgeCents: 4.5,
    spreadCents: 2,
    secondsIntoWindow: 120,
    secondsUntilClose: 420,
    cashAfterOrder: 1.5,
    equityDollars: 2.04,
    weightedCouncilScore: 3.5,
    quantYes: true,
    riskYes: true,
    panicYes: true,
    yesVotes: 3,
    noVotes: 3,
    killSwitchActive: false,
    paused: false,
  });
  assert.equal(tiebreaker.qualified, true);

  // $0.50 floor block
  const floorHit = evaluateContractGuardrails({
    priceCents: 52,
    netEdgeCents: 4.5,
    spreadCents: 2,
    secondsIntoWindow: 120,
    secondsUntilClose: 420,
    cashAfterOrder: 0.49,
    equityDollars: 2.04,
    weightedCouncilScore: 4.5,
    quantYes: true,
    riskYes: true,
    killSwitchActive: false,
    paused: false,
  });
  assert.equal(floorHit.qualified, false);

  assert.equal(shouldTriggerEarlyTakeProfit(81), false);
  assert.equal(shouldTriggerEarlyTakeProfit(82), true);
});
