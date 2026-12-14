import React, { useState } from 'react';
import {
  KNOWN_APPLICATION_VIEWS,
  SimulationState,
} from '../simulation/engine';

interface SecondaryViewProps {
  viewName: string;
  simState: SimulationState;
  onNavigateToHub: () => void;
  onSelectView?: (view: string) => void;
}

export const SecondaryView: React.FC<SecondaryViewProps> = ({
  viewName,
  simState,
  onNavigateToHub,
  onSelectView,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [sideFilter, setSideFilter] = useState<'ALL' | 'YES' | 'NO'>('ALL');
  const isUnknownRoute = !KNOWN_APPLICATION_VIEWS.includes(viewName);

  const matchingRoutes = KNOWN_APPLICATION_VIEWS.filter((v) =>
    v.toLowerCase().includes(searchQuery.trim().toLowerCase())
  ).slice(0, 8);

  const rows = (simState.liveProposals ?? [])
    .map((p, i) => ({
      id: `live-${i}`,
      market: p.market,
      side: (p.direction === 'DOWN' ? 'NO' : 'YES') as 'YES' | 'NO',
      qty: 1,
      price: Math.round(p.price_cents),
      pnl: p.edge_cents / 100,
      status: p.decision,
    }))
    .filter((r) => {
      const matchesSearch = r.market
        .toLowerCase()
        .includes(searchQuery.toLowerCase());
      const matchesSide = sideFilter === 'ALL' || r.side === sideFilter;
      return matchesSearch && matchesSide;
    });

  return (
    <section
      data-testid={isUnknownRoute ? 'custom-404-not-found-view' : 'secondary-view'}
      className="h-full w-full overflow-y-auto p-4 md:p-6 space-y-4 max-w-full bg-[#0D0D0C]"
    >
      {isUnknownRoute && (
        <div
          role="alert"
          data-testid="custom-404-banner"
          className="krypt-card p-5 border border-[#EF4444]/45 bg-[#141413] space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-2 px-2 py-0.5 rounded bg-[#EF4444]/10 border border-[#EF4444]/35 font-mono-num text-[10px] font-semibold text-[#EF4444]">
                HTTP 404 · Route not found
              </div>
              <h1 className="text-lg font-semibold text-[#F5F5F3] tracking-tight mt-1.5">
                View &ldquo;{viewName}&rdquo; does not exist
              </h1>
              <p className="text-xs text-[#A1A09A] mt-0.5">
                The requested route could not be resolved. Use the filter below or return to the main dashboard.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="custom-404-return-dashboard-btn"
                onClick={() =>
                  onSelectView ? onSelectView('Dashboard') : onNavigateToHub()
                }
                className="px-4 py-2 rounded bg-[#10B981] text-[#0D0D0C] font-semibold text-xs hover:bg-[#059669] transition-colors cursor-pointer"
              >
                Return to Dashboard
              </button>
              <button
                type="button"
                data-testid="custom-404-open-hub-btn"
                onClick={onNavigateToHub}
                className="px-3 py-2 rounded bg-[#1C1C1A] border border-[#242422] text-xs font-medium text-[#F5F5F3] hover:border-[#A1A09A] transition-colors cursor-pointer"
              >
                Agent Hub (3D)
              </button>
            </div>
          </div>

          {onSelectView && (
            <div className="pt-3 border-t border-[#242422] space-y-2">
              <div className="text-[11px] font-mono-num text-[#A1A09A]">
                Verified terminal views ({matchingRoutes.length}):
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {matchingRoutes.map((route) => (
                  <button
                    key={route}
                    type="button"
                    data-testid={`custom-404-jump-${route.toLowerCase().replace(/\s+/g, '-')}`}
                    onClick={() => onSelectView(route)}
                    className="px-2.5 py-1 rounded bg-[#0D0D0C] border border-[#242422] text-xs text-[#F5F5F3] hover:border-[#10B981] hover:text-[#10B981] transition-colors cursor-pointer"
                  >
                    {route}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-[#F5F5F3] tracking-tight">
            {isUnknownRoute ? 'Live market proposals' : viewName}
          </h2>
          <p className="text-xs text-[#A1A09A] font-mono-num tabular-nums">
            Journal ledger · {simState.signalsScanned.toLocaleString('en-US')} evaluations ·{' '}
            {simState.ordersToday.toLocaleString('en-US')} executed decisions
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="search"
            data-testid="custom-404-search-input"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search views or markets…"
            aria-label="Filter markets or views"
            className="px-3 py-1.5 rounded bg-[#141413] border border-[#242422] text-xs text-[#F5F5F3] placeholder-[#6E6D68] focus:outline-none focus:border-[#10B981]"
          />
          {(['ALL', 'YES', 'NO'] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setSideFilter(s)}
              className={`px-2.5 py-1.5 rounded text-xs font-medium border cursor-pointer transition-colors ${
                sideFilter === s
                  ? 'bg-[#1C1C1A] border-[#F5F5F3] text-[#F5F5F3]'
                  : 'bg-[#141413] border-[#242422] text-[#A1A09A] hover:text-[#F5F5F3]'
              }`}
            >
              {s}
            </button>
          ))}
          <button
            type="button"
            onClick={onNavigateToHub}
            className="px-3 py-1.5 rounded text-xs font-medium bg-[#141413] border border-[#242422] text-[#F5F5F3] hover:bg-[#1C1C1A] cursor-pointer transition-colors"
          >
            3D Hub
          </button>
        </div>
      </div>

      <div className="krypt-card p-5 overflow-x-auto">
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="border-b border-[#242422] text-[11px] font-medium text-[#6E6D68]">
              <th className="py-2 px-2.5 text-left font-medium">Market</th>
              <th className="py-2 px-2.5 text-left font-medium">Side</th>
              <th className="py-2 px-2.5 text-left font-medium">Status</th>
              <th className="py-2 px-2.5 text-right font-medium">Qty</th>
              <th className="py-2 px-2.5 text-right font-medium">Price</th>
              <th className="py-2 px-2.5 text-right font-medium">Edge</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr
                key={row.id}
                className="border-b border-[#242422] hover:bg-[#1C1C1A] transition-colors"
              >
                <td className="py-2.5 px-2.5 font-mono-num font-medium text-[#F5F5F3] break-all">
                  {row.market}
                </td>
                <td className="py-2.5 px-2.5 font-mono-num tabular-nums">
                  <span
                    className={`font-medium ${
                      row.side === 'YES' ? 'text-[#10B981]' : 'text-[#A1A09A]'
                    }`}
                  >
                    {row.side}
                  </span>
                </td>
                <td className="py-2.5 px-2.5 font-mono-num text-[11px] text-[#A1A09A]">
                  {row.status}
                </td>
                <td className="py-2.5 px-2.5 text-right font-mono-num tabular-nums text-[#F5F5F3]">
                  {row.qty}
                </td>
                <td className="py-2.5 px-2.5 text-right font-mono-num tabular-nums text-[#A1A09A]">
                  {row.price}¢
                </td>
                <td
                  className={`py-2.5 px-2.5 text-right font-mono-num tabular-nums font-medium ${
                    row.pnl >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'
                  }`}
                >
                  {`${row.pnl >= 0 ? '+' : '-'}${Math.abs(row.pnl * 100).toFixed(1)}¢`}
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={6} className="py-8 text-center text-[#6E6D68]">
                  No matching market records for &ldquo;{searchQuery}&rdquo;.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
};
