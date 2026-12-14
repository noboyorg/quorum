import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyLedgerBuyOrder,
  applyLedgerContractSettlement,
  applyLedgerMarkToMarket,
  applyLedgerPricePulse,
  applyLedgerSellToClose,
  computeLedgerOrderCost,
  createBaselinePaperLedger,
} from './portfolioLedger';

test('computeLedgerOrderCost applies exact Kalshi taker fee & totalCost math', () => {
  // 52¢ x 2 contracts: entryFee = ceil(0.07 * 0.52 * 0.48 * 2 * 100) / 100 = 0.04
  const c1 = computeLedgerOrderCost(52, 2);
  assert.equal(c1.contractCostUsd, 1.04);
  assert.equal(c1.entryFeeUsd, 0.04);
  assert.equal(c1.totalCostUsd, 1.08);

  // 50¢ x 1 contract: entryFee = ceil(0.07 * 0.5 * 0.5 * 1 * 100) / 100 = 0.02
  const c2 = computeLedgerOrderCost(50, 1);
  assert.equal(c2.contractCostUsd, 0.5);
  assert.equal(c2.entryFeeUsd, 0.02);
  assert.equal(c2.totalCostUsd, 0.52);
});

test('applyLedgerBuyOrder enforces $0.50 Hard Risk Guard and updates cash/equity cleanly', () => {
  const base = createBaselinePaperLedger({
    cashUsd: 2.01,
    stopFloorUsd: 0.5,
    wins: 237,
    losses: 154,
    realizedPnlUsd: 37.1,
  });

  // Attempting to spend $1.54 leaves $0.47 < $0.50 floor -> MUST BLOCK
  const blocked = applyLedgerBuyOrder(base, {
    ticker: 'KXBTC15M-26DEC07',
    side: 'YES',
    priceCents: 75,
    qty: 2,
  });
  assert.equal(blocked.ok, false);
  assert.match(blocked.error || '', /Hard Risk Guard/i);
  assert.equal(blocked.nextState.cashUsd, 2.01);
  assert.equal(blocked.nextState.openPositions.length, 0);

  // Valid buy: 52¢ x 1 -> fee = $0.02, totalCost = $0.54, remaining cash = $1.47 >= $0.50
  const bought = applyLedgerBuyOrder(base, {
    id: 'pos-1',
    ticker: 'KXBTC15M-26DEC07',
    side: 'YES',
    priceCents: 52,
    qty: 1,
    nowIso: '2026-12-07T18:00:00.000Z',
  });
  assert.equal(bought.ok, true);
  assert.equal(bought.cost.entryFeeUsd, 0.02);
  assert.equal(bought.cost.totalCostUsd, 0.54);
  assert.equal(bought.nextState.cashUsd, 1.47);
  assert.equal(bought.nextState.openMarketValueUsd, 0.52);
  assert.equal(bought.nextState.equityUsd, 1.99); // $2.01 - $0.02 fee
  assert.equal(bought.nextState.floorBufferUsd, 1.49);
  assert.equal(bought.nextState.ordersToday, 1);
});

test('applyLedgerMarkToMarket & applyLedgerPricePulse recalculate unrealizedPnl, equity, and floorBuffer', () => {
  const base = createBaselinePaperLedger({ cashUsd: 2.01, stopFloorUsd: 0.5 });
  const bought = applyLedgerBuyOrder(base, {
    id: 'pos-btc',
    ticker: 'KXBTC15M-26DEC07',
    side: 'YES',
    priceCents: 50,
    qty: 2,
  });
  assert.equal(bought.ok, true);
  // cost = 1.00 + 0.04 = 1.04; cash = 0.97; mark = 50c => openValue = 1.00, equity = 1.97
  assert.equal(bought.nextState.cashUsd, 0.97);
  assert.equal(bought.nextState.equityUsd, 1.97);

  // Price ticks up to 68c
  const marked = applyLedgerMarkToMarket(bought.nextState, [
    {
      seriesTicker: 'KXBTC15M',
      ticker: 'KXBTC15M-26DEC07',
      yesBidCents: 68,
      yesAskCents: 69,
      noBidCents: 31,
      noAskCents: 32,
    },
  ]);
  assert.equal(marked.openMarketValueUsd, 1.36);
  assert.equal(marked.unrealizedPnlUsd, 0.36);
  assert.equal(marked.equityUsd, 2.33);
  assert.equal(marked.floorBufferUsd, 1.83);

  const pulsed = applyLedgerPricePulse(marked, 2);
  assert.notEqual(pulsed.openPositions[0].currentMarkCents, marked.openPositions[0].currentMarkCents);
  assert.equal(pulsed.equityUsd, Number((pulsed.cashUsd + pulsed.openMarketValueUsd).toFixed(2)));
});

test('applyLedgerSellToClose credits proceeds net of exit fee, updates P&L/W-L, and prepends History', () => {
  const base = createBaselinePaperLedger({
    cashUsd: 2.01,
    stopFloorUsd: 0.5,
    wins: 10,
    losses: 5,
    realizedPnlUsd: 4.5,
    winPotUsd: 7.0,
    lossPotUsd: 2.5,
  });
  const bought = applyLedgerBuyOrder(base, {
    id: 'pos-sell',
    ticker: 'KXETH15M-26DEC07',
    side: 'YES',
    priceCents: 50,
    qty: 1,
  });
  assert.equal(bought.ok, true);
  // totalCost = 0.52, cash = 1.49

  const closed = applyLedgerSellToClose(bought.nextState, {
    positionId: 'pos-sell',
    exitCents: 80,
    nowIso: '2026-12-07T18:10:00.000Z',
  });
  assert.equal(closed.ok, true);
  // exitFee = ceil(0.07 * 0.8 * 0.2 * 1 * 100) / 100 = 0.02
  assert.equal(closed.exitFeeUsd, 0.02);
  assert.equal(closed.proceedsUsd, 0.78);
  assert.equal(closed.realizedDeltaUsd, 0.26); // 0.78 - 0.52
  assert.equal(closed.won, true);
  assert.equal(closed.nextState.cashUsd, 2.27); // 1.49 + 0.78
  assert.equal(closed.nextState.equityUsd, 2.27);
  assert.equal(closed.nextState.openPositions.length, 0);
  assert.equal(closed.nextState.wins, 11);
  assert.equal(closed.nextState.sessionPnlUsd, 0.26);
  assert.equal(closed.nextState.realizedPnlUsd, 4.76);
  assert.equal(closed.nextState.settledTrades[0]?.ticker, 'KXETH15M-26DEC07');
  assert.equal(closed.nextState.settledTrades[0]?.outcome, 'win');
});

test('applyLedgerContractSettlement credits $1.00/qty on WIN and $0.00 on LOSS', () => {
  const base = createBaselinePaperLedger({
    cashUsd: 5.0,
    stopFloorUsd: 0.5,
    wins: 1,
    losses: 1,
    realizedPnlUsd: 0,
  });
  const b1 = applyLedgerBuyOrder(base, {
    id: 'pos-win',
    ticker: 'KXSOL15M-26DEC07',
    side: 'YES',
    priceCents: 60,
    qty: 2,
  });
  const b2 = applyLedgerBuyOrder(b1.nextState, {
    id: 'pos-loss',
    ticker: 'KXDOGE15M-26DEC07',
    side: 'NO',
    priceCents: 45,
    qty: 1,
  });
  assert.equal(b1.ok, true);
  assert.equal(b2.ok, true);

  // Settle WIN on 2 contracts: payout $2.00, cost = 1.20 + 0.04 = 1.24 -> delta = +0.76
  const afterWin = applyLedgerContractSettlement(b2.nextState, {
    positionId: 'pos-win',
    won: true,
  });
  assert.equal(afterWin.ok, true);
  assert.equal(afterWin.proceedsUsd, 2.0);
  assert.equal(afterWin.realizedDeltaUsd, 0.76);
  assert.equal(afterWin.nextState.wins, 2);
  assert.equal(afterWin.nextState.settledTrades[0]?.settlementCents, 100);

  // Settle LOSS on 1 contract: payout $0.00, cost = 0.45 + 0.02 = 0.47 -> delta = -0.47
  const afterLoss = applyLedgerContractSettlement(afterWin.nextState, {
    positionId: 'pos-loss',
    won: false,
  });
  assert.equal(afterLoss.ok, true);
  assert.equal(afterLoss.proceedsUsd, 0);
  assert.equal(afterLoss.realizedDeltaUsd, -0.47);
  assert.equal(afterLoss.nextState.losses, 2);
  assert.equal(afterLoss.nextState.settledTrades[0]?.settlementCents, 0);
  assert.equal(afterLoss.nextState.sessionPnlUsd, 0.29);
  assert.equal(afterLoss.nextState.cashUsd, 5.29); // 5.00 - 1.24 - 0.47 + 2.00 + 0.00
});

test('applyLedgerMarkToMarket clamps Paper marks so near-expiry 1c quotes never trigger -99% crash', () => {
  const base = createBaselinePaperLedger({ cashUsd: 3.0, stopFloorUsd: 0.5 });
  const bought = applyLedgerBuyOrder(base, {
    id: 'pos-paper-guard',
    ticker: 'KXBTC15M-26DEC09',
    side: 'YES',
    priceCents: 61,
    qty: 1,
  });
  assert.equal(bought.ok, true);

  // Simulate extreme near-expiry live bid dropping to 1c
  const marked = applyLedgerMarkToMarket(bought.nextState, [
    {
      seriesTicker: 'KXBTC15M',
      ticker: 'KXBTC15M-26DEC09',
      yesBidCents: 1,
      yesAskCents: 2,
      noBidCents: 98,
      noAskCents: 99,
    },
  ]);

  // Paper mark must clamp within +/-18c of entry (61 - 18 = 43c), never collapsing to 1c (-99%)
  assert.equal(marked.openPositions[0]?.currentMarkCents, 43);
  assert.ok((marked.openPositions[0]?.currentMarkCents ?? 0) >= 15);
  assert.ok(marked.unrealizedPnlUsd > -0.25);
});
