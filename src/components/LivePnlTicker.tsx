import React, { useEffect, useRef, useState } from 'react';
import {
  AnimatePresence,
  motion,
  useReducedMotion,
  useSpring,
} from 'framer-motion';
import {
  ActiveSettlementPulse,
  formatSettlementDeltaLabel,
  formatSignedPnlUsd,
  PNL_TICKER_SPRING,
} from '../utils/pnlSettlementPulse';
import { useSettlementPulse } from '../hooks/useSettlementPulse';

export type LivePnlTickerVariant = 'topbar' | 'sidebar' | 'card' | 'inline';

export interface LivePnlTickerProps {
  value: number;
  variant?: LivePnlTickerVariant;
  decimals?: number;
  suffix?: string;
  streamerMode?: boolean;
  showFloatingDelta?: boolean;
  /** Optional external pulse state so parent cards can share one subscription */
  pulse?: ActiveSettlementPulse | null;
  className?: string;
  dataTestId?: string;
  /** Override rendered text (e.g., "% / $" toggle in Dashboard Settled P&L card) */
  displayTextOverride?: string;
}

export const LivePnlTicker: React.FC<LivePnlTickerProps> = ({
  value,
  variant = 'inline',
  decimals = 2,
  suffix = '',
  streamerMode = false,
  showFloatingDelta = false,
  pulse: pulseProp,
  className = '',
  dataTestId,
  displayTextOverride,
}) => {
  const internalPulse = useSettlementPulse();
  const activePulse = pulseProp !== undefined ? pulseProp : internalPulse.activePulse;
  const prefersReducedMotion = useReducedMotion();

  const safeValue = Number.isFinite(value) ? value : 0;
  const [renderedNum, setRenderedNum] = useState<number>(safeValue);
  const prevValueRef = useRef<number>(safeValue);

  const springVal = useSpring(safeValue, {
    stiffness: 220,
    damping: 26,
    mass: 0.75,
  });

  useEffect(() => {
    const unsubscribe = springVal.on('change', (latest) => {
      if (Number.isFinite(latest)) {
        setRenderedNum(latest);
      }
    });
    return () => unsubscribe();
  }, [springVal]);

  useEffect(() => {
    if (prefersReducedMotion || Math.abs(safeValue - prevValueRef.current) < 0.005) {
      springVal.jump(safeValue);
      setRenderedNum(safeValue);
    } else if (activePulse) {
      // Smooth spring roll specifically when a trade settles
      springVal.set(safeValue);
    } else {
      // Keep non-settlement updates snappy without unwanted bounce
      springVal.jump(safeValue);
      setRenderedNum(safeValue);
    }
    prevValueRef.current = safeValue;
  }, [safeValue, activePulse, prefersReducedMotion, springVal]);

  const toneClass =
    safeValue < 0 ? 'text-[#EF4444]' : 'text-[#10B981]';

  const glowClass = activePulse
    ? activePulse.tone === 'win'
      ? 'quorum-pnl-ticker-glow-win'
      : 'quorum-pnl-ticker-glow-loss'
    : '';

  const textValue = streamerMode
    ? `$•••.••${suffix}`
    : displayTextOverride !== undefined
      ? displayTextOverride
      : `${formatSignedPnlUsd(renderedNum, decimals)}${suffix}`;

  const variantPaddingClass =
    variant === 'topbar'
      ? 'px-1.5 py-0.5 rounded leading-none'
      : variant === 'sidebar'
        ? 'px-1.5 py-0.5 rounded'
        : variant === 'card'
          ? 'px-1.5 -mx-1.5 py-0.5 rounded-md'
          : 'px-1 py-0.5 rounded';

  const pulseStyle = activePulse
    ? ({
        '--pnl-glow-strength': String(activePulse.intensity),
      } as React.CSSProperties)
    : undefined;

  const scalePeak =
    variant === 'topbar' ? 1.06 : variant === 'card' ? 1.045 : 1.05;
  const liftPeak =
    variant === 'topbar' ? -0.5 : variant === 'card' ? -2 : -1;

  return (
    <span className="relative inline-flex flex-wrap items-center gap-x-2 gap-y-1 max-w-full align-baseline">
      <motion.span
        key={activePulse ? activePulse.id : 'idle'}
        data-testid={dataTestId}
        data-settlement-pulse={activePulse ? activePulse.tone : 'idle'}
        data-settlement-delta={
          activePulse ? activePulse.deltaUsd.toFixed(2) : undefined
        }
        style={pulseStyle}
        initial={
          activePulse && !prefersReducedMotion
            ? { scale: 1, y: 0 }
            : false
        }
        animate={
          activePulse && !prefersReducedMotion
            ? {
                scale: [1, scalePeak, 1],
                y: [0, liftPeak, 0],
              }
            : { scale: 1, y: 0 }
        }
        transition={
          activePulse && !prefersReducedMotion
            ? {
                ...PNL_TICKER_SPRING,
                duration: 0.48,
                times: [0, 0.35, 1],
              }
            : { duration: 0.16 }
        }
        className={`relative inline-flex items-baseline font-mono-num tabular-nums will-change-transform ${variantPaddingClass} ${toneClass} ${glowClass} ${className}`}
      >
        {textValue}
      </motion.span>

      <AnimatePresence>
        {showFloatingDelta && activePulse && !streamerMode && (
          <motion.span
            key={`delta-${activePulse.id}`}
            aria-live="polite"
            data-testid={
              dataTestId ? `${dataTestId}-delta-chip` : 'pnl-settlement-delta-chip'
            }
            initial={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, y: 5, scale: 0.88 }
            }
            animate={
              prefersReducedMotion
                ? { opacity: 1 }
                : { opacity: 1, y: -2, scale: 1 }
            }
            exit={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, y: -12, scale: 0.94 }
            }
            transition={{
              ...PNL_TICKER_SPRING,
              opacity: { duration: 0.22 },
            }}
            className={`pointer-events-none select-none inline-flex items-center px-1.5 py-0.5 rounded font-mono-num tabular-nums text-[10px] sm:text-[11px] font-semibold tracking-tight whitespace-nowrap shrink-0 border ${
              activePulse.tone === 'win'
                ? 'quorum-pnl-delta-win border-[#10B981]/50 bg-[#10B981]/15 text-[#10B981]'
                : 'quorum-pnl-delta-loss border-[#EF4444]/50 bg-[#EF4444]/15 text-[#EF4444]'
            }`}
          >
            {formatSettlementDeltaLabel(activePulse.deltaUsd)}
          </motion.span>
        )}
      </AnimatePresence>
    </span>
  );
};
