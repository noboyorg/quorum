import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, Calendar, CheckCircle2, RefreshCw, ShieldAlert } from 'lucide-react';
import {
  KALSHI_CERT_URGENT_PULSE_THRESHOLD_DAYS,
  KALSHI_CERT_WARNING_WINDOW_DAYS,
  KalshiCertExpiryEvaluation,
  KalshiCertExpirySource,
  buildCertBadgeGlowPulseConfig,
  computeCertCountdownProgress,
  formatUtcDateInput,
  parseCertExpiryDate,
} from '../utils/kalshiCertExpiry';

interface KalshiCertExpiryHeaderBadgeProps {
  evaluation: KalshiCertExpiryEvaluation;
  prefersReducedMotion: boolean;
  onFocusPanel: () => void;
  onMarkRotated90d?: () => void;
}

const COUNTDOWN_MILESTONE_DAYS = [7, 5, 3, 1, 0] as const;

export const KalshiCertExpiryHeaderBadge: React.FC<KalshiCertExpiryHeaderBadgeProps> = ({
  evaluation,
  prefersReducedMotion,
  onFocusPanel,
  onMarkRotated90d,
}) => {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [popoverOpen, setPopoverOpen] = useState<boolean>(false);
  const [hoveredMilestoneDay, setHoveredMilestoneDay] = useState<number | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const popoverId = useId();

  useEffect(() => {
    if (!evaluation.showWarningBadge) {
      setPopoverOpen(false);
      return;
    }
    setNowMs(Date.now());
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, [evaluation.showWarningBadge, evaluation.expiresAtIso]);

  useEffect(() => {
    if (!popoverOpen) return;
    const handlePointerDown = (evt: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(evt.target as Node)) {
        setPopoverOpen(false);
      }
    };
    const handleKeyDown = (evt: KeyboardEvent) => {
      if (evt.key === 'Escape') {
        setPopoverOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [popoverOpen]);

  const progress = useMemo(
    () =>
      computeCertCountdownProgress(
        evaluation,
        nowMs,
        KALSHI_CERT_WARNING_WINDOW_DAYS
      ),
    [evaluation, nowMs]
  );

  const isExpired = evaluation.severity === 'expired' || progress.isExpired;
  const isUrgentAmber = !isExpired && (evaluation.shouldPulseAmberGlow || progress.isUrgent);
  const glowPulse = buildCertBadgeGlowPulseConfig(isUrgentAmber, prefersReducedMotion);
  const scaleXRatio = isExpired ? 0.04 : Math.max(0.04, Math.min(1, progress.remainingPct / 100));

  const barFillClass = isExpired
    ? 'bg-[#EF4444]'
    : isUrgentAmber
      ? 'bg-gradient-to-r from-amber-500 via-amber-300 to-amber-200'
      : 'bg-gradient-to-r from-amber-500/90 to-amber-300';

  const milestoneHint =
    hoveredMilestoneDay === null
      ? progress.windowSummaryLabel
      : hoveredMilestoneDay === 0
        ? '0d · Key signing halts on expiry'
        : hoveredMilestoneDay <= KALSHI_CERT_URGENT_PULSE_THRESHOLD_DAYS
          ? `${hoveredMilestoneDay}d · Urgent <3d amber pulse zone`
          : `${hoveredMilestoneDay}d · Standard 7d rotation alert`;

  return (
    <AnimatePresence initial={false}>
      {evaluation.showWarningBadge && (
        <div ref={containerRef} className="relative inline-flex shrink-0">
          <motion.button
            key={`cert-badge-${evaluation.severity}`}
            type="button"
            data-testid="kalshi-cert-expiry-badge"
            data-cert-severity={evaluation.severity}
            data-amber-pulse={isUrgentAmber ? 'true' : 'false'}
            data-countdown-pct={Math.round(progress.remainingPct)}
            aria-expanded={popoverOpen}
            aria-controls={popoverId}
            onClick={() => setPopoverOpen((prev) => !prev)}
            aria-label={`${evaluation.badgeLabel} (${progress.windowSummaryLabel}). Click to inspect live countdown and rotate Kalshi RSA-PSS certificate.`}
            initial={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, y: -8, scale: 0.95 }
            }
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, y: -6, scale: 0.96 }
            }
            transition={
              prefersReducedMotion
                ? { duration: 0.12 }
                : { type: 'spring', stiffness: 520, damping: 24, mass: 0.7 }
            }
            className={`relative px-3 pt-1.5 pb-2 rounded-xl font-mono-num text-xs font-bold inline-flex flex-col items-stretch gap-1 border transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 focus-visible:ring-offset-[#080512] ${
              isExpired
                ? 'bg-[#EF4444]/15 border-[#EF4444]/85 text-[#FCA5A5] hover:bg-[#EF4444]/25 focus-visible:ring-[#EF4444]'
                : isUrgentAmber
                  ? 'bg-amber-500/20 border-amber-300 text-amber-100 hover:bg-amber-500/30 shadow-[0_0_18px_rgba(245,158,11,0.45)] focus-visible:ring-amber-300'
                  : 'bg-amber-500/15 border-amber-400/80 text-amber-200 hover:bg-amber-500/25 focus-visible:ring-amber-400'
            }`}
          >
            {isUrgentAmber && (
              <span
                aria-hidden="true"
                data-testid="kalshi-cert-expiry-amber-glow"
                data-pulse-active={glowPulse.active ? 'true' : 'false'}
                className={`pointer-events-none absolute -inset-1 rounded-xl bg-amber-400/45 blur-md ${
                  glowPulse.active ? 'quorum-amber-glow-pulse' : 'opacity-45'
                }`}
              />
            )}

            <span className="relative z-10 inline-flex items-center gap-1.5">
              {isExpired ? (
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-[#F87171]" aria-hidden="true" />
              ) : (
                <ShieldAlert
                  className={`w-3.5 h-3.5 shrink-0 ${
                    isUrgentAmber ? 'text-amber-200' : 'text-amber-300'
                  }`}
                  aria-hidden="true"
                />
              )}
              <span className="tabular-nums">{evaluation.badgeLabel}</span>
              {!isExpired && (
                <span className="hidden sm:inline text-[10px] font-semibold opacity-85 tabular-nums">
                  · {Math.round(progress.remainingPct)}%
                </span>
              )}
            </span>

            {/* Integrated Countdown Progress Bar (GPU scaleX, 3d urgent threshold tick) */}
            <span
              role="progressbar"
              data-testid="kalshi-cert-countdown-bar"
              aria-label="Certificate expiration countdown progress"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(progress.remainingPct)}
              aria-valuetext={progress.windowSummaryLabel}
              className="relative z-10 block h-1.5 w-full rounded-full bg-black/45 overflow-hidden border border-white/10"
            >
              <span
                data-testid="kalshi-cert-countdown-bar-fill"
                style={{
                  transform: `scaleX(${scaleXRatio})`,
                  transformOrigin: 'left center',
                  transition: prefersReducedMotion
                    ? 'none'
                    : 'transform 320ms cubic-bezier(0.16, 1, 0.3, 1)',
                }}
                className={`block h-full w-full rounded-full ${barFillClass}`}
              />
              {!isExpired && (
                <span
                  aria-hidden="true"
                  title="3-day urgent threshold"
                  style={{ left: `${progress.urgentThresholdPct}%` }}
                  className="pointer-events-none absolute top-0 bottom-0 w-px bg-white/55"
                />
              )}
            </span>
          </motion.button>

          {/* Interactive Countdown Popover */}
          <AnimatePresence>
            {popoverOpen && (
              <motion.div
                id={popoverId}
                role="region"
                aria-label="Kalshi RSA-PSS certificate expiration countdown"
                data-testid="kalshi-cert-countdown-popover"
                initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4, scale: 0.98 }}
                transition={
                  prefersReducedMotion
                    ? { duration: 0.1 }
                    : { type: 'spring', stiffness: 520, damping: 28, mass: 0.7 }
                }
                className="absolute left-0 top-full mt-2 z-50 w-[min(320px,calc(100vw-2rem))] p-3.5 rounded-xl bg-[#0D081B]/98 border border-amber-400/55 shadow-[0_18px_42px_rgba(0,0,0,0.72)] backdrop-blur-md space-y-3 text-left"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-semibold text-[#E9D5FF]">
                      RSA-PSS Expiry Countdown
                    </div>
                    <div
                      data-testid="kalshi-cert-countdown-live-timer"
                      className={`font-mono-num text-sm font-bold tabular-nums mt-0.5 ${
                        isExpired ? 'text-[#FCA5A5]' : isUrgentAmber ? 'text-amber-200' : 'text-amber-300'
                      }`}
                    >
                      {progress.liveTimerLabel}
                    </div>
                  </div>
                  <span className="font-mono-num text-[10px] text-[#C4B5FD] tabular-nums whitespace-nowrap">
                    {evaluation.expiresDateLabel ? `UTC ${evaluation.expiresDateLabel}` : 'Unscheduled'}
                  </span>
                </div>

                {/* Interactive Segmented Progress Bar + Hoverable Day Milestones */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 font-mono-num text-[10px]">
                    <span
                      data-testid="kalshi-cert-countdown-hint"
                      className="text-amber-200/90 truncate"
                    >
                      {milestoneHint}
                    </span>
                    <span className="text-[#A78BFA] tabular-nums shrink-0">
                      {Math.round(progress.remainingPct)}%
                    </span>
                  </div>

                  <div className="relative h-2.5 w-full rounded-full bg-[#1C1233] border border-white/10 overflow-hidden">
                    <div
                      style={{
                        transform: `scaleX(${scaleXRatio})`,
                        transformOrigin: 'left center',
                        transition: prefersReducedMotion
                          ? 'none'
                          : 'transform 320ms cubic-bezier(0.16, 1, 0.3, 1)',
                      }}
                      className={`h-full w-full rounded-full ${barFillClass}`}
                    />
                    {!isExpired && (
                      <div
                        aria-hidden="true"
                        style={{ left: `${progress.urgentThresholdPct}%` }}
                        className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-white/75"
                      />
                    )}
                  </div>

                  <div
                    role="group"
                    aria-label="Countdown window milestones"
                    className="flex items-center justify-between font-mono-num text-[10px] text-[#A78BFA] tabular-nums"
                  >
                    {COUNTDOWN_MILESTONE_DAYS.map((dayMark) => (
                      <button
                        key={dayMark}
                        type="button"
                        onMouseEnter={() => setHoveredMilestoneDay(dayMark)}
                        onMouseLeave={() => setHoveredMilestoneDay(null)}
                        onFocus={() => setHoveredMilestoneDay(dayMark)}
                        onBlur={() => setHoveredMilestoneDay(null)}
                        onClick={() => setHoveredMilestoneDay(dayMark)}
                        className={`px-1 py-0.5 rounded transition-colors cursor-pointer ${
                          hoveredMilestoneDay === dayMark
                            ? 'bg-amber-400/20 text-amber-200 font-bold'
                            : 'hover:text-white'
                        }`}
                      >
                        {dayMark}d
                      </button>
                    ))}
                  </div>
                </div>

                {/* Direct Operator Actions */}
                <div className="flex items-center gap-2 pt-1 border-t border-white/10">
                  {onMarkRotated90d && (
                    <button
                      type="button"
                      data-testid="kalshi-cert-popover-rotate-btn"
                      onClick={() => {
                        onMarkRotated90d();
                        setPopoverOpen(false);
                      }}
                      className="flex-1 min-h-[34px] px-2.5 py-1.5 rounded-lg bg-[#00F59B]/18 hover:bg-[#00F59B]/28 border border-[#00F59B]/60 text-[#00F59B] font-mono-num text-[11px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
                    >
                      <RefreshCw className="w-3 h-3 shrink-0" aria-hidden="true" />
                      <span>Rotate (+90d)</span>
                    </button>
                  )}
                  <button
                    type="button"
                    data-testid="kalshi-cert-popover-edit-btn"
                    onClick={() => {
                      setPopoverOpen(false);
                      onFocusPanel();
                    }}
                    className="flex-1 min-h-[34px] px-2.5 py-1.5 rounded-lg bg-[#1A1033] hover:bg-[#26174A] border border-[#8B5CF6]/50 text-[#E9D5FF] font-mono-num text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
                  >
                    <Calendar className="w-3 h-3 shrink-0" aria-hidden="true" />
                    <span>Edit Expiry</span>
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}
    </AnimatePresence>
  );
};

interface KalshiCertExpiryMonitorPanelProps {
  panelRef?: React.RefObject<HTMLDivElement | null>;
  dateInputRef?: React.RefObject<HTMLInputElement | null>;
  evaluation: KalshiCertExpiryEvaluation;
  source: KalshiCertExpirySource;
  onChangeExpiryDate: (nextDateStr: string) => void;
  onMarkRotated90d: () => void;
  onClearExpiryDate: () => void;
}

const SOURCE_LABELS: Record<KalshiCertExpirySource, string> = {
  pem_x509: 'X.509 PEM detected',
  rsa_key_no_expiry: 'RSA key (no X.509 expiry)',
  server_vault: 'Server vault metadata',
  operator_schedule: 'Operator rotation schedule',
  default_schedule: 'Default 7d rotation watch',
};

export const KalshiCertExpiryMonitorPanel: React.FC<KalshiCertExpiryMonitorPanelProps> = ({
  panelRef,
  dateInputRef,
  evaluation,
  source,
  onChangeExpiryDate,
  onMarkRotated90d,
  onClearExpiryDate,
}) => {
  const parsedExpiry = parseCertExpiryDate(evaluation.expiresAtIso);
  const dateInputValue = parsedExpiry ? formatUtcDateInput(parsedExpiry) : '';

  const isExpired = evaluation.severity === 'expired';
  const isExpiringSoon = evaluation.severity === 'expiring_soon';
  const isValid = evaluation.severity === 'valid';

  const borderClass = isExpired
    ? 'border-[#EF4444]/75'
    : isExpiringSoon
      ? 'border-amber-400/75'
      : isValid
        ? 'border-[#00F59B]/35'
        : 'border-[#8B5CF6]/35';

  const statusTextClass = isExpired
    ? 'text-[#FCA5A5]'
    : isExpiringSoon
      ? 'text-amber-300'
      : isValid
        ? 'text-[#00F59B]'
        : 'text-[#A78BFA]';

  return (
    <div
      ref={panelRef}
      id="kalshi-cert-expiry-panel"
      data-testid="kalshi-cert-expiry-panel"
      data-cert-severity={evaluation.severity}
      className={`p-3.5 rounded-xl bg-[#080512] border ${borderClass} space-y-2.5`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {isExpired ? (
            <AlertTriangle className="w-4 h-4 shrink-0 text-[#F87171]" aria-hidden="true" />
          ) : isExpiringSoon ? (
            <ShieldAlert className="w-4 h-4 shrink-0 text-amber-300" aria-hidden="true" />
          ) : isValid ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 text-[#00F59B]" aria-hidden="true" />
          ) : (
            <Calendar className="w-4 h-4 shrink-0 text-[#A78BFA]" aria-hidden="true" />
          )}
          <div className="min-w-0">
            <div className="text-xs font-semibold text-[#E9D5FF]">
              Kalshi RSA-PSS Certificate Expiry Monitor
            </div>
            <div className="text-[10px] font-mono-num text-[#A78BFA]">
              <span>{KALSHI_CERT_WARNING_WINDOW_DAYS}-day pre-expiration alert</span>
              <span aria-hidden="true"> · </span>
              <span data-testid="kalshi-cert-expiry-source">{SOURCE_LABELS[source]}</span>
            </div>
          </div>
        </div>

        <span
          data-testid="kalshi-cert-expiry-status-text"
          className={`font-mono-num text-[11px] font-bold tabular-nums whitespace-nowrap ${statusTextClass}`}
        >
          {evaluation.severity === 'unset' && source === 'rsa_key_no_expiry'
            ? 'RSA Key · No X.509 Expiry'
            : evaluation.badgeLabel}
        </span>
      </div>

      <p
        data-testid="kalshi-cert-expiry-detail"
        className={`text-[11px] font-mono-num leading-relaxed ${
          isExpired
            ? 'text-[#FECACA]'
            : isExpiringSoon
              ? 'text-amber-100'
              : 'text-[#C4B5FD]'
        }`}
      >
        {evaluation.severity === 'unset' && source === 'rsa_key_no_expiry'
          ? 'Standard Kalshi PKCS#1/PKCS#8 RSA private keys do not embed an X.509 expiration date. Set an optional manual rotation reminder below if desired.'
          : evaluation.detailMessage}
      </p>

      <div className="flex flex-wrap items-end gap-2 pt-0.5">
        <div className="flex-1 min-w-[170px] space-y-1">
          <label
            htmlFor="kalshi-cert-expiry-date-input"
            className="block text-[10px] font-mono-num font-semibold text-[#A78BFA]"
          >
            Certificate Expiration Date (UTC)
          </label>
          <input
            ref={dateInputRef}
            id="kalshi-cert-expiry-date-input"
            data-testid="kalshi-cert-expiry-date-input"
            type="date"
            value={dateInputValue}
            onChange={(e) => onChangeExpiryDate(e.target.value)}
            className="w-full px-2.5 py-1.5 rounded-lg bg-[#120926] border border-[#A855F7]/45 font-mono-num text-xs text-white tabular-nums focus:outline-none focus:border-[#00F59B]"
          />
        </div>

        <button
          type="button"
          data-testid="kalshi-cert-rotate-90d-btn"
          onClick={onMarkRotated90d}
          className="px-3 py-1.5 min-h-[34px] rounded-lg bg-[#00F59B]/15 hover:bg-[#00F59B]/25 border border-[#00F59B]/60 text-[#00F59B] font-mono-num text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
        >
          <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Mark Rotated (+90d)</span>
        </button>

        {dateInputValue && (
          <button
            type="button"
            data-testid="kalshi-cert-clear-expiry-btn"
            onClick={onClearExpiryDate}
            className="px-2.5 py-1.5 min-h-[34px] rounded-lg bg-[#120926] hover:bg-[#1E1338] border border-[#8B5CF6]/40 text-[#C4B5FD] font-mono-num text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0 transition-colors"
          >
            Clear
          </button>
        )}
      </div>
    </div>
  );
};
