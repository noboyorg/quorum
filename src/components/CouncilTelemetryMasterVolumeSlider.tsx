import React, { useEffect, useRef, useState } from 'react';
import {
  clampCouncilSoftKneeThresholdPct,
  COUNCIL_SOFT_CLIP_LIMITER_KNEE_PCT,
  COUNCIL_VOLUME_ADJUSTMENT_WAVE_HOLD_MS,
  resolveCouncilVolumeAdjustmentWave,
  resolveCouncilVolumeFillGlowTrack,
  type CouncilTelemetryMasterVolumeState,
} from '../utils/councilPersonaSlaPulse';

export interface CouncilTelemetryMasterVolumeSliderProps {
  personaId: string;
  volumeState: CouncilTelemetryMasterVolumeState;
  severity: 'nominal' | 'warning' | 'critical';
  prefersReducedMotion: boolean;
  isSoftClipLimiterEnabled?: boolean;
  softKneeThresholdPct?: number;
  onChangeVolumePct: (nextPct: number) => void;
}

/**
 * Compact, tactile master audio gain slider rendered inside the SLA breach
 * audio strip of `[data-testid^="council-3d-hud-pill-"]`.
 * Features a gain-reactive animated glowing fill track (ambient outer aura,
 * multi-zone spectral fill, >80% gradient shift, traveling luminous shimmer,
 * hot leading-edge peak cap, and a pulsing neon audio wave when gain is
 * actively adjusted) without interfering with pill selection or 3D tilt hover.
 */
export function CouncilTelemetryMasterVolumeSlider({
  personaId,
  volumeState,
  severity,
  prefersReducedMotion,
  isSoftClipLimiterEnabled = false,
  softKneeThresholdPct = COUNCIL_SOFT_CLIP_LIMITER_KNEE_PCT,
  onChangeVolumePct,
}: CouncilTelemetryMasterVolumeSliderProps) {
  const effectiveKneePct = clampCouncilSoftKneeThresholdPct(
    softKneeThresholdPct,
    COUNCIL_SOFT_CLIP_LIMITER_KNEE_PCT
  );
  const [isDragging, setIsDragging] = useState(false);
  const [adjustmentPulse, setAdjustmentPulse] = useState<{
    active: boolean;
    velocity: number;
    direction: -1 | 0 | 1;
  }>({ active: false, velocity: 0, direction: 0 });

  const prevEffectivePctRef = useRef<number>(volumeState.effectiveVolumePct);
  const prevMutedRef = useRef<boolean>(volumeState.isEffectivelyMuted);
  const adjustTimeoutRef = useRef<number | null>(null);

  const isMuted = volumeState.isEffectivelyMuted;
  const isCritical = severity === 'critical';

  // Trigger a decaying pulsing neon audio wave whenever gain is actively adjusted
  // (via slider drag, keyboard step, scroll wheel nudge, or 25/50/75/100% preset click)
  useEffect(() => {
    const prevPct = prevEffectivePctRef.current;
    const prevMuted = prevMutedRef.current;
    const nextPct = volumeState.effectiveVolumePct;
    const nextMuted = volumeState.isEffectivelyMuted;

    prevEffectivePctRef.current = nextPct;
    prevMutedRef.current = nextMuted;

    if (nextMuted || nextPct <= 0) {
      if (adjustTimeoutRef.current !== null) {
        window.clearTimeout(adjustTimeoutRef.current);
        adjustTimeoutRef.current = null;
      }
      setAdjustmentPulse((cur) =>
        cur.active ? { active: false, velocity: 0, direction: 0 } : cur
      );
      return;
    }

    if (prevPct !== nextPct || (prevMuted && !nextMuted)) {
      const delta = nextPct - prevPct;
      const velocity = Number(
        Math.min(1, 0.36 + Math.abs(delta) / 36).toFixed(3)
      );
      const direction: -1 | 0 | 1 = delta < 0 ? -1 : delta > 0 ? 1 : 1;

      setAdjustmentPulse({ active: true, velocity, direction });

      if (adjustTimeoutRef.current !== null) {
        window.clearTimeout(adjustTimeoutRef.current);
      }
      adjustTimeoutRef.current = window.setTimeout(() => {
        adjustTimeoutRef.current = null;
        setAdjustmentPulse({ active: false, velocity: 0, direction: 0 });
      }, COUNCIL_VOLUME_ADJUSTMENT_WAVE_HOLD_MS);
    }
  }, [volumeState.effectiveVolumePct, volumeState.isEffectivelyMuted]);

  useEffect(() => {
    return () => {
      if (adjustTimeoutRef.current !== null) {
        window.clearTimeout(adjustTimeoutRef.current);
      }
    };
  }, []);

  const fillGlow = resolveCouncilVolumeFillGlowTrack({
    volumeState,
    severity,
    isDragging: isDragging || adjustmentPulse.active,
    prefersReducedMotion,
  });

  const waveSpec = resolveCouncilVolumeAdjustmentWave({
    volumeState,
    severity,
    isDragging,
    isAdjusting: adjustmentPulse.active,
    adjustmentVelocity: adjustmentPulse.velocity,
    adjustmentDirection: adjustmentPulse.direction,
    prefersReducedMotion,
  });

  const mergedCssVars: React.CSSProperties = {
    ...fillGlow.cssVars,
    ...waveSpec.cssVars,
  } as React.CSSProperties;

  const readoutToneClass = isMuted
    ? 'text-slate-300/80'
    : waveSpec.isWaveActive
      ? 'text-white drop-shadow-[0_0_6px_rgba(var(--vol-wave-rgb,34,211,238),0.95)]'
      : fillGlow.isGradientShiftActive
        ? 'text-[#FFF5F8] drop-shadow-[0_0_5px_rgba(255,92,141,0.82)]'
        : isCritical
          ? 'text-[#E0F7FF]'
          : 'text-[#FEF3C7]';

  const fillTransitionClass =
    prefersReducedMotion || isDragging
      ? 'transition-none'
      : 'transition-[width,box-shadow,filter] duration-150 ease-out';

  return (
    <span
      data-testid={`council-3d-hud-sla-volume-control-${personaId}`}
      data-gain-pct={volumeState.effectiveVolumePct}
      data-gain-tier={volumeState.tier}
      data-gain-muted={String(isMuted)}
      data-fill-glow-profile={fillGlow.glowProfile}
      data-gradient-shift-active={String(fillGlow.isGradientShiftActive)}
      data-gradient-shift-animated={String(fillGlow.isGradientShiftAnimated)}
      data-wave-active={String(waveSpec.isWaveActive)}
      data-wave-animated={String(waveSpec.isWaveAnimated)}
      data-wave-zone={waveSpec.gainZone}
      data-wave-intensity={waveSpec.waveIntensity}
      className="council-sla-master-volume-control relative z-10 inline-flex items-center gap-[3px] flex-1 min-w-0"
      onClick={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <span
        data-testid={`council-3d-hud-sla-volume-track-${personaId}`}
        data-fill-glow-profile={fillGlow.glowProfile}
        data-fill-glowing={String(fillGlow.isGlowing)}
        data-fill-animated={String(fillGlow.isAnimated)}
        data-gradient-shift-active={String(fillGlow.isGradientShiftActive)}
        data-gradient-shift-animated={String(fillGlow.isGradientShiftAnimated)}
        data-wave-active={String(waveSpec.isWaveActive)}
        data-wave-animated={String(waveSpec.isWaveAnimated)}
        data-wave-zone={waveSpec.gainZone}
        style={mergedCssVars}
        className="council-sla-volume-track-wrap relative flex-1 min-w-[28px] h-3.5 inline-flex items-center"
      >
        {fillGlow.isGlowing && (
          <span
            aria-hidden="true"
            data-testid={`council-3d-hud-sla-volume-aura-${personaId}`}
            style={{
              width: `${fillGlow.fillPercent}%`,
              backgroundImage: fillGlow.gradientCss,
              backgroundSize: fillGlow.backgroundSizeCss,
            }}
            className={`council-sla-volume-track-aura pointer-events-none absolute left-0 top-1/2 -translate-y-1/2 h-[6px] rounded-full ${
              fillGlow.isAnimated ? 'council-sla-volume-track-aura-animated' : ''
            } ${
              fillGlow.isGradientShiftAnimated
                ? 'council-sla-volume-aura-gradient-shift'
                : ''
            } ${fillTransitionClass}`}
          />
        )}
        {waveSpec.isWaveActive && (
          <span
            aria-hidden="true"
            data-testid={`council-3d-hud-sla-volume-wave-halo-${personaId}`}
            data-wave-animated={String(waveSpec.isWaveAnimated)}
            style={{
              width: `${fillGlow.fillPercent}%`,
            }}
            className={`council-sla-volume-wave-halo pointer-events-none absolute left-0 top-1/2 -translate-y-1/2 h-[9.5px] rounded-full ${
              waveSpec.isWaveAnimated
                ? 'council-sla-volume-wave-halo-animated'
                : ''
            } ${fillTransitionClass}`}
          />
        )}
        <span
          aria-hidden="true"
          className={`council-sla-volume-track-rail pointer-events-none relative w-full rounded-full bg-[#07030F]/95 border shadow-[inset_0_1px_2px_rgba(0,0,0,0.92)] overflow-hidden p-[0.5px] transition-[height,border-color,box-shadow] duration-150 ${
            waveSpec.isWaveActive
              ? 'council-sla-volume-track-rail-wave-active h-[8px] border-white/60'
              : 'h-[5.5px] border-white/30'
          }`}
        >
          <span
            data-testid={`council-3d-hud-sla-volume-fill-${personaId}`}
            data-fill-glow-profile={fillGlow.glowProfile}
            data-fill-glowing={String(fillGlow.isGlowing)}
            data-fill-animated={String(fillGlow.isAnimated)}
            data-fill-glow-blur-px={fillGlow.glowBlurPx}
            data-fill-glow-alpha={fillGlow.glowAlpha}
            data-fill-flow-duration-s={fillGlow.flowDurationSec}
            data-gradient-shift-active={String(fillGlow.isGradientShiftActive)}
            data-gradient-shift-animated={String(fillGlow.isGradientShiftAnimated)}
            data-gradient-shift-intensity={fillGlow.gradientShiftIntensity}
            data-gradient-shift-duration-s={fillGlow.gradientShiftDurationSec}
            data-wave-active={String(waveSpec.isWaveActive)}
            data-wave-animated={String(waveSpec.isWaveAnimated)}
            data-wave-intensity={waveSpec.waveIntensity}
            data-wave-duration-s={waveSpec.waveCycleDurationSec}
            data-wave-direction={waveSpec.animationDirection}
            style={{
              width: `${fillGlow.fillPercent}%`,
              backgroundImage: fillGlow.gradientCss,
              backgroundSize: fillGlow.backgroundSizeCss,
            }}
            className={`council-sla-volume-fill-bar relative block h-full rounded-full overflow-hidden ${
              fillGlow.isGlowing
                ? fillGlow.isGradientShiftAnimated
                  ? 'council-sla-volume-fill-bar-glowing council-sla-volume-fill-bar-gradient-shift'
                  : fillGlow.isAnimated
                    ? 'council-sla-volume-fill-bar-glowing council-sla-volume-fill-bar-animated'
                    : 'council-sla-volume-fill-bar-glowing'
                : 'council-sla-volume-fill-bar-extinguished'
            } ${
              waveSpec.isWaveActive
                ? waveSpec.isWaveAnimated
                  ? 'council-sla-volume-fill-wave-active council-sla-volume-fill-wave-pulsing'
                  : 'council-sla-volume-fill-wave-active'
                : ''
            } ${fillTransitionClass}`}
          >
            {fillGlow.isAnimated && (
              <span
                aria-hidden="true"
                className="council-sla-volume-fill-shimmer pointer-events-none absolute inset-0"
              />
            )}
            {waveSpec.isWaveActive && (
              <span
                aria-hidden="true"
                data-testid={`council-3d-hud-sla-volume-wave-${personaId}`}
                data-wave-animated={String(waveSpec.isWaveAnimated)}
                data-wave-zone={waveSpec.gainZone}
                data-wave-direction={waveSpec.animationDirection}
                className={`council-sla-volume-neon-wave-overlay pointer-events-none absolute inset-0 overflow-hidden ${
                  waveSpec.isWaveAnimated
                    ? 'council-sla-volume-neon-wave-overlay-animated'
                    : ''
                }`}
              >
                <svg
                  viewBox="0 0 120 12"
                  preserveAspectRatio="none"
                  className={`council-sla-volume-neon-wave-svg council-sla-volume-neon-wave-primary ${
                    waveSpec.isWaveAnimated
                      ? 'council-sla-volume-neon-wave-scroll'
                      : ''
                  }`}
                >
                  <path
                    d={waveSpec.waveSvgPathPrimary}
                    fill="none"
                    stroke={waveSpec.neonAccentHex}
                    strokeWidth={waveSpec.waveStrokeWidth + 0.9}
                    strokeLinecap="round"
                    strokeOpacity={0.72}
                  />
                  <path
                    d={waveSpec.waveSvgPathPrimary}
                    fill="none"
                    stroke="#FFFFFF"
                    strokeWidth={waveSpec.waveStrokeWidth}
                    strokeLinecap="round"
                    strokeOpacity={0.96}
                  />
                </svg>
                <svg
                  viewBox="0 0 120 12"
                  preserveAspectRatio="none"
                  className={`council-sla-volume-neon-wave-svg council-sla-volume-neon-wave-harmonic ${
                    waveSpec.isWaveAnimated
                      ? 'council-sla-volume-neon-wave-scroll-harmonic'
                      : ''
                  }`}
                >
                  <path
                    d={waveSpec.waveSvgPathHarmonic}
                    fill="none"
                    stroke={waveSpec.neonPrimaryHex}
                    strokeWidth={Math.max(1, waveSpec.waveStrokeWidth - 0.15)}
                    strokeLinecap="round"
                    strokeOpacity={0.9}
                  />
                </svg>
              </span>
            )}
            {fillGlow.isGlowing && (
              <span
                aria-hidden="true"
                className="council-sla-volume-fill-peak-cap pointer-events-none absolute right-0 top-0 bottom-0 w-[3px] rounded-full"
              />
            )}
          </span>
          {isSoftClipLimiterEnabled && !isMuted && (
            <span
              aria-hidden="true"
              data-testid={`council-3d-hud-sla-volume-limiter-knee-${personaId}`}
              data-limiter-knee-pct={effectiveKneePct}
              data-limiter-limiting={String(
                volumeState.effectiveVolumePct > effectiveKneePct
              )}
              style={{ left: `${effectiveKneePct}%` }}
              className={`council-sla-volume-limiter-knee-mark pointer-events-none absolute top-0 bottom-0 z-[5] w-[1.5px] -translate-x-1/2 ${
                volumeState.effectiveVolumePct > effectiveKneePct
                  ? 'bg-[#00F59B] shadow-[0_0_5px_#00F59B]'
                  : 'bg-[#34D399]/75'
              }`}
            />
          )}
        </span>
        <input
          type="range"
          min={0}
          max={100}
          step={1}
          value={volumeState.effectiveVolumePct}
          data-testid={`council-3d-hud-sla-volume-slider-${personaId}`}
          data-gain-pct={volumeState.effectiveVolumePct}
          data-gain-linear={volumeState.effectiveLinearGain}
          data-gain-db={volumeState.gainDbLabel}
          data-gain-tier={volumeState.tier}
          data-gain-dragging={String(isDragging)}
          data-wave-active={String(waveSpec.isWaveActive)}
          data-fill-glow-profile={fillGlow.glowProfile}
          data-gradient-shift-active={String(fillGlow.isGradientShiftActive)}
          data-severity={severity}
          data-muted={String(isMuted)}
          aria-label={volumeState.ariaLabel}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={volumeState.effectiveVolumePct}
          aria-valuetext={volumeState.ariaValueText}
          title={volumeState.tooltipSummary}
          onPointerDown={(e) => {
            e.stopPropagation();
            setIsDragging(true);
          }}
          onPointerUp={(e) => {
            e.stopPropagation();
            setIsDragging(false);
          }}
          onPointerCancel={() => setIsDragging(false)}
          onMouseDown={(e) => {
            e.stopPropagation();
            setIsDragging(true);
          }}
          onMouseUp={(e) => {
            e.stopPropagation();
            setIsDragging(false);
          }}
          onBlur={() => setIsDragging(false)}
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => {
            if (
              e.key === 'ArrowLeft' ||
              e.key === 'ArrowRight' ||
              e.key === 'ArrowUp' ||
              e.key === 'ArrowDown' ||
              e.key === 'Home' ||
              e.key === 'End' ||
              e.key === 'PageUp' ||
              e.key === 'PageDown' ||
              e.key === ' ' ||
              e.key === 'Enter'
            ) {
              e.stopPropagation();
            }
          }}
          onChange={(e) => {
            e.stopPropagation();
            const nextVal = Number(e.target.value);
            if (Number.isFinite(nextVal)) {
              onChangeVolumePct(nextVal);
            }
          }}
          className="council-sla-master-volume-input absolute inset-0 z-10 w-full h-3.5 m-0 p-0 cursor-pointer bg-transparent focus:outline-none focus-visible:ring-1 focus-visible:ring-white/85 rounded-full"
        />
      </span>
      <span
        data-testid={`council-3d-hud-sla-volume-value-${personaId}`}
        style={waveSpec.cssVars as React.CSSProperties}
        className={`w-[19px] text-right shrink-0 text-[7px] leading-none font-bold font-mono tabular-nums [text-shadow:none] select-none transition-colors ${readoutToneClass}`}
      >
        {volumeState.effectiveVolumePct}%
      </span>
    </span>
  );
}

