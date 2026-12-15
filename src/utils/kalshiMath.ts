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
  const n = Number(priceCents);
  if (!Number.isFinite(n)) return Math.max(1, Math.min(99, Math.round(fallback)));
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
  const maxDev = Math.max(2, Math.min(12, Math.round(params.maxDeviationCents ?? 6)));
  const seed = Math.round(params.seedOffset ?? 0);
  const step = Math.round(params.stepIndex || 0);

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
