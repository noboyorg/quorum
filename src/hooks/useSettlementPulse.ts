import { useEffect, useRef, useState } from 'react';
import { useTelemetry } from '../context/TelemetryContext';
import {
  ActiveSettlementPulse,
  detectTradeSettlementPulse,
  SETTLEMENT_PULSE_DURATION_MS,
  SettlementDetectionSnapshot,
} from '../utils/pnlSettlementPulse';

export interface UseSettlementPulseResult {
  activePulse: ActiveSettlementPulse | null;
  isAnimating: boolean;
  /** Latest pulse id (persists briefly after active highlight fades) */
  lastPulseId: string | null;
}

/**
 * Listens to TelemetryContext for genuine trade settlement or close events
 * (explicit win/loss ledger pulses or live Kalshi settledTotalTrades increments)
 * and returns a time-bounded highlight pulse state.
 */
export function useSettlementPulse(
  durationMs: number = SETTLEMENT_PULSE_DURATION_MS
): UseSettlementPulseResult {
  const { lastLedgerPulse, settledTotalTrades, settledRealizedPnlUsd } =
    useTelemetry();
  const prevSnapshotRef = useRef<SettlementDetectionSnapshot | null>(null);
  const timerRef = useRef<number | null>(null);
  const [activePulse, setActivePulse] = useState<ActiveSettlementPulse | null>(null);

  useEffect(() => {
    const { nextSnapshot, pulse } = detectTradeSettlementPulse(
      prevSnapshotRef.current,
      {
        lastLedgerPulse,
        settledTotalTrades,
        settledRealizedPnlUsd,
      }
    );
    prevSnapshotRef.current = nextSnapshot;

    if (!pulse) return;

    setActivePulse(pulse);
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      setActivePulse((curr) => (curr && curr.id === pulse.id ? null : curr));
      timerRef.current = null;
    }, Math.max(400, durationMs));
  }, [lastLedgerPulse, settledTotalTrades, settledRealizedPnlUsd, durationMs]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  return {
    activePulse,
    isAnimating: activePulse !== null,
    lastPulseId: activePulse?.id ?? null,
  };
}
