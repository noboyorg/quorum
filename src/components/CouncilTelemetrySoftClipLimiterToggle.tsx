import React, { useEffect, useMemo, useRef } from 'react';
import {
  COUNCIL_LIMITER_GR_METER_MAX_DB,
  COUNCIL_LIMITER_GR_WARNING_THRESHOLD_DB,
  COUNCIL_LIMITER_WARN_BLINK_MODES,
  DEFAULT_COUNCIL_LIMITER_WARN_BLINK_MODE,
  resolveCouncilLimiterGrLedConfig,
  resolveCouncilLimiterGrMeterFrame,
  resolveCouncilLimiterWarnBlinkSpec,
  resolveCouncilSoftClipLimiterState,
  stepCouncilLimiterGrLedFrame,
  type CouncilLimiterWarnBlinkMode,
  type CouncilTelemetryMasterVolumeState,
} from '../utils/councilPersonaSlaPulse';

export interface CouncilTelemetrySoftClipLimiterToggleProps {
  personaId: string;
  volumeState: CouncilTelemetryMasterVolumeState;
  isLimiterEnabled: boolean;
  thresholdPct?: number;
  severity: 'nominal' | 'warning' | 'critical';
  overshootIntensity: number;
  hasActiveSpeech: boolean;
  jitterDeltaMs?: number;
  ordersPerSec?: number;
  prefersReducedMotion: boolean;
  onToggleLimiter: () => void;
  warnBlinkMode?: CouncilLimiterWarnBlinkMode;
  onChangeWarnBlinkMode?: (nextMode: CouncilLimiterWarnBlinkMode) => void;
  /** Optional master volume slider placed beside LIM so the GR meter + dBFS readout row can span cleanly underneath without cramping the slider. */
  volumeSliderSlot?: React.ReactNode;
}

/**
 * Compact institutional soft-clipping audio gain limiter toggle (`LIM`) rendered
 * directly alongside the telemetry master volume slider inside
 * `[data-testid^="council-3d-hud-pill-"]`.
 *
 * Includes a real-time peak-reactive Gain-Reduction (GR) LED lamp + radial LED
 * flare + micro bottom GR hairline meter driven via throttled requestAnimationFrame
 * refs (zero React re-renders per frame) that lights up dynamically whenever
 * telemetry signal peaks exceed the clipping ceiling.
 */
export function CouncilTelemetrySoftClipLimiterToggle({
  personaId,
  volumeState,
  isLimiterEnabled,
  thresholdPct,
  severity,
  overshootIntensity,
  hasActiveSpeech,
  jitterDeltaMs = 0,
  ordersPerSec = 0,
  prefersReducedMotion,
  onToggleLimiter,
  warnBlinkMode = DEFAULT_COUNCIL_LIMITER_WARN_BLINK_MODE,
  onChangeWarnBlinkMode,
  volumeSliderSlot,
}: CouncilTelemetrySoftClipLimiterToggleProps) {
  const warnBlinkSpec = resolveCouncilLimiterWarnBlinkSpec(warnBlinkMode);
  const state = resolveCouncilSoftClipLimiterState({
    personaId,
    volumeState,
    isLimiterEnabled,
    thresholdPct,
    prefersReducedMotion,
  });

  const ledConfig = useMemo(
    () =>
      resolveCouncilLimiterGrLedConfig({
        personaId,
        volumeState,
        isLimiterEnabled,
        thresholdPct,
        severity,
        overshootIntensity,
        hasActiveSpeech,
        jitterDeltaMs,
        ordersPerSec,
        prefersReducedMotion,
      }),
    [
      personaId,
      volumeState.effectiveVolumePct,
      volumeState.effectiveLinearGain,
      volumeState.isEffectivelyMuted,
      isLimiterEnabled,
      thresholdPct,
      severity,
      overshootIntensity,
      hasActiveSpeech,
      jitterDeltaMs,
      ordersPerSec,
      prefersReducedMotion,
    ]
  );

  const ledConfigRef = useRef(ledConfig);
  ledConfigRef.current = ledConfig;
  const limiterStateRef = useRef(state);
  limiterStateRef.current = state;

  const ledShellRef = useRef<HTMLSpanElement | null>(null);
  const ledCoreRef = useRef<HTMLSpanElement | null>(null);
  const ledFlareRef = useRef<HTMLSpanElement | null>(null);
  const ledOuterRingRef = useRef<HTMLSpanElement | null>(null);
  const grBarRef = useRef<HTMLSpanElement | null>(null);
  const grHoldPipRef = useRef<HTMLSpanElement | null>(null);
  const grMeterShellRef = useRef<HTMLSpanElement | null>(null);
  const grMeterTroughRef = useRef<HTMLSpanElement | null>(null);
  const grMeterWarnLedRef = useRef<HTMLSpanElement | null>(null);
  const grMeterWarnLedAuraRef = useRef<HTMLSpanElement | null>(null);
  const grMeterReadoutRef = useRef<HTMLSpanElement | null>(null);
  const grMeterReadoutValueRef = useRef<HTMLSpanElement | null>(null);
  const grMeterBlinkGroupRef = useRef<HTMLSpanElement | null>(null);
  const grMeterFillRef = useRef<HTMLSpanElement | null>(null);
  const grMeterPeakRef = useRef<HTMLSpanElement | null>(null);
  const prefersReducedMotionRef = useRef(prefersReducedMotion);
  prefersReducedMotionRef.current = prefersReducedMotion;
  const warnBlinkModeRef = useRef<CouncilLimiterWarnBlinkMode>(warnBlinkSpec.mode);
  warnBlinkModeRef.current = warnBlinkSpec.mode;
  const grDepthRef = useRef<number>(ledConfig.staticGrDepth);
  const peakHoldDepthRef = useRef<number>(ledConfig.staticGrDepth);
  const peakHoldRemainingMsRef = useRef<number>(
    ledConfig.staticExceedsCeiling ? 300 : 0
  );
  const peakHoldAgeMsRef = useRef<number>(0);
  const peakImpulseRef = useRef<number>(0);
  const prevGainPctRef = useRef<number>(ledConfig.gainPct);

  const applyFrameToDom = (
    frame: ReturnType<typeof stepCouncilLimiterGrLedFrame>
  ) => {
    const shell = ledShellRef.current;
    const core = ledCoreRef.current;
    const flare = ledFlareRef.current;
    const outerRing = ledOuterRingRef.current;
    const bar = grBarRef.current;
    const holdPip = grHoldPipRef.current;
    const meterShell = grMeterShellRef.current;
    const meterTrough = grMeterTroughRef.current;
    const meterWarnLed = grMeterWarnLedRef.current;
    const meterWarnLedAura = grMeterWarnLedAuraRef.current;
    const meterReadout = grMeterReadoutRef.current;
    const meterReadoutValue = grMeterReadoutValueRef.current;
    const meterBlinkGroup = grMeterBlinkGroupRef.current;
    const meterFill = grMeterFillRef.current;
    const meterPeak = grMeterPeakRef.current;

    const meter = resolveCouncilLimiterGrMeterFrame({
      ledFrame: frame,
      limiterState: limiterStateRef.current,
      warnBlinkMode: warnBlinkModeRef.current,
      prefersReducedMotion: prefersReducedMotionRef.current,
    });
    const isWarnBlinkActive =
      meter.isDeepAttenuationWarning && !prefersReducedMotionRef.current;

    if (shell) {
      shell.dataset.grLedState = frame.ledMode;
      shell.dataset.grLedLit = String(frame.isLit);
      shell.dataset.grPeakExceeded = String(frame.exceedsCeiling);
      shell.dataset.grDepth = String(frame.grDepth);
      shell.dataset.grInstantDb = String(frame.instantGrDb);
      shell.dataset.grFlareStage = frame.peakFlareStage;
      shell.dataset.grPeakHoldMs = String(frame.peakHoldRemainingMs);
      shell.dataset.grPeakHoldDepth = String(frame.peakHoldDepth);
      shell.dataset.grPeakHoldActive = String(frame.isPeakHoldActive);
    }

    if (meterShell) {
      meterShell.dataset.grMeterState = meter.meterState;
      meterShell.dataset.grMeterAttenuationPct = String(meter.attenuationPct);
      meterShell.dataset.grMeterPeakPct = String(meter.peakHoldPct);
      meterShell.dataset.grMeterDb = String(meter.attenuationDb);
      meterShell.dataset.grMeterPeakDb = String(meter.peakHoldDb);
      meterShell.dataset.grMeterSegmentsLit = String(meter.litSegments);
      meterShell.setAttribute(
        'data-gr-meter-warn-12db',
        String(meter.isDeepAttenuationWarning)
      );
      meterShell.dataset.grMeterWarnThresholdDb = String(meter.warningThresholdDb);
      meterShell.dataset.grMeterWarnBlinkMode = meter.warnBlinkMode;
      meterShell.dataset.grMeterWarnBlinkHz = String(meter.warnBlinkHz);
      meterShell.setAttribute(
        'aria-valuenow',
        String(Number(Math.abs(meter.attenuationDb).toFixed(2)))
      );
      meterShell.setAttribute(
        'aria-valuetext',
        meter.meterState === 'clip-bypass'
          ? 'Limiter bypassed — clipping overload'
          : meter.isDeepAttenuationWarning
            ? `${meter.attenuationReadoutLabel} attenuation (${meter.attenuationPct}%) — exceeds ${meter.warningThresholdDb} dBFS warning threshold (${meter.warnBlinkHz}Hz blink)`
            : meter.isAttenuating
              ? `${meter.attenuationReadoutLabel} attenuation (${meter.attenuationPct}%)`
              : `${meter.attenuationReadoutLabel} attenuation (transparent)`
      );
    }

    if (meterReadout) {
      meterReadout.dataset.readoutTone = meter.readoutTone;
      meterReadout.dataset.readoutDb = String(meter.attenuationDb);
      meterReadout.dataset.readoutLabel = meter.attenuationReadoutLabel;
      meterReadout.style.color = meter.readoutColorHex;
      meterReadout.classList.toggle(
        'council-sla-limiter-gr-meter-readout-warn',
        meter.isDeepAttenuationWarning
      );
      meterReadout.classList.toggle(
        'council-sla-limiter-gr-meter-readout-warn-blink',
        isWarnBlinkActive
      );
    }

    if (meterReadoutValue && meterReadoutValue.textContent !== meter.attenuationReadoutValue) {
      meterReadoutValue.textContent = meter.attenuationReadoutValue;
    }

    if (meterTrough) {
      meterTrough.classList.toggle(
        'council-sla-limiter-gr-meter-trough-warn',
        meter.isDeepAttenuationWarning
      );
      meterTrough.classList.toggle(
        'council-sla-limiter-gr-meter-trough-warn-blink',
        isWarnBlinkActive
      );
    }

    if (meterWarnLed) {
      meterWarnLed.dataset.warnLedActive = String(meter.isDeepAttenuationWarning);
      meterWarnLed.dataset.warnLedBlinking = String(isWarnBlinkActive);
      meterWarnLed.dataset.warnBlinkMode = meter.warnBlinkMode;
      meterWarnLed.dataset.warnBlinkHz = String(meter.warnBlinkHz);
      meterWarnLed.dataset.warnLedWaveform = meter.warnBlinkWaveform;
      meterWarnLed.dataset.warnLedKeyframe = meter.warnBlinkKeyframeName;
      meterWarnLed.dataset.warnAuraTier = meter.warnLedAura.burstTier;
      meterWarnLed.dataset.warnAuraActive = String(meter.warnLedAura.isActive);
      meterWarnLed.classList.toggle(
        'council-sla-limiter-gr-meter-warn-led-active',
        meter.isDeepAttenuationWarning
      );
      meterWarnLed.classList.toggle(
        'council-sla-limiter-gr-meter-warn-led-blink',
        isWarnBlinkActive
      );
    }

    if (meterWarnLedAura) {
      const aura = meter.warnLedAura;
      meterWarnLedAura.dataset.auraBurstTier = aura.burstTier;
      meterWarnLedAura.dataset.auraActive = String(aura.isActive);
      meterWarnLedAura.dataset.auraPulsating = String(aura.isPulsating);
      meterWarnLedAura.dataset.auraIntensity = String(aura.intensity);
      meterWarnLedAura.dataset.auraDuration = aura.pulseDurationCss;
      meterWarnLedAura.dataset.auraKeyframe = aura.keyframeName;
      for (const [cssVar, cssVal] of Object.entries(aura.cssVars)) {
        meterWarnLedAura.style.setProperty(cssVar, cssVal);
      }
      meterWarnLedAura.style.backgroundImage = aura.radialGradientCss;
      meterWarnLedAura.classList.toggle(
        'council-sla-limiter-gr-meter-warn-led-aura-pulse',
        aura.isPulsating
      );
      if (!aura.isActive) {
        meterWarnLedAura.style.opacity = '0';
        meterWarnLedAura.style.transform = 'scale(0.72)';
      } else if (aura.isPulsating) {
        meterWarnLedAura.style.opacity = '';
        meterWarnLedAura.style.transform = '';
      } else {
        meterWarnLedAura.style.opacity = String(aura.peakOpacity);
        meterWarnLedAura.style.transform = `scale(${aura.peakScale})`;
      }
    }

    if (meterBlinkGroup) {
      meterBlinkGroup.dataset.warnActive = String(meter.isDeepAttenuationWarning);
    }

    if (meterFill) {
      if (meter.isAttenuating && meter.attenuationRatio > 0) {
        meterFill.style.opacity = '1';
        meterFill.style.transform = `scaleX(${meter.attenuationRatio})`;
        meterFill.style.backgroundImage = meter.fillGradientCss;
        meterFill.style.boxShadow = meter.glowColorCss;
      } else {
        meterFill.style.opacity = '0';
        meterFill.style.transform = 'scaleX(0)';
        meterFill.style.boxShadow = 'none';
      }
    }

    if (meterPeak) {
      if (meter.isAttenuating && meter.peakHoldPct >= 8) {
        const clampedPct = Math.max(8, Math.min(100, meter.peakHoldPct));
        const isDecay = frame.peakFlareStage === 'afterglow-decay';
        meterPeak.style.opacity = isDecay
          ? String(
              Number(
                Math.max(0.28, Math.min(0.85, meter.peakHoldRatio * 1.4)).toFixed(2)
              )
            )
          : '1';
        meterPeak.style.right = `calc(${clampedPct}% - 1.5px)`;
        meterPeak.style.backgroundColor = meter.peakPipColorHex;
        meterPeak.style.boxShadow =
          meter.meterState === 'clip-bypass' || meter.isDeepAttenuationWarning
            ? '0 0 3px #FF2E55'
            : '0 0 3px #FF7A18';
      } else {
        meterPeak.style.opacity = '0';
      }
    }

    const displayDepth = Math.max(frame.grDepth, frame.peakHoldDepth);

    if (core) {
      if (frame.ledMode === 'gr-active') {
        const isAttack = frame.peakFlareStage === 'attack-flash';
        const isDecay = frame.peakFlareStage === 'afterglow-decay';
        const hot = displayDepth > 0.55;
        if (isAttack && frame.coreFlashBoost > 0.45) {
          core.style.backgroundColor = '#FFF7ED';
          core.style.boxShadow = `0 0 ${Math.round(6 + displayDepth * 6)}px #FF6B2B, 0 0 3px #FFF7ED`;
          core.style.opacity = '1';
        } else if (isDecay) {
          core.style.backgroundColor = '#F59E0B';
          core.style.boxShadow = `0 0 ${Math.round(3 + displayDepth * 3)}px rgba(245, 158, 11, 0.85)`;
          core.style.opacity = String(
            Number(Math.max(0.55, Math.min(0.92, 0.45 + displayDepth * 0.65)).toFixed(2))
          );
        } else {
          core.style.backgroundColor = hot ? '#FF7A18' : '#FBBF24';
          core.style.boxShadow = hot
            ? `0 0 ${Math.round(5 + displayDepth * 5)}px #FF5E3A, 0 0 2px #FFF7ED`
            : `0 0 ${Math.round(4 + displayDepth * 4)}px #FBBF24, 0 0 1.5px #FEF3C7`;
          core.style.opacity = String(Math.max(0.75, frame.brightness));
        }
      } else if (frame.ledMode === 'clip-overload') {
        const isAttack =
          frame.peakFlareStage === 'attack-flash' && frame.coreFlashBoost > 0.45;
        core.style.backgroundColor = isAttack ? '#FFE4E8' : '#FF2E55';
        core.style.boxShadow = isAttack
          ? `0 0 ${Math.round(7 + displayDepth * 6)}px #FF2E55, 0 0 3px #FFF1F2`
          : `0 0 ${Math.round(5 + displayDepth * 5)}px #FF2E55, 0 0 2px #FFE4E8`;
        core.style.opacity = String(isAttack ? 1 : Math.max(0.72, frame.brightness));
      } else if (frame.ledMode === 'standby') {
        core.style.backgroundColor = '#10B981';
        core.style.boxShadow = '0 0 2.5px rgba(16, 185, 129, 0.55)';
        core.style.opacity = '0.78';
      } else {
        core.style.backgroundColor = 'rgba(100, 116, 139, 0.52)';
        core.style.boxShadow = 'none';
        core.style.opacity = '0.55';
      }
    }

    if (flare) {
      if (frame.isLit) {
        const isClip = frame.ledMode === 'clip-overload';
        const isAttack = frame.peakFlareStage === 'attack-flash';
        const rgb = isClip
          ? '255, 46, 85'
          : isAttack || displayDepth > 0.55
            ? '255, 107, 43'
            : '251, 191, 36';
        const stageBoost = isAttack ? 0.2 : frame.peakFlareStage === 'peak-hold' ? 0.08 : -0.1;
        flare.style.opacity = String(
          Number(
            Math.max(0.18, Math.min(0.98, 0.35 + displayDepth * 0.58 + stageBoost)).toFixed(2)
          )
        );
        flare.style.transform = `scale(${frame.flareScale})`;
        flare.style.background = `radial-gradient(circle, rgba(${rgb}, 0.9) 0%, rgba(${rgb}, 0) 72%)`;
      } else {
        flare.style.opacity = '0';
        flare.style.transform = 'scale(0.8)';
      }
    }

    if (outerRing) {
      if (frame.isLit && frame.outerRingOpacity > 0.02) {
        const isClip = frame.ledMode === 'clip-overload';
        const ringColor = isClip
          ? '#FF3B5C'
          : frame.peakFlareStage === 'attack-flash'
            ? '#FFF7ED'
            : displayDepth > 0.55
              ? '#FF7A18'
              : '#FBBF24';
        const glowColor = isClip ? 'rgba(255, 46, 85, 0.8)' : 'rgba(251, 191, 36, 0.78)';
        outerRing.style.opacity = String(frame.outerRingOpacity);
        outerRing.style.transform = `scale(${frame.outerRingScale})`;
        outerRing.style.borderColor = ringColor;
        outerRing.style.boxShadow = `0 0 3px ${glowColor}`;
      } else {
        outerRing.style.opacity = '0';
        outerRing.style.transform = 'scale(1)';
      }
    }

    if (bar) {
      if (frame.isLit && frame.grDepth > 0.04) {
        const isClip = frame.ledMode === 'clip-overload';
        bar.style.opacity = String(
          Number(Math.min(1, 0.5 + frame.grDepth * 0.5).toFixed(2))
        );
        bar.style.transform = `scaleX(${Math.max(0.12, frame.grDepth)})`;
        bar.style.background = isClip
          ? 'linear-gradient(90deg, #FF3B5C 0%, #FFE4E8 100%)'
          : 'linear-gradient(90deg, #F59E0B 0%, #FF6B2B 65%, #FEF3C7 100%)';
      } else {
        bar.style.opacity = '0';
        bar.style.transform = 'scaleX(0)';
      }
    }

    if (holdPip) {
      if (frame.isLit && frame.peakHoldDepth >= 0.08) {
        const isClip = frame.ledMode === 'clip-overload';
        const pct = Math.max(8, Math.min(100, Math.round(frame.peakHoldDepth * 100)));
        const isDecay = frame.peakFlareStage === 'afterglow-decay';
        holdPip.style.opacity = isDecay
          ? String(Number(Math.max(0.25, Math.min(0.8, frame.peakHoldDepth * 1.4)).toFixed(2)))
          : '1';
        holdPip.style.left = `calc(${pct}% - 2px)`;
        holdPip.style.backgroundColor = isClip ? '#FFE4E8' : '#FFF7ED';
        holdPip.style.boxShadow = isClip
          ? '0 0 3.5px #FF2E55'
          : '0 0 3.5px #FF7A18';
      } else {
        holdPip.style.opacity = '0';
      }
    }
  };

  // Inject an immediate peak impulse on upward gain jumps & sync static state immediately
  // without wiping an active 300ms peak-hold latch when gain drops below ceiling.
  useEffect(() => {
    const prevPct = prevGainPctRef.current;
    const nextPct = ledConfig.gainPct;
    if (nextPct !== prevPct) {
      if (nextPct > prevPct && !ledConfig.isMuted) {
        peakImpulseRef.current = Math.min(1, 0.45 + (nextPct - prevPct) / 42);
      } else if (ledConfig.isMuted) {
        peakImpulseRef.current = 0;
        grDepthRef.current = 0;
        peakHoldDepthRef.current = 0;
        peakHoldRemainingMsRef.current = 0;
        peakHoldAgeMsRef.current = 0;
      }
      prevGainPctRef.current = nextPct;
    } else if (ledConfig.isMuted) {
      peakImpulseRef.current = 0;
      grDepthRef.current = 0;
      peakHoldDepthRef.current = 0;
      peakHoldRemainingMsRef.current = 0;
      peakHoldAgeMsRef.current = 0;
    }

    const immediate = stepCouncilLimiterGrLedFrame({
      config: ledConfig,
      timeSec: performance.now() / 1000,
      dtSec: 0.033,
      prevGrDepth: grDepthRef.current,
      prevPeakHoldDepth: peakHoldDepthRef.current,
      prevPeakHoldRemainingMs: peakHoldRemainingMsRef.current,
      prevPeakHoldAgeMs: peakHoldAgeMsRef.current,
      peakImpulse: peakImpulseRef.current,
    });
    grDepthRef.current = immediate.grDepth;
    peakHoldDepthRef.current = immediate.peakHoldDepth;
    peakHoldRemainingMsRef.current = immediate.peakHoldRemainingMs;
    peakHoldAgeMsRef.current = immediate.peakHoldAgeMs;
    applyFrameToDom(immediate);
  }, [ledConfig, warnBlinkSpec.mode]);

  // Throttled (~30fps) rAF loop driving the live peak-reactive GR LED lamp & 300ms peak-hold decay timer
  useEffect(() => {
    if (!ledConfig.isRealtimeAnimated) {
      return undefined;
    }
    let rafId = 0;
    let lastMs = performance.now();

    const tick = (nowMs: number) => {
      const elapsed = nowMs - lastMs;
      if (elapsed >= 32) {
        lastMs = nowMs;
        const frame = stepCouncilLimiterGrLedFrame({
          config: ledConfigRef.current,
          timeSec: nowMs / 1000,
          dtSec: elapsed / 1000,
          prevGrDepth: grDepthRef.current,
          prevPeakHoldDepth: peakHoldDepthRef.current,
          prevPeakHoldRemainingMs: peakHoldRemainingMsRef.current,
          prevPeakHoldAgeMs: peakHoldAgeMsRef.current,
          peakImpulse: peakImpulseRef.current,
        });
        grDepthRef.current = frame.grDepth;
        peakHoldDepthRef.current = frame.peakHoldDepth;
        peakHoldRemainingMsRef.current = frame.peakHoldRemainingMs;
        peakHoldAgeMsRef.current = frame.peakHoldAgeMs;
        peakImpulseRef.current = frame.nextPeakImpulse;
        applyFrameToDom(frame);
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [ledConfig.isRealtimeAnimated]);

  const modeClass =
    state.mode === 'limiting'
      ? state.isAnimated
        ? 'council-sla-limiter-btn-limiting council-sla-limiter-btn-limiting-pulse'
        : 'council-sla-limiter-btn-limiting'
      : state.mode === 'armed'
        ? 'council-sla-limiter-btn-armed'
        : state.mode === 'clip-risk'
          ? state.isAnimated
            ? 'council-sla-limiter-btn-clip-risk council-sla-limiter-btn-clip-risk-pulse'
            : 'council-sla-limiter-btn-clip-risk'
          : 'council-sla-limiter-btn-bypass';

  const limiterButton = (
    <button
      type="button"
      data-testid={`council-3d-hud-sla-soft-clip-limiter-${personaId}`}
      data-limiter-enabled={String(state.isEnabled)}
      data-limiter-mode={state.mode}
      data-limiter-active={String(state.isActivelyLimiting)}
      data-limiter-clip-risk={String(state.isClipRisk)}
      data-limiter-gr-db={state.gainReductionDb}
      data-limiter-gr-label={state.gainReductionLabel}
      data-limiter-ceiling-gain={state.ceilingGain}
      aria-pressed={state.isEnabled}
      aria-label={state.ariaLabel}
      title={state.tooltipSummary}
      style={state.cssVars as React.CSSProperties}
      onClick={(e) => {
        e.stopPropagation();
        onToggleLimiter();
      }}
      onMouseDown={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.stopPropagation();
        }
      }}
      className={`council-sla-limiter-btn relative shrink-0 inline-flex items-center justify-center gap-[2.5px] h-[14px] px-[3.5px] rounded-[3px] border text-[6.5px] leading-none font-bold font-mono tracking-tight uppercase cursor-pointer select-none [text-shadow:none] overflow-visible focus:outline-none focus-visible:ring-1 focus-visible:ring-white/90 ${modeClass}`}
    >
      {/* Recessed hardware Gain-Reduction (GR) Peak LED Indicator with 3-stage peak flare & 300ms hold */}
      <span
        ref={ledShellRef}
        aria-hidden="true"
        data-testid={`council-3d-hud-sla-limiter-gr-led-${personaId}`}
        data-gr-led-state={ledConfig.staticLedMode}
        data-gr-led-lit={String(
          ledConfig.staticLedMode === 'gr-active' ||
            ledConfig.staticLedMode === 'clip-overload'
        )}
        data-gr-peak-exceeded={String(ledConfig.staticExceedsCeiling)}
        data-gr-depth={ledConfig.staticGrDepth}
        data-gr-instant-db={0}
        data-gr-flare-stage={ledConfig.staticExceedsCeiling ? 'peak-hold' : 'idle'}
        data-gr-peak-hold-ms={ledConfig.staticExceedsCeiling ? 300 : 0}
        data-gr-peak-hold-depth={ledConfig.staticGrDepth}
        data-gr-peak-hold-active={String(ledConfig.staticExceedsCeiling)}
        className="council-sla-limiter-gr-led-bezel relative inline-flex items-center justify-center w-[6px] h-[6px] rounded-full bg-[#060912] border border-white/25 shrink-0 overflow-visible"
      >
        <span
          ref={ledOuterRingRef}
          data-testid={`council-3d-hud-sla-limiter-gr-led-ring-${personaId}`}
          className="council-sla-limiter-gr-led-ring pointer-events-none absolute -inset-[1px] rounded-full border border-amber-300 opacity-0"
        />
        <span
          ref={ledFlareRef}
          data-testid={`council-3d-hud-sla-limiter-gr-led-flare-${personaId}`}
          className="council-sla-limiter-gr-led-flare pointer-events-none absolute -inset-[3.5px] rounded-full opacity-0"
        />
        <span
          ref={ledCoreRef}
          data-testid={`council-3d-hud-sla-limiter-gr-led-core-${personaId}`}
          className="council-sla-limiter-gr-led-core relative z-10 block w-[4px] h-[4px] rounded-full"
        />
      </span>
      <span className="relative z-10">{state.badgeLabel}</span>
      {/* Micro bottom hairline GR depth meter + 300ms latched peak-hold marker pip */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute left-[1.5px] right-[1.5px] bottom-[0.5px] h-[1.5px] overflow-visible"
      >
        <span
          ref={grBarRef}
          data-testid={`council-3d-hud-sla-limiter-gr-bar-${personaId}`}
          className="council-sla-limiter-gr-hairline block w-full h-full rounded-full opacity-0"
        />
        <span
          ref={grHoldPipRef}
          data-testid={`council-3d-hud-sla-limiter-gr-hold-pip-${personaId}`}
          className="council-sla-limiter-gr-hold-pip absolute top-[-0.25px] w-[2px] h-[2px] rounded-full opacity-0"
        />
      </span>
    </button>
  );

  return (
    <span
      data-testid={`council-3d-hud-sla-limiter-stack-${personaId}`}
      className={`council-sla-limiter-stack relative flex flex-col gap-[2px] ${
        volumeSliderSlot ? 'w-full min-w-0' : 'shrink-0 items-stretch'
      }`}
      onClick={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {volumeSliderSlot ? (
        <span className="relative flex items-center gap-[3px] min-w-0 w-full">
          {volumeSliderSlot}
          {limiterButton}
        </span>
      ) : (
        limiterButton
      )}

      {/* Compact real-time negative dBFS readout alongside the animated right-to-left GR metering bar underneath LIM */}
      <span
        data-testid={`council-3d-hud-sla-limiter-gr-meter-strip-${personaId}`}
        data-warn-blink-mode={warnBlinkSpec.mode}
        data-warn-blink-hz={warnBlinkSpec.frequencyHz}
        style={
          {
            '--gr-warn-blink-duration': warnBlinkSpec.periodCss,
          } as React.CSSProperties
        }
        className="council-sla-limiter-gr-meter-strip relative flex items-center gap-[3px] min-w-0 w-full h-[9px]"
      >
        <span
          ref={grMeterReadoutRef}
          data-testid={`council-3d-hud-sla-limiter-gr-meter-readout-${personaId}`}
          data-readout-tone={state.mode === 'muted' ? 'muted' : 'idle'}
          data-readout-db={0}
          data-readout-label="-0.0 dBFS"
          title={`Real-time Limiter Gain-Reduction Attenuation Depth in negative dBFS (${personaId})`}
          className="council-sla-limiter-gr-meter-readout shrink-0 inline-flex items-baseline gap-[1.5px] font-mono tabular-nums text-[6.5px] leading-none font-bold tracking-tight whitespace-nowrap select-none [text-shadow:none] text-slate-400"
        >
          <span
            ref={grMeterReadoutValueRef}
            data-testid={`council-3d-hud-sla-limiter-gr-meter-readout-value-${personaId}`}
          >
            -0.0
          </span>
          <span className="text-[5px] font-semibold opacity-75">dBFS</span>
        </span>

        {/* Animated real-time right-to-left Gain-Reduction (GR) attenuation metering bar + -12 dBFS warning LED directly underneath LIM toggle */}
        <span
          ref={grMeterShellRef}
          role="meter"
          aria-label={`Limiter gain-reduction attenuation depth for ${personaId}`}
          aria-valuemin={0}
          aria-valuemax={COUNCIL_LIMITER_GR_METER_MAX_DB}
          aria-valuenow={0}
          aria-valuetext="-0.0 dBFS attenuation (transparent)"
          title={`Real-time Limiter Gain-Reduction Attenuation Meter (0 to -${COUNCIL_LIMITER_GR_METER_MAX_DB.toFixed(0)} dBFS, right-to-left · warning LED blinks at ${warnBlinkSpec.fullLabel} beyond ${COUNCIL_LIMITER_GR_WARNING_THRESHOLD_DB} dBFS)`}
          data-testid={`council-3d-hud-sla-limiter-gr-meter-${personaId}`}
          data-gr-meter-state={state.mode === 'muted' ? 'muted' : 'idle'}
          data-gr-meter-attenuation-pct={0}
          data-gr-meter-peak-pct={0}
          data-gr-meter-db={0}
          data-gr-meter-peak-db={0}
          data-gr-meter-segments-lit={0}
          data-gr-meter-warn-12db="false"
          data-gr-meter-warn-threshold-db={COUNCIL_LIMITER_GR_WARNING_THRESHOLD_DB}
          data-gr-meter-warn-blink-mode={warnBlinkSpec.mode}
          data-gr-meter-warn-blink-hz={warnBlinkSpec.frequencyHz}
          className="council-sla-limiter-gr-meter-row relative flex items-center gap-[1.5px] flex-1 min-w-[24px] h-[5px]"
        >
          {/* Subtle -12 dBFS deep-attenuation warning LED with pulsating radial-gradient burst aura */}
          <span className="relative shrink-0 inline-flex items-center justify-center w-[4px] h-[4px] overflow-visible">
            <span
              ref={grMeterWarnLedAuraRef}
              aria-hidden="true"
              data-testid={`council-3d-hud-sla-limiter-gr-meter-warn-led-aura-${personaId}`}
              data-aura-burst-tier="off"
              data-aura-active="false"
              data-aura-pulsating="false"
              data-aura-intensity="0"
              data-aura-duration="0s"
              className="council-sla-limiter-gr-meter-warn-led-aura pointer-events-none absolute -inset-[5px] z-0 rounded-full opacity-0"
            />
            <span
              ref={grMeterWarnLedRef}
              aria-hidden="true"
              title={`-12 dBFS deep attenuation warning LED · ${warnBlinkSpec.fullLabel} sine-wave pulse (${personaId})`}
              data-testid={`council-3d-hud-sla-limiter-gr-meter-warn-led-${personaId}`}
              data-warn-led-active="false"
              data-warn-led-blinking="false"
              data-warn-threshold-db={COUNCIL_LIMITER_GR_WARNING_THRESHOLD_DB}
              data-warn-blink-mode={warnBlinkSpec.mode}
              data-warn-blink-hz={warnBlinkSpec.frequencyHz}
              data-warn-led-waveform={warnBlinkSpec.waveform}
              data-warn-led-keyframe={warnBlinkSpec.keyframeName}
              data-warn-aura-tier="off"
              data-warn-aura-active="false"
              className="council-sla-limiter-gr-meter-warn-led relative z-10 block w-[4px] h-[4px] rounded-full border border-white/25"
            />
          </span>
          <span
            ref={grMeterTroughRef}
            className="council-sla-limiter-gr-meter-trough relative flex-1 block h-[4.5px] rounded-[2px] bg-[#050811]/95 border border-white/20 overflow-hidden"
          >
            <span
              ref={grMeterFillRef}
              aria-hidden="true"
              data-testid={`council-3d-hud-sla-limiter-gr-meter-fill-${personaId}`}
              className={`council-sla-limiter-gr-meter-fill absolute inset-0 rounded-[1px] opacity-0 ${
                !prefersReducedMotion && state.isEnabled
                  ? 'council-sla-limiter-gr-meter-fill-shimmer'
                  : ''
              }`}
            />
            {/* Subtle -12 dBFS reference threshold hairline (66.7% from right on 0..-18 dBFS scale) */}
            <span
              aria-hidden="true"
              data-testid={`council-3d-hud-sla-limiter-gr-meter-warn-tick-${personaId}`}
              className="council-sla-limiter-gr-meter-warn-tick pointer-events-none absolute top-0 bottom-0 z-10 w-[1px]"
            />
            <span
              ref={grMeterPeakRef}
              aria-hidden="true"
              data-testid={`council-3d-hud-sla-limiter-gr-meter-peak-${personaId}`}
              className="council-sla-limiter-gr-meter-peak pointer-events-none absolute top-0 bottom-0 z-10 w-[1.5px] rounded-full opacity-0"
            />
            {/* 6-segment institutional LED cell divider overlay */}
            <span
              aria-hidden="true"
              className="council-sla-limiter-gr-meter-grid pointer-events-none absolute inset-0 z-20"
            />
          </span>
        </span>
      </span>

      {/* Adjustable -12 dBFS Warning LED Blink Frequency Selector (Slow 1Hz · Normal 2Hz · Rapid 4Hz) */}
      <span
        ref={grMeterBlinkGroupRef}
        role="group"
        aria-label={`-12 dBFS warning LED blink frequency selector for ${personaId}`}
        data-testid={`council-3d-hud-sla-limiter-warn-blink-selector-${personaId}`}
        data-warn-blink-mode={warnBlinkSpec.mode}
        data-warn-blink-hz={warnBlinkSpec.frequencyHz}
        data-warn-active="false"
        className="council-sla-limiter-warn-blink-selector relative flex items-center gap-[3px] min-w-0 w-full h-[12px]"
      >
        <span
          aria-hidden="true"
          title={`Warning LED blink rate when attenuation exceeds ${COUNCIL_LIMITER_GR_WARNING_THRESHOLD_DB} dBFS`}
          className="shrink-0 font-mono text-[5.5px] leading-none font-bold uppercase tracking-tight text-white/65 select-none [text-shadow:none]"
        >
          -12dB
        </span>
        <span className="grid grid-cols-3 gap-[2px] flex-1 min-w-0">
          {COUNCIL_LIMITER_WARN_BLINK_MODES.map((option) => {
            const isSelected = option.mode === warnBlinkSpec.mode;
            return (
              <button
                key={option.mode}
                type="button"
                data-testid={`council-3d-hud-sla-limiter-warn-blink-${personaId}-${option.mode}`}
                data-blink-mode={option.mode}
                data-blink-hz={option.frequencyHz}
                data-blink-selected={String(isSelected)}
                aria-pressed={isSelected}
                aria-label={`${option.fullLabel} warning LED blink frequency for ${personaId}`}
                title={`${option.fullLabel} (${option.periodSec.toFixed(2)}s cycle) · -12 dBFS GR warning LED blink rate`}
                style={
                  {
                    '--blink-opt-accent': option.accentHex,
                  } as React.CSSProperties
                }
                onClick={(e) => {
                  e.stopPropagation();
                  onChangeWarnBlinkMode?.(option.mode);
                }}
                onMouseDown={(e) => e.stopPropagation()}
                onPointerDown={(e) => e.stopPropagation()}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.stopPropagation();
                  }
                }}
                className={`council-sla-limiter-warn-blink-btn relative inline-flex items-center justify-center h-[11px] px-[2px] rounded-[2px] border font-mono text-[5.5px] leading-none font-bold tracking-tight cursor-pointer select-none [text-shadow:none] focus:outline-none focus-visible:ring-1 focus-visible:ring-white/90 ${
                  isSelected
                    ? 'council-sla-limiter-warn-blink-btn-active'
                    : 'council-sla-limiter-warn-blink-btn-idle'
                }`}
              >
                {option.shortLabel}
              </button>
            );
          })}
        </span>
      </span>
    </span>
  );
}
