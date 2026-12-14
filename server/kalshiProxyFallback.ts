import type { IncomingMessage, ServerResponse } from 'http';

export type KalshiProxyErrorCode =
  | 'OK'
  | 'TIMEOUT'
  | 'NETWORK_OFFLINE'
  | 'UPSTREAM_HTTP_ERROR'
  | 'INVALID_RESPONSE'
  | 'PROXY_BACKEND_UNREACHABLE'
  | 'SIGNING_ERROR';

export interface ClassifiedKalshiNetworkError {
  isTimeout: boolean;
  offline: boolean;
  httpStatus: 502 | 503 | 504;
  errorCode: 'TIMEOUT' | 'NETWORK_OFFLINE';
  networkCode: string | null;
  safeMessage: string;
}

const KNOWN_NETWORK_CODES = new Set([
  'ECONNREFUSED',
  'ENOTFOUND',
  'EAI_AGAIN',
  'ETIMEDOUT',
  'ECONNRESET',
  'EHOSTUNREACH',
  'ENETUNREACH',
  'EPIPE',
  'UND_ERR_CONNECT_TIMEOUT',
  'UND_ERR_HEADERS_TIMEOUT',
  'UND_ERR_SOCKET',
]);

function extractErrorCode(err: unknown): string | null {
  if (!err || typeof err !== 'object') return null;
  const record = err as Record<string, unknown>;
  if (typeof record.code === 'string' && KNOWN_NETWORK_CODES.has(record.code)) {
    return record.code;
  }
  const cause = record.cause;
  if (cause && typeof cause === 'object') {
    const causeCode = (cause as Record<string, unknown>).code;
    if (typeof causeCode === 'string' && KNOWN_NETWORK_CODES.has(causeCode)) {
      return causeCode;
    }
  }
  const msg = typeof record.message === 'string' ? record.message : '';
  for (const code of KNOWN_NETWORK_CODES) {
    if (msg.includes(code)) return code;
  }
  return null;
}

/**
 * Classifies network/timeout failures from fetch() or http-proxy into safe,
 * user-facing diagnostics without exposing internal hostnames, file paths, or stack traces.
 */
export function classifyKalshiNetworkError(
  err: unknown,
  options?: { timeoutMs?: number; targetLabel?: string }
): ClassifiedKalshiNetworkError {
  const targetLabel = options?.targetLabel || 'Kalshi Trade API v2';
  const name = err instanceof Error ? err.name : '';
  const rawMessage = err instanceof Error ? err.message : String(err || '');
  const networkCode = extractErrorCode(err);

  const isTimeout =
    name === 'AbortError' ||
    name === 'TimeoutError' ||
    networkCode === 'ETIMEDOUT' ||
    networkCode === 'UND_ERR_CONNECT_TIMEOUT' ||
    networkCode === 'UND_ERR_HEADERS_TIMEOUT' ||
    /\btimed?\s*out\b/i.test(rawMessage);

  if (isTimeout) {
    const suffix =
      typeof options?.timeoutMs === 'number' && options.timeoutMs > 0
        ? ` after ${Math.round(options.timeoutMs)}ms`
        : '';
    return {
      isTimeout: true,
      offline: true,
      httpStatus: 504,
      errorCode: 'TIMEOUT',
      networkCode,
      safeMessage: `${targetLabel} request timed out${suffix}.`,
    };
  }

  const codeDetail = networkCode ? ` (${networkCode})` : '';
  return {
    isTimeout: false,
    offline: true,
    httpStatus: 502,
    errorCode: 'NETWORK_OFFLINE',
    networkCode,
    safeMessage: `Could not reach ${targetLabel} — network offline or upstream unreachable${codeDetail}.`,
  };
}

/**
 * Resolves the loopback Express backend origin used by Vite's standalone dev proxy.
 * Restricts target strictly to 127.0.0.1 to prevent SSRF or misrouted proxy targets.
 */
export function resolveViteApiProxyTarget(portEnv?: string | number): string {
  const parsed = Number.parseInt(String(portEnv ?? '3000'), 10);
  const safePort = Number.isInteger(parsed) && parsed >= 1 && parsed <= 65535 ? parsed : 3000;
  return `http://127.0.0.1:${safePort}`;
}

export interface KalshiProxyOfflineFallbackPayload {
  ok: false;
  offline: true;
  fallback: true;
  retryable: true;
  reachable: false;
  statusCode: 503;
  errorCode: 'PROXY_BACKEND_UNREACHABLE';
  path: string;
  checkedAt: string;
  error: string;
  message: string;
  // Optional shape compatibility for /api/kalshi/demo-proxy-check and /api/kalshi/portfolio callers
  latencyMs?: number;
  endpoint?: string;
  exchangeActive?: null;
  tradingActive?: null;
  connected?: false;
  byokConnected?: false;
  cashUsd?: number;
  balanceUsd?: number;
  portfolioValueUsd?: number;
  positions?: unknown[];
  orders?: unknown[];
  restingOrders?: unknown[];
}

/**
 * Builds a structured JSON fallback response returned by the Vite dev proxy
 * whenever the Express backend is offline or unreachable.
 */
export function buildKalshiProxyOfflinePayload(
  rawUrl: string | undefined,
  err?: unknown
): KalshiProxyOfflineFallbackPayload {
  const cleanPath = String(rawUrl || '/api/kalshi').split('?')[0] || '/api/kalshi';
  const networkCode = extractErrorCode(err);
  const detail = networkCode ? ` (${networkCode})` : '';
  const message = `Local API backend proxy is offline or unreachable${detail}. Using offline fallback until server reconnects.`;
  const checkedAt = new Date().toISOString();

  const base: KalshiProxyOfflineFallbackPayload = {
    ok: false,
    offline: true,
    fallback: true,
    retryable: true,
    reachable: false,
    statusCode: 503,
    errorCode: 'PROXY_BACKEND_UNREACHABLE',
    path: cleanPath,
    checkedAt,
    error: message,
    message,
  };

  if (cleanPath === '/api/kalshi/demo-proxy-check') {
    base.latencyMs = 1;
    base.endpoint = 'https://external-api.demo.kalshi.co/trade-api/v2/exchange/status';
    base.exchangeActive = null;
    base.tradingActive = null;
  } else if (cleanPath === '/api/kalshi/portfolio') {
    base.connected = false;
    base.byokConnected = false;
    base.cashUsd = 0;
    base.balanceUsd = 0;
    base.portfolioValueUsd = 0;
    base.positions = [];
    base.orders = [];
    base.restingOrders = [];
  }

  return base;
}

export interface ProxyErrorRequestLike {
  url?: string;
}

export interface ProxyErrorResponseLike {
  headersSent: boolean;
  writableEnded: boolean;
  writeHead: (statusCode: number, headers: Record<string, string>) => unknown;
  end: (chunk?: string) => unknown;
}

/**
 * Safely writes a structured HTTP 503 JSON offline fallback response from a Vite
 * http-proxy `error` event so clients never receive HTML error pages or hung sockets.
 */
export function writeViteProxyOfflineFallbackResponse(
  req: ProxyErrorRequestLike | Pick<IncomingMessage, 'url'>,
  res: ProxyErrorResponseLike | ServerResponse,
  err?: unknown
): void {
  if (res.writableEnded) return;
  const payload = buildKalshiProxyOfflinePayload(req?.url, err);
  if (!res.headersSent) {
    res.writeHead(503, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Proxy-Fallback': 'offline',
    });
  }
  res.end(JSON.stringify(payload));
}
