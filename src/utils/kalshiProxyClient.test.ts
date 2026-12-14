import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeKalshiDemoProxyHttpResponse,
  normalizeKalshiDemoProxyNetworkError,
} from './kalshiProxyClient';

test('normalizeKalshiDemoProxyHttpResponse parses healthy 200 JSON responses accurately', () => {
  const res = normalizeKalshiDemoProxyHttpResponse({
    httpStatus: 200,
    ok: true,
    contentType: 'application/json; charset=utf-8',
    bodyText: JSON.stringify({
      ok: true,
      reachable: true,
      offline: false,
      fallback: false,
      errorCode: 'OK',
      statusCode: 200,
      latencyMs: 92,
      endpoint: 'https://external-api.demo.kalshi.co/trade-api/v2/exchange/status',
      exchangeActive: true,
      tradingActive: true,
      checkedAt: '2026-12-12T18:00:00.000Z',
      message: 'Kalshi Demo API proxy reachable · Exchange & trading active',
    }),
    elapsedMs: 110,
  });

  assert.equal(res.ok, true);
  assert.equal(res.reachable, true);
  assert.equal(res.offline, false);
  assert.equal(res.fallback, false);
  assert.equal(res.errorCode, 'OK');
  assert.equal(res.latencyMs, 92);
  assert.equal(res.exchangeActive, true);
});

test('normalizeKalshiDemoProxyHttpResponse preserves structured 503 Vite proxy offline JSON message', () => {
  const res = normalizeKalshiDemoProxyHttpResponse({
    httpStatus: 503,
    ok: false,
    contentType: 'application/json; charset=utf-8',
    bodyText: JSON.stringify({
      ok: false,
      offline: true,
      fallback: true,
      reachable: false,
      statusCode: 503,
      errorCode: 'PROXY_BACKEND_UNREACHABLE',
      message: 'Local API backend proxy is offline or unreachable (ECONNREFUSED).',
    }),
    elapsedMs: 14,
  });

  assert.equal(res.ok, false);
  assert.equal(res.reachable, false);
  assert.equal(res.offline, true);
  assert.equal(res.fallback, true);
  assert.equal(res.errorCode, 'PROXY_BACKEND_UNREACHABLE');
  assert.equal(res.statusCode, 503);
  assert.ok(res.message.includes('ECONNREFUSED'));
});

test('normalizeKalshiDemoProxyHttpResponse detects non-JSON HTML fallback pages cleanly', () => {
  const res = normalizeKalshiDemoProxyHttpResponse({
    httpStatus: 502,
    ok: false,
    contentType: 'text/html; charset=utf-8',
    bodyText: '<html><body>502 Bad Gateway</body></html>',
    elapsedMs: 42,
  });

  assert.equal(res.ok, false);
  assert.equal(res.reachable, false);
  assert.equal(res.offline, true);
  assert.equal(res.fallback, true);
  assert.equal(res.errorCode, 'PROXY_BACKEND_UNREACHABLE');
  assert.ok(res.message.includes('non-JSON'));
});

test('normalizeKalshiDemoProxyNetworkError classifies browser offline, timeout, and fetch rejection', () => {
  const offlineRes = normalizeKalshiDemoProxyNetworkError({
    err: new TypeError('Failed to fetch'),
    elapsedMs: 5,
    navigatorOnline: false,
  });
  assert.equal(offlineRes.offline, true);
  assert.equal(offlineRes.fallback, true);
  assert.equal(offlineRes.errorCode, 'CLIENT_OFFLINE');
  assert.ok(offlineRes.message.toLowerCase().includes('offline'));

  const abortErr = new Error('signal is aborted without reason');
  abortErr.name = 'AbortError';
  const timeoutRes = normalizeKalshiDemoProxyNetworkError({
    err: abortErr,
    elapsedMs: 7502,
    timeoutMs: 7500,
    navigatorOnline: true,
  });
  assert.equal(timeoutRes.errorCode, 'TIMEOUT');
  assert.equal(timeoutRes.offline, true);
  assert.ok(timeoutRes.message.includes('7500ms'));

  const netRes = normalizeKalshiDemoProxyNetworkError({
    err: new TypeError('Failed to fetch'),
    elapsedMs: 18,
    navigatorOnline: true,
  });
  assert.equal(netRes.errorCode, 'NETWORK_OFFLINE');
  assert.equal(netRes.offline, true);
  assert.ok(netRes.message.includes('Failed to fetch'));
});
