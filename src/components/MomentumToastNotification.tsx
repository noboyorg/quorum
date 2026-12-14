import React, { useEffect, useRef, useState } from 'react';
import { Activity, ArrowUpRight, X } from 'lucide-react';
import {
  SimulationState,
  MomentumSample,
  MomentumSpikeAlert,
  detectRapidMomentumChange,
} from '../simulation/engine';

export interface MomentumToastNotificationProps {
  simState: SimulationState;
  onNavigateToHub?: () => void;
  onDismissToast?: (id: string) => void;
}

const AUTO_DISMISS_MS = 8500;

export const MomentumToastNotification: React.FC<MomentumToastNotificationProps> = ({
  simState,
  onNavigateToHub,
  onDismissToast,
}) => {
  const [toasts, setToasts] = useState<MomentumSpikeAlert[]>([]);
  const samplesRef = useRef<MomentumSample[]>([]);
  const lastAlertTsRef = useRef<number>(0);
  const mountedAtRef = useRef<number>(Date.now());

  useEffect(() => {
    const now = Date.now();
    const prevSample = samplesRef.current[samplesRef.current.length - 1];
    const isInitialHydrationJump =
      prevSample &&
      now - mountedAtRef.current < 3500 &&
      Math.abs(simState.momentumSeen - prevSample.value) > 500;

    if (isInitialHydrationJump) {
      samplesRef.current = [{ value: simState.momentumSeen, timestampMs: now }];
      return;
    }

    const signalEvent = simState.events?.find((e) => e.type === 'signal');
    const latestEval = simState.recentEvals?.[0];
    const latestEventHint = latestEval
      ? `${latestEval.asset} ${latestEval.direction} @ ${latestEval.price_cents}¢ · edge ${latestEval.edge_cents}¢`
      : signalEvent
        ? signalEvent.text
        : simState.events && simState.events.length > 0
          ? simState.events[simState.events.length - 1].text
          : undefined;

    const { updatedSamples, alert } = detectRapidMomentumChange(
      samplesRef.current,
      { value: simState.momentumSeen, timestampMs: now },
      {
        lastAlertTimestampMs: lastAlertTsRef.current,
        marketHint: latestEventHint,
      }
    );

    samplesRef.current = updatedSamples;

    if (alert) {
      lastAlertTsRef.current = now;
      setToasts((prev) => [alert, ...prev].slice(0, 3));
    }
  }, [simState.momentumSeen, simState.events, simState.recentEvals]);

  useEffect(() => {
    if (toasts.length === 0) return;
    const timer = window.setInterval(() => {
      const now = Date.now();
      setToasts((prev) => prev.filter((t) => now - t.timestampMs < AUTO_DISMISS_MS));
    }, 500);
    return () => window.clearInterval(timer);
  }, [toasts.length]);

  const handleDismiss = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
    onDismissToast?.(id);
  };

  const handleDismissAll = () => {
    setToasts([]);
  };

  if (toasts.length === 0) {
    return null;
  }

  return (
    <div
      role="region"
      aria-label="Momentum Velocity Notifications"
      aria-live="polite"
      data-testid="momentum-toast-container"
      className="fixed top-16 left-3 right-3 sm:left-auto sm:right-5 z-50 w-auto sm:w-[min(360px,calc(100vw-244px))] max-w-[calc(100vw-24px)] space-y-2 pointer-events-none"
    >
      {toasts.length > 1 && (
        <div className="flex items-center justify-end pointer-events-auto">
          <button
            type="button"
            onClick={handleDismissAll}
            className="px-2.5 py-1 rounded text-[10px] font-mono-num bg-[#141413] border border-[#242422] text-[#A1A09A] hover:text-[#F5F5F3] transition-colors cursor-pointer"
          >
            Clear all ({toasts.length})
          </button>
        </div>
      )}

      {toasts.map((toast) => {
        const isCritical = toast.severity === 'critical';
        return (
          <div
            key={toast.id}
            role="status"
            data-testid="momentum-toast-notification"
            data-severity={toast.severity}
            className="pointer-events-auto rounded-lg p-4 border border-[#242422] bg-[#141413] transition-all duration-200"
          >
            {/* Top Header Row */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    isCritical ? 'bg-[#10B981]' : 'bg-[#A1A09A]'
                  }`}
                />
                <span className="text-xs font-medium text-[#A1A09A]">
                  {isCritical ? 'Momentum surge' : 'Momentum spike'}
                </span>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <span
                  data-testid="momentum-toast-delta"
                  className="font-mono-num tabular-nums text-[11px] font-medium px-2 py-0.5 rounded bg-[#0D0D0C] border border-[#242422] text-[#10B981]"
                >
                  +{toast.delta} ({toast.ratePerSecond.toFixed(1)}/s)
                </span>
                <button
                  type="button"
                  aria-label="Dismiss momentum notification"
                  onClick={() => handleDismiss(toast.id)}
                  className="p-1 rounded text-[#6E6D68] hover:text-[#F5F5F3] hover:bg-[#1C1C1A] transition-colors cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Main Notification Message */}
            <div className="mt-2">
              <div className="text-xs font-medium text-[#F5F5F3] flex items-center gap-1.5">
                <Activity className="w-3.5 h-3.5 text-[#A1A09A] shrink-0" />
                <span>
                  Evaluations jumped{' '}
                  <span className="font-mono-num tabular-nums text-[#10B981]">
                    {toast.previousValue.toLocaleString('en-US')} →{' '}
                    {toast.currentValue.toLocaleString('en-US')}
                  </span>
                </span>
              </div>
              <p className="text-[11px] text-[#6E6D68] mt-1 leading-snug truncate font-mono-num">
                {toast.marketHint}
              </p>
            </div>

            {/* Footer Telemetry & Action Bar */}
            <div className="mt-2.5 pt-2 border-t border-[#242422] flex items-center justify-between gap-2 text-[10px] font-mono-num tabular-nums">
              <span className="text-[#6E6D68]">
                Window {(toast.windowMs / 1000).toFixed(1)}s · Total{' '}
                <strong className="text-[#F5F5F3]">
                  {toast.currentValue.toLocaleString('en-US')}
                </strong>
              </span>

              {onNavigateToHub && (
                <button
                  type="button"
                  onClick={onNavigateToHub}
                  className="inline-flex items-center gap-1 text-[#A1A09A] hover:text-[#F5F5F3] font-medium cursor-pointer"
                >
                  <span>Inspect in Hub</span>
                  <ArrowUpRight className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};
