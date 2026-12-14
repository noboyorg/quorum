import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Radio, RefreshCw } from 'lucide-react';
import { emitGlobalToast } from './ToastProvider';
import {
  KALSHI_PROXY_HIGH_LATENCY_THRESHOLD_MS,
  evaluateKalshiProxyLatency,
} from '../utils/kalshiProxyLatency';
import {
  type KalshiProxyLatencySample,
  appendKalshiProxyLatencySample,
  clearKalshiProxyLatencyHistory,
  loadKalshiProxyLatencyHistory,
  saveKalshiProxyLatencyHistory,
} from '../utils/kalshiProxyLatencyHistory';
import { KalshiLatencySparkline } from './KalshiLatencySparkline';
import {
  type KalshiDemoProxyErrorCode,
  normalizeKalshiDemoProxyHttpResponse,
  normalizeKalshiDemoProxyNetworkError,
} from '../utils/kalshiProxyClient';

const CLIENT_PROXY_CHECK_TIMEOUT_MS = 7500;

export interface KalshiDemoProxyCheckResponse {
  ok: boolean;
  reachable: boolean;
  offline?: boolean;
  fallback?: boolean;
  errorCode?: KalshiDemoProxyErrorCode;
  statusCode: number | null;
  latencyMs: number;
  endpoint: string;
  exchangeActive: boolean | null;
  tradingActive: boolean | null;
  checkedAt: string;
  message: string;
}

export interface KalshiDemoProxyTestCardProps {
  isBackendOffline: boolean;
  onResult?: (result: KalshiDemoProxyCheckResponse) => void;
  externalTriggerRef?: React.MutableRefObject<(() => void) | null>;
}

/**
 * Quick-test widget inside the API Keys view that pings the server proxy route
 * GET /api/kalshi/demo-proxy-check to verify outbound connectivity to Kalshi Demo API
 * without requiring or exposing any private keys. Displays a live 10-test RTT
 * sparkline directly below the button and an inline visual warning banner whenever
 * round-trip latency exceeds 500ms.
 */
export const KalshiDemoProxyTestCard: React.FC<KalshiDemoProxyTestCardProps> = ({
  isBackendOffline,
  onResult,
  externalTriggerRef,
}) => {
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState<KalshiDemoProxyCheckResponse | null>(null);
  const [latencyHistory, setLatencyHistory] = useState<KalshiProxyLatencySample[]>(
    () => loadKalshiProxyLatencyHistory()
  );

  const latencyEval = useMemo(
    () =>
      result
        ? evaluateKalshiProxyLatency({
            latencyMs: result.latencyMs,
            reachable: result.reachable,
            statusCode: result.statusCode,
          })
        : null,
    [result]
  );

  const publishResult = (next: KalshiDemoProxyCheckResponse) => {
    setResult(next);
    setLatencyHistory((prev) => {
      const updated = appendKalshiProxyLatencySample(prev, {
        latencyMs: next.latencyMs,
        reachable: next.reachable,
        statusCode: next.statusCode,
        checkedAt: next.checkedAt,
      });
      saveKalshiProxyLatencyHistory(updated);
      return updated;
    });
    onResult?.(next);
  };

  const handleClearLatencyHistory = () => {
    setLatencyHistory([]);
    clearKalshiProxyLatencyHistory();
  };

  const handleRunDemoProxyTest = async () => {
    if (testing || isBackendOffline) return;
    setTesting(true);
    const startedAt =
      typeof performance !== 'undefined' ? performance.now() : Date.now();
    const controller = new AbortController();
    const timeoutId = window.setTimeout(
      () => controller.abort(),
      CLIENT_PROXY_CHECK_TIMEOUT_MS
    );

    try {
      const res = await fetch('/api/kalshi/demo-proxy-check', {
        method: 'GET',
        headers: { Accept: 'application/json' },
        cache: 'no-store',
        signal: controller.signal,
      });
      const elapsedMs = Math.max(
        1,
        Math.round(
          (typeof performance !== 'undefined' ? performance.now() : Date.now()) -
            startedAt
        )
      );
      const contentType = res.headers.get('content-type') || '';
      const bodyText = await res.text().catch(() => '');
      const normalized = normalizeKalshiDemoProxyHttpResponse({
        httpStatus: res.status,
        ok: res.ok,
        contentType,
        bodyText,
        elapsedMs,
      });

      publishResult(normalized);
      const evalCheck = evaluateKalshiProxyLatency({
        latencyMs: normalized.latencyMs,
        reachable: normalized.reachable,
        statusCode: normalized.statusCode,
      });

      if (normalized.reachable && evalCheck.isHighLatency) {
        emitGlobalToast({
          kind: 'warning',
          title: `High Kalshi Proxy Latency (${evalCheck.latencyMs}ms)`,
          message: `Proxy connected (HTTP ${normalized.statusCode ?? 200}), but latency exceeded ${KALSHI_PROXY_HIGH_LATENCY_THRESHOLD_MS}ms (+${evalCheck.excessMs}ms).`,
        });
      } else if (normalized.reachable) {
        emitGlobalToast({
          kind: 'success',
          title: 'Kalshi Demo Proxy Reachable',
          message: `HTTP ${normalized.statusCode ?? 200} in ${normalized.latencyMs}ms via server proxy.`,
        });
      } else if (normalized.offline) {
        emitGlobalToast({
          kind: 'warning',
          title: 'Kalshi Proxy Offline Fallback',
          message: normalized.message,
        });
      } else {
        emitGlobalToast({
          kind: 'warning',
          title: 'Kalshi Demo Proxy Unreachable',
          message: normalized.message,
        });
      }
    } catch (err) {
      const elapsedMs = Math.max(
        1,
        Math.round(
          (typeof performance !== 'undefined' ? performance.now() : Date.now()) -
            startedAt
        )
      );
      const fallback = normalizeKalshiDemoProxyNetworkError({
        err,
        elapsedMs,
        timeoutMs: CLIENT_PROXY_CHECK_TIMEOUT_MS,
        navigatorOnline:
          typeof navigator !== 'undefined' ? navigator.onLine : undefined,
      });
      publishResult(fallback);
      emitGlobalToast({
        kind: 'error',
        title: fallback.errorCode === 'TIMEOUT' ? 'Proxy Check Timed Out' : 'Proxy Offline Fallback',
        message: fallback.message,
      });
    } finally {
      window.clearTimeout(timeoutId);
      setTesting(false);
    }
  };

  if (externalTriggerRef) {
    externalTriggerRef.current = () => {
      void handleRunDemoProxyTest();
    };
  }

  const isSevereLatency = latencyEval?.severity === 'severe';
  const isHighLatency = Boolean(latencyEval?.isHighLatency);

  const statusHeading = result
    ? result.reachable
      ? isHighLatency
        ? `PROXY SLOW (HTTP ${result.statusCode ?? 200})`
        : `PROXY CONNECTED (HTTP ${result.statusCode ?? 200})`
      : result.errorCode === 'TIMEOUT'
        ? 'PROXY TIMEOUT'
        : result.offline
          ? 'OFFLINE FALLBACK'
          : result.statusCode
            ? `UPSTREAM HTTP ${result.statusCode}`
            : 'PROXY UNREACHABLE'
    : '';

  return (
    <div
      data-testid="kalshi-demo-proxy-card"
      className="p-3 rounded-xl bg-[#120926] border border-[#8B5CF6]/35 font-mono-num text-xs space-y-2"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#E9D5FF]">
          <Radio className="w-3.5 h-3.5 text-[#00F59B]" />
          <span>Server Proxy → Kalshi Demo API</span>
        </div>
        <button
          type="button"
          data-testid="test-kalshi-demo-proxy-btn"
          disabled={testing || isBackendOffline}
          onClick={() => void handleRunDemoProxyTest()}
          title={
            isBackendOffline
              ? 'Backend is offline — reconnect your QUORUM server first'
              : 'Verify live server proxy connectivity to Kalshi Demo Trade API v2 (/exchange/status)'
          }
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#00F59B]/15 hover:bg-[#00F59B]/25 border border-[#00F59B]/70 text-[#00F59B] text-[11px] font-bold cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
        >
          <RefreshCw className={`w-3 h-3 ${testing ? 'animate-spin' : ''}`} />
          <span>{testing ? 'Testing Proxy…' : 'Test Demo Proxy'}</span>
        </button>
      </div>

      <KalshiLatencySparkline
        history={latencyHistory}
        testing={testing}
        onClear={handleClearLatencyHistory}
      />

      {result && latencyEval?.isHighLatency && (
        <div
          role="alert"
          data-testid="kalshi-demo-proxy-latency-banner"
          data-latency-severity={latencyEval.severity}
          className={`p-2.5 rounded-lg border text-[11px] space-y-1 ${
            isSevereLatency
              ? 'bg-[#450A0A]/85 border-[#EF4444]/80 text-[#FEE2E2]'
              : 'bg-[#451A03]/85 border-[#F59E0B]/80 text-[#FEF3C7]'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-1.5 font-bold">
            <span className="inline-flex items-center gap-1.5">
              <AlertTriangle
                className={`w-3.5 h-3.5 shrink-0 ${
                  isSevereLatency ? 'text-[#F87171]' : 'text-[#FBBF24]'
                }`}
              />
              <span>{latencyEval.title}</span>
            </span>
            <span
              className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                isSevereLatency
                  ? 'bg-[#EF4444]/25 text-[#FCA5A5]'
                  : 'bg-[#F59E0B]/25 text-[#FDE68A]'
              }`}
            >
              +{latencyEval.excessMs}ms over {latencyEval.thresholdMs}ms
            </span>
          </div>
          <p className="text-[10px] leading-snug opacity-95">{latencyEval.recommendation}</p>
        </div>
      )}

      {result ? (
        <div
          role="status"
          data-testid="kalshi-demo-proxy-result"
          data-reachable={result.reachable ? 'true' : 'false'}
          data-offline={result.offline ? 'true' : 'false'}
          data-fallback={result.fallback ? 'true' : 'false'}
          data-error-code={result.errorCode || (result.reachable ? 'OK' : 'UNKNOWN')}
          data-high-latency={isHighLatency ? 'true' : 'false'}
          className={`p-2.5 rounded-lg border text-[11px] space-y-1 ${
            result.reachable && !isHighLatency
              ? 'bg-[#00F59B]/10 border-[#00F59B]/50 text-[#D1FAE5]'
              : isSevereLatency
                ? 'bg-[#450A0A]/65 border-[#EF4444]/60 text-[#FEE2E2]'
                : 'bg-[#451A03]/70 border-[#F59E0B]/60 text-[#FEF3C7]'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-1.5 font-bold">
            <span className="inline-flex items-center gap-1.5">
              {result.reachable && !isHighLatency ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-[#00F59B]" />
              ) : (
                <AlertTriangle
                  className={`w-3.5 h-3.5 ${
                    isSevereLatency ? 'text-[#F87171]' : 'text-[#FBBF24]'
                  }`}
                />
              )}
              <span>{statusHeading}</span>
            </span>
            <span
              className={
                isSevereLatency
                  ? 'text-[#F87171]'
                  : isHighLatency || !result.reachable
                    ? 'text-[#FBBF24]'
                    : 'text-[#00F59B]'
              }
            >
              {result.latencyMs}ms
            </span>
          </div>
          <div className="text-[10px] opacity-90 leading-snug">{result.message}</div>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[10px] text-[#C4B5FD]">
            <span>GET /api/kalshi/demo-proxy-check</span>
            {result.exchangeActive !== null && (
              <span>
                Exchange:{' '}
                <strong className={result.exchangeActive ? 'text-[#00F59B]' : 'text-[#FCA5A5]'}>
                  {result.exchangeActive ? 'ACTIVE' : 'PAUSED'}
                </strong>
              </span>
            )}
            {result.tradingActive !== null && (
              <span>
                Trading:{' '}
                <strong className={result.tradingActive ? 'text-[#00F59B]' : 'text-[#FCA5A5]'}>
                  {result.tradingActive ? 'OPEN' : 'HALTED'}
                </strong>
              </span>
            )}
          </div>
        </div>
      ) : (
        <p className="text-[10px] text-[#A78BFA] leading-relaxed">
          Pings <code className="text-[#E9D5FF]">external-api.demo.kalshi.co/trade-api/v2/exchange/status</code> through your backend proxy — alerts if latency exceeds {KALSHI_PROXY_HIGH_LATENCY_THRESHOLD_MS}ms.
        </p>
      )}
    </div>
  );
};
