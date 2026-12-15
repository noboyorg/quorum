import React, { useRef, useState } from 'react';
import { Crosshair, Trash2 } from 'lucide-react';
import {
  OpenPositionItem,
  RestingOrderItem,
  SimulationState,
} from '../../simulation/engine';
import { FirebaseCloudSyncBar } from '../FirebaseCloudSyncBar';
import {
  DataSourceVerificationBanner,
  useTelemetry,
} from '../../context/TelemetryContext';
import {
  computeCanonicalKalshiFeeCents,
  computeCanonicalKalshiFeeUsd,
} from '../../utils/telemetryHelpers';

interface PositionsViewProps {
  simState: SimulationState;
  positions: OpenPositionItem[];
  restingOrders: RestingOrderItem[];
  onClosePosition: (id: string, bonusCents?: number) => void;
  onCancelRestingOrder: (id: string) => void;
  onCancelAllRestingOrders: () => void;
}

export const PositionsView: React.FC<PositionsViewProps> = ({
  simState,
  positions,
  restingOrders,
  onClosePosition,
  onCancelRestingOrder,
  onCancelAllRestingOrders,
}) => {
  const telemetry = useTelemetry();
  const [actionBanner, setActionBanner] = useState<string | null>(null);
  const inFlightActionIdsRef = useRef<Set<string>>(new Set());

  const runGuardedAction = (actionKey: string, fn: () => void) => {
    if (inFlightActionIdsRef.current.has(actionKey)) return;
    inFlightActionIdsRef.current.add(actionKey);
    try {
      fn();
    } finally {
      window.setTimeout(() => {
        inFlightActionIdsRef.current.delete(actionKey);
      }, 400);
    }
  };

  // Single source of truth: read reactive open positions from the unified Portfolio Ledger in BOTH Paper & Live modes
  const visiblePositions = telemetry.openPositions;

  const openExposureUsd = telemetry.openExposureUsd;
  const unrealizedPnlUsd = telemetry.unrealizedPnlUsd;
  const activeContracts = visiblePositions.reduce((sum, p) => sum + p.qty, 0);

  const fmtCountdown = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  return (
    <section
      aria-label="Live Open Positions and Resting Orders Manager"
      data-testid="positions-view"
      className="h-full w-full overflow-y-auto p-3 sm:p-4 md:p-6 space-y-4 bg-[#0D0D0C]"
    >
      <DataSourceVerificationBanner compact />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <Crosshair className="w-4 h-4 text-[#A1A09A]" />
          <div>
            <h1 className="text-lg font-semibold text-[#F5F5F3] tracking-tight">
              Open positions &amp; resting orders
            </h1>
            <p className="text-xs text-[#A1A09A]">
              {telemetry.kalshiVerified
                ? 'Live 15m event contract exposure, mark-to-market P&L, and resting limit orders'
                : `PAPER LEDGER MODE · Cash $${telemetry.cashUsd.toFixed(2)} · Equity $${telemetry.equityUsd.toFixed(2)} · ${visiblePositions.length} open ${visiblePositions.length === 1 ? 'position' : 'positions'}`}
            </p>
          </div>
        </div>
        {actionBanner && (
          <div className="px-3 py-1.5 rounded bg-[#141413] border border-[#10B981]/40 text-xs font-mono-num text-[#10B981]">
            {actionBanner}
          </div>
        )}
      </div>

      <FirebaseCloudSyncBar
        simState={simState}
        positions={visiblePositions}
        restingOrders={restingOrders}
      />

      {/* Top KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="krypt-card p-5 space-y-2">
          <div className="text-xs font-medium text-[#A1A09A]">
            Open exposure
          </div>
          <div
            data-testid="positions-open-exposure"
            className="font-mono-num tabular-nums text-2xl md:text-3xl font-semibold tracking-tight text-[#F5F5F3]"
          >
            ${openExposureUsd.toFixed(2)}
          </div>
        </div>

        <div className="krypt-card-hi p-5 space-y-2">
          <div className="text-xs font-medium text-[#A1A09A]">
            Unrealized P&amp;L
          </div>
          <div
            data-testid="positions-unrealized-pnl"
            className={`font-mono-num tabular-nums text-2xl md:text-3xl font-semibold tracking-tight ${
              unrealizedPnlUsd >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'
            }`}
          >
            {unrealizedPnlUsd >= 0 ? '+$' : '-$'}
            {Math.abs(unrealizedPnlUsd).toFixed(2)}
          </div>
        </div>

        <div className="krypt-card p-5 space-y-2">
          <div className="text-xs font-medium text-[#A1A09A]">
            Active contracts
          </div>
          <div
            data-testid="positions-active-contracts"
            className="font-mono-num tabular-nums text-2xl md:text-3xl font-semibold tracking-tight text-[#F5F5F3]"
          >
            {activeContracts}
          </div>
        </div>

        <div className="krypt-card p-5 space-y-2">
          <div className="text-xs font-medium text-[#A1A09A]">
            Resting limit orders
          </div>
          <div
            data-testid="positions-resting-orders-count"
            className="font-mono-num tabular-nums text-2xl md:text-3xl font-semibold tracking-tight text-[#F5F5F3]"
          >
            {restingOrders.length}
          </div>
        </div>
      </div>

      {/* Transparent Fee Schedule & Risk Disclosure Banner */}
      <div
        data-testid="transparent-fee-disclosure"
        className="p-4 rounded-lg bg-[#141413] border border-[#242422] font-mono-num text-xs flex flex-wrap items-center justify-between gap-2 text-[#A1A09A]"
      >
        <div>
          <strong className="text-[#F5F5F3]">Fee schedule:</strong> Kalshi Exchange taker fee ={' '}
          <code className="text-[#A1A09A]">ceil(0.07 × Qty × P × (1 − P) × 100)¢</code> · Resting maker fee ={' '}
          <strong className="text-[#F5F5F3]">$0.00</strong> · Platform markup = <strong className="text-[#F5F5F3]">$0.00</strong>.
        </div>
        <span className="text-[11px] text-[#6E6D68]">
          Risk notice: Event contracts carry risk of loss; past/simulated P&amp;L does not guarantee future results.
        </span>
      </div>

      {/* Open Positions Table */}
      <div className="krypt-card p-5 overflow-x-auto space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-medium text-[#A1A09A]">
            Open positions ({visiblePositions.length})
          </h2>
          {!telemetry.kalshiVerified && (
            <span className="px-2 py-0.5 rounded bg-[#F59E0B]/15 border border-[#F59E0B]/40 font-mono-num text-[10px] font-semibold text-[#FCD34D]">
              SNAPSHOT / PAPER MODE
            </span>
          )}
        </div>
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="border-b border-[#242422] text-[11px] font-medium text-[#6E6D68]">
              <th className="py-2 px-2.5 text-left font-medium">Market</th>
              <th className="py-2 px-2.5 text-left font-medium">Side</th>
              <th className="py-2 px-2.5 text-right font-medium">Qty</th>
              <th className="py-2 px-2.5 text-right font-medium">Entry price</th>
              <th className="py-2 px-2.5 text-right font-medium">Exchange fee</th>
              <th className="py-2 px-2.5 text-right font-medium">Current mark</th>
              <th className="py-2 px-2.5 text-right font-medium">Unrealized P&amp;L</th>
              <th className="py-2 px-2.5 text-right font-medium">Expiry</th>
              <th className="py-2 px-2.5 text-right font-medium">Actions</th>
            </tr>
          </thead>
          <tbody>
            {visiblePositions.map((pos) => {
              const pnlUsd = (pos.qty * (pos.currentMarkCents - pos.avgEntryCents)) / 100;
              const pnlPct =
                pos.avgEntryCents > 0
                  ? ((pos.currentMarkCents - pos.avgEntryCents) / pos.avgEntryCents) * 100
                  : 0;
              const feeCents = computeCanonicalKalshiFeeCents(pos.qty, pos.avgEntryCents);
              const feeUsd = computeCanonicalKalshiFeeUsd(pos.qty, pos.avgEntryCents);
              return (
                <tr
                  key={pos.id}
                  className="border-b border-[#242422] hover:bg-[#1C1C1A] transition-colors"
                >
                  <td className="py-2.5 px-2.5 font-mono-num font-medium text-[#F5F5F3]">
                    {pos.ticker}
                  </td>
                  <td className="py-2.5 px-2.5 font-mono-num tabular-nums">
                    <span
                      className={`font-medium ${
                        pos.side === 'YES' ? 'text-[#10B981]' : 'text-[#A1A09A]'
                      }`}
                    >
                      {pos.side}
                    </span>
                  </td>
                  <td className="py-2.5 px-2.5 text-right font-mono-num tabular-nums text-[#F5F5F3]">
                    {pos.qty}
                  </td>
                  <td className="py-2.5 px-2.5 text-right font-mono-num tabular-nums text-[#A1A09A]">
                    {pos.avgEntryCents}¢
                  </td>
                  <td
                    data-testid={`position-fee-${pos.id}`}
                    className="py-2.5 px-2.5 text-right font-mono-num tabular-nums text-[#A1A09A]"
                  >
                    ${feeUsd.toFixed(2)} ({feeCents}¢)
                  </td>
                  <td className="py-2.5 px-2.5 text-right font-mono-num tabular-nums text-[#F5F5F3] font-medium">
                    {pos.currentMarkCents}¢
                  </td>
                  <td
                    className={`py-2.5 px-2.5 text-right font-mono-num tabular-nums font-medium ${
                      pnlUsd >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'
                    }`}
                  >
                    {pnlUsd >= 0 ? '+$' : '-$'}
                    {Math.abs(pnlUsd).toFixed(2)} ({pnlPct >= 0 ? '+' : ''}
                    {pnlPct.toFixed(1)}%)
                  </td>
                  <td className="py-2.5 px-2.5 text-right font-mono-num tabular-nums text-[#A1A09A]">
                    {fmtCountdown(pos.expirySeconds)}
                  </td>
                  <td className="py-2.5 px-2.5 text-right space-x-1.5 whitespace-nowrap">
                    <button
                      type="button"
                      data-testid={`position-close-btn-${pos.id}`}
                      onClick={() =>
                        runGuardedAction(`close:${pos.id}`, () => {
                          const res = telemetry.sellClosePosition(pos.id);
                          onClosePosition(pos.id, 0);
                          setActionBanner(
                            res.ok
                              ? `Closed ${pos.qty}x ${pos.side} ${pos.ticker} @ ${pos.currentMarkCents}¢ · Proceeds $${res.proceedsUsd.toFixed(2)}`
                              : res.error || 'Could not close position.'
                          );
                        })
                      }
                      className="px-2.5 py-1 rounded bg-[#0D0D0C] border border-[#242422] text-[11px] text-[#F5F5F3] hover:border-[#A1A09A] cursor-pointer transition-colors"
                    >
                      Close @ market
                    </button>
                    <button
                      type="button"
                      data-testid={`position-tp-btn-${pos.id}`}
                      onClick={() =>
                        runGuardedAction(`tp:${pos.id}`, () => {
                          const targetCents = Math.min(99, pos.currentMarkCents + 10);
                          const res = telemetry.sellClosePosition(pos.id, targetCents);
                          onClosePosition(pos.id, 10);
                          setActionBanner(
                            res.ok
                              ? `Take-Profit on ${pos.ticker} @ ${targetCents}¢ · Proceeds $${res.proceedsUsd.toFixed(2)}`
                              : res.error || 'Could not take profit.'
                          );
                        })
                      }
                      className="px-2.5 py-1 rounded bg-[#10B981]/10 border border-[#10B981]/40 text-[11px] text-[#10B981] hover:bg-[#10B981]/20 cursor-pointer transition-colors"
                    >
                      Take profit +10¢
                    </button>
                    {!telemetry.kalshiVerified && (
                      <>
                        <button
                          type="button"
                          data-testid={`position-settle-win-btn-${pos.id}`}
                          onClick={() =>
                            runGuardedAction(`settle:${pos.id}`, () => {
                              const res = telemetry.settlePosition(pos.id, true);
                              setActionBanner(
                                res.ok
                                  ? `Settled WIN ($1.00) ${pos.ticker} · +$${res.proceedsUsd.toFixed(2)} credited to Cash`
                                  : res.error || 'Could not settle WIN.'
                              );
                            })
                          }
                          className="px-2 py-1 rounded bg-[#10B981]/15 border border-[#10B981]/45 text-[11px] font-mono-num text-[#34D399] hover:bg-[#10B981]/25 cursor-pointer transition-colors"
                        >
                          Win ($1.00)
                        </button>
                        <button
                          type="button"
                          data-testid={`position-settle-loss-btn-${pos.id}`}
                          onClick={() =>
                            runGuardedAction(`settle:${pos.id}`, () => {
                              const res = telemetry.settlePosition(pos.id, false);
                              setActionBanner(
                                res.ok
                                  ? `Settled LOSS (0¢) ${pos.ticker} · Realized -$${Math.abs(res.realizedDeltaUsd).toFixed(2)}`
                                  : res.error || 'Could not settle LOSS.'
                              );
                            })
                          }
                          className="px-2 py-1 rounded bg-[#EF4444]/15 border border-[#EF4444]/45 text-[11px] font-mono-num text-[#FCA5A5] hover:bg-[#EF4444]/25 cursor-pointer transition-colors"
                        >
                          Loss 0¢
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              );
            })}
            {visiblePositions.length === 0 && (
              <tr>
                <td
                  colSpan={9}
                  data-testid="positions-empty-state"
                  className="py-6 text-center text-[#A1A09A] font-mono-num"
                >
                  {telemetry.kalshiVerified
                    ? 'All open positions have been closed or settled (0 active contracts, $0.00 exposure).'
                    : 'No open paper positions yet — confirm a trade in Simple Trade, My Book, Signals, or Whale Copy to open one.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Resting Orders Sub-Table */}
      <div className="krypt-card p-5 overflow-x-auto space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-medium text-[#A1A09A]">
            Resting limit orders ({restingOrders.length})
          </h2>
          {restingOrders.length > 0 && (
            <button
              type="button"
              onClick={() => {
                onCancelAllRestingOrders();
                setActionBanner('Cancelled all resting limit orders.');
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#EF4444]/10 border border-[#EF4444]/40 text-xs font-medium text-[#EF4444] hover:bg-[#EF4444]/20 cursor-pointer transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Cancel all</span>
            </button>
          )}
        </div>

        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="border-b border-[#242422] text-[11px] font-medium text-[#6E6D68]">
              <th className="py-2 px-2.5 text-left font-medium">Order ID</th>
              <th className="py-2 px-2.5 text-left font-medium">Market</th>
              <th className="py-2 px-2.5 text-left font-medium">Side</th>
              <th className="py-2 px-2.5 text-right font-medium">Qty</th>
              <th className="py-2 px-2.5 text-right font-medium">Limit price</th>
              <th className="py-2 px-2.5 text-right font-medium">Placed at</th>
              <th className="py-2 px-2.5 text-right font-medium">Action</th>
            </tr>
          </thead>
          <tbody>
            {restingOrders.map((ord) => (
              <tr
                key={ord.id}
                className="border-b border-[#242422] hover:bg-[#1C1C1A] transition-colors"
              >
                <td className="py-2.5 px-2.5 font-mono-num text-[#A1A09A]">{ord.id}</td>
                <td className="py-2.5 px-2.5 font-mono-num font-medium text-[#F5F5F3]">
                  {ord.ticker}
                </td>
                <td className="py-2.5 px-2.5 font-mono-num tabular-nums">
                  <span
                    className={`font-medium ${
                      ord.side === 'YES' ? 'text-[#10B981]' : 'text-[#A1A09A]'
                    }`}
                  >
                    {ord.side}
                  </span>
                </td>
                <td className="py-2.5 px-2.5 text-right font-mono-num tabular-nums text-[#F5F5F3]">
                  {ord.qty}
                </td>
                <td className="py-2.5 px-2.5 text-right font-mono-num tabular-nums text-[#10B981]">
                  {ord.limitPriceCents}¢
                </td>
                <td className="py-2.5 px-2.5 text-right font-mono-num tabular-nums text-[#6E6D68]">
                  {ord.createdAt}
                </td>
                <td className="py-2.5 px-2.5 text-right">
                  <button
                    type="button"
                    onClick={() =>
                      runGuardedAction(`cancel:${ord.id}`, () => {
                        onCancelRestingOrder(ord.id);
                        setActionBanner(`Cancelled order ${ord.id} (${ord.ticker})`);
                      })
                    }
                    className="px-2.5 py-1 rounded bg-[#0D0D0C] border border-[#EF4444]/40 text-[11px] text-[#EF4444] hover:bg-[#EF4444]/15 cursor-pointer transition-colors"
                  >
                    Cancel order
                  </button>
                </td>
              </tr>
            ))}
            {restingOrders.length === 0 && (
              <tr>
                <td colSpan={7} className="py-6 text-center text-[#6E6D68] font-mono-num">
                  No resting limit orders waiting to fill.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
};
