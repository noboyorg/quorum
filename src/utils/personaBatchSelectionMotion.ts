import type { TargetAndTransition, Transition } from 'framer-motion';

export type PersonaBatchCardSurfaceVariant = 'hud-compact' | 'studio-card';

export interface SpringPhysicsParams {
  readonly stiffness: number;
  readonly damping: number;
  readonly mass: number;
}

export interface PersonaBatchSelectionScaleSpec {
  readonly selectedScale: number;
  readonly unselectedScale: number;
  readonly selectedY: number;
  readonly unselectedY: number;
  readonly tapScale: number;
  readonly checkboxSelectedScale: number;
  readonly selectSpring: SpringPhysicsParams;
  readonly deselectSpring: SpringPhysicsParams;
  readonly checkboxSpring: SpringPhysicsParams;
}

export const PERSONA_BATCH_SELECTION_MOTION_SPECS: Record<
  PersonaBatchCardSurfaceVariant,
  PersonaBatchSelectionScaleSpec
> = {
  'hud-compact': {
    selectedScale: 1.036,
    unselectedScale: 1,
    selectedY: -2,
    unselectedY: 0,
    tapScale: 0.968,
    checkboxSelectedScale: 1.1,
    // Underdamped spring (zeta ~0.445) for a crisp tactile overshoot pop on select
    selectSpring: {
      stiffness: 560,
      damping: 17,
      mass: 0.65,
    },
    // Controlled settle spring (zeta ~0.75) when deselecting
    deselectSpring: {
      stiffness: 460,
      damping: 26,
      mass: 0.65,
    },
    checkboxSpring: {
      stiffness: 620,
      damping: 15,
      mass: 0.55,
    },
  },
  'studio-card': {
    selectedScale: 1.022,
    unselectedScale: 1,
    selectedY: -2.5,
    unselectedY: 0,
    tapScale: 0.982,
    checkboxSelectedScale: 1.1,
    // Underdamped spring (zeta ~0.465) proportional to larger studio cards
    selectSpring: {
      stiffness: 520,
      damping: 18,
      mass: 0.72,
    },
    // Controlled settle spring (zeta ~0.79) when deselecting
    deselectSpring: {
      stiffness: 440,
      damping: 28,
      mass: 0.72,
    },
    checkboxSpring: {
      stiffness: 620,
      damping: 15,
      mass: 0.55,
    },
  },
} as const;

/**
 * Computes the dimensionless damping ratio (zeta) of a damped harmonic spring.
 * Values < 1 are underdamped (bouncy overshoot); 0.40-0.52 yields a crisp,
 * tactile single-overshoot pop without sloppy prolonged oscillation.
 */
export function computeSpringDampingRatio(params: SpringPhysicsParams): number {
  const denom = 2 * Math.sqrt(Math.max(1e-6, params.stiffness * params.mass));
  return Number((params.damping / denom).toFixed(3));
}

export interface ResolvePersonaBatchSelectionMotionInput {
  isSelected: boolean;
  variant: PersonaBatchCardSurfaceVariant;
  prefersReducedMotion?: boolean;
}

export interface PersonaBatchSelectionMotionProps {
  animate: TargetAndTransition;
  whileTap: TargetAndTransition | undefined;
  transition: Transition;
  checkboxAnimate: TargetAndTransition;
  checkboxTransition: Transition;
  targetScale: number;
  targetY: number;
  dampingRatio: number;
  springProfile: 'bouncy' | 'crisp-settle' | 'reduced';
  motionState: 'selected' | 'idle';
  isReducedMotion: boolean;
}

/**
 * Resolves compositor-only Framer Motion bouncy spring scaling props for
 * persona cards selected for a pending batch action.
 *
 * Uses an underdamped zero-delay spring on selection for immediate tactile
 * bounce feedback, a tighter spring on deselection, and collapses cleanly
 * under prefers-reduced-motion.
 */
export function resolvePersonaBatchSelectionMotion(
  input: ResolvePersonaBatchSelectionMotionInput
): PersonaBatchSelectionMotionProps {
  const { isSelected, variant, prefersReducedMotion = false } = input;
  const spec = PERSONA_BATCH_SELECTION_MOTION_SPECS[variant];

  if (prefersReducedMotion) {
    return {
      animate: {
        scale: spec.unselectedScale,
        y: spec.unselectedY,
      },
      whileTap: undefined,
      transition: {
        duration: 0.01,
      },
      checkboxAnimate: {
        scale: 1,
      },
      checkboxTransition: {
        duration: 0.01,
      },
      targetScale: spec.unselectedScale,
      targetY: spec.unselectedY,
      dampingRatio: 1,
      springProfile: 'reduced',
      motionState: isSelected ? 'selected' : 'idle',
      isReducedMotion: true,
    };
  }

  const targetScale = isSelected ? spec.selectedScale : spec.unselectedScale;
  const targetY = isSelected ? spec.selectedY : spec.unselectedY;
  const activeSpring = isSelected ? spec.selectSpring : spec.deselectSpring;
  const dampingRatio = computeSpringDampingRatio(activeSpring);

  return {
    animate: {
      scale: targetScale,
      y: targetY,
    },
    whileTap: {
      scale: spec.tapScale,
    },
    transition: {
      type: 'spring',
      stiffness: activeSpring.stiffness,
      damping: activeSpring.damping,
      mass: activeSpring.mass,
      delay: 0,
    },
    checkboxAnimate: {
      scale: isSelected ? spec.checkboxSelectedScale : 1,
    },
    checkboxTransition: {
      type: 'spring',
      stiffness: spec.checkboxSpring.stiffness,
      damping: spec.checkboxSpring.damping,
      mass: spec.checkboxSpring.mass,
      delay: 0,
    },
    targetScale,
    targetY,
    dampingRatio,
    springProfile: isSelected ? 'bouncy' : 'crisp-settle',
    motionState: isSelected ? 'selected' : 'idle',
    isReducedMotion: false,
  };
}
