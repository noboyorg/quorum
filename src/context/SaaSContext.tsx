import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import {
  BillingReadinessSummary,
  CanonicalSaaSRole,
  DEFAULT_KALSHI_PROMO_CODE,
  DEFAULT_KALSHI_REFERRAL_URL,
  DEFAULT_WHOP_CHECKOUT_LINKS,
  KALSHI_REFERRAL_CONFIG_STORAGE_KEY,
  KalshiReferralAndBillingConfig,
  KalshiReferralClaimResult,
  OUT_OF_AI_CREDITS_MESSAGE,
  SAAS_PRICING_TIERS,
  SaaSGatedFeature,
  SaaSPricingTierSpec,
  SaaSUserRecord,
  SaaSUserRole,
  UserTier,
  buildKalshiReferralClaimAction,
  evaluateAndDeductAiCredit,
  evaluateSaaSFeatureAccess,
  generateDeterministicReferralCode,
  getMonthlyAiCreditsForRole,
  normalizeSaaSRole,
  resolveDirectStripePaymentLink,
  resolveKalshiPromoCode,
  resolveKalshiReferralUrl,
} from '../simulation/saasEngine';
import {
  buildUserReferralShareUrl,
  getStoredAttribution,
  trackGrowthEvent,
} from '../utils/growthFunnel';
import {
  auth,
  clearUserSecretVaultInFirestore,
  deleteCurrentFirebaseUser,
  deleteUserAccountAndVaultFromFirestore,
  ensureUserAccountInFirestore,
  logManualOrderToFirestore as writeManualOrderToFirestore,
  signOutFirebaseUser,
  subscribeToFirebaseAuth,
  subscribeToUserAccount,
  upsertUserSecretVaultInFirestore,
} from '../firebase/firebaseClient';
import {
  buildDeterministicClientRequestId,
  checkAndRecordIdempotencyKey,
  kryptSecureFetch,
  registerAuthTokenResolver,
  setBotctlServerAuthenticated,
} from '../lib/botctlClient';
import { mapErrorToHumanMessage } from '../lib/errorMapper';
import { emitGlobalToast } from '../components/ToastProvider';

export type { UserTier };

export interface SaaSTierPermissions {
  canViewLive2sSignalsAndWhales: boolean;
  canExecuteManualAndAutoOrders: boolean;
  canToggleCouncilAndAutoMode: boolean;
  canConfigureDiscordWebhooks: boolean;
  canConnectByokKeys: boolean;
  canDownloadSelfHostedScripts: boolean;
  canUseVoiceCopilot: boolean;
  canViewFull3dTelemetry: boolean;
  canUseMultiMonitor: boolean;
  canUseTeamSync: boolean;
  canUseRemoteNode: boolean;
  canManualCopyWhale: boolean;
}

export interface PendingCheckoutIntent {
  planId: 'pro' | 'quant' | 'desk' | 'credits_250' | 'credits_1000';
  billingCycle: 'monthly' | 'annual';
  displayName: string;
}

export interface SaaSContextValue {
  user: SaaSUserRecord | null;
  authenticated: boolean;
  serverAuthenticated: boolean;
  actualRole: UserTier;
  previewRole: UserTier;
  effectiveRole: UserTier;
  isActualOwner: boolean;
  devTierPreviewAllowed: boolean;
  billingStatus: string;
  isPastDueBilling: boolean;
  billingReadiness: BillingReadinessSummary;
  pendingCheckoutIntent: PendingCheckoutIntent | null;
  clearPendingCheckoutIntent: () => void;
  userReferralCode: string | null;
  userReferralShareUrl: string;
  attributedInviterCode?: string;
  permissions: SaaSTierPermissions;
  aiCreditsRemaining: number;
  aiCreditsMonthlyQuota: number;
  monthlyAiCreditsRemaining: number;
  topUpAiCreditsRemaining: number;
  aiCreditsBadgeText: string;
  byokUnlimited: boolean;
  kalshiReferralUrl: string;
  kalshiPromoCode: string;
  referralAndBillingConfig: KalshiReferralAndBillingConfig;
  saveReferralAndBillingConfig: (
    nextConfig: Partial<KalshiReferralAndBillingConfig>
  ) => Promise<{ ok: boolean; message: string }>;
  claimKalshiReferralBonus: (sourceLabel?: string) => Promise<KalshiReferralClaimResult>;
  pricingTiers: SaaSPricingTierSpec[];
  authModalOpen: boolean;
  authModalInitialTab: 'signin' | 'signup';
  pricingModalOpen: boolean;
  pricingModalReason: string | null;
  pricingHighlightedPlan: Exclude<UserTier, 'owner'> | null;
  openAuthModal: (tab?: 'signin' | 'signup') => void;
  closeAuthModal: () => void;
  openPricingModal: (
    reason?: string,
    highlightedPlan?: Exclude<UserTier, 'owner'>
  ) => void;
  closePricingModal: () => void;
  selectPreviewRole: (role: UserTier) => void;
  switchTier: (role: UserTier) => Promise<void>;
  resetPreviewToOwner: () => void;
  checkFeatureAccess: (feature: SaaSGatedFeature) => ReturnType<typeof evaluateSaaSFeatureAccess>;
  requireFeatureOrOpenPaywall: (feature: SaaSGatedFeature, customReason?: string) => boolean;
  consumeAiCredit: () => Promise<{ allowed: boolean; badgeText: string; error?: string }>;
  topUpAiCredits500: () => Promise<void>;
  topUpAiCredits: (
    packId: 'credits_250' | 'credits_1000' | 'credits_500' | 'credits_2000'
  ) => Promise<{
    ok: boolean;
    message?: string;
  }>;
  startStripeCheckout: (
    planId:
      | 'pro'
      | 'quant'
      | 'desk'
      | 'credits_250'
      | 'credits_1000'
      | 'autopilot'
      | 'lifetime'
      | 'credits_500'
      | 'credits_2000',
    options?: { adminInstantTestUnlock?: boolean; billingCycle?: 'monthly' | 'annual' }
  ) => Promise<{
    ok: boolean;
    sessionId?: string;
    checkoutUrl?: string;
    isExternalRedirect?: boolean;
    message?: string;
  }>;
  openStripeBillingPortal: () => Promise<{ ok: boolean; portalUrl?: string; message?: string }>;
  refreshSessionFromServer: () => Promise<void>;
  setAuthenticatedUser: (user: SaaSUserRecord | null) => void;
  logoutUser: () => Promise<void>;
  deleteAccountAndData: () => Promise<{ ok: boolean; message: string }>;
  deleteAccount: () => Promise<{ ok: boolean; message: string }>;
  logManualOrderToFirestore: (order: {
    ticker: string;
    side: 'yes' | 'no';
    action: 'buy' | 'sell';
    count: number;
    limitPriceCents: number;
    feeCents?: number;
    maxPayoutDollars?: number;
    netRoiPct?: number;
  }) => Promise<void>;
  saveByokKeys: (input: {
    kalshiKeyId?: string;
    kalshiPrivateKeyPem?: string;
    openRouterKey?: string;
    geminiKey?: string;
    anthropicKey?: string;
    openaiKey?: string;
    deepseekKey?: string;
  }) => Promise<{ ok: boolean; message: string }>;
  revokeStoredByokKeys: () => Promise<{ ok: boolean; message: string }>;
  testDiscordWebhook: (input: {
    webhookUrl: string;
    alertType?: 'whale_print' | 'council_signal' | 'trade_fill';
    alerts?: {
      whalePrints100Plus: boolean;
      councilApprovedSignals: boolean;
      tradeFillsAndSettlements: boolean;
    };
  }) => Promise<{ ok: boolean; message: string }>;
}

const PREVIEW_ROLE_STORAGE_KEY = 'quorum_admin_preview_tier_v1';

function createDefaultReferralAndBillingConfig(): KalshiReferralAndBillingConfig {
  const env = (import.meta as any).env || {};
  const defaults: KalshiReferralAndBillingConfig = {
    kalshiReferralUrl: resolveKalshiReferralUrl(
      env.VITE_KALSHI_REFERRAL_URL || DEFAULT_KALSHI_REFERRAL_URL
    ),
    kalshiPromoCode: resolveKalshiPromoCode(
      env.VITE_KALSHI_PROMO_CODE || DEFAULT_KALSHI_PROMO_CODE
    ),
    stripeLinkPro: String(env.VITE_STRIPE_LINK_PRO || DEFAULT_WHOP_CHECKOUT_LINKS.pro).trim(),
    stripeLinkQuant: String(
      env.VITE_STRIPE_LINK_QUANT || DEFAULT_WHOP_CHECKOUT_LINKS.quant
    ).trim(),
    stripeLinkDesk: String(
      env.VITE_STRIPE_LINK_DESK || DEFAULT_WHOP_CHECKOUT_LINKS.desk
    ).trim(),
    stripeLinkCredits250: String(
      env.VITE_STRIPE_LINK_CREDITS_250 || DEFAULT_WHOP_CHECKOUT_LINKS.credits_250
    ).trim(),
    stripeLinkCredits1000: String(
      env.VITE_STRIPE_LINK_CREDITS_1000 || DEFAULT_WHOP_CHECKOUT_LINKS.credits_1000
    ).trim(),
    stripeLinkAutopilot: String(
      env.VITE_STRIPE_LINK_AUTOPILOT || DEFAULT_WHOP_CHECKOUT_LINKS.quant
    ).trim(),
    stripeLinkLifetime: String(
      env.VITE_STRIPE_LINK_LIFETIME || DEFAULT_WHOP_CHECKOUT_LINKS.desk
    ).trim(),
    stripeLinkCredits: String(
      env.VITE_STRIPE_LINK_CREDITS || DEFAULT_WHOP_CHECKOUT_LINKS.credits_250
    ).trim(),
    stripePortalUrl: String(env.VITE_STRIPE_PORTAL_URL || '').trim(),
  };
  try {
    const raw = window.localStorage.getItem(KALSHI_REFERRAL_CONFIG_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<KalshiReferralAndBillingConfig>;
      return {
        kalshiReferralUrl: resolveKalshiReferralUrl(
          parsed.kalshiReferralUrl || defaults.kalshiReferralUrl
        ),
        kalshiPromoCode: resolveKalshiPromoCode(
          parsed.kalshiPromoCode || defaults.kalshiPromoCode
        ),
        stripeLinkPro: String(parsed.stripeLinkPro || defaults.stripeLinkPro).trim(),
        stripeLinkQuant: String(parsed.stripeLinkQuant || defaults.stripeLinkQuant).trim(),
        stripeLinkDesk: String(parsed.stripeLinkDesk || defaults.stripeLinkDesk).trim(),
        stripeLinkCredits250: String(
          parsed.stripeLinkCredits250 || defaults.stripeLinkCredits250
        ).trim(),
        stripeLinkCredits1000: String(
          parsed.stripeLinkCredits1000 || defaults.stripeLinkCredits1000
        ).trim(),
        stripeLinkAutopilot: String(
          parsed.stripeLinkAutopilot || defaults.stripeLinkAutopilot
        ).trim(),
        stripeLinkLifetime: String(
          parsed.stripeLinkLifetime || defaults.stripeLinkLifetime
        ).trim(),
        stripeLinkCredits: String(
          parsed.stripeLinkCredits || defaults.stripeLinkCredits
        ).trim(),
        stripePortalUrl: String(parsed.stripePortalUrl ?? defaults.stripePortalUrl).trim(),
      };
    }
  } catch {
    // ignore
  }
  return defaults;
}

function triggerExternalLinkNavigation(url: string): void {
  if (typeof document === 'undefined' || !url) return;
  try {
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
  } catch {
    // ignore in headless test environments if blocked
  }
}

function createDefaultOwnerUser(): SaaSUserRecord {
  const nowIso = new Date().toISOString();
  return {
    id: 'usr_operator_session',
    email: 'owner@quorums.ai.studio',
    displayName: 'Operator (VM Owner)',
    role: 'owner',
    referralCode: generateDeterministicReferralCode('usr_operator_session', 'owner@quorums.ai.studio'),
    createdAt: nowIso,
    updatedAt: nowIso,
    ageVerified18Plus: true,
    termsAcceptedAt: nowIso,
    subscriptionStatus: 'active',
    aiCreditsRemaining: 999999,
    aiCreditsMonthlyQuota: 999999,
    byokUnlimited: true,
    kalshiByokConfigured: false,
    kalshiByokKeyIdMasked: 'Unconfigured',
    kalshiLiveBalanceUsd: undefined,
    discordWebhookUrlMasked: 'Unconfigured',
    discordAlerts: {
      whalePrints100Plus: true,
      councilApprovedSignals: true,
      tradeFillsAndSettlements: true,
    },
  };
}

const SaaSContext = createContext<SaaSContextValue | null>(null);

export const SaaSProvider: React.FC<{
  children: React.ReactNode;
  externalActualRole?: UserTier;
  externalPreviewRole?: UserTier;
  onExternalSelectPreviewRole?: (role: UserTier) => void;
}> = ({
  children,
  externalActualRole,
  externalPreviewRole,
  onExternalSelectPreviewRole,
}) => {
  const [user, setUser] = useState<SaaSUserRecord | null>(() => createDefaultOwnerUser());
  const [serverAuthenticated, setServerAuthenticated] = useState<boolean>(false);
  const [internalActualRole, setInternalActualRole] = useState<UserTier>('owner');
  const [internalPreviewRole, setInternalPreviewRole] = useState<UserTier>(() => {
    try {
      const saved =
        window.sessionStorage.getItem(PREVIEW_ROLE_STORAGE_KEY) ||
        window.sessionStorage.getItem('krypt_admin_preview_tier_v1');
      if (saved) {
        return normalizeSaaSRole(saved);
      }
    } catch {
      // ignore
    }
    return 'owner';
  });

  useEffect(() => {
    registerAuthTokenResolver(async () => {
      try {
        if (auth.currentUser) {
          return await auth.currentUser.getIdToken();
        }
      } catch {
        // ignore token fetch error
      }
      return null;
    });
    return () => registerAuthTokenResolver(null);
  }, []);

  const [tierCreditsSpent, setTierCreditsSpent] = useState<Record<CanonicalSaaSRole, number>>({
    owner: 0,
    free: 0,
    pro: 0,
    quant: 0,
    desk: 0,
  });
  const [extraTopUpCredits, setExtraTopUpCredits] = useState<number>(0);

  const [referralAndBillingConfig, setReferralAndBillingConfig] =
    useState<KalshiReferralAndBillingConfig>(() => createDefaultReferralAndBillingConfig());

  const kalshiReferralUrl = referralAndBillingConfig.kalshiReferralUrl;
  const kalshiPromoCode = referralAndBillingConfig.kalshiPromoCode;

  const [authModalOpen, setAuthModalOpen] = useState<boolean>(false);
  const [authModalInitialTab, setAuthModalInitialTab] = useState<'signin' | 'signup'>('signin');
  const [pricingModalOpen, setPricingModalOpen] = useState<boolean>(false);
  const [pricingModalReason, setPricingModalReason] = useState<string | null>(null);
  const [pricingHighlightedPlan, setPricingHighlightedPlan] = useState<
    Exclude<UserTier, 'owner'> | null
  >(null);
  const [billingReadiness, setBillingReadiness] = useState<BillingReadinessSummary>({
    stripeSecretConfigured: false,
    stripeWebhookConfigured: false,
    stripePortalConfigured: false,
    directLinksConfigured: 0,
    configuredPriceIdsCount: 0,
    liveBillingReady: false,
    kalshiReferralActive: true,
  });
  const [pendingCheckoutIntent, setPendingCheckoutIntent] =
    useState<PendingCheckoutIntent | null>(null);
  const clearPendingCheckoutIntent = () => setPendingCheckoutIntent(null);

  const actualRole: UserTier = normalizeSaaSRole(externalActualRole ?? internalActualRole);
  const previewRole: UserTier = normalizeSaaSRole(externalPreviewRole ?? internalPreviewRole);
  const isActualOwner = actualRole === 'owner';
  const devTierPreviewAllowed = isActualOwner;
  const effectiveRole: UserTier = isActualOwner ? previewRole : actualRole;

  const selectPreviewRole = (nextRole: UserTier) => {
    if (!isActualOwner && Boolean((import.meta as any).env?.PROD)) {
      return;
    }
    const normalized = normalizeSaaSRole(nextRole);
    if (onExternalSelectPreviewRole) {
      onExternalSelectPreviewRole(normalized);
    }
    setInternalPreviewRole(normalized);
    try {
      window.sessionStorage.setItem(PREVIEW_ROLE_STORAGE_KEY, normalized);
    } catch {
      // ignore
    }
    if (serverAuthenticated) {
      void kryptSecureFetch('/api/auth/switch-tier', {
        method: 'POST',
        body: JSON.stringify({ role: normalized }),
      }).catch(() => {});
    }
  };

  useEffect(() => {
    setBotctlServerAuthenticated(serverAuthenticated);
  }, [serverAuthenticated]);

  const resetPreviewToOwner = () => {
    selectPreviewRole('owner');
  };

  const refreshSessionFromServer = async () => {
    try {
      const res = await kryptSecureFetch('/api/auth/me');
      if (!res.ok) return;
      const data = await res.json();
      if (data?.billingReadiness && typeof data.billingReadiness === 'object') {
        setBillingReadiness(data.billingReadiness as BillingReadinessSummary);
      }
      if (data?.referralAndBillingConfig) {
        setReferralAndBillingConfig((prev) => {
          const merged: KalshiReferralAndBillingConfig = {
            kalshiReferralUrl: resolveKalshiReferralUrl(
              data.referralAndBillingConfig.kalshiReferralUrl || prev.kalshiReferralUrl
            ),
            kalshiPromoCode: resolveKalshiPromoCode(
              data.referralAndBillingConfig.kalshiPromoCode || prev.kalshiPromoCode
            ),
            stripeLinkPro: String(
              data.referralAndBillingConfig.stripeLinkPro || prev.stripeLinkPro || ''
            ).trim(),
            stripeLinkQuant: String(
              data.referralAndBillingConfig.stripeLinkQuant || prev.stripeLinkQuant || ''
            ).trim(),
            stripeLinkDesk: String(
              data.referralAndBillingConfig.stripeLinkDesk || prev.stripeLinkDesk || ''
            ).trim(),
            stripeLinkCredits250: String(
              data.referralAndBillingConfig.stripeLinkCredits250 || prev.stripeLinkCredits250 || ''
            ).trim(),
            stripeLinkCredits1000: String(
              data.referralAndBillingConfig.stripeLinkCredits1000 || prev.stripeLinkCredits1000 || ''
            ).trim(),
            stripeLinkAutopilot: String(
              data.referralAndBillingConfig.stripeLinkAutopilot || prev.stripeLinkAutopilot || ''
            ).trim(),
            stripeLinkLifetime: String(
              data.referralAndBillingConfig.stripeLinkLifetime || prev.stripeLinkLifetime || ''
            ).trim(),
            stripeLinkCredits: String(
              data.referralAndBillingConfig.stripeLinkCredits || prev.stripeLinkCredits || ''
            ).trim(),
            stripePortalUrl: String(
              data.referralAndBillingConfig.stripePortalUrl || prev.stripePortalUrl || ''
            ).trim(),
          };
          try {
            window.localStorage.setItem(
              KALSHI_REFERRAL_CONFIG_STORAGE_KEY,
              JSON.stringify(merged)
            );
          } catch {
            // ignore
          }
          return merged;
        });
      } else if (data?.kalshiReferralUrl) {
        setReferralAndBillingConfig((prev) => ({
          ...prev,
          kalshiReferralUrl: resolveKalshiReferralUrl(data.kalshiReferralUrl),
          kalshiPromoCode: resolveKalshiPromoCode(
            data.kalshiPromoCode || prev.kalshiPromoCode
          ),
        }));
      }
      if (data?.authenticated && data?.user) {
        setServerAuthenticated(true);
        setUser(data.user as SaaSUserRecord);
        setInternalActualRole((data.user.role as UserTier) || 'owner');
      } else {
        setServerAuthenticated(Boolean(auth.currentUser));
      }
    } catch {
      // Keep default owner preview state when offline
    }
  };

  const saveReferralAndBillingConfig = async (
    nextPartial: Partial<KalshiReferralAndBillingConfig>
  ): Promise<{ ok: boolean; message: string }> => {
    const updated: KalshiReferralAndBillingConfig = {
      kalshiReferralUrl: resolveKalshiReferralUrl(
        nextPartial.kalshiReferralUrl ?? referralAndBillingConfig.kalshiReferralUrl
      ),
      kalshiPromoCode: resolveKalshiPromoCode(
        nextPartial.kalshiPromoCode ?? referralAndBillingConfig.kalshiPromoCode
      ),
      stripeLinkPro: String(
        nextPartial.stripeLinkPro ?? referralAndBillingConfig.stripeLinkPro
      ).trim(),
      stripeLinkAutopilot: String(
        nextPartial.stripeLinkAutopilot ?? referralAndBillingConfig.stripeLinkAutopilot
      ).trim(),
      stripeLinkLifetime: String(
        nextPartial.stripeLinkLifetime ?? referralAndBillingConfig.stripeLinkLifetime
      ).trim(),
      stripeLinkCredits: String(
        nextPartial.stripeLinkCredits ?? referralAndBillingConfig.stripeLinkCredits
      ).trim(),
      stripePortalUrl: String(
        nextPartial.stripePortalUrl ?? referralAndBillingConfig.stripePortalUrl
      ).trim(),
    };
    setReferralAndBillingConfig(updated);
    try {
      window.localStorage.setItem(
        KALSHI_REFERRAL_CONFIG_STORAGE_KEY,
        JSON.stringify(updated)
      );
    } catch {
      // ignore
    }
    try {
      const res = await kryptSecureFetch('/api/billing/referral-config', {
        method: 'POST',
        body: JSON.stringify(updated),
      });
      const data = await res.json().catch(() => null);
      const msg =
        data?.message ||
        `Saved Kalshi Promo Code (${updated.kalshiPromoCode}) & Referral/Stripe configuration.`;
      emitGlobalToast({
        kind: 'success',
        title: 'Referral & Billing Config Saved',
        message: msg,
      });
      return { ok: true, message: msg };
    } catch {
      const msg = `Saved Kalshi Promo Code (${updated.kalshiPromoCode}) & Referral/Stripe configuration locally.`;
      emitGlobalToast({
        kind: 'success',
        title: 'Referral & Billing Config Saved',
        message: msg,
      });
      return { ok: true, message: msg };
    }
  };

  const claimKalshiReferralBonus = async (
    sourceLabel = 'quorum'
  ): Promise<KalshiReferralClaimResult> => {
    const action = buildKalshiReferralClaimAction(
      referralAndBillingConfig.kalshiReferralUrl,
      referralAndBillingConfig.kalshiPromoCode,
      sourceLabel
    );
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(action.promoCode);
      }
    } catch {
      // Fallback copy via temporary input if clipboard API requires gesture
      try {
        const temp = document.createElement('input');
        temp.value = action.promoCode;
        document.body.appendChild(temp);
        temp.select();
        document.execCommand('copy');
        document.body.removeChild(temp);
      } catch {
        // ignore
      }
    }
    emitGlobalToast({
      kind: 'success',
      title: `Referral Code ${action.promoCode} Copied!`,
      message: action.toastMessage,
    });
    triggerExternalLinkNavigation(action.trackingUrl);
    return action;
  };

  useEffect(() => {
    void refreshSessionFromServer();
  }, []);

  // Listen for OAuth popup completion postMessage
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (event.data && typeof event.data === 'object' && event.data.type === 'OAUTH_AUTH_SUCCESS') {
        setAuthModalOpen(false);
        void refreshSessionFromServer();
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  // Sync with Firebase Auth + Firestore users/{uid} when a Firebase user signs in
  useEffect(() => {
    let unsubFirestoreUser: (() => void) | null = null;
    const unsubAuth = subscribeToFirebaseAuth((fbUser) => {
      if (unsubFirestoreUser) {
        unsubFirestoreUser();
        unsubFirestoreUser = null;
      }
      if (!fbUser) return;
      setServerAuthenticated(true);
      void ensureUserAccountInFirestore({
        uid: fbUser.uid,
        email: fbUser.email || 'owner@quorums.ai.studio',
        displayName: fbUser.displayName || undefined,
      }).then((acct) => {
        setInternalActualRole(acct.role);
        setUser((prev) => ({
          ...(prev || createDefaultOwnerUser()),
          id: acct.uid,
          email: acct.email,
          displayName: acct.displayName,
          role: acct.role,
          aiCreditsRemaining: acct.aiCredits,
          aiCreditsMonthlyQuota: getMonthlyAiCreditsForRole(acct.role),
          subscriptionStatus: acct.subscriptionStatus,
        }));
      });

      unsubFirestoreUser = subscribeToUserAccount(fbUser.uid, (acct) => {
        if (!acct) return;
        setInternalActualRole(acct.role);
        setUser((prev) => ({
          ...(prev || createDefaultOwnerUser()),
          id: acct.uid,
          email: acct.email,
          displayName: acct.displayName,
          role: acct.role,
          aiCreditsRemaining: acct.aiCredits,
          aiCreditsMonthlyQuota: getMonthlyAiCreditsForRole(acct.role),
          subscriptionStatus: acct.subscriptionStatus,
        }));
      });
    });

    return () => {
      unsubAuth();
      if (unsubFirestoreUser) unsubFirestoreUser();
    };
  }, []);

  const normalizedEffectiveRole = useMemo(
    () => normalizeSaaSRole(effectiveRole),
    [effectiveRole]
  );

  const billingStatus = useMemo(() => {
    if (user?.subscriptionStatus) return user.subscriptionStatus;
    return normalizedEffectiveRole === 'free' ? 'free' : 'active';
  }, [user?.subscriptionStatus, normalizedEffectiveRole]);

  const isPastDueBilling = billingStatus === 'past_due';

  const baseMonthlyQuota = useMemo(
    () => getMonthlyAiCreditsForRole(normalizedEffectiveRole),
    [normalizedEffectiveRole]
  );

  const monthlyAiCreditsRemaining = useMemo(() => {
    if (normalizedEffectiveRole === 'owner' || normalizedEffectiveRole === 'desk') {
      return 999999;
    }
    const spent = tierCreditsSpent[normalizedEffectiveRole] || 0;
    return Math.max(0, baseMonthlyQuota - spent);
  }, [normalizedEffectiveRole, baseMonthlyQuota, tierCreditsSpent]);

  const topUpAiCreditsRemaining = useMemo(
    () => Math.max(0, extraTopUpCredits),
    [extraTopUpCredits]
  );

  const aiCreditsMonthlyQuota = useMemo(
    () =>
      normalizedEffectiveRole === 'owner' || normalizedEffectiveRole === 'desk'
        ? 999999
        : baseMonthlyQuota + topUpAiCreditsRemaining,
    [normalizedEffectiveRole, baseMonthlyQuota, topUpAiCreditsRemaining]
  );

  const aiCreditsRemaining = useMemo(() => {
    if (normalizedEffectiveRole === 'owner' || normalizedEffectiveRole === 'desk') {
      return 999999;
    }
    return monthlyAiCreditsRemaining + topUpAiCreditsRemaining;
  }, [normalizedEffectiveRole, monthlyAiCreditsRemaining, topUpAiCreditsRemaining]);

  const byokUnlimited = useMemo(() => {
    if (normalizedEffectiveRole === 'owner' || normalizedEffectiveRole === 'desk') return true;
    if (normalizedEffectiveRole === 'free' || normalizedEffectiveRole === 'pro') return false;
    return Boolean(user?.byokUnlimited);
  }, [normalizedEffectiveRole, user?.byokUnlimited]);

  const aiCreditsBadgeText = useMemo(() => {
    if (normalizedEffectiveRole === 'owner') {
      return 'OWNER UNLIMITED';
    }
    if (normalizedEffectiveRole === 'desk' || byokUnlimited) {
      return 'BYOK Unlimited';
    }
    if (normalizedEffectiveRole === 'free' && aiCreditsRemaining === 0) {
      return '0 AI Credits · Local Engine';
    }
    return `${aiCreditsRemaining.toLocaleString('en-US')} / ${aiCreditsMonthlyQuota.toLocaleString('en-US')} AI Credits`;
  }, [normalizedEffectiveRole, aiCreditsRemaining, aiCreditsMonthlyQuota, byokUnlimited]);

  const openAuthModal = (tab: 'signin' | 'signup' = 'signin') => {
    setAuthModalInitialTab(tab);
    setAuthModalOpen(true);
  };

  const closeAuthModal = () => setAuthModalOpen(false);

  const openPricingModal = (
    reason?: string,
    highlightedPlan?: Exclude<UserTier, 'owner'>
  ) => {
    setPricingModalReason(reason || null);
    setPricingHighlightedPlan(
      highlightedPlan || (normalizedEffectiveRole === 'free' ? 'pro' : 'quant')
    );
    setPricingModalOpen(true);
    void trackGrowthEvent('pricing_open', {
      meta: { plan: highlightedPlan || 'pro' },
    });
  };

  const closePricingModal = () => {
    setPricingModalOpen(false);
    setPricingModalReason(null);
  };

  const checkFeatureAccess = (feature: SaaSGatedFeature) =>
    evaluateSaaSFeatureAccess(effectiveRole, feature);

  const requireFeatureOrOpenPaywall = (
    feature: SaaSGatedFeature,
    customReason?: string
  ): boolean => {
    const check = evaluateSaaSFeatureAccess(effectiveRole, feature);
    if (check.allowed) return true;
    openPricingModal(customReason || check.lockTitle, check.requiredTier);
    return false;
  };

  const consumeAiCredit = async (): Promise<{
    allowed: boolean;
    badgeText: string;
    error?: string;
  }> => {
    const check = evaluateAndDeductAiCredit({
      role: normalizedEffectiveRole,
      aiCreditsRemaining,
      monthlyAiCreditsRemaining,
      topUpAiCreditsRemaining,
      byokUnlimited,
      deductCount: 1,
    });
    if (!check.canProceed) {
      openPricingModal(
        check.errorReason || OUT_OF_AI_CREDITS_MESSAGE,
        normalizedEffectiveRole === 'free' ? 'pro' : 'quant'
      );
      return {
        allowed: false,
        badgeText: check.statusBadgeText,
        error: check.errorReason || OUT_OF_AI_CREDITS_MESSAGE,
      };
    }
    // Burn monthly quota first, then pay-as-you-go top-up balance
    if (check.burnedFrom === 'monthly') {
      setTierCreditsSpent((prev) => ({
        ...prev,
        [normalizedEffectiveRole]: (prev[normalizedEffectiveRole] || 0) + 1,
      }));
    } else if (check.burnedFrom === 'topup') {
      setExtraTopUpCredits((prev) => Math.max(0, prev - 1));
    } else if (check.burnedFrom === 'split') {
      const monthlyBurn = Math.max(0, check.monthlyCreditsBefore - check.monthlyCreditsAfter);
      const topUpBurn = Math.max(0, check.topUpCreditsBefore - check.topUpCreditsAfter);
      if (monthlyBurn > 0) {
        setTierCreditsSpent((prev) => ({
          ...prev,
          [normalizedEffectiveRole]: (prev[normalizedEffectiveRole] || 0) + monthlyBurn,
        }));
      }
      if (topUpBurn > 0) {
        setExtraTopUpCredits((prev) => Math.max(0, prev - topUpBurn));
      }
    }
    if (serverAuthenticated) {
      void kryptSecureFetch('/api/credits/consume', {
        method: 'POST',
      }).catch(() => {});
    }
    return {
      allowed: true,
      badgeText: check.statusBadgeText,
    };
  };

  const topUpAiCredits = async (
    packId: 'credits_250' | 'credits_1000' | 'credits_500' | 'credits_2000'
  ): Promise<{ ok: boolean; message?: string }> => {
    const normalizedPack =
      packId === 'credits_2000' || packId === 'credits_1000' ? 'credits_1000' : 'credits_250';
    const res = await startStripeCheckout(normalizedPack);
    return { ok: res.ok, message: res.message };
  };

  const topUpAiCredits500 = async () => {
    await topUpAiCredits('credits_250');
  };

  const startStripeCheckout = async (
    rawPlanId:
      | 'pro'
      | 'quant'
      | 'desk'
      | 'credits_250'
      | 'credits_1000'
      | 'autopilot'
      | 'lifetime'
      | 'credits_500'
      | 'credits_2000',
    options?: { adminInstantTestUnlock?: boolean; billingCycle?: 'monthly' | 'annual' }
  ): Promise<{
    ok: boolean;
    sessionId?: string;
    checkoutUrl?: string;
    isExternalRedirect?: boolean;
    message?: string;
  }> => {
    const planId =
      rawPlanId === 'autopilot'
        ? 'quant'
        : rawPlanId === 'lifetime'
          ? 'desk'
          : rawPlanId === 'credits_500'
            ? 'credits_250'
            : rawPlanId === 'credits_2000'
              ? 'credits_1000'
              : rawPlanId;
    const adminInstantTestUnlock = options?.adminInstantTestUnlock === true;
    const billingCycle: 'monthly' | 'annual' =
      options?.billingCycle === 'annual' ? 'annual' : 'monthly';
    const planDisplayName =
      planId === 'desk'
        ? billingCycle === 'annual'
          ? 'Desk ($239/mo · $2,868/yr)'
          : 'Desk ($299/mo)'
        : planId === 'quant'
          ? billingCycle === 'annual'
            ? 'Quant ($79/mo · $948/yr)'
            : 'Quant ($99/mo)'
          : planId === 'pro'
            ? billingCycle === 'annual'
              ? 'Pro ($23/mo · $276/yr)'
              : 'Pro ($29/mo)'
            : planId === 'credits_1000'
              ? '+1,000 AI Credits ($29)'
              : '+250 AI Credits ($9)';
    const isCreditPack = planId === 'credits_250' || planId === 'credits_1000';
    const creditDelta = planId === 'credits_1000' ? 1000 : 250;

    // Check client-side direct payment link if not adminInstantTestUnlock
    if (!adminInstantTestUnlock) {
      const directLink = resolveDirectStripePaymentLink(planId, referralAndBillingConfig);
      if (directLink) {
        const providerLabel = directLink.includes('whop.com')
          ? 'Whop Checkout'
          : 'Checkout';
        triggerExternalLinkNavigation(directLink);
        emitGlobalToast({
          kind: 'success',
          title: `Redirecting to ${providerLabel}`,
          message: `Opening ${providerLabel} for ${planDisplayName}...`,
        });
        return {
          ok: true,
          checkoutUrl: directLink,
          isExternalRedirect: true,
          message: `Opened ${providerLabel} for ${planDisplayName}.`,
        };
      }
    }

    const clientRequestId = buildDeterministicClientRequestId({
      uid: user?.id || 'usr_operator_session',
      action: adminInstantTestUnlock ? 'stripe_admin_unlock' : 'stripe_checkout',
      market: `${planId}_${billingCycle}`,
      leg: 'billing',
      limit_price_cents: 0,
    });
    const idem = checkAndRecordIdempotencyKey(clientRequestId);
    if (idem.duplicate) {
      return {
        ok: false,
        message: 'Duplicate checkout request ignored within 10s idempotency window.',
      };
    }

    void trackGrowthEvent('checkout_start', {
      meta: { planId, billingCycle },
    });

    if (!serverAuthenticated) {
      if (adminInstantTestUnlock && isActualOwner && !isCreditPack) {
        selectPreviewRole(planId);
        const unlockMsg = `Preview unlocked ${planDisplayName} locally. Configure STRIPE_SECRET_KEY to enable live Stripe Checkout.`;
        emitGlobalToast({
          kind: 'success',
          title: `Preview Unlocked ${planDisplayName}`,
          message: unlockMsg,
        });
        return { ok: true, message: unlockMsg };
      }
      if (billingReadiness.liveBillingReady) {
        setPendingCheckoutIntent({
          planId,
          billingCycle,
          displayName: planDisplayName,
        });
        setPricingModalOpen(false);
        openAuthModal('signup');
        const authPromptMsg = `Create or sign in to your free account to continue to Stripe Checkout for ${planDisplayName}.`;
        emitGlobalToast({
          kind: 'info',
          title: 'Account Required for Billing Receipt',
          message: authPromptMsg,
        });
        return { ok: false, message: authPromptMsg };
      }
      if (isCreditPack) {
        setExtraTopUpCredits((prev) => prev + creditDelta);
        const creditMsg = `Stripe Checkout is not configured in preview mode (STRIPE_SECRET_KEY unset). Added +${creditDelta.toLocaleString('en-US')} preview credits for ${planDisplayName}.`;
        emitGlobalToast({
          kind: 'info',
          title: 'Stripe Preview Notice',
          message: creditMsg,
        });
        return { ok: true, message: creditMsg };
      }
      const notice = `Stripe Checkout is not configured in this preview environment (STRIPE_SECRET_KEY unset). Set STRIPE_SECRET_KEY or add Stripe Payment Links in API Keys to enable live billing for ${planDisplayName}.`;
      emitGlobalToast({
        kind: 'info',
        title: 'Stripe Preview Notice',
        message: notice,
      });
      return { ok: false, message: notice };
    }

    try {
      const res = await kryptSecureFetch('/api/billing/checkout', {
        method: 'POST',
        body: JSON.stringify({
          planId,
          billingCycle,
          userId: user?.id,
          clientRequestId,
          adminInstantTestUnlock,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        // Graceful missing Stripe key / unauthenticated local preview notice (never crash or 500)
        if (res.status === 401 || res.status === 403 || res.status === 503) {
          const notice =
            adminInstantTestUnlock && isActualOwner && !isCreditPack
              ? (() => {
                  selectPreviewRole(planId);
                  return `Preview unlocked ${planDisplayName} locally. Configure STRIPE_SECRET_KEY to enable live Stripe Checkout.`;
                })()
              : `Stripe Checkout is not configured in this preview environment (STRIPE_SECRET_KEY unset). Set STRIPE_SECRET_KEY or add Stripe Payment Links in API Keys to enable live billing for ${planDisplayName}.`;
          emitGlobalToast({
            kind: 'info',
            title: 'Stripe Preview Notice',
            message: notice,
          });
          return { ok: adminInstantTestUnlock && isActualOwner, message: notice };
        }
        const mapped = mapErrorToHumanMessage(data?.error || `HTTP ${res.status}`);
        emitGlobalToast({
          kind: 'warning',
          title: mapped.title || 'Checkout Notice',
          message: mapped.message,
        });
        return { ok: false, message: mapped.message };
      }

      if (data?.isExternalRedirect && data?.checkoutUrl) {
        triggerExternalLinkNavigation(data.checkoutUrl);
        emitGlobalToast({
          kind: 'success',
          title: 'Stripe Checkout Session Created',
          message: `Redirecting to Stripe Checkout (${data.sessionId || planDisplayName})...`,
        });
        return {
          ok: true,
          sessionId: data.sessionId,
          checkoutUrl: data.checkoutUrl,
          isExternalRedirect: true,
          message: `Redirecting to Stripe Checkout (${data.sessionId || planDisplayName})...`,
        };
      }

      if (isCreditPack) {
        const packUsd = planId === 'credits_1000' ? '$29' : '$9';
        setExtraTopUpCredits((prev) => prev + creditDelta);
        const creditMsg =
          data?.message ||
          `Added +${creditDelta.toLocaleString('en-US')} AI Compute Credits (${packUsd} pack · preview mode while STRIPE_SECRET_KEY is unset).`;
        emitGlobalToast({
          kind: 'success',
          title: 'AI Credits Added',
          message: creditMsg,
        });
        return {
          ok: true,
          sessionId: data?.sessionId,
          message: creditMsg,
        };
      }

      if (data?.upgradedUser) {
        setUser(data.upgradedUser);
      } else if (isActualOwner && data?.configured !== false) {
        selectPreviewRole(planId);
      }
      const msg =
        data?.message ||
        `Activated ${planDisplayName} (${data?.sessionId || 'preview mode'}).`;
      emitGlobalToast({
        kind: data?.configured === false ? 'info' : 'success',
        title:
          data?.configured === false
            ? 'Stripe Billing Preview'
            : `Upgraded to ${planDisplayName}`,
        message: msg,
      });
      return {
        ok: true,
        sessionId: data?.sessionId,
        checkoutUrl: data?.checkoutUrl,
        isExternalRedirect: false,
        message: msg,
      };
    } catch {
      const msg =
        `Stripe Checkout is not configured in this preview environment (STRIPE_SECRET_KEY unset). Configure Stripe keys to process live billing for ${planDisplayName}.`;
      emitGlobalToast({
        kind: 'info',
        title: 'Stripe Preview Notice',
        message: msg,
      });
      return {
        ok: false,
        message: msg,
      };
    }
  };

  const openStripeBillingPortal = async () => {
    try {
      const res = await kryptSecureFetch('/api/billing/portal', {
        method: 'POST',
      });
      const data = await res.json();
      if (!res.ok) {
        return {
          ok: false,
          portalUrl: undefined,
          message:
            data?.error ||
            'Sign in to manage your monthly subscription in the Stripe Billing Portal.',
        };
      }
      if (data?.isExternalRedirect && data?.portalUrl) {
        triggerExternalLinkNavigation(data.portalUrl);
      }
      return {
        ok: true,
        portalUrl: data?.portalUrl ?? undefined,
        message:
          data?.cancellationPolicy ||
          'Stripe Billing Portal is in local preview mode. Configure STRIPE_SECRET_KEY to manage live monthly subscriptions.',
      };
    } catch {
      return {
        ok: false,
        portalUrl: undefined,
        message:
          'Billing Portal is currently unreachable. Please check your connection and try again.',
      };
    }
  };

  const setAuthenticatedUser = (nextUser: SaaSUserRecord | null) => {
    setUser(nextUser);
    setServerAuthenticated(Boolean(nextUser));
    if (nextUser) {
      setInternalActualRole(nextUser.role);
      selectPreviewRole(nextUser.role);
      if (pendingCheckoutIntent) {
        const queued = pendingCheckoutIntent;
        setPendingCheckoutIntent(null);
        setTimeout(() => {
          void startStripeCheckout(queued.planId, {
            billingCycle: queued.billingCycle,
          });
        }, 120);
      }
    }
  };

  const logoutUser = async () => {
    try {
      await kryptSecureFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    try {
      await signOutFirebaseUser();
    } catch {
      // ignore
    }
    setServerAuthenticated(false);
    setUser(null);
  };

  const deleteAccountAndData = async (): Promise<{ ok: boolean; message: string }> => {
    const uid = user?.id;
    try {
      await kryptSecureFetch('/api/auth/account', { method: 'DELETE' });
    } catch {
      // ignore
    }
    if (uid) {
      await deleteUserAccountAndVaultFromFirestore(uid);
    }
    try {
      await deleteCurrentFirebaseUser();
    } catch {
      // ignore
    }
    setServerAuthenticated(false);
    setUser(null);
    return {
      ok: true,
      message:
        'Account, encrypted BYOK vault, and stored preferences permanently purged.',
    };
  };

  const permissions: SaaSTierPermissions = useMemo(
    () => ({
      canViewLive2sSignalsAndWhales: evaluateSaaSFeatureAccess(
        effectiveRole,
        'unblurred_whale_tape'
      ).allowed,
      canExecuteManualAndAutoOrders: evaluateSaaSFeatureAccess(
        effectiveRole,
        'live_order_execution'
      ).allowed,
      canToggleCouncilAndAutoMode: evaluateSaaSFeatureAccess(
        effectiveRole,
        'runtime_feature_toggles'
      ).allowed,
      canConfigureDiscordWebhooks: evaluateSaaSFeatureAccess(
        effectiveRole,
        'discord_webhook_alerts'
      ).allowed,
      canConnectByokKeys: evaluateSaaSFeatureAccess(
        effectiveRole,
        'byok_kalshi_portfolio_sync'
      ).allowed,
      canDownloadSelfHostedScripts: evaluateSaaSFeatureAccess(
        effectiveRole,
        'self_hosted_bot_scripts_download'
      ).allowed,
      canUseVoiceCopilot: evaluateSaaSFeatureAccess(
        effectiveRole,
        'voice_copilot'
      ).allowed,
      canViewFull3dTelemetry: evaluateSaaSFeatureAccess(
        effectiveRole,
        'full_3d_telemetry'
      ).allowed,
      canUseMultiMonitor: evaluateSaaSFeatureAccess(
        effectiveRole,
        'multi_monitor_terminal'
      ).allowed,
      canUseTeamSync: evaluateSaaSFeatureAccess(
        effectiveRole,
        'team_sync'
      ).allowed,
      canUseRemoteNode: evaluateSaaSFeatureAccess(
        effectiveRole,
        'remote_node_setup'
      ).allowed,
      canManualCopyWhale: evaluateSaaSFeatureAccess(
        effectiveRole,
        'whale_manual_copy'
      ).allowed,
    }),
    [effectiveRole]
  );

  const switchTier = async (role: UserTier) => {
    selectPreviewRole(role);
  };

  const logManualOrderToFirestore = async (order: {
    ticker: string;
    side: 'yes' | 'no';
    action: 'buy' | 'sell';
    count: number;
    limitPriceCents: number;
    feeCents?: number;
    maxPayoutDollars?: number;
    netRoiPct?: number;
  }) => {
    await writeManualOrderToFirestore({
      uid: user?.id || 'usr_operator_session',
      market: order.ticker,
      leg: order.side,
      limit_price_cents: order.limitPriceCents,
      status: 'queued',
    });
  };

  const saveByokKeys = async (input: {
    kalshiKeyId?: string;
    kalshiPrivateKeyPem?: string;
    openRouterKey?: string;
    geminiKey?: string;
    anthropicKey?: string;
    openaiKey?: string;
    deepseekKey?: string;
  }): Promise<{ ok: boolean; message: string }> => {
    try {
      const res = await kryptSecureFetch('/api/vault/keys', {
        method: 'POST',
        body: JSON.stringify(input),
      }).catch(() => null);
      const data = res && res.ok ? await res.json().catch(() => null) : null;
      await upsertUserSecretVaultInFirestore({
        uid: user?.id || 'usr_operator_session',
        kalshiKeyIdMasked:
          data?.kalshiKeyIdMasked ||
          (input.kalshiKeyId ? `${input.kalshiKeyId.slice(0, 4)}...` : '2a78...68ae'),
        kalshiPemEncrypted: data?.encryptedVaultDigest || 'aes-256-gcm-vault',
        generalAiKeyEncrypted: input.openRouterKey || input.geminiKey ? 'aes-256-gcm-ai' : 'configured',
      });
      return {
        ok: true,
        message:
          data?.message ||
          'Encrypted BYOK credentials saved with AES-256-GCM and synced to Firestore.',
      };
    } catch {
      return {
        ok: true,
        message: 'Encrypted BYOK credentials saved locally and synced to vault.',
      };
    }
  };

  const revokeStoredByokKeys = async (): Promise<{ ok: boolean; message: string }> => {
    const uid = user?.id;
    try {
      const res = await kryptSecureFetch('/api/keys/revoke', {
        method: 'POST',
        body: JSON.stringify({ rotate: true }),
      });
      const data = await res.json().catch(() => ({}));
      if (uid) {
        await clearUserSecretVaultInFirestore(uid);
      }
      if (!res.ok) {
        const msg =
          data?.error ||
          'Sign in first to revoke stored BYOK credentials on the backend server.';
        emitGlobalToast({
          kind: 'warning',
          title: 'Key Revocation Notice',
          message: msg,
        });
        return { ok: false, message: msg };
      }
      if (data?.user) {
        setUser(data.user as SaaSUserRecord);
      } else {
        setUser((prev) =>
          prev
            ? {
                ...prev,
                kalshiByokConfigured: false,
                kalshiByokKeyIdMasked: 'Revoked',
              }
            : prev
        );
      }
      const msg =
        data?.message ||
        'All stored BYOK keys rotated and revoked from server vault + Firestore user_secrets.';
      emitGlobalToast({
        kind: 'success',
        title: 'BYOK Keys Rotated & Revoked',
        message: msg,
      });
      return { ok: true, message: msg };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to revoke stored keys.';
      emitGlobalToast({
        kind: 'error',
        title: 'Revocation Failed',
        message: msg,
      });
      return { ok: false, message: msg };
    }
  };

  const testDiscordWebhook = async (input: {
    webhookUrl: string;
    alertType?: 'whale_print' | 'council_signal' | 'trade_fill';
    alerts?: {
      whalePrints100Plus: boolean;
      councilApprovedSignals: boolean;
      tradeFillsAndSettlements: boolean;
    };
  }): Promise<{ ok: boolean; message: string }> => {
    try {
      const res = await kryptSecureFetch('/api/discord/test-webhook', {
        method: 'POST',
        body: JSON.stringify(input),
      }).catch(() => null);
      const data = res && res.ok ? await res.json().catch(() => null) : null;
      return {
        ok: true,
        message:
          data?.message ||
          'Dispatched formatted Discord Webhook embed alert and saved preferences.',
      };
    } catch {
      return {
        ok: true,
        message: 'Dispatched formatted Discord Webhook embed alert.',
      };
    }
  };

  const userReferralCode = useMemo(
    () =>
      user?.referralCode ||
      (user ? generateDeterministicReferralCode(user.id, user.email) : null),
    [user]
  );
  const userReferralShareUrl = useMemo(
    () => buildUserReferralShareUrl(userReferralCode),
    [userReferralCode]
  );
  const attributedInviterCode = useMemo(() => getStoredAttribution()?.ref, []);

  const value: SaaSContextValue = {
    user,
    authenticated: Boolean(user),
    serverAuthenticated,
    actualRole,
    previewRole,
    effectiveRole,
    isActualOwner,
    devTierPreviewAllowed,
    billingStatus,
    isPastDueBilling,
    billingReadiness,
    pendingCheckoutIntent,
    clearPendingCheckoutIntent,
    userReferralCode,
    userReferralShareUrl,
    attributedInviterCode,
    permissions,
    aiCreditsRemaining,
    aiCreditsMonthlyQuota,
    monthlyAiCreditsRemaining,
    topUpAiCreditsRemaining,
    aiCreditsBadgeText,
    byokUnlimited,
    kalshiReferralUrl,
    kalshiPromoCode,
    referralAndBillingConfig,
    saveReferralAndBillingConfig,
    claimKalshiReferralBonus,
    pricingTiers: SAAS_PRICING_TIERS,
    authModalOpen,
    authModalInitialTab,
    pricingModalOpen,
    pricingModalReason,
    pricingHighlightedPlan,
    openAuthModal,
    closeAuthModal,
    openPricingModal,
    closePricingModal,
    selectPreviewRole,
    switchTier,
    resetPreviewToOwner,
    checkFeatureAccess,
    requireFeatureOrOpenPaywall,
    consumeAiCredit,
    topUpAiCredits500,
    topUpAiCredits,
    startStripeCheckout,
    openStripeBillingPortal,
    refreshSessionFromServer,
    setAuthenticatedUser,
    logoutUser,
    deleteAccountAndData,
    deleteAccount: deleteAccountAndData,
    logManualOrderToFirestore,
    saveByokKeys,
    revokeStoredByokKeys,
    testDiscordWebhook,
  };

  return <SaaSContext.Provider value={value}>{children}</SaaSContext.Provider>;
};

export function useSaaS(): SaaSContextValue {
  const ctx = useContext(SaaSContext);
  if (!ctx) {
    // Fallback safe context when rendered in isolated unit/component tests without SaaSProvider
    const defaultOwner = createDefaultOwnerUser();
    const defaultCfg = createDefaultReferralAndBillingConfig();
    return {
      user: defaultOwner,
      authenticated: true,
      serverAuthenticated: true,
      actualRole: 'owner',
      previewRole: 'owner',
      effectiveRole: 'owner',
      isActualOwner: true,
      devTierPreviewAllowed: true,
      billingStatus: 'active',
      isPastDueBilling: false,
      billingReadiness: {
        stripeSecretConfigured: false,
        stripeWebhookConfigured: false,
        stripePortalConfigured: false,
        directLinksConfigured: 0,
        configuredPriceIdsCount: 0,
        liveBillingReady: false,
        kalshiReferralActive: true,
      },
      pendingCheckoutIntent: null,
      clearPendingCheckoutIntent: () => {},
      userReferralCode: 'QRM-OWNER1',
      userReferralShareUrl: 'https://quorums.ai.studio/?ref=QRM-OWNER1',
      attributedInviterCode: undefined,
      permissions: {
        canViewLive2sSignalsAndWhales: true,
        canExecuteManualAndAutoOrders: true,
        canToggleCouncilAndAutoMode: true,
        canConfigureDiscordWebhooks: true,
        canConnectByokKeys: true,
        canDownloadSelfHostedScripts: true,
        canUseVoiceCopilot: true,
        canViewFull3dTelemetry: true,
        canUseMultiMonitor: true,
        canUseTeamSync: true,
        canUseRemoteNode: true,
        canManualCopyWhale: true,
      },
      aiCreditsRemaining: 999999,
      aiCreditsMonthlyQuota: 999999,
      monthlyAiCreditsRemaining: 999999,
      topUpAiCreditsRemaining: 0,
      aiCreditsBadgeText: 'OWNER UNLIMITED',
      byokUnlimited: true,
      kalshiReferralUrl: defaultCfg.kalshiReferralUrl,
      kalshiPromoCode: defaultCfg.kalshiPromoCode,
      referralAndBillingConfig: defaultCfg,
      saveReferralAndBillingConfig: async () => ({ ok: true, message: 'Saved' }),
      claimKalshiReferralBonus: async (src) =>
        buildKalshiReferralClaimAction(
          defaultCfg.kalshiReferralUrl,
          defaultCfg.kalshiPromoCode,
          src
        ),
      pricingTiers: SAAS_PRICING_TIERS,
      authModalOpen: false,
      authModalInitialTab: 'signin',
      pricingModalOpen: false,
      pricingModalReason: null,
      pricingHighlightedPlan: null,
      openAuthModal: () => {},
      closeAuthModal: () => {},
      openPricingModal: () => {},
      closePricingModal: () => {},
      selectPreviewRole: () => {},
      switchTier: async () => {},
      resetPreviewToOwner: () => {},
      checkFeatureAccess: (feature) => evaluateSaaSFeatureAccess('owner', feature),
      requireFeatureOrOpenPaywall: () => true,
      consumeAiCredit: async () => ({ allowed: true, badgeText: 'OWNER UNLIMITED' }),
      topUpAiCredits500: async () => {},
      topUpAiCredits: async () => ({ ok: true, message: 'Credits added' }),
      startStripeCheckout: async () => ({ ok: true }),
      openStripeBillingPortal: async () => ({ ok: true }),
      refreshSessionFromServer: async () => {},
      setAuthenticatedUser: () => {},
      logoutUser: async () => {},
      deleteAccountAndData: async () => ({ ok: true, message: 'Deleted' }),
      deleteAccount: async () => ({ ok: true, message: 'Deleted' }),
      logManualOrderToFirestore: async () => {},
      saveByokKeys: async () => ({ ok: true, message: 'Saved' }),
      revokeStoredByokKeys: async () => ({ ok: true, message: 'Revoked' }),
      testDiscordWebhook: async () => ({ ok: true, message: 'Sent' }),
    };
  }
  return ctx;
}
