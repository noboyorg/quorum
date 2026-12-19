import type { LedgerFeedbackPulse } from './portfolioLedger';

export type SettlementPulseTone = 'win' | 'loss';

export interface ActiveSettlementPulse {
  /** Unique event key used to retrigger spring and glow animations on consecutive settlements. */
  id: string;
  tone: SettlementPulseTone;
  deltaUsd: number;
  ticker: string;
  side?: 'YES' | 'NO';
  /** Normalized glow intensity between 0.35 and 1.0 scaled by dollar magnitude. */
  intensity: number;
  ts: number;
}

export interface SettlementDetectionSnapshot {
  lastPulseId: string | null;
  settledTotalTrades: number;
  settledRealizedPnlUsd: number;
}

export interface SettlementDetectionResult {
  nextSnapshot: SettlementDetectionSnapshot;
  pulse: ActiveSettlementPulse | null;
}

export const SETTLEMENT_PULSE_DURATION_MS = 1550;

export const PNL_TICKER_SPRING = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 22,
  mass: 0.72,
};

/**
 * Scales glow intensity smoothly from small contract fills up to larger settlements
 * so tiny gains feel subtle and meaningful settlements carry a richer halo.
 */
export function computeSettlementGlowIntensity(deltaUsd: number): number {
  const abs = Math.abs(Number.isFinite(deltaUsd) ? deltaUsd : 0);
  if (abs <= 0) return 0.35;
  const normalized = 0.38 + Math.min(1, Math.log10(1 + abs * 4) / Math.log10(1 + 40)) * 0.62;
  return Number(Math.max(0.35, Math.min(1, normalized)).toFixed(3));
}

export function resolveSettlementTone(deltaUsd: number): SettlementPulseTone {
  return Number.isFinite(deltaUsd) && deltaUsd < 0 ? 'loss' : 'win';
}

export function formatSignedPnlUsd(value: number, decimals = 2): string {
  const safe = Number.isFinite(value) ? value : 0;
  const sign = safe < 0 ? '-$' : '+$';
  return `${sign}${Math.abs(safe).toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

export function formatSettlementDeltaLabel(deltaUsd: number): string {
  const safe = Number.isFinite(deltaUsd) ? deltaUsd : 0;
  if (Math.abs(safe) < 0.005) return '$0.00';
  return formatSignedPnlUsd(safe, 2);
}

/**
 * Detects whether a fresh trade settlement has occurred since the previous snapshot.
 * Ignores initial mount (`prev === null`), market micro-ticks, order opens, and ledger resets.
 */
export function detectTradeSettlementPulse(
  prev: SettlementDetectionSnapshot | null,
  current: {
    lastLedgerPulse: LedgerFeedbackPulse | null;
    settledTotalTrades: number;
    settledRealizedPnlUsd: number;
    nowTs?: number;
  }
): SettlementDetectionResult {
  const safeTrades = Number.isFinite(current.settledTotalTrades)
    ? Math.max(0, Math.round(current.settledTotalTrades))
    : 0;
  const safePnl = Number.isFinite(current.settledRealizedPnlUsd)
    ? current.settledRealizedPnlUsd
    : 0;
  const pulse = current.lastLedgerPulse;
  const nextSnapshot: SettlementDetectionSnapshot = {
    lastPulseId: pulse?.id ?? null,
    settledTotalTrades: safeTrades,
    settledRealizedPnlUsd: safePnl,
  };

  if (prev === null) {
    return { nextSnapshot, pulse: null };
  }

  // Case 1: Explicit settlement / close pulse emitted by TelemetryContext
  if (
    pulse &&
    pulse.id !== prev.lastPulseId &&
    (pulse.kind === 'win' || pulse.kind === 'loss')
  ) {
    const rawDelta = Number.isFinite(pulse.amountUsd)
      ? pulse.amountUsd
      : safePnl - prev.settledRealizedPnlUsd;
    const tone: SettlementPulseTone =
      pulse.kind === 'loss' || rawDelta < 0 ? 'loss' : 'win';
    return {
      nextSnapshot,
      pulse: {
        id: pulse.id,
        tone,
        deltaUsd: Number(rawDelta.toFixed(2)),
        ticker: pulse.ticker || 'MARKET',
        side: pulse.side,
        intensity: computeSettlementGlowIntensity(rawDelta),
        ts: Number.isFinite(pulse.ts) ? pulse.ts : (current.nowTs ?? Date.now()),
      },
    };
  }

  // Case 2: Live Kalshi sync incremented settled trade count without a local pulse
  if (safeTrades > prev.settledTotalTrades && pulse?.kind !== 'reset') {
    const deltaUsd = Number((safePnl - prev.settledRealizedPnlUsd).toFixed(2));
    const ts = current.nowTs ?? Date.now();
    return {
      nextSnapshot,
      pulse: {
        id: `sync-settle-${safeTrades}-${ts}`,
        tone: resolveSettlementTone(deltaUsd),
        deltaUsd,
        ticker: 'SETTLED',
        intensity: computeSettlementGlowIntensity(deltaUsd),
        ts,
      },
    };
  }

  return { nextSnapshot, pulse: null };
}
