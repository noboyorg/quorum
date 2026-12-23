import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileCode2,
  GitCompare,
  KeyRound,
  Lock,
  Moon,
  RefreshCw,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Sun,
  Trash2,
  UserCheck,
} from 'lucide-react';
import {
  EXPERIENCE_MODE_OPTIONS,
  ExperienceMode,
  KryptThemeMode,
  SimulationState,
} from '../simulation/engine';
import { RuntimeFeatureTogglesBar } from './ManualTradeTicketCard';
import { useSaaS } from '../context/SaaSContext';
import { SaaSUserRole } from '../simulation/saasEngine';
import {
  clearToastHistoryLog,
  emitGlobalToast,
  getToastHistoryLog,
} from './ToastProvider';
import {
  clearAllPersistentDraftsFromStorage,
  listSavedPersistentDraftKeys,
} from '../lib/usePersistentDraft';
import { OtpVerificationModal } from './OtpVerificationModal';
import { OracleCloudNodeConnector } from './OracleCloudNodeConnector';
import { kryptSecureFetch } from '../lib/botctlClient';
import { AccentColorPicker, SegmentedControl } from './UiPrimitives';
import { useTelemetry } from '../context/TelemetryContext';
import { ArmLiveConfirmModal } from './TradeSafetyModals';

export type ControlCenterTabId =
  | 'experience'
  | 'switches'
  | 'admin'
  | 'diagnostics'
  | 'oracle'
  | 'security';

interface SecurityCheckItem {
  number: number;
  code: string;
  part: 'A' | 'B' | 'C' | 'D';
  title: string;
  plainEnglishSummary: string;
  status: 'FIXED' | 'OPEN';
  liveVerification: string;
}

interface SecurityAuditReportPayload {
  found: number;
  fixed: number;
  open: number;
  status: 'ALL_27_HARDENED' | 'ATTENTION_REQUIRED';
  timestamp: string;
  billProtection: {
    usedToday: number;
    maxDailyCalls: number;
    maxOutputTokens: number;
    perMinuteRateLimit: number;
  };
  recentIncidentsCount: number;
  recentIncidents: Array<{
    id: string;
    ts: string;
    category: string;
    ip: string;
    method: string;
    path: string;
    detail: string;
  }>;
  checks: SecurityCheckItem[];
}

const CONTROL_CENTER_TABS: { id: ControlCenterTabId; num: number; label: string }[] = [
  { id: 'experience', num: 1, label: 'Experience & Theme' },
  { id: 'switches', num: 2, label: 'Bot & Council Switches' },
  { id: 'admin', num: 3, label: 'Admin Tier Preview & Billing' },
  { id: 'diagnostics', num: 4, label: 'Toast & Error Log + Drafts' },
  { id: 'oracle', num: 5, label: '24/7 Oracle Cloud Node' },
  { id: 'security', num: 6, label: 'Security Audit' },
];

export interface ControlCenterViewProps {
  simState: SimulationState;
  experienceMode: ExperienceMode;
  onChangeExperienceMode: (mode: ExperienceMode) => void;
  themeMode: KryptThemeMode;
  onToggleTheme: () => void;
  onBackToDashboard?: () => void;
  onOpenLegalTrust?: () => void;
  onReplayLaunchIntro?: () => void;
  kalshiEnv?: 'prod' | 'demo' | 'sim';
  onChangeKalshiEnv?: (env: 'prod' | 'demo') => void;
}

export const ControlCenterView: React.FC<ControlCenterViewProps> = ({
  simState,
  experienceMode,
  onChangeExperienceMode,
  themeMode,
  onToggleTheme,
  onBackToDashboard,
  onOpenLegalTrust,
  onReplayLaunchIntro,
  kalshiEnv = 'demo',
  onChangeKalshiEnv,
}) => {
  const saas = useSaaS();
  const telemetry = useTelemetry();
  const [activeTab, setActiveTab] = useState<ControlCenterTabId>('experience');
  const [draftKeys, setDraftKeys] = useState<string[]>(() => listSavedPersistentDraftKeys());
  const [logItems, setLogItems] = useState(() => getToastHistoryLog());
  const [showPayoutOtpModal, setShowPayoutOtpModal] = useState(false);
  const [payoutUnlocked, setPayoutUnlocked] = useState(false);
  const [auditReport, setAuditReport] = useState<SecurityAuditReportPayload | null>(null);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditError, setAuditError] = useState<string | null>(null);
  const [auditPartFilter, setAuditPartFilter] = useState<'ALL' | 'A' | 'B' | 'C' | 'D'>('ALL');
  const [revokingKeys, setRevokingKeys] = useState(false);
  const [hudAccentColor, setHudAccentColor] = useState<string>('#10B981');
  const [funnelSummary, setFunnelSummary] = useState<{
    counts?: Record<string, number>;
    totals?: { registeredUsers: number; paidSubscribers: number; referredSignups: number };
  } | null>(null);

  useEffect(() => {
    if (activeTab === 'admin' && saas.serverAuthenticated && saas.isActualOwner) {
      void kryptSecureFetch('/api/growth/funnel')
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (data?.ok) {
            setFunnelSummary({
              counts: data.funnel?.counts,
              totals: data.totals,
            });
          }
        })
        .catch(() => {});
    }
  }, [activeTab, saas.isActualOwner]);

  const runLiveSecurityAudit = useCallback(async () => {
    setAuditLoading(true);
    setAuditError(null);
    try {
      const res = await kryptSecureFetch('/api/security/audit-report', {
        method: 'GET',
      });
      const data = (await res.json().catch(() => ({}))) as SecurityAuditReportPayload & {
        ok?: boolean;
        error?: string;
      };
      if (!res.ok) {
        setAuditError(
          data.error || `Security self-test blocked (HTTP ${res.status}). Sign in as Owner first.`
        );
        return;
      }
      setAuditReport(data);
    } catch (err) {
      setAuditError(err instanceof Error ? err.message : 'Unable to reach security audit endpoint.');
    } finally {
      setAuditLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab === 'security' && saas.serverAuthenticated && saas.isActualOwner) {
      void runLiveSecurityAudit();
    }
  }, [activeTab, saas.serverAuthenticated, saas.isActualOwner, runLiveSecurityAudit]);

  const handleRevokeAllByokKeys = async () => {
    setRevokingKeys(true);
    try {
      const res = await saas.revokeStoredByokKeys();
      emitGlobalToast({
        kind: res.ok ? 'success' : 'error',
        title: res.ok ? 'BYOK Keys Revoked' : 'Revoke Failed',
        message: res.message,
      });
      if (res.ok && saas.serverAuthenticated && saas.isActualOwner) {
        await runLiveSecurityAudit();
      }
    } finally {
      setRevokingKeys(false);
    }
  };

  const tiers: { id: SaaSUserRole; label: string; badge: string }[] = [
    { id: 'owner', label: 'Owner', badge: 'Admin' },
    { id: 'free', label: 'Free', badge: '$0' },
    { id: 'pro', label: 'Pro', badge: '$29/mo' },
    { id: 'quant', label: 'Quant', badge: '$99/mo' },
    { id: 'desk', label: 'Desk', badge: '$299/mo' },
  ];

  const handleClearDrafts = () => {
    const count = clearAllPersistentDraftsFromStorage();
    setDraftKeys([]);
    emitGlobalToast({
      kind: 'success',
      title: 'Drafts Cleared',
      message: `Cleared ${count} saved sessionStorage form draft(s).`,
    });
  };

  const handleClearToastLogs = () => {
    clearToastHistoryLog();
    setLogItems([]);
    emitGlobalToast({
      kind: 'info',
      title: 'Log Cleared',
      message: 'Cleared intercepted toast & error history.',
    });
  };

  return (
    <div
      data-testid="control-center-view"
      className="h-full w-full p-4 md:p-6 overflow-y-auto text-[var(--text-primary)]"
    >
      <div className="max-w-5xl mx-auto space-y-4">
        {/* Compact Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--border-subtle)]">
          <div>
            <h1 className="text-lg font-semibold tracking-tight flex items-center gap-2">
              <Sliders className="w-4 h-4 text-[#10B981]" />
              <span>Settings &amp; Control Center</span>
            </h1>
            <p className="text-xs text-[var(--text-secondary)] font-mono-num">
              Consolidated experience mode, theme, bot switches, admin preview &amp; diagnostics
            </p>
          </div>
          <div className="flex items-center gap-2">
            {onReplayLaunchIntro && (
              <button
                type="button"
                data-testid="control-center-replay-intro-btn"
                onClick={onReplayLaunchIntro}
                className="px-3 py-1.5 rounded bg-[var(--bg-card)] border border-[#10B981]/50 text-xs font-mono-num text-[#10B981] hover:bg-[#10B981]/15 cursor-pointer"
              >
                🎬 Replay 3D Launch Intro
              </button>
            )}
            {onOpenLegalTrust && (
              <button
                type="button"
                data-testid="control-center-open-legal-btn"
                onClick={onOpenLegalTrust}
                className="px-3 py-1.5 rounded bg-[var(--bg-card)] border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                Legal &amp; Trust →
              </button>
            )}
            {onBackToDashboard && (
              <button
                type="button"
                data-testid="control-center-back-btn"
                onClick={onBackToDashboard}
                className="px-3 py-1.5 rounded bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs hover:border-[#10B981] cursor-pointer"
              >
                ← Back to Dashboard
              </button>
            )}
          </div>
        </div>

        {/* Persistent Experience Mode Switcher (Never unmounts when switching tabs or modes) */}
        <div
          data-testid="control-center-experience-mode-card"
          className="krypt-card p-4 space-y-2.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-xs font-semibold">
                Progressive Experience Mode (1. 🌱 Beginner → 2. ⚡ Medium → 3. 🧠 Advanced)
              </h2>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Scales navigation, order ticket depth, and 3D Agent Hub telemetry density without hiding core buttons.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <SegmentedControl
                value={experienceMode}
                onChange={onChangeExperienceMode}
                testId="control-center-segmented-mode"
                options={[
                  { value: 'beginner', label: '1. 🌱 Beginner' },
                  { value: 'medium', label: '2. ⚡ Medium' },
                  { value: 'advanced', label: '3. 🧠 Advanced' },
                ]}
              />
              <span className="px-2 py-0.5 rounded bg-[#10B981]/15 border border-[#10B981]/40 font-mono-num text-[10px] font-semibold text-[#10B981]">
                Current: {experienceMode.toUpperCase()}
              </span>
            </div>
          </div>
          <div
            data-testid="control-center-experience-mode-switcher"
            className="grid grid-cols-1 md:grid-cols-3 gap-2.5"
          >
            {EXPERIENCE_MODE_OPTIONS.map((opt) => {
              const active = experienceMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`control-center-experience-mode-${opt.id}`}
                  aria-pressed={active}
                  onClick={() => onChangeExperienceMode(opt.id)}
                  className={`p-3 rounded-lg border text-left transition-all cursor-pointer ${
                    active
                      ? 'bg-[#10B981]/15 border-[#10B981]'
                      : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] hover:border-[#10B981]/50'
                  }`}
                >
                  <div className="flex items-center justify-between font-mono-num text-xs font-semibold">
                    <span>
                      {opt.stepNumber}. {opt.icon} {opt.shortLabel}
                    </span>
                    {active && (
                      <span className="px-1.5 py-0.5 rounded bg-[#10B981] text-[#04120a] text-[10px] font-bold">
                        ACTIVE
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-[var(--text-secondary)] mt-1">
                    {opt.description}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Kalshi Trade API v2 Environment Toggle (Demo vs Production — Production gated behind verification + ARM LIVE modal) */}
        <ControlCenterKalshiEnvCard
          kalshiEnv={kalshiEnv}
          onChangeKalshiEnv={onChangeKalshiEnv}
        />

        {/* Quick Accounting & AI Cost Guards: Force $0.00 Local-Only AI Mode + Reset Paper Ledger */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="krypt-card p-3.5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-semibold">Force $0.00 Local-Only AI Mode</div>
              <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                Blocks external Gemini API &amp; Voice Co-Pilot calls so spend stays strictly $0.00.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={telemetry.localOnlyAiMode}
              data-testid="control-center-local-only-ai-toggle"
              onClick={() => {
                const next = !telemetry.localOnlyAiMode;
                telemetry.setLocalOnlyAiMode(next);
                emitGlobalToast({
                  kind: next ? 'warning' : 'success',
                  title: next ? '$0.00 Local-Only AI Enabled' : 'Live Gemini AI Re-Enabled',
                  message: next
                    ? 'Voice Co-Pilot and external Gemini calls are paused.'
                    : 'Gemini 4 Live Voice Co-Pilot is available (protected by $1.00/day guard).',
                });
              }}
              className={`shrink-0 min-h-[38px] px-3 py-1.5 rounded-md font-mono-num text-xs font-bold border transition-colors cursor-pointer ${
                telemetry.localOnlyAiMode
                  ? 'bg-amber-500/20 border-amber-500 text-amber-500'
                  : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[#10B981]'
              }`}
            >
              {telemetry.localOnlyAiMode ? 'ON ($0.00)' : 'OFF'}
            </button>
          </div>

          <div className="krypt-card p-3.5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-semibold">
                Paper Portfolio Ledger ({telemetry.openPositions.length} open · ${telemetry.equityUsd.toFixed(2)} eq)
              </div>
              <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                Persisted locally in your browser. Reset restores baseline Cash &amp; clears open paper fills.
              </p>
            </div>
            <button
              type="button"
              data-testid="control-center-reset-paper-ledger-btn"
              onClick={() => telemetry.resetPaperLedger()}
              className="shrink-0 min-h-[38px] px-3 py-1.5 rounded-md bg-[var(--bg-elevated)] border border-[var(--border-subtle)] hover:border-rose-500/60 hover:text-rose-400 font-mono-num text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Reset Paper Ledger</span>
            </button>
          </div>
        </div>

        {/* Sub-Tab Pills */}
        <div
          role="tablist"
          aria-label="Control Center Sections"
          className="flex flex-wrap gap-1.5"
        >
          {CONTROL_CENTER_TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`control-center-tab-${tab.id}`}
                onClick={() => {
                  setActiveTab(tab.id);
                  if (tab.id === 'diagnostics') {
                    setDraftKeys(listSavedPersistentDraftKeys());
                    setLogItems(getToastHistoryLog());
                  }
                }}
                className={`px-3 py-2 rounded-md text-xs font-mono-num transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#10B981]/15 border border-[#10B981] text-[#10B981] font-semibold'
                    : 'bg-[var(--bg-card)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {tab.num}. {tab.label}
              </button>
            );
          })}
        </div>

        {/* Active Tab Card */}
        <div
          data-testid={`control-center-panel-${activeTab}`}
          className="krypt-card p-5 space-y-5"
        >
          {/* TAB 1: Experience & Theme */}
          {activeTab === 'experience' && (
            <div className="space-y-5">
              <div>
                <h2 className="text-sm font-semibold">
                  1. Experience Mode &amp; Display Preferences
                </h2>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  Select Beginner, Medium, or Advanced above at any time. Your selection persists in <code>localStorage</code>.
                </p>
              </div>

              <div className="pt-4 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold">
                    Theme Mode (Dark Cyberpunk Ledger vs Light Editorial Ledger)
                  </h3>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                    Contrast-checked semantic CSS variables guarantee &ge; 4.5:1 WCAG AA readability in both modes.
                  </p>
                </div>
                <button
                  type="button"
                  data-testid="control-center-theme-toggle-btn"
                  aria-pressed={themeMode === 'light'}
                  onClick={onToggleTheme}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[var(--bg-elevated)] border border-[var(--border-subtle)] font-mono-num text-xs font-semibold cursor-pointer hover:border-[#10B981]"
                >
                  {themeMode === 'dark' ? (
                    <>
                      <Sun className="w-4 h-4 text-[#F59E0B]" />
                      <span>Switch to Light Ledger Mode (#FAF9F5)</span>
                    </>
                  ) : (
                    <>
                      <Moon className="w-4 h-4 text-[#10B981]" />
                      <span>Switch to Dark Ledger Mode (#0D0D0C)</span>
                    </>
                  )}
                </button>
              </div>

              <div
                data-testid="control-center-hud-accent-section"
                className={`mt-4 p-4 rounded-xl border space-y-2 ${
                  themeMode === 'light'
                    ? 'bg-white text-zinc-900 border-zinc-200'
                    : 'bg-transparent border-[var(--border-subtle)]'
                }`}
              >
                <h3
                  className={`text-sm font-semibold ${
                    themeMode === 'light' ? 'text-zinc-900' : ''
                  }`}
                >
                  Terminal &amp; 3D Spaceship HUD Accent Color Customizer
                </h3>
                <AccentColorPicker
                  value={hudAccentColor}
                  themeMode={themeMode}
                  onChange={(hex) => {
                    setHudAccentColor(hex);
                    document.documentElement.style.setProperty('--accent-emerald', hex);
                  }}
                />
              </div>
            </div>
          )}

          {/* TAB 2: Bot & Council Switches */}
          {activeTab === 'switches' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold">2. Live Bot &amp; Council Runtime Switches</h2>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Backed by <code>runtime_flags.json</code> without altering <code>live_trader.py</code> SHA-256 hash.
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded bg-[#10B981]/15 border border-[#10B981]/50 font-mono-num text-xs text-[#10B981] font-semibold">
                  🛡️ ${telemetry.stopFloorUsd.toFixed(2)} Stop Floor Protected (Equity: ${telemetry.equityUsd.toFixed(2)})
                </span>
              </div>

              <RuntimeFeatureTogglesBar
                testIdPrefix="control-center-runtime-flag"
                experienceMode={experienceMode}
              />

              <div className="pt-4 border-t border-[var(--border-subtle)]">
                <OracleCloudNodeConnector
                  compact
                  testIdPrefix="control-center-oracle"
                />
              </div>
            </div>
          )}

          {/* TAB 5: 24/7 Oracle Cloud Node Connector & 3-Server Topology */}
          {activeTab === 'oracle' && (
            <OracleCloudNodeConnector testIdPrefix="control-center-oracle-full" />
          )}

          {/* TAB 3: Dev Preview Tier & Billing */}
          {activeTab === 'admin' && (
            <div className="space-y-5">
              {saas.devTierPreviewAllowed ? (
                <div>
                  <h2 className="text-sm font-semibold">
                    3. Dev Preview Tier Switcher (Owner Only)
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                    Test every SaaS paywall and tier capability in 1 click without logging out.
                  </p>
                  <div
                    data-testid="control-center-admin-tier-switcher"
                    className="flex flex-wrap items-center gap-2 mt-3"
                  >
                    {tiers.map((t) => {
                      const active = saas.previewRole === t.id;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          data-testid={`control-center-tier-switch-${t.id}`}
                          onClick={() => void saas.switchTier(t.id)}
                          className={`px-3 py-1.5 rounded-md font-mono-num text-xs font-semibold border transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#10B981] text-[#04120a] border-[#10B981]'
                              : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {t.label} ({t.badge})
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      data-testid="control-center-open-pricing-btn"
                      onClick={() => saas.openPricingModal()}
                      className="px-3 py-1.5 rounded-md bg-[var(--bg-elevated)] border border-[var(--border-subtle)] font-mono-num text-xs hover:border-[#10B981] cursor-pointer"
                    >
                      Open Plans &amp; Upgrade Modal ({saas.aiCreditsBadgeText})
                    </button>
                  </div>
                </div>
              ) : (
                <div className="p-3 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs text-[var(--text-secondary)]">
                    Active Subscription Tier:{' '}
                    <strong className="text-[var(--text-primary)] uppercase">
                      {saas.effectiveRole}
                    </strong>{' '}
                    · {saas.aiCreditsBadgeText}
                  </div>
                  <button
                    type="button"
                    data-testid="control-center-open-pricing-btn"
                    onClick={() => saas.openPricingModal()}
                    className="px-3 py-1.5 rounded-md bg-[#10B981] text-[#04120a] font-mono-num text-xs font-semibold cursor-pointer"
                  >
                    Plans &amp; Upgrade
                  </button>
                </div>
              )}

              {/* Masked Payout Preview & 2FA OTP Verification Gate */}
              <div className="pt-4 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1 font-mono-num text-xs">
                  <div className="font-semibold flex items-center gap-2">
                    <Shield className="w-4 h-4 text-[#10B981]" />
                    <span>Masked Payout &amp; Settlement Vault</span>
                  </div>
                  <div className="text-[var(--text-secondary)]">
                    Account ••••1370 · Card ••••8605 · Status:{' '}
                    <strong className="text-[#10B981]">
                      {payoutUnlocked ? '2FA Verified ✓' : 'Protected (2FA Gate)'}
                    </strong>
                  </div>
                </div>
                <button
                  type="button"
                  data-testid="control-center-verify-payout-otp-btn"
                  onClick={() => setShowPayoutOtpModal(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#10B981] text-[#04120a] font-mono-num text-xs font-bold cursor-pointer"
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  <span>{payoutUnlocked ? 'Re-Verify 6-Digit 2FA Code' : 'Verify 6-Digit 2FA Code'}</span>
                </button>
              </div>

              {/* Kalshi Referral Config */}
              <div className="pt-4 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs">
                  <div className="font-semibold">Kalshi Referral Promo Code</div>
                  <div className="text-[var(--text-secondary)] font-mono-num mt-0.5">
                    Active promo code: <strong>{saas.kalshiPromoCode}</strong>
                  </div>
                </div>
                <button
                  type="button"
                  data-testid="control-center-claim-referral-btn"
                  onClick={() => void saas.claimKalshiReferralBonus('control_center')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[var(--bg-elevated)] border border-[var(--border-subtle)] font-mono-num text-xs hover:border-[#10B981] cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5 text-[#10B981]" />
                  <span>Claim Kalshi Referral Bonus →</span>
                </button>
              </div>

              {/* Peer Referral & Go-Live Monetization Readiness */}
              <div
                data-testid="control-center-monetization-panel"
                className="pt-4 border-t border-[var(--border-subtle)] space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs">
                    <div className="font-semibold">QUORUM Referral Invite Link (+100 Credits / Invite)</div>
                    <div className="text-[var(--text-secondary)] font-mono-num mt-0.5 break-all">
                      {saas.userReferralShareUrl}
                    </div>
                  </div>
                  <button
                    type="button"
                    data-testid="control-center-copy-invite-btn"
                    onClick={() => {
                      try {
                        void navigator.clipboard?.writeText(saas.userReferralShareUrl);
                      } catch {
                        // ignore
                      }
                      emitGlobalToast({
                        kind: 'success',
                        title: 'Referral Link Copied',
                        message: `Friends get +50 Bonus AI Credits and you earn +100 Credits (${saas.userReferralCode || 'QRM'}).`,
                      });
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[var(--bg-elevated)] border border-[var(--border-subtle)] font-mono-num text-xs hover:border-[#10B981] cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5 text-[#10B981]" />
                    <span>Copy Invite Link</span>
                  </button>
                </div>

                {saas.isActualOwner && (
                  <div className="p-3 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] space-y-2 font-mono-num text-xs">
                    <div className="font-semibold flex flex-wrap items-center justify-between gap-2">
                      <span>Billing Go-Live Readiness &amp; Funnel Telemetry</span>
                      <span
                        className={
                          saas.billingReadiness.liveBillingReady
                            ? 'text-[#10B981]'
                            : 'text-[#F59E0B]'
                        }
                      >
                        {saas.billingReadiness.stripeSecretConfigured &&
                        saas.billingReadiness.stripeWebhookConfigured
                          ? 'LIVE STRIPE READY'
                          : saas.billingReadiness.liveBillingReady
                            ? 'LIVE WHOP CHECKOUT READY'
                            : 'PREVIEW MODE (Configure .env)'}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] text-[var(--text-secondary)]">
                      <div>
                        Secret Key:{' '}
                        <strong className="text-[var(--text-primary)]">
                          {saas.billingReadiness.stripeSecretConfigured ? 'Set' : 'Unset'}
                        </strong>
                      </div>
                      <div>
                        Webhook:{' '}
                        <strong className="text-[var(--text-primary)]">
                          {saas.billingReadiness.stripeWebhookConfigured ? 'Set' : 'Unset'}
                        </strong>
                      </div>
                      <div>
                        Price IDs:{' '}
                        <strong className="text-[var(--text-primary)]">
                          {saas.billingReadiness.configuredPriceIdsCount}/8
                        </strong>
                      </div>
                      <div>
                        Checkout Links:{' '}
                        <strong className="text-[var(--text-primary)]">
                          {saas.billingReadiness.directLinksConfigured}/5
                        </strong>
                      </div>
                    </div>
                    {funnelSummary?.totals && (
                      <div className="pt-2 border-t border-[var(--border-subtle)] flex flex-wrap gap-4 text-[11px] text-[var(--text-secondary)]">
                        <span>Users: <strong className="text-[var(--text-primary)]">{funnelSummary.totals.registeredUsers}</strong></span>
                        <span>Paid: <strong className="text-[#10B981]">{funnelSummary.totals.paidSubscribers}</strong></span>
                        <span>Referrals: <strong className="text-[var(--text-primary)]">{funnelSummary.totals.referredSignups}</strong></span>
                        <span>Checkouts: <strong className="text-[var(--text-primary)]">{funnelSummary.counts?.checkout_start ?? 0}</strong></span>
                        <span>Share Cards: <strong className="text-[var(--text-primary)]">{funnelSummary.counts?.share_card ?? 0}</strong></span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 4: Toast & Error Log History + Draft Storage */}
          {activeTab === 'diagnostics' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold">
                    4. Saved Form Drafts (sessionStorage) &amp; Quiet Toast History
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Unsaved form drafts survive tab switches and browser Back navigation automatically.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    data-testid="control-center-clear-drafts-btn"
                    onClick={handleClearDrafts}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[var(--bg-elevated)] border border-[var(--border-subtle)] font-mono-num text-xs hover:border-[#EF4444] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5 text-[#EF4444]" />
                    <span>Clear Saved Form Drafts ({draftKeys.length})</span>
                  </button>
                  <button
                    type="button"
                    data-testid="control-center-clear-toast-logs-btn"
                    onClick={handleClearToastLogs}
                    className="px-3 py-1.5 rounded bg-[var(--bg-elevated)] border border-[var(--border-subtle)] font-mono-num text-xs cursor-pointer"
                  >
                    Clear Log ({logItems.length})
                  </button>
                </div>
              </div>

              <div className="space-y-2 max-h-64 overflow-y-auto font-mono-num text-xs">
                {logItems.length === 0 ? (
                  <div className="p-4 rounded bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)]">
                    No intercepted API errors or toast events recorded in this session.
                  </div>
                ) : (
                  logItems.map((item) => (
                    <div
                      key={item.id}
                      className="p-2.5 rounded bg-[var(--bg-elevated)] border border-[var(--border-subtle)] flex items-center justify-between gap-3"
                    >
                      <div className="truncate">
                        <strong className="text-[var(--text-primary)]">{item.title}:</strong>{' '}
                        <span className="text-[var(--text-secondary)]">{item.message}</span>
                      </div>
                      <span className="text-[10px] text-[var(--text-muted)] shrink-0">
                        {new Date(item.createdAtMs).toLocaleTimeString()}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* TAB 6: 27-Point Pre-Launch Security Report & Leak Guard */}
          {activeTab === 'security' && (
            <div className="space-y-5" data-testid="control-center-security-audit-panel">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-[#10B981]" />
                    <span>6. 27-Point Pre-Launch Security Report &amp; Leak Lock</span>
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                    Live server self-test across Auth, Input/CSRF/CORS, Secret/Billing Isolation, and AI Bill-Protection Caps.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    data-testid="control-center-run-security-audit-btn"
                    disabled={auditLoading}
                    onClick={() => void runLiveSecurityAudit()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#10B981] text-[#04120a] font-mono-num text-xs font-bold hover:opacity-90 disabled:opacity-60 cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${auditLoading ? 'animate-spin' : ''}`} />
                    <span>{auditLoading ? 'Running Self-Test...' : 'Run Live Security Self-Test'}</span>
                  </button>
                  <button
                    type="button"
                    data-testid="control-center-revoke-keys-btn"
                    disabled={revokingKeys}
                    onClick={() => void handleRevokeAllByokKeys()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[var(--bg-elevated)] border border-[#EF4444]/60 text-[#EF4444] font-mono-num text-xs font-semibold hover:bg-[#EF4444]/10 disabled:opacity-60 cursor-pointer"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>{revokingKeys ? 'Revoking...' : 'Rotate & Revoke Stored BYOK Keys'}</span>
                  </button>
                </div>
              </div>

              {!saas.serverAuthenticated && (
                <div className="p-3.5 rounded-lg bg-[#F59E0B]/10 border border-[#F59E0B]/40 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs text-[var(--text-primary)]">
                    <Lock className="w-4 h-4 text-[#F59E0B] shrink-0" />
                    <span>
                      <code>/api/security/audit-report</code> is strictly locked behind Owner Auth (HTTP 401/403). Sign in with your Owner session to run the live server self-test.
                    </span>
                  </div>
                  <button
                    type="button"
                    data-testid="control-center-security-signin-btn"
                    onClick={() => saas.openAuthModal('signin')}
                    className="px-3 py-1.5 rounded bg-[#F59E0B] text-[#09090b] font-mono-num text-xs font-bold cursor-pointer"
                  >
                    Authenticate Owner Session
                  </button>
                </div>
              )}

              {auditError && (
                <div
                  data-testid="control-center-security-error"
                  className="p-3 rounded-lg bg-[#EF4444]/10 border border-[#EF4444]/40 text-xs font-mono-num text-[#EF4444] flex items-center gap-2"
                >
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                  <span>{auditError}</span>
                </div>
              )}

              {/* Found / Fixed / Open Scorecards */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-3.5 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
                  <div className="text-[10px] font-mono-num uppercase tracking-wide text-[var(--text-secondary)]">
                    Found (Active Exposures)
                  </div>
                  <div
                    data-testid="security-kpi-found"
                    className="text-2xl font-bold font-mono-num mt-1 text-[#10B981]"
                  >
                    {auditReport ? auditReport.found : '—'}
                  </div>
                </div>
                <div className="p-3.5 rounded-lg bg-[var(--bg-elevated)] border border-[#10B981]/40">
                  <div className="text-[10px] font-mono-num uppercase tracking-wide text-[var(--text-secondary)]">
                    Fixed &amp; Enforced
                  </div>
                  <div
                    data-testid="security-kpi-fixed"
                    className="text-2xl font-bold font-mono-num mt-1 text-[#10B981]"
                  >
                    {auditReport ? `${auditReport.fixed} / 27` : '— / 27'}
                  </div>
                </div>
                <div className="p-3.5 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
                  <div className="text-[10px] font-mono-num uppercase tracking-wide text-[var(--text-secondary)]">
                    Open Items
                  </div>
                  <div
                    data-testid="security-kpi-open"
                    className={`text-2xl font-bold font-mono-num mt-1 ${
                      auditReport && auditReport.open > 0 ? 'text-[#EF4444]' : 'text-[#10B981]'
                    }`}
                  >
                    {auditReport ? auditReport.open : '—'}
                  </div>
                </div>
              </div>

              {/* API Bill-Protection Lock Telemetry */}
              <div className="p-3.5 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold font-mono-num">
                    API Bill-Protection &amp; Secret Leak Lock
                  </span>
                  <span className="px-2 py-0.5 rounded bg-[#10B981]/15 text-[#10B981] font-mono-num text-[10px] font-semibold">
                    0 CLIENT SECRETS IN BUNDLE
                  </span>
                </div>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-[11px] font-mono-num text-[var(--text-secondary)]">
                  <div className="p-2 rounded bg-[var(--bg-card)] border border-[var(--border-subtle)]">
                    <div className="text-[10px] text-[var(--text-muted)]">Daily AI Proxy Cap</div>
                    <div className="text-[var(--text-primary)] font-semibold">
                      {auditReport
                        ? `${auditReport.billProtection.usedToday} / ${auditReport.billProtection.maxDailyCalls}`
                        : '0 / 400'}
                    </div>
                  </div>
                  <div className="p-2 rounded bg-[var(--bg-card)] border border-[var(--border-subtle)]">
                    <div className="text-[10px] text-[var(--text-muted)]">Max Output Tokens</div>
                    <div className="text-[var(--text-primary)] font-semibold">
                      {auditReport ? auditReport.billProtection.maxOutputTokens : 512} tokens
                    </div>
                  </div>
                  <div className="p-2 rounded bg-[var(--bg-card)] border border-[var(--border-subtle)]">
                    <div className="text-[10px] text-[var(--text-muted)]">JSON / PEM Limits</div>
                    <div className="text-[var(--text-primary)] font-semibold">32kb / 8kb PEM</div>
                  </div>
                  <div className="p-2 rounded bg-[var(--bg-card)] border border-[var(--border-subtle)]">
                    <div className="text-[10px] text-[var(--text-muted)]">Rate &amp; CSRF</div>
                    <div className="text-[var(--text-primary)] font-semibold">10/20 rpm + X-Krypt-CSRF</div>
                  </div>
                </div>
              </div>

              {/* Part Filter Bar + 27-Point Checklist */}
              {auditReport && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          { id: 'ALL', label: `All (${auditReport.checks.length})` },
                          { id: 'A', label: 'A: Auth & RBAC (1–7)' },
                          { id: 'B', label: 'B: Input & Headers (8–14)' },
                          { id: 'C', label: 'C: Keys & Billing (15–24)' },
                          { id: 'D', label: 'D: Alerts & Audit (25–27)' },
                        ] as const
                      ).map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setAuditPartFilter(f.id)}
                          className={`px-2.5 py-1 rounded text-[11px] font-mono-num border cursor-pointer ${
                            auditPartFilter === f.id
                              ? 'bg-[#10B981]/15 border-[#10B981] text-[#10B981] font-semibold'
                              : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                    <span className="text-[10px] font-mono-num text-[var(--text-muted)]">
                      Last verified: {new Date(auditReport.timestamp).toLocaleTimeString()}
                    </span>
                  </div>

                  <div
                    data-testid="security-checklist-items"
                    className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-[380px] overflow-y-auto pr-1"
                  >
                    {auditReport.checks
                      .filter((c) => auditPartFilter === 'ALL' || c.part === auditPartFilter)
                      .map((check) => (
                        <div
                          key={check.number}
                          data-testid={`security-check-${check.number}`}
                          className="p-3 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-mono-num font-bold text-[var(--text-primary)]">
                              {check.code} · {check.title}
                            </span>
                            <span
                              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono-num font-bold shrink-0 ${
                                check.status === 'FIXED'
                                  ? 'bg-[#10B981]/15 text-[#10B981]'
                                  : 'bg-[#EF4444]/15 text-[#EF4444]'
                              }`}
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              {check.status}
                            </span>
                          </div>
                          <p className="text-[11px] text-[var(--text-secondary)] leading-snug">
                            {check.plainEnglishSummary}
                          </p>
                          <div className="text-[10px] font-mono-num text-[#10B981]/90">
                            ✓ {check.liveVerification}
                          </div>
                        </div>
                      ))}
                  </div>

                  {auditReport.recentIncidents.length > 0 && (
                    <div className="pt-2 border-t border-[var(--border-subtle)] space-y-1.5">
                      <div className="text-xs font-semibold font-mono-num">
                        Recent Blocked Security Probes ({auditReport.recentIncidentsCount})
                      </div>
                      <div className="max-h-36 overflow-y-auto space-y-1 font-mono-num text-[11px]">
                        {auditReport.recentIncidents.map((inc) => (
                          <div
                            key={inc.id}
                            className="px-2.5 py-1.5 rounded bg-[var(--bg-card)] border border-[var(--border-subtle)] flex items-center justify-between gap-2"
                          >
                            <span className="truncate text-[var(--text-secondary)]">
                              <strong className="text-[#F59E0B]">{inc.category}</strong> · {inc.method} {inc.path} — {inc.detail}
                            </span>
                            <span className="text-[10px] text-[var(--text-muted)] shrink-0">
                              {inc.ip}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Developer Repo Architecture & LLM Context Card (Control Center only) */}
        <ControlCenterRepoDevToolsCard />
      </div>

      {/* 6-Digit OTP Verification Modal for Payout / API Key Gate */}
      {showPayoutOtpModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Two-Factor Verification"
          data-testid="control-center-otp-modal-backdrop"
          className="fixed inset-0 z-[190] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <OtpVerificationModal
            destination="+1 (415) 555-0132"
            expectedCode="482913"
            showDemoAutofillPill
            onClose={() => setShowPayoutOtpModal(false)}
            onResend={() =>
              emitGlobalToast({
                kind: 'info',
                title: 'Code Resent',
                message: 'Sent a fresh 6-digit verification code to +1 (415) 555-0132.',
              })
            }
            onVerified={() => {
              setPayoutUnlocked(true);
              setShowPayoutOtpModal(false);
              emitGlobalToast({
                kind: 'success',
                title: '2FA Verified',
                message: 'Payout & API key vault unlocked for this session.',
              });
            }}
          />
        </div>
      )}
    </div>
  );
};

const ControlCenterKalshiEnvCard: React.FC<{
  kalshiEnv: 'prod' | 'demo' | 'sim';
  onChangeKalshiEnv?: (env: 'prod' | 'demo') => void;
}> = ({ kalshiEnv, onChangeKalshiEnv }) => {
  const telemetry = useTelemetry();
  const [armLiveOpen, setArmLiveOpen] = useState(false);
  const canArmProd = telemetry.kalshiVerified;
  const effectiveLive = canArmProd && kalshiEnv === 'prod';

  return (
    <div
      data-testid="control-center-kalshi-env-card"
      className="krypt-card p-4 space-y-2.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xs font-semibold flex items-center gap-2">
            <span>Kalshi Trade API v2 Environment</span>
            <span
              data-testid="control-center-kalshi-env-status"
              className={`px-2 py-0.5 rounded border font-mono-num text-[10px] font-bold uppercase ${
                effectiveLive
                  ? 'bg-[#10B981]/15 border-[#10B981]/50 text-[#10B981]'
                  : 'bg-[#F59E0B]/15 border-[#F59E0B]/50 text-[#FBBF24]'
              }`}
            >
              {effectiveLive ? 'KALSHI LIVE' : 'KALSHI DEMO / PAPER'}
            </span>
          </h2>
          <p className="text-[11px] text-[var(--text-secondary)]">
            {canArmProd
              ? 'RSA-PSS verified. Switching to Production requires 2-step ARM LIVE confirmation.'
              : 'Locked to Demo / Paper until your Kalshi API key is verified in API Keys.'}
          </p>
        </div>
        <div className="flex items-center gap-2 font-mono-num text-xs">
          <button
            type="button"
            data-testid="control-center-kalshi-env-demo"
            aria-pressed={!effectiveLive}
            onClick={() => onChangeKalshiEnv?.('demo')}
            className={`px-3 py-1.5 rounded-lg border font-semibold transition-colors cursor-pointer ${
              !effectiveLive
                ? 'bg-[#F59E0B]/20 border-[#F59E0B] text-[#FBBF24]'
                : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            KALSHI DEMO
          </button>
          <button
            type="button"
            disabled={!canArmProd}
            data-testid="control-center-kalshi-env-prod"
            aria-pressed={effectiveLive}
            title={
              canArmProd
                ? 'Requires 2-step ARM LIVE confirmation'
                : 'Locked: Verify your Kalshi API key in API Keys first'
            }
            onClick={() => {
              if (!canArmProd) return;
              setArmLiveOpen(true);
            }}
            className={`px-3 py-1.5 rounded-lg border font-semibold transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
              effectiveLive
                ? 'bg-[#10B981]/20 border-[#10B981] text-[#10B981]'
                : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
            }`}
          >
            {canArmProd ? 'KALSHI LIVE' : 'LIVE LOCKED'}
          </button>
        </div>
      </div>
      <div className="text-[11px] font-mono-num text-[var(--text-secondary)] flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[var(--border-subtle)]">
        <span>
          Active Endpoint:{' '}
          <strong className="text-[var(--text-primary)]">
            {effectiveLive
              ? 'https://external-api.kalshi.com/trade-api/v2'
              : 'https://external-api.demo.kalshi.co/trade-api/v2'}
          </strong>
        </span>
        <span>Signing: Server-Side RSA-PSS SHA-256</span>
      </div>

      <ArmLiveConfirmModal
        open={armLiveOpen}
        kalshiVerified={canArmProd}
        onCancel={() => setArmLiveOpen(false)}
        onConfirmed={() => {
          setArmLiveOpen(false);
          onChangeKalshiEnv?.('prod');
          emitGlobalToast({
            kind: 'warning',
            title: 'Switched to Kalshi Production',
            message: 'Production endpoint armed. Every order still requires confirmation.',
          });
        }}
      />
    </div>
  );
};

const QUORUM_REPO_SLUG = 'noboyorg/quorum';
const QUORUM_GITDIAGRAM_URL = `https://gitdiagram.com/${QUORUM_REPO_SLUG}`;
const QUORUM_GITINGEST_URL = `https://gitingest.com/${QUORUM_REPO_SLUG}`;

const ControlCenterRepoDevToolsCard: React.FC = () => {
  const [copiedGitIngest, setCopiedGitIngest] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const handleCopyGitIngestUrl = async () => {
    let copied = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(QUORUM_GITINGEST_URL);
        copied = true;
      }
    } catch {
      copied = false;
    }

    if (!copied) {
      try {
        const textarea = document.createElement('textarea');
        textarea.value = QUORUM_GITINGEST_URL;
        textarea.setAttribute('readonly', '');
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        copied = document.execCommand('copy');
        document.body.removeChild(textarea);
      } catch {
        copied = false;
      }
    }

    if (copied) {
      setCopiedGitIngest(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedGitIngest(false);
        copyTimerRef.current = null;
      }, 2200);
      emitGlobalToast({
        kind: 'success',
        title: 'GitIngest URL Copied',
        message: QUORUM_GITINGEST_URL,
      });
    } else {
      emitGlobalToast({
        kind: 'warning',
        title: 'Clipboard Unavailable',
        message: `Copy manually: ${QUORUM_GITINGEST_URL}`,
      });
    }
  };

  return (
    <section
      data-testid="control-center-repo-devtools"
      aria-label="Repo Architecture and AI Context"
      className="krypt-card p-4"
    >
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span
              aria-hidden="true"
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--accent-positive)]"
            >
              <GitCompare className="w-3.5 h-3.5" />
            </span>
            <h2 className="text-xs font-semibold text-[var(--text-primary)]">
              Repo Architecture &amp; AI Context
            </h2>
            <span className="px-1.5 py-0.5 rounded bg-[var(--bg-elevated)] border border-[var(--border-subtle)] font-mono-num text-[10px] font-medium text-[var(--text-secondary)]">
              {QUORUM_REPO_SLUG}
            </span>
          </div>
          <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed break-words">
            Instant architecture diagram and LLM-ready codebase digest for{' '}
            <code className="font-mono-num text-[var(--text-primary)]">
              {QUORUM_REPO_SLUG}
            </code>{' '}
            (requires public access or GitHub login for private repos).
          </p>
        </div>

        <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2 lg:shrink-0">
          <a
            href={QUORUM_GITDIAGRAM_URL}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="control-center-gitdiagram-link"
            className="inline-flex min-h-[36px] items-center justify-center gap-1.5 px-3 py-1.5 rounded-md bg-[#10B981] border border-[#10B981] text-[#04120a] hover:bg-[#0ea572] font-mono-num text-xs font-semibold whitespace-nowrap transition-colors"
          >
            <GitCompare className="w-3.5 h-3.5 shrink-0" />
            <span>Open GitDiagram</span>
            <ExternalLink className="w-3 h-3 shrink-0" />
          </a>

          <a
            href={QUORUM_GITINGEST_URL}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="control-center-gitingest-link"
            className="inline-flex min-h-[36px] items-center justify-center gap-1.5 px-3 py-1.5 rounded-md bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)] hover:border-[#10B981] font-mono-num text-xs font-semibold whitespace-nowrap transition-colors"
          >
            <FileCode2 className="w-3.5 h-3.5 shrink-0 text-[var(--accent-positive)]" />
            <span>Open GitIngest</span>
            <ExternalLink className="w-3 h-3 shrink-0 text-[var(--text-secondary)]" />
          </a>

          <button
            type="button"
            data-testid="control-center-copy-gitingest-btn"
            onClick={() => void handleCopyGitIngestUrl()}
            className={`inline-flex min-h-[36px] items-center justify-center gap-1.5 px-3 py-1.5 rounded-md border font-mono-num text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
              copiedGitIngest
                ? 'bg-[#10B981]/15 border-[#10B981] text-[var(--accent-positive)]'
                : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-primary)] hover:border-[#10B981]'
            }`}
          >
            {copiedGitIngest ? (
              <>
                <Check className="w-3.5 h-3.5 shrink-0" />
                <span>Copied ✓</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 shrink-0 text-[var(--accent-positive)]" />
                <span>Copy GitIngest URL</span>
              </>
            )}
          </button>
        </div>
      </div>
    </section>
  );
};
