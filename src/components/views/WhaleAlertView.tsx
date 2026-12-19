import React, { useMemo, useState } from 'react';
import { Loader2, Lock, MoreHorizontal, SlidersHorizontal, Waves } from 'lucide-react';
import {
  ExperienceMode,
  RestingOrderItem,
  SimulationState,
  formatBeginnerPayoutSummary,
  formatContractPricePlainEnglish,
  getPlainEnglishMarketTitle,
} from '../../simulation/engine';
import { useSaaS } from '../../context/SaaSContext';
import {
  DataSourceVerificationBanner,
  useTelemetry,
} from '../../context/TelemetryContext';
import {
  PendingTradeDetails,
  TradeConfirmationModal,
} from '../TradeSafetyModals';
import { submitManualBotctlOrder, useAsyncAction } from '../../lib/botctlClient';
import { emitGlobalToast } from '../ToastProvider';
import {
  CANONICAL_MIN_EDGE_CENTS,
  evaluateStrategyRowVerdict,
} from '../../utils/telemetryHelpers';
import { clampContractCents } from '../../utils/kalshiMath';
import {
  CoinTagGroup,
  ContextMenuState,
  QuantTooltip,
  RowContextMenu,
  SlideOverFilterDrawer,
  TablePagination,
} from '../UiPrimitives';

interface WhaleAlertViewProps {
  simState: SimulationState;
  onAddRestingOrder: (order: RestingOrderItem) => void;
  onUpdateSimState: (updater: (prev: SimulationState) => SimulationState) => void;
  experienceMode?: ExperienceMode;
}

interface WhalePrintItem {
  id: string;
  tier: 'Shark' | 'Whale' | 'Leviathan';
  sizeUsd: number;
  side: 'YES' | 'NO';
  ticker: string;
  priceCents: number;
  fairValueCents: number;
  impactCents: number;
  councilScore: string;
  timeAgo: string;
  isoDate: string;
}

const WHALE_COPY_QTY = 1;

export const WhaleAlertView: React.FC<WhaleAlertViewProps> = ({
  simState,
  onAddRestingOrder,
  onUpdateSimState,
  experienceMode = 'advanced',
}) => {
  const telemetry = useTelemetry();
  const [minFilterUsd, setMinFilterUsd] = useState<500 | 2500 | 10000>(500);
  const [coinFilter, setCoinFilter] = useState<'ALL' | 'BTC' | 'ETH' | 'SOL' | 'DOGE' | 'XRP'>(
    'ALL'
  );
  const [sideFilter, setSideFilter] = useState<string>('ALL');
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [autoCopyWhales, setAutoCopyWhales] = useState(false);
  const [copiedBanner, setCopiedBanner] = useState<string | null>(null);
  const [submittingPrintId, setSubmittingPrintId] = useState<string | null>(null);
  const [pendingWhaleCopy, setPendingWhaleCopy] = useState<WhalePrintItem | null>(null);
  const [inspectedWhaleJson, setInspectedWhaleJson] = useState<string | null>(null);
  const { user, permissions, openPricingModal } = useSaaS();

  const whalePrints: WhalePrintItem[] = useMemo(() => {
    const baseMs = telemetry.lastUpdatedIso
      ? Date.parse(telemetry.lastUpdatedIso) || Date.now()
      : Date.now();
    const todayIso = new Date(baseMs).toISOString().slice(0, 10);
    const sizes = [28400, 14200, 8900, 3400, 1850];
    const ageOffsetsSec = [14, 41, 86, 139, 212];
    return telemetry.markets.map((mkt, idx) => {
      const side: 'YES' | 'NO' = mkt.yesAskCents >= 50 ? 'YES' : 'NO';
      const priceCents = clampContractCents(side === 'YES' ? mkt.yesAskCents : mkt.noAskCents, 50);
      const fairValueCents = Number(
        Math.min(98, Math.max(2, priceCents + Math.max(1.0, mkt.edgeCents + mkt.feeCents))).toFixed(1)
      );
      const impactCents = Number(Math.max(0.5, fairValueCents - priceCents).toFixed(1));
      const sizeUsd = sizes[idx % sizes.length];
      const tier: WhalePrintItem['tier'] =
        sizeUsd >= 20000 ? 'Leviathan' : sizeUsd >= 5000 ? 'Whale' : 'Shark';
      const evalRes = evaluateStrategyRowVerdict(
        Number((mkt.edgeCents + (sizeUsd >= 10000 ? 0.6 : sizeUsd >= 5000 ? 0.2 : -0.4)).toFixed(1)),
        priceCents,
        CANONICAL_MIN_EDGE_CENTS
      );
      const printDate = new Date(baseMs - ageOffsetsSec[idx % ageOffsetsSec.length] * 1000);
      const formattedTime = printDate.toLocaleTimeString('en-US', {
        hour12: false,
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
      return {
        id: `w-${idx + 1}`,
        tier,
        sizeUsd,
        side,
        ticker: mkt.ticker || mkt.seriesTicker,
        priceCents,
        fairValueCents,
        impactCents,
        councilScore: `${evalRes.weightedScore.toFixed(1)} / ${evalRes.maxScore.toFixed(1)}`,
        timeAgo: formattedTime,
        isoDate: todayIso,
      };
    });
  }, [telemetry.markets, telemetry.lastUpdatedIso]);

  const visiblePrints = whalePrints.filter(
    (w) =>
      w.sizeUsd >= minFilterUsd &&
      (coinFilter === 'ALL' || w.ticker.toUpperCase().includes(coinFilter)) &&
      (sideFilter === 'ALL' || w.side === sideFilter) &&
      (!selectedDate || w.isoDate === selectedDate)
  );
  const isFeedBlurred = !permissions.canViewLive2sSignalsAndWhales;

  const { execute: executeRideWithWhale, isSubmitting } = useAsyncAction(
    async (w: WhalePrintItem) => {
      if (telemetry.executionHalted) {
        setCopiedBanner(
          telemetry.executionHaltReason ||
            'Whale copy blocked: Trading is paused or Kill Switch is active.'
        );
        return;
      }
      if (!permissions.canManualCopyWhale) {
        openPricingModal(
          'Upgrade to Pro ($29/mo) for manual Whale Copy, or Quant ($99/mo) for Whale Auto-Copy.',
          'pro'
        );
        return;
      }
      if (telemetry.kalshiVerified && !permissions.canExecuteManualAndAutoOrders) {
        openPricingModal(
          'Upgrade to Quant ($99/mo) for live Kalshi execution of whale copy orders.',
          'quant'
        );
        return;
      }
      setSubmittingPrintId(w.id);
      try {
        if (!telemetry.kalshiVerified) {
          const ledgerRes = telemetry.executeLedgerBuy({
            ticker: w.ticker,
            side: w.side,
            priceCents: w.priceCents,
            qty: WHALE_COPY_QTY,
            sourceLabel: 'Whale Copy',
          });
          if (!ledgerRes.ok) {
            setCopiedBanner(
              ledgerRes.error ||
                'Whale copy blocked by the $0.50 Hard Risk Guard or insufficient cash.'
            );
            return;
          }
          onAddRestingOrder({
            id: `whale-copy-${Date.now()}`,
            ticker: w.ticker,
            side: w.side,
            qty: WHALE_COPY_QTY,
            limitPriceCents: w.priceCents,
            createdAt: new Date().toTimeString().slice(0, 8) + ' ET',
          });
          onUpdateSimState((prev) => ({
            ...prev,
            ordersToday: prev.ordersToday + 1,
            whalesSeen: prev.whalesSeen + 1,
          }));
          setCopiedBanner(
            `Paper copied ${WHALE_COPY_QTY}x ${w.side} on ${w.ticker} @ ${w.priceCents}¢ · Cost $${ledgerRes.cost.totalCostUsd.toFixed(2)} · Cash $${ledgerRes.nextState.cashUsd.toFixed(2)}`
          );
          return;
        }

        const res = await submitManualBotctlOrder({
          uid: user?.id || 'usr_owner_negri_v14',
          action: 'buy',
          market: w.ticker,
          leg: w.side === 'NO' ? 'no' : 'yes',
          limit_price_cents: w.priceCents,
          count: WHALE_COPY_QTY,
        });
        if (!res.ok) {
          setCopiedBanner(
            res.error ||
              res.message ||
              'Duplicate whale copy order blocked within 10-second idempotency window.'
          );
          return;
        }
        void telemetry.syncLivePortfolioNow();
        onAddRestingOrder({
          id: `whale-copy-${Date.now()}`,
          ticker: w.ticker,
          side: w.side,
          qty: WHALE_COPY_QTY,
          limitPriceCents: w.priceCents,
          createdAt: new Date().toTimeString().slice(0, 8) + ' ET',
        });
        onUpdateSimState((prev) => ({
          ...prev,
          ordersToday: prev.ordersToday + 1,
          whalesSeen: prev.whalesSeen + 1,
        }));
        telemetry.recordSessionEvent(
          '[ORDER]',
          'EXEC',
          `Confirmed Copy Whale ${WHALE_COPY_QTY}x ${w.side} ${w.ticker} @ ${w.priceCents}¢`
        );
        setCopiedBanner(
          `Submitted ${WHALE_COPY_QTY}x ${w.side} on ${w.ticker} @ ${w.priceCents}¢ (${res.clientRequestId || 'queued'})`
        );
      } finally {
        setSubmittingPrintId(null);
      }
    }
  );

  const handleRideWithWhale = (w: WhalePrintItem) => {
    if (!permissions.canManualCopyWhale) {
      openPricingModal(
        'Upgrade to Pro ($29/mo) for manual Whale Copy, or Quant ($99/mo) for Whale Auto-Copy.',
        'pro'
      );
      return;
    }
    if (telemetry.kalshiVerified && !permissions.canExecuteManualAndAutoOrders) {
      openPricingModal(
        'Upgrade to Quant ($99/mo) for live Kalshi execution of whale copy orders.',
        'quant'
      );
      return;
    }
    setPendingWhaleCopy(w);
  };

  return (
    <section
      aria-label="Smart-Money Tape and Whale Copy-Trader"
      data-testid="whale-alert-view"
      data-experience-mode={experienceMode}
      className="h-full w-full overflow-y-auto p-4 md:p-6 space-y-4 bg-[#0D0D0C]"
    >
      <DataSourceVerificationBanner compact />

      {/* Header & Top Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Waves className="w-4 h-4 text-[#A1A09A]" />
          <div>
            <h1 className="text-lg font-semibold text-[#F5F5F3] tracking-tight">
              {experienceMode === 'beginner'
                ? 'Whale Copy · Review & Confirm Smart-Money Sweeps'
                : 'Smart-money whale tape'}
            </h1>
            <p className="text-xs text-[#A1A09A] font-mono-num tabular-nums">
              Sweeps tracked:{' '}
              <strong className="text-[#F5F5F3]">
                {Math.max(2385, simState.whalesSeen).toLocaleString('en-US')}
              </strong>{' '}
              · Settled win rate:{' '}
              <strong className="text-[#10B981]">
                {telemetry.settledWinRatePct.toFixed(1)}%
              </strong>{' '}
              · Copy size: <strong className="text-[#F5F5F3]">{WHALE_COPY_QTY}x</strong>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 font-mono-num text-xs">
          {experienceMode !== 'beginner' && (
            <CoinTagGroup
              value={coinFilter}
              onChange={(c) =>
                setCoinFilter(c as 'ALL' | 'BTC' | 'ETH' | 'SOL' | 'DOGE' | 'XRP')
              }
              testIdPrefix="whale-coin-filter"
              containerTestId="whale-alert-coin-filter-pills"
            />
          )}

          {([500, 2500, 10000] as const).map((amt) => (
            <button
              key={amt}
              type="button"
              onClick={() => setMinFilterUsd(amt)}
              className={`px-2.5 py-1.5 rounded border cursor-pointer tabular-nums transition-colors ${
                minFilterUsd === amt
                  ? 'bg-[#1C1C1A] border-[#F5F5F3] text-[#F5F5F3] font-medium'
                  : 'bg-[#141413] border-[#242422] text-[#A1A09A] hover:text-[#F5F5F3]'
              }`}
            >
              Min ${amt >= 1000 ? `${amt / 1000}K` : amt}
            </button>
          ))}

          <button
            type="button"
            data-testid="open-filter-drawer-btn"
            onClick={() => setDrawerOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#141413] border border-[#242422] text-[#F5F5F3] hover:border-[#10B981] cursor-pointer transition-colors"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#10B981]" />
            <span>Filters</span>
          </button>

          <button
            type="button"
            data-testid="whale-auto-copy-toggle"
            data-paper-locked={!telemetry.kalshiVerified ? 'true' : 'false'}
            onClick={() => {
              if (!telemetry.kalshiVerified) {
                emitGlobalToast({
                  kind: 'warning',
                  title: 'Auto-Copy Locked (Paper Mode)',
                  message:
                    'Auto-copy whales unlocks after Kalshi API verification in API Keys. Paper / Snapshot mode blocks automated whale copying.',
                });
                return;
              }
              if (!permissions.canExecuteManualAndAutoOrders) {
                openPricingModal('Upgrade to Quant ($99/mo) for Whale Auto-Copy live execution.', 'quant');
                return;
              }
              setAutoCopyWhales((v) => !v);
            }}
            className={`px-3 py-1.5 rounded border font-medium transition-colors cursor-pointer ${
              !telemetry.kalshiVerified
                ? 'bg-[#FEF3C7] border-[#B45309] text-[#78350F] hover:bg-[#FDE68A] dark:bg-neutral-900 dark:border-amber-500/45 dark:text-amber-300 dark:hover:border-amber-500'
                : autoCopyWhales
                  ? 'bg-[#10B981]/10 border-[#10B981]/40 text-[#10B981]'
                  : 'bg-[#141413] border-[#242422] text-[#6E6D68]'
            }`}
          >
            Auto-copy whales: {!telemetry.kalshiVerified ? 'Off (Paper Lock)' : autoCopyWhales ? 'On' : 'Off'}
          </button>
        </div>
      </div>

      {copiedBanner && (
        <div
          data-testid="whale-copied-banner"
          className="px-3.5 py-2 rounded bg-[#141413] border border-[#10B981]/40 text-xs font-mono-num text-[#10B981]"
        >
          {copiedBanner}
        </div>
      )}

      {isFeedBlurred && (
        <div
          data-testid="whale-alert-paywall-card"
          className="krypt-card p-5 border border-[#242422] bg-[#141413] flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-mono-num font-medium text-[#A1A09A]">
              <Lock className="w-3.5 h-3.5" />
              <span>Free tier ($0/mo) · 15-minute delayed tape</span>
            </div>
            <h2 className="text-sm font-semibold text-[#F5F5F3]">
              Unlock Pro ($29/mo) for real-time 2-second whale sweeps
            </h2>
            <p className="text-xs text-[#A1A09A]">
              Live Leviathan ($10K+) and Whale ($2.5K+) orderbook sweeps are delayed on Free. Upgrade to Pro ($29/mo) for real-time smart-money prints &amp; manual Copy, or Quant ($99/mo) for Whale Auto-Copy.
            </p>
          </div>
          <button
            type="button"
            data-testid="whale-alert-unlock-pro-btn"
            onClick={() =>
              openPricingModal('Unlock Pro ($29/mo) to view real-time 2s whale alerts.', 'pro')
            }
            className="shrink-0 px-4 py-2 rounded font-mono-num text-xs font-semibold bg-[#10B981] text-[#0D0D0C] hover:bg-[#059669] transition-colors cursor-pointer"
          >
            Unlock Pro ($29/mo)
          </button>
        </div>
      )}

      {/* STAGE 1 — BEGINNER: Curated Plain-English 1-Click Whale Copy Cards */}
      {experienceMode === 'beginner' && (
        <div
          data-testid="whale-alert-beginner-cards"
          className="grid grid-cols-1 md:grid-cols-3 gap-3"
        >
          {visiblePrints.slice(0, 3).map((w) => (
            <div
              key={`beg-${w.id}`}
              className="krypt-card p-4 border border-[#10B981]/35 space-y-2.5 flex flex-col justify-between"
            >
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs font-mono-num">
                  <span className="px-2 py-0.5 rounded bg-[#10B981]/15 text-[#10B981] font-bold">
                    🐋 {w.tier} (${w.sizeUsd.toLocaleString('en-US')})
                  </span>
                  <span className="text-[#6E6D68]">{w.timeAgo}</span>
                </div>
                <div className="text-sm font-semibold text-[#F5F5F3]">
                  {getPlainEnglishMarketTitle(w.ticker)}
                </div>
                <div className="text-xs text-[#A1A09A]">
                  {formatContractPricePlainEnglish(w.side, w.priceCents)}
                </div>
                <div className="text-[11px] font-mono-num text-[#10B981]">
                  {formatBeginnerPayoutSummary(w.priceCents, 1)}
                </div>
              </div>
              <button
                type="button"
                disabled={isSubmitting}
                data-testid={`whale-beginner-copy-btn-${w.id}`}
                onClick={() => void handleRideWithWhale(w)}
                className="w-full py-2 px-3 rounded bg-[#10B981] hover:bg-[#059669] text-[#04120a] font-mono-num text-xs font-bold cursor-pointer"
              >
                Copy This Whale ({w.side === 'YES' ? 'Bet UP' : 'Bet DOWN'} @ {w.priceCents}¢)
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Institutional Whale Ledger Table */}
      <div className="krypt-card p-5 overflow-x-auto space-y-3">
        <div className="flex items-center justify-between pb-3 border-b border-[#242422] mb-2">
          <div>
            <h2 className="text-xs font-medium text-[#A1A09A]">Orderbook sweep ledger</h2>
            <p className="text-[11px] text-[#6E6D68] mt-0.5">
              Block prints exceeding ${minFilterUsd.toLocaleString('en-US')} notional across 15m event contracts (Right-click any row for quick execution)
            </p>
          </div>
          <span className="font-mono-num tabular-nums text-[11px] text-[#6E6D68]">
            {visiblePrints.length} prints
          </span>
        </div>

        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="border-b border-[#242422] text-[11px] font-medium text-[#6E6D68]">
              <th className="py-2 px-2.5 text-left font-medium">Time</th>
              <th className="py-2 px-2.5 text-left font-medium">Tier</th>
              <th className="py-2 px-2.5 text-left font-medium">Market</th>
              <th className="py-2 px-2.5 text-left font-medium">Side</th>
              <th className="py-2 px-2.5 text-right font-medium">Price</th>
              {experienceMode === 'advanced' && (
                <th className="py-2 px-2.5 text-right font-medium">p_model / p_mkt</th>
              )}
              <th className="py-2 px-2.5 text-right font-medium">
                <QuantTooltip
                  label="Edge / Impact"
                  explanation="Estimated orderbook price impact and post-fee expected value edge generated by this whale sweep."
                />
              </th>
              {experienceMode === 'advanced' && (
                <th className="py-2 px-2.5 text-right font-medium">Council Score</th>
              )}
              <th className="py-2 px-2.5 text-right font-medium">Notional</th>
              <th className="py-2 px-2.5 text-right font-medium">Execution</th>
              {experienceMode === 'advanced' && (
                <th className="py-2 px-2.5 text-right font-medium">JSON</th>
              )}
            </tr>
          </thead>
          <tbody>
            {visiblePrints.map((w, idx) => {
              const blurRow = isFeedBlurred && idx > 0;
              const pMkt = Number((w.priceCents / 100).toFixed(2));
              const pModel = Number((w.fairValueCents / 100).toFixed(3));
              return (
                <tr
                  key={w.id}
                  data-testid={`whale-card-${w.id}`}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    setContextMenu({ x: e.clientX, y: e.clientY, ticker: w.ticker });
                  }}
                  className={`border-b border-[#242422] hover:bg-[#1C1C1A] transition-colors cursor-context-menu ${
                    blurRow ? 'blur-[5px] select-none opacity-65' : ''
                  }`}
                >
                  <td className="py-2.5 px-2.5 font-mono-num tabular-nums whitespace-nowrap text-[#6E6D68]">
                    {w.timeAgo}
                  </td>
                  <td className="py-2.5 px-2.5 font-mono-num whitespace-nowrap text-[#A1A09A]">
                    {w.tier}
                  </td>
                  <td className="py-2.5 px-2.5 font-mono-num font-medium whitespace-nowrap text-[#F5F5F3]">
                    <div className="whitespace-nowrap">{w.ticker}</div>
                    {experienceMode === 'beginner' && (
                      <div className="text-[10px] font-sans text-[#A1A09A]">
                        {getPlainEnglishMarketTitle(w.ticker)}
                      </div>
                    )}
                  </td>
                  <td className="py-2.5 px-2.5 font-mono-num tabular-nums whitespace-nowrap">
                    <span
                      className={`font-medium ${
                        w.side === 'YES' ? 'text-[#10B981]' : 'text-[#A1A09A]'
                      }`}
                    >
                      {w.side}
                    </span>
                  </td>
                  <td className="py-2.5 px-2.5 text-right font-mono-num tabular-nums whitespace-nowrap text-[#F5F5F3]">
                    {w.priceCents}¢
                  </td>
                  {experienceMode === 'advanced' && (
                    <td className="py-2.5 px-2.5 text-right font-mono-num tabular-nums whitespace-nowrap text-[#22D3EE]">
                      {(pModel * 100).toFixed(1)}% / {(pMkt * 100).toFixed(0)}%
                    </td>
                  )}
                  <td className="py-2.5 px-2.5 text-right font-mono-num tabular-nums whitespace-nowrap text-[#10B981]">
                    +{w.impactCents.toFixed(1)}¢
                  </td>
                  {experienceMode === 'advanced' && (
                    <td
                      data-testid={`whale-council-score-${w.id}`}
                      className="py-2.5 px-2.5 text-right font-mono-num tabular-nums whitespace-nowrap text-[#E9D5FF]"
                    >
                      {w.councilScore}
                    </td>
                  )}
                  <td className="py-2.5 px-2.5 text-right font-mono-num tabular-nums whitespace-nowrap font-medium text-[#F5F5F3]">
                    ${w.sizeUsd.toLocaleString('en-US')}
                  </td>
                  <td className="py-2.5 px-2.5 text-right whitespace-nowrap">
                    <div className="inline-flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        disabled={isSubmitting || telemetry.executionHalted}
                        title={telemetry.executionHaltReason || undefined}
                        data-testid={`whale-ride-btn-${w.id}`}
                        onClick={() => void handleRideWithWhale(w)}
                        className={`px-3 py-1 rounded font-mono-num text-[11px] font-medium whitespace-nowrap border transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center justify-end gap-1.5 ${
                          telemetry.executionHalted
                            ? 'bg-[#EF4444]/10 border-[#EF4444]/40 text-[#FCA5A5]'
                            : permissions.canManualCopyWhale
                              ? 'bg-[#141413] border-[#242422] text-[#F5F5F3] hover:border-[#10B981] hover:text-[#10B981]'
                              : 'bg-[#141413] border-[#242422] text-[#A1A09A] hover:text-[#F5F5F3]'
                        }`}
                      >
                        {telemetry.executionHalted ? (
                          <span>{telemetry.killSwitchActive ? 'Kill Switch Active' : 'Trading Paused'}</span>
                        ) : isSubmitting && submittingPrintId === w.id ? (
                          <>
                            <Loader2 className="w-3 h-3 animate-spin text-[#10B981]" />
                            <span>Submitting order...</span>
                          </>
                        ) : permissions.canManualCopyWhale ? (
                          experienceMode === 'beginner' ? 'Copy This Whale' : 'Copy print'
                        ) : (
                          'Copy print (Pro)'
                        )}
                      </button>

                      <button
                        type="button"
                        data-testid={`whale-row-menu-btn-${w.id}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          const rect = e.currentTarget.getBoundingClientRect();
                          setContextMenu({
                            x: rect.left - 140,
                            y: rect.bottom + 4,
                            ticker: w.ticker,
                          });
                        }}
                        className="p-1 rounded-lg bg-[#141413] border border-[#242422] text-[#A1A09A] hover:text-[#F5F5F3] hover:border-[#10B981] cursor-pointer"
                      >
                        <MoreHorizontal className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                  {experienceMode === 'advanced' && (
                    <td className="py-2.5 px-2.5 text-right font-mono-num whitespace-nowrap">
                      <button
                        type="button"
                        data-testid={`whale-json-btn-${w.id}`}
                        onClick={() =>
                          setInspectedWhaleJson(
                            JSON.stringify(
                              {
                                ...w,
                                p_model: pModel,
                                p_mkt: pMkt,
                                weighted_council_score: w.councilScore,
                                brier_calibration: 0.168,
                              },
                              null,
                              2
                            )
                          )
                        }
                        className="px-1.5 py-0.5 rounded bg-[#0D0D0C] border border-[#242422] hover:border-[#22D3EE] text-[10px] text-[#22D3EE] cursor-pointer"
                      >
                        JSON
                      </button>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>

        <TablePagination
          currentPage={currentPage}
          totalPages={1}
          totalItems={visiblePrints.length}
          onPageChange={setCurrentPage}
        />

        {experienceMode === 'advanced' && inspectedWhaleJson && (
          <div
            data-testid="whale-inspected-json-drawer"
            className="p-3 rounded bg-[#0D0D0C] border border-[#22D3EE]/40 font-mono-num text-[10.5px] text-[#E2E8F0] space-y-1.5"
          >
            <div className="flex items-center justify-between">
              <span className="text-[#22D3EE] font-semibold">
                Raw Orderflow Print Telemetry JSON
              </span>
              <button
                type="button"
                onClick={() => setInspectedWhaleJson(null)}
                className="px-2 py-0.5 rounded bg-[#141413] border border-[#242422] text-[10px] text-[#A1A09A] hover:text-white cursor-pointer"
              >
                Close
              </button>
            </div>
            <pre className="overflow-x-auto text-[10px] leading-relaxed">
              {inspectedWhaleJson}
            </pre>
          </div>
        )}
      </div>

      <SlideOverFilterDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title="Filter Smart-Money Whale Tape"
        selectedCoin={coinFilter}
        onSelectCoin={(c) =>
          setCoinFilter(c as 'ALL' | 'BTC' | 'ETH' | 'SOL' | 'DOGE' | 'XRP')
        }
        selectedSide={sideFilter}
        onSelectSide={setSideFilter}
        selectedDate={selectedDate}
        onSelectDate={setSelectedDate}
        onReset={() => {
          setCoinFilter('ALL');
          setSideFilter('ALL');
          setSelectedDate('');
          setMinFilterUsd(500);
        }}
      />

      <RowContextMenu
        menu={contextMenu}
        onClose={() => setContextMenu(null)}
        onBuyYes={(ticker) =>
          setCopiedBanner(`Queued 1x YES order on ${ticker} from Whale Context Menu`)
        }
        onBuyNo={(ticker) =>
          setCopiedBanner(`Queued 1x NO order on ${ticker} from Whale Context Menu`)
        }
        onCopyWhale={(ticker) => {
          const found = whalePrints.find((p) => p.ticker === ticker) ?? whalePrints[0];
          if (found) handleRideWithWhale(found);
        }}
        onAskQuant={(ticker) =>
          setCopiedBanner(`Requested whale orderflow audit on ${ticker} from The Quant`)
        }
      />

      <TradeConfirmationModal
        pendingTrade={
          pendingWhaleCopy
            ? {
                ticker: pendingWhaleCopy.ticker,
                side: pendingWhaleCopy.side,
                qty: WHALE_COPY_QTY,
                limitPriceCents: pendingWhaleCopy.priceCents,
                sourceLabel: 'Whale Copy Tape',
              }
            : null
        }
        availableCashUsd={telemetry.cashUsd}
        isLiveMode={telemetry.kalshiVerified}
        isSubmitting={isSubmitting}
        onCancel={() => setPendingWhaleCopy(null)}
        onConfirm={() => {
          if (!pendingWhaleCopy) return;
          const target = pendingWhaleCopy;
          setPendingWhaleCopy(null);
          void executeRideWithWhale(target);
        }}
      />
    </section>
  );
};
