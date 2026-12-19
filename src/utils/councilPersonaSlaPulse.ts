import type { CouncilLatencyBudgetMode } from '../simulation/engine';

export type CouncilPersonaSlaPulseSeverity = 'nominal' | 'warning' | 'critical';
export type CouncilPersonaSlaNeonGlowTier =
  | 'none'
  | 'low'
  | 'moderate'
  | 'high'
  | 'extreme';

export interface CouncilPersonaSlaPulseInput {
  personaId: string;
  currentLatencyMs: number;
  enabled: boolean;
  slaTargetMs: number;
  budgetMode: CouncilLatencyBudgetMode;
  activePersonaCount: number;
  customThresholdMs?: number;
  isCustomOverride?: boolean;
  prefersReducedMotion?: boolean;
}

export interface CouncilPersonaSlaPulseState {
  personaId: string;
  currentLatencyMs: number;
  dynamicSlaThresholdMs: number;
  budgetPerPersonaThresholdMs: number;
  exceedsDynamicSla: boolean;
  exceededByMs: number;
  breachRatioPct: number;
  severity: CouncilPersonaSlaPulseSeverity;
  pulseActive: boolean;
  pulseAnimated: boolean;
  pulseDurationSec: number;
  pulseClassName: string;
  accentColorHex: string;
  ringColorRgba: string;
  badgeLabel: string;
  tooltipSummary: string;
  neonGlowIntensity: number;
  neonGlowTier: CouncilPersonaSlaNeonGlowTier;
  neonGlowBlurBasePx: number;
  neonGlowBlurPeakPx: number;
  neonGlowOuterPeakPx: number;
  neonGlowSpreadPeakPx: number;
  neonGlowAlphaPeak: number;
  neonGlowCssVars: Record<string, string>;
}

export const COUNCIL_PERSONA_SLA_PULSE_SPEC = {
  warningBaseDurationSec: 1.9,
  warningMinDurationSec: 1.4,
  criticalBaseDurationSec: 1.32,
  criticalMinDurationSec: 0.84,
  criticalExceededMsThreshold: 25,
  criticalBreachRatioPctThreshold: 25,
  maxOvershootForFullGlowMs: 150,
  minActiveGlowIntensity: 0.22,
  glowCurveExponent: 0.72,
} as const;

/**
 * Resolves the per-persona dynamic SLA ceiling from the active Council Latency
 * Budget mode, user-defined SLA target, and active persona count.
 */
export function resolveDynamicPersonaSlaThresholdMs(params: {
  slaTargetMs: number;
  budgetMode: CouncilLatencyBudgetMode;
  activePersonaCount: number;
  customThresholdMs?: number;
  isCustomOverride?: boolean;
}): {
  dynamicSlaThresholdMs: number;
  budgetPerPersonaThresholdMs: number;
} {
  const safeSlaTargetMs = Math.max(1, Math.round(Number(params.slaTargetMs) || 1));
  const safeActiveCount = Math.max(1, Math.round(Number(params.activePersonaCount) || 1));

  const budgetPerPersonaThresholdMs =
    params.budgetMode === 'fleet-sum'
      ? Math.max(1, Math.round(safeSlaTargetMs / safeActiveCount))
      : safeSlaTargetMs;

  if (
    params.isCustomOverride &&
    typeof params.customThresholdMs === 'number' &&
    Number.isFinite(params.customThresholdMs) &&
    params.customThresholdMs > 0
  ) {
    const clampedCustom = Math.max(1, Math.round(params.customThresholdMs));
    return {
      dynamicSlaThresholdMs: Math.min(budgetPerPersonaThresholdMs, clampedCustom),
      budgetPerPersonaThresholdMs,
    };
  }

  return {
    dynamicSlaThresholdMs: budgetPerPersonaThresholdMs,
    budgetPerPersonaThresholdMs,
  };
}

/**
 * Maps exact latency overshoot (ms above the dynamic SLA threshold) to a
 * continuous neon glow intensity [0..1] and discrete intensity tier.
 */
export function computeOvershootNeonGlowIntensity(exceededByMs: number): {
  intensity: number;
  tier: CouncilPersonaSlaNeonGlowTier;
} {
  const safeMs = Math.max(0, Number(exceededByMs) || 0);
  if (safeMs <= 0) {
    return { intensity: 0, tier: 'none' };
  }

  const normalized = Math.min(
    1,
    safeMs / COUNCIL_PERSONA_SLA_PULSE_SPEC.maxOvershootForFullGlowMs
  );
  const curved = Math.pow(
    normalized,
    COUNCIL_PERSONA_SLA_PULSE_SPEC.glowCurveExponent
  );
  const intensity = Number(
    (
      COUNCIL_PERSONA_SLA_PULSE_SPEC.minActiveGlowIntensity +
      (1 - COUNCIL_PERSONA_SLA_PULSE_SPEC.minActiveGlowIntensity) * curved
    ).toFixed(3)
  );

  const tier: CouncilPersonaSlaNeonGlowTier =
    intensity >= 0.75
      ? 'extreme'
      : intensity >= 0.48
        ? 'high'
        : intensity >= 0.32
          ? 'moderate'
          : 'low';

  return { intensity, tier };
}

/**
 * Evaluates whether a Council 3D HUD persona pill's latency exceeds the dynamic
 * SLA threshold and returns deterministic pulse severity, classes, timing, and
 * overshoot-scaled neon glow CSS variables.
 */
export function evaluateCouncilPersonaSlaPulse(
  input: CouncilPersonaSlaPulseInput
): CouncilPersonaSlaPulseState {
  const personaId = String(input.personaId || 'UNKNOWN').trim() || 'UNKNOWN';
  const currentLatencyMs = Math.max(0, Math.round(Number(input.currentLatencyMs) || 0));
  const prefersReducedMotion = Boolean(input.prefersReducedMotion);

  const { dynamicSlaThresholdMs, budgetPerPersonaThresholdMs } =
    resolveDynamicPersonaSlaThresholdMs({
      slaTargetMs: input.slaTargetMs,
      budgetMode: input.budgetMode,
      activePersonaCount: input.activePersonaCount,
      customThresholdMs: input.customThresholdMs,
      isCustomOverride: input.isCustomOverride,
    });

  const rawExceededMs = currentLatencyMs - dynamicSlaThresholdMs;
  const exceedsDynamicSla = Boolean(input.enabled) && rawExceededMs > 0;
  const exceededByMs = exceedsDynamicSla ? rawExceededMs : 0;
  const breachRatioPct =
    exceedsDynamicSla && dynamicSlaThresholdMs > 0
      ? Math.round((exceededByMs / dynamicSlaThresholdMs) * 100)
      : 0;

  let severity: CouncilPersonaSlaPulseSeverity = 'nominal';
  if (exceedsDynamicSla) {
    severity =
      exceededByMs >= COUNCIL_PERSONA_SLA_PULSE_SPEC.criticalExceededMsThreshold ||
      breachRatioPct >= COUNCIL_PERSONA_SLA_PULSE_SPEC.criticalBreachRatioPctThreshold
        ? 'critical'
        : 'warning';
  }

  const { intensity: neonGlowIntensity, tier: neonGlowTier } =
    computeOvershootNeonGlowIntensity(exceededByMs);

  const pulseActive = exceedsDynamicSla;
  const pulseAnimated = exceedsDynamicSla && !prefersReducedMotion;

  const pulseDurationSec = !exceedsDynamicSla
    ? 0
    : severity === 'critical'
      ? Number(
          (
            COUNCIL_PERSONA_SLA_PULSE_SPEC.criticalBaseDurationSec -
            neonGlowIntensity *
              (COUNCIL_PERSONA_SLA_PULSE_SPEC.criticalBaseDurationSec -
                COUNCIL_PERSONA_SLA_PULSE_SPEC.criticalMinDurationSec)
          ).toFixed(2)
        )
      : Number(
          (
            COUNCIL_PERSONA_SLA_PULSE_SPEC.warningBaseDurationSec -
            neonGlowIntensity *
              (COUNCIL_PERSONA_SLA_PULSE_SPEC.warningBaseDurationSec -
                COUNCIL_PERSONA_SLA_PULSE_SPEC.warningMinDurationSec)
          ).toFixed(2)
        );

  const pulseClassName = !exceedsDynamicSla
    ? ''
    : severity === 'critical'
      ? pulseAnimated
        ? 'council-pill-sla-pulse-critical'
        : 'council-pill-sla-breach-critical-static'
      : pulseAnimated
        ? 'council-pill-sla-pulse-warning'
        : 'council-pill-sla-breach-warning-static';

  const accentColorHex =
    severity === 'critical'
      ? '#FF3B5C'
      : severity === 'warning'
        ? '#F59E0B'
        : '#00F59B';

  const glowRgb = severity === 'critical' ? '255, 59, 92' : '245, 158, 11';
  const glowCoreRgb = severity === 'critical' ? '255, 138, 165' : '253, 224, 71';

  const neonGlowBlurBasePx = exceedsDynamicSla
    ? Math.round(6 + neonGlowIntensity * 10)
    : 0;
  const neonGlowBlurPeakPx = exceedsDynamicSla
    ? Math.round(12 + neonGlowIntensity * 28)
    : 0;
  const neonGlowOuterPeakPx = exceedsDynamicSla
    ? Math.round(18 + neonGlowIntensity * 40)
    : 0;
  const neonGlowSpreadPeakPx = exceedsDynamicSla
    ? Number((1 + neonGlowIntensity * 2.5).toFixed(2))
    : 0;
  const neonGlowAlphaBase = exceedsDynamicSla
    ? Number((0.18 + neonGlowIntensity * 0.28).toFixed(3))
    : 0;
  const neonGlowAlphaPeak = exceedsDynamicSla
    ? Number((0.36 + neonGlowIntensity * 0.58).toFixed(3))
    : 0;
  const neonGlowOuterAlphaPeak = exceedsDynamicSla
    ? Number((0.16 + neonGlowIntensity * 0.42).toFixed(3))
    : 0;
  const neonGlowInsetBase = exceedsDynamicSla
    ? Number((0.06 + neonGlowIntensity * 0.10).toFixed(3))
    : 0;
  const neonGlowInsetPeak = exceedsDynamicSla
    ? Number((0.12 + neonGlowIntensity * 0.26).toFixed(3))
    : 0;
  const neonRingScalePeak = exceedsDynamicSla
    ? Number((1.02 + neonGlowIntensity * 0.045).toFixed(3))
    : 1;
  const neonRingOpacityStart = exceedsDynamicSla
    ? Number((0.46 + neonGlowIntensity * 0.48).toFixed(3))
    : 0;

  const ringColorRgba = exceedsDynamicSla
    ? `rgba(${glowRgb}, ${neonGlowAlphaPeak})`
    : 'rgba(0, 245, 155, 0)';

  const neonGlowCssVars: Record<string, string> = exceedsDynamicSla
    ? {
        '--sla-pulse-duration': `${pulseDurationSec}s`,
        '--sla-glow-rgb': glowRgb,
        '--sla-glow-core-rgb': glowCoreRgb,
        '--sla-glow-intensity': String(neonGlowIntensity),
        '--sla-glow-blur-base': `${neonGlowBlurBasePx}px`,
        '--sla-glow-blur-peak': `${neonGlowBlurPeakPx}px`,
        '--sla-glow-outer-peak': `${neonGlowOuterPeakPx}px`,
        '--sla-glow-spread-peak': `${neonGlowSpreadPeakPx}px`,
        '--sla-glow-alpha-base': String(neonGlowAlphaBase),
        '--sla-glow-alpha-peak': String(neonGlowAlphaPeak),
        '--sla-glow-outer-alpha-peak': String(neonGlowOuterAlphaPeak),
        '--sla-glow-inset-base': String(neonGlowInsetBase),
        '--sla-glow-inset-peak': String(neonGlowInsetPeak),
        '--sla-ring-scale-peak': String(neonRingScalePeak),
        '--sla-ring-opacity-start': String(neonRingOpacityStart),
      }
    : {};

  const modeCaption =
    input.budgetMode === 'fleet-sum'
      ? `Fleet Sum SLA share (${input.slaTargetMs}ms ÷ ${Math.max(1, input.activePersonaCount)})`
      : input.budgetMode === 'fleet-avg'
        ? `Fleet Mean SLA (${input.slaTargetMs}ms)`
        : `Critical-Path SLA (${input.slaTargetMs}ms)`;

  const badgeLabel = exceedsDynamicSla ? `+${exceededByMs}ms SLA` : '';
  const tooltipSummary = exceedsDynamicSla
    ? `${personaId} latency ${currentLatencyMs}ms exceeds dynamic SLA threshold ${dynamicSlaThresholdMs}ms (+${exceededByMs}ms / +${breachRatioPct}% · ${modeCaption} · neon glow ${Math.round(neonGlowIntensity * 100)}%)`
    : `${personaId} latency ${currentLatencyMs}ms within dynamic SLA threshold ${dynamicSlaThresholdMs}ms (${modeCaption})`;

  return {
    personaId,
    currentLatencyMs,
    dynamicSlaThresholdMs,
    budgetPerPersonaThresholdMs,
    exceedsDynamicSla,
    exceededByMs,
    breachRatioPct,
    severity,
    pulseActive,
    pulseAnimated,
    pulseDurationSec,
    pulseClassName,
    accentColorHex,
    ringColorRgba,
    badgeLabel,
    tooltipSummary,
    neonGlowIntensity,
    neonGlowTier,
    neonGlowBlurBasePx,
    neonGlowBlurPeakPx,
    neonGlowOuterPeakPx,
    neonGlowSpreadPeakPx,
    neonGlowAlphaPeak,
    neonGlowCssVars,
  };
}

export interface CouncilPersonaSlaHoverSpringMotion {
  isActive: boolean;
  isSlaBreaching: boolean;
  hoverScale: number;
  hoverY: number;
  springStiffness: number;
  springDamping: number;
  springMass: number;
  dampingRatio: number;
  springProfile: 'sla-critical-smooth' | 'sla-warning-smooth' | 'nominal-smooth' | 'reduced';
  whileHover:
    | {
        scale: number;
        y: number;
        transition: {
          type: 'spring';
          stiffness: number;
          damping: number;
          mass: number;
        };
      }
    | undefined;
}

export const COUNCIL_PERSONA_SLA_HOVER_SPRING_SPEC = {
  nominal: {
    baseScale: 1.022,
    selectedScaleBoost: 0.014,
    y: -1.5,
    selectedY: -3,
    stiffness: 300,
    damping: 26,
    mass: 0.8,
  },
  warning: {
    baseScale: 1.032,
    overshootScaleBoost: 0.012,
    selectedScaleBoost: 0.018,
    y: -2.5,
    selectedY: -3.5,
    stiffness: 320,
    damping: 26,
    mass: 0.78,
  },
  critical: {
    baseScale: 1.038,
    overshootScaleBoost: 0.016,
    selectedScaleBoost: 0.02,
    y: -3,
    selectedY: -4,
    stiffness: 360,
    damping: 27,
    mass: 0.76,
  },
  maxScaleCap: 1.062,
  selectedBaseScale: 1.036,
} as const;

/**
 * Computes a smooth, near-critically-damped Framer Motion spring scale
 * transition for hovering Council 3D HUD persona pills, dynamically adapting
 * lift and spring responsiveness to the active SLA pulse overshoot intensity.
 */
export function resolveCouncilPersonaSlaHoverSpringMotion(params: {
  slaPulse: Pick<
    CouncilPersonaSlaPulseState,
    'exceedsDynamicSla' | 'severity' | 'neonGlowIntensity'
  >;
  isSelected: boolean;
  prefersReducedMotion?: boolean;
}): CouncilPersonaSlaHoverSpringMotion {
  const { slaPulse, isSelected, prefersReducedMotion = false } = params;

  if (prefersReducedMotion) {
    return {
      isActive: false,
      isSlaBreaching: slaPulse.exceedsDynamicSla,
      hoverScale: isSelected ? COUNCIL_PERSONA_SLA_HOVER_SPRING_SPEC.selectedBaseScale : 1,
      hoverY: isSelected ? -2 : 0,
      springStiffness: 0,
      springDamping: 0,
      springMass: 1,
      dampingRatio: 1,
      springProfile: 'reduced',
      whileHover: undefined,
    };
  }

  const intensity = Math.max(0, Math.min(1, Number(slaPulse.neonGlowIntensity) || 0));

  if (slaPulse.exceedsDynamicSla && slaPulse.severity === 'critical') {
    const spec = COUNCIL_PERSONA_SLA_HOVER_SPRING_SPEC.critical;
    const rawScale = isSelected
      ? COUNCIL_PERSONA_SLA_HOVER_SPRING_SPEC.selectedBaseScale +
        spec.selectedScaleBoost +
        intensity * 0.008
      : spec.baseScale + intensity * spec.overshootScaleBoost;
    const hoverScale = Number(
      Math.min(COUNCIL_PERSONA_SLA_HOVER_SPRING_SPEC.maxScaleCap, rawScale).toFixed(3)
    );
    const hoverY = isSelected ? spec.selectedY : spec.y;
    const dampingRatio = Number(
      (spec.damping / (2 * Math.sqrt(spec.stiffness * spec.mass))).toFixed(3)
    );
    return {
      isActive: true,
      isSlaBreaching: true,
      hoverScale,
      hoverY,
      springStiffness: spec.stiffness,
      springDamping: spec.damping,
      springMass: spec.mass,
      dampingRatio,
      springProfile: 'sla-critical-smooth',
      whileHover: {
        scale: hoverScale,
        y: hoverY,
        transition: {
          type: 'spring',
          stiffness: spec.stiffness,
          damping: spec.damping,
          mass: spec.mass,
        },
      },
    };
  }

  if (slaPulse.exceedsDynamicSla) {
    const spec = COUNCIL_PERSONA_SLA_HOVER_SPRING_SPEC.warning;
    const rawScale = isSelected
      ? COUNCIL_PERSONA_SLA_HOVER_SPRING_SPEC.selectedBaseScale +
        spec.selectedScaleBoost +
        intensity * 0.006
      : spec.baseScale + intensity * spec.overshootScaleBoost;
    const hoverScale = Number(
      Math.min(COUNCIL_PERSONA_SLA_HOVER_SPRING_SPEC.maxScaleCap, rawScale).toFixed(3)
    );
    const hoverY = isSelected ? spec.selectedY : spec.y;
    const dampingRatio = Number(
      (spec.damping / (2 * Math.sqrt(spec.stiffness * spec.mass))).toFixed(3)
    );
    return {
      isActive: true,
      isSlaBreaching: true,
      hoverScale,
      hoverY,
      springStiffness: spec.stiffness,
      springDamping: spec.damping,
      springMass: spec.mass,
      dampingRatio,
      springProfile: 'sla-warning-smooth',
      whileHover: {
        scale: hoverScale,
        y: hoverY,
        transition: {
          type: 'spring',
          stiffness: spec.stiffness,
          damping: spec.damping,
          mass: spec.mass,
        },
      },
    };
  }

  const spec = COUNCIL_PERSONA_SLA_HOVER_SPRING_SPEC.nominal;
  const hoverScale = Number(
    (isSelected
      ? COUNCIL_PERSONA_SLA_HOVER_SPRING_SPEC.selectedBaseScale + spec.selectedScaleBoost
      : spec.baseScale
    ).toFixed(3)
  );
  const hoverY = isSelected ? spec.selectedY : spec.y;
  const dampingRatio = Number(
    (spec.damping / (2 * Math.sqrt(spec.stiffness * spec.mass))).toFixed(3)
  );
  return {
    isActive: true,
    isSlaBreaching: false,
    hoverScale,
    hoverY,
    springStiffness: spec.stiffness,
    springDamping: spec.damping,
    springMass: spec.mass,
    dampingRatio,
    springProfile: 'nominal-smooth',
    whileHover: {
      scale: hoverScale,
      y: hoverY,
      transition: {
        type: 'spring',
        stiffness: spec.stiffness,
        damping: spec.damping,
        mass: spec.mass,
      },
    },
  };
}

export interface CouncilSlaBreachBadgeHoverBounceMotion {
  isActive: boolean;
  hoverScale: number;
  hoverY: number;
  tapScale: number;
  springStiffness: number;
  springDamping: number;
  springMass: number;
  dampingRatio: number;
  springProfile: 'sla-badge-critical-bounce' | 'sla-badge-warning-bounce' | 'reduced' | 'inactive';
  restBoxShadow: string;
  hoverBoxShadow: string;
  cssBounceDurationMs: number;
  cssBounceEasing: string;
  cssVars: Record<string, string>;
  whileHover:
    | {
        scale: number;
        y: number;
        boxShadow: string;
        transition: {
          type: 'spring';
          stiffness: number;
          damping: number;
          mass: number;
        };
      }
    | undefined;
  whileTap: { scale: number } | undefined;
  transition:
    | {
        type: 'spring';
        stiffness: number;
        damping: number;
        mass: number;
      }
    | undefined;
}

export const COUNCIL_SLA_BREACH_BADGE_BOUNCE_SPEC = {
  warning: {
    baseScale: 1.045,
    overshootScaleBoost: 0.02,
    y: -0.5,
    tapScale: 0.96,
    stiffness: 460,
    damping: 16,
    mass: 0.65,
    cssBounceDurationMs: 380,
    cssBounceEasing: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
  },
  critical: {
    baseScale: 1.055,
    overshootScaleBoost: 0.025,
    y: -1,
    tapScale: 0.95,
    stiffness: 540,
    damping: 15.5,
    mass: 0.62,
    cssBounceDurationMs: 340,
    cssBounceEasing: 'cubic-bezier(0.34, 1.72, 0.64, 1)',
  },
  maxScaleCap: 1.08,
} as const;

/**
 * Computes a smooth, elastic spring bounce scale transition for hovering
 * an SLA breach badge inside a Council 3D HUD persona pill.
 */
export function resolveCouncilSlaBreachBadgeHoverBounceMotion(params: {
  slaPulse: Pick<
    CouncilPersonaSlaPulseState,
    'exceedsDynamicSla' | 'severity' | 'neonGlowIntensity' | 'ringColorRgba'
  >;
  prefersReducedMotion?: boolean;
}): CouncilSlaBreachBadgeHoverBounceMotion {
  const { slaPulse, prefersReducedMotion = false } = params;
  const intensity = Math.max(0, Math.min(1, Number(slaPulse.neonGlowIntensity) || 0));
  const restBoxShadow = slaPulse.exceedsDynamicSla
    ? `0 0 ${Math.round(4 + intensity * 12)}px ${slaPulse.ringColorRgba}`
    : 'none';

  if (!slaPulse.exceedsDynamicSla) {
    return {
      isActive: false,
      hoverScale: 1,
      hoverY: 0,
      tapScale: 1,
      springStiffness: 0,
      springDamping: 0,
      springMass: 1,
      dampingRatio: 1,
      springProfile: 'inactive',
      restBoxShadow,
      hoverBoxShadow: restBoxShadow,
      cssBounceDurationMs: 0,
      cssBounceEasing: 'ease',
      cssVars: {},
      whileHover: undefined,
      whileTap: undefined,
      transition: undefined,
    };
  }

  const hoverBoxShadow = `0 0 ${Math.round(9 + intensity * 18)}px ${slaPulse.ringColorRgba}`;

  if (prefersReducedMotion) {
    return {
      isActive: false,
      hoverScale: 1,
      hoverY: 0,
      tapScale: 1,
      springStiffness: 0,
      springDamping: 0,
      springMass: 1,
      dampingRatio: 1,
      springProfile: 'reduced',
      restBoxShadow,
      hoverBoxShadow,
      cssBounceDurationMs: 0,
      cssBounceEasing: 'ease',
      cssVars: {
        '--sla-badge-rest-shadow': restBoxShadow,
        '--sla-badge-hover-shadow': hoverBoxShadow,
      },
      whileHover: undefined,
      whileTap: undefined,
      transition: undefined,
    };
  }

  const isCritical = slaPulse.severity === 'critical';
  const spec = isCritical
    ? COUNCIL_SLA_BREACH_BADGE_BOUNCE_SPEC.critical
    : COUNCIL_SLA_BREACH_BADGE_BOUNCE_SPEC.warning;

  const hoverScale = Number(
    Math.min(
      COUNCIL_SLA_BREACH_BADGE_BOUNCE_SPEC.maxScaleCap,
      spec.baseScale + intensity * spec.overshootScaleBoost
    ).toFixed(3)
  );
  const dampingRatio = Number(
    (spec.damping / (2 * Math.sqrt(spec.stiffness * spec.mass))).toFixed(3)
  );

  const springTransition = {
    type: 'spring' as const,
    stiffness: spec.stiffness,
    damping: spec.damping,
    mass: spec.mass,
  };

  const cssVars: Record<string, string> = {
    '--sla-badge-hover-scale': String(hoverScale),
    '--sla-badge-hover-y': `${spec.y}px`,
    '--sla-badge-tap-scale': String(spec.tapScale),
    '--sla-badge-rest-shadow': restBoxShadow,
    '--sla-badge-hover-shadow': hoverBoxShadow,
    '--sla-badge-bounce-duration': `${spec.cssBounceDurationMs}ms`,
    '--sla-badge-bounce-easing': spec.cssBounceEasing,
  };

  return {
    isActive: true,
    hoverScale,
    hoverY: spec.y,
    tapScale: spec.tapScale,
    springStiffness: spec.stiffness,
    springDamping: spec.damping,
    springMass: spec.mass,
    dampingRatio,
    springProfile: isCritical
      ? 'sla-badge-critical-bounce'
      : 'sla-badge-warning-bounce',
    restBoxShadow,
    hoverBoxShadow,
    cssBounceDurationMs: spec.cssBounceDurationMs,
    cssBounceEasing: spec.cssBounceEasing,
    cssVars,
    whileHover: {
      scale: hoverScale,
      y: spec.y,
      boxShadow: hoverBoxShadow,
      transition: springTransition,
    },
    whileTap: { scale: spec.tapScale },
    transition: springTransition,
  };
}

export interface CouncilSlaBreachBadgeRadarPulseState {
  active: boolean;
  animated: boolean;
  severity: CouncilPersonaSlaPulseSeverity;
  ringCount: number;
  cycleDurationSec: number;
  ringDelaysSec: number[];
  maxBeaconScale: number;
  badgeWaveScaleX: number;
  badgeWaveScaleY: number;
  startOpacity: number;
  rgbColor: string;
  cssVars: Record<string, string>;
}

export const COUNCIL_SLA_BREACH_BADGE_RADAR_SPEC = {
  warning: {
    ringCount: 2,
    baseDurationSec: 1.85,
    minDurationSec: 1.32,
    baseBeaconScale: 2.5,
    overshootBeaconBoost: 0.55,
    badgeWaveScaleX: 1.045,
    badgeWaveScaleY: 1.32,
    baseOpacity: 0.62,
    overshootOpacityBoost: 0.22,
    rgbColor: '245, 158, 11',
  },
  critical: {
    ringCount: 3,
    baseDurationSec: 1.35,
    minDurationSec: 0.86,
    baseBeaconScale: 2.85,
    overshootBeaconBoost: 0.75,
    badgeWaveScaleX: 1.075,
    badgeWaveScaleY: 1.48,
    baseOpacity: 0.74,
    overshootOpacityBoost: 0.24,
    rgbColor: '255, 59, 92',
  },
} as const;

/**
 * Computes repeating staggered concentric radar pulse ring timing, scale,
 * and CSS variables for the SLA breach badge inside Council 3D HUD persona pills.
 */
export function resolveCouncilSlaBreachBadgeRadarPulse(params: {
  slaPulse: Pick<
    CouncilPersonaSlaPulseState,
    'exceedsDynamicSla' | 'severity' | 'neonGlowIntensity'
  >;
  prefersReducedMotion?: boolean;
}): CouncilSlaBreachBadgeRadarPulseState {
  const { slaPulse, prefersReducedMotion = false } = params;

  if (!slaPulse.exceedsDynamicSla) {
    return {
      active: false,
      animated: false,
      severity: 'nominal',
      ringCount: 0,
      cycleDurationSec: 0,
      ringDelaysSec: [],
      maxBeaconScale: 1,
      badgeWaveScaleX: 1,
      badgeWaveScaleY: 1,
      startOpacity: 0,
      rgbColor: '0, 245, 155',
      cssVars: {},
    };
  }

  const isCritical = slaPulse.severity === 'critical';
  const spec = isCritical
    ? COUNCIL_SLA_BREACH_BADGE_RADAR_SPEC.critical
    : COUNCIL_SLA_BREACH_BADGE_RADAR_SPEC.warning;

  const intensity = Math.max(0, Math.min(1, Number(slaPulse.neonGlowIntensity) || 0));
  const cycleDurationSec = Number(
    (
      spec.baseDurationSec -
      intensity * (spec.baseDurationSec - spec.minDurationSec)
    ).toFixed(2)
  );
  const maxBeaconScale = Number(
    (spec.baseBeaconScale + intensity * spec.overshootBeaconBoost).toFixed(2)
  );
  const startOpacity = Number(
    Math.min(0.98, spec.baseOpacity + intensity * spec.overshootOpacityBoost).toFixed(2)
  );

  const ringDelaysSec = Array.from({ length: spec.ringCount }, (_, idx) =>
    Number(((idx / spec.ringCount) * cycleDurationSec).toFixed(2))
  );

  const animated = !prefersReducedMotion;
  const cssVars: Record<string, string> = {
    '--sla-radar-rgb': spec.rgbColor,
    '--sla-radar-duration': `${cycleDurationSec}s`,
    '--sla-radar-beacon-scale': String(maxBeaconScale),
    '--sla-radar-badge-scale-x': String(spec.badgeWaveScaleX),
    '--sla-radar-badge-scale-y': String(spec.badgeWaveScaleY),
    '--sla-radar-opacity': String(startOpacity),
  };

  return {
    active: true,
    animated,
    severity: isCritical ? 'critical' : 'warning',
    ringCount: spec.ringCount,
    cycleDurationSec,
    ringDelaysSec,
    maxBeaconScale,
    badgeWaveScaleX: spec.badgeWaveScaleX,
    badgeWaveScaleY: spec.badgeWaveScaleY,
    startOpacity,
    rgbColor: spec.rgbColor,
    cssVars,
  };
}

export type CouncilSlaCriticalShakeTier = 'none' | 'critical' | 'extreme-spike';

export interface CouncilSlaBreachBadgeCriticalShakeState {
  active: boolean;
  animated: boolean;
  tier: CouncilSlaCriticalShakeTier;
  amplitudePx: number;
  cycleDurationSec: number;
  shakeClassName: string;
  cssVars: Record<string, string>;
}

export const COUNCIL_SLA_BREACH_BADGE_CRITICAL_SHAKE_SPEC = {
  baseAmplitudePx: 1.5,
  maxAmplitudePx: 2.8,
  spikeBoostAmplitudeBonusPx: 0.45,
  extremeSpikeThresholdBoostMs: 40,
  extremeOvershootRatioPct: 75,
  baseCycleDurationSec: 2.25,
  minCycleDurationSec: 1.45,
  midDampingFactor: 0.68,
  tailDampingFactor: 0.34,
} as const;

/**
 * Computes subtle, damped horizontal shake keyframe parameters for the SLA breach
 * badge inside a Council 3D HUD persona pill during critical latency spikes.
 * Inactive on nominal or warning states and cleanly disabled under reduced motion.
 */
export function resolveCouncilSlaBreachBadgeCriticalShake(params: {
  slaPulse: Pick<
    CouncilPersonaSlaPulseState,
    'exceedsDynamicSla' | 'severity' | 'neonGlowIntensity' | 'breachRatioPct'
  >;
  activeSpikeBoostMs?: number;
  latencyStatus?: string;
  prefersReducedMotion?: boolean;
}): CouncilSlaBreachBadgeCriticalShakeState {
  const {
    slaPulse,
    activeSpikeBoostMs = 0,
    latencyStatus,
    prefersReducedMotion = false,
  } = params;

  const safeBoostMs = Math.max(0, Math.round(Number(activeSpikeBoostMs) || 0));
  const isCriticalSpike =
    slaPulse.exceedsDynamicSla &&
    (slaPulse.severity === 'critical' || latencyStatus === 'critical');

  if (!isCriticalSpike) {
    return {
      active: false,
      animated: false,
      tier: 'none',
      amplitudePx: 0,
      cycleDurationSec: 0,
      shakeClassName: '',
      cssVars: {},
    };
  }

  const intensity = Math.max(0, Math.min(1, Number(slaPulse.neonGlowIntensity) || 0));
  const spec = COUNCIL_SLA_BREACH_BADGE_CRITICAL_SHAKE_SPEC;
  const isExtremeSpike =
    safeBoostMs >= spec.extremeSpikeThresholdBoostMs ||
    slaPulse.breachRatioPct >= spec.extremeOvershootRatioPct ||
    intensity >= 0.75;

  const boostBonus = safeBoostMs > 0
    ? Math.min(spec.spikeBoostAmplitudeBonusPx, (safeBoostMs / 80) * spec.spikeBoostAmplitudeBonusPx)
    : 0;

  const rawAmplitude =
    spec.baseAmplitudePx +
    intensity * (spec.maxAmplitudePx - spec.baseAmplitudePx - spec.spikeBoostAmplitudeBonusPx) +
    boostBonus;
  const amplitudePx = Number(
    Math.min(spec.maxAmplitudePx, Math.max(spec.baseAmplitudePx, rawAmplitude)).toFixed(2)
  );
  const midPx = Number((amplitudePx * spec.midDampingFactor).toFixed(2));
  const tailPx = Number((amplitudePx * spec.tailDampingFactor).toFixed(2));

  const cycleDurationSec = Number(
    (
      spec.baseCycleDurationSec -
      intensity * (spec.baseCycleDurationSec - spec.minCycleDurationSec) -
      (safeBoostMs >= spec.extremeSpikeThresholdBoostMs ? 0.12 : 0)
    ).toFixed(2)
  );
  const clampedDurationSec = Math.max(spec.minCycleDurationSec, cycleDurationSec);

  const animated = !prefersReducedMotion;
  const tier: CouncilSlaCriticalShakeTier = isExtremeSpike ? 'extreme-spike' : 'critical';

  if (!animated) {
    return {
      active: true,
      animated: false,
      tier,
      amplitudePx: 0,
      cycleDurationSec: 0,
      shakeClassName: '',
      cssVars: {},
    };
  }

  return {
    active: true,
    animated: true,
    tier,
    amplitudePx,
    cycleDurationSec: clampedDurationSec,
    shakeClassName: 'council-sla-breach-badge-critical-shake',
    cssVars: {
      '--sla-shake-duration': `${clampedDurationSec}s`,
      '--sla-shake-x-1': `-${amplitudePx}px`,
      '--sla-shake-x-2': `${amplitudePx}px`,
      '--sla-shake-x-3': `-${midPx}px`,
      '--sla-shake-x-4': `${midPx}px`,
      '--sla-shake-x-5': `-${tailPx}px`,
      '--sla-shake-x-6': `${tailPx}px`,
    },
  };
}

export const COUNCIL_SLA_BREACH_AUDIO_MUTE_STORAGE_KEY =
  'quorum_council_sla_breach_audio_muted_v1';

export type CouncilSlaBreachAudioMuteScope = 'armed' | 'persona' | 'global';

export interface CouncilSlaBreachAudioMuteState {
  personaId: string;
  isMuted: boolean;
  isPersonaMuted: boolean;
  isGlobalMuted: boolean;
  muteScope: CouncilSlaBreachAudioMuteScope;
  ariaPressed: boolean;
  ariaLabel: string;
  title: string;
}

export interface CouncilSlaBreachAudioMuteToggleResult {
  nextGlobalSoundEnabled: boolean;
  nextMutedByPersona: Record<string, boolean>;
  nextState: CouncilSlaBreachAudioMuteState;
  feedbackMessage: string;
}

/**
 * Sanitizes persisted per-persona SLA audio mute maps loaded from localStorage.
 * Retains only non-empty persona keys explicitly muted (`true`).
 */
export function sanitizeCouncilSlaAudioMutedMap(
  raw: unknown
): Record<string, boolean> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }
  const clean: Record<string, boolean> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    const trimmedKey = key.trim();
    if (trimmedKey && value === true) {
      clean[trimmedKey] = true;
    }
  }
  return clean;
}

/**
 * Resolves the effective inline SLA breach audio mute state for a single Council
 * 3D HUD persona pill, accounting for both per-persona mute and global critical
 * alert sound mute.
 */
export function resolveCouncilSlaBreachAudioMuteState(params: {
  personaId: string;
  globalSoundEnabled: boolean;
  mutedByPersona?: Record<string, boolean> | null;
}): CouncilSlaBreachAudioMuteState {
  const personaId = String(params.personaId || 'UNKNOWN').trim() || 'UNKNOWN';
  const isGlobalMuted = !params.globalSoundEnabled;
  const isPersonaMuted = Boolean(params.mutedByPersona?.[personaId]);
  const isMuted = isGlobalMuted || isPersonaMuted;
  const muteScope: CouncilSlaBreachAudioMuteScope = isGlobalMuted
    ? 'global'
    : isPersonaMuted
      ? 'persona'
      : 'armed';

  const ariaLabel =
    muteScope === 'global'
      ? `Unmute SLA breach audio notifications for ${personaId} (global audio muted)`
      : muteScope === 'persona'
        ? `Unmute SLA breach audio notifications for ${personaId}`
        : `Mute SLA breach audio notifications for ${personaId}`;

  const title =
    muteScope === 'global'
      ? `${personaId} SLA audio muted (global alerts off) · Click to unmute & re-arm`
      : muteScope === 'persona'
        ? `${personaId} SLA breach audio muted · Click to unmute alerts`
        : `${personaId} SLA breach audio armed · Click to mute alerts instantly`;

  return {
    personaId,
    isMuted,
    isPersonaMuted,
    isGlobalMuted,
    muteScope,
    ariaPressed: isMuted,
    ariaLabel,
    title,
  };
}

/**
 * Toggles inline SLA breach audio notifications for a persona.
 * If global critical alerts are muted, clicking the badge mute button instantly
 * re-arms global alerts and ensures the clicked persona is unmuted.
 */
export function toggleCouncilSlaBreachAudioMute(params: {
  personaId: string;
  globalSoundEnabled: boolean;
  mutedByPersona?: Record<string, boolean> | null;
}): CouncilSlaBreachAudioMuteToggleResult {
  const personaId = String(params.personaId || 'UNKNOWN').trim() || 'UNKNOWN';
  const nextMutedByPersona = sanitizeCouncilSlaAudioMutedMap(
    params.mutedByPersona
  );

  let nextGlobalSoundEnabled = Boolean(params.globalSoundEnabled);

  if (!nextGlobalSoundEnabled) {
    nextGlobalSoundEnabled = true;
    delete nextMutedByPersona[personaId];
  } else if (nextMutedByPersona[personaId]) {
    delete nextMutedByPersona[personaId];
  } else {
    nextMutedByPersona[personaId] = true;
  }

  const nextState = resolveCouncilSlaBreachAudioMuteState({
    personaId,
    globalSoundEnabled: nextGlobalSoundEnabled,
    mutedByPersona: nextMutedByPersona,
  });

  const feedbackMessage = nextState.isMuted
    ? `🔇 SLA breach audio notifications muted for ${personaId}`
    : !params.globalSoundEnabled
      ? `🔊 SLA breach audio notifications re-armed for ${personaId}`
      : `🔊 SLA breach audio notifications unmuted for ${personaId}`;

  return {
    nextGlobalSoundEnabled,
    nextMutedByPersona,
    nextState,
    feedbackMessage,
  };
}

/**
 * Returns whether SLA / critical-latency notification audio is permitted for a
 * specific persona given the global sound setting and per-persona mute map.
 */
export function isCouncilSlaNotificationAudioAllowed(params: {
  personaId: string;
  globalSoundEnabled: boolean;
  mutedByPersona?: Record<string, boolean> | null;
}): boolean {
  const personaId = String(params.personaId || '').trim();
  if (!personaId || !params.globalSoundEnabled) {
    return false;
  }
  return !Boolean(params.mutedByPersona?.[personaId]);
}

/**
 * Filters a batch of detected critical latency pulse events by per-persona mute
 * state so muted personas are silenced without suppressing unmuted breaches.
 */
export function selectUnmutedCouncilCriticalPulse<
  T extends { personaId: string }
>(params: {
  pulseEvents: readonly T[];
  globalSoundEnabled: boolean;
  mutedByPersona?: Record<string, boolean> | null;
}): {
  shouldPlay: boolean;
  primaryPulse: T | null;
  playableCount: number;
  suppressedCount: number;
} {
  const events = Array.isArray(params.pulseEvents) ? params.pulseEvents : [];
  if (events.length === 0) {
    return {
      shouldPlay: false,
      primaryPulse: null,
      playableCount: 0,
      suppressedCount: 0,
    };
  }

  const playable = events.filter((evt) =>
    isCouncilSlaNotificationAudioAllowed({
      personaId: evt.personaId,
      globalSoundEnabled: params.globalSoundEnabled,
      mutedByPersona: params.mutedByPersona,
    })
  );

  return {
    shouldPlay: playable.length > 0,
    primaryPulse: playable[0] ?? null,
    playableCount: playable.length,
    suppressedCount: events.length - playable.length,
  };
}

export type CouncilSlaAudioMuteButtonSpringProfile =
  | 'armed-critical-spring'
  | 'armed-warning-spring'
  | 'muted-spring'
  | 'reduced';

export interface CouncilSlaAudioMuteButtonSpringConfig {
  type: 'spring';
  stiffness: number;
  damping: number;
  mass: number;
}

export interface CouncilSlaAudioMuteButtonSpringMotion {
  isActive: boolean;
  springProfile: CouncilSlaAudioMuteButtonSpringProfile;
  hoverScale: number;
  hoverY: number;
  tapScale: number;
  togglePopScale: number;
  toggleHoldMs: number;
  springStiffness: number;
  springDamping: number;
  springMass: number;
  dampingRatio: number;
  showToggleRing: boolean;
  transition: CouncilSlaAudioMuteButtonSpringConfig | undefined;
  whileHover:
    | {
        scale: number;
        y: number;
        transition: CouncilSlaAudioMuteButtonSpringConfig;
      }
    | undefined;
  whileTap:
    | {
        scale: number;
        transition: CouncilSlaAudioMuteButtonSpringConfig;
      }
    | undefined;
  iconTransition: CouncilSlaAudioMuteButtonSpringConfig | undefined;
  iconInitialScale: number;
  iconInitialRotateDeg: number;
}

export const COUNCIL_SLA_AUDIO_MUTE_BUTTON_SPRING_SPEC = {
  armedCritical: {
    hoverScale: 1.18,
    hoverY: -0.5,
    tapScale: 0.86,
    togglePopScale: 1.24,
    toggleHoldMs: 130,
    stiffness: 520,
    damping: 17,
    mass: 0.56,
  },
  armedWarning: {
    hoverScale: 1.15,
    hoverY: -0.5,
    tapScale: 0.87,
    togglePopScale: 1.2,
    toggleHoldMs: 130,
    stiffness: 480,
    damping: 18,
    mass: 0.58,
  },
  muted: {
    hoverScale: 1.14,
    hoverY: -0.5,
    tapScale: 0.88,
    togglePopScale: 1.18,
    toggleHoldMs: 120,
    stiffness: 460,
    damping: 19,
    mass: 0.6,
  },
  tapSpring: {
    stiffness: 640,
    damping: 24,
    mass: 0.5,
  },
  iconSpring: {
    stiffness: 560,
    damping: 20,
    mass: 0.52,
  },
  maxScaleCap: 1.26,
} as const;

/**
 * Resolves smooth Framer Motion spring scale and toggle-pop physics for the
 * inline audio mute toggle button inside a Council 3D HUD persona pill's SLA
 * breach badge. Cleanly disables spring transforms when reduced motion is set.
 */
export function resolveCouncilSlaAudioMuteButtonSpringMotion(params: {
  isMuted: boolean;
  severity: CouncilPersonaSlaPulseSeverity;
  prefersReducedMotion?: boolean;
}): CouncilSlaAudioMuteButtonSpringMotion {
  const { isMuted, severity, prefersReducedMotion = false } = params;

  if (prefersReducedMotion) {
    return {
      isActive: false,
      springProfile: 'reduced',
      hoverScale: 1,
      hoverY: 0,
      tapScale: 1,
      togglePopScale: 1,
      toggleHoldMs: 0,
      springStiffness: 0,
      springDamping: 0,
      springMass: 1,
      dampingRatio: 1,
      showToggleRing: false,
      transition: undefined,
      whileHover: undefined,
      whileTap: undefined,
      iconTransition: undefined,
      iconInitialScale: 1,
      iconInitialRotateDeg: 0,
    };
  }

  const spec = isMuted
    ? COUNCIL_SLA_AUDIO_MUTE_BUTTON_SPRING_SPEC.muted
    : severity === 'critical'
      ? COUNCIL_SLA_AUDIO_MUTE_BUTTON_SPRING_SPEC.armedCritical
      : COUNCIL_SLA_AUDIO_MUTE_BUTTON_SPRING_SPEC.armedWarning;

  const springProfile: CouncilSlaAudioMuteButtonSpringProfile = isMuted
    ? 'muted-spring'
    : severity === 'critical'
      ? 'armed-critical-spring'
      : 'armed-warning-spring';

  const hoverScale = Number(
    Math.min(
      COUNCIL_SLA_AUDIO_MUTE_BUTTON_SPRING_SPEC.maxScaleCap,
      spec.hoverScale
    ).toFixed(3)
  );
  const togglePopScale = Number(
    Math.min(
      COUNCIL_SLA_AUDIO_MUTE_BUTTON_SPRING_SPEC.maxScaleCap,
      spec.togglePopScale
    ).toFixed(3)
  );
  const dampingRatio = Number(
    (spec.damping / (2 * Math.sqrt(spec.stiffness * spec.mass))).toFixed(3)
  );

  const springTransition: CouncilSlaAudioMuteButtonSpringConfig = {
    type: 'spring',
    stiffness: spec.stiffness,
    damping: spec.damping,
    mass: spec.mass,
  };

  const tapTransition: CouncilSlaAudioMuteButtonSpringConfig = {
    type: 'spring',
    stiffness: COUNCIL_SLA_AUDIO_MUTE_BUTTON_SPRING_SPEC.tapSpring.stiffness,
    damping: COUNCIL_SLA_AUDIO_MUTE_BUTTON_SPRING_SPEC.tapSpring.damping,
    mass: COUNCIL_SLA_AUDIO_MUTE_BUTTON_SPRING_SPEC.tapSpring.mass,
  };

  const iconTransition: CouncilSlaAudioMuteButtonSpringConfig = {
    type: 'spring',
    stiffness: COUNCIL_SLA_AUDIO_MUTE_BUTTON_SPRING_SPEC.iconSpring.stiffness,
    damping: COUNCIL_SLA_AUDIO_MUTE_BUTTON_SPRING_SPEC.iconSpring.damping,
    mass: COUNCIL_SLA_AUDIO_MUTE_BUTTON_SPRING_SPEC.iconSpring.mass,
  };

  return {
    isActive: true,
    springProfile,
    hoverScale,
    hoverY: spec.hoverY,
    tapScale: spec.tapScale,
    togglePopScale,
    toggleHoldMs: spec.toggleHoldMs,
    springStiffness: spec.stiffness,
    springDamping: spec.damping,
    springMass: spec.mass,
    dampingRatio,
    showToggleRing: true,
    transition: springTransition,
    whileHover: {
      scale: hoverScale,
      y: spec.hoverY,
      transition: springTransition,
    },
    whileTap: {
      scale: spec.tapScale,
      transition: tapTransition,
    },
    iconTransition,
    iconInitialScale: 0.56,
    iconInitialRotateDeg: isMuted ? -20 : 20,
  };
}

export type CouncilSlaBreachBadgeNeonTier =
  | 'none'
  | 'muted-ambient'
  | 'warning-intense'
  | 'critical-intense';

export interface CouncilSlaBreachBadgeNeonNotificationState {
  active: boolean;
  animated: boolean;
  tier: CouncilSlaBreachBadgeNeonTier;
  intensity: number;
  cycleDurationSec: number;
  sweepDurationSec: number;
  showNeonSweep: boolean;
  neonClassName: string;
  cssVars: Record<string, string>;
}

export const COUNCIL_SLA_BREACH_BADGE_NEON_NOTIFICATION_SPEC = {
  criticalArmed: {
    baseDurationSec: 1.06,
    minDurationSec: 0.76,
    sweepBaseDurationSec: 1.65,
    sweepMinDurationSec: 1.2,
    rgb: '255, 42, 98',
    hotRgb: '255, 166, 198',
    coreHex: '#FF4D7E',
    blurMinPx: 7,
    blurPeakBasePx: 18,
    blurPeakOvershootPx: 14,
    coronaPeakBasePx: 28,
    coronaPeakOvershootPx: 20,
    alphaMin: 0.48,
    alphaPeakBase: 0.88,
    alphaPeakOvershoot: 0.12,
    insetPeakBase: 0.34,
    insetPeakOvershoot: 0.22,
  },
  warningArmed: {
    baseDurationSec: 1.36,
    minDurationSec: 1.02,
    sweepBaseDurationSec: 2.05,
    sweepMinDurationSec: 1.55,
    rgb: '245, 158, 11',
    hotRgb: '254, 240, 138',
    coreHex: '#FBBF24',
    blurMinPx: 6,
    blurPeakBasePx: 14,
    blurPeakOvershootPx: 10,
    coronaPeakBasePx: 22,
    coronaPeakOvershootPx: 14,
    alphaMin: 0.38,
    alphaPeakBase: 0.78,
    alphaPeakOvershoot: 0.16,
    insetPeakBase: 0.26,
    insetPeakOvershoot: 0.16,
  },
  mutedAmbient: {
    durationSec: 2.35,
    rgbCritical: '255, 59, 92',
    rgbWarning: '245, 158, 11',
    hotRgb: '226, 232, 240',
    coreHexCritical: '#FB7185',
    coreHexWarning: '#F59E0B',
    blurMinPx: 3,
    blurPeakPx: 8,
    coronaPeakPx: 12,
    alphaMin: 0.16,
    alphaPeak: 0.36,
    insetPeak: 0.12,
  },
} as const;

/**
 * Resolves an intense pulsing neon keyframe notification state for the SLA
 * breach badge inside a Council 3D HUD persona pill. Scales glow bloom, border
 * incandescence, text radiance, and pulse cadence by breach severity and
 * overshoot, dials down smoothly to a calm ambient glow when muted, and falls
 * back to a crisp static neon outline under reduced motion.
 */
export function resolveCouncilSlaBreachBadgeNeonNotification(params: {
  slaPulse: Pick<
    CouncilPersonaSlaPulseState,
    'exceedsDynamicSla' | 'severity' | 'neonGlowIntensity'
  >;
  isAudioMuted?: boolean;
  prefersReducedMotion?: boolean;
}): CouncilSlaBreachBadgeNeonNotificationState {
  const {
    slaPulse,
    isAudioMuted = false,
    prefersReducedMotion = false,
  } = params;

  if (!slaPulse.exceedsDynamicSla) {
    return {
      active: false,
      animated: false,
      tier: 'none',
      intensity: 0,
      cycleDurationSec: 0,
      sweepDurationSec: 0,
      showNeonSweep: false,
      neonClassName: '',
      cssVars: {},
    };
  }

  const rawIntensity = Math.max(
    0,
    Math.min(1, Number(slaPulse.neonGlowIntensity) || 0)
  );
  const isCritical = slaPulse.severity === 'critical';
  const animated = !prefersReducedMotion;

  if (isAudioMuted) {
    const spec = COUNCIL_SLA_BREACH_BADGE_NEON_NOTIFICATION_SPEC.mutedAmbient;
    const rgb = isCritical ? spec.rgbCritical : spec.rgbWarning;
    const coreHex = isCritical ? spec.coreHexCritical : spec.coreHexWarning;
    const intensity = Number((0.24 + rawIntensity * 0.14).toFixed(3));

    return {
      active: true,
      animated,
      tier: 'muted-ambient',
      intensity,
      cycleDurationSec: animated ? spec.durationSec : 0,
      sweepDurationSec: 0,
      showNeonSweep: false,
      neonClassName: animated
        ? 'council-sla-badge-neon-pulse-ambient'
        : 'council-sla-badge-neon-pulse-static',
      cssVars: {
        '--sla-neon-rgb': rgb,
        '--sla-neon-hot-rgb': spec.hotRgb,
        '--sla-neon-core-hex': coreHex,
        '--sla-neon-duration': `${spec.durationSec}s`,
        '--sla-neon-blur-min': `${spec.blurMinPx}px`,
        '--sla-neon-blur-peak': `${spec.blurPeakPx}px`,
        '--sla-neon-corona-peak': `${spec.coronaPeakPx}px`,
        '--sla-neon-alpha-min': String(spec.alphaMin),
        '--sla-neon-alpha-peak': String(spec.alphaPeak),
        '--sla-neon-inset-peak': String(spec.insetPeak),
        '--sla-neon-text-glow': `0 0 4px rgba(${rgb}, 0.35)`,
      },
    };
  }

  const spec = isCritical
    ? COUNCIL_SLA_BREACH_BADGE_NEON_NOTIFICATION_SPEC.criticalArmed
    : COUNCIL_SLA_BREACH_BADGE_NEON_NOTIFICATION_SPEC.warningArmed;

  const tier: CouncilSlaBreachBadgeNeonTier = isCritical
    ? 'critical-intense'
    : 'warning-intense';

  const intensity = Number(
    Math.min(1, (isCritical ? 0.68 : 0.52) + rawIntensity * 0.32).toFixed(3)
  );
  const cycleDurationSec = Number(
    (
      spec.baseDurationSec -
      rawIntensity * (spec.baseDurationSec - spec.minDurationSec)
    ).toFixed(2)
  );
  const sweepDurationSec = Number(
    (
      spec.sweepBaseDurationSec -
      rawIntensity * (spec.sweepBaseDurationSec - spec.sweepMinDurationSec)
    ).toFixed(2)
  );
  const blurPeakPx = Math.round(
    spec.blurPeakBasePx + rawIntensity * spec.blurPeakOvershootPx
  );
  const coronaPeakPx = Math.round(
    spec.coronaPeakBasePx + rawIntensity * spec.coronaPeakOvershootPx
  );
  const alphaPeak = Number(
    Math.min(
      1,
      spec.alphaPeakBase + rawIntensity * spec.alphaPeakOvershoot
    ).toFixed(3)
  );
  const insetPeak = Number(
    Math.min(
      0.62,
      spec.insetPeakBase + rawIntensity * spec.insetPeakOvershoot
    ).toFixed(3)
  );

  return {
    active: true,
    animated,
    tier,
    intensity,
    cycleDurationSec: animated ? cycleDurationSec : 0,
    sweepDurationSec: animated ? sweepDurationSec : 0,
    showNeonSweep: animated,
    neonClassName: animated
      ? 'council-sla-badge-neon-pulse-intense'
      : 'council-sla-badge-neon-pulse-static',
    cssVars: {
      '--sla-neon-rgb': spec.rgb,
      '--sla-neon-hot-rgb': spec.hotRgb,
      '--sla-neon-core-hex': spec.coreHex,
      '--sla-neon-duration': `${cycleDurationSec}s`,
      '--sla-neon-sweep-duration': `${sweepDurationSec}s`,
      '--sla-neon-blur-min': `${spec.blurMinPx}px`,
      '--sla-neon-blur-peak': `${blurPeakPx}px`,
      '--sla-neon-corona-peak': `${coronaPeakPx}px`,
      '--sla-neon-alpha-min': String(spec.alphaMin),
      '--sla-neon-alpha-peak': String(alphaPeak),
      '--sla-neon-inset-peak': String(insetPeak),
      '--sla-neon-text-glow': `0 0 ${isCritical ? 8 : 6}px rgba(${spec.rgb}, 0.92), 0 0 2px rgba(${spec.hotRgb}, 0.88)`,
    },
  };
}

export const COUNCIL_SLA_BREACH_1H_WINDOW_MS = 3_600_000;

export type CouncilSlaBreach1hSeverityTier =
  | 'none'
  | 'isolated'
  | 'recurring'
  | 'chronic';

export interface CouncilSlaBreach1hCounterState {
  personaId: string;
  historicalBreachCount1h: number;
  liveSessionBreachIncrements: number;
  manualSpikeInjections1h: number;
  totalBreachCount1h: number;
  breachRatePct1h: number;
  tier: CouncilSlaBreach1hSeverityTier;
  formattedCount: string;
  badgeText: string;
  ariaLabel: string;
  tooltipSummary: string;
  animateCountTransition: boolean;
  springTransition:
    | {
        type: 'spring';
        stiffness: number;
        damping: number;
        mass: number;
      }
    | undefined;
}

/**
 * Prunes breach timestamps to only those within the rolling 1-hour window.
 */
export function pruneRolling1hBreachTimestamps(
  timestampsMs: readonly number[],
  nowMs: number,
  windowMs: number = COUNCIL_SLA_BREACH_1H_WINDOW_MS
): number[] {
  if (!Array.isArray(timestampsMs) || timestampsMs.length === 0) {
    return [];
  }
  const safeWindow = Math.max(1_000, Math.round(Number(windowMs) || COUNCIL_SLA_BREACH_1H_WINDOW_MS));
  const cutoff = nowMs - safeWindow;
  return timestampsMs.filter(
    (ts) => Number.isFinite(ts) && ts >= cutoff && ts <= nowMs + 1_000
  );
}

/**
 * Records new live SLA breach entry transitions (false -> true) per persona and
 * prunes entries older than the rolling 1-hour window.
 */
export function recordLiveSlaBreachTransition(params: {
  prevBreachingByPersona: Record<string, boolean>;
  nextBreachingByPersona: Record<string, boolean>;
  timestampsByPersona: Record<string, number[]>;
  nowMs: number;
  windowMs?: number;
}): {
  nextTimestampsByPersona: Record<string, number[]>;
  newlyBreachedPersonaIds: string[];
  didChange: boolean;
} {
  const {
    prevBreachingByPersona,
    nextBreachingByPersona,
    timestampsByPersona,
    nowMs,
    windowMs = COUNCIL_SLA_BREACH_1H_WINDOW_MS,
  } = params;

  const allPersonaIds = new Set<string>([
    ...Object.keys(timestampsByPersona),
    ...Object.keys(nextBreachingByPersona),
  ]);
  const nextTimestampsByPersona: Record<string, number[]> = {};
  const newlyBreachedPersonaIds: string[] = [];
  let didChange = false;

  for (const pId of allPersonaIds) {
    const prevList = timestampsByPersona[pId] ?? [];
    const pruned = pruneRolling1hBreachTimestamps(prevList, nowMs, windowMs);
    if (pruned.length !== prevList.length) {
      didChange = true;
    }

    const wasBreaching = Boolean(prevBreachingByPersona[pId]);
    const isNowBreaching = Boolean(nextBreachingByPersona[pId]);
    if (!wasBreaching && isNowBreaching) {
      pruned.push(nowMs);
      newlyBreachedPersonaIds.push(pId);
      didChange = true;
    }

    if (pruned.length > 0) {
      nextTimestampsByPersona[pId] = pruned;
    }
  }

  return {
    nextTimestampsByPersona,
    newlyBreachedPersonaIds,
    didChange,
  };
}

/**
 * Evaluates the cumulative SLA breach count over the last hour for a Council
 * 3D HUD persona pill by combining the rolling 60-minute historical latency
 * window against the active dynamic SLA threshold with live session breach
 * transitions and manual spike injections.
 */
export function evaluateCouncilSlaCumulative1hBreachCount(params: {
  personaId: string;
  dynamicSlaThresholdMs: number;
  exceedsDynamicSla: boolean;
  samples1h: ReadonlyArray<{ latencyMs: number }>;
  liveSessionIncrements?: number;
  manualSpikeInjections1h?: number;
  prefersReducedMotion?: boolean;
}): CouncilSlaBreach1hCounterState {
  const personaId = String(params.personaId || 'UNKNOWN').trim() || 'UNKNOWN';
  const thresholdMs = Math.max(1, Math.round(Number(params.dynamicSlaThresholdMs) || 1));
  const samples = Array.isArray(params.samples1h) ? params.samples1h : [];
  const prefersReducedMotion = Boolean(params.prefersReducedMotion);

  let historicalBreachCount1h = 0;
  for (const sample of samples) {
    if (Number(sample?.latencyMs) > thresholdMs) {
      historicalBreachCount1h += 1;
    }
  }

  const liveSessionBreachIncrements = Math.max(
    0,
    Math.round(Number(params.liveSessionIncrements) || 0)
  );
  const manualSpikeInjections1h = Math.max(
    0,
    Math.round(Number(params.manualSpikeInjections1h) || 0)
  );

  const rawTotal =
    historicalBreachCount1h +
    liveSessionBreachIncrements +
    manualSpikeInjections1h;
  const totalBreachCount1h = params.exceedsDynamicSla
    ? Math.max(1, rawTotal)
    : rawTotal;

  const sampleWindowCount = Math.max(1, samples.length || 60);
  const breachRatePct1h = Math.min(
    100,
    Math.round((Math.min(sampleWindowCount, historicalBreachCount1h) / sampleWindowCount) * 100)
  );

  const tier: CouncilSlaBreach1hSeverityTier =
    totalBreachCount1h >= 18
      ? 'chronic'
      : totalBreachCount1h >= 5
        ? 'recurring'
        : totalBreachCount1h >= 1
          ? 'isolated'
          : 'none';

  const formattedCount =
    totalBreachCount1h > 999 ? '999+' : String(totalBreachCount1h);
  const badgeText = `${formattedCount}/1h`;

  const ariaLabel = `${totalBreachCount1h} cumulative SLA ${
    totalBreachCount1h === 1 ? 'breach' : 'breaches'
  } over the last hour for ${personaId} (${breachRatePct1h}% of 60m window)`;

  const tooltipSummary = `${personaId}: ${totalBreachCount1h} total cumulative SLA ${
    totalBreachCount1h === 1 ? 'breach' : 'breaches'
  } in the last 1h (${historicalBreachCount1h}/60m > ${thresholdMs}ms${
    liveSessionBreachIncrements > 0
      ? ` + ${liveSessionBreachIncrements} live`
      : ''
  }${
    manualSpikeInjections1h > 0 ? ` + ${manualSpikeInjections1h} injected` : ''
  } · ${tier.toUpperCase()})`;

  const animateCountTransition = !prefersReducedMotion;

  return {
    personaId,
    historicalBreachCount1h,
    liveSessionBreachIncrements,
    manualSpikeInjections1h,
    totalBreachCount1h,
    breachRatePct1h,
    tier,
    formattedCount,
    badgeText,
    ariaLabel,
    tooltipSummary,
    animateCountTransition,
    springTransition: animateCountTransition
      ? {
          type: 'spring',
          stiffness: 480,
          damping: 22,
          mass: 0.55,
        }
      : undefined,
  };
}

export interface CouncilVoiceTelemetryBandSpec {
  readonly index: number;
  readonly bandLabel: 'SUB' | 'LOW' | 'MID' | 'HI-MID' | 'PRES' | 'AIR';
  readonly centerFreqHz: number;
  readonly formantWeight: number;
}

export const COUNCIL_VOICE_TELEMETRY_BANDS: readonly CouncilVoiceTelemetryBandSpec[] = [
  { index: 0, bandLabel: 'SUB', centerFreqHz: 120, formantWeight: 0.62 },
  { index: 1, bandLabel: 'LOW', centerFreqHz: 320, formantWeight: 0.88 },
  { index: 2, bandLabel: 'MID', centerFreqHz: 850, formantWeight: 1.0 },
  { index: 3, bandLabel: 'HI-MID', centerFreqHz: 1800, formantWeight: 0.92 },
  { index: 4, bandLabel: 'PRES', centerFreqHz: 3600, formantWeight: 0.76 },
  { index: 5, bandLabel: 'AIR', centerFreqHz: 6800, formantWeight: 0.58 },
] as const;

export type CouncilSlaVoiceSpectrumMode =
  | 'speaking-live'
  | 'telemetry-armed'
  | 'muted'
  | 'reduced-motion';

export interface CouncilSlaVoiceSpectrumBand {
  index: number;
  bandLabel: CouncilVoiceTelemetryBandSpec['bandLabel'];
  centerFreqHz: number;
  minScaleY: number;
  midScaleY: number;
  peakScaleY: number;
  cycleDurationSec: number;
  delaySec: number;
  colorHex: string;
  cssVars: Record<string, string>;
}

export interface CouncilSlaVoiceSpectrumState {
  personaId: string;
  mode: CouncilSlaVoiceSpectrumMode;
  isActive: boolean;
  isAnimated: boolean;
  isSpeaking: boolean;
  bandCount: number;
  peakEnergy: number;
  dominantFreqHz: number;
  bands: CouncilSlaVoiceSpectrumBand[];
  ariaLabel: string;
  tooltipSummary: string;
}

const CRITICAL_VOICE_SPECTRUM_COLORS: readonly string[] = [
  '#FF2A6D',
  '#FF4D7E',
  '#FF6B6B',
  '#FFB020',
  '#22D3EE',
  '#67E8F9',
];

const WARNING_VOICE_SPECTRUM_COLORS: readonly string[] = [
  '#F59E0B',
  '#FBBF24',
  '#FCD34D',
  '#FDE68A',
  '#34D399',
  '#22D3EE',
];

const MUTED_VOICE_SPECTRUM_COLOR = '#64748B';

function hashPersonaSpectrumSeed(personaId: string): number {
  let hash = 2166136261;
  for (let i = 0; i < personaId.length; i += 1) {
    hash ^= personaId.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) % 997;
}

/**
 * Evaluates a 6-band live voice telemetry frequency spectrum model for the
 * inline audio waveform visualizer positioned alongside the SLA breach pill
 * mute toggle button.
 */
export function evaluateCouncilSlaVoiceSpectrum(params: {
  personaId: string;
  severity: 'nominal' | 'warning' | 'critical';
  overshootIntensity: number;
  isAudioMuted: boolean;
  hasActiveSpeech: boolean;
  hasActiveVote?: boolean;
  jitterDeltaMs?: number;
  ordersPerSec?: number;
  tickStep?: number;
  masterGain?: number;
  prefersReducedMotion?: boolean;
}): CouncilSlaVoiceSpectrumState {
  const personaId = String(params.personaId || 'UNKNOWN').trim() || 'UNKNOWN';
  const severity = params.severity;
  const overshoot = Math.max(0, Math.min(1, Number(params.overshootIntensity) || 0));
  const masterGain =
    params.masterGain === undefined
      ? 1
      : Math.max(0, Math.min(1, Number(params.masterGain) || 0));
  const isAudioMuted = Boolean(params.isAudioMuted) || masterGain <= 0.001;
  const hasActiveSpeech = Boolean(params.hasActiveSpeech);
  const hasActiveVote = Boolean(params.hasActiveVote);
  const absJitter = Math.min(1, Math.abs(Number(params.jitterDeltaMs) || 0) / 40);
  const opsNorm = Math.min(1, Math.max(0, Number(params.ordersPerSec) || 0) / 140);
  const tickStep = Number.isFinite(params.tickStep) ? Number(params.tickStep) : 0;
  const prefersReducedMotion = Boolean(params.prefersReducedMotion);

  const seed = hashPersonaSpectrumSeed(personaId);
  const seedPhase = (seed / 997) * Math.PI * 2;
  const palette =
    severity === 'warning'
      ? WARNING_VOICE_SPECTRUM_COLORS
      : CRITICAL_VOICE_SPECTRUM_COLORS;

  if (isAudioMuted) {
    const flatScale = 0.16;
    const mutedBands: CouncilSlaVoiceSpectrumBand[] = COUNCIL_VOICE_TELEMETRY_BANDS.map(
      (spec) => ({
        index: spec.index,
        bandLabel: spec.bandLabel,
        centerFreqHz: spec.centerFreqHz,
        minScaleY: flatScale,
        midScaleY: flatScale,
        peakScaleY: flatScale,
        cycleDurationSec: 0,
        delaySec: 0,
        colorHex: MUTED_VOICE_SPECTRUM_COLOR,
        cssVars: {
          '--wf-min': String(flatScale),
          '--wf-mid': String(flatScale),
          '--wf-peak': String(flatScale),
          '--wf-duration': '0s',
          '--wf-delay': '0s',
          '--wf-bar-color': MUTED_VOICE_SPECTRUM_COLOR,
        },
      })
    );

    return {
      personaId,
      mode: 'muted',
      isActive: false,
      isAnimated: false,
      isSpeaking: false,
      bandCount: mutedBands.length,
      peakEnergy: 0,
      dominantFreqHz: 0,
      bands: mutedBands,
      ariaLabel: `${personaId} voice telemetry frequency spectrum muted (6 bands flatlined)`,
      tooltipSummary: `${personaId} voice telemetry spectrum MUTED · click mute toggle or raise master gain to arm 6-band live audio telemetry`,
    };
  }

  const speechBoost = hasActiveSpeech ? 0.24 : hasActiveVote ? 0.1 : 0;
  const gainVisualScale = 0.34 + 0.66 * Math.sqrt(masterGain);
  const baseEnergy = Math.max(
    0.24,
    Math.min(
      1,
      (0.36 + overshoot * 0.34 + speechBoost + absJitter * 0.14 + opsNorm * 0.1) *
        gainVisualScale
    )
  );

  let highestBandPeak = -1;
  let dominantFreqHz = 850;

  const bands: CouncilSlaVoiceSpectrumBand[] = COUNCIL_VOICE_TELEMETRY_BANDS.map(
    (spec) => {
      const i = spec.index;
      const harmonicWave =
        0.5 +
        0.5 *
          Math.sin(
            seedPhase + i * 1.18 + tickStep * (0.42 + i * 0.11)
          );
      const upperTelemetryExcitation =
        i >= 3 ? (overshoot * 0.18 + absJitter * 0.16 + opsNorm * 0.12) : 0;
      const vocalFormantBoost =
        hasActiveSpeech && i >= 1 && i <= 3 ? 0.16 : 0;

      const rawPeak =
        baseEnergy * (0.64 + 0.36 * spec.formantWeight) +
        harmonicWave * 0.18 +
        upperTelemetryExcitation +
        vocalFormantBoost;
      const peakScaleY = Number(Math.max(0.32, Math.min(1, rawPeak)).toFixed(2));
      const minScaleY = Number(
        Math.max(0.16, Math.min(peakScaleY - 0.14, 0.18 + baseEnergy * 0.16 * spec.formantWeight)).toFixed(2)
      );
      const midScaleY = Number(
        Math.max(
          minScaleY + 0.06,
          Math.min(peakScaleY - 0.04, minScaleY + (peakScaleY - minScaleY) * (0.48 + 0.18 * ((i + seed) % 2)))
        ).toFixed(2)
      );

      if (peakScaleY > highestBandPeak) {
        highestBandPeak = peakScaleY;
        dominantFreqHz = spec.centerFreqHz;
      }

      const speedFactor = hasActiveSpeech ? 0.78 : severity === 'critical' ? 0.88 : 1.05;
      const rawDuration =
        (0.46 + ((i * 7 + (seed % 5)) % 6) * 0.085) * speedFactor;
      const cycleDurationSec = prefersReducedMotion
        ? 0
        : Number(Math.max(0.34, Math.min(1.15, rawDuration)).toFixed(2));
      const delaySec = prefersReducedMotion
        ? 0
        : Number((((i * 0.09 + (seed % 7) * 0.03) % 0.55) * -1).toFixed(2));
      const colorHex = palette[i] ?? palette[0];

      return {
        index: i,
        bandLabel: spec.bandLabel,
        centerFreqHz: spec.centerFreqHz,
        minScaleY,
        midScaleY,
        peakScaleY,
        cycleDurationSec,
        delaySec,
        colorHex,
        cssVars: {
          '--wf-min': String(minScaleY),
          '--wf-mid': String(midScaleY),
          '--wf-peak': String(peakScaleY),
          '--wf-duration': `${cycleDurationSec}s`,
          '--wf-delay': `${delaySec}s`,
          '--wf-bar-color': colorHex,
        },
      };
    }
  );

  const mode: CouncilSlaVoiceSpectrumMode = prefersReducedMotion
    ? 'reduced-motion'
    : hasActiveSpeech
      ? 'speaking-live'
      : 'telemetry-armed';
  const peakEnergy = Number(Math.max(0, Math.min(1, highestBandPeak)).toFixed(2));
  const freqDisplay =
    dominantFreqHz >= 1000
      ? `${(dominantFreqHz / 1000).toFixed(1)}kHz`
      : `${dominantFreqHz}Hz`;

  return {
    personaId,
    mode,
    isActive: true,
    isAnimated: !prefersReducedMotion,
    isSpeaking: hasActiveSpeech,
    bandCount: bands.length,
    peakEnergy,
    dominantFreqHz,
    bands,
    ariaLabel: `${personaId} live voice telemetry 6-band frequency spectrum (${
      hasActiveSpeech ? 'speaking live' : 'telemetry armed'
    }, peak ${freqDisplay}, ${Math.round(peakEnergy * 100)}% energy)`,
    tooltipSummary: `${personaId} 6-band voice telemetry spectrum (${
      hasActiveSpeech ? 'LIVE VOICE' : 'ARMED'
    } · peak ${freqDisplay} · ${Math.round(peakEnergy * 100)}% energy)`,
  };
}

export interface CouncilVolumeIconTransitionSpec {
  isAnimated: boolean;
  iconKey: 'volume-on' | 'volume-muted';
  presenceMode: 'sync';
  enterRotateDeg: number;
  exitRotateDeg: number;
  enterScale: number;
  exitScale: number;
  fadeDurationSec: number;
  initial: { opacity: number; rotate: number; scale: number } | false;
  animate: { opacity: number; rotate: number; scale: number };
  exit: { opacity: number; rotate: number; scale: number } | undefined;
  transition: {
    rotate:
      | { type: 'spring'; stiffness: number; damping: number; mass: number }
      | { duration: number };
    scale:
      | { type: 'spring'; stiffness: number; damping: number; mass: number }
      | { duration: number };
    opacity:
      | { duration: number; ease: [number, number, number, number] }
      | { duration: number };
  };
}

/**
 * Resolves a smooth directional 90-degree rotation + overlapping opacity
 * crossfade transition between Volume2 (unmuted) and VolumeX (muted) icons
 * inside Council 3D HUD persona pills.
 */
export function resolveCouncilVolumeIconTransitionMotion(params: {
  isMuted: boolean;
  prefersReducedMotion?: boolean;
}): CouncilVolumeIconTransitionSpec {
  const isMuted = Boolean(params.isMuted);
  const prefersReducedMotion = Boolean(params.prefersReducedMotion);
  const iconKey: 'volume-on' | 'volume-muted' = isMuted
    ? 'volume-muted'
    : 'volume-on';

  if (prefersReducedMotion) {
    return {
      isAnimated: false,
      iconKey,
      presenceMode: 'sync',
      enterRotateDeg: 0,
      exitRotateDeg: 0,
      enterScale: 1,
      exitScale: 1,
      fadeDurationSec: 0,
      initial: false,
      animate: { opacity: 1, rotate: 0, scale: 1 },
      exit: undefined,
      transition: {
        rotate: { duration: 0 },
        scale: { duration: 0 },
        opacity: { duration: 0 },
      },
    };
  }

  // Muting spins incoming VolumeX from -90deg -> 0deg while outgoing Volume2 spins 0deg -> +90deg.
  // Unmuting reverses direction (+90deg -> 0deg incoming Volume2, 0deg -> -90deg outgoing VolumeX).
  const enterRotateDeg = isMuted ? -90 : 90;
  const exitRotateDeg = -enterRotateDeg;
  const enterScale = 0.52;
  const exitScale = 0.52;
  const fadeDurationSec = 0.22;

  return {
    isAnimated: true,
    iconKey,
    presenceMode: 'sync',
    enterRotateDeg,
    exitRotateDeg,
    enterScale,
    exitScale,
    fadeDurationSec,
    initial: {
      opacity: 0,
      rotate: enterRotateDeg,
      scale: enterScale,
    },
    animate: {
      opacity: 1,
      rotate: 0,
      scale: 1,
    },
    exit: {
      opacity: 0,
      rotate: exitRotateDeg,
      scale: exitScale,
    },
    transition: {
      rotate: {
        type: 'spring',
        stiffness: 320,
        damping: 24,
        mass: 0.65,
      },
      scale: {
        type: 'spring',
        stiffness: 360,
        damping: 26,
        mass: 0.6,
      },
      opacity: {
        duration: fadeDurationSec,
        ease: [0.22, 1, 0.36, 1],
      },
    },
  };
}

export const COUNCIL_TELEMETRY_MASTER_VOLUME_STORAGE_KEY =
  'quorum_council_telemetry_master_volume_v1';

export const DEFAULT_COUNCIL_TELEMETRY_MASTER_VOLUME_PCT = 78;

export type CouncilTelemetryGainTier = 'muted' | 'low' | 'nominal' | 'boost';

export interface CouncilTelemetryMasterVolumeState {
  personaId: string;
  rawMasterVolumePct: number;
  effectiveVolumePct: number;
  effectiveLinearGain: number;
  gainDbLabel: string;
  fillPercent: number;
  tier: CouncilTelemetryGainTier;
  isEffectivelyMuted: boolean;
  ariaLabel: string;
  ariaValueText: string;
  tooltipSummary: string;
}

/**
 * Clamps any user/storage input into a clean integer percentage [0, 100].
 */
export function clampCouncilTelemetryVolumePct(
  raw: unknown,
  fallbackPct: number = DEFAULT_COUNCIL_TELEMETRY_MASTER_VOLUME_PCT
): number {
  const numeric = typeof raw === 'string' && raw.trim() === '' ? NaN : Number(raw);
  if (!Number.isFinite(numeric)) {
    return Math.max(0, Math.min(100, Math.round(fallbackPct)));
  }
  return Math.max(0, Math.min(100, Math.round(numeric)));
}

/**
 * Maps a [0, 100] master volume slider percentage onto a smooth perceptual
 * audio gain curve (0..1) so low-gain adjustments feel natural to the ear.
 */
export function computePerceptualAudioGain(volumePct: number): number {
  const clamped = clampCouncilTelemetryVolumePct(volumePct, 0);
  if (clamped <= 0) return 0;
  if (clamped >= 100) return 1;
  return Number(Math.pow(clamped / 100, 1.5).toFixed(4));
}

/**
 * Formats the master telemetry gain percentage in decibels relative to full scale (0.0 dB).
 */
export function formatTelemetryGainDb(volumePct: number): string {
  const gain = computePerceptualAudioGain(volumePct);
  if (gain <= 0) return '-∞ dB';
  if (gain >= 1) return '0.0 dB';
  const db = 20 * Math.log10(gain);
  return `${db.toFixed(1)} dB`;
}

/**
 * Resolves display, accessibility, and Web Audio gain values for the master
 * telemetry volume slider beside the SLA breach mute toggle button.
 */
export function resolveCouncilTelemetryMasterVolumeState(params: {
  personaId: string;
  masterVolumePct: number;
  isMuted: boolean;
}): CouncilTelemetryMasterVolumeState {
  const personaId = String(params.personaId || 'UNKNOWN').trim() || 'UNKNOWN';
  const rawMasterVolumePct = clampCouncilTelemetryVolumePct(
    params.masterVolumePct
  );
  const isEffectivelyMuted = Boolean(params.isMuted) || rawMasterVolumePct <= 0;
  const effectiveVolumePct = isEffectivelyMuted ? 0 : rawMasterVolumePct;
  const effectiveLinearGain = computePerceptualAudioGain(effectiveVolumePct);
  const gainDbLabel = formatTelemetryGainDb(effectiveVolumePct);
  const tier: CouncilTelemetryGainTier = isEffectivelyMuted
    ? 'muted'
    : effectiveVolumePct >= 85
      ? 'boost'
      : effectiveVolumePct >= 35
        ? 'nominal'
        : 'low';

  const ariaLabel = `Master telemetry audio gain slider for ${personaId}`;
  const ariaValueText = isEffectivelyMuted
    ? `Muted (0%, -∞ dB)`
    : `${effectiveVolumePct}% (${gainDbLabel})`;
  const tooltipSummary = isEffectivelyMuted
    ? `Master telemetry audio gain: MUTED (0% · -∞ dB) · drag slider to restore live audio gain`
    : `Master telemetry audio gain: ${effectiveVolumePct}% (${gainDbLabel}) · drag for fine-grained telemetry audio control`;

  return {
    personaId,
    rawMasterVolumePct,
    effectiveVolumePct,
    effectiveLinearGain,
    gainDbLabel,
    fillPercent: effectiveVolumePct,
    tier,
    isEffectivelyMuted,
    ariaLabel,
    ariaValueText,
    tooltipSummary,
  };
}

export const COUNCIL_VOLUME_GRADIENT_SHIFT_THRESHOLD_PCT = 80;

export type CouncilVolumeFillGlowProfile =
  | 'extinguished'
  | 'low'
  | 'nominal'
  | 'boost';

export interface CouncilVolumeFillGlowTrackSpec {
  glowProfile: CouncilVolumeFillGlowProfile;
  isGlowing: boolean;
  isAnimated: boolean;
  isGradientShiftActive: boolean;
  isGradientShiftAnimated: boolean;
  gradientShiftIntensity: number;
  gradientShiftDurationSec: number;
  fillPercent: number;
  glowBlurPx: number;
  glowSpreadPx: number;
  glowAlpha: number;
  auraAlpha: number;
  flowDurationSec: number;
  pulseDurationSec: number;
  shimmerOpacity: number;
  peakCapOpacity: number;
  gradientCss: string;
  backgroundSizeCss: string;
  glowRgb: string;
  glowHotRgb: string;
  cssVars: Record<string, string>;
}

/**
 * Computes gain-proportional glowing fill track visuals (spectral gradient,
 * multi-layer bloom intensity, traveling energy shimmer speed, breathing glow
 * cadence, hot leading-edge peak cap, and >80% animated glowing gradient shift)
 * for the master telemetry volume slider.
 */
export function resolveCouncilVolumeFillGlowTrack(params: {
  volumeState: Pick<
    CouncilTelemetryMasterVolumeState,
    'effectiveVolumePct' | 'effectiveLinearGain' | 'tier' | 'isEffectivelyMuted'
  >;
  severity: 'nominal' | 'warning' | 'critical';
  isDragging?: boolean;
  prefersReducedMotion?: boolean;
}): CouncilVolumeFillGlowTrackSpec {
  const { volumeState, severity } = params;
  const isDragging = Boolean(params.isDragging);
  const prefersReducedMotion = Boolean(params.prefersReducedMotion);

  const fillPercent = clampCouncilTelemetryVolumePct(
    volumeState.effectiveVolumePct,
    0
  );

  if (volumeState.isEffectivelyMuted || fillPercent <= 0) {
    const cssVars: Record<string, string> = {
      '--vol-fill-pct': '0%',
      '--vol-glow-rgb': '148, 163, 184',
      '--vol-glow-hot-rgb': '203, 213, 225',
      '--vol-glow-blur-px': '0px',
      '--vol-glow-spread-px': '0px',
      '--vol-glow-alpha': '0',
      '--vol-aura-alpha': '0',
      '--vol-flow-duration-s': '0s',
      '--vol-pulse-duration-s': '0s',
      '--vol-shimmer-opacity': '0',
      '--vol-peak-cap-opacity': '0',
      '--vol-gradient-shift-duration-s': '0s',
      '--vol-gradient-shift-intensity': '0',
    };
    return {
      glowProfile: 'extinguished',
      isGlowing: false,
      isAnimated: false,
      isGradientShiftActive: false,
      isGradientShiftAnimated: false,
      gradientShiftIntensity: 0,
      gradientShiftDurationSec: 0,
      fillPercent: 0,
      glowBlurPx: 0,
      glowSpreadPx: 0,
      glowAlpha: 0,
      auraAlpha: 0,
      flowDurationSec: 0,
      pulseDurationSec: 0,
      shimmerOpacity: 0,
      peakCapOpacity: 0,
      gradientCss: 'linear-gradient(90deg, rgba(148,163,184,0.45), rgba(203,213,225,0.45))',
      backgroundSizeCss: '100% 100%',
      glowRgb: '148, 163, 184',
      glowHotRgb: '203, 213, 225',
      cssVars,
    };
  }

  // Normalized visual gain [0..1] combining slider travel and perceptual curve
  const norm = Math.max(0.01, Math.min(1, fillPercent / 100));
  const linearGain = Math.max(0, Math.min(1, volumeState.effectiveLinearGain));
  const energy = Math.min(1, 0.35 * norm + 0.65 * Math.sqrt(linearGain));
  const dragBoost = isDragging ? 0.16 : 0;

  const isGradientShiftActive =
    fillPercent > COUNCIL_VOLUME_GRADIENT_SHIFT_THRESHOLD_PCT;
  const isGradientShiftAnimated = isGradientShiftActive && !prefersReducedMotion;
  const gradientShiftIntensity = isGradientShiftActive
    ? Number(
        Math.min(
          1,
          (fillPercent - COUNCIL_VOLUME_GRADIENT_SHIFT_THRESHOLD_PCT) /
            (100 - COUNCIL_VOLUME_GRADIENT_SHIFT_THRESHOLD_PCT)
        ).toFixed(3)
      )
    : 0;
  const gradientShiftDurationSec = isGradientShiftActive
    ? Number(
        Math.max(
          0.78,
          (2.2 - gradientShiftIntensity * 1.0) * (isDragging ? 0.72 : 1)
        ).toFixed(2)
      )
    : 0;

  const glowProfile: CouncilVolumeFillGlowProfile =
    volumeState.tier === 'boost'
      ? 'boost'
      : volumeState.tier === 'nominal'
        ? 'nominal'
        : 'low';

  let glowRgb = '45, 212, 191';
  let glowHotRgb = '204, 251, 241';
  let gradientCss =
    'linear-gradient(90deg, #0284C7 0%, #14B8A6 46%, #5EEAD4 82%, #CCFBF1 100%)';

  if (isGradientShiftActive) {
    glowRgb = severity === 'warning' ? '251, 191, 36' : '255, 92, 141';
    glowHotRgb = '255, 245, 248';
    gradientCss =
      severity === 'warning'
        ? 'linear-gradient(90deg, #00E5FF 0%, #38BDF8 18%, #FBBF24 42%, #F97316 64%, #FEF08A 82%, #38BDF8 94%, #00E5FF 100%)'
        : 'linear-gradient(90deg, #00E5FF 0%, #38BDF8 16%, #FBBF24 38%, #FF5C8D 62%, #D946EF 80%, #38BDF8 93%, #00E5FF 100%)';
  } else if (glowProfile === 'nominal') {
    glowRgb = severity === 'warning' ? '56, 189, 248' : '34, 211, 238';
    glowHotRgb = '240, 253, 255';
    gradientCss =
      severity === 'warning'
        ? 'linear-gradient(90deg, #0284C7 0%, #38BDF8 38%, #67E8F9 76%, #FEF9C3 100%)'
        : 'linear-gradient(90deg, #0284C7 0%, #22D3EE 42%, #67E8F9 78%, #F0FDFA 100%)';
  }

  const backgroundSizeCss = isGradientShiftActive ? '260% 100%' : '100% 100%';

  const tierBlurBonus =
    glowProfile === 'boost'
      ? 3.2
      : isGradientShiftActive
        ? 2.2
        : glowProfile === 'nominal'
          ? 1.4
          : 0;
  const glowBlurPx = Number(
    (
      3.5 +
      energy * 7.5 +
      tierBlurBonus +
      gradientShiftIntensity * 1.6 +
      (isDragging ? 2.4 : 0)
    ).toFixed(2)
  );
  const glowSpreadPx = Number(
    (
      0.4 +
      energy * 1.4 +
      (glowProfile === 'boost' ? 0.6 : isGradientShiftActive ? 0.35 : 0) +
      (isDragging ? 0.4 : 0)
    ).toFixed(2)
  );
  const glowAlpha = Number(
    Math.min(
      0.98,
      0.42 +
        energy * 0.44 +
        (glowProfile === 'boost' ? 0.1 : isGradientShiftActive ? 0.06 : 0) +
        dragBoost
    ).toFixed(3)
  );
  const auraAlpha = Number(
    Math.min(
      0.82,
      0.16 +
        energy * 0.42 +
        (glowProfile === 'boost' ? 0.12 : isGradientShiftActive ? 0.08 : 0) +
        dragBoost * 0.75
    ).toFixed(3)
  );

  // Higher gain flows faster and pulses with more urgency
  const baseFlowSec =
    glowProfile === 'boost'
      ? 1.05
      : isGradientShiftActive
        ? 1.28
        : glowProfile === 'nominal'
          ? 1.55
          : 2.35;
  const flowDurationSec = Number(
    Math.max(0.7, baseFlowSec * (isDragging ? 0.72 : 1) - energy * 0.18).toFixed(2)
  );
  const basePulseSec =
    glowProfile === 'boost'
      ? 1.15
      : isGradientShiftActive
        ? 1.4
        : glowProfile === 'nominal'
          ? 1.75
          : 2.5;
  const pulseDurationSec = Number(
    Math.max(0.85, basePulseSec * (isDragging ? 0.8 : 1)).toFixed(2)
  );

  const shimmerOpacity = Number(
    Math.min(0.95, 0.32 + energy * 0.52 + (isDragging ? 0.12 : 0)).toFixed(3)
  );
  const peakCapOpacity = Number(
    Math.min(1, 0.55 + energy * 0.45).toFixed(3)
  );

  const isAnimated = !prefersReducedMotion;
  const cssVars: Record<string, string> = {
    '--vol-fill-pct': `${fillPercent}%`,
    '--vol-glow-rgb': glowRgb,
    '--vol-glow-hot-rgb': glowHotRgb,
    '--vol-glow-blur-px': `${glowBlurPx}px`,
    '--vol-glow-spread-px': `${glowSpreadPx}px`,
    '--vol-glow-alpha': String(glowAlpha),
    '--vol-aura-alpha': String(auraAlpha),
    '--vol-flow-duration-s': `${flowDurationSec}s`,
    '--vol-pulse-duration-s': `${pulseDurationSec}s`,
    '--vol-shimmer-opacity': String(shimmerOpacity),
    '--vol-peak-cap-opacity': String(peakCapOpacity),
    '--vol-gradient-shift-duration-s': `${gradientShiftDurationSec}s`,
    '--vol-gradient-shift-intensity': String(gradientShiftIntensity),
  };

  return {
    glowProfile,
    isGlowing: true,
    isAnimated,
    isGradientShiftActive,
    isGradientShiftAnimated,
    gradientShiftIntensity,
    gradientShiftDurationSec,
    fillPercent,
    glowBlurPx,
    glowSpreadPx,
    glowAlpha,
    auraAlpha,
    flowDurationSec,
    pulseDurationSec,
    shimmerOpacity,
    peakCapOpacity,
    gradientCss,
    backgroundSizeCss,
    glowRgb,
    glowHotRgb,
    cssVars,
  };
}

export type CouncilMuteMeterRingInteractionState =
  | 'idle'
  | 'hovered'
  | 'toggling';

export interface CouncilMuteAudioLevelMeterRingSpec {
  glowProfile: CouncilVolumeFillGlowProfile;
  interactionState: CouncilMuteMeterRingInteractionState;
  isActive: boolean;
  isAnimated: boolean;
  volumePct: number;
  sweepRatio: number;
  radius: number;
  circumference: number;
  strokeDashoffset: number;
  strokeWidth: number;
  ringScale: number;
  peakDotX: number;
  peakDotY: number;
  showPeakDot: boolean;
  strokeStartHex: string;
  strokeMidHex: string;
  strokeEndHex: string;
  glowRgb: string;
  glowBlurPx: number;
  glowAlpha: number;
  pulseDurationSec: number;
  cssVars: Record<string, string>;
}

/**
 * Computes exact SVG arc geometry, leading-edge peak beacon coordinates,
 * gain-proportional neon bloom, and hover/toggle interactive expansion for
 * the glowing audio level meter ring wrapping the SLA breach mute toggle button.
 */
export function resolveCouncilMuteAudioLevelMeterRing(params: {
  volumeState: Pick<
    CouncilTelemetryMasterVolumeState,
    'effectiveVolumePct' | 'effectiveLinearGain' | 'tier' | 'isEffectivelyMuted'
  >;
  severity: 'nominal' | 'warning' | 'critical';
  isHovered?: boolean;
  isFocused?: boolean;
  isToggling?: boolean;
  prefersReducedMotion?: boolean;
}): CouncilMuteAudioLevelMeterRingSpec {
  const { volumeState, severity } = params;
  const isHovered = Boolean(params.isHovered) || Boolean(params.isFocused);
  const isToggling = Boolean(params.isToggling);
  const prefersReducedMotion = Boolean(params.prefersReducedMotion);

  const radius = 10.1;
  const circumference = Number((2 * Math.PI * radius).toFixed(3));
  const volumePct = clampCouncilTelemetryVolumePct(
    volumeState.effectiveVolumePct,
    0
  );
  const isActive = !volumeState.isEffectivelyMuted && volumePct > 0;
  const interactionState: CouncilMuteMeterRingInteractionState = isToggling
    ? 'toggling'
    : isHovered
      ? 'hovered'
      : 'idle';

  const sweepRatio = isActive ? Number((volumePct / 100).toFixed(4)) : 0;
  const strokeDashoffset = Number((circumference * (1 - sweepRatio)).toFixed(3));

  // Start at 12 o'clock (-PI/2) and sweep clockwise by sweepRatio * 2*PI
  const angleRad = -Math.PI / 2 + sweepRatio * Math.PI * 2;
  const peakDotX = Number((12 + radius * Math.cos(angleRad)).toFixed(2));
  const peakDotY = Number((12 + radius * Math.sin(angleRad)).toFixed(2));

  if (!isActive) {
    const idleScale = prefersReducedMotion ? 1 : isToggling ? 1.15 : isHovered ? 1.07 : 1;
    const cssVars: Record<string, string> = {
      '--meter-ring-glow-rgb': '148, 163, 184',
      '--meter-ring-glow-blur-px': isHovered ? '3px' : '0px',
      '--meter-ring-glow-alpha': isHovered ? '0.35' : '0',
      '--meter-ring-pulse-duration-s': '0s',
    };
    return {
      glowProfile: 'extinguished',
      interactionState,
      isActive: false,
      isAnimated: false,
      volumePct: 0,
      sweepRatio: 0,
      radius,
      circumference,
      strokeDashoffset: circumference,
      strokeWidth: isHovered ? 2.0 : 1.75,
      ringScale: idleScale,
      peakDotX: 12,
      peakDotY: Number((12 - radius).toFixed(2)),
      showPeakDot: false,
      strokeStartHex: '#64748B',
      strokeMidHex: '#94A3B8',
      strokeEndHex: '#CBD5E1',
      glowRgb: '148, 163, 184',
      glowBlurPx: isHovered ? 3 : 0,
      glowAlpha: isHovered ? 0.35 : 0,
      pulseDurationSec: 0,
      cssVars,
    };
  }

  const glowProfile: CouncilVolumeFillGlowProfile =
    volumeState.tier === 'boost'
      ? 'boost'
      : volumeState.tier === 'nominal'
        ? 'nominal'
        : 'low';

  const linearGain = Math.max(0, Math.min(1, volumeState.effectiveLinearGain));
  const energy = Math.min(1, 0.35 * sweepRatio + 0.65 * Math.sqrt(linearGain));

  let strokeStartHex = '#0284C7';
  let strokeMidHex = '#14B8A6';
  let strokeEndHex = '#99F6E4';
  let glowRgb = '45, 212, 191';

  if (glowProfile === 'nominal') {
    strokeStartHex = '#0284C7';
    strokeMidHex = '#22D3EE';
    strokeEndHex = severity === 'warning' ? '#FEF9C3' : '#F0FDFA';
    glowRgb = severity === 'warning' ? '56, 189, 248' : '34, 211, 238';
  } else if (glowProfile === 'boost') {
    strokeStartHex = '#22D3EE';
    strokeMidHex = '#FBBF24';
    strokeEndHex = severity === 'warning' ? '#FEF08A' : '#FF5C8D';
    glowRgb = severity === 'warning' ? '251, 191, 36' : '255, 92, 141';
  }

  const interactiveBlurBoost = isToggling ? 2.6 : isHovered ? 1.8 : 0;
  const tierBlurBonus =
    glowProfile === 'boost' ? 2.4 : glowProfile === 'nominal' ? 1.0 : 0;
  const glowBlurPx = Number(
    (2.8 + energy * 4.6 + tierBlurBonus + interactiveBlurBoost).toFixed(2)
  );
  const glowAlpha = Number(
    Math.min(
      0.98,
      0.48 + energy * 0.36 + (glowProfile === 'boost' ? 0.08 : 0) + (isHovered || isToggling ? 0.1 : 0)
    ).toFixed(3)
  );
  const strokeWidth = Number(
    (1.85 + (glowProfile === 'boost' ? 0.25 : 0) + (isHovered || isToggling ? 0.3 : 0)).toFixed(2)
  );
  const ringScale = prefersReducedMotion
    ? 1
    : isToggling
      ? 1.18
      : isHovered
        ? 1.11
        : 1;
  const pulseDurationSec = Number(
    (glowProfile === 'boost' ? 1.15 : glowProfile === 'nominal' ? 1.65 : 2.35).toFixed(2)
  );
  const isAnimated = !prefersReducedMotion;

  const cssVars: Record<string, string> = {
    '--meter-ring-glow-rgb': glowRgb,
    '--meter-ring-glow-blur-px': `${glowBlurPx}px`,
    '--meter-ring-glow-alpha': String(glowAlpha),
    '--meter-ring-pulse-duration-s': `${pulseDurationSec}s`,
  };

  return {
    glowProfile,
    interactionState,
    isActive: true,
    isAnimated,
    volumePct,
    sweepRatio,
    radius,
    circumference,
    strokeDashoffset,
    strokeWidth,
    ringScale,
    peakDotX,
    peakDotY,
    showPeakDot: true,
    strokeStartHex,
    strokeMidHex,
    strokeEndHex,
    glowRgb,
    glowBlurPx,
    glowAlpha,
    pulseDurationSec,
    cssVars,
  };
}

export type CouncilMuteStatusRingZone =
  | 'muted'
  | 'low'
  | 'nominal'
  | 'high'
  | 'peak';

export interface CouncilMuteStatusRingSpec {
  zone: CouncilMuteStatusRingZone;
  statusLabel: string;
  isActive: boolean;
  isAnimated: boolean;
  volumePct: number;
  primaryHex: string;
  accentHex: string;
  glowRgb: string;
  glowHotRgb: string;
  glowBlurPx: number;
  glowAlpha: number;
  ringOpacity: number;
  spinDurationSec: number;
  breathDurationSec: number;
  cssVars: Record<string, string>;
}

/**
 * Resolves the animated glowing 360-degree status ring around the SLA breach
 * audio mute toggle, shifting color cleanly across five active master gain
 * zones: muted (slate), low (emerald), nominal (cyan), high (amber-gold),
 * and peak (hot crimson-magenta).
 */
export function resolveCouncilMuteStatusRing(params: {
  volumeState: Pick<
    CouncilTelemetryMasterVolumeState,
    'effectiveVolumePct' | 'effectiveLinearGain' | 'isEffectivelyMuted'
  >;
  isHovered?: boolean;
  isFocused?: boolean;
  isToggling?: boolean;
  prefersReducedMotion?: boolean;
}): CouncilMuteStatusRingSpec {
  const { volumeState } = params;
  const isHovered = Boolean(params.isHovered) || Boolean(params.isFocused);
  const isToggling = Boolean(params.isToggling);
  const prefersReducedMotion = Boolean(params.prefersReducedMotion);

  const volumePct = clampCouncilTelemetryVolumePct(
    volumeState.effectiveVolumePct,
    0
  );
  const isActive = !volumeState.isEffectivelyMuted && volumePct > 0;

  if (!isActive) {
    const cssVars: Record<string, string> = {
      '--status-ring-primary-hex': '#64748B',
      '--status-ring-accent-hex': '#94A3B8',
      '--status-ring-glow-rgb': '100, 116, 139',
      '--status-ring-glow-hot-rgb': '203, 213, 225',
      '--status-ring-glow-blur-px': isHovered ? '3.5px' : '1.5px',
      '--status-ring-glow-alpha': isHovered ? '0.4' : '0.2',
      '--status-ring-opacity': isHovered ? '0.68' : '0.42',
      '--status-ring-spin-duration-s': '0s',
      '--status-ring-breath-duration-s': '0s',
    };
    return {
      zone: 'muted',
      statusLabel: 'MUTED',
      isActive: false,
      isAnimated: false,
      volumePct: 0,
      primaryHex: '#64748B',
      accentHex: '#94A3B8',
      glowRgb: '100, 116, 139',
      glowHotRgb: '203, 213, 225',
      glowBlurPx: isHovered ? 3.5 : 1.5,
      glowAlpha: isHovered ? 0.4 : 0.2,
      ringOpacity: isHovered ? 0.68 : 0.42,
      spinDurationSec: 0,
      breathDurationSec: 0,
      cssVars,
    };
  }

  let zone: CouncilMuteStatusRingZone = 'low';
  let statusLabel = 'LOW GAIN';
  let primaryHex = '#10B981';
  let accentHex = '#6EE7B7';
  let glowRgb = '16, 185, 129';
  let glowHotRgb = '167, 243, 208';
  let baseBlurPx = 4.6;
  let baseAlpha = 0.62;
  let baseSpinSec = 3.2;
  let baseBreathSec = 2.55;

  if (volumePct >= 90) {
    zone = 'peak';
    statusLabel = 'PEAK GAIN';
    primaryHex = '#FF2E63';
    accentHex = '#FFB3C6';
    glowRgb = '255, 46, 99';
    glowHotRgb = '255, 228, 236';
    baseBlurPx = 9.4;
    baseAlpha = 0.94;
    baseSpinSec = 0.95;
    baseBreathSec = 1.0;
  } else if (volumePct >= 75) {
    zone = 'high';
    statusLabel = 'HIGH GAIN';
    primaryHex = '#F59E0B';
    accentHex = '#FDE68A';
    glowRgb = '245, 158, 11';
    glowHotRgb = '254, 243, 199';
    baseBlurPx = 7.6;
    baseAlpha = 0.84;
    baseSpinSec = 1.45;
    baseBreathSec = 1.38;
  } else if (volumePct >= 35) {
    zone = 'nominal';
    statusLabel = 'NOMINAL GAIN';
    primaryHex = '#22D3EE';
    accentHex = '#CFFAFE';
    glowRgb = '34, 211, 238';
    glowHotRgb = '236, 254, 255';
    baseBlurPx = 6.1;
    baseAlpha = 0.74;
    baseSpinSec = 2.1;
    baseBreathSec = 1.85;
  }

  const interactiveBlurBonus = isToggling ? 2.4 : isHovered ? 1.6 : 0;
  const glowBlurPx = Number((baseBlurPx + interactiveBlurBonus).toFixed(2));
  const glowAlpha = Number(
    Math.min(0.98, baseAlpha + (isHovered || isToggling ? 0.08 : 0)).toFixed(3)
  );
  const ringOpacity = Number(
    Math.min(1, (zone === 'peak' ? 0.98 : zone === 'high' ? 0.92 : zone === 'nominal' ? 0.86 : 0.78) + (isHovered ? 0.08 : 0)).toFixed(3)
  );
  const spinDurationSec = Number(
    Math.max(0.65, baseSpinSec * (isHovered ? 0.78 : 1)).toFixed(2)
  );
  const breathDurationSec = Number(
    Math.max(0.75, baseBreathSec * (isHovered ? 0.82 : 1)).toFixed(2)
  );
  const isAnimated = !prefersReducedMotion;

  const cssVars: Record<string, string> = {
    '--status-ring-primary-hex': primaryHex,
    '--status-ring-accent-hex': accentHex,
    '--status-ring-glow-rgb': glowRgb,
    '--status-ring-glow-hot-rgb': glowHotRgb,
    '--status-ring-glow-blur-px': `${glowBlurPx}px`,
    '--status-ring-glow-alpha': String(glowAlpha),
    '--status-ring-opacity': String(ringOpacity),
    '--status-ring-spin-duration-s': `${spinDurationSec}s`,
    '--status-ring-breath-duration-s': `${breathDurationSec}s`,
  };

  return {
    zone,
    statusLabel,
    isActive: true,
    isAnimated,
    volumePct,
    primaryHex,
    accentHex,
    glowRgb,
    glowHotRgb,
    glowBlurPx,
    glowAlpha,
    ringOpacity,
    spinDurationSec,
    breathDurationSec,
    cssVars,
  };
}

export const COUNCIL_TELEMETRY_VOLUME_PRESETS = [25, 50, 75, 100] as const;

export type CouncilTelemetryVolumePresetPct =
  (typeof COUNCIL_TELEMETRY_VOLUME_PRESETS)[number];

export type CouncilTelemetryVolumePresetZone = 'low' | 'nominal' | 'high' | 'peak';

export interface CouncilTelemetryVolumePresetButtonSpec {
  pct: CouncilTelemetryVolumePresetPct;
  label: string;
  zone: CouncilTelemetryVolumePresetZone;
  isActive: boolean;
  isReached: boolean;
  triggersGradientShift: boolean;
  gainDbLabel: string;
  accentHex: string;
  glowRgb: string;
  ariaLabel: string;
  tooltip: string;
}

const COUNCIL_VOLUME_PRESET_STYLE_MAP: Record<
  CouncilTelemetryVolumePresetPct,
  {
    zone: CouncilTelemetryVolumePresetZone;
    accentHex: string;
    glowRgb: string;
  }
> = {
  25: {
    zone: 'low',
    accentHex: '#10B981',
    glowRgb: '16, 185, 129',
  },
  50: {
    zone: 'nominal',
    accentHex: '#22D3EE',
    glowRgb: '34, 211, 238',
  },
  75: {
    zone: 'high',
    accentHex: '#F59E0B',
    glowRgb: '245, 158, 11',
  },
  100: {
    zone: 'peak',
    accentHex: '#FF5C8D',
    glowRgb: '255, 92, 141',
  },
};

/**
 * Resolves the 25%, 50%, 75%, and 100% quick-preset gain button states
 * rendered alongside the telemetry master volume slider inside Council 3D HUD
 * persona pills. Synchronizes exact active matching, gain zone accents, dB
 * tooltips, and >80% gradient shift flags.
 */
export function resolveCouncilTelemetryVolumePresets(params: {
  personaId: string;
  volumeState: Pick<
    CouncilTelemetryMasterVolumeState,
    'effectiveVolumePct' | 'isEffectivelyMuted'
  >;
}): CouncilTelemetryVolumePresetButtonSpec[] {
  const personaId = String(params.personaId || 'UNKNOWN').trim() || 'UNKNOWN';
  const effectiveVolumePct = clampCouncilTelemetryVolumePct(
    params.volumeState.effectiveVolumePct,
    0
  );
  const isMuted = Boolean(params.volumeState.isEffectivelyMuted);

  return COUNCIL_TELEMETRY_VOLUME_PRESETS.map((pct) => {
    const style = COUNCIL_VOLUME_PRESET_STYLE_MAP[pct];
    const isActive = !isMuted && effectiveVolumePct === pct;
    const isReached = !isMuted && effectiveVolumePct >= pct;
    const triggersGradientShift =
      pct > COUNCIL_VOLUME_GRADIENT_SHIFT_THRESHOLD_PCT;
    const gainDbLabel = formatTelemetryGainDb(pct);

    return {
      pct,
      label: `${pct}%`,
      zone: style.zone,
      isActive,
      isReached,
      triggersGradientShift,
      gainDbLabel,
      accentHex: style.accentHex,
      glowRgb: style.glowRgb,
      ariaLabel: `Set ${personaId} telemetry master volume to ${pct}% (${gainDbLabel})`,
      tooltip: isActive
        ? `Master telemetry gain at ${pct}% (${gainDbLabel}) · active preset`
        : `Set master telemetry gain to ${pct}% (${gainDbLabel})`,
    };
  });
}

export type CouncilAudioEqGainZone =
  | 'muted'
  | 'low'
  | 'nominal'
  | 'high'
  | 'peak';

export interface CouncilAudioEqBandDefinition {
  index: number;
  label: string;
  freqHz: number;
  formantWeight: number;
  oscFreqHz: number;
  harmonicRatio: number;
}

export const COUNCIL_AUDIO_EQ_BANDS: readonly CouncilAudioEqBandDefinition[] = [
  { index: 0, label: '63Hz', freqHz: 63, formantWeight: 0.72, oscFreqHz: 1.55, harmonicRatio: 2.1 },
  { index: 1, label: '125Hz', freqHz: 125, formantWeight: 0.86, oscFreqHz: 1.85, harmonicRatio: 2.3 },
  { index: 2, label: '250Hz', freqHz: 250, formantWeight: 0.96, oscFreqHz: 2.2, harmonicRatio: 1.9 },
  { index: 3, label: '500Hz', freqHz: 500, formantWeight: 1.0, oscFreqHz: 2.55, harmonicRatio: 2.4 },
  { index: 4, label: '1kHz', freqHz: 1000, formantWeight: 0.98, oscFreqHz: 2.9, harmonicRatio: 2.15 },
  { index: 5, label: '2kHz', freqHz: 2000, formantWeight: 0.92, oscFreqHz: 3.3, harmonicRatio: 2.5 },
  { index: 6, label: '4kHz', freqHz: 4000, formantWeight: 0.84, oscFreqHz: 3.7, harmonicRatio: 2.2 },
  { index: 7, label: '6.3kHz', freqHz: 6300, formantWeight: 0.76, oscFreqHz: 4.1, harmonicRatio: 2.6 },
  { index: 8, label: '8kHz', freqHz: 8000, formantWeight: 0.68, oscFreqHz: 4.45, harmonicRatio: 2.35 },
  { index: 9, label: '12kHz', freqHz: 12000, formantWeight: 0.6, oscFreqHz: 4.85, harmonicRatio: 2.7 },
] as const;

export interface CouncilAudioEqBandConfig {
  index: number;
  label: string;
  freqHz: number;
  formantWeight: number;
  oscFreqHz: number;
  harmonicRatio: number;
  phaseOffset: number;
  baseLevel: number;
  staticLevel: number;
}

export interface CouncilAudioSpectrumEqConfig {
  personaId: string;
  gainZone: CouncilAudioEqGainZone;
  isActive: boolean;
  isRealtimeAnimated: boolean;
  bandCount: number;
  gainPct: number;
  gainEnergy: number;
  amplitudeCeiling: number;
  amplitudeFloor: number;
  frameCadenceSpeed: number;
  glowBlurPx: number;
  glowAlpha: number;
  glowRgb: string;
  glowHotRgb: string;
  borderHex: string;
  barGradientCss: string;
  peakCapHex: string;
  bands: CouncilAudioEqBandConfig[];
  ariaLabel: string;
  tooltipSummary: string;
  cssVars: Record<string, string>;
}

/**
 * Resolves gain-reactive visual palette, glow intensity, ceiling envelope,
 * and per-band harmonic parameters for the 10-band real-time glowing audio
 * spectrum frequency equalizer bar graph alongside the mute toggle.
 */
export function resolveCouncilAudioSpectrumEqConfig(params: {
  personaId: string;
  volumeState: Pick<
    CouncilTelemetryMasterVolumeState,
    'effectiveVolumePct' | 'effectiveLinearGain' | 'isEffectivelyMuted' | 'gainDbLabel'
  >;
  severity: 'nominal' | 'warning' | 'critical';
  overshootIntensity?: number;
  hasActiveSpeech?: boolean;
  hasActiveVote?: boolean;
  jitterDeltaMs?: number;
  ordersPerSec?: number;
  prefersReducedMotion?: boolean;
}): CouncilAudioSpectrumEqConfig {
  const personaId = String(params.personaId || 'UNKNOWN').trim() || 'UNKNOWN';
  const gainPct = clampCouncilTelemetryVolumePct(
    params.volumeState.effectiveVolumePct,
    0
  );
  const linearGain = Math.max(
    0,
    Math.min(1, Number(params.volumeState.effectiveLinearGain) || 0)
  );
  const isMuted =
    Boolean(params.volumeState.isEffectivelyMuted) || gainPct <= 0;
  const prefersReducedMotion = Boolean(params.prefersReducedMotion);
  const overshoot = Math.max(
    0,
    Math.min(1, Number(params.overshootIntensity) || 0)
  );
  const hasActiveSpeech = Boolean(params.hasActiveSpeech);
  const hasActiveVote = Boolean(params.hasActiveVote);
  const absJitter = Math.min(1, Math.abs(Number(params.jitterDeltaMs) || 0) / 40);
  const opsNorm = Math.min(1, Math.max(0, Number(params.ordersPerSec) || 0) / 140);
  const seed = hashPersonaSpectrumSeed(personaId);
  const seedPhase = (seed / 997) * Math.PI * 2;

  if (isMuted) {
    const flatLevel = 0.08;
    const bands: CouncilAudioEqBandConfig[] = COUNCIL_AUDIO_EQ_BANDS.map((b) => ({
      ...b,
      phaseOffset: Number((seedPhase + b.index * 0.72).toFixed(3)),
      baseLevel: flatLevel,
      staticLevel: flatLevel,
    }));

    return {
      personaId,
      gainZone: 'muted',
      isActive: false,
      isRealtimeAnimated: false,
      bandCount: bands.length,
      gainPct: 0,
      gainEnergy: 0,
      amplitudeCeiling: flatLevel,
      amplitudeFloor: flatLevel,
      frameCadenceSpeed: 0,
      glowBlurPx: 0,
      glowAlpha: 0,
      glowRgb: '100, 116, 139',
      glowHotRgb: '203, 213, 225',
      borderHex: 'rgba(148, 163, 184, 0.45)',
      barGradientCss:
        'linear-gradient(to top, rgba(100,116,139,0.55) 0%, rgba(148,163,184,0.72) 100%)',
      peakCapHex: '#94A3B8',
      bands,
      ariaLabel: `${personaId} real-time audio spectrum equalizer muted (0%, 10 bands flatlined)`,
      tooltipSummary: `${personaId} 10-band audio spectrum equalizer MUTED (0% · -∞ dB) · raise gain or click a preset to activate live spectrum`,
      cssVars: {
        '--eq-glow-rgb': '100, 116, 139',
        '--eq-glow-hot-rgb': '203, 213, 225',
        '--eq-glow-blur-px': '0px',
        '--eq-glow-alpha': '0',
        '--eq-border-color': 'rgba(148, 163, 184, 0.45)',
        '--eq-bar-gradient':
          'linear-gradient(to top, rgba(100,116,139,0.55) 0%, rgba(148,163,184,0.72) 100%)',
        '--eq-peak-cap-color': '#94A3B8',
      },
    };
  }

  const normPct = gainPct / 100;
  const gainEnergy = Number(
    Math.min(1, 0.35 * normPct + 0.65 * Math.sqrt(linearGain)).toFixed(3)
  );

  let gainZone: CouncilAudioEqGainZone = 'low';
  let glowRgb = '16, 185, 129';
  let glowHotRgb = '167, 243, 208';
  let borderHex = 'rgba(16, 185, 129, 0.72)';
  let barGradientCss =
    'linear-gradient(to top, #047857 0%, #10B981 55%, #6EE7B7 100%)';
  let peakCapHex = '#A7F3D0';
  let zoneBlurBonus = 0;

  if (gainPct > COUNCIL_VOLUME_GRADIENT_SHIFT_THRESHOLD_PCT) {
    gainZone = 'peak';
    glowRgb = params.severity === 'warning' ? '251, 191, 36' : '255, 46, 99';
    glowHotRgb = '255, 241, 245';
    borderHex =
      params.severity === 'warning'
        ? 'rgba(251, 191, 36, 0.92)'
        : 'rgba(255, 77, 126, 0.92)';
    barGradientCss =
      params.severity === 'warning'
        ? 'linear-gradient(to top, #00E5FF 0%, #FBBF24 44%, #F97316 78%, #FFFBEB 100%)'
        : 'linear-gradient(to top, #00E5FF 0%, #FBBF24 42%, #FF2E63 78%, #FFF1F5 100%)';
    peakCapHex = '#FFF1F5';
    zoneBlurBonus = 4.2;
  } else if (gainPct >= 75) {
    gainZone = 'high';
    glowRgb = '245, 158, 11';
    glowHotRgb = '254, 243, 199';
    borderHex = 'rgba(245, 158, 11, 0.85)';
    barGradientCss =
      'linear-gradient(to top, #0284C7 0%, #22D3EE 35%, #F59E0B 72%, #FEF08A 100%)';
    peakCapHex = '#FEF08A';
    zoneBlurBonus = 2.6;
  } else if (gainPct >= 35) {
    gainZone = 'nominal';
    glowRgb = '34, 211, 238';
    glowHotRgb = '236, 254, 255';
    borderHex = 'rgba(34, 211, 238, 0.78)';
    barGradientCss =
      'linear-gradient(to top, #0369A1 0%, #0EA5E9 42%, #22D3EE 76%, #CFFAFE 100%)';
    peakCapHex = '#E0F2FE';
    zoneBlurBonus = 1.4;
  }

  const speechBoost = hasActiveSpeech ? 0.14 : hasActiveVote ? 0.06 : 0;
  const telemetryExcitation = overshoot * 0.12 + absJitter * 0.08 + opsNorm * 0.06;

  // Strongly proportional to master gain so adjustments are immediately visible
  const amplitudeCeiling = Number(
    Math.min(1, Math.max(0.22, 0.18 + normPct * 0.82)).toFixed(3)
  );
  const amplitudeFloor = Number(
    Math.min(amplitudeCeiling * 0.55, 0.09 + normPct * 0.16).toFixed(3)
  );
  const frameCadenceSpeed = Number(
    (
      (0.72 + normPct * 0.88 + (hasActiveSpeech ? 0.25 : 0)) *
      (params.severity === 'critical' ? 1.08 : 0.96)
    ).toFixed(3)
  );
  const glowBlurPx = Number(
    (2.4 + gainEnergy * 7.6 + zoneBlurBonus).toFixed(2)
  );
  const glowAlpha = Number(
    Math.min(0.98, 0.36 + gainEnergy * 0.48 + (gainZone === 'peak' ? 0.12 : 0)).toFixed(3)
  );

  const bands: CouncilAudioEqBandConfig[] = COUNCIL_AUDIO_EQ_BANDS.map((b) => {
    const phaseOffset = Number(
      (seedPhase + b.index * 0.83 + (b.index % 3) * 0.37).toFixed(3)
    );
    const upperBoost = b.index >= 5 ? telemetryExcitation * 0.65 : 0;
    const vocalBoost = b.index >= 2 && b.index <= 5 ? speechBoost : 0;
    const shapeFactor =
      0.56 + 0.44 * b.formantWeight + upperBoost + vocalBoost;
    const baseLevel = Number(
      Math.max(
        amplitudeFloor,
        Math.min(amplitudeCeiling, amplitudeCeiling * shapeFactor * 0.72)
      ).toFixed(3)
    );
    const staticWave =
      0.72 + 0.28 * Math.sin(phaseOffset + b.index * 1.15);
    const staticLevel = Number(
      Math.max(
        amplitudeFloor,
        Math.min(amplitudeCeiling, amplitudeCeiling * shapeFactor * staticWave)
      ).toFixed(3)
    );

    return {
      ...b,
      phaseOffset,
      baseLevel,
      staticLevel,
    };
  });

  const zoneCaption =
    gainZone === 'peak'
      ? 'PEAK OVERDRIVE'
      : gainZone === 'high'
        ? 'HIGH GAIN'
        : gainZone === 'nominal'
          ? 'NOMINAL'
          : 'LOW GAIN';

  return {
    personaId,
    gainZone,
    isActive: true,
    isRealtimeAnimated: !prefersReducedMotion,
    bandCount: bands.length,
    gainPct,
    gainEnergy,
    amplitudeCeiling,
    amplitudeFloor,
    frameCadenceSpeed,
    glowBlurPx,
    glowAlpha,
    glowRgb,
    glowHotRgb,
    borderHex,
    barGradientCss,
    peakCapHex,
    bands,
    ariaLabel: `${personaId} real-time 10-band glowing audio spectrum frequency equalizer at ${gainPct}% gain (${zoneCaption}, ${params.volumeState.gainDbLabel})`,
    tooltipSummary: `${personaId} 10-band live frequency equalizer · ${gainPct}% (${params.volumeState.gainDbLabel}) · ${zoneCaption}`,
    cssVars: {
      '--eq-glow-rgb': glowRgb,
      '--eq-glow-hot-rgb': glowHotRgb,
      '--eq-glow-blur-px': `${glowBlurPx}px`,
      '--eq-glow-alpha': String(glowAlpha),
      '--eq-border-color': borderHex,
      '--eq-bar-gradient': barGradientCss,
      '--eq-peak-cap-color': peakCapHex,
    },
  };
}

export interface CouncilAudioSpectrumEqFrameResult {
  levels: number[];
  peaks: number[];
  nextGainImpulse: number;
}

/**
 * Advances one real-time frame of the 10-band audio spectrum equalizer with
 * multi-harmonic wave synthesis, smooth attack/release ballistics, transient
 * gain-adjustment surge propagation, and gravity-decayed peak-hold caps.
 */
export function stepCouncilAudioSpectrumEqFrame(params: {
  config: CouncilAudioSpectrumEqConfig;
  timeSec: number;
  dtSec: number;
  prevLevels?: readonly number[];
  prevPeaks?: readonly number[];
  gainImpulse?: number;
}): CouncilAudioSpectrumEqFrameResult {
  const { config, timeSec } = params;
  const dt = Math.max(0.008, Math.min(0.1, Number(params.dtSec) || 0.033));
  const impulse = Math.max(0, Math.min(1, Number(params.gainImpulse) || 0));
  const count = config.bands.length;

  const levels: number[] = new Array(count);
  const peaks: number[] = new Array(count);

  if (!config.isActive) {
    const flat = Number(Math.max(0.06, Math.min(0.12, config.amplitudeFloor)).toFixed(3));
    for (let i = 0; i < count; i += 1) {
      levels[i] = flat;
      peaks[i] = flat;
    }
    return { levels, peaks, nextGainImpulse: 0 };
  }

  if (!config.isRealtimeAnimated) {
    for (let i = 0; i < count; i += 1) {
      const lvl = config.bands[i].staticLevel;
      levels[i] = lvl;
      peaks[i] = Number(Math.min(1, lvl + 0.04).toFixed(3));
    }
    return { levels, peaks, nextGainImpulse: 0 };
  }

  const speed = config.frameCadenceSpeed;
  for (let i = 0; i < count; i += 1) {
    const band = config.bands[i];
    const w1 = Math.sin(timeSec * band.oscFreqHz * speed + band.phaseOffset);
    const w2 = Math.sin(
      timeSec * band.oscFreqHz * band.harmonicRatio * speed * 0.72 +
        band.phaseOffset * 1.63
    );
    const w3 = Math.cos(timeSec * 1.15 * speed - i * 0.58 + band.phaseOffset * 0.5);
    const composite = 0.5 + 0.28 * w1 + 0.14 * w2 + 0.08 * w3;

    // Gain-adjustment impulse ripples across low -> high frequency bands
    const rippleWeight =
      impulse * (0.55 + 0.45 * Math.sin((i / Math.max(1, count - 1)) * Math.PI));
    const targetRaw =
      config.amplitudeFloor +
      (config.amplitudeCeiling - config.amplitudeFloor) *
        Math.min(1, composite * (0.62 + 0.46 * band.formantWeight) + rippleWeight * 0.45);
    const target = Math.max(
      config.amplitudeFloor,
      Math.min(config.amplitudeCeiling, targetRaw)
    );

    const prevL = params.prevLevels?.[i] ?? band.staticLevel;
    const rate = target > prevL ? 18 : 8.5;
    const nextL = prevL + (target - prevL) * Math.min(1, dt * rate);

    const prevP = params.prevPeaks?.[i] ?? nextL;
    const decayedP = prevP - dt * 0.42;
    const nextP = nextL >= decayedP ? nextL : decayedP;

    levels[i] = Number(Math.max(0.06, Math.min(1, nextL)).toFixed(3));
    peaks[i] = Number(Math.max(levels[i], Math.min(1, nextP)).toFixed(3));
  }

  const nextGainImpulse = Number(Math.max(0, impulse - dt * 2.4).toFixed(3));
  return { levels, peaks, nextGainImpulse };
}

export const COUNCIL_VOLUME_ADJUSTMENT_WAVE_HOLD_MS = 760;

export type CouncilVolumeWaveGainZone = 'muted' | 'low' | 'nominal' | 'high' | 'peak';

export interface CouncilVolumeAdjustmentWaveSpec {
  isWaveActive: boolean;
  isWaveAnimated: boolean;
  gainZone: CouncilVolumeWaveGainZone;
  waveIntensity: number;
  waveCycleDurationSec: number;
  pulseDurationSec: number;
  waveAmplitudePx: number;
  waveStrokeWidth: number;
  neonGlowBlurPx: number;
  neonOpacity: number;
  neonPrimaryHex: string;
  neonAccentHex: string;
  neonRgb: string;
  neonHotRgb: string;
  animationDirection: 'normal' | 'reverse';
  waveSvgPathPrimary: string;
  waveSvgPathHarmonic: string;
  cssVars: Record<string, string>;
}

/**
 * Generates a mathematically tileable SVG sine-wave polyline path across
 * `viewBox="0 0 120 12"` whose half-width (60 units) contains an exact integer
 * number of wavelengths so `translate3d(0) -> translate3d(-50%)` loops seamlessly.
 */
export function buildSeamlessAudioSineWavePath(params: {
  amplitude: number;
  cyclesPerFullWidth: number;
  phaseRad?: number;
  width?: number;
  centerY?: number;
  steps?: number;
}): string {
  const width = params.width ?? 120;
  const centerY = params.centerY ?? 6;
  const steps = Math.max(16, Math.round(params.steps ?? 48));
  const amp = Math.max(0.4, Math.min(5.2, params.amplitude));
  // Ensure even number of cycles across full width so half-width (-50%) is an exact integer period
  const evenCycles = Math.max(2, Math.round(params.cyclesPerFullWidth / 2) * 2);
  const phase = params.phaseRad ?? 0;

  const segments: string[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const x = Number((t * width).toFixed(2));
    const y = Number(
      (centerY + Math.sin(t * Math.PI * 2 * evenCycles + phase) * amp).toFixed(2)
    );
    segments.push(i === 0 ? `M ${x} ${y}` : `L ${x} ${y}`);
  }
  return segments.join(' ');
}

/**
 * Resolves the pulsing neon audio wave animation parameters for the master
 * telemetry volume slider fill track whenever audio gain is actively adjusted
 * (via slider drag, keyboard step, scroll-wheel nudge, or quick-preset click).
 */
export function resolveCouncilVolumeAdjustmentWave(params: {
  volumeState: Pick<
    CouncilTelemetryMasterVolumeState,
    'effectiveVolumePct' | 'effectiveLinearGain' | 'isEffectivelyMuted'
  >;
  severity: 'nominal' | 'warning' | 'critical';
  isDragging?: boolean;
  isAdjusting?: boolean;
  adjustmentVelocity?: number;
  adjustmentDirection?: -1 | 0 | 1;
  prefersReducedMotion?: boolean;
}): CouncilVolumeAdjustmentWaveSpec {
  const { volumeState, severity } = params;
  const isDragging = Boolean(params.isDragging);
  const isAdjusting = Boolean(params.isAdjusting);
  const prefersReducedMotion = Boolean(params.prefersReducedMotion);
  const velocity = Math.max(0, Math.min(1, Number(params.adjustmentVelocity) || 0));
  const direction: -1 | 0 | 1 =
    params.adjustmentDirection === -1
      ? -1
      : params.adjustmentDirection === 1
        ? 1
        : 0;

  const fillPercent = clampCouncilTelemetryVolumePct(
    volumeState.effectiveVolumePct,
    0
  );
  const isMuted = Boolean(volumeState.isEffectivelyMuted) || fillPercent <= 0;
  const isWaveActive = !isMuted && (isDragging || isAdjusting);

  const gainZone: CouncilVolumeWaveGainZone = isMuted
    ? 'muted'
    : fillPercent > COUNCIL_VOLUME_GRADIENT_SHIFT_THRESHOLD_PCT
      ? 'peak'
      : fillPercent >= 75
        ? 'high'
        : fillPercent >= 35
          ? 'nominal'
          : 'low';

  let neonPrimaryHex = '#34D399';
  let neonAccentHex = '#A7F3D0';
  let neonRgb = '52, 211, 153';
  let neonHotRgb = '236, 253, 245';

  if (gainZone === 'muted') {
    neonPrimaryHex = '#94A3B8';
    neonAccentHex = '#CBD5E1';
    neonRgb = '148, 163, 184';
    neonHotRgb = '226, 232, 240';
  } else if (gainZone === 'peak') {
    neonPrimaryHex = severity === 'warning' ? '#FBBF24' : '#FF2E88';
    neonAccentHex = severity === 'warning' ? '#FEF08A' : '#F472B6';
    neonRgb = severity === 'warning' ? '251, 191, 36' : '255, 46, 136';
    neonHotRgb = '255, 245, 250';
  } else if (gainZone === 'high') {
    neonPrimaryHex = '#FBBF24';
    neonAccentHex = '#FDE68A';
    neonRgb = '251, 191, 36';
    neonHotRgb = '254, 249, 195';
  } else if (gainZone === 'nominal') {
    neonPrimaryHex = '#22D3EE';
    neonAccentHex = '#A5F3FC';
    neonRgb = '34, 211, 238';
    neonHotRgb = '236, 254, 255';
  }

  if (!isWaveActive) {
    const flatPath = 'M 0 6 L 120 6';
    const cssVars: Record<string, string> = {
      '--vol-wave-rgb': neonRgb,
      '--vol-wave-hot-rgb': neonHotRgb,
      '--vol-wave-duration-s': '0s',
      '--vol-wave-pulse-s': '0s',
      '--vol-wave-blur-px': '0px',
      '--vol-wave-opacity': '0',
      '--vol-wave-direction': 'normal',
    };
    return {
      isWaveActive: false,
      isWaveAnimated: false,
      gainZone,
      waveIntensity: 0,
      waveCycleDurationSec: 0,
      pulseDurationSec: 0,
      waveAmplitudePx: 0,
      waveStrokeWidth: 0,
      neonGlowBlurPx: 0,
      neonOpacity: 0,
      neonPrimaryHex,
      neonAccentHex,
      neonRgb,
      neonHotRgb,
      animationDirection: 'normal',
      waveSvgPathPrimary: flatPath,
      waveSvgPathHarmonic: flatPath,
      cssVars,
    };
  }

  const normGain = Math.max(0.05, Math.min(1, fillPercent / 100));
  const linearGain = Math.max(0, Math.min(1, volumeState.effectiveLinearGain));
  const gainEnergy = Math.min(1, 0.45 * normGain + 0.55 * Math.sqrt(linearGain));
  const dragBonus = isDragging ? 0.24 : 0;
  const waveIntensity = Number(
    Math.min(1, 0.34 + gainEnergy * 0.44 + velocity * 0.24 + dragBonus).toFixed(3)
  );

  const isWaveAnimated = !prefersReducedMotion;
  const waveCycleDurationSec = isWaveAnimated
    ? Number(Math.max(0.34, 0.84 - waveIntensity * 0.44).toFixed(2))
    : 0;
  const pulseDurationSec = isWaveAnimated
    ? Number(Math.max(0.3, 0.68 - waveIntensity * 0.32).toFixed(2))
    : 0;
  const waveAmplitudePx = Number((2.1 + waveIntensity * 2.15).toFixed(2));
  const waveStrokeWidth = Number((1.25 + waveIntensity * 0.55).toFixed(2));
  const neonGlowBlurPx = Number((5.5 + waveIntensity * 8.5).toFixed(2));
  const neonOpacity = Number(Math.min(1, 0.72 + waveIntensity * 0.28).toFixed(2));
  const animationDirection: 'normal' | 'reverse' =
    direction === -1 ? 'reverse' : 'normal';

  const waveSvgPathPrimary = buildSeamlessAudioSineWavePath({
    amplitude: waveAmplitudePx,
    cyclesPerFullWidth: 4,
    phaseRad: 0,
  });
  const waveSvgPathHarmonic = buildSeamlessAudioSineWavePath({
    amplitude: Number((waveAmplitudePx * 0.76).toFixed(2)),
    cyclesPerFullWidth: 6,
    phaseRad: Math.PI * 0.65,
  });

  const cssVars: Record<string, string> = {
    '--vol-wave-rgb': neonRgb,
    '--vol-wave-hot-rgb': neonHotRgb,
    '--vol-wave-duration-s': `${waveCycleDurationSec}s`,
    '--vol-wave-pulse-s': `${pulseDurationSec}s`,
    '--vol-wave-blur-px': `${neonGlowBlurPx}px`,
    '--vol-wave-opacity': `${neonOpacity}`,
    '--vol-wave-direction': animationDirection,
  };

  return {
    isWaveActive: true,
    isWaveAnimated,
    gainZone,
    waveIntensity,
    waveCycleDurationSec,
    pulseDurationSec,
    waveAmplitudePx,
    waveStrokeWidth,
    neonGlowBlurPx,
    neonOpacity,
    neonPrimaryHex,
    neonAccentHex,
    neonRgb,
    neonHotRgb,
    animationDirection,
    waveSvgPathPrimary,
    waveSvgPathHarmonic,
    cssVars,
  };
}

export const COUNCIL_TELEMETRY_SOFT_CLIP_LIMITER_STORAGE_KEY =
  'quorum.council.telemetrySoftClipLimiter.v1';

export const DEFAULT_COUNCIL_TELEMETRY_SOFT_CLIP_LIMITER_ENABLED = true;

export const COUNCIL_SOFT_CLIP_LIMITER_KNEE_PCT = 75;

export const COUNCIL_SOFT_CLIP_LIMITER_CEILING_GAIN = 0.86;

export const COUNCIL_TELEMETRY_SOFT_KNEE_THRESHOLD_STORAGE_KEY =
  'quorum.council.telemetrySoftKneeThresholdPct.v1';

export const MIN_COUNCIL_SOFT_KNEE_THRESHOLD_PCT = 40;

export const MAX_COUNCIL_SOFT_KNEE_THRESHOLD_PCT = 90;

export const DEFAULT_COUNCIL_SOFT_KNEE_THRESHOLD_PCT =
  COUNCIL_SOFT_CLIP_LIMITER_KNEE_PCT;

/**
 * Clamps and rounds the user-adjustable institutional soft-knee compression
 * threshold percentage into [40, 90].
 */
export function clampCouncilSoftKneeThresholdPct(
  value: number,
  fallback = DEFAULT_COUNCIL_SOFT_KNEE_THRESHOLD_PCT
): number {
  const num = Number(value);
  if (!Number.isFinite(num)) {
    return Math.max(
      MIN_COUNCIL_SOFT_KNEE_THRESHOLD_PCT,
      Math.min(MAX_COUNCIL_SOFT_KNEE_THRESHOLD_PCT, Math.round(fallback))
    );
  }
  return Math.max(
    MIN_COUNCIL_SOFT_KNEE_THRESHOLD_PCT,
    Math.min(MAX_COUNCIL_SOFT_KNEE_THRESHOLD_PCT, Math.round(num))
  );
}

/**
 * Resolves the asymptotic soft-clipping ceiling linear gain paired with a
 * given soft-knee compression threshold percentage. Preserves the exact
 * -1.3 dBFS (0.86) institutional ceiling at the default 75% knee.
 */
export function resolveCouncilSoftClipCeilingGain(
  thresholdPct = DEFAULT_COUNCIL_SOFT_KNEE_THRESHOLD_PCT
): number {
  const clampedPct = clampCouncilSoftKneeThresholdPct(thresholdPct);
  if (clampedPct === COUNCIL_SOFT_CLIP_LIMITER_KNEE_PCT) {
    return COUNCIL_SOFT_CLIP_LIMITER_CEILING_GAIN;
  }
  const kneeGain = computePerceptualAudioGain(clampedPct);
  const ratio =
    (clampedPct - MIN_COUNCIL_SOFT_KNEE_THRESHOLD_PCT) /
    (MAX_COUNCIL_SOFT_KNEE_THRESHOLD_PCT - MIN_COUNCIL_SOFT_KNEE_THRESHOLD_PCT);
  const interpolated = 0.56 + ratio * 0.39;
  const bounded = Math.min(0.95, Math.max(kneeGain + 0.08, interpolated));
  return Number(bounded.toFixed(4));
}

export type CouncilSoftClipLimiterMode =
  | 'muted'
  | 'armed'
  | 'limiting'
  | 'bypass'
  | 'clip-risk';

export interface CouncilSoftClipLimiterState {
  personaId: string;
  isEnabled: boolean;
  mode: CouncilSoftClipLimiterMode;
  isActivelyLimiting: boolean;
  isClipRisk: boolean;
  isAnimated: boolean;
  kneePct: number;
  ceilingGain: number;
  ceilingDbLabel: string;
  rawLinearGain: number;
  limitedLinearGain: number;
  gainReductionDb: number;
  gainReductionLabel: string;
  badgeLabel: string;
  ariaLabel: string;
  tooltipSummary: string;
  cssVars: Record<string, string>;
}

/**
 * Applies an institutional smooth C1 hyperbolic-tangent (tanh) soft-clipping
 * gain limiter above the user-tunable soft-knee threshold (default 75%),
 * asymptotically protecting the telemetry audio bus beneath its paired true-peak
 * ceiling without hard clipping artifacts.
 */
export function applyInstitutionalSoftClipGain(
  rawLinearGain: number,
  limiterEnabled: boolean,
  thresholdPct = DEFAULT_COUNCIL_SOFT_KNEE_THRESHOLD_PCT
): number {
  const clamped = Math.max(0, Math.min(1, Number(rawLinearGain) || 0));
  if (!limiterEnabled || clamped <= 0) {
    return Number(clamped.toFixed(4));
  }
  const clampedKneePct = clampCouncilSoftKneeThresholdPct(thresholdPct);
  const kneeGain = computePerceptualAudioGain(clampedKneePct);
  if (clamped <= kneeGain) {
    return Number(clamped.toFixed(4));
  }
  const ceilingGain = resolveCouncilSoftClipCeilingGain(clampedKneePct);
  const headroom = Math.max(0.02, ceilingGain - kneeGain);
  const excess = clamped - kneeGain;
  const shaped = kneeGain + headroom * Math.tanh(excess / headroom);
  return Number(Math.min(ceilingGain, shaped).toFixed(4));
}

/**
 * Resolves the UI state, live gain-reduction dB telemetry, ceiling indicators,
 * and accessibility copy for the institutional soft-clipping audio gain limiter
 * toggle alongside the master volume slider.
 */
export function resolveCouncilSoftClipLimiterState(params: {
  personaId: string;
  volumeState: Pick<
    CouncilTelemetryMasterVolumeState,
    'effectiveVolumePct' | 'effectiveLinearGain' | 'isEffectivelyMuted' | 'gainDbLabel'
  >;
  isLimiterEnabled: boolean;
  thresholdPct?: number;
  prefersReducedMotion?: boolean;
}): CouncilSoftClipLimiterState {
  const personaId = String(params.personaId || 'UNKNOWN').trim() || 'UNKNOWN';
  const isEnabled = Boolean(params.isLimiterEnabled);
  const prefersReducedMotion = Boolean(params.prefersReducedMotion);
  const kneePct = clampCouncilSoftKneeThresholdPct(
    params.thresholdPct ?? DEFAULT_COUNCIL_SOFT_KNEE_THRESHOLD_PCT
  );
  const ceilingGain = resolveCouncilSoftClipCeilingGain(kneePct);
  const effectivePct = clampCouncilTelemetryVolumePct(
    params.volumeState.effectiveVolumePct,
    0
  );
  const isMuted =
    Boolean(params.volumeState.isEffectivelyMuted) || effectivePct <= 0;
  const rawLinearGain = isMuted
    ? 0
    : Math.max(0, Math.min(1, Number(params.volumeState.effectiveLinearGain) || 0));
  const limitedLinearGain = applyInstitutionalSoftClipGain(
    rawLinearGain,
    isEnabled,
    kneePct
  );

  const rawGrDb =
    rawLinearGain > 0 && limitedLinearGain < rawLinearGain
      ? 20 * Math.log10(limitedLinearGain / rawLinearGain)
      : 0;
  const gainReductionDb = Number(Math.min(0, rawGrDb).toFixed(2));
  const ceilingDb = 20 * Math.log10(ceilingGain);
  const ceilingDbLabel = `${ceilingDb.toFixed(1)} dBFS`;

  let mode: CouncilSoftClipLimiterMode;
  if (isMuted) {
    mode = 'muted';
  } else if (isEnabled) {
    mode = effectivePct > kneePct ? 'limiting' : 'armed';
  } else {
    mode =
      effectivePct > Math.max(kneePct, COUNCIL_VOLUME_GRADIENT_SHIFT_THRESHOLD_PCT)
        ? 'clip-risk'
        : 'bypass';
  }

  const isActivelyLimiting = mode === 'limiting';
  const isClipRisk = mode === 'clip-risk';
  const isAnimated = !prefersReducedMotion && (isActivelyLimiting || isClipRisk);

  const gainReductionLabel = !isEnabled
    ? 'BYP'
    : isActivelyLimiting
      ? `${gainReductionDb.toFixed(1)}dB`
      : '0.0dB';

  let glowRgb = '148, 163, 184';
  let borderHex = 'rgba(148, 163, 184, 0.45)';
  let textHex = '#CBD5E1';

  if (mode === 'limiting') {
    glowRgb = '0, 245, 155';
    borderHex = '#00F59B';
    textHex = '#ECFDF5';
  } else if (mode === 'armed') {
    glowRgb = '52, 211, 153';
    borderHex = 'rgba(52, 211, 153, 0.72)';
    textHex = '#A7F3D0';
  } else if (mode === 'clip-risk') {
    glowRgb = '255, 59, 92';
    borderHex = '#FF3B5C';
    textHex = '#FFE4E8';
  }

  const stateSummary =
    mode === 'limiting'
      ? `ACTIVE soft-clipping (${gainReductionDb.toFixed(1)} dB GR · knee ${kneePct}% · ceiling ${ceilingDbLabel})`
      : mode === 'armed'
        ? `ARMED (1:1 transparent below ${kneePct}% · ceiling ${ceilingDbLabel})`
        : mode === 'clip-risk'
          ? `BYPASSED — Clipping distortion risk at ${effectivePct}% gain`
          : mode === 'bypass'
            ? 'BYPASSED (unrestricted gain bus)'
            : isEnabled
              ? `ARMED (audio muted · ceiling ${ceilingDbLabel})`
              : 'BYPASSED (audio muted)';

  return {
    personaId,
    isEnabled,
    mode,
    isActivelyLimiting,
    isClipRisk,
    isAnimated,
    kneePct,
    ceilingGain,
    ceilingDbLabel,
    rawLinearGain,
    limitedLinearGain,
    gainReductionDb,
    gainReductionLabel,
    badgeLabel: 'LIM',
    ariaLabel: `${
      isEnabled ? 'Bypass' : 'Engage'
    } institutional soft-clipping audio gain limiter for ${personaId} (${stateSummary})`,
    tooltipSummary: `Institutional Soft-Clip Limiter · ${stateSummary} · Click to ${
      isEnabled ? 'bypass' : 'engage'
    }`,
    cssVars: {
      '--lim-glow-rgb': glowRgb,
      '--lim-border-hex': borderHex,
      '--lim-text-hex': textHex,
    },
  };
}

export type CouncilSoftKneeCompressionZone =
  | 'muted'
  | 'bypassed'
  | 'transparent'
  | 'soft-knee-active'
  | 'heavy-compression';

export interface CouncilSoftKneeThresholdState {
  personaId: string;
  thresholdPct: number;
  normalizedSliderPct: number;
  gainMarkerSliderPct: number;
  thresholdLinearGain: number;
  thresholdDb: number;
  thresholdDbLabel: string;
  ceilingGain: number;
  ceilingDbLabel: string;
  kneeWidthDb: number;
  effectiveRatio: number;
  ratioLabel: string;
  zone: CouncilSoftKneeCompressionZone;
  isLimiterEnabled: boolean;
  isMuted: boolean;
  isCompressing: boolean;
  isAnimated: boolean;
  gainReductionDb: number;
  gainReductionLabel: string;
  headroomPct: number;
  kneeCurveSvgPath: string;
  ariaLabel: string;
  ariaValueText: string;
  tooltipSummary: string;
  cssVars: Record<string, string>;
}

/**
 * Resolves live dBFS threshold telemetry, dynamic-range compression zone,
 * effective transfer ratio, mini soft-knee curve path, and styling variables
 * for the interactive institutional soft-knee compression threshold slider.
 */
export function resolveCouncilSoftKneeThresholdState(params: {
  personaId: string;
  volumeState: Pick<
    CouncilTelemetryMasterVolumeState,
    'effectiveVolumePct' | 'effectiveLinearGain' | 'isEffectivelyMuted'
  >;
  isLimiterEnabled: boolean;
  thresholdPct: number;
  prefersReducedMotion?: boolean;
}): CouncilSoftKneeThresholdState {
  const personaId = String(params.personaId || 'UNKNOWN').trim() || 'UNKNOWN';
  const isLimiterEnabled = Boolean(params.isLimiterEnabled);
  const prefersReducedMotion = Boolean(params.prefersReducedMotion);
  const thresholdPct = clampCouncilSoftKneeThresholdPct(params.thresholdPct);
  const gainPct = clampCouncilTelemetryVolumePct(
    params.volumeState.effectiveVolumePct,
    0
  );
  const isMuted =
    Boolean(params.volumeState.isEffectivelyMuted) || gainPct <= 0;

  const span =
    MAX_COUNCIL_SOFT_KNEE_THRESHOLD_PCT - MIN_COUNCIL_SOFT_KNEE_THRESHOLD_PCT;
  const normalizedSliderPct = Number(
    (
      ((thresholdPct - MIN_COUNCIL_SOFT_KNEE_THRESHOLD_PCT) / span) *
      100
    ).toFixed(1)
  );
  const clampedGainInRange = Math.max(
    MIN_COUNCIL_SOFT_KNEE_THRESHOLD_PCT,
    Math.min(MAX_COUNCIL_SOFT_KNEE_THRESHOLD_PCT, gainPct)
  );
  const gainMarkerSliderPct = Number(
    (
      ((clampedGainInRange - MIN_COUNCIL_SOFT_KNEE_THRESHOLD_PCT) / span) *
      100
    ).toFixed(1)
  );

  const thresholdLinearGain = computePerceptualAudioGain(thresholdPct);
  const thresholdDb = Number(
    (20 * Math.log10(Math.max(0.001, thresholdLinearGain))).toFixed(1)
  );
  const thresholdDbLabel = `${thresholdDb.toFixed(1)}dB`;
  const ceilingGain = resolveCouncilSoftClipCeilingGain(thresholdPct);
  const ceilingDbLabel = `${(20 * Math.log10(ceilingGain)).toFixed(1)} dBFS`;
  const kneeWidthDb = 6.0;

  const rawLinearGain = isMuted
    ? 0
    : Math.max(
        0,
        Math.min(1, Number(params.volumeState.effectiveLinearGain) || 0)
      );
  const limitedLinearGain = applyInstitutionalSoftClipGain(
    rawLinearGain,
    isLimiterEnabled,
    thresholdPct
  );
  const rawGrDb =
    rawLinearGain > 0 && limitedLinearGain < rawLinearGain
      ? 20 * Math.log10(limitedLinearGain / rawLinearGain)
      : 0;
  const gainReductionDb = Number(Math.min(0, rawGrDb).toFixed(2));
  const headroomPct = thresholdPct - gainPct;

  let zone: CouncilSoftKneeCompressionZone;
  if (isMuted) {
    zone = 'muted';
  } else if (!isLimiterEnabled) {
    zone = 'bypassed';
  } else if (gainPct <= thresholdPct) {
    zone = 'transparent';
  } else if (gainReductionDb <= -1.6 || gainPct - thresholdPct >= 22) {
    zone = 'heavy-compression';
  } else {
    zone = 'soft-knee-active';
  }

  const isCompressing =
    zone === 'soft-knee-active' || zone === 'heavy-compression';
  const isAnimated = !prefersReducedMotion && isCompressing;

  const excessAboveKnee = Math.max(0, gainPct - thresholdPct);
  const effectiveRatio = !isCompressing
    ? 1
    : Number(Math.min(12, 1.8 + excessAboveKnee * 0.16).toFixed(1));
  const ratioLabel = isCompressing ? `${effectiveRatio.toFixed(1)}:1` : '1:1';
  const gainReductionLabel = !isLimiterEnabled
    ? 'BYP'
    : isCompressing
      ? `${gainReductionDb.toFixed(1)}dB`
      : '0.0dB';

  // Mini SVG soft-knee transfer curve (12x8 viewBox): linear 1:1 up to kneeX,
  // smooth quadratic bend into soft-clipping ceiling above kneeX.
  const kneeX = Number((2.2 + (normalizedSliderPct / 100) * 6.4).toFixed(1));
  const kneeY = Number((7.2 - (normalizedSliderPct / 100) * 4.4).toFixed(1));
  const endY = Number(Math.max(1.0, kneeY - 1.05).toFixed(1));
  const kneeCurveSvgPath = `M 0.8 7.4 L ${kneeX} ${kneeY} Q ${Number((kneeX + 1.8).toFixed(1))} ${endY} 11.2 ${endY}`;

  let accentHex = '#34D399';
  let glowRgb = '52, 211, 153';
  if (zone === 'heavy-compression') {
    accentHex = '#FF7A18';
    glowRgb = '255, 122, 24';
  } else if (zone === 'soft-knee-active') {
    accentHex = '#FBBF24';
    glowRgb = '251, 191, 36';
  } else if (zone === 'bypassed' || zone === 'muted') {
    accentHex = '#94A3B8';
    glowRgb = '148, 163, 184';
  }

  const zoneSummary =
    zone === 'heavy-compression'
      ? `Heavy soft-knee compression (${gainReductionDb.toFixed(1)} dB GR · ${ratioLabel} · ceiling ${ceilingDbLabel})`
      : zone === 'soft-knee-active'
        ? `Soft-knee compressing (${gainReductionDb.toFixed(1)} dB GR · ${ratioLabel} · ceiling ${ceilingDbLabel})`
        : zone === 'transparent'
          ? `Transparent 1:1 (${headroomPct}% headroom below ${thresholdDbLabel} knee)`
          : zone === 'bypassed'
            ? `Limiter bypassed (${thresholdDbLabel} preset stored)`
            : `Audio muted (${thresholdDbLabel} knee stored)`;

  return {
    personaId,
    thresholdPct,
    normalizedSliderPct,
    gainMarkerSliderPct,
    thresholdLinearGain,
    thresholdDb,
    thresholdDbLabel,
    ceilingGain,
    ceilingDbLabel,
    kneeWidthDb,
    effectiveRatio,
    ratioLabel,
    zone,
    isLimiterEnabled,
    isMuted,
    isCompressing,
    isAnimated,
    gainReductionDb,
    gainReductionLabel,
    headroomPct,
    kneeCurveSvgPath,
    ariaLabel: `Soft-knee compression threshold for ${personaId}: ${thresholdPct}% (${thresholdDbLabel})`,
    ariaValueText: `${thresholdPct}% (${thresholdDbLabel}) — ${zoneSummary}`,
    tooltipSummary: `Institutional Soft-Knee Compression Threshold · ${thresholdPct}% (${thresholdDbLabel}, ${kneeWidthDb.toFixed(0)} dB knee) · ${zoneSummary} · Double-click KNEE to reset to 75%`,
    cssVars: {
      '--knee-accent-hex': accentHex,
      '--knee-glow-rgb': glowRgb,
      '--knee-slider-pct': `${normalizedSliderPct}%`,
    },
  };
}

export type CouncilLimiterGrLedMode =
  | 'off'
  | 'standby'
  | 'gr-active'
  | 'clip-overload';

export type CouncilLimiterGrPeakFlareStage =
  | 'idle'
  | 'attack-flash'
  | 'peak-hold'
  | 'afterglow-decay';

/** Duration (ms) a captured ceiling peak lingers visibly on the GR LED before decaying. */
export const COUNCIL_LIMITER_GR_PEAK_HOLD_MS = 300;
/** Stage 1 incandescent strike flash duration (ms) when a new ceiling peak hits. */
export const COUNCIL_LIMITER_GR_ATTACK_FLASH_MS = 85;
/** Stage 3 smooth phosphor cooling decay tail duration (ms) after the 300ms hold elapses. */
export const COUNCIL_LIMITER_GR_PEAK_DECAY_MS = 220;

export interface CouncilLimiterGrLedConfig {
  personaId: string;
  isLimiterEnabled: boolean;
  isMuted: boolean;
  isRealtimeAnimated: boolean;
  gainPct: number;
  rawLinearGain: number;
  softKneePct: number;
  ceilingGain: number;
  softKneeGain: number;
  peakDriveBase: number;
  peakModulationDepth: number;
  cadenceSpeed: number;
  phaseOffset: number;
  staticLedMode: CouncilLimiterGrLedMode;
  staticGrDepth: number;
  staticBrightness: number;
  staticExceedsCeiling: boolean;
}

export interface CouncilLimiterGrLedFrame {
  ledMode: CouncilLimiterGrLedMode;
  isLit: boolean;
  exceedsCeiling: boolean;
  instantPeakGain: number;
  grDepth: number;
  peakHoldDepth: number;
  peakHoldRemainingMs: number;
  peakHoldAgeMs: number;
  isPeakHoldActive: boolean;
  peakFlareStage: CouncilLimiterGrPeakFlareStage;
  instantGrDb: number;
  brightness: number;
  flareScale: number;
  outerRingScale: number;
  outerRingOpacity: number;
  coreFlashBoost: number;
  nextPeakImpulse: number;
}

/**
 * Resolves peak-detection envelope parameters and static fallback values for
 * the animated gain-reduction (GR) LED indicator mounted on the institutional
 * soft-clipping limiter toggle.
 */
export function resolveCouncilLimiterGrLedConfig(params: {
  personaId: string;
  volumeState: Pick<
    CouncilTelemetryMasterVolumeState,
    'effectiveVolumePct' | 'effectiveLinearGain' | 'isEffectivelyMuted'
  >;
  isLimiterEnabled: boolean;
  thresholdPct?: number;
  severity: 'nominal' | 'warning' | 'critical';
  overshootIntensity?: number;
  hasActiveSpeech?: boolean;
  jitterDeltaMs?: number;
  ordersPerSec?: number;
  prefersReducedMotion?: boolean;
}): CouncilLimiterGrLedConfig {
  const personaId = String(params.personaId || 'UNKNOWN').trim() || 'UNKNOWN';
  const isLimiterEnabled = Boolean(params.isLimiterEnabled);
  const prefersReducedMotion = Boolean(params.prefersReducedMotion);
  const softKneePct = clampCouncilSoftKneeThresholdPct(
    params.thresholdPct ?? DEFAULT_COUNCIL_SOFT_KNEE_THRESHOLD_PCT
  );
  const gainPct = clampCouncilTelemetryVolumePct(
    params.volumeState.effectiveVolumePct,
    0
  );
  const isMuted =
    Boolean(params.volumeState.isEffectivelyMuted) || gainPct <= 0;
  const rawLinearGain = isMuted
    ? 0
    : Math.max(0, Math.min(1, Number(params.volumeState.effectiveLinearGain) || 0));

  const ceilingGain = resolveCouncilSoftClipCeilingGain(softKneePct);
  const softKneeGain = computePerceptualAudioGain(softKneePct);
  const overshoot = Math.max(
    0,
    Math.min(1, Number(params.overshootIntensity) || 0)
  );
  const hasSpeech = Boolean(params.hasActiveSpeech);
  const jitterNorm = Math.min(1, Math.abs(Number(params.jitterDeltaMs) || 0) / 40);
  const opsNorm = Math.min(1, Math.max(0, Number(params.ordersPerSec) || 0) / 140);
  const seed = hashPersonaSpectrumSeed(personaId);
  const phaseOffset = Number(((seed / 997) * Math.PI * 2).toFixed(3));

  if (isMuted) {
    return {
      personaId,
      isLimiterEnabled,
      isMuted: true,
      isRealtimeAnimated: false,
      gainPct: 0,
      rawLinearGain: 0,
      softKneePct,
      ceilingGain,
      softKneeGain,
      peakDriveBase: 0,
      peakModulationDepth: 0,
      cadenceSpeed: 0,
      phaseOffset,
      staticLedMode: 'off',
      staticGrDepth: 0,
      staticBrightness: 0,
      staticExceedsCeiling: false,
    };
  }

  // Acoustic telemetry crest factor: RMS floor sits below peak bursts so live
  // transient spikes pump dynamically across the clipping ceiling instead of pinning flat.
  const severityCrest =
    params.severity === 'critical'
      ? 0.08
      : params.severity === 'warning'
        ? 0.04
        : 0.01;
  const crestHeadroom =
    0.72 + severityCrest + overshoot * 0.08 + (hasSpeech ? 0.06 : 0) + opsNorm * 0.04;
  const peakDriveBase = Number((rawLinearGain * crestHeadroom).toFixed(4));
  const peakModulationDepth = Number(
    (rawLinearGain * (0.2 + jitterNorm * 0.12 + (hasSpeech ? 0.1 : 0))).toFixed(4)
  );
  const cadenceSpeed = Number(
    (1.0 + rawLinearGain * 0.95 + overshoot * 0.45 + (hasSpeech ? 0.25 : 0)).toFixed(3)
  );

  const staticPeak = peakDriveBase + peakModulationDepth * 0.65;
  const staticExceedsCeiling = staticPeak > ceilingGain;
  const staticOverKnee = staticPeak > softKneeGain;

  let staticLedMode: CouncilLimiterGrLedMode = 'standby';
  let staticGrDepth = 0;
  let staticBrightness = isLimiterEnabled ? 0.35 : 0;

  if (staticExceedsCeiling || (isLimiterEnabled && staticOverKnee && gainPct > softKneePct)) {
    const excessRatio = staticExceedsCeiling
      ? Math.min(1, 0.28 + (staticPeak - ceilingGain) / 0.5)
      : Math.min(0.4, ((staticPeak - softKneeGain) / Math.max(0.05, ceilingGain - softKneeGain)) * 0.38);
    staticGrDepth = Number(Math.max(0.18, Math.min(1, excessRatio)).toFixed(3));
    if (isLimiterEnabled) {
      staticLedMode = 'gr-active';
      staticBrightness = Number(Math.min(1, 0.52 + staticGrDepth * 0.48).toFixed(3));
    } else if (staticExceedsCeiling) {
      staticLedMode = 'clip-overload';
      staticBrightness = Number(Math.min(1, 0.6 + staticGrDepth * 0.4).toFixed(3));
    } else {
      staticLedMode = 'off';
      staticGrDepth = 0;
      staticBrightness = 0;
    }
  } else if (!isLimiterEnabled) {
    staticLedMode = 'off';
    staticBrightness = 0;
  }

  return {
    personaId,
    isLimiterEnabled,
    isMuted: false,
    isRealtimeAnimated: !prefersReducedMotion,
    gainPct,
    rawLinearGain,
    softKneePct,
    ceilingGain,
    softKneeGain,
    peakDriveBase,
    peakModulationDepth,
    cadenceSpeed,
    phaseOffset,
    staticLedMode,
    staticGrDepth,
    staticBrightness,
    staticExceedsCeiling,
  };
}

/**
 * Advances one real-time frame of the gain-reduction LED indicator using
 * multi-harmonic telemetry peak synthesis, fast-attack / smooth-release
 * studio LED meter ballistics, a 300ms peak-hold decay timer, and a
 * multi-stage peak flare state machine (attack-flash -> peak-hold -> afterglow-decay).
 */
export function stepCouncilLimiterGrLedFrame(params: {
  config: CouncilLimiterGrLedConfig;
  timeSec: number;
  dtSec: number;
  prevGrDepth?: number;
  prevPeakHoldDepth?: number;
  prevPeakHoldRemainingMs?: number;
  prevPeakHoldAgeMs?: number;
  peakImpulse?: number;
}): CouncilLimiterGrLedFrame {
  const { config, timeSec } = params;
  const dt = Math.max(0.008, Math.min(0.1, Number(params.dtSec) || 0.033));
  const dtMs = dt * 1000;
  const impulse = Math.max(0, Math.min(1, Number(params.peakImpulse) || 0));
  const prevGr = Math.max(0, Math.min(1, Number(params.prevGrDepth) || 0));
  const prevHoldDepth = Math.max(
    0,
    Math.min(1, Number(params.prevPeakHoldDepth) || 0)
  );
  const prevHoldMs = Math.max(
    0,
    Math.min(
      COUNCIL_LIMITER_GR_PEAK_HOLD_MS,
      Number(params.prevPeakHoldRemainingMs) || 0
    )
  );
  const prevHoldAgeMs = Math.max(0, Number(params.prevPeakHoldAgeMs) || 0);

  if (config.isMuted) {
    return {
      ledMode: 'off',
      isLit: false,
      exceedsCeiling: false,
      instantPeakGain: 0,
      grDepth: 0,
      peakHoldDepth: 0,
      peakHoldRemainingMs: 0,
      peakHoldAgeMs: 0,
      isPeakHoldActive: false,
      peakFlareStage: 'idle',
      instantGrDb: 0,
      brightness: 0,
      flareScale: 1,
      outerRingScale: 1,
      outerRingOpacity: 0,
      coreFlashBoost: 0,
      nextPeakImpulse: 0,
    };
  }

  if (!config.isRealtimeAnimated) {
    const isLit =
      config.staticLedMode === 'gr-active' ||
      config.staticLedMode === 'clip-overload';
    const instantGrDb =
      config.isLimiterEnabled && config.staticGrDepth > 0
        ? Number((-config.staticGrDepth * 3.8).toFixed(2))
        : 0;
    return {
      ledMode: config.staticLedMode,
      isLit,
      exceedsCeiling: config.staticExceedsCeiling,
      instantPeakGain: Number(
        (config.peakDriveBase + config.peakModulationDepth * 0.65).toFixed(4)
      ),
      grDepth: config.staticGrDepth,
      peakHoldDepth: isLit ? config.staticGrDepth : 0,
      peakHoldRemainingMs: isLit ? COUNCIL_LIMITER_GR_PEAK_HOLD_MS : 0,
      peakHoldAgeMs: isLit ? COUNCIL_LIMITER_GR_ATTACK_FLASH_MS : 0,
      isPeakHoldActive: isLit,
      peakFlareStage: isLit ? 'peak-hold' : 'idle',
      instantGrDb,
      brightness: config.staticBrightness,
      flareScale: isLit
        ? Number((1.15 + config.staticGrDepth * 0.85).toFixed(2))
        : 1,
      outerRingScale: isLit
        ? Number((1.55 + config.staticGrDepth * 0.35).toFixed(2))
        : 1,
      outerRingOpacity: isLit ? 0.45 : 0,
      coreFlashBoost: 0,
      nextPeakImpulse: 0,
    };
  }

  // Synthesize instantaneous telemetry signal peak envelope
  const s = config.cadenceSpeed;
  const p = config.phaseOffset;
  const h1 = Math.sin(timeSec * 4.2 * s + p);
  const h2 = Math.sin(timeSec * 8.9 * s + p * 1.7);
  const h3 = Math.cos(timeSec * 13.7 * s - p * 0.9);
  // Sharp transient crest bursts emulate real audio peaks hitting the ceiling
  const crestWave = Math.max(0, 0.52 * h1 + 0.31 * h2 + 0.17 * h3);
  const transientBurst = Math.pow(crestWave, 1.35);

  const instantPeakGain = Number(
    (
      config.peakDriveBase +
      config.peakModulationDepth * (-0.12 + transientBurst * 1.35) +
      impulse * 0.28 * config.rawLinearGain
    ).toFixed(4)
  );

  const exceedsCeiling = instantPeakGain > config.ceilingGain;
  const overSoftKnee =
    config.isLimiterEnabled &&
    instantPeakGain > config.softKneeGain &&
    config.gainPct > config.softKneePct;

  let targetGr = 0;
  if (exceedsCeiling) {
    targetGr = Math.min(1, 0.24 + (instantPeakGain - config.ceilingGain) / 0.55);
  } else if (overSoftKnee) {
    const kneeSpan = Math.max(0.05, config.ceilingGain - config.softKneeGain);
    targetGr = Math.min(
      0.24,
      ((instantPeakGain - config.softKneeGain) / kneeSpan) * 0.22
    );
  }

  // Studio peak-LED ballistics: instantaneous attack (32/s), smooth optical release (6.5/s)
  const rate = targetGr > prevGr ? 32 : 6.5;
  const grDepth = Number(
    Math.max(0, Math.min(1, prevGr + (targetGr - prevGr) * Math.min(1, dt * rate))).toFixed(3)
  );

  // 300ms Peak-Hold Latch & Post-Hold Decay Timer
  const candidatePeak = Math.max(targetGr, grDepth);
  const isFreshHigherPeak =
    exceedsCeiling &&
    (prevHoldMs <= 0 || candidatePeak > prevHoldDepth + 0.035);
  const shouldLatchPeak =
    exceedsCeiling ||
    (overSoftKnee && candidatePeak >= Math.max(0.14, prevHoldDepth - 0.015));

  let peakHoldDepth = 0;
  let peakHoldRemainingMs = 0;
  let peakHoldAgeMs = 0;

  if (shouldLatchPeak) {
    peakHoldDepth = Number(
      Math.max(prevHoldDepth, candidatePeak).toFixed(3)
    );
    peakHoldRemainingMs = COUNCIL_LIMITER_GR_PEAK_HOLD_MS;
    peakHoldAgeMs =
      isFreshHigherPeak || prevHoldMs <= 0
        ? 0
        : Math.min(
            COUNCIL_LIMITER_GR_PEAK_HOLD_MS,
            Math.round(prevHoldAgeMs + dtMs)
          );
  } else if (prevHoldMs > 0 && prevHoldDepth >= 0.08) {
    // Active 300ms hold window: linger visibly at latched peak depth while timer counts down
    peakHoldRemainingMs = Math.max(0, Math.round(prevHoldMs - dtMs));
    peakHoldDepth = Number(Math.max(grDepth, prevHoldDepth).toFixed(3));
    peakHoldAgeMs = Math.round(prevHoldAgeMs + dtMs);
  } else if (prevHoldDepth > grDepth + 0.005) {
    // Post-hold smooth phosphor decay tail after 300ms timer elapses
    const decayStep =
      (dtMs / COUNCIL_LIMITER_GR_PEAK_DECAY_MS) * Math.max(0.45, prevHoldDepth);
    const decayed = Math.max(grDepth, prevHoldDepth - decayStep);
    peakHoldDepth =
      decayed < 0.04 && grDepth < 0.04 ? 0 : Number(decayed.toFixed(3));
    peakHoldRemainingMs = 0;
    peakHoldAgeMs = peakHoldDepth > 0 ? Math.round(prevHoldAgeMs + dtMs) : 0;
  } else {
    peakHoldDepth = grDepth >= 0.08 ? grDepth : 0;
    peakHoldRemainingMs = 0;
    peakHoldAgeMs = 0;
  }

  const effectiveDepth = Math.max(grDepth, peakHoldDepth);
  const isPeakHoldActive = peakHoldRemainingMs > 0 || peakHoldDepth >= 0.08;

  let peakFlareStage: CouncilLimiterGrPeakFlareStage = 'idle';
  if (peakHoldRemainingMs > 0 && peakHoldDepth >= 0.08) {
    peakFlareStage =
      peakHoldAgeMs < COUNCIL_LIMITER_GR_ATTACK_FLASH_MS
        ? 'attack-flash'
        : 'peak-hold';
  } else if (peakHoldDepth >= 0.04) {
    peakFlareStage = 'afterglow-decay';
  }

  let ledMode: CouncilLimiterGrLedMode = 'standby';
  let isLit = false;
  let brightness = 0;

  if (config.isLimiterEnabled) {
    if (effectiveDepth >= 0.08 || peakHoldRemainingMs > 0) {
      ledMode = 'gr-active';
      isLit = true;
      brightness = Number(
        Math.min(1, 0.45 + effectiveDepth * 0.55).toFixed(3)
      );
    } else {
      ledMode = 'standby';
      isLit = false;
      brightness = 0.32;
    }
  } else if (
    exceedsCeiling ||
    effectiveDepth >= 0.12 ||
    peakHoldRemainingMs > 0
  ) {
    ledMode = 'clip-overload';
    isLit = true;
    brightness = Number(Math.min(1, 0.55 + effectiveDepth * 0.45).toFixed(3));
  } else {
    ledMode = 'off';
    isLit = false;
    brightness = 0;
  }

  // Multi-stage peak flare optics (core specular flash, inner bloom, outer shockwave ring)
  let flareScale = 1;
  let outerRingScale = 1;
  let outerRingOpacity = 0;
  let coreFlashBoost = 0;

  if (isLit) {
    if (peakFlareStage === 'attack-flash') {
      const flashProgress = Math.min(
        1,
        peakHoldAgeMs / COUNCIL_LIMITER_GR_ATTACK_FLASH_MS
      );
      coreFlashBoost = Number((1 - flashProgress * 0.45).toFixed(3));
      flareScale = Number(
        (1.35 + effectiveDepth * 1.3 + (1 - flashProgress) * 0.35).toFixed(2)
      );
      outerRingScale = Number(
        (1.15 + flashProgress * 1.45 + effectiveDepth * 0.25).toFixed(2)
      );
      outerRingOpacity = Number(
        Math.min(0.95, 0.55 + effectiveDepth * 0.4).toFixed(2)
      );
    } else if (peakFlareStage === 'peak-hold') {
      const holdRatio = peakHoldRemainingMs / COUNCIL_LIMITER_GR_PEAK_HOLD_MS;
      const holdBreath = Math.sin(timeSec * 14) * 0.07;
      coreFlashBoost = Number((0.18 * holdRatio).toFixed(3));
      flareScale = Number(
        (1.18 + effectiveDepth * 1.05 + holdBreath).toFixed(2)
      );
      outerRingScale = Number(
        (1.75 + effectiveDepth * 0.55 + holdBreath * 0.8).toFixed(2)
      );
      outerRingOpacity = Number(
        Math.max(
          0.26,
          (0.36 + effectiveDepth * 0.42) * (0.55 + holdRatio * 0.45)
        ).toFixed(2)
      );
    } else if (peakFlareStage === 'afterglow-decay') {
      const decayAlpha = Math.min(1, effectiveDepth / 0.35);
      coreFlashBoost = 0;
      flareScale = Number((1.05 + effectiveDepth * 0.85).toFixed(2));
      outerRingScale = Number((1.45 + effectiveDepth * 0.4).toFixed(2));
      outerRingOpacity = Number((decayAlpha * 0.28).toFixed(2));
    } else {
      flareScale = Number((1.1 + effectiveDepth * 1.05).toFixed(2));
      outerRingScale = Number((1.25 + effectiveDepth * 0.3).toFixed(2));
      outerRingOpacity = Number((0.18 + effectiveDepth * 0.25).toFixed(2));
    }
  }

  const instantGrDb =
    config.isLimiterEnabled && effectiveDepth > 0
      ? Number((-effectiveDepth * 4.2).toFixed(2))
      : 0;
  const nextPeakImpulse = Number(Math.max(0, impulse - dt * 2.8).toFixed(3));

  return {
    ledMode,
    isLit,
    exceedsCeiling,
    instantPeakGain,
    grDepth,
    peakHoldDepth,
    peakHoldRemainingMs,
    peakHoldAgeMs,
    isPeakHoldActive,
    peakFlareStage,
    instantGrDb,
    brightness,
    flareScale,
    outerRingScale,
    outerRingOpacity,
    coreFlashBoost,
    nextPeakImpulse,
  };
}

/** Full-scale attenuation range (dBFS) for the real-time limiter GR metering bar. */
export const COUNCIL_LIMITER_GR_METER_MAX_DB = 18.0;

/** Institutional deep-attenuation warning threshold (dBFS) triggering the subtle GR meter warning LED blink. */
export const COUNCIL_LIMITER_GR_WARNING_THRESHOLD_DB = -12.0;

/** Discrete micro-LED segment count rendered across the GR attenuation metering bar. */
export const COUNCIL_LIMITER_GR_METER_SEGMENTS = 6;

export type CouncilLimiterWarnBlinkMode = 'slow' | 'normal' | 'rapid';

export const DEFAULT_COUNCIL_LIMITER_WARN_BLINK_MODE: CouncilLimiterWarnBlinkMode =
  'normal';

export const COUNCIL_LIMITER_WARN_BLINK_STORAGE_KEY =
  'quorum.council.limiterWarnBlinkMode.v1';

export const COUNCIL_LIMITER_WARN_LED_SINE_PULSE_KEYFRAME =
  'councilSlaLimiterGrMeterWarnLedSinePulse';

export interface CouncilLimiterWarnLedSineSample {
  phase: number;
  waveWeight: number;
  opacity: number;
  scale: number;
  glowRadiusPx: number;
  glowAlpha: number;
}

/**
 * Evaluates a smooth raised-cosine / sine-squared pulse wave
 * `w(t) = 0.5 * (1 - cos(2πt)) = sin²(πt)` over `t ∈ [0, 1]` matching
 * `@keyframes councilSlaLimiterGrMeterWarnLedSinePulse`.
 */
export function sampleCouncilLimiterWarnLedSineWave(
  phase01: number
): CouncilLimiterWarnLedSineSample {
  const raw = Number(phase01);
  const wrapped = Number.isFinite(raw) ? ((raw % 1) + 1) % 1 : 0;
  const waveWeight = Number(
    (0.5 * (1 - Math.cos(2 * Math.PI * wrapped))).toFixed(4)
  );
  const opacity = Number((0.3 + 0.7 * waveWeight).toFixed(3));
  const scale = Number((0.9 + 0.24 * waveWeight).toFixed(3));
  const glowRadiusPx = Number((1.5 + 4.7 * waveWeight).toFixed(2));
  const glowAlpha = Number((0.3 + 0.68 * waveWeight).toFixed(3));
  return {
    phase: Number(wrapped.toFixed(4)),
    waveWeight,
    opacity,
    scale,
    glowRadiusPx,
    glowAlpha,
  };
}

export interface CouncilLimiterWarnBlinkSpec {
  mode: CouncilLimiterWarnBlinkMode;
  label: string;
  shortLabel: string;
  fullLabel: string;
  frequencyHz: number;
  periodSec: number;
  periodCss: string;
  waveform: 'sine';
  keyframeName: string;
  accentHex: string;
}

export const COUNCIL_LIMITER_WARN_BLINK_MODES: readonly CouncilLimiterWarnBlinkSpec[] =
  [
    {
      mode: 'slow',
      label: 'Slow',
      shortLabel: '1Hz',
      fullLabel: 'Slow 1Hz',
      frequencyHz: 1,
      periodSec: 1.0,
      periodCss: '1s',
      waveform: 'sine',
      keyframeName: COUNCIL_LIMITER_WARN_LED_SINE_PULSE_KEYFRAME,
      accentHex: '#FBBF24',
    },
    {
      mode: 'normal',
      label: 'Normal',
      shortLabel: '2Hz',
      fullLabel: 'Normal 2Hz',
      frequencyHz: 2,
      periodSec: 0.5,
      periodCss: '0.5s',
      waveform: 'sine',
      keyframeName: COUNCIL_LIMITER_WARN_LED_SINE_PULSE_KEYFRAME,
      accentHex: '#FF4D6D',
    },
    {
      mode: 'rapid',
      label: 'Rapid',
      shortLabel: '4Hz',
      fullLabel: 'Rapid 4Hz',
      frequencyHz: 4,
      periodSec: 0.25,
      periodCss: '0.25s',
      waveform: 'sine',
      keyframeName: COUNCIL_LIMITER_WARN_LED_SINE_PULSE_KEYFRAME,
      accentHex: '#FF2E55',
    },
  ] as const;

export function normalizeCouncilLimiterWarnBlinkMode(
  value: unknown,
  fallback: CouncilLimiterWarnBlinkMode = DEFAULT_COUNCIL_LIMITER_WARN_BLINK_MODE
): CouncilLimiterWarnBlinkMode {
  const raw = String(value ?? '')
    .trim()
    .toLowerCase();
  if (raw === 'slow' || raw === '1' || raw === '1hz') return 'slow';
  if (raw === 'normal' || raw === '2' || raw === '2hz') return 'normal';
  if (raw === 'rapid' || raw === '4' || raw === '4hz') return 'rapid';
  return fallback;
}

export function resolveCouncilLimiterWarnBlinkSpec(
  mode: CouncilLimiterWarnBlinkMode
): CouncilLimiterWarnBlinkSpec {
  const normalized = normalizeCouncilLimiterWarnBlinkMode(mode);
  return (
    COUNCIL_LIMITER_WARN_BLINK_MODES.find((entry) => entry.mode === normalized) ??
    COUNCIL_LIMITER_WARN_BLINK_MODES[1]
  );
}

export function cycleCouncilLimiterWarnBlinkMode(
  current: CouncilLimiterWarnBlinkMode
): CouncilLimiterWarnBlinkMode {
  const normalized = normalizeCouncilLimiterWarnBlinkMode(current);
  if (normalized === 'slow') return 'normal';
  if (normalized === 'normal') return 'rapid';
  return 'slow';
}

export type CouncilLimiterGrMeterState =
  | 'muted'
  | 'clip-bypass'
  | 'idle'
  | 'attenuating'
  | 'heavy-attenuation';

export type CouncilLimiterGrReadoutTone =
  | 'muted'
  | 'idle'
  | 'attenuating'
  | 'heavy'
  | 'warning-12db'
  | 'clip-bypass';

export type CouncilLimiterWarnLedAuraBurstTier =
  | 'off'
  | 'attenuation-burst'
  | 'deep-warning-burst'
  | 'clip-overload-burst';

export const COUNCIL_LIMITER_WARN_LED_AURA_PULSE_KEYFRAME =
  'councilSlaLimiterGrMeterWarnLedAuraSinePulse';

export interface CouncilLimiterWarnLedAuraSpec {
  burstTier: CouncilLimiterWarnLedAuraBurstTier;
  isActive: boolean;
  isPulsating: boolean;
  intensity: number;
  pulseDurationSec: number;
  pulseDurationCss: string;
  keyframeName: string;
  minScale: number;
  peakScale: number;
  minOpacity: number;
  peakOpacity: number;
  radialGradientCss: string;
  cssVars: Record<string, string>;
}

/**
 * Computes a smooth pulsating CSS radial-gradient aura around the gain-reduction
 * warning LED during active attenuation bursts. Scales glow intensity, scale
 * envelope, color spectrum, and pulsation cadence across moderate attenuation
 * bursts, deep > -12 dBFS warning bursts (phase-locked to 1Hz/2Hz/4Hz blink rate),
 * and bypassed clip-overload bursts, while honoring reduced-motion preferences.
 */
export function resolveCouncilLimiterWarnLedAuraSpec(params: {
  meterState: CouncilLimiterGrMeterState;
  attenuationRatio: number;
  isDeepAttenuationWarning: boolean;
  warnBlinkPeriodSec: number;
  warnBlinkPeriodCss: string;
  prefersReducedMotion?: boolean;
}): CouncilLimiterWarnLedAuraSpec {
  const {
    meterState,
    isDeepAttenuationWarning,
    warnBlinkPeriodSec,
    warnBlinkPeriodCss,
    prefersReducedMotion = false,
  } = params;
  const ratio = Math.max(0, Math.min(1, Number(params.attenuationRatio) || 0));

  if (meterState === 'muted' || meterState === 'idle' || ratio <= 0) {
    return {
      burstTier: 'off',
      isActive: false,
      isPulsating: false,
      intensity: 0,
      pulseDurationSec: 0,
      pulseDurationCss: '0s',
      keyframeName: COUNCIL_LIMITER_WARN_LED_AURA_PULSE_KEYFRAME,
      minScale: 0.72,
      peakScale: 0.72,
      minOpacity: 0,
      peakOpacity: 0,
      radialGradientCss: 'none',
      cssVars: {
        '--gr-warn-aura-duration': '0s',
        '--gr-warn-aura-scale-min': '0.72',
        '--gr-warn-aura-scale-peak': '0.72',
        '--gr-warn-aura-opacity-min': '0',
        '--gr-warn-aura-opacity-peak': '0',
      },
    };
  }

  if (meterState === 'clip-bypass') {
    const intensity = Number(Math.max(0.65, Math.min(1, 0.58 + ratio * 0.42)).toFixed(3));
    const pulseDurationSec = 0.42;
    const pulseDurationCss = '0.42s';
    const minScale = 0.88;
    const peakScale = Number((1.34 + intensity * 0.28).toFixed(2));
    const minOpacity = 0.34;
    const peakOpacity = Number(Math.min(0.96, 0.76 + intensity * 0.2).toFixed(2));
    const radialGradientCss =
      'radial-gradient(circle, rgba(255, 228, 232, 0.86) 0%, rgba(255, 46, 85, 0.74) 34%, rgba(225, 29, 72, 0.3) 66%, rgba(225, 29, 72, 0) 100%)';

    return {
      burstTier: 'clip-overload-burst',
      isActive: true,
      isPulsating: !prefersReducedMotion,
      intensity,
      pulseDurationSec: prefersReducedMotion ? 0 : pulseDurationSec,
      pulseDurationCss: prefersReducedMotion ? '0s' : pulseDurationCss,
      keyframeName: COUNCIL_LIMITER_WARN_LED_AURA_PULSE_KEYFRAME,
      minScale,
      peakScale,
      minOpacity,
      peakOpacity,
      radialGradientCss,
      cssVars: {
        '--gr-warn-aura-duration': prefersReducedMotion ? '0s' : pulseDurationCss,
        '--gr-warn-aura-scale-min': String(minScale),
        '--gr-warn-aura-scale-peak': String(peakScale),
        '--gr-warn-aura-opacity-min': String(minOpacity),
        '--gr-warn-aura-opacity-peak': String(peakOpacity),
      },
    };
  }

  if (isDeepAttenuationWarning) {
    const intensity = Number(Math.max(0.74, Math.min(1, 0.64 + ratio * 0.36)).toFixed(3));
    const safeSec = Math.max(0.2, Number(warnBlinkPeriodSec) || 0.5);
    const safeCss = warnBlinkPeriodCss || `${safeSec}s`;
    const minScale = 0.86;
    const peakScale = Number((1.42 + intensity * 0.32).toFixed(2));
    const minOpacity = 0.32;
    const peakOpacity = Number(Math.min(1, 0.8 + intensity * 0.2).toFixed(2));
    const radialGradientCss =
      'radial-gradient(circle, rgba(255, 241, 242, 0.9) 0%, rgba(255, 77, 109, 0.78) 32%, rgba(225, 29, 72, 0.36) 64%, rgba(225, 29, 72, 0) 100%)';

    return {
      burstTier: 'deep-warning-burst',
      isActive: true,
      isPulsating: !prefersReducedMotion,
      intensity,
      pulseDurationSec: prefersReducedMotion ? 0 : safeSec,
      pulseDurationCss: prefersReducedMotion ? '0s' : safeCss,
      keyframeName: COUNCIL_LIMITER_WARN_LED_AURA_PULSE_KEYFRAME,
      minScale,
      peakScale,
      minOpacity,
      peakOpacity,
      radialGradientCss,
      cssVars: {
        '--gr-warn-aura-duration': prefersReducedMotion ? '0s' : safeCss,
        '--gr-warn-aura-scale-min': String(minScale),
        '--gr-warn-aura-scale-peak': String(peakScale),
        '--gr-warn-aura-opacity-min': String(minOpacity),
        '--gr-warn-aura-opacity-peak': String(peakOpacity),
      },
    };
  }

  // Active attenuation burst below the -12 dBFS warning threshold: warm amber-to-coral radial glow
  const isHeavy = meterState === 'heavy-attenuation';
  const intensity = Number(
    Math.max(0.28, Math.min(0.84, 0.24 + ratio * 0.72)).toFixed(3)
  );
  const pulseDurationSec = Number(
    Math.max(0.56, Math.min(0.96, 0.96 - intensity * 0.38)).toFixed(2)
  );
  const pulseDurationCss = `${pulseDurationSec}s`;
  const minScale = 0.76;
  const peakScale = Number((1.08 + intensity * 0.34).toFixed(2));
  const minOpacity = Number((0.18 + intensity * 0.14).toFixed(2));
  const peakOpacity = Number(Math.min(0.84, 0.44 + intensity * 0.42).toFixed(2));
  const radialGradientCss = isHeavy
    ? 'radial-gradient(circle, rgba(255, 237, 213, 0.78) 0%, rgba(255, 122, 24, 0.62) 38%, rgba(255, 77, 109, 0.24) 68%, rgba(255, 77, 109, 0) 100%)'
    : 'radial-gradient(circle, rgba(254, 243, 199, 0.74) 0%, rgba(251, 191, 36, 0.56) 40%, rgba(255, 122, 24, 0.2) 70%, rgba(255, 122, 24, 0) 100%)';

  return {
    burstTier: 'attenuation-burst',
    isActive: true,
    isPulsating: !prefersReducedMotion,
    intensity,
    pulseDurationSec: prefersReducedMotion ? 0 : pulseDurationSec,
    pulseDurationCss: prefersReducedMotion ? '0s' : pulseDurationCss,
    keyframeName: COUNCIL_LIMITER_WARN_LED_AURA_PULSE_KEYFRAME,
    minScale,
    peakScale,
    minOpacity,
    peakOpacity,
    radialGradientCss,
    cssVars: {
      '--gr-warn-aura-duration': prefersReducedMotion ? '0s' : pulseDurationCss,
      '--gr-warn-aura-scale-min': String(minScale),
      '--gr-warn-aura-scale-peak': String(peakScale),
      '--gr-warn-aura-opacity-min': String(minOpacity),
      '--gr-warn-aura-opacity-peak': String(peakOpacity),
    },
  };
}

export interface CouncilLimiterGrMeterFrame {
  meterState: CouncilLimiterGrMeterState;
  attenuationRatio: number;
  attenuationPct: number;
  peakHoldRatio: number;
  peakHoldPct: number;
  attenuationDb: number;
  peakHoldDb: number;
  attenuationReadoutValue: string;
  attenuationReadoutUnit: string;
  attenuationReadoutLabel: string;
  readoutTone: CouncilLimiterGrReadoutTone;
  readoutColorHex: string;
  warningThresholdDb: number;
  warningMarkPct: number;
  isDeepAttenuationWarning: boolean;
  warningLedColorHex: string;
  warnBlinkMode: CouncilLimiterWarnBlinkMode;
  warnBlinkHz: number;
  warnBlinkPeriodSec: number;
  warnBlinkPeriodCss: string;
  warnBlinkWaveform: 'sine';
  warnBlinkKeyframeName: string;
  warnLedAura: CouncilLimiterWarnLedAuraSpec;
  litSegments: number;
  isAttenuating: boolean;
  fillGradientCss: string;
  glowColorCss: string;
  peakPipColorHex: string;
}

/**
 * Formats a limiter gain-reduction attenuation depth strictly as a compact
 * negative dBFS numerical readout (e.g. "-0.0 dBFS", "-4.2 dBFS", "-17.1 dBFS").
 */
export function formatCouncilLimiterGrAttenuationDbfs(attenuationDb: number): {
  value: string;
  unit: string;
  label: string;
} {
  const safeNum = Number(attenuationDb);
  const mag = Number.isFinite(safeNum) ? Math.abs(safeNum) : 0;
  const clampedMag = Math.min(99.9, mag);
  const value = `-${clampedMag.toFixed(1)}`;
  const unit = 'dBFS';
  return {
    value,
    unit,
    label: `${value} ${unit}`,
  };
}

/**
 * Maps live limiter peak-detector ballistics and static soft-clip gain reduction
 * into normalized right-to-left attenuation meter geometry (0..-18 dBFS full scale),
 * discrete segment count, 300ms peak-hold needle position, -12 dBFS deep-attenuation
 * warning LED state with selectable 1Hz/2Hz/4Hz blink cadence, compact negative dBFS
 * readout, and thermal glow styling.
 */
export function resolveCouncilLimiterGrMeterFrame(params: {
  ledFrame: Pick<
    CouncilLimiterGrLedFrame,
    'ledMode' | 'isLit' | 'exceedsCeiling' | 'grDepth' | 'peakHoldDepth' | 'instantGrDb'
  >;
  limiterState: Pick<
    CouncilSoftClipLimiterState,
    'isEnabled' | 'mode' | 'gainReductionDb'
  >;
  maxScaleDb?: number;
  warningThresholdDb?: number;
  warnBlinkMode?: CouncilLimiterWarnBlinkMode;
  prefersReducedMotion?: boolean;
}): CouncilLimiterGrMeterFrame {
  const maxScaleDb = Math.max(
    1,
    Number(params.maxScaleDb) || COUNCIL_LIMITER_GR_METER_MAX_DB
  );
  const warningThresholdDb = -Math.abs(
    Number(params.warningThresholdDb) || COUNCIL_LIMITER_GR_WARNING_THRESHOLD_DB
  );
  const warningMagnitudeDb = Math.abs(warningThresholdDb);
  const warningMarkPct = Number(
    Math.min(100, Math.max(0, (warningMagnitudeDb / maxScaleDb) * 100)).toFixed(1)
  );
  const blinkSpec = resolveCouncilLimiterWarnBlinkSpec(
    params.warnBlinkMode ?? DEFAULT_COUNCIL_LIMITER_WARN_BLINK_MODE
  );
  const prefersReducedMotion = Boolean(params.prefersReducedMotion);
  const { ledFrame, limiterState } = params;
  const zeroReadout = formatCouncilLimiterGrAttenuationDbfs(0);

  if (limiterState.mode === 'muted' || ledFrame.ledMode === 'off') {
    const warnLedAura = resolveCouncilLimiterWarnLedAuraSpec({
      meterState: 'muted',
      attenuationRatio: 0,
      isDeepAttenuationWarning: false,
      warnBlinkPeriodSec: blinkSpec.periodSec,
      warnBlinkPeriodCss: blinkSpec.periodCss,
      prefersReducedMotion,
    });
    return {
      meterState: 'muted',
      attenuationRatio: 0,
      attenuationPct: 0,
      peakHoldRatio: 0,
      peakHoldPct: 0,
      attenuationDb: 0,
      peakHoldDb: 0,
      attenuationReadoutValue: zeroReadout.value,
      attenuationReadoutUnit: zeroReadout.unit,
      attenuationReadoutLabel: zeroReadout.label,
      readoutTone: 'muted',
      readoutColorHex: '#64748B',
      warningThresholdDb,
      warningMarkPct,
      isDeepAttenuationWarning: false,
      warningLedColorHex: '#64748B',
      warnBlinkMode: blinkSpec.mode,
      warnBlinkHz: blinkSpec.frequencyHz,
      warnBlinkPeriodSec: blinkSpec.periodSec,
      warnBlinkPeriodCss: blinkSpec.periodCss,
      warnBlinkWaveform: blinkSpec.waveform,
      warnBlinkKeyframeName: blinkSpec.keyframeName,
      warnLedAura,
      litSegments: 0,
      isAttenuating: false,
      fillGradientCss: 'none',
      glowColorCss: 'none',
      peakPipColorHex: '#94A3B8',
    };
  }

  // Bypassed limiter with live peaks exceeding ceiling -> crimson overload warning bar
  if (!limiterState.isEnabled) {
    if (
      ledFrame.ledMode === 'clip-overload' ||
      ledFrame.exceedsCeiling ||
      limiterState.mode === 'clip-risk'
    ) {
      const overloadRatio = Number(
        Math.max(
          0.22,
          Math.min(1, Math.max(ledFrame.grDepth, ledFrame.peakHoldDepth, 0.28))
        ).toFixed(3)
      );
      const peakRatio = Number(
        Math.max(overloadRatio, Math.min(1, ledFrame.peakHoldDepth)).toFixed(3)
      );
      const litSegments = Math.max(
        1,
        Math.min(
          COUNCIL_LIMITER_GR_METER_SEGMENTS,
          Math.round(overloadRatio * COUNCIL_LIMITER_GR_METER_SEGMENTS)
        )
      );
      const warnLedAura = resolveCouncilLimiterWarnLedAuraSpec({
        meterState: 'clip-bypass',
        attenuationRatio: overloadRatio,
        isDeepAttenuationWarning: false,
        warnBlinkPeriodSec: blinkSpec.periodSec,
        warnBlinkPeriodCss: blinkSpec.periodCss,
        prefersReducedMotion,
      });
      return {
        meterState: 'clip-bypass',
        attenuationRatio: overloadRatio,
        attenuationPct: Math.round(overloadRatio * 100),
        peakHoldRatio: peakRatio,
        peakHoldPct: Math.round(peakRatio * 100),
        attenuationDb: 0,
        peakHoldDb: 0,
        attenuationReadoutValue: zeroReadout.value,
        attenuationReadoutUnit: zeroReadout.unit,
        attenuationReadoutLabel: zeroReadout.label,
        readoutTone: 'clip-bypass',
        readoutColorHex: '#FDA4AF',
        warningThresholdDb,
        warningMarkPct,
        isDeepAttenuationWarning: false,
        warningLedColorHex: '#64748B',
        warnBlinkMode: blinkSpec.mode,
        warnBlinkHz: blinkSpec.frequencyHz,
        warnBlinkPeriodSec: blinkSpec.periodSec,
        warnBlinkPeriodCss: blinkSpec.periodCss,
        warnBlinkWaveform: blinkSpec.waveform,
        warnBlinkKeyframeName: blinkSpec.keyframeName,
        warnLedAura,
        litSegments,
        isAttenuating: true,
        fillGradientCss:
          'linear-gradient(270deg, #FB7185 0%, #FF2E55 60%, #FFE4E8 100%)',
        glowColorCss: '0 0 6px rgba(255, 46, 85, 0.85)',
        peakPipColorHex: '#FFE4E8',
      };
    }

    const warnLedAura = resolveCouncilLimiterWarnLedAuraSpec({
      meterState: 'muted',
      attenuationRatio: 0,
      isDeepAttenuationWarning: false,
      warnBlinkPeriodSec: blinkSpec.periodSec,
      warnBlinkPeriodCss: blinkSpec.periodCss,
      prefersReducedMotion,
    });
    return {
      meterState: 'muted',
      attenuationRatio: 0,
      attenuationPct: 0,
      peakHoldRatio: 0,
      peakHoldPct: 0,
      attenuationDb: 0,
      peakHoldDb: 0,
      attenuationReadoutValue: zeroReadout.value,
      attenuationReadoutUnit: zeroReadout.unit,
      attenuationReadoutLabel: zeroReadout.label,
      readoutTone: 'muted',
      readoutColorHex: '#64748B',
      warningThresholdDb,
      warningMarkPct,
      isDeepAttenuationWarning: false,
      warningLedColorHex: '#64748B',
      warnBlinkMode: blinkSpec.mode,
      warnBlinkHz: blinkSpec.frequencyHz,
      warnBlinkPeriodSec: blinkSpec.periodSec,
      warnBlinkPeriodCss: blinkSpec.periodCss,
      warnBlinkWaveform: blinkSpec.waveform,
      warnBlinkKeyframeName: blinkSpec.keyframeName,
      warnLedAura,
      litSegments: 0,
      isAttenuating: false,
      fillGradientCss: 'none',
      glowColorCss: 'none',
      peakPipColorHex: '#94A3B8',
    };
  }

  // Active limiter: combine static soft-clip GR with dynamic real-time transient GR
  const staticGrMag = Math.max(0, -Number(limiterState.gainReductionDb || 0));
  const liveGrMag = Math.max(0, -Number(ledFrame.instantGrDb || 0));
  const combinedInstantDb = Math.min(
    maxScaleDb,
    staticGrMag + Math.max(0, ledFrame.grDepth) * 12.2
  );
  const combinedPeakDb = Math.min(
    maxScaleDb,
    Math.max(
      combinedInstantDb,
      liveGrMag,
      staticGrMag + Math.max(0, ledFrame.peakHoldDepth) * 12.2
    )
  );

  const isAttenuating =
    combinedInstantDb >= 0.04 ||
    combinedPeakDb >= 0.12 ||
    ledFrame.ledMode === 'gr-active';

  if (!isAttenuating) {
    const warnLedAura = resolveCouncilLimiterWarnLedAuraSpec({
      meterState: 'idle',
      attenuationRatio: 0,
      isDeepAttenuationWarning: false,
      warnBlinkPeriodSec: blinkSpec.periodSec,
      warnBlinkPeriodCss: blinkSpec.periodCss,
      prefersReducedMotion,
    });
    return {
      meterState: 'idle',
      attenuationRatio: 0,
      attenuationPct: 0,
      peakHoldRatio: 0,
      peakHoldPct: 0,
      attenuationDb: 0,
      peakHoldDb: 0,
      attenuationReadoutValue: zeroReadout.value,
      attenuationReadoutUnit: zeroReadout.unit,
      attenuationReadoutLabel: zeroReadout.label,
      readoutTone: 'idle',
      readoutColorHex: '#94A3B8',
      warningThresholdDb,
      warningMarkPct,
      isDeepAttenuationWarning: false,
      warningLedColorHex: '#64748B',
      warnBlinkMode: blinkSpec.mode,
      warnBlinkHz: blinkSpec.frequencyHz,
      warnBlinkPeriodSec: blinkSpec.periodSec,
      warnBlinkPeriodCss: blinkSpec.periodCss,
      warnBlinkWaveform: blinkSpec.waveform,
      warnBlinkKeyframeName: blinkSpec.keyframeName,
      warnLedAura,
      litSegments: 0,
      isAttenuating: false,
      fillGradientCss: 'none',
      glowColorCss: 'none',
      peakPipColorHex: '#34D399',
    };
  }

  const attenuationRatio = Number(
    Math.max(0.08, Math.min(1, combinedInstantDb / maxScaleDb)).toFixed(3)
  );
  const peakHoldRatio = Number(
    Math.max(attenuationRatio, Math.min(1, combinedPeakDb / maxScaleDb)).toFixed(3)
  );
  const attenuationPct = Math.round(attenuationRatio * 100);
  const peakHoldPct = Math.round(peakHoldRatio * 100);
  const attenuationDb = Number((-combinedInstantDb).toFixed(2));
  const peakHoldDb = Number((-combinedPeakDb).toFixed(2));
  const readout = formatCouncilLimiterGrAttenuationDbfs(attenuationDb);
  const litSegments = Math.max(
    1,
    Math.min(
      COUNCIL_LIMITER_GR_METER_SEGMENTS,
      Math.round(attenuationRatio * COUNCIL_LIMITER_GR_METER_SEGMENTS)
    )
  );

  const isDeepAttenuationWarning =
    combinedInstantDb > warningMagnitudeDb || combinedPeakDb > warningMagnitudeDb;
  const isHeavy =
    isDeepAttenuationWarning || attenuationRatio >= 0.48 || combinedInstantDb >= 7.5;
  const meterState: CouncilLimiterGrMeterState = isHeavy
    ? 'heavy-attenuation'
    : 'attenuating';
  const warnLedAura = resolveCouncilLimiterWarnLedAuraSpec({
    meterState,
    attenuationRatio,
    isDeepAttenuationWarning,
    warnBlinkPeriodSec: blinkSpec.periodSec,
    warnBlinkPeriodCss: blinkSpec.periodCss,
    prefersReducedMotion,
  });
  const readoutTone: CouncilLimiterGrReadoutTone = isDeepAttenuationWarning
    ? 'warning-12db'
    : isHeavy
      ? 'heavy'
      : 'attenuating';
  const readoutColorHex = isDeepAttenuationWarning
    ? '#FFE4E8'
    : isHeavy
      ? '#FDBA74'
      : '#FDE68A';

  return {
    meterState,
    attenuationRatio,
    attenuationPct,
    peakHoldRatio,
    peakHoldPct,
    attenuationDb,
    peakHoldDb,
    attenuationReadoutValue: readout.value,
    attenuationReadoutUnit: readout.unit,
    attenuationReadoutLabel: readout.label,
    readoutTone,
    readoutColorHex,
    warningThresholdDb,
    warningMarkPct,
    isDeepAttenuationWarning,
    warningLedColorHex: isDeepAttenuationWarning ? '#FF4D6D' : '#64748B',
    warnBlinkMode: blinkSpec.mode,
    warnBlinkHz: blinkSpec.frequencyHz,
    warnBlinkPeriodSec: blinkSpec.periodSec,
    warnBlinkPeriodCss: blinkSpec.periodCss,
    warnBlinkWaveform: blinkSpec.waveform,
    warnBlinkKeyframeName: blinkSpec.keyframeName,
    warnLedAura,
    litSegments,
    isAttenuating: true,
    fillGradientCss: isDeepAttenuationWarning
      ? 'linear-gradient(270deg, #34D399 0%, #FBBF24 34%, #FF7A18 66%, #FF3B5C 100%)'
      : isHeavy
        ? 'linear-gradient(270deg, #34D399 0%, #FBBF24 42%, #FF7A18 82%, #FF4D6D 100%)'
        : 'linear-gradient(270deg, #34D399 0%, #FBBF24 58%, #FF7A18 100%)',
    glowColorCss: isDeepAttenuationWarning
      ? '0 0 6px rgba(255, 77, 109, 0.85)'
      : isHeavy
        ? '0 0 6px rgba(255, 107, 43, 0.82)'
        : '0 0 5px rgba(251, 191, 36, 0.72)',
    peakPipColorHex: isDeepAttenuationWarning
      ? '#FFE4E8'
      : isHeavy
        ? '#FFF7ED'
        : '#FEF3C7',
  };
}










