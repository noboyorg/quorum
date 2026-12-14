// ---------------------------------------------------------------------------
// QUORUM Commercial Multi-Tenant SaaS Engine
// Pure, deterministic business logic for:
//  - Module 1: Multi-Tenant Auth, Roles (owner, explorer, pro, autopilot, lifetime) & Rate Limiting
//  - Module 2: 4-Tier Stripe Subscription Paywall, Checkout & Webhook Verification
//  - Module 3: Granular Feature Locks Across All 18 Sidebar Views
//  - Module 4: AES-256-GCM BYOK Credential Vault Encryption & Key Masking
//  - Module 5: Runtime Feature Toggles & Manual Trade Ticket Fee/ROI Calculator
//  - Module 6: AI Compute Credits, Kalshi Affiliate Funnel & Discord Webhooks
//  - Module 7: CFTC / Non-CTA Software Disclaimers & Pre-Launch Compliance
// ---------------------------------------------------------------------------
import { calcKalshiFeeCents } from '../utils/kalshiMath';

export type SaaSUserRole = 'owner' | 'explorer' | 'pro' | 'autopilot' | 'lifetime';
export type UserTier = SaaSUserRole;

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
  subscriptionStatus: 'active' | 'free' | 'canceled' | 'past_due' | 'lifetime';
  currentPeriodEnd?: string;
  aiCreditsRemaining: number;
  aiCreditsMonthlyQuota: number;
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
}

export interface SaaSPricingTierSpec {
  id: Exclude<SaaSUserRole, 'owner'>;
  name: string;
  tagline: string;
  priceDisplay: string;
  priceAmountUsd: number;
  billingPeriod: 'month' | 'once' | 'free';
  stripePriceEnvVar: string;
  defaultStripePriceId: string;
  monthlyAiCredits: number;
  badgeText?: string;
  accentHex: string;
  features: string[];
}

export const SAAS_PRICING_TIERS: SaaSPricingTierSpec[] = [
  {
    id: 'explorer',
    name: 'Free',
    tagline: 'Delayed Market Preview & 3D Visualizer',
    priceDisplay: '$0 / mo',
    priceAmountUsd: 0,
    billingPeriod: 'free',
    stripePriceEnvVar: '',
    defaultStripePriceId: 'price_free_0_monthly',
    monthlyAiCredits: 25,
    accentHex: '#A78BFA',
    features: [
      '15-minute delayed market snapshot',
      '3D Agent Hub visualizer (Spaceship & Orbital Radar)',
      'Public leaderboard stats & settled accuracy (WHO CALLED IT?)',
      '25 starter AI Chat & Search Grounding preview credits',
    ],
  },
  {
    id: 'pro',
    name: 'Pro',
    tagline: 'Real-Time 2s Crypto Feeds, Whale Tape & 6-Agent Council',
    priceDisplay: '$29 / mo',
    priceAmountUsd: 29,
    billingPeriod: 'month',
    stripePriceEnvVar: 'STRIPE_PRICE_PRO',
    defaultStripePriceId: 'price_pro_29_monthly',
    monthlyAiCredits: 150,
    badgeText: 'POPULAR FOR ANALYSTS',
    accentHex: '#22D3EE',
    features: [
      'Real-time 2-second polling of 15-minute crypto markets (KXBTC15M, KXETH15M, KXSOL15M, KXDOGE15M, KXXRP15M)',
      'Live Whale Alert tape (100+ contract prints unblurred)',
      'Live Orderbook Imbalance Signals & EV Scatter Plot',
      'Full 6-Agent Council vote table (QUANT, GREED, RISK, FOMO, PANIC, DOUBT)',
      'My Book 5-level depth, Backtest replay & Discord whale alerts',
    ],
  },
  {
    id: 'autopilot',
    name: 'Quant',
    tagline: 'Live BYOK Kalshi Execution, 1-Click Whale Copy & Manual Ticket',
    priceDisplay: '$99 / mo',
    priceAmountUsd: 99,
    billingPeriod: 'month',
    stripePriceEnvVar: 'STRIPE_PRICE_QUANT',
    defaultStripePriceId: 'price_quant_99_monthly',
    monthlyAiCredits: 500,
    badgeText: 'MOST POPULAR · LIVE TRADING',
    accentHex: '#00F59B',
    features: [
      'Everything in Pro PLUS Bring-Your-Own-Key (BYOK) Kalshi live order execution',
      '1-click BET WITH WHALE & Execute Signal Buy',
      'Interactive Manual Trade Ticket & Runtime Feature Toggles (Disable Council / Manual-Only Mode)',
      'v3.4 Weighted Council Strategy Presets & Multi-Monitor layouts',
      '500 monthly AI Chat & Google Search Grounding credits',
    ],
  },
  {
    id: 'lifetime',
    name: 'Desk',
    tagline: 'Institutional Priority Desk, 2,000 Monthly Credits & Self-Hosted Scripts',
    priceDisplay: '$299 / mo',
    priceAmountUsd: 299,
    billingPeriod: 'month',
    stripePriceEnvVar: 'STRIPE_PRICE_DESK',
    defaultStripePriceId: 'price_desk_299_monthly',
    monthlyAiCredits: 2000,
    badgeText: 'INSTITUTIONAL · DESK',
    accentHex: '#F59E0B',
    features: [
      'Full Quant Desk access · monthly or annual (-20%) billing, cancel anytime',
      '2,000 monthly AI Chat & Search Grounding credits (or BYOK Unlimited)',
      'Priority execution queue & low-latency Council routing',
      'Downloadable self-hosted bot scripts (live_trader.py, botctl.py)',
    ],
  },
];

export const DEFAULT_KALSHI_REFERRAL_URL =
  'https://kalshi.com/sign-up/?referral=krypt-negri-runs';

export const DEFAULT_KALSHI_PROMO_CODE = 'KRYPTNEGRI';

export const KALSHI_REFERRAL_CONFIG_STORAGE_KEY =
  'krypt_kalshi_referral_billing_config_v1';

export interface KalshiReferralAndBillingConfig {
  kalshiReferralUrl: string;
  kalshiPromoCode: string;
  stripeLinkPro: string;
  stripeLinkAutopilot: string;
  stripeLinkLifetime: string;
  stripeLinkCredits: string;
  stripePortalUrl: string;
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
  planId: 'pro' | 'autopilot' | 'lifetime' | 'ai_credits_500',
  config?: Partial<KalshiReferralAndBillingConfig> | null
): string | null {
  if (!config) return null;
  const candidate =
    planId === 'pro'
      ? config.stripeLinkPro
      : planId === 'autopilot'
        ? config.stripeLinkAutopilot
        : planId === 'lifetime'
          ? config.stripeLinkLifetime
          : config.stripeLinkCredits;
  const trimmed = typeof candidate === 'string' ? candidate.trim() : '';
  if (trimmed && (trimmed.startsWith('https://') || trimmed.startsWith('http://'))) {
    return trimmed;
  }
  return null;
}


export function resolveRoleForEmail(
  email: string,
  ownerEmailEnv?: string | null,
  requestedRole: SaaSUserRole = 'explorer'
): SaaSUserRole {
  const cleanEmail = (email || '').trim().toLowerCase();
  const cleanOwner = (ownerEmailEnv || '').trim().toLowerCase();
  if (cleanEmail && cleanOwner && cleanEmail === cleanOwner) {
    return 'owner';
  }
  return requestedRole;
}

export function getMonthlyAiCreditsForRole(role: SaaSUserRole): number {
  switch (role) {
    case 'owner':
      return 999999;
    case 'lifetime':
      return 2000;
    case 'autopilot':
      return 500;
    case 'pro':
      return 150;
    case 'explorer':
    default:
      return 25;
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
  | 'live_order_execution'
  | 'bet_with_whale_execution'
  | 'manual_trade_ticket_execution'
  | 'runtime_feature_toggles'
  | 'byok_kalshi_portfolio_sync'
  | 'self_hosted_bot_scripts_download';

export interface SaaSFeatureAccessResult {
  allowed: boolean;
  requiredTier: 'pro' | 'autopilot' | 'lifetime';
  requiredTierLabel: string;
  requiredPriceLabel: string;
  lockTitle: string;
  lockMessage: string;
  ctaLabel: string;
}

const PRO_OR_ABOVE_ROLES: ReadonlySet<SaaSUserRole> = new Set([
  'pro',
  'autopilot',
  'lifetime',
  'owner',
]);

const AUTOPILOT_OR_ABOVE_ROLES: ReadonlySet<SaaSUserRole> = new Set([
  'autopilot',
  'lifetime',
  'owner',
]);

const LIFETIME_OR_OWNER_ROLES: ReadonlySet<SaaSUserRole> = new Set([
  'lifetime',
  'owner',
]);

export function evaluateSaaSFeatureAccess(
  role: SaaSUserRole,
  feature: SaaSGatedFeature
): SaaSFeatureAccessResult {
  if (role === 'owner') {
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
    case 'discord_webhook_alerts': {
      const allowed = PRO_OR_ABOVE_ROLES.has(role);
      return {
        allowed,
        requiredTier: 'pro',
        requiredTierLabel: 'Pro',
        requiredPriceLabel: '$29/mo',
        lockTitle: 'Live 100+ Contract Whale Tape & Orderbook Signals require Pro ($29/mo)',
        lockMessage:
          'Unlock real-time 2-second 15m crypto polling, unblurred 100+ contract Whale Alert prints, live Orderbook Imbalance Signals, 6-Agent Council vote table, and Discord webhook alerts.',
        ctaLabel: 'Unlock Real-Time Feed',
      };
    }

    case 'live_order_execution':
    case 'bet_with_whale_execution':
    case 'manual_trade_ticket_execution':
    case 'runtime_feature_toggles':
    case 'byok_kalshi_portfolio_sync': {
      const allowed = AUTOPILOT_OR_ABOVE_ROLES.has(role);
      return {
        allowed,
        requiredTier: 'autopilot',
        requiredTierLabel: 'Quant',
        requiredPriceLabel: '$99/mo',
        lockTitle: 'Upgrade to Quant ($99/mo) to Execute Live Orders',
        lockMessage:
          'Connect your own BYOK Kalshi API credentials, execute 1-click BET WITH WHALE & Signal orders, use the Manual Trade Ticket, and control live Runtime Feature Toggles.',
        ctaLabel: 'Upgrade to Quant ($99/mo)',
      };
    }

    case 'self_hosted_bot_scripts_download': {
      const allowed = LIFETIME_OR_OWNER_ROLES.has(role);
      return {
        allowed,
        requiredTier: 'lifetime',
        requiredTierLabel: 'Desk',
        requiredPriceLabel: '$299/mo',
        lockTitle: 'Self-Hosted Bot Scripts Require Desk ($299/mo)',
        lockMessage:
          'Unlock full Quant Desk access, 2,000 monthly AI credits, and downloadable Python execution scripts (monthly or annual -20%, cancel anytime).',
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
  statusBadgeText: string;
  errorReason?: string;
}

export function evaluateAndDeductAiCredit(input: {
  role: SaaSUserRole;
  aiCreditsRemaining: number;
  byokUnlimited: boolean;
  deductCount?: number;
}): AiCreditCheckResult {
  const deduct = input.deductCount ?? 1;
  if (input.byokUnlimited || input.role === 'owner') {
    return {
      canProceed: true,
      isByokUnlimited: true,
      remainingCreditsBefore: input.aiCreditsRemaining,
      remainingCreditsAfter: input.aiCreditsRemaining,
      statusBadgeText: input.role === 'owner' ? 'OWNER UNLIMITED' : 'BYOK Unlimited',
    };
  }

  if (input.aiCreditsRemaining < deduct) {
    return {
      canProceed: false,
      isByokUnlimited: false,
      remainingCreditsBefore: input.aiCreditsRemaining,
      remainingCreditsAfter: input.aiCreditsRemaining,
      statusBadgeText: '0 AI Credits Left',
      errorReason:
        'Monthly AI Compute Credits exhausted. Top up 500 credits for $10 or save your own General AI Key in API Keys for BYOK Unlimited.',
    };
  }

  const after = Math.max(0, input.aiCreditsRemaining - deduct);
  return {
    canProceed: true,
    isByokUnlimited: false,
    remainingCreditsBefore: input.aiCreditsRemaining,
    remainingCreditsAfter: after,
    statusBadgeText: `${after.toLocaleString('en-US')} AI Credits`,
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
            text: 'QUORUM v1.4 · Non-Custodial Analytics Alert',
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
            text: 'QUORUM v1.4 · Non-Custodial Signal Alert',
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
          text: 'QUORUM v1.4 · Self-Directed BYOK Fill Receipt',
        },
      },
    ],
  };
}
