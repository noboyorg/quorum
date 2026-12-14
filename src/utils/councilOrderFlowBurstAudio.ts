import type { CouncilPersonaSlaPulseSeverity } from './councilPersonaSlaPulse';
import { COUNCIL_ORDER_FLOW_GLOW_SPEC } from './councilPersonaOrderFlowGlow';

export type OrderFlowBurstSynthVoiceId =
  | 'fm-crystal-arp'
  | 'laser-plasma-chirp'
  | 'crimson-resonant-ping'
  | 'solar-triad-shimmer'
  | 'gavel-harmonic-bell'
  | 'hyper-jitter-spark'
  | 'glass-harmonic-pluck';

export interface PersonaBurstSynthProfile {
  voiceId: OrderFlowBurstSynthVoiceId;
  label: string;
  waveform: OscillatorType;
  accentWaveform: OscillatorType;
  baseFreqHz: number;
  harmonicRatios: readonly [number, number, number];
  pitchSweepRatio: number;
  filterType: BiquadFilterType;
  baseFilterCutoffHz: number;
  filterQ: number;
  baseDurationMs: number;
  basePeakGain: number;
  pan: number;
}

export interface OrderFlowBurstSynthEvent {
  personaId: string;
  voiceId: OrderFlowBurstSynthVoiceId;
  voiceLabel: string;
  ordersPerSec: number;
  burstIntensity: number;
  particleCount: number;
  velocitySpreadRatio: number;
  slaSeverity: CouncilPersonaSlaPulseSeverity;
  waveform: OscillatorType;
  accentWaveform: OscillatorType;
  fundamentalHz: number;
  grainFrequenciesHz: number[];
  endFreqHz: number;
  filterType: BiquadFilterType;
  filterCutoffHz: number;
  filterQ: number;
  durationMs: number;
  grainStaggerMs: number;
  peakGain: number;
  pan: number;
  isAuditionPreview: boolean;
}

export interface SynthesizeOrderFlowBurstResult {
  played: boolean;
  reason: 'played' | 'disabled' | 'below-threshold' | 'cooldown' | 'audio-unavailable' | 'error';
  event: OrderFlowBurstSynthEvent;
  scheduledOscillators: number;
}

export const ORDER_FLOW_BURST_AUDIO_COOLDOWN_MS = 1450;

export const PERSONA_ORDER_FLOW_SYNTH_PROFILES: Record<string, PersonaBurstSynthProfile> = {
  'THE QUANT': {
    voiceId: 'fm-crystal-arp',
    label: 'Crystal Arp',
    waveform: 'sine',
    accentWaveform: 'triangle',
    baseFreqHz: 587.33, // D5
    harmonicRatios: [1, 1.5, 2.25], // fifth + ninth crystal sparkle
    pitchSweepRatio: 1.18,
    filterType: 'bandpass',
    baseFilterCutoffHz: 2400,
    filterQ: 2.2,
    baseDurationMs: 220,
    basePeakGain: 0.085,
    pan: -0.45,
  },
  FOMO: {
    voiceId: 'laser-plasma-chirp',
    label: 'Laser Chirp',
    waveform: 'sawtooth',
    accentWaveform: 'sine',
    baseFreqHz: 440, // A4
    harmonicRatios: [1, 1.333, 2.0],
    pitchSweepRatio: 1.52,
    filterType: 'lowpass',
    baseFilterCutoffHz: 2100,
    filterQ: 3.1,
    baseDurationMs: 195,
    basePeakGain: 0.072,
    pan: 0.42,
  },
  RISK: {
    voiceId: 'crimson-resonant-ping',
    label: 'Resonant Ping',
    waveform: 'triangle',
    accentWaveform: 'square',
    baseFreqHz: 329.63, // E4
    harmonicRatios: [1, 1.414, 2.12], // tritone alertness + crisp upper chime
    pitchSweepRatio: 0.86,
    filterType: 'bandpass',
    baseFilterCutoffHz: 1750,
    filterQ: 3.4,
    baseDurationMs: 245,
    basePeakGain: 0.082,
    pan: 0.22,
  },
  GREED: {
    voiceId: 'solar-triad-shimmer',
    label: 'Solar Triad',
    waveform: 'triangle',
    accentWaveform: 'sine',
    baseFreqHz: 523.25, // C5
    harmonicRatios: [1, 1.25, 1.5], // bright major triad
    pitchSweepRatio: 1.24,
    filterType: 'lowpass',
    baseFilterCutoffHz: 2650,
    filterQ: 1.9,
    baseDurationMs: 230,
    basePeakGain: 0.08,
    pan: 0.05,
  },
  'CHAIR MOGGY': {
    voiceId: 'gavel-harmonic-bell',
    label: 'Gavel Bell',
    waveform: 'sine',
    accentWaveform: 'triangle',
    baseFreqHz: 392.0, // G4
    harmonicRatios: [1, 1.5, 2.0],
    pitchSweepRatio: 1.08,
    filterType: 'lowpass',
    baseFilterCutoffHz: 1950,
    filterQ: 1.5,
    baseDurationMs: 255,
    basePeakGain: 0.084,
    pan: -0.25,
  },
  PANIC: {
    voiceId: 'hyper-jitter-spark',
    label: 'Jitter Spark',
    waveform: 'square',
    accentWaveform: 'sawtooth',
    baseFreqHz: 493.88, // B4
    harmonicRatios: [1, 1.189, 1.78],
    pitchSweepRatio: 1.38,
    filterType: 'bandpass',
    baseFilterCutoffHz: 2250,
    filterQ: 3.8,
    baseDurationMs: 185,
    basePeakGain: 0.068,
    pan: 0.52,
  },
  DOUBT: {
    voiceId: 'glass-harmonic-pluck',
    label: 'Glass Pluck',
    waveform: 'sine',
    accentWaveform: 'sine',
    baseFreqHz: 659.25, // E5
    harmonicRatios: [1, 1.2, 1.8],
    pitchSweepRatio: 0.94,
    filterType: 'highpass',
    baseFilterCutoffHz: 520,
    filterQ: 1.4,
    baseDurationMs: 210,
    basePeakGain: 0.075,
    pan: -0.1,
  },
};

const FALLBACK_SYNTH_PROFILE: PersonaBurstSynthProfile = {
  voiceId: 'fm-crystal-arp',
  label: 'Neon Spark',
  waveform: 'triangle',
  accentWaveform: 'sine',
  baseFreqHz: 520,
  harmonicRatios: [1, 1.5, 2.0],
  pitchSweepRatio: 1.15,
  filterType: 'lowpass',
  baseFilterCutoffHz: 2200,
  filterQ: 2.0,
  baseDurationMs: 215,
  basePeakGain: 0.078,
  pan: 0,
};

export function resolvePersonaBurstSynthProfile(
  personaId: string
): PersonaBurstSynthProfile {
  return PERSONA_ORDER_FLOW_SYNTH_PROFILES[personaId] ?? FALLBACK_SYNTH_PROFILE;
}

/**
 * Pure deterministic synthesizer parameter builder mapping a persona's
 * high-frequency order-flow particle burst telemetry into unique acoustic parameters.
 */
export function buildOrderFlowBurstSynthEvent(params: {
  personaId: string;
  ordersPerSec: number;
  burstIntensity: number;
  particleCount: number;
  velocitySpreadRatio?: number;
  slaSeverity?: CouncilPersonaSlaPulseSeverity;
  isAuditionPreview?: boolean;
}): OrderFlowBurstSynthEvent {
  const personaId = String(params.personaId || 'UNKNOWN').trim() || 'UNKNOWN';
  const profile = resolvePersonaBurstSynthProfile(personaId);
  const safeOps = Math.max(0, Math.round(Number(params.ordersPerSec) || 0));
  const clampedIntensity = Math.max(
    0.25,
    Math.min(1, Number(params.burstIntensity) || (params.isAuditionPreview ? 0.55 : 0.4))
  );
  const safeParticles = Math.max(
    4,
    Math.round(Number(params.particleCount) || COUNCIL_ORDER_FLOW_GLOW_SPEC.minBurstParticles)
  );
  const velocitySpreadRatio = Math.max(
    1,
    Math.min(6, Number(params.velocitySpreadRatio) || 1.8)
  );
  const slaSeverity: CouncilPersonaSlaPulseSeverity = params.slaSeverity ?? 'nominal';

  // Pitch rises subtly with excess order-flow burst intensity; critical SLA adds tension shift
  const opsPitchFactor = 1 + Math.min(0.28, clampedIntensity * 0.22);
  const severityPitchShift =
    slaSeverity === 'critical' ? 0.94 : slaSeverity === 'warning' ? 1.05 : 1.0;

  const fundamentalHz = Number(
    (profile.baseFreqHz * opsPitchFactor * severityPitchShift).toFixed(1)
  );

  // Build 3-4 staggered sparkle grain frequencies driven by harmonic ratios + velocity spread
  const extraSparkRatio =
    slaSeverity === 'critical'
      ? 2.67
      : Number((2.0 + Math.min(0.85, (velocitySpreadRatio - 1) * 0.24)).toFixed(3));
  const grainCount = safeParticles >= 18 ? 4 : 3;
  const ratios = [...profile.harmonicRatios, extraSparkRatio].slice(0, grainCount);

  const grainFrequenciesHz = ratios.map((r) =>
    Number(Math.min(4800, Math.max(110, fundamentalHz * r)).toFixed(1))
  );

  const endFreqHz = Number(
    Math.min(
      5200,
      Math.max(90, fundamentalHz * profile.pitchSweepRatio * (1 + clampedIntensity * 0.08))
    ).toFixed(1)
  );

  const filterCutoffHz = Math.round(
    Math.min(
      6200,
      Math.max(
        320,
        profile.baseFilterCutoffHz * (0.85 + clampedIntensity * 0.55) +
          (slaSeverity === 'critical' ? 380 : 0)
      )
    )
  );

  const durationMs = Math.round(
    Math.max(135, Math.min(340, profile.baseDurationMs * (1.12 - clampedIntensity * 0.22)))
  );

  const grainStaggerMs = Math.round(
    Math.max(18, Math.min(46, 44 - clampedIntensity * 20))
  );

  const peakGain = Number(
    Math.max(
      0.03,
      Math.min(0.13, profile.basePeakGain * (0.76 + clampedIntensity * 0.42))
    ).toFixed(4)
  );

  return {
    personaId,
    voiceId: profile.voiceId,
    voiceLabel: profile.label,
    ordersPerSec: safeOps,
    burstIntensity: Number(clampedIntensity.toFixed(3)),
    particleCount: safeParticles,
    velocitySpreadRatio: Number(velocitySpreadRatio.toFixed(2)),
    slaSeverity,
    waveform: profile.waveform,
    accentWaveform: profile.accentWaveform,
    fundamentalHz,
    grainFrequenciesHz,
    endFreqHz,
    filterType: profile.filterType,
    filterCutoffHz,
    filterQ: profile.filterQ,
    durationMs,
    grainStaggerMs,
    peakGain,
    pan: profile.pan,
    isAuditionPreview: Boolean(params.isAuditionPreview),
  };
}

/**
 * Pure cooldown & burst-threshold gate ensuring live particle burst sound effects
 * fire only when toggled ON, strictly above 50 ops (unless audition preview), and outside cooldown.
 */
export function shouldTriggerOrderFlowBurstAudio(params: {
  audioEnabled: boolean;
  personaEnabled: boolean;
  burstActive: boolean;
  nowMs: number;
  lastPlayedMs: number | undefined;
  cooldownMs?: number;
  forceAudition?: boolean;
}): { shouldTrigger: boolean; reason: 'ok' | 'disabled' | 'persona-muted' | 'below-threshold' | 'cooldown' } {
  if (!params.audioEnabled) {
    return { shouldTrigger: false, reason: 'disabled' };
  }
  if (!params.personaEnabled && !params.forceAudition) {
    return { shouldTrigger: false, reason: 'persona-muted' };
  }
  if (!params.burstActive && !params.forceAudition) {
    return { shouldTrigger: false, reason: 'below-threshold' };
  }
  if (!params.forceAudition && typeof params.lastPlayedMs === 'number') {
    const cooldown = params.cooldownMs ?? ORDER_FLOW_BURST_AUDIO_COOLDOWN_MS;
    if (params.nowMs - params.lastPlayedMs < cooldown) {
      return { shouldTrigger: false, reason: 'cooldown' };
    }
  }
  return { shouldTrigger: true, reason: 'ok' };
}

let sharedOrderFlowBurstAudioCtx: any = null;

/**
 * Synthesizes a unique multi-grain Web Audio sound effect for a persona's
 * high-frequency order flow particle burst. Safe in headless/SSR environments.
 */
export function synthesizeOrderFlowBurstSfx(
  event: OrderFlowBurstSynthEvent,
  options?: {
    enabled?: boolean;
    masterVolumeGain?: number;
    customAudioContext?: any;
  }
): SynthesizeOrderFlowBurstResult {
  const enabled = options?.enabled ?? true;
  const masterVolumeGain =
    options?.masterVolumeGain === undefined
      ? 1
      : Math.max(0, Math.min(1, Number(options.masterVolumeGain) || 0));
  if (!enabled || masterVolumeGain <= 0) {
    return {
      played: false,
      reason: 'disabled',
      event,
      scheduledOscillators: 0,
    };
  }

  if (
    !event.isAuditionPreview &&
    event.ordersPerSec <= COUNCIL_ORDER_FLOW_GLOW_SPEC.particleBurstThresholdOps
  ) {
    return {
      played: false,
      reason: 'below-threshold',
      event,
      scheduledOscillators: 0,
    };
  }

  try {
    let ctx = options?.customAudioContext ?? sharedOrderFlowBurstAudioCtx;
    if (!ctx && typeof window !== 'undefined') {
      const AudioCtxCtor =
        (window as any).AudioContext || (window as any).webkitAudioContext;
      if (AudioCtxCtor) {
        ctx = new AudioCtxCtor();
        sharedOrderFlowBurstAudioCtx = ctx;
      }
    }

    if (!ctx) {
      return {
        played: false,
        reason: 'audio-unavailable',
        event,
        scheduledOscillators: 0,
      };
    }

    if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
      Promise.resolve(ctx.resume()).catch(() => {});
    }

    const now = typeof ctx.currentTime === 'number' ? ctx.currentTime : 0;
    const durationSec = event.durationMs / 1000;
    const staggerSec = event.grainStaggerMs / 1000;

    const filter = ctx.createBiquadFilter();
    filter.type = event.filterType;
    filter.frequency.setValueAtTime(event.filterCutoffHz, now);
    if (filter.Q && typeof filter.Q.setValueAtTime === 'function') {
      filter.Q.setValueAtTime(event.filterQ, now);
    }

    const masterGain = ctx.createGain();
    const scaledPeakGain = Math.max(0.0005, event.peakGain * masterVolumeGain);
    masterGain.gain.setValueAtTime(0.0001, now);
    if (typeof masterGain.gain.linearRampToValueAtTime === 'function') {
      masterGain.gain.linearRampToValueAtTime(scaledPeakGain, now + 0.012);
    }
    const totalWindowSec =
      durationSec + staggerSec * Math.max(0, event.grainFrequenciesHz.length - 1);
    if (typeof masterGain.gain.exponentialRampToValueAtTime === 'function') {
      masterGain.gain.exponentialRampToValueAtTime(0.0001, now + totalWindowSec + 0.03);
    }

    let outputNode: any = masterGain;
    if (typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      if (panner.pan && typeof panner.pan.setValueAtTime === 'function') {
        panner.pan.setValueAtTime(event.pan, now);
      }
      masterGain.connect(panner);
      outputNode = panner;
    }

    filter.connect(masterGain);
    outputNode.connect(ctx.destination);

    let scheduledOscillators = 0;

    event.grainFrequenciesHz.forEach((freqHz, idx) => {
      const osc = ctx.createOscillator();
      const grainGain = ctx.createGain();
      const startAt = now + idx * staggerSec;
      const grainDur = Math.max(0.08, durationSec * (idx === 0 ? 1.0 : 0.72));
      const stopAt = startAt + grainDur + 0.02;

      osc.type = idx % 2 === 0 ? event.waveform : event.accentWaveform;
      osc.frequency.setValueAtTime(freqHz, startAt);
      const targetFreq =
        idx === 0
          ? event.endFreqHz
          : Math.min(5400, Math.max(90, freqHz * (event.endFreqHz / Math.max(1, event.fundamentalHz))));
      if (typeof osc.frequency.exponentialRampToValueAtTime === 'function') {
        osc.frequency.exponentialRampToValueAtTime(targetFreq, startAt + grainDur);
      }

      const grainWeight = idx === 0 ? 1.0 : Math.max(0.35, 0.78 - idx * 0.14);
      grainGain.gain.setValueAtTime(0.0001, startAt);
      if (typeof grainGain.gain.linearRampToValueAtTime === 'function') {
        grainGain.gain.linearRampToValueAtTime(grainWeight, startAt + 0.009);
      }
      if (typeof grainGain.gain.exponentialRampToValueAtTime === 'function') {
        grainGain.gain.exponentialRampToValueAtTime(0.0001, stopAt);
      }

      osc.connect(grainGain);
      grainGain.connect(filter);

      osc.start(startAt);
      osc.stop(stopAt + 0.005);
      scheduledOscillators += 1;
    });

    return {
      played: true,
      reason: 'played',
      event,
      scheduledOscillators,
    };
  } catch {
    return {
      played: false,
      reason: 'error',
      event,
      scheduledOscillators: 0,
    };
  }
}
