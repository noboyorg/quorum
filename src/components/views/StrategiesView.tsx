import React, { useEffect, useState } from 'react';
import { Zap } from 'lucide-react';
import { ExperienceMode, SimulationState } from '../../simulation/engine';
import { RuntimeFeatureTogglesBar } from '../ManualTradeTicketCard';
import { usePersistentDraft } from '../../lib/usePersistentDraft';
import {
  DataSourceVerificationBanner,
  useTelemetry,
} from '../../context/TelemetryContext';
import {
  CANONICAL_MIN_EDGE_CENTS,
  evaluateStrategyRowVerdict,
} from '../../utils/telemetryHelpers';

export const ACTIVE_STRATEGIES_STORAGE_KEY = 'quorum_active_strategies_count_v1';
export const ACTIVE_STRATEGIES_EVENT_NAME = 'quorum-active-strategies-updated';

interface StrategiesViewProps {
  simState: SimulationState;
  onNavigateToHub: () => void;
  experienceMode?: ExperienceMode;
}

interface StrategyModule {
  id: string;
  name: string;
  subtitle: string;
  active: boolean;
  minEdgeCents: number;
  winRatePct: number;
  tradesCount: number;
}

export const DEFAULT_STRATEGY_MODULES: StrategyModule[] = [
  {
    id: 'late-fav-15m',
    name: '15m Crypto Late Favorite',
    subtitle:
      'Targets 25¢–68¢ favorable setups in the final 6 mins of each 15m window (+3.5¢ min net edge).',
    active: true,
    minEdgeCents: CANONICAL_MIN_EDGE_CENTS,
    winRatePct: 62.9,
    tradesCount: 229,
  },
  {
    id: 'whale-shadow',
    name: 'Whale Shadow Copy',
    subtitle:
      'Mirrors institutional sweeps ≥ $5K inside the 25¢–68¢ band with Council approval (+3.5¢ min net edge).',
    active: true,
    minEdgeCents: CANONICAL_MIN_EDGE_CENTS,
    winRatePct: 60.0,
    tradesCount: 90,
  },
  {
    id: 'imbalance-scalper',
    name: 'Orderbook Imbalance Scalper',
    subtitle:
      'Captures 3:1 bid/ask depth skews on KXBTC15M & KXETH15M inside 25¢–68¢ (+3.5¢ min net edge).',
    active: true,
    minEdgeCents: CANONICAL_MIN_EDGE_CENTS,
    winRatePct: 54.0,
    tradesCount: 50,
  },
  {
    id: 'macro-momentum',
    name: 'Macro Momentum',
    subtitle:
      'Event-driven momentum bursts across 15m crypto volatility windows inside 25¢–68¢ (+3.5¢ min net edge).',
    active: false,
    minEdgeCents: CANONICAL_MIN_EDGE_CENTS,
    winRatePct: 54.5,
    tradesCount: 22,
  },
];

export const DEFAULT_ACTIVE_STRATEGIES_COUNT = DEFAULT_STRATEGY_MODULES.filter(
  (m) => m.active
).length;

export const StrategiesView: React.FC<StrategiesViewProps> = ({
  simState,
  onNavigateToHub,
  experienceMode = 'advanced',
}) => {
  const telemetry = useTelemetry();
  const [strategiesDraft, updateStrategiesDraft] = usePersistentDraft(
    'strategies-mandate-draft-v3',
    {
      searchQuery: '',
      sideFilter: 'ALL' as 'ALL' | 'YES' | 'NO',
      modules: DEFAULT_STRATEGY_MODULES,
    }
  );
  const [coinFilter, setCoinFilter] = useState<'ALL' | 'BTC' | 'ETH' | 'SOL' | 'DOGE' | 'XRP'>(
    'ALL'
  );
  const [inspectedRowJson, setInspectedRowJson] = useState<string | null>(null);

  const searchQuery = strategiesDraft.searchQuery;
  const sideFilter = strategiesDraft.sideFilter;
  const modules = strategiesDraft.modules;
  const activeModulesCount = modules.filter((m) => m.active).length;

  useEffect(() => {
    try {
      window.localStorage.setItem(ACTIVE_STRATEGIES_STORAGE_KEY, String(activeModulesCount));
      window.dispatchEvent(
        new CustomEvent(ACTIVE_STRATEGIES_EVENT_NAME, { detail: activeModulesCount })
      );
    } catch {
      /* ignore storage restrictions */
    }
  }, [activeModulesCount]);

  const setSearchQuery = (val: string) =>
    updateStrategiesDraft((prev) => ({ ...prev, searchQuery: val }));
  const setSideFilter = (val: 'ALL' | 'YES' | 'NO') =>
    updateStrategiesDraft((prev) => ({ ...prev, sideFilter: val }));

  const toggleModule = (id: string) => {
    updateStrategiesDraft((prev) => ({
      ...prev,
      modules: prev.modules.map((m) => (m.id === id ? { ...m, active: !m.active } : m)),
    }));
  };

  const updateEdgeSlider = (id: string, val: number) => {
    updateStrategiesDraft((prev) => ({
      ...prev,
      modules: prev.modules.map((m) => (m.id === id ? { ...m, minEdgeCents: val } : m)),
    }));
  };

  const rows = (simState.liveProposals ?? [])
    .map((p, i) => {
      const price = Math.min(99, Math.max(1, Math.round(p.price_cents)));
      const edgeCents = Number((p.edge_cents ?? 0).toFixed(1));
      const evalResult = evaluateStrategyRowVerdict(
        edgeCents,
        price,
        telemetry.minEdgeThresholdCents
      );
      return {
        id: `live-${i}`,
        market: p.market,
        side: (p.direction === 'DOWN' ? 'NO' : 'YES') as 'YES' | 'NO',
        qty: 1,
        price,
        pnl: edgeCents / 100,
        edgeCents,
        status: evalResult.status,
        weightedScore: evalResult.weightedScore,
        weightedScoreLabel: `${evalResult.weightedScore.toFixed(1)} / ${evalResult.maxScore.toFixed(1)}`,
      };
    })
    .filter((r) => {
      const matchesSearch = r.market.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesSide = sideFilter === 'ALL' || r.side === sideFilter;
      const matchesCoin =
        coinFilter === 'ALL' || r.market.toUpperCase().includes(coinFilter);
      return matchesSearch && matchesSide && matchesCoin;
    });

  return (
    <section
      aria-label="Strategies and Live Evaluation Journal"
      data-testid="strategies-view"
      data-experience-mode={experienceMode}
      className="h-full w-full overflow-y-auto p-4 md:p-5 space-y-4"
    >
      <DataSourceVerificationBanner compact />

      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Zap className="w-5 h-5 text-[#A855F7]" />
          <div>
            <h1 className="text-xl font-bold text-white tracking-tight">Strategies</h1>
            <p
              data-testid="strategies-header-summary"
              className="text-xs text-[#A78BFA] font-mono-num"
            >
              {activeModulesCount} ACTIVE / {modules.length} TOTAL ·{' '}
              {rows.filter((r) => r.status === 'PASS').length} PASS /{' '}
              {rows.filter((r) => r.status === 'FAIL').length} FAIL · Band 25¢–68¢ · Min Net Edge +
              {telemetry.minEdgeThresholdCents.toFixed(1)}¢ ·{' '}
              {telemetry.settledTotalTrades.toLocaleString('en-US')} settled trades
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {experienceMode !== 'beginner' && (
            <div
              data-testid="strategies-coin-filter-pills"
              className="inline-flex items-center gap-1 font-mono-num text-[10px]"
            >
              {(['ALL', 'BTC', 'ETH', 'SOL', 'DOGE', 'XRP'] as const).map((c) => (
                <button
                  key={c}
                  type="button"
                  data-testid={`strategies-coin-filter-${c}`}
                  onClick={() => setCoinFilter(c)}
                  className={`px-2 py-1 rounded border cursor-pointer ${
                    coinFilter === c
                      ? 'bg-[#00F59B]/20 border-[#00F59B] text-[#00F59B] font-bold'
                      : 'bg-[#150c2c] border-[#A855F7]/25 text-[#A78BFA]'
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
          )}
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter markets…"
            aria-label="Filter markets"
            className="px-3 py-1.5 rounded-lg bg-[#150c2c] border border-[#A855F7]/30 text-xs text-white placeholder-[#6D5B97] focus:outline-none focus:border-[#A855F7]"
          />
          {(['ALL', 'YES', 'NO'] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setSideFilter(s)}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                sideFilter === s
                  ? 'bg-[#A855F7]/25 border-[#A855F7] text-white'
                  : 'bg-[#150c2c] border-[#A855F7]/25 text-[#A78BFA]'
              }`}
            >
              {s}
            </button>
          ))}
          <button
            type="button"
            onClick={onNavigateToHub}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#A855F7]/20 border border-[#A855F7] text-white cursor-pointer"
          >
            3D Hub
          </button>
        </div>
      </div>

      {/* Progressive Runtime Feature Toggles & v3.4 Quant Matrix (`runtime_flags.json` · SHA-256 Safe) */}
      <RuntimeFeatureTogglesBar
        testIdPrefix="strategies-runtime-flag"
        experienceMode={experienceMode}
        onNavigateToHub={onNavigateToHub}
      />

      {/* Top Active Strategy Modules Row */}
      <div
        data-testid="strategies-modules-grid"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3"
      >
        {modules.map((mod) => (
          <div
            key={mod.id}
            data-testid={`strategy-module-${mod.id}`}
            data-active={mod.active ? 'true' : 'false'}
            className={`krypt-card p-3.5 flex flex-col justify-between gap-2.5 ${
              mod.active ? 'border-[#A855F7]/50' : 'opacity-75'
            }`}
          >
            <div className="space-y-2">
              <div className="flex items-start justify-between gap-2">
                <strong className="text-xs font-bold text-white leading-snug">
                  {mod.name}
                </strong>
                <button
                  type="button"
                  data-testid={`strategy-module-toggle-${mod.id}`}
                  onClick={() => toggleModule(mod.id)}
                  className={`shrink-0 px-2 py-0.5 rounded font-mono-num text-[10px] font-bold border cursor-pointer ${
                    mod.active
                      ? 'bg-[#00F59B]/15 border-[#00F59B]/50 text-[#00F59B]'
                      : 'bg-[#120926] border-[#6D5B97]/40 text-[#6D5B97]'
                  }`}
                >
                  {mod.active ? 'ACTIVE' : 'PAUSED'}
                </button>
              </div>

              <p className="text-[11px] text-[#A78BFA] leading-relaxed break-words">
                {mod.subtitle}
              </p>
            </div>

            <div>
              <label className="flex justify-between text-[10px] font-mono-num text-[#E2E8F0]">
                <span>Min Claimed Edge</span>
                <strong className="text-[#00F59B]">+{mod.minEdgeCents.toFixed(1)}¢</strong>
              </label>
              <input
                type="range"
                min={1.0}
                max={12.0}
                step={0.5}
                aria-label={`${mod.name} Min Claimed Edge`}
                value={mod.minEdgeCents}
                onChange={(e) => updateEdgeSlider(mod.id, Number(e.target.value))}
                className="w-full mt-1 accent-[#A855F7] cursor-pointer"
              />
            </div>

            <div className="flex items-center justify-between pt-1.5 border-t border-[#8B5CF6]/20 font-mono-num text-[11px]">
              <span className="text-[#6D5B97]">
                Win Rate: <strong className="text-[#00F59B]">{mod.winRatePct}%</strong>
              </span>
              <span className="text-[#6D5B97]">{mod.tradesCount} fills</span>
            </div>
          </div>
        ))}
      </div>

      {/* Live Evaluation Journal Table */}
      <div className="krypt-card p-4 overflow-x-auto space-y-3">
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="border-b border-[#8B5CF6]/25 text-[10px] uppercase tracking-[0.08em] text-[#6D5B97]">
              <th className="py-2 px-2.5 text-left">Market</th>
              <th className="py-2 px-2.5 text-left">Side</th>
              <th className="py-2 px-2.5 text-left">Status</th>
              <th className="py-2 px-2.5 text-right">Qty</th>
              <th className="py-2 px-2.5 text-right">Entry Price</th>
              {experienceMode === 'advanced' && (
                <th className="py-2 px-2.5 text-right">p_model / p_mkt</th>
              )}
              <th className="py-2 px-2.5 text-right">Claimed Edge</th>
              {experienceMode === 'advanced' && (
                <th className="py-2 px-2.5 text-right">Weighted Score</th>
              )}
              {experienceMode === 'advanced' && (
                <th className="py-2 px-2.5 text-right">JSON</th>
              )}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const pMkt = Number((row.price / 100).toFixed(2));
              const pModel = Number(
                Math.min(0.98, Math.max(0.05, (row.price + row.edgeCents) / 100)).toFixed(2)
              );
              return (
                <tr
                  key={row.id}
                  className="border-b border-[#8B5CF6]/15 hover:bg-[#8B5CF6]/10 transition-colors"
                >
                  <td className="py-2.5 px-2.5 font-medium text-white">{row.market}</td>
                  <td className="py-2.5 px-2.5">
                    <span
                      className={`font-mono-num text-[11px] font-bold ${
                        row.side === 'YES' ? 'text-[#00F59B]' : 'text-[#FF3B5C]'
                      }`}
                    >
                      {row.side}
                    </span>
                  </td>
                  <td className="py-2.5 px-2.5 font-mono-num text-[11px]">
                    <span
                      data-testid={`strategies-row-status-${row.id}`}
                      className={`px-1.5 py-0.5 rounded font-bold border ${
                        row.status === 'PASS'
                          ? 'bg-[#00F59B]/15 border-[#00F59B]/50 text-[#00F59B]'
                          : 'bg-[#FF3B5C]/15 border-[#FF3B5C]/50 text-[#FF3B5C]'
                      }`}
                    >
                      {row.status}
                    </span>
                  </td>
                  <td className="py-2.5 px-2.5 text-right font-mono-num text-white">
                    {row.qty}
                  </td>
                  <td className="py-2.5 px-2.5 text-right font-mono-num text-[#A78BFA]">
                    {row.price}¢
                  </td>
                  {experienceMode === 'advanced' && (
                    <td className="py-2.5 px-2.5 text-right font-mono-num text-[#22D3EE]">
                      {(pModel * 100).toFixed(1)}% / {(pMkt * 100).toFixed(0)}%
                    </td>
                  )}
                  <td
                    className={`py-2.5 px-2.5 text-right font-mono-num font-semibold ${
                      row.pnl >= 0 ? 'text-[#00F59B]' : 'text-[#FF3B5C]'
                    }`}
                  >
                    {`${row.pnl >= 0 ? '+' : '-'}${Math.abs(row.pnl * 100).toFixed(1)}c`}
                  </td>
                  {experienceMode === 'advanced' && (
                    <td
                      data-testid={`strategies-row-score-${row.id}`}
                      className="py-2.5 px-2.5 text-right font-mono-num text-[#E9D5FF]"
                    >
                      {row.weightedScoreLabel}
                    </td>
                  )}
                  {experienceMode === 'advanced' && (
                    <td className="py-2.5 px-2.5 text-right font-mono-num">
                      <button
                        type="button"
                        data-testid={`strategies-row-json-btn-${row.id}`}
                        onClick={() =>
                          setInspectedRowJson(
                            JSON.stringify(
                              {
                                ...row,
                                p_model: pModel,
                                p_mkt: pMkt,
                                min_edge_threshold_cents: telemetry.minEdgeThresholdCents,
                                weighted_council_score: row.weightedScore,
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
            {rows.length === 0 && (
              <tr>
                <td colSpan={9} className="py-8 text-center text-[#6D5B97]">
                  No matching market records for "{searchQuery}".
                </td>
              </tr>
            )}
          </tbody>
        </table>
        {experienceMode === 'advanced' && inspectedRowJson && (
          <div
            data-testid="strategies-inspected-row-json"
            className="p-3 rounded bg-[#0D0D0C] border border-[#22D3EE]/40 font-mono-num text-[10.5px] text-[#E2E8F0] space-y-1.5"
          >
            <div className="flex items-center justify-between">
              <span className="text-[#22D3EE] font-semibold">
                Raw Evaluation Journal JSON Inspector
              </span>
              <button
                type="button"
                onClick={() => setInspectedRowJson(null)}
                className="px-2 py-0.5 rounded bg-[#141413] border border-[#242422] text-[10px] text-[#A1A09A] hover:text-white cursor-pointer"
              >
                Close
              </button>
            </div>
            <pre className="overflow-x-auto text-[10px] leading-relaxed">
              {inspectedRowJson}
            </pre>
          </div>
        )}
      </div>
    </section>
  );
};
