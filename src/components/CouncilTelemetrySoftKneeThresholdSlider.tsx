import React, { useState } from 'react';
import {
  DEFAULT_COUNCIL_SOFT_KNEE_THRESHOLD_PCT,
  MAX_COUNCIL_SOFT_KNEE_THRESHOLD_PCT,
  MIN_COUNCIL_SOFT_KNEE_THRESHOLD_PCT,
  resolveCouncilSoftKneeThresholdState,
  type CouncilTelemetryMasterVolumeState,
} from '../utils/councilPersonaSlaPulse';

export interface CouncilTelemetrySoftKneeThresholdSliderProps {
  personaId: string;
  volumeState: CouncilTelemetryMasterVolumeState;
  isLimiterEnabled: boolean;
  thresholdPct: number;
  prefersReducedMotion: boolean;
  onChangeThresholdPct: (nextPct: number) => void;
}

/**
 * Compact institutional soft-knee audio compression threshold slider rendered
 * alongside the telemetry master volume control inside
 * `[data-testid^="council-3d-hud-pill-"]`.
 *
 * Allows fine-tuning dynamic range compression onset from 40% (-9.5 dBFS) to
 * 90% (-1.1 dBFS), displaying a live soft-knee transfer curve glyph, active
 * compression overlap band, master-gain reference pip, and dBFS readout.
 */
export function CouncilTelemetrySoftKneeThresholdSlider({
  personaId,
  volumeState,
  isLimiterEnabled,
  thresholdPct,
  prefersReducedMotion,
  onChangeThresholdPct,
}: CouncilTelemetrySoftKneeThresholdSliderProps) {
  const [isDragging, setIsDragging] = useState(false);

  const state = resolveCouncilSoftKneeThresholdState({
    personaId,
    volumeState,
    isLimiterEnabled,
    thresholdPct,
    prefersReducedMotion,
  });

  const isDisabledVisual = state.isMuted || !state.isLimiterEnabled;
  const activeCompressionWidthPct =
    state.isCompressing && state.gainMarkerSliderPct > state.normalizedSliderPct
      ? Math.max(
          2,
          Number(
            (state.gainMarkerSliderPct - state.normalizedSliderPct).toFixed(1)
          )
        )
      : 0;

  const badgeToneClass = isDisabledVisual
    ? 'text-slate-300/65 border-white/15 bg-slate-900/55'
    : state.zone === 'heavy-compression'
      ? 'text-[#FFF7ED] border-[#FF7A18]/85 bg-[#431407]/85 shadow-[0_0_5px_rgba(255,122,24,0.55)]'
      : state.zone === 'soft-knee-active'
        ? 'text-[#FEF3C7] border-[#FBBF24]/85 bg-[#451A03]/80 shadow-[0_0_4px_rgba(251,191,36,0.45)]'
        : 'text-[#A7F3D0] border-[#34D399]/55 bg-[#06281E]/75';

  const readoutToneClass = isDisabledVisual
    ? 'text-slate-300/65'
    : state.zone === 'heavy-compression'
      ? 'text-[#FF9F43] drop-shadow-[0_0_4px_rgba(255,122,24,0.8)]'
      : state.zone === 'soft-knee-active'
        ? 'text-[#FDE68A] drop-shadow-[0_0_4px_rgba(251,191,36,0.7)]'
        : 'text-[#6EE7B7]';

  const curveStrokeHex = isDisabledVisual
    ? '#94A3B8'
    : state.zone === 'heavy-compression'
      ? '#FF7A18'
      : state.zone === 'soft-knee-active'
        ? '#FBBF24'
        : '#34D399';

  return (
    <div
      data-testid={`council-3d-hud-sla-knee-threshold-control-${personaId}`}
      data-threshold-pct={state.thresholdPct}
      data-threshold-db={state.thresholdDb}
      data-compression-zone={state.zone}
      data-compressing={String(state.isCompressing)}
      data-limiter-enabled={String(state.isLimiterEnabled)}
      data-gr-db={state.gainReductionDb}
      data-ratio={state.ratioLabel}
      style={state.cssVars as React.CSSProperties}
      className="council-sla-knee-threshold-control relative z-10 flex items-center gap-[3px] min-w-0 w-full h-[14px]"
      onClick={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {/* Micro KNEE badge + dynamic soft-knee transfer curve icon (double-click resets to 75%) */}
      <button
        type="button"
        data-testid={`council-3d-hud-sla-knee-threshold-reset-${personaId}`}
        title={state.tooltipSummary}
        aria-label={`Reset soft-knee compression threshold for ${personaId} to default 75% (-3.0 dBFS)`}
        onClick={(e) => e.stopPropagation()}
        onDoubleClick={(e) => {
          e.stopPropagation();
          onChangeThresholdPct(DEFAULT_COUNCIL_SOFT_KNEE_THRESHOLD_PCT);
        }}
        className={`council-sla-knee-badge shrink-0 inline-flex items-center gap-[2px] h-[13px] px-[3px] rounded-[3px] border text-[6px] leading-none font-bold font-mono tracking-tight uppercase cursor-pointer select-none [text-shadow:none] transition-colors ${badgeToneClass}`}
      >
        <svg
          width="10"
          height="7"
          viewBox="0 0 12 8"
          aria-hidden="true"
          className="shrink-0 overflow-visible"
        >
          <path
            d="M 0.8 7.4 L 11.2 0.8"
            fill="none"
            stroke="rgba(255,255,255,0.22)"
            strokeWidth="0.7"
            strokeDasharray="1.2 1.2"
          />
          <path
            d={state.kneeCurveSvgPath}
            fill="none"
            stroke={curveStrokeHex}
            strokeWidth="1.25"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <span>KNEE</span>
      </button>

      {/* Precision soft-knee threshold range track */}
      <span
        data-testid={`council-3d-hud-sla-knee-threshold-track-${personaId}`}
        data-compression-zone={state.zone}
        data-compressing={String(state.isCompressing)}
        className="council-sla-knee-track-wrap relative flex-1 min-w-[34px] h-[13px] inline-flex items-center"
      >
        <span
          aria-hidden="true"
          className={`council-sla-knee-rail pointer-events-none relative w-full h-[4.5px] rounded-full bg-[#070B14]/95 border shadow-[inset_0_1px_2px_rgba(0,0,0,0.92)] overflow-hidden ${
            state.isCompressing
              ? 'border-amber-300/55'
              : isDisabledVisual
                ? 'border-white/15'
                : 'border-emerald-300/35'
          }`}
        >
          {/* Transparent 1:1 headroom fill up to threshold */}
          <span
            data-testid={`council-3d-hud-sla-knee-threshold-fill-${personaId}`}
            style={{ width: `${state.normalizedSliderPct}%` }}
            className={`council-sla-knee-fill block h-full rounded-l-full ${
              isDisabledVisual
                ? 'bg-slate-500/40'
                : 'bg-gradient-to-r from-[#0EA5E9]/70 via-[#10B981]/85 to-[#34D399]'
            } ${
              prefersReducedMotion || isDragging
                ? 'transition-none'
                : 'transition-[width] duration-100 ease-out'
            }`}
          />
          {/* Active soft-knee compression overlap zone (between threshold and live master volume) */}
          {activeCompressionWidthPct > 0 && (
            <span
              data-testid={`council-3d-hud-sla-knee-compression-band-${personaId}`}
              style={{
                left: `${state.normalizedSliderPct}%`,
                width: `${activeCompressionWidthPct}%`,
              }}
              className={`council-sla-knee-compression-band pointer-events-none absolute top-0 bottom-0 ${
                state.zone === 'heavy-compression'
                  ? 'bg-gradient-to-r from-[#FBBF24] via-[#FF7A18] to-[#FF3B5C]'
                  : 'bg-gradient-to-r from-[#34D399] via-[#FBBF24] to-[#FF7A18]'
              } ${
                state.isAnimated
                  ? 'council-sla-knee-compression-band-pulse'
                  : ''
              }`}
            />
          )}
          {/* Live master volume reference marker along the 40-90% threshold rail */}
          {!state.isMuted && (
            <span
              data-testid={`council-3d-hud-sla-knee-gain-marker-${personaId}`}
              style={{ left: `${state.gainMarkerSliderPct}%` }}
              className={`pointer-events-none absolute top-0 bottom-0 z-[4] w-[1.5px] -translate-x-1/2 ${
                state.isCompressing
                  ? 'bg-white shadow-[0_0_4px_#FFF7ED]'
                  : 'bg-cyan-200/80'
              }`}
            />
          )}
        </span>

        <input
          type="range"
          min={MIN_COUNCIL_SOFT_KNEE_THRESHOLD_PCT}
          max={MAX_COUNCIL_SOFT_KNEE_THRESHOLD_PCT}
          step={1}
          value={state.thresholdPct}
          data-testid={`council-3d-hud-sla-knee-threshold-slider-${personaId}`}
          data-threshold-pct={state.thresholdPct}
          data-threshold-db={state.thresholdDb}
          data-compression-zone={state.zone}
          data-compressing={String(state.isCompressing)}
          data-dragging={String(isDragging)}
          aria-label={state.ariaLabel}
          aria-valuemin={MIN_COUNCIL_SOFT_KNEE_THRESHOLD_PCT}
          aria-valuemax={MAX_COUNCIL_SOFT_KNEE_THRESHOLD_PCT}
          aria-valuenow={state.thresholdPct}
          aria-valuetext={state.ariaValueText}
          title={state.tooltipSummary}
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
              onChangeThresholdPct(nextVal);
            }
          }}
          className={`council-sla-knee-threshold-input absolute inset-0 z-10 w-full h-[13px] m-0 p-0 cursor-pointer bg-transparent focus:outline-none focus-visible:ring-1 focus-visible:ring-white/85 rounded-full ${
            state.isCompressing ? 'council-sla-knee-threshold-input-active' : ''
          }`}
        />
      </span>

      {/* Live dBFS threshold readout */}
      <span
        data-testid={`council-3d-hud-sla-knee-threshold-value-${personaId}`}
        className={`w-[26px] text-right shrink-0 text-[6.5px] leading-none font-bold font-mono tabular-nums [text-shadow:none] select-none transition-colors ${readoutToneClass}`}
      >
        {state.thresholdDbLabel}
      </span>
    </div>
  );
}
