import type { TerminalLogEntry } from '../simulation/engine';
import {
  DEFAULT_STOP_FLOOR_USD,
  computeLedgerOrderCost,
  round2,
} from './portfolioLedger';
import { clampIntegerInput, normalizeYesNoCentsPair } from './telemetryHelpers';

export type QuickBuySide = 'YES' | 'NO';
export type QuickBuyPriceMode = 'market' | 'limit';

export const QUICK_BUY_QTY_PRESETS = [1, 2, 5, 10] as const;
export const QUICK_BUY_MIN_QTY = 1;
export const QUICK_BUY_MAX_QTY = 25;
export const QUICK_BUY_SAFE_BAND_MIN_CENTS = 25;
export const QUICK_BUY_SAFE_BAND_MAX_CENTS = 68;

export interface QuickBuyQuoteInput {
  side: QuickBuySide;
  yesAskCents: number;
  noAskCents?: number;
  priceMode: QuickBuyPriceMode;
  customLimitCents: number;
  qty: number;
  cashUsd: number;
  stopFloorUsd?: number;
}

export interface QuickBuyQuoteResult {
  side: QuickBuySide;
  priceCents: number;
  qty: number;
  contractCostUsd: number;
  entryFeeUsd: number;
  totalCostUsd: number;
  maxPayoutUsd: number;
  netProfitIfWinUsd: number;
  postTradeCashUsd: number;
  withinFloorGuard: boolean;
  canAfford: boolean;
  affordabilityReason: string | null;
  inSafePriceBand: boolean;
}

export function resolveQuickBuyAskCents(
  yesAskCents: number,
  noAskCents?: number
): { yesAskCents: number; noAskCents: number } {
  const normalized = normalizeYesNoCentsPair(yesAskCents);
  if (typeof noAskCents === 'number' && Number.isFinite(noAskCents)) {
    const clampedNo = clampIntegerInput(noAskCents, 1, 99, normalized.noCents);
    return {
      yesAskCents: normalized.yesCents,
      noAskCents: clampedNo,
    };
  }
  return {
    yesAskCents: normalized.yesCents,
    noAskCents: normalized.noCents,
  };
}

export function computeQuickBuyQuote(input: QuickBuyQuoteInput): QuickBuyQuoteResult {
  const asks = resolveQuickBuyAskCents(input.yesAskCents, input.noAskCents);
  const marketAskForSide =
    input.side === 'YES' ? asks.yesAskCents : asks.noAskCents;

  const priceCents =
    input.priceMode === 'limit'
      ? clampIntegerInput(input.customLimitCents, 1, 99, marketAskForSide)
      : marketAskForSide;

  const qty = clampIntegerInput(
    input.qty,
    QUICK_BUY_MIN_QTY,
    QUICK_BUY_MAX_QTY,
    1
  );

  const cost = computeLedgerOrderCost(priceCents, qty);
  const maxPayoutUsd = round2(qty * 1.0);
  const netProfitIfWinUsd = round2(Math.max(0, maxPayoutUsd - cost.totalCostUsd));

  const safeCash = round2(Math.max(0, Number(input.cashUsd) || 0));
  const stopFloor = round2(
    Math.max(DEFAULT_STOP_FLOOR_USD, Number(input.stopFloorUsd) || DEFAULT_STOP_FLOOR_USD)
  );
  const postTradeCashUsd = round2(safeCash - cost.totalCostUsd);

  let affordabilityReason: string | null = null;
  if (cost.totalCostUsd > safeCash) {
    affordabilityReason = `Needs $${cost.totalCostUsd.toFixed(2)} (cash $${safeCash.toFixed(2)}). Reduce qty or lower limit.`;
  } else if (postTradeCashUsd < stopFloor) {
    affordabilityReason = `Blocked by $${stopFloor.toFixed(2)} floor guard (post-trade cash $${postTradeCashUsd.toFixed(2)}).`;
  }

  const withinFloorGuard = postTradeCashUsd >= stopFloor;
  const canAfford = affordabilityReason === null;
  const inSafePriceBand =
    priceCents >= QUICK_BUY_SAFE_BAND_MIN_CENTS &&
    priceCents <= QUICK_BUY_SAFE_BAND_MAX_CENTS;

  return {
    side: input.side,
    priceCents,
    qty,
    contractCostUsd: cost.contractCostUsd,
    entryFeeUsd: cost.entryFeeUsd,
    totalCostUsd: cost.totalCostUsd,
    maxPayoutUsd,
    netProfitIfWinUsd,
    postTradeCashUsd,
    withinFloorGuard,
    canAfford,
    affordabilityReason,
    inSafePriceBand,
  };
}

export function buildQuickBuyCliEcho(params: {
  ticker: string;
  side: QuickBuySide;
  qty: number;
  priceCents: number;
}): string {
  const cleanTicker = String(params.ticker || 'KXBTC15M').trim().toUpperCase();
  const sideLower = params.side === 'NO' ? 'no' : 'yes';
  const qty = clampIntegerInput(params.qty, QUICK_BUY_MIN_QTY, QUICK_BUY_MAX_QTY, 1);
  const price = clampIntegerInput(params.priceCents, 1, 99, 50);
  return `buy ${cleanTicker} ${sideLower} ${qty} ${price}`;
}

export interface QuickBuyLogParams {
  idPrefix: string;
  ts: string;
  mode: 'paper' | 'live';
  ticker: string;
  side: QuickBuySide;
  qty: number;
  priceCents: number;
  totalCostUsd?: number;
  entryFeeUsd?: number;
  remainingCashUsd?: number;
  cmdId?: string;
  error?: string;
}

export function buildQuickBuyTerminalLogs(
  params: QuickBuyLogParams
): TerminalLogEntry[] {
  const cliCommand = buildQuickBuyCliEcho({
    ticker: params.ticker,
    side: params.side,
    qty: params.qty,
    priceCents: params.priceCents,
  });

  const echoEntry: TerminalLogEntry = {
    id: `${params.idPrefix}-cmd`,
    ts: params.ts,
    tag: '[QUICK-BUY]',
    level: 'INFO',
    text: `quorum@terminal:~$ ${cliCommand}`,
  };

  if (params.error) {
    return [
      echoEntry,
      {
        id: `${params.idPrefix}-err`,
        ts: params.ts,
        tag: '[SAFETY]',
        level: 'FAULT',
        text: `ORDER BLOCKED (${params.ticker} ${params.side} ${params.qty}x @ ${params.priceCents}¢): ${params.error}`,
      },
    ];
  }

  const modeLabel = params.mode === 'live' ? 'LIVE QUEUED' : 'PAPER FILLED';
  const costSummary =
    typeof params.totalCostUsd === 'number' && typeof params.entryFeeUsd === 'number'
      ? ` · Cost $${params.totalCostUsd.toFixed(2)} (fee $${params.entryFeeUsd.toFixed(2)})`
      : '';
  const cashSummary =
    typeof params.remainingCashUsd === 'number'
      ? ` · Cash $${params.remainingCashUsd.toFixed(2)}`
      : '';
  const refSummary = params.cmdId ? ` · ref ${params.cmdId}` : '';

  return [
    echoEntry,
    {
      id: `${params.idPrefix}-exec`,
      ts: params.ts,
      tag: '[ORDER-ROUTER]',
      level: 'EXEC',
      text: `${modeLabel}: BUY ${params.qty}x ${params.side} ${params.ticker} @ ${params.priceCents}¢${costSummary}${cashSummary}${refSummary}`,
    },
  ];
}
