// ---------------------------------------------------------------------------
// Single Source-of-Truth Subscription Tier Entitlements & View Gate Helper
//
// Experience Mode (beginner / medium / advanced) ONLY controls layout density
// and tab visibility — it NEVER grants access to a tab or feature above the
// user's verified subscription tier.
// ---------------------------------------------------------------------------

export type SubscriptionTier = 'free' | 'pro' | 'quant' | 'desk';
export type EntitlementExperienceMode = 'beginner' | 'medium' | 'advanced';

export const VERIFIED_OWNER_EMAILS = [
  'shotell67@gmail.com',
  'nasivemm@gmail.com',
] as const;

export const TIER_RANK: Record<SubscriptionTier, number> = {
  free: 0,
  pro: 1,
  quant: 2,
  desk: 3,
};

export interface TierMetadata {
  id: SubscriptionTier;
  label: string;
  badgeLabel: string;
  priceLabel: string;
  monthlyAiCreditsLabel: string;
  shortTagline: string;
  highlights: string[];
}

export const TIER_METADATA: Record<SubscriptionTier, TierMetadata> = {
  free: {
    id: 'free',
    label: 'Free',
    badgeLabel: 'FREE',
    priceLabel: '$0/mo',
    monthlyAiCreditsLabel: '0 AI Credits (Local Rule Engine)',
    shortTagline: 'Starter Sandbox · Delayed 15m Preview & 3D Visualizer',
    highlights: [
      '15-minute delayed market snapshot & Paper Sim',
      '3D Agent Hub visualizer (Spaceship & Orbit)',
      'Signals #1–#2 preview & settled accuracy (WHO CALLED IT?)',
      'Local Rule Engine, Positions, History, Logs & Settings',
    ],
  },
  pro: {
    id: 'pro',
    label: 'Pro',
    badgeLabel: 'PRO',
    priceLabel: '$29/mo',
    monthlyAiCreditsLabel: '50 AI Credits/mo',
    shortTagline: 'Real-Time 2s Crypto Feeds, Whale Tape & 6-Agent Council',
    highlights: [
      'Real-time 2-second polling of 15-minute crypto markets',
      'Live Whale Alert tape (100+ contract prints) + manual Copy',
      'Full Signals #1–#5 scanner & 6-Agent Council vote table',
      'My Book 5-level depth, Backtest replay & Discord webhooks',
      '50 monthly AI Chat & Search Grounding credits',
    ],
  },
  quant: {
    id: 'quant',
    label: 'Quant',
    badgeLabel: 'QUANT',
    priceLabel: '$99/mo',
    monthlyAiCreditsLabel: '500 AI Credits/mo',
    shortTagline: 'Live BYOK Kalshi Execution, Whale Auto-Copy & Voice Co-Pilot',
    highlights: [
      'Everything in Pro plus API Keys (Live Kalshi BYOK)',
      'Live Trade execution, Whale Auto-Copy & 1-click Signal Buy',
      'Voice Co-Pilot (with $1/day spend fuse) & Full 3D telemetry',
      'Runtime Feature Toggles (Disable Council / Manual-Only)',
      '500 monthly AI Chat & Search Grounding credits',
    ],
  },
  desk: {
    id: 'desk',
    label: 'Desk',
    badgeLabel: 'DESK',
    priceLabel: '$299/mo',
    monthlyAiCreditsLabel: 'Unlimited AI Credits',
    shortTagline: 'Institutional Multi-Monitor, Team Sync, Remote Node & Scripts',
    highlights: [
      'Everything in Quant with Unlimited AI Chat credits',
      'Multi-Monitor Terminal workspace',
      'Live Team Sync collaborative workspaces',
      'Remote Node / VPS setup & self-hosted scripts (quorum-bot.service)',
    ],
  },
};

export function isVerifiedOwnerEmail(
  email?: string | null,
  emailVerified = true
): boolean {
  if (!emailVerified) return false;
  const clean = typeof email === 'string' ? email.normalize('NFKC').trim().toLowerCase() : '';
  if (!clean) return false;
  return (VERIFIED_OWNER_EMAILS as readonly string[]).includes(clean);
}

/**
 * Resolves a user's effective SubscriptionTier from role + verified email.
 * Verified owners automatically resolve to `desk`.
 * Unknown or unverified roles fail closed to `free`.
 */
export function resolveSubscriptionTier(
  role?: string | null,
  email?: string | null,
  emailVerified = true
): SubscriptionTier {
  if (isVerifiedOwnerEmail(email, emailVerified)) {
    return 'desk';
  }
  const clean = typeof role === 'string' ? role.trim().toLowerCase() : '';
  if (clean === 'owner' || clean === 'desk' || clean === 'lifetime') {
    return 'desk';
  }
  if (clean === 'quant' || clean === 'autopilot') {
    return 'quant';
  }
  if (clean === 'pro') {
    return 'pro';
  }
  return 'free';
}

export function hasTierAtLeast(
  userTier: SubscriptionTier,
  requiredTier: SubscriptionTier
): boolean {
  return TIER_RANK[userTier] >= TIER_RANK[requiredTier];
}

/**
 * Canonical minimum tier required for every application view / tab.
 */
export const VIEW_REQUIRED_TIER: Readonly<Record<string, SubscriptionTier>> = {
  // FREE — Starter Sandbox
  Dashboard: 'free',
  Signals: 'free', // Signals #1–#2 preview on Free; #3–#5 gated inside SignalsView
  'Agent Hub': 'free', // Spaceship & Orbit 3D visualizer
  Settings: 'free',
  'Legal & Trust': 'free',
  Privacy: 'free',
  Logs: 'free',
  History: 'free',
  Positions: 'free',
  Profiles: 'free',
  Guide: 'free',
  'AI Agents': 'free', // Local Rule Engine included on Free
  'Control Center': 'free',
  Ledger: 'free',
  Profit: 'free',
  Strategies: 'free',
  'Live Chat': 'free',

  // PRO — $29/mo
  'Whale Alert': 'pro',
  'My Book': 'pro',
  Backtest: 'pro',
  Discord: 'pro',

  // QUANT — $99/mo
  'API Keys': 'quant',
  Terminal: 'quant',
  Perpetuals: 'quant',

  // DESK — $299/mo
  'Multi-Monitor': 'desk',
  'Team Sync': 'desk',
  Remote: 'desk',
  Scripts: 'desk',
};

export type EntitlementFeature =
  | 'paper_sim_dashboard'
  | 'signals_preview_top_2'
  | 'agent_hub_3d_visualizer'
  | 'local_rule_engine'
  | 'realtime_2s_polling'
  | 'whale_manual_copy'
  | 'full_signals_and_council'
  | 'my_book_5_level_depth'
  | 'backtest_replay'
  | 'discord_webhook_alerts'
  | 'live_kalshi_byok'
  | 'live_trade_execution'
  | 'whale_auto_copy'
  | 'voice_copilot'
  | 'runtime_feature_toggles'
  | 'full_3d_telemetry'
  | 'multi_monitor_terminal'
  | 'team_sync'
  | 'remote_node_setup'
  | 'self_hosted_bot_scripts_download'
  | 'unlimited_ai_credits';

export const FEATURE_REQUIRED_TIER: Readonly<Record<EntitlementFeature, SubscriptionTier>> = {
  paper_sim_dashboard: 'free',
  signals_preview_top_2: 'free',
  agent_hub_3d_visualizer: 'free',
  local_rule_engine: 'free',

  realtime_2s_polling: 'pro',
  whale_manual_copy: 'pro',
  full_signals_and_council: 'pro',
  my_book_5_level_depth: 'pro',
  backtest_replay: 'pro',
  discord_webhook_alerts: 'pro',

  live_kalshi_byok: 'quant',
  live_trade_execution: 'quant',
  whale_auto_copy: 'quant',
  voice_copilot: 'quant',
  runtime_feature_toggles: 'quant',
  full_3d_telemetry: 'quant',

  multi_monitor_terminal: 'desk',
  team_sync: 'desk',
  remote_node_setup: 'desk',
  self_hosted_bot_scripts_download: 'desk',
  unlimited_ai_credits: 'desk',
};

export function getRequiredTierForView(view: string): SubscriptionTier {
  return VIEW_REQUIRED_TIER[view] ?? 'desk';
}

export function getRequiredTierForFeature(feature: EntitlementFeature): SubscriptionTier {
  return FEATURE_REQUIRED_TIER[feature];
}

export interface TierAccessDecision {
  allowed: boolean;
  userTier: SubscriptionTier;
  requiredTier: SubscriptionTier;
  requiredTierMeta: TierMetadata;
  reason: string;
  ctaLabel: string;
}

/**
 * Checks whether a user can access a view.
 * `experienceMode` is accepted for call-site clarity but deliberately IGNORED
 * so switching Beginner / Medium / Advanced can NEVER bypass tier locks.
 */
export function evaluateViewEntitlement(
  view: string,
  role?: string | null,
  email?: string | null,
  _experienceMode?: EntitlementExperienceMode,
  emailVerified = true
): TierAccessDecision {
  const userTier = resolveSubscriptionTier(role, email, emailVerified);
  const requiredTier = getRequiredTierForView(view);
  const requiredTierMeta = TIER_METADATA[requiredTier];
  const allowed = hasTierAtLeast(userTier, requiredTier);
  return {
    allowed,
    userTier,
    requiredTier,
    requiredTierMeta,
    reason: allowed
      ? ''
      : `${view} requires the ${requiredTierMeta.label} plan (${requiredTierMeta.priceLabel}). Your current plan is ${TIER_METADATA[userTier].label}.`,
    ctaLabel: allowed ? '' : `Upgrade to ${requiredTierMeta.label}`,
  };
}

/**
 * Checks whether a user can access a feature capability.
 * `experienceMode` is deliberately IGNORED — entitlements strictly depend on
 * the user's verified subscription tier.
 */
export function evaluateFeatureEntitlement(
  feature: EntitlementFeature,
  role?: string | null,
  email?: string | null,
  _experienceMode?: EntitlementExperienceMode,
  emailVerified = true
): TierAccessDecision {
  const userTier = resolveSubscriptionTier(role, email, emailVerified);
  const requiredTier = getRequiredTierForFeature(feature);
  const requiredTierMeta = TIER_METADATA[requiredTier];
  const allowed = hasTierAtLeast(userTier, requiredTier);
  return {
    allowed,
    userTier,
    requiredTier,
    requiredTierMeta,
    reason: allowed
      ? ''
      : `This feature requires the ${requiredTierMeta.label} plan (${requiredTierMeta.priceLabel}). Your current plan is ${TIER_METADATA[userTier].label}.`,
    ctaLabel: allowed ? '' : `Upgrade to ${requiredTierMeta.label}`,
  };
}

/**
 * Returns whether a tab should be visible in Beginner mode.
 * Desk & Quant-only tabs are hidden by default in Beginner mode and only
 * revealed (still locked with upgrade badges) in Medium / Advanced modes.
 */
export function isViewHiddenInBeginnerMode(view: string): boolean {
  const req = getRequiredTierForView(view);
  return req === 'quant' || req === 'desk';
}
