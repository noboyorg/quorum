import test from 'node:test';
import assert from 'node:assert/strict';
import {
  KALSHI_DEMO_ORIGIN,
  KALSHI_PROD_ORIGIN,
  buildKalshiV2OrderPayload,
  buildKalshiV2EventOrderPayload,
  clearKalshiPublicCaches,
  extractKalshiErrorMessage,
  fetchKalshiOpenCrypto15mMarkets,
  fetchKalshiPublicMarketTrades,
  isValidKalshiOrderId,
  mapKalshiMarketToLiveQuote,
  mapKalshiTradeToWhaleItem,
  parseKalshiPriceCents,
  parseKalshiQuantity,
  probeKalshiDemoProxyConnectivity,
  resolveKalshiApiOrigin,
  resolveKalshiTradeApiBaseUrl,
} from './kalshiApiV2';

test('resolveKalshiApiOrigin switches cleanly between Prod and Demo URLs', () => {
  assert.equal(resolveKalshiApiOrigin('prod'), KALSHI_PROD_ORIGIN);
  assert.equal(resolveKalshiApiOrigin('demo'), KALSHI_DEMO_ORIGIN);
  assert.equal(resolveKalshiApiOrigin('DEMO'), KALSHI_DEMO_ORIGIN);
  assert.equal(resolveKalshiApiOrigin(undefined), KALSHI_PROD_ORIGIN);
  assert.equal(
    resolveKalshiTradeApiBaseUrl('prod'),
    'https://external-api.kalshi.com/trade-api/v2'
  );
  assert.equal(
    resolveKalshiTradeApiBaseUrl('demo'),
    'https://external-api.demo.kalshi.co/trade-api/v2'
  );
});

test('parseKalshiPriceCents handles both integer cents and 2026 fixed-point dollar strings', () => {
  assert.equal(parseKalshiPriceCents(73, undefined), 73);
  assert.equal(parseKalshiPriceCents(undefined, '0.7300'), 73);
  assert.equal(parseKalshiPriceCents(50, '0.6450'), 65);
  assert.equal(parseKalshiPriceCents(undefined, undefined, 42), 42);
});

test('parseKalshiQuantity handles numeric and *_fp fixed-point string quantities', () => {
  assert.equal(parseKalshiQuantity(125, undefined), 125);
  assert.equal(parseKalshiQuantity(undefined, '831648.82'), 831648.82);
  assert.equal(parseKalshiQuantity(10, '24.50'), 24.5);
});

test('mapKalshiMarketToLiveQuote maps fixed-point Kalshi market response accurately', () => {
  const quote = mapKalshiMarketToLiveQuote(
    {
      ticker: 'KXBTC15M-26DEC012015-00',
      series_ticker: 'KXBTC15M',
      event_ticker: 'KXBTC15M-26DEC012015',
      title: 'BTC price up in next 15 mins?',
      status: 'open',
      close_time: '2026-12-01T20:15:00Z',
      yes_bid_dollars: '0.6100',
      yes_ask_dollars: '0.6300',
      no_bid_dollars: '0.3700',
      no_ask_dollars: '0.3900',
      last_price_dollars: '0.6200',
      volume_fp: '14210.50',
      open_interest_fp: '5100.25',
    },
    'KXBTC15M'
  );
  assert.equal(quote.ticker, 'KXBTC15M-26DEC012015-00');
  assert.equal(quote.yes_bid, 61);
  assert.equal(quote.yes_ask, 63);
  assert.equal(quote.yes_ask_cents, 63);
  assert.equal(quote.no_bid_cents, 37);
  assert.equal(quote.no_ask_cents, 39);
  assert.equal(quote.volume, 14210.5);
  assert.equal(quote.open_interest, 5100.25);
});

test('mapKalshiMarketToLiveQuote clamps boundary 0c and 100c quotes strictly to 1c-99c with bid <= ask', () => {
  const highExtreme = mapKalshiMarketToLiveQuote(
    {
      ticker: 'KXBTC15M-26DEC181500-00',
      series_ticker: 'KXBTC15M',
      yes_bid_cents: 100,
      yes_ask_cents: 100,
      no_bid_cents: 0,
      no_ask_cents: 0,
      last_price_cents: 100,
    },
    'KXBTC15M'
  );
  assert.equal(highExtreme.yes_bid_cents, 99);
  assert.equal(highExtreme.yes_ask_cents, 99);
  assert.equal(highExtreme.no_bid_cents, 1);
  assert.equal(highExtreme.no_ask_cents, 1);
  assert.equal(highExtreme.last_price_cents, 99);

  const lowExtreme = mapKalshiMarketToLiveQuote(
    {
      ticker: 'KXSOL15M-26DEC181500-00',
      series_ticker: 'KXSOL15M',
      yes_bid_dollars: '0.0000',
      yes_ask_dollars: '0.0000',
      no_bid_dollars: '1.0000',
      no_ask_dollars: '1.0000',
      last_price_dollars: '0.0000',
    },
    'KXSOL15M'
  );
  assert.equal(lowExtreme.yes_bid_cents, 1);
  assert.equal(lowExtreme.yes_ask_cents, 1);
  assert.equal(lowExtreme.no_bid_cents, 99);
  assert.equal(lowExtreme.no_ask_cents, 99);
  assert.ok(lowExtreme.yes_bid_cents <= lowExtreme.yes_ask_cents);
  assert.ok(lowExtreme.no_bid_cents <= lowExtreme.no_ask_cents);
});

test('mapKalshiTradeToWhaleItem computes notional dollars from taker side and fixed-point count', () => {
  const trade = mapKalshiTradeToWhaleItem({
    trade_id: 'trd-abc-123',
    ticker: 'KXETH15M-26DEC012015-00',
    created_time: '2026-12-01T20:02:00Z',
    count_fp: '200.00',
    yes_price_dollars: '0.5500',
    no_price_dollars: '0.4500',
    taker_side: 'yes',
  });
  assert.equal(trade.trade_id, 'trd-abc-123');
  assert.equal(trade.count, 200);
  assert.equal(trade.yes_price_cents, 55);
  assert.equal(trade.notional_dollars, 110);
});

test('mapKalshiTradeToWhaleItem clamps boundary 0c and 100c prices strictly to 1c-99c', () => {
  const zeroYes = mapKalshiTradeToWhaleItem({
    trade_id: 'trd-zero',
    ticker: 'KXSOL15M-26DEC181500-00',
    count: 10,
    yes_price: 0,
    taker_side: 'yes',
  });
  assert.equal(zeroYes.yes_price_cents, 1);
  assert.equal(zeroYes.no_price_cents, 99);
  assert.equal(zeroYes.notional_dollars, 0.1);

  const hundredYes = mapKalshiTradeToWhaleItem({
    trade_id: 'trd-hundred',
    ticker: 'KXBTC15M-26DEC181500-00',
    count: 10,
    yes_price_dollars: '1.0000',
    no_price_dollars: '0.0000',
    taker_side: 'no',
  });
  assert.equal(hundredYes.yes_price_cents, 99);
  assert.equal(hundredYes.no_price_cents, 1);
  assert.equal(hundredYes.notional_dollars, 0.1);
});

test('buildKalshiV2OrderPayload populates side-specific price and client_order_id', () => {
  const yesOrder = buildKalshiV2OrderPayload({
    ticker: 'kxbtc15m-26dec012015-00',
    action: 'buy',
    side: 'yes',
    count: 3,
    limitPriceCents: 61,
    clientOrderId: 'cid-123',
  });
  assert.deepEqual(yesOrder, {
    ticker: 'KXBTC15M-26DEC012015-00',
    action: 'buy',
    side: 'yes',
    type: 'limit',
    count: 3,
    yes_price: 61,
    client_order_id: 'cid-123',
  });

  const noOrder = buildKalshiV2OrderPayload({
    ticker: 'KXSOL15M-26DEC012015-00',
    action: 'sell',
    side: 'no',
    count: 25,
    limitPriceCents: 38,
    clientOrderId: 'cid-456',
  });
  assert.equal(noOrder.no_price, 38);
  assert.equal(noOrder.yes_price, undefined);
  assert.equal(noOrder.count, 25);
});

test('buildKalshiV2EventOrderPayload converts YES/NO buy/sell to single-book bid/ask fixed-point strings', () => {
  const buyYes = buildKalshiV2EventOrderPayload({
    ticker: 'KXBTC15M-26DEC020030-30',
    action: 'buy',
    side: 'yes',
    count: 2,
    limitPriceCents: 49,
    clientOrderId: 'cid-v2-yes',
  });
  assert.equal(buyYes.side, 'bid');
  assert.equal(buyYes.yes_price_dollars, '0.4900');
  assert.equal(buyYes.count_fp, '2.00');

  const buyNo = buildKalshiV2EventOrderPayload({
    ticker: 'KXBTC15M-26DEC020030-30',
    action: 'buy',
    side: 'no',
    count: 5,
    limitPriceCents: 62,
    clientOrderId: 'cid-v2-no',
  });
  assert.equal(buyNo.side, 'ask');
  assert.equal(buyNo.yes_price_dollars, '0.3800');
  assert.equal(buyNo.count_fp, '5.00');
});

test('extractKalshiErrorMessage surfaces Kalshi JSON error codes cleanly', () => {
  assert.equal(
    extractKalshiErrorMessage(
      401,
      JSON.stringify({ error: { code: 'UNAUTHORIZED', message: 'Invalid signature' } })
    ),
    'Kalshi HTTP 401 (UNAUTHORIZED): Invalid signature'
  );
  assert.equal(extractKalshiErrorMessage(503, ''), 'Kalshi API returned HTTP 503');
  assert.equal(isValidKalshiOrderId('ord-123_abc.45'), true);
  assert.equal(isValidKalshiOrderId('../etc/passwd'), false);
});

test('fetchKalshiOpenCrypto15mMarkets caches responses for 3 seconds', async () => {
  clearKalshiPublicCaches();
  let fetchCount = 0;
  const fakeFetch: typeof fetch = (async (input: RequestInfo | URL) => {
    fetchCount++;
    const url = String(input);
    const match = url.match(/series_ticker=([A-Z0-9]+)/);
    const series = match?.[1] || 'KXBTC15M';
    return new Response(
      JSON.stringify({
        markets: [
          {
            ticker: `${series}-26DEC012015-00`,
            series_ticker: series,
            title: `${series} live`,
            status: 'open',
            close_time: '2026-12-01T20:15:00Z',
            yes_bid: 54,
            yes_ask: 56,
            no_bid: 44,
            no_ask: 46,
            volume: 1200,
          },
        ],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }) as typeof fetch;

  const first = await fetchKalshiOpenCrypto15mMarkets({
    env: 'prod',
    nowMs: 10_000,
    fetchImpl: fakeFetch,
  });
  assert.equal(first.ok, true);
  assert.equal(first.cached, false);
  assert.equal(first.markets.length, 5);
  assert.equal(fetchCount, 5);

  const second = await fetchKalshiOpenCrypto15mMarkets({
    env: 'prod',
    nowMs: 11_500,
    fetchImpl: fakeFetch,
  });
  assert.equal(second.ok, true);
  assert.equal(second.cached, true);
  assert.equal(fetchCount, 5);

  const tradesRes = await fetchKalshiPublicMarketTrades({
    env: 'prod',
    tickers: ['KXBTC15M-26DEC012015-00'],
    nowMs: 12_000,
    fetchImpl: (async () =>
      new Response(
        JSON.stringify({
          trades: [
            {
              trade_id: 't-1',
              ticker: 'KXBTC15M-26DEC012015-00',
              created_time: '2026-12-01T20:05:00Z',
              count: 15,
              yes_price: 56,
              no_price: 44,
              taker_side: 'yes',
            },
          ],
        }),
        { status: 200 }
      )) as typeof fetch,
  });
  assert.equal(tradesRes.ok, true);
  assert.equal(tradesRes.trades.length, 1);
  assert.equal(tradesRes.trades[0].ticker, 'KXBTC15M-26DEC012015-00');
});

test('probeKalshiDemoProxyConnectivity verifies Demo /exchange/status, latency, and handles upstream/network errors cleanly', async () => {
  let requestedUrl = '';
  let tick = 1000;
  const clock = () => {
    const val = tick;
    tick += 84;
    return val;
  };

  const okRes = await probeKalshiDemoProxyConnectivity({
    nowMs: clock,
    fetchImpl: (async (url: string | URL | Request) => {
      requestedUrl = String(url);
      return new Response(
        JSON.stringify({ exchange_active: true, trading_active: true }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as typeof fetch,
  });

  assert.equal(
    requestedUrl,
    'https://external-api.demo.kalshi.co/trade-api/v2/exchange/status'
  );
  assert.equal(okRes.ok, true);
  assert.equal(okRes.reachable, true);
  assert.equal(okRes.statusCode, 200);
  assert.equal(okRes.latencyMs, 84);
  assert.equal(okRes.exchangeActive, true);
  assert.equal(okRes.tradingActive, true);

  const errRes = await probeKalshiDemoProxyConnectivity({
    fetchImpl: (async () =>
      new Response(JSON.stringify({ message: 'maintenance window' }), {
        status: 503,
        headers: { 'Content-Type': 'application/json' },
      })) as typeof fetch,
  });
  assert.equal(errRes.ok, false);
  assert.equal(errRes.reachable, false);
  assert.equal(errRes.offline, true);
  assert.equal(errRes.fallback, true);
  assert.equal(errRes.errorCode, 'UPSTREAM_HTTP_ERROR');
  assert.equal(errRes.statusCode, 503);
  assert.ok(errRes.message.includes('503'));

  const htmlRes = await probeKalshiDemoProxyConnectivity({
    fetchImpl: (async () =>
      new Response('<html><body>Maintenance Portal</body></html>', {
        status: 200,
        headers: { 'Content-Type': 'text/html' },
      })) as typeof fetch,
  });
  assert.equal(htmlRes.ok, false);
  assert.equal(htmlRes.reachable, false);
  assert.equal(htmlRes.fallback, true);
  assert.equal(htmlRes.errorCode, 'INVALID_RESPONSE');

  const abortErr = new Error('The operation was aborted');
  abortErr.name = 'AbortError';
  const timeoutErr = await probeKalshiDemoProxyConnectivity({
    timeoutMs: 1200,
    fetchImpl: (async () => {
      throw abortErr;
    }) as typeof fetch,
  });
  assert.equal(timeoutErr.ok, false);
  assert.equal(timeoutErr.reachable, false);
  assert.equal(timeoutErr.offline, true);
  assert.equal(timeoutErr.errorCode, 'TIMEOUT');
  assert.ok(timeoutErr.message.includes('1200ms'));

  const netErr = await probeKalshiDemoProxyConnectivity({
    fetchImpl: (async () => {
      throw Object.assign(new Error('connect ECONNREFUSED'), { code: 'ECONNREFUSED' });
    }) as typeof fetch,
  });
  assert.equal(netErr.ok, false);
  assert.equal(netErr.reachable, false);
  assert.equal(netErr.offline, true);
  assert.equal(netErr.fallback, true);
  assert.equal(netErr.errorCode, 'NETWORK_OFFLINE');
  assert.equal(netErr.statusCode, null);
  assert.ok(netErr.message.includes('ECONNREFUSED'));
});

test('fetchKalshiOpenCrypto15mMarkets falls back to stale cache when upstream goes offline within 5 minutes', async () => {
  clearKalshiPublicCaches();
  const okFetch: typeof fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    const match = url.match(/series_ticker=([A-Z0-9]+)/);
    const series = match?.[1] || 'KXBTC15M';
    return new Response(
      JSON.stringify({
        markets: [
          {
            ticker: `${series}-26DEC012015-00`,
            series_ticker: series,
            title: `${series} live`,
            status: 'open',
            close_time: '2026-12-01T20:15:00Z',
            yes_bid: 54,
            yes_ask: 56,
            no_bid: 44,
            no_ask: 46,
            volume: 1200,
          },
        ],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }) as typeof fetch;

  const initial = await fetchKalshiOpenCrypto15mMarkets({
    env: 'prod',
    nowMs: 100_000,
    fetchImpl: okFetch,
  });
  assert.equal(initial.ok, true);
  assert.equal(initial.stale, false);

  const offlineFetch: typeof fetch = (async () => {
    throw new Error('ENOTFOUND external-api.kalshi.com');
  }) as typeof fetch;

  // 10 seconds later (past 3s fresh TTL, within 5m stale fallback window)
  const staleFallback = await fetchKalshiOpenCrypto15mMarkets({
    env: 'prod',
    nowMs: 110_000,
    fetchImpl: offlineFetch,
  });
  assert.equal(staleFallback.ok, true);
  assert.equal(staleFallback.cached, true);
  assert.equal(staleFallback.stale, true);
  assert.equal(staleFallback.fallback, true);
  assert.equal(staleFallback.offline, true);
  assert.equal(staleFallback.markets.length, 5);

  // After clearing cache, offline returns ok: false with offline/fallback flags
  clearKalshiPublicCaches();
  const coldOffline = await fetchKalshiOpenCrypto15mMarkets({
    env: 'prod',
    nowMs: 120_000,
    fetchImpl: offlineFetch,
  });
  assert.equal(coldOffline.ok, false);
  assert.equal(coldOffline.offline, true);
  assert.equal(coldOffline.fallback, true);
  assert.deepEqual(coldOffline.markets, []);
});
