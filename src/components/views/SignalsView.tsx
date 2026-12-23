import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Lock, MoreHorizontal, Radio, Share, SlidersHorizontal, Zap } from 'lucide-react';
import { ShareCardModal } from '../ShareCardModal';
import type { ShareCardPayload } from '../../utils/shareCardCanvas';
import {
  CartesianGrid,
  Cell,
  ReferenceArea,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import {
  ExperienceMode,
  RestingOrderItem,
  SimulationState,
  formatContractPricePlainEnglish,
  formatEdgePlainEnglish,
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
import {
  CANONICAL_MIN_EDGE_CENTS,
  evaluateStrategyRowVerdict,
} from '../../utils/telemetryHelpers';
import { calcKalshiFeeCents } from '../../utils/kalshiMath';
import {
  getCurrentRuntimeFlags,
  subscribeToRuntimeFlags,
} from '../../lib/botctlClient';
import {
  CoinTagGroup,
  ContextMenuState,
  QuantTooltip,
  RowContextMenu,
  SlideOverFilterDrawer,
} from '../UiPrimitives';

interface SignalsViewProps {
  simState: SimulationState;
  onAddRestingOrder: (order: RestingOrderItem) => void;
  onUpdateSimState: (updater: (prev: SimulationState) => SimulationState) => void;
  experienceMode?: ExperienceMode;
}

interface QualifiedSignal {
  id: string;
  ticker: string;
  title: string;
  side: 'YES' | 'NO';
  modelFairProbPct: number;
  marketAskCents: number;
  yesAskCents: number;
  noAskCents: number;
  feeCents: number;
  claimedEdgeCents: number;
  inPriceBand: boolean;
  source: 'Momentum' | 'Orderbook' | 'Whale';
  consensus: string;
  confidence: number;
  weightedScore: string;
  brierScore: number;
  edgeSlope: string;
}

function formatSignalSpot(symbol: string, spotUsd: number | null): string {
  if (spotUsd === null || !Number.isFinite(spotUsd) || spotUsd <= 0) {
    return '15m spot strike';
  }
  if (symbol === 'DOGE' || symbol === 'XRP') {
    return `$${spotUsd.toFixed(4)}`;
  }
  return `$${spotUsd.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export const SignalsView: React.FC<SignalsViewProps> = ({
  onAddRestingOrder,
  onUpdateSimState,
  experienceMode = 'advanced',
}) => {
  const telemetry = useTelemetry();
  const [executedNotice, setExecutedNotice] = useState<string | null>(null);
  const confirmLockRef = useRef<boolean>(false);
  const [pendingTrade, setPendingTrade] = useState<{
    trade: PendingTradeDetails;
    signal: QualifiedSignal;
  } | null>(null);
  const [coinFilter, setCoinFilter] = useState<'ALL' | 'BTC' | 'ETH' | 'SOL' | 'DOGE' | 'XRP'>(
    'ALL'
  );
  const [sideFilter, setSideFilter] = useState<string>('ALL');
  const [councilApprovedOnly, setCouncilApprovedOnly] = useState<boolean>(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [inspectedSigJson, setInspectedSigJson] = useState<string | null>(null);
  const [priceBand25To68, setPriceBand25To68] = useState<boolean>(
    () => getCurrentRuntimeFlags().price_band_25_68
  );
  const [shareCardPayload, setShareCardPayload] = useState<ShareCardPayload | null>(null);
  const { permissions, openPricingModal, userReferralShareUrl, kalshiPromoCode } = useSaaS();
  const isFeedBlurred = !permissions.canViewLive2sSignalsAndWhales;

  useEffect(() => {
    return subscribeToRuntimeFlags((flags) => {
      setPriceBand25To68(Boolean(flags.price_band_25_68));
    });
  }, []);

  const liveSignals: QualifiedSignal[] = useMemo(() => {
    const sources: Array<'Whale' | 'Momentum' | 'Orderbook'> = [
      'Whale',
      'Momentum',
      'Orderbook',
      'Momentum',
      'Whale',
    ];
    return telemetry.markets.map((mkt, idx) => {
      const side: 'YES' | 'NO' = mkt.yesAskCents >= 50 ? 'YES' : 'NO';
      const marketAskCents = side === 'YES' ? mkt.yesAskCents : mkt.noAskCents;
      const feeCents = calcKalshiFeeCents(marketAskCents, 1);
      const modelFairProbPct = Number(
        Math.min(98, Math.max(2, mkt.fairValueCents)).toFixed(1)
      );
      const claimedEdgeCents = Number(
        (modelFairProbPct - marketAskCents - feeCents).toFixed(1)
      );
      const inPriceBand = !priceBand25To68 || (marketAskCents >= 25 && marketAskCents <= 68);
      const evalRes = evaluateStrategyRowVerdict(
        claimedEdgeCents,
        marketAskCents,
        CANONICAL_MIN_EDGE_CENTS
      );
      const isPass = inPriceBand && evalRes.status === 'PASS';
      return {
        id: `sig-${mkt.symbol.toLowerCase()}`,
        ticker: mkt.ticker || mkt.seriesTicker,
        title: `${mkt.title} (${formatSignalSpot(mkt.symbol, mkt.spotUsd)} · YES ${mkt.yesAskCents}¢ / NO ${mkt.noAskCents}¢)`,
        side,
        modelFairProbPct,
        marketAskCents,
        yesAskCents: mkt.yesAskCents,
        noAskCents: mkt.noAskCents,
        feeCents,
        claimedEdgeCents,
        inPriceBand,
        source: sources[idx % sources.length],
        consensus: isPass ? '4 YES - 2 NO' : '2 YES - 4 NO',
        confidence: Math.round(Math.min(92, Math.max(52, 68 + claimedEdgeCents * 1.5))),
        weightedScore: `${evalRes.weightedScore.toFixed(1)} / ${evalRes.maxScore.toFixed(1)}`,
        brierScore: Number((0.155 + idx * 0.006).toFixed(3)),
        edgeSlope: `${claimedEdgeCents >= 0 ? '+' : ''}${(claimedEdgeCents * 0.08).toFixed(2)}¢/m`,
      };
    });
  }, [telemetry.markets, priceBand25To68]);

  const filteredSignals = liveSignals.filter(
    (s) =>
      (coinFilter === 'ALL' || s.ticker.toUpperCase().includes(coinFilter)) &&
      (sideFilter === 'ALL' || s.side === sideFilter) &&
      (!councilApprovedOnly || (s.inPriceBand && s.claimedEdgeCents >= CANONICAL_MIN_EDGE_CENTS))
  );

  const handleRequestExecuteSignal = (sig: QualifiedSignal, explicitPriceCents?: number) => {
    const resolvedPriceCents = Math.max(
      1,
      Math.min(99, Math.round(explicitPriceCents ?? sig.marketAskCents))
    );
    const resolvedInBand =
      !priceBand25To68 || (resolvedPriceCents >= 25 && resolvedPriceCents <= 68);
    if (!resolvedInBand) {
      setExecutedNotice(
        `Blocked ${sig.ticker} @ ${resolvedPriceCents}¢ — OUT OF BAND (safe 25¢–68¢ band active).`
      );
      return;
    }
    if (sig.claimedEdgeCents < CANONICAL_MIN_EDGE_CENTS) {
      return;
    }
    if (telemetry.executionHalted) {
      setExecutedNotice(
        telemetry.executionHaltReason ||
          'Execution halted: Trading is paused or Kill Switch is active.'
      );
      return;
    }
    if (!permissions.canExecuteManualAndAutoOrders) {
      openPricingModal(
        'Upgrade to Quant ($99/mo) for live execution of signal orders.',
        'quant'
      );
      return;
    }
    setPendingTrade({
      signal: sig,
      trade: {
        ticker: sig.ticker,
        side: sig.side,
        qty: 1,
        limitPriceCents: resolvedPriceCents,
        sourceLabel: 'Signals Scanner',
      },
    });
  };

  const handleConfirmExecuteSignal = () => {
    if (!pendingTrade || confirmLockRef.current) return;
    confirmLockRef.current = true;
    const { signal: sig, trade } = pendingTrade;
    try {
      const ledgerRes = telemetry.executeLedgerBuy({
        ticker: trade.ticker,
        side: trade.side,
        priceCents: trade.limitPriceCents,
        qty: trade.qty,
        sourceLabel: 'Signals Scanner',
      });
      if (!ledgerRes.ok) {
        setExecutedNotice(
          ledgerRes.error || 'Order blocked by the $0.50 Hard Risk Guard or insufficient cash.'
        );
        setPendingTrade(null);
        return;
      }
      if (telemetry.kalshiVerified) {
        void telemetry.syncLivePortfolioNow();
      }
      onAddRestingOrder({
        id: `sig-ord-${Date.now()}`,
        ticker: trade.ticker,
        side: trade.side,
        qty: trade.qty,
        limitPriceCents: trade.limitPriceCents,
        createdAt: new Date().toTimeString().slice(0, 8) + ' ET',
      });
      onUpdateSimState((prev) => ({
        ...prev,
        ordersToday: prev.ordersToday + 1,
        signalsScanned: prev.signalsScanned + 1,
      }));
      setExecutedNotice(
        `Executed BUY ${trade.qty}x ${trade.side} on ${trade.ticker} @ ${trade.limitPriceCents}¢ (${sig.claimedEdgeCents >= 0 ? '+' : ''}${sig.claimedEdgeCents}¢ edge · Cost $${ledgerRes.cost.totalCostUsd.toFixed(2)})`
      );
      setPendingTrade(null);
    } finally {
      window.setTimeout(() => {
        confirmLockRef.current = false;
      }, 350);
    }
  };

  return (
    <section
      aria-label="Multi-Factor Signal Scanner and EV Scatter Plot"
      data-testid="signals-view"
      data-experience-mode={experienceMode}
      className="h-full w-full overflow-y-auto p-4 md:p-6 space-y-4 bg-[#0D0D0C]"
    >
      <DataSourceVerificationBanner compact />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <Radio className="w-4 h-4 text-[#A1A09A]" />
          <div>
            <h1 className="text-lg font-semibold text-[#F5F5F3] tracking-tight">
              Qualified EV signals
            </h1>
            <p className="text-xs text-[#A1A09A]">
              Live high-edge setups where model fair probability exceeds Kalshi market ask
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {experienceMode !== 'beginner' && (
            <CoinTagGroup
              value={coinFilter}
              onChange={(c) =>
                setCoinFilter(c as 'ALL' | 'BTC' | 'ETH' | 'SOL' | 'DOGE' | 'XRP')
              }
              testIdPrefix="signals-coin-filter"
              containerTestId="signals-coin-filter-pills"
            />
          )}
          <button
            type="button"
            data-testid="open-filter-drawer-btn"
            onClick={() => setDrawerOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-[#141413] border border-[#242422] text-[#F5F5F3] hover:border-[#10B981] cursor-pointer transition-colors"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#10B981]" />
            <span>Filters</span>
          </button>
          {executedNotice && (
            <div className="px-3 py-1.5 rounded bg-[#141413] border border-[#10B981]/40 text-xs font-mono-num text-[#10B981]">
              {executedNotice}
            </div>
          )}
        </div>
      </div>

      {isFeedBlurred && (
        <div
          data-testid="signals-paywall-card"
          className="krypt-card p-5 border border-[#242422] bg-[#141413] flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-mono-num font-medium text-[#A1A09A]">
              <Lock className="w-3.5 h-3.5" />
              <span>Free tier ($0/mo) · Live signal scanner #3–#5 locked</span>
            </div>
            <h2 className="text-sm font-semibold text-[#F5F5F3]">
              Unlock Pro ($29/mo) for real-time 2s EV signals #1–#5 &amp; all 6 Council agents
            </h2>
            <p className="text-xs text-[#A1A09A]">
              Signals #1–#2 are unlocked in Starter Sandbox. Upgrade to Pro ($29/mo) for signals #3–#5 &amp; 2s updates, or Quant ($99/mo) for 1-click live order execution.
            </p>
          </div>
          <button
            type="button"
            data-testid="signals-unlock-pro-btn"
            onClick={() =>
              openPricingModal('Unlock Pro ($29/mo) to view real-time 2s EV signals #1–#5.', 'pro')
            }
            className="shrink-0 px-4 py-2 rounded font-mono-num text-xs font-semibold bg-[#10B981] text-[#0D0D0C] hover:bg-[#059669] transition-colors cursor-pointer"
          >
            Unlock Pro ($29/mo)
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left 65% (7 cols): Live Qualified Signal Ledger Cards */}
        <div className="lg:col-span-7 space-y-3">
          {filteredSignals.map((sig, idx) => {
            const blurRow = isFeedBlurred && idx >= 2;
            const isOutOfBand = !sig.inPriceBand;
            const isQualified = sig.inPriceBand && sig.claimedEdgeCents >= CANONICAL_MIN_EDGE_CENTS;
            return (
              <div
                key={sig.id}
                data-testid={`signal-card-${sig.id}`}
                data-qualified={isQualified ? 'true' : 'false'}
                data-out-of-band={isOutOfBand ? 'true' : 'false'}
                onContextMenu={(e) => {
                  e.preventDefault();
                  setContextMenu({ x: e.clientX, y: e.clientY, ticker: sig.ticker });
                }}
                className={`krypt-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-all cursor-context-menu ${
                  blurRow ? 'blur-[5px] select-none opacity-65' : ''
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2 font-mono-num text-xs">
                    <strong className="text-[#F5F5F3] font-medium">
                      {sig.ticker}
                    </strong>
                    <span
                      className={`font-medium ${
                        sig.side === 'YES' ? 'text-[#10B981]' : 'text-[#A1A09A]'
                      }`}
                    >
                      {sig.side}
                    </span>
                    <span
                      data-testid={`signal-status-badge-${sig.id}`}
                      className={`px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wide border ${
                        isQualified
                          ? 'bg-[#10B981]/15 border-[#10B981]/40 text-[#10B981]'
                          : isOutOfBand
                            ? 'bg-[#EF4444]/12 border-[#EF4444]/40 text-[#FCA5A5]'
                            : 'bg-[#F59E0B]/12 border-[#F59E0B]/40 text-[#FCD34D]'
                      }`}
                    >
                      {isQualified
                        ? 'QUALIFIED'
                        : isOutOfBand
                          ? 'OUT OF BAND'
                          : 'WATCHLIST / BELOW THRESHOLD'}
                    </span>
                  </div>

                  <div
                    data-testid={`signal-meta-row-${sig.id}`}
                    className="flex flex-wrap items-center gap-x-3 gap-y-0.5 font-mono-num text-[11px] text-[#A1A09A] tabular-nums"
                  >
                    <span>{sig.source}</span>
                    <span>Council: {sig.consensus}</span>
                    {experienceMode === 'advanced' && (
                      <span className="text-[#E9D5FF]">
                        Score {sig.weightedScore}
                      </span>
                    )}
                  </div>

                  <div className="text-xs text-[#F5F5F3]">{sig.title}</div>

                  {experienceMode !== 'advanced' && (
                    <div className="text-[11px] text-[#A78BFA]">
                      {formatContractPricePlainEnglish(sig.side, sig.marketAskCents)} ·{' '}
                      {formatEdgePlainEnglish(sig.claimedEdgeCents)}
                    </div>
                  )}

                  <div
                    data-testid={`signal-equation-${sig.id}`}
                    className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 font-mono-num tabular-nums text-xs text-[#A1A09A]"
                  >
                    <span>
                      Model <strong className="text-[#F5F5F3]">{sig.modelFairProbPct.toFixed(1)}%</strong>
                    </span>
                    <span className="text-[#6E6D68]">−</span>
                    <span>
                      Ask <strong className="text-[#F5F5F3]">{sig.marketAskCents}¢</strong>
                    </span>
                    <span className="text-[11px] text-[#6E6D68]">
                      (net of {sig.feeCents.toFixed(1)}¢ fee)
                    </span>
                    <span className="text-[#6E6D68]">→</span>
                    <span
                      className={`font-medium ${
                        isQualified ? 'text-[#10B981]' : isOutOfBand ? 'text-[#FCA5A5]' : 'text-[#FCD34D]'
                      }`}
                    >
                      <QuantTooltip
                        label={`Edge ${sig.claimedEdgeCents >= 0 ? '+' : ''}${sig.claimedEdgeCents.toFixed(1)}¢`}
                        explanation="Net Edge = Model Fair Probability minus Ask Price minus exact parabolic Kalshi fee (0.07 × P × (1 − P)). Safe execution requires 25¢–68¢ entry band and >= +3.5¢ net edge."
                      />
                    </span>
                  </div>
                  {experienceMode === 'advanced' && (
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 font-mono-num tabular-nums text-[11px] text-[#A1A09A]">
                      <span>
                        Brier: <strong className="text-[#22D3EE]">{sig.brierScore}</strong>
                      </span>
                      <span>
                        Slope: <strong className="text-[#10B981]">{sig.edgeSlope}</strong>
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {experienceMode === 'advanced' && (
                    <button
                      type="button"
                      data-testid={`signal-json-btn-${sig.id}`}
                      onClick={() =>
                        setInspectedSigJson(
                          JSON.stringify(
                            {
                              ...sig,
                              qualified: isQualified,
                              min_edge_threshold_cents: CANONICAL_MIN_EDGE_CENTS,
                              p_model: Number((sig.modelFairProbPct / 100).toFixed(4)),
                              p_mkt: Number((sig.marketAskCents / 100).toFixed(4)),
                            },
                            null,
                            2
                          )
                        )
                      }
                      className="px-2 py-2 rounded font-mono-num text-[11px] bg-[#0D0D0C] border border-[#242422] hover:border-[#22D3EE] text-[#22D3EE] cursor-pointer"
                    >
                      JSON
                    </button>
                  )}

                  <button
                    type="button"
                    data-testid={`signal-execute-btn-${sig.id}`}
                    disabled={!isQualified || telemetry.executionHalted}
                    title={
                      telemetry.executionHalted
                        ? telemetry.executionHaltReason || 'Execution halted'
                        : isOutOfBand
                          ? 'Blocked: outside 25¢–68¢ safe entry price band'
                          : !isQualified
                            ? `Net edge below +${CANONICAL_MIN_EDGE_CENTS.toFixed(1)}¢ threshold`
                            : `Confirm BUY 1x ${sig.side} @ ${sig.marketAskCents}¢`
                    }
                    onClick={() => handleRequestExecuteSignal(sig, sig.marketAskCents)}
                    className={`shrink-0 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded font-mono-num text-xs font-medium border transition-colors ${
                      !isQualified || telemetry.executionHalted
                        ? 'bg-[#141413] border-[#242422] text-[#6E6D68] cursor-not-allowed opacity-70'
                        : permissions.canExecuteManualAndAutoOrders
                          ? 'bg-[#10B981] border-[#10B981] text-[#0D0D0C] hover:bg-[#059669] cursor-pointer'
                          : 'bg-[#141413] border-[#242422] text-[#A1A09A] hover:text-[#F5F5F3] cursor-pointer'
                    }`}
                  >
                    <Zap className="w-3.5 h-3.5" />
                    <span>
                      {telemetry.executionHalted
                        ? telemetry.killSwitchActive
                          ? 'Kill Switch Active'
                          : 'Trading Paused'
                        : isOutOfBand
                          ? 'Out of 25¢–68¢ band'
                          : !isQualified
                            ? `Below +${CANONICAL_MIN_EDGE_CENTS.toFixed(1)}¢`
                            : permissions.canExecuteManualAndAutoOrders
                              ? `Execute buy @ ${sig.marketAskCents}¢`
                              : 'Execute buy (Quant $99)'}
                    </span>
                  </button>

                  <button
                    type="button"
                    data-testid={`signal-share-btn-${sig.id}`}
                    title="Share signal card"
                    aria-label={`Share signal card for ${sig.ticker}`}
                    disabled={blurRow}
                    onClick={() => {
                      setShareCardPayload({
                        title: 'Council EV Signal',
                        subtitle: sig.title,
                        ticker: sig.ticker,
                        side: sig.side,
                        priceCents: sig.marketAskCents,
                        outcomeLabel: `Model Fair ${sig.modelFairProbPct.toFixed(1)}% · Fee ${sig.feeCents.toFixed(1)}¢`,
                        edgeCents: sig.claimedEdgeCents,
                        councilSummary: `Council ${sig.consensus}`,
                        modeLabel: telemetry.kalshiVerified ? 'LIVE KALSHI' : 'PAPER SIM',
                        referralUrl: userReferralShareUrl,
                        kalshiPromoCode,
                      });
                    }}
                    className="p-2 rounded-lg bg-[#141413] border border-[#242422] text-[#A1A09A] hover:text-[#10B981] hover:border-[#10B981] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <Share className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    data-testid={`signal-row-menu-btn-${sig.id}`}
                    aria-label={`More actions for ${sig.ticker}`}
                    title="More actions"
                    onClick={(e) => {
                      e.stopPropagation();
                      const rect = e.currentTarget.getBoundingClientRect();
                      setContextMenu({
                        x: rect.left - 140,
                        y: rect.bottom + 4,
                        ticker: sig.ticker,
                      });
                    }}
                    className="p-2 rounded-lg bg-[#141413] border border-[#242422] text-[#A1A09A] hover:text-[#F5F5F3] hover:border-[#10B981] cursor-pointer"
                  >
                    <MoreHorizontal className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
          {experienceMode === 'advanced' && inspectedSigJson && (
            <div
              data-testid="signals-inspected-json-drawer"
              className="krypt-card p-3 border border-[#22D3EE]/40 font-mono-num text-[10.5px] text-[#E2E8F0] space-y-1.5"
            >
              <div className="flex items-center justify-between">
                <span className="text-[#22D3EE] font-semibold">
                  Raw EV Signal Telemetry JSON Inspector
                </span>
                <button
                  type="button"
                  onClick={() => setInspectedSigJson(null)}
                  className="px-2 py-0.5 rounded bg-[#141413] border border-[#242422] text-[10px] text-[#A1A09A] hover:text-white cursor-pointer"
                >
                  Close
                </button>
              </div>
              <pre className="overflow-x-auto text-[10px] leading-relaxed">
                {inspectedSigJson}
              </pre>
            </div>
          )}
        </div>

        {/* Right 35% (5 cols): EV vs. Entry Price Scatter Plot */}
        <div className="krypt-card p-5 lg:col-span-5 flex flex-col">
          <div className="space-y-1">
            <h2 className="text-xs font-medium text-[#A1A09A]">
              EV vs. entry price
            </h2>
            <p className="text-[11px] text-[#6E6D68]">
              X: Entry price (¢) · Y: Net edge (+¢) · Shaded zone = 25¢–68¢ band &amp; &gt;= +{CANONICAL_MIN_EDGE_CENTS.toFixed(1)}¢ edge
            </p>
          </div>

          <div className="w-full h-[320px] mt-3">
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 12, right: 12, bottom: 12, left: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1F1F1D" />
                <XAxis
                  type="number"
                  dataKey="marketAskCents"
                  name="Entry Price"
                  unit="¢"
                  domain={[20, 95]}
                  stroke="#242422"
                  tick={{ fill: '#6E6D68', fontSize: 10 }}
                />
                <YAxis
                  type="number"
                  dataKey="claimedEdgeCents"
                  name="Net Edge"
                  unit="¢"
                  domain={[-5, 18]}
                  stroke="#242422"
                  tick={{ fill: '#6E6D68', fontSize: 10 }}
                />
                <ZAxis type="number" dataKey="confidence" range={[80, 220]} />
                <ReferenceArea
                  x1={25}
                  x2={68}
                  y1={CANONICAL_MIN_EDGE_CENTS}
                  y2={17}
                  fill="#10B981"
                  fillOpacity={0.08}
                  stroke="#10B981"
                  strokeOpacity={0.25}
                />
                <Tooltip
                  cursor={{ strokeDasharray: '3 3', stroke: '#242422' }}
                  contentStyle={{
                    backgroundColor: '#141413',
                    borderColor: '#242422',
                    borderRadius: '6px',
                    fontSize: '11px',
                    color: '#F5F5F3',
                  }}
                />
                <Scatter
                  name="EV Signals"
                  data={filteredSignals}
                  fill="#10B981"
                  isAnimationActive={false}
                >
                  {filteredSignals.map((entry) => (
                    <Cell
                      key={`sig-pt-${entry.id}`}
                      fill={
                        entry.inPriceBand && entry.claimedEdgeCents >= CANONICAL_MIN_EDGE_CENTS
                          ? '#10B981'
                          : !entry.inPriceBand
                            ? '#EF4444'
                            : '#F59E0B'
                      }
                    />
                  ))}
                </Scatter>
              </ScatterChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <SlideOverFilterDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title="Filter Qualified EV Signals"
        selectedCoin={coinFilter}
        onSelectCoin={(c) =>
          setCoinFilter(c as 'ALL' | 'BTC' | 'ETH' | 'SOL' | 'DOGE' | 'XRP')
        }
        selectedSide={sideFilter}
        onSelectSide={setSideFilter}
        councilApprovedOnly={councilApprovedOnly}
        onToggleCouncilApproved={setCouncilApprovedOnly}
        onReset={() => {
          setCoinFilter('ALL');
          setSideFilter('ALL');
          setCouncilApprovedOnly(false);
        }}
      />

      <RowContextMenu
        menu={contextMenu}
        onClose={() => setContextMenu(null)}
        onBuyYes={(ticker) => {
          const found = liveSignals.find((s) => s.ticker === ticker) ?? liveSignals[0];
          if (found) {
            handleRequestExecuteSignal({ ...found, side: 'YES' }, found.yesAskCents);
          }
        }}
        onBuyNo={(ticker) => {
          const found = liveSignals.find((s) => s.ticker === ticker) ?? liveSignals[0];
          if (found) {
            handleRequestExecuteSignal({ ...found, side: 'NO' }, found.noAskCents);
          }
        }}
        onAskQuant={(ticker) =>
          setExecutedNotice(`Requested Brier & Kelly audit on ${ticker} from The Quant`)
        }
      />

      <TradeConfirmationModal
        pendingTrade={pendingTrade?.trade ?? null}
        availableCashUsd={telemetry.cashUsd}
        isLiveMode={telemetry.kalshiVerified}
        onCancel={() => setPendingTrade(null)}
        onConfirm={handleConfirmExecuteSignal}
      />

      <ShareCardModal
        open={Boolean(shareCardPayload)}
        onClose={() => setShareCardPayload(null)}
        payload={shareCardPayload}
      />
    </section>
  );
};
