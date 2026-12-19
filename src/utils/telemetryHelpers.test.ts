import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CANONICAL_LIVE_TRADER_SOURCE,
  CANONICAL_MIN_EDGE_CENTS,
  CORE_SIX_COUNCIL_AGENT_IDS,
  EMPTY_FILE_SHA256_HEX,
  buildRealHistoryCalendar,
  clampIntegerInput,
  computeBinarySettlementPnlUsd,
  computeCanonicalKalshiFeeCents,
  computeGuardedLatencyZScore,
  computeJournalBacktestMetrics,
  computeSha256Hex,
  countActiveSettlementDays,
  evaluateStrategyRowVerdict,
  formatDynamicGreeting,
  formatHonestModelLabel,
  getRealAgentAccuracyPct,
  maskDiscordWebhookUrl,
  maskTelegramChatId,
  normalizeSettledHistoryRow,
  normalizeSixAgentQuorum,
  normalizeYesNoCentsPair,
  parseKalshiTickerDateIso,
  resolveSystemStatusPresentation,
  resolveTopBarKalshiEnvBadge,
  roundDisplayFloat,
  validateOrderAffordability,
  verifyTraderSourceSha256,
} from './telemetryHelpers';

test('maskDiscordWebhookUrl never exposes raw webhook IDs or tokens', () => {
  assert.equal(
    maskDiscordWebhookUrl('https://discord.com/api/webhooks/1294019284/krypt-negri-feed'),
    'https://discord.com/api/webhooks/••••'
  );
  assert.equal(maskDiscordWebhookUrl(''), 'Unconfigured');
  assert.equal(maskDiscordWebhookUrl(null), 'Unconfigured');
});

test('maskTelegramChatId masks numeric chat IDs to trailing 4 digits', () => {
  assert.equal(maskTelegramChatId('-100219488102'), '••••8102');
  assert.equal(maskTelegramChatId('987654321'), '••••4321');
  assert.equal(maskTelegramChatId(''), 'Unconfigured');
});

test('formatDynamicGreeting returns local-time greeting for signed-in user and Trader fallback when signed out', () => {
  assert.equal(formatDynamicGreeting(8, 'Alex Rivera'), 'Good morning, Alex');
  assert.equal(formatDynamicGreeting(14, 'Alex Rivera'), 'Good afternoon, Alex');
  assert.equal(formatDynamicGreeting(20, 'Alex Rivera'), 'Good evening, Alex');
  assert.equal(formatDynamicGreeting(14, ''), 'Good afternoon, Trader');
  assert.equal(formatDynamicGreeting(20, ''), 'Good evening, Trader');
  assert.equal(formatDynamicGreeting(9, null), 'Good morning, Trader');
});

test('computeGuardedLatencyZScore enforces stdDev >= 15 and clamps Z-scores to [-6, 6]', () => {
  const spike = computeGuardedLatencyZScore(180, 45, 2.1);
  assert.ok(spike <= 6 && spike >= -6, `expected bounded Z, got ${spike}`);
  assert.equal(spike, 6);

  const moderate = computeGuardedLatencyZScore(90, 45, 5);
  assert.equal(moderate, 3);

  const negative = computeGuardedLatencyZScore(5, 200, 1);
  assert.equal(negative, -6);
});

test('computeJournalBacktestMetrics computes real profit factor and drawdown from settled trades', () => {
  const sampleTrades = [
    { pnl: 0.45, outcome: 'win', eval_edge_cents: 8 },
    { pnl: -0.52, outcome: 'loss', eval_edge_cents: 7 },
    { pnl: -0.48, outcome: 'loss', eval_edge_cents: 9 },
    { pnl: 0.55, outcome: 'win', eval_edge_cents: 12 },
    { pnl: 0.44, outcome: 'win', eval_edge_cents: 10 },
    { pnl: 0.46, outcome: 'win', eval_edge_cents: 11 },
  ];
  const res = computeJournalBacktestMetrics({
    trades: sampleTrades,
    startingCapital: 100,
    edgeThresholdCents: 5,
    lookbackDays: 30,
  });
  assert.equal(res.totalTrades, 6);
  assert.equal(res.wins, 4);
  assert.equal(res.losses, 2);
  // Gross wins = (0.45+0.55+0.44+0.46)*4 = 7.60; gross losses = (0.52+0.48)*4 = 4.00 -> PF = 1.90
  assert.equal(res.profitFactor, 1.9);
  assert.ok(res.maxDrawdownPct > 0.6, `expected real drawdown > 0.6%, got ${res.maxDrawdownPct}`);
  assert.ok(res.sourceLabel.includes('Historical / Simulated'));
});

test('computeJournalBacktestMetrics produces distinct trade counts, win rates, and Sharpe across strategy modules', () => {
  const mixedTrades = [
    { pnl: 0.48, outcome: 'win', price_cents: 62, ticker: 'KXBTC15M-26OCT21', side: 'yes' },
    { pnl: -0.52, outcome: 'loss', price_cents: 52, ticker: 'KXETH15M-26OCT21', side: 'yes' },
    { pnl: -0.44, outcome: 'loss', price_cents: 44, ticker: 'KXSOL15M-26OCT21', side: 'no' },
    { pnl: 0.34, outcome: 'win', price_cents: 68, ticker: 'KXBTC15M-26OCT21', side: 'yes' },
    { pnl: -0.46, outcome: 'loss', price_cents: 46, ticker: 'KXDOGE15M-26OCT21', side: 'no' },
    { pnl: 0.42, outcome: 'win', price_cents: 58, ticker: 'KXETH15M-26OCT21', side: 'yes' },
    { pnl: -0.61, outcome: 'loss', price_cents: 61, ticker: 'KXXRP15M-26OCT21', side: 'no' },
    { pnl: 0.51, outcome: 'win', price_cents: 49, ticker: 'KXBTC15M-26OCT21', side: 'yes' },
    { pnl: 0.28, outcome: 'win', price_cents: 74, ticker: 'KXSOL15M-26OCT21', side: 'yes' },
    { pnl: 0.65, outcome: 'win', price_cents: 35, ticker: 'KXETH15M-26OCT21', side: 'no' },
  ];

  const lateFav = computeJournalBacktestMetrics({
    trades: mixedTrades,
    strategyId: 'late_favorite_15m',
    startingCapital: 100,
    edgeThresholdCents: 3.5,
    lookbackDays: 30,
  });
  const whale = computeJournalBacktestMetrics({
    trades: mixedTrades,
    strategyId: 'whale_shadow',
    startingCapital: 100,
    edgeThresholdCents: 3.5,
    lookbackDays: 30,
  });
  const scalper = computeJournalBacktestMetrics({
    trades: mixedTrades,
    strategyId: 'imbalance_scalper',
    startingCapital: 100,
    edgeThresholdCents: 3.5,
    lookbackDays: 30,
  });
  const macro = computeJournalBacktestMetrics({
    trades: mixedTrades,
    strategyId: 'macro_momentum',
    startingCapital: 100,
    edgeThresholdCents: 3.5,
    lookbackDays: 30,
  });

  const uniqueTradeCounts = new Set([
    lateFav.totalTrades,
    whale.totalTrades,
    scalper.totalTrades,
    macro.totalTrades,
  ]);
  assert.ok(uniqueTradeCounts.size >= 3, 'strategies must replay distinct trade subsets');
  assert.notEqual(lateFav.winRatePct, scalper.winRatePct);
  assert.notEqual(whale.sharpeRatio, macro.sharpeRatio);
});

test('normalizeSixAgentQuorum always sums to 6 across exact 6 Council agents', () => {
  assert.equal(CORE_SIX_COUNCIL_AGENT_IDS.length, 6);
  const q1 = normalizeSixAgentQuorum({
    'THE QUANT': true,
    PANIC: true,
    RISK: true,
    DOUBT: false,
    FOMO: true,
    GREED: false,
  });
  assert.equal(q1.yesCount, 4);
  assert.equal(q1.noCount, 2);
  assert.equal(q1.yesCount + q1.noCount, 6);
  assert.equal(q1.approved, true);

  const q2 = normalizeSixAgentQuorum({
    QUANT: true,
    PANIC: true,
    RISK: true,
  });
  assert.equal(q2.yesCount, 3);
  assert.equal(q2.noCount, 3);
  assert.equal(q2.approved, true);
});

test('resolveTopBarKalshiEnvBadge shows amber PAPER / SNAPSHOT when Kalshi unverified or bot Offline', () => {
  const unverified = resolveTopBarKalshiEnvBadge({
    kalshiEnv: 'prod',
    kalshiVerified: false,
    botAlive: true,
    botStatus: 'RUNNING',
  });
  assert.equal(unverified.label, 'PAPER / SNAPSHOT');
  assert.equal(unverified.tone, 'amber');

  const offline = resolveTopBarKalshiEnvBadge({
    kalshiEnv: 'prod',
    kalshiVerified: true,
    botAlive: false,
    botStatus: 'OFFLINE',
  });
  assert.equal(offline.label, 'PAPER / SNAPSHOT');
  assert.equal(offline.tone, 'amber');

  const statusOffline = resolveTopBarKalshiEnvBadge({
    kalshiEnv: 'prod',
    kalshiVerified: true,
    botAlive: true,
    botStatus: 'Offline',
  });
  assert.equal(statusOffline.label, 'PAPER / SNAPSHOT');
  assert.equal(statusOffline.tone, 'amber');

  const live = resolveTopBarKalshiEnvBadge({
    kalshiEnv: 'prod',
    kalshiVerified: true,
    botAlive: true,
    botStatus: 'RUNNING',
  });
  assert.equal(live.label, 'KALSHI LIVE');
  assert.equal(live.tone, 'emerald');

  assert.equal(
    resolveTopBarKalshiEnvBadge({ kalshiEnv: 'demo', kalshiVerified: false, botAlive: false }).label,
    'PAPER / SNAPSHOT'
  );
  assert.equal(
    resolveTopBarKalshiEnvBadge({ kalshiEnv: 'demo', kalshiVerified: true, botAlive: true }).label,
    'KALSHI DEMO'
  );
  assert.equal(
    resolveTopBarKalshiEnvBadge({ kalshiEnv: 'sim', kalshiVerified: false, botAlive: false }).label,
    'LOCAL SIM'
  );
});

test('verifyTraderSourceSha256 rejects empty files and verifies real non-empty source digest', async () => {
  const emptyCheck = await verifyTraderSourceSha256('', EMPTY_FILE_SHA256_HEX);
  assert.equal(emptyCheck.verified, false);
  assert.equal(emptyCheck.computedHash, EMPTY_FILE_SHA256_HEX);

  const realHash = await computeSha256Hex(CANONICAL_LIVE_TRADER_SOURCE);
  assert.notEqual(realHash, EMPTY_FILE_SHA256_HEX);
  const validCheck = await verifyTraderSourceSha256(CANONICAL_LIVE_TRADER_SOURCE, realHash);
  assert.equal(validCheck.verified, true);
  assert.ok(validCheck.byteLength > 100);

  const tampered = await verifyTraderSourceSha256(`${CANONICAL_LIVE_TRADER_SOURCE}\n#tampered`, realHash);
  assert.equal(tampered.verified, false);
});

test('normalizeYesNoCentsPair guarantees YES + NO = 100 cents on every market', () => {
  for (const raw of [1, 42, 51, 62, 73, 99]) {
    const pair = normalizeYesNoCentsPair(raw);
    assert.equal(pair.yesCents + pair.noCents, 100);
  }
});

test('evaluateStrategyRowVerdict marks negative edges FAIL and varies weighted score per row', () => {
  assert.equal(CANONICAL_MIN_EDGE_CENTS, 3.5);
  const neg1 = evaluateStrategyRowVerdict(-5.2, 64);
  const neg2 = evaluateStrategyRowVerdict(-21.4, 72);
  const pos = evaluateStrategyRowVerdict(6.4, 52);

  assert.equal(neg1.status, 'FAIL');
  assert.equal(neg2.status, 'FAIL');
  assert.equal(pos.status, 'PASS');
  assert.notEqual(neg1.weightedScore, pos.weightedScore);
  assert.notEqual(neg1.weightedScore, neg2.weightedScore);
});

test('validateOrderAffordability blocks unaffordable $10.80 order on $2.01 balance', () => {
  const unaffordable = validateOrderAffordability({
    qty: 15,
    priceCents: 72,
    availableCashUsd: 2.01,
  });
  assert.equal(unaffordable.affordable, false);
  assert.equal(unaffordable.notionalUsd, 10.8);
  assert.ok(unaffordable.shortfallUsd > 8);

  const affordable = validateOrderAffordability({
    qty: 1,
    priceCents: 52,
    availableCashUsd: 2.01,
  });
  assert.equal(affordable.affordable, true);
  assert.equal(computeCanonicalKalshiFeeCents(1, 51), 2);
});

test('parseKalshiTickerDateIso and buildRealHistoryCalendar output real October dates with zero future dates', () => {
  assert.equal(parseKalshiTickerDateIso('KXBTC15M-26OCT21-T1400'), '2026-10-21');
  assert.equal(parseKalshiTickerDateIso('KXETH15M-26DEC02-T1700'), '2026-12-02');

  const cal = buildRealHistoryCalendar(
    [
      { isoDate: '2026-10-21', realizedPnlUsd: 4.5 },
      { isoDate: '2026-10-24', realizedPnlUsd: -1.2 },
      { isoDate: '2026-10-28', realizedPnlUsd: 99.0 }, // future beyond snapshot -> excluded
    ],
    '2026-10-24',
    14
  );
  assert.equal(cal.length, 14);
  assert.equal(cal[cal.length - 1].isoDate, '2026-10-24');
  assert.equal(cal.some((c) => c.isoDate > '2026-10-24'), false);
  assert.equal(cal.find((c) => c.isoDate === '2026-10-21')?.pnl, 4.5);
});

test('honest model labels, real agent accuracy, and 2-decimal float rounding', () => {
  assert.equal(formatHonestModelLabel('Claude Opus 5.5', false), 'Claude Sonnet 4 (Sim)');
  assert.equal(formatHonestModelLabel('GPT-6 Astra', false), 'o3-mini (Sim)');
  assert.equal(formatHonestModelLabel('GPT 6.1', true), 'GPT-4.1');
  assert.equal(formatHonestModelLabel('GPT 6.1 Max', true), 'GPT-4.1 (Reasoning)');
  assert.equal(formatHonestModelLabel('DC-R1 (DeepSeek-R1)', true), 'DeepSeek-R1');
  assert.equal(getRealAgentAccuracyPct('THE QUANT'), 57.7);
  assert.equal(getRealAgentAccuracyPct('RISK'), 56.0);
  assert.equal(roundDisplayFloat(1.399999976158142, 2), 1.4);
  assert.equal(roundDisplayFloat(0.3499999940395355, 2), 0.35);
});

test('binary settlement P&L math, DOWN->NO inversion, active settlement days, and integer input clamping', () => {
  // YES contract bought at 65c: win @ 100c => +0.35 - fee; loss @ 0c => -0.65 - fee
  assert.equal(
    computeBinarySettlementPnlUsd({ entryCents: 65, settlementCents: 100, qty: 1, feeUsd: 0.02 }),
    0.33
  );
  assert.equal(
    computeBinarySettlementPnlUsd({ entryCents: 65, settlementCents: 0, qty: 1, feeUsd: 0.02 }),
    -0.67
  );

  // DOWN row stored with YES price 70c -> NO contract entry price is 30c; loss @ 0c => -0.30 - fee
  const downLoss = normalizeSettledHistoryRow(
    {
      ticker: 'KXBTC15M-26OCT24-T1400',
      side: 'DOWN',
      price_cents: 70,
      outcome: 'loss',
      pnl: -0.3147,
      fee: 0.0147,
    },
    0
  );
  assert.equal(downLoss.side, 'NO');
  assert.equal(downLoss.entryCents, 30);
  assert.equal(downLoss.settlementCents, 0);
  assert.equal(downLoss.realizedPnlUsd, -0.31);

  const yesWin = normalizeSettledHistoryRow(
    {
      ticker: 'KXETH15M-26OCT24-T1415',
      side: 'YES',
      price_cents: 60,
      outcome: 'win',
      fee: 0.02,
    },
    1
  );
  assert.equal(yesWin.side, 'YES');
  assert.equal(yesWin.entryCents, 60);
  assert.equal(yesWin.settlementCents, 100);
  assert.equal(yesWin.realizedPnlUsd, 0.38);

  // Only days with trades > 0 count toward active settlement days
  assert.equal(
    countActiveSettlementDays([
      { trades: 0 },
      { trades: 1 },
      { trades: 5 },
      { trades: 0 },
    ]),
    2
  );

  // Extreme input clamping: 0, -5, 999999, 1.5, "", "abc"
  assert.equal(clampIntegerInput(0, 1, 99, 50), 1);
  assert.equal(clampIntegerInput(-5, 1, 99, 50), 1);
  assert.equal(clampIntegerInput(999999, 1, 99, 50), 99);
  assert.equal(clampIntegerInput(1.5, 1, 25, 1), 2);
  assert.equal(clampIntegerInput('', 1, 99, 50), 50);
  assert.equal(clampIntegerInput('abc', 1, 25, 1), 1);
});

test('resolveSystemStatusPresentation eliminates bot-down and fault contradictions across Paper, Paused, Fault, and Live states', () => {
  // Paper / Snapshot mode with stale snapshot "Bot down" or "FAULT LATCHED" never shows red fault contradiction
  const paper = resolveSystemStatusPresentation({
    kalshiVerified: false,
    botAlive: false,
    botStatus: 'Bot down — supervisor gate has not restarted it',
    killSwitchActive: false,
    tradingPaused: false,
    marketsLiveFromKalshi: true,
    minEdgeThresholdCents: 3.5,
    stopFloorUsd: 0.5,
  });
  assert.equal(paper.mode, 'paper-ready');
  assert.equal(paper.botBannerTone, 'amber');
  assert.equal(paper.showClearFaultButton, false);
  assert.ok(!paper.botBannerText.toLowerCase().includes('bot down'));
  assert.ok(paper.checks.some((c) => c.ok && c.label.toLowerCase().includes('no fault')));

  // User Kill Switch always overrides and reports consistent fault state
  const killed = resolveSystemStatusPresentation({
    kalshiVerified: false,
    botAlive: false,
    killSwitchActive: true,
    minEdgeThresholdCents: 3.5,
    stopFloorUsd: 0.5,
  });
  assert.equal(killed.mode, 'fault');
  assert.equal(killed.botBannerTone, 'red');
  assert.equal(killed.showClearFaultButton, true);
  assert.ok(killed.checks.some((c) => !c.ok && c.label.toLowerCase().includes('kill switch')));

  // User Paused shows amber paused with no fault latch
  const paused = resolveSystemStatusPresentation({
    kalshiVerified: false,
    botAlive: false,
    tradingPaused: true,
    minEdgeThresholdCents: 3.5,
    stopFloorUsd: 0.5,
  });
  assert.equal(paused.mode, 'paused');
  assert.equal(paused.botBannerTone, 'amber');
  assert.ok(paused.checks.some((c) => c.ok && c.label.toLowerCase().includes('no fault')));

  // Verified Live + fault latch reports fault consistently
  const liveFault = resolveSystemStatusPresentation({
    kalshiVerified: true,
    botAlive: false,
    botStatus: 'FAULT LATCHED — bot down',
    minEdgeThresholdCents: 3.5,
    stopFloorUsd: 0.5,
  });
  assert.equal(liveFault.mode, 'fault');
  assert.equal(liveFault.showClearFaultButton, true);
  assert.ok(liveFault.checks.every((c) => !c.label.toLowerCase().includes('no fault')));

  // Verified Live + online reports all checks passed
  const liveOk = resolveSystemStatusPresentation({
    kalshiVerified: true,
    botAlive: true,
    marketsLiveFromKalshi: true,
    minEdgeThresholdCents: 3.5,
    stopFloorUsd: 0.5,
  });
  assert.equal(liveOk.mode, 'live-online');
  assert.equal(liveOk.summaryTone, 'emerald');
  assert.ok(liveOk.checks.every((c) => c.ok));
});


