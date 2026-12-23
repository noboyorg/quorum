import React, { useEffect, useState } from 'react';
import { CheckCircle2, Copy, CreditCard, ExternalLink, Shield, Sparkles, X, Zap } from 'lucide-react';
import { useSaaS } from '../context/SaaSContext';
import { useAsyncAction } from '../lib/botctlClient';
import {
  AI_CREDIT_TOPUP_PACKS,
  type BillingCycle,
  computeBillingCyclePrice,
  formatTierDisplayName,
  formatUsdPrice,
} from '../utils/pricingMath';
import { normalizeSaaSRole } from '../simulation/saasEngine';

export interface PricingModalProps {
  themeMode?: 'dark' | 'light';
}

export const PricingModal: React.FC<PricingModalProps> = ({ themeMode }) => {
  const {
    pricingModalOpen,
    pricingModalReason,
    pricingHighlightedPlan,
    closePricingModal,
    pricingTiers,
    effectiveRole,
    isActualOwner,
    aiCreditsBadgeText,
    kalshiPromoCode,
    claimKalshiReferralBonus,
    startStripeCheckout,
    openStripeBillingPortal,
    topUpAiCredits,
    userReferralCode,
    userReferralShareUrl,
    attributedInviterCode,
  } = useSaaS();

  const [billingCycle, setBillingCycle] = useState<BillingCycle>('annual');
  const [busyPlan, setBusyPlan] = useState<string | null>(null);
  const [receiptBanner, setReceiptBanner] = useState<string | null>(null);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [copiedCashApp, setCopiedCashApp] = useState(false);

  const CASH_APP_TAG = '$Nasiveu';
  const CASH_APP_URL = 'https://cash.app/$Nasiveu';

  const handleCopyCashApp = async () => {
    try {
      await navigator.clipboard.writeText(CASH_APP_TAG);
    } catch {
      // Clipboard fallback ignored
    }
    setCopiedCashApp(true);
    setTimeout(() => setCopiedCashApp(false), 2000);
  };

  const isLightMode =
    themeMode === 'light' ||
    (themeMode === undefined &&
      typeof document !== 'undefined' &&
      (document.documentElement.dataset.theme === 'light' ||
        document.documentElement.classList.contains('light')));

  const { execute: runBillingAction, isSubmitting: billingSubmitting } = useAsyncAction(
    async (actionFn: () => Promise<void>) => {
      await actionFn();
    }
  );

  useEffect(() => {
    if (!pricingModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closePricingModal();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    const handleCopyInviteLink = () => {
    try {
      void navigator.clipboard?.writeText(userReferralShareUrl);
    } catch {
      // ignore
    }
    setCopiedInvite(true);
    setReceiptBanner(
      `Copied invite link (${userReferralShareUrl})! Friends get +50 AI Credits and you earn +100 Credits per signup.`
    );
    window.setTimeout(() => setCopiedInvite(false), 2500);
  };

  return () => window.removeEventListener('keydown', onKeyDown);
  }, [pricingModalOpen, closePricingModal]);

  if (!pricingModalOpen) return null;

  const handleCheckout = (
    planId: 'pro' | 'quant' | 'desk',
    adminInstantTestUnlock = false
  ) => {
    void runBillingAction(async () => {
      setBusyPlan(adminInstantTestUnlock ? `${planId}_admin` : planId);
      setReceiptBanner(null);
      try {
        const res = await startStripeCheckout(planId, {
          adminInstantTestUnlock,
          billingCycle,
        });
        if (res.message) {
          setReceiptBanner(res.message);
        }
      } finally {
        setBusyPlan(null);
      }
    });
  };

  const handleTopUpCredits = (packId: 'credits_250' | 'credits_1000') => {
    void runBillingAction(async () => {
      setBusyPlan(packId);
      setReceiptBanner(null);
      try {
        const res = await topUpAiCredits(packId);
        setReceiptBanner(
          res.message ||
            (packId === 'credits_1000'
              ? 'Added +1,000 AI Compute Credits ($29 pack).'
              : 'Added +250 AI Compute Credits ($9 pack).')
        );
      } finally {
        setBusyPlan(null);
      }
    });
  };

  const handleBillingPortal = () => {
    void runBillingAction(async () => {
      setBusyPlan('portal');
      try {
        const res = await openStripeBillingPortal();
        if (res.message) {
          setReceiptBanner(res.message);
        }
      } finally {
        setBusyPlan(null);
      }
    });
  };

  const handleClaimReferral = () => {
    void runBillingAction(async () => {
      const res = await claimKalshiReferralBonus('pricing_modal');
      setReceiptBanner(res.toastMessage);
    });
  };

  const handleCopyInviteLink = () => {
    try {
      void navigator.clipboard?.writeText(userReferralShareUrl);
    } catch {
      // ignore
    }
    setCopiedInvite(true);
    setReceiptBanner(
      `Copied invite link (${userReferralShareUrl})! Friends get +50 AI Credits and you earn +100 Credits per signup.`
    );
    window.setTimeout(() => setCopiedInvite(false), 2500);
  };

  const starterCreditPack = AI_CREDIT_TOPUP_PACKS.find((p) => p.id === 'credits_250');
  const valueCreditPack = AI_CREDIT_TOPUP_PACKS.find((p) => p.id === 'credits_1000');
  const formatUnitPriceCents = (pack: (typeof AI_CREDIT_TOPUP_PACKS)[number]) =>
    `${(pack.priceCents / pack.credits).toFixed(1)}¢`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="QUORUM Subscription Plans and Billing"
      data-testid="saas-pricing-modal"
      data-theme-mode={isLightMode ? 'light' : 'dark'}
      onClick={closePricingModal}
      className="fixed inset-0 z-[150] flex items-center justify-center bg-black/75 p-3 md:p-6 overflow-y-auto font-mono-num"
    >
      <div
        data-testid="saas-pricing-modal-container"
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-5xl rounded-2xl border p-4 md:p-6 space-y-4 text-xs my-auto ${
          isLightMode
            ? 'bg-white text-zinc-900 border-zinc-200 shadow-2xl'
            : 'border-[#A855F7]/65 bg-[#0B061A] text-[#E2E8F0] shadow-[0_0_48px_rgba(168,85,247,0.35)]'
        }`}
      >
        {/* Header */}
        <div
          className={`flex flex-wrap items-start justify-between gap-3 border-b pb-3 ${
            isLightMode ? 'border-zinc-200' : 'border-[#8B5CF6]/25'
          }`}
        >
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Sparkles
                className={`w-4 h-4 ${isLightMode ? 'text-emerald-600' : 'text-[#00F59B]'}`}
              />
              <h2
                className={`text-base md:text-lg font-bold uppercase tracking-wide ${
                  isLightMode ? 'text-zinc-900' : 'text-white'
                }`}
              >
                QUORUM · Subscription Tiers &amp; Live Execution Access
              </h2>
              <span
                className={`px-2 py-0.5 rounded border text-[10px] font-bold ${
                  isLightMode
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                    : 'bg-[#00F59B]/15 border-[#00F59B]/50 text-[#00F59B]'
                }`}
              >
                Current Tier: {formatTierDisplayName(effectiveRole).toUpperCase()} (
                {aiCreditsBadgeText})
              </span>
            </div>
            <p className={`text-[11px] mt-1 ${isLightMode ? 'text-zinc-600' : 'text-[#C4B5FD]'}`}>
              Non-custodial analytics &amp; BYOK execution terminal · Secure checkout powered by Whop · Cards, Apple Pay &amp; Promo codes accepted · Cancel anytime.
              {attributedInviterCode ? ` (Invite ${attributedInviterCode}: +50 Bonus Credits active)` : ''}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {/* Monthly <-> Annual (-20%) Billing Cycle Toggle */}
            <div
              role="group"
              aria-label="Billing cycle"
              data-testid="pricing-billing-cycle-toggle"
              data-billing-cycle={billingCycle}
              className={`inline-flex items-center p-0.5 rounded-lg border text-[11px] font-bold ${
                isLightMode
                  ? 'bg-zinc-100 border-zinc-300'
                  : 'bg-[#120926] border-[#8B5CF6]/40'
              }`}
            >
              <button
                type="button"
                data-testid="pricing-billing-cycle-monthly"
                aria-pressed={billingCycle === 'monthly'}
                onClick={() => setBillingCycle('monthly')}
                className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                  billingCycle === 'monthly'
                    ? isLightMode
                      ? 'bg-white text-zinc-900 shadow-xs'
                      : 'bg-[#00F59B] text-[#04120a]'
                    : isLightMode
                      ? 'text-zinc-600 hover:text-zinc-900'
                      : 'text-[#C4B5FD] hover:text-white'
                }`}
              >
                Monthly
              </button>
              <button
                type="button"
                data-testid="pricing-billing-cycle-annual"
                aria-pressed={billingCycle === 'annual'}
                onClick={() => setBillingCycle('annual')}
                className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer inline-flex items-center gap-1 ${
                  billingCycle === 'annual'
                    ? isLightMode
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'bg-[#00F59B] text-[#04120a]'
                    : isLightMode
                      ? 'text-zinc-600 hover:text-zinc-900'
                      : 'text-[#C4B5FD] hover:text-white'
                }`}
              >
                <span>Annual</span>
                <span
                  className={`px-1 py-0.2 rounded text-[9px] font-extrabold ${
                    billingCycle === 'annual'
                      ? isLightMode
                        ? 'bg-emerald-800/40 text-white'
                        : 'bg-[#04120a]/20 text-[#04120a]'
                      : isLightMode
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-[#00F59B]/20 text-[#00F59B]'
                  }`}
                >
                  -20%
                </span>
              </button>
            </div>
            <button
              type="button"
              data-testid="pricing-modal-close-btn"
              onClick={closePricingModal}
              className={`px-2.5 py-1 rounded-lg border cursor-pointer flex items-center gap-1 ${
                isLightMode
                  ? 'border-zinc-300 bg-zinc-50 text-zinc-700 hover:bg-zinc-100 hover:text-zinc-900'
                  : 'border-[#8B5CF6]/40 text-[#C4B5FD] hover:text-white'
              }`}
            >
              <X className="w-3.5 h-3.5" />
              <span>Close</span>
            </button>
          </div>
        </div>

        {pricingModalReason && (
          <div
            data-testid="pricing-modal-paywall-reason"
            className={`p-3 rounded-xl border font-bold flex items-center justify-between gap-2 ${
              isLightMode
                ? 'bg-amber-50 border-amber-300 text-amber-900'
                : 'bg-[#F59E0B]/15 border-[#F59E0B] text-[#FDE68A]'
            }`}
          >
            <span>🔒 {pricingModalReason}</span>
            <span
              className={`text-[10px] uppercase px-2 py-0.5 rounded ${
                isLightMode
                  ? 'bg-emerald-600 text-white'
                  : 'bg-[#080512] text-[#00F59B]'
              }`}
            >
              Whop Checkout Ready
            </span>
          </div>
        )}

        {receiptBanner && (
          <div
            role="status"
            data-testid="pricing-modal-receipt-banner"
            className={`p-3 rounded-xl border font-bold flex items-center justify-between gap-2 ${
              isLightMode
                ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                : 'bg-[#00F59B]/15 border-[#00F59B] text-[#00F59B]'
            }`}
          >
            <span>✔ {receiptBanner}</span>
            <button
              type="button"
              onClick={closePricingModal}
              className="px-2.5 py-1 rounded bg-[#00F59B] text-[#04120a] text-[10px] font-bold cursor-pointer"
            >
              Continue Trading →
            </button>
          </div>
        )}

        {/* 4-Tier Pricing Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {pricingTiers.map((tier) => {
            const isCurrent = normalizeSaaSRole(effectiveRole) === tier.id;
            const normalizedHighlighted = pricingHighlightedPlan
              ? normalizeSaaSRole(pricingHighlightedPlan)
              : null;
            const isHighlighted = normalizedHighlighted === tier.id || tier.id === 'quant';
            const computedPrice = computeBillingCyclePrice(tier.priceAmountUsd, billingCycle);
            const annualOption =
              tier.priceAmountUsd > 0
                ? computeBillingCyclePrice(tier.priceAmountUsd, 'annual')
                : null;
            const monthlyAnnualizedUsd = tier.priceAmountUsd * 12;
            const cardFocusOffset = isLightMode
              ? isHighlighted
                ? 'focus-visible:ring-offset-emerald-50'
                : 'focus-visible:ring-offset-zinc-50'
              : isHighlighted
                ? 'focus-visible:ring-offset-[#150B2E]'
                : 'focus-visible:ring-offset-[#110824]';
            const handleCopyInviteLink = () => {
    try {
      void navigator.clipboard?.writeText(userReferralShareUrl);
    } catch {
      // ignore
    }
    setCopiedInvite(true);
    setReceiptBanner(
      `Copied invite link (${userReferralShareUrl})! Friends get +50 AI Credits and you earn +100 Credits per signup.`
    );
    window.setTimeout(() => setCopiedInvite(false), 2500);
  };

  return (
              <div
                key={tier.id}
                data-testid={`pricing-tier-card-${tier.id}`}
                data-billing-cycle={billingCycle}
                className={`min-w-0 rounded-xl p-4 flex flex-col justify-between space-y-3 border transition-all ${
                  isLightMode
                    ? isHighlighted
                      ? 'bg-emerald-50/50 border-emerald-500 shadow-sm'
                      : 'bg-zinc-50 border-zinc-200'
                    : isHighlighted
                      ? 'bg-[#150B2E] border-[#00F59B] shadow-[0_0_24px_rgba(0,245,155,0.18)]'
                      : 'bg-[#110824] border-[#8B5CF6]/35'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-1">
                    <span
                      className={`text-sm font-bold uppercase ${
                        isLightMode ? 'text-zinc-900' : 'text-white'
                      }`}
                    >
                      {tier.name}
                    </span>
                    {tier.badgeText && (
                      <span
                        className={`px-1.5 py-0.5 rounded border text-[10px] leading-tight font-bold ${
                          isLightMode
                            ? 'bg-white border-zinc-300 text-zinc-800'
                            : 'bg-[#080512] border-[#8B5CF6]/50 text-[#E2E8F0]'
                        }`}
                      >
                        {tier.badgeText}
                      </span>
                    )}
                  </div>
                  <div className="flex items-baseline gap-2 flex-wrap">
                    <div
                      data-testid={`pricing-tier-price-${tier.id}`}
                      className={`text-2xl font-extrabold ${
                        isLightMode ? 'text-zinc-900' : 'text-white'
                      }`}
                    >
                      {computedPrice.priceDisplay}
                    </div>
                    {billingCycle === 'annual' && tier.priceAmountUsd > 0 && (
                      <>
                        <span
                          className={`text-xs line-through ${
                            isLightMode ? 'text-zinc-600' : 'text-[#C4B5FD]/85'
                          }`}
                        >
                          ${tier.priceAmountUsd}/mo
                        </span>
                        <span
                          data-testid={`pricing-tier-keep-badge-${tier.id}`}
                          className={`px-1.5 py-0.5 rounded border text-[10px] leading-tight font-extrabold whitespace-nowrap ${
                            isLightMode
                              ? 'bg-emerald-100 border-emerald-300 text-emerald-900'
                              : 'bg-[#00F59B]/15 border-[#00F59B]/45 text-[#00F59B]'
                          }`}
                        >
                          Keep {formatUsdPrice(computedPrice.annualSavingsUsd)}/yr
                        </span>
                      </>
                    )}
                  </div>
                  <div
                    data-testid={`pricing-tier-sublabel-${tier.id}`}
                    className={`text-[10px] font-semibold uppercase tracking-wider break-words ${
                      billingCycle === 'annual' && tier.priceAmountUsd > 0
                        ? isLightMode
                          ? 'text-emerald-700'
                          : 'text-[#00F59B]'
                        : isLightMode
                          ? 'text-zinc-600'
                          : 'text-[#C4B5FD]'
                    }`}
                  >
                    {computedPrice.subLabel}
                  </div>
                  {tier.priceAmountUsd > 0 && annualOption && (
                    <p
                      data-testid={`pricing-tier-anchor-note-${tier.id}`}
                      className={`text-[10px] leading-snug font-medium break-words ${
                        billingCycle === 'annual'
                          ? isLightMode
                            ? 'text-emerald-800'
                            : 'text-[#A7F3D0]'
                          : isLightMode
                            ? 'text-amber-800'
                            : 'text-[#FDE68A]'
                      }`}
                    >
                      {billingCycle === 'annual'
                        ? `Overpay ${formatUsdPrice(computedPrice.annualSavingsUsd)}/yr on monthly (${formatUsdPrice(monthlyAnnualizedUsd)}/yr)`
                        : `Overpay ${formatUsdPrice(annualOption.annualSavingsUsd)}/yr vs Annual (${formatUsdPrice(annualOption.effectiveMonthlyUsd)}/mo)`}
                    </p>
                  )}
                  <p
                    className={`text-[11px] leading-snug ${
                      isLightMode ? 'text-zinc-600' : 'text-[#A78BFA]'
                    }`}
                  >
                    {tier.tagline}
                  </p>
                  <ul
                    className={`space-y-1.5 pt-2 border-t text-[11px] ${
                      isLightMode
                        ? 'border-zinc-200 text-zinc-800'
                        : 'border-[#8B5CF6]/20 text-[#E2E8F0]'
                    }`}
                  >
                    {tier.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-1.5">
                        <CheckCircle2
                          className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${
                            isLightMode ? 'text-emerald-600' : 'text-[#00F59B]'
                          }`}
                        />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="pt-2 space-y-1.5">
                  {tier.id === 'free' ? (
                    <button
                      type="button"
                      disabled={isCurrent}
                      onClick={closePricingModal}
                      className={`w-full py-2 px-3 rounded-lg border font-bold cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/70 focus-visible:ring-offset-1 ${cardFocusOffset} active:scale-[0.98] disabled:active:scale-100 transition-transform duration-75 ${
                        isLightMode
                          ? 'border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-100'
                          : 'border-[#8B5CF6]/40 bg-[#160D2E] text-[#C4B5FD]'
                      }`}
                    >
                      {isCurrent ? 'Current Free Tier' : 'Included Free'}
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        data-testid={`pricing-checkout-btn-${tier.id}`}
                        disabled={billingSubmitting || busyPlan === tier.id}
                        onClick={() =>
                          handleCheckout(tier.id as 'pro' | 'quant' | 'desk', false)
                        }
                        className={`w-full py-2.5 px-3 rounded-lg font-bold uppercase tracking-wide cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/70 focus-visible:ring-offset-1 ${cardFocusOffset} active:scale-[0.98] disabled:active:scale-100 transition-transform duration-75 disabled:opacity-50 ${
                          tier.id === 'quant'
                            ? isLightMode
                              ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                              : 'bg-[#00F59B] hover:bg-[#10B981] text-[#04120a]'
                            : tier.id === 'desk'
                              ? 'bg-[#F59E0B] hover:bg-[#D97706] text-[#080512]'
                              : isLightMode
                                ? 'bg-cyan-50 hover:bg-cyan-100 border border-cyan-600 text-cyan-800'
                                : 'bg-[#22D3EE]/20 hover:bg-[#22D3EE]/30 border border-[#22D3EE] text-[#22D3EE]'
                        }`}
                      >
                        {busyPlan === tier.id
                          ? 'Opening Checkout...'
                          : isCurrent
                            ? `Active · ${tier.name}`
                            : `Upgrade to ${tier.name}`}
                      </button>

                      {isActualOwner && (
                        <button
                          type="button"
                          data-testid={`pricing-admin-instant-unlock-${tier.id}`}
                          disabled={billingSubmitting || busyPlan === `${tier.id}_admin`}
                          onClick={() =>
                            handleCheckout(tier.id as 'pro' | 'quant' | 'desk', true)
                          }
                          className={`w-full py-1 px-2 rounded border text-[10px] font-bold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/70 focus-visible:ring-offset-1 ${cardFocusOffset} active:scale-[0.98] disabled:active:scale-100 transition-transform duration-75 ${
                            isLightMode
                              ? 'border-zinc-300 bg-white text-zinc-700 hover:border-emerald-600 hover:text-zinc-900'
                              : 'border-[#A855F7]/45 bg-[#080512] text-[#C4B5FD] hover:text-white hover:border-[#00F59B]'
                          }`}
                        >
                          [Admin Instant Test Unlock]
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Bottom Bar: AI Compute Credit Top-Up + Stripe Billing Portal + Kalshi Affiliate Link */}
        <div
          className={`grid grid-cols-1 lg:grid-cols-3 gap-3 pt-2 border-t ${
            isLightMode ? 'border-zinc-200' : 'border-[#8B5CF6]/25'
          }`}
        >
          <div
            className={`p-3 rounded-xl border flex flex-col justify-between gap-2.5 ${
              isLightMode
                ? 'bg-zinc-50 border-zinc-200'
                : 'bg-[#120926] border-[#8B5CF6]/35'
            }`}
          >
            <div>
              <div
                className={`font-bold flex items-center gap-1.5 ${
                  isLightMode ? 'text-zinc-900' : 'text-white'
                }`}
              >
                <Zap className={`w-3.5 h-3.5 ${isLightMode ? 'text-emerald-600' : 'text-[#00F59B]'}`} />
                <span>Top Up AI Compute Credits</span>
              </div>
              <p className={`text-[10px] mt-0.5 ${isLightMode ? 'text-zinc-600' : 'text-[#A78BFA]'}`}>
                Instant one-time AI Chat &amp; Search Grounding credit packs
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {AI_CREDIT_TOPUP_PACKS.map((pack) => (
                <button
                  key={pack.id}
                  type="button"
                  data-testid={
                    pack.id === 'credits_250'
                      ? 'pricing-topup-credits-btn'
                      : 'pricing-topup-credits-1000-btn'
                  }
                  disabled={billingSubmitting || busyPlan === pack.id}
                  onClick={() => handleTopUpCredits(pack.id)}
                  className={`w-full min-w-0 px-2 py-1.5 rounded-lg border font-bold text-[10.5px] leading-tight whitespace-nowrap cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/70 focus-visible:ring-offset-1 ${
                    isLightMode ? 'focus-visible:ring-offset-zinc-50' : 'focus-visible:ring-offset-[#120926]'
                  } active:scale-[0.98] disabled:active:scale-100 transition-transform duration-75 ${
                    pack.id === 'credits_1000'
                      ? isLightMode
                        ? 'bg-emerald-600 border-emerald-700 text-white hover:bg-emerald-700'
                        : 'bg-[#00F59B] border-[#00F59B] text-[#04120a] hover:bg-[#10B981]'
                      : isLightMode
                        ? 'bg-emerald-50 border-emerald-600 text-emerald-800 hover:bg-emerald-100'
                        : 'bg-[#00F59B]/20 border-[#00F59B] text-[#00F59B] hover:bg-[#00F59B]/30'
                  }`}
                >
                  {busyPlan === pack.id ? 'Submitting...' : pack.label}
                </button>
              ))}
            </div>
            {starterCreditPack && valueCreditPack && (
              <p
                data-testid="pricing-credits-unit-price-note"
                className={`text-[10px] leading-snug break-words ${
                  isLightMode ? 'text-zinc-600' : 'text-[#C4B5FD]'
                }`}
              >
                <strong className={isLightMode ? 'text-emerald-800' : 'text-[#00F59B]'}>
                  ${valueCreditPack.priceUsd} pack: {formatUnitPriceCents(valueCreditPack)}/credit
                </strong>{' '}
                vs {formatUnitPriceCents(starterCreditPack)}/credit on ${starterCreditPack.priceUsd}{' '}
                pack
              </p>
            )}
          </div>

          <div
            className={`p-3 rounded-xl border flex flex-col justify-between gap-2.5 ${
              isLightMode
                ? 'bg-zinc-50 border-zinc-200'
                : 'bg-[#120926] border-[#8B5CF6]/35'
            }`}
          >
            <div>
              <div
                className={`font-bold flex items-center gap-1.5 ${
                  isLightMode ? 'text-zinc-900' : 'text-white'
                }`}
              >
                <CreditCard
                  className={`w-3.5 h-3.5 ${isLightMode ? 'text-violet-600' : 'text-[#A855F7]'}`}
                />
                <span>Manage Subscription</span>
              </div>
              <p className={`text-[10px] mt-0.5 ${isLightMode ? 'text-zinc-600' : 'text-[#A78BFA]'}`}>
                1-click cancel, downgrade, or download invoices
              </p>
            </div>
            <button
              type="button"
              data-testid="pricing-billing-portal-btn"
              disabled={billingSubmitting || busyPlan === 'portal'}
              onClick={handleBillingPortal}
              className={`w-full px-3 py-1.5 rounded-lg border font-bold cursor-pointer disabled:opacity-50 ${
                isLightMode
                  ? 'bg-white border-zinc-300 text-zinc-900 hover:bg-zinc-100'
                  : 'bg-[#160D2E] border-[#A855F7] text-white hover:bg-[#A855F7]/25'
              }`}
            >
              {busyPlan === 'portal' ? 'Opening...' : 'Billing Portal'}
            </button>
          </div>

          <div
            className={`p-3 rounded-xl border flex flex-col justify-between gap-2.5 overflow-hidden ${
              isLightMode
                ? 'bg-zinc-50 border-emerald-300'
                : 'bg-[#120926] border-[#00F59B]/35'
            }`}
          >
            <div>
              <div
                className={`font-bold flex items-center gap-1.5 ${
                  isLightMode ? 'text-zinc-900' : 'text-white'
                }`}
              >
                <Shield
                  className={`w-3.5 h-3.5 ${isLightMode ? 'text-emerald-600' : 'text-[#00F59B]'}`}
                />
                <span>Need a Kalshi Account?</span>
              </div>
              <p className={`text-[10px] mt-0.5 ${isLightMode ? 'text-zinc-600' : 'text-[#A78BFA]'}`}>
                Auto-copies code{' '}
                <strong className={isLightMode ? 'text-emerald-700' : 'text-[#00F59B]'}>
                  {kalshiPromoCode}
                </strong>{' '}
                &amp; opens Kalshi sign-up
              </p>
            </div>
            <button
              type="button"
              onClick={handleClaimReferral}
              data-testid="pricing-kalshi-referral-link"
              className={`w-full px-3 py-1.5 rounded-lg font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                isLightMode
                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                  : 'bg-[#00F59B] text-[#04120a] hover:bg-[#10B981]'
              }`}
            >
              <Copy className="w-3 h-3 shrink-0" />
              <span className="truncate">Claim Kalshi Referral Bonus →</span>
              <ExternalLink className="w-3 h-3 shrink-0" />
            </button>
          </div>
        </div>

        {/* Direct Beta Pay via Cash App ($Nasiveu) */}
        <div
          data-testid="pricing-cashapp-direct-strip"
          className={`p-3 rounded-xl border flex flex-wrap items-center justify-between gap-2.5 text-[11px] ${
            isLightMode
              ? 'bg-emerald-50 border-emerald-300 text-zinc-900'
              : 'bg-[#0b1f16] border-[#00D632]/50 text-[#E2E8F0]'
          }`}
        >
          <div className="min-w-0 flex-1">
            <div className="font-bold flex flex-wrap items-center gap-1.5">
              <span className={isLightMode ? 'text-emerald-700' : 'text-[#00D632]'}>
                Pay Directly with Cash App:
              </span>
              <code
                className={`px-1.5 py-0.5 rounded font-bold ${
                  isLightMode
                    ? 'bg-white border border-emerald-300 text-emerald-800'
                    : 'bg-[#080512] border border-[#00D632]/40 text-[#00F59B]'
                }`}
              >
                {CASH_APP_TAG}
              </code>
            </div>
            <p className={`text-[10px] mt-0.5 ${isLightMode ? 'text-zinc-600' : 'text-zinc-300'}`}>
              Send your plan amount ($29 Pro · $99 Quant · $299 Desk · $9/$29 Credits) and put your
              QUORUM account email in the Cash App note for fast manual unlock.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            <button
              type="button"
              data-testid="pricing-copy-cashapp-btn"
              onClick={handleCopyCashApp}
              className={`px-3 py-1.5 rounded-lg font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                isLightMode
                  ? 'bg-white border border-emerald-500 text-emerald-800 hover:bg-emerald-100'
                  : 'bg-[#080512] border border-[#00D632]/60 text-[#00F59B] hover:bg-[#00D632]/15'
              }`}
            >
              <Copy className="w-3 h-3" />
              <span>{copiedCashApp ? `Copied ${CASH_APP_TAG} ✓` : `Copy ${CASH_APP_TAG}`}</span>
            </button>
            <a
              href={CASH_APP_URL}
              target="_blank"
              rel="noopener noreferrer"
              data-testid="pricing-open-cashapp-link"
              className={`px-3 py-1.5 rounded-lg font-bold inline-flex items-center gap-1.5 transition-colors ${
                isLightMode
                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                  : 'bg-[#00D632] hover:bg-[#00b82b] text-[#04120a]'
              }`}
            >
              <span>Open Cash App</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>

        {/* Peer-to-Peer Viral Referral Strip */}
        <div
          data-testid="pricing-referral-invite-strip"
          className={`p-2.5 rounded-xl border flex flex-wrap items-center justify-between gap-2 text-[11px] ${
            isLightMode
              ? 'bg-emerald-50/70 border-emerald-200 text-zinc-800'
              : 'bg-[#120926] border-[#10B981]/35 text-[#E2E8F0]'
          }`}
        >
          <div className="min-w-0">
            <strong className={isLightMode ? 'text-emerald-800' : 'text-[#00F59B]'}>
              Invite Friends · Earn +100 AI Credits Each:
            </strong>{' '}
            Friends receive <strong>+50 Bonus AI Credits</strong> on signup via code{' '}
            <code className="font-bold">{userReferralCode || 'QRM-INVITE'}</code>.
          </div>
          <button
            type="button"
            data-testid="pricing-copy-referral-btn"
            onClick={handleCopyInviteLink}
            className={`px-3 py-1 rounded-lg font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              isLightMode
                ? 'bg-white border border-emerald-400 text-emerald-800 hover:bg-emerald-100'
                : 'bg-[#080512] border border-[#00F59B]/55 text-[#00F59B] hover:bg-[#00F59B]/15'
            }`}
          >
            <Copy className="w-3 h-3" />
            <span>{copiedInvite ? 'Copied Invite URL ✓' : 'Copy Invite Link'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
