export const KALSHI_HARD_FLOOR_DOLLARS = 0.5;
export const KALSHI_SAFE_PRICE_MIN_CENTS = 25;
export const KALSHI_SAFE_PRICE_MAX_CENTS = 68;
export const KALSHI_MIN_NET_EDGE_CENTS = 3.5;
export const KALSHI_MAX_SPREAD_CENTS = 3;
export const KALSHI_START_BLACKOUT_SEC = 60;
export const KALSHI_END_BLACKOUT_SEC = 180;
export const KALSHI_EARLY_TP_CENTS = 82;

/**
 * Canonical Kalshi parabolic taker fee in USD:
 *   ceil(0.07 * count * p * (1 - p) * 100) / 100
 */
export function calcKalshiFeeDollars(priceCents: number, count: number): number {
  const qty = Math.floor(Number(count) || 0);
  if (qty <= 0) return 0;
  const p = Math.min(99, Math.max(1, Math.round(priceCents))) / 100;
  const raw = 0.07 * qty * p * (1 - p);
  return Math.ceil(raw * 100 - 1e-9) / 100;
}

/**
 * Canonical binary contract settlement P&L in USD.
 */
export function calcBinarySettlementPnl(
  entryPriceCents: number,
  count: number,
  outcome: 'WIN' | 'LOSS',
  exitPriceCents?: number
): { feeDollars: number; realizedPnlDollars: number } {
  const feeDollars = calcKalshiFeeDollars(entryPriceCents, count);
  const entry = Math.min(99, Math.max(1, Math.round(entryPriceCents))) / 100;
  const qty = Math.max(1, Math.floor(Number(count) || 1));
  if (outcome === 'WIN') {
    const payout = (exitPriceCents ?? 100) / 100;
    return {
      feeDollars,
      realizedPnlDollars: Number(((payout - entry) * qty - feeDollars).toFixed(2)),
    };
  }
  return {
    feeDollars,
    realizedPnlDollars: Number(((-entry) * qty - feeDollars).toFixed(2)),
  };
}

/**
 * Net post-fee edge in cents for a single contract.
 */
export function calcNetEdgeCents(pModelSidePct: number, entryPriceCents: number): number {
  const feeCents = calcKalshiFeeDollars(entryPriceCents, 1) * 100;
  return Number((pModelSidePct - entryPriceCents - feeCents).toFixed(1));
}

export interface ContractGuardrailInput {
  priceCents: number;
  netEdgeCents: number;
  spreadCents: number;
  secondsIntoWindow: number;
  secondsUntilClose: number;
  cashAfterOrder: number;
  equityDollars: number;
  weightedCouncilScore: number;
  quantYes: boolean;
  riskYes: boolean;
  panicYes?: boolean;
  yesVotes?: number;
  noVotes?: number;
  killSwitchActive: boolean;
  paused: boolean;
}

export interface ContractGuardrailVerdict {
  qualified: boolean;
  reasons: string[];
}

/**
 * Evaluates the canonical 7-gate Kalshi execution guardrail predicate.
 */
export function evaluateContractGuardrails(
  input: ContractGuardrailInput
): ContractGuardrailVerdict {
  const reasons: string[] = [];

  if (input.killSwitchActive || input.paused) {
    reasons.push('Kill switch or pause active');
  }
  if (
    input.priceCents < KALSHI_SAFE_PRICE_MIN_CENTS ||
    input.priceCents > KALSHI_SAFE_PRICE_MAX_CENTS
  ) {
    reasons.push(`Price ${input.priceCents}c outside 25c-68c band`);
  }
  if (input.netEdgeCents < KALSHI_MIN_NET_EDGE_CENTS) {
    reasons.push(`Net edge ${input.netEdgeCents.toFixed(1)}c < +3.5c`);
  }
  if (input.spreadCents > KALSHI_MAX_SPREAD_CENTS) {
    reasons.push(`Spread ${input.spreadCents}c > 3c max`);
  }
  if (
    input.secondsIntoWindow < KALSHI_START_BLACKOUT_SEC ||
    input.secondsUntilClose < KALSHI_END_BLACKOUT_SEC
  ) {
    reasons.push('Inside window start/end blackout');
  }
  if (
    input.cashAfterOrder < KALSHI_HARD_FLOOR_DOLLARS ||
    input.equityDollars <= KALSHI_HARD_FLOOR_DOLLARS
  ) {
    reasons.push('$0.50 Hard Equity Floor guard triggered');
  }

  const isCoreTrioTiebreaker =
    input.yesVotes === 3 &&
    input.noVotes === 3 &&
    input.quantYes &&
    Boolean(input.panicYes) &&
    input.riskYes;

  const councilApproved =
    (input.weightedCouncilScore >= 4.0 && input.quantYes && input.riskYes) ||
    isCoreTrioTiebreaker;

  if (!councilApproved) {
    reasons.push('Council quorum not met');
  }

  return {
    qualified: reasons.length === 0,
    reasons,
  };
}

export function shouldTriggerEarlyTakeProfit(currentBidCents: number): boolean {
  return Number.isFinite(currentBidCents) && currentBidCents >= KALSHI_EARLY_TP_CENTS;
}
