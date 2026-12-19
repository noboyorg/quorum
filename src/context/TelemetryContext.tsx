import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AlertTriangle, CheckCircle2, KeyRound, RefreshCw } from 'lucide-react';
import { kryptSecureFetch } from '../lib/botctlClient';
import { useSaaS } from './SaaSContext';
import { emitGlobalToast } from '../components/ToastProvider';
import {
  CANONICAL_MIN_EDGE_CENTS,
  CORE_SIX_COUNCIL_AGENT_IDS,
  CoreSixCouncilAgentId,
  SettledJournalTradeRow,
  computeCanonicalKalshiFeeCents,
  normalizeSixAgentQuorum,
  normalizeYesNoCentsPair,
} from '../utils/telemetryHelpers';
import {
  calcKalshiFeeCents,
  computeBoundedMeanRevertingTickCents,
  computeCanonicalContractEdge,
  normalizeKalshiQuoteCents,
} from '../utils/kalshiMath';
import {
  DEFAULT_PAPER_BASELINE_CASH_USD,
  DEFAULT_STOP_FLOOR_USD,
  LedgerCloseActionResult,
  LedgerExecutionMode,
  LedgerFeedbackPulse,
  LedgerOpenPosition,
  LedgerOrderActionResult,
  PaperPortfolioLedgerState,
  applyLedgerBuyOrder,
  applyLedgerContractSettlement,
  applyLedgerMarkToMarket,
  applyLedgerPricePulse,
  applyLedgerSellToClose,
  clearPersistedPaperLedger,
  computeLedgerOrderCost,
  createBaselinePaperLedger,
  extractSeriesTicker,
  loadPersistedPaperLedger,
  round2,
  savePersistedPaperLedger,
} from '../utils/portfolioLedger';

export interface SessionLogEvent {
  id: string;
  ts: string;
  iso: string;
  tag: '[SESSION]' | '[ORDER]' | '[SYNC]' | '[KILL-SWITCH]' | '[SAFETY]' | '[PING]';
  level: 'INFO' | 'EXEC' | 'WARN' | 'FAULT';
  text: string;
}

export interface UnifiedMarketQuote {
  symbol: 'BTC' | 'ETH' | 'SOL' | 'DOGE' | 'XRP';
  seriesTicker: 'KXBTC15M' | 'KXETH15M' | 'KXSOL15M' | 'KXDOGE15M' | 'KXXRP15M';
  ticker: string;
  title: string;
  yesBidCents: number;
  yesAskCents: number;
  noBidCents: number;
  noAskCents: number;
  fairValueCents: number;
  feeCents: number;
  edgeCents: number;
  volume24h: number;
  closeTime: string;
  spotUsd: number | null;
  strikeUsd: number | null;
  distancePct: number | null;
}

export interface UnifiedCouncilSummary {
  yesCount: number;
  noCount: number;
  totalCount: 6;
  approved: boolean;
  agents: Array<{ id: CoreSixCouncilAgentId; vote: 'YES' | 'NO' }>;
  ticker: string;
  engineLabel: string;
}

export interface ExecuteLedgerBuyInput {
  ticker: string;
  side: 'YES' | 'NO';
  priceCents: number;
  qty: number;
  sourceLabel?: string;
}

export interface SellCloseByTickerInput {
  ticker: string;
  side: 'YES' | 'NO';
  exitCents?: number;
}

export interface TelemetryContextValue {
  loading: boolean;
  isSyncing: boolean;
  networkDegradedReason: string | null;
  lastUpdatedIso: string | null;
  // Portfolio & Balance (Single Reactive Ledger Store for 2D + 3D)
  ledgerMode: LedgerExecutionMode;
  cashUsd: number;
  equityUsd: number;
  positionsValueUsd: number;
  openExposureUsd: number;
  unrealizedPnlUsd: number;
  sessionPnlUsd: number;
  stopFloorUsd: number;
  floorBufferUsd: number;
  minEdgeThresholdCents: number;
  openPositions: LedgerOpenPosition[];
  ordersToday: number;
  // Settled Journal Stats (Single Source of Truth)
  settledWins: number;
  settledLosses: number;
  settledTotalTrades: number;
  settledWinRatePct: number;
  settledRealizedPnlUsd: number;
  winPotUsd: number;
  lossPotUsd: number;
  settledTrades: SettledJournalTradeRow[];
  signalsScanned: number;
  // Reactive Ledger Actions
  executeLedgerBuy: (input: ExecuteLedgerBuyInput) => LedgerOrderActionResult;
  sellClosePosition: (positionId: string, exitCentsOverride?: number) => LedgerCloseActionResult;
  sellCloseByTickerAndLeg: (input: SellCloseByTickerInput) => LedgerCloseActionResult;
  settlePosition: (positionId: string, won: boolean) => LedgerCloseActionResult;
  recordOrbitalSettlement: (won: boolean, amountUsd: number, ticker?: string) => void;
  pulseMarketTick: (stepDelta?: number) => void;
  resetPaperLedger: () => void;
  syncLivePortfolioNow: () => Promise<void>;
  lastLedgerPulse: LedgerFeedbackPulse | null;
  // Markets (Single Source of Truth across Dashboard, Simple Trade, Perpetuals, AI Agents)
  markets: UnifiedMarketQuote[];
  marketsBySeries: Record<string, UnifiedMarketQuote>;
  marketsSourceLabel: string;
  // Honesty & Verification Flags
  kalshiVerified: boolean;
  marketsLiveFromKalshi: boolean;
  isSnapshotFallback: boolean;
  aiKeysConfigured: boolean;
  aiEngineLabel: string;
  localOnlyAiMode: boolean;
  setLocalOnlyAiMode: (enabled: boolean) => void;
  // Global Kill Switch & Pause Execution Guard
  killSwitchActive: boolean;
  tradingPaused: boolean;
  executionHalted: boolean;
  executionHaltReason: string | null;
  setKillSwitchActive: (active: boolean) => void;
  setTradingPaused: (paused: boolean) => void;
  // Real Current-Session Event Log (max 500 rolling entries, secrets redacted)
  sessionEvents: SessionLogEvent[];
  recordSessionEvent: (
    tag: SessionLogEvent['tag'],
    level: SessionLogEvent['level'],
    text: string
  ) => void;
  clearSessionEvents: () => void;
  // Exact 6-Agent Council Quorum
  councilSummary: UnifiedCouncilSummary;
  refreshTelemetry: () => Promise<void>;
}

const SERIES_SPECS: Array<{
  symbol: UnifiedMarketQuote['symbol'];
  seriesTicker: UnifiedMarketQuote['seriesTicker'];
  defaultTitle: string;
  defaultYesAsk: number;
  defaultYesBid: number;
  defaultVolume: number;
  defaultSpotUsd: number;
  edgeOffset: number;
}> = [
  {
    symbol: 'BTC',
    seriesTicker: 'KXBTC15M',
    defaultTitle: 'Bitcoin 15-Minute Up/Down',
    defaultYesAsk: 52,
    defaultYesBid: 50,
    defaultVolume: 184920,
    defaultSpotUsd: 91940.5,
    edgeOffset: 6.2,
  },
  {
    symbol: 'ETH',
    seriesTicker: 'KXETH15M',
    defaultTitle: 'Ethereum 15-Minute Up/Down',
    defaultYesAsk: 51,
    defaultYesBid: 49,
    defaultVolume: 112400,
    defaultSpotUsd: 3185.4,
    edgeOffset: 5.9,
  },
  {
    symbol: 'SOL',
    seriesTicker: 'KXSOL15M',
    defaultTitle: 'Solana 15-Minute Up/Down',
    defaultYesAsk: 50,
    defaultYesBid: 48,
    defaultVolume: 89310,
    defaultSpotUsd: 196.8,
    edgeOffset: 5.6,
  },
  {
    symbol: 'DOGE',
    seriesTicker: 'KXDOGE15M',
    defaultTitle: 'Dogecoin 15-Minute Up/Down',
    defaultYesAsk: 49,
    defaultYesBid: 47,
    defaultVolume: 64150,
    defaultSpotUsd: 0.3485,
    edgeOffset: 4.3,
  },
  {
    symbol: 'XRP',
    seriesTicker: 'KXXRP15M',
    defaultTitle: 'XRP 15-Minute Up/Down',
    defaultYesAsk: 50,
    defaultYesBid: 48,
    defaultVolume: 51800,
    defaultSpotUsd: 2.384,
    edgeOffset: 4.1,
  },
];

function parseNumericPrice(val: unknown): number | null {
  if (typeof val === 'number' && Number.isFinite(val) && val > 0) return val;
  if (typeof val === 'string') {
    const cleaned = val.replace(/[$,\s]/g, '');
    const parsed = Number(cleaned);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return null;
}

function extractStrikeFromSubtitle(text?: string | null): number | null {
  if (!text) return null;
  const match = text.match(/\$([\d,]+(?:\.\d+)?)/);
  if (!match) return null;
  return parseNumericPrice(match[1]);
}

function clampCents(val: unknown, fallback: number): number {
  const num = Number(val);
  if (!Number.isFinite(num) || num <= 0) return fallback;
  const cents = num > 0 && num < 1 ? Math.round(num * 100) : Math.round(num);
  return Math.max(1, Math.min(99, cents));
}

const MONTH_ABBR = [
  'JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN',
  'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC',
] as const;

export function buildDynamic15mWindowTicker(seriesTicker: string, nowMs = Date.now()): string {
  const windowCloseMs = Math.ceil((nowMs + 1000) / (15 * 60_000)) * (15 * 60_000);
  const dt = new Date(windowCloseMs);
  const yy = String(dt.getUTCFullYear()).slice(-2);
  const mmm = MONTH_ABBR[dt.getUTCMonth()];
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  const hh = String(dt.getUTCHours()).padStart(2, '0');
  const mm = String(dt.getUTCMinutes()).padStart(2, '0');
  return `${seriesTicker}-${yy}${mmm}${dd}${hh}${mm}-${mm}`;
}

function buildUnifiedMarkets(rawList: unknown[]): UnifiedMarketQuote[] {
  const bySeriesRaw = new Map<string, Record<string, unknown>>();
  for (const item of rawList) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const ticker = String(rec.ticker || '').toUpperCase();
    const series = String(
      rec.series_ticker || (ticker.includes('-') ? ticker.split('-')[0] : ticker)
    ).toUpperCase();
    if (series && !bySeriesRaw.has(series)) {
      bySeriesRaw.set(series, rec);
    }
  }

  return SERIES_SPECS.map((spec) => {
    const raw = bySeriesRaw.get(spec.seriesTicker);
    const quote = normalizeKalshiQuoteCents({
      yesBid: raw?.yes_bid_cents ?? raw?.yes_bid ?? raw?.yes_bid_dollars,
      yesAsk: raw?.yes_ask_cents ?? raw?.yes_ask ?? raw?.yes_ask_dollars ?? raw?.last_price_cents,
      noBid: raw?.no_bid_cents ?? raw?.no_bid ?? raw?.no_bid_dollars,
      noAsk: raw?.no_ask_cents ?? raw?.no_ask ?? raw?.no_ask_dollars,
      lastPrice: raw?.last_price_cents ?? raw?.last_price ?? raw?.last_price_dollars,
      fallbackYesAsk: spec.defaultYesAsk,
      fallbackSpreadCents: 1,
    });
    const yesBidCents = quote.yesBidCents;
    const yesAskCents = quote.yesAskCents;
    const noBidCents = quote.noBidCents;
    const noAskCents = quote.noAskCents;
    const activeAskCents = yesAskCents >= 50 ? yesAskCents : noAskCents;
    const { feeCents, fairValueCents, edgeCents } = computeCanonicalContractEdge({
      askCents: activeAskCents,
      edgeOffsetCents: spec.edgeOffset,
    });
    const volume24h = Math.max(
      0,
      Math.round(Number(raw?.volume_24h ?? raw?.volume ?? spec.defaultVolume) || 0)
    );
    const priceDecimals = spec.symbol === 'DOGE' || spec.symbol === 'XRP' ? 4 : 2;
    const rawStrike =
      parseNumericPrice(raw?.floor_strike ?? raw?.strike_price ?? raw?.strike) ??
      extractStrikeFromSubtitle(String(raw?.yes_sub_title || raw?.subtitle || raw?.title || ''));
    const rawSpot = parseNumericPrice(raw?.spot_price ?? raw?.spot_usd);
    const strikeUsd = rawStrike ?? spec.defaultSpotUsd;
    const impliedTiltPct = ((yesAskCents - 50) / 50) * 0.48;
    const derivedSpot = Number(
      (strikeUsd * (1 + (Math.abs(impliedTiltPct) < 0.02 ? 0.04 : impliedTiltPct) / 100)).toFixed(
        priceDecimals
      )
    );
    const spotUsd = rawSpot ?? derivedSpot;
    const distancePct =
      spotUsd && strikeUsd && strikeUsd > 0
        ? Number((((spotUsd - strikeUsd) / strikeUsd) * 100).toFixed(2))
        : 0;

    const rawTickerStr = String(raw?.ticker || '').trim();
    const resolvedTicker =
      rawTickerStr && !/26OCT(?:21|22|23|24|25)/i.test(rawTickerStr)
        ? rawTickerStr
        : buildDynamic15mWindowTicker(spec.seriesTicker);
    const nextWindowIso = new Date(
      Math.ceil((Date.now() + 1000) / (15 * 60_000)) * (15 * 60_000)
    ).toISOString();

    return {
      symbol: spec.symbol,
      seriesTicker: spec.seriesTicker,
      ticker: resolvedTicker,
      title: String(raw?.title || spec.defaultTitle),
      yesBidCents,
      yesAskCents,
      noBidCents,
      noAskCents,
      fairValueCents,
      feeCents,
      edgeCents,
      volume24h,
      closeTime:
        rawTickerStr && !/26OCT/i.test(rawTickerStr) && (raw?.close_time || raw?.expiration_time)
          ? String(raw?.close_time || raw?.expiration_time)
          : nextWindowIso,
      spotUsd,
      strikeUsd,
      distancePct,
    };
  });
}

function parseLiveKalshiPositions(
  rawPositions: unknown,
  markets: UnifiedMarketQuote[]
): LedgerOpenPosition[] {
  if (!Array.isArray(rawPositions)) return [];
  const bySeries = new Map<string, UnifiedMarketQuote>();
  for (const m of markets) {
    bySeries.set(m.seriesTicker, m);
  }
  const nowIso = new Date().toISOString();
  const parsed: LedgerOpenPosition[] = [];
  for (let i = 0; i < rawPositions.length; i++) {
    const rec = rawPositions[i] as Record<string, unknown> | null;
    if (!rec || typeof rec !== 'object') continue;
    const ticker = String(rec.ticker || rec.market_ticker || '').trim();
    if (!ticker) continue;
    const rawQty = Number(rec.position ?? rec.qty ?? rec.count ?? 0);
    if (!Number.isFinite(rawQty) || rawQty === 0) continue;
    const side: 'YES' | 'NO' =
      String(rec.side || '').toUpperCase() === 'NO' || rawQty < 0 ? 'NO' : 'YES';
    const qty = Math.abs(Math.round(rawQty));
    const seriesTicker = extractSeriesTicker(ticker);
    const quote = bySeries.get(seriesTicker);
    const avgEntryCents = clampCents(
      rec.avg_entry_cents ?? rec.avgEntryCents ?? rec.average_price_cents ?? rec.price_cents,
      quote ? (side === 'YES' ? quote.yesAskCents : quote.noAskCents) : 50
    );
    const currentMarkCents = clampCents(
      rec.current_mark_cents ?? rec.currentMarkCents ?? rec.mark_cents,
      quote ? (side === 'YES' ? quote.yesBidCents : quote.noBidCents) : avgEntryCents
    );
    const costBasis = round2((qty * avgEntryCents) / 100);
    const marketVal = round2((qty * currentMarkCents) / 100);
    parsed.push({
      id: String(rec.id || `live-${ticker}-${side}-${i}`),
      ticker,
      seriesTicker,
      side,
      qty,
      avgEntryCents,
      currentMarkCents,
      entryFeeUsd: 0,
      totalCostUsd: costBasis,
      unrealizedPnlUsd: round2(marketVal - costBasis),
      expirySeconds: Number(rec.expirySeconds ?? 900) || 900,
      openedAtIso: String(rec.openedAtIso || nowIso),
      mode: 'live',
    });
  }
  return parsed;
}

const DEFAULT_MARKETS = buildUnifiedMarkets([]);

const TelemetryContext = createContext<TelemetryContextValue | null>(null);

interface BaselineSnapshotSeed {
  cashUsd: number;
  wins: number;
  losses: number;
  realizedPnlUsd: number;
  winPotUsd: number;
  lossPotUsd: number;
  settledTrades: SettledJournalTradeRow[];
}

export const TelemetryProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { serverAuthenticated } = useSaaS();
  const [loading, setLoading] = useState<boolean>(true);
  const [lastUpdatedIso, setLastUpdatedIso] = useState<string | null>(null);

  // Track whether paper ledger already exists in localStorage so baseline snapshot never clobbers user trades
  const persistedOnBootRef = useRef<boolean>(false);
  const baselineSeedRef = useRef<BaselineSnapshotSeed>({
    cashUsd: DEFAULT_PAPER_BASELINE_CASH_USD,
    wins: 237,
    losses: 154,
    realizedPnlUsd: 37.1,
    winPotUsd: 56.38,
    lossPotUsd: 19.28,
    settledTrades: [],
  });

  const [paperLedger, setPaperLedger] = useState<PaperPortfolioLedgerState>(() => {
    const persisted = loadPersistedPaperLedger();
    if (persisted) {
      persistedOnBootRef.current = true;
      return persisted;
    }
    return createBaselinePaperLedger({
      cashUsd: DEFAULT_PAPER_BASELINE_CASH_USD,
      stopFloorUsd: DEFAULT_STOP_FLOOR_USD,
      wins: 237,
      losses: 154,
      realizedPnlUsd: 37.1,
      winPotUsd: 56.38,
      lossPotUsd: 19.28,
    });
  });

  // Live Kalshi Portfolio state (active only when kalshiVerified === true)
  const [livePortfolio, setLivePortfolio] = useState<{
    cashUsd: number;
    equityUsd: number;
    positionsValueUsd: number;
    openExposureUsd: number;
    unrealizedPnlUsd: number;
    openPositions: LedgerOpenPosition[];
    realizedPnlUsd: number | null;
    wins: number | null;
    losses: number | null;
    ordersToday: number;
  }>({
    cashUsd: 0,
    equityUsd: 0,
    positionsValueUsd: 0,
    openExposureUsd: 0,
    unrealizedPnlUsd: 0,
    openPositions: [],
    realizedPnlUsd: null,
    wins: null,
    losses: null,
    ordersToday: 0,
  });

  const [signalsScanned, setSignalsScanned] = useState<number>(0);
  const [markets, setMarkets] = useState<UnifiedMarketQuote[]>(DEFAULT_MARKETS);
  const marketsRef = useRef<UnifiedMarketQuote[]>(DEFAULT_MARKETS);
  marketsRef.current = markets;

  const [marketsSourceLabel, setMarketsSourceLabel] = useState<string>('Snapshot Fallback');
  const [marketsLiveFromKalshi, setMarketsLiveFromKalshi] = useState<boolean>(false);
  const marketsLiveFromKalshiRef = useRef<boolean>(false);
  marketsLiveFromKalshiRef.current = marketsLiveFromKalshi;
  const [kalshiVerified, setKalshiVerified] = useState<boolean>(false);
  const kalshiVerifiedRef = useRef<boolean>(false);
  kalshiVerifiedRef.current = kalshiVerified;
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [networkDegradedReason, setNetworkDegradedReason] = useState<string | null>(null);
  const refreshInFlightRef = useRef<boolean>(false);
  const lastRefreshStartMsRef = useRef<number>(0);
  const lastBuyIdempotencyRef = useRef<{ key: string; ts: number } | null>(null);
  const lastCloseIdempotencyRef = useRef<{ key: string; ts: number } | null>(null);

  const [aiKeysConfigured, setAiKeysConfigured] = useState<boolean>(false);
  const [localOnlyAiMode, setLocalOnlyAiModeState] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('quorum_local_only_ai_mode_v1') === '1';
    } catch {
      return false;
    }
  });
  const setLocalOnlyAiMode = useCallback((enabled: boolean) => {
    setLocalOnlyAiModeState(enabled);
    try {
      window.localStorage.setItem('quorum_local_only_ai_mode_v1', enabled ? '1' : '0');
    } catch {
      // ignore storage write error
    }
  }, []);
  const [killSwitchActive, setKillSwitchActiveState] = useState<boolean>(false);
  const [tradingPaused, setTradingPausedState] = useState<boolean>(false);
  const killSwitchActiveRef = useRef<boolean>(false);
  const tradingPausedRef = useRef<boolean>(false);
  const setKillSwitchActive = useCallback((active: boolean) => {
    killSwitchActiveRef.current = active;
    setKillSwitchActiveState(active);
  }, []);
  const setTradingPaused = useCallback((paused: boolean) => {
    tradingPausedRef.current = paused;
    setTradingPausedState(paused);
  }, []);
  const executionHalted = killSwitchActive || tradingPaused;
  const executionHaltReason = killSwitchActive
    ? 'Execution halted: Emergency Kill Switch is active. Click Reset to resume.'
    : tradingPaused
      ? 'Execution paused: Operator paused trading. Resume live polling to place orders.'
      : null;

  const [lastLedgerPulse, setLastLedgerPulse] = useState<LedgerFeedbackPulse | null>(null);

  const paperLedgerRef = useRef<PaperPortfolioLedgerState>(paperLedger);
  paperLedgerRef.current = paperLedger;

  const [sessionEvents, setSessionEvents] = useState<SessionLogEvent[]>(() => {
    const now = new Date();
    return [
      {
        id: `sess-${now.getTime()}`,
        ts: now.toLocaleTimeString('en-US', { hour12: false }),
        iso: now.toISOString(),
        tag: '[SESSION]',
        level: 'INFO',
        text: 'Terminal booted with reactive Portfolio & Equity Accounting Ledger (Paper / Snapshot standby).',
      },
    ];
  });

  const scrubLogSecrets = (raw: string): string =>
    String(raw || '')
      .replace(/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g, '[REDACTED_PEM]')
      .replace(/(sk-[A-Za-z0-9_-]{12,}|AIza[0-9A-Za-z_-]{20,}|Bearer\s+[A-Za-z0-9._-]{12,})/g, '[REDACTED_SECRET]')
      .replace(/(https:\/\/discord\.com\/api\/webhooks\/)[^\s]+/gi, '$1••••')
      .replace(/\b(api[_-]?key|secret|token|password)\s*[:=]\s*[^\s,;]+/gi, '$1=[REDACTED]');

  const recordSessionEvent = useCallback(
    (tag: SessionLogEvent['tag'], level: SessionLogEvent['level'], text: string) => {
      const now = new Date();
      const entry: SessionLogEvent = {
        id: `sess-${now.getTime()}-${Math.random().toString(36).slice(2, 6)}`,
        ts: now.toLocaleTimeString('en-US', { hour12: false }),
        iso: now.toISOString(),
        tag,
        level,
        text: scrubLogSecrets(text),
      };
      setSessionEvents((prev) => [entry, ...prev].slice(0, 500));
    },
    []
  );

  const clearSessionEvents = useCallback(() => {
    setSessionEvents([]);
  }, []);

  const [councilVotesRaw, setCouncilVotesRaw] = useState<Record<string, boolean | 'YES' | 'NO'>>({
    'THE QUANT': 'YES',
    PANIC: 'YES',
    RISK: 'YES',
    DOUBT: 'NO',
    FOMO: 'YES',
    GREED: 'NO',
  });
  const [councilTicker, setCouncilTicker] = useState<string>('KXBTC15M');

  const emitPulse = useCallback((pulse: Omit<LedgerFeedbackPulse, 'id' | 'ts'>) => {
    const now = Date.now();
    setLastLedgerPulse({
      ...pulse,
      id: `pulse-${now}-${Math.random().toString(36).slice(2, 6)}`,
      ts: now,
    });
  }, []);

  const applyLivePortfolioPayload = useCallback(
    (pJson: Record<string, unknown> | null, fallbackCash: number): boolean => {
      if (!pJson || typeof pJson !== 'object') return false;
      const src = String(pJson.source || '').toLowerCase();
      const isLiveKalshi =
        Boolean(pJson.ok) &&
        (Boolean(pJson.connected) ||
          src.includes('kalshi-api-v2-live') ||
          src.includes('kalshi-live'));
      if (!isLiveKalshi) return false;

      const liveCash = round2(Number(pJson.cashUsd ?? pJson.balanceUsd ?? fallbackCash) || 0);
      const liveEq = round2(
        Number(pJson.totalEquityUsd ?? pJson.equityUsd ?? liveCash) || liveCash
      );
      const livePositions = parseLiveKalshiPositions(
        pJson.positions ?? pJson.openPositions ?? pJson.market_positions,
        marketsRef.current
      );
      const openValFromPositions = round2(
        livePositions.reduce((s, p) => s + (p.qty * p.currentMarkCents) / 100, 0)
      );
      const openExposure = round2(
        livePositions.reduce((s, p) => s + (p.qty * p.avgEntryCents) / 100, 0)
      );
      const livePosVal =
        livePositions.length > 0
          ? openValFromPositions
          : Math.max(0, round2(liveEq - liveCash));
      const unrealized = round2(livePosVal - openExposure);
      const liveRealized =
        typeof pJson.realizedPnlUsd === 'number' && Number.isFinite(pJson.realizedPnlUsd)
          ? round2(pJson.realizedPnlUsd)
          : null;
      const liveWins =
        typeof pJson.wins === 'number' && Number.isFinite(pJson.wins)
          ? Math.max(0, Math.round(pJson.wins))
          : null;
      const liveLosses =
        typeof pJson.losses === 'number' && Number.isFinite(pJson.losses)
          ? Math.max(0, Math.round(pJson.losses))
          : null;

      setLivePortfolio((prev) => ({
        cashUsd: liveCash,
        equityUsd: livePositions.length > 0 ? round2(liveCash + livePosVal) : liveEq,
        positionsValueUsd: livePosVal,
        openExposureUsd: openExposure > 0 ? openExposure : livePosVal,
        unrealizedPnlUsd: unrealized,
        openPositions: livePositions,
        realizedPnlUsd: liveRealized,
        wins: liveWins,
        losses: liveLosses,
        ordersToday:
          typeof pJson.ordersToday === 'number' && Number.isFinite(pJson.ordersToday)
            ? pJson.ordersToday
            : prev.ordersToday,
      }));
      return true;
    },
    []
  );

  const syncLivePortfolioNow = useCallback(async () => {
    if (!serverAuthenticated) return;
    try {
      const res = await kryptSecureFetch('/api/kalshi/portfolio', { cache: 'no-store' });
      if (!res.ok) return;
      const pJson = (await res.json().catch(() => null)) as Record<string, unknown> | null;
      const verified = applyLivePortfolioPayload(pJson, baselineSeedRef.current.cashUsd);
      setKalshiVerified(verified);
      setLastUpdatedIso(new Date().toISOString());
    } catch {
      /* ignore transient network errors */
    }
  }, [serverAuthenticated, applyLivePortfolioPayload]);

  const refreshTelemetry = useCallback(async () => {
    const nowMs = Date.now();
    if (refreshInFlightRef.current || nowMs - lastRefreshStartMsRef.current < 350) {
      return;
    }
    refreshInFlightRef.current = true;
    lastRefreshStartMsRef.current = nowMs;
    setIsSyncing(true);
    try {
      const [marketsRes, kryptRes, portfolioRes, keysRes] = await Promise.all([
        fetch('/api/markets/live', { cache: 'no-store' }).catch(() => null),
        fetch('/api/krypt-data', { cache: 'no-store' })
          .then((r) => (r.ok ? r : fetch('/krypt-data.json', { cache: 'no-store' })))
          .catch(() => fetch('/krypt-data.json', { cache: 'no-store' }).catch(() => null)),
        serverAuthenticated
          ? kryptSecureFetch('/api/kalshi/portfolio', { cache: 'no-store' }).catch(() => null)
          : Promise.resolve(null),
        serverAuthenticated
          ? kryptSecureFetch('/api/keys/status', { cache: 'no-store' }).catch(() => null)
          : Promise.resolve(null),
      ]);

      // Track non-blocking network/API degradation while preserving existing verified figures
      const marketsFailed = !marketsRes || !marketsRes.ok;
      const portfolioFailed = Boolean(serverAuthenticated && (!portfolioRes || !portfolioRes.ok));
      if (marketsFailed || portfolioFailed) {
        const status =
          (marketsRes && !marketsRes.ok ? marketsRes.status : 0) ||
          (portfolioRes && !portfolioRes.ok ? portfolioRes.status : 0);
        if (status === 429) {
          setNetworkDegradedReason(
            'Rate limited (HTTP 429) — holding last verified telemetry and retrying automatically.'
          );
        } else if (status >= 500) {
          setNetworkDegradedReason(
            `Market feed temporarily degraded (HTTP ${status}) — holding last verified figures and retrying automatically.`
          );
        } else {
          setNetworkDegradedReason(
            'Network offline or feed unreachable — holding last verified figures and recovering automatically.'
          );
        }
      } else {
        setNetworkDegradedReason(null);
      }

      // 1) Markets (single source of truth) + auto mark-to-market on open positions
      let latestMarkets = marketsRef.current;
      if (marketsRes && marketsRes.ok) {
        const mJson = await marketsRes.json().catch(() => null);
        const list = Array.isArray(mJson)
          ? mJson
          : Array.isArray(mJson?.markets)
            ? mJson.markets
            : [];
        if (list.length > 0) {
          latestMarkets = buildUnifiedMarkets(list);
          setMarkets(latestMarkets);
        }
        const src = String(mJson?.source || '').toLowerCase();
        const isLive =
          src.includes('kalshi') || src.includes('live') || src.includes('oracle');
        const isFallback = src.includes('fallback') || src.includes('snapshot') || !src;
        setMarketsLiveFromKalshi(isLive && !isFallback);
        setMarketsSourceLabel(
          isLive && !isFallback
            ? 'Kalshi Public REST v2'
            : 'Local Snapshot Fallback'
        );
      }

      // 2) Krypt Data Snapshot (baseline settled journal rows, W/L, baseline balance)
      let snapshotCash = baselineSeedRef.current.cashUsd;
      if (kryptRes && kryptRes.ok) {
        const kJson = await kryptRes.json().catch(() => null);
        if (kJson && typeof kJson === 'object') {
          const kalshi = kJson.kalshi || {};
          const sim = kJson.sim || {};
          snapshotCash =
            round2(Number(kalshi.cash ?? sim.balance ?? DEFAULT_PAPER_BASELINE_CASH_USD)) ||
            DEFAULT_PAPER_BASELINE_CASH_USD;
          const wins = Number(sim.wins ?? 0) || 0;
          const losses = Number(sim.losses ?? 0) || 0;
          setSignalsScanned(Number(sim.signalsScanned ?? 0) || 0);

          const ledgerWin = round2(Number(sim.ledgerPotAmount ?? 0) || 0);
          const ledgerLoss = round2(Number(sim.lossesPotAmount ?? 0) || 0);
          const realized = round2(ledgerWin - ledgerLoss);

          const rows = Array.isArray(kJson.journal_settlement_rows)
            ? (kJson.journal_settlement_rows as SettledJournalTradeRow[])
            : [];

          baselineSeedRef.current = {
            cashUsd: snapshotCash,
            wins,
            losses,
            realizedPnlUsd: realized,
            winPotUsd: ledgerWin,
            lossPotUsd: ledgerLoss,
            settledTrades: rows,
          };

          // Hydrate baseline into Paper Ledger ONLY if user has no active saved paper trades yet
          // or backfill settledTrades if persisted ledger has empty history.
          // Freeze mark-to-market drift whenever Paused or Kill Switch is active.
          const isHalted = killSwitchActiveRef.current || tradingPausedRef.current;
          setPaperLedger((prev) => {
            if (!persistedOnBootRef.current && prev.ordersToday === 0 && prev.openPositions.length === 0 && prev.sessionPnlUsd === 0) {
              const seeded = createBaselinePaperLedger({
                cashUsd: snapshotCash,
                stopFloorUsd: DEFAULT_STOP_FLOOR_USD,
                wins,
                losses,
                realizedPnlUsd: realized,
                winPotUsd: ledgerWin,
                lossPotUsd: ledgerLoss,
                settledTrades: rows,
              });
              return isHalted ? seeded : applyLedgerMarkToMarket(seeded, latestMarkets);
            }
            const withHistory =
              prev.settledTrades.length === 0 && rows.length > 0
                ? { ...prev, settledTrades: rows }
                : prev;
            if (isHalted) {
              return withHistory;
            }
            const marked = applyLedgerMarkToMarket(withHistory, latestMarkets);
            if (marked !== prev) {
              savePersistedPaperLedger(marked);
            }
            return marked;
          });

          const latestEval = Array.isArray(sim.recentEvals) ? sim.recentEvals[0] : null;
          if (latestEval && typeof latestEval === 'object') {
            if (latestEval.ticker || latestEval.market) {
              setCouncilTicker(String(latestEval.ticker || latestEval.market));
            }
            if (latestEval.votes && typeof latestEval.votes === 'object') {
              setCouncilVotesRaw(latestEval.votes as Record<string, boolean | 'YES' | 'NO'>);
            }
          }
        }
      } else if (!killSwitchActiveRef.current && !tradingPausedRef.current) {
        // Still mark-to-market open paper positions against latest market quotes when active
        setPaperLedger((prev) => {
          const marked = applyLedgerMarkToMarket(prev, latestMarkets);
          if (marked !== prev) savePersistedPaperLedger(marked);
          return marked;
        });
      }

      // 3) Verified Kalshi Portfolio (overrides snapshot ONLY when genuinely connected)
      let liveVerified = false;
      if (portfolioRes && portfolioRes.ok) {
        const pJson = (await portfolioRes.json().catch(() => null)) as Record<string, unknown> | null;
        liveVerified = applyLivePortfolioPayload(pJson, snapshotCash);
      }
      setKalshiVerified(liveVerified);

      // 4) AI Provider Key Status
      let anyAiKey = false;
      if (keysRes && keysRes.ok) {
        const keyJson = await keysRes.json().catch(() => null);
        const providers = keyJson?.providers || keyJson || {};
        const openRouter = Boolean(
          providers.openRouter?.configured || keyJson?.openRouterConfigured
        );
        const gemini = Boolean(providers.gemini?.configured || keyJson?.geminiConfigured);
        const anthropic = Boolean(
          providers.anthropic?.configured || keyJson?.anthropicConfigured
        );
        const deepseek = Boolean(
          providers.deepseek?.configured || keyJson?.deepseekConfigured
        );
        const openai = Boolean(providers.openai?.configured || keyJson?.openaiConfigured);
        const routingHasConfigured =
          Array.isArray(keyJson?.agentRouting) &&
          keyJson.agentRouting.some((r: { keyConfigured?: boolean }) => Boolean(r?.keyConfigured));
        anyAiKey = openRouter || gemini || anthropic || deepseek || openai || routingHasConfigured;
      }
      setAiKeysConfigured(anyAiKey);

      setLastUpdatedIso(new Date().toISOString());
    } finally {
      refreshInFlightRef.current = false;
      setIsSyncing(false);
      setLoading(false);
    }
  }, [serverAuthenticated, applyLivePortfolioPayload]);

  // Baseline telemetry poll (10s) with visibilitychange throttling so backgrounded tabs
  // pause non-essential polling and resume cleanly without burst-firing queued ticks
  useEffect(() => {
    void refreshTelemetry();
    const timer = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      if (killSwitchActiveRef.current || tradingPausedRef.current) return;
      void refreshTelemetry();
    }, 10000);
    const onVisChange = () => {
      if (typeof document !== 'undefined' && !document.hidden) {
        if (!killSwitchActiveRef.current && !tradingPausedRef.current) {
          void refreshTelemetry();
        }
      }
    };
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisChange);
    }
    return () => {
      window.clearInterval(timer);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisChange);
      }
    };
  }, [refreshTelemetry]);

  // Live Mode 5-second direct poll against GET /api/kalshi/portfolio
  useEffect(() => {
    if (!kalshiVerified || !serverAuthenticated) return;
    const livePoll = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      if (killSwitchActiveRef.current || tradingPausedRef.current) return;
      void syncLivePortfolioNow();
    }, 5000);
    return () => window.clearInterval(livePoll);
  }, [kalshiVerified, serverAuthenticated, syncLivePortfolioNow]);

  // Execute BUY YES / BUY NO order into the reactive ledger (with synchronous idempotency guard)
  const executeLedgerBuy = useCallback(
    (input: ExecuteLedgerBuyInput): LedgerOrderActionResult => {
      const currentMode: LedgerExecutionMode = kalshiVerifiedRef.current ? 'live' : 'paper';
      const baseState =
        currentMode === 'live'
          ? {
              ...paperLedgerRef.current,
              cashUsd: livePortfolio.cashUsd,
              openPositions: livePortfolio.openPositions,
            }
          : paperLedgerRef.current;

      if (killSwitchActiveRef.current || tradingPausedRef.current) {
        const haltReason = killSwitchActiveRef.current
          ? 'Order blocked: Emergency Kill Switch is active. Click Reset to resume.'
          : 'Order blocked: Trading is paused. Resume live polling to place orders.';
        recordSessionEvent('[SAFETY]', 'WARN', haltReason);
        emitGlobalToast({
          kind: 'error',
          title: killSwitchActiveRef.current ? 'Kill Switch Active' : 'Trading Paused',
          message: haltReason,
          durationMs: 4000,
        });
        return {
          ok: false,
          error: haltReason,
          nextState: baseState,
          cost: computeLedgerOrderCost(input.priceCents, input.qty),
        };
      }

      const buyKey = `${input.ticker}|${input.side}|${Math.round(input.priceCents)}|${Math.round(input.qty)}`;
      const nowMs = Date.now();
      if (
        lastBuyIdempotencyRef.current &&
        lastBuyIdempotencyRef.current.key === buyKey &&
        nowMs - lastBuyIdempotencyRef.current.ts < 500
      ) {
        return {
          ok: false,
          error: 'Duplicate order blocked (idempotency guard active).',
          nextState: baseState,
          cost: computeLedgerOrderCost(input.priceCents, input.qty),
        };
      }
      lastBuyIdempotencyRef.current = { key: buyKey, ts: nowMs };

      const result = applyLedgerBuyOrder(baseState, {
        ticker: input.ticker,
        side: input.side,
        priceCents: input.priceCents,
        qty: input.qty,
        mode: currentMode,
      });

      if (!result.ok) {
        recordSessionEvent('[SAFETY]', 'WARN', result.error || 'Order blocked by $0.50 Hard Risk Guard.');
        emitGlobalToast({
          kind: 'error',
          title: 'Order Blocked by $0.50 Hard Risk Guard',
          message: result.error || 'Insufficient cash above $0.50 stop floor.',
          durationMs: 4500,
        });
        return result;
      }

      if (currentMode === 'paper') {
        persistedOnBootRef.current = true;
        paperLedgerRef.current = result.nextState;
        setPaperLedger(result.nextState);
        savePersistedPaperLedger(result.nextState);
      } else {
        // Optimistically update live portfolio then refresh straight from GET /api/kalshi/portfolio
        setLivePortfolio((prev) => ({
          ...prev,
          cashUsd: result.nextState.cashUsd,
          equityUsd: result.nextState.equityUsd,
          positionsValueUsd: result.nextState.openMarketValueUsd,
          openExposureUsd: result.nextState.openCostBasisUsd,
          unrealizedPnlUsd: result.nextState.unrealizedPnlUsd,
          openPositions: result.nextState.openPositions,
          ordersToday: prev.ordersToday + 1,
        }));
        void syncLivePortfolioNow();
      }

      emitPulse({
        kind: 'order',
        ticker: input.ticker,
        side: input.side,
        amountUsd: result.cost.totalCostUsd,
        qty: result.cost.qty,
      });
      recordSessionEvent(
        '[ORDER]',
        'EXEC',
        `Filled ${currentMode.toUpperCase()} BUY ${result.cost.qty}x ${input.side} ${input.ticker} @ ${result.cost.priceCents}¢ (cost $${result.cost.totalCostUsd.toFixed(2)}, fee $${result.cost.entryFeeUsd.toFixed(2)}) · Cash $${result.nextState.cashUsd.toFixed(2)}, Equity $${result.nextState.equityUsd.toFixed(2)}${input.sourceLabel ? ` via ${input.sourceLabel}` : ''}.`
      );
      return result;
    },
    [livePortfolio, emitPulse, recordSessionEvent, syncLivePortfolioNow]
  );

  const sellClosePosition = useCallback(
    (positionId: string, exitCentsOverride?: number): LedgerCloseActionResult => {
      const currentMode: LedgerExecutionMode = kalshiVerifiedRef.current ? 'live' : 'paper';
      const baseState =
        currentMode === 'live'
          ? {
              ...paperLedgerRef.current,
              cashUsd: livePortfolio.cashUsd,
              openPositions: livePortfolio.openPositions,
            }
          : paperLedgerRef.current;

      const nowMs = Date.now();
      if (
        lastCloseIdempotencyRef.current &&
        lastCloseIdempotencyRef.current.key === positionId &&
        nowMs - lastCloseIdempotencyRef.current.ts < 500
      ) {
        return {
          ok: false,
          error: 'Duplicate close blocked (idempotency guard active).',
          nextState: baseState,
          proceedsUsd: 0,
          exitFeeUsd: 0,
          realizedDeltaUsd: 0,
          won: false,
        };
      }
      lastCloseIdempotencyRef.current = { key: positionId, ts: nowMs };

      const result = applyLedgerSellToClose(baseState, {
        positionId,
        exitCents: exitCentsOverride,
      });

      if (!result.ok) {
        emitGlobalToast({
          kind: 'error',
          title: 'Sell to Close Failed',
          message: result.error || 'No open position matched.',
        });
        return result;
      }

      if (currentMode === 'paper') {
        persistedOnBootRef.current = true;
        paperLedgerRef.current = result.nextState;
        setPaperLedger(result.nextState);
        savePersistedPaperLedger(result.nextState);
      } else {
        setLivePortfolio((prev) => ({
          ...prev,
          cashUsd: result.nextState.cashUsd,
          equityUsd: result.nextState.equityUsd,
          positionsValueUsd: result.nextState.openMarketValueUsd,
          openExposureUsd: result.nextState.openCostBasisUsd,
          unrealizedPnlUsd: result.nextState.unrealizedPnlUsd,
          openPositions: result.nextState.openPositions,
        }));
        void syncLivePortfolioNow();
      }

      const closed = result.closedPosition!;
      emitPulse({
        kind: result.won ? 'win' : 'loss',
        ticker: closed.ticker,
        side: closed.side,
        amountUsd: result.realizedDeltaUsd,
        qty: closed.qty,
      });
      recordSessionEvent(
        '[ORDER]',
        'EXEC',
        `SELL TO CLOSE ${closed.qty}x ${closed.side} ${closed.ticker} @ ${result.settledRow?.settlementCents ?? closed.currentMarkCents}¢ · Proceeds $${result.proceedsUsd.toFixed(2)} (fee $${result.exitFeeUsd.toFixed(2)}) · Realized ${result.realizedDeltaUsd >= 0 ? '+$' : '-$'}${Math.abs(result.realizedDeltaUsd).toFixed(2)} · Cash $${result.nextState.cashUsd.toFixed(2)}.`
      );
      emitGlobalToast({
        kind: result.won ? 'success' : 'info',
        title: `Position Closed (${result.realizedDeltaUsd >= 0 ? '+$' : '-$'}${Math.abs(result.realizedDeltaUsd).toFixed(2)})`,
        message: `Credited $${result.proceedsUsd.toFixed(2)} back to Cash ($${result.nextState.cashUsd.toFixed(2)}) and logged in History.`,
      });
      return result;
    },
    [livePortfolio, emitPulse, recordSessionEvent, syncLivePortfolioNow]
  );

  const sellCloseByTickerAndLeg = useCallback(
    (input: SellCloseByTickerInput): LedgerCloseActionResult => {
      const activePositions = kalshiVerifiedRef.current
        ? livePortfolio.openPositions
        : paperLedgerRef.current.openPositions;
      const series = extractSeriesTicker(input.ticker);
      const match =
        activePositions.find(
          (p) =>
            (p.ticker.toUpperCase() === input.ticker.toUpperCase() ||
              p.seriesTicker === series) &&
            p.side === input.side
        ) ||
        activePositions.find(
          (p) =>
            p.ticker.toUpperCase() === input.ticker.toUpperCase() ||
            p.seriesTicker === series
        ) ||
        activePositions[0];

      if (!match) {
        const msg = `No open ${input.side} position on ${input.ticker} to close.`;
        emitGlobalToast({
          kind: 'error',
          title: 'No Matching Open Position',
          message: msg,
        });
        return {
          ok: false,
          error: msg,
          nextState: paperLedgerRef.current,
          proceedsUsd: 0,
          exitFeeUsd: 0,
          realizedDeltaUsd: 0,
          won: false,
        };
      }
      return sellClosePosition(match.id, input.exitCents);
    },
    [livePortfolio.openPositions, sellClosePosition]
  );

  const settlePosition = useCallback(
    (positionId: string, won: boolean): LedgerCloseActionResult => {
      const currentMode: LedgerExecutionMode = kalshiVerifiedRef.current ? 'live' : 'paper';
      const result = applyLedgerContractSettlement(paperLedgerRef.current, {
        positionId,
        won,
      });

      if (!result.ok) {
        return result;
      }

      if (currentMode === 'paper') {
        persistedOnBootRef.current = true;
        paperLedgerRef.current = result.nextState;
        setPaperLedger(result.nextState);
        savePersistedPaperLedger(result.nextState);
      } else {
        void syncLivePortfolioNow();
      }

      const settled = result.closedPosition!;
      emitPulse({
        kind: won ? 'win' : 'loss',
        ticker: settled.ticker,
        side: settled.side,
        amountUsd: result.realizedDeltaUsd,
        qty: settled.qty,
      });
      recordSessionEvent(
        '[ORDER]',
        won ? 'EXEC' : 'WARN',
        `SETTLED ${won ? 'WIN ($1.00)' : 'LOSS ($0.00)'}: ${settled.qty}x ${settled.side} ${settled.ticker} · Payout $${result.proceedsUsd.toFixed(2)} · Realized ${result.realizedDeltaUsd >= 0 ? '+$' : '-$'}${Math.abs(result.realizedDeltaUsd).toFixed(2)} · Equity $${result.nextState.equityUsd.toFixed(2)}.`
      );
      emitGlobalToast({
        kind: won ? 'success' : 'error',
        title: won
          ? `Contract Settled WIN (+$${Math.max(0, result.realizedDeltaUsd).toFixed(2)})`
          : `Contract Settled LOSS (-$${Math.abs(result.realizedDeltaUsd).toFixed(2)})`,
        message: `${settled.qty}x ${settled.side} ${settled.ticker} settled @ ${won ? '$1.00' : '$0.00'}. Cash: $${result.nextState.cashUsd.toFixed(2)} · Equity: $${result.nextState.equityUsd.toFixed(2)}.`,
      });
      return result;
    },
    [emitPulse, recordSessionEvent, syncLivePortfolioNow]
  );

  const recordOrbitalSettlement = useCallback(
    (won: boolean, amountUsd: number, ticker = 'KXBTC15M') => {
      if (kalshiVerifiedRef.current) {
        void syncLivePortfolioNow();
        emitPulse({
          kind: won ? 'win' : 'loss',
          ticker,
          amountUsd: won ? Math.abs(amountUsd) : -Math.abs(amountUsd),
        });
        return;
      }

      // If an open paper position exists for this ticker (or any open position), settle it cleanly!
      const series = extractSeriesTicker(ticker);
      const matching =
        paperLedgerRef.current.openPositions.find((p) => p.seriesTicker === series) ||
        paperLedgerRef.current.openPositions[0];

      if (matching) {
        settlePosition(matching.id, won);
        return;
      }

      // Otherwise record a lightweight visual pulse without fabricating fake cash on passive orbit loops
      emitPulse({
        kind: won ? 'win' : 'loss',
        ticker,
        amountUsd: won ? Math.abs(amountUsd) : -Math.abs(amountUsd),
      });
    },
    [emitPulse, settlePosition, syncLivePortfolioNow]
  );

  const pulseStepCounterRef = useRef<number>(0);

  const pulseMarketTick = useCallback(
    (stepDelta = 1) => {
      // Freeze simulated mark-to-market Equity drift completely whenever Paused or Kill Switch is active
      if (killSwitchActiveRef.current || tradingPausedRef.current) {
        return;
      }
      pulseStepCounterRef.current += Math.max(1, Math.min(2, Math.abs(Math.round(stepDelta)) || 1));
      const stepIdx = pulseStepCounterRef.current;

      const nextMarkets = marketsRef.current.map((m, idx) => {
        const spec = SERIES_SPECS.find((s) => s.seriesTicker === m.seriesTicker);
        const anchorYes = spec?.defaultYesAsk ?? 50;
        const nextYesAsk = computeBoundedMeanRevertingTickCents({
          currentCents: m.yesAskCents,
          anchorCents: anchorYes,
          stepIndex: stepIdx,
          seedOffset: idx + 1,
          maxDeviationCents: 6,
        });
        const { yesCents, noCents } = normalizeYesNoCentsPair(nextYesAsk);
        const yesBidCents = Math.max(1, yesCents - 1);
        const noBidCents = Math.max(1, noCents - 1);
        const activeAsk = yesCents >= 50 ? yesCents : noCents;
        const { feeCents, fairValueCents, edgeCents } = computeCanonicalContractEdge({
          askCents: activeAsk,
          edgeOffsetCents: spec?.edgeOffset ?? 5.2,
        });
        return {
          ...m,
          yesAskCents: yesCents,
          yesBidCents,
          noAskCents: noCents,
          noBidCents,
          feeCents,
          fairValueCents,
          edgeCents,
        };
      });
      setMarkets(nextMarkets);

      setPaperLedger((prev) => {
        if (prev.openPositions.length === 0) return prev;
        const pulsed = applyLedgerPricePulse(prev, stepIdx);
        if (pulsed !== prev) {
          persistedOnBootRef.current = true;
          paperLedgerRef.current = pulsed;
          savePersistedPaperLedger(pulsed);
          return pulsed;
        }
        return prev;
      });
      setSignalsScanned((s) => s + Math.max(1, Math.min(2, Math.abs(stepDelta))));
      emitPulse({
        kind: 'tick',
        ticker: nextMarkets[0]?.seriesTicker || 'KXBTC15M',
        amountUsd: paperLedgerRef.current.unrealizedPnlUsd,
      });
    },
    [emitPulse]
  );

  // Gentle mean-reverting micro-ticks in snapshot/offline fallback mode only.
  // Real live Kalshi REST quotes are never mutated by simulated drift.
  useEffect(() => {
    const snapshotDriftTimer = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      if (marketsLiveFromKalshiRef.current) return;
      if (killSwitchActiveRef.current || tradingPausedRef.current) return;
      pulseMarketTick(1);
    }, 8000);
    return () => window.clearInterval(snapshotDriftTimer);
  }, [pulseMarketTick]);

  const resetPaperLedger = useCallback(() => {
    clearPersistedPaperLedger();
    persistedOnBootRef.current = false;
    const seed = baselineSeedRef.current;
    const fresh = createBaselinePaperLedger({
      cashUsd: seed.cashUsd,
      stopFloorUsd: DEFAULT_STOP_FLOOR_USD,
      wins: seed.wins,
      losses: seed.losses,
      realizedPnlUsd: seed.realizedPnlUsd,
      winPotUsd: seed.winPotUsd,
      lossPotUsd: seed.lossPotUsd,
      settledTrades: seed.settledTrades,
    });
    paperLedgerRef.current = fresh;
    setPaperLedger(fresh);
    emitPulse({
      kind: 'reset',
      ticker: 'LEDGER',
      amountUsd: fresh.cashUsd,
    });
    recordSessionEvent(
      '[SESSION]',
      'INFO',
      `Paper Mode ledger reset to baseline ($${fresh.cashUsd.toFixed(2)} cash, 0 open positions, ${fresh.wins}W / ${fresh.losses}L).`
    );
    emitGlobalToast({
      kind: 'success',
      title: 'Paper Ledger Reset',
      message: `Restored baseline Cash ($${fresh.cashUsd.toFixed(2)}), cleared open paper positions, and synced History.`,
    });
  }, [emitPulse, recordSessionEvent]);

  // Unified readouts derived cleanly from either verified Live Kalshi portfolio or reactive Paper Ledger
  const ledgerMode: LedgerExecutionMode = kalshiVerified ? 'live' : 'paper';
  const cashUsd = kalshiVerified ? livePortfolio.cashUsd : paperLedger.cashUsd;
  const openPositions = kalshiVerified ? livePortfolio.openPositions : paperLedger.openPositions;
  const positionsValueUsd = kalshiVerified
    ? livePortfolio.positionsValueUsd
    : paperLedger.openMarketValueUsd;
  const openExposureUsd = kalshiVerified
    ? livePortfolio.openExposureUsd
    : paperLedger.openCostBasisUsd;
  const unrealizedPnlUsd = kalshiVerified
    ? livePortfolio.unrealizedPnlUsd
    : paperLedger.unrealizedPnlUsd;
  const equityUsd = kalshiVerified ? livePortfolio.equityUsd : paperLedger.equityUsd;
  const stopFloorUsd = DEFAULT_STOP_FLOOR_USD;
  const floorBufferUsd = round2(Math.max(0, equityUsd - stopFloorUsd));
  const settledWins =
    kalshiVerified && livePortfolio.wins !== null ? livePortfolio.wins : paperLedger.wins;
  const settledLosses =
    kalshiVerified && livePortfolio.losses !== null ? livePortfolio.losses : paperLedger.losses;
  const settledRealizedPnlUsd =
    kalshiVerified && livePortfolio.realizedPnlUsd !== null
      ? livePortfolio.realizedPnlUsd
      : paperLedger.realizedPnlUsd;
  const sessionPnlUsd = round2(paperLedger.sessionPnlUsd + unrealizedPnlUsd);
  const winPotUsd = paperLedger.winPotUsd;
  const lossPotUsd = paperLedger.lossPotUsd;
  const ordersToday = kalshiVerified ? livePortfolio.ordersToday : paperLedger.ordersToday;
  const settledTrades = paperLedger.settledTrades;

  const settledTotalTrades = settledWins + settledLosses;
  const settledWinRatePct =
    settledTotalTrades > 0
      ? Number(((settledWins / settledTotalTrades) * 100).toFixed(1))
      : 0;

  const isSnapshotFallback = !kalshiVerified || !marketsLiveFromKalshi;
  const aiEngineLabel = aiKeysConfigured
    ? 'Live Multi-Model AI Council'
    : 'Local Rule-Based Engine ($0.00)';

  const marketsBySeries = useMemo(() => {
    const map: Record<string, UnifiedMarketQuote> = {};
    for (const m of markets) {
      map[m.seriesTicker] = m;
      map[m.symbol] = m;
    }
    return map;
  }, [markets]);

  const councilSummary = useMemo<UnifiedCouncilSummary>(() => {
    const normalized = normalizeSixAgentQuorum(councilVotesRaw);
    return {
      ...normalized,
      ticker: councilTicker,
      engineLabel: aiEngineLabel,
    };
  }, [councilVotesRaw, councilTicker, aiEngineLabel]);

  const value = useMemo<TelemetryContextValue>(
    () => ({
      loading,
      isSyncing,
      networkDegradedReason,
      lastUpdatedIso,
      ledgerMode,
      cashUsd,
      equityUsd,
      positionsValueUsd,
      openExposureUsd,
      unrealizedPnlUsd,
      sessionPnlUsd,
      stopFloorUsd,
      floorBufferUsd,
      minEdgeThresholdCents: CANONICAL_MIN_EDGE_CENTS,
      openPositions,
      ordersToday,
      settledWins,
      settledLosses,
      settledTotalTrades,
      settledWinRatePct,
      settledRealizedPnlUsd,
      winPotUsd,
      lossPotUsd,
      settledTrades,
      signalsScanned,
      executeLedgerBuy,
      sellClosePosition,
      sellCloseByTickerAndLeg,
      settlePosition,
      recordOrbitalSettlement,
      pulseMarketTick,
      resetPaperLedger,
      syncLivePortfolioNow,
      lastLedgerPulse,
      markets,
      marketsBySeries,
      marketsSourceLabel,
      kalshiVerified,
      marketsLiveFromKalshi,
      isSnapshotFallback,
      aiKeysConfigured,
      aiEngineLabel,
      localOnlyAiMode,
      setLocalOnlyAiMode,
      killSwitchActive,
      tradingPaused,
      executionHalted,
      executionHaltReason,
      setKillSwitchActive,
      setTradingPaused,
      sessionEvents,
      recordSessionEvent,
      clearSessionEvents,
      councilSummary,
      refreshTelemetry,
    }),
    [
      loading,
      isSyncing,
      networkDegradedReason,
      lastUpdatedIso,
      ledgerMode,
      cashUsd,
      equityUsd,
      positionsValueUsd,
      openExposureUsd,
      unrealizedPnlUsd,
      sessionPnlUsd,
      stopFloorUsd,
      floorBufferUsd,
      openPositions,
      ordersToday,
      settledWins,
      settledLosses,
      settledTotalTrades,
      settledWinRatePct,
      settledRealizedPnlUsd,
      winPotUsd,
      lossPotUsd,
      settledTrades,
      signalsScanned,
      executeLedgerBuy,
      sellClosePosition,
      sellCloseByTickerAndLeg,
      settlePosition,
      recordOrbitalSettlement,
      pulseMarketTick,
      resetPaperLedger,
      syncLivePortfolioNow,
      lastLedgerPulse,
      markets,
      marketsBySeries,
      marketsSourceLabel,
      kalshiVerified,
      marketsLiveFromKalshi,
      isSnapshotFallback,
      aiKeysConfigured,
      aiEngineLabel,
      localOnlyAiMode,
      setLocalOnlyAiMode,
      killSwitchActive,
      tradingPaused,
      executionHalted,
      executionHaltReason,
      setKillSwitchActive,
      setTradingPaused,
      sessionEvents,
      recordSessionEvent,
      councilSummary,
      refreshTelemetry,
    ]
  );

  return <TelemetryContext.Provider value={value}>{children}</TelemetryContext.Provider>;
};

export function useTelemetry(): TelemetryContextValue {
  const ctx = useContext(TelemetryContext);
  if (!ctx) {
    const fallbackQuorum = normalizeSixAgentQuorum({
      'THE QUANT': 'YES',
      PANIC: 'YES',
      RISK: 'YES',
      DOUBT: 'NO',
      FOMO: 'YES',
      GREED: 'NO',
    });
    const map: Record<string, UnifiedMarketQuote> = {};
    for (const m of DEFAULT_MARKETS) {
      map[m.seriesTicker] = m;
      map[m.symbol] = m;
    }
    const emptyLedger = createBaselinePaperLedger();
    return {
      loading: false,
      isSyncing: false,
      networkDegradedReason: null,
      lastUpdatedIso: null,
      ledgerMode: 'paper',
      cashUsd: 0,
      equityUsd: 0,
      positionsValueUsd: 0,
      openExposureUsd: 0,
      unrealizedPnlUsd: 0,
      sessionPnlUsd: 0,
      stopFloorUsd: DEFAULT_STOP_FLOOR_USD,
      floorBufferUsd: 0,
      minEdgeThresholdCents: CANONICAL_MIN_EDGE_CENTS,
      openPositions: [],
      ordersToday: 0,
      settledWins: 0,
      settledLosses: 0,
      settledTotalTrades: 0,
      settledWinRatePct: 0,
      settledRealizedPnlUsd: 0,
      winPotUsd: 0,
      lossPotUsd: 0,
      settledTrades: [],
      signalsScanned: 0,
      executeLedgerBuy: (input) => applyLedgerBuyOrder(emptyLedger, input),
      sellClosePosition: (id, exitCents) =>
        applyLedgerSellToClose(emptyLedger, { positionId: id, exitCents }),
      sellCloseByTickerAndLeg: () => ({
        ok: false,
        error: 'Ledger unavailable',
        nextState: emptyLedger,
        proceedsUsd: 0,
        exitFeeUsd: 0,
        realizedDeltaUsd: 0,
        won: false,
      }),
      settlePosition: (id, won) =>
        applyLedgerContractSettlement(emptyLedger, { positionId: id, won }),
      recordOrbitalSettlement: () => {},
      pulseMarketTick: () => {},
      resetPaperLedger: () => {},
      syncLivePortfolioNow: async () => {},
      lastLedgerPulse: null,
      markets: DEFAULT_MARKETS,
      marketsBySeries: map,
      marketsSourceLabel: 'Snapshot Fallback',
      kalshiVerified: false,
      marketsLiveFromKalshi: false,
      isSnapshotFallback: true,
      aiKeysConfigured: false,
      aiEngineLabel: 'Local Rule-Based Engine ($0.00)',
      localOnlyAiMode: false,
      setLocalOnlyAiMode: () => {},
      killSwitchActive: false,
      tradingPaused: false,
      executionHalted: false,
      executionHaltReason: null,
      setKillSwitchActive: () => {},
      setTradingPaused: () => {},
      sessionEvents: [],
      recordSessionEvent: () => {},
      clearSessionEvents: () => {},
      councilSummary: {
        ...fallbackQuorum,
        ticker: 'KXBTC15M',
        engineLabel: 'Local Rule-Based Engine ($0.00)',
      },
      refreshTelemetry: async () => {},
    };
  }
  return ctx;
}

export const DataSourceVerificationBanner: React.FC<{
  onOpenApiKeys?: () => void;
  compact?: boolean;
}> = ({ onOpenApiKeys, compact = false }) => {
  const {
    kalshiVerified,
    marketsLiveFromKalshi,
    marketsSourceLabel,
    networkDegradedReason,
    isSyncing,
    refreshTelemetry,
  } = useTelemetry();

  const degradedNode = networkDegradedReason ? (
    <div
      data-testid="network-degraded-banner"
      role="status"
      className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#EF4444]/50 bg-[#EF4444]/10 text-[#FCA5A5] font-mono-num text-[11px] ${
        compact ? 'px-3 py-1.5' : 'px-4 py-2'
      }`}
    >
      <div className="flex items-center gap-2 min-w-0">
        <AlertTriangle className="w-3.5 h-3.5 text-[#EF4444] shrink-0" />
        <span className="truncate sm:whitespace-normal">{networkDegradedReason}</span>
      </div>
      <button
        type="button"
        disabled={isSyncing}
        data-testid="network-degraded-retry-btn"
        onClick={() => void refreshTelemetry()}
        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#EF4444]/20 border border-[#EF4444]/40 text-[#FECACA] hover:bg-[#EF4444]/30 font-semibold cursor-pointer disabled:opacity-50 shrink-0"
      >
        <RefreshCw className={`w-3 h-3 ${isSyncing ? 'animate-spin' : ''}`} />
        <span>{isSyncing ? 'Retrying…' : 'Retry'}</span>
      </button>
    </div>
  ) : null;

  if (kalshiVerified && marketsLiveFromKalshi) {
    return (
      <div className="space-y-2">
        {degradedNode}
        <div
          data-testid="telemetry-live-verified-banner"
          className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#10B981]/35 bg-[#10B981]/10 font-mono-num text-[11px] text-[#10B981] ${
            compact ? 'px-3 py-1.5' : 'px-4 py-2.5'
          }`}
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            <span>
              LIVE KALSHI VERIFIED — Portfolio &amp; 15m Crypto Markets synced ({marketsSourceLabel})
            </span>
          </div>
          <button
            type="button"
            disabled={isSyncing}
            onClick={() => void refreshTelemetry()}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#10B981]/15 hover:bg-[#10B981]/25 text-[#10B981] cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3 h-3 ${isSyncing ? 'animate-spin' : ''}`} />
            <span>{isSyncing ? 'Syncing…' : 'Refresh'}</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {degradedNode}
      <div
        data-testid="paper-snapshot-warning-banner"
        role="status"
        className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#B45309] bg-[#FEF3C7] text-[#78350F] dark:border-amber-500/50 dark:bg-amber-500/10 dark:text-amber-300 font-mono-num text-[11px] ${
          compact ? 'px-3 py-1.5' : 'px-4 py-2.5'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <AlertTriangle className="w-4 h-4 text-[#B45309] dark:text-amber-500 shrink-0" />
          <span className="font-semibold text-[#78350F] dark:text-amber-200">
            PAPER / SNAPSHOT — Kalshi Not Verified
          </span>
          {!compact && (
            <span className="text-[#78350F]/90 dark:text-amber-300/85 hidden md:inline">
              · Paper Mode reactive ledger active ({marketsSourceLabel}). Verify your Kalshi RSA-PSS key in API Keys to enable live balance &amp; order execution.
            </span>
          )}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {onOpenApiKeys && (
            <button
              type="button"
              data-testid="banner-connect-kalshi-btn"
              onClick={onOpenApiKeys}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FDE68A] border border-[#B45309] text-[#78350F] hover:bg-[#FCD34D] dark:bg-amber-500/20 dark:border-amber-500/50 dark:text-amber-100 dark:hover:bg-amber-500/30 font-semibold cursor-pointer"
            >
              <KeyRound className="w-3 h-3" />
              <span>Verify Kalshi Key</span>
            </button>
          )}
          <button
            type="button"
            disabled={isSyncing}
            data-testid="banner-sync-telemetry-btn"
            onClick={() => void refreshTelemetry()}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#FEF3C7] border border-[#B45309] text-[#78350F] hover:bg-[#FDE68A] dark:bg-neutral-900 dark:border-amber-500/35 dark:text-amber-300 dark:hover:border-amber-500 font-semibold cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3 h-3 ${isSyncing ? 'animate-spin' : ''}`} />
            <span>{isSyncing ? 'Syncing…' : 'Sync'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export { CORE_SIX_COUNCIL_AGENT_IDS };
