import React, { useId } from 'react';
import {
  resolveCouncilMuteAudioLevelMeterRing,
  type CouncilTelemetryMasterVolumeState,
} from '../utils/councilPersonaSlaPulse';

export interface CouncilMuteAudioLevelMeterRingProps {
  personaId: string;
  volumeState: CouncilTelemetryMasterVolumeState;
  severity: 'nominal' | 'warning' | 'critical';
  isHovered: boolean;
  isFocused: boolean;
  isToggling: boolean;
  prefersReducedMotion: boolean;
}

/**
 * Interactive circular glowing SVG audio level meter ring that wraps the
 * SLA breach inline mute toggle button inside `[data-testid^="council-3d-hud-pill-"]`.
 * Dynamically sweeps clockwise from 12 o'clock to track master gain (0%–100%),
 * shifts spectral color/bloom across gain tiers, renders a luminous peak beacon
 * dot at the arc tip, and reacts to hover/focus/toggle gestures.
 */
export function CouncilMuteAudioLevelMeterRing({
  personaId,
  volumeState,
  severity,
  isHovered,
  isFocused,
  isToggling,
  prefersReducedMotion,
}: CouncilMuteAudioLevelMeterRingProps) {
  const rawUid = useId();
  const safeUid = rawUid.replace(/[^a-zA-Z0-9_-]/g, '');
  const gradId = `council-mute-meter-grad-${safeUid}`;

  const ring = resolveCouncilMuteAudioLevelMeterRing({
    volumeState,
    severity,
    isHovered,
    isFocused,
    isToggling,
    prefersReducedMotion,
  });

  const transitionClass = prefersReducedMotion
    ? 'transition-none'
    : 'transition-all duration-200 ease-out';

  return (
    <span
      aria-hidden="true"
      data-testid={`council-3d-hud-sla-mute-meter-ring-${personaId}`}
      data-meter-ring-pct={ring.volumePct}
      data-meter-ring-profile={ring.glowProfile}
      data-meter-ring-active={String(ring.isActive)}
      data-meter-ring-animated={String(ring.isAnimated)}
      data-meter-ring-interactive={ring.interactionState}
      data-meter-ring-glow-blur-px={ring.glowBlurPx}
      data-meter-ring-glow-alpha={ring.glowAlpha}
      data-meter-ring-dashoffset={ring.strokeDashoffset}
      style={{
        ...(ring.cssVars as React.CSSProperties),
        transform: `scale(${ring.ringScale})`,
      }}
      className={`council-sla-mute-meter-ring pointer-events-none absolute -inset-[3px] flex items-center justify-center rounded-full ${
        ring.isActive
          ? ring.isAnimated
            ? 'council-sla-mute-meter-ring-active council-sla-mute-meter-ring-animated'
            : 'council-sla-mute-meter-ring-active'
          : 'council-sla-mute-meter-ring-muted'
      } ${transitionClass}`}
    >
      <svg
        viewBox="0 0 24 24"
        className="w-full h-full overflow-visible"
        focusable="false"
      >
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={ring.strokeStartHex} />
            <stop offset="55%" stopColor={ring.strokeMidHex} />
            <stop offset="100%" stopColor={ring.strokeEndHex} />
          </linearGradient>
        </defs>
        {/* Recessed dark track well */}
        <circle
          cx="12"
          cy="12"
          r={ring.radius}
          fill="none"
          stroke="rgba(7, 3, 15, 0.92)"
          strokeWidth={2.5}
        />
        <circle
          cx="12"
          cy="12"
          r={ring.radius}
          fill="none"
          stroke={
            ring.isActive
              ? 'rgba(255, 255, 255, 0.22)'
              : 'rgba(148, 163, 184, 0.28)'
          }
          strokeWidth={1.1}
        />
        {/* Dynamic gain-tracking glowing level arc */}
        <circle
          data-testid={`council-3d-hud-sla-mute-meter-arc-${personaId}`}
          cx="12"
          cy="12"
          r={ring.radius}
          fill="none"
          stroke={`url(#${gradId})`}
          strokeWidth={ring.strokeWidth}
          strokeLinecap="round"
          strokeDasharray={ring.circumference}
          strokeDashoffset={ring.strokeDashoffset}
          transform="rotate(-90 12 12)"
          className={`council-sla-mute-meter-arc ${
            prefersReducedMotion
              ? 'transition-none'
              : 'transition-[stroke-dashoffset,stroke-width] duration-150 ease-out'
          }`}
        />
        {/* Luminous leading-edge peak beacon dot */}
        {ring.showPeakDot && (
          <circle
            data-testid={`council-3d-hud-sla-mute-meter-beacon-${personaId}`}
            cx={ring.peakDotX}
            cy={ring.peakDotY}
            r={isHovered || isToggling ? 1.8 : 1.45}
            fill="#FFFFFF"
            stroke={`rgba(${ring.glowRgb}, 0.95)`}
            strokeWidth={0.75}
            className={
              prefersReducedMotion
                ? 'transition-none'
                : 'transition-[cx,cy,r] duration-150 ease-out'
            }
          />
        )}
      </svg>
    </span>
  );
}
