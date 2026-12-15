import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Check,
  Loader2,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import type { RestingOrderItem, TerminalLogEntry } from '../simulation/engine';
import { useTelemetry, type UnifiedMarketQuote } from '../context/TelemetryContext';
import { useSaaS } from '../context/SaaSContext';
import { submitManualBotctlOrder } from '../lib/botctlClient';
import { clampIntegerInput } from '../utils/telemetryHelpers';
import {
  QUICK_BUY_MAX_QTY,
  QUICK_BUY_MIN_QTY,
  QUICK_BUY_QTY_PRESETS,
  type QuickBuyPriceMode,
  type QuickBuySide,
  buildQuickBuyCliEcho,
  buildQuickBuyTerminalLogs,
  computeQuickBuyQuote,
  resolveQuickBuyAskCents,
} from '../utils/terminalQuickBuy';
import { emitGlobalToast } from './ToastProvider';

const FALLBACK_TERMINAL_MARKETS: UnifiedMarketQuote[] = [
  {
    symbol: 'BTC',
    seriesTicker: 'KXBTC15M',
    ticker: 'KXBTC15M-LIVE',
    title: 'Bitcoin 15m Up/Down',
    yesBidCents: 58,
    yesAskCents: 60,
    noBidCents: 38,
    noAskCents: 40,
    fairValueCents: 64,
    feeCents: 2,
    edgeCents: 2.3,
    volume24h: 18420,
    closeTime: '',
    spotUsd: null,
    strikeUsd: null,
    distancePct: null,
  },
  {
    symbol: 'ETH',
    seriesTicker: 'KXETH15M',
    ticker: 'KXETH15M-LIVE',
    title: 'Ethereum 15m Up/Down',
    yesBidCents: 54,
    yesAskCents: 56,
    noBidCents: 42,
    noAskCents: 44,
    fairValueCents: 61,
    feeCents: 2,
    edgeCents: 3.1,
    volume24h: 12100,
    closeTime: '',
    spotUsd: null,
    strikeUsd: null,
    distancePct: null,
  },
  {
    symbol: 'SOL',
    seriesTicker: 'KXSOL15M',
    ticker: 'KXSOL15M-LIVE',
    title: 'Solana 15m Up/Down',
    yesBidCents: 50,
    yesAskCents: 52,
    noBidCents: 46,
    noAskCents: 48,
    fairValueCents: 56,
    feeCents: 2,
    edgeCents: 2.2,
    volume24h: 8940,
    closeTime: '',
    spotUsd: null,
    strikeUsd: null,
    distancePct: null,
  },
  {
    symbol: 'DOGE',
    seriesTicker: 'KXDOGE15M',
    ticker: 'KXDOGE15M-LIVE',
    title: 'Dogecoin 15m Up/Down',
    yesBidCents: 46,
    yesAskCents: 48,
    noBidCents: 50,
    noAskCents: 52,
    fairValueCents: 52,
    feeCents: 2,
    edgeCents: 2.1,
    volume24h: 5320,
    closeTime: '',
    spotUsd: null,
    strikeUsd: null,
    distancePct: null,
  },
  {
    symbol: 'XRP',
    seriesTicker: 'KXXRP15M',
    ticker: 'KXXRP15M-LIVE',
    title: 'XRP 15m Up/Down',
    yesBidCents: 49,
    yesAskCents: 51,
    noBidCents: 47,
    noAskCents: 49,
    fairValueCents: 55,
    feeCents: 2,
    edgeCents: 2.2,
    volume24h: 4180,
    closeTime: '',
    spotUsd: null,
    strikeUsd: null,
    distancePct: null,
  },
];

interface RecentQuickBuyFill {
  id: string;
  ts: string;
  symbol: string;
  side: QuickBuySide;
  qty: number;
  priceCents: number;
  totalCostUsd: number;
  mode: 'paper' | 'live';
}

export interface TerminalQuickBuyWidgetProps {
  onAddRestingOrder: (order: RestingOrderItem) => void;
  onAppendTerminalLogs: (entries: TerminalLogEntry[]) => void;
  onCommandSubmitted?: () => void;
}

export const TerminalQuickBuyWidget: React.FC<TerminalQuickBuyWidgetProps> = ({
  onAddRestingOrder,
  onAppendTerminalLogs,
  onCommandSubmitted,
}) => {
  const telemetry = useTelemetry();
  const { user, permissions, openPricingModal, logManualOrderToFirestore } = useSaaS();

  const markets = useMemo(
    () => (telemetry.markets.length > 0 ? telemetry.markets : FALLBACK_TERMINAL_MARKETS),
    [telemetry.markets]
  );

  const [selectedSeries, setSelectedSeries] = useState<string>('KXBTC15M');
  const [previewSide, setPreviewSide] = useState<QuickBuySide>('YES');
  const [priceMode, setPriceMode] = useState<QuickBuyPriceMode>('market');
  const [customLimitCents, setCustomLimitCents] = useState<number>(58);
  const [qty, setQty] = useState<number>(1);
  const [submittingSide, setSubmittingSide] = useState<QuickBuySide | null>(null);
  const [statusMessage, setStatusMessage] = useState<{
    kind: 'success' | 'error';
    text: string;
  } | null>(null);
  const [recentFills, setRecentFills] = useState<RecentQuickBuyFill[]>([]);

  const submitLockRef = useRef(false);
  const lastTapMsRef = useRef(0);

  const activeMarket = useMemo(() => {
    return (
      markets.find((m) => m.seriesTicker === selectedSeries) ||
      markets[0] ||
      FALLBACK_TERMINAL_MARKETS[0]
    );
  }, [markets, selectedSeries]);

  const asks = useMemo(
    () => resolveQuickBuyAskCents(activeMarket.yesAskCents, activeMarket.noAskCents),
    [activeMarket.yesAskCents, activeMarket.noAskCents]
  );

  const yesQuote = useMemo(
    () =>
      computeQuickBuyQuote({
        side: 'YES',
        yesAskCents: asks.yesAskCents,
        noAskCents: asks.noAskCents,
        priceMode,
        customLimitCents,
        qty,
        cashUsd: telemetry.cashUsd,
        stopFloorUsd: telemetry.stopFloorUsd,
      }),
    [asks.yesAskCents, asks.noAskCents, priceMode, customLimitCents, qty, telemetry.cashUsd, telemetry.stopFloorUsd]
  );

  const noQuote = useMemo(
    () =>
      computeQuickBuyQuote({
        side: 'NO',
        yesAskCents: asks.yesAskCents,
        noAskCents: asks.noAskCents,
        priceMode,
        customLimitCents,
        qty,
        cashUsd: telemetry.cashUsd,
        stopFloorUsd: telemetry.stopFloorUsd,
      }),
    [asks.yesAskCents, asks.noAskCents, priceMode, customLimitCents, qty, telemetry.cashUsd, telemetry.stopFloorUsd]
  );

  const activeQuote = previewSide === 'NO' ? noQuote : yesQuote;

  const cliPreview = useMemo(
    () =>
      buildQuickBuyCliEcho({
        ticker: activeMarket.ticker,
        side: activeQuote.side,
        qty: activeQuote.qty,
        priceCents: activeQuote.priceCents,
      }),
    [activeMarket.ticker, activeQuote.side, activeQuote.qty, activeQuote.priceCents]
  );

  const handleSelectSeries = (seriesTicker: string) => {
    setSelectedSeries(seriesTicker);
    setStatusMessage(null);
    const nextMkt = markets.find((m) => m.seriesTicker === seriesTicker);
    if (nextMkt && priceMode === 'limit') {
      const nextAsks = resolveQuickBuyAskCents(nextMkt.yesAskCents, nextMkt.noAskCents);
      setCustomLimitCents(previewSide === 'NO' ? nextAsks.noAskCents : nextAsks.yesAskCents);
    }
  };

  const handleTogglePriceMode = (nextMode: QuickBuyPriceMode) => {
    setPriceMode(nextMode);
    if (nextMode === 'limit') {
      setCustomLimitCents(previewSide === 'NO' ? asks.noAskCents : asks.yesAskCents);
    }
  };

  const handleQuickBuy = async (side: QuickBuySide) => {
    const nowMs = Date.now();
    if (submitLockRef.current || nowMs - lastTapMsRef.current < 260) {
      return;
    }

    setPreviewSide(side);
    const quote = side === 'NO' ? noQuote : yesQuote;
    const now = new Date();
    const ts =
      now.toTimeString().slice(0, 8) + '.' + String(now.getMilliseconds()).padStart(3, '0');
    const idPrefix = `qb-${nowMs}`;

    if (telemetry.executionHalted) {
      const reason =
        telemetry.executionHaltReason ||
        'Quick Buy blocked: Trading is paused or Kill Switch is active.';
      setStatusMessage({ kind: 'error', text: reason });
      onAppendTerminalLogs(
        buildQuickBuyTerminalLogs({
          idPrefix,
          ts,
          mode: telemetry.kalshiVerified ? 'live' : 'paper',
          ticker: activeMarket.ticker,
          side,
          qty: quote.qty,
          priceCents: quote.priceCents,
          error: reason,
        })
      );
      return;
    }

    if (!quote.canAfford) {
      const reason =
        quote.affordabilityReason ||
        `Order blocked by $${telemetry.stopFloorUsd.toFixed(2)} Hard Risk Guard.`;
      setStatusMessage({ kind: 'error', text: reason });
      onAppendTerminalLogs(
        buildQuickBuyTerminalLogs({
          idPrefix,
          ts,
          mode: telemetry.kalshiVerified ? 'live' : 'paper',
          ticker: activeMarket.ticker,
          side,
          qty: quote.qty,
          priceCents: quote.priceCents,
          error: reason,
        })
      );
      emitGlobalToast({
        kind: 'warning',
        title: 'Quick Buy Blocked',
        message: reason,
      });
      return;
    }

    if (telemetry.kalshiVerified && !permissions.canExecuteManualAndAutoOrders) {
      openPricingModal(
        'Upgrade to Quant ($99/mo) or Desk ($299/mo) to execute live 1-click Kalshi orders.'
      );
      return;
    }

    submitLockRef.current = true;
    lastTapMsRef.current = nowMs;
    setSubmittingSide(side);
    setStatusMessage(null);

    try {
      if (!telemetry.kalshiVerified) {
        const ledgerRes = telemetry.executeLedgerBuy({
          ticker: activeMarket.ticker,
          side,
          priceCents: quote.priceCents,
          qty: quote.qty,
          sourceLabel: 'Terminal Quick Buy',
        });

        if (!ledgerRes.ok) {
          const errText =
            ledgerRes.error ||
            'Order blocked by the $0.50 Hard Risk Guard or insufficient paper cash.';
          setStatusMessage({ kind: 'error', text: errText });
          onAppendTerminalLogs(
            buildQuickBuyTerminalLogs({
              idPrefix,
              ts,
              mode: 'paper',
              ticker: activeMarket.ticker,
              side,
              qty: quote.qty,
              priceCents: quote.priceCents,
              error: errText,
            })
          );
          return;
        }

        onAddRestingOrder({
          id: `qb-ord-${nowMs}`,
          ticker: activeMarket.ticker,
          side,
          qty: quote.qty,
          limitPriceCents: quote.priceCents,
          createdAt: `${now.toTimeString().slice(0, 8)} ET`,
        });

        onAppendTerminalLogs(
          buildQuickBuyTerminalLogs({
            idPrefix,
            ts,
            mode: 'paper',
            ticker: activeMarket.ticker,
            side,
            qty: quote.qty,
            priceCents: quote.priceCents,
            totalCostUsd: ledgerRes.cost.totalCostUsd,
            entryFeeUsd: ledgerRes.cost.entryFeeUsd,
            remainingCashUsd: ledgerRes.nextState.cashUsd,
          })
        );

        const fillSummary = `Filled ${quote.qty}x ${side} ${activeMarket.symbol} @ ${quote.priceCents}¢ · Cost $${ledgerRes.cost.totalCostUsd.toFixed(2)} (Cash $${ledgerRes.nextState.cashUsd.toFixed(2)})`;
        setStatusMessage({ kind: 'success', text: fillSummary });
        setRecentFills((prev) => [
          {
            id: idPrefix,
            ts: now.toTimeString().slice(0, 8),
            symbol: activeMarket.symbol,
            side,
            qty: quote.qty,
            priceCents: quote.priceCents,
            totalCostUsd: ledgerRes.cost.totalCostUsd,
            mode: 'paper',
          },
          ...prev.slice(0, 2),
        ]);
        emitGlobalToast({
          kind: 'success',
          title: `Quick Buy ${side} Filled (Paper)`,
          message: fillSummary,
          durationMs: 3200,
        });
        onCommandSubmitted?.();
        return;
      }

      const leg = side === 'NO' ? 'no' : 'yes';
      const liveRes = await submitManualBotctlOrder({
        uid: user?.id || 'usr_owner_negri_v14',
        action: 'buy',
        market: activeMarket.ticker,
        leg,
        limit_price_cents: quote.priceCents,
        count: quote.qty,
      });

      if (!liveRes.ok) {
        const errText =
          liveRes.error ||
          liveRes.message ||
          'Order rejected by execution router or idempotency guard.';
        setStatusMessage({ kind: 'error', text: errText });
        onAppendTerminalLogs(
          buildQuickBuyTerminalLogs({
            idPrefix,
            ts,
            mode: 'live',
            ticker: activeMarket.ticker,
            side,
            qty: quote.qty,
            priceCents: quote.priceCents,
            error: errText,
          })
        );
        return;
      }

      const cmdId = liveRes?.queued?.id ?? liveRes?.clientRequestId ?? `cmd-${nowMs}`;
      onAddRestingOrder({
        id: `qb-live-${nowMs}`,
        ticker: activeMarket.ticker,
        side,
        qty: quote.qty,
        limitPriceCents: quote.priceCents,
        createdAt: `${now.toTimeString().slice(0, 8)} ET`,
      });
      onAppendTerminalLogs(
        buildQuickBuyTerminalLogs({
          idPrefix,
          ts,
          mode: 'live',
          ticker: activeMarket.ticker,
          side,
          qty: quote.qty,
          priceCents: quote.priceCents,
          totalCostUsd: quote.totalCostUsd,
          entryFeeUsd: quote.entryFeeUsd,
          cmdId,
        })
      );
      void logManualOrderToFirestore({
        ticker: activeMarket.ticker,
        side: leg,
        action: 'buy',
        count: quote.qty,
        limitPriceCents: quote.priceCents,
      });

      const liveSummary = `Queued live ${quote.qty}x ${side} ${activeMarket.symbol} @ ${quote.priceCents}¢ (${cmdId})`;
      setStatusMessage({ kind: 'success', text: liveSummary });
      setRecentFills((prev) => [
        {
          id: idPrefix,
          ts: now.toTimeString().slice(0, 8),
          symbol: activeMarket.symbol,
          side,
          qty: quote.qty,
          priceCents: quote.priceCents,
          totalCostUsd: quote.totalCostUsd,
          mode: 'live',
        },
        ...prev.slice(0, 2),
      ]);
      emitGlobalToast({
        kind: 'success',
        title: `Live Quick Buy ${side} Queued`,
        message: liveSummary,
        durationMs: 3600,
      });
      onCommandSubmitted?.();
    } catch (err) {
      const errText = err instanceof Error ? err.message : 'Quick buy execution failed.';
      setStatusMessage({ kind: 'error', text: errText });
      onAppendTerminalLogs(
        buildQuickBuyTerminalLogs({
          idPrefix,
          ts,
          mode: telemetry.kalshiVerified ? 'live' : 'paper',
          ticker: activeMarket.ticker,
          side,
          qty: quote.qty,
          priceCents: quote.priceCents,
          error: errText,
        })
      );
    } finally {
      submitLockRef.current = false;
      setSubmittingSide(null);
    }
  };

  return (
    <aside
      aria-label="Terminal Quick-Buy Order Ticket"
      data-testid="terminal-quick-buy-widget"
      className="krypt-card p-4 flex flex-col gap-3.5 bg-[var(--bg-card)] border border-[var(--border-hairline)] shrink-0"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-[var(--border-hairline)]">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <Zap className="w-4 h-4 text-[var(--accent-money)] shrink-0" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-[var(--text-primary)] tracking-tight whitespace-nowrap">
              Quick Buy
            </h2>
          </div>
          <p className="text-[11px] text-[var(--text-secondary)] mt-0.5 font-mono-num tabular-nums">
            <span>{telemetry.kalshiVerified ? 'Live Kalshi' : 'Paper Sim'}</span>
            <span aria-hidden="true"> · </span>
            <span>Cash ${telemetry.cashUsd.toFixed(2)}</span>
            <span aria-hidden="true"> · </span>
            <span>Floor ${telemetry.stopFloorUsd.toFixed(2)}</span>
          </p>
        </div>
        <span
          className="text-[11px] font-mono-num tabular-nums text-[var(--text-secondary)] shrink-0 whitespace-nowrap"
          title="Current account equity"
        >
          Eq ${telemetry.equityUsd.toFixed(2)}
        </span>
      </div>

      {/* Market Selector (5 live 15m crypto series) */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
          <span>15m Market</span>
          <span className="font-mono-num tabular-nums text-[var(--text-primary)] font-medium">
            {activeMarket.ticker}
          </span>
        </div>
        <div
          role="group"
          aria-label="Select 15-minute market"
          className="grid grid-cols-5 gap-1 p-1 rounded-lg bg-[var(--bg-input)] border border-[var(--border-hairline)]"
        >
          {markets.slice(0, 5).map((mkt) => {
            const selected = mkt.seriesTicker === activeMarket.seriesTicker;
            const pair = resolveQuickBuyAskCents(mkt.yesAskCents, mkt.noAskCents);
            return (
              <button
                key={mkt.seriesTicker}
                type="button"
                aria-pressed={selected}
                data-testid={`terminal-qb-market-${mkt.symbol.toLowerCase()}`}
                onClick={() => handleSelectSeries(mkt.seriesTicker)}
                className={`py-1.5 px-1 rounded-md text-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-money)] ${
                  selected
                    ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-semibold border border-[var(--border-hairline)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent'
                }`}
              >
                <div className="text-[11px] leading-tight whitespace-nowrap">{mkt.symbol}</div>
                <div className="text-[10px] font-mono-num tabular-nums text-[var(--accent-money)] mt-0.5">
                  {pair.yesAskCents}¢
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Execution Price Mode & Limit Control */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] text-[var(--text-secondary)]">Order Price</span>
          <div
            role="group"
            aria-label="Price mode"
            className="inline-flex items-center p-0.5 rounded-md bg-[var(--bg-input)] border border-[var(--border-hairline)] text-[11px]"
          >
            <button
              type="button"
              aria-pressed={priceMode === 'market'}
              data-testid="terminal-qb-mode-market"
              onClick={() => handleTogglePriceMode('market')}
              className={`px-2.5 py-1 rounded transition-colors cursor-pointer whitespace-nowrap ${
                priceMode === 'market'
                  ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-semibold'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              Live Ask
            </button>
            <button
              type="button"
              aria-pressed={priceMode === 'limit'}
              data-testid="terminal-qb-mode-limit"
              onClick={() => handleTogglePriceMode('limit')}
              className={`px-2.5 py-1 rounded transition-colors cursor-pointer whitespace-nowrap ${
                priceMode === 'limit'
                  ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-semibold'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              Limit
            </button>
          </div>
        </div>

        {priceMode === 'limit' ? (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              aria-label="Decrease limit price by 1 cent"
              data-testid="terminal-qb-price-dec"
              onClick={() =>
                setCustomLimitCents((prev) => clampIntegerInput(prev - 1, 1, 99, 50))
              }
              className="h-9 w-9 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-input)] text-[var(--text-primary)] font-mono-num text-sm font-semibold hover:bg-[var(--bg-elevated)] transition-colors cursor-pointer shrink-0"
            >
              −
            </button>
            <div className="flex-1 flex items-center justify-between px-3 h-9 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-input)] focus-within:border-[var(--accent-money)]">
              <label htmlFor="terminal-qb-limit-input" className="text-[11px] text-[var(--text-secondary)]">
                Limit
              </label>
              <div className="flex items-center gap-1">
                <input
                  id="terminal-qb-limit-input"
                  data-testid="terminal-qb-limit-input"
                  type="number"
                  min={1}
                  max={99}
                  step={1}
                  value={customLimitCents}
                  onChange={(e) =>
                    setCustomLimitCents(clampIntegerInput(e.target.value, 1, 99, customLimitCents))
                  }
                  className="w-14 bg-transparent text-right font-mono-num tabular-nums text-xs font-semibold text-[var(--text-primary)] focus:outline-none"
                />
                <span className="font-mono-num text-xs text-[var(--text-secondary)]">¢</span>
              </div>
            </div>
            <button
              type="button"
              aria-label="Increase limit price by 1 cent"
              data-testid="terminal-qb-price-inc"
              onClick={() =>
                setCustomLimitCents((prev) => clampIntegerInput(prev + 1, 1, 99, 50))
              }
              className="h-9 w-9 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-input)] text-[var(--text-primary)] font-mono-num text-sm font-semibold hover:bg-[var(--bg-elevated)] transition-colors cursor-pointer shrink-0"
            >
              +
            </button>
          </div>
        ) : (
          <div className="flex items-center justify-between text-[11px] font-mono-num tabular-nums px-2.5 py-1.5 rounded-md bg-[var(--bg-input)] border border-[var(--border-hairline)]">
            <span className="text-[var(--text-secondary)]">
              YES Ask <strong className="text-[var(--accent-money)]">{asks.yesAskCents}¢</strong>
            </span>
            <span className="text-[var(--text-muted)]" aria-hidden="true">
              /
            </span>
            <span className="text-[var(--text-secondary)]">
              NO Ask <strong className="text-[var(--accent-loss)]">{asks.noAskCents}¢</strong>
            </span>
            <span className="text-[var(--text-muted)]" aria-hidden="true">
              ·
            </span>
            <span className="text-[var(--text-secondary)]">
              Fair {Math.round(activeMarket.fairValueCents)}¢
            </span>
          </div>
        )}
      </div>

      {/* Quantity Presets + Input */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[11px]">
          <label htmlFor="terminal-qb-qty-input" className="text-[var(--text-secondary)]">
            Contracts (1–25)
          </label>
          <span className="font-mono-num tabular-nums text-[var(--text-secondary)]">
            {activeQuote.inSafePriceBand ? '25¢–68¢ band' : 'Outside 25¢–68¢ band'}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <div className="grid grid-cols-4 gap-1 flex-1">
            {QUICK_BUY_QTY_PRESETS.map((preset) => {
              const isSelected = qty === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  aria-pressed={isSelected}
                  data-testid={`terminal-qb-qty-${preset}`}
                  onClick={() => setQty(preset)}
                  className={`h-9 rounded-md border font-mono-num tabular-nums text-xs transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[var(--bg-elevated)] border-[var(--text-primary)]/40 text-[var(--text-primary)] font-semibold'
                      : 'bg-[var(--bg-input)] border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {preset}x
                </button>
              );
            })}
          </div>

          <div className="flex items-center h-9 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-input)] focus-within:border-[var(--accent-money)] px-1.5 gap-1 shrink-0">
            <button
              type="button"
              aria-label="Decrease contract quantity"
              data-testid="terminal-qb-qty-dec"
              onClick={() =>
                setQty((prev) =>
                  clampIntegerInput(prev - 1, QUICK_BUY_MIN_QTY, QUICK_BUY_MAX_QTY, 1)
                )
              }
              className="w-6 h-6 rounded text-xs font-mono-num text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              −
            </button>
            <input
              id="terminal-qb-qty-input"
              data-testid="terminal-qb-qty-input"
              type="number"
              min={QUICK_BUY_MIN_QTY}
              max={QUICK_BUY_MAX_QTY}
              step={1}
              value={qty}
              onChange={(e) =>
                setQty(
                  clampIntegerInput(e.target.value, QUICK_BUY_MIN_QTY, QUICK_BUY_MAX_QTY, 1)
                )
              }
              className="w-9 bg-transparent text-center font-mono-num tabular-nums text-xs font-semibold text-[var(--text-primary)] focus:outline-none"
            />
            <button
              type="button"
              aria-label="Increase contract quantity"
              data-testid="terminal-qb-qty-inc"
              onClick={() =>
                setQty((prev) =>
                  clampIntegerInput(prev + 1, QUICK_BUY_MIN_QTY, QUICK_BUY_MAX_QTY, 1)
                )
              }
              className="w-6 h-6 rounded text-xs font-mono-num text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              +
            </button>
          </div>
        </div>
      </div>

      {/* Live Cost & Payout Breakdown */}
      <div
        data-testid="terminal-qb-summary"
        className="pt-2.5 border-t border-[var(--border-hairline)] space-y-1.5 font-mono-num tabular-nums text-[11px]"
      >
        <div className="flex items-center justify-between text-[var(--text-secondary)]">
          <span>
            Preview ({activeQuote.side} · {activeQuote.qty}x @ {activeQuote.priceCents}¢)
          </span>
          <span className="text-[var(--text-primary)]">
            ${activeQuote.contractCostUsd.toFixed(2)} + ${activeQuote.entryFeeUsd.toFixed(2)} fee
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-[var(--text-secondary)]">Total Outlay</span>
          <span className="font-semibold text-[var(--text-primary)]">
            ${activeQuote.totalCostUsd.toFixed(2)}
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-[var(--text-secondary)]">If Win ($1.00)</span>
          <span className="font-semibold text-[var(--accent-money)]">
            +${activeQuote.netProfitIfWinUsd.toFixed(2)} (${activeQuote.maxPayoutUsd.toFixed(2)} payout)
          </span>
        </div>
      </div>

      {/* Hard Risk Guard / Execution Halt Notice */}
      {telemetry.executionHalted ? (
        <div
          role="alert"
          data-testid="terminal-qb-halted-warning"
          className="flex items-start gap-2 px-2.5 py-2 rounded-md border border-[#EF4444]/40 bg-[#EF4444]/10 text-[11px] text-[#EF4444] leading-snug"
        >
          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{telemetry.executionHaltReason}</span>
        </div>
      ) : !activeQuote.canAfford ? (
        <div
          role="alert"
          data-testid="terminal-qb-guard-warning"
          className="flex items-start gap-2 px-2.5 py-2 rounded-md border border-[#EF4444]/40 bg-[#EF4444]/10 text-[11px] text-[#EF4444] leading-snug"
        >
          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{activeQuote.affordabilityReason}</span>
        </div>
      ) : (
        <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)] font-mono-num tabular-nums">
          <span className="inline-flex items-center gap-1 text-[var(--accent-money)]">
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Floor guard OK</span>
          </span>
          <span>Post-trade cash ${activeQuote.postTradeCashUsd.toFixed(2)}</span>
        </div>
      )}

      {/* Dual 1-Click Instant Buy Actions */}
      <div className="grid grid-cols-2 gap-2 pt-0.5">
        <button
          type="button"
          data-testid="terminal-qb-buy-yes-btn"
          disabled={submittingSide !== null || telemetry.executionHalted}
          title={telemetry.executionHaltReason || undefined}
          onMouseEnter={() => setPreviewSide('YES')}
          onFocus={() => setPreviewSide('YES')}
          onClick={() => void handleQuickBuy('YES')}
          className={`h-11 px-3 rounded-lg border font-semibold text-xs inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981] ${
            yesQuote.canAfford && !telemetry.executionHalted
              ? 'bg-[#10B981] border-[#10B981] text-[#052E16] hover:bg-[#34D399]'
              : 'bg-[#10B981]/10 border-[#10B981]/35 text-[#10B981]/75 hover:bg-[#10B981]/15'
          }`}
        >
          {submittingSide === 'YES' ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <ArrowUpRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          )}
          <span className="font-mono-num tabular-nums">
            {telemetry.executionHalted ? 'Halted' : `Buy YES · ${yesQuote.priceCents}¢`}
          </span>
        </button>

        <button
          type="button"
          data-testid="terminal-qb-buy-no-btn"
          disabled={submittingSide !== null || telemetry.executionHalted}
          title={telemetry.executionHaltReason || undefined}
          onMouseEnter={() => setPreviewSide('NO')}
          onFocus={() => setPreviewSide('NO')}
          onClick={() => void handleQuickBuy('NO')}
          className={`h-11 px-3 rounded-lg border font-semibold text-xs inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EF4444] ${
            noQuote.canAfford && !telemetry.executionHalted
              ? 'bg-[#EF4444]/15 border-[#EF4444]/60 text-[#F87171] hover:bg-[#EF4444]/25'
              : 'bg-[#EF4444]/5 border-[#EF4444]/25 text-[#EF4444]/65 hover:bg-[#EF4444]/10'
          }`}
        >
          {submittingSide === 'NO' ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <ArrowDownRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          )}
          <span className="font-mono-num tabular-nums">
            {telemetry.executionHalted ? 'Halted' : `Buy NO · ${noQuote.priceCents}¢`}
          </span>
        </button>
      </div>

      {/* CLI Equivalent Preview */}
      <div className="text-[10.5px] font-mono-num text-[var(--text-muted)] truncate" title={cliPreview}>
        CLI: <span className="text-[var(--text-secondary)]">{cliPreview}</span>
      </div>

      {/* Inline Execution Status Feedback */}
      {statusMessage && (
        <div
          role={statusMessage.kind === 'error' ? 'alert' : 'status'}
          data-testid="terminal-qb-status"
          className={`flex items-start gap-2 px-2.5 py-2 rounded-md border text-[11px] font-mono-num leading-snug ${
            statusMessage.kind === 'error'
              ? 'bg-[#EF4444]/10 border-[#EF4444]/40 text-[#EF4444]'
              : 'bg-[#10B981]/10 border-[#10B981]/40 text-[var(--accent-money)]'
          }`}
        >
          {statusMessage.kind === 'success' ? (
            <Check className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
          ) : (
            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
          )}
          <span>{statusMessage.text}</span>
        </div>
      )}

      {/* Compact Recent Quick Buys */}
      {recentFills.length > 0 && (
        <div
          data-testid="terminal-qb-recent-fills"
          className="pt-2.5 border-t border-[var(--border-hairline)] space-y-1.5"
        >
          <div className="text-[10.5px] font-medium text-[var(--text-secondary)]">
            Recent Quick Buys
          </div>
          <div className="space-y-1 font-mono-num tabular-nums text-[11px]">
            {recentFills.map((fill) => (
              <div
                key={fill.id}
                className="flex items-center justify-between gap-2 text-[var(--text-secondary)]"
              >
                <span className="truncate">
                  <span
                    className={
                      fill.side === 'YES'
                        ? 'text-[var(--accent-money)] font-semibold'
                        : 'text-[var(--accent-loss)] font-semibold'
                    }
                  >
                    {fill.side}
                  </span>{' '}
                  {fill.qty}x {fill.symbol} @ {fill.priceCents}¢
                </span>
                <span className="shrink-0 text-[var(--text-primary)]">
                  ${fill.totalCostUsd.toFixed(2)} · {fill.ts}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </aside>
  );
};
