import React, { useEffect, useMemo, useRef } from 'react';
import {
  resolveCouncilAudioSpectrumEqConfig,
  stepCouncilAudioSpectrumEqFrame,
  type CouncilTelemetryMasterVolumeState,
} from '../utils/councilPersonaSlaPulse';

export interface CouncilAudioSpectrumEqualizerProps {
  personaId: string;
  volumeState: CouncilTelemetryMasterVolumeState;
  severity: 'nominal' | 'warning' | 'critical';
  overshootIntensity: number;
  hasActiveSpeech: boolean;
  hasActiveVote?: boolean;
  jitterDeltaMs?: number;
  ordersPerSec?: number;
  prefersReducedMotion: boolean;
}

/**
 * Real-time 10-band glowing audio spectrum frequency equalizer bar graph
 * positioned directly alongside the SLA breach mute toggle inside
 * `[data-testid^="council-3d-hud-pill-"]`.
 *
 * Uses a throttled requestAnimationFrame loop mutating GPU-composited bar &
 * peak-hold cap transforms directly via refs (zero React re-renders per frame)
 * and reacts instantaneously to master gain adjustments, preset snaps, and mute.
 */
export function CouncilAudioSpectrumEqualizer({
  personaId,
  volumeState,
  severity,
  overshootIntensity,
  hasActiveSpeech,
  hasActiveVote = false,
  jitterDeltaMs = 0,
  ordersPerSec = 0,
  prefersReducedMotion,
}: CouncilAudioSpectrumEqualizerProps) {
  const config = useMemo(
    () =>
      resolveCouncilAudioSpectrumEqConfig({
        personaId,
        volumeState,
        severity,
        overshootIntensity,
        hasActiveSpeech,
        hasActiveVote,
        jitterDeltaMs,
        ordersPerSec,
        prefersReducedMotion,
      }),
    [
      personaId,
      volumeState.effectiveVolumePct,
      volumeState.effectiveLinearGain,
      volumeState.isEffectivelyMuted,
      volumeState.gainDbLabel,
      severity,
      overshootIntensity,
      hasActiveSpeech,
      hasActiveVote,
      jitterDeltaMs,
      ordersPerSec,
      prefersReducedMotion,
    ]
  );

  const configRef = useRef(config);
  configRef.current = config;

  const barRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const peakRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const levelsRef = useRef<number[]>(config.bands.map((b) => b.staticLevel));
  const peaksRef = useRef<number[]>(config.bands.map((b) => b.staticLevel));
  const gainImpulseRef = useRef<number>(0);
  const prevGainPctRef = useRef<number>(config.gainPct);

  // Inject an immediate acoustic ripple impulse whenever master gain changes
  useEffect(() => {
    const prevPct = prevGainPctRef.current;
    const nextPct = config.gainPct;
    if (prevPct !== nextPct) {
      const delta = nextPct - prevPct;
      if (delta > 0 && config.isActive) {
        gainImpulseRef.current = Math.min(1, 0.36 + Math.abs(delta) / 48);
      } else if (!config.isActive) {
        gainImpulseRef.current = 0;
      }
      prevGainPctRef.current = nextPct;
    }

    // Apply immediate static update (important for reduced-motion & instant snap)
    const immediate = stepCouncilAudioSpectrumEqFrame({
      config,
      timeSec: performance.now() / 1000,
      dtSec: 0.033,
      prevLevels: levelsRef.current,
      prevPeaks: peaksRef.current,
      gainImpulse: gainImpulseRef.current,
    });
    levelsRef.current = immediate.levels;
    peaksRef.current = immediate.peaks;
    for (let i = 0; i < immediate.levels.length; i += 1) {
      const barEl = barRefs.current[i];
      if (barEl) {
        barEl.style.transform = `scaleY(${immediate.levels[i]})`;
        barEl.dataset.eqLevel = String(immediate.levels[i]);
      }
      const peakEl = peakRefs.current[i];
      if (peakEl) {
        const capBottomPct = Math.min(96, Math.max(4, immediate.peaks[i] * 100));
        peakEl.style.bottom = `${capBottomPct.toFixed(1)}%`;
      }
    }
  }, [config]);

  // Real-time throttled (~30fps) animation loop driving live frequency bars & peak-hold caps
  useEffect(() => {
    if (!config.isRealtimeAnimated) {
      return undefined;
    }

    let rafId = 0;
    let lastRenderMs = performance.now();

    const tick = (nowMs: number) => {
      const elapsedMs = nowMs - lastRenderMs;
      if (elapsedMs >= 32) {
        const dtSec = elapsedMs / 1000;
        lastRenderMs = nowMs;
        const activeCfg = configRef.current;
        const frame = stepCouncilAudioSpectrumEqFrame({
          config: activeCfg,
          timeSec: nowMs / 1000,
          dtSec,
          prevLevels: levelsRef.current,
          prevPeaks: peaksRef.current,
          gainImpulse: gainImpulseRef.current,
        });
        levelsRef.current = frame.levels;
        peaksRef.current = frame.peaks;
        gainImpulseRef.current = frame.nextGainImpulse;

        for (let i = 0; i < frame.levels.length; i += 1) {
          const barEl = barRefs.current[i];
          if (barEl) {
            barEl.style.transform = `scaleY(${frame.levels[i]})`;
            barEl.dataset.eqLevel = String(frame.levels[i]);
          }
          const peakEl = peakRefs.current[i];
          if (peakEl) {
            const capBottomPct = Math.min(96, Math.max(4, frame.peaks[i] * 100));
            peakEl.style.bottom = `${capBottomPct.toFixed(1)}%`;
          }
        }
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [config.isRealtimeAnimated]);

  return (
    <span
      role="img"
      data-testid={`council-3d-hud-sla-voice-spectrum-${personaId}`}
      data-eq-graph-id={`council-3d-hud-sla-eq-graph-${personaId}`}
      data-spectrum-mode={
        !config.isActive
          ? 'muted'
          : config.isRealtimeAnimated
            ? hasActiveSpeech
              ? 'speaking-live'
              : 'telemetry-armed'
            : 'reduced-motion'
      }
      data-spectrum-active={String(config.isActive)}
      data-spectrum-animated={String(config.isRealtimeAnimated)}
      data-spectrum-bands={config.bandCount}
      data-eq-gain-zone={config.gainZone}
      data-eq-gain-pct={config.gainPct}
      data-eq-ceiling={config.amplitudeCeiling}
      data-eq-glow-blur-px={config.glowBlurPx}
      data-eq-realtime={String(config.isRealtimeAnimated)}
      aria-label={config.ariaLabel}
      title={config.tooltipSummary}
      style={config.cssVars as React.CSSProperties}
      onClick={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
      className={`council-sla-eq-graph relative inline-flex items-end flex-1 min-w-0 h-[21px] px-[3px] py-[2px] rounded-[4px] border overflow-hidden select-none ${
        config.isActive
          ? config.gainZone === 'peak'
            ? 'council-sla-eq-graph-active council-sla-eq-graph-peak'
            : 'council-sla-eq-graph-active'
          : 'council-sla-eq-graph-muted'
      }`}
    >
      {/* Subtle horizontal equalizer dB reference lines */}
      <span
        aria-hidden="true"
        className="council-sla-eq-gridlines pointer-events-none absolute inset-0"
      />
      {/* Gain-reactive ambient bottom glow wash */}
      {config.isActive && (
        <span
          aria-hidden="true"
          className="council-sla-eq-ambient-glow pointer-events-none absolute inset-x-0 bottom-0 h-[75%]"
        />
      )}
      <span
        data-testid={`council-3d-hud-sla-eq-bars-${personaId}`}
        className="relative z-10 flex items-end justify-between gap-[1.5px] w-full h-full"
      >
        {config.bands.map((band) => (
          <span
            key={band.label}
            className="relative flex-1 h-full min-w-[2px] flex items-end"
          >
            <span
              ref={(el) => {
                barRefs.current[band.index] = el;
              }}
              data-testid={`council-3d-hud-sla-voice-spectrum-bar-${personaId}-${band.index}`}
              data-eq-band-label={band.label}
              data-eq-freq-hz={band.freqHz}
              data-eq-level={band.staticLevel}
              aria-hidden="true"
              style={{
                transform: `scaleY(${band.staticLevel})`,
              }}
              className={`council-sla-eq-bar block w-full h-full rounded-t-[1px] ${
                config.isActive
                  ? 'council-sla-eq-bar-active'
                  : 'council-sla-eq-bar-muted'
              }`}
            />
            <span
              ref={(el) => {
                peakRefs.current[band.index] = el;
              }}
              data-testid={`council-3d-hud-sla-eq-peak-${personaId}-${band.index}`}
              aria-hidden="true"
              style={{
                bottom: `${Math.min(96, Math.max(4, band.staticLevel * 100)).toFixed(1)}%`,
              }}
              className={`council-sla-eq-peak-cap pointer-events-none absolute inset-x-0 h-[1.5px] rounded-full ${
                config.isActive
                  ? 'council-sla-eq-peak-cap-active'
                  : 'council-sla-eq-peak-cap-muted'
              }`}
            />
          </span>
        ))}
      </span>
    </span>
  );
}
