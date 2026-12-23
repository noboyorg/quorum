// ---------------------------------------------------------------------------
// QUORUM Commercial Multi-Tenant SaaS Engine
// Pure, deterministic business logic for:
//  - Module 1: Multi-Tenant Auth, Roles (owner, free, pro, quant, desk) & Rate Limiting
//  - Module 2: 4-Tier Stripe Subscription Paywall, Checkout & Webhook Verification
//  - Module 3: Granular Feature Locks Across All 18 Sidebar Views
//  - Module 4: AES-256-GCM BYOK Credential Vault Encryption & Key Masking
//  - Module 5: Runtime Feature Toggles & Manual Trade Ticket Fee/ROI Calculator
//  - Module 6: AI Compute Credits, Kalshi Affiliate Funnel & Discord Webhooks
//  - Module 7: CFTC / Non-CTA Software Disclaimers & Pre-Launch Compliance
// ---------------------------------------------------------------------------
import { calcKalshiFeeCents } from '../utils/kalshiMath';

export type CanonicalSaaSRole = 'owner' | 'free' | 'pro' | 'quant' | 'desk';
export type SaaSUserRole = CanonicalSaaSRole | 'explorer' | 'autopilot' | 'lifetime';
export type UserTier = SaaSUserRole;

export function normalizeSaaSRole(role?: string | null): CanonicalSaaSRole {
  const clean = typeof role === 'string' ? role.trim().toLowerCase() : '';
  if (clean === 'owner') return 'owner';
  if (clean === 'pro') return 'pro';
  if (clean === 'quant' || clean === 'autopilot') return 'quant';
  if (clean === 'desk' || clean === 'lifetime') return 'desk';
  return 'free';
}

export interface SaaSUserRecord {
  id: string;
  email: string;
  displayName: string;
  role: SaaSUserRole;
  createdAt: string;
  updatedAt: string;
  ageVerified18Plus: boolean;
  termsAcceptedAt: string;
  stripeCustomerId?: string;
  stripeSubscriptionId?: string;
  subscriptionStatus: 'active' | 'free' | 'canceled' | 'past_due' | 'trialing' | 'none' | 'lifetime';
  currentPeriodEnd?: string;
  aiCreditsRemaining: number;
  aiCreditsMonthlyQuota: number;
  monthlyAiCreditsRemaining?: number;
  topUpAiCreditsRemaining?: number;
  byokUnlimited: boolean;
  kalshiByokConfigured: boolean;
  kalshiByokKeyIdMasked?: string;
  kalshiLiveBalanceUsd?: number;
  discordWebhookUrlMasked?: string;
  discordAlerts: {
    whalePrints100Plus: boolean;
    councilApprovedSignals: boolean;
    tradeFillsAndSettlements: boolean;
  };
  utmAttribution?: {
    utm_source?: string;
    utm_medium?: string;
    utm_campaign?: string;
    ref?: string;
  };
  referralCode?: string;
  referredByCode?: string;
  referralCount?: number;
  referralCreditsEarned?: number;
}

export interface SaaSPricingTierSpec {
  id: 'free' | 'pro' | 'quant' | 'desk';
  name: string;
  tagline: string;
  priceDisplay: string;
  priceAmountUsd: number;
  billingPeriod: 'month' | 'free';
  stripePriceEnvVar: string;
  defaultStripePriceId: string;
  monthlyAiCredits: number;
  badgeText?: string;
  accentHex: string;
  features: string[];
}

export const SAAS_PRICING_TIERS: SaaSPricingTierSpec[] = [
  {
    id: 'free',
    name: 'Free',
    tagline: 'Starter Sandbox · Delayed Market Preview & 3D Visualizer',
    priceDisplay: '$0 / mo',
    priceAmountUsd: 0,
    billingPeriod: 'free',
    stripePriceEnvVar: '',
    defaultStripePriceId: 'price_free_0_monthly',
    monthlyAiCredits: 0,
    accentHex: '#A78BFA',
    features: [
      '15-minute delayed market snapshot',
      '3D Agent Hub visualizer (Spaceship & Orbit)',
      'Signals #1–#2 preview & settled accuracy (WHO CALLED IT?)',
      '0 AI Chat Credits (Local Rule Engine included)',
    ],
  },
  {
    id: 'pro',
    name: 'Pro',
    tagline: 'Pro Trader · Real-Time 2s Crypto Feeds, Whale Tape & 6-Agent Council',
    priceDisplay: '$29 / mo',
    priceAmountUsd: 29,
    billingPeriod: 'month',
    stripePriceEnvVar: 'STRIPE_PRICE_PRO_MONTHLY',
    defaultStripePriceId: 'price_pro_29_monthly',
    monthlyAiCredits: 50,
    badgeText: 'POPULAR FOR ANALYSTS',
    accentHex: '#22D3EE',
    features: [
      'Real-time 2-second polling of 15-minute crypto markets (KXBTC15M, KXETH15M, KXSOL15M, KXDOGE15M, KXXRP15M)',
      'Live Whale Alert tape (100+ contract prints) + manual 1-click Copy',
      'Signals #1–#5 scanner & Full 6-Agent Council vote table',
      '50 monthly AI Chat & Search Grounding credits',
      'My Book 5-level depth, Backtest replay & Discord webhook alerts',
    ],
  },
  {
    id: 'quant',
    name: 'Quant',
    tagline: 'Quant Autopilot · Live BYOK Kalshi Execution, Whale Auto-Copy & Voice Co-Pilot',
    priceDisplay: '$99 / mo',
    priceAmountUsd: 99,
    billingPeriod: 'month',
    stripePriceEnvVar: 'STRIPE_PRICE_QUANT_MONTHLY',
    defaultStripePriceId: 'price_quant_99_monthly',
    monthlyAiCredits: 500,
    badgeText: 'MOST POPULAR · LIVE TRADING',
    accentHex: '#00F59B',
    features: [
      'Everything in Pro PLUS Live Kalshi BYOK keys & order execution',
      'Whale Auto-Copy, 1-click Execute Signal Buy & Manual Trade Ticket',
      'Voice Co-Pilot (with $1/day spend fuse) & Full 3D telemetry',
      'Runtime Feature Toggles (Disable Council / Manual-Only Mode)',
      '500 monthly AI Chat & Search Grounding credits',
    ],
  },
  {
    id: 'desk',
    name: 'Desk',
    tagline: 'Institutional Desk · Multi-Monitor, Team Sync, VPS Node & Unlimited AI',
    priceDisplay: '$299 / mo',
    priceAmountUsd: 299,
    billingPeriod: 'month',
    stripePriceEnvVar: 'STRIPE_PRICE_DESK_MONTHLY',
    defaultStripePriceId: 'price_desk_299_monthly',
    monthlyAiCredits: 999999,
    badgeText: 'INSTITUTIONAL · DESK',
    accentHex: '#F59E0B',
    features: [
      'Everything in Quant · monthly or annual (-20%) billing, cancel anytime',
      'Unlimited AI Chat Credits (BYOK + Server Quota)',
      'Multi-Monitor Terminal & live Team Sync workspaces',
      'Remote Node / VPS setup & self-hosted scripts (quorum-bot.service)',
    ],
  },
];

export const DEFAULT_KALSHI_REFERRAL_URL =
  'https://kalshi.com/sign-up/?referral=KRYPTNEGRI';

export const DEFAULT_KALSHI_PROMO_CODE = 'KRYPTNEGRI';

export const KALSHI_REFERRAL_CONFIG_STORAGE_KEY =
  'quorum_kalshi_referral_billing_config_v1';

export interface KalshiReferralAndBillingConfig {
  kalshiReferralUrl: string;
  kalshiPromoCode: string;
  stripeLinkPro: string;
  stripeLinkQuant?: string;
  stripeLinkDesk?: string;
  stripeLinkCredits250?: string;
  stripeLinkCredits1000?: string;
  stripeLinkAutopilot: string;
  stripeLinkLifetime: string;
  stripeLinkCredits: string;
  stripePortalUrl: string;
}

export interface BillingReadinessSummary {
  stripeSecretConfigured: boolean;
  stripeWebhookConfigured: boolean;
  stripePortalConfigured: boolean;
  directLinksConfigured: number;
  configuredPriceIdsCount: number;
  liveBillingReady: boolean;
  kalshiReferralActive: boolean;
}

export const USER_REFERRAL_NEW_USER_BONUS_CREDITS = 50;
export const USER_REFERRAL_INVITER_BONUS_CREDITS = 100;
export const MAX_REFERRAL_BONUS_CREDITS_LIFETIME = 5000;

export const DEFAULT_WHOP_CHECKOUT_LINKS = {
  pro: 'https://whop.com/checkout/plan_yrBdFNNySyYln',
  quant: 'https://whop.com/checkout/plan_CYBIoHkQ5Pk04',
  desk: 'https://whop.com/checkout/plan_lw60NbCzMXUci',
  credits_250: 'https://whop.com/checkout/plan_1xfG1n3NIjcKu',
  credits_1000: 'https://whop.com/checkout/plan_mwNasRufHhegN',
} as const;

export function generateDeterministicReferralCode(userId: string, email?: string): string {
  const seed = `${userId || ''}:${(email || '').trim().toLowerCase()}`;
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const suffix = (hash >>> 0).toString(36).toUpperCase().padStart(6, '0').slice(0, 6);
  return `QRM-${suffix}`;
}

export function resolveKalshiReferralUrl(customEnvUrl?: string | null): string {
  const cleaned = typeof customEnvUrl === 'string' ? customEnvUrl.trim() : '';
  if (cleaned && (cleaned.startsWith('https://') || cleaned.startsWith('http://'))) {
    return cleaned;
  }
  return DEFAULT_KALSHI_REFERRAL_URL;
}

export function resolveKalshiPromoCode(customPromoCode?: string | null): string {
  const cleaned = typeof customPromoCode === 'string' ? customPromoCode.trim() : '';
  if (cleaned.length >= 2) {
    return cleaned;
  }
  return DEFAULT_KALSHI_PROMO_CODE;
}

export function buildKalshiReferralTrackingUrl(
  rawUrl?: string | null,
  rawPromoCode?: string | null,
  utmSource = 'quorum'
): string {
  const baseUrl = resolveKalshiReferralUrl(rawUrl);
  const promoCode = resolveKalshiPromoCode(rawPromoCode);
  try {
    const parsed = new URL(baseUrl);
    if (!parsed.searchParams.get('referral') && promoCode) {
      parsed.searchParams.set('referral', promoCode);
    }
    parsed.searchParams.set('promo_code', promoCode);
    parsed.searchParams.set('utm_source', utmSource);
    parsed.searchParams.set('utm_medium', 'referral_cta');
    parsed.searchParams.set('utm_campaign', 'kalshi_bonus');
    return parsed.toString();
  } catch {
    const sep = baseUrl.includes('?') ? '&' : '?';
    return `${baseUrl}${sep}promo_code=${encodeURIComponent(promoCode)}&utm_source=${encodeURIComponent(utmSource)}&utm_medium=referral_cta&utm_campaign=kalshi_bonus`;
  }
}

export interface KalshiReferralClaimResult {
  promoCode: string;
  referralUrl: string;
  trackingUrl: string;
  toastMessage: string;
}

export function buildKalshiReferralClaimAction(
  rawUrl?: string | null,
  rawPromoCode?: string | null,
  utmSource = 'quorum'
): KalshiReferralClaimResult {
  const promoCode = resolveKalshiPromoCode(rawPromoCode);
  const referralUrl = resolveKalshiReferralUrl(rawUrl);
  const trackingUrl = buildKalshiReferralTrackingUrl(referralUrl, promoCode, utmSource);
  return {
    promoCode,
    referralUrl,
    trackingUrl,
    toastMessage: `Copied referral code ${promoCode} to clipboard! Paste it into 'Got a promo code?' on Kalshi sign-up.`,
  };
}

export function resolveDirectStripePaymentLink(
  planId:
    | 'pro'
    | 'quant'
    | 'desk'
    | 'credits_250'
    | 'credits_1000'
    | 'autopilot'
    | 'lifetime'
    | 'ai_credits_500',
  config?: Partial<KalshiReferralAndBillingConfig> | null
): string | null {
  if (!config) return null;
  const candidate =
    planId === 'pro'
      ? config.stripeLinkPro
      : planId === 'quant' || planId === 'autopilot'
        ? config.stripeLinkQuant || config.stripeLinkAutopilot
        : planId === 'desk' || planId === 'lifetime'
          ? config.stripeLinkDesk || config.stripeLinkLifetime
          : planId === 'credits_1000'
            ? config.stripeLinkCredits1000 || config.stripeLinkCredits
            : config.stripeLinkCredits250 || config.stripeLinkCredits;
  const trimmed = typeof candidate === 'string' ? candidate.trim() : '';
  if (trimmed && (trimmed.startsWith('https://') || trimmed.startsWith('http://'))) {
    return trimmed;
  }
  return null;
}

export function resolveRoleForEmail(
  email: string,
  ownerEmailEnv?: string | null,
  requestedRole: SaaSUserRole = 'free'
): CanonicalSaaSRole {
  const cleanEmail = (email || '').trim().toLowerCase();
  const allowedOwners = String(ownerEmailEnv || '')
    .split(',')
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);
  if (cleanEmail && allowedOwners.includes(cleanEmail)) {
    return 'owner';
  }
  return normalizeSaaSRole(requestedRole);
}

export function getMonthlyAiCreditsForRole(role: SaaSUserRole): number {
  switch (normalizeSaaSRole(role)) {
    case 'owner':
    case 'desk':
      return 999999;
    case 'quant':
      return 500;
    case 'pro':
      return 50;
    case 'free':
    default:
      return 0;
  }
}

export type SaaSGatedFeature =
  | 'realtime_2s_polling'
  | 'unblurred_whale_tape'
  | 'unblurred_signals_scanner'
  | 'live_council_votes'
  | 'my_book_5_level_depth'
  | 'backtest_replay'
  | 'discord_webhook_alerts'
  | 'whale_manual_copy'
  | 'live_order_execution'
  | 'bet_with_whale_execution'
  | 'manual_trade_ticket_execution'
  | 'runtime_feature_toggles'
  | 'byok_kalshi_portfolio_sync'
  | 'voice_copilot'
  | 'full_3d_telemetry'
  | 'multi_monitor_terminal'
  | 'team_sync'
  | 'remote_node_setup'
  | 'self_hosted_bot_scripts_download';

export interface SaaSFeatureAccessResult {
  allowed: boolean;
  requiredTier: 'pro' | 'quant' | 'desk';
  requiredTierLabel: string;
  requiredPriceLabel: string;
  lockTitle: string;
  lockMessage: string;
  ctaLabel: string;
}

const PRO_OR_ABOVE_ROLES: ReadonlySet<CanonicalSaaSRole> = new Set([
  'pro',
  'quant',
  'desk',
  'owner',
]);

const QUANT_OR_ABOVE_ROLES: ReadonlySet<CanonicalSaaSRole> = new Set([
  'quant',
  'desk',
  'owner',
]);

const DESK_OR_OWNER_ROLES: ReadonlySet<CanonicalSaaSRole> = new Set([
  'desk',
  'owner',
]);

export function evaluateSaaSFeatureAccess(
  role: SaaSUserRole,
  feature: SaaSGatedFeature
): SaaSFeatureAccessResult {
  const normalizedRole = normalizeSaaSRole(role);
  if (normalizedRole === 'owner') {
    return {
      allowed: true,
      requiredTier: 'pro',
      requiredTierLabel: 'Owner (Master VM)',
      requiredPriceLabel: 'Included',
      lockTitle: '',
      lockMessage: '',
      ctaLabel: '',
    };
  }

  switch (feature) {
    case 'realtime_2s_polling':
    case 'unblurred_whale_tape':
    case 'unblurred_signals_scanner':
    case 'live_council_votes':
    case 'my_book_5_level_depth':
    case 'backtest_replay':
    case 'discord_webhook_alerts':
    case 'whale_manual_copy': {
      const allowed = PRO_OR_ABOVE_ROLES.has(normalizedRole);
      return {
        allowed,
        requiredTier: 'pro',
        requiredTierLabel: 'Pro',
        requiredPriceLabel: '$29/mo',
        lockTitle: 'Live 2s Feeds, Full 6-Agent Council & Whale Tape require Pro ($29/mo)',
        lockMessage:
          'Unlock real-time 2-second 15m crypto polling, signals #1–#5, all 6 Council agents, unblurred 100+ contract Whale tape with manual Copy, and 50 monthly AI Chat Credits.',
        ctaLabel: 'Unlock Real-Time Feed',
      };
    }

    case 'live_order_execution':
    case 'bet_with_whale_execution':
    case 'manual_trade_ticket_execution':
    case 'runtime_feature_toggles':
    case 'byok_kalshi_portfolio_sync':
    case 'voice_copilot':
    case 'full_3d_telemetry': {
      const allowed = QUANT_OR_ABOVE_ROLES.has(normalizedRole);
      return {
        allowed,
        requiredTier: 'quant',
        requiredTierLabel: 'Quant',
        requiredPriceLabel: '$99/mo',
        lockTitle: 'Upgrade to Quant ($99/mo) for Live Execution & Voice Co-Pilot',
        lockMessage:
          'Connect your own BYOK Kalshi API credentials, execute live & Whale Auto-Copy orders, unlock Voice Co-Pilot ($1/day fuse) & Full 3D telemetry, and get 500 monthly AI Chat Credits.',
        ctaLabel: 'Upgrade to Quant ($99/mo)',
      };
    }

    case 'multi_monitor_terminal':
    case 'team_sync':
    case 'remote_node_setup':
    case 'self_hosted_bot_scripts_download': {
      const allowed = DESK_OR_OWNER_ROLES.has(normalizedRole);
      return {
        allowed,
        requiredTier: 'desk',
        requiredTierLabel: 'Desk',
        requiredPriceLabel: '$299/mo',
        lockTitle: 'Institutional Desk ($299/mo) Required for Multi-Monitor, Team Sync & VPS Node',
        lockMessage:
          'Unlock Multi-Monitor Terminal, Team Sync, Remote Node / VPS setup & self-hosted scripts (quorum-bot.service), plus Unlimited AI Chat Credits (BYOK + Server Quota).',
        ctaLabel: 'Upgrade to Desk ($299/mo)',
      };
    }
  }
}

// ---------------------------------------------------------------------------
// Module 5: Manual Trade Ticket Fee, Cost, Payout & Net ROI % Calculator
// Kalshi fee formula: ceil(0.07 * count * P * (1 - P) * 100) cents
// ---------------------------------------------------------------------------
export interface ManualOrderEconomics {
  limitPriceCents: number;
  contractCount: number;
  maxCostCents: number;
  maxCostDollars: number;
  contractCostDollars: number;
  estimatedFeeCents: number;
  estimatedFeeDollars: number;
  totalDebitCents: number;
  totalDebitDollars: number;
  totalOutlayDollars: number;
  maxPayoutCents: number;
  maxPayoutDollars: number;
  netProfitIfWinCents: number;
  netProfitIfWinDollars: number;
  netRoiPct: number;
  violatesPriceBand25to68: boolean;
}

export function calculateManualOrderEconomics(
  limitPriceCents: number,
  contractCount = 1
): ManualOrderEconomics {
  const clampedPrice = Math.max(1, Math.min(99, Math.round(Number(limitPriceCents) || 50)));
  const clampedCount = Math.max(1, Math.min(1000, Math.round(Number(contractCount) || 1)));

  const maxCostCents = clampedPrice * clampedCount;
  const maxCostDollars = Number((maxCostCents / 100).toFixed(2));

  // Kalshi exchange fee formula in cents: ceil(0.07 * count * P * (1 - P) * 100)
  const estimatedFeeCents = calcKalshiFeeCents(clampedPrice, clampedCount);
  const estimatedFeeDollars = Number((estimatedFeeCents / 100).toFixed(2));

  const totalDebitCents = maxCostCents + estimatedFeeCents;
  const totalDebitDollars = Number((totalDebitCents / 100).toFixed(2));

  const maxPayoutCents = 100 * clampedCount;
  const maxPayoutDollars = Number((maxPayoutCents / 100).toFixed(2));

  const netProfitIfWinCents = maxPayoutCents - totalDebitCents;
  const netProfitIfWinDollars = Number((netProfitIfWinCents / 100).toFixed(2));

  const netRoiPct =
    totalDebitCents > 0
      ? Number(((netProfitIfWinCents / totalDebitCents) * 100).toFixed(1))
      : 0;

  const violatesPriceBand25to68 = clampedPrice < 25 || clampedPrice > 68;

  return {
    limitPriceCents: clampedPrice,
    contractCount: clampedCount,
    maxCostCents,
    maxCostDollars,
    contractCostDollars: maxCostDollars,
    estimatedFeeCents,
    estimatedFeeDollars,
    totalDebitCents,
    totalDebitDollars,
    totalOutlayDollars: totalDebitDollars,
    maxPayoutCents,
    maxPayoutDollars,
    netProfitIfWinCents,
    netProfitIfWinDollars,
    netRoiPct,
    violatesPriceBand25to68,
  };
}

// ---------------------------------------------------------------------------
// Module 6: AI Compute Credits & Discord Webhook Helpers
// ---------------------------------------------------------------------------
export interface AiCreditCheckResult {
  canProceed: boolean;
  isByokUnlimited: boolean;
  remainingCreditsBefore: number;
  remainingCreditsAfter: number;
  monthlyCreditsBefore: number;
  monthlyCreditsAfter: number;
  topUpCreditsBefore: number;
  topUpCreditsAfter: number;
  burnedFrom: 'unlimited' | 'monthly' | 'topup' | 'split' | 'none';
  statusBadgeText: string;
  errorReason?: string;
}

export const OUT_OF_AI_CREDITS_MESSAGE =
  'Out of AI Credits — Add 250 Credits ($9) or Switch to Free Local Engine';

export function evaluateAndDeductAiCredit(input: {
  role: SaaSUserRole;
  aiCreditsRemaining: number;
  monthlyAiCreditsRemaining?: number;
  topUpAiCreditsRemaining?: number;
  byokUnlimited: boolean;
  deductCount?: number;
}): AiCreditCheckResult {
  const deduct = Math.max(1, input.deductCount ?? 1);
  const normalizedRole = normalizeSaaSRole(input.role);
  const hasSplitBalances =
    typeof input.monthlyAiCreditsRemaining === 'number' ||
    typeof input.topUpAiCreditsRemaining === 'number';
  const monthlyBefore = Math.max(
    0,
    Math.floor(
      hasSplitBalances ? (input.monthlyAiCreditsRemaining ?? 0) : input.aiCreditsRemaining
    )
  );
  const topUpBefore = Math.max(
    0,
    Math.floor(
      hasSplitBalances
        ? (input.topUpAiCreditsRemaining ??
            Math.max(0, input.aiCreditsRemaining - monthlyBefore))
        : 0
    )
  );
  const totalBefore = hasSplitBalances
    ? monthlyBefore + topUpBefore
    : Math.max(0, Math.floor(input.aiCreditsRemaining));

  if (input.byokUnlimited || normalizedRole === 'owner' || normalizedRole === 'desk') {
    return {
      canProceed: true,
      isByokUnlimited: true,
      remainingCreditsBefore: totalBefore,
      remainingCreditsAfter: totalBefore,
      monthlyCreditsBefore: monthlyBefore,
      monthlyCreditsAfter: monthlyBefore,
      topUpCreditsBefore: topUpBefore,
      topUpCreditsAfter: topUpBefore,
      burnedFrom: 'unlimited',
      statusBadgeText: normalizedRole === 'owner' ? 'OWNER UNLIMITED' : 'BYOK Unlimited',
    };
  }

  if (totalBefore < deduct) {
    return {
      canProceed: false,
      isByokUnlimited: false,
      remainingCreditsBefore: totalBefore,
      remainingCreditsAfter: totalBefore,
      monthlyCreditsBefore: monthlyBefore,
      monthlyCreditsAfter: monthlyBefore,
      topUpCreditsBefore: topUpBefore,
      topUpCreditsAfter: topUpBefore,
      burnedFrom: 'none',
      statusBadgeText: '0 AI Credits Left',
      errorReason: OUT_OF_AI_CREDITS_MESSAGE,
    };
  }

  // Monthly quota burns first -> pay-as-you-go top-up balance burns second
  const burnMonthly = Math.min(monthlyBefore, deduct);
  const burnTopUp = deduct - burnMonthly;
  const monthlyAfter = Math.max(0, monthlyBefore - burnMonthly);
  const topUpAfter = Math.max(0, topUpBefore - burnTopUp);
  const totalAfter = monthlyAfter + topUpAfter;
  const burnedFrom =
    burnMonthly > 0 && burnTopUp > 0 ? 'split' : burnMonthly > 0 ? 'monthly' : 'topup';

  return {
    canProceed: true,
    isByokUnlimited: false,
    remainingCreditsBefore: totalBefore,
    remainingCreditsAfter: totalAfter,
    monthlyCreditsBefore: monthlyBefore,
    monthlyCreditsAfter: monthlyAfter,
    topUpCreditsBefore: topUpBefore,
    topUpCreditsAfter: topUpAfter,
    burnedFrom,
    statusBadgeText: `${totalAfter.toLocaleString('en-US')} AI Credits`,
  };
}

export function validateDiscordWebhookUrl(url: string): {
  valid: boolean;
  sanitizedUrl: string;
  maskedUrl: string;
  error?: string;
} {
  const trimmed = (url || '').trim();
  if (!trimmed) {
    return {
      valid: false,
      sanitizedUrl: '',
      maskedUrl: 'Unconfigured',
      error: 'Please enter a Discord Webhook URL.',
    };
  }
  const isDiscordHttps =
    trimmed.startsWith('https://discord.com/api/webhooks/') ||
    trimmed.startsWith('https://discordapp.com/api/webhooks/');
  if (!isDiscordHttps) {
    return {
      valid: false,
      sanitizedUrl: '',
      maskedUrl: 'Invalid URL',
      error:
        'Webhook URL must start with https://discord.com/api/webhooks/ or https://discordapp.com/api/webhooks/',
    };
  }
  const tail = trimmed.slice(-6);
  return {
    valid: true,
    sanitizedUrl: trimmed,
    maskedUrl: `https://discord.com/api/webhooks/...${tail}`,
  };
}

export function buildDiscordWebhookAlertEmbed(input: {
  channelLabel?: string;
  alertType: 'whale_print' | 'council_signal' | 'trade_fill';
  ticker?: string;
  side?: 'YES' | 'NO';
  priceCents?: number;
  contracts?: number;
  edgeCents?: number;
  pnlDollars?: number;
}) {
  const ticker = input.ticker || 'KXBTC15M-26NOV04';
  const side = input.side || 'YES';
  const price = input.priceCents ?? 68;
  const contracts = input.contracts ?? 140;
  const edge = input.edgeCents ?? 8.4;

  if (input.alertType === 'whale_print') {
    return {
      username: 'QUORUM · Whale Radar',
      embeds: [
        {
          title: `🐋 WHALE PRINT DETECTED: ${contracts}x ${side} on ${ticker} @ ${price}¢`,
          description: `Institutional sweep (>= 100 contracts) printed on Kalshi 15m crypto orderbook. Claimed Council Edge: +${edge.toFixed(1)}¢.`,
          color: 0x00f59b,
          timestamp: new Date().toISOString(),
          footer: {
            text: 'QUORUM v3.4 · Non-Custodial Analytics Alert',
          },
        },
      ],
    };
  }

  if (input.alertType === 'council_signal') {
    return {
      username: 'QUORUM · The Council',
      embeds: [
        {
          title: `⚖️ COUNCIL APPROVED SIGNAL: ${ticker} ${side} @ ${price}¢`,
          description: `Quorum 5 YES - 1 NO (CHAIR MOGGY: APPROVED) · Post-Fee Edge: +${edge.toFixed(1)}¢ · Top-3 Override Active.`,
          color: 0xa855f7,
          timestamp: new Date().toISOString(),
          footer: {
            text: 'QUORUM v3.4 · Non-Custodial Signal Alert',
          },
        },
      ],
    };
  }

  const pnl = input.pnlDollars ?? 14.2;
  return {
    username: 'QUORUM · Execution Receipt',
    embeds: [
      {
        title: `${pnl >= 0 ? '🟢 WIN SETTLEMENT' : '🔴 LOSS SETTLEMENT'}: ${ticker} (${pnl >= 0 ? '+' : '-'}$${Math.abs(pnl).toFixed(2)})`,
        description: `Settled ${contracts}x ${side} @ ${price}¢ on self-directed BYOK Kalshi account.`,
        color: pnl >= 0 ? 0x00f59b : 0xff3b5c,
        timestamp: new Date().toISOString(),
        footer: {
          text: 'QUORUM v3.4 · Self-Directed BYOK Fill Receipt',
        },
      },
    ],
  };
}
