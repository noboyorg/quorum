import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';

export interface NumberTickerProps {
  value: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  durationMs?: number;
  className?: string;
  dataTestId?: string;
}

export const NumberTicker: React.FC<NumberTickerProps> = ({
  value,
  decimals = 2,
  prefix = '',
  suffix = '',
  durationMs = 420,
  className = '',
  dataTestId,
}) => {
  const [displayValue, setDisplayValue] = useState<number>(value);
  const [flashTone, setFlashTone] = useState<'up' | 'down' | null>(null);
  const prevValueRef = useRef<number>(value);

  useEffect(() => {
    const startVal = prevValueRef.current;
    const endVal = value;
    if (Math.abs(endVal - startVal) < 1e-6) {
      setDisplayValue(endVal);
      return;
    }

    setFlashTone(endVal > startVal ? 'up' : 'down');
    const flashTimer = window.setTimeout(() => setFlashTone(null), 400);

    let rafId = 0;
    const startTime = performance.now();

    const step = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / Math.max(80, durationMs));
      // Ease-out cubic: 1 - (1 - t)^3
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = startVal + (endVal - startVal) * eased;
      setDisplayValue(current);

      if (progress < 1) {
        rafId = window.requestAnimationFrame(step);
      } else {
        prevValueRef.current = endVal;
      }
    };

    rafId = window.requestAnimationFrame(step);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(flashTimer);
      prevValueRef.current = endVal;
    };
  }, [value, durationMs]);

  const formatted = Number.isFinite(displayValue)
    ? displayValue.toLocaleString('en-US', {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      })
    : '0.00';

  const flashClass =
    flashTone === 'up'
      ? 'text-[#00F59B] transition-colors duration-200'
      : flashTone === 'down'
      ? 'text-[#FF3B5C] transition-colors duration-200'
      : 'transition-colors duration-300';

  return (
    <span
      data-testid={dataTestId}
      data-flash-tone={flashTone || 'idle'}
      className={`font-mono-num tabular-nums inline-block ${flashClass} ${className}`}
    >
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
};

export interface AnimatedListProps {
  children: React.ReactNode;
  className?: string;
  dataTestId?: string;
}

export const AnimatedList: React.FC<AnimatedListProps> = ({
  children,
  className = 'space-y-1.5',
  dataTestId,
}) => {
  const childArray = React.Children.toArray(children);

  return (
    <div data-testid={dataTestId} className={className}>
      <AnimatePresence initial={false}>
        {childArray.map((child, idx) => {
          const key =
            React.isValidElement(child) && child.key != null
              ? String(child.key)
              : `anim-item-${idx}`;
          return (
            <motion.div
              key={key}
              initial={{ opacity: 0, y: -12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            >
              {child}
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
};
