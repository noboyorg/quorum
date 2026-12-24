import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Terminal,
  BookOpen,
  Smartphone,
  Bot,
  LayoutDashboard,
  LayoutGrid,
  Zap,
  Crosshair,
  Radio,
  Waves,
  Infinity as InfinityIcon,
  FileCode2,
  FlaskConical,
  Clock,
  User,
  Settings,
  Key,
  ScrollText,
  Shield,
  BookMarked,
  MessageSquare,
  Radar,
  Maximize2,
  ChevronDown,
  ChevronRight,
  ArrowUpDown,
  RefreshCw,
  GitMerge,
  Lock,
} from 'lucide-react';
import { useSaaS } from '../context/SaaSContext';
import {
  evaluateViewEntitlement,
  type SubscriptionTier,
} from '../utils/tierEntitlements';
import {
  EXPERIENCE_MODE_OPTIONS,
  ExperienceMode,
  SimulationState,
  computePortfolioMetrics,
  buildSidebarLayoutState,
  filterSidebarLayoutForExperienceMode,
  getDisplayLabelForSidebarView,
  SidebarLayoutItemDescriptor,
} from '../simulation/engine';

import { useTelemetry } from '../context/TelemetryContext';
import {
  ACTIVE_STRATEGIES_EVENT_NAME,
  ACTIVE_STRATEGIES_STORAGE_KEY,
  DEFAULT_ACTIVE_STRATEGIES_COUNT,
} from './views/StrategiesView';
import { PWAInstallButton } from './PWAInstallButton';
import { moveFocusWithinContainer } from '../utils/responsiveDeviceGuards';
import { shouldShowSidebarBottomFade } from '../utils/upgradeCta';
import { LivePnlTicker } from './LivePnlTicker';
import { useSettlementPulse } from '../hooks/useSettlementPulse';

interface SidebarProps {
  activeView: string;
  onSelectView: (view: string) => void;
  simState: SimulationState;
  streamerMode?: boolean;
  experienceMode?: ExperienceMode;
  onChangeExperienceMode?: (mode: ExperienceMode) => void;
  onSyncKalshiWallet?: () => void;
  walletSyncing?: boolean;
  walletSourceLabel?: string;
}

const ITEM_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  'Multi-Monitor': LayoutGrid,
  Terminal,
  'My Book': BookOpen,
  Remote: Smartphone,
  'AI Agents': Bot,
  'Team Sync': GitMerge,
  Dashboard: LayoutDashboard,
  Strategies: Zap,
  Positions: Crosshair,
  Signals: Radio,
  'Whale Alert': Waves,
  Perpetuals: InfinityIcon,
  Scripts: FileCode2,
  Backtest: FlaskConical,
  History: Clock,
  Profiles: User,
  Settings,
  'API Keys': Key,
  Logs: ScrollText,
  Privacy: Shield,
  Guide: BookMarked,
  Discord: MessageSquare,
};

function formatSidebarBadgeText(label: string, badgeText: string | null): string | null {
  if (!badgeText) return null;
  if (label === 'Whale Alert') {
    const numeric = Number(badgeText.replace(/,/g, ''));
    if (Number.isFinite(numeric) && numeric >= 1000) {
      return `${(numeric / 1000).toFixed(1)}k`;
    }
  }
  return badgeText;
}

function getBadgeToneClasses(tone: SidebarLayoutItemDescriptor['badgeTone']): string {
  switch (tone) {
    case 'emerald':
      return 'text-[#10B981]';
    case 'amber':
      return 'text-[#A1A09A]';
    case 'cyan':
      return 'text-[#A1A09A]';
    case 'purple':
      return 'text-[#A1A09A]';
    default:
      return 'text-[#6E6D68]';
  }
}

const MEDIUM_CORE_VIEWS: {
  canonicalView: string;
  displayLabel: string;
  Icon: React.ComponentType<{ className?: string }>;
}[] = [
  { canonicalView: 'Dashboard', displayLabel: 'Trade', Icon: LayoutDashboard },
  { canonicalView: 'Positions', displayLabel: 'Positions', Icon: Crosshair },
  { canonicalView: 'Signals', displayLabel: 'Markets', Icon: Radio },
  { canonicalView: 'Agent Hub', displayLabel: 'AI Council', Icon: Bot },
  { canonicalView: 'Control Center', displayLabel: 'Control Center', Icon: Settings },
];

const TIER_PILL_STYLES: Record<Exclude<SubscriptionTier, 'free'>, string> = {
  pro: 'bg-[#10B981]/15 text-[#34D399] border-[#10B981]/30',
  quant: 'bg-[#F59E0B]/15 text-[#FBBF24] border-[#F59E0B]/30',
  desk: 'bg-[#A78BFA]/15 text-[#C4B5FD] border-[#A78BFA]/30',
};

const EXPERIENCE_MODE_META: Record<ExperienceMode, { label: string; subtitle: string }> = {
  beginner: { label: 'Easy', subtitle: '6 core views · Plain English' },
  medium: { label: 'Trader', subtitle: '14 views · Spreads & Backtest' },
  advanced: { label: 'Quant', subtitle: 'All 20+ views · Full Desk' },
};

export const Sidebar: React.FC<SidebarProps> = ({
  activeView,
  onSelectView,
  simState,
  streamerMode = false,
  experienceMode = 'advanced',
  onChangeExperienceMode,
  onSyncKalshiWallet,
  walletSyncing = false,
  walletSourceLabel = 'Snapshot mode',
}) => {
  const telemetry = useTelemetry();
  const { effectiveRole, user } = useSaaS();
  const navRef = useRef<HTMLElement | null>(null);
  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>({});
  const pinActiveToSectionTop = false;
  const metrics = computePortfolioMetrics(simState);
  const isHub = activeView === 'Agent Hub';
  const isLegalTrust = activeView === 'Legal & Trust' || activeView === 'Privacy';

  // Anchor wallet & nav counters strictly to single-source TelemetryContext so they never flip on navigation
  const unifiedBalanceUsd =
    telemetry.equityUsd > 0 || !telemetry.loading ? telemetry.equityUsd : simState.balance;
  const unifiedCashUsd =
    telemetry.cashUsd > 0 || !telemetry.loading ? telemetry.cashUsd : simState.balance;
  const unifiedPositionsUsd = telemetry.positionsValueUsd;
  const unifiedCostBasisUsd = telemetry.openExposureUsd;
  const unifiedRealizedPnlUsd = telemetry.settledRealizedPnlUsd;
  const { activePulse: settlementPulse } = useSettlementPulse();
  const [activeStrategiesCount, setActiveStrategiesCount] = useState<number>(() => {
    try {
      const saved = window.localStorage.getItem(ACTIVE_STRATEGIES_STORAGE_KEY);
      if (saved !== null) {
        const parsed = Number(saved);
        if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 4) return Math.round(parsed);
      }
    } catch {
      /* ignore storage restrictions */
    }
    return DEFAULT_ACTIVE_STRATEGIES_COUNT;
  });

  useEffect(() => {
    const onStrategiesUpdated = (evt: Event) => {
      const next = (evt as CustomEvent<number>).detail;
      if (typeof next === 'number' && Number.isFinite(next) && next >= 0) {
        setActiveStrategiesCount(Math.round(next));
      }
    };
    window.addEventListener(ACTIVE_STRATEGIES_EVENT_NAME, onStrategiesUpdated);
    return () => {
      window.removeEventListener(ACTIVE_STRATEGIES_EVENT_NAME, onStrategiesUpdated);
    };
  }, []);

  const unifiedSignalsScanned = telemetry.markets.length;
  const unifiedOpenPosCount = telemetry.openPositions.length;
  const activeBookCount = telemetry.markets.length;
  const activeWhaleAlertsCount = telemetry.markets.filter((m) => m.volume24h >= 40000).length;

  const stableSimForLayout = useMemo(
    () => ({
      ...simState,
      pendingOrders: activeBookCount,
      openPositions: unifiedOpenPosCount,
      signalsScanned: unifiedSignalsScanned,
      forgedCount: activeStrategiesCount,
      whalesSeen: activeWhaleAlertsCount,
    }),
    [
      simState,
      activeBookCount,
      unifiedOpenPosCount,
      unifiedSignalsScanned,
      activeStrategiesCount,
      activeWhaleAlertsCount,
    ]
  );

  const rawSidebarLayout = useMemo(
    () =>
      buildSidebarLayoutState(stableSimForLayout, activeView, {
        collapsedSections,
        pinActiveToSectionTop,
      }),
    [
      stableSimForLayout.botAlive,
      stableSimForLayout.pendingOrders,
      stableSimForLayout.openPositions,
      stableSimForLayout.maxPositions,
      stableSimForLayout.forgedCount,
      stableSimForLayout.signalsScanned,
      stableSimForLayout.whalesSeen,
      stableSimForLayout.live,
      activeView,
      collapsedSections,
    ]
  );

  const sidebarLayout = useMemo(
    () => filterSidebarLayoutForExperienceMode(rawSidebarLayout, experienceMode),
    [rawSidebarLayout, experienceMode]
  );

  const navScrollRef = useRef<HTMLDivElement | null>(null);
  const [showBottomFade, setShowBottomFade] = useState(false);

  const recomputeBottomFade = useCallback(() => {
    const el = navScrollRef.current;
    if (!el) {
      setShowBottomFade(false);
      return;
    }
    const next = shouldShowSidebarBottomFade({
      scrollTop: el.scrollTop,
      clientHeight: el.clientHeight,
      scrollHeight: el.scrollHeight,
    });
    setShowBottomFade((prev) => (prev === next ? prev : next));
  }, []);

  useEffect(() => {
    recomputeBottomFade();
    const scrollEl = navScrollRef.current;
    const navEl = navRef.current;
    if (!scrollEl || typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', recomputeBottomFade);
      return () => window.removeEventListener('resize', recomputeBottomFade);
    }
    const observer = new ResizeObserver(() => recomputeBottomFade());
    observer.observe(scrollEl);
    if (navEl) observer.observe(navEl);
    window.addEventListener('resize', recomputeBottomFade);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', recomputeBottomFade);
    };
  }, [
    recomputeBottomFade,
    sidebarLayout.totalVisibleItemsCount,
    collapsedSections,
    experienceMode,
  ]);

  const toggleSection = (title: string) => {
    setCollapsedSections((prev) => ({ ...prev, [title]: !prev[title] }));
  };

  return (
    <aside
      data-testid="primary-sidebar"
      data-experience-mode={experienceMode}
      data-pin-active-top="false"
      data-visible-items-count={sidebarLayout.totalVisibleItemsCount}
      className="w-[220px] h-full bg-[#0D0D0C] border-r border-[#242422] flex flex-col min-h-0 shrink-0 select-none overflow-hidden"
    >
      {/* Compact Experience Mode Switcher — makes Easy / Trader / Quant visibly distinct */}
      <div className="shrink-0 px-2 pt-2 pb-1.5 border-b border-[#242422] bg-[#0D0D0C]">
        <div
          className="grid grid-cols-3 gap-0.5 p-0.5 rounded-md bg-[#141413] border border-[#242422]"
          role="group"
          aria-label="Experience Mode"
        >
          {(['beginner', 'medium', 'advanced'] as ExperienceMode[]).map((modeKey) => {
            const isSelected = experienceMode === modeKey;
            return (
              <button
                key={modeKey}
                type="button"
                data-testid={`sidebar-mode-${modeKey}`}
                aria-pressed={isSelected}
                onClick={() => onChangeExperienceMode?.(modeKey)}
                className={`px-1 py-1 rounded text-[10px] font-semibold tracking-wide transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-[#10B981]/20 text-[#34D399] border border-[#10B981]/40'
                    : 'text-[#6E6D68] hover:text-[#A1A09A] border border-transparent'
                }`}
              >
                {EXPERIENCE_MODE_META[modeKey].label}
              </button>
            );
          })}
        </div>
        <div
          data-testid="sidebar-mode-subtitle"
          className="mt-1 px-0.5 text-[10px] text-[#6E6D68] font-mono-num truncate text-center"
        >
          {EXPERIENCE_MODE_META[experienceMode].subtitle}
        </div>
      </div>

      {/* Dedicated Scrollable Navigation Viewport with subtle bottom fade mask so overflowing items fade cleanly */}
      <div className="relative flex-1 min-h-0 flex flex-col">
        <div
          ref={navScrollRef}
          onScroll={recomputeBottomFade}
          data-testid="sidebar-nav-scroll"
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain"
        >
          <nav
            ref={navRef}
            onKeyDown={(evt) => {
              if (evt.key === 'ArrowDown') {
                evt.preventDefault();
                moveFocusWithinContainer(navRef.current, document.activeElement, 'next');
              } else if (evt.key === 'ArrowUp') {
                evt.preventDefault();
                moveFocusWithinContainer(navRef.current, document.activeElement, 'prev');
              }
            }}
            className="flex flex-col gap-0.5 px-2 pt-2 pb-6"
            aria-label="Primary Sidebar Navigation"
          >
          {sidebarLayout.sections.map((sec) => {
            const sectionSlug = sec.title.toLowerCase().replace(/\s+/g, '-');
            const formattedSectionTitle =
              sec.title.charAt(0).toUpperCase() + sec.title.slice(1).toLowerCase();
            return (
              <div
                key={sec.title}
                data-testid={`sidebar-section-${sectionSlug}`}
                data-collapsed={sec.isCollapsed ? 'true' : 'false'}
                className="flex flex-col gap-0.5 shrink-0"
              >
                <button
                  type="button"
                  data-testid={`sidebar-section-toggle-${sectionSlug}`}
                  aria-expanded={!sec.isCollapsed}
                  onClick={() => toggleSection(sec.title)}
                  className="flex flex-row w-full items-center justify-between px-2.5 py-1 text-[11px] font-medium text-[#6E6D68] hover:text-[#A1A09A] transition-colors cursor-pointer shrink-0"
                >
                  <span className="flex items-center gap-1.5">
                    <span>{formattedSectionTitle}</span>
                    {sec.isCollapsed && sec.hasActiveItem && (
                      <span
                        data-testid={`sidebar-section-collapsed-active-dot-${sectionSlug}`}
                        className="w-1.5 h-1.5 rounded-full bg-[#10B981]"
                      />
                    )}
                  </span>
                  {sec.isCollapsed ? (
                    <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                  )}
                </button>

                {!sec.isCollapsed && (
                  <div className="flex flex-col gap-0.5">
                    {sec.visibleItems
                      .filter((item) => item.label !== 'Privacy' && item.label !== 'Legal & Trust')
                      .map((item) => {
                        const Icon = ITEM_ICONS[item.label] || Terminal;
                        const itemSlug = item.label.toLowerCase().replace(/\s+/g, '-');
                        const displayLabel = getDisplayLabelForSidebarView(
                          item.label,
                          experienceMode
                        );
                        const formattedBadge = formatSidebarBadgeText(item.label, item.badgeText);
                        const decision = evaluateViewEntitlement(
                          item.label,
                          effectiveRole,
                          user?.email,
                          experienceMode
                        );
                        const isTierLocked = !decision.allowed && decision.requiredTier !== 'free';
                        const lockedTier = isTierLocked
                          ? (decision.requiredTier as Exclude<SubscriptionTier, 'free'>)
                          : null;
                        return (
                          <button
                            key={item.label}
                            type="button"
                            aria-label={
                              lockedTier
                                ? `${item.label} (${decision.requiredTierMeta.label} required)`
                                : item.label
                            }
                            aria-current={item.isActive ? 'page' : undefined}
                            data-testid={`sidebar-nav-item-${itemSlug}`}
                            data-active={item.isActive ? 'true' : 'false'}
                            data-tier-locked={isTierLocked ? 'true' : 'false'}
                            data-required-tier={decision.requiredTier}
                            data-rendered-index={item.renderedIndex}
                            data-canonical-index={item.canonicalIndex}
                            onClick={() => onSelectView(item.label)}
                            className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md text-xs transition-colors cursor-pointer shrink-0 border-l-2 ${
                              item.isActive
                                ? 'bg-[#1C1C1A] border-l-[#10B981] border-y border-r border-y-[#242422] border-r-[#242422] text-[#F5F5F3] font-medium'
                                : 'border-l-transparent text-[#A1A09A] hover:bg-[#1C1C1A] hover:text-[#F5F5F3]'
                            }`}
                          >
                            <span className="flex items-center gap-2.5 min-w-0 flex-1">
                              <Icon
                                className={`w-3.5 h-3.5 shrink-0 ${
                                  item.isActive
                                    ? 'text-[#F5F5F3]'
                                    : isTierLocked
                                      ? 'text-[#52524E]'
                                      : 'text-[#6E6D68]'
                                }`}
                              />
                              <span className={`truncate ${isTierLocked ? 'opacity-80' : ''}`}>
                                {displayLabel}
                              </span>
                            </span>

                            {lockedTier ? (
                              <span
                                data-testid={`sidebar-item-lock-${itemSlug}`}
                                className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border font-mono-num text-[9px] font-semibold uppercase leading-none shrink-0 ${
                                  TIER_PILL_STYLES[lockedTier]
                                }`}
                              >
                                <Lock className="w-2.5 h-2.5" />
                                {decision.requiredTierMeta.badgeLabel}
                              </span>
                            ) : (
                              formattedBadge && (
                                <span
                                  data-testid={`sidebar-item-badge-${itemSlug}`}
                                  className={`font-mono-num text-[11px] tabular-nums shrink-0 text-right ${getBadgeToneClasses(
                                    item.badgeTone
                                  )}`}
                                >
                                  {formattedBadge}
                                </span>
                              )
                            )}
                          </button>
                        );
                      })}
                  </div>
                )}
              </div>
            );
          })}
          </nav>
        </div>
        <div
          aria-hidden="true"
          data-testid="sidebar-nav-bottom-fade"
          data-fade-visible={showBottomFade ? 'true' : 'false'}
          className={`sidebar-nav-bottom-fade pointer-events-none absolute inset-x-0 bottom-0 h-9 z-10 transition-opacity duration-200 ${
            showBottomFade ? 'opacity-100' : 'opacity-0'
          }`}
        />
      </div>

      {/* Bottom Pinned Footer (shrink-0 so scrollable nav never clips into footer) */}
      <div className="shrink-0 p-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom))] space-y-1.5 border-t border-[#242422] bg-[#0D0D0C]">
        {/* 1. Agent Hub 3D spatial link */}
        <button
          type="button"
          aria-label="AGENT HUB"
          onClick={() => onSelectView('Agent Hub')}
          className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-md border text-xs font-medium transition-colors cursor-pointer ${
            isHub
              ? 'bg-[#1C1C1A] border-[#333330] border-l-2 border-l-[#10B981] text-[#F5F5F3]'
              : 'bg-[#141413] border-[#242422] text-[#A1A09A] hover:bg-[#1C1C1A] hover:text-[#F5F5F3]'
          }`}
        >
          <span>Agent Hub (3D)</span>
          <Radar className="w-3.5 h-3.5 text-[#A1A09A] shrink-0" />
        </button>

        {/* 2. Kalshi Wallet Card */}
        <div
          key={`wallet-card-${settlementPulse ? settlementPulse.id : 'idle'}`}
          data-testid="sidebar-wallet-card"
          data-settlement-pulse={settlementPulse ? settlementPulse.tone : 'idle'}
          style={
            settlementPulse
              ? ({
                  '--pnl-glow-strength': String(settlementPulse.intensity),
                } as React.CSSProperties)
              : undefined
          }
          className={`p-2.5 rounded-lg border border-[#242422] bg-[#141413] transition-colors ${
            settlementPulse
              ? settlementPulse.tone === 'win'
                ? 'quorum-pnl-card-glow-win'
                : 'quorum-pnl-card-glow-loss'
              : ''
          }`}
        >
          <div className="flex items-center justify-between">
            <span
              data-testid="sidebar-wallet-title"
              className="text-xs font-medium text-[#A1A09A]"
            >
              {telemetry.kalshiVerified ? 'Kalshi Wallet' : 'Paper Wallet'}
            </span>
            <div className="flex items-center gap-1">
              {onSyncKalshiWallet && (
                <button
                  type="button"
                  data-testid="sidebar-wallet-sync-btn"
                  aria-label="Sync Live Kalshi Wallet Balance"
                  title="Sync live Kalshi account cash & contract value"
                  onClick={onSyncKalshiWallet}
                  className="p-1 rounded text-[#A1A09A] hover:text-[#F5F5F3] hover:bg-[#1C1C1A] transition-colors cursor-pointer"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${walletSyncing ? 'animate-spin' : ''}`}
                  />
                </button>
              )}
              <button
                type="button"
                aria-label="Open Wallet Positions"
                onClick={() => onSelectView('Positions')}
                className="p-1 rounded text-[#6E6D68] hover:text-[#F5F5F3] hover:bg-[#1C1C1A] transition-colors cursor-pointer"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
          <div
            data-testid="sidebar-wallet-balance"
            className="font-mono-num text-lg 2xl:text-xl font-semibold text-[#F5F5F3] mt-0.5 tabular-nums tracking-tight"
          >
            {streamerMode
              ? '$•••.••'
              : `$${unifiedBalanceUsd.toLocaleString('en-US', {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}`}
          </div>
          <div className="mt-1 font-mono-num text-xs tabular-nums">
            <LivePnlTicker
              value={unifiedRealizedPnlUsd}
              variant="sidebar"
              suffix=" realized"
              streamerMode={streamerMode}
              pulse={settlementPulse}
              showFloatingDelta
              dataTestId="sidebar-wallet-pnl"
            />
          </div>
          <div
            data-testid="sidebar-wallet-breakdown"
            className="mt-1.5 pt-1.5 border-t border-[#242422] flex items-center justify-between gap-2 font-mono-num text-[11px] text-[#6E6D68] tabular-nums"
          >
            <span className="whitespace-nowrap">
              Cash{' '}
              <strong className="text-[#A1A09A] font-medium">
                {streamerMode ? '$•••' : `$${unifiedCashUsd.toFixed(2)}`}
              </strong>
            </span>
            <span
              className="whitespace-nowrap text-right"
              title={`Mark Value $${unifiedPositionsUsd.toFixed(2)} · Cost Basis $${unifiedCostBasisUsd.toFixed(2)}`}
            >
              Mark{' '}
              <strong className="text-[#A1A09A] font-medium">
                {streamerMode ? '$•••' : `$${unifiedPositionsUsd.toFixed(2)}`}
              </strong>
            </span>
          </div>
          {unifiedCostBasisUsd > 0 && (
            <div className="mt-0.5 flex items-center justify-between font-mono-num text-[10px] text-[#6E6D68] tabular-nums">
              <span>Positions Basis</span>
              <span>{streamerMode ? '$•••' : `$${unifiedCostBasisUsd.toFixed(2)}`}</span>
            </div>
          )}
          <div className="flex items-center justify-between gap-1.5 mt-1.5 pt-1.5 border-t border-[#242422]">
            <div className="flex items-center gap-1.5">
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  telemetry.kalshiVerified ? 'bg-[#10B981]' : 'bg-[#F59E0B]'
                }`}
              />
              <span
                data-testid="sidebar-wallet-source-badge"
                className="text-[11px] text-[#A1A09A] font-medium"
              >
                {telemetry.kalshiVerified ? 'Kalshi live' : 'Paper / Snapshot'}
              </span>
            </div>
            <button
              type="button"
              data-testid="sidebar-wallet-keys-btn"
              onClick={() => onSelectView('API Keys')}
              className="px-2 py-0.5 rounded-full border border-[#242422] bg-[#0D0D0C] font-mono-num text-[10px] font-medium text-[#A1A09A] hover:text-[#F5F5F3] hover:border-[#10B981] transition-colors cursor-pointer"
            >
              Keys
            </button>
          </div>
        </div>

        {/* 2.5 PWA Install Prompt Button (renders on supported installable browsers & iOS Safari) */}
        <PWAInstallButton />

        {/* 3. Single Compact Legal & Trust Link */}
        <button
          type="button"
          data-testid="sidebar-legal-trust-btn"
          aria-current={isLegalTrust ? 'page' : undefined}
          onClick={() => onSelectView('Legal & Trust')}
          className={`w-full flex items-center justify-between px-2.5 py-1 rounded text-[11px] font-mono-num transition-colors cursor-pointer ${
            isLegalTrust
              ? 'bg-[#1C1C1A] border border-[#10B981]/50 text-[#10B981] font-semibold'
              : 'text-[#6E6D68] hover:text-[#F5F5F3] hover:bg-[#141413]'
          }`}
        >
          <span className="flex items-center gap-1.5">
            <Shield className="w-3.5 h-3.5" />
            <span>Legal &amp; Trust</span>
          </span>
          <span className="text-[10px] opacity-75">11 tabs →</span>
        </button>
      </div>
    </aside>
  );
};

