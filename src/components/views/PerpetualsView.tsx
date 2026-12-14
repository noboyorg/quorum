import React, { useEffect, useState } from 'react';
import { Infinity as InfinityIcon } from 'lucide-react';
import { RestingOrderItem } from '../../simulation/engine';
import {
  DataSourceVerificationBanner,
  useTelemetry,
} from '../../context/TelemetryContext';
import {
  PendingTradeDetails,
  TradeConfirmationModal,
} from '../TradeSafetyModals';
import { emitGlobalToast } from '../ToastProvider';

interface PerpetualsViewProps {
  onAddRestingOrder: (order: RestingOrderItem) => void;
}

const SPARKLINE_SEED_OFFSETS: Record<string, number[]> = {
  BTC: [-4.2, -2.8, -3.5, -1.2, 0.4, -0.8, 1.5, 0.9, 2.1, 0],
  ETH: [3.1, 1.8, 2.4, 0.6, -1.1, -0.4, 0.9, -0.6, 0.3, 0],
  SOL: [-2.6, -3.9, -1.8, -0.5, 1.2, 2.5, 1.7, 3.0, 1.4, 0],
  DOGE: [2.4, 3.2, 1.5, -0.8, -2.1, -1.3, -2.9, -1.6, -0.5, 0],
  XRP: [-1.5, 0.8, 2.2, 1.1, -0.9, -1.8, -0.3, 1.4, 0.6, 0],
};

function formatSpotPrice(symbol: string, value: number | null): string {
  if (value === null || !Number.isFinite(value) || value <= 0) return '$0.00';
  if (symbol === 'DOGE' || symbol === 'XRP') return `$${value.toFixed(4)}`;
  return `$${value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function buildSparklinePoints(series: number[]): string {
  const safe = series.length >= 2 ? series : [48, 52];
  const minVal = Math.min(...safe);
  const maxVal = Math.max(...safe);
  const span = Math.max(4, maxVal - minVal);
  const stepX = 120 / (safe.length - 1);
  return safe
    .map((val, idx) => {
      const x = Number((idx * stepX).toFixed(1));
      const norm = (val - minVal) / span;
      const py = Math.max(4, Math.min(30, Math.round(29 - norm * 24)));
      return `${x},${py}`;
    })
    .join(' ');
}

export const PerpetualsView: React.FC<PerpetualsViewProps> = ({
  onAddRestingOrder,
}) => {
  const telemetry = useTelemetry();
  const [remainingSeconds, setRemainingSeconds] = useState(() => {
    const nowSec = Math.floor(Date.now() / 1000);
    return 900 - (nowSec % 900);
  });
  const [sparklineHistory, setSparklineHistory] = useState<Record<string, number[]>>(() => {
    const initial: Record<string, number[]> = {};
    for (const mkt of telemetry.markets) {
      const offsets = SPARKLINE_SEED_OFFSETS[mkt.symbol] || SPARKLINE_SEED_OFFSETS.BTC;
      initial[mkt.symbol] = offsets.map((d) =>
        Math.max(2, Math.min(98, Number((mkt.yesAskCents + d).toFixed(1))))
      );
    }
    return initial;
  });
  const [autoRollMap, setAutoRollMap] = useState<Record<string, boolean>>({
    BTC: false,
    ETH: false,
    SOL: false,
    DOGE: false,
    XRP: false,
  });
  const [quickTradeMsg, setQuickTradeMsg] = useState<string | null>(null);
  const [pendingTrade, setPendingTrade] = useState<PendingTradeDetails | null>(null);

  useEffect(() => {
    setSparklineHistory((prev) => {
      const next: Record<string, number[]> = { ...prev };
      for (const mkt of telemetry.markets) {
        const existing = prev[mkt.symbol];
        if (!existing || existing.length < 2) {
          const offsets = SPARKLINE_SEED_OFFSETS[mkt.symbol] || SPARKLINE_SEED_OFFSETS.BTC;
          next[mkt.symbol] = offsets.map((d) =>
            Math.max(2, Math.min(98, Number((mkt.yesAskCents + d).toFixed(1))))
          );
        } else {
          const last = existing[existing.length - 1];
          if (last !== mkt.yesAskCents) {
            next[mkt.symbol] = [...existing.slice(-11), mkt.yesAskCents];
          }
        }
      }
      return next;
    });
  }, [telemetry.markets]);

  useEffect(() => {
    if (!telemetry.marketsLiveFromKalshi) return;
    const id = window.setInterval(() => {
      const nowSec = Math.floor(Date.now() / 1000);
      setRemainingSeconds(900 - (nowSec % 900));
    }, 1000);
    return () => window.clearInterval(id);
  }, [telemetry.marketsLiveFromKalshi]);

  const mm = String(Math.floor(remainingSeconds / 60)).padStart(2, '0');
  const ss = String(remainingSeconds % 60).padStart(2, '0');

  const handleConfirmTrade = () => {
    if (!pendingTrade) return;
    const ledgerRes = telemetry.executeLedgerBuy({
      ticker: pendingTrade.ticker,
      side: pendingTrade.side,
      priceCents: pendingTrade.limitPriceCents,
      qty: pendingTrade.qty,
      sourceLabel: 'Perpetuals',
    });
    if (!ledgerRes.ok) {
      setQuickTradeMsg(
        ledgerRes.error || 'Order blocked by the $0.50 Hard Risk Guard or insufficient cash.'
      );
      setPendingTrade(null);
      return;
    }
    if (telemetry.kalshiVerified) {
      void telemetry.syncLivePortfolioNow();
    }
    onAddRestingOrder({
      id: `perp-${Date.now()}`,
      ticker: pendingTrade.ticker,
      side: pendingTrade.side,
      qty: pendingTrade.qty,
      limitPriceCents: pendingTrade.limitPriceCents,
      createdAt: new Date().toTimeString().slice(0, 8) + ' ET',
    });
    setQuickTradeMsg(
      `Filled ${pendingTrade.qty}x ${pendingTrade.side} on ${pendingTrade.ticker} @ ${pendingTrade.limitPriceCents}¢ · Cost $${ledgerRes.cost.totalCostUsd.toFixed(2)} · Cash $${ledgerRes.nextState.cashUsd.toFixed(2)}`
    );
    setPendingTrade(null);
  };

  return (
    <section
      aria-label="15-Minute Rolling Crypto Matrix"
      data-testid="perpetuals-view"
      className="h-full w-full overflow-y-auto p-4 md:p-5 space-y-4"
    >
      <DataSourceVerificationBanner compact />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <InfinityIcon className="w-5 h-5 text-[#A855F7]" />
          <div>
            <h1 className="text-xl font-bold text-white tracking-tight">
              Perpetuals · 15-Minute Rolling Crypto Matrix
            </h1>
            <p className="text-xs text-[#A78BFA]">
              Synced from unified Kalshi 15m feed ({telemetry.marketsSourceLabel}) for BTC, ETH, SOL, DOGE, and XRP.
            </p>
          </div>
        </div>

        <div
          data-testid="perpetuals-window-status"
          className={`px-3.5 py-1.5 rounded-xl font-mono-num text-xs font-bold tabular-nums border ${
            telemetry.marketsLiveFromKalshi
              ? 'bg-[#120926] border-[#00F59B]/45 text-[#00F59B]'
              : 'bg-[#F59E0B]/15 border-[#F59E0B]/50 text-[#FCD34D]'
          }`}
        >
          {telemetry.marketsLiveFromKalshi
            ? `⏱ LIVE WINDOW COUNTDOWN: ${mm}:${ss} remaining`
            : 'SNAPSHOT / PAPER MODE · Static Clock'}
        </div>
      </div>

      {quickTradeMsg && (
        <div className="px-3.5 py-2 rounded-xl bg-[#00F59B]/15 border border-[#00F59B]/50 text-xs font-mono-num text-[#00F59B]">
          ✔ {quickTradeMsg}
        </div>
      )}

      {/* 5-Column Live Matrix bound 100% to TelemetryContext */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-3.5">
        {telemetry.markets.map((mkt) => {
          const isAutoRoll = telemetry.kalshiVerified && Boolean(autoRollMap[mkt.symbol]);
          const isPositiveTilt =
            mkt.distancePct !== null ? mkt.distancePct >= 0 : mkt.yesAskCents >= 50;
          const distLabel =
            mkt.distancePct !== null
              ? `${mkt.distancePct >= 0 ? '+' : ''}${mkt.distancePct.toFixed(2)}%`
              : `${mkt.yesAskCents}% YES`;
          return (
            <div
              key={mkt.symbol}
              data-testid={`perp-col-${mkt.symbol}`}
              className="krypt-card p-4 flex flex-col justify-between space-y-3"
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <strong className="font-mono-num text-base font-extrabold text-white">
                    {mkt.symbol}
                  </strong>
                  <span className="font-mono-num text-[10px] font-semibold px-2 py-0.5 rounded border bg-purple-100 border-purple-400 text-purple-900 dark:bg-purple-500/20 dark:border-purple-400/30 dark:text-purple-300">
                    {mkt.seriesTicker}
                  </span>
                </div>

                {/* Mini Sparkline */}
                <div className="h-10 w-full rounded-lg bg-[#080512] p-1.5 border border-[#8B5CF6]/20">
                  <svg
                    data-testid={`perp-sparkline-${mkt.symbol}`}
                    viewBox="0 0 120 34"
                    className="w-full h-full overflow-visible"
                  >
                    <polyline
                      fill="none"
                      stroke={isPositiveTilt ? '#00F59B' : '#FF3B5C'}
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      points={buildSparklinePoints(
                        sparklineHistory[mkt.symbol] || [mkt.yesAskCents - 3, mkt.yesAskCents]
                      )}
                    />
                  </svg>
                </div>

                {/* Spot / Strike / Bid-Ask from unified TelemetryContext */}
                <div className="space-y-1 font-mono-num text-xs tabular-nums">
                  <div className="flex justify-between gap-2">
                    <span className="text-[#6D5B97]">Spot Price:</span>
                    <strong className="text-white">
                      {formatSpotPrice(mkt.symbol, mkt.spotUsd)}
                    </strong>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[#6D5B97]">15m Strike:</span>
                    <span className="text-[#A78BFA]">
                      {formatSpotPrice(mkt.symbol, mkt.strikeUsd)}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[#6D5B97]">Implied / Dist:</span>
                    <strong
                      className={isPositiveTilt ? 'text-[#00F59B]' : 'text-[#FF3B5C]'}
                    >
                      {distLabel}
                    </strong>
                  </div>
                  <div className="flex justify-between text-[11px]">
                    <span className="text-[#6D5B97]">Spread / Edge</span>
                    <span className="text-[#10B981]">
                      {Math.max(0, mkt.yesAskCents - mkt.yesBidCents)}¢ ·{' '}
                      {mkt.edgeCents >= 0 ? '+' : ''}
                      {mkt.edgeCents.toFixed(1)}¢
                    </span>
                  </div>
                </div>

                {/* Window Status (Only ticks on verified live Kalshi contracts) */}
                <div className="p-2 rounded-lg bg-[#0C071A] border border-[#8B5CF6]/25 text-center font-mono-num tabular-nums">
                  <div className="text-[10px] leading-tight uppercase text-[#6D5B97]">
                    15M WINDOW EXPIRY
                  </div>
                  <div
                    className={`text-xs font-bold mt-0.5 ${
                      telemetry.marketsLiveFromKalshi
                        ? 'text-cyan-700 dark:text-cyan-400'
                        : 'text-[#78350F] dark:text-amber-300'
                    }`}
                  >
                    {telemetry.marketsLiveFromKalshi
                      ? `${mm}:${ss} remaining`
                      : 'SNAPSHOT / PAPER MODE'}
                  </div>
                </div>

                {/* Auto-Roll Next Window Toggle (Defaults OFF, locked in paper mode with toast explanation) */}
                <button
                  type="button"
                  data-testid={`perp-autoroll-${mkt.symbol}`}
                  data-paper-locked={!telemetry.kalshiVerified ? 'true' : 'false'}
                  onClick={() => {
                    if (!telemetry.kalshiVerified) {
                      emitGlobalToast({
                        kind: 'warning',
                        title: 'Auto-Roll Locked (Paper Mode)',
                        message:
                          'Auto-Roll unlocks after Kalshi API verification in API Keys. Paper / Snapshot mode prevents automated order rolling.',
                      });
                      return;
                    }
                    setAutoRollMap((prev) => ({
                      ...prev,
                      [mkt.symbol]: !prev[mkt.symbol],
                    }));
                  }}
                  className={`w-full py-1.5 px-2.5 rounded-lg font-mono-num text-[11px] font-semibold border transition-colors cursor-pointer ${
                    !telemetry.kalshiVerified
                      ? 'bg-[#FEF3C7] border-[#B45309] text-[#78350F] hover:bg-[#FDE68A] dark:bg-purple-950/90 dark:border-amber-500/45 dark:text-amber-300 dark:hover:border-amber-500'
                      : isAutoRoll
                        ? 'bg-[#00F59B]/15 border-[#00F59B]/50 text-[#00F59B]'
                        : 'bg-[#120926] border-[#8B5CF6]/25 text-[#6D5B97]'
                  }`}
                >
                  Auto-Roll: {!telemetry.kalshiVerified ? 'OFF (Paper Lock)' : isAutoRoll ? 'ON' : 'OFF'}
                </button>
              </div>

              {/* YES / NO Cent Odds Buttons (YES + NO = 100¢, gated behind confirmation modal) */}
              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#8B5CF6]/20 font-mono-num text-xs tabular-nums">
                <button
                  type="button"
                  data-testid={`perp-buy-yes-${mkt.symbol}`}
                  onClick={() =>
                    setPendingTrade({
                      ticker: mkt.ticker || mkt.seriesTicker,
                      side: 'YES',
                      qty: 1,
                      limitPriceCents: mkt.yesAskCents,
                      sourceLabel: 'Perpetuals Matrix',
                    })
                  }
                  className="py-2 rounded-lg font-bold bg-[#00F59B]/15 border border-[#00F59B]/50 text-[#00F59B] hover:bg-[#00F59B]/25 cursor-pointer"
                >
                  YES {mkt.yesAskCents}¢
                </button>
                <button
                  type="button"
                  data-testid={`perp-buy-no-${mkt.symbol}`}
                  onClick={() =>
                    setPendingTrade({
                      ticker: mkt.ticker || mkt.seriesTicker,
                      side: 'NO',
                      qty: 1,
                      limitPriceCents: mkt.noAskCents,
                      sourceLabel: 'Perpetuals Matrix',
                    })
                  }
                  className="py-2 rounded-lg font-bold bg-[#FF3B5C]/15 border border-[#FF3B5C]/50 text-[#FF3B5C] hover:bg-[#FF3B5C]/25 cursor-pointer"
                >
                  NO {mkt.noAskCents}¢
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <TradeConfirmationModal
        pendingTrade={pendingTrade}
        availableCashUsd={telemetry.cashUsd}
        isLiveMode={telemetry.kalshiVerified}
        onCancel={() => setPendingTrade(null)}
        onConfirm={handleConfirmTrade}
      />
    </section>
  );
};
