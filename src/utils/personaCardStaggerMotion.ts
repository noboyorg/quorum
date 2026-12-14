import type { Variants } from 'framer-motion';
import type {
  CouncilHudSortMode,
  CouncilHudStatusFilterState,
  CouncilHudViewLayout,
} from '../simulation/engine';

export const FLAT_GRID_PERSONA_STAGGER_SPEC = {
  durationSec: 0.2,
  staggerChildrenSec: 0.032,
  delayChildrenSec: 0.015,
  maxStaggerDelaySec: 0.192,
  initialY: 10,
  initialScale: 0.975,
  exitY: -6,
  exitScale: 0.96,
  ease: [0.16, 1, 0.3, 1] as const,
} as const;

export interface FlatGridTransitionSignatureInput {
  viewLayout: CouncilHudViewLayout;
  filterState?: CouncilHudStatusFilterState;
  nameQuery?: string;
  modelFilter?: string;
  sortMode?: CouncilHudSortMode;
}

/**
 * Computes a stable transition signature for the flat persona grid.
 * Driven strictly by user-controlled filter, sort, and model-group layout
 * state so toggling filters or switching to flat layout replays the subtle
 * staggered entrance while live 1-second telemetry ticks never flicker or
 * remount the grid.
 */
export function buildFlatGridTransitionSignature(
  input: FlatGridTransitionSignatureInput
): string {
  const layout = input.viewLayout || 'flat';
  const hideThrottled = Boolean(input.filterState?.hideThrottled) ? '1' : '0';
  const hideError = Boolean(input.filterState?.hideError) ? '1' : '0';
  const query = String(input.nameQuery ?? input.filterState?.nameQuery ?? '')
    .trim()
    .toLowerCase();
  const modelFilter = String(input.modelFilter ?? 'ALL').trim().toLowerCase();
  const sortMode = input.sortMode || 'rank';

  return [
    layout,
    `t:${hideThrottled}`,
    `e:${hideError}`,
    `q:${query}`,
    `m:${modelFilter}`,
    `s:${sortMode}`,
  ].join('|');
}

/**
 * Returns the capped per-card entrance stagger delay in seconds.
 * Collapses to 0 when reduced motion is preferred.
 */
export function resolveFlatGridCardStaggerDelay(
  index: number,
  prefersReducedMotion = false
): number {
  if (prefersReducedMotion) return 0;
  const safeIndex = Math.max(0, Math.floor(Number.isFinite(index) ? index : 0));
  const raw =
    FLAT_GRID_PERSONA_STAGGER_SPEC.delayChildrenSec +
    safeIndex * FLAT_GRID_PERSONA_STAGGER_SPEC.staggerChildrenSec;
  return Number(
    Math.min(FLAT_GRID_PERSONA_STAGGER_SPEC.maxStaggerDelaySec, raw).toFixed(3)
  );
}

/**
 * Parent container Framer Motion variants for orchestrating staggered entrance
 * across persona cards in the flat grid view.
 */
export function buildFlatGridContainerVariants(
  prefersReducedMotion = false
): Variants {
  if (prefersReducedMotion) {
    return {
      hidden: { opacity: 0.98 },
      visible: {
        opacity: 1,
        transition: {
          duration: 0.01,
          staggerChildren: 0,
          delayChildren: 0,
        },
      },
      exit: {
        opacity: 0,
        transition: { duration: 0.01 },
      },
    };
  }

  return {
    hidden: { opacity: 0.99 },
    visible: {
      opacity: 1,
      transition: {
        when: 'beforeChildren',
        staggerChildren: FLAT_GRID_PERSONA_STAGGER_SPEC.staggerChildrenSec,
        delayChildren: FLAT_GRID_PERSONA_STAGGER_SPEC.delayChildrenSec,
      },
    },
    exit: {
      opacity: 0,
      transition: {
        duration: 0.12,
        ease: FLAT_GRID_PERSONA_STAGGER_SPEC.ease,
      },
    },
  };
}

/**
 * Per-card Framer Motion variants (compositor-only transform + opacity) for
 * persona cards entering the flat grid view.
 */
export function buildFlatGridCardVariants(
  prefersReducedMotion = false
): Variants {
  if (prefersReducedMotion) {
    return {
      hidden: { opacity: 0 },
      visible: {
        opacity: 1,
        transition: { duration: 0.01 },
      },
      exit: {
        opacity: 0,
        transition: { duration: 0.01 },
      },
    };
  }

  return {
    hidden: {
      opacity: 0,
      y: FLAT_GRID_PERSONA_STAGGER_SPEC.initialY,
      scale: FLAT_GRID_PERSONA_STAGGER_SPEC.initialScale,
    },
    visible: {
      opacity: 1,
      y: 0,
      scale: 1,
      transition: {
        duration: FLAT_GRID_PERSONA_STAGGER_SPEC.durationSec,
        ease: FLAT_GRID_PERSONA_STAGGER_SPEC.ease,
      },
    },
    exit: {
      opacity: 0,
      y: FLAT_GRID_PERSONA_STAGGER_SPEC.exitY,
      scale: FLAT_GRID_PERSONA_STAGGER_SPEC.exitScale,
      transition: {
        duration: 0.14,
        ease: FLAT_GRID_PERSONA_STAGGER_SPEC.ease,
      },
    },
  };
}
