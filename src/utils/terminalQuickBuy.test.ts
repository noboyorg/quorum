import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildQuickBuyCliEcho,
  buildQuickBuyTerminalLogs,
  computeQuickBuyQuote,
  resolveQuickBuyAskCents,
} from './terminalQuickBuy';

test('resolveQuickBuyAskCents normalizes YES/NO pair to 100c when noAsk omitted', () => {
  const pair = resolveQuickBuyAskCents(62);
  assert.equal(pair.yesAskCents, 62);
  assert.equal(pair.noAskCents, 38);

  const explicit = resolveQuickBuyAskCents(62, 40);
  assert.equal(explicit.yesAskCents, 62);
  assert.equal(explicit.noAskCents, 40);
});

test('computeQuickBuyQuote computes exact Kalshi fee, payout, and safe price band in market mode', () => {
  const quote = computeQuickBuyQuote({
    side: 'YES',
    yesAskCents: 60,
    noAskCents: 40,
    priceMode: 'market',
    customLimitCents: 45,
    qty: 2,
    cashUsd: 2.01,
    stopFloorUsd: 0.5,
  });

  // 2 * $0.60 = $1.20; fee = ceil(0.07 * 0.6 * 0.4 * 2 * 100) / 100 = $0.04; total = $1.24
  assert.equal(quote.priceCents, 60);
  assert.equal(quote.qty, 2);
  assert.equal(quote.contractCostUsd, 1.2);
  assert.equal(quote.entryFeeUsd, 0.04);
  assert.equal(quote.totalCostUsd, 1.24);
  assert.equal(quote.maxPayoutUsd, 2.0);
  assert.equal(quote.netProfitIfWinUsd, 0.76);
  assert.equal(quote.postTradeCashUsd, 0.77);
  assert.equal(quote.withinFloorGuard, true);
  assert.equal(quote.canAfford, true);
  assert.equal(quote.affordabilityReason, null);
  assert.equal(quote.inSafePriceBand, true);
});

test('computeQuickBuyQuote enforces $0.50 Hard Risk Guard and clamps out-of-range limit inputs', () => {
  const blockedByFloor = computeQuickBuyQuote({
    side: 'YES',
    yesAskCents: 55,
    priceMode: 'limit',
    customLimitCents: 80,
    qty: 2,
    cashUsd: 2.01,
    stopFloorUsd: 0.5,
  });

  // 2 * 0.80 = 1.60 + fee 0.03 = 1.63 -> remaining 0.38 < 0.50 floor
  assert.equal(blockedByFloor.priceCents, 80);
  assert.equal(blockedByFloor.inSafePriceBand, false);
  assert.equal(blockedByFloor.withinFloorGuard, false);
  assert.equal(blockedByFloor.canAfford, false);
  assert.match(blockedByFloor.affordabilityReason || '', /floor guard/i);

  const clamped = computeQuickBuyQuote({
    side: 'NO',
    yesAskCents: 55,
    priceMode: 'limit',
    customLimitCents: 999,
    qty: 999,
    cashUsd: 2.01,
    stopFloorUsd: 0.5,
  });
  assert.equal(clamped.priceCents, 99);
  assert.equal(clamped.qty, 25);
  assert.equal(clamped.canAfford, false);
  assert.match(clamped.affordabilityReason || '', /Needs \$/);
});

test('buildQuickBuyCliEcho and buildQuickBuyTerminalLogs format clean execution and error stream lines', () => {
  assert.equal(
    buildQuickBuyCliEcho({
      ticker: 'KXBTC15M-26DEC09',
      side: 'NO',
      qty: 3,
      priceCents: 38,
    }),
    'buy KXBTC15M-26DEC09 no 3 38'
  );

  const okLogs = buildQuickBuyTerminalLogs({
    idPrefix: 'qb-1',
    ts: '14:22:01.000',
    mode: 'paper',
    ticker: 'KXBTC15M-26DEC09',
    side: 'YES',
    qty: 1,
    priceCents: 60,
    totalCostUsd: 0.62,
    entryFeeUsd: 0.02,
    remainingCashUsd: 1.39,
  });
  assert.equal(okLogs.length, 2);
  assert.equal(okLogs[0].tag, '[QUICK-BUY]');
  assert.equal(okLogs[1].tag, '[ORDER-ROUTER]');
  assert.equal(okLogs[1].level, 'EXEC');
  assert.match(okLogs[1].text, /PAPER FILLED: BUY 1x YES KXBTC15M-26DEC09 @ 60¢/);

  const errLogs = buildQuickBuyTerminalLogs({
    idPrefix: 'qb-2',
    ts: '14:22:02.000',
    mode: 'paper',
    ticker: 'KXBTC15M-26DEC09',
    side: 'YES',
    qty: 10,
    priceCents: 60,
    error: 'Insufficient paper cash',
  });
  assert.equal(errLogs.length, 2);
  assert.equal(errLogs[1].level, 'FAULT');
  assert.equal(errLogs[1].tag, '[SAFETY]');
  assert.match(errLogs[1].text, /ORDER BLOCKED/);
});
