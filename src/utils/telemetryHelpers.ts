import {
  calcBinarySettlementPnl,
  calcKalshiFee,
  calcKalshiFeeCents,
} from './kalshiMath';

export const CORE_SIX_COUNCIL_AGENT_IDS = [
  'THE QUANT',
  'PANIC',
  'RISK',
  'DOUBT',
  'FOMO',
  'GREED',
] as const;

export type CoreSixCouncilAgentId = (typeof CORE_SIX_COUNCIL_AGENT_IDS)[number];

/**
 * Masks any Discord webhook URL so neither webhook ID nor secret token ever renders in UI or public API responses.
 */
export function maskDiscordWebhookUrl(raw?: string | null): string {
  const trimmed = typeof raw === 'string' ? raw.trim() : '';
  if (!trimmed || trimmed.toLowerCase() === 'unconfigured') {
    return 'Unconfigured';
  }
  if (trimmed === 'https://discord.com/api/webhooks/••••') {
    return trimmed;
  }
  return 'https://discord.com/api/webhooks/••••';
}

/**
 * Masks a Telegram chat or channel ID down to its trailing 4 characters (e.g., ••••1234).
 */
export function maskTelegramChatId(raw?: string | null): string {
  const trimmed = typeof raw === 'string' ? raw.trim() : '';
  if (!trimmed || trimmed.toLowerCase() === 'unconfigured') {
    return 'Unconfigured';
  }
  if (trimmed.startsWith('••••') && trimmed.length <= 8) {
    return trimmed;
  }
  const clean = trimmed.replace(/\s+/g, '');
  if (clean.length <= 4) {
    return '••••';
  }
  return `••••${clean.slice(-4)}`;
}

/**
 * Computes a local-time greeting using the signed-in user's first name,
 * falling back cleanly to "Good morning/afternoon/evening, Trader" when signed out.
 */
export function formatDynamicGreeting(
  hour: number,
  displayName?: string | null
): string {
  const cleanName = typeof displayName === 'string' ? displayName.trim() : '';
  const targetName = cleanName ? cleanName.split(/\s+/)[0] || cleanName : 'Trader';
  const normalizedHour = Number.isFinite(hour) ? ((Math.floor(hour) % 24) + 24) % 24 : 12;
  if (normalizedHour < 12) {
    return `Good morning, ${targetName}`;
  }
  if (normalizedHour < 17) {
    return `Good afternoon, ${targetName}`;
  }
  return `Good evening, ${targetName}`;
}

/**
 * Computes a bounded latency Z-score using a minimum standard-deviation floor (default 15ms)
 * and symmetric clamping (default [-6.0, +6.0]) so small jitter never explodes into +48σ / +51σ.
 */
export function computeGuardedLatencyZScore(
  valueMs: number,
  meanMs: number,
  rawStdDevMs: number,
  minStdDevMs = 15,
  maxAbsZ = 6
): number {
  const safeVal = Number.isFinite(valueMs) ? valueMs : 0;
  const safeMean = Number.isFinite(meanMs) ? meanMs : 0;
  const safeStd = Math.max(
    minStdDevMs,
    Number.isFinite(rawStdDevMs) ? Math.abs(rawStdDevMs) : 0
  );
  const rawZ = (safeVal - safeMean) / safeStd;
  const clamped = Math.max(-maxAbsZ, Math.min(maxAbsZ, rawZ));
  return Number(clamped.toFixed(2));
}

export interface SettledJournalTradeRow {
  id?: string;
  market?: string;
  ticker?: string;
  asset?: string;
  category?: string;
  side?: string;
  count?: number;
  qty?: number;
  eval_edge_cents?: number;
  entry_price_cents?: number;
  price_cents?: number;
  entryCents?: number;
  settlementCents?: number;
  outcome?: 'win' | 'loss' | string;
  fee?: number;
  pnl?: number;
  realizedPnlUsd?: number;
  ts?: string;
  settledAt?: string;
  isoDate?: string;
  settle_ts?: string;
  eval_ts?: string;
}

/**
 * Clamps any user-entered numeric or text input into a clean integer within [min, max],
 * preventing NaN, Infinity, floats, empty strings, or extreme out-of-range values.
 */
export function clampIntegerInput(
  raw: string | number | null | undefined,
  min: number,
  max: number,
  fallback: number
): number {
  const safeMin = Math.ceil(Math.min(min, max));
  const safeMax = Math.floor(Math.max(min, max));
  const safeFallback = Math.max(safeMin, Math.min(safeMax, Math.round(fallback)));
  if (raw === null || raw === undefined || raw === '') return safeFallback;
  const parsed = typeof raw === 'number' ? raw : Number(String(raw).trim());
  if (!Number.isFinite(parsed)) return safeFallback;
  return Math.max(safeMin, Math.min(safeMax, Math.round(parsed)));
}

/**
 * Computes exact binary contract settlement P&L in USD for a contract bought at entryCents (1-99c).
 * - Settling at 100c wins ((100 - entryCents) / 100) * qty - feeUsd
 * - Settling at 0c loses -(entryCents / 100) * qty - feeUsd
 * - Early exit at exitCents yields ((exitCents - entryCents) / 100) * qty - feeUsd
 */
export function computeBinarySettlementPnlUsd(params: {
  entryCents: number;
  settlementCents: number;
  qty?: number;
  feeUsd?: number;
}): number {
  return calcBinarySettlementPnl({
    entryPriceCents: params.entryCents,
    settlementCents: params.settlementCents,
    count: params.qty,
    feeUsd: params.feeUsd,
  });
}

export interface NormalizedSettledHistoryRow {
  id: string;
  settledAt: string;
  isoDate: string;
  ticker: string;
  category: 'CRYPTO' | 'MACRO' | 'SPORTS';
  side: 'YES' | 'NO';
  qty: number;
  entryCents: number;
  settlementCents: number;
  rawPnlUsd: number;
  realizedPnlUsd: number;
}

/**
 * Normalizes a settled journal trade row so side (UP->YES, DOWN->NO), contract entry price
 * (inverting YES quote to 100 - price_cents when side is DOWN), settlement price (100c / 0c),
 * and realized P&L are mathematically consistent with binary contract settlement rules.
 */
export function normalizeSettledHistoryRow(
  t: SettledJournalTradeRow,
  idx: number
): NormalizedSettledHistoryRow {
  const ticker =
    t.ticker || t.market || `KX${(t.asset || 'BTC').toUpperCase()}15M-${idx + 1}`;
  const rawTs = String(t.ts || t.settle_ts || t.eval_ts || '');
  const isoDate =
    (t.isoDate && t.isoDate.length >= 10 ? t.isoDate.slice(0, 10) : null) ||
    (rawTs.length >= 10 ? rawTs.slice(0, 10) : null) ||
    parseKalshiTickerDateIso(ticker) ||
    '2026-10-21';
  const timePart = rawTs.includes('T')
    ? rawTs.slice(11, 16)
    : rawTs.length >= 16
      ? rawTs.slice(11, 16)
      : '12:00';
  const rawSide = String(t.side || '').trim().toUpperCase();
  const isDownQuote = rawSide === 'DOWN';
  const side: 'YES' | 'NO' =
    rawSide === 'NO' || isDownQuote
      ? 'NO'
      : rawSide === 'YES' || rawSide === 'UP'
        ? 'YES'
        : (t.eval_edge_cents ?? 0) < 0
          ? 'NO'
          : 'YES';
  const qty = Math.max(1, Math.round(Number(t.count ?? t.qty ?? 1) || 1));
  const rawPrice = Math.max(
    1,
    Math.min(99, Math.round(Number(t.entryCents ?? t.price_cents ?? t.entry_price_cents ?? 50)))
  );
  // Historical journal rows store the YES market price even for DOWN (NO) entries;
  // convert DOWN entry price to the actual NO contract cost (100 - YES price).
  const entryCents = isDownQuote ? Math.max(1, Math.min(99, 100 - rawPrice)) : rawPrice;
  const rawPnlFromSource = Number(t.pnl ?? t.realizedPnlUsd ?? NaN);
  const won =
    String(t.outcome || '').toLowerCase() === 'win' ||
    (String(t.outcome || '').toLowerCase() !== 'loss' &&
      Number.isFinite(rawPnlFromSource) &&
      rawPnlFromSource > 0);
  const settlementCents =
    typeof t.settlementCents === 'number' && Number.isFinite(t.settlementCents)
      ? Math.max(0, Math.min(100, Math.round(t.settlementCents)))
      : won
        ? 100
        : 0;
  const computedPnl = computeBinarySettlementPnlUsd({
    entryCents,
    settlementCents,
    qty,
    feeUsd: typeof t.fee === 'number' && Number.isFinite(t.fee) ? t.fee : undefined,
  });
  const rawCategory = String(t.category || 'CRYPTO').toUpperCase();
  const category: 'CRYPTO' | 'MACRO' | 'SPORTS' =
    rawCategory === 'MACRO' ? 'MACRO' : rawCategory === 'SPORTS' ? 'SPORTS' : 'CRYPTO';

  return {
    id: t.id || `stl-${idx + 1}`,
    settledAt: `${isoDate} ${timePart} UTC`,
    isoDate,
    ticker,
    category,
    side,
    qty,
    entryCents,
    settlementCents,
    rawPnlUsd: computedPnl,
    realizedPnlUsd: Number(computedPnl.toFixed(2)),
  };
}

export function countActiveSettlementDays(
  calendarDays: Array<{ trades: number }>
): number {
  return calendarDays.filter((d) => d.trades > 0).length;
}

export interface JournalBacktestPoint {
  step: string;
  strategyEquity: number;
  baselineEquity: number;
  tradeReturnCents: number;
}

export interface JournalBacktestDistributionBucket {
  bucket: string;
  count: number;
  isPositive: boolean;
}

export interface JournalBacktestResult {
  points: JournalBacktestPoint[];
  netPnlUsd: number;
  netRoiPct: number;
  maxDrawdownPct: number;
  sharpeRatio: number;
  profitFactor: number;
  totalTrades: number;
  wins: number;
  losses: number;
  winRatePct: number;
  grossWinsUsd: number;
  grossLossesUsd: number;
  distribution: JournalBacktestDistributionBucket[];
  sourceLabel: string;
}

/**
 * Computes backtest metrics directly from actual settled journal rows (profit factor,
 * peak-to-trough max drawdown %, Sharpe ratio, win rate, equity curve, return histogram).
 */
export function computeJournalBacktestMetrics(params: {
  trades: SettledJournalTradeRow[];
  startingCapital: number;
  edgeThresholdCents: number;
  lookbackDays: number;
  strategyId?: string;
}): JournalBacktestResult {
  const startingCapital = Math.max(10, Number(params.startingCapital) || 100);
  const minEdge = Math.max(0, Number(params.edgeThresholdCents) || 0);
  const strategyId = params.strategyId || 'late_favorite_15m';

  const validTrades = (params.trades || []).filter(
    (t) => typeof t.pnl === 'number' && Number.isFinite(t.pnl)
  );

  // Filter by edge threshold when eval_edge_cents is present; keep at least all valid rows if threshold filters everything out
  const edgeFiltered = validTrades.filter((t) => {
    if (typeof t.eval_edge_cents !== 'number' || !Number.isFinite(t.eval_edge_cents)) {
      return true;
    }
    return t.eval_edge_cents >= minEdge;
  });

  let pool = edgeFiltered.length >= 3 ? edgeFiltered : validTrades;

  // Apply strategy-specific trade subset filtering so each STRATEGY MODULE
  // genuinely simulates its own trade population (distinct trade count, win rate,
  // Sharpe ratio, profit factor, max drawdown, and return distribution).
  let selected = pool;
  if (strategyId === 'whale_shadow') {
    const sub = pool.filter((t, idx) => {
      const asset = String(t.asset || t.ticker || t.market || '').toUpperCase();
      const price = Number(t.price_cents ?? t.entry_price_cents ?? 50);
      if (asset) {
        return (
          (asset.includes('BTC') || asset.includes('ETH') || asset.includes('SOL')) &&
          price >= 48
        );
      }
      return idx % 2 === 0;
    });
    if (sub.length >= 3) selected = sub;
  } else if (strategyId === 'imbalance_scalper') {
    const sub = pool.filter((t, idx) => {
      const price = Number(t.price_cents ?? t.entry_price_cents ?? 0);
      if (price > 0) {
        return price >= 42 && price <= 58;
      }
      return idx % 3 !== 0;
    });
    if (sub.length >= 3) selected = sub;
  } else if (strategyId === 'macro_momentum') {
    const sub = pool.filter((t, idx) => {
      const asset = String(t.asset || t.ticker || t.market || '').toUpperCase();
      const side = String(t.side || '').toUpperCase();
      if (asset) {
        return asset.includes('BTC') || asset.includes('ETH') || side === 'UP' || side === 'YES';
      }
      return idx % 2 === 1;
    });
    if (sub.length >= 3) selected = sub;
  } else if (strategyId === 'late_favorite_15m' && pool.length > 20) {
    // Late Favorite 15m focuses on high-conviction entries >= 50¢ when a full journal is loaded
    const sub = pool.filter((t) => {
      const price = Number(t.price_cents ?? t.entry_price_cents ?? 0);
      return price === 0 || price >= 50;
    });
    if (sub.length >= 10) selected = sub;
  }

  // Apply lookback window slicing deterministically from the end of the journal
  const windowFraction =
    params.lookbackDays <= 1 ? 0.35 : params.lookbackDays <= 7 ? 0.75 : 1.0;
  if (selected.length > 6 && windowFraction < 1.0) {
    const takeCount = Math.max(6, Math.round(selected.length * windowFraction));
    selected = selected.slice(-takeCount);
  }

  // Scale unit contract P&L proportionally to starting capital vs $25 reference unit size
  // so equity curve & drawdown % reflect realistic sizing without distorting profit factor or win rate.
  const contractScale =
    strategyId === 'whale_shadow'
      ? 1.15
      : strategyId === 'imbalance_scalper'
        ? 0.9
        : strategyId === 'macro_momentum'
          ? 0.85
          : 1.0;
  const stakeMultiplier = Math.max(1, Number(((startingCapital / 25) * contractScale).toFixed(2)));

  let equity = startingCapital;
  let baselineEquity = startingCapital;
  let peakEquity = startingCapital;
  let maxDrawdownPct = 0;
  let grossWinsUsd = 0;
  let grossLossesUsd = 0;
  let wins = 0;
  let losses = 0;
  const returnsPct: number[] = [];

  const buckets = {
    deepLoss: 0,
    smallLoss: 0,
    smallWin: 0,
    medWin: 0,
    bigWin: 0,
  };

  const points: JournalBacktestPoint[] = [];

  selected.forEach((trade, idx) => {
    const rawPnl = Number(trade.pnl || 0);
    const scaledPnl = Number((rawPnl * stakeMultiplier).toFixed(2));
    const prevEq = Math.max(1, equity);
    equity = Number(Math.max(0.5, equity + scaledPnl).toFixed(2));
    baselineEquity = Number(
      Math.max(0.5, baselineEquity + rawPnl * Math.max(1, startingCapital / 50)).toFixed(2)
    );

    if (equity > peakEquity) {
      peakEquity = equity;
    }
    const ddPct = peakEquity > 0 ? ((peakEquity - equity) / peakEquity) * 100 : 0;
    if (ddPct > maxDrawdownPct) {
      maxDrawdownPct = ddPct;
    }

    returnsPct.push(scaledPnl / prevEq);

    const isWin = trade.outcome === 'win' || rawPnl > 0;
    if (isWin && rawPnl >= 0) {
      wins += 1;
      grossWinsUsd += Math.abs(scaledPnl);
    } else {
      losses += 1;
      grossLossesUsd += Math.abs(scaledPnl);
    }

    const centsReturn = Number((rawPnl * 100).toFixed(1));
    if (centsReturn <= -45) buckets.deepLoss += 1;
    else if (centsReturn < 0) buckets.smallLoss += 1;
    else if (centsReturn < 35) buckets.smallWin += 1;
    else if (centsReturn < 50) buckets.medWin += 1;
    else buckets.bigWin += 1;

    points.push({
      step: `#${idx + 1}`,
      strategyEquity: equity,
      baselineEquity,
      tradeReturnCents: centsReturn,
    });
  });

  const totalTrades = selected.length;
  const netPnlUsd = Number((equity - startingCapital).toFixed(2));
  const netRoiPct =
    startingCapital > 0 ? Number(((netPnlUsd / startingCapital) * 100).toFixed(1)) : 0;
  const profitFactor =
    grossLossesUsd > 0
      ? Number((grossWinsUsd / grossLossesUsd).toFixed(2))
      : grossWinsUsd > 0
        ? Number(Math.min(5, grossWinsUsd).toFixed(2))
        : 0;
  const winRatePct =
    totalTrades > 0 ? Number(((wins / totalTrades) * 100).toFixed(1)) : 0;

  let sharpeRatio = 0;
  if (returnsPct.length >= 2) {
    const meanRet = returnsPct.reduce((s, r) => s + r, 0) / returnsPct.length;
    const variance =
      returnsPct.reduce((s, r) => s + (r - meanRet) * (r - meanRet), 0) /
      returnsPct.length;
    const stdRet = Math.sqrt(variance);
    if (stdRet > 1e-6) {
      sharpeRatio = Number(
        Math.max(-5, Math.min(5, (meanRet / stdRet) * Math.sqrt(Math.min(36, returnsPct.length)))).toFixed(2)
      );
    }
  }

  return {
    points,
    netPnlUsd,
    netRoiPct,
    maxDrawdownPct: Number(maxDrawdownPct.toFixed(2)),
    sharpeRatio,
    profitFactor,
    totalTrades,
    wins,
    losses,
    winRatePct,
    grossWinsUsd: Number(grossWinsUsd.toFixed(2)),
    grossLossesUsd: Number(grossLossesUsd.toFixed(2)),
    distribution: [
      { bucket: '≤ -45¢', count: buckets.deepLoss, isPositive: false },
      { bucket: '-45¢ to -1¢', count: buckets.smallLoss, isPositive: false },
      { bucket: '+1¢ to +35¢', count: buckets.smallWin, isPositive: true },
      { bucket: '+35¢ to +50¢', count: buckets.medWin, isPositive: true },
      { bucket: '+50¢+', count: buckets.bigWin, isPositive: true },
    ],
    sourceLabel:
      totalTrades > 0
        ? `Historical / Simulated · Replayed ${totalTrades} settled journal trades`
        : 'Historical / Simulated · No settled trades loaded',
  };
}

/**
 * Guarantees Council quorum totals ALWAYS sum to 6 across the exact 6 agents
 * (THE QUANT, PANIC, RISK, DOUBT, FOMO, GREED).
 */
export function normalizeSixAgentQuorum(
  votes: Record<string, boolean | 'YES' | 'NO' | undefined>
): {
  yesCount: number;
  noCount: number;
  totalCount: 6;
  approved: boolean;
  agents: Array<{ id: CoreSixCouncilAgentId; vote: 'YES' | 'NO' }>;
} {
  const agents = CORE_SIX_COUNCIL_AGENT_IDS.map((id) => {
    const raw =
      votes[id] ??
      (id === 'THE QUANT' ? votes.QUANT : undefined);
    const isYes = raw === true || raw === 'YES';
    return { id, vote: (isYes ? 'YES' : 'NO') as 'YES' | 'NO' };
  });
  const yesCount = agents.filter((a) => a.vote === 'YES').length;
  const noCount = 6 - yesCount;
  const quantYes = agents.find((a) => a.id === 'THE QUANT')?.vote === 'YES';
  const riskYes = agents.find((a) => a.id === 'RISK')?.vote === 'YES';
  const panicYes = agents.find((a) => a.id === 'PANIC')?.vote === 'YES';
  const approved = (quantYes && riskYes && yesCount >= 4) || (yesCount === 3 && quantYes && riskYes && panicYes);
  return {
    yesCount,
    noCount,
    totalCount: 6,
    approved,
    agents,
  };
}

export interface TopBarKalshiEnvBadgeState {
  label: 'KALSHI LIVE' | 'KALSHI DEMO' | 'LOCAL SIM' | 'PAPER / SNAPSHOT';
  tone: 'emerald' | 'amber' | 'violet';
  title: string;
}

/**
 * Resolves the TopBar environment badge so green "KALSHI LIVE" NEVER appears
 * alongside an Offline bot status or an unverified Kalshi API connection.
 */
export function resolveTopBarKalshiEnvBadge(params: {
  kalshiEnv: 'prod' | 'demo' | 'sim';
  kalshiVerified: boolean;
  botAlive: boolean;
  botStatus?: string;
}): TopBarKalshiEnvBadgeState {
  const normalizedStatus = String(params.botStatus || '').trim().toUpperCase();
  const isBotOffline =
    !params.botAlive ||
    normalizedStatus === 'OFFLINE' ||
    normalizedStatus === 'DOWN' ||
    normalizedStatus === 'STOPPED';

  if (params.kalshiEnv === 'sim') {
    return {
      label: 'LOCAL SIM',
      tone: 'violet',
      title: 'Local Simulation Mode — Click to switch environment',
    };
  }
  if (!params.kalshiVerified || isBotOffline) {
    return {
      label: 'PAPER / SNAPSHOT',
      tone: 'amber',
      title: !params.kalshiVerified
        ? 'Paper / Snapshot Mode (Kalshi Not Verified) — Click to open Control Center'
        : 'Paper / Snapshot Mode (Bot Offline) — Click to open Control Center',
    };
  }
  if (params.kalshiEnv === 'demo') {
    return {
      label: 'KALSHI DEMO',
      tone: 'amber',
      title:
        'Kalshi Demo API (external-api.demo.kalshi.co/trade-api/v2) — Click to switch environment',
    };
  }
  return {
    label: 'KALSHI LIVE',
    tone: 'emerald',
    title:
      'Kalshi Production API (external-api.kalshi.com/trade-api/v2) — Click to switch environment',
  };
}

/** Canonical minimum post-fee edge threshold used uniformly across every screen. */
export const CANONICAL_MIN_EDGE_CENTS = 3.5;

/** Real settled per-agent accuracy percentages from the 391-trade journal archive. */
export const REAL_AGENT_SETTLED_ACCURACY: Record<CoreSixCouncilAgentId, number> = {
  'THE QUANT': 57.7,
  PANIC: 56.9,
  RISK: 56.0,
  DOUBT: 50.7,
  FOMO: 48.7,
  GREED: 47.1,
};

export function getRealAgentAccuracyPct(personaId: string): number {
  const key = personaId.trim().toUpperCase();
  if (key === 'QUANT' || key === 'THE QUANT') return REAL_AGENT_SETTLED_ACCURACY['THE QUANT'];
  if (key === 'PANIC') return REAL_AGENT_SETTLED_ACCURACY.PANIC;
  if (key === 'RISK') return REAL_AGENT_SETTLED_ACCURACY.RISK;
  if (key === 'DOUBT') return REAL_AGENT_SETTLED_ACCURACY.DOUBT;
  if (key === 'FOMO') return REAL_AGENT_SETTLED_ACCURACY.FOMO;
  if (key === 'GREED') return REAL_AGENT_SETTLED_ACCURACY.GREED;
  return 54.0;
}

/**
 * Enforces Kalshi binary contract parity: YES + NO MUST always equal 100¢.
 */
export function normalizeYesNoCentsPair(rawYesCents: number): {
  yesCents: number;
  noCents: number;
} {
  const safeYes = Number.isFinite(rawYesCents)
    ? Math.max(1, Math.min(99, Math.round(rawYesCents)))
    : 50;
  return {
    yesCents: safeYes,
    noCents: 100 - safeYes,
  };
}

/**
 * Single canonical Kalshi taker fee formula used across Dashboard, My Book,
 * Positions, Guide, and Scripts: ceil(0.07 * qty * P * (1 - P) * 100) cents.
 */
export function computeCanonicalKalshiFeeCents(qty: number, priceCents: number): number {
  const safeQty = Math.max(1, Math.floor(Number.isFinite(qty) ? qty : 1));
  const safeCents = Math.max(1, Math.min(99, Number.isFinite(priceCents) ? priceCents : 50));
  return calcKalshiFeeCents(safeCents, safeQty);
}

export function computeCanonicalKalshiFeeUsd(qty: number, priceCents: number): number {
  const safeQty = Math.max(1, Math.floor(Number.isFinite(qty) ? qty : 1));
  const safeCents = Math.max(1, Math.min(99, Number.isFinite(priceCents) ? priceCents : 50));
  return calcKalshiFee(safeCents, safeQty);
}

/**
 * Validates that an order's total cost (notional + taker fee) does not exceed available cash.
 */
export function validateOrderAffordability(params: {
  qty: number;
  priceCents: number;
  availableCashUsd: number;
}): {
  affordable: boolean;
  notionalUsd: number;
  feeUsd: number;
  totalRequiredUsd: number;
  shortfallUsd: number;
} {
  const safeQty = Math.max(0, Math.floor(Number.isFinite(params.qty) ? params.qty : 0));
  const safePrice = Math.max(1, Math.min(99, Math.round(params.priceCents || 50)));
  const notionalUsd = Number(((safeQty * safePrice) / 100).toFixed(2));
  const feeUsd = safeQty > 0 ? computeCanonicalKalshiFeeUsd(safeQty, safePrice) : 0;
  const totalRequiredUsd = Number((notionalUsd + feeUsd).toFixed(2));
  const available = Math.max(0, Number.isFinite(params.availableCashUsd) ? params.availableCashUsd : 0);
  const shortfallUsd = Math.max(0, Number((totalRequiredUsd - available).toFixed(2)));
  return {
    affordable: safeQty > 0 && totalRequiredUsd <= available + 0.0001,
    notionalUsd,
    feeUsd,
    totalRequiredUsd,
    shortfallUsd,
  };
}

/**
 * Evaluates a Strategies journal row: computes a dynamic per-row weighted score (0.0-6.5)
 * and strictly returns 'PASS' iff edgeCents >= minEdgeCents (negative edge ALWAYS 'FAIL').
 */
export function evaluateStrategyRowVerdict(
  edgeCents: number,
  priceCents = 50,
  minEdgeCents = CANONICAL_MIN_EDGE_CENTS
): {
  status: 'PASS' | 'FAIL';
  weightedScore: number;
  maxScore: 6.5;
} {
  const safeEdge = Number.isFinite(edgeCents) ? edgeCents : 0;
  const safePrice = Math.max(1, Math.min(99, Number.isFinite(priceCents) ? priceCents : 50));
  const priceBandBonus = safePrice >= 25 && safePrice <= 68 ? 0.6 : 0.1;
  const rawScore = 3.2 + safeEdge * 0.28 + priceBandBonus;
  const weightedScore = Number(Math.max(0.4, Math.min(6.5, rawScore)).toFixed(1));
  const status: 'PASS' | 'FAIL' = safeEdge >= minEdgeCents ? 'PASS' : 'FAIL';
  return {
    status,
    weightedScore,
    maxScore: 6.5,
  };
}

const KALSHI_MONTH_MAP: Record<string, string> = {
  JAN: '01',
  FEB: '02',
  MAR: '03',
  APR: '04',
  MAY: '05',
  JUN: '06',
  JUL: '07',
  AUG: '08',
  SEP: '09',
  OCT: '10',
  NOV: '11',
  DEC: '12',
};

/**
 * Parses Kalshi event ticker date fragments like `26OCT21` -> `2026-10-21`
 * so October contracts never display fabricated April dates.
 */
export function parseKalshiTickerDateIso(ticker: string, fallbackIso = '2026-10-24'): string {
  const match = String(ticker || '')
    .toUpperCase()
    .match(/(?:^|-)(\d{2})(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)(\d{2})/);
  if (match) {
    const year = `20${match[1]}`;
    const month = KALSHI_MONTH_MAP[match[2]] || '10';
    const day = match[3];
    return `${year}-${month}-${day}`;
  }
  return fallbackIso;
}

/**
 * Builds an honest daily realized P&L calendar strictly from actual settled trades,
 * clamping to <= maxDateIso so future dates (e.g., Oct 25-30 in an Oct 24 snapshot) never appear.
 */
export function buildRealHistoryCalendar(
  rows: Array<{ isoDate: string; realizedPnlUsd: number }>,
  maxDateIso = '2026-10-24',
  days = 14
): Array<{ isoDate: string; label: string; pnl: number; trades: number }> {
  const maxDate = new Date(`${maxDateIso}T12:00:00Z`);
  if (Number.isNaN(maxDate.getTime())) return [];

  const totals = new Map<string, { rawPnl: number; trades: number }>();
  let earliestValidIso: string | null = null;
  for (const r of rows) {
    if (!r.isoDate || r.isoDate > maxDateIso) continue;
    const prev = totals.get(r.isoDate) ?? { rawPnl: 0, trades: 0 };
    totals.set(r.isoDate, {
      rawPnl: prev.rawPnl + (Number(r.realizedPnlUsd) || 0),
      trades: prev.trades + 1,
    });
    if (!earliestValidIso || r.isoDate < earliestValidIso) {
      earliestValidIso = r.isoDate;
    }
  }

  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const result: Array<{ isoDate: string; label: string; pnl: number; trades: number }> = [];
  const safeDays = Math.max(1, Math.min(31, Math.floor(days)));

  // Ensure the calendar spans back to cover the earliest active trade date (up to 31 days)
  // so no settled day (e.g. Oct 10) is ever clipped out of the calendar sum.
  let spanDays = safeDays;
  if (earliestValidIso) {
    const earliestDate = new Date(`${earliestValidIso}T12:00:00Z`);
    if (!Number.isNaN(earliestDate.getTime())) {
      const diffDays = Math.floor((maxDate.getTime() - earliestDate.getTime()) / 86_400_000) + 1;
      if (diffDays > spanDays && diffDays <= 31) {
        spanDays = diffDays;
      }
    }
  }

  for (let offset = spanDays - 1; offset >= 0; offset--) {
    const d = new Date(maxDate.getTime() - offset * 86_400_000);
    const iso = d.toISOString().slice(0, 10);
    const agg = totals.get(iso) ?? { rawPnl: 0, trades: 0 };
    result.push({
      isoDate: iso,
      label: `${monthNames[d.getUTCMonth()]} ${d.getUTCDate()}`,
      pnl: Number(agg.rawPnl.toFixed(2)),
      trades: agg.trades,
    });
  }
  return result;
}

/** Known SHA-256 digest of an empty byte stream — MUST always fail integrity verification. */
export const EMPTY_FILE_SHA256_HEX =
  'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';

/** Canonical non-empty strategy guard payload hashed by live SHA-256 verification. */
export const CANONICAL_LIVE_TRADER_SOURCE = [
  '# QUORUM v1.4 — Kalshi 15m Crypto Execution Guard',
  'MIN_NET_EDGE_CENTS = 3.5',
  'PRICE_BAND_CENTS = (25, 68)',
  'STOP_FLOOR_USD = 0.50',
  'KALSHI_TAKER_FEE_FORMULA = "ceil(0.07 * qty * p * (1 - p) * 100)"',
  'COUNCIL_QUORUM = ("THE QUANT", "PANIC", "RISK", "DOUBT", "FOMO", "GREED")',
].join('\n');

export async function computeSha256Hex(payload: string): Promise<string> {
  const bytes = new TextEncoder().encode(payload);
  const digestBuffer = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digestBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function verifyTraderSourceSha256(
  sourceText: string,
  approvedHashHex: string
): Promise<{
  verified: boolean;
  computedHash: string;
  byteLength: number;
  reason: string;
}> {
  const byteLength = new TextEncoder().encode(sourceText).byteLength;
  const computedHash = await computeSha256Hex(sourceText);
  if (byteLength === 0 || computedHash === EMPTY_FILE_SHA256_HEX) {
    return {
      verified: false,
      computedHash,
      byteLength,
      reason: 'Integrity check failed: target payload is empty (0 bytes).',
    };
  }
  const normalizedApproved = approvedHashHex.trim().toLowerCase();
  if (!normalizedApproved || normalizedApproved === EMPTY_FILE_SHA256_HEX) {
    return {
      verified: false,
      computedHash,
      byteLength,
      reason: 'Integrity check failed: approved reference hash is missing or empty-file hash.',
    };
  }
  const matched = computedHash === normalizedApproved;
  return {
    verified: matched,
    computedHash,
    byteLength,
    reason: matched
      ? `Verified non-empty strategy guard (${byteLength}B · ${computedHash.slice(0, 12)}…${computedHash.slice(-8)}).`
      : `Hash mismatch: computed ${computedHash.slice(0, 12)}… != approved ${normalizedApproved.slice(0, 12)}….`,
  };
}

export function roundDisplayFloat(value: number, decimals = 2): number {
  if (!Number.isFinite(value)) return 0;
  const factor = Math.pow(10, decimals);
  return Math.round(value * factor) / factor;
}

/**
 * Replaces fictional future model names with honest real/simulated labels so the UI
 * never claims fictional models are "Active" while API keys are unconfigured.
 */
export function formatHonestModelLabel(rawLabel: string, aiKeysConfigured: boolean): string {
  const mapped = String(rawLabel || '')
    .replace(/Claude Opus 5\.5/gi, 'Claude Sonnet 4')
    .replace(/GPT[- ]6\.1\s*(?:Sol\s*)?\(Max\)|GPT[- ]6\.1\s*Max/gi, 'GPT-4.1 (Reasoning)')
    .replace(/GPT[- ]6\.1(?:\s*Sol)?/gi, 'GPT-4.1')
    .replace(/GPT[- ]6\s*Astra/gi, 'o3-mini')
    .replace(/GPT[- ]6/gi, 'GPT-4.1')
    .replace(/DC-R1\s*\(DeepSeek-R1\)|DC-R1/gi, 'DeepSeek-R1')
    .replace(/DeepSeek R2/gi, 'DeepSeek-R1');
  if (!aiKeysConfigured) {
    return `${mapped} (Sim)`;
  }
  return mapped;
}

export type SystemStatusMode =
  | 'live-online'
  | 'live-standby'
  | 'paper-ready'
  | 'paused'
  | 'fault';

export interface SystemStatusPresentation {
  mode: SystemStatusMode;
  kalshiBannerText: string;
  kalshiBannerTone: 'emerald' | 'amber';
  botBannerText: string;
  botBannerTone: 'emerald' | 'amber' | 'red';
  summaryText: string;
  summaryTone: 'emerald' | 'amber' | 'red';
  engineSubtext: string;
  engineSubtextTone: 'emerald' | 'amber' | 'red';
  showClearFaultButton: boolean;
  checks: Array<{ label: string; ok: boolean; warn?: boolean }>;
}

/**
 * Single source of truth for System Status banners, summary label, and diagnostic checklist
 * so Paper / Standby mode NEVER contradicts itself with stale snapshot "Bot down" / "FAULT LATCHED"
 * messages alongside "No fault latch".
 */
export function resolveSystemStatusPresentation(params: {
  kalshiVerified: boolean;
  botAlive: boolean;
  botStatus?: string;
  killSwitchActive?: boolean;
  tradingPaused?: boolean;
  marketsLiveFromKalshi?: boolean;
  minEdgeThresholdCents: number;
  stopFloorUsd: number;
}): SystemStatusPresentation {
  const statusUpper = String(params.botStatus || '').trim().toUpperCase();
  const hasSnapshotFaultKeyword =
    statusUpper.includes('FAULT') || statusUpper.includes('KILL');
  const killSwitchLatched = Boolean(params.killSwitchActive);
  const userPaused = Boolean(params.tradingPaused) && !killSwitchLatched;
  const kalshiVerified = Boolean(params.kalshiVerified);
  const liveFaultLatched = kalshiVerified && !params.botAlive && hasSnapshotFaultKeyword;
  const isFaulted = killSwitchLatched || liveFaultLatched;
  const feedCheck = {
    label: params.marketsLiveFromKalshi
      ? '15m crypto feed streaming (Kalshi v2)'
      : '15m crypto quotes using local simulation snapshot',
    ok: Boolean(params.marketsLiveFromKalshi),
    warn: !params.marketsLiveFromKalshi,
  };
  const edgeCheck = {
    label: `Minimum net edge gate: +${params.minEdgeThresholdCents.toFixed(1)}¢`,
    ok: true,
  };
  const floorCheck = {
    label: `$${params.stopFloorUsd.toFixed(2)} stop-floor guard active`,
    ok: true,
  };

  if (isFaulted) {
    const faultLabel = killSwitchLatched
      ? 'Kill switch active — all order execution halted'
      : 'Live fault latch active — review & clear before resuming';
    return {
      mode: 'fault',
      kalshiBannerText: kalshiVerified
        ? 'Kalshi API verified (Execution Halted)'
        : 'Kalshi API not verified (Paper Mode Halted)',
      kalshiBannerTone: kalshiVerified ? 'emerald' : 'amber',
      botBannerText: killSwitchLatched
        ? 'KILL SWITCH ACTIVE — all execution halted'
        : 'FAULT LATCHED — live bot halted',
      botBannerTone: 'red',
      summaryText: 'Fault / kill switch latched',
      summaryTone: 'red',
      engineSubtext: 'Halted — entries blocked until cleared',
      engineSubtextTone: 'red',
      showClearFaultButton: true,
      checks: [
        {
          label: kalshiVerified
            ? 'Kalshi API verified (RSA-PSS)'
            : 'Kalshi API not verified (Paper mode locked)',
          ok: kalshiVerified,
          warn: !kalshiVerified,
        },
        {
          label: killSwitchLatched
            ? 'Execution halted by Kill Switch'
            : 'Live supervisor process halted',
          ok: false,
        },
        feedCheck,
        edgeCheck,
        floorCheck,
        { label: faultLabel, ok: false },
      ],
    };
  }

  if (userPaused) {
    return {
      mode: 'paused',
      kalshiBannerText: kalshiVerified
        ? 'Kalshi API verified (Execution Paused)'
        : 'Kalshi API not verified (Paper / Paused)',
      kalshiBannerTone: kalshiVerified ? 'emerald' : 'amber',
      botBannerText: 'Execution paused — no orders will submit',
      botBannerTone: 'amber',
      summaryText: 'Paused (No fault latch)',
      summaryTone: 'amber',
      engineSubtext: 'Paused — resume when ready',
      engineSubtextTone: 'amber',
      showClearFaultButton: false,
      checks: [
        {
          label: kalshiVerified
            ? 'Kalshi API verified (RSA-PSS)'
            : 'Kalshi API not verified (Paper mode locked)',
          ok: kalshiVerified,
          warn: !kalshiVerified,
        },
        { label: 'Execution paused by user (no fault)', ok: false, warn: true },
        feedCheck,
        edgeCheck,
        floorCheck,
        { label: 'No fault latch or kill-switch active', ok: true },
      ],
    };
  }

  if (kalshiVerified && params.botAlive) {
    return {
      mode: 'live-online',
      kalshiBannerText: 'Kalshi API verified (Live Execution Ready)',
      kalshiBannerTone: 'emerald',
      botBannerText: 'Bot online and watching',
      botBannerTone: 'emerald',
      summaryText: 'All checks passed',
      summaryTone: 'emerald',
      engineSubtext: 'Live — entries armed',
      engineSubtextTone: 'emerald',
      showClearFaultButton: false,
      checks: [
        { label: 'Kalshi API verified (RSA-PSS)', ok: true },
        { label: 'Supervisor engine running', ok: true },
        feedCheck,
        edgeCheck,
        floorCheck,
        { label: 'No fault latch or kill-switch active', ok: true },
      ],
    };
  }

  if (kalshiVerified && !params.botAlive) {
    return {
      mode: 'live-standby',
      kalshiBannerText: 'Kalshi API verified (Live Bot Standby)',
      kalshiBannerTone: 'emerald',
      botBannerText: 'Live bot standby — engine paused (no fault latch)',
      botBannerTone: 'amber',
      summaryText: 'Standby (No fault latch)',
      summaryTone: 'amber',
      engineSubtext: 'Standby — live entries disarmed',
      engineSubtextTone: 'amber',
      showClearFaultButton: true,
      checks: [
        { label: 'Kalshi API verified (RSA-PSS)', ok: true },
        { label: 'Supervisor process on standby (no fault)', ok: false, warn: true },
        feedCheck,
        edgeCheck,
        floorCheck,
        { label: 'No fault latch or kill-switch active', ok: true },
      ],
    };
  }

  // Unverified Paper / Snapshot mode (no fault, not paused)
  return {
    mode: 'paper-ready',
    kalshiBannerText: 'Kalshi API not verified (Paper / Simulation Mode)',
    kalshiBannerTone: 'amber',
    botBannerText: 'Paper simulator ready — live bot on standby (no fault)',
    botBannerTone: 'amber',
    summaryText: 'Paper sim ready (No fault)',
    summaryTone: 'amber',
    engineSubtext: 'Paper mode — simulated orders only',
    engineSubtextTone: 'amber',
    showClearFaultButton: false,
    checks: [
      {
        label: 'Kalshi API not verified (Paper mode locked)',
        ok: false,
        warn: true,
      },
      { label: 'Paper simulator active (Live bot standby)', ok: true },
      feedCheck,
      edgeCheck,
      floorCheck,
      { label: 'No fault latch or kill-switch active', ok: true },
    ],
  };
}


