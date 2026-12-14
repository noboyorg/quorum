export const KALSHI_PROXY_HIGH_LATENCY_THRESHOLD_MS = 500;
export const KALSHI_PROXY_SEVERE_LATENCY_THRESHOLD_MS = 1200;

export type KalshiProxyLatencySeverity = 'normal' | 'elevated' | 'severe';

export interface KalshiProxyLatencyEvaluation {
  isHighLatency: boolean;
  severity: KalshiProxyLatencySeverity;
  latencyMs: number;
  thresholdMs: number;
  excessMs: number;
  title: string;
  message: string;
  recommendation: string;
}

/**
 * Classifies Kalshi proxy connectivity test round-trip latency against the 500ms
 * warning threshold (and 1200ms severe threshold).
 */
export function evaluateKalshiProxyLatency(input: {
  latencyMs: number;
  reachable: boolean;
  statusCode?: number | null;
}): KalshiProxyLatencyEvaluation {
  const rawLatency = Number(input.latencyMs);
  const latencyMs =
    Number.isFinite(rawLatency) && rawLatency >= 0 ? Math.round(rawLatency) : 0;
  const thresholdMs = KALSHI_PROXY_HIGH_LATENCY_THRESHOLD_MS;

  if (latencyMs <= thresholdMs) {
    return {
      isHighLatency: false,
      severity: 'normal',
      latencyMs,
      thresholdMs,
      excessMs: 0,
      title: 'Healthy Proxy Latency',
      message: `Server proxy responded in ${latencyMs}ms (within ${thresholdMs}ms target).`,
      recommendation: 'Latency is within normal operating bounds for 15-minute markets.',
    };
  }

  const excessMs = latencyMs - thresholdMs;
  const isSevere = latencyMs >= KALSHI_PROXY_SEVERE_LATENCY_THRESHOLD_MS;

  if (isSevere) {
    return {
      isHighLatency: true,
      severity: 'severe',
      latencyMs,
      thresholdMs,
      excessMs,
      title: `Severe Kalshi Proxy Latency (${latencyMs}ms)`,
      message: input.reachable
        ? `Kalshi Demo proxy responded in ${latencyMs}ms (+${excessMs}ms over the ${thresholdMs}ms threshold). High round-trip delay can cause stale quotes or missed fills on 15m contracts.`
        : `Kalshi Demo proxy connectivity test took ${latencyMs}ms (+${excessMs}ms over the ${thresholdMs}ms threshold) and did not return HTTP 200.`,
      recommendation:
        'Hold live order execution, re-test proxy connectivity, and verify backend egress region or Kalshi Demo API status.',
    };
  }

  return {
    isHighLatency: true,
    severity: 'elevated',
    latencyMs,
    thresholdMs,
    excessMs,
    title: `Elevated Kalshi Proxy Latency (${latencyMs}ms)`,
    message: input.reachable
      ? `Kalshi Demo proxy round-trip reached ${latencyMs}ms (+${excessMs}ms above the ${thresholdMs}ms warning limit).`
      : `Kalshi Demo proxy check exceeded ${thresholdMs}ms (${latencyMs}ms) without an active upstream response.`,
    recommendation:
      'Re-test in a few seconds before placing time-sensitive 15m trades to confirm latency stabilizes below 500ms.',
  };
}
