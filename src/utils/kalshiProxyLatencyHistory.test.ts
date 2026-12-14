import test from 'node:test';
import assert from 'node:assert/strict';
import {
  KALSHI_PROXY_LATENCY_CSV_HEADERS,
  KALSHI_PROXY_LATENCY_HISTORY_LIMIT,
  appendKalshiProxyLatencySample,
  buildKalshiLatencySparklineGeometry,
  buildKalshiProxyLatencyCsvFilename,
  computeKalshiProxyLatencyPointStats,
  escapeCsvCell,
  formatKalshiProxyLatencyHistoryCsv,
  sanitizeStoredLatencyHistory,
  summarizeKalshiProxyLatencyHistory,
  type KalshiProxyLatencySample,
} from './kalshiProxyLatencyHistory';

test('sliding window retains strictly the last 10 connection tests in chronological order', () => {
  let history: KalshiProxyLatencySample[] = [];
  for (let i = 1; i <= 14; i += 1) {
    history = appendKalshiProxyLatencySample(history, {
      id: `sample-${i}`,
      latencyMs: i * 100,
      reachable: true,
      statusCode: 200,
      checkedAt: `2026-12-11T10:00:${String(i).padStart(2, '0')}Z`,
    });
  }

  assert.equal(history.length, KALSHI_PROXY_LATENCY_HISTORY_LIMIT);
  assert.equal(history[0].id, 'sample-5');
  assert.equal(history[0].latencyMs, 500);
  assert.equal(history[0].severity, 'normal');
  assert.equal(history[1].latencyMs, 600);
  assert.equal(history[1].severity, 'elevated');
  assert.equal(history[history.length - 1].id, 'sample-14');
  assert.equal(history[history.length - 1].latencyMs, 1400);
  assert.equal(history[history.length - 1].severity, 'severe');
});

test('summary computes empty, single-sample, and multi-sample latency metrics accurately', () => {
  const empty = summarizeKalshiProxyLatencyHistory([]);
  assert.deepEqual(empty, {
    count: 0,
    latestMs: null,
    avgMs: null,
    minMs: null,
    maxMs: null,
    highLatencyCount: 0,
    trendDeltaMs: null,
  });

  const one = appendKalshiProxyLatencySample([], {
    latencyMs: 145,
    reachable: true,
    statusCode: 200,
  });
  const s1 = summarizeKalshiProxyLatencyHistory(one);
  assert.equal(s1.count, 1);
  assert.equal(s1.latestMs, 145);
  assert.equal(s1.avgMs, 145);
  assert.equal(s1.minMs, 145);
  assert.equal(s1.maxMs, 145);
  assert.equal(s1.highLatencyCount, 0);
  assert.equal(s1.trendDeltaMs, null);

  let multi = one;
  multi = appendKalshiProxyLatencySample(multi, { latencyMs: 620, reachable: true, statusCode: 200 });
  multi = appendKalshiProxyLatencySample(multi, { latencyMs: 1250, reachable: true, statusCode: 200 });
  multi = appendKalshiProxyLatencySample(multi, { latencyMs: 205, reachable: true, statusCode: 200 });

  const sMulti = summarizeKalshiProxyLatencyHistory(multi);
  assert.equal(sMulti.count, 4);
  assert.equal(sMulti.latestMs, 205);
  assert.equal(sMulti.avgMs, Math.round((145 + 620 + 1250 + 205) / 4));
  assert.equal(sMulti.minMs, 145);
  assert.equal(sMulti.maxMs, 1250);
  assert.equal(sMulti.highLatencyCount, 2);
  assert.equal(sMulti.trendDeltaMs, 205 - 1250);
});

test('sparkline geometry produces valid bounded SVG coordinates for 0, 1, and multiple points including severe spikes', () => {
  const g0 = buildKalshiLatencySparklineGeometry([]);
  assert.equal(g0.points.length, 0);
  assert.equal(g0.linePath, '');
  assert.equal(g0.areaPath, '');
  assert.ok(g0.thresholdY > 0 && g0.thresholdY < g0.height);
  assert.ok(g0.yMaxMs >= 600);

  const h1 = appendKalshiProxyLatencySample([], { latencyMs: 180, reachable: true, statusCode: 200 });
  const g1 = buildKalshiLatencySparklineGeometry(h1, { width: 280, height: 56 });
  assert.equal(g1.points.length, 1);
  assert.equal(g1.points[0].x, 140);
  assert.ok(Number.isFinite(g1.points[0].y));
  assert.ok(g1.linePath.startsWith('M '));
  assert.ok(g1.areaPath.endsWith('Z'));

  let hSpike = h1;
  hSpike = appendKalshiProxyLatencySample(hSpike, { latencyMs: 520, reachable: true, statusCode: 200 });
  hSpike = appendKalshiProxyLatencySample(hSpike, { latencyMs: 1680, reachable: true, statusCode: 200 });
  hSpike = appendKalshiProxyLatencySample(hSpike, { latencyMs: 95, reachable: true, statusCode: 200 });

  const gSpike = buildKalshiLatencySparklineGeometry(hSpike, { width: 280, height: 56 });
  assert.equal(gSpike.points.length, 4);
  assert.ok(gSpike.yMaxMs >= 1680);
  // Higher latency should plot higher (smaller Y coordinate) than lower latency
  assert.ok(gSpike.points[2].y < gSpike.points[3].y);
  // 520ms is slightly above 500ms threshold, so its Y should be slightly smaller than thresholdY
  assert.ok(gSpike.points[1].y < gSpike.thresholdY);
  // 95ms is below 500ms threshold, so its Y should be greater than thresholdY
  assert.ok(gSpike.points[3].y > gSpike.thresholdY);
  for (const pt of gSpike.points) {
    assert.ok(pt.x >= 8 && pt.x <= 272);
    assert.ok(pt.y >= 8 && pt.y <= 48);
  }
});

test('sanitizeStoredLatencyHistory filters invalid entries and trims to 10 items safely', () => {
  assert.deepEqual(sanitizeStoredLatencyHistory(null), []);
  assert.deepEqual(sanitizeStoredLatencyHistory('bad'), []);

  const mixed = [
    null,
    { bad: true },
    { latencyMs: Number.NaN, reachable: true },
    ...Array.from({ length: 12 }, (_, idx) => ({
      id: `ok-${idx}`,
      latencyMs: 100 + idx * 50,
      reachable: idx % 3 !== 0,
      statusCode: idx % 3 !== 0 ? 200 : null,
      checkedAt: '2026-12-11T10:00:00Z',
    })),
  ];

  const cleaned = sanitizeStoredLatencyHistory(mixed);
  assert.equal(cleaned.length, 10);
  assert.equal(cleaned[0].id, 'ok-2');
  assert.equal(cleaned[9].id, 'ok-11');
});

test('computeKalshiProxyLatencyPointStats computes exact variance, mean delta, and percentile breakdown', () => {
  assert.equal(computeKalshiProxyLatencyPointStats([], 0), null);

  const single = appendKalshiProxyLatencySample([], {
    latencyMs: 250,
    reachable: true,
    statusCode: 200,
  });
  assert.equal(computeKalshiProxyLatencyPointStats(single, -1), null);
  assert.equal(computeKalshiProxyLatencyPointStats(single, 1), null);

  const s1 = computeKalshiProxyLatencyPointStats(single, 0);
  assert.ok(s1);
  assert.equal(s1.meanMs, 250);
  assert.equal(s1.deltaFromMeanMs, 0);
  assert.equal(s1.varianceMs2, 0);
  assert.equal(s1.stdDevMs, 0);
  assert.equal(s1.percentileRank, 50);
  assert.equal(s1.p50Ms, 250);
  assert.equal(s1.p90Ms, 250);
  assert.equal(s1.p95Ms, 250);

  let windowHistory: KalshiProxyLatencySample[] = [];
  for (const ms of [100, 200, 300, 400, 1000]) {
    windowHistory = appendKalshiProxyLatencySample(windowHistory, {
      latencyMs: ms,
      reachable: true,
      statusCode: 200,
    });
  }

  // Mean = 400, diffs = [-300, -200, -100, 0, +600]
  // Squared diffs sum = 90000 + 40000 + 10000 + 0 + 360000 = 500000 -> variance = 100000, stdDev = 316.2
  const fastest = computeKalshiProxyLatencyPointStats(windowHistory, 0);
  const median = computeKalshiProxyLatencyPointStats(windowHistory, 2);
  const peak = computeKalshiProxyLatencyPointStats(windowHistory, 4);
  assert.ok(fastest && median && peak);

  assert.equal(fastest.meanMs, 400);
  assert.equal(fastest.deltaFromMeanMs, -300);
  assert.equal(fastest.varianceMs2, 100000);
  assert.equal(fastest.stdDevMs, 316.2);
  assert.equal(fastest.percentileRank, 0);
  assert.equal(fastest.p50Ms, 300);
  assert.equal(fastest.p90Ms, 760);
  assert.equal(fastest.p95Ms, 880);

  assert.equal(median.deltaFromMeanMs, -100);
  assert.equal(median.percentileRank, 50);

  assert.equal(peak.deltaFromMeanMs, 600);
  assert.equal(peak.percentileRank, 100);
  assert.ok(peak.zScore > 1.8 && peak.zScore < 2.0);
});

test('formatKalshiProxyLatencyHistoryCsv formats empty and multi-sample latency tests as RFC 4180 CSV', () => {
  const emptyCsv = formatKalshiProxyLatencyHistoryCsv([]);
  assert.equal(emptyCsv, `${KALSHI_PROXY_LATENCY_CSV_HEADERS.join(',')}\r\n`);

  let history: KalshiProxyLatencySample[] = [];
  history = appendKalshiProxyLatencySample(history, {
    id: 'run-1',
    latencyMs: 120,
    reachable: true,
    statusCode: 200,
    checkedAt: '2026-12-11T11:00:00.125Z',
  });
  history = appendKalshiProxyLatencySample(history, {
    id: 'run-2',
    latencyMs: 640,
    reachable: true,
    statusCode: 200,
    checkedAt: '2026-12-11T11:00:05.450Z',
  });
  history = appendKalshiProxyLatencySample(history, {
    id: '=cmd,test"id',
    latencyMs: 1340,
    reachable: false,
    statusCode: null,
    checkedAt: '2026-12-11T11:00:10.900Z',
  });

  const csv = formatKalshiProxyLatencyHistoryCsv(history);
  assert.ok(csv.endsWith('\r\n'));
  const lines = csv.trimEnd().split('\r\n');
  assert.equal(lines.length, 4);
  assert.equal(lines[0], KALSHI_PROXY_LATENCY_CSV_HEADERS.join(','));

  // Row 1: mean = 700, delta = -580, normal, high_latency_alert=false, HTTP 200
  assert.equal(
    lines[1],
    '1,2026-12-11T11:00:00.125Z,120,-580,700,249867,499.9,0,640,1200,1270,normal,false,true,200,run-1'
  );
  // Row 2: 640ms -> elevated, high_latency_alert=true
  assert.equal(
    lines[2],
    '2,2026-12-11T11:00:05.450Z,640,-60,700,249867,499.9,50,640,1200,1270,elevated,true,true,200,run-2'
  );
  // Row 3: 1340ms -> severe, unreachable, empty http_status, formula-safe quoted sample_id
  assert.equal(
    lines[3],
    '3,2026-12-11T11:00:10.900Z,1340,640,700,249867,499.9,100,640,1200,1270,severe,true,false,,"\'=cmd,test""id"'
  );

  // Numeric negative deltas are preserved without formula quoting
  assert.equal(escapeCsvCell(-580), '-580');
  assert.equal(escapeCsvCell('=SUM(A1:A2)'), "'=SUM(A1:A2)");

  const filename = buildKalshiProxyLatencyCsvFilename(
    new Date('2026-12-11T19:20:05.456Z')
  );
  assert.equal(filename, 'quorum-kalshi-proxy-latency-2026-12-11T19-20-05Z.csv');
});

