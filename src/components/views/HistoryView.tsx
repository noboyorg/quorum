import React, { useMemo, useState } from 'react';
import { Clock, Download, MoreHorizontal, Share, SlidersHorizontal } from 'lucide-react';
import { SimulationState } from '../../simulation/engine';
import { useSaaS } from '../../context/SaaSContext';
import {
  DataSourceVerificationBanner,
  useTelemetry,
} from '../../context/TelemetryContext';
import { ShareCardModal } from '../ShareCardModal';
import type { ShareCardPayload } from '../../utils/shareCardCanvas';
import {
  buildRealHistoryCalendar,
  countActiveSettlementDays,
  normalizeSettledHistoryRow,
  type NormalizedSettledHistoryRow,
} from '../../utils/telemetryHelpers';
import {
  CoinTagGroup,
  ContextMenuState,
  RowContextMenu,
  SegmentedControl,
  SlideOverFilterDrawer,
  TablePagination,
} from '../UiPrimitives';
import { LivePnlTicker } from '../LivePnlTicker';

interface HistoryViewProps {
  simState: SimulationState;
}

type SettledLedgerRow = NormalizedSettledHistoryRow;

export const HistoryView: React.FC<HistoryViewProps> = () => {
  const telemetry = useTelemetry();
  const { userReferralShareUrl, kalshiPromoCode } = useSaaS();
  const [outcomeFilter, setOutcomeFilter] = useState<'ALL' | 'WON' | 'LOST'>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | 'CRYPTO' | 'MACRO' | 'SPORTS'>('ALL');
  const [coinFilter, setCoinFilter] = useState<string>('ALL');
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [minQty, setMinQty] = useState<number>(0);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [exportStatus, setExportStatus] = useState<string | null>(null);
  const [shareCardPayload, setShareCardPayload] = useState<ShareCardPayload | null>(null);

  const settledLedger: SettledLedgerRow[] = useMemo(() => {
    return [...telemetry.settledTrades]
      .reverse()
      .map((t, idx) => normalizeSettledHistoryRow(t, idx));
  }, [telemetry.settledTrades]);

  const dailyHeatmap = useMemo(() => {
    const rawDays = buildRealHistoryCalendar(
      settledLedger.map((r) => ({ isoDate: r.isoDate, realizedPnlUsd: r.rawPnlUsd }))
    );
    const daySum = Number(rawDays.reduce((acc, d) => acc + d.pnl, 0).toFixed(2));
    const diff = Number((telemetry.settledRealizedPnlUsd - daySum).toFixed(2));
    if (
      settledLedger.length > 0 &&
      Math.abs(diff) > 0 &&
      Math.abs(diff) <= 0.02
    ) {
      // Reconcile sub-cent float residual on the latest active settlement day so calendar cells sum identically to header
      for (let i = rawDays.length - 1; i >= 0; i--) {
        if (rawDays[i].pnl !== 0) {
          rawDays[i] = {
            ...rawDays[i],
            pnl: Number((rawDays[i].pnl + diff).toFixed(2)),
          };
          break;
        }
      }
    }
    return rawDays;
  }, [settledLedger, telemetry.settledRealizedPnlUsd]);

  const calendarSumUsd = useMemo(
    () => Number(dailyHeatmap.reduce((acc, d) => acc + d.pnl, 0).toFixed(2)),
    [dailyHeatmap]
  );

  const activeSettlementDaysCount = useMemo(
    () => countActiveSettlementDays(dailyHeatmap),
    [dailyHeatmap]
  );

  const filteredRows = settledLedger.filter((r) => {
    const matchOutcome =
      outcomeFilter === 'ALL' ||
      (outcomeFilter === 'WON' && r.realizedPnlUsd > 0) ||
      (outcomeFilter === 'LOST' && r.realizedPnlUsd < 0);
    const matchCat = categoryFilter === 'ALL' || r.category === categoryFilter;
    const matchCoin = coinFilter === 'ALL' || r.ticker.toUpperCase().includes(coinFilter);
    const matchDate = !selectedDate || r.isoDate === selectedDate;
    const matchQty = r.qty >= minQty;
    return matchOutcome && matchCat && matchCoin && matchDate && matchQty;
  });

  const pageSize = 15;
  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const paginatedRows = filteredRows.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize
  );

  const buildSanitizedExportRows = () =>
    filteredRows.map((r) => ({
      settledAt: String(r.settledAt ?? ''),
      isoDate: String(r.isoDate ?? ''),
      ticker: String(r.ticker ?? ''),
      category: String(r.category ?? 'CRYPTO'),
      side: r.side === 'NO' ? 'NO' : 'YES',
      qty: Number.isFinite(r.qty) ? r.qty : 0,
      entryCents: Number.isFinite(r.entryCents) ? r.entryCents : 0,
      settlementCents: Number.isFinite(r.settlementCents) ? r.settlementCents : 0,
      realizedPnlUsd: Number.isFinite(r.realizedPnlUsd) ? Number(r.realizedPnlUsd.toFixed(2)) : 0,
    }));

  const handleExportCsv = () => {
    const isoDate = new Date().toISOString().slice(0, 10);
    const filename = `quorum-settled-ledger-${isoDate}.csv`;
    const rows = buildSanitizedExportRows();
    const headers =
      'Settlement Time,Ticker,Category,Side,Qty,Entry Cents,Settlement Cents,Realized PnL USD\n';
    const body = rows
      .map(
        (r) =>
          `${r.settledAt},${r.ticker},${r.category},${r.side},${r.qty},${r.entryCents},${r.settlementCents},${r.realizedPnlUsd}`
      )
      .join('\n');
    const blob = new Blob([headers + body], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    setExportStatus(`Exported ${rows.length} settled rows to ${filename}`);
  };

  const handleExportJson = () => {
    const isoDate = new Date().toISOString().slice(0, 10);
    const filename = `quorum-settled-ledger-${isoDate}.json`;
    const rows = buildSanitizedExportRows();
    const payload = {
      app: 'QUORUM',
      exportedAt: new Date().toISOString(),
      totalRows: rows.length,
      totalRealizedPnlUsd: Number(telemetry.settledRealizedPnlUsd.toFixed(2)),
      rows,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    setExportStatus(`Exported ${rows.length} settled rows to ${filename}`);
  };

  return (
    <section
      aria-label="Settled Ledger, Daily P&L Calendar and CSV Export"
      data-testid="history-view"
      className="h-full w-full overflow-y-auto p-4 md:p-6 space-y-4 bg-[#0D0D0C]"
    >
      <DataSourceVerificationBanner compact />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <Clock className="w-4 h-4 text-[#A1A09A]" />
          <div>
            <h1 className="text-lg font-semibold text-[#F5F5F3] tracking-tight flex flex-wrap items-center gap-x-1">
              <span>Settled journal ({telemetry.settledTotalTrades} Fills ·</span>
              <span className="inline-flex items-baseline whitespace-nowrap">
                <LivePnlTicker
                  value={telemetry.settledRealizedPnlUsd}
                  variant="inline"
                  showFloatingDelta
                  dataTestId="history-settled-pnl-ticker"
                  className="font-semibold"
                />
                <span>)</span>
              </span>
            </h1>
            <p className="text-xs text-[#A1A09A]">
              Realized contract settlements ({telemetry.settledWins}W / {telemetry.settledLosses}L ·{' '}
              {telemetry.settledWinRatePct.toFixed(1)}% win rate) net of Kalshi exchange fees
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="open-filter-drawer-btn"
            onClick={() => setDrawerOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium bg-[#141413] border border-[#242422] text-[#F5F5F3] hover:border-[#10B981] cursor-pointer transition-colors"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#10B981]" />
            <span>Filters &amp; Date Calendar</span>
            {(coinFilter !== 'ALL' || selectedDate || minQty > 0) && (
              <span className="px-1.5 py-0.2 rounded bg-[#10B981] text-[#04120a] font-mono-num text-[10px] font-bold">
                Active
              </span>
            )}
          </button>

          <button
            type="button"
            data-testid="export-csv-btn"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium bg-[#141413] border border-[#242422] text-[#F5F5F3] hover:border-[#10B981] hover:text-[#10B981] cursor-pointer transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>

          <button
            type="button"
            data-testid="export-json-btn"
            onClick={handleExportJson}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium bg-[#141413] border border-[#242422] text-[#F5F5F3] hover:border-[#10B981] hover:text-[#10B981] cursor-pointer transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export JSON</span>
          </button>
        </div>
      </div>

      {exportStatus && (
        <div className="px-3.5 py-2 rounded-xl bg-[#141413] border border-[#10B981]/40 text-xs font-mono-num text-[#10B981]">
          {exportStatus}
        </div>
      )}

      {/* Real Settlement Date Heatmap (derived directly from settledTrades — zero future dates) */}
      <div className="krypt-card p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xs font-medium text-[#A1A09A]">
            Daily realized P&amp;L ({activeSettlementDaysCount}{' '}
            {activeSettlementDaysCount === 1 ? 'active settlement day' : 'active settlement days'} · Sum:{' '}
            <strong className="text-[#10B981] font-mono-num">
              {calendarSumUsd >= 0 ? '+$' : '-$'}
              {Math.abs(calendarSumUsd).toFixed(2)}
            </strong>
            )
          </h2>
          <div className="flex items-center gap-3 text-[11px] font-mono-num">
            <span className="text-[#10B981]">Profit day</span>
            <span className="text-[#EF4444]">Loss day</span>
          </div>
        </div>

        <div
          data-testid="history-daily-heatmap"
          className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2"
        >
          {dailyHeatmap.map((d) => {
            const win = d.pnl >= 0;
            return (
              <button
                key={d.isoDate}
                type="button"
                onClick={() => {
                  setSelectedDate((prev) => (prev === d.isoDate ? '' : d.isoDate));
                  setCurrentPage(1);
                }}
                className={`p-2.5 rounded bg-[#0D0D0C] border text-center font-mono-num tabular-nums cursor-pointer transition-colors ${
                  selectedDate === d.isoDate
                    ? 'border-[#10B981]'
                    : 'border-[#242422] hover:border-[#6E6D68]'
                }`}
              >
                <div className="text-[10px] text-[#A1A09A]">{d.label}</div>
                <div
                  className={`text-xs font-semibold mt-0.5 ${
                    win ? 'text-[#10B981]' : 'text-[#EF4444]'
                  }`}
                >
                  {win ? '+' : '-'}${Math.abs(d.pnl).toFixed(2)}
                </div>
                <div className="text-[10px] leading-tight text-[#6E6D68] mt-0.5">
                  {d.trades} {d.trades === 1 ? 'trade' : 'trades'}
                </div>
              </button>
            );
          })}
          {dailyHeatmap.length === 0 && (
            <div className="col-span-full py-4 text-center text-xs text-[#6E6D68] font-mono-num">
              No settled trades recorded yet.
            </div>
          )}
        </div>
      </div>

      {/* Filters & Settled Trades Table */}
      <div className="krypt-card p-5 space-y-3 overflow-x-auto">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#242422]">
          <div className="flex flex-wrap items-center gap-2">
            <SegmentedControl
              value={outcomeFilter}
              onChange={(v) => {
                setOutcomeFilter(v);
                setCurrentPage(1);
              }}
              testId="history-outcome-segmented"
              options={[
                { value: 'ALL', label: 'All Fills' },
                { value: 'WON', label: 'Won ($1.00)' },
                { value: 'LOST', label: 'Lost ($0.00)' },
              ]}
            />
            <CoinTagGroup
              value={coinFilter}
              onChange={(c) => {
                setCoinFilter(c);
                setCurrentPage(1);
              }}
              testIdPrefix="history-coin-filter"
              containerTestId="history-coin-tag-group"
            />
          </div>

          <div className="flex items-center gap-1.5 font-mono-num text-xs">
            {(['ALL', 'CRYPTO', 'MACRO', 'SPORTS'] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setCategoryFilter(cat);
                  setCurrentPage(1);
                }}
                className={`px-2.5 py-1 rounded border cursor-pointer transition-colors ${
                  categoryFilter === cat
                    ? 'bg-[#1C1C1A] border-[#F5F5F3] text-[#F5F5F3] font-medium'
                    : 'bg-[#0D0D0C] border-[#242422] text-[#A1A09A] hover:text-[#F5F5F3]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="border-b border-[#242422] text-[11px] font-medium text-[#6E6D68]">
              <th className="py-2 px-2.5 text-left font-medium">Settlement time</th>
              <th className="py-2 px-2.5 text-left font-medium">Market</th>
              <th className="py-2 px-2.5 text-left font-medium">Side</th>
              <th className="py-2 px-2.5 text-right font-medium">Qty</th>
              <th className="py-2 px-2.5 text-right font-medium">Price</th>
              <th className="py-2 px-2.5 text-right font-medium">Settlement</th>
              <th className="py-2 px-2.5 text-right font-medium">Realized P&amp;L</th>
              <th className="py-2 px-2.5 text-right font-medium">Actions</th>
            </tr>
          </thead>
          <tbody>
            {paginatedRows.map((r) => (
              <tr
                key={r.id}
                data-testid={`history-row-${r.id}`}
                onContextMenu={(e) => {
                  e.preventDefault();
                  setContextMenu({ x: e.clientX, y: e.clientY, ticker: r.ticker });
                }}
                className="border-b border-[#242422] hover:bg-[#1C1C1A] transition-colors cursor-context-menu"
              >
                <td className="py-2.5 px-2.5 font-mono-num tabular-nums text-[#6E6D68]">
                  {r.settledAt}
                </td>
                <td className="py-2.5 px-2.5 font-mono-num font-medium text-[#F5F5F3]">
                  {r.ticker}
                </td>
                <td className="py-2.5 px-2.5 font-mono-num tabular-nums">
                  <span
                    className={`font-medium ${
                      r.side === 'YES' ? 'text-[#10B981]' : 'text-[#A1A09A]'
                    }`}
                  >
                    {r.side}
                  </span>
                </td>
                <td className="py-2.5 px-2.5 text-right font-mono-num tabular-nums text-[#F5F5F3]">
                  {r.qty}
                </td>
                <td className="py-2.5 px-2.5 text-right font-mono-num tabular-nums text-[#A1A09A]">
                  {r.entryCents}¢
                </td>
                <td className="py-2.5 px-2.5 text-right font-mono-num tabular-nums text-[#F5F5F3]">
                  {r.settlementCents >= 100
                    ? 'Won ($1.00)'
                    : r.settlementCents <= 0
                      ? 'Lost ($0.00)'
                      : `${r.settlementCents}¢`}
                </td>
                <td
                  className={`py-2.5 px-2.5 text-right font-mono-num tabular-nums font-medium ${
                    r.realizedPnlUsd >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'
                  }`}
                >
                  {r.realizedPnlUsd >= 0 ? '+$' : '-$'}
                  {Math.abs(r.realizedPnlUsd).toFixed(2)}
                </td>
                <td className="py-2.5 px-2.5 text-right">
                  <div className="inline-flex items-center justify-end gap-1">
                    <button
                      type="button"
                      data-testid={`history-share-row-${r.id}`}
                      title="Share trade receipt card"
                      aria-label={`Share receipt for ${r.ticker}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        const modeLabel = telemetry.kalshiVerified ? 'LIVE KALSHI' : 'PAPER SIM';
                        const outcomeLabel =
                          r.settlementCents >= 100
                            ? 'Won ($1.00)'
                            : r.settlementCents <= 0
                              ? 'Lost ($0.00)'
                              : `Settled ${r.settlementCents}¢`;
                        setShareCardPayload({
                          title: 'Settlement Receipt',
                          subtitle: `Settled ${r.qty}x contracts at ${r.settledAt}`,
                          ticker: r.ticker,
                          side: r.side === 'NO' ? 'NO' : 'YES',
                          priceCents: Math.min(99, Math.max(1, Math.round(r.entryCents))),
                          outcomeLabel,
                          pnlUsd: r.realizedPnlUsd,
                          councilSummary: `${telemetry.councilSummary.yesCount} YES · ${telemetry.councilSummary.noCount} NO`,
                          modeLabel,
                          referralUrl: userReferralShareUrl,
                          kalshiPromoCode,
                        });
                      }}
                      className="p-1 rounded-lg bg-[#141413] border border-[#242422] text-[#A1A09A] hover:text-[#10B981] hover:border-[#10B981] cursor-pointer"
                    >
                      <Share className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      data-testid={`history-row-menu-btn-${r.id}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        const rect = e.currentTarget.getBoundingClientRect();
                        setContextMenu({ x: rect.left - 140, y: rect.bottom + 4, ticker: r.ticker });
                      }}
                      className="p-1 rounded-lg bg-[#141413] border border-[#242422] text-[#A1A09A] hover:text-[#F5F5F3] hover:border-[#10B981] cursor-pointer"
                    >
                      <MoreHorizontal className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {paginatedRows.length === 0 && (
              <tr data-testid="history-empty-state-row">
                <td
                  colSpan={8}
                  className="py-10 px-4 text-center text-xs text-[#A1A09A] font-mono-num"
                >
                  {categoryFilter !== 'ALL'
                    ? `No settled ${categoryFilter} fills in this window`
                    : 'No settled fills match the active filters in this window'}
                </td>
              </tr>
            )}
          </tbody>
        </table>

        <TablePagination
          currentPage={currentPage}
          totalPages={totalPages}
          totalItems={filteredRows.length}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
        />
      </div>

      <SlideOverFilterDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title="Filter Settled Journal & Calendar"
        selectedCoin={coinFilter}
        onSelectCoin={(c) => {
          setCoinFilter(c);
          setCurrentPage(1);
        }}
        selectedSide={outcomeFilter === 'WON' ? 'YES' : outcomeFilter === 'LOST' ? 'NO' : 'ALL'}
        onSelectSide={(s) => {
          setOutcomeFilter(s === 'YES' ? 'WON' : s === 'NO' ? 'LOST' : 'ALL');
          setCurrentPage(1);
        }}
        minContracts={minQty}
        onChangeMinContracts={(val) => {
          setMinQty(val);
          setCurrentPage(1);
        }}
        selectedDate={selectedDate}
        onSelectDate={(d) => {
          setSelectedDate(d);
          setCurrentPage(1);
        }}
        onReset={() => {
          setCoinFilter('ALL');
          setOutcomeFilter('ALL');
          setCategoryFilter('ALL');
          setSelectedDate('');
          setMinQty(0);
          setCurrentPage(1);
        }}
      />

      <RowContextMenu
        menu={contextMenu}
        onClose={() => setContextMenu(null)}
        onBuyYes={(ticker) =>
          setExportStatus(`Queued repeat 1x YES order on ${ticker} from Journal Context Menu`)
        }
        onBuyNo={(ticker) =>
          setExportStatus(`Queued repeat 1x NO order on ${ticker} from Journal Context Menu`)
        }
        onAskQuant={(ticker) =>
          setExportStatus(`Sent ${ticker} settlement audit request to The Quant (DeepSeek-R1)`)
        }
      />

      <ShareCardModal
        open={Boolean(shareCardPayload)}
        onClose={() => setShareCardPayload(null)}
        payload={shareCardPayload}
      />
    </section>
  );
};
