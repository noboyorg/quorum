import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Plus, Trash2 } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ExperienceMode,
  RestingOrderItem,
  SimulationState,
  formatContractPricePlainEnglish,
  getPlainEnglishMarketTitle,
} from '../../simulation/engine';
import {
  DataSourceVerificationBanner,
  useTelemetry,
} from '../../context/TelemetryContext';
import { ManualTradeTicketCard } from '../ManualTradeTicketCard';

interface MyBookViewProps {
  simState: SimulationState;
  restingOrders: RestingOrderItem[];
  onAddRestingOrder: (order: RestingOrderItem) => void;
  onCancelRestingOrder: (id: string) => void;
  onBumpRestingOrder: (id: string, deltaCents: number) => void;
  experienceMode?: ExperienceMode;
  onChangeExperienceMode?: (mode: ExperienceMode) => void;
}

interface KalshiTickerBook {
  ticker: string;
  asset: string;
  subtitle: string;
  yesBid: number;
  yesAsk: number;
  volume24h: number;
  fairValueCents: number;
}

const SERIES_META: Record<
  string,
  { asset: string; subtitle: string; defaultVolume24h: number; edgeOffsetCents: number }
> = {
  KXBTC15M: {
    asset: 'BTC / USD',
    subtitle: '15-Min Rolling Strike · Bitcoin',
    defaultVolume24h: 184920,
    edgeOffsetCents: 6,
  },
  KXETH15M: {
    asset: 'ETH / USD',
    subtitle: '15-Min Rolling Strike · Ethereum',
    defaultVolume24h: 112400,
    edgeOffsetCents: 5,
  },
  KXSOL15M: {
    asset: 'SOL / USD',
    subtitle: '15-Min Rolling Strike · Solana',
    defaultVolume24h: 89310,
    edgeOffsetCents: 6,
  },
  KXDOGE15M: {
    asset: 'DOGE / USD',
    subtitle: '15-Min Rolling Strike · Dogecoin',
    defaultVolume24h: 64150,
    edgeOffsetCents: 5,
  },
  KXXRP15M: {
    asset: 'XRP / USD',
    subtitle: '15-Min Rolling Strike · XRP',
    defaultVolume24h: 51800,
    edgeOffsetCents: 5,
  },
};

export const MyBookView: React.FC<MyBookViewProps> = ({
  restingOrders,
  onAddRestingOrder,
  onCancelRestingOrder,
  onBumpRestingOrder,
  experienceMode = 'advanced',
  onChangeExperienceMode,
}) => {
  // Single authoritative live market feed shared across Dashboard, Simple Trade, Perpetuals & AI Agents
  const telemetry = useTelemetry();
  const [selectedTicker, setSelectedTicker] = useState<string>('KXBTC15M');
  const [orderNotice, setOrderNotice] = useState<string | null>(null);
  const cancelLockRef = useRef<Set<string>>(new Set());

  const handleGuardedCancelOrder = (orderId: string) => {
    if (cancelLockRef.current.has(orderId)) return;
    cancelLockRef.current.add(orderId);
    try {
      onCancelRestingOrder(orderId);
    } finally {
      window.setTimeout(() => {
        cancelLockRef.current.delete(orderId);
      }, 400);
    }
  };

  useEffect(() => {
    const onSelectMarket = (e: Event) => {
      const custom = e as CustomEvent<{ seriesTicker?: string }>;
      const nextSeries = custom.detail?.seriesTicker;
      if (nextSeries) {
        setSelectedTicker(nextSeries);
      }
    };
    window.addEventListener('krypt-select-market', onSelectMarket);
    return () => window.removeEventListener('krypt-select-market', onSelectMarket);
  }, []);

  const kalshiBooks = useMemo<KalshiTickerBook[]>(() => {
    return telemetry.markets.map((mkt) => {
      const meta = SERIES_META[mkt.seriesTicker] || {
        asset: mkt.symbol,
        subtitle: mkt.title || '15-Min Crypto Event Contract',
        defaultVolume24h: 0,
        edgeOffsetCents: 4,
      };
      return {
        ticker: mkt.seriesTicker,
        asset: meta.asset,
        subtitle: meta.subtitle,
        yesBid: mkt.yesBidCents,
        yesAsk: mkt.yesAskCents,
        volume24h: mkt.volume24h,
        fairValueCents: mkt.fairValueCents,
      };
    });
  }, [telemetry.markets]);

  const activeBook =
    kalshiBooks.find((b) => b.ticker === selectedTicker) || kalshiBooks[0];

  const ladderLevels = [
    activeBook.yesAsk + 8,
    activeBook.yesAsk + 6,
    activeBook.yesAsk + 4,
    activeBook.yesAsk + 2,
    activeBook.yesAsk,
    activeBook.yesBid,
    activeBook.yesBid - 2,
    activeBook.yesBid - 4,
    activeBook.yesBid - 6,
    activeBook.yesBid - 8,
  ].map((p) => Math.max(1, Math.min(99, p)));

  return (
    <section
      aria-label="Kalshi Order Book Ladder and Quick-Trade Ticket"
      data-testid="my-book-view"
      data-experience-mode={experienceMode}
      className="h-full w-full overflow-y-auto p-4 md:p-5 space-y-4"
    >
      <DataSourceVerificationBanner compact />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <BookOpen className="w-5 h-5 text-[#A855F7]" />
          <div>
            <h1 className="text-xl font-bold text-white tracking-tight">
              {experienceMode === 'beginner'
                ? 'Simple Trade · 15-Minute Crypto Up/Down'
                : experienceMode === 'medium'
                  ? 'My Book · Limit Order Ticket & Active Resting Orders'
                  : 'My Book (DOM) · 5-Level Depth Ladder & Institutional Execution'}
            </h1>
            <p
              data-testid="my-book-live-subtitle"
              className="text-xs text-[#A78BFA]"
            >
              {experienceMode === 'beginner'
                ? `${getPlainEnglishMarketTitle(activeBook.ticker)} — ${formatContractPricePlainEnglish('YES', activeBook.yesAsk)}`
                : 'Kalshi Order Book Depth Ladder (1¢ – 99¢) & resting limit order manager.'}
            </p>
          </div>
        </div>
        <AnimatePresence mode="wait">
          {orderNotice && (
            <motion.div
              key={orderNotice}
              initial={{ opacity: 0, x: 20, scale: 0.96 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: 16, scale: 0.95 }}
              transition={{ duration: 0.22, ease: 'easeOut' }}
              className="px-3 py-1.5 rounded-lg bg-[#00F59B]/15 border border-[#00F59B]/50 text-xs font-mono-num text-[#00F59B]"
            >
              ✔ {orderNotice}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Single Synchronized Trade Card (ONLY order ticket in My Book; DOM ladder lives once below) */}
      <ManualTradeTicketCard
        testIdPrefix="mybook-manual-trade"
        experienceMode={experienceMode}
        onChangeExperienceMode={onChangeExperienceMode}
        hideDomLadder={true}
        externalMarkets={telemetry.markets.map((m) => ({
          ticker: m.ticker,
          series_ticker: m.seriesTicker,
          title: m.title,
          yes_bid_cents: m.yesBidCents,
          yes_ask_cents: m.yesAskCents,
          no_bid_cents: m.noBidCents,
          no_ask_cents: m.noAskCents,
          last_price_cents: m.yesAskCents,
          volume: m.volume24h,
          volume_24h: m.volume24h,
          close_time: m.closeTime,
          status: 'active',
        }))}
        selectedSeriesOverride={selectedTicker}
        onSelectSeriesChange={(series) => {
          setSelectedTicker(series);
        }}
        onOrderQueued={(summary) => {
          onAddRestingOrder({
            id: `ord-${Date.now()}`,
            ticker: summary.market.split('-')[0] || summary.market,
            side: summary.leg.toUpperCase() as 'YES' | 'NO',
            qty: summary.count,
            limitPriceCents: summary.limit_price_cents,
            createdAt: new Date().toTimeString().slice(0, 8) + ' ET',
          });
          setOrderNotice(
            `Queued ${summary.action.toUpperCase()} ${summary.leg.toUpperCase()} ${summary.count}x ${summary.market} @ ${summary.limit_price_cents}¢`
          );
        }}
      />

      {experienceMode === 'beginner' ? (
        /* Beginner Mode: Clean synchronized ACTIVE KALSHI 15M TICKERS strip ONLY — 15-contract MANUAL ORDER TICKET completely hidden */
        <div
          data-testid="beginner-active-tickers-grid"
          className="krypt-card p-3.5 space-y-2.5"
        >
          <div className="text-[10px] uppercase tracking-[0.08em] text-[#A1A09A] font-bold">
            ACTIVE KALSHI 15M TICKERS
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
            {kalshiBooks.map((book) => {
              const isSelected = book.ticker === selectedTicker;
              const spread = Math.max(0, book.yesAsk - book.yesBid);
              return (
                <button
                  key={book.ticker}
                  type="button"
                  data-testid={`mybook-ticker-btn-${book.ticker}`}
                  data-yes-ask-cents={book.yesAsk}
                  onClick={() => {
                    setSelectedTicker(book.ticker);
                  }}
                  className={`w-full text-left p-2.5 rounded-xl border transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#10B981]/15 border-[#10B981]'
                      : 'bg-[#0D0D0C] border-[#242422] hover:border-[#10B981]/50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <strong className="font-mono-num text-xs text-white">
                      {book.ticker}
                    </strong>
                    <span className="font-mono-num text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-[#10B981]">
                      {book.yesBid}¢ / {book.yesAsk}¢
                    </span>
                  </div>
                  <div className="text-[11px] text-[#A1A09A] mt-0.5 truncate">
                    {getPlainEnglishMarketTitle(book.ticker)}
                  </div>
                  <div className="flex items-center justify-between text-[10px] font-mono-num text-[#6E6D68] mt-1.5">
                    <span>Up Chance: {book.yesAsk}%</span>
                    <span>Spread: {spread}¢</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
          {/* Left Column (3 cols): Market Selector */}
          <div className="krypt-card p-3.5 lg:col-span-3 space-y-2.5">
            <div className="text-[10px] uppercase tracking-[0.08em] text-[#6D5B97] font-bold">
              ACTIVE KALSHI 15M TICKERS
            </div>
            <div className="space-y-2">
              {kalshiBooks.map((book) => {
                const isSelected = book.ticker === selectedTicker;
                const spread = Math.max(0, book.yesAsk - book.yesBid);
                return (
                  <button
                    key={book.ticker}
                    type="button"
                    data-testid={`mybook-ticker-btn-${book.ticker}`}
                    data-yes-ask-cents={book.yesAsk}
                    onClick={() => {
                      setSelectedTicker(book.ticker);
                    }}
                    className={`w-full text-left p-2.5 rounded-xl border transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#A855F7]/20 border-[#A855F7] shadow-[0_0_16px_rgba(168,85,247,0.25)]'
                        : 'bg-[#120926]/70 border-[#8B5CF6]/22 hover:border-[#A855F7]/50'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <strong className="font-mono-num text-xs text-white">
                        {book.ticker}
                      </strong>
                      <span className="font-mono-num text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-[#00F59B]">
                        {book.yesBid}¢ / {book.yesAsk}¢
                      </span>
                    </div>
                    <div className="text-[11px] text-[#A78BFA] mt-0.5 truncate">
                      {book.subtitle}
                    </div>
                    <div className="flex items-center justify-between text-[10px] font-mono-num text-[#6D5B97] mt-1.5">
                      <span>Spread: {spread}¢</span>
                      <span>Vol: ${(book.volume24h / 1000).toFixed(1)}K</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Column (9 cols): Single Visual Depth Ladder + Resting Orders */}
          <div className="krypt-card p-3.5 lg:col-span-9 flex flex-col">
            <div className="flex items-center justify-between pb-2 border-b border-[#8B5CF6]/20">
              <div>
                <strong className="text-xs font-bold text-white uppercase tracking-wide">
                  DEPTH LADDER · {activeBook.ticker}
                </strong>
                <span className="block text-[11px] text-[#A78BFA]">
                  Model Fair Value:{' '}
                  <strong className="text-[#00F59B] font-mono-num">
                    {activeBook.fairValueCents}¢
                  </strong>
                </span>
              </div>
              <div className="font-mono-num text-xs text-[#E9D5FF]">
                Spread{' '}
                <strong className="text-[#00F59B]">
                  {Math.max(0, activeBook.yesAsk - activeBook.yesBid)}¢
                </strong>
              </div>
            </div>

            <div className="grid grid-cols-12 text-[10px] font-mono-num uppercase text-[#6D5B97] py-1.5 border-b border-[#8B5CF6]/15">
              <div className="col-span-4">YES DEPTH</div>
              <div className="col-span-2 text-center">PRICE</div>
              <div className="col-span-3 text-right">NO DEPTH</div>
              <div className="col-span-3 text-right">MY ORDERS</div>
            </div>

            <div className="divide-y divide-[#8B5CF6]/10 font-mono-num text-xs">
              {ladderLevels.map((price, idx) => {
                const isAskSide = price >= activeBook.yesAsk;
                const yesSize = isAskSide ? 25 + idx * 14 : 60 + idx * 22;
                const noSize = isAskSide ? 85 + (10 - idx) * 18 : 30 + idx * 10;
                const restingAtLevel = restingOrders.filter(
                  (o) => o.ticker === activeBook.ticker && o.limitPriceCents === price
                );

                return (
                  <div
                    key={`${price}-${idx}`}
                    className={`grid grid-cols-12 items-center py-1.5 px-1 transition-colors ${
                      restingAtLevel.length > 0
                        ? 'bg-[#A855F7]/20 border-l-2 border-[#A855F7]'
                        : ''
                    }`}
                  >
                    {/* YES green bar */}
                    <div className="col-span-4 relative flex items-center">
                      <div
                        className="h-4 rounded-r bg-[#00F59B]/20"
                        style={{ width: `${Math.min(100, yesSize / 2.4)}%` }}
                      />
                      <span className="ml-1.5 text-[11px] text-[#00F59B]">{yesSize}</span>
                    </div>

                    {/* Price Cents */}
                    <div className="col-span-2 text-center font-bold text-white">
                      {price}¢
                    </div>

                    {/* NO crimson bar */}
                    <div className="col-span-3 relative flex items-center justify-end">
                      <span className="mr-1.5 text-[11px] text-[#FF3B5C]">{noSize}</span>
                      <div
                        className="h-4 rounded-l bg-[#FF3B5C]/20"
                        style={{ width: `${Math.min(100, noSize / 2.4)}%` }}
                      />
                    </div>

                    {/* Resting user order controls */}
                    <div className="col-span-3 flex items-center justify-end gap-1 min-h-[22px]">
                      {restingAtLevel.length > 0 ? (
                        restingAtLevel.map((ord) => (
                          <div key={ord.id} className="inline-flex items-center gap-1">
                            <span className="text-[10px] px-1 rounded bg-[#A855F7] text-white font-bold">
                              {ord.qty}x
                            </span>
                            <button
                              type="button"
                              title="Bump +1¢"
                              onClick={() => onBumpRestingOrder(ord.id, 1)}
                              className="px-1 py-0.5 text-[10px] leading-tight rounded bg-[#150c2c] border border-[#00F59B]/40 text-[#00F59B] cursor-pointer"
                            >
                              +1¢
                            </button>
                            <button
                              type="button"
                              title="Cancel order"
                              onClick={() => handleGuardedCancelOrder(ord.id)}
                              className="px-1 py-0.5 text-[10px] leading-tight rounded bg-[#150c2c] border border-[#FF3B5C]/40 text-[#FF3B5C] cursor-pointer"
                            >
                              ×
                            </button>
                          </div>
                        ))
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            setOrderNotice(
                              `Reference price level ${price}¢ selected on ${activeBook.ticker}`
                            )
                          }
                          className="text-[10px] text-[#6D5B97] hover:text-[#C084FC] cursor-pointer"
                        >
                          Level {price}¢
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Active Resting Orders List */}
            <div className="mt-3 pt-2.5 border-t border-[#8B5CF6]/20 space-y-1.5 overflow-hidden">
              <div className="text-[10px] uppercase tracking-[0.08em] text-[#6D5B97] font-bold">
                YOUR RESTING LIMIT ORDERS ({restingOrders.length})
              </div>
              <div data-testid="resting-orders-list" className="space-y-1.5 relative">
                {restingOrders.map((ord) => (
                  <div
                    key={ord.id}
                    data-testid={`resting-order-item-${ord.id}`}
                    className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-[#120926]/90 border border-[#A855F7]/35 font-mono-num text-xs"
                  >
                    <div>
                      <span className="font-bold text-white">{ord.ticker}</span>{' '}
                      <span
                        className={ord.side === 'YES' ? 'text-[#00F59B]' : 'text-[#FF3B5C]'}
                      >
                        {ord.side}
                      </span>{' '}
                      <span className="text-[#E9D5FF]">
                        {ord.qty}x @ {ord.limitPriceCents}¢
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onBumpRestingOrder(ord.id, 1)}
                        className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded bg-[#150c2c] border border-[#00F59B]/40 text-[10px] text-[#00F59B] hover:border-[#00F59B] cursor-pointer"
                      >
                        <Plus className="w-2.5 h-2.5" />
                        <span>1¢</span>
                      </button>
                      <button
                        type="button"
                        data-testid={`cancel-resting-order-${ord.id}`}
                        onClick={() => handleGuardedCancelOrder(ord.id)}
                        className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded bg-[#150c2c] border border-[#FF3B5C]/40 text-[10px] text-[#FF3B5C] hover:border-[#FF3B5C] cursor-pointer"
                      >
                        <Trash2 className="w-2.5 h-2.5" />
                        <span>Cancel</span>
                      </button>
                    </div>
                  </div>
                ))}
                {restingOrders.length === 0 && (
                  <div className="py-3 text-center text-[11px] font-mono-num text-[#6D5B97] border border-dashed border-[#8B5CF6]/20 rounded-lg">
                    No resting limit orders in book. Submit an order in the ticket above to queue.
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
