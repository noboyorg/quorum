import {
  classifyKalshiNetworkError,
  type KalshiProxyErrorCode,
} from './kalshiProxyFallback';

export type KalshiEnvironment = 'prod' | 'demo';

export const KALSHI_PROD_ORIGIN = 'https://external-api.kalshi.com';
export const KALSHI_DEMO_ORIGIN = 'https://external-api.demo.kalshi.co';
export const KALSHI_TRADE_API_PREFIX = '/trade-api/v2';

export const KALSHI_CRYPTO_15M_SERIES = [
  'KXBTC15M',
  'KXETH15M',
  'KXSOL15M',
  'KXDOGE15M',
  'KXXRP15M',
] as const;

export const KALSHI_PUBLIC_CACHE_TTL_MS = 3000;
export const KALSHI_STALE_FALLBACK_MAX_AGE_MS = 5 * 60_000;

export function normalizeKalshiEnvironment(input: unknown): KalshiEnvironment {
  if (typeof input === 'string' && input.trim().toLowerCase() === 'demo') {
    return 'demo';
  }
  return 'prod';
}

export function resolveKalshiApiOrigin(env: unknown): string {
  return normalizeKalshiEnvironment(env) === 'demo'
    ? KALSHI_DEMO_ORIGIN
    : KALSHI_PROD_ORIGIN;
}

export function resolveKalshiTradeApiBaseUrl(env: unknown): string {
  return `${resolveKalshiApiOrigin(env)}${KALSHI_TRADE_API_PREFIX}`;
}

/**
 * Parse a Kalshi price that may arrive either as integer cents (0..100)
 * OR as a 2026 fixed-point dollar string/number (e.g. "0.7300" -> 73).
 */
export function parseKalshiPriceCents(
  centsCandidate: unknown,
  dollarsCandidate?: unknown,
  fallbackCents = 50
): number {
  if (dollarsCandidate !== undefined && dollarsCandidate !== null && dollarsCandidate !== '') {
    const parsedDollars =
      typeof dollarsCandidate === 'number'
        ? dollarsCandidate
        : Number.parseFloat(String(dollarsCandidate).trim());
    if (Number.isFinite(parsedDollars)) {
      const cents = Math.round(parsedDollars * 100);
      if (cents >= 0 && cents <= 100) {
        return cents;
      }
    }
  }
  if (centsCandidate !== undefined && centsCandidate !== null && centsCandidate !== '') {
    const parsedCents =
      typeof centsCandidate === 'number'
        ? centsCandidate
        : Number.parseFloat(String(centsCandidate).trim());
    if (Number.isFinite(parsedCents)) {
      const rounded = Math.round(parsedCents);
      if (rounded >= 0 && rounded <= 100) {
        return rounded;
      }
    }
  }
  return Math.max(0, Math.min(100, Math.round(fallbackCents)));
}

/**
 * Parse a Kalshi quantity/volume that may arrive as a number or fixed-point string (`*_fp`).
 */
export function parseKalshiQuantity(
  numCandidate: unknown,
  fpCandidate?: unknown,
  fallback = 0
): number {
  for (const candidate of [fpCandidate, numCandidate]) {
    if (candidate !== undefined && candidate !== null && candidate !== '') {
      const parsed =
        typeof candidate === 'number'
          ? candidate
          : Number.parseFloat(String(candidate).trim());
      if (Number.isFinite(parsed) && parsed >= 0) {
        return Number(parsed.toFixed(2));
      }
    }
  }
  return fallback;
}

export interface LiveKalshiMarketQuote {
  ticker: string;
  series_ticker: string;
  event_ticker: string;
  title: string;
  status: string;
  close_time: string;
  yes_bid: number;
  yes_ask: number;
  no_bid: number;
  no_ask: number;
  yes_bid_cents: number;
  yes_ask_cents: number;
  no_bid_cents: number;
  no_ask_cents: number;
  last_price_cents: number;
  volume: number;
  open_interest: number;
}

export function mapKalshiMarketToLiveQuote(
  raw: Record<string, unknown>,
  fallbackSeries?: string
): LiveKalshiMarketQuote {
  const ticker = String(raw.ticker || `${fallbackSeries || 'KXBTC15M'}-LIVE`).trim();
  const seriesTicker = String(
    raw.series_ticker || fallbackSeries || ticker.split('-')[0] || 'KXBTC15M'
  )
    .trim()
    .toUpperCase();
  const eventTicker = String(
    raw.event_ticker || ticker.split('-').slice(0, 2).join('-') || seriesTicker
  ).trim();

  const clampQuoteCents = (val: number) => Math.max(1, Math.min(99, Math.round(val)));

  const lastPriceCents = clampQuoteCents(
    parseKalshiPriceCents(
      raw.last_price ?? raw.last_price_cents,
      raw.last_price_dollars,
      50
    )
  );
  const rawYesBid = clampQuoteCents(
    parseKalshiPriceCents(
      raw.yes_bid ?? raw.yes_bid_cents,
      raw.yes_bid_dollars,
      Math.max(1, lastPriceCents - 1)
    )
  );
  const rawYesAsk = clampQuoteCents(
    parseKalshiPriceCents(
      raw.yes_ask ?? raw.yes_ask_cents,
      raw.yes_ask_dollars,
      Math.min(99, Math.max(rawYesBid, lastPriceCents))
    )
  );
  const yesBid = Math.min(rawYesBid, rawYesAsk);
  const yesAsk = Math.max(rawYesBid, rawYesAsk);

  const rawNoBid = clampQuoteCents(
    parseKalshiPriceCents(
      raw.no_bid ?? raw.no_bid_cents,
      raw.no_bid_dollars,
      Math.max(1, 100 - yesAsk)
    )
  );
  const rawNoAsk = clampQuoteCents(
    parseKalshiPriceCents(
      raw.no_ask ?? raw.no_ask_cents,
      raw.no_ask_dollars,
      Math.min(99, 100 - yesBid)
    )
  );
  const noBid = Math.min(rawNoBid, rawNoAsk);
  const noAsk = Math.max(rawNoBid, rawNoAsk);

  const volume = parseKalshiQuantity(raw.volume ?? raw.volume_24h, raw.volume_fp ?? raw.volume_24h_fp, 0);
  const openInterest = parseKalshiQuantity(raw.open_interest, raw.open_interest_fp, 0);

  return {
    ticker,
    series_ticker: seriesTicker,
    event_ticker: eventTicker,
    title: String(raw.title || raw.subtitle || `${seriesTicker} 15m crypto contract`).trim(),
    status: String(raw.status || 'open').trim(),
    close_time: String(raw.close_time || raw.expiration_time || new Date(Date.now() + 900_000).toISOString()),
    yes_bid: yesBid,
    yes_ask: yesAsk,
    no_bid: noBid,
    no_ask: noAsk,
    yes_bid_cents: yesBid,
    yes_ask_cents: yesAsk,
    no_bid_cents: noBid,
    no_ask_cents: noAsk,
    last_price_cents: lastPriceCents,
    volume,
    open_interest: openInterest,
  };
}

export interface LiveKalshiWhaleTrade {
  trade_id: string;
  ticker: string;
  created_time: string;
  count: number;
  yes_price_cents: number;
  no_price_cents: number;
  taker_side: 'yes' | 'no';
  notional_dollars: number;
}

export function mapKalshiTradeToWhaleItem(raw: Record<string, unknown>): LiveKalshiWhaleTrade {
  const ticker = String(raw.ticker || 'KXBTC15M').trim();
  const tradeId = String(raw.trade_id || `trd_${ticker}_${Date.now()}`).trim();
  const createdTime = String(raw.created_time || new Date().toISOString());
  const count = parseKalshiQuantity(raw.count, raw.count_fp, 1);
  const yesPriceCents = Math.max(
    1,
    Math.min(
      99,
      parseKalshiPriceCents(
        raw.yes_price ?? raw.yes_price_cents,
        raw.yes_price_dollars,
        50
      )
    )
  );
  const noPriceCents = Math.max(
    1,
    Math.min(
      99,
      parseKalshiPriceCents(
        raw.no_price ?? raw.no_price_cents,
        raw.no_price_dollars,
        Math.max(1, Math.min(99, 100 - yesPriceCents))
      )
    )
  );
  const takerSide: 'yes' | 'no' =
    String(raw.taker_side || 'yes').trim().toLowerCase() === 'no' ? 'no' : 'yes';
  const tradePriceCents = takerSide === 'yes' ? yesPriceCents : noPriceCents;
  const notionalDollars = Number(((count * tradePriceCents) / 100).toFixed(2));

  return {
    trade_id: tradeId,
    ticker,
    created_time: createdTime,
    count,
    yes_price_cents: yesPriceCents,
    no_price_cents: noPriceCents,
    taker_side: takerSide,
    notional_dollars: notionalDollars,
  };
}

export interface KalshiOrderPayloadInput {
  ticker: string;
  action: 'buy' | 'sell';
  side: 'yes' | 'no';
  count: number;
  limitPriceCents: number;
  clientOrderId: string;
}

export interface KalshiV2CreateOrderPayload {
  ticker: string;
  action: 'buy' | 'sell';
  side: 'yes' | 'no';
  type: 'limit';
  count: number;
  yes_price?: number;
  no_price?: number;
  client_order_id: string;
}

export function buildKalshiV2OrderPayload(
  input: KalshiOrderPayloadInput
): KalshiV2CreateOrderPayload {
  const clampedPrice = Math.max(1, Math.min(99, Math.round(input.limitPriceCents)));
  const clampedCount = Math.max(1, Math.min(25, Math.round(input.count)));
  const payload: KalshiV2CreateOrderPayload = {
    ticker: input.ticker.trim().toUpperCase(),
    action: input.action === 'sell' ? 'sell' : 'buy',
    side: input.side === 'no' ? 'no' : 'yes',
    type: 'limit',
    count: clampedCount,
    client_order_id: input.clientOrderId.trim(),
  };
  if (payload.side === 'yes') {
    payload.yes_price = clampedPrice;
  } else {
    payload.no_price = clampedPrice;
  }
  return payload;
}

export interface KalshiV2EventOrderPayload {
  ticker: string;
  side: 'bid' | 'ask';
  yes_price_dollars: string;
  count_fp: string;
  client_order_id: string;
  time_in_force: 'good_till_canceled';
  self_trade_prevention_type: 'taker_at_cross';
}

export function buildKalshiV2EventOrderPayload(
  input: KalshiOrderPayloadInput
): KalshiV2EventOrderPayload {
  const clampedPrice = Math.max(1, Math.min(99, Math.round(input.limitPriceCents)));
  const clampedCount = Math.max(1, Math.min(25, Math.round(input.count)));
  // In single-book Yes representation:
  // Buy YES or Sell NO => bid on Yes; Sell YES or Buy NO => ask on Yes (at 100 - noPrice)
  const isYesLeg = input.side !== 'no';
  const isBuy = input.action !== 'sell';
  const bookSide: 'bid' | 'ask' = (isYesLeg && isBuy) || (!isYesLeg && !isBuy) ? 'bid' : 'ask';
  const yesCents = isYesLeg ? clampedPrice : Math.max(1, Math.min(99, 100 - clampedPrice));
  return {
    ticker: input.ticker.trim().toUpperCase(),
    side: bookSide,
    yes_price_dollars: (yesCents / 100).toFixed(4),
    count_fp: clampedCount.toFixed(2),
    client_order_id: input.clientOrderId.trim(),
    time_in_force: 'good_till_canceled',
    self_trade_prevention_type: 'taker_at_cross',
  };
}

export function extractKalshiErrorMessage(statusCode: number, rawBodyText: string): string {
  const trimmed = rawBodyText.trim();
  if (trimmed) {
    try {
      const parsed = JSON.parse(trimmed) as Record<string, unknown>;
      const nestedError =
        parsed.error && typeof parsed.error === 'object'
          ? (parsed.error as Record<string, unknown>)
          : null;
      const msg =
        (typeof nestedError?.message === 'string' && nestedError.message) ||
        (typeof nestedError?.details === 'string' && nestedError.details) ||
        (typeof parsed.message === 'string' && parsed.message) ||
        (typeof parsed.error === 'string' && parsed.error) ||
        (typeof parsed.details === 'string' && parsed.details);
      if (msg) {
        const code =
          (typeof nestedError?.code === 'string' && nestedError.code) ||
          (typeof parsed.code === 'string' && parsed.code) ||
          '';
        return code ? `Kalshi HTTP ${statusCode} (${code}): ${msg}` : `Kalshi HTTP ${statusCode}: ${msg}`;
      }
    } catch {
      return `Kalshi HTTP ${statusCode}: ${trimmed.slice(0, 220)}`;
    }
  }
  return `Kalshi API returned HTTP ${statusCode}`;
}

export function isValidKalshiOrderId(orderId: string): boolean {
  const trimmed = orderId.trim();
  return trimmed.length >= 3 && trimmed.length <= 128 && /^[A-Za-z0-9._-]+$/.test(trimmed);
}

interface MarketsCacheEntry {
  fetchedAtMs: number;
  env: KalshiEnvironment;
  markets: LiveKalshiMarketQuote[];
}

interface TradesCacheEntry {
  fetchedAtMs: number;
  key: string;
  trades: LiveKalshiWhaleTrade[];
}

let cachedPublicMarkets: MarketsCacheEntry | null = null;
let cachedPublicTrades: TradesCacheEntry | null = null;

export function clearKalshiPublicCaches(): void {
  cachedPublicMarkets = null;
  cachedPublicTrades = null;
}

export async function fetchKalshiOpenCrypto15mMarkets(options?: {
  env?: KalshiEnvironment;
  timeoutMs?: number;
  nowMs?: number;
  fetchImpl?: typeof fetch;
}): Promise<{
  ok: boolean;
  markets: LiveKalshiMarketQuote[];
  cached: boolean;
  stale?: boolean;
  fallback?: boolean;
  offline?: boolean;
  error?: string;
}> {
  const env = normalizeKalshiEnvironment(options?.env);
  const nowMs = options?.nowMs ?? Date.now();
  const timeoutMs = options?.timeoutMs ?? 4000;
  const fetchFn = options?.fetchImpl ?? fetch;

  if (
    cachedPublicMarkets &&
    cachedPublicMarkets.env === env &&
    nowMs - cachedPublicMarkets.fetchedAtMs < KALSHI_PUBLIC_CACHE_TTL_MS &&
    cachedPublicMarkets.markets.length > 0
  ) {
    return {
      ok: true,
      markets: cachedPublicMarkets.markets,
      cached: true,
      stale: false,
      fallback: false,
      offline: false,
    };
  }

  const baseUrl = resolveKalshiTradeApiBaseUrl(env);
  const results = await Promise.allSettled(
    KALSHI_CRYPTO_15M_SERIES.map(async (series) => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const url = `${baseUrl}/markets?series_ticker=${encodeURIComponent(series)}&status=open&limit=5`;
        const resp = await fetchFn(url, {
          method: 'GET',
          headers: { Accept: 'application/json' },
          signal: controller.signal,
        });
        if (!resp.ok) {
          throw new Error(`HTTP ${resp.status}`);
        }
        const json = (await resp.json()) as { markets?: Record<string, unknown>[] };
        const rawMarkets = Array.isArray(json.markets) ? json.markets : [];
        if (rawMarkets.length === 0) return null;
        // Prefer the nearest closing open contract that is still tradable (not pinned at 1-2c/98-99c and >60s left)
        const sorted = [...rawMarkets].sort((a, b) => {
          const ta = Date.parse(String(a.close_time || '')) || Number.MAX_SAFE_INTEGER;
          const tb = Date.parse(String(b.close_time || '')) || Number.MAX_SAFE_INTEGER;
          return ta - tb;
        });
        const mappedCandidates = sorted.map((m) => ({
          quote: mapKalshiMarketToLiveQuote(m, series),
          closeMs: Date.parse(String(m.close_time || '')) || Number.MAX_SAFE_INTEGER,
        }));
        const tradable = mappedCandidates.find(
          (c) =>
            c.closeMs - nowMs > 60_000 &&
            c.quote.yes_ask_cents > 2 &&
            c.quote.yes_ask_cents < 98
        );
        return (tradable ?? mappedCandidates[0]).quote;
      } finally {
        clearTimeout(timer);
      }
    })
  );

  const liveMarkets: LiveKalshiMarketQuote[] = [];
  let lastErr: string | undefined;
  for (const res of results) {
    if (res.status === 'fulfilled' && res.value) {
      liveMarkets.push(res.value);
    } else if (res.status === 'rejected') {
      lastErr = res.reason instanceof Error ? res.reason.message : String(res.reason);
    }
  }

  if (liveMarkets.length === 0) {
    if (
      cachedPublicMarkets &&
      cachedPublicMarkets.env === env &&
      cachedPublicMarkets.markets.length > 0 &&
      nowMs - cachedPublicMarkets.fetchedAtMs <= KALSHI_STALE_FALLBACK_MAX_AGE_MS
    ) {
      return {
        ok: true,
        markets: cachedPublicMarkets.markets,
        cached: true,
        stale: true,
        fallback: true,
        offline: true,
        error: lastErr || 'Serving cached Kalshi markets while upstream is unreachable.',
      };
    }
    return {
      ok: false,
      markets: [],
      cached: false,
      stale: false,
      fallback: true,
      offline: true,
      error: lastErr || 'No open 15-minute crypto markets returned from Kalshi public API.',
    };
  }

  cachedPublicMarkets = {
    fetchedAtMs: nowMs,
    env,
    markets: liveMarkets,
  };

  return {
    ok: true,
    markets: liveMarkets,
    cached: false,
    stale: false,
    fallback: false,
    offline: false,
  };
}

export async function fetchKalshiPublicMarketTrades(options?: {
  env?: KalshiEnvironment;
  tickers?: string[];
  limit?: number;
  timeoutMs?: number;
  nowMs?: number;
  fetchImpl?: typeof fetch;
}): Promise<{
  ok: boolean;
  trades: LiveKalshiWhaleTrade[];
  cached: boolean;
  stale?: boolean;
  fallback?: boolean;
  offline?: boolean;
  error?: string;
}> {
  const env = normalizeKalshiEnvironment(options?.env);
  const nowMs = options?.nowMs ?? Date.now();
  const limit = Math.max(1, Math.min(100, options?.limit ?? 25));
  const timeoutMs = options?.timeoutMs ?? 4000;
  const fetchFn = options?.fetchImpl ?? fetch;
  const tickers = (options?.tickers || []).map((t) => t.trim()).filter(Boolean);
  const cacheKey = `${env}:${tickers.join(',')}:${limit}`;

  if (
    cachedPublicTrades &&
    cachedPublicTrades.key === cacheKey &&
    nowMs - cachedPublicTrades.fetchedAtMs < KALSHI_PUBLIC_CACHE_TTL_MS &&
    cachedPublicTrades.trades.length > 0
  ) {
    return {
      ok: true,
      trades: cachedPublicTrades.trades,
      cached: true,
      stale: false,
      fallback: false,
      offline: false,
    };
  }

  const baseUrl = resolveKalshiTradeApiBaseUrl(env);
  const targets = tickers.length > 0 ? tickers.slice(0, 3) : [''];

  const results = await Promise.allSettled(
    targets.map(async (ticker) => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const query = ticker
          ? `?ticker=${encodeURIComponent(ticker)}&limit=${limit}`
          : `?limit=${limit}`;
        const url = `${baseUrl}/markets/trades${query}`;
        const resp = await fetchFn(url, {
          method: 'GET',
          headers: { Accept: 'application/json' },
          signal: controller.signal,
        });
        if (!resp.ok) {
          throw new Error(`HTTP ${resp.status}`);
        }
        const json = (await resp.json()) as { trades?: Record<string, unknown>[] };
        const rawTrades = Array.isArray(json.trades) ? json.trades : [];
        return rawTrades.map((t) => mapKalshiTradeToWhaleItem(t));
      } finally {
        clearTimeout(timer);
      }
    })
  );

  const collected: LiveKalshiWhaleTrade[] = [];
  let lastErr: string | undefined;
  for (const res of results) {
    if (res.status === 'fulfilled') {
      collected.push(...res.value);
    } else {
      lastErr = res.reason instanceof Error ? res.reason.message : String(res.reason);
    }
  }

  if (collected.length === 0) {
    if (
      cachedPublicTrades &&
      cachedPublicTrades.key === cacheKey &&
      cachedPublicTrades.trades.length > 0 &&
      nowMs - cachedPublicTrades.fetchedAtMs <= KALSHI_STALE_FALLBACK_MAX_AGE_MS
    ) {
      return {
        ok: true,
        trades: cachedPublicTrades.trades,
        cached: true,
        stale: true,
        fallback: true,
        offline: true,
        error: lastErr || 'Serving cached Kalshi public trades while upstream is unreachable.',
      };
    }
    return {
      ok: false,
      trades: [],
      cached: false,
      stale: false,
      fallback: true,
      offline: true,
      error: lastErr || 'No public trades returned from Kalshi.',
    };
  }

  collected.sort(
    (a, b) => (Date.parse(b.created_time) || 0) - (Date.parse(a.created_time) || 0)
  );
  const topTrades = collected.slice(0, limit);

  cachedPublicTrades = {
    fetchedAtMs: nowMs,
    key: cacheKey,
    trades: topTrades,
  };

  return {
    ok: true,
    trades: topTrades,
    cached: false,
    stale: false,
    fallback: false,
    offline: false,
  };
}

export interface KalshiDemoProxyCheckResult {
  ok: boolean;
  reachable: boolean;
  offline: boolean;
  fallback: boolean;
  errorCode: KalshiProxyErrorCode;
  statusCode: number | null;
  latencyMs: number;
  endpoint: string;
  exchangeActive: boolean | null;
  tradingActive: boolean | null;
  checkedAt: string;
  message: string;
}

/**
 * Probes connectivity from the QUORUM backend server to the hardcoded Kalshi Demo
 * Trade API v2 public `/exchange/status` endpoint. Uses zero user-supplied URLs
 * (SSRF-safe) and requires no private key material.
 */
export async function probeKalshiDemoProxyConnectivity(options?: {
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
  nowMs?: () => number;
}): Promise<KalshiDemoProxyCheckResult> {
  const timeoutMs = Math.max(500, Math.min(10_000, options?.timeoutMs ?? 4500));
  const fetchFn = options?.fetchImpl ?? fetch;
  const clock = options?.nowMs ?? (() => Date.now());
  const endpoint = `${resolveKalshiTradeApiBaseUrl('demo')}/exchange/status`;

  const startedAt = clock();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const resp = await fetchFn(endpoint, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'User-Agent': 'quorum-terminal-proxy-check/1.0',
      },
      signal: controller.signal,
    });
    const latencyMs = Math.max(0, Math.round(clock() - startedAt));
    const checkedAt = new Date().toISOString();

    if (!resp.ok) {
      const rawBodyText = await resp.text().catch(() => '');
      const detail = extractKalshiErrorMessage(resp.status, rawBodyText);
      const isOfflineStatus = resp.status === 502 || resp.status === 503 || resp.status === 504;
      return {
        ok: false,
        reachable: false,
        offline: isOfflineStatus,
        fallback: true,
        errorCode: resp.status === 504 ? 'TIMEOUT' : 'UPSTREAM_HTTP_ERROR',
        statusCode: resp.status,
        latencyMs,
        endpoint,
        exchangeActive: null,
        tradingActive: null,
        checkedAt,
        message: detail,
      };
    }

    const contentType = (resp.headers?.get('content-type') || '').toLowerCase();
    const rawBodyText = await resp.text().catch(() => '');
    let payload: Record<string, unknown> | null = null;
    if (rawBodyText.trim()) {
      try {
        const parsed = JSON.parse(rawBodyText);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          payload = parsed as Record<string, unknown>;
        }
      } catch {
        payload = null;
      }
    }

    const looksLikeHtmlOrInvalid =
      !payload || (contentType.length > 0 && !contentType.includes('json'));
    if (looksLikeHtmlOrInvalid) {
      return {
        ok: false,
        reachable: false,
        offline: false,
        fallback: true,
        errorCode: 'INVALID_RESPONSE',
        statusCode: resp.status,
        latencyMs,
        endpoint,
        exchangeActive: null,
        tradingActive: null,
        checkedAt,
        message:
          'Kalshi Demo API returned a non-JSON payload (possible network gateway or maintenance page).',
      };
    }

    const exchangeActive =
      typeof payload.exchange_active === 'boolean' ? payload.exchange_active : null;
    const tradingActive =
      typeof payload.trading_active === 'boolean' ? payload.trading_active : null;

    const statusSummary =
      exchangeActive === true && tradingActive === true
        ? 'Kalshi Demo API proxy reachable · Exchange & trading active'
        : exchangeActive === true
          ? 'Kalshi Demo API proxy reachable · Exchange active'
          : 'Kalshi Demo API proxy reachable (HTTP 200)';

    return {
      ok: true,
      reachable: true,
      offline: false,
      fallback: false,
      errorCode: 'OK',
      statusCode: resp.status,
      latencyMs,
      endpoint,
      exchangeActive,
      tradingActive,
      checkedAt,
      message: statusSummary,
    };
  } catch (err) {
    const latencyMs = Math.max(0, Math.round(clock() - startedAt));
    const classified = classifyKalshiNetworkError(err, {
      timeoutMs,
      targetLabel: 'Kalshi Demo API',
    });

    return {
      ok: false,
      reachable: false,
      offline: classified.offline,
      fallback: true,
      errorCode: classified.errorCode,
      statusCode: null,
      latencyMs,
      endpoint,
      exchangeActive: null,
      tradingActive: null,
      checkedAt: new Date().toISOString(),
      message: classified.safeMessage,
    };
  } finally {
    clearTimeout(timer);
  }
}

