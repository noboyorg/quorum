import React, { useMemo, useState } from 'react';
import { FlaskConical, Play } from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  DataSourceVerificationBanner,
  useTelemetry,
} from '../../context/TelemetryContext';
import { computeJournalBacktestMetrics } from '../../utils/telemetryHelpers';
import { useSaaS } from '../../context/SaaSContext';
import { FeatureGate } from '../DataViews';

export const BacktestView: React.FC = () => {
  const telemetry = useTelemetry();
  const { permissions } = useSaaS();
  const [strategyId, setStrategyId] = useState<string>('late_favorite_15m');
  const [lookbackDays, setLookbackDays] = useState<1 | 7 | 30>(7);
  const [startingCapital, setStartingCapital] = useState<number>(100);
  const [edgeThresholdCents, setEdgeThresholdCents] = useState<number>(3.5);
  const [runCounter, setRunCounter] = useState<number>(1);

  const result = useMemo(
    () =>
      computeJournalBacktestMetrics({
        trades: telemetry.settledTrades,
        strategyId,
        lookbackDays,
        startingCapital,
        edgeThresholdCents,
      }),
    [
      telemetry.settledTrades,
      strategyId,
      lookbackDays,
      startingCapital,
      edgeThresholdCents,
      runCounter,
    ]
  );

  return (
    <section
      aria-label="Historical Replay and Settled Journal Backtest"
      data-testid="backtest-view"
      className="h-full w-full overflow-y-auto p-4 md:p-5 space-y-4"
    >
      <DataSourceVerificationBanner compact />

      <FeatureGate
        allowed={permissions.canViewLive2sSignalsAndWhales}
        requiredTier="pro"
        title="Journal Replay & Strategy Backtest Require Pro ($29/mo)"
        description="Upgrade to Pro ($29/mo) for historical 15-minute crypto journal replay, edge threshold sensitivity curves, and My Book 5-level depth."
        ctaLabel="Upgrade to Pro ($29/mo)"
        testId="backtest-pro-gate"
      >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <FlaskConical className="w-5 h-5 text-[#A855F7]" />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold text-white tracking-tight">
                Backtest · Historical / Simulated Journal Replay
              </h1>
              <span
                data-testid="backtest-historical-badge"
                className="px-2 py-0.5 rounded bg-[#A855F7]/20 border border-[#A855F7]/50 font-mono-num text-[10px] font-bold text-[#E9D5FF]"
              >
                Historical / Simulated
              </span>
            </div>
            <p className="text-xs text-[#A78BFA]">
              Computed directly from actual settled journal rows ({result.sourceLabel}).
            </p>
          </div>
        </div>
      </div>

      {/* Control Bar */}
      <div className="krypt-card p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
        <div>
          <label className="text-[10px] uppercase tracking-wide text-[#6D5B97] block mb-1">
            Strategy Module
          </label>
          <select
            aria-label="Backtest Strategy Module"
            value={strategyId}
            onChange={(e) => setStrategyId(e.target.value)}
            className="w-full px-3 py-2 rounded-lg bg-[#080512] border border-[#A855F7]/40 text-xs text-white"
          >
            <option value="late_favorite_15m">15m Crypto Late Favorite</option>
            <option value="whale_shadow">Whale Shadow Copy</option>
            <option value="imbalance_scalper">Orderbook Imbalance Scalper</option>
            <option value="macro_momentum">Macro Momentum</option>
          </select>
        </div>

        <div>
          <label className="text-[10px] uppercase tracking-wide text-[#6D5B97] block mb-1">
            Lookback Window
          </label>
          <div className="grid grid-cols-3 gap-1.5 font-mono-num text-xs">
            {[
              { days: 1 as const, label: '24 Hours' },
              { days: 7 as const, label: '7 Days' },
              { days: 30 as const, label: '30 Days' },
            ].map((w) => (
              <button
                key={w.days}
                type="button"
                onClick={() => setLookbackDays(w.days)}
                className={`py-2 rounded-lg border cursor-pointer ${
                  lookbackDays === w.days
                    ? 'bg-[#A855F7]/25 border-[#A855F7] text-white font-bold'
                    : 'bg-[#120926] border-[#8B5CF6]/25 text-[#A78BFA]'
                }`}
              >
                {w.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="text-[10px] uppercase tracking-wide text-[#6D5B97] block mb-1">
            Starting Capital ($)
          </label>
          <input
            type="number"
            min={25}
            max={100000}
            aria-label="Starting Capital"
            value={startingCapital}
            onChange={(e) => setStartingCapital(Math.max(25, Number(e.target.value) || 100))}
            className="w-full px-3 py-2 rounded-lg bg-[#080512] border border-[#A855F7]/40 font-mono-num text-xs text-white"
          />
        </div>

        <div>
          <label className="text-[10px] uppercase tracking-wide text-[#6D5B97] flex justify-between mb-1">
            <span>Edge Threshold</span>
            <strong className="font-mono-num text-[#00F59B]">
              +{edgeThresholdCents.toFixed(1)}¢
            </strong>
          </label>
          <input
            type="range"
            min={1.0}
            max={12.0}
            step={0.5}
            aria-label="Edge Threshold"
            value={edgeThresholdCents}
            onChange={(e) => setEdgeThresholdCents(Number(e.target.value))}
            className="w-full accent-[#A855F7] cursor-pointer"
          />
        </div>

        <button
          type="button"
          data-testid="run-backtest-btn"
          onClick={() => setRunCounter((c) => c + 1)}
          className="w-full py-2.5 px-4 rounded-xl font-bold text-xs uppercase tracking-wide bg-[#00F59B]/20 border border-[#00F59B] text-[#00F59B] hover:bg-[#00F59B]/30 flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Play className="w-3.5 h-3.5" />
          <span>Run Replay</span>
        </button>
      </div>

      {/* Results KPI Strip (Computed directly from settled journal rows) */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <div className="krypt-card-hi p-3.5">
          <div className="text-[10px] uppercase text-[#6D5B97]">HISTORICAL / SIMULATED P&amp;L</div>
          <div
            data-testid="backtest-net-pnl"
            className={`font-mono-num text-xl font-bold mt-1 tabular-nums ${
              result.netPnlUsd >= 0 ? 'text-[#00F59B]' : 'text-[#FF3B5C]'
            }`}
          >
            {result.netPnlUsd >= 0 ? '+$' : '-$'}
            {Math.abs(result.netPnlUsd).toFixed(2)} ({result.netRoiPct >= 0 ? '+' : ''}
            {result.netRoiPct}%)
          </div>
        </div>

        <div className="krypt-card p-3.5">
          <div className="text-[10px] uppercase text-[#6D5B97]">MAX DRAWDOWN %</div>
          <div
            data-testid="backtest-max-drawdown"
            className="font-mono-num text-xl font-bold text-[#FF3B5C] mt-1 tabular-nums"
          >
            -{result.maxDrawdownPct.toFixed(2)}%
          </div>
        </div>

        <div className="krypt-card p-3.5">
          <div className="text-[10px] uppercase text-[#6D5B97]">SHARPE RATIO</div>
          <div
            data-testid="backtest-sharpe"
            className="font-mono-num text-xl font-bold text-[#22D3EE] mt-1 tabular-nums"
          >
            {result.sharpeRatio.toFixed(2)}
          </div>
        </div>

        <div className="krypt-card p-3.5">
          <div className="text-[10px] uppercase text-[#6D5B97]">PROFIT FACTOR</div>
          <div
            data-testid="backtest-profit-factor"
            className="font-mono-num text-xl font-bold text-white mt-1 tabular-nums"
          >
            {result.profitFactor.toFixed(2)}x
          </div>
        </div>

        <div className="krypt-card p-3.5">
          <div className="text-[10px] uppercase text-[#6D5B97]">REPLAYED TRADES</div>
          <div
            data-testid="backtest-total-trades"
            className="font-mono-num text-xl font-bold text-white mt-1 tabular-nums"
          >
            {result.totalTrades} ({result.winRatePct.toFixed(1)}% W)
          </div>
        </div>
      </div>

      {/* Comparison Equity Chart & Trade Distribution Histogram */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="krypt-card p-4 lg:col-span-8">
          <strong className="text-xs font-bold uppercase tracking-wide text-white block">
            HISTORICAL / SIMULATED EQUITY CURVE (JOURNAL REPLAY)
          </strong>
          <div className="w-full h-[260px] mt-3">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={result.points}>
                <defs>
                  <linearGradient id="btStratGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#A855F7" stopOpacity={0.45} />
                    <stop offset="100%" stopColor="#A855F7" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(139, 92, 246, 0.2)" />
                <XAxis dataKey="step" stroke="#6D5B97" tick={{ fill: '#6D5B97', fontSize: 10 }} />
                <YAxis stroke="#6D5B97" tick={{ fill: '#6D5B97', fontSize: 10 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0C071A',
                    borderColor: '#A855F7',
                    borderRadius: '8px',
                    fontSize: '11px',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="baselineEquity"
                  name="1x Unit Baseline"
                  stroke="#64748B"
                  fill="none"
                  strokeDasharray="4 4"
                  isAnimationActive={false}
                />
                <Area
                  type="monotone"
                  dataKey="strategyEquity"
                  name="Strategy Replay Equity"
                  stroke="#A855F7"
                  strokeWidth={2.4}
                  fill="url(#btStratGrad)"
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="krypt-card p-4 lg:col-span-4">
          <strong className="text-xs font-bold uppercase tracking-wide text-white block">
            SETTLED TRADE RETURN DISTRIBUTION
          </strong>
          <div className="w-full h-[260px] mt-3">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={result.distribution}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(139, 92, 246, 0.2)" />
                <XAxis
                  dataKey="bucket"
                  interval={0}
                  stroke="#6D5B97"
                  tick={{ fill: '#6D5B97', fontSize: 9 }}
                />
                <YAxis stroke="#6D5B97" tick={{ fill: '#6D5B97', fontSize: 10 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0C071A',
                    borderColor: '#A855F7',
                    borderRadius: '8px',
                    fontSize: '11px',
                  }}
                />
                <Bar dataKey="count" isAnimationActive={false}>
                  {result.distribution.map((entry, index) => (
                    <Cell
                      key={`cell-${index}`}
                      fill={entry.isPositive ? '#00F59B' : '#FF3B5C'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
      </FeatureGate>
    </section>
  );
};
