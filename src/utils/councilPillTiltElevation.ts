export interface CouncilPill3DTiltSpec {
  readonly perspectivePx: number;
  readonly maxTiltDeg: number;
  readonly elevationBaseOffsetYPx: number;
  readonly elevationDynamicShiftPx: number;
  readonly elevationShadowBlurPx: number;
  readonly elevationShadowSpreadPx: number;
  readonly glareMaxOpacity: number;
  readonly spring: {
    readonly stiffness: number;
    readonly damping: number;
    readonly mass: number;
  };
}

export const COUNCIL_PILL_3D_TILT_SPEC: CouncilPill3DTiltSpec = {
  perspectivePx: 860,
  maxTiltDeg: 7.5,
  elevationBaseOffsetYPx: 12,
  elevationDynamicShiftPx: 6,
  elevationShadowBlurPx: 26,
  elevationShadowSpreadPx: -4,
  glareMaxOpacity: 0.14,
  spring: {
    stiffness: 260,
    damping: 22,
    mass: 0.55,
  },
} as const;

export interface CouncilPill3DTiltState {
  isActive: boolean;
  isElevated: boolean;
  rotateXDeg: number;
  rotateYDeg: number;
  shadowOffsetXPx: number;
  shadowOffsetYPx: number;
  glareXPercent: number;
  glareYPercent: number;
  glareOpacity: number;
  elevationBoxShadow: string;
  elevationDropShadow: string;
}

/**
 * Maps client pointer coordinates inside an element bounding box into clamped
 * normalized [0, 1] ratios, defaulting safely to center (0.5, 0.5).
 */
export function computePointerRatioFromRect(params: {
  clientX: number;
  clientY: number;
  rect: { left: number; top: number; width: number; height: number };
}): { pointerXRatio: number; pointerYRatio: number } {
  const { clientX, clientY, rect } = params;
  if (
    !rect ||
    !Number.isFinite(rect.width) ||
    !Number.isFinite(rect.height) ||
    rect.width <= 0 ||
    rect.height <= 0
  ) {
    return { pointerXRatio: 0.5, pointerYRatio: 0.5 };
  }

  const rawX = (clientX - rect.left) / rect.width;
  const rawY = (clientY - rect.top) / rect.height;

  return {
    pointerXRatio: Number(Math.max(0, Math.min(1, rawX)).toFixed(4)),
    pointerYRatio: Number(Math.max(0, Math.min(1, rawY)).toFixed(4)),
  };
}

/**
 * Evaluates smooth cursor-tracked 3D tilt angles, directional floating
 * elevation shadows, and subtle glass specular highlight coordinates for
 * `[data-testid^='council-3d-hud-pill-']` on hover.
 */
export function evaluateCouncilPill3DTilt(params: {
  pointerXRatio?: number;
  pointerYRatio?: number;
  isHovered: boolean;
  accentGlowRgba?: string;
  prefersReducedMotion?: boolean;
}): CouncilPill3DTiltState {
  const isHovered = Boolean(params.isHovered);
  const prefersReducedMotion = Boolean(params.prefersReducedMotion);
  const accentGlowRgba =
    params.accentGlowRgba?.trim() || 'rgba(168, 85, 247, 0.24)';

  if (!isHovered) {
    return {
      isActive: false,
      isElevated: false,
      rotateXDeg: 0,
      rotateYDeg: 0,
      shadowOffsetXPx: 0,
      shadowOffsetYPx: 0,
      glareXPercent: 50,
      glareYPercent: 50,
      glareOpacity: 0,
      elevationBoxShadow: 'none',
      elevationDropShadow: 'drop-shadow(0px 0px 0px rgba(0, 0, 0, 0))',
    };
  }

  const clampedX = Math.max(
    0,
    Math.min(1, Number.isFinite(params.pointerXRatio) ? Number(params.pointerXRatio) : 0.5)
  );
  const clampedY = Math.max(
    0,
    Math.min(1, Number.isFinite(params.pointerYRatio) ? Number(params.pointerYRatio) : 0.5)
  );

  // Under prefers-reduced-motion, keep the subtle elevation shadow while suppressing 3D tilt rotation.
  if (prefersReducedMotion) {
    const baseY = COUNCIL_PILL_3D_TILT_SPEC.elevationBaseOffsetYPx;
    return {
      isActive: false,
      isElevated: true,
      rotateXDeg: 0,
      rotateYDeg: 0,
      shadowOffsetXPx: 0,
      shadowOffsetYPx: baseY,
      glareXPercent: 50,
      glareYPercent: 50,
      glareOpacity: 0,
      elevationBoxShadow: `0 4px 10px -2px rgba(4, 2, 12, 0.55), 0px ${baseY}px ${COUNCIL_PILL_3D_TILT_SPEC.elevationShadowBlurPx}px ${COUNCIL_PILL_3D_TILT_SPEC.elevationShadowSpreadPx}px rgba(3, 1, 10, 0.72), 0 0 18px -2px ${accentGlowRgba}`,
      elevationDropShadow: `drop-shadow(0px ${baseY}px 16px rgba(3, 1, 12, 0.68))`,
    };
  }

  const {
    maxTiltDeg,
    elevationBaseOffsetYPx,
    elevationDynamicShiftPx,
    elevationShadowBlurPx,
    elevationShadowSpreadPx,
    glareMaxOpacity,
  } = COUNCIL_PILL_3D_TILT_SPEC;

  // Natural physical card tilt: hovering top lifts bottom toward viewer (+rotateX),
  // hovering right angles right side smoothly (+rotateY).
  const rotateXDeg = Number(((0.5 - clampedY) * 2 * maxTiltDeg).toFixed(2));
  const rotateYDeg = Number(((clampedX - 0.5) * 2 * maxTiltDeg).toFixed(2));

  // Cast shadow shifts subtly opposite the cursor position for grounded depth.
  const shadowOffsetXPx = Number(
    ((0.5 - clampedX) * 2 * elevationDynamicShiftPx).toFixed(1)
  );
  const shadowOffsetYPx = Number(
    (elevationBaseOffsetYPx + (0.5 - clampedY) * 3.5).toFixed(1)
  );

  const glareXPercent = Number((clampedX * 100).toFixed(1));
  const glareYPercent = Number((clampedY * 100).toFixed(1));

  // Slightly increase specular sheen toward edges for tactile 3D light catch
  const radialDistance = Math.min(
    1,
    Math.hypot(clampedX - 0.5, clampedY - 0.5) * 1.414
  );
  const glareOpacity = Number(
    (glareMaxOpacity * (0.58 + 0.42 * radialDistance)).toFixed(3)
  );

  const elevationBoxShadow = [
    `0 4px 10px -2px rgba(4, 2, 12, 0.55)`,
    `${shadowOffsetXPx}px ${shadowOffsetYPx}px ${elevationShadowBlurPx}px ${elevationShadowSpreadPx}px rgba(3, 1, 10, 0.74)`,
    `0 0 18px -2px ${accentGlowRgba}`,
  ].join(', ');

  const elevationDropShadow = `drop-shadow(${shadowOffsetXPx}px ${shadowOffsetYPx}px 16px rgba(3, 1, 12, 0.68))`;

  return {
    isActive: true,
    isElevated: true,
    rotateXDeg,
    rotateYDeg,
    shadowOffsetXPx,
    shadowOffsetYPx,
    glareXPercent,
    glareYPercent,
    glareOpacity,
    elevationBoxShadow,
    elevationDropShadow,
  };
}
