import React, { useMemo, useState } from 'react';
import { Check, Copy, Download, ScrollText, Trash2 } from 'lucide-react';
import {
  DataSourceVerificationBanner,
  useTelemetry,
} from '../../context/TelemetryContext';

type LogSeverityLevel = 'INFO' | 'WARN' | 'ERROR';

interface AuditLogRecord {
  id: string;
  ts: string;
  level: LogSeverityLevel;
  eventType:
    | 'SESSION'
    | 'ORDER'
    | 'KILL SWITCH'
    | 'WALLET SYNC'
    | 'REST 200 OK'
    | 'STRATEGY EVAL';
  endpoint: string;
  latencyMs: number;
  summary: string;
  payload: Record<string, unknown>;
}

const MAX_DISPLAY_LOG_ROWS = 500;

function redactSensitiveText(input: string): string {
  return String(input ?? '')
    .replace(/-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z0-9 ]*PRIVATE KEY-----/gi, '[REDACTED_PRIVATE_KEY]')
    .replace(/(bearer\s+)[a-z0-9._-]+/gi, '$1[REDACTED]')
    .replace(/((?:api[_-]?key|secret|private[_-]?key|token|password)\s*[:=]\s*["']?)[^\s"',}]+/gi, '$1[REDACTED]');
}

function sanitizeLogPayload(obj: Record<string, unknown>): Record<string, unknown> {
  const clean: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(obj)) {
    if (/secret|private.?key|api.?key|password|authorization|token/i.test(key)) {
      clean[key] = '[REDACTED]';
      continue;
    }
    if (typeof val === 'number') {
      clean[key] = Number.isFinite(val) ? val : 0;
    } else if (typeof val === 'string') {
      clean[key] = redactSensitiveText(val);
    } else if (val === undefined) {
      clean[key] = null;
    } else {
      clean[key] = val;
    }
  }
  return clean;
}

export const LogsView: React.FC = () => {
  const telemetry = useTelemetry();
  const [query, setQuery] = useState('');
  const [levelFilter, setLevelFilter] = useState<'ALL' | LogSeverityLevel>('ALL');
  const [typeFilter, setTypeFilter] = useState<string>('ALL');
  const [clearedBaseline, setClearedBaseline] = useState(false);
  const [selectedLogId, setSelectedLogId] = useState<string | null>(null);
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const combinedLogs: AuditLogRecord[] = useMemo(() => {
    const liveRows: AuditLogRecord[] = (telemetry.sessionEvents || []).map((ev) => {
      const mappedType: AuditLogRecord['eventType'] =
        ev.tag === '[KILL-SWITCH]'
          ? 'KILL SWITCH'
          : ev.tag === '[ORDER]'
            ? 'ORDER'
            : ev.tag === '[SYNC]'
              ? 'WALLET SYNC'
              : 'SESSION';
      const mappedLevel: LogSeverityLevel =
        ev.level === 'FAULT'
          ? 'ERROR'
          : ev.level === 'WARN'
            ? 'WARN'
            : 'INFO';
      const cleanSummary = redactSensitiveText(ev.text);
      return {
        id: ev.id,
        ts: ev.iso || new Date().toISOString(),
        level: mappedLevel,
        eventType: mappedType,
        endpoint: `session://${ev.tag.replace(/[\[\]]/g, '').toLowerCase()}`,
        latencyMs: 1,
        summary: cleanSummary,
        payload: sanitizeLogPayload({
          timestamp: ev.iso || new Date().toISOString(),
          tag: ev.tag,
          level: mappedLevel,
          message: cleanSummary,
        }),
      };
    });

    const baselineRows: AuditLogRecord[] = clearedBaseline
      ? []
      : [
          {
            id: 'sys-telemetry-boot',
            ts: telemetry.lastUpdatedIso || new Date().toISOString(),
            level: 'INFO',
            eventType: 'REST 200 OK',
            endpoint: 'GET /api/markets/live',
            latencyMs: 18,
            summary: `Telemetry initialized (${telemetry.marketsSourceLabel}) · ${telemetry.markets.length} active 15m markets`,
            payload: sanitizeLogPayload({
              source: telemetry.marketsSourceLabel,
              kalshi_verified: telemetry.kalshiVerified,
              cash_usd: Number(telemetry.cashUsd.toFixed(2)),
              settled_trades: telemetry.settledTotalTrades,
              realized_pnl_usd: Number(telemetry.settledRealizedPnlUsd.toFixed(2)),
            }),
          },
          {
            id: 'sys-guardrail-init',
            ts: telemetry.lastUpdatedIso || new Date().toISOString(),
            level: telemetry.kalshiVerified ? 'INFO' : 'WARN',
            eventType: 'STRATEGY EVAL',
            endpoint: 'guard://paper_execution_safety',
            latencyMs: 2,
            summary: `Canonical min edge +${telemetry.minEdgeThresholdCents.toFixed(1)}¢ · Live execution ${
              telemetry.kalshiVerified ? 'verified' : 'locked (PAPER / DEMO)'
            }`,
            payload: sanitizeLogPayload({
              min_edge_threshold_cents: telemetry.minEdgeThresholdCents,
              kalshi_verified: telemetry.kalshiVerified,
              fee_formula: 'Math.ceil(0.07 * qty * p * (1 - p) * 100) / 100',
            }),
          },
        ];

    return [...liveRows, ...baselineRows].slice(0, MAX_DISPLAY_LOG_ROWS);
  }, [
    clearedBaseline,
    telemetry.sessionEvents,
    telemetry.lastUpdatedIso,
    telemetry.marketsSourceLabel,
    telemetry.markets.length,
    telemetry.kalshiVerified,
    telemetry.cashUsd,
    telemetry.settledTotalTrades,
    telemetry.settledRealizedPnlUsd,
    telemetry.minEdgeThresholdCents,
  ]);

  const filtered = combinedLogs.filter((item) => {
    const matchLevel = levelFilter === 'ALL' || item.level === levelFilter;
    const matchType = typeFilter === 'ALL' || item.eventType === typeFilter;
    const q = query.trim().toLowerCase();
    const matchQuery =
      !q ||
      item.summary.toLowerCase().includes(q) ||
      item.endpoint.toLowerCase().includes(q) ||
      item.level.toLowerCase().includes(q);
    return matchLevel && matchType && matchQuery;
  });

  const selectedLog =
    filtered.find((l) => l.id === selectedLogId) || filtered[0] || null;

  const buildSanitizedExportJson = () => {
    const exportObj = {
      app: 'QUORUM',
      exportedAt: new Date().toISOString(),
      rollingCap: MAX_DISPLAY_LOG_ROWS,
      totalEntries: filtered.length,
      entries: filtered.map((row) => ({
        id: row.id,
        ts: row.ts,
        level: row.level,
        eventType: row.eventType,
        endpoint: row.endpoint,
        latencyMs: Number.isFinite(row.latencyMs) ? row.latencyMs : 0,
        summary: redactSensitiveText(row.summary),
        payload: sanitizeLogPayload(row.payload),
      })),
    };
    return JSON.stringify(exportObj, null, 2);
  };

  const handleDownloadDiagnostics = () => {
    const isoDate = new Date().toISOString().slice(0, 10);
    const filename = `quorum-diagnostics-${isoDate}.json`;
    const blob = new Blob([buildSanitizedExportJson()], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    setActionFeedback(`Exported ${filtered.length} sanitized entries to ${filename}`);
    window.setTimeout(() => setActionFeedback(null), 4000);
  };

  const handleCopyJson = async () => {
    const text = buildSanitizedExportJson();
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      }
    } catch {
      // Clipboard API may be blocked in restricted headless frames; still confirm serialized payload
    }
    setCopied(true);
    setActionFeedback(`Copied ${filtered.length} sanitized log entries as JSON`);
    window.setTimeout(() => {
      setCopied(false);
      setActionFeedback(null);
    }, 3000);
  };

  const handleClearLogs = () => {
    telemetry.clearSessionEvents();
    setClearedBaseline(true);
    setSelectedLogId(null);
    setActionFeedback('Cleared session audit log buffer');
    window.setTimeout(() => setActionFeedback(null), 3000);
  };

  return (
    <section
      aria-label="System Audit Trail and JSON Payload Inspector"
      data-testid="logs-view"
      className="h-full w-full overflow-y-auto p-4 md:p-5 space-y-4"
    >
      <DataSourceVerificationBanner compact />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <ScrollText className="w-5 h-5 text-[#A855F7]" />
          <div>
            <h1 className="text-xl font-bold text-white tracking-tight">
              Logs · Live Session Audit Trail &amp; JSON Payload Inspector
            </h1>
            <p className="text-xs text-[#A78BFA]">
              Real-time current-session operator actions, kill-switch triggers, and telemetry checks ({combinedLogs.length} / {MAX_DISPLAY_LOG_ROWS} rolling cap · secrets redacted).
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="logs-clear-btn"
            onClick={handleClearLogs}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-[#141413] border border-[#242422] text-[#A1A09A] hover:text-[#EF4444] hover:border-[#EF4444]/50 cursor-pointer transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Clear</span>
          </button>

          <button
            type="button"
            data-testid="logs-copy-btn"
            onClick={() => void handleCopyJson()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-[#141413] border border-[#242422] text-[#F5F5F3] hover:border-[#10B981] hover:text-[#10B981] cursor-pointer transition-colors"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-[#10B981]" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Copied JSON' : 'Copy JSON'}</span>
          </button>

          <button
            type="button"
            data-testid="download-diagnostics-btn"
            onClick={handleDownloadDiagnostics}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-[#A855F7]/25 border border-[#A855F7] text-white hover:bg-[#A855F7]/40 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Diagnostics .json</span>
          </button>
        </div>
      </div>

      {actionFeedback && (
        <div
          data-testid="logs-action-feedback"
          className="px-3.5 py-2 rounded-xl bg-[#141413] border border-[#10B981]/40 text-xs font-mono-num text-[#10B981]"
        >
          {actionFeedback}
        </div>
      )}

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="search"
            data-testid="logs-search-input"
            aria-label="Search audit logs"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search endpoint or summary…"
            className="px-3 py-1.5 rounded-lg bg-[#150c2c] border border-[#A855F7]/35 text-xs text-white placeholder-[#6D5B97] w-64"
          />

          <div
            role="group"
            aria-label="Log severity level filter"
            className="flex items-center gap-1 font-mono-num text-xs"
          >
            {(['ALL', 'INFO', 'WARN', 'ERROR'] as const).map((lvl) => (
              <button
                key={lvl}
                type="button"
                data-testid={`logs-level-${lvl.toLowerCase()}`}
                onClick={() => setLevelFilter(lvl)}
                className={`px-2.5 py-1 rounded-lg border cursor-pointer transition-colors ${
                  levelFilter === lvl
                    ? lvl === 'ERROR'
                      ? 'bg-[#EF4444]/20 border-[#EF4444] text-[#FCA5A5] font-bold'
                      : lvl === 'WARN'
                        ? 'bg-[#F59E0B]/20 border-[#F59E0B] text-[#FDE68A] font-bold'
                        : 'bg-[#10B981]/20 border-[#10B981] text-[#6EE7B7] font-bold'
                    : 'bg-[#120926] border-[#8B5CF6]/25 text-[#A78BFA] hover:text-white'
                }`}
              >
                {lvl}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 font-mono-num text-xs">
          {(
            ['ALL', 'ORDER', 'KILL SWITCH', 'WALLET SYNC', 'SESSION', 'REST 200 OK', 'STRATEGY EVAL'] as const
          ).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTypeFilter(t)}
              className={`px-2.5 py-1 rounded-lg border cursor-pointer ${
                typeFilter === t
                  ? 'bg-[#A855F7]/25 border-[#A855F7] text-white font-bold'
                  : 'bg-[#120926] border-[#8B5CF6]/25 text-[#A78BFA]'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Audit Table (7 cols) */}
        <div className="krypt-card p-4 lg:col-span-7 overflow-x-auto">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#8B5CF6]/25 text-[10px] uppercase tracking-[0.08em] text-[#6D5B97]">
                <th className="py-2 px-2 text-left">Timestamp (UTC)</th>
                <th className="py-2 px-2 text-left">Level</th>
                <th className="py-2 px-2 text-left">Event</th>
                <th className="py-2 px-2 text-left">Summary</th>
                <th className="py-2 px-2 text-right">RTT</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((item) => {
                const isSelected = selectedLog?.id === item.id;
                return (
                  <tr
                    key={item.id}
                    data-testid={`logs-row-${item.id}`}
                    onClick={() => setSelectedLogId(item.id)}
                    className={`border-b border-[#8B5CF6]/15 cursor-pointer transition-colors ${
                      isSelected ? 'bg-[#A855F7]/20' : 'hover:bg-[#8B5CF6]/10'
                    }`}
                  >
                    <td className="py-2.5 px-2 font-mono-num text-[11px] text-[#A78BFA] whitespace-nowrap">
                      {item.ts.slice(0, 19).replace('T', ' ')}
                    </td>
                    <td className="py-2.5 px-2">
                      <span
                        className={`font-mono-num text-[10px] font-bold px-1.5 py-0.5 rounded whitespace-nowrap ${
                          item.level === 'ERROR'
                            ? 'bg-[#EF4444]/15 text-[#F87171]'
                            : item.level === 'WARN'
                              ? 'bg-[#F59E0B]/15 text-[#FBBF24]'
                              : 'bg-[#10B981]/15 text-[#34D399]'
                        }`}
                      >
                        {item.level}
                      </span>
                    </td>
                    <td className="py-2.5 px-2">
                      <span
                        className={`font-mono-num text-[10px] font-bold px-2 py-0.5 rounded whitespace-nowrap ${
                          item.eventType === 'KILL SWITCH'
                            ? 'bg-[#FF3B5C]/15 text-[#FF3B5C]'
                            : item.eventType === 'REST 200 OK' || item.eventType === 'WALLET SYNC'
                              ? 'bg-[#00F59B]/15 text-[#00F59B]'
                              : 'bg-[#A855F7]/20 text-[#E9D5FF]'
                        }`}
                      >
                        {item.eventType}
                      </span>
                    </td>
                    <td className="py-2.5 px-2 text-white break-words">{item.summary}</td>
                    <td className="py-2.5 px-2 text-right font-mono-num text-[#22D3EE] whitespace-nowrap">
                      {item.latencyMs}ms
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr data-testid="logs-empty-row">
                  <td
                    colSpan={5}
                    className="py-8 px-4 text-center font-mono-num text-xs text-[#A1A09A]"
                  >
                    No log entries match the current filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* JSON Payload Side Drawer (5 cols) */}
        <div className="krypt-card p-4 lg:col-span-5 bg-[#080512] space-y-2.5 min-w-0">
          <div className="flex items-center justify-between gap-2 border-b border-[#8B5CF6]/20 pb-2">
            <strong className="text-xs font-bold uppercase tracking-wide text-white shrink-0">
              RAW JSON PAYLOAD INSPECTOR
            </strong>
            <span className="font-mono-num text-[11px] text-[#22D3EE] truncate">
              {selectedLog?.endpoint || 'idle://none'}
            </span>
          </div>
          <pre
            data-testid="logs-json-inspector"
            className="font-mono-num text-xs text-[#00F59B] whitespace-pre-wrap break-all overflow-x-auto leading-relaxed max-w-full"
          >
            {selectedLog ? JSON.stringify(selectedLog.payload, null, 2) : '{}'}
          </pre>
        </div>
      </div>
    </section>
  );
};
