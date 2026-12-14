import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, ShieldAlert, X } from 'lucide-react';
import {
  DEFAULT_STOP_FLOOR_USD,
  computeLedgerOrderCost,
  round2,
} from '../utils/portfolioLedger';

export interface ArmLiveConfirmModalProps {
  open: boolean;
  kalshiVerified: boolean;
  backendOnline?: boolean;
  onCancel: () => void;
  onConfirmed: () => void;
}

/**
 * Two-step type-to-confirm safety gate required before arming LIVE execution
 * or switching to the Kalshi Production endpoint.
 */
export const ArmLiveConfirmModal: React.FC<ArmLiveConfirmModalProps> = ({
  open,
  kalshiVerified,
  backendOnline = true,
  onCancel,
  onConfirmed,
}) => {
  const [typedText, setTypedText] = useState('');
  const [ackChecked, setAckChecked] = useState(false);

  useEffect(() => {
    if (!open) {
      setTypedText('');
      setAckChecked(false);
    }
  }, [open]);

  if (!open) return null;

  const canConfirm =
    backendOnline && kalshiVerified && ackChecked && typedText.trim() === 'ARM LIVE';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Confirm Kalshi Production Live Mode"
      data-testid="arm-live-confirm-modal"
      className="fixed inset-0 z-[220] bg-black/80 flex items-center justify-center p-4"
    >
      <div className="w-full max-w-md rounded-xl bg-[#141413] border border-[#EF4444]/60 p-5 space-y-4 font-mono-num text-xs text-[#F5F5F3] shadow-2xl">
        <div className="flex items-start justify-between gap-2">
          <div className="space-y-1.5">
            <span
              data-testid="arm-live-real-funds-badge"
              className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-[#EF4444]/20 border border-[#EF4444] text-[#FCA5A5] text-[10px] font-bold uppercase tracking-wider"
            >
              REAL FUNDS — PRODUCTION
            </span>
            <div className="flex items-center gap-2 text-[#EF4444]">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <h2 className="text-sm font-bold uppercase tracking-wide">
                Switch to Kalshi Production (Live Funds)
              </h2>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close live confirmation dialog"
            onClick={onCancel}
            className="p-1 rounded text-[#A1A09A] hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-[#A1A09A] leading-relaxed">
          Switching from <strong className="text-[#F5F5F3]">Kalshi Demo</strong> to{' '}
          <strong className="text-[#FCA5A5]">Kalshi Production</strong> routes signed orders to{' '}
          <strong className="text-[#FBBF24]">external-api.kalshi.com</strong> using real Kalshi account capital.
        </p>

        {!backendOnline && (
          <div className="p-2.5 rounded-lg bg-[#EF4444]/15 border border-[#EF4444]/60 text-[#FCA5A5]">
            Blocked: Live backend is offline. Deploy and connect your QUORUM backend before switching to Production.
          </div>
        )}

        {backendOnline && !kalshiVerified && (
          <div className="p-2.5 rounded-lg bg-[#F59E0B]/15 border border-[#F59E0B]/50 text-[#FCD34D]">
            Blocked: Kalshi API credentials are currently NOT VERIFIED. Verify your Production key with Save &amp; Test before arming live execution.
          </div>
        )}

        <label className="flex items-start gap-2 cursor-pointer text-[#D4D4D0]">
          <input
            type="checkbox"
            checked={ackChecked}
            onChange={(e) => setAckChecked(e.target.checked)}
            disabled={!backendOnline || !kalshiVerified}
            className="mt-0.5 accent-[#EF4444]"
          />
          <span>
            Step 1: I understand live orders execute against real Kalshi capital and cannot be reversed once filled.
          </span>
        </label>

        <div className="space-y-1">
          <label htmlFor="arm-live-type-input" className="block text-[11px] text-[#A1A09A]">
            Step 2: Type <strong className="text-white">ARM LIVE</strong> exactly to unlock:
          </label>
          <input
            id="arm-live-type-input"
            data-testid="arm-live-confirm-input"
            type="text"
            value={typedText}
            onChange={(e) => setTypedText(e.target.value)}
            disabled={!backendOnline || !kalshiVerified}
            placeholder="Type ARM LIVE"
            className="w-full px-3 py-2 rounded-lg bg-[#0D0D0C] border border-[#242422] text-white focus:outline-none focus:border-[#EF4444]"
          />
        </div>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#242422]">
          <button
            type="button"
            onClick={onCancel}
            className="px-3 py-1.5 rounded-lg border border-[#242422] bg-[#0D0D0C] text-[#A1A09A] hover:text-white cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            data-testid="arm-live-confirm-submit"
            disabled={!canConfirm}
            onClick={onConfirmed}
            className="px-3.5 py-1.5 rounded-lg bg-[#EF4444] text-white font-bold disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            Confirm ARM LIVE
          </button>
        </div>
      </div>
    </div>
  );
};

export interface PendingTradeDetails {
  ticker: string;
  side: 'YES' | 'NO';
  qty: number;
  limitPriceCents: number;
  sourceLabel?: string;
}

export interface TradeConfirmationModalProps {
  pendingTrade: PendingTradeDetails | null;
  availableCashUsd: number;
  isLiveMode: boolean;
  isSubmitting?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

/**
 * Confirmation gate before any trade action (Execute buy, YES/NO, BET UP,
 * Copy print, SUBMIT ORDER) with live balance validation and canonical fee breakdown.
 */
export const TradeConfirmationModal: React.FC<TradeConfirmationModalProps> = ({
  pendingTrade,
  availableCashUsd,
  isLiveMode,
  isSubmitting = false,
  onCancel,
  onConfirm,
}) => {
  const confirmedLockRef = useRef(false);

  useEffect(() => {
    confirmedLockRef.current = false;
  }, [pendingTrade]);

  if (!pendingTrade) return null;

  const handleGuardedConfirm = () => {
    if (confirmedLockRef.current || isSubmitting) return;
    confirmedLockRef.current = true;
    onConfirm();
  };

  const cost = computeLedgerOrderCost(pendingTrade.limitPriceCents, pendingTrade.qty);
  const available = Number.isFinite(availableCashUsd) ? Math.max(0, availableCashUsd) : 0;
  const remainingCashUsd = round2(available - cost.totalCostUsd);
  const exceedsCash = cost.totalCostUsd > available + 0.0001;
  const breachesStopFloor = !exceedsCash && remainingCashUsd < DEFAULT_STOP_FLOOR_USD;
  const affordable = !exceedsCash && !breachesStopFloor;
  const shortfallUsd = round2(Math.max(0, cost.totalCostUsd - available));
  const maxPayoutUsd = round2(pendingTrade.qty * 1.0);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Confirm Order Submission"
      data-testid="trade-confirmation-modal"
      className="fixed inset-0 z-[220] bg-black/80 flex items-center justify-center p-4"
    >
      <div className="w-full max-w-md rounded-xl bg-[#141413] border border-[#242422] p-5 space-y-4 font-mono-num text-xs text-[#F5F5F3] shadow-2xl">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertTriangle
              className={`w-4 h-4 shrink-0 ${isLiveMode ? 'text-[#EF4444]' : 'text-[#F59E0B]'}`}
            />
            <div>
              <h2 className="text-sm font-bold text-white">Confirm Order</h2>
              <span
                className={`text-[10px] font-bold uppercase ${
                  isLiveMode ? 'text-[#EF4444]' : 'text-[#FBBF24]'
                }`}
              >
                {isLiveMode ? 'LIVE KALSHI EXECUTION' : 'PAPER / DEMO SIMULATION'}
              </span>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close order confirmation dialog"
            onClick={onCancel}
            className="p-1 rounded text-[#A1A09A] hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3 rounded-lg bg-[#0D0D0C] border border-[#242422] space-y-1.5 tabular-nums">
          <div className="flex justify-between">
            <span className="text-[#A1A09A]">Market</span>
            <strong className="text-white">{pendingTrade.ticker}</strong>
          </div>
          <div className="flex justify-between">
            <span className="text-[#A1A09A]">Action</span>
            <strong className={pendingTrade.side === 'YES' ? 'text-[#10B981]' : 'text-[#EF4444]'}>
              BUY {cost.qty}x {pendingTrade.side} @ {cost.priceCents}¢
            </strong>
          </div>
          <div className="flex justify-between">
            <span className="text-[#A1A09A]">Contract Cost</span>
            <span>${cost.contractCostUsd.toFixed(2)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#A1A09A]">Kalshi Taker Fee</span>
            <span>${cost.entryFeeUsd.toFixed(2)}</span>
          </div>
          <div className="flex justify-between pt-1 border-t border-[#242422] font-bold">
            <span className="text-[#F5F5F3]">Total Required</span>
            <span className="text-[#10B981]">${cost.totalCostUsd.toFixed(2)}</span>
          </div>
          <div className="flex justify-between text-[11px] text-[#A1A09A]">
            <span>Max Settlement Payout</span>
            <span>${maxPayoutUsd.toFixed(2)}</span>
          </div>
          <div className="flex justify-between text-[11px] text-[#A1A09A]">
            <span>Available Cash · Floor ${DEFAULT_STOP_FLOOR_USD.toFixed(2)}</span>
            <span className={affordable ? 'text-[#10B981]' : 'text-[#EF4444]'}>
              ${available.toFixed(2)} → ${Math.max(0, remainingCashUsd).toFixed(2)}
            </span>
          </div>
        </div>

        {!affordable && (
          <div
            data-testid="trade-confirm-insufficient-balance"
            className="p-2.5 rounded-lg bg-[#EF4444]/15 border border-[#EF4444]/50 text-[#FCA5A5]"
          >
            {exceedsCash
              ? `Insufficient balance: order requires $${cost.totalCostUsd.toFixed(2)} but only $${available.toFixed(2)} is available (shortfall $${shortfallUsd.toFixed(2)}).`
              : `Hard Risk Guard ($${DEFAULT_STOP_FLOOR_USD.toFixed(2)} floor): order outlay $${cost.totalCostUsd.toFixed(2)} would leave $${remainingCashUsd.toFixed(2)} cash, below the $${DEFAULT_STOP_FLOOR_USD.toFixed(2)} stop floor.`}
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onCancel}
            className="px-3 py-1.5 rounded-lg border border-[#242422] bg-[#0D0D0C] text-[#A1A09A] hover:text-white cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            data-testid="trade-confirmation-submit-btn"
            disabled={!affordable || isSubmitting}
            onClick={handleGuardedConfirm}
            className="px-4 py-1.5 rounded-lg bg-[#10B981] hover:bg-[#059669] text-[#04120a] font-bold disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            {isSubmitting ? 'Submitting...' : 'Confirm Order'}
          </button>
        </div>
      </div>
    </div>
  );
};
