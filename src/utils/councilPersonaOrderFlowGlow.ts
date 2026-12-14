import type { CouncilPersonaSlaPulseSeverity } from './councilPersonaSlaPulse';
import {
  CouncilOrderFlowWebGLShaderState,
  evaluateCouncilOrderFlowWebGLShader,
} from './councilOrderFlowWebGLShader';

export type CouncilPersonaOrderFlowTier =
  | 'idle'
  | 'steady'
  | 'elevated'
  | 'high-frequency'
  | 'surge';

export interface CouncilPersonaOrderFlowInput {
  personaId: string;
  enabled: boolean;
  tickStep: number;
  ordersToday: number;
  pendingOrders: number;
  restingOrdersCount: number;
  signalsScanned: number;
  whalesSeen: number;
  momentumSeen: number;
  marketsTracked: number;
  councilWeight?: number;
  hasActiveVote?: boolean;
  hasActiveSpeech?: boolean;
  gavelSlammed?: boolean;
  proposalEdgeCents?: number;
  jitterDeltaMs?: number;
  slaSeverity?: CouncilPersonaSlaPulseSeverity;
  prefersReducedMotion?: boolean;
}

export type CouncilOrderFlowSparkleShape = 'star' | 'spark' | 'orb';

export interface CouncilOrderFlowBurstParticle {
  id: string;
  edge: 'top' | 'right' | 'bottom' | 'left';
  shape: CouncilOrderFlowSparkleShape;
  originXPercent: number;
  originYPercent: number;
  midTxPx: number;
  midTyPx: number;
  txPx: number;
  tyPx: number;
  velocityPxPerSec: number;
  durationSec: number;
  rotationDeg: number;
  sizePx: number;
  delaySec: number;
  scalePeak: number;
  colorHex: string;
  glowRgba: string;
  secondaryGlowRgba: string;
}

export interface CouncilOrderFlowParticleBurstState {
  active: boolean;
  animated: boolean;
  thresholdOps: number;
  excessOps: number;
  burstIntensity: number;
  particleCount: number;
  cycleDurationSec: number;
  minVelocityPxPerSec: number;
  maxVelocityPxPerSec: number;
  velocitySpreadRatio: number;
  distinctColorCount: number;
  particles: CouncilOrderFlowBurstParticle[];
}

export interface CouncilPersonaOrderFlowGlowState {
  personaId: string;
  ordersPerSec: number;
  intensity: number;
  tier: CouncilPersonaOrderFlowTier;
  isActive: boolean;
  isHighFrequency: boolean;
  isAnimated: boolean;
  borderWidthPx: number;
  glowBlurPx: number;
  glowOpacity: number;
  borderOpacity: number;
  rotationDurationSec: number;
  gradientStopsCss: string;
  cssVars: Record<string, string>;
  badgeText: string;
  tooltipSummary: string;
  particleBurst: CouncilOrderFlowParticleBurstState;
  webglShader: CouncilOrderFlowWebGLShaderState;
}

export const COUNCIL_ORDER_FLOW_GLOW_SPEC = {
  maxOrdersPerSecCeiling: 78,
  steadyMaxOps: 16,
  elevatedMaxOps: 34,
  highFreqMaxOps: 54,
  particleBurstThresholdOps: 50,
  particleBurstExcessCeilingOps: 45,
  minBurstParticles: 12,
  maxBurstParticles: 22,
  maxBurstCycleSec: 1.48,
  minBurstCycleSec: 0.78,
  minRotationSec: 1.2,
  maxRotationSec: 5.4,
  minBorderWidthPx: 1.25,
  maxBorderWidthPx: 2.5,
  minGlowBlurPx: 4,
  maxGlowBlurPx: 24,
} as const;

const PERSONA_ORDER_FLOW_AFFINITY: Record<string, { baseBias: number; phaseOffset: number }> = {
  'THE QUANT': { baseBias: 1.64, phaseOffset: 0.4 },
  FOMO: { baseBias: 1.34, phaseOffset: 1.7 },
  RISK: { baseBias: 1.18, phaseOffset: 2.9 },
  GREED: { baseBias: 0.94, phaseOffset: 4.1 },
  'CHAIR MOGGY': { baseBias: 0.78, phaseOffset: 0.9 },
  PANIC: { baseBias: 0.56, phaseOffset: 5.2 },
  DOUBT: { baseBias: 0.48, phaseOffset: 3.5 },
};

const EMPTY_PARTICLE_BURST: CouncilOrderFlowParticleBurstState = {
  active: false,
  animated: false,
  thresholdOps: COUNCIL_ORDER_FLOW_GLOW_SPEC.particleBurstThresholdOps,
  excessOps: 0,
  burstIntensity: 0,
  particleCount: 0,
  cycleDurationSec: 0,
  minVelocityPxPerSec: 0,
  maxVelocityPxPerSec: 0,
  velocitySpreadRatio: 1,
  distinctColorCount: 0,
  particles: [],
};

/**
 * Deterministic mulberry32 PRNG producing organic randomized sparkle hues
 * and variable velocity physics without React render jitter.
 */
function createSeededPrng(seed: number): () => number {
  let state = (seed >>> 0) || 1;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Deterministically computes intensified outward perimeter burst particles with
 * randomized neon sparkle colors and variable ballistic velocity physics whenever
 * high-frequency order flow strictly exceeds 50 ops.
 */
export function evaluateCouncilOrderFlowParticleBurst(params: {
  personaId: string;
  enabled: boolean;
  ordersPerSec: number;
  slaSeverity?: CouncilPersonaSlaPulseSeverity;
  prefersReducedMotion?: boolean;
}): CouncilOrderFlowParticleBurstState {
  const thresholdOps = COUNCIL_ORDER_FLOW_GLOW_SPEC.particleBurstThresholdOps;
  const safeOps = Math.max(0, Math.round(Number(params.ordersPerSec) || 0));

  if (!params.enabled || safeOps <= thresholdOps) {
    return EMPTY_PARTICLE_BURST;
  }

  const excessOps = safeOps - thresholdOps;
  const normalizedExcess = Math.min(
    1,
    excessOps / COUNCIL_ORDER_FLOW_GLOW_SPEC.particleBurstExcessCeilingOps
  );
  const burstIntensity = Number(
    Math.max(0.38, Math.min(1, 0.38 + 0.62 * Math.pow(normalizedExcess, 0.7))).toFixed(3)
  );

  const particleCount = Math.round(
    COUNCIL_ORDER_FLOW_GLOW_SPEC.minBurstParticles +
      burstIntensity *
        (COUNCIL_ORDER_FLOW_GLOW_SPEC.maxBurstParticles -
          COUNCIL_ORDER_FLOW_GLOW_SPEC.minBurstParticles)
  );

  const cycleDurationSec = Number(
    (
      COUNCIL_ORDER_FLOW_GLOW_SPEC.maxBurstCycleSec -
      burstIntensity *
        (COUNCIL_ORDER_FLOW_GLOW_SPEC.maxBurstCycleSec -
          COUNCIL_ORDER_FLOW_GLOW_SPEC.minBurstCycleSec)
    ).toFixed(2)
  );

  const palette: Array<{ hex: string; glow: string; secondary: string }> =
    params.slaSeverity === 'critical'
      ? [
          { hex: '#FF2E63', glow: 'rgba(255, 46, 99, 0.96)', secondary: 'rgba(255, 138, 165, 0.72)' },
          { hex: '#FF6B9D', glow: 'rgba(255, 107, 157, 0.94)', secondary: 'rgba(244, 114, 182, 0.7)' },
          { hex: '#FF00A8', glow: 'rgba(255, 0, 168, 0.95)', secondary: 'rgba(192, 132, 252, 0.72)' },
          { hex: '#FFE600', glow: 'rgba(255, 230, 0, 0.94)', secondary: 'rgba(245, 158, 11, 0.72)' },
          { hex: '#FF7A00', glow: 'rgba(255, 122, 0, 0.94)', secondary: 'rgba(255, 59, 92, 0.7)' },
          { hex: '#C084FC', glow: 'rgba(192, 132, 252, 0.92)', secondary: 'rgba(255, 46, 99, 0.68)' },
          { hex: '#FFF0F5', glow: 'rgba(255, 190, 210, 0.96)', secondary: 'rgba(255, 46, 99, 0.76)' },
        ]
      : params.slaSeverity === 'warning'
        ? [
            { hex: '#FFB800', glow: 'rgba(255, 184, 0, 0.95)', secondary: 'rgba(253, 224, 71, 0.72)' },
            { hex: '#FFE600', glow: 'rgba(255, 230, 0, 0.95)', secondary: 'rgba(245, 158, 11, 0.7)' },
            { hex: '#00E5FF', glow: 'rgba(0, 229, 255, 0.94)', secondary: 'rgba(56, 189, 248, 0.7)' },
            { hex: '#FF2E97', glow: 'rgba(255, 46, 151, 0.94)', secondary: 'rgba(192, 132, 252, 0.7)' },
            { hex: '#A3FF12', glow: 'rgba(163, 255, 18, 0.94)', secondary: 'rgba(0, 245, 155, 0.7)' },
            { hex: '#C084FC', glow: 'rgba(192, 132, 252, 0.92)', secondary: 'rgba(34, 211, 238, 0.68)' },
          ]
        : [
            { hex: '#00F59B', glow: 'rgba(0, 245, 155, 0.96)', secondary: 'rgba(0, 229, 255, 0.72)' },
            { hex: '#00E5FF', glow: 'rgba(0, 229, 255, 0.96)', secondary: 'rgba(56, 189, 248, 0.74)' },
            { hex: '#FF2E97', glow: 'rgba(255, 46, 151, 0.95)', secondary: 'rgba(192, 132, 252, 0.74)' },
            { hex: '#C084FC', glow: 'rgba(192, 132, 252, 0.95)', secondary: 'rgba(0, 229, 255, 0.72)' },
            { hex: '#A3FF12', glow: 'rgba(163, 255, 18, 0.95)', secondary: 'rgba(0, 245, 155, 0.74)' },
            { hex: '#FFE600', glow: 'rgba(255, 230, 0, 0.94)', secondary: 'rgba(255, 46, 151, 0.68)' },
            { hex: '#38BDF8', glow: 'rgba(56, 189, 248, 0.95)', secondary: 'rgba(168, 85, 247, 0.72)' },
            { hex: '#E0F2FE', glow: 'rgba(224, 242, 254, 0.98)', secondary: 'rgba(0, 229, 255, 0.78)' },
          ];

  const personaSeed = Array.from(String(params.personaId || 'P')).reduce(
    (acc, ch, idx) => acc + ch.charCodeAt(0) * (idx * 31 + 17),
    1337
  );
  // Quantize ops into 5-ops buckets so color/velocity variation shifts organically across surges without 1Hz DOM thrashing
  const opsBucket = Math.floor(excessOps / 5);
  const rand = createSeededPrng(personaSeed ^ (opsBucket * 2654435761));

  const edges: Array<'top' | 'right' | 'bottom' | 'left'> = [
    'top',
    'right',
    'bottom',
    'left',
  ];
  const shapes: CouncilOrderFlowSparkleShape[] = ['star', 'spark', 'orb'];

  const particles: CouncilOrderFlowBurstParticle[] = [];
  const usedColors = new Set<string>();
  let minVelocity = Number.POSITIVE_INFINITY;
  let maxVelocity = 0;

  for (let i = 0; i < particleCount; i++) {
    const edge = edges[i % 4];
    const slotInEdge = Math.floor(i / 4);
    const edgeSlots = Math.max(1, Math.ceil((particleCount - (i % 4)) / 4));
    const jitterAlongEdge = (rand() - 0.5) * 0.45;
    const frac = (slotInEdge + 0.5 + jitterAlongEdge) / edgeSlots;
    const clampedPct = Math.round(Math.max(6, Math.min(94, frac * 100)));

    // Variable velocity physics: mix high-velocity zippy streaks (1.45x-2.15x) with drifting glowing embers (0.55x-0.95x)
    const speedTierRoll = rand();
    const speedFactor =
      speedTierRoll > 0.62
        ? 1.35 + rand() * 0.85 // fast hyper-velocity sparks
        : speedTierRoll < 0.3
          ? 0.52 + rand() * 0.42 // slower luminous floating sparkles
          : 0.9 + rand() * 0.48; // medium ballistic sparks

    const baseTravelPx = 12 + burstIntensity * 14;
    const outwardPx = Number((baseTravelPx * (0.62 + speedFactor * 0.62)).toFixed(1));
    const tangentSign = rand() >= 0.5 ? 1 : -1;
    const tangentPx = Number(
      (tangentSign * (3 + rand() * 11 * (0.7 + burstIntensity * 0.5))).toFixed(1)
    );

    // Individual flight duration inversely coupled to launch speed for true variable velocity physics
    const durationSec = Number(
      Math.max(
        0.52,
        Math.min(
          1.75,
          (cycleDurationSec * (1.28 - speedFactor * 0.36)) + (rand() - 0.5) * 0.14
        )
      ).toFixed(2)
    );

    // Ballistic midpoint with aerodynamic drag & subtle drift curvature
    const dragFactor = 0.64 + rand() * 0.14;
    const curveDriftPx = Number(((rand() - 0.5) * 6.5).toFixed(1));

    let originXPercent = clampedPct;
    let originYPercent = 0;
    let txPx = tangentPx;
    let tyPx = -outwardPx;
    let midTxPx = Number((txPx * dragFactor + curveDriftPx).toFixed(1));
    let midTyPx = Number((tyPx * (dragFactor + 0.08)).toFixed(1));

    if (edge === 'right') {
      originXPercent = 100;
      originYPercent = clampedPct;
      txPx = outwardPx;
      tyPx = tangentPx;
      midTxPx = Number((txPx * (dragFactor + 0.08)).toFixed(1));
      midTyPx = Number((tyPx * dragFactor + curveDriftPx).toFixed(1));
    } else if (edge === 'bottom') {
      originXPercent = clampedPct;
      originYPercent = 100;
      txPx = tangentPx;
      tyPx = outwardPx;
      midTxPx = Number((txPx * dragFactor + curveDriftPx).toFixed(1));
      midTyPx = Number((tyPx * (dragFactor + 0.08)).toFixed(1));
    } else if (edge === 'left') {
      originXPercent = 0;
      originYPercent = clampedPct;
      txPx = -outwardPx;
      tyPx = tangentPx;
      midTxPx = Number((txPx * (dragFactor + 0.08)).toFixed(1));
      midTyPx = Number((tyPx * dragFactor + curveDriftPx).toFixed(1));
    }

    const distancePx = Math.hypot(txPx, tyPx);
    const velocityPxPerSec = Number((distancePx / durationSec).toFixed(1));
    minVelocity = Math.min(minVelocity, velocityPxPerSec);
    maxVelocity = Math.max(maxVelocity, velocityPxPerSec);

    // Randomized neon sparkle color (guarantee broad coverage across palette)
    const paletteIdx =
      i < palette.length
        ? (i + Math.floor(rand() * palette.length)) % palette.length
        : Math.floor(rand() * palette.length);
    const swatch = palette[paletteIdx];
    usedColors.add(swatch.hex);

    const shape = shapes[(i + Math.floor(rand() * 3)) % shapes.length];
    const sizePx = Number(
      (
        (shape === 'star' ? 4.4 : shape === 'spark' ? 3.4 : 2.9) +
        burstIntensity * 1.6 +
        rand() * 1.4
      ).toFixed(1)
    );
    const delaySec = Number((rand() * cycleDurationSec).toFixed(2));
    const scalePeak = Number((1.25 + burstIntensity * 0.55 + rand() * 0.35).toFixed(2));
    const rotationDeg = Math.round((rand() >= 0.5 ? 1 : -1) * (45 + rand() * 180));

    particles.push({
      id: `${params.personaId}-burst-${i}`,
      edge,
      shape,
      originXPercent,
      originYPercent,
      midTxPx,
      midTyPx,
      txPx,
      tyPx,
      velocityPxPerSec,
      durationSec,
      rotationDeg,
      sizePx,
      delaySec,
      scalePeak,
      colorHex: swatch.hex,
      glowRgba: swatch.glow,
      secondaryGlowRgba: swatch.secondary,
    });
  }

  const safeMinVel = Number.isFinite(minVelocity) ? minVelocity : 0;
  const velocitySpreadRatio =
    safeMinVel > 0 ? Number((maxVelocity / safeMinVel).toFixed(2)) : 1;

  return {
    active: true,
    animated: !Boolean(params.prefersReducedMotion),
    thresholdOps,
    excessOps,
    burstIntensity,
    particleCount,
    cycleDurationSec,
    minVelocityPxPerSec: safeMinVel,
    maxVelocityPxPerSec: maxVelocity,
    velocitySpreadRatio,
    distinctColorCount: usedColors.size,
    particles,
  };
}

/**
 * Computes a deterministic per-persona market order-flow throughput (orders/sec)
 * from real live trading engine telemetry, debate participation, and persona weight.
 */
export function computePersonaOrderFlowRateOps(
  input: CouncilPersonaOrderFlowInput
): number {
  if (!input.enabled) return 0;

  const affinity = PERSONA_ORDER_FLOW_AFFINITY[input.personaId] ?? {
    baseBias: 1.0,
    phaseOffset: 1.1,
  };

  // Logarithmic market breadth scaling prevents saturation when live Kalshi feeds track hundreds of markets
  const rawMarkets = Math.max(1, Number(input.marketsTracked) || 5);
  const marketsBase = Math.min(7.5, Math.log10(rawMarkets + 1) * 2.8);

  const orderBookPressure =
    Math.min(10, Math.max(0, Number(input.pendingOrders) || 0) * 2.4) +
    Math.min(7.5, Math.max(0, Number(input.restingOrdersCount) || 0) * 1.6) +
    Math.min(9, Math.max(0, Number(input.ordersToday) || 0) * 0.65);

  const signalMomentum =
    Math.min(5.5, Math.max(0, Number(input.signalsScanned) || 0) * 0.08) +
    Math.min(6.5, Math.max(0, Number(input.whalesSeen) || 0) * 1.1) +
    Math.min(6.5, Math.max(0, Number(input.momentumSeen) || 0) * 1.3);

  const edgeBoost = Math.min(5.5, Math.abs(Number(input.proposalEdgeCents) || 0) * 0.55);
  const jitterBurst = Math.min(5.5, Math.abs(Number(input.jitterDeltaMs) || 0) * 0.35);

  // Normalize councilWeight (typical range 0.8..2.5) smoothly into 0.78..1.34
  const rawWeight = Math.max(0.4, Math.min(3.0, Number(input.councilWeight ?? 1.0) || 1.0));
  const weightFactor = 0.72 + Math.min(0.62, (rawWeight - 0.5) * 0.28);

  const debateMultiplier =
    1 +
    (input.hasActiveVote ? 0.14 : 0) +
    (input.hasActiveSpeech ? 0.12 : 0) +
    (input.gavelSlammed ? 0.18 : 0);

  // Smooth deterministic micro-wave representing 15m Kalshi order-book bursts
  const tick = Math.max(0, Number(input.tickStep) || 0);
  const wave =
    0.78 +
    0.42 *
      (0.5 +
        0.5 * Math.sin(tick * 0.42 + affinity.phaseOffset) *
          Math.cos(tick * 0.17 + affinity.phaseOffset * 0.7));

  const rawOps =
    (marketsBase + orderBookPressure + signalMomentum + edgeBoost + jitterBurst) *
    affinity.baseBias *
    weightFactor *
    debateMultiplier *
    wave;

  return Math.max(1, Math.round(rawOps));
}

/**
 * Evaluates a Council 3D HUD persona pill's live market order-flow intensity
 * and returns CSS custom properties for an animated glowing conic border gradient
 * plus an outward perimeter particle burst when order flow exceeds 50 ops.
 */
export function evaluateCouncilPersonaOrderFlowGlow(
  input: CouncilPersonaOrderFlowInput
): CouncilPersonaOrderFlowGlowState {
  const personaId = String(input.personaId || 'UNKNOWN').trim() || 'UNKNOWN';
  const prefersReducedMotion = Boolean(input.prefersReducedMotion);

  if (!input.enabled) {
    return {
      personaId,
      ordersPerSec: 0,
      intensity: 0,
      tier: 'idle',
      isActive: false,
      isHighFrequency: false,
      isAnimated: false,
      borderWidthPx: 0,
      glowBlurPx: 0,
      glowOpacity: 0,
      borderOpacity: 0,
      rotationDurationSec: 0,
      gradientStopsCss: '',
      cssVars: {},
      badgeText: '',
      tooltipSummary: `${personaId} is muted (0 ord/s order flow)`,
      particleBurst: EMPTY_PARTICLE_BURST,
      webglShader: evaluateCouncilOrderFlowWebGLShader({
        personaId,
        enabled: false,
        ordersPerSec: 0,
        prefersReducedMotion,
      }),
    };
  }

  const ordersPerSec = computePersonaOrderFlowRateOps(input);
  const normalized = Math.min(
    1,
    ordersPerSec / COUNCIL_ORDER_FLOW_GLOW_SPEC.maxOrdersPerSecCeiling
  );
  const intensity = Number(Math.max(0.16, Math.pow(normalized, 0.82)).toFixed(3));

  const tier: CouncilPersonaOrderFlowTier =
    ordersPerSec >= COUNCIL_ORDER_FLOW_GLOW_SPEC.highFreqMaxOps
      ? 'surge'
      : ordersPerSec >= COUNCIL_ORDER_FLOW_GLOW_SPEC.elevatedMaxOps
        ? 'high-frequency'
        : ordersPerSec >= COUNCIL_ORDER_FLOW_GLOW_SPEC.steadyMaxOps
          ? 'elevated'
          : 'steady';

  const isHighFrequency = tier === 'high-frequency' || tier === 'surge';
  const isAnimated = !prefersReducedMotion;

  const rotationDurationSec = Number(
    (
      COUNCIL_ORDER_FLOW_GLOW_SPEC.maxRotationSec -
      intensity *
        (COUNCIL_ORDER_FLOW_GLOW_SPEC.maxRotationSec -
          COUNCIL_ORDER_FLOW_GLOW_SPEC.minRotationSec)
    ).toFixed(2)
  );

  const borderWidthPx = Number(
    (
      COUNCIL_ORDER_FLOW_GLOW_SPEC.minBorderWidthPx +
      intensity *
        (COUNCIL_ORDER_FLOW_GLOW_SPEC.maxBorderWidthPx -
          COUNCIL_ORDER_FLOW_GLOW_SPEC.minBorderWidthPx)
    ).toFixed(2)
  );

  const glowBlurPx = Math.round(
    COUNCIL_ORDER_FLOW_GLOW_SPEC.minGlowBlurPx +
      intensity *
        (COUNCIL_ORDER_FLOW_GLOW_SPEC.maxGlowBlurPx -
          COUNCIL_ORDER_FLOW_GLOW_SPEC.minGlowBlurPx)
  );

  const borderOpacity = Number((0.36 + intensity * 0.64).toFixed(3));
  const glowOpacity = Number((0.14 + intensity * 0.68).toFixed(3));

  // Harmonize border gradient palette with SLA severity when breaching, or vivid HFT cyan/emerald/violet
  const gradientStopsCss =
    input.slaSeverity === 'critical'
      ? '#FF3B5C 0deg, #FF8AA5 65deg, #F472B6 135deg, #A855F7 210deg, #F59E0B 285deg, #FF3B5C 360deg'
      : input.slaSeverity === 'warning'
        ? '#F59E0B 0deg, #FDE047 75deg, #22D3EE 165deg, #A855F7 255deg, #F59E0B 360deg'
        : tier === 'surge'
          ? '#00F59B 0deg, #22D3EE 70deg, #38BDF8 135deg, #C084FC 215deg, #34D399 295deg, #00F59B 360deg'
          : '#00F59B 0deg, #22D3EE 95deg, #8B5CF6 205deg, #10B981 300deg, #00F59B 360deg';

  const particleBurst = evaluateCouncilOrderFlowParticleBurst({
    personaId,
    enabled: true,
    ordersPerSec,
    slaSeverity: input.slaSeverity,
    prefersReducedMotion,
  });

  const webglShader = evaluateCouncilOrderFlowWebGLShader({
    personaId,
    enabled: true,
    ordersPerSec,
    burstIntensity: particleBurst.burstIntensity,
    velocitySpreadRatio: particleBurst.velocitySpreadRatio,
    slaSeverity: input.slaSeverity,
    prefersReducedMotion,
  });

  const cssVars: Record<string, string> = {
    '--oflow-intensity': String(intensity),
    '--oflow-border-width': `${borderWidthPx}px`,
    '--oflow-border-opacity': String(borderOpacity),
    '--oflow-glow-blur': `${glowBlurPx}px`,
    '--oflow-glow-opacity': String(glowOpacity),
    '--oflow-rotation-duration': `${rotationDurationSec}s`,
    '--oflow-gradient-stops': gradientStopsCss,
    ...(particleBurst.active
      ? {
          '--oflow-burst-intensity': String(particleBurst.burstIntensity),
          '--oflow-burst-cycle': `${particleBurst.cycleDurationSec}s`,
        }
      : {}),
  };

  const badgeText = isHighFrequency ? `⚡ ${ordersPerSec}/s` : '';
  const burstNote = particleBurst.active
    ? ` · >${particleBurst.thresholdOps} ops burst (${particleBurst.particleCount} sparks)`
    : '';
  const webglNote = webglShader.active
    ? ` · >${webglShader.thresholdOps} ops WebGL bloom ${webglShader.bloomStrength}× + CA ${webglShader.chromaticAberration}`
    : '';
  const tooltipSummary = `${personaId} order flow: ${ordersPerSec} ord/s (${tier.toUpperCase()} · border glow ${Math.round(intensity * 100)}% · ${rotationDurationSec}s sweep${burstNote}${webglNote})`;

  return {
    personaId,
    ordersPerSec,
    intensity,
    tier,
    isActive: true,
    isHighFrequency,
    isAnimated,
    borderWidthPx,
    glowBlurPx,
    glowOpacity,
    borderOpacity,
    rotationDurationSec,
    gradientStopsCss,
    cssVars,
    badgeText,
    tooltipSummary,
    particleBurst,
    webglShader,
  };
}
