import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import {
  ChevronDown,
  Download,
  Loader2,
  Menu,
  MessageSquare,
  MoreHorizontal,
  Radio,
  RotateCcw,
  Search,
  Sliders,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  ExperienceMode,
  KryptThemeMode,
  SimulationState,
} from '../simulation/engine';
import { useSaaS } from '../context/SaaSContext';
import { useTelemetry } from '../context/TelemetryContext';
import { SaaSUserRole } from '../simulation/saasEngine';
import { runBotctl, useAsyncAction } from '../lib/botctlClient';
import { Kbd, openGlobalCommandPalette } from './UiPrimitives';
import { resolveTopBarKalshiEnvBadge } from '../utils/telemetryHelpers';
import {
  REGIME_STABLE_TO_VOLATILE_CHIME_SPEC,
  RegimeAudioVolumePreset,
  regimeTransitionAudioService,
} from '../services/regimeTransitionAudioService';
import { moveFocusWithinContainer } from '../utils/responsiveDeviceGuards';
import { getUpgradePillMetadata } from '../utils/upgradeCta';
import { OPEN_ANDROID_MODAL_EVENT } from './PWAInstallButton';
import { LivePnlTicker } from './LivePnlTicker';
import { useSettlementPulse } from '../hooks/useSettlementPulse';

function getCommandPaletteShortcutLabel(): '⌘K' | 'Ctrl K' {
  if (typeof navigator === 'undefined') return 'Ctrl K';
  const nav = navigator as Navigator & { userAgentData?: { platform?: string } };
  const platform = (
    nav.userAgentData?.platform ||
    navigator.platform ||
    navigator.userAgent ||
    ''
  ).toLowerCase();
  return /mac|iphone|ipad|ipod/.test(platform) ? '⌘K' : 'Ctrl K';
}

const TOPBAR_CHIME_PRESETS: Array<{
  value: RegimeAudioVolumePreset;
  label: string;
}> = [
  { value: 'soft', label: 'Soft' },
  { value: 'medium', label: 'Med' },
  { value: 'clear', label: 'Clear' },
];

export type UserTier = SaaSUserRole;

interface TopBarProps {
  simState: SimulationState;
  activeView?: string;
  streamerMode?: boolean;
  themeMode?: KryptThemeMode;
  experienceMode?: ExperienceMode;
  onChangeExperienceMode?: (mode: ExperienceMode) => void;
  lastUpdatedTimeLabel?: string;
  livePollingEnabled?: boolean;
  onToggleLivePolling?: () => void;
  onSyncKalshiWallet?: () => void;
  walletSyncing?: boolean;
  actualRole?: UserTier;
  previewRole?: UserTier;
  effectiveRole?: UserTier;
  onSelectPreviewRole?: (tier: UserTier) => void;
  onOpenUpgradeModal?: () => void;
  onSwapAllocations: () => void;
  onRestart: () => void;
  onKillSwitch?: () => void;
  onSelectView: (view: string) => void;
  onToggleTheme?: () => void;
  onOpenSearch?: () => void;
  onOpenMobileMenu?: () => void;
  onOpenTerms?: () => void;
  onReplayLaunchIntro?: () => void;
  kalshiEnv?: 'prod' | 'demo' | 'sim';
  onToggleLiveChat?: () => void;
  liveChatUnreadCount?: number;
}

const BEGINNER_TOPBAR_VIEWS: { label: string; canonicalView: string }[] = [
  { label: 'Trade', canonicalView: 'Dashboard' },
  { label: 'Activity', canonicalView: 'Positions' },
];

export const TopBar: React.FC<TopBarProps> = ({
  simState,
  activeView = 'Dashboard',
  streamerMode = false,
  experienceMode = 'beginner',
  livePollingEnabled = true,
  onToggleLivePolling,
  effectiveRole: effectiveRoleProp,
  onOpenUpgradeModal,
  onRestart,
  onKillSwitch,
  onSelectView,
  onOpenMobileMenu,
  onReplayLaunchIntro,
  kalshiEnv = 'demo',
  onToggleLiveChat,
  liveChatUnreadCount = 0,
}) => {
  const saas = useSaaS();
  const telemetry = useTelemetry();
  const resolvedEffectiveRole = effectiveRoleProp ?? saas.effectiveRole;
  const upgradePill = getUpgradePillMetadata(resolvedEffectiveRole);
  const unifiedEquityUsd = telemetry.equityUsd;
  const unifiedRealizedPnl = telemetry.settledRealizedPnlUsd;
  const { activePulse: settlementPulse } = useSettlementPulse();
  const shortcutLabel = getCommandPaletteShortcutLabel();
  const envBadge = resolveTopBarKalshiEnvBadge({
    kalshiEnv,
    kalshiVerified: telemetry.kalshiVerified,
    botAlive: Boolean(simState.botAlive),
    botStatus: simState.botStatus,
  });
  const compactEnvLabel =
    envBadge.label === 'PAPER / SNAPSHOT' ? 'PAPER' : envBadge.label;
  const regimeAudioState = useSyncExternalStore(
    regimeTransitionAudioService.subscribe,
    regimeTransitionAudioService.getState,
    regimeTransitionAudioService.getState
  );
  const [chimeMenuOpen, setChimeMenuOpen] = useState(false);
  const [chimeMenuPos, setChimeMenuPos] = useState<{
    top: number;
    right: number;
  } | null>(null);
  const chimeTriggerRef = useRef<HTMLDivElement | null>(null);
  const chimePopoverRef = useRef<HTMLDivElement | null>(null);

  const [compactMenuOpen, setCompactMenuOpen] = useState(false);
  const [compactMenuPos, setCompactMenuPos] = useState<{
    top: number;
    right: number;
  } | null>(null);
  const compactMenuTriggerRef = useRef<HTMLDivElement | null>(null);
  const compactMenuPopoverRef = useRef<HTMLDivElement | null>(null);
  const headerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!chimeMenuOpen) return;
    const updatePosition = () => {
      const rect = chimeTriggerRef.current?.getBoundingClientRect();
      if (!rect) return;
      setChimeMenuPos({
        top: Math.round(rect.bottom + 6),
        right: Math.max(12, Math.round(window.innerWidth - rect.right)),
      });
    };
    updatePosition();
    const handlePointerDown = (evt: MouseEvent) => {
      const target = evt.target as Node | null;
      if (
        target &&
        !chimeTriggerRef.current?.contains(target) &&
        !chimePopoverRef.current?.contains(target)
      ) {
        setChimeMenuOpen(false);
      }
    };
    const handleKeyDown = (evt: KeyboardEvent) => {
      if (evt.key === 'Escape') {
        setChimeMenuOpen(false);
      }
    };
    window.addEventListener('resize', updatePosition);
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('resize', updatePosition);
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [chimeMenuOpen]);

  useEffect(() => {
    if (!compactMenuOpen) return;
    const updatePosition = () => {
      if (window.innerWidth >= 1536) {
        setCompactMenuOpen(false);
        return;
      }
      const rect = compactMenuTriggerRef.current?.getBoundingClientRect();
      if (!rect) return;
      setCompactMenuPos({
        top: Math.round(rect.bottom + 6),
        right: Math.max(12, Math.round(window.innerWidth - rect.right)),
      });
    };
    updatePosition();
    const handlePointerDown = (evt: MouseEvent) => {
      const target = evt.target as Node | null;
      if (
        target &&
        !compactMenuTriggerRef.current?.contains(target) &&
        !compactMenuPopoverRef.current?.contains(target)
      ) {
        setCompactMenuOpen(false);
      }
    };
    const handleKeyDown = (evt: KeyboardEvent) => {
      if (evt.key === 'Escape') {
        setCompactMenuOpen(false);
      }
    };
    window.addEventListener('resize', updatePosition);
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('resize', updatePosition);
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [compactMenuOpen]);

  const { execute: executePauseToggle, isSubmitting: pauseSubmitting } =
    useAsyncAction(async () => {
      const nextCmd = livePollingEnabled ? 'pause' : 'resume';
      onToggleLivePolling?.();
      await runBotctl(nextCmd, { uid: saas.user?.id || 'usr_operator_session' });
    });

  const { execute: executeKillSwitch, isSubmitting: killSubmitting } =
    useAsyncAction(async () => {
      if (onKillSwitch) {
        onKillSwitch();
      } else {
        onRestart();
      }
      await runBotctl('kill', { uid: saas.user?.id || 'usr_operator_session' });
    });

  const handleHeaderKeyDown = (evt: React.KeyboardEvent<HTMLElement>) => {
    const target = evt.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT')
    ) {
      return;
    }
    if (evt.key === 'ArrowRight') {
      evt.preventDefault();
      moveFocusWithinContainer(headerRef.current, document.activeElement, 'next');
    } else if (evt.key === 'ArrowLeft') {
      evt.preventDefault();
      moveFocusWithinContainer(headerRef.current, document.activeElement, 'prev');
    }
  };

  return (
    <header
      ref={headerRef}
      onKeyDown={handleHeaderKeyDown}
      data-testid="primary-sticky-header"
      className="sticky top-0 z-40 w-full bg-[var(--bg-canvas)] border-b border-[var(--border-subtle)] shrink-0 select-none"
    >
      <div className="w-full max-w-full min-h-[48px] lg:h-11 px-1.5 sm:px-2.5 2xl:px-4 flex flex-nowrap items-center gap-1 sm:gap-1.5 2xl:gap-2 overflow-hidden">
        {/* Mobile & Tablet Drawer Trigger (< 1024px across all experience modes) */}
        {onOpenMobileMenu && (
          <div className="lg:hidden flex items-center pr-1 sm:pr-2 border-r border-[var(--border-subtle)] shrink-0">
            <button
              type="button"
              data-testid="mobile-menu-open-btn"
              aria-label="Open mobile navigation menu"
              onClick={onOpenMobileMenu}
              className="inline-flex items-center justify-center min-h-[38px] min-w-[38px] sm:min-h-[34px] sm:min-w-[34px] p-1.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] cursor-pointer"
            >
              <Menu className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Segment 1: Live / Sim / Halted Connection Dot */}
        <div className="flex items-center gap-1 sm:gap-1.5 pr-1 sm:pr-2 border-r border-[var(--border-subtle)] shrink-0 text-xs 2xl:text-sm">
          {(() => {
            const isHalted = telemetry.killSwitchActive;
            const isPaused = telemetry.tradingPaused || !livePollingEnabled;
            const isNetworkOffline = Boolean(telemetry.networkDegradedReason);
            const isLiveVerified = telemetry.kalshiVerified && simState.botAlive;
            const dotClass =
              isHalted || isPaused || isNetworkOffline
                ? 'bg-[#EF4444]'
                : isLiveVerified
                  ? 'bg-[#10B981]'
                  : 'bg-[#F59E0B]';
            const statusText = isHalted
              ? 'Halted'
              : isPaused
                ? 'Paused'
                : isNetworkOffline
                  ? 'Offline'
                  : isLiveVerified
                    ? 'Live'
                    : 'Paper Sim';
            const statusState =
              isHalted || isPaused || isNetworkOffline
                ? 'halted'
                : isLiveVerified
                  ? 'live'
                  : 'sim';
            return (
              <span
                data-testid="topbar-status-indicator"
                data-status-state={statusState}
                className="inline-flex items-center gap-1 font-medium text-[var(--text-primary)]"
              >
                <span
                  data-testid="topbar-status-dot"
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotClass}`}
                  aria-hidden="true"
                />
                <span className="hidden min-[1440px]:inline">{statusText}</span>
              </span>
            );
          })()}
          <span className="hidden min-[1440px]:inline text-[var(--border-subtle)]">·</span>
          <button
            type="button"
            data-testid="topbar-kalshi-env-badge"
            data-badge-tone={envBadge.tone}
            onClick={() => onSelectView('Control Center')}
            title={envBadge.title}
            className={`px-1.5 py-0.5 rounded border font-mono-num text-[10px] 2xl:text-xs font-bold tracking-wide uppercase whitespace-nowrap cursor-pointer transition-colors ${
              envBadge.tone === 'amber'
                ? 'bg-[#F59E0B]/15 border-[#F59E0B]/50 text-[#FBBF24] hover:bg-[#F59E0B]/25'
                : envBadge.tone === 'violet'
                  ? 'bg-[#8B5CF6]/15 border-[#8B5CF6]/50 text-[#C4B5FD] hover:bg-[#8B5CF6]/25'
                  : 'bg-[#10B981]/15 border-[#10B981]/50 text-[#10B981] hover:bg-[#10B981]/25'
            }`}
          >
            <span className="min-[1440px]:hidden">{compactEnvLabel}</span>
            <span className="hidden min-[1440px]:inline">{envBadge.label}</span>
          </button>
        </div>

        {/* Beginner (Easy) Mode Sleek Navigation Tabs in TopBar (sm+; mobile uses slide-over drawer) */}
        {experienceMode === 'beginner' && (
          <nav
            aria-label="Beginner Primary Navigation"
            data-testid="topbar-beginner-nav"
            className="hidden sm:flex items-center gap-1 pr-2 border-r border-[var(--border-subtle)] shrink-0"
          >
            {BEGINNER_TOPBAR_VIEWS.map((item) => {
              const isActive =
                activeView === item.canonicalView ||
                (item.canonicalView === 'Dashboard' && activeView === 'My Book') ||
                (item.canonicalView === 'Positions' && activeView === 'History');
              return (
                <button
                  key={item.canonicalView}
                  type="button"
                  data-testid={`topbar-nav-${item.label.toLowerCase().replace(/\s+/g, '-')}`}
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => onSelectView(item.canonicalView)}
                  className={`px-2 py-1 rounded-md text-xs 2xl:text-sm font-medium whitespace-nowrap transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] border border-[var(--border-subtle)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-card)]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>
        )}

        {/* Segment 2: Live Equity / Floor ($0.50) / Realized P&L */}
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 shrink-0 font-mono-num tabular-nums text-[11px] sm:text-xs 2xl:text-sm whitespace-nowrap pr-1 sm:pr-2">
          <div className="flex items-baseline gap-1">
            <span className="text-[var(--text-secondary)]">
              <span className="sm:hidden">Eq</span>
              <span className="hidden sm:inline">Equity</span>
            </span>
            <strong
              data-testid="topbar-equity"
              className="text-[var(--text-primary)] font-semibold"
            >
              {streamerMode
                ? '$•••.••'
                : `$${unifiedEquityUsd.toLocaleString('en-US', {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}`}
            </strong>
          </div>

          <div
            data-testid="topbar-floor-pill"
            className="hidden min-[440px]:flex items-baseline gap-1 pl-1.5 sm:pl-2 border-l border-[var(--border-subtle)]"
          >
            <span className="sm:hidden text-[var(--text-secondary)]">Flr</span>
            <span className="hidden sm:inline text-[var(--text-secondary)]">Floor</span>
            <strong data-testid="topbar-floor-balance" className="text-[#10B981] font-semibold">
              $0.50
            </strong>
          </div>

          <div
            data-testid="topbar-pnl-pill"
            data-settlement-pulse={settlementPulse ? settlementPulse.tone : 'idle'}
            className={`hidden sm:flex items-center gap-1.5 pl-2 border-l border-[var(--border-subtle)] rounded-r transition-colors ${
              settlementPulse
                ? settlementPulse.tone === 'win'
                  ? 'text-[#10B981]'
                  : 'text-[#EF4444]'
                : ''
            }`}
          >
            <span className="text-[var(--text-secondary)]">P&amp;L</span>
            <LivePnlTicker
              value={unifiedRealizedPnl}
              variant="topbar"
              streamerMode={streamerMode}
              pulse={settlementPulse}
              dataTestId="topbar-realized-pnl"
              className="font-semibold"
            />
          </div>
        </div>

        {/* Segment 3: Right-Aligned Quick Actions (Strictly Single-Row, Lower-Priority Controls Collapse Into Overflow Menu Below 1440px/1536px) */}
        <div className="ml-auto flex flex-nowrap items-center justify-end gap-1 2xl:gap-1.5 font-mono-num text-xs shrink-0">
          {upgradePill.visible && (
            <button
              type="button"
              data-testid="topbar-upgrade-pill-btn"
              data-effective-role={resolvedEffectiveRole}
              data-target-plan={upgradePill.targetPlan}
              onClick={() => {
                if (onOpenUpgradeModal) {
                  onOpenUpgradeModal();
                } else {
                  saas.openPricingModal(undefined, upgradePill.targetPlan);
                }
              }}
              title={upgradePill.tooltip}
              aria-label={upgradePill.ariaLabel}
              className="topbar-upgrade-pill inline-flex items-center justify-center gap-1 min-h-[34px] sm:min-h-0 px-2 2xl:px-2.5 py-1 rounded-full border text-[10px] sm:text-[11px] font-semibold tracking-tight transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Sparkles className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>{upgradePill.label}</span>
            </button>
          )}

          {onToggleLiveChat && (
            <button
              type="button"
              data-testid="topbar-live-chat-btn"
              onClick={onToggleLiveChat}
              title="Open Live Trader Floor Chat & Voice Co-Pilot"
              aria-label="Open Live Trader Floor Chat and Voice Co-Pilot"
              className="relative inline-flex items-center justify-center gap-1 min-h-[38px] sm:min-h-0 px-1.5 py-1 rounded bg-[var(--bg-card)] border border-[var(--border-subtle)] text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[#10B981] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <MessageSquare className="w-3.5 h-3.5 sm:w-3 sm:h-3 text-[#10B981]" />
              <span className="hidden min-[1440px]:inline">Floor</span>
              {liveChatUnreadCount > 0 && (
                <span
                  data-testid="topbar-live-chat-unread-badge"
                  className="px-1 min-w-[16px] h-[16px] rounded-full bg-[#10B981] text-[#04120a] text-[9px] font-bold inline-flex items-center justify-center leading-none"
                >
                  {liveChatUnreadCount > 99 ? '99+' : liveChatUnreadCount}
                </span>
              )}
            </button>
          )}

          <button
            type="button"
            data-testid="topbar-command-palette-btn"
            onClick={() => openGlobalCommandPalette()}
            title={`Open Global Command Palette (${shortcutLabel})`}
            aria-label={`Search (${shortcutLabel})`}
            className="inline-flex items-center justify-center gap-1 min-h-[38px] sm:min-h-0 px-1.5 py-1 rounded bg-[var(--bg-card)] border border-[var(--border-subtle)] text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[#10B981] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Search className="w-3.5 h-3.5 sm:w-3 sm:h-3 text-[#10B981]" />
            <span className="hidden 2xl:inline">Search</span>
            <span className="hidden min-[1360px]:inline-flex">
              <Kbd>{shortcutLabel}</Kbd>
            </span>
          </button>

          {/* Desktop Secondary Controls (Core controls visible xl+; lower-priority Chime/Intro/Download at 2xl+) */}
          <div className="hidden xl:flex flex-nowrap items-center gap-1 2xl:gap-1.5 shrink-0">
            <div
              ref={chimeTriggerRef}
              className={`hidden 2xl:inline-flex items-center rounded border text-[11px] font-medium shrink-0 whitespace-nowrap overflow-hidden transition-colors ${
                regimeAudioState.enabled
                  ? 'bg-[var(--bg-card)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[#10B981]'
                  : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-muted)]'
              }`}
            >
              <button
                type="button"
                data-testid="topbar-regime-chime-toggle-btn"
                aria-pressed={regimeAudioState.enabled}
                aria-label={
                  regimeAudioState.enabled
                    ? 'Mute STABLE to VOLATILE regime audio chime'
                    : 'Enable STABLE to VOLATILE regime audio chime'
                }
                data-audio-enabled={String(regimeAudioState.enabled)}
                data-audio-volume-pct={regimeAudioState.volumePct}
                data-audio-played-count={regimeAudioState.playedCount}
                onClick={() => regimeTransitionAudioService.toggleEnabled()}
                title={`Market Stability Regime Chime (${REGIME_STABLE_TO_VOLATILE_CHIME_SPEC.label} · ${
                  regimeAudioState.enabled
                    ? `On · ${regimeAudioState.volumePct}%`
                    : 'Muted'
                }). Alerts you on STABLE → VOLATILE shifts even when away from the chart.`}
                className="inline-flex items-center gap-1 px-1.5 py-1 hover:text-[var(--text-primary)] cursor-pointer transition-colors"
              >
                {regimeAudioState.enabled ? (
                  <Volume2 className="w-3 h-3 text-[#10B981]" aria-hidden="true" />
                ) : (
                  <VolumeX
                    className="w-3 h-3 text-[var(--text-muted)]"
                    aria-hidden="true"
                  />
                )}
                <span className="hidden 2xl:inline">
                  {regimeAudioState.enabled ? 'Chime' : 'Muted'}
                </span>
              </button>
              <button
                type="button"
                data-testid="topbar-regime-chime-volume-btn"
                aria-haspopup="dialog"
                aria-expanded={chimeMenuOpen}
                aria-label="Adjust Regime Stability audio chime loudness"
                onClick={() => setChimeMenuOpen((open) => !open)}
                title="Adjust STABLE → VOLATILE chime volume"
                className={`inline-flex items-center gap-0.5 px-1.5 py-1 border-l border-[var(--border-subtle)] text-[10px] tabular-nums cursor-pointer transition-colors ${
                  chimeMenuOpen
                    ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                    : 'hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]'
                }`}
              >
                <span>
                  {regimeAudioState.enabled
                    ? `${regimeAudioState.volumePct}%`
                    : '0%'}
                </span>
                <ChevronDown className="w-2.5 h-2.5 opacity-75" aria-hidden="true" />
              </button>
            </div>

            {onToggleLivePolling && (
              <button
                type="button"
                disabled={pauseSubmitting}
                data-testid="topbar-live-polling-toggle-btn"
                aria-pressed={livePollingEnabled}
                onClick={() => void executePauseToggle()}
                title="Pause or resume live telemetry & Kalshi wallet polling"
                className={`inline-flex items-center gap-1 px-1.5 2xl:px-2 py-1 rounded border text-[11px] font-medium transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0 ${
                  livePollingEnabled
                    ? 'bg-[var(--bg-card)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
                    : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-primary)]'
                }`}
              >
                {pauseSubmitting ? (
                  <Loader2 className="w-3 h-3 animate-spin text-[#10B981]" />
                ) : (
                  <Radio className={`w-3 h-3 ${livePollingEnabled ? 'text-[#10B981]' : 'text-[var(--text-muted)]'}`} />
                )}
                <span>
                  {pauseSubmitting
                    ? 'Saving...'
                    : livePollingEnabled
                    ? 'Pause'
                    : 'Resume'}
                </span>
              </button>
            )}

            <button
              type="button"
              disabled={killSubmitting}
              data-testid="topbar-kill-switch-btn"
              onClick={() => void executeKillSwitch()}
              title="Kill switch / Reset session state"
              className="inline-flex items-center gap-1 px-1.5 2xl:px-2 py-1 rounded bg-[var(--bg-card)] border border-[#EF4444]/40 text-[11px] font-medium text-[#EF4444] hover:bg-[#EF4444]/10 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {killSubmitting ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <RotateCcw className="w-3 h-3" />
              )}
              <span>{killSubmitting ? 'Stopping...' : 'Kill switch'}</span>
            </button>

            <button
              type="button"
              data-testid="topbar-control-center-btn"
              onClick={() => onSelectView('Control Center')}
              title="Open Settings & Control Center"
              className="inline-flex items-center gap-1 px-1.5 2xl:px-2 py-1 rounded bg-[var(--bg-card)] border border-[var(--border-subtle)] text-[11px] font-medium text-[var(--text-primary)] hover:border-[#10B981] hover:bg-[var(--bg-elevated)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Sliders className="w-3 h-3 text-[#10B981]" />
              <span>Control Center</span>
            </button>

            {onReplayLaunchIntro && (
              <button
                type="button"
                data-testid="topbar-replay-launch-intro-btn"
                onClick={onReplayLaunchIntro}
                title="Replay 3D Launch Intro"
                className="hidden 2xl:inline-flex items-center gap-1 px-2 py-1 rounded bg-[var(--bg-card)] border border-[var(--border-subtle)] text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[#10B981] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>Intro</span>
              </button>
            )}
            <button
              type="button"
              data-testid="topbar-download-android-btn"
              onClick={() => {
                window.dispatchEvent(new CustomEvent(OPEN_ANDROID_MODAL_EVENT));
              }}
              title="Download QUORUM Android App (.zip) or Install on Phone"
              className="hidden 2xl:inline-flex items-center gap-1 px-2 py-1 rounded bg-[#10B981]/10 border border-[#10B981]/40 text-[11px] font-medium text-[#10B981] hover:bg-[#10B981]/20 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Download className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>Download</span>
            </button>
          </div>

          {/* Overflow Actions Menu Trigger (Houses Chime/Intro below 1440px/2xl, plus Pause/Kill/Control Center below xl) */}
          <div ref={compactMenuTriggerRef} className="2xl:hidden shrink-0">
            <button
              type="button"
              data-testid="topbar-compact-menu-btn"
              aria-haspopup="menu"
              aria-expanded={compactMenuOpen}
              aria-label="Open quick actions menu"
              onClick={() => {
                setChimeMenuOpen(false);
                setCompactMenuOpen((open) => !open);
              }}
              title="More quick actions (Chime, Replay Intro, Controls)"
              className={`inline-flex items-center justify-center gap-1 min-h-[38px] sm:min-h-0 px-1.5 py-1 rounded border text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                compactMenuOpen
                  ? 'bg-[var(--bg-elevated)] border-[#10B981] text-[var(--text-primary)]'
                  : 'bg-[var(--bg-card)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[#10B981]'
              }`}
            >
              <MoreHorizontal className="w-3.5 h-3.5 text-[#10B981]" aria-hidden="true" />
              <span className="hidden sm:inline xl:hidden">Menu</span>
            </button>
          </div>
        </div>
      </div>

      {compactMenuOpen && compactMenuPos && (
        <div
          ref={compactMenuPopoverRef}
          role="menu"
          aria-label="Top bar secondary actions"
          data-testid="topbar-compact-menu-popover"
          style={{ top: compactMenuPos.top, right: compactMenuPos.right }}
          className="fixed z-[120] w-[228px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] p-1.5 shadow-2xl flex flex-col gap-1 font-mono-num text-[11px] text-[var(--text-primary)]"
        >
          {/* Mobile Account Summary (visible < 640px inside overflow menu) */}
          <div className="sm:hidden px-2 py-1.5 mb-0.5 rounded bg-[var(--bg-canvas)] border border-[var(--border-subtle)] space-y-1 tabular-nums text-[10px]">
            <div className="flex items-center justify-between">
              <span className="text-[var(--text-secondary)]">Equity</span>
              <strong className="text-[var(--text-primary)]">
                {streamerMode ? '$•••.••' : `$${unifiedEquityUsd.toFixed(2)}`}
              </strong>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[var(--text-secondary)]">Stop Floor</span>
              <strong className="text-[#10B981]">$0.50</strong>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[var(--text-secondary)]">Realized P&amp;L</span>
              <LivePnlTicker
                value={unifiedRealizedPnl}
                variant="inline"
                streamerMode={streamerMode}
                pulse={settlementPulse}
                className="font-semibold"
              />
            </div>
          </div>
          <button
            type="button"
            role="menuitem"
            data-testid="topbar-compact-chime-toggle-btn"
            onClick={() => regimeTransitionAudioService.toggleEnabled()}
            className="2xl:hidden w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded hover:bg-[var(--bg-elevated)] text-left cursor-pointer transition-colors"
          >
            <span className="inline-flex items-center gap-1.5">
              {regimeAudioState.enabled ? (
                <Volume2 className="w-3.5 h-3.5 text-[#10B981]" aria-hidden="true" />
              ) : (
                <VolumeX className="w-3.5 h-3.5 text-[var(--text-muted)]" aria-hidden="true" />
              )}
              <span>Regime Chime</span>
            </span>
            <span className="text-[10px] text-[var(--text-secondary)] tabular-nums">
              {regimeAudioState.enabled ? `${regimeAudioState.volumePct}%` : 'Muted'}
            </span>
          </button>

          {onToggleLivePolling && (
            <button
              type="button"
              role="menuitem"
              disabled={pauseSubmitting}
              data-testid="topbar-compact-live-polling-btn"
              onClick={() => {
                setCompactMenuOpen(false);
                void executePauseToggle();
              }}
              className="xl:hidden w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded hover:bg-[var(--bg-elevated)] text-left cursor-pointer disabled:opacity-50 transition-colors"
            >
              <span className="inline-flex items-center gap-1.5">
                {pauseSubmitting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#10B981]" />
                ) : (
                  <Radio
                    className={`w-3.5 h-3.5 ${
                      livePollingEnabled ? 'text-[#10B981]' : 'text-[var(--text-muted)]'
                    }`}
                  />
                )}
                <span>
                  {pauseSubmitting
                    ? 'Saving...'
                    : livePollingEnabled
                    ? 'Pause Polling'
                    : 'Resume Polling'}
                </span>
              </span>
            </button>
          )}

          <button
            type="button"
            role="menuitem"
            data-testid="topbar-compact-control-center-btn"
            onClick={() => {
              setCompactMenuOpen(false);
              onSelectView('Control Center');
            }}
            className="xl:hidden w-full flex items-center gap-1.5 px-2 py-1.5 rounded hover:bg-[var(--bg-elevated)] text-left cursor-pointer transition-colors"
          >
            <Sliders className="w-3.5 h-3.5 text-[#10B981]" />
            <span>Control Center</span>
          </button>

          <button
            type="button"
            role="menuitem"
            data-testid="topbar-compact-download-android-btn"
            onClick={() => {
              setCompactMenuOpen(false);
              window.dispatchEvent(new CustomEvent(OPEN_ANDROID_MODAL_EVENT));
            }}
            className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded text-[#10B981] hover:bg-[#10B981]/10 text-left font-medium cursor-pointer transition-colors"
          >
            <span className="inline-flex items-center gap-1.5">
              <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Download App</span>
            </span>
            <span className="text-[10px] opacity-80">ZIP / APK</span>
          </button>

          {onReplayLaunchIntro && (
            <button
              type="button"
              role="menuitem"
              data-testid="topbar-compact-replay-intro-btn"
              onClick={() => {
                setCompactMenuOpen(false);
                onReplayLaunchIntro();
              }}
              className="w-full flex items-center gap-1.5 px-2 py-1.5 rounded hover:bg-[var(--bg-elevated)] text-left text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
            >
              <span>Replay 3D Intro</span>
            </button>
          )}

          <div className="xl:hidden my-0.5 border-t border-[var(--border-subtle)]" />

          <button
            type="button"
            role="menuitem"
            disabled={killSubmitting}
            data-testid="topbar-compact-kill-switch-btn"
            onClick={() => {
              setCompactMenuOpen(false);
              void executeKillSwitch();
            }}
            className="xl:hidden w-full flex items-center gap-1.5 px-2 py-1.5 rounded text-[#EF4444] hover:bg-[#EF4444]/10 text-left font-medium cursor-pointer disabled:opacity-50 transition-colors"
          >
            {killSubmitting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <RotateCcw className="w-3.5 h-3.5" />
            )}
            <span>{killSubmitting ? 'Stopping...' : 'Kill switch'}</span>
          </button>
        </div>
      )}

      {chimeMenuOpen && chimeMenuPos && (
        <div
          ref={chimePopoverRef}
          role="dialog"
          aria-label="Regime Stability Audio Chime Volume"
          data-testid="topbar-regime-chime-popover"
          style={{ top: chimeMenuPos.top, right: chimeMenuPos.right }}
          className="fixed z-[120] w-[236px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] p-2.5 shadow-2xl flex flex-col gap-2 font-mono-num text-[11px] text-[var(--text-primary)]"
        >
          <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-[var(--border-subtle)]">
            <span className="font-semibold text-[11px] text-[var(--text-primary)] truncate">
              Regime Stability Chime
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={regimeAudioState.enabled}
              data-testid="topbar-regime-chime-enabled-switch"
              onClick={() => regimeTransitionAudioService.toggleEnabled()}
              className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold cursor-pointer transition-colors ${
                regimeAudioState.enabled
                  ? 'border-[#10B981]/60 bg-[#10B981]/15 text-[#10B981]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-muted)]'
              }`}
            >
              {regimeAudioState.enabled ? 'On' : 'Muted'}
            </button>
          </div>

          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between text-[10px] text-[var(--text-secondary)]">
              <label htmlFor="topbar-regime-chime-volume-range">
                STABLE → VOLATILE loudness
              </label>
              <span
                data-testid="topbar-regime-chime-volume-value"
                className="font-semibold text-[var(--text-primary)] tabular-nums"
              >
                {regimeAudioState.enabled
                  ? `${regimeAudioState.volumePct}%`
                  : '0%'}
              </span>
            </div>
            <input
              id="topbar-regime-chime-volume-range"
              type="range"
              min={0}
              max={100}
              step={5}
              value={regimeAudioState.enabled ? regimeAudioState.volumePct : 0}
              data-testid="topbar-regime-chime-volume-slider"
              aria-label="Regime stability chime volume"
              aria-valuetext={
                regimeAudioState.enabled
                  ? `${regimeAudioState.volumePct}%`
                  : 'Muted'
              }
              onChange={(e) =>
                regimeTransitionAudioService.setVolumePct(Number(e.target.value))
              }
              className="w-full h-1.5 rounded-lg appearance-none bg-[var(--bg-elevated)] accent-[#10B981] cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#10B981]"
            />
          </div>

          <div className="flex items-center justify-between gap-1.5 pt-0.5">
            <div
              role="group"
              aria-label="Regime stability chime presets"
              className="grid grid-cols-3 gap-1 flex-1"
            >
              {TOPBAR_CHIME_PRESETS.map((opt) => {
                const active =
                  regimeAudioState.enabled &&
                  regimeAudioState.volumePreset === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    data-testid={`topbar-regime-chime-preset-${opt.value}`}
                    aria-pressed={active}
                    onClick={() => {
                      regimeTransitionAudioService.setVolumePreset(opt.value);
                      if (!regimeAudioState.enabled) {
                        regimeTransitionAudioService.setEnabled(true);
                      }
                    }}
                    className={`px-1.5 py-0.5 rounded border text-[10px] font-medium cursor-pointer transition-colors ${
                      active
                        ? 'border-[#10B981]/60 bg-[#10B981]/15 text-[var(--text-primary)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              data-testid="topbar-regime-chime-test-btn"
              onClick={() => regimeTransitionAudioService.auditionChime()}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[10px] font-semibold text-[#10B981] hover:border-[#10B981] cursor-pointer whitespace-nowrap transition-colors"
            >
              <Volume2 className="w-2.5 h-2.5" aria-hidden="true" />
              <span>Test</span>
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[var(--border-subtle)]">
            <div className="flex flex-col min-w-0">
              <span className="text-[10px] font-medium text-[var(--text-primary)] truncate">
                Auto-duck other sounds
              </span>
              <span className="text-[10px] leading-tight text-[var(--text-muted)] truncate">
                {regimeAudioState.isDucking
                  ? 'Lowering background audio (-75%)'
                  : 'Lowers app audio -75% on chime'}
              </span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={regimeAudioState.autoDucking}
              aria-label="Toggle auto-ducking of background application sounds during regime chime"
              data-testid="topbar-regime-chime-autoduck-switch"
              onClick={() => regimeTransitionAudioService.toggleAutoDucking()}
              className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold cursor-pointer transition-colors shrink-0 ${
                regimeAudioState.autoDucking
                  ? regimeAudioState.isDucking
                    ? 'border-[#22D3EE] bg-[#22D3EE]/20 text-[#22D3EE]'
                    : 'border-[#10B981]/60 bg-[#10B981]/15 text-[#10B981]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-muted)]'
              }`}
            >
              {regimeAudioState.autoDucking
                ? regimeAudioState.isDucking
                  ? 'Ducking'
                  : 'On'
                : 'Off'}
            </button>
          </div>
        </div>
      )}

      {saas.isPastDueBilling && (
        <div
          role="status"
          data-testid="topbar-past-due-banner"
          className="w-full px-3 py-1 bg-[#F59E0B]/15 border-t border-[#F59E0B]/40 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono-num text-[#F59E0B]"
        >
          <span className="font-semibold">
            Subscription payment past due — update billing to avoid interruption.
          </span>
          <button
            type="button"
            data-testid="topbar-update-payment-btn"
            onClick={() => void saas.openStripeBillingPortal()}
            className="px-2.5 py-0.5 rounded bg-[#F59E0B] text-[#04120a] font-bold text-[10px] hover:bg-[#D97706] cursor-pointer transition-colors"
          >
            Update Payment Method
          </button>
        </div>
      )}
    </header>
  );
};

