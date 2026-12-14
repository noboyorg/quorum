import type { OpenPositionItem } from '../simulation/engine';
import type { SettledJournalTradeRow } from './telemetryHelpers';
import {
  calcKalshiFee,
  calcKalshiOrderCost,
  computeBoundedMeanRevertingTickCents,
} from './kalshiMath';

export const PAPER_LEDGER_STORAGE_KEY = 'quorum_paper_portfolio_ledger_v1';
export const DEFAULT_STOP_FLOOR_USD = 0.5;
export const DEFAULT_PAPER_BASELINE_CASH_USD = 2.01;
export const PAPER_ENTRY_MIN_CENTS = 25;
export const PAPER_ENTRY_MAX_CENTS = 68;
export const PAPER_MAX_MARK_DRIFT_CENTS = 18;

export function clampPaperMarkCents(rawMarkCents: number, avgEntryCents: number): number {
  const safeEntry = Math.max(1, Math.min(99, Math.round(avgEntryCents)));
  const minBound = Math.max(15, safeEntry - PAPER_MAX_MARK_DRIFT_CENTS);
  const maxBound = Math.min(85, safeEntry + PAPER_MAX_MARK_DRIFT_CENTS);
  const rounded = Math.round(Number.isFinite(rawMarkCents) ? rawMarkCents : safeEntry);
  return Math.max(minBound, Math.min(maxBound, rounded));
}

export type LedgerExecutionMode = 'paper' | 'live';

export interface LedgerOpenPosition extends OpenPositionItem {
  seriesTicker: string;
  entryFeeUsd: number;
  totalCostUsd: number;
  openedAtIso: string;
  mode: LedgerExecutionMode;
}

export interface LedgerMarketQuoteLite {
  symbol?: string;
  seriesTicker: string;
  ticker: string;
  yesBidCents: number;
  yesAskCents: number;
  noBidCents: number;
  noAskCents: number;
}

export interface LedgerFeedbackPulse {
  id: string;
  kind: 'order' | 'win' | 'loss' | 'tick' | 'reset';
  ticker: string;
  side?: 'YES' | 'NO';
  amountUsd: number;
  qty?: number;
  ts: number;
}

export interface PaperPortfolioLedgerState {
  version: 1;
  baselineCashUsd: number;
  cashUsd: number;
  stopFloorUsd: number;
  openPositions: LedgerOpenPosition[];
  openCostBasisUsd: number;
  openMarketValueUsd: number;
  unrealizedPnlUsd: number;
  equityUsd: number;
  floorBufferUsd: number;
  sessionPnlUsd: number;
  realizedPnlUsd: number;
  wins: number;
  losses: number;
  winPotUsd: number;
  lossPotUsd: number;
  ordersToday: number;
  settledTrades: SettledJournalTradeRow[];
  updatedAtIso: string;
}

export interface LedgerOrderCostBreakdown {
  priceCents: number;
  qty: number;
  contractCostUsd: number;
  entryFeeUsd: number;
  totalCostUsd: number;
}

export interface LedgerOrderActionResult {
  ok: boolean;
  error?: string;
  nextState: PaperPortfolioLedgerState;
  cost: LedgerOrderCostBreakdown;
  position?: LedgerOpenPosition;
}

export interface LedgerCloseActionResult {
  ok: boolean;
  error?: string;
  nextState: PaperPortfolioLedgerState;
  proceedsUsd: number;
  exitFeeUsd: number;
  realizedDeltaUsd: number;
  won: boolean;
  settledRow?: SettledJournalTradeRow;
  closedPosition?: LedgerOpenPosition;
}

export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Number(value.toFixed(2));
}

export function extractSeriesTicker(ticker: string): string {
  const clean = String(ticker || 'KXBTC15M').trim().toUpperCase();
  if (!clean) return 'KXBTC15M';
  const head = clean.split('-')[0];
  if (head.startsWith('KX')) return head;
  if (clean.includes('ETH')) return 'KXETH15M';
  if (clean.includes('SOL')) return 'KXSOL15M';
  if (clean.includes('DOGE')) return 'KXDOGE15M';
  if (clean.includes('XRP')) return 'KXXRP15M';
  return 'KXBTC15M';
}

export function computeLedgerOrderCost(
  priceCents: number,
  qty: number
): LedgerOrderCostBreakdown {
  return calcKalshiOrderCost(priceCents, qty);
}

export function computeLedgerExitFee(exitCents: number, qty: number): number {
  return calcKalshiFee(exitCents, qty);
}

export function recomputeLedgerMetrics(
  state: PaperPortfolioLedgerState
): PaperPortfolioLedgerState {
  const normalizedPositions = state.openPositions.map((pos) => {
    const qty = Math.max(1, Math.round(pos.qty));
    const avgEntryCents = Math.max(1, Math.min(99, Math.round(pos.avgEntryCents)));
    const rawMarkCents = Math.max(1, Math.min(99, Math.round(pos.currentMarkCents)));
    // Prevent Paper positions from ever collapsing to 1¢ (-99%) while idle
    const currentMarkCents =
      pos.mode === 'paper' && (rawMarkCents < 15 || rawMarkCents > 85)
        ? clampPaperMarkCents(rawMarkCents, avgEntryCents)
        : rawMarkCents;
    const marketVal = (qty * currentMarkCents) / 100;
    const costBasis = (qty * avgEntryCents) / 100;
    return {
      ...pos,
      qty,
      avgEntryCents,
      currentMarkCents,
      unrealizedPnlUsd: round2(marketVal - costBasis),
    };
  });

  const openMarketValueUsd = round2(
    normalizedPositions.reduce((sum, p) => sum + (p.qty * p.currentMarkCents) / 100, 0)
  );
  const openCostBasisUsd = round2(
    normalizedPositions.reduce((sum, p) => sum + (p.qty * p.avgEntryCents) / 100, 0)
  );
  const unrealizedPnlUsd = round2(openMarketValueUsd - openCostBasisUsd);
  const cashUsd = round2(Math.max(0, state.cashUsd));
  const stopFloorUsd = round2(Math.max(DEFAULT_STOP_FLOOR_USD, state.stopFloorUsd || DEFAULT_STOP_FLOOR_USD));
  const equityUsd = round2(cashUsd + openMarketValueUsd);
  const floorBufferUsd = round2(equityUsd - stopFloorUsd);

  return {
    ...state,
    cashUsd,
    stopFloorUsd,
    openPositions: normalizedPositions,
    openCostBasisUsd,
    openMarketValueUsd,
    unrealizedPnlUsd,
    equityUsd,
    floorBufferUsd,
  };
}

export function createBaselinePaperLedger(params?: {
  cashUsd?: number;
  stopFloorUsd?: number;
  wins?: number;
  losses?: number;
  realizedPnlUsd?: number;
  winPotUsd?: number;
  lossPotUsd?: number;
  settledTrades?: SettledJournalTradeRow[];
  nowIso?: string;
}): PaperPortfolioLedgerState {
  const cashUsd = round2(
    typeof params?.cashUsd === 'number' && Number.isFinite(params.cashUsd)
      ? params.cashUsd
      : DEFAULT_PAPER_BASELINE_CASH_USD
  );
  const stopFloorUsd = round2(
    Math.max(DEFAULT_STOP_FLOOR_USD, params?.stopFloorUsd ?? DEFAULT_STOP_FLOOR_USD)
  );
  const wins = Math.max(0, Math.round(params?.wins ?? 0));
  const losses = Math.max(0, Math.round(params?.losses ?? 0));
  const winPotUsd = round2(Math.max(0, params?.winPotUsd ?? 0));
  const lossPotUsd = round2(Math.max(0, params?.lossPotUsd ?? 0));
  const realizedPnlUsd = round2(
    typeof params?.realizedPnlUsd === 'number' && Number.isFinite(params.realizedPnlUsd)
      ? params.realizedPnlUsd
      : winPotUsd - lossPotUsd
  );

  return recomputeLedgerMetrics({
    version: 1,
    baselineCashUsd: cashUsd,
    cashUsd,
    stopFloorUsd,
    openPositions: [],
    openCostBasisUsd: 0,
    openMarketValueUsd: 0,
    unrealizedPnlUsd: 0,
    equityUsd: cashUsd,
    floorBufferUsd: round2(cashUsd - stopFloorUsd),
    sessionPnlUsd: 0,
    realizedPnlUsd,
    wins,
    losses,
    winPotUsd,
    lossPotUsd,
    ordersToday: 0,
    settledTrades: Array.isArray(params?.settledTrades) ? [...params.settledTrades] : [],
    updatedAtIso: params?.nowIso || new Date().toISOString(),
  });
}

export function applyLedgerBuyOrder(
  state: PaperPortfolioLedgerState,
  params: {
    ticker: string;
    side: 'YES' | 'NO';
    priceCents: number;
    qty: number;
    id?: string;
    nowIso?: string;
    mode?: LedgerExecutionMode;
  }
): LedgerOrderActionResult {
  const cost = computeLedgerOrderCost(params.priceCents, params.qty);
  const remainingCash = round2(state.cashUsd - cost.totalCostUsd);

  if (cost.totalCostUsd > state.cashUsd) {
    return {
      ok: false,
      error: `Hard Risk Guard blocked order: requires $${cost.totalCostUsd.toFixed(2)} (incl. $${cost.entryFeeUsd.toFixed(2)} fee), but available cash is $${state.cashUsd.toFixed(2)}.`,
      nextState: state,
      cost,
    };
  }

  if (remainingCash < state.stopFloorUsd) {
    return {
      ok: false,
      error: `Hard Risk Guard ($${state.stopFloorUsd.toFixed(2)} floor) blocked order: $${cost.totalCostUsd.toFixed(2)} outlay would reduce cash to $${remainingCash.toFixed(2)}, below the $${state.stopFloorUsd.toFixed(2)} stop floor.`,
      nextState: state,
      cost,
    };
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const seriesTicker = extractSeriesTicker(params.ticker);
  const newPosition: LedgerOpenPosition = {
    id: params.id || `pos-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    ticker: params.ticker,
    seriesTicker,
    side: params.side,
    qty: cost.qty,
    avgEntryCents: cost.priceCents,
    currentMarkCents: cost.priceCents,
    entryFeeUsd: cost.entryFeeUsd,
    totalCostUsd: cost.totalCostUsd,
    unrealizedPnlUsd: 0,
    expirySeconds: 900,
    openedAtIso: nowIso,
    mode: params.mode || 'paper',
  };

  const nextState = recomputeLedgerMetrics({
    ...state,
    cashUsd: remainingCash,
    openPositions: [newPosition, ...state.openPositions],
    ordersToday: state.ordersToday + 1,
    updatedAtIso: nowIso,
  });

  return {
    ok: true,
    nextState,
    cost,
    position: newPosition,
  };
}

export function applyLedgerMarkToMarket(
  state: PaperPortfolioLedgerState,
  markets: LedgerMarketQuoteLite[],
  nowIso?: string
): PaperPortfolioLedgerState {
  if (state.openPositions.length === 0 || markets.length === 0) {
    return state;
  }
  const bySeries = new Map<string, LedgerMarketQuoteLite>();
  const byTicker = new Map<string, LedgerMarketQuoteLite>();
  for (const m of markets) {
    bySeries.set(extractSeriesTicker(m.seriesTicker || m.ticker), m);
    byTicker.set(String(m.ticker || '').toUpperCase(), m);
  }

  let changed = false;
  const updatedPositions = state.openPositions.map((pos) => {
    const match =
      byTicker.get(pos.ticker.toUpperCase()) ||
      bySeries.get(extractSeriesTicker(pos.seriesTicker || pos.ticker));
    if (!match) return pos;
    const rawQuoteMark = Math.max(
      1,
      Math.min(
        99,
        Math.round(
          pos.side === 'YES'
            ? match.yesBidCents || match.yesAskCents
            : match.noBidCents || match.noAskCents
        )
      )
    );
    const nextMark =
      pos.mode === 'paper'
        ? clampPaperMarkCents(rawQuoteMark, pos.avgEntryCents)
        : rawQuoteMark;
    if (nextMark !== pos.currentMarkCents) {
      changed = true;
      return {
        ...pos,
        currentMarkCents: nextMark,
      };
    }
    return pos;
  });

  if (!changed) return state;

  return recomputeLedgerMetrics({
    ...state,
    openPositions: updatedPositions,
    updatedAtIso: nowIso || new Date().toISOString(),
  });
}

export function applyLedgerPricePulse(
  state: PaperPortfolioLedgerState,
  stepDelta = 1,
  nowIso?: string
): PaperPortfolioLedgerState {
  if (state.openPositions.length === 0) return state;

  const updatedPositions = state.openPositions.map((pos, idx) => {
    const nextMark = computeBoundedMeanRevertingTickCents({
      currentCents: pos.currentMarkCents,
      anchorCents: pos.avgEntryCents,
      stepIndex: Math.round(stepDelta) + idx,
      seedOffset: idx + (pos.side === 'YES' ? 1 : 2),
      maxDeviationCents: 5,
    });
    return {
      ...pos,
      currentMarkCents: nextMark,
      expirySeconds: Math.max(15, pos.expirySeconds - 15),
    };
  });

  return recomputeLedgerMetrics({
    ...state,
    openPositions: updatedPositions,
    updatedAtIso: nowIso || new Date().toISOString(),
  });
}

function buildSettledRow(params: {
  id: string;
  ticker: string;
  side: 'YES' | 'NO';
  qty: number;
  entryCents: number;
  settlementCents: number;
  realizedDeltaUsd: number;
  won: boolean;
  nowIso: string;
}): SettledJournalTradeRow {
  const realized = round2(params.realizedDeltaUsd);
  return {
    id: params.id,
    ticker: params.ticker,
    market: params.ticker,
    category: 'CRYPTO',
    side: params.side,
    count: params.qty,
    qty: params.qty,
    price_cents: params.entryCents,
    entry_price_cents: params.entryCents,
    entryCents: params.entryCents,
    settlementCents: params.settlementCents,
    pnl: realized,
    realizedPnlUsd: realized,
    outcome: params.won ? 'win' : 'loss',
    ts: params.nowIso,
    settledAt: params.nowIso.replace('T', ' ').slice(0, 19) + ' UTC',
    isoDate: params.nowIso.slice(0, 10),
  };
}

export function applyLedgerSellToClose(
  state: PaperPortfolioLedgerState,
  params: {
    positionId: string;
    exitCents?: number;
    nowIso?: string;
  }
): LedgerCloseActionResult {
  const pos = state.openPositions.find((p) => p.id === params.positionId);
  if (!pos) {
    return {
      ok: false,
      error: 'Open position not found to sell/close.',
      nextState: state,
      proceedsUsd: 0,
      exitFeeUsd: 0,
      realizedDeltaUsd: 0,
      won: false,
    };
  }

  const exitCents = Math.max(
    1,
    Math.min(99, Math.round(params.exitCents ?? pos.currentMarkCents))
  );
  const exitFeeUsd = computeLedgerExitFee(exitCents, pos.qty);
  const grossExitUsd = round2(pos.qty * (exitCents / 100));
  const proceedsUsd = round2(Math.max(0, grossExitUsd - exitFeeUsd));
  const realizedDeltaUsd = round2(proceedsUsd - pos.totalCostUsd);
  const won = realizedDeltaUsd >= 0;
  const nowIso = params.nowIso || new Date().toISOString();

  const settledRow = buildSettledRow({
    id: `close-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    ticker: pos.ticker,
    side: pos.side,
    qty: pos.qty,
    entryCents: pos.avgEntryCents,
    settlementCents: exitCents,
    realizedDeltaUsd,
    won,
    nowIso,
  });

  const nextState = recomputeLedgerMetrics({
    ...state,
    cashUsd: round2(state.cashUsd + proceedsUsd),
    openPositions: state.openPositions.filter((p) => p.id !== pos.id),
    sessionPnlUsd: round2(state.sessionPnlUsd + realizedDeltaUsd),
    realizedPnlUsd: round2(state.realizedPnlUsd + realizedDeltaUsd),
    wins: won ? state.wins + 1 : state.wins,
    losses: won ? state.losses : state.losses + 1,
    winPotUsd: won ? round2(state.winPotUsd + Math.max(0, realizedDeltaUsd)) : state.winPotUsd,
    lossPotUsd: won ? state.lossPotUsd : round2(state.lossPotUsd + Math.abs(realizedDeltaUsd)),
    settledTrades: [settledRow, ...state.settledTrades],
    updatedAtIso: nowIso,
  });

  return {
    ok: true,
    nextState,
    proceedsUsd,
    exitFeeUsd,
    realizedDeltaUsd,
    won,
    settledRow,
    closedPosition: pos,
  };
}

export function applyLedgerContractSettlement(
  state: PaperPortfolioLedgerState,
  params: {
    positionId: string;
    won: boolean;
    nowIso?: string;
  }
): LedgerCloseActionResult {
  const pos = state.openPositions.find((p) => p.id === params.positionId);
  if (!pos) {
    return {
      ok: false,
      error: 'Open position not found to settle.',
      nextState: state,
      proceedsUsd: 0,
      exitFeeUsd: 0,
      realizedDeltaUsd: 0,
      won: params.won,
    };
  }

  const settlementCents = params.won ? 100 : 0;
  const proceedsUsd = params.won ? round2(pos.qty * 1.0) : 0;
  const realizedDeltaUsd = round2(proceedsUsd - pos.totalCostUsd);
  const nowIso = params.nowIso || new Date().toISOString();

  const settledRow = buildSettledRow({
    id: `settle-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    ticker: pos.ticker,
    side: pos.side,
    qty: pos.qty,
    entryCents: pos.avgEntryCents,
    settlementCents,
    realizedDeltaUsd,
    won: params.won,
    nowIso,
  });

  const nextState = recomputeLedgerMetrics({
    ...state,
    cashUsd: round2(state.cashUsd + proceedsUsd),
    openPositions: state.openPositions.filter((p) => p.id !== pos.id),
    sessionPnlUsd: round2(state.sessionPnlUsd + realizedDeltaUsd),
    realizedPnlUsd: round2(state.realizedPnlUsd + realizedDeltaUsd),
    wins: params.won ? state.wins + 1 : state.wins,
    losses: params.won ? state.losses : state.losses + 1,
    winPotUsd: params.won
      ? round2(state.winPotUsd + Math.max(0, realizedDeltaUsd))
      : state.winPotUsd,
    lossPotUsd: params.won
      ? state.lossPotUsd
      : round2(state.lossPotUsd + Math.abs(realizedDeltaUsd)),
    settledTrades: [settledRow, ...state.settledTrades],
    updatedAtIso: nowIso,
  });

  return {
    ok: true,
    nextState,
    proceedsUsd,
    exitFeeUsd: 0,
    realizedDeltaUsd,
    won: params.won,
    settledRow,
    closedPosition: pos,
  };
}

export function loadPersistedPaperLedger(): PaperPortfolioLedgerState | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(PAPER_LEDGER_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PaperPortfolioLedgerState>;
    if (!parsed || parsed.version !== 1 || typeof parsed.cashUsd !== 'number') {
      return null;
    }
    return recomputeLedgerMetrics({
      version: 1,
      baselineCashUsd:
        typeof parsed.baselineCashUsd === 'number'
          ? parsed.baselineCashUsd
          : DEFAULT_PAPER_BASELINE_CASH_USD,
      cashUsd: parsed.cashUsd,
      stopFloorUsd:
        typeof parsed.stopFloorUsd === 'number'
          ? parsed.stopFloorUsd
          : DEFAULT_STOP_FLOOR_USD,
      openPositions: Array.isArray(parsed.openPositions) ? parsed.openPositions : [],
      openCostBasisUsd: 0,
      openMarketValueUsd: 0,
      unrealizedPnlUsd: 0,
      equityUsd: parsed.cashUsd,
      floorBufferUsd: 0,
      sessionPnlUsd: typeof parsed.sessionPnlUsd === 'number' ? parsed.sessionPnlUsd : 0,
      realizedPnlUsd: typeof parsed.realizedPnlUsd === 'number' ? parsed.realizedPnlUsd : 0,
      wins: typeof parsed.wins === 'number' ? parsed.wins : 0,
      losses: typeof parsed.losses === 'number' ? parsed.losses : 0,
      winPotUsd: typeof parsed.winPotUsd === 'number' ? parsed.winPotUsd : 0,
      lossPotUsd: typeof parsed.lossPotUsd === 'number' ? parsed.lossPotUsd : 0,
      ordersToday: typeof parsed.ordersToday === 'number' ? parsed.ordersToday : 0,
      settledTrades: Array.isArray(parsed.settledTrades) ? parsed.settledTrades : [],
      updatedAtIso: parsed.updatedAtIso || new Date().toISOString(),
    });
  } catch {
    try {
      window.localStorage.removeItem(PAPER_LEDGER_STORAGE_KEY);
    } catch {
      /* ignore */
    }
    return null;
  }
}

export function savePersistedPaperLedger(state: PaperPortfolioLedgerState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PAPER_LEDGER_STORAGE_KEY, JSON.stringify(state));
  } catch {
    /* ignore storage quota errors */
  }
}

export function clearPersistedPaperLedger(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(PAPER_LEDGER_STORAGE_KEY);
  } catch {
    /* ignore storage errors */
  }
}
