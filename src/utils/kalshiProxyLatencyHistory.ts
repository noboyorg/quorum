import {
  KALSHI_PROXY_HIGH_LATENCY_THRESHOLD_MS,
  type KalshiProxyLatencySeverity,
  evaluateKalshiProxyLatency,
} from './kalshiProxyLatency';

export const KALSHI_PROXY_LATENCY_HISTORY_LIMIT = 10;
export const KALSHI_PROXY_LATENCY_HISTORY_STORAGE_KEY =
  'quorum_kalshi_demo_proxy_latency_history_v1';

export interface KalshiProxyLatencySample {
  id: string;
  latencyMs: number;
  reachable: boolean;
  statusCode: number | null;
  checkedAt: string;
  severity: KalshiProxyLatencySeverity;
}

export interface KalshiProxyLatencySampleInput {
  latencyMs: number;
  reachable: boolean;
  statusCode?: number | null;
  checkedAt?: string;
  id?: string;
}

export interface KalshiProxyLatencySummary {
  count: number;
  latestMs: number | null;
  avgMs: number | null;
  minMs: number | null;
  maxMs: number | null;
  highLatencyCount: number;
  trendDeltaMs: number | null;
}

export interface KalshiSparklinePoint {
  x: number;
  y: number;
  index: number;
  sample: KalshiProxyLatencySample;
}

export interface KalshiSparklineGeometry {
  width: number;
  height: number;
  plotLeft: number;
  plotRight: number;
  yMaxMs: number;
  thresholdMs: number;
  thresholdY: number;
  points: KalshiSparklinePoint[];
  linePath: string;
  areaPath: string;
}

export function normalizeLatencyMs(value: number): number {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.round(n);
}

export function createKalshiProxyLatencySample(
  input: KalshiProxyLatencySampleInput
): KalshiProxyLatencySample {
  const latencyMs = normalizeLatencyMs(input.latencyMs);
  const reachable = Boolean(input.reachable);
  const statusCode =
    typeof input.statusCode === 'number' && Number.isFinite(input.statusCode)
      ? Math.round(input.statusCode)
      : null;
  const checkedAt =
    typeof input.checkedAt === 'string' && input.checkedAt.trim().length > 0
      ? input.checkedAt
      : new Date().toISOString();
  const evaluation = evaluateKalshiProxyLatency({
    latencyMs,
    reachable,
    statusCode,
  });

  return {
    id:
      input.id && input.id.trim().length > 0
        ? input.id
        : `${checkedAt}-${latencyMs}-${Math.random().toString(36).slice(2, 7)}`,
    latencyMs,
    reachable,
    statusCode,
    checkedAt,
    severity: evaluation.severity,
  };
}

/**
 * Pure sliding-window append retaining at most `maxLength` (default 10) recent tests
 * in chronological order (oldest -> newest).
 */
export function appendKalshiProxyLatencySample(
  history: readonly KalshiProxyLatencySample[],
  input: KalshiProxyLatencySampleInput,
  maxLength: number = KALSHI_PROXY_LATENCY_HISTORY_LIMIT
): KalshiProxyLatencySample[] {
  const safeLimit = Math.max(1, Math.floor(maxLength));
  const nextSample = createKalshiProxyLatencySample(input);
  const combined = [...history, nextSample];
  return combined.length > safeLimit
    ? combined.slice(combined.length - safeLimit)
    : combined;
}

export function summarizeKalshiProxyLatencyHistory(
  history: readonly KalshiProxyLatencySample[]
): KalshiProxyLatencySummary {
  if (history.length === 0) {
    return {
      count: 0,
      latestMs: null,
      avgMs: null,
      minMs: null,
      maxMs: null,
      highLatencyCount: 0,
      trendDeltaMs: null,
    };
  }

  let sum = 0;
  let minMs = Infinity;
  let maxMs = -Infinity;
  let highLatencyCount = 0;

  for (const item of history) {
    const ms = normalizeLatencyMs(item.latencyMs);
    sum += ms;
    if (ms < minMs) minMs = ms;
    if (ms > maxMs) maxMs = ms;
    if (ms > KALSHI_PROXY_HIGH_LATENCY_THRESHOLD_MS) {
      highLatencyCount += 1;
    }
  }

  const latestMs = normalizeLatencyMs(history[history.length - 1].latencyMs);
  const prevMs =
    history.length >= 2
      ? normalizeLatencyMs(history[history.length - 2].latencyMs)
      : null;

  return {
    count: history.length,
    latestMs,
    avgMs: Math.round(sum / history.length),
    minMs,
    maxMs,
    highLatencyCount,
    trendDeltaMs: prevMs === null ? null : latestMs - prevMs,
  };
}

export interface KalshiProxyLatencyPointStats {
  index: number;
  totalCount: number;
  latencyMs: number;
  meanMs: number;
  deltaFromMeanMs: number;
  varianceMs2: number;
  stdDevMs: number;
  zScore: number;
  percentileRank: number;
  p50Ms: number;
  p90Ms: number;
  p95Ms: number;
}

/**
 * Computes linear-interpolated percentile (0..100) from a non-empty ascending numeric array.
 */
export function computeInterpolatedPercentile(
  sortedAsc: readonly number[],
  percentile: number
): number {
  if (sortedAsc.length === 0) return 0;
  if (sortedAsc.length === 1) return sortedAsc[0];
  const clampedP = Math.max(0, Math.min(100, percentile));
  const pos = (clampedP / 100) * (sortedAsc.length - 1);
  const lowerIdx = Math.floor(pos);
  const upperIdx = Math.min(sortedAsc.length - 1, Math.ceil(pos));
  const fraction = pos - lowerIdx;
  return Math.round(
    sortedAsc[lowerIdx] + fraction * (sortedAsc[upperIdx] - sortedAsc[lowerIdx])
  );
}

/**
 * Computes exact point-level variance, standard deviation, deviation from mean,
 * empirical percentile rank, and P50/P90/P95 breakdown for a given sparkline test index.
 */
export function computeKalshiProxyLatencyPointStats(
  history: readonly KalshiProxyLatencySample[],
  index: number
): KalshiProxyLatencyPointStats | null {
  if (
    history.length === 0 ||
    !Number.isInteger(index) ||
    index < 0 ||
    index >= history.length
  ) {
    return null;
  }

  const values = history.map((item) => normalizeLatencyMs(item.latencyMs));
  const n = values.length;
  const sampleMs = values[index];
  const rawMean = values.reduce((acc, v) => acc + v, 0) / n;
  const meanMs = Math.round(rawMean);
  const deltaFromMeanMs = sampleMs - meanMs;

  const rawVariance =
    values.reduce((acc, v) => acc + (v - rawMean) ** 2, 0) / n;
  const varianceMs2 = Math.round(rawVariance);
  const stdDevMs = Math.round(Math.sqrt(rawVariance) * 10) / 10;
  const zScore =
    stdDevMs > 0 ? Math.round(((sampleMs - rawMean) / Math.sqrt(rawVariance)) * 100) / 100 : 0;

  let below = 0;
  let equal = 0;
  for (const v of values) {
    if (v < sampleMs) below += 1;
    else if (v === sampleMs) equal += 1;
  }
  const percentileRank =
    n === 1
      ? 50
      : Math.max(
          0,
          Math.min(100, Math.round(((below + 0.5 * (equal - 1)) / (n - 1)) * 100))
        );

  const sortedAsc = [...values].sort((a, b) => a - b);

  return {
    index,
    totalCount: n,
    latencyMs: sampleMs,
    meanMs,
    deltaFromMeanMs,
    varianceMs2,
    stdDevMs,
    zScore,
    percentileRank,
    p50Ms: computeInterpolatedPercentile(sortedAsc, 50),
    p90Ms: computeInterpolatedPercentile(sortedAsc, 90),
    p95Ms: computeInterpolatedPercentile(sortedAsc, 95),
  };
}

function roundCoord(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Computes deterministic SVG sparkline coordinates, path, area polygon, and 500ms
 * threshold reference line position.
 */
export function buildKalshiLatencySparklineGeometry(
  history: readonly KalshiProxyLatencySample[],
  options?: {
    width?: number;
    height?: number;
    paddingX?: number;
    paddingLeft?: number;
    paddingRight?: number;
    paddingTop?: number;
    paddingBottom?: number;
    thresholdMs?: number;
  }
): KalshiSparklineGeometry {
  const width = options?.width ?? 380;
  const height = options?.height ?? 56;
  const fallbackPaddingX = options?.paddingX ?? 8;
  const paddingLeft = options?.paddingLeft ?? fallbackPaddingX;
  const paddingRight = options?.paddingRight ?? fallbackPaddingX;
  const paddingTop = options?.paddingTop ?? 8;
  const paddingBottom = options?.paddingBottom ?? 8;
  const thresholdMs =
    options?.thresholdMs ?? KALSHI_PROXY_HIGH_LATENCY_THRESHOLD_MS;

  const plotLeft = roundCoord(paddingLeft);
  const plotRight = roundCoord(Math.max(paddingLeft + 1, width - paddingRight));
  const plotWidth = Math.max(1, plotRight - plotLeft);
  const plotHeight = Math.max(1, height - paddingTop - paddingBottom);
  const baselineY = roundCoord(height - paddingBottom);

  const maxObserved = history.reduce(
    (acc, item) => Math.max(acc, normalizeLatencyMs(item.latencyMs)),
    0
  );
  // Keep 500ms threshold cleanly inside the vertical plot area even when all samples are fast.
  const rawMax = Math.max(thresholdMs * 1.25, maxObserved * 1.15);
  const yMaxMs = Math.ceil(rawMax / 50) * 50;

  const mapY = (ms: number): number => {
    const clamped = Math.max(0, Math.min(yMaxMs, normalizeLatencyMs(ms)));
    const ratio = clamped / yMaxMs;
    return roundCoord(paddingTop + (1 - ratio) * plotHeight);
  };

  const thresholdY = mapY(thresholdMs);

  if (history.length === 0) {
    return {
      width,
      height,
      plotLeft,
      plotRight,
      yMaxMs,
      thresholdMs,
      thresholdY,
      points: [],
      linePath: '',
      areaPath: '',
    };
  }

  const points: KalshiSparklinePoint[] = history.map((sample, index) => {
    const x =
      history.length === 1
        ? roundCoord(plotLeft + plotWidth / 2)
        : roundCoord(
            plotLeft + (index / (history.length - 1)) * plotWidth
          );
    const y = mapY(sample.latencyMs);
    return { x, y, index, sample };
  });

  if (points.length === 1) {
    const pt = points[0];
    const linePath = `M ${plotLeft} ${pt.y} L ${plotRight} ${pt.y}`;
    const areaPath = `M ${plotLeft} ${baselineY} L ${plotLeft} ${pt.y} L ${plotRight} ${pt.y} L ${plotRight} ${baselineY} Z`;
    return {
      width,
      height,
      plotLeft,
      plotRight,
      yMaxMs,
      thresholdMs,
      thresholdY,
      points,
      linePath,
      areaPath,
    };
  }

  const linePath = points
    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x} ${pt.y}`)
    .join(' ');

  const first = points[0];
  const last = points[points.length - 1];
  const areaPath = `${linePath} L ${last.x} ${baselineY} L ${first.x} ${baselineY} Z`;

  return {
    width,
    height,
    plotLeft,
    plotRight,
    yMaxMs,
    thresholdMs,
    thresholdY,
    points,
    linePath,
    areaPath,
  };
}

export function sanitizeStoredLatencyHistory(
  raw: unknown,
  maxLength: number = KALSHI_PROXY_LATENCY_HISTORY_LIMIT
): KalshiProxyLatencySample[] {
  if (!Array.isArray(raw)) return [];
  const valid: KalshiProxyLatencySample[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    if (typeof rec.latencyMs !== 'number' || !Number.isFinite(rec.latencyMs)) {
      continue;
    }
    valid.push(
      createKalshiProxyLatencySample({
        id: typeof rec.id === 'string' ? rec.id : undefined,
        latencyMs: rec.latencyMs,
        reachable: Boolean(rec.reachable),
        statusCode: typeof rec.statusCode === 'number' ? rec.statusCode : null,
        checkedAt: typeof rec.checkedAt === 'string' ? rec.checkedAt : undefined,
      })
    );
  }
  const safeLimit = Math.max(1, Math.floor(maxLength));
  return valid.length > safeLimit ? valid.slice(valid.length - safeLimit) : valid;
}

export function loadKalshiProxyLatencyHistory(): KalshiProxyLatencySample[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(
      KALSHI_PROXY_LATENCY_HISTORY_STORAGE_KEY
    );
    if (!raw) return [];
    return sanitizeStoredLatencyHistory(JSON.parse(raw));
  } catch {
    return [];
  }
}

export function saveKalshiProxyLatencyHistory(
  history: readonly KalshiProxyLatencySample[]
): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const trimmed =
      history.length > KALSHI_PROXY_LATENCY_HISTORY_LIMIT
        ? history.slice(history.length - KALSHI_PROXY_LATENCY_HISTORY_LIMIT)
        : history;
    window.localStorage.setItem(
      KALSHI_PROXY_LATENCY_HISTORY_STORAGE_KEY,
      JSON.stringify(trimmed)
    );
  } catch {
    // Ignore storage quota or private-mode write errors
  }
}

export function clearKalshiProxyLatencyHistory(): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.removeItem(KALSHI_PROXY_LATENCY_HISTORY_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export const KALSHI_PROXY_LATENCY_CSV_HEADERS = [
  'test_number',
  'checked_at_iso',
  'latency_ms',
  'delta_vs_mean_ms',
  'window_mean_ms',
  'window_variance_ms2',
  'window_stddev_ms',
  'percentile_rank',
  'window_p50_ms',
  'window_p90_ms',
  'window_p95_ms',
  'severity',
  'high_latency_alert',
  'reachable',
  'http_status',
  'sample_id',
] as const;

export function escapeCsvCell(
  value: string | number | boolean | null | undefined
): string {
  if (value === null || value === undefined) return '';
  let str = String(value);
  // Neutralize spreadsheet formula injection on non-numeric strings
  const isNumericString =
    typeof value === 'number' || /^[+-]?\d+(\.\d+)?$/.test(str);
  if (!isNumericString && /^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildKalshiProxyLatencyCsvFilename(
  exportedAt: Date = new Date()
): string {
  const safeDate = Number.isNaN(exportedAt.getTime()) ? new Date() : exportedAt;
  const isoStamp = safeDate
    .toISOString()
    .replace(/\.\d{3}Z$/, 'Z')
    .replace(/:/g, '-');
  return `quorum-kalshi-proxy-latency-${isoStamp}.csv`;
}

/**
 * Formats the recorded Kalshi proxy RTT latency history into an RFC 4180 CSV
 * with per-point variance, delta vs mean, empirical percentile rank, P50/P90/P95,
 * severity classification, reachability, and HTTP status code.
 */
export function formatKalshiProxyLatencyHistoryCsv(
  history: readonly KalshiProxyLatencySample[]
): string {
  const rows: string[] = [KALSHI_PROXY_LATENCY_CSV_HEADERS.join(',')];

  for (let i = 0; i < history.length; i += 1) {
    const sample = history[i];
    const stats = computeKalshiProxyLatencyPointStats(history, i);
    const latencyMs = normalizeLatencyMs(sample.latencyMs);
    const highLatencyAlert = latencyMs > KALSHI_PROXY_HIGH_LATENCY_THRESHOLD_MS;

    const cells = [
      i + 1,
      sample.checkedAt,
      latencyMs,
      stats ? stats.deltaFromMeanMs : 0,
      stats ? stats.meanMs : latencyMs,
      stats ? stats.varianceMs2 : 0,
      stats ? stats.stdDevMs : 0,
      stats ? stats.percentileRank : 50,
      stats ? stats.p50Ms : latencyMs,
      stats ? stats.p90Ms : latencyMs,
      stats ? stats.p95Ms : latencyMs,
      sample.severity,
      highLatencyAlert,
      sample.reachable,
      sample.statusCode ?? '',
      sample.id,
    ];

    rows.push(cells.map(escapeCsvCell).join(','));
  }

  return `${rows.join('\r\n')}\r\n`;
}

