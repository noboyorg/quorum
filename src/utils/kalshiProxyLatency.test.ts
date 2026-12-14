import test from 'node:test';
import assert from 'node:assert/strict';
import {
  KALSHI_PROXY_HIGH_LATENCY_THRESHOLD_MS,
  KALSHI_PROXY_SEVERE_LATENCY_THRESHOLD_MS,
  evaluateKalshiProxyLatency,
} from './kalshiProxyLatency';

test('treats latency at or below 500ms as normal without triggering high-latency banner', () => {
  assert.equal(KALSHI_PROXY_HIGH_LATENCY_THRESHOLD_MS, 500);

  for (const ms of [0, 120, 499, 500]) {
    const res = evaluateKalshiProxyLatency({ latencyMs: ms, reachable: true, statusCode: 200 });
    assert.equal(res.isHighLatency, false, `Expected ${ms}ms not to trigger high-latency warning`);
    assert.equal(res.severity, 'normal');
    assert.equal(res.excessMs, 0);
  }
});

test('flags elevated high-latency warning strictly above 500ms up to 1199ms', () => {
  const edge = evaluateKalshiProxyLatency({ latencyMs: 501, reachable: true, statusCode: 200 });
  assert.equal(edge.isHighLatency, true);
  assert.equal(edge.severity, 'elevated');
  assert.equal(edge.excessMs, 1);
  assert.ok(edge.title.includes('501ms'));

  const typical = evaluateKalshiProxyLatency({ latencyMs: 742, reachable: true, statusCode: 200 });
  assert.equal(typical.isHighLatency, true);
  assert.equal(typical.severity, 'elevated');
  assert.equal(typical.excessMs, 242);
  assert.ok(typical.message.includes('+242ms'));
});

test('flags severe latency at or above 1200ms and handles slow unreachable timeouts & invalid numbers safely', () => {
  assert.equal(KALSHI_PROXY_SEVERE_LATENCY_THRESHOLD_MS, 1200);

  const severe = evaluateKalshiProxyLatency({ latencyMs: 1200, reachable: true, statusCode: 200 });
  assert.equal(severe.isHighLatency, true);
  assert.equal(severe.severity, 'severe');
  assert.equal(severe.excessMs, 700);

  const timeoutRes = evaluateKalshiProxyLatency({
    latencyMs: 4500,
    reachable: false,
    statusCode: null,
  });
  assert.equal(timeoutRes.isHighLatency, true);
  assert.equal(timeoutRes.severity, 'severe');
  assert.equal(timeoutRes.excessMs, 4000);
  assert.ok(timeoutRes.message.includes('4500ms'));

  const invalid = evaluateKalshiProxyLatency({
    latencyMs: Number.NaN,
    reachable: false,
    statusCode: null,
  });
  assert.equal(invalid.latencyMs, 0);
  assert.equal(invalid.isHighLatency, false);
});
