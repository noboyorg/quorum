import React from 'react';
import {
  resolveCouncilTelemetryVolumePresets,
  type CouncilTelemetryMasterVolumeState,
} from '../utils/councilPersonaSlaPulse';

export interface CouncilTelemetryVolumePresetsProps {
  personaId: string;
  volumeState: CouncilTelemetryMasterVolumeState;
  severity: 'nominal' | 'warning' | 'critical';
  prefersReducedMotion: boolean;
  onSelectPresetPct: (nextPct: number) => void;
}

/**
 * Compact 25%, 50%, 75%, and 100% quick-preset gain button strip rendered
 * alongside the telemetry master volume slider inside
 * `[data-testid^="council-3d-hud-pill-"]`.
 */
export function CouncilTelemetryVolumePresets({
  personaId,
  volumeState,
  severity,
  prefersReducedMotion,
  onSelectPresetPct,
}: CouncilTelemetryVolumePresetsProps) {
  const presets = resolveCouncilTelemetryVolumePresets({
    personaId,
    volumeState,
  });

  return (
    <div className="council-sla-volume-preset-wrap relative z-10 w-full min-w-0">
      <div
        role="group"
        aria-label={`Quick-preset telemetry gain levels for ${personaId}`}
        data-testid={`council-3d-hud-sla-volume-presets-${personaId}`}
        data-gain-pct={volumeState.effectiveVolumePct}
        data-gain-muted={String(volumeState.isEffectivelyMuted)}
        data-severity={severity}
        className="council-sla-volume-preset-group relative z-10 w-full min-w-0"
        onClick={(e) => e.stopPropagation()}
        onMouseDown={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
      >
      {presets.map((preset) => {
        const isAnimatedPeak =
          preset.isActive &&
          preset.triggersGradientShift &&
          !prefersReducedMotion;

        return (
          <button
            key={preset.pct}
            type="button"
            data-testid={`council-3d-hud-sla-volume-preset-${personaId}-${preset.pct}`}
            data-preset-pct={preset.pct}
            data-preset-zone={preset.zone}
            data-preset-active={String(preset.isActive)}
            data-preset-reached={String(preset.isReached)}
            data-preset-gradient-shift={String(preset.triggersGradientShift)}
            data-severity={severity}
            aria-pressed={preset.isActive}
            aria-label={preset.ariaLabel}
            title={preset.tooltip}
            style={
              {
                '--preset-accent-hex': preset.accentHex,
                '--preset-glow-rgb': preset.glowRgb,
              } as React.CSSProperties
            }
            onMouseDown={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.stopPropagation();
              }
            }}
            onClick={(e) => {
              e.stopPropagation();
              onSelectPresetPct(preset.pct);
            }}
            className={`council-sla-volume-preset-btn relative inline-flex items-center justify-center h-[14px] px-[2px] rounded-[3px] border text-[6.5px] leading-none font-bold font-mono tabular-nums tracking-tight whitespace-nowrap select-none cursor-pointer focus:outline-none focus-visible:ring-1 focus-visible:ring-white/90 [text-shadow:none] ${
              preset.isActive
                ? isAnimatedPeak
                  ? 'council-sla-volume-preset-btn-active council-sla-volume-preset-btn-peak-shift'
                  : 'council-sla-volume-preset-btn-active'
                : preset.isReached
                  ? 'council-sla-volume-preset-btn-reached'
                  : 'council-sla-volume-preset-btn-idle'
            }`}
          >
            {preset.label}
          </button>
        );
      })}
      </div>
    </div>
  );
}
