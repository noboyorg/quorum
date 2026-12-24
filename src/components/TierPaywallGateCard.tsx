import React from 'react';
import { Lock, ArrowUpRight, CheckCircle2, ShieldAlert } from 'lucide-react';
import {
  TIER_METADATA,
  type SubscriptionTier,
} from '../utils/tierEntitlements';

interface TierPaywallGateCardProps {
  viewName: string;
  requiredTier: Exclude<SubscriptionTier, 'free'>;
  currentTier: SubscriptionTier;
  reason?: string;
  onUpgrade: (targetTier: Exclude<SubscriptionTier, 'free'>) => void;
  onBackToDashboard?: () => void;
}

const BADGE_CLASSES: Record<Exclude<SubscriptionTier, 'free'>, string> = {
  pro: 'bg-[#10B981]/15 text-[#34D399] border-[#10B981]/40',
  quant: 'bg-[#F59E0B]/15 text-[#FBBF24] border-[#F59E0B]/40',
  desk: 'bg-[#A78BFA]/15 text-[#C4B5FD] border-[#A78BFA]/40',
};

const CTA_CLASSES: Record<Exclude<SubscriptionTier, 'free'>, string> = {
  pro: 'bg-[#10B981] hover:bg-[#059669] text-[#050807]',
  quant: 'bg-[#F59E0B] hover:bg-[#D97706] text-[#050807]',
  desk: 'bg-[#A78BFA] hover:bg-[#8B5CF6] text-[#050807]',
};

export const TierPaywallGateCard: React.FC<TierPaywallGateCardProps> = ({
  viewName,
  requiredTier,
  currentTier,
  reason,
  onUpgrade,
  onBackToDashboard,
}) => {
  const reqMeta = TIER_METADATA[requiredTier];
  const curMeta = TIER_METADATA[currentTier];

  return (
    <div
      data-testid={`tier-paywall-gate-${viewName.toLowerCase().replace(/\s+/g, '-')}`}
      data-required-tier={requiredTier}
      data-current-tier={currentTier}
      className="flex items-center justify-center min-h-[420px] p-6"
    >
      <div className="w-full max-w-lg rounded-xl border border-[#242422] bg-[#141413] p-6 shadow-xl space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg border border-[#242422] bg-[#0D0D0C] flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5 text-[#A1A09A]" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base font-semibold text-[#F5F5F3]">
                  {viewName} Locked
                </h2>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border font-mono-num text-[10px] font-bold uppercase tracking-wider ${BADGE_CLASSES[requiredTier]}`}
                >
                  <Lock className="w-2.5 h-2.5" />
                  {reqMeta.badgeLabel} · {reqMeta.priceLabel}
                </span>
              </div>
              <p className="text-xs text-[#6E6D68] mt-0.5">
                Current Plan: <span className="text-[#A1A09A] font-medium">{curMeta.label}</span>
              </p>
            </div>
          </div>
        </div>

        <p className="text-sm text-[#A1A09A] leading-relaxed">
          {reason ||
            `${viewName} requires the ${reqMeta.label} plan (${reqMeta.priceLabel}). Experience Mode changes layout density only and never unlocks features above your active subscription tier.`}
        </p>

        <div className="rounded-lg border border-[#242422] bg-[#0D0D0C] p-3.5 space-y-2">
          <div className="text-[11px] font-mono-num uppercase tracking-wider text-[#6E6D68]">
            Included in {reqMeta.label} ({reqMeta.priceLabel})
          </div>
          <ul className="space-y-1.5">
            {reqMeta.highlights.map((item) => (
              <li key={item} className="flex items-start gap-2 text-xs text-[#D6D5CF]">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#10B981] shrink-0 mt-0.5" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="flex items-center gap-2 text-[11px] text-[#6E6D68]">
          <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
          <span>Enforced on both client UI and backend API routes.</span>
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-1">
          {onBackToDashboard && (
            <button
              type="button"
              onClick={onBackToDashboard}
              className="px-3.5 py-2 rounded-lg border border-[#242422] bg-[#0D0D0C] text-xs font-medium text-[#A1A09A] hover:text-[#F5F5F3] hover:border-[#333330] transition-colors cursor-pointer"
            >
              Back to Dashboard
            </button>
          )}
          <button
            type="button"
            data-testid={`tier-paywall-upgrade-btn-${requiredTier}`}
            onClick={() => onUpgrade(requiredTier)}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${CTA_CLASSES[requiredTier]}`}
          >
            <span>Upgrade to {reqMeta.label}</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
