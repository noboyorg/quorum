import React, { useCallback, useEffect, useRef } from 'react';
import { motion, useMotionValue, useSpring, type HTMLMotionProps } from 'framer-motion';
import {
  COUNCIL_PILL_3D_TILT_SPEC,
  computePointerRatioFromRect,
  evaluateCouncilPill3DTilt,
} from '../utils/councilPillTiltElevation';

export interface CouncilHudPill3DTiltCardProps
  extends Omit<HTMLMotionProps<'div'>, 'style'> {
  personaId: string;
  accentGlowRgba?: string;
  prefersReducedMotion?: boolean;
  style?: React.CSSProperties;
  children?: React.ReactNode;
}

/**
 * Renders the `[data-testid^="council-3d-hud-pill-"]` card with GPU-accelerated,
 * spring-smoothed 3D cursor tilt, directional floating elevation shadow, and a
 * subtle cursor-tracking specular sheen—all updated via Framer Motion values
 * and DOM CSS variables so pointer movement causes zero React re-renders.
 */
export function CouncilHudPill3DTiltCard({
  personaId,
  accentGlowRgba = 'rgba(168, 85, 247, 0.24)',
  prefersReducedMotion = false,
  className = '',
  style,
  onMouseEnter,
  onMouseMove,
  onMouseLeave,
  onFocus,
  onBlur,
  children,
  ...restProps
}: CouncilHudPill3DTiltCardProps) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const rawRotateX = useMotionValue(0);
  const rawRotateY = useMotionValue(0);

  const springRotateX = useSpring(rawRotateX, COUNCIL_PILL_3D_TILT_SPEC.spring);
  const springRotateY = useSpring(rawRotateY, COUNCIL_PILL_3D_TILT_SPEC.spring);

  const applyTiltVisualVars = useCallback(
    (
      el: HTMLDivElement | null,
      state: ReturnType<typeof evaluateCouncilPill3DTilt>
    ) => {
      if (!el) return;
      el.setAttribute('data-tilt-active', String(state.isActive));
      el.setAttribute('data-tilt-elevated', String(state.isElevated));
      el.setAttribute('data-tilt-rx', String(state.rotateXDeg));
      el.setAttribute('data-tilt-ry', String(state.rotateYDeg));

      if (state.isElevated) {
        el.style.setProperty('--pill-elev-shadow', state.elevationBoxShadow);
        el.style.setProperty('--pill-elev-x', `${state.shadowOffsetXPx}px`);
        el.style.setProperty('--pill-elev-y', `${state.shadowOffsetYPx}px`);
        el.style.setProperty('--pill-glare-x', `${state.glareXPercent}%`);
        el.style.setProperty('--pill-glare-y', `${state.glareYPercent}%`);
        el.style.setProperty('--pill-glare-opacity', String(state.glareOpacity));
      } else {
        el.style.removeProperty('--pill-elev-shadow');
        el.style.removeProperty('--pill-elev-x');
        el.style.removeProperty('--pill-elev-y');
        el.style.removeProperty('--pill-glare-x');
        el.style.removeProperty('--pill-glare-y');
        el.style.setProperty('--pill-glare-opacity', '0');
      }
    },
    []
  );

  const resetTilt = useCallback(() => {
    rawRotateX.set(0);
    rawRotateY.set(0);
    applyTiltVisualVars(
      cardRef.current,
      evaluateCouncilPill3DTilt({
        isHovered: false,
        accentGlowRgba,
        prefersReducedMotion,
      })
    );
  }, [accentGlowRgba, applyTiltVisualVars, prefersReducedMotion, rawRotateX, rawRotateY]);

  useEffect(() => {
    if (prefersReducedMotion) {
      rawRotateX.set(0);
      rawRotateY.set(0);
    }
  }, [prefersReducedMotion, rawRotateX, rawRotateY]);

  const handlePointerTilt = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      const el = cardRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const { pointerXRatio, pointerYRatio } = computePointerRatioFromRect({
        clientX: e.clientX,
        clientY: e.clientY,
        rect,
      });
      const state = evaluateCouncilPill3DTilt({
        isHovered: true,
        pointerXRatio,
        pointerYRatio,
        accentGlowRgba,
        prefersReducedMotion,
      });
      rawRotateX.set(state.rotateXDeg);
      rawRotateY.set(state.rotateYDeg);
      applyTiltVisualVars(el, state);
    },
    [accentGlowRgba, applyTiltVisualVars, prefersReducedMotion, rawRotateX, rawRotateY]
  );

  const handleMouseEnter = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      handlePointerTilt(e);
      onMouseEnter?.(e);
    },
    [handlePointerTilt, onMouseEnter]
  );

  const handleMouseMove = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      handlePointerTilt(e);
      onMouseMove?.(e);
    },
    [handlePointerTilt, onMouseMove]
  );

  const handleMouseLeave = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      resetTilt();
      onMouseLeave?.(e);
    },
    [onMouseLeave, resetTilt]
  );

  const handleFocus = useCallback(
    (e: React.FocusEvent<HTMLDivElement>) => {
      const state = evaluateCouncilPill3DTilt({
        isHovered: true,
        pointerXRatio: 0.5,
        pointerYRatio: 0.5,
        accentGlowRgba,
        prefersReducedMotion: true,
      });
      applyTiltVisualVars(cardRef.current, state);
      onFocus?.(e);
    },
    [accentGlowRgba, applyTiltVisualVars, onFocus]
  );

  const handleBlur = useCallback(
    (e: React.FocusEvent<HTMLDivElement>) => {
      resetTilt();
      onBlur?.(e);
    },
    [onBlur, resetTilt]
  );

  return (
    <motion.div
      ref={cardRef}
      {...restProps}
      data-tilt-active="false"
      data-tilt-elevated="false"
      data-tilt-rx="0"
      data-tilt-ry="0"
      data-tilt-max-deg={COUNCIL_PILL_3D_TILT_SPEC.maxTiltDeg}
      data-tilt-perspective-px={COUNCIL_PILL_3D_TILT_SPEC.perspectivePx}
      onMouseEnter={handleMouseEnter}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      onFocus={handleFocus}
      onBlur={handleBlur}
      style={{
        ...style,
        transformPerspective: COUNCIL_PILL_3D_TILT_SPEC.perspectivePx,
        rotateX: prefersReducedMotion ? 0 : springRotateX,
        rotateY: prefersReducedMotion ? 0 : springRotateY,
      }}
      className={`council-hud-pill-3d-tilt-card ${className}`}
    >
      <span
        aria-hidden="true"
        data-testid={`council-3d-hud-tilt-glare-${personaId}`}
        className="council-hud-pill-tilt-glare pointer-events-none absolute inset-0 rounded-[4px] overflow-hidden z-[5]"
      />
      {children}
    </motion.div>
  );
}
