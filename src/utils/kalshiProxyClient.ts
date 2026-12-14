export type KalshiDemoProxyErrorCode =
  | 'OK'
  | 'TIMEOUT'
  | 'NETWORK_OFFLINE'
  | 'UPSTREAM_HTTP_ERROR'
  | 'INVALID_RESPONSE'
  | 'PROXY_BACKEND_UNREACHABLE'
  | 'CLIENT_OFFLINE';

export interface KalshiDemoProxyCheckNormalized {
  ok: boolean;
  reachable: boolean;
  offline: boolean;
  fallback: boolean;
  errorCode: KalshiDemoProxyErrorCode;
  statusCode: number | null;
  latencyMs: number;
  endpoint: string;
  exchangeActive: boolean | null;
  tradingActive: boolean | null;
  checkedAt: string;
  message: string;
}

export const DEFAULT_KALSHI_DEMO_ENDPOINT =
  'https://external-api.demo.kalshi.co/trade-api/v2/exchange/status';

function clampLatencyMs(value: unknown, fallbackMs: number): number {
  const num = Number(value);
  if (Number.isFinite(num) && num >= 0) {
    return Math.round(num);
  }
  return Math.max(1, Math.round(fallbackMs));
}

/**
 * Normalizes any HTTP response (200 JSON, 503 offline fallback JSON, 429 rate-limit JSON,
 * or unexpected non-JSON HTML error page) from GET /api/kalshi/demo-proxy-check.
 */
export function normalizeKalshiDemoProxyHttpResponse(input: {
  httpStatus: number;
  ok: boolean;
  contentType: string;
  bodyText: string;
  elapsedMs: number;
  nowIso?: string;
}): KalshiDemoProxyCheckNormalized {
  const checkedAt = input.nowIso ?? new Date().toISOString();
  const isJsonHeader = input.contentType.toLowerCase().includes('application/json');
  let parsed: Record<string, unknown> | null = null;

  if (input.bodyText.trim()) {
    try {
      const candidate = JSON.parse(input.bodyText);
      if (candidate && typeof candidate === 'object' && !Array.isArray(candidate)) {
        parsed = candidate as Record<string, unknown>;
      }
    } catch {
      parsed = null;
    }
  }

  if (!parsed || !isJsonHeader) {
    const isOfflineStatus =
      input.httpStatus === 502 || input.httpStatus === 503 || input.httpStatus === 504;
    return {
      ok: false,
      reachable: false,
      offline: isOfflineStatus,
      fallback: true,
      errorCode: isOfflineStatus ? 'PROXY_BACKEND_UNREACHABLE' : 'INVALID_RESPONSE',
      statusCode: input.httpStatus || null,
      latencyMs: Math.max(1, Math.round(input.elapsedMs)),
      endpoint: DEFAULT_KALSHI_DEMO_ENDPOINT,
      exchangeActive: null,
      tradingActive: null,
      checkedAt,
      message: !isJsonHeader
        ? `Proxy returned non-JSON response (HTTP ${input.httpStatus || 0}) — check Express/Vite proxy routing.`
        : `Backend proxy returned HTTP ${input.httpStatus || 0} with invalid JSON payload.`,
    };
  }

  const reachable = Boolean(parsed.reachable) && input.ok;
  const serverStatusCode =
    typeof parsed.statusCode === 'number'
      ? parsed.statusCode
      : input.ok
        ? null
        : input.httpStatus || null;
  const offline =
    Boolean(parsed.offline) ||
    input.httpStatus === 502 ||
    input.httpStatus === 503 ||
    input.httpStatus === 504 ||
    (!reachable && serverStatusCode === null);
  const fallback = Boolean(parsed.fallback) || !input.ok || offline;

  const rawCode = typeof parsed.errorCode === 'string' ? parsed.errorCode : '';
  let errorCode: KalshiDemoProxyErrorCode;
  if (
    rawCode === 'OK' ||
    rawCode === 'TIMEOUT' ||
    rawCode === 'NETWORK_OFFLINE' ||
    rawCode === 'UPSTREAM_HTTP_ERROR' ||
    rawCode === 'INVALID_RESPONSE' ||
    rawCode === 'PROXY_BACKEND_UNREACHABLE' ||
    rawCode === 'CLIENT_OFFLINE'
  ) {
    errorCode = rawCode;
  } else if (reachable) {
    errorCode = 'OK';
  } else if (input.httpStatus === 504) {
    errorCode = 'TIMEOUT';
  } else if (input.httpStatus === 503) {
    errorCode = 'PROXY_BACKEND_UNREACHABLE';
  } else if (offline) {
    errorCode = 'NETWORK_OFFLINE';
  } else {
    errorCode = 'UPSTREAM_HTTP_ERROR';
  }

  const rawMessage =
    (typeof parsed.message === 'string' && parsed.message.trim()) ||
    (typeof parsed.error === 'string' && parsed.error.trim()) ||
    (reachable
      ? 'Kalshi Demo API proxy reachable'
      : `Backend proxy returned HTTP ${input.httpStatus || serverStatusCode || 503}`);

  return {
    ok: Boolean(parsed.ok) && input.ok,
    reachable,
    offline,
    fallback,
    errorCode,
    statusCode: serverStatusCode,
    latencyMs: clampLatencyMs(parsed.latencyMs, input.elapsedMs),
    endpoint:
      typeof parsed.endpoint === 'string' && parsed.endpoint.trim()
        ? parsed.endpoint
        : DEFAULT_KALSHI_DEMO_ENDPOINT,
    exchangeActive: typeof parsed.exchangeActive === 'boolean' ? parsed.exchangeActive : null,
    tradingActive: typeof parsed.tradingActive === 'boolean' ? parsed.tradingActive : null,
    checkedAt:
      typeof parsed.checkedAt === 'string' && parsed.checkedAt.trim()
        ? parsed.checkedAt
        : checkedAt,
    message: rawMessage,
  };
}

/**
 * Normalizes client-side fetch rejections (offline browser, aborted timeout,
 * dropped connection) into a structured offline fallback result.
 */
export function normalizeKalshiDemoProxyNetworkError(input: {
  err: unknown;
  elapsedMs: number;
  timeoutMs?: number;
  navigatorOnline?: boolean;
  nowIso?: string;
}): KalshiDemoProxyCheckNormalized {
  const checkedAt = input.nowIso ?? new Date().toISOString();
  const isTimeout =
    input.err instanceof Error &&
    (input.err.name === 'AbortError' || input.err.name === 'TimeoutError');
  const isBrowserOffline = input.navigatorOnline === false;

  let errorCode: KalshiDemoProxyErrorCode = 'NETWORK_OFFLINE';
  let message = 'Proxy request failed — local backend or network is offline.';

  if (isBrowserOffline) {
    errorCode = 'CLIENT_OFFLINE';
    message = 'Browser is offline — reconnect to the network before testing the Kalshi proxy.';
  } else if (isTimeout) {
    errorCode = 'TIMEOUT';
    const ms = input.timeoutMs ? ` after ${input.timeoutMs}ms` : '';
    message = `Kalshi proxy check timed out${ms} — backend or upstream did not respond in time.`;
  } else if (input.err instanceof Error && input.err.message) {
    const clean = input.err.message.slice(0, 120);
    message = `Network fallback: could not reach /api/kalshi/demo-proxy-check (${clean}).`;
  }

  return {
    ok: false,
    reachable: false,
    offline: true,
    fallback: true,
    errorCode,
    statusCode: null,
    latencyMs: Math.max(1, Math.round(input.elapsedMs)),
    endpoint: DEFAULT_KALSHI_DEMO_ENDPOINT,
    exchangeActive: null,
    tradingActive: null,
    checkedAt,
    message,
  };
}
