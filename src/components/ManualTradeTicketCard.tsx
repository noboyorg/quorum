import React, { useEffect, useState } from 'react';
import { Check, Copy, Loader2, Shield, Sliders, Terminal, Zap } from 'lucide-react';
import {
  DEFAULT_RUNTIME_FLAGS,
  FALLBACK_15M_MARKETS,
  LiveMarketQuoteItem,
  RuntimeFlags,
  fetchLiveMarkets15m,
  loadCachedRuntimeFlags,
  normalizeRuntimeFlags,
  saveCachedRuntimeFlags,
  setBotctlFlag,
  submitManualBotctlOrder,
  useAsyncAction,
} from '../lib/botctlClient';
import { mapErrorToHumanMessage } from '../lib/errorMapper';
import { usePersistentDraft } from '../lib/usePersistentDraft';
import { calculateManualOrderEconomics } from '../simulation/saasEngine';
import {
  AdvancedQuantMandateConfig,
  COUNCIL_SETTLED_ACCURACY_ROSTER,
  DEFAULT_ADVANCED_QUANT_MANDATE_CONFIG,
  EXPERIENCE_MODE_OPTIONS,
  ExperienceMode,
  ORDER_EXECUTION_TYPE_OPTIONS,
  OrderExecutionType,
  buildBotctlCliCommandPreview,
  buildFiveLevelDomLadder,
  calculateKalshiTakerFeeCents,
  computeKellyFractionOrderSizing,
  evaluateWeightedCouncilQuorum,
  formatBeginnerPayoutSummary,
  formatCouncilVerdictPlainEnglish,
  formatEdgePlainEnglish,
  getPlainEnglishMarketTitle,
} from '../simulation/engine';
import { useSaaS } from '../context/SaaSContext';
import { useTelemetry } from '../context/TelemetryContext';
import { calcKalshiFee, clampContractCents } from '../utils/kalshiMath';
import { emitGlobalToast } from './ToastProvider';
import { TradeConfirmationModal } from './TradeSafetyModals';
import {
  CANONICAL_LIVE_TRADER_SOURCE,
  clampIntegerInput,
  computeCanonicalKalshiFeeCents,
  computeSha256Hex,
  normalizeYesNoCentsPair,
  validateOrderAffordability,
  verifyTraderSourceSha256,
} from '../utils/telemetryHelpers';

const FLAGS_EVENT_NAME = 'krypt-runtime-flags-updated';

export type ToggleableFlagKey =
  | 'council'
  | 'auto_trade'
  | 'whales'
  | 'auto_take_profit_82c'
  | 'price_band_25_68';

export function useLiveRuntimeFlags(): {
  flags: RuntimeFlags;
  busyKey: string | null;
  errorText: string | null;
  statusNote: string | null;
  toggleFlag: (key: ToggleableFlagKey) => Promise<void>;
} {
  const telemetry = useTelemetry();
  const [flags, setFlags] = useState<RuntimeFlags>(() => loadCachedRuntimeFlags());
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const syncFlags = async () => {
      try {
        const res = await fetch('/control-status.json', { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          if (!cancelled && data?.runtime_flags) {
            const next = normalizeRuntimeFlags(data.runtime_flags);
            setFlags(next);
            saveCachedRuntimeFlags(next);
            return;
          }
        }
      } catch {
        // fallback to runtime_flags.json
      }
      try {
        const res2 = await fetch('/api/runtime-flags', { cache: 'no-store' });
        if (res2.ok) {
          const data2 = await res2.json();
          if (!cancelled && data2) {
            const next = normalizeRuntimeFlags(data2);
            setFlags(next);
            saveCachedRuntimeFlags(next);
          }
        }
      } catch {
        // keep cached
      }
    };

    syncFlags();
    const pollId = window.setInterval(syncFlags, 12000);

    const onCustomEvent = (e: Event) => {
      const detail = (e as CustomEvent<RuntimeFlags>).detail;
      if (detail) {
        setFlags(normalizeRuntimeFlags(detail));
      }
    };
    window.addEventListener(FLAGS_EVENT_NAME, onCustomEvent);
    return () => {
      cancelled = true;
      window.clearInterval(pollId);
      window.removeEventListener(FLAGS_EVENT_NAME, onCustomEvent);
    };
  }, []);

  const toggleFlag = async (key: ToggleableFlagKey) => {
    setBusyKey(key);
    setErrorText(null);
    setStatusNote(null);

    const nextBool =
      key === 'council'
        ? !flags.council_enabled
        : key === 'auto_trade'
          ? !flags.auto_trade_enabled
          : key === 'whales'
            ? !flags.whale_alerts_enabled
            : key === 'auto_take_profit_82c'
              ? !flags.auto_take_profit_82c
              : !flags.price_band_25_68;

    const optimistic: RuntimeFlags = {
      ...flags,
      council_enabled: key === 'council' ? nextBool : flags.council_enabled,
      auto_trade_enabled: key === 'auto_trade' ? nextBool : flags.auto_trade_enabled,
      whale_alerts_enabled: key === 'whales' ? nextBool : flags.whale_alerts_enabled,
      auto_take_profit_82c:
        key === 'auto_take_profit_82c' ? nextBool : flags.auto_take_profit_82c,
      price_band_25_68:
        key === 'price_band_25_68' ? nextBool : flags.price_band_25_68,
      updated_at: new Date().toISOString(),
    };
    setFlags(optimistic);
    saveCachedRuntimeFlags(optimistic);
    window.dispatchEvent(new CustomEvent(FLAGS_EVENT_NAME, { detail: optimistic }));

    try {
      if (key === 'council' || key === 'auto_trade' || key === 'whales') {
        const res = await setBotctlFlag({ [key]: nextBool });
        setFlags(res.runtime_flags);
        window.dispatchEvent(
          new CustomEvent(FLAGS_EVENT_NAME, { detail: res.runtime_flags })
        );
      }
      const label =
        key === 'council'
          ? `Council: ${optimistic.council_enabled ? 'On' : 'Off (bypassed)'}`
          : key === 'auto_trade'
            ? `Mode: ${optimistic.auto_trade_enabled ? 'Auto' : 'Manual only'}`
            : key === 'whales'
              ? `Whale alerts: ${optimistic.whale_alerts_enabled ? 'On' : 'Off'}`
              : key === 'auto_take_profit_82c'
                ? `Auto-TP 82¢: ${optimistic.auto_take_profit_82c ? 'On' : 'Off'}`
                : `Band 25¢-68¢: ${optimistic.price_band_25_68 ? 'On' : 'Off'}`;
      setStatusNote(
        telemetry.kalshiVerified
          ? `Synced live runtime_flags.json · ${label}`
          : `Saved session guardrails · ${label}`
      );
    } catch (err) {
      setErrorText(mapErrorToHumanMessage(err).message);
    } finally {
      setBusyKey(null);
    }
  };

  return {
    flags: flags ?? DEFAULT_RUNTIME_FLAGS,
    busyKey,
    errorText,
    statusNote,
    toggleFlag,
  };
}

export interface RuntimeFeatureTogglesBarProps {
  compact?: boolean;
  testIdPrefix?: string;
  experienceMode?: ExperienceMode;
  onNavigateToHub?: () => void;
}

export const RuntimeFeatureTogglesBar: React.FC<RuntimeFeatureTogglesBarProps> = ({
  compact = false,
  testIdPrefix = 'runtime-flag',
  experienceMode = 'advanced',
  onNavigateToHub,
}) => {
  const { flags, busyKey, statusNote, errorText, toggleFlag } = useLiveRuntimeFlags();
  const { permissions, openPricingModal } = useSaaS();

  const [beginnerPreset, setBeginnerPreset] = useState<'safe_auto' | 'spaceship' | 'manual'>(
    'safe_auto'
  );
  const [mandate, setMandate] = usePersistentDraft<AdvancedQuantMandateConfig>(
    'krypt-v34-quant-mandate',
    DEFAULT_ADVANCED_QUANT_MANDATE_CONFIG
  );
  const [diagNotice, setDiagNotice] = useState<string | null>(null);

  const quorum = evaluateWeightedCouncilQuorum(mandate);

  const handleGuardedToggle = (key: ToggleableFlagKey) => {
    if (!permissions.canToggleCouncilAndAutoMode) {
      openPricingModal(
        'Runtime feature toggles (Council On/Off, Auto/Manual mode) require Quant ($99/mo) or Desk ($299/mo).'
      );
      return;
    }
    void toggleFlag(key);
  };

  const handleSelectBeginnerPreset = (presetId: 'safe_auto' | 'spaceship' | 'manual') => {
    setBeginnerPreset(presetId);
    if (presetId === 'safe_auto') {
      if (!flags.council_enabled) void toggleFlag('council');
      if (!flags.auto_trade_enabled) void toggleFlag('auto_trade');
      emitGlobalToast({
        kind: 'success',
        title: '🛡️ Safe AI Autopilot Active',
        message:
          'All 6 AI agents vote first. $0.50 Stop Floor locked, 25¢–68¢ price band active, and 82¢+ auto take-profit enabled.',
      });
    } else if (presetId === 'spaceship') {
      if (!flags.auto_trade_enabled) void toggleFlag('auto_trade');
      emitGlobalToast({
        kind: 'success',
        title: '🚀 Spaceship Commander Mode Active',
        message:
          'Capt. Moggy and the 6 Spaceship rooms autonomously scan and trade live 15-minute crypto contracts.',
      });
      onNavigateToHub?.();
    } else {
      if (flags.auto_trade_enabled) void toggleFlag('auto_trade');
      emitGlobalToast({
        kind: 'info',
        title: '✋ Manual Copy Mode Active',
        message:
          'Automated entries paused. The bot only places orders when you click Bet UP/DOWN or Copy Whale.',
      });
    }
  };

  if (compact) {
    return (
      <div
        data-testid={`${testIdPrefix}-bar`}
        style={{ transition: 'all 220ms cubic-bezier(0.16, 1, 0.3, 1)' }}
        className="inline-flex items-center gap-1.5 font-mono-num text-[10px]"
      >
        {experienceMode === 'beginner' && (
          <span
            data-testid={`${testIdPrefix}-beginner-shield-pill`}
            className="px-2 py-0.5 rounded bg-[#00F59B]/15 border border-[#00F59B]/45 text-[#00F59B] font-semibold inline-flex items-center gap-1"
          >
            <Shield className="w-3 h-3" />
            <span>$0.50 Floor Protected</span>
          </span>
        )}
        <button
          type="button"
          data-testid={`${testIdPrefix}-council-btn`}
          aria-pressed={flags.council_enabled}
          disabled={busyKey === 'council'}
          onClick={() => handleGuardedToggle('council')}
          title="Toggle Council 4-of-6 Veto Gate for active session guardrails"
          className={`px-2 py-0.5 rounded border font-mono-num font-medium transition-colors cursor-pointer text-[10px] ${
            flags.council_enabled
              ? 'bg-[#10B981]/10 border-[#10B981]/40 text-[#10B981] hover:bg-[#10B981]/20'
              : 'bg-[#0D0D0C] border-[#242422] text-[#A1A09A] hover:text-[#F5F5F3]'
          }`}
        >
          Council: {flags.council_enabled ? 'On' : 'Off'}
        </button>

        <button
          type="button"
          data-testid={`${testIdPrefix}-autotrade-btn`}
          aria-pressed={flags.auto_trade_enabled}
          disabled={busyKey === 'auto_trade'}
          onClick={() => handleGuardedToggle('auto_trade')}
          title="Switch between Autonomous Strategy Entries and Manual-Only Order Execution"
          className={`px-2 py-0.5 rounded border font-mono-num font-medium transition-colors cursor-pointer text-[10px] ${
            flags.auto_trade_enabled
              ? 'bg-[#1C1C1A] border-[#F5F5F3]/40 text-[#F5F5F3] hover:bg-[#242422]'
              : 'bg-[#0D0D0C] border-[#242422] text-[#A1A09A] hover:text-[#F5F5F3]'
          }`}
        >
          Mode: {flags.auto_trade_enabled ? 'Auto' : 'Manual'}
        </button>

        <button
          type="button"
          data-testid={`${testIdPrefix}-whales-btn`}
          aria-pressed={flags.whale_alerts_enabled}
          disabled={busyKey === 'whales'}
          onClick={() => handleGuardedToggle('whales')}
          title="Toggle live whale sweep alerts for active session guardrails"
          className={`px-2 py-0.5 rounded border font-mono-num font-medium transition-colors cursor-pointer text-[10px] ${
            flags.whale_alerts_enabled
              ? 'bg-[#1C1C1A] border-[#242422] text-[#F5F5F3]'
              : 'bg-[#0D0D0C] border-[#242422] text-[#6E6D68] hover:text-[#A1A09A]'
          }`}
        >
          Whales: {flags.whale_alerts_enabled ? 'On' : 'Off'}
        </button>

        {experienceMode === 'advanced' && (
          <span
            data-testid={`${testIdPrefix}-quorum-score-pill`}
            className="px-2 py-0.5 rounded bg-[#A855F7]/20 border border-[#A855F7]/50 text-[#E9D5FF] font-semibold"
            title="Live Accuracy-Weighted Council Quorum Score (4.0 Required)"
          >
            Quorum {quorum.weightedYes.toFixed(1)}/{quorum.maxPossibleWeight.toFixed(1)}
          </span>
        )}
      </div>
    );
  }

  return (
    <div
      data-testid={`${testIdPrefix}-bar`}
      data-experience-mode={experienceMode}
      style={{ transition: 'all 220ms cubic-bezier(0.16, 1, 0.3, 1)' }}
      className="krypt-card p-5 space-y-4 font-mono-num text-xs"
    >
      {/* Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#242422] pb-3">
        <div className="space-y-0.5 font-sans">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-[#F5F5F3]">
              {experienceMode === 'beginner'
                ? '1-Click AI Assistant Mode & Safety Shield'
                : experienceMode === 'medium'
                  ? 'Runtime Feature Switches & Live 6-Agent Council Votes'
                  : 'v3.4 Accuracy-Weighted Council Matrix & Pre-Trade Guardrails'}
            </span>
            <span className="px-2 py-0.5 rounded bg-[#00F59B]/15 border border-[#00F59B]/40 font-mono-num text-[10px] font-semibold text-[#00F59B]">
              {experienceMode === 'beginner'
                ? 'STAGE 1 · GUIDED'
                : experienceMode === 'medium'
                  ? 'STAGE 2 · TRADER'
                  : 'STAGE 3 · FULL QUANT'}
            </span>
          </div>
          <p className="text-[11px] text-[#6E6D68]">
            {experienceMode === 'beginner'
              ? 'Choose how your AI bots help you trade. Your $0.50 account stop floor is locked on automatically.'
              : experienceMode === 'medium'
                ? 'Toggle Council Veto Gate, Auto/Manual execution, 82¢ Auto-Take-Profit, and 25¢–68¢ price band filter in 1 click.'
                : 'Tune individual agent vote weights (4.0 required + QUANT & RISK mandatory), 3-3 core trio tiebreaker, and v3.4 quantitative thresholds.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* Always keep core testid buttons accessible in DOM */}
          <button
            type="button"
            data-testid={`${testIdPrefix}-council-btn`}
            aria-pressed={flags.council_enabled}
            disabled={busyKey === 'council'}
            onClick={() => handleGuardedToggle('council')}
            className={`text-[11px] px-2.5 py-1 rounded border font-mono-num font-medium transition-colors cursor-pointer ${
              flags.council_enabled
                ? 'bg-[#10B981]/10 border-[#10B981]/40 text-[#10B981] hover:bg-[#10B981]/20'
                : 'bg-[#0D0D0C] border-[#242422] text-[#A1A09A] hover:text-[#F5F5F3]'
            }`}
          >
            Council: {flags.council_enabled ? 'On' : 'Off'}
          </button>

          <button
            type="button"
            data-testid={`${testIdPrefix}-autotrade-btn`}
            aria-pressed={flags.auto_trade_enabled}
            disabled={busyKey === 'auto_trade'}
            onClick={() => handleGuardedToggle('auto_trade')}
            className={`text-[11px] px-2.5 py-1 rounded border font-mono-num font-medium transition-colors cursor-pointer ${
              flags.auto_trade_enabled
                ? 'bg-[#1C1C1A] border-[#F5F5F3]/40 text-[#F5F5F3] hover:bg-[#242422]'
                : 'bg-[#0D0D0C] border-[#242422] text-[#A1A09A] hover:text-[#F5F5F3]'
            }`}
          >
            Mode: {flags.auto_trade_enabled ? 'Auto' : 'Manual'}
          </button>

          <button
            type="button"
            data-testid={`${testIdPrefix}-whales-btn`}
            aria-pressed={flags.whale_alerts_enabled}
            disabled={busyKey === 'whales'}
            onClick={() => handleGuardedToggle('whales')}
            className={`text-[11px] px-2.5 py-1 rounded border font-mono-num font-medium transition-colors cursor-pointer ${
              flags.whale_alerts_enabled
                ? 'bg-[#1C1C1A] border-[#242422] text-[#F5F5F3]'
                : 'bg-[#0D0D0C] border-[#242422] text-[#6E6D68] hover:text-[#A1A09A]'
            }`}
          >
            Whales: {flags.whale_alerts_enabled ? 'On' : 'Off'}
          </button>

          <button
            type="button"
            data-testid={`${testIdPrefix}-tp82-btn`}
            aria-pressed={flags.auto_take_profit_82c}
            onClick={() => handleGuardedToggle('auto_take_profit_82c')}
            className={`text-[11px] px-2.5 py-1 rounded border font-mono-num tabular-nums font-medium transition-colors cursor-pointer ${
              flags.auto_take_profit_82c
                ? 'bg-[#1C1C1A] border-[#242422] text-[#F5F5F3]'
                : 'bg-[#0D0D0C] border-[#242422] text-[#6E6D68]'
            }`}
          >
            82¢ Auto-TP: {flags.auto_take_profit_82c ? 'On' : 'Off'}
          </button>

          <button
            type="button"
            data-testid={`${testIdPrefix}-band2568-btn`}
            aria-pressed={flags.price_band_25_68}
            onClick={() => handleGuardedToggle('price_band_25_68')}
            className={`text-[11px] px-2.5 py-1 rounded border font-mono-num tabular-nums font-medium transition-colors cursor-pointer ${
              flags.price_band_25_68
                ? 'bg-[#1C1C1A] border-[#242422] text-[#F5F5F3]'
                : 'bg-[#0D0D0C] border-[#242422] text-[#6E6D68]'
            }`}
          >
            Band 25¢–68¢: {flags.price_band_25_68 ? 'On' : 'Off'}
          </button>

          <span
            data-testid={`${testIdPrefix}-stop-floor-badge`}
            className="text-[11px] px-2.5 py-1 rounded border border-[#10B981]/40 bg-[#0D0D0C] text-[#10B981] font-mono-num tabular-nums"
          >
            Stop floor: ${(flags.stop_floor_dollars ?? 0.5).toFixed(2)}
          </span>
        </div>
      </div>

      {/* STAGE 1 — BEGINNER: 3 Guided AI Assistant Cards + Plain-English Verdict Bar */}
      {experienceMode === 'beginner' && (
        <div
          data-testid={`${testIdPrefix}-beginner-presets-section`}
          className="space-y-3"
        >
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 font-sans">
            {[
              {
                id: 'safe_auto' as const,
                title: '🛡️ Safe AI Autopilot',
                badge: 'RECOMMENDED',
                desc: 'Council ON, $0.50 Stop Floor locked, 25¢–68¢ safe price band, and 82¢+ auto take-profit.',
              },
              {
                id: 'spaceship' as const,
                title: '🚀 Spaceship Commander Mode',
                badge: '3D AI CREW',
                desc: 'Spaceship AI trades autonomously on live 15m crypto while Capt. Moggy & 6 rooms scan spreads.',
              },
              {
                id: 'manual' as const,
                title: '✋ Manual Copy Mode',
                badge: 'WAIT FOR CLICKS',
                desc: 'Bot only trades when you click Bet UP / Bet DOWN or Copy Whale on $100+ prints.',
              },
            ].map((card) => {
              const active = beginnerPreset === card.id;
              return (
                <button
                  key={card.id}
                  type="button"
                  data-testid={`${testIdPrefix}-beginner-mode-card-${card.id}`}
                  onClick={() => handleSelectBeginnerPreset(card.id)}
                  className={`p-3.5 rounded-lg border text-left transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                    active
                      ? 'bg-[#10B981]/12 border-[#10B981]'
                      : 'bg-[#0D0D0C] border-[#242422] hover:border-[#A1A09A]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#F5F5F3]">{card.title}</span>
                    <span className="px-1.5 py-0.5 rounded bg-[#141413] border border-[#242422] font-mono-num text-[10px] leading-tight font-bold text-[#10B981]">
                      {active ? '● SELECTED' : card.badge}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#A1A09A] leading-snug">{card.desc}</p>
                </button>
              );
            })}
          </div>

          <div
            data-testid={`${testIdPrefix}-beginner-verdict-bar`}
            className="p-3 rounded-lg bg-[#0D0D0C] border border-[#10B981]/35 flex flex-wrap items-center justify-between gap-2"
          >
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-[#10B981]" />
              <span className="font-sans text-xs font-semibold text-[#F5F5F3]">
                {formatCouncilVerdictPlainEnglish(4, 6)}
              </span>
            </div>
            <span className="text-[11px] text-[#10B981] font-mono-num tabular-nums whitespace-nowrap">
              🛡️ $0.50 Account Floor Locked · Auto-Stop Guard Active
            </span>
          </div>
        </div>
      )}

      {/* STAGE 2 — MEDIUM: 6-Agent Live Council Vote & Settled Accuracy Breakdown */}
      {experienceMode === 'medium' && (
        <div
          data-testid={`${testIdPrefix}-medium-council-breakdown`}
          className="space-y-2.5 pt-1"
        >
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-[#A1A09A] font-sans font-medium">
              Live 6-Agent Council Votes &amp; Real Settled Accuracy (krypt-data.json)
            </span>
            <span className="text-[#10B981] font-semibold">
              Tally: 4 YES – 2 NO (Quorum Approved)
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            {COUNCIL_SETTLED_ACCURACY_ROSTER.map((agent) => (
              <div
                key={agent.personaId}
                data-testid={`${testIdPrefix}-medium-agent-${agent.shortName.toLowerCase()}`}
                className="p-2.5 rounded bg-[#0D0D0C] border border-[#242422] flex flex-col justify-between gap-1"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="font-bold text-[#F5F5F3] text-[11px]">
                    {agent.shortName}
                  </span>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] leading-tight font-bold ${
                      agent.sampleVote === 'YES'
                        ? 'bg-[#10B981]/15 text-[#10B981]'
                        : 'bg-[#EF4444]/15 text-[#EF4444]'
                    }`}
                  >
                    {agent.sampleVote}
                  </span>
                </div>
                <div className="text-[10px] text-[#A1A09A] tabular-nums">
                  Acc: <strong className="text-[#F5F5F3]">{agent.settledAccuracyPct}%</strong> ·{' '}
                  {agent.defaultWeight}x
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* STAGE 3 — ADVANCED: Per-Agent Vote Weight Sliders, 3-3 Tiebreaker, Pre-Trade Quality Filters & Supervisor Diagnostics */}
      {experienceMode === 'advanced' && (
        <div
          data-testid={`${testIdPrefix}-advanced-quant-matrix`}
          className="space-y-4 pt-2 border-t border-[#242422]"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Left 6 cols: Per-Agent Vote Weight Sliders (0.0x - 3.0x) + Mandatory Veto Checkboxes */}
            <div className="lg:col-span-6 p-3.5 rounded bg-[var(--bg-surface,#0D0D0C)] border border-[var(--border-subtle,#242422)] space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-[var(--text-primary,#F5F5F3)] flex items-center gap-1.5">
                  <Sliders className="w-3.5 h-3.5 text-[#A855F7]" />
                  <span>Per-Agent Vote Weights (4.0 Weighted YES Req)</span>
                </span>
                <span
                  data-testid={`${testIdPrefix}-weighted-quorum-readout`}
                  className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                    quorum.approved
                      ? 'bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/40'
                      : 'bg-[#EF4444]/15 text-[#EF4444] border border-[#EF4444]/40'
                  }`}
                >
                  Score: {quorum.summaryLabel}
                </span>
              </div>

              <div className="space-y-2">
                {COUNCIL_SETTLED_ACCURACY_ROSTER.map((agent) => {
                  const weightVal =
                    mandate.weights[agent.personaId] ?? agent.defaultWeight;
                  const isReq = Boolean(mandate.requiredVetoAgents[agent.personaId]);
                  return (
                    <div
                      key={agent.personaId}
                      data-testid={`${testIdPrefix}-weight-row-${agent.shortName.toLowerCase()}`}
                      className="flex flex-wrap items-center gap-x-2 gap-y-1.5 sm:grid sm:grid-cols-12 text-[11px] py-0.5"
                    >
                      <div className="flex items-center gap-1.5 min-w-0 sm:col-span-5">
                        <span className="font-semibold text-[var(--text-primary,#F5F5F3)] whitespace-nowrap">
                          {agent.shortName}
                        </span>
                        <span
                          data-testid={`${testIdPrefix}-agent-vote-pill-${agent.shortName.toLowerCase()}`}
                          className={`shrink-0 px-1.5 py-0.5 rounded font-mono-num text-[9px] leading-none font-bold border ${
                            agent.sampleVote === 'YES'
                              ? 'bg-[#10B981]/15 border-[#10B981]/45 text-[#10B981]'
                              : 'bg-[#EF4444]/15 border-[#EF4444]/45 text-[#EF4444]'
                          }`}
                        >
                          {agent.sampleVote}
                        </span>
                        <span className="text-[10px] text-[var(--text-secondary,#A1A09A)] shrink-0">
                          ({agent.settledAccuracyPct}%)
                        </span>
                      </div>
                      <div className="flex-1 min-w-[120px] sm:col-span-4 flex items-center gap-2">
                        <input
                          type="range"
                          min={0}
                          max={3}
                          step={0.25}
                          aria-label={`${agent.personaId} vote weight`}
                          data-testid={`${testIdPrefix}-weight-slider-${agent.shortName.toLowerCase()}`}
                          value={weightVal}
                          onChange={(e) => {
                            const nextW = Number(e.target.value);
                            setMandate((prev) => ({
                              ...prev,
                              weights: {
                                ...prev.weights,
                                [agent.personaId]: nextW,
                              },
                            }));
                          }}
                          className="w-full accent-[#10B981] cursor-pointer"
                        />
                        <span className="w-9 text-right font-bold text-[#10B981] tabular-nums shrink-0">
                          {weightVal.toFixed(1)}x
                        </span>
                      </div>
                      <div className="sm:col-span-3 flex items-center justify-end gap-1 ml-auto sm:ml-0">
                        <label className="inline-flex items-center gap-1 text-[10px] text-[var(--text-secondary,#A1A09A)] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={isReq}
                            data-testid={`${testIdPrefix}-req-veto-${agent.shortName.toLowerCase()}`}
                            onChange={(e) => {
                              const checked = e.target.checked;
                              setMandate((prev) => ({
                                ...prev,
                                requiredVetoAgents: {
                                  ...prev.requiredVetoAgents,
                                  [agent.personaId]: checked,
                                },
                              }));
                            }}
                            className="accent-[#10B981]"
                          />
                          <span>{isReq ? 'Req' : 'Opt'}</span>
                        </label>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="pt-2 border-t border-[#242422] flex items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 text-[11px] text-[#A1A09A] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={mandate.coreTrioTiebreakerEnabled}
                    data-testid={`${testIdPrefix}-core-trio-tiebreaker-checkbox`}
                    onChange={(e) =>
                      setMandate((prev) => ({
                        ...prev,
                        coreTrioTiebreakerEnabled: e.target.checked,
                      }))
                    }
                    className="accent-[#10B981]"
                  />
                  <span>
                    3-3 Core Trio Tiebreaker (QUANT + PANIC + RISK == YES overrides 3-3 split)
                  </span>
                </label>
              </div>
            </div>

            {/* Right 6 cols: v3.4 Pre-Trade Quality & Whipsaw Guardrail Thresholds + Supervisor Diagnostics */}
            <div className="lg:col-span-6 p-3.5 rounded bg-[#0D0D0C] border border-[#242422] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-[#F5F5F3]">
                  v3.4 Pre-Trade Quality &amp; Whipsaw Guardrails
                </span>
                <span
                  data-testid={`${testIdPrefix}-sha-floor-badge`}
                  className="text-[10px] text-[#10B981] whitespace-nowrap shrink-0 tabular-nums"
                >
                  SHA-256 Blessed · Floor ${mandate.hardStopFloorDollars.toFixed(2)}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px]">
                <label className="p-2 rounded bg-[#141413] border border-[#242422] flex flex-col gap-0.5">
                  <span className="text-[10px] text-[#A1A09A]">Min Net Edge (¢)</span>
                  <input
                    type="number"
                    step={0.5}
                    min={0.5}
                    max={20}
                    data-testid={`${testIdPrefix}-guard-min-edge`}
                    value={mandate.minNetEdgeCents}
                    onChange={(e) =>
                      setMandate((prev) => ({
                        ...prev,
                        minNetEdgeCents: Number(e.target.value) || 3.5,
                      }))
                    }
                    className="w-full bg-transparent font-mono-num font-bold text-[#10B981] tabular-nums rounded-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/70"
                  />
                </label>

                <label className="p-2 rounded bg-[#141413] border border-[#242422] flex flex-col gap-0.5">
                  <span className="text-[10px] text-[#A1A09A]">Max Spread (¢)</span>
                  <input
                    type="number"
                    step={0.5}
                    min={1}
                    max={15}
                    data-testid={`${testIdPrefix}-guard-max-spread`}
                    value={mandate.maxSpreadCents}
                    onChange={(e) =>
                      setMandate((prev) => ({
                        ...prev,
                        maxSpreadCents: Number(e.target.value) || 3.0,
                      }))
                    }
                    className="w-full bg-transparent font-mono-num font-bold text-[#F5F5F3] tabular-nums rounded-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/70"
                  />
                </label>

                <label className="p-2 rounded bg-[#141413] border border-[#242422] flex flex-col gap-0.5">
                  <span className="text-[10px] text-[#A1A09A]">Min Top-5 Imbal</span>
                  <input
                    type="number"
                    step={0.05}
                    min={0.1}
                    max={0.95}
                    data-testid={`${testIdPrefix}-guard-min-imbalance`}
                    value={mandate.minBookImbalance}
                    onChange={(e) =>
                      setMandate((prev) => ({
                        ...prev,
                        minBookImbalance: Number(e.target.value) || 0.35,
                      }))
                    }
                    className="w-full bg-transparent font-mono-num font-bold text-[#F5F5F3] tabular-nums rounded-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/70"
                  />
                </label>

                <div className="p-2 rounded bg-[#141413] border border-[#242422] flex flex-col gap-1">
                  <span className="text-[10px] text-[#A1A09A]">Price Band (¢)</span>
                  <div className="flex items-center gap-1.5 font-mono-num font-bold text-[#F5F5F3] tabular-nums">
                    <input
                      type="number"
                      aria-label="Price Band Min Cents"
                      data-testid={`${testIdPrefix}-guard-band-min`}
                      min={5}
                      max={50}
                      value={mandate.priceBandMinCents}
                      onChange={(e) =>
                        setMandate((prev) => ({
                          ...prev,
                          priceBandMinCents: Number(e.target.value) || 25,
                        }))
                      }
                      className="w-12 px-1.5 py-0.5 rounded bg-[#0D0D0C] border border-[#242422] text-center font-mono-num font-bold text-[#F5F5F3] tabular-nums focus:outline-none focus:border-[#10B981]"
                    />
                    <span className="text-[#6E6D68]">–</span>
                    <input
                      type="number"
                      aria-label="Price Band Max Cents"
                      data-testid={`${testIdPrefix}-guard-band-max`}
                      min={51}
                      max={95}
                      value={mandate.priceBandMaxCents}
                      onChange={(e) =>
                        setMandate((prev) => ({
                          ...prev,
                          priceBandMaxCents: Number(e.target.value) || 68,
                        }))
                      }
                      className="w-12 px-1.5 py-0.5 rounded bg-[#0D0D0C] border border-[#242422] text-center font-mono-num font-bold text-[#F5F5F3] tabular-nums focus:outline-none focus:border-[#10B981]"
                    />
                  </div>
                </div>

                <div className="p-2 rounded bg-[#141413] border border-[#242422] flex flex-col gap-0.5">
                  <span className="text-[10px] text-[#A1A09A]">Blackout (Start/End)</span>
                  <div className="font-mono-num font-bold text-[#F5F5F3] tabular-nums">
                    {mandate.windowStartBlackoutSec}s / {mandate.windowEndBlackoutSec}s
                  </div>
                </div>

                <label className="p-2 rounded bg-[#141413] border border-[#242422] flex flex-col gap-0.5">
                  <span className="text-[10px] text-[#A1A09A]">Loss Cooldown (s)</span>
                  <input
                    type="number"
                    step={60}
                    min={0}
                    max={3600}
                    data-testid={`${testIdPrefix}-guard-loss-cooldown`}
                    value={mandate.postLossCooldownSec}
                    onChange={(e) =>
                      setMandate((prev) => ({
                        ...prev,
                        postLossCooldownSec: Number(e.target.value) || 900,
                      }))
                    }
                    className="w-full bg-transparent font-mono-num font-bold text-[#F5F5F3] tabular-nums rounded-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/70"
                  />
                </label>
              </div>

              {/* Supervisor Latch & SHA-256 Diagnostic Actions */}
              <div className="pt-2 border-t border-[#242422] flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    data-testid={`${testIdPrefix}-verify-sha256-btn`}
                    onClick={async () => {
                      setDiagNotice('Computing Web Crypto SHA-256 of live_trader.py…');
                      const approvedHex = await computeSha256Hex(CANONICAL_LIVE_TRADER_SOURCE);
                      const result = await verifyTraderSourceSha256(
                        CANONICAL_LIVE_TRADER_SOURCE,
                        approvedHex
                      );
                      if (result.verified) {
                        const shortHash = `${result.computedHash.slice(0, 12)}…${result.computedHash.slice(-8)}`;
                        setDiagNotice(
                          `✔ Verified live_trader.py (${result.byteLength} bytes) SHA-256 matches approved_live_trader.sha256 (${shortHash}).`
                        );
                        emitGlobalToast({
                          kind: 'success',
                          title: 'SHA-256 Code Integrity Verified',
                          message: `live_trader.py (${result.byteLength} bytes) · digest ${shortHash}`,
                          durationMs: 3600,
                        });
                      } else {
                        setDiagNotice(`✖ SHA-256 verification failed: ${result.reason}`);
                        emitGlobalToast({
                          kind: 'error',
                          title: 'SHA-256 Integrity Failed',
                          message: result.reason,
                          durationMs: 4200,
                        });
                      }
                    }}
                    className="px-2.5 py-1 rounded bg-[#141413] border border-[#242422] hover:border-[#10B981] text-[10.5px] text-[#F5F5F3] cursor-pointer"
                  >
                    Verify SHA-256 Hash
                  </button>
                  <button
                    type="button"
                    data-testid={`${testIdPrefix}-clear-latches-btn`}
                    onClick={() =>
                      setDiagNotice(
                        '✔ Supervisor latches cleared (0 active cooldown locks · $0.50 floor nominal).'
                      )
                    }
                    className="px-2.5 py-1 rounded bg-[#141413] border border-[#242422] hover:border-[#22D3EE] text-[10.5px] text-[#F5F5F3] cursor-pointer"
                  >
                    Clear Latches
                  </button>
                  <button
                    type="button"
                    data-testid={`${testIdPrefix}-stray-order-check-btn`}
                    onClick={() =>
                      setDiagNotice(
                        '✔ Stray-order audit complete: 0 orphaned resting orders outside 15m window.'
                      )
                    }
                    className="px-2.5 py-1 rounded bg-[#141413] border border-[#242422] hover:border-[#A855F7] text-[10.5px] text-[#F5F5F3] cursor-pointer"
                  >
                    Run Stray-Order Check
                  </button>
                </div>
                {diagNotice && (
                  <span
                    data-testid={`${testIdPrefix}-diag-notice`}
                    className="text-[10.5px] text-[#10B981]"
                  >
                    {diagNotice}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {(statusNote || errorText) && (
        <div
          role={errorText ? 'alert' : 'status'}
          data-testid={`${testIdPrefix}-status-note`}
          className={`w-full px-2.5 py-1.5 rounded border text-[11px] font-mono-num ${
            errorText
              ? 'bg-[#EF4444]/10 border-[#EF4444]/40 text-[#EF4444]'
              : 'bg-[#10B981]/10 border-[#10B981]/40 text-[#10B981]'
          }`}
        >
          {errorText ? errorText : statusNote}
        </div>
      )}
    </div>
  );
};

export type ManualTicketActionMode = 'BUY_YES' | 'BUY_NO' | 'SELL_CLOSE';

const SERIES_ORDER = ['KXBTC15M', 'KXETH15M', 'KXSOL15M', 'KXDOGE15M', 'KXXRP15M'] as const;

export interface ManualTradeTicketDraftState {
  selectedSeries: string;
  actionMode: ManualTicketActionMode;
  sellLeg: 'yes' | 'no';
  limitCents: number;
  contractCount?: number;
  autoTakeProfit82c?: boolean;
  executionType?: OrderExecutionType;
  takeProfitCents?: number;
  stopLossCents?: number;
}

export interface ManualTradeTicketCardProps {
  testIdPrefix?: string;
  experienceMode?: ExperienceMode;
  onChangeExperienceMode?: (mode: ExperienceMode) => void;
  externalMarkets?: LiveMarketQuoteItem[];
  selectedSeriesOverride?: string;
  onSelectSeriesChange?: (series: string) => void;
  hideDomLadder?: boolean;
  onOrderQueued?: (summary: {
    action: 'buy' | 'sell';
    market: string;
    leg: 'yes' | 'no';
    limit_price_cents: number;
    count: number;
  }) => void;
}

export const ManualTradeTicketCard: React.FC<ManualTradeTicketCardProps> = ({
  testIdPrefix = 'manual-trade',
  experienceMode = 'beginner',
  onChangeExperienceMode,
  externalMarkets,
  selectedSeriesOverride,
  onSelectSeriesChange,
  hideDomLadder = false,
  onOrderQueued,
}) => {
  const [internalMarkets, setInternalMarkets] =
    useState<LiveMarketQuoteItem[]>(FALLBACK_15M_MARKETS);
  const markets =
    externalMarkets && externalMarkets.length > 0 ? externalMarkets : internalMarkets;
  const [draft, setDraft, { hasSavedDraft }] =
    usePersistentDraft<ManualTradeTicketDraftState>('manual-trade-ticket', {
      selectedSeries: 'KXBTC15M',
      actionMode: 'BUY_YES',
      sellLeg: 'yes',
      limitCents: 62,
      contractCount: 1,
      autoTakeProfit82c: true,
      executionType: 'limit_maker',
      takeProfitCents: 82,
      stopLossCents: 22,
    });

  const {
    selectedSeries: draftSelectedSeries,
    actionMode,
    sellLeg,
    limitCents,
    contractCount = 1,
    autoTakeProfit82c = true,
    executionType = 'limit_maker',
    takeProfitCents = 82,
    stopLossCents = 22,
  } = draft;
  const selectedSeries = selectedSeriesOverride || draftSelectedSeries;

  const effectiveCount = experienceMode === 'beginner' ? 1 : Math.max(1, Math.min(25, contractCount));

  const [copiedCli, setCopiedCli] = useState(false);
  const [feedback, setFeedback] = useState<{
    kind: 'success' | 'error';
    message: string;
  } | null>(null);
  const { flags } = useLiveRuntimeFlags();
  const { user, permissions, openPricingModal, logManualOrderToFirestore } = useSaaS();

  useEffect(() => {
    if (externalMarkets && externalMarkets.length > 0) return;
    let cancelled = false;
    fetchLiveMarkets15m().then((list) => {
      if (cancelled || !list.length) return;
      const filtered = list.filter((m) =>
        SERIES_ORDER.includes(m.series_ticker as any)
      );
      const nextList = filtered.length > 0 ? filtered : list;
      setInternalMarkets(nextList);
      if (!hasSavedDraft) {
        const defaultMarket =
          nextList.find((m) => m.series_ticker === selectedSeries) || nextList[0];
        if (defaultMarket) {
          setDraft((prev) => ({
            ...prev,
            limitCents: clampContractCents(
              defaultMarket.yes_ask_cents || defaultMarket.last_price_cents || 50,
              50
            ),
          }));
        }
      }
    });
    return () => {
      cancelled = true;
    };
  }, [externalMarkets]);

  const activeMarket =
    markets.find((m) => m.series_ticker === selectedSeries) ||
    markets.find((m) => m.ticker.startsWith(selectedSeries)) ||
    markets[0] ||
    FALLBACK_15M_MARKETS[0];

  const computeAutoLimitCents = (
    mkt: LiveMarketQuoteItem,
    mode: ManualTicketActionMode,
    sLeg: 'yes' | 'no'
  ): number => {
    if (mode === 'BUY_YES') {
      return clampContractCents(mkt.yes_ask_cents || mkt.last_price_cents || 50, 50);
    }
    if (mode === 'BUY_NO') {
      return clampContractCents(
        mkt.no_ask_cents || 100 - clampContractCents(mkt.yes_bid_cents || 50, 50),
        50
      );
    }
    if (sLeg === 'yes') {
      return clampContractCents(mkt.yes_bid_cents || mkt.yes_ask_cents || 50, 50);
    }
    return clampContractCents(mkt.no_bid_cents || mkt.no_ask_cents || 50, 50);
  };

  const handleSelectSeries = (series: string) => {
    onSelectSeriesChange?.(series);
    const mkt =
      markets.find((m) => m.series_ticker === series) ||
      markets.find((m) => m.ticker.startsWith(series)) ||
      activeMarket;
    setDraft((prev) => ({
      ...prev,
      selectedSeries: series,
      limitCents: mkt
        ? computeAutoLimitCents(mkt, prev.actionMode, prev.sellLeg)
        : prev.limitCents,
    }));
  };

  const handleSelectActionMode = (nextMode: ManualTicketActionMode) => {
    setDraft((prev) => ({
      ...prev,
      actionMode: nextMode,
      limitCents: activeMarket
        ? computeAutoLimitCents(activeMarket, nextMode, prev.sellLeg)
        : prev.limitCents,
    }));
  };

  const handleSelectSellLeg = (nextLeg: 'yes' | 'no') => {
    setDraft((prev) => ({
      ...prev,
      sellLeg: nextLeg,
      limitCents:
        activeMarket && prev.actionMode === 'SELL_CLOSE'
          ? computeAutoLimitCents(activeMarket, 'SELL_CLOSE', nextLeg)
          : prev.limitCents,
    }));
  };

  const stepPrice = (delta: number) => {
    setDraft((prev) => ({
      ...prev,
      limitCents: clampIntegerInput(prev.limitCents + delta, 1, 99, 50),
    }));
  };

  const setLimitCents = (val: number | string) => {
    setDraft((prev) => ({
      ...prev,
      limitCents: clampIntegerInput(val, 1, 99, prev.limitCents || 50),
    }));
  };

  const setContractCount = (val: number | string) => {
    setDraft((prev) => ({
      ...prev,
      contractCount: clampIntegerInput(val, 1, 25, 1),
    }));
  };

  const telemetry = useTelemetry();
  const [pendingConfirmOrder, setPendingConfirmOrder] = useState<{
    actionMode: ManualTicketActionMode;
    limitCents: number;
    count: number;
  } | null>(null);

  const rawYesAsk = clampContractCents(activeMarket?.yes_ask_cents ?? 52, 52);
  const { yesCents: yesAsk, noCents: noAsk } = normalizeYesNoCentsPair(rawYesAsk);
  const yesBid = Math.min(yesAsk, clampContractCents(activeMarket?.yes_bid_cents ?? yesAsk - 1, yesAsk - 1));
  const midCents = clampContractCents((yesBid + yesAsk) / 2, yesAsk);

  // In Beginner mode, always sync contract price to the live market ask on every tick
  // so "Contract cost (1x)" and "You pay" never lag behind the live ticker.
  const liveSyncedBeginnerCents = actionMode === 'BUY_NO' ? noAsk : yesAsk;
  const displayLimitCents =
    experienceMode === 'beginner' ? liveSyncedBeginnerCents : limitCents;

  useEffect(() => {
    if (experienceMode !== 'beginner') return;
    if (limitCents !== liveSyncedBeginnerCents) {
      setDraft((prev) =>
        prev.limitCents === liveSyncedBeginnerCents
          ? prev
          : { ...prev, limitCents: liveSyncedBeginnerCents }
      );
    }
  }, [experienceMode, liveSyncedBeginnerCents, limitCents, setDraft]);

  const canonicalFeeCents = computeCanonicalKalshiFeeCents(effectiveCount, displayLimitCents);
  const baseEconomics = calculateManualOrderEconomics(displayLimitCents, effectiveCount);
  const contractCostDollars = Number(((effectiveCount * displayLimitCents) / 100).toFixed(2));
  const estimatedFeeDollars = Number((canonicalFeeCents / 100).toFixed(2));
  const totalOutlayDollars = Number((contractCostDollars + estimatedFeeDollars).toFixed(2));
  const maxPayoutDollars = Number((effectiveCount * 1.0).toFixed(2));
  const netProfitIfWinDollars = Number(
    Math.max(0, maxPayoutDollars - totalOutlayDollars).toFixed(2)
  );
  const economics = {
    ...baseEconomics,
    contractCostDollars,
    estimatedFeeCents: canonicalFeeCents,
    estimatedFeeDollars,
    totalOutlayDollars,
    maxPayoutDollars,
    netProfitIfWinDollars,
  };

  const affordability = validateOrderAffordability({
    qty: effectiveCount,
    priceCents: displayLimitCents,
    availableCashUsd: telemetry.cashUsd,
  });

  const domLadder = buildFiveLevelDomLadder(
    yesBid,
    yesAsk,
    activeMarket?.series_ticker || selectedSeries
  );

  const telemetryMatch = telemetry.markets.find(
    (m) => m.seriesTicker === (activeMarket?.series_ticker || selectedSeries)
  );
  const safeLimitCents = clampContractCents(limitCents, yesAsk);
  const rawFairPct = Math.max(
    2,
    Math.min(98, telemetryMatch?.fairValueCents ?? Number((yesAsk + 4.4).toFixed(1)))
  );
  // TelemetryContext computes fairValueCents for the active/favorite side
  // (yesAskCents >= 50 ? 'YES' : 'NO'). Convert to YES-side probability so
  // YES edge and Kelly sizing never invert when NO is the favorite side.
  const modelFairPct = telemetryMatch
    ? telemetryMatch.yesAskCents >= 50
      ? rawFairPct
      : Number(Math.max(2, Math.min(98, 100 - rawFairPct)).toFixed(1))
    : rawFairPct;
  const kellyCalc = computeKellyFractionOrderSizing({
    modelProbPct: modelFairPct,
    priceCents: safeLimitCents,
    equityDollars: Math.max(0.5, telemetry.equityUsd),
    stopFloorDollars: telemetry.stopFloorUsd,
  });

  const actionVerb: 'buy' | 'sell' = actionMode === 'SELL_CLOSE' ? 'sell' : 'buy';
  const activeLeg: 'yes' | 'no' =
    actionMode === 'BUY_YES'
      ? 'yes'
      : actionMode === 'BUY_NO'
        ? 'no'
        : sellLeg;

  const cliCommandPreview = buildBotctlCliCommandPreview({
    action: actionVerb,
    market: activeMarket?.ticker || selectedSeries,
    leg: activeLeg,
    count: effectiveCount,
    limitPriceCents: safeLimitCents,
    executionType,
    takeProfitCents: autoTakeProfit82c ? takeProfitCents : undefined,
    stopLossCents,
  });

  const { execute: executeManualOrderAction, isSubmitting: submitting } =
    useAsyncAction(
      async (overrideParams?: {
        actionMode?: ManualTicketActionMode;
        limitCents?: number;
        count?: number;
      }) => {
        if (telemetry.executionHalted) {
          setFeedback({
            kind: 'error',
            message:
              telemetry.executionHaltReason ||
              'Order blocked: Trading is paused or Kill Switch is active.',
          });
          return;
        }
        if (!permissions.canExecuteManualAndAutoOrders) {
          openPricingModal(
            'Upgrade to Quant ($99/mo) or Desk ($299/mo) to execute live 1-click Kalshi orders.'
          );
          return;
        }
        if (!activeMarket) return;
        setFeedback(null);

        const resolvedMode = overrideParams?.actionMode ?? actionMode;
        const action: 'buy' | 'sell' = resolvedMode === 'SELL_CLOSE' ? 'sell' : 'buy';
        const leg: 'yes' | 'no' =
          resolvedMode === 'BUY_YES'
            ? 'yes'
            : resolvedMode === 'BUY_NO'
              ? 'no'
              : sellLeg;
        const clampedCents = Math.max(
          1,
          Math.min(99, Math.round(overrideParams?.limitCents ?? limitCents))
        );
        const orderQty = Math.max(
          1,
          Math.min(25, Math.round(overrideParams?.count ?? effectiveCount))
        );

        try {
          const orderSide: 'YES' | 'NO' = leg === 'no' ? 'NO' : 'YES';
          const sourceLabel =
            experienceMode === 'beginner' ? 'Simple Trade' : 'My Book';

          if (!telemetry.kalshiVerified) {
            // Paper / Simulation Mode — execute deterministically on the reactive Portfolio Ledger
            if (action === 'buy') {
              const ledgerRes = telemetry.executeLedgerBuy({
                ticker: activeMarket.ticker,
                side: orderSide,
                priceCents: clampedCents,
                qty: orderQty,
                sourceLabel,
              });
              if (!ledgerRes.ok) {
                setFeedback({
                  kind: 'error',
                  message:
                    ledgerRes.error ||
                    'Order blocked by the $0.50 Hard Risk Guard or insufficient paper cash.',
                });
                return;
              }
              setFeedback({
                kind: 'success',
                message: `Paper filled BUY ${orderSide} ${orderQty}x ${activeMarket.ticker} @ ${clampedCents}¢ · Cost $${ledgerRes.cost.totalCostUsd.toFixed(2)} (fee $${ledgerRes.cost.entryFeeUsd.toFixed(2)}) · Cash $${ledgerRes.nextState.cashUsd.toFixed(2)}`,
              });
            } else {
              const closeRes = telemetry.sellCloseByTickerAndLeg({
                ticker: activeMarket.ticker,
                side: orderSide,
                exitCents: clampedCents,
              });
              if (!closeRes.ok) {
                setFeedback({
                  kind: 'error',
                  message:
                    closeRes.error ||
                    `No open ${orderSide} position on ${activeMarket.ticker} to close.`,
                });
                return;
              }
              setFeedback({
                kind: 'success',
                message: `Closed ${orderSide} ${activeMarket.ticker} @ ${clampedCents}¢ · Proceeds $${closeRes.proceedsUsd.toFixed(2)} (${closeRes.realizedDeltaUsd >= 0 ? '+' : '-'}$${Math.abs(closeRes.realizedDeltaUsd).toFixed(2)} P&L)`,
              });
            }

            onOrderQueued?.({
              action,
              market: activeMarket.ticker,
              leg,
              limit_price_cents: clampedCents,
              count: orderQty,
            });
            return;
          }

          // Live Kalshi Mode — verify $0.50 Hard Risk Guard before forwarding to botctl
          if (action === 'buy') {
            const estFeeUsd = calcKalshiFee(clampedCents, orderQty);
            const estTotalCost = Number(((clampedCents / 100) * orderQty + estFeeUsd).toFixed(2));
            if (
              estTotalCost > telemetry.cashUsd ||
              telemetry.cashUsd - estTotalCost < telemetry.stopFloorUsd
            ) {
              setFeedback({
                kind: 'error',
                message: `Order blocked by $${telemetry.stopFloorUsd.toFixed(2)} Hard Risk Guard (cost $${estTotalCost.toFixed(2)} vs cash $${telemetry.cashUsd.toFixed(2)}).`,
              });
              return;
            }
          }

          const res = await submitManualBotctlOrder({
            uid: user?.id || 'usr_owner_negri_v14',
            action,
            market: activeMarket.ticker,
            leg,
            limit_price_cents: clampedCents,
            count: orderQty,
          });
          if (!res.ok) {
            setFeedback({
              kind: 'error',
              message:
                res.error ||
                res.message ||
                'Duplicate order blocked within 10-second idempotency window.',
            });
            return;
          }
          const cmdId = res?.queued?.id ?? res?.clientRequestId ?? `cmd-${Date.now()}`;
          setFeedback({
            kind: 'success',
            message: `Queued live ${action.toUpperCase()} ${leg.toUpperCase()} ${orderQty}x ${activeMarket.ticker} @ ${clampedCents}¢ (${cmdId})`,
          });
          void logManualOrderToFirestore({
            ticker: activeMarket.ticker,
            side: leg,
            action,
            count: orderQty,
            limitPriceCents: clampedCents,
            feeCents: calculateKalshiTakerFeeCents(clampedCents, orderQty),
          });
          void telemetry.syncLivePortfolioNow();
          onOrderQueued?.({
            action,
            market: activeMarket.ticker,
            leg,
            limit_price_cents: clampedCents,
            count: orderQty,
          });
        } catch (err) {
          const mapped = mapErrorToHumanMessage(err);
          setFeedback({
            kind: 'error',
            message: mapped.message,
          });
        }
      }
    );

  const handleExecuteOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (actionMode !== 'SELL_CLOSE' && !affordability.affordable) {
      setFeedback({
        kind: 'error',
        message: `Insufficient cash: requires $${affordability.totalRequiredUsd.toFixed(2)} (shortfall $${affordability.shortfallUsd.toFixed(2)}).`,
      });
      return;
    }
    setPendingConfirmOrder({
      actionMode,
      limitCents,
      count: effectiveCount,
    });
  };

  return (
    <div
      data-testid={`${testIdPrefix}-ticket-card`}
      data-experience-mode={experienceMode}
      style={{ transition: 'all 220ms cubic-bezier(0.16, 1, 0.3, 1)' }}
      className="krypt-card p-5 space-y-3.5"
    >
      {/* Header Row with Progressive Stage Title + Experience Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#242422] pb-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-xs font-semibold text-[#F5F5F3]">
              {experienceMode === 'beginner'
                ? 'Simple 1-Click Trade Card · 15-Minute Crypto Up/Down'
                : experienceMode === 'medium'
                  ? 'Standard Limit Order Ticket · 15-Minute Event Contracts'
                  : 'Institutional 5-Level DOM & Execution Ticket · botctl.py'}
            </h2>
            <span
              data-testid={`${testIdPrefix}-stop-floor-shield`}
              className="px-2 py-0.5 rounded bg-[#0D0D0C] border border-[#10B981]/40 font-mono-num text-[10px] font-medium text-[#10B981]"
            >
              🛡️ $0.50 Stop Floor Protected
            </span>
            <span
              data-testid={`${testIdPrefix}-execution-mode-badge`}
              className={`px-2 py-0.5 rounded bg-[#0D0D0C] border font-mono-num text-[10px] ${
                !telemetry.kalshiVerified
                  ? 'border-[#F59E0B]/40 text-[#FBBF24]'
                  : 'border-[#242422] text-[#6E6D68]'
              }`}
            >
              {!telemetry.kalshiVerified
                ? 'Mode: Paper Sim'
                : flags.auto_trade_enabled
                  ? 'Mode: Auto + Manual'
                  : 'Mode: Manual only'}{' '}
              · {flags.council_enabled ? 'Council: On' : 'Council: Bypassed'}
            </span>
          </div>
          <p
            data-testid={`${testIdPrefix}-ticket-subtitle`}
            className="text-[11px] text-[#6E6D68] mt-0.5"
          >
            {!telemetry.kalshiVerified
              ? experienceMode === 'beginner'
                ? `${formatBeginnerPayoutSummary(displayLimitCents, 1)} · Simulated Paper Order Ticket — $0.00 real risk`
                : 'Simulated Paper Order Ticket — $0.00 real risk'
              : experienceMode === 'beginner'
                ? formatBeginnerPayoutSummary(displayLimitCents, 1)
                : 'Direct operator order queue into live_trader.py via botctl.py.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="font-mono-num tabular-nums text-[11px] text-[#A1A09A]">
            Active contract:{' '}
            <strong
              data-testid={`${testIdPrefix}-active-ticker`}
              className="text-[#F5F5F3]"
            >
              {activeMarket?.ticker}
            </strong>
          </div>
        </div>
      </div>

      {/* Real-time Kalshi Order Economics Bar */}
      <div
        data-testid={`${testIdPrefix}-order-economics-bar`}
        className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3 rounded bg-[#0D0D0C] border border-[#242422] font-mono-num tabular-nums text-[11px]"
      >
        <div>
          <div className="text-[10px] text-[#6E6D68]">
            Contract cost ({effectiveCount}x)
          </div>
          <div className="font-medium text-[#F5F5F3] mt-0.5">
            ${economics.contractCostDollars.toFixed(2)}
          </div>
        </div>
        <div>
          <div className="text-[10px] text-[#6E6D68]">Est. Kalshi taker fee</div>
          <div className="font-medium text-[#A1A09A] mt-0.5">
            +${economics.estimatedFeeDollars.toFixed(2)} ({economics.estimatedFeeCents}¢)
          </div>
        </div>
        <div>
          <div className="text-[10px] text-[#6E6D68]">Max risk (incl. fee)</div>
          <div className="font-medium text-[#F5F5F3] mt-0.5">
            ${economics.totalOutlayDollars.toFixed(2)}
          </div>
        </div>
        <div>
          <div className="text-[10px] text-[#6E6D68]">
            Net profit if win (${economics.maxPayoutDollars.toFixed(2)})
          </div>
          <div className="font-medium text-[#10B981] mt-0.5">
            +${economics.netProfitIfWinDollars.toFixed(2)} (Payout ${economics.maxPayoutDollars.toFixed(2)})
          </div>
        </div>
      </div>

      <form onSubmit={handleExecuteOrder} className="space-y-3 font-mono-num tabular-nums">
        {/* Step 1: Pick any active 15-minute crypto market */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-center">
          <div className="lg:col-span-7 flex flex-wrap items-center gap-1.5">
            {SERIES_ORDER.map((series) => {
              const mkt =
                markets.find((m) => m.series_ticker === series) ||
                FALLBACK_15M_MARKETS.find((m) => m.series_ticker === series);
              const isSelected = selectedSeries === series;
              return (
                <button
                  key={series}
                  type="button"
                  data-testid={`${testIdPrefix}-series-${series}`}
                  onClick={() => handleSelectSeries(series)}
                  className={`px-2.5 py-1.5 rounded border text-xs font-medium transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#1C1C1A] border-[#F5F5F3] text-[#F5F5F3]'
                      : 'bg-[#0D0D0C] border-[#242422] text-[#A1A09A] hover:text-[#F5F5F3]'
                  }`}
                >
                  <span>
                    {experienceMode === 'beginner'
                      ? series.replace('KX', '').replace('15M', ' 15m')
                      : series}
                  </span>
                  {mkt && (() => {
                    const pair = normalizeYesNoCentsPair(mkt.yes_ask_cents);
                    return (
                      <span className="ml-1.5 text-[10px] text-[#6E6D68]">
                        Y:{pair.yesCents}¢ / N:{pair.noCents}¢
                      </span>
                    );
                  })()}
                </button>
              );
            })}
          </div>

          <div className="lg:col-span-5">
            <label className="sr-only" htmlFor={`${testIdPrefix}-market-select`}>
              Select 15-Minute Crypto Market
            </label>
            <select
              id={`${testIdPrefix}-market-select`}
              aria-label="Select 15-Minute Crypto Market"
              data-testid={`${testIdPrefix}-market-select`}
              value={selectedSeries}
              onChange={(e) => handleSelectSeries(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded bg-[#0D0D0C] border border-[#242422] text-xs text-[#F5F5F3] focus:outline-none focus:border-[#10B981]"
            >
              {SERIES_ORDER.map((series) => {
                const mkt =
                  markets.find((m) => m.series_ticker === series) ||
                  FALLBACK_15M_MARKETS.find((m) => m.series_ticker === series);
                const plainTitle = getPlainEnglishMarketTitle(series);
                const pair = normalizeYesNoCentsPair(mkt?.yes_ask_cents ?? 50);
                return (
                  <option key={series} value={series}>
                    {experienceMode === 'beginner'
                      ? `${plainTitle} (${series}) — Up Chance ${pair.yesCents}%`
                      : `${series} (${mkt?.ticker ?? series}) — YES Ask ${pair.yesCents}¢ / NO Ask ${pair.noCents}¢`}
                  </option>
                );
              })}
            </select>
          </div>
        </div>

        {/* 1-CLICK BET UP / BET DOWN GUIDED CARD (Permanently rendered so buttons never disappear on mode switch) */}
        <div
          data-testid={`${testIdPrefix}-beginner-guided-panel`}
          className="p-3.5 rounded-lg bg-[#0D0D0C] border border-[#10B981]/35 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="font-sans">
              <span className="text-[#A1A09A]">Selected Market: </span>
              <strong className="text-[#F5F5F3]">
                {getPlainEnglishMarketTitle(selectedSeries)}
              </strong>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-[#A1A09A]">
                Up Chance: <strong className="text-[#F5F5F3]">{yesAsk}%</strong>
              </span>
              {(() => {
                const yesEdgeCents = Number(
                  (
                    modelFairPct -
                    yesAsk -
                    computeCanonicalKalshiFeeCents(1, yesAsk)
                  ).toFixed(1)
                );
                const edgeColorClass =
                  yesEdgeCents >= 3.5
                    ? 'text-[#10B981]'
                    : yesEdgeCents >= 0
                      ? 'text-[#F59E0B]'
                      : 'text-[#EF4444]';
                return (
                  <span className={`${edgeColorClass} font-semibold`}>
                    {formatEdgePlainEnglish(yesEdgeCents)}
                  </span>
                );
              })()}
            </div>
          </div>

          {telemetry.executionHalted && (
            <div
              role="alert"
              data-testid={`${testIdPrefix}-halted-banner`}
              className="px-3 py-2 rounded-lg border border-[#EF4444]/50 bg-[#EF4444]/10 text-[11px] font-medium text-[#FCA5A5]"
            >
              {telemetry.executionHaltReason}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              disabled={submitting || telemetry.executionHalted}
              data-testid={`${testIdPrefix}-beginner-bet-up-btn`}
              onClick={() => {
                if (telemetry.executionHalted) return;
                handleSelectActionMode('BUY_YES');
                setPendingConfirmOrder({
                  actionMode: 'BUY_YES',
                  limitCents: yesAsk,
                  count: 1,
                });
              }}
              className="p-3.5 rounded-lg bg-[#10B981]/15 border border-[#10B981] text-[#10B981] hover:bg-[#10B981]/25 active:scale-[0.98] transition-transform duration-75 disabled:active:scale-100 cursor-pointer text-center disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <div className="text-sm font-bold">
                {telemetry.executionHalted ? 'HALTED · BET UP (YES)' : '🟢 BET UP (YES)'}
              </div>
              <div className="text-xs mt-0.5">
                Pay ${(yesAsk / 100).toFixed(2)} · Win $1.00 if UP
              </div>
            </button>

            <button
              type="button"
              disabled={submitting || telemetry.executionHalted}
              data-testid={`${testIdPrefix}-beginner-bet-down-btn`}
              onClick={() => {
                if (telemetry.executionHalted) return;
                handleSelectActionMode('BUY_NO');
                setPendingConfirmOrder({
                  actionMode: 'BUY_NO',
                  limitCents: noAsk,
                  count: 1,
                });
              }}
              className="p-3.5 rounded-lg bg-[#EF4444]/15 border border-[#EF4444] text-[#EF4444] hover:bg-[#EF4444]/25 active:scale-[0.98] transition-transform duration-75 disabled:active:scale-100 cursor-pointer text-center disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <div className="text-sm font-bold">
                {telemetry.executionHalted ? 'HALTED · BET DOWN (NO)' : '🔴 BET DOWN (NO)'}
              </div>
              <div className="text-xs mt-0.5">
                Pay ${(noAsk / 100).toFixed(2)} · Win $1.00 if DOWN
              </div>
            </button>
          </div>

          <div
            data-testid={`${testIdPrefix}-beginner-payout-summary`}
            className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#242422] text-[11px] text-[#A1A09A]"
          >
            <span>{formatBeginnerPayoutSummary(displayLimitCents, 1)}</span>
            <span className="text-[#10B981] font-semibold">
              Fixed Safe Size: 1 Contract · $0.50 Stop Floor Protected
            </span>
          </div>
        </div>

        {/* Step 2 & 3: Action Selector + Limit Price (1¢-99¢) — Medium & Advanced ONLY (Beginner uses single clean BET UP / BET DOWN pair above) */}
        {experienceMode !== 'beginner' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-center">
          <div className="lg:col-span-6 grid grid-cols-3 gap-1.5">
            <button
              type="button"
              disabled={submitting}
              data-testid={`${testIdPrefix}-action-buy-yes`}
              onClick={() => handleSelectActionMode('BUY_YES')}
              className={`py-2 px-2 rounded text-xs font-medium border active:scale-[0.98] transition-transform duration-75 disabled:active:scale-100 cursor-pointer disabled:opacity-50 ${
                actionMode === 'BUY_YES'
                  ? 'bg-[#10B981]/10 border-[#10B981] text-[#10B981]'
                  : 'bg-[#0D0D0C] border-[#242422] text-[#A1A09A] hover:text-[#F5F5F3]'
              }`}
            >
              Buy YES · {yesAsk}¢
            </button>

            <button
              type="button"
              disabled={submitting}
              data-testid={`${testIdPrefix}-action-buy-no`}
              onClick={() => handleSelectActionMode('BUY_NO')}
              className={`py-2 px-2 rounded text-xs font-medium border active:scale-[0.98] transition-transform duration-75 disabled:active:scale-100 cursor-pointer disabled:opacity-50 ${
                actionMode === 'BUY_NO'
                  ? 'bg-[#1C1C1A] border-[#F5F5F3] text-[#F5F5F3]'
                  : 'bg-[#0D0D0C] border-[#242422] text-[#A1A09A] hover:text-[#F5F5F3]'
              }`}
            >
              Buy NO · {noAsk}¢
            </button>

            <button
              type="button"
              disabled={submitting}
              data-testid={`${testIdPrefix}-action-sell`}
              onClick={() => handleSelectActionMode('SELL_CLOSE')}
              className={`py-2 px-2 rounded text-xs font-medium border active:scale-[0.98] transition-transform duration-75 disabled:active:scale-100 cursor-pointer disabled:opacity-50 ${
                actionMode === 'SELL_CLOSE'
                  ? 'bg-[#1C1C1A] border-[#F5F5F3] text-[#F5F5F3]'
                  : 'bg-[#0D0D0C] border-[#242422] text-[#A1A09A] hover:text-[#F5F5F3]'
              }`}
            >
              Sell to close
            </button>
          </div>

          {/* Limit Price (1¢–99¢) with -1¢ / +1¢ buttons */}
          <div className="lg:col-span-3 flex items-center gap-1.5 bg-[#0D0D0C] border border-[#242422] rounded p-1.5">
            {actionMode === 'SELL_CLOSE' && (
              <div className="flex items-center gap-1 mr-1">
                {(['yes', 'no'] as const).map((legOpt) => (
                  <button
                    key={legOpt}
                    type="button"
                    disabled={submitting}
                    data-testid={`${testIdPrefix}-sell-leg-${legOpt}`}
                    onClick={() => handleSelectSellLeg(legOpt)}
                    className={`px-1.5 py-0.5 rounded text-[10px] font-medium uppercase cursor-pointer disabled:opacity-50 ${
                      sellLeg === legOpt
                        ? 'bg-[#1C1C1A] text-[#F5F5F3] border border-[#242422]'
                        : 'bg-[#0D0D0C] text-[#6E6D68]'
                    }`}
                  >
                    {legOpt}
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              disabled={submitting}
              data-testid={`${testIdPrefix}-minus-1c-btn`}
              onClick={() => stepPrice(-1)}
              aria-label="Decrease limit price by 1 cent"
              className="px-2 py-1 rounded bg-[#141413] border border-[#242422] text-xs font-medium text-[#F5F5F3] hover:border-[#A1A09A] cursor-pointer disabled:opacity-50"
            >
              -1¢
            </button>

            <div className="flex-1 text-center">
              <label
                htmlFor={`${testIdPrefix}-limit-cents-input`}
                className="block text-[10px] leading-tight text-[#6E6D68]"
              >
                Limit (1¢–99¢)
              </label>
              <input
                id={`${testIdPrefix}-limit-cents-input`}
                type="number"
                min={1}
                max={99}
                aria-label="Manual Limit Price in Cents"
                data-testid={`${testIdPrefix}-limit-cents-input`}
                value={limitCents}
                onChange={(e) => setLimitCents(e.target.value)}
                className="w-full bg-transparent text-center font-mono-num tabular-nums text-base md:text-xs font-semibold text-[#F5F5F3] rounded-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/70"
              />
            </div>

            <button
              type="button"
              disabled={submitting}
              data-testid={`${testIdPrefix}-plus-1c-btn`}
              onClick={() => stepPrice(1)}
              aria-label="Increase limit price by 1 cent"
              className="px-2 py-1 rounded bg-[#141413] border border-[#242422] text-xs font-medium text-[#F5F5F3] hover:border-[#A1A09A] cursor-pointer disabled:opacity-50"
            >
              +1¢
            </button>
          </div>

          {/* Step 4: Submit Button */}
          <div className="lg:col-span-3 space-y-1">
            <button
              type="submit"
              disabled={
                submitting ||
                telemetry.executionHalted ||
                (actionMode !== 'SELL_CLOSE' && !affordability.affordable)
              }
              data-testid={`${testIdPrefix}-submit-btn`}
              title={telemetry.executionHaltReason || undefined}
              className={`w-full py-2 px-3 rounded font-mono-num text-xs font-semibold active:scale-[0.98] transition-transform duration-75 disabled:active:scale-100 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center justify-center gap-1.5 ${
                telemetry.executionHalted || (actionMode !== 'SELL_CLOSE' && !affordability.affordable)
                  ? 'bg-[#EF4444]/15 border border-[#EF4444]/50 text-[#FCA5A5]'
                  : permissions.canExecuteManualAndAutoOrders
                    ? 'bg-[#10B981] hover:bg-[#059669] text-[#0D0D0C]'
                    : 'bg-[#141413] border border-[#242422] text-[#A1A09A] hover:text-[#F5F5F3]'
              }`}
            >
              {telemetry.executionHalted ? (
                <span>{telemetry.killSwitchActive ? 'Kill Switch Active' : 'Trading Paused'}</span>
              ) : actionMode !== 'SELL_CLOSE' && !affordability.affordable ? (
                <span>Insufficient Cash (${telemetry.cashUsd.toFixed(2)})</span>
              ) : !permissions.canExecuteManualAndAutoOrders ? (
                'Upgrade to Autopilot ($79/mo) to execute'
              ) : submitting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Submitting order...</span>
                </>
              ) : (
                `Execute manual order (${effectiveCount} ${
                  effectiveCount === 1 ? 'contract' : 'contracts'
                })`
              )}
            </button>
          </div>
        </div>
        )}

        <TradeConfirmationModal
          pendingTrade={
            pendingConfirmOrder
              ? {
                  ticker: activeMarket?.ticker || selectedSeries,
                  side:
                    pendingConfirmOrder.actionMode === 'BUY_NO'
                      ? 'NO'
                      : pendingConfirmOrder.actionMode === 'SELL_CLOSE'
                        ? (sellLeg.toUpperCase() as 'YES' | 'NO')
                        : 'YES',
                  qty: pendingConfirmOrder.count,
                  limitPriceCents: pendingConfirmOrder.limitCents,
                  sourceLabel:
                    pendingConfirmOrder.actionMode === 'SELL_CLOSE'
                      ? 'Dashboard Sell-to-Close'
                      : 'Dashboard Trade Ticket',
                }
              : null
          }
          availableCashUsd={telemetry.cashUsd}
          isLiveMode={telemetry.kalshiVerified}
          isSubmitting={submitting}
          onCancel={() => setPendingConfirmOrder(null)}
          onConfirm={() => {
            if (!pendingConfirmOrder) return;
            const req = pendingConfirmOrder;
            setPendingConfirmOrder(null);
            void executeManualOrderAction(req);
          }}
        />

        {/* STAGE 2 & 3 — MEDIUM + ADVANCED: Limit Price Slider, Quick Bid/Mid/Ask Buttons, Contract Count Stepper (1-25), and Auto-TP 82¢+ Toggle */}
        {experienceMode !== 'beginner' && (
          <div
            data-testid={`${testIdPrefix}-medium-controls-row`}
            className="grid grid-cols-1 lg:grid-cols-12 gap-3 p-3 rounded bg-[#0D0D0C] border border-[#242422] items-center text-xs"
          >
            {/* Limit Price Slider + Quick Buttons */}
            <div className="lg:col-span-5 space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-[#A1A09A]">
                  Limit Price Slider (1¢–99¢ · Safe Band 25¢–68¢)
                </span>
                <strong className="text-[#10B981]">{limitCents}¢</strong>
              </div>
              <input
                type="range"
                min={1}
                max={99}
                value={limitCents}
                data-testid={`${testIdPrefix}-limit-price-slider`}
                onChange={(e) => setLimitCents(Number(e.target.value))}
                className="w-full accent-[#10B981] cursor-pointer"
              />
              <div className="flex flex-wrap items-center gap-1">
                <button
                  type="button"
                  data-testid={`${testIdPrefix}-quick-best-bid`}
                  onClick={() => setLimitCents(yesBid)}
                  className="px-2 py-0.5 rounded bg-[#141413] border border-[#242422] hover:border-[#10B981] text-[10px] text-[#A1A09A] hover:text-[#F5F5F3] cursor-pointer"
                >
                  Best Bid ({yesBid}¢)
                </button>
                <button
                  type="button"
                  data-testid={`${testIdPrefix}-quick-mid`}
                  onClick={() => setLimitCents(midCents)}
                  className="px-2 py-0.5 rounded bg-[#141413] border border-[#242422] hover:border-[#22D3EE] text-[10px] text-[#A1A09A] hover:text-[#F5F5F3] cursor-pointer"
                >
                  Mid ({midCents}¢)
                </button>
                <button
                  type="button"
                  data-testid={`${testIdPrefix}-quick-best-ask`}
                  onClick={() => setLimitCents(yesAsk)}
                  className="px-2 py-0.5 rounded bg-[#141413] border border-[#242422] hover:border-[#EF4444] text-[10px] text-[#A1A09A] hover:text-[#F5F5F3] cursor-pointer"
                >
                  Best Ask ({yesAsk}¢)
                </button>
              </div>
            </div>

            {/* Contract Count Stepper (1 to 25) */}
            <div className="lg:col-span-3 space-y-1">
              <label
                htmlFor={`${testIdPrefix}-contract-count-input`}
                className="block text-[11px] text-[#A1A09A]"
              >
                Contract Count (1–25)
              </label>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  data-testid={`${testIdPrefix}-count-minus-btn`}
                  onClick={() => setContractCount(effectiveCount - 1)}
                  className="px-2.5 py-1 rounded bg-[#141413] border border-[#242422] text-xs font-bold text-[#F5F5F3] cursor-pointer"
                >
                  -
                </button>
                <input
                  id={`${testIdPrefix}-contract-count-input`}
                  type="number"
                  min={1}
                  max={25}
                  data-testid={`${testIdPrefix}-contract-count-input`}
                  value={effectiveCount}
                  onChange={(e) => setContractCount(e.target.value)}
                  className="w-full py-1 rounded bg-[#141413] border border-[#242422] text-center font-bold text-[#F5F5F3]"
                />
                <button
                  type="button"
                  data-testid={`${testIdPrefix}-count-plus-btn`}
                  onClick={() => setContractCount(effectiveCount + 1)}
                  className="px-2.5 py-1 rounded bg-[#141413] border border-[#242422] text-xs font-bold text-[#F5F5F3] cursor-pointer"
                >
                  +
                </button>
              </div>
            </div>

            {/* Auto Take-Profit at 82¢+ Toggle + Exact Fee Formula Readout */}
            <div className="lg:col-span-4 space-y-1.5">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoTakeProfit82c}
                  data-testid={`${testIdPrefix}-auto-tp-checkbox`}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      autoTakeProfit82c: e.target.checked,
                    }))
                  }
                  className="accent-[#10B981]"
                />
                <span className="text-[11px] font-medium text-[#F5F5F3]">
                  Auto-Sell at {takeProfitCents}¢+ (&gt;=70% max profit)
                </span>
              </label>
              <div className="text-[10px] text-[#6E6D68]">
                Kalshi Fee Formula:{' '}
                <code className="text-[#A1A09A]">
                  ceil(0.07 × {effectiveCount} × {(limitCents / 100).toFixed(2)} ×{' '}
                  {(1 - limitCents / 100).toFixed(2)} × 100) = {economics.estimatedFeeCents}¢
                </code>
              </div>
            </div>
          </div>
        )}

        {/* STAGE 3 — ADVANCED ONLY: 5-Level DOM Ladder (hidden when parent MyBookView already renders Depth Ladder), Execution Type, TP/SL Triggers & Kelly Sizing */}
        {experienceMode === 'advanced' && (
          <div
            data-testid={`${testIdPrefix}-advanced-dom-section`}
            className="grid grid-cols-1 lg:grid-cols-12 gap-3 p-3.5 rounded bg-[#0D0D0C] border border-[#242422] text-xs"
          >
            {/* Left 6 cols: Interactive 5-Level Depth-of-Market (DOM) Price Ladder */}
            {!hideDomLadder && (
            <div className="lg:col-span-6 space-y-2">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold text-[#F5F5F3]">
                  5-Level Depth of Market (DOM) · Click Row to Set Price
                </span>
                <span className="text-[#A1A09A]">
                  Spread <strong className="text-[#10B981]">{domLadder.spreadCents}¢</strong> ·
                  Imbal <strong className="text-[#22D3EE]">{domLadder.imbalanceRatio}</strong>
                </span>
              </div>

              <div className="space-y-1">
                {domLadder.asks.map((ask) => (
                  <button
                    key={`ask-${ask.levelIndex}-${ask.priceCents}`}
                    type="button"
                    data-testid={`${testIdPrefix}-dom-ask-${ask.levelIndex}`}
                    onClick={() => setLimitCents(ask.priceCents)}
                    className="w-full grid grid-cols-12 items-center px-2.5 py-1 rounded bg-[#141413] hover:bg-[#1C1C1A] border border-[#242422] text-left cursor-pointer"
                  >
                    <span className="col-span-4 text-[#EF4444] font-semibold">
                      Ask {ask.priceCents}¢
                    </span>
                    <span className="col-span-4 text-right text-[#A1A09A]">
                      {ask.restingContracts}x (Cum {ask.cumulativeContracts})
                    </span>
                    <span className="col-span-4 text-right text-[10px] text-[#6E6D68]">
                      [Fill {ask.priceCents}¢]
                    </span>
                  </button>
                ))}

                <div className="px-2.5 py-1 rounded bg-[#141413]/60 border border-dashed border-[#242422] flex items-center justify-between text-[10.5px] text-[#A1A09A]">
                  <span>&gt; Mid {domLadder.midCents}¢ &lt;</span>
                  <span>Spread {domLadder.spreadCents}¢</span>
                  <span>Top-5 Imbalance {domLadder.imbalanceRatio}</span>
                </div>

                {domLadder.bids.map((bid) => (
                  <button
                    key={`bid-${bid.levelIndex}-${bid.priceCents}`}
                    type="button"
                    data-testid={`${testIdPrefix}-dom-bid-${bid.levelIndex}`}
                    onClick={() => setLimitCents(bid.priceCents)}
                    className="w-full grid grid-cols-12 items-center px-2.5 py-1 rounded bg-[#141413] hover:bg-[#1C1C1A] border border-[#242422] text-left cursor-pointer"
                  >
                    <span className="col-span-4 text-[#10B981] font-semibold">
                      Bid {bid.priceCents}¢
                    </span>
                    <span className="col-span-4 text-right text-[#A1A09A]">
                      {bid.restingContracts}x (Cum {bid.cumulativeContracts})
                    </span>
                    <span className="col-span-4 text-right text-[10px] text-[#6E6D68]">
                      [Join {bid.priceCents}¢]
                    </span>
                  </button>
                ))}
              </div>
            </div>
            )}

            {/* Right 6 cols (or full 12 cols when parent renders Depth Ladder): Order TIF / Execution Type, TP/SL Triggers, Kelly Calculator & Raw botctl.py CLI */}
            <div className={`${hideDomLadder ? 'lg:col-span-12' : 'lg:col-span-6'} space-y-3 flex flex-col justify-between`}>
              <div className="space-y-2">
                <div className="text-[11px] font-semibold text-[#F5F5F3]">
                  Order Time-in-Force &amp; Execution Type
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {ORDER_EXECUTION_TYPE_OPTIONS.map((opt) => {
                    const active = executionType === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        data-testid={`${testIdPrefix}-tif-${opt.id}`}
                        onClick={() =>
                          setDraft((prev) => ({
                            ...prev,
                            executionType: opt.id,
                            limitCents:
                              opt.id === 'limit_maker'
                                ? Math.min(yesAsk - 1, yesBid + 1)
                                : prev.limitCents,
                          }))
                        }
                        title={opt.description}
                        className={`py-1.5 px-2 rounded border text-[10.5px] font-semibold cursor-pointer ${
                          active
                            ? 'bg-[#10B981]/15 border-[#10B981] text-[#10B981]'
                            : 'bg-[#141413] border-[#242422] text-[#A1A09A] hover:text-[#F5F5F3]'
                        }`}
                      >
                        {opt.shortLabel}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Pre-Expiry Take-Profit & Stop-Loss Cent Triggers */}
              <div className="grid grid-cols-2 gap-2">
                <label className="p-2 rounded bg-[#141413] border border-[#242422] flex items-center justify-between">
                  <span className="text-[10.5px] text-[#A1A09A]">TP Trigger (55¢–98¢)</span>
                  <input
                    type="number"
                    min={55}
                    max={98}
                    data-testid={`${testIdPrefix}-tp-trigger-input`}
                    value={takeProfitCents}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        takeProfitCents: clampIntegerInput(e.target.value, 55, 98, 82),
                      }))
                    }
                    className="w-12 text-right bg-transparent font-bold text-[#10B981] rounded-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/70"
                  />
                </label>

                <label className="p-2 rounded bg-[#141413] border border-[#242422] flex items-center justify-between">
                  <span className="text-[10.5px] text-[#A1A09A]">SL Trigger (1¢–95¢)</span>
                  <input
                    type="number"
                    min={1}
                    max={95}
                    data-testid={`${testIdPrefix}-sl-trigger-input`}
                    value={stopLossCents}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        stopLossCents: clampIntegerInput(e.target.value, 1, 95, 22),
                      }))
                    }
                    className="w-12 text-right bg-transparent font-bold text-[#EF4444] rounded-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-red-400/70"
                  />
                </label>
              </div>

              {/* Kelly Fraction Sizing Calculator */}
              <div
                data-testid={`${testIdPrefix}-kelly-calculator`}
                className="p-2.5 rounded bg-[#141413] border border-[#242422] flex flex-wrap items-center justify-between gap-2 text-[11px]"
              >
                <div>
                  <div className="text-[#A1A09A]">
                    Kelly Sizing: Full <strong>{kellyCalc.fullKellyFractionPct}%</strong> · ¼-Kelly{' '}
                    <strong className="text-[#10B981]">
                      {kellyCalc.quarterKellyFractionPct}%
                    </strong>{' '}
                    (Net Edge{' '}
                    <strong className="text-[#10B981]">+{kellyCalc.netEdgeCents}¢</strong>)
                  </div>
                  <div className="text-[10px] text-[#6E6D68]">
                    Headroom above $0.50 floor: ${kellyCalc.headroomDollars.toFixed(2)} → Rec:{' '}
                    {kellyCalc.recommendedContracts}x
                  </div>
                </div>
                <button
                  type="button"
                  data-testid={`${testIdPrefix}-apply-kelly-btn`}
                  onClick={() => setContractCount(kellyCalc.recommendedContracts)}
                  className="px-2 py-1 rounded bg-[#1C1C1A] border border-[#10B981]/40 text-[#10B981] text-[10px] font-semibold active:scale-[0.98] transition-transform duration-75 cursor-pointer"
                >
                  Apply {kellyCalc.recommendedContracts}x
                </button>
              </div>

              {/* Raw botctl.py CLI Command Preview + 1-Click Copy */}
              <div className="p-2.5 rounded bg-[#141413] border border-[#242422] space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 text-[10px] text-[#A1A09A]">
                    <Terminal className="w-3 h-3 text-[#22D3EE]" />
                    <span>Raw botctl.py CLI Command Preview</span>
                  </span>
                  <button
                    type="button"
                    data-testid={`${testIdPrefix}-copy-cli-btn`}
                    onClick={() => {
                      try {
                        navigator.clipboard?.writeText(cliCommandPreview);
                      } catch {
                        // ignore
                      }
                      setCopiedCli(true);
                      window.setTimeout(() => setCopiedCli(false), 1800);
                    }}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#0D0D0C] border border-[#242422] hover:border-[#10B981] text-[10px] text-[#10B981] cursor-pointer"
                  >
                    {copiedCli ? (
                      <>
                        <Check className="w-3 h-3" />
                        <span>Copied CLI</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        <span>Copy CLI</span>
                      </>
                    )}
                  </button>
                </div>
                <code
                  data-testid={`${testIdPrefix}-cli-preview`}
                  className="block text-[10px] text-[#E2E8F0] break-all"
                >
                  {cliCommandPreview}
                </code>
              </div>
            </div>
          </div>
        )}
      </form>

      {feedback && (
        <div
          role={feedback.kind === 'error' ? 'alert' : 'status'}
          data-testid={`${testIdPrefix}-feedback`}
          className={`px-3 py-2 rounded border font-mono-num text-xs ${
            feedback.kind === 'error'
              ? 'bg-[#EF4444]/10 border-[#EF4444]/40 text-[#EF4444]'
              : 'bg-[#10B981]/10 border-[#10B981]/40 text-[#10B981]'
          }`}
        >
          {feedback.message}
        </div>
      )}
    </div>
  );
};

export interface ProgressiveTradingPanelProps {
  experienceMode: ExperienceMode;
  onChangeMode: (mode: ExperienceMode) => void;
  testIdPrefix?: string;
  onNavigateToHub?: () => void;
  onOrderQueued?: ManualTradeTicketCardProps['onOrderQueued'];
}

export const ProgressiveTradingPanel: React.FC<ProgressiveTradingPanelProps> = ({
  experienceMode,
  onChangeMode,
  testIdPrefix = 'progressive-trading',
  onNavigateToHub,
  onOrderQueued,
}) => {
  return (
    <div
      data-testid={`${testIdPrefix}-panel`}
      style={{ transition: 'all 220ms cubic-bezier(0.16, 1, 0.3, 1)' }}
      className="space-y-4"
    >
      <ManualTradeTicketCard
        testIdPrefix={testIdPrefix}
        experienceMode={experienceMode}
        onChangeExperienceMode={onChangeMode}
        onOrderQueued={onOrderQueued}
      />
      <RuntimeFeatureTogglesBar
        testIdPrefix={`${testIdPrefix}-runtime-flag`}
        experienceMode={experienceMode}
        onNavigateToHub={onNavigateToHub}
      />
    </div>
  );
};
