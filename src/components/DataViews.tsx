import React from 'react';
import { ExternalLink, Lock } from 'lucide-react';
import { useSaaS } from '../context/SaaSContext';
import { UserTier } from '../simulation/saasEngine';

export { TerminalView } from './views/TerminalView';
export { MyBookView } from './views/MyBookView';
export { RemoteView } from './views/RemoteView';
export { AIAgentsView } from './views/AIAgentsView';
export { StrategiesView } from './views/StrategiesView';
export { PositionsView } from './views/PositionsView';
export { SignalsView } from './views/SignalsView';
export { WhaleAlertView } from './views/WhaleAlertView';
export { PerpetualsView } from './views/PerpetualsView';
export { ScriptsView } from './views/ScriptsView';
export { BacktestView } from './views/BacktestView';
export { HistoryView } from './views/HistoryView';
export { ProfilesView } from './views/ProfilesView';
export { SettingsView } from './views/SettingsView';
export { ApiKeysView } from './views/ApiKeysView';
export { LogsView } from './views/LogsView';
export { PrivacyView } from './views/PrivacyView';
export { GuideView } from './views/GuideView';
export { DiscordView, DiscordView as LiveChatView } from './views/DiscordView';
export { StatCard, WinRateRadialCard } from './DashboardView';

export const KalshiReferralBanner: React.FC<{ compact?: boolean }> = ({
  compact = false,
}) => {
  const { kalshiPromoCode, claimKalshiReferralBonus } = useSaaS();
  return (
    <div
      data-testid="kalshi-affiliate-referral-banner"
      className={`rounded-lg border border-[#10B981]/35 bg-[var(--bg-surface,#141413)] flex flex-wrap items-center justify-between gap-3 font-mono-num ${
        compact ? 'px-3 py-2 text-[11px]' : 'p-3.5 sm:p-4 text-xs'
      }`}
    >
      <div className="flex items-center gap-2 min-w-0">
        <span className="w-2 h-2 rounded-full bg-[#10B981] shrink-0" />
        <span className="text-[var(--text-primary,#F5F5F3)] font-medium leading-snug">
          Kalshi exchange partner link — Promo Code{' '}
          <strong className="text-[#10B981]">{kalshiPromoCode}</strong> auto-copies when claiming:
        </span>
      </div>
      <button
        type="button"
        onClick={() => void claimKalshiReferralBonus('whale_alert_banner')}
        data-testid="kalshi-affiliate-referral-cta"
        className="px-3 py-2 min-h-[38px] sm:min-h-0 rounded-md bg-[#10B981] hover:bg-[#059669] text-[#04120a] font-bold inline-flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer"
      >
        <span>Claim Kalshi Referral Bonus →</span>
        <ExternalLink className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};

export const TierPaywallLockCard: React.FC<{
  requiredTier: Exclude<UserTier, 'owner'>;
  title: string;
  description: string;
  ctaLabel: string;
  testId?: string;
}> = ({ requiredTier, title, description, ctaLabel, testId }) => {
  const { openPricingModal } = useSaaS();
  const tierBadgeLabel =
    requiredTier === 'pro'
      ? 'PRO'
      : requiredTier === 'autopilot'
        ? 'QUANT'
        : requiredTier === 'lifetime'
          ? 'DESK'
          : 'FREE';
  return (
    <div
      data-testid={testId || `tier-paywall-card-${requiredTier}`}
      className="p-4 sm:p-5 rounded-lg bg-[var(--bg-surface,#141413)] border border-[var(--border-subtle,#242422)] flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 text-xs shadow-sm"
    >
      <div className="space-y-1 min-w-0">
        <div className="font-semibold text-[var(--text-primary,#F5F5F3)] flex flex-wrap items-center gap-2">
          <Lock className="w-3.5 h-3.5 text-[var(--text-secondary,#A1A09A)] shrink-0" />
          <span>{title}</span>
          <span className="px-1.5 py-0.5 rounded text-[9px] font-mono-num font-bold tracking-wider uppercase border border-[#10B981]/35 bg-[#10B981]/10 text-[#10B981]">
            {tierBadgeLabel}
          </span>
        </div>
        <p className="text-[11px] text-[var(--text-secondary,#A1A09A)] leading-relaxed">
          {description}
        </p>
      </div>
      <button
        type="button"
        data-testid={testId ? `${testId}-btn` : `unlock-${requiredTier}-btn`}
        onClick={() => openPricingModal(title, requiredTier)}
        className="w-full sm:w-auto px-3.5 py-2 min-h-[40px] sm:min-h-0 rounded-md border border-[#10B981]/45 bg-[#10B981]/12 hover:bg-[#10B981]/22 text-[#10B981] font-semibold shrink-0 cursor-pointer transition-colors"
      >
        {ctaLabel}
      </button>
    </div>
  );
};

export const FeatureGate: React.FC<{
  allowed: boolean;
  requiredTier: Exclude<UserTier, 'owner'>;
  title: string;
  description: string;
  ctaLabel?: string;
  testId?: string;
  children: React.ReactNode;
}> = ({
  allowed,
  requiredTier,
  title,
  description,
  ctaLabel,
  testId,
  children,
}) => {
  if (allowed) {
    return <>{children}</>;
  }
  const tierName =
    requiredTier === 'pro'
      ? 'Pro · $29/mo'
      : requiredTier === 'autopilot'
        ? 'Quant · $99/mo'
        : requiredTier === 'lifetime'
          ? 'Desk · $299/mo'
          : 'Free · $0';
  return (
    <TierPaywallLockCard
      requiredTier={requiredTier}
      title={title}
      description={description}
      ctaLabel={ctaLabel || `View ${tierName}`}
      testId={testId || `feature-gate-${requiredTier}`}
    />
  );
};

