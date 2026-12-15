import type { SaaSUserRole } from '../simulation/saasEngine';

export type BillingCycle = 'monthly' | 'annual';

export const ANNUAL_DISCOUNT_PCT = 20;
export const ANNUAL_DISCOUNT_MULTIPLIER = 0.8;

export interface ComputedTierPricing {
  billingCycle: BillingCycle;
  monthlyBaseUsd: number;
  effectiveMonthlyUsd: number;
  annualTotalUsd: number;
  annualSavingsUsd: number;
  priceDisplay: string;
  subLabel: string;
}

export interface AiCreditTopUpPack {
  id: 'credits_250' | 'credits_1000';
  priceUsd: number;
  priceCents: number;
  credits: number;
  label: string;
  tagline: string;
}

export const AI_CREDIT_TOPUP_PACKS: readonly AiCreditTopUpPack[] = [
  {
    id: 'credits_250',
    priceUsd: 9,
    priceCents: 900,
    credits: 250,
    label: '$9 · +250 Credits',
    tagline: 'Starter boost for AI Council & Search Grounding',
  },
  {
    id: 'credits_1000',
    priceUsd: 29,
    priceCents: 2900,
    credits: 1000,
    label: '$29 · +1,000 Credits',
    tagline: 'High-volume quant desk credit bundle (Best value)',
  },
] as const;

export function formatUsdPrice(amount: number): string {
  const rounded = Math.round(amount * 100) / 100;
  if (Math.abs(rounded - Math.round(rounded)) < 0.001) {
    return `$${Math.round(rounded).toLocaleString('en-US')}`;
  }
  return `$${rounded.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

/**
 * Computes exact Monthly vs Annual (-20%) subscription pricing from a tier's
 * authoritative monthly USD base price.
 */
export function computeBillingCyclePrice(
  monthlyBaseUsd: number,
  billingCycle: BillingCycle
): ComputedTierPricing {
  const safeBase = Number.isFinite(monthlyBaseUsd) && monthlyBaseUsd > 0 ? monthlyBaseUsd : 0;
  if (safeBase === 0) {
    return {
      billingCycle,
      monthlyBaseUsd: 0,
      effectiveMonthlyUsd: 0,
      annualTotalUsd: 0,
      annualSavingsUsd: 0,
      priceDisplay: '$0 / mo',
      subLabel: 'Free forever · no card required',
    };
  }

  if (billingCycle === 'annual') {
    const effectiveMonthlyUsd = Math.round(safeBase * ANNUAL_DISCOUNT_MULTIPLIER);
    const annualTotalUsd = effectiveMonthlyUsd * 12;
    const annualSavingsUsd = Math.max(0, safeBase * 12 - annualTotalUsd);
    return {
      billingCycle,
      monthlyBaseUsd: safeBase,
      effectiveMonthlyUsd,
      annualTotalUsd,
      annualSavingsUsd,
      priceDisplay: `${formatUsdPrice(effectiveMonthlyUsd)} / mo`,
      subLabel: `Billed ${formatUsdPrice(annualTotalUsd)}/yr · Save ${formatUsdPrice(annualSavingsUsd)} (-20%)`,
    };
  }

  return {
    billingCycle,
    monthlyBaseUsd: safeBase,
    effectiveMonthlyUsd: safeBase,
    annualTotalUsd: safeBase * 12,
    annualSavingsUsd: 0,
    priceDisplay: `${formatUsdPrice(safeBase)} / mo`,
    subLabel: 'Billed monthly · cancel anytime',
  };
}

/**
 * Maps internal SaaS role identifiers to clean user-facing 4-tier names
 * (Free, Pro, Quant, Desk, Owner) with zero legacy "Lifetime" terminology.
 */
export function formatTierDisplayName(role: SaaSUserRole | string | null | undefined): string {
  const normalized = typeof role === 'string' ? role.trim().toLowerCase() : '';
  switch (normalized) {
    case 'explorer':
    case 'free':
      return 'Free';
    case 'pro':
      return 'Pro';
    case 'autopilot':
    case 'quant':
      return 'Quant';
    case 'lifetime':
    case 'desk':
      return 'Desk';
    case 'owner':
      return 'Owner';
    default:
      return 'Free';
  }
}
