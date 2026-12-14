import React from 'react';
import {
  resolveCouncilMuteStatusRing,
  type CouncilTelemetryMasterVolumeState,
} from '../utils/councilPersonaSlaPulse';

export interface CouncilMuteStatusRingProps {
  personaId: string;
  volumeState: CouncilTelemetryMasterVolumeState;
  isHovered: boolean;
  isFocused: boolean;
  isToggling: boolean;
  prefersReducedMotion: boolean;
}

/**
 * Animated 360-degree glowing status ring wrapping the SLA breach audio mute
 * toggle inside `[data-testid^="council-3d-hud-pill-"]`. Smoothly changes color,
 * orbital energy speed, and neon halo intensity based on the active master gain
 * zone (muted slate, low emerald, nominal cyan, high amber-gold, peak crimson).
 */
export function CouncilMuteStatusRing({
  personaId,
  volumeState,
  isHovered,
  isFocused,
  isToggling,
  prefersReducedMotion,
}: CouncilMuteStatusRingProps) {
  const status = resolveCouncilMuteStatusRing({
    volumeState,
    isHovered,
    isFocused,
    isToggling,
    prefersReducedMotion,
  });

  return (
    <span
      aria-hidden="true"
      data-testid={`council-3d-hud-sla-mute-status-ring-${personaId}`}
      data-status-ring-zone={status.zone}
      data-status-ring-label={status.statusLabel}
      data-status-ring-hex={status.primaryHex}
      data-status-ring-active={String(status.isActive)}
      data-status-ring-animated={String(status.isAnimated)}
      data-status-ring-glow-blur-px={status.glowBlurPx}
      data-status-ring-spin-s={status.spinDurationSec}
      style={status.cssVars as React.CSSProperties}
      className={`council-sla-mute-status-ring pointer-events-none absolute -inset-[4.5px] rounded-full ${
        status.isActive
          ? status.isAnimated
            ? 'council-sla-mute-status-ring-active council-sla-mute-status-ring-animated'
            : 'council-sla-mute-status-ring-active'
          : 'council-sla-mute-status-ring-muted'
      }`}
    >
      <span
        data-testid={`council-3d-hud-sla-mute-status-halo-${personaId}`}
        className={`council-sla-mute-status-ring-halo pointer-events-none absolute inset-0 rounded-full ${
          status.isAnimated ? 'council-sla-mute-status-ring-halo-animated' : ''
        }`}
      />
      <span
        data-testid={`council-3d-hud-sla-mute-status-orbit-${personaId}`}
        className={`council-sla-mute-status-ring-orbit pointer-events-none absolute inset-0 rounded-full ${
          status.isAnimated ? 'council-sla-mute-status-ring-orbit-animated' : ''
        }`}
      />
    </span>
  );
}
