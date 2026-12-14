import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildKalshiProxyOfflinePayload,
  classifyKalshiNetworkError,
  resolveViteApiProxyTarget,
  writeViteProxyOfflineFallbackResponse,
} from './kalshiProxyFallback';

test('resolveViteApiProxyTarget restricts proxy target to loopback 127.0.0.1 and validates port bounds', () => {
  assert.equal(resolveViteApiProxyTarget(undefined), 'http://127.0.0.1:3000');
  assert.equal(resolveViteApiProxyTarget('3000'), 'http://127.0.0.1:3000');
  assert.equal(resolveViteApiProxyTarget('8080'), 'http://127.0.0.1:8080');
  assert.equal(resolveViteApiProxyTarget('invalid'), 'http://127.0.0.1:3000');
  assert.equal(resolveViteApiProxyTarget('99999'), 'http://127.0.0.1:3000');
  assert.equal(resolveViteApiProxyTarget('-1'), 'http://127.0.0.1:3000');
});

test('classifyKalshiNetworkError distinguishes timeouts (504) from offline/DNS errors (502)', () => {
  const abortErr = new Error('The operation was aborted');
  abortErr.name = 'AbortError';
  const timeoutRes = classifyKalshiNetworkError(abortErr, {
    timeoutMs: 4500,
    targetLabel: 'Kalshi Demo API',
  });
  assert.equal(timeoutRes.isTimeout, true);
  assert.equal(timeoutRes.offline, true);
  assert.equal(timeoutRes.httpStatus, 504);
  assert.equal(timeoutRes.errorCode, 'TIMEOUT');
  assert.ok(timeoutRes.safeMessage.includes('4500ms'));

  const refusedErr = Object.assign(new Error('connect ECONNREFUSED 127.0.0.1:3000'), {
    code: 'ECONNREFUSED',
  });
  const offlineRes = classifyKalshiNetworkError(refusedErr, {
    targetLabel: 'Kalshi Trade API v2',
  });
  assert.equal(offlineRes.isTimeout, false);
  assert.equal(offlineRes.offline, true);
  assert.equal(offlineRes.httpStatus, 502);
  assert.equal(offlineRes.errorCode, 'NETWORK_OFFLINE');
  assert.equal(offlineRes.networkCode, 'ECONNREFUSED');
  assert.ok(offlineRes.safeMessage.includes('ECONNREFUSED'));
  assert.ok(!offlineRes.safeMessage.includes('127.0.0.1'));
});

test('buildKalshiProxyOfflinePayload includes route-specific fallback shape for demo-proxy-check and portfolio', () => {
  const checkPayload = buildKalshiProxyOfflinePayload(
    '/api/kalshi/demo-proxy-check?ts=1',
    Object.assign(new Error('socket hang up'), { code: 'ECONNRESET' })
  );
  assert.equal(checkPayload.ok, false);
  assert.equal(checkPayload.offline, true);
  assert.equal(checkPayload.fallback, true);
  assert.equal(checkPayload.statusCode, 503);
  assert.equal(checkPayload.errorCode, 'PROXY_BACKEND_UNREACHABLE');
  assert.equal(checkPayload.reachable, false);
  assert.equal(checkPayload.path, '/api/kalshi/demo-proxy-check');
  assert.equal(checkPayload.exchangeActive, null);
  assert.equal(checkPayload.tradingActive, null);
  assert.ok(checkPayload.message.includes('ECONNRESET'));

  const portfolioPayload = buildKalshiProxyOfflinePayload('/api/kalshi/portfolio');
  assert.equal(portfolioPayload.connected, false);
  assert.equal(portfolioPayload.cashUsd, 0);
  assert.deepEqual(portfolioPayload.positions, []);
  assert.deepEqual(portfolioPayload.restingOrders, []);
});

test('writeViteProxyOfflineFallbackResponse writes 503 JSON with no-store headers and respects writableEnded', () => {
  let statusWritten = 0;
  let headersWritten: Record<string, string> = {};
  let bodyWritten = '';

  const res = {
    headersSent: false,
    writableEnded: false,
    writeHead(status: number, headers: Record<string, string>) {
      statusWritten = status;
      headersWritten = headers;
      this.headersSent = true;
    },
    end(body?: string) {
      bodyWritten = body || '';
      this.writableEnded = true;
    },
  };

  writeViteProxyOfflineFallbackResponse(
    { url: '/api/kalshi/demo-proxy-check' },
    res,
    Object.assign(new Error('connect ECONNREFUSED'), { code: 'ECONNREFUSED' })
  );

  assert.equal(statusWritten, 503);
  assert.equal(headersWritten['Content-Type'], 'application/json; charset=utf-8');
  assert.equal(headersWritten['Cache-Control'], 'no-store');
  assert.equal(headersWritten['X-Proxy-Fallback'], 'offline');

  const parsed = JSON.parse(bodyWritten);
  assert.equal(parsed.ok, false);
  assert.equal(parsed.offline, true);
  assert.equal(parsed.fallback, true);
  assert.equal(parsed.errorCode, 'PROXY_BACKEND_UNREACHABLE');

  // Calling again when writableEnded is true must be a safe no-op
  bodyWritten = 'UNCHANGED';
  writeViteProxyOfflineFallbackResponse({ url: '/api/kalshi/env' }, res);
  assert.equal(bodyWritten, 'UNCHANGED');
});
