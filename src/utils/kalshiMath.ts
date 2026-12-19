/**
 * Single Source of Truth for Kalshi binary contract fee & settlement P&L math
 * across Dashboard, My Book, Quick Trade Ticket, Quick-Buy Widget, Signals,
 * Whale Alert, Positions, History, Scripts, and Paper Ledger.
 *
 * Canonical Kalshi parabolic taker fee formula:
 *   feeUsd = Math.ceil(0.07 * count * p * (1 - p) * 100) / 100
 *   where p = clampedPriceCents / 100, clampedPriceCents in [1, 99].
 *
 * Canonical Binary Settlement P&L:
 *   Win  (100¢ settlement): (1 - p) * count - feeUsd
 *   Loss (  0¢ settlement): -p * count - feeUsd
 */

import { calcKalshiFeeDollars } from '../../shared/kalshiMath';

export const KALSHI_TAKER_FEE_RATE = 0.07;

export function roundUsd(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Number(value.toFixed(2));
}

export function clampContractCents(priceCents: number, fallback = 50): number {
  const safeFallback = Number.isFinite(Number(fallback))
    ? Math.max(1, Math.min(99, Math.round(Number(fallback))))
    : 50;
  const n = Number(priceCents);
  if (!Number.isFinite(n)) return safeFallback;
  return Math.max(1, Math.min(99, Math.round(n)));
}

export function clampContractCount(count: number, min = 1): number {
  const n = Number(count);
  if (!Number.isFinite(n) || n <= 0) return min;
  return Math.max(min, Math.floor(n));
}

/**
 * Exact Kalshi taker fee in integer cents: ceil(0.07 * count * p * (1 - p) * 100).
 * Returns 0 when count <= 0 or price is at settlement boundary (0¢ or 100¢).
 */
export function calcKalshiFeeCents(priceCents: number, count = 1): number {
  const qty = Math.floor(Number(count) || 0);
  if (qty <= 0) return 0;
  const rawPrice = Math.round(Number(priceCents));
  if (!Number.isFinite(rawPrice) || rawPrice <= 0 || rawPrice >= 100) return 0;
  return Math.max(1, Math.round(calcKalshiFeeDollars(rawPrice, qty) * 100));
}

/**
 * Exact Kalshi taker fee in USD: Math.ceil(0.07 * count * p * (1 - p) * 100) / 100.
 */
export function calcKalshiFee(priceCents: number, count = 1): number {
  const qty = Math.floor(Number(count) || 0);
  const rawPrice = Math.round(Number(priceCents));
  if (qty <= 0 || !Number.isFinite(rawPrice) || rawPrice <= 0 || rawPrice >= 100) {
    return 0;
  }
  return calcKalshiFeeDollars(rawPrice, qty);
}

export interface KalshiOrderCostBreakdown {
  priceCents: number;
  qty: number;
  contractCostUsd: number;
  entryFeeUsd: number;
  totalCostUsd: number;
}

export function calcKalshiOrderCost(
  priceCents: number,
  count = 1
): KalshiOrderCostBreakdown {
  const clampedPrice = clampContractCents(priceCents);
  const qty = clampContractCount(count, 1);
  const contractCostUsd = roundUsd((clampedPrice / 100) * qty);
  const entryFeeUsd = calcKalshiFee(clampedPrice, qty);
  const totalCostUsd = roundUsd(contractCostUsd + entryFeeUsd);
  return {
    priceCents: clampedPrice,
    qty,
    contractCostUsd,
    entryFeeUsd,
    totalCostUsd,
  };
}

/**
 * Exact binary contract settlement P&L in USD.
 * - Win  (100¢): (1 - entryPrice) * count - feeUsd
 * - Loss (  0¢): -entryPrice * count - feeUsd
 * - Early exit (1..99¢): (exitPrice - entryPrice) * count - entryFeeUsd - exitFeeUsd
 */
export function calcBinarySettlementPnl(params: {
  entryPriceCents: number;
  count?: number;
  settlementCents?: number;
  outcomeWon?: boolean;
  feeUsd?: number;
  includeExitFeeOnEarlyClose?: boolean;
}): number {
  const qty = clampContractCount(params.count ?? 1, 1);
  const entryCents = clampContractCents(params.entryPriceCents);
  const entryUsd = entryCents / 100;

  const settlementCents =
    typeof params.settlementCents === 'number' && Number.isFinite(params.settlementCents)
      ? Math.max(0, Math.min(100, Math.round(params.settlementCents)))
      : params.outcomeWon
        ? 100
        : 0;

  const entryFeeUsd =
    typeof params.feeUsd === 'number' && Number.isFinite(params.feeUsd) && params.feeUsd >= 0
      ? Number(params.feeUsd.toFixed(4))
      : calcKalshiFee(entryCents, qty);

  if (settlementCents === 100) {
    return Number((((1 - entryUsd) * qty) - entryFeeUsd).toFixed(4));
  }
  if (settlementCents === 0) {
    return Number(((-entryUsd * qty) - entryFeeUsd).toFixed(4));
  }

  const exitUsd = settlementCents / 100;
  const exitFeeUsd = params.includeExitFeeOnEarlyClose
    ? calcKalshiFee(settlementCents, qty)
    : 0;
  return Number((((exitUsd - entryUsd) * qty) - entryFeeUsd - exitFeeUsd).toFixed(4));
}

/**
 * Computes a realistic bounded 15m Kalshi bid/ask micro-move (±1¢ to ±2¢)
 * with soft mean-reversion toward `anchorCents`, strictly clamped to [1, 99].
 * Prevents runaway Paper mark-to-market Equity whipsaws while keeping ticks alive.
 */
export function computeBoundedMeanRevertingTickCents(params: {
  currentCents: number;
  anchorCents: number;
  stepIndex: number;
  seedOffset?: number;
  maxDeviationCents?: number;
}): number {
  const current = clampContractCents(params.currentCents);
  const anchor = clampContractCents(params.anchorCents);
  const rawMaxDev = Number(params.maxDeviationCents);
  const maxDev = Number.isFinite(rawMaxDev)
    ? Math.max(2, Math.min(12, Math.round(rawMaxDev)))
    : 6;
  const rawSeed = Number(params.seedOffset);
  const seed = Number.isFinite(rawSeed) ? Math.round(rawSeed) : 0;
  const rawStep = Number(params.stepIndex);
  const step = Number.isFinite(rawStep) ? Math.round(rawStep) : 0;

  const distance = current - anchor;
  // Strong mean-reversion pull once price moves >= 3¢ away from anchor fair value
  if (distance >= maxDev) {
    return clampContractCents(current - 2);
  }
  if (distance <= -maxDev) {
    return clampContractCents(current + 2);
  }
  if (Math.abs(distance) >= 3) {
    const revertDir = distance > 0 ? -1 : 1;
    const mag = (Math.abs(step + seed) % 3 === 0) ? 2 : 1;
    return clampContractCents(current + revertDir * mag);
  }

  // Within ±2¢ of anchor: realistic ±1¢ (occasionally ±2¢) micro-tick
  const phase = Math.abs(step * 3 + seed * 7) % 6;
  const delta =
    phase === 0 ? 1 :
    phase === 1 ? -1 :
    phase === 2 ? 1 :
    phase === 3 ? -1 :
    phase === 4 ? 2 : -2;

  const candidate = current + delta;
  const bounded = Math.max(anchor - maxDev, Math.min(anchor + maxDev, candidate));
  return clampContractCents(bounded);
}

export interface NormalizedKalshiQuoteCents {
  yesBidCents: number;
  yesAskCents: number;
  noBidCents: number;
  noAskCents: number;
  lastPriceCents: number;
}

function toRawQuoteCents(value: unknown): number | null {
  if (typeof value !== 'number' && typeof value !== 'string') return null;
  if (value === '') return null;
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  // Kalshi v2 API occasionally returns fractional dollar prices (0 < n < 1)
  if (n > 0 && n < 1) return clampContractCents(n * 100);
  return clampContractCents(n);
}

/**
 * Normalizes raw Kalshi binary contract quote fields into strictly clamped
 * integer cents in [1, 99], enforcing bid <= ask and YES + NO = 100¢ parity
 * fallbacks when a side is omitted or invalid.
 */
export function normalizeKalshiQuoteCents(raw: {
  yesBid?: unknown;
  yesAsk?: unknown;
  noBid?: unknown;
  noAsk?: unknown;
  lastPrice?: unknown;
  fallbackYesAsk?: number;
  fallbackSpreadCents?: number;
}): NormalizedKalshiQuoteCents {
  const safeFallbackAsk = clampContractCents(raw.fallbackYesAsk ?? 50, 50);
  const rawSpread = Number(raw.fallbackSpreadCents);
  const spread = Number.isFinite(rawSpread) ? Math.max(0, Math.min(10, Math.round(rawSpread))) : 1;

  const parsedYesAsk = toRawQuoteCents(raw.yesAsk);
  const parsedYesBid = toRawQuoteCents(raw.yesBid);
  const parsedNoAsk = toRawQuoteCents(raw.noAsk);
  const parsedNoBid = toRawQuoteCents(raw.noBid);
  const parsedLast = toRawQuoteCents(raw.lastPrice);

  let yesAsk =
    parsedYesAsk ??
    (parsedNoBid !== null ? clampContractCents(100 - parsedNoBid) : null) ??
    parsedLast ??
    safeFallbackAsk;
  let yesBid =
    parsedYesBid ??
    (parsedNoAsk !== null ? clampContractCents(100 - parsedNoAsk) : null) ??
    clampContractCents(yesAsk - spread);

  if (yesBid > yesAsk) {
    const tmp = yesBid;
    yesBid = yesAsk;
    yesAsk = tmp;
  }

  let noAsk =
    parsedNoAsk ?? clampContractCents(100 - yesBid);
  let noBid =
    parsedNoBid ?? clampContractCents(100 - yesAsk);

  if (noBid > noAsk) {
    const tmp = noBid;
    noBid = noAsk;
    noAsk = tmp;
  }

  const lastPrice = parsedLast ?? yesAsk;

  return {
    yesBidCents: clampContractCents(yesBid),
    yesAskCents: clampContractCents(yesAsk),
    noBidCents: clampContractCents(noBid),
    noAskCents: clampContractCents(noAsk),
    lastPriceCents: clampContractCents(lastPrice),
  };
}

export interface CanonicalContractEdge {
  askCents: number;
  fairValueCents: number;
  feeCents: number;
  edgeCents: number;
}

/**
 * Computes canonical fair value ([2, 98]), parabolic Kalshi taker fee per contract,
 * and post-fee net edge (rounded to 1 decimal place) for a binary contract ask in [1, 99].
 */
export function computeCanonicalContractEdge(params: {
  askCents: number;
  fairValueCents?: number;
  edgeOffsetCents?: number;
  count?: number;
}): CanonicalContractEdge {
  const askCents = clampContractCents(params.askCents);
  const qty = clampContractCount(params.count ?? 1, 1);

  const rawFair =
    typeof params.fairValueCents === 'number' && Number.isFinite(params.fairValueCents)
      ? params.fairValueCents
      : askCents + (typeof params.edgeOffsetCents === 'number' && Number.isFinite(params.edgeOffsetCents) ? params.edgeOffsetCents : 0);

  const fairValueCents = Math.max(2, Math.min(98, Number(rawFair.toFixed(1))));
  const feeCents = Number((calcKalshiFeeCents(askCents, qty) / qty).toFixed(2));
  const edgeCents = Number(((fairValueCents - askCents) - feeCents).toFixed(1));

  return {
    askCents,
    fairValueCents,
    feeCents,
    edgeCents,
  };
}
