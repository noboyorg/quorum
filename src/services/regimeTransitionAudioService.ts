import type { MarketStabilityRegime } from '../simulation/engine';
import {
  getBackgroundAudioDuckMultiplier,
  getBackgroundAudioDuckState,
  REGIME_AUDIO_DUCKING_SPEC,
  registerBackgroundAudioDuckTarget,
  registerBackgroundGainNodeForDucking,
  releaseBackgroundAudioDuckImmediately,
  resetBackgroundAudioDuckBusForTest,
  subscribeBackgroundAudioDucking,
  triggerBackgroundAudioDuck,
  type BackgroundAudioDuckTarget,
  type BackgroundMediaElementLike,
} from './backgroundAudioDuckBus.ts';

export {
  getBackgroundAudioDuckMultiplier,
  REGIME_AUDIO_DUCKING_SPEC,
  registerBackgroundAudioDuckTarget,
  registerBackgroundGainNodeForDucking,
  releaseBackgroundAudioDuckImmediately,
  resetBackgroundAudioDuckBusForTest,
  type BackgroundAudioDuckTarget,
  type BackgroundMediaElementLike,
};

export type RegimeAudioVolumePreset = 'soft' | 'medium' | 'clear';

export type RegimeAudioPlaybackReason =
  | 'played'
  | 'muted'
  | 'cooldown'
  | 'not-transition'
  | 'audio-unavailable'
  | 'error';

export interface RegimeAudioAlertPreferences {
  enabled: boolean;
  volumePreset: RegimeAudioVolumePreset;
  volumePct: number;
  autoDucking: boolean;
  cooldownMs: number;
}

export interface RegimeAudioPlaybackResult {
  played: boolean;
  reason: RegimeAudioPlaybackReason;
  signatureId: string;
  toneFrequenciesHz: [number, number];
  peakGain: number;
  durationMs: number;
  timestampMs: number;
  isAudition: boolean;
  duckedBackgroundAudio?: boolean;
  duckFactor?: number;
}

export interface RegimeTransitionAudioServiceState {
  enabled: boolean;
  volumePreset: RegimeAudioVolumePreset;
  volumePct: number;
  autoDucking: boolean;
  isDucking: boolean;
  duckingGainMultiplier: number;
  duckedCount: number;
  cooldownMs: number;
  armedFromStable: boolean;
  lastObservedRegime: MarketStabilityRegime | null;
  lastPlayedAtMs: number | null;
  playedCount: number;
  auditionCount: number;
  lastResult: RegimeAudioPlaybackResult | null;
}

/**
 * Distinct acoustic signature for STABLE -> VOLATILE regime shifts.
 * Designed as a restrained, warm two-tone crystal cadence (D5 -> G#4 with
 * soft 2nd-harmonic shimmer through a 1.8 kHz low-pass filter) so it is
 * unmistakably distinct from the 88 Hz -> 48 Hz critical latency sub-pulse
 * while remaining non-intrusive for long trading sessions.
 */
export const REGIME_STABLE_TO_VOLATILE_CHIME_SPEC = {
  signatureId: 'stable-to-volatile-crystal-cadence',
  label: 'Two-Tone Crystal Cadence (D5 → G#4)',
  tone1Hz: 587.33, // D5
  tone1OvertoneHz: 1174.66, // D6 (soft shimmer)
  tone2Hz: 415.3, // G#4 (subtle tritone tension cue)
  tone2OvertoneHz: 830.61, // G#5
  tone2OffsetSec: 0.135,
  attackSec: 0.012,
  tone1DecaySec: 0.25,
  tone2DecaySec: 0.37,
  totalDurationMs: 520,
  lowPassCutoffHz: 1800,
  basePeakGain: 0.075,
  overtoneGainRatio: 0.22,
  defaultCooldownMs: 4000,
} as const;

export const REGIME_AUDIO_VOLUME_MULTIPLIERS: Record<
  RegimeAudioVolumePreset,
  number
> = {
  soft: 0.55,
  medium: 0.8,
  clear: 1.0,
};

const STORAGE_KEY = 'krypt:regime-transition-audio-prefs:v1';

interface MinimalAudioParam {
  setValueAtTime: (value: number, startTime: number) => void;
  linearRampToValueAtTime?: (value: number, endTime: number) => void;
  exponentialRampToValueAtTime?: (value: number, endTime: number) => void;
}

interface MinimalAudioNode {
  connect: (dest: unknown) => unknown;
}

interface MinimalOscillatorNode extends MinimalAudioNode {
  type: OscillatorType;
  frequency: MinimalAudioParam;
  start: (when?: number) => void;
  stop: (when?: number) => void;
}

interface MinimalGainNode extends MinimalAudioNode {
  gain: MinimalAudioParam;
}

interface MinimalBiquadFilterNode extends MinimalAudioNode {
  type: BiquadFilterType;
  frequency: MinimalAudioParam;
  Q?: MinimalAudioParam;
}

export interface MinimalAudioContext {
  currentTime: number;
  state?: string;
  destination: unknown;
  resume?: () => Promise<void> | void;
  createOscillator: () => MinimalOscillatorNode;
  createGain: () => MinimalGainNode;
  createBiquadFilter: () => MinimalBiquadFilterNode;
}

let sharedRegimeAudioCtx: MinimalAudioContext | null = null;

function resolveSharedAudioContext(
  customAudioContext?: MinimalAudioContext | null
): MinimalAudioContext | null {
  if (customAudioContext) return customAudioContext;
  if (sharedRegimeAudioCtx) return sharedRegimeAudioCtx;
  if (typeof window === 'undefined') return null;
  const AudioCtxCtor =
    (window as unknown as { AudioContext?: new () => MinimalAudioContext })
      .AudioContext ||
    (
      window as unknown as {
        webkitAudioContext?: new () => MinimalAudioContext;
      }
    ).webkitAudioContext;
  if (!AudioCtxCtor) return null;
  try {
    sharedRegimeAudioCtx = new AudioCtxCtor();
    return sharedRegimeAudioCtx;
  } catch {
    return null;
  }
}

export function clampRegimeVolumePct(value: number): number {
  if (!Number.isFinite(value)) return 80;
  return Math.max(0, Math.min(100, Math.round(value)));
}

export function presetToVolumePct(preset: RegimeAudioVolumePreset): number {
  const mult =
    REGIME_AUDIO_VOLUME_MULTIPLIERS[preset] ??
    REGIME_AUDIO_VOLUME_MULTIPLIERS.medium;
  return clampRegimeVolumePct(mult * 100);
}

export function volumePctToPreset(volumePct: number): RegimeAudioVolumePreset {
  const pct = clampRegimeVolumePct(volumePct);
  if (pct <= 60) return 'soft';
  if (pct <= 85) return 'medium';
  return 'clear';
}

export function computeRegimeChimePeakGain(
  volumeOrPreset: RegimeAudioVolumePreset | number
): number {
  const mult =
    typeof volumeOrPreset === 'number'
      ? clampRegimeVolumePct(volumeOrPreset) / 100
      : (REGIME_AUDIO_VOLUME_MULTIPLIERS[volumeOrPreset] ??
        REGIME_AUDIO_VOLUME_MULTIPLIERS.medium);
  return Number(
    (REGIME_STABLE_TO_VOLATILE_CHIME_SPEC.basePeakGain * mult).toFixed(4)
  );
}

function scheduleCrystalCadence(
  ctx: MinimalAudioContext,
  peakGain: number
): void {
  const spec = REGIME_STABLE_TO_VOLATILE_CHIME_SPEC;
  const baseTime = typeof ctx.currentTime === 'number' ? ctx.currentTime : 0;

  // Warm low-pass filter shapes the crystal overtones so the chime stays soft & airy
  const lowPass = ctx.createBiquadFilter();
  lowPass.type = 'lowpass';
  lowPass.frequency.setValueAtTime(spec.lowPassCutoffHz, baseTime);
  if (lowPass.Q && typeof lowPass.Q.setValueAtTime === 'function') {
    lowPass.Q.setValueAtTime(0.7, baseTime);
  }

  const masterGain = ctx.createGain();
  masterGain.gain.setValueAtTime(1.0, baseTime);
  lowPass.connect(masterGain);
  masterGain.connect(ctx.destination);

  const scheduleCrystalTone = (
    startOffsetSec: number,
    fundamentalHz: number,
    overtoneHz: number,
    decaySec: number,
    toneGainMultiplier: number
  ) => {
    const t0 = baseTime + startOffsetSec;
    const tPeak = t0 + spec.attackSec;
    const tEnd = t0 + decaySec;
    const tonePeak = Math.max(0.0005, peakGain * toneGainMultiplier);

    const envGain = ctx.createGain();
    envGain.gain.setValueAtTime(0.0001, t0);
    if (typeof envGain.gain.linearRampToValueAtTime === 'function') {
      envGain.gain.linearRampToValueAtTime(tonePeak, tPeak);
    }
    if (typeof envGain.gain.exponentialRampToValueAtTime === 'function') {
      envGain.gain.exponentialRampToValueAtTime(0.0001, tEnd);
    }
    envGain.connect(lowPass);

    const fundOsc = ctx.createOscillator();
    fundOsc.type = 'sine';
    fundOsc.frequency.setValueAtTime(fundamentalHz, t0);
    fundOsc.connect(envGain);

    const overtoneGain = ctx.createGain();
    overtoneGain.gain.setValueAtTime(spec.overtoneGainRatio, t0);
    overtoneGain.connect(envGain);

    const overtoneOsc = ctx.createOscillator();
    overtoneOsc.type = 'triangle';
    overtoneOsc.frequency.setValueAtTime(overtoneHz, t0);
    overtoneOsc.connect(overtoneGain);

    fundOsc.start(t0);
    overtoneOsc.start(t0);
    fundOsc.stop(tEnd + 0.02);
    overtoneOsc.stop(tEnd + 0.02);
  };

  // Note 1: Warm D5 crystal chime
  scheduleCrystalTone(
    0,
    spec.tone1Hz,
    spec.tone1OvertoneHz,
    spec.tone1DecaySec,
    0.92
  );

  // Note 2: Stepping down to G#4 (distinct non-startling instability cue)
  scheduleCrystalTone(
    spec.tone2OffsetSec,
    spec.tone2Hz,
    spec.tone2OvertoneHz,
    spec.tone2DecaySec,
    1.0
  );
}

export function playStableToVolatileChime(options?: {
  enabled?: boolean;
  volumePreset?: RegimeAudioVolumePreset;
  volumePct?: number;
  autoDucking?: boolean;
  duckHoldMs?: number;
  duckReleaseMs?: number;
  mediaElements?: BackgroundMediaElementLike[];
  isAudition?: boolean;
  nowMs?: number;
  customAudioContext?: MinimalAudioContext | null;
}): RegimeAudioPlaybackResult {
  const enabled = options?.enabled ?? true;
  const volumePreset: RegimeAudioVolumePreset =
    options?.volumePreset ?? 'medium';
  const resolvedVolumePct =
    typeof options?.volumePct === 'number'
      ? clampRegimeVolumePct(options.volumePct)
      : presetToVolumePct(volumePreset);
  const autoDucking = options?.autoDucking ?? true;
  const isAudition = options?.isAudition ?? false;
  const timestampMs = options?.nowMs ?? Date.now();
  const peakGain = computeRegimeChimePeakGain(resolvedVolumePct);
  const spec = REGIME_STABLE_TO_VOLATILE_CHIME_SPEC;

  if ((!enabled && !isAudition) || peakGain <= 0) {
    return {
      played: false,
      reason: 'muted',
      signatureId: spec.signatureId,
      toneFrequenciesHz: [spec.tone1Hz, spec.tone2Hz],
      peakGain,
      durationMs: spec.totalDurationMs,
      timestampMs,
      isAudition,
      duckedBackgroundAudio: false,
      duckFactor: 1.0,
    };
  }

  try {
    const ctx = resolveSharedAudioContext(options?.customAudioContext);
    if (!ctx) {
      return {
        played: false,
        reason: 'audio-unavailable',
        signatureId: spec.signatureId,
        toneFrequenciesHz: [spec.tone1Hz, spec.tone2Hz],
        peakGain,
        durationMs: spec.totalDurationMs,
        timestampMs,
        isAudition,
        duckedBackgroundAudio: false,
        duckFactor: 1.0,
      };
    }

    const engageDucking = () => {
      if (!autoDucking) return;
      triggerBackgroundAudioDuck({
        holdMs: options?.duckHoldMs,
        releaseMs: options?.duckReleaseMs,
        mediaElements: options?.mediaElements,
      });
    };

    if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
      const resumeResult = ctx.resume();
      if (
        resumeResult &&
        typeof (resumeResult as Promise<void>).then === 'function'
      ) {
        (resumeResult as Promise<void>)
          .then(() => {
            try {
              engageDucking();
              scheduleCrystalCadence(ctx, peakGain);
            } catch {
              // Ignore scheduling errors after async resume
            }
          })
          .catch(() => {
            // Autoplay blocked until next user gesture
          });
      } else {
        engageDucking();
        scheduleCrystalCadence(ctx, peakGain);
      }
    } else {
      engageDucking();
      scheduleCrystalCadence(ctx, peakGain);
    }

    return {
      played: true,
      reason: 'played',
      signatureId: spec.signatureId,
      toneFrequenciesHz: [spec.tone1Hz, spec.tone2Hz],
      peakGain,
      durationMs: spec.totalDurationMs,
      timestampMs,
      isAudition,
      duckedBackgroundAudio: autoDucking,
      duckFactor: autoDucking ? REGIME_AUDIO_DUCKING_SPEC.duckFactor : 1.0,
    };
  } catch {
    return {
      played: false,
      reason: 'error',
      signatureId: spec.signatureId,
      toneFrequenciesHz: [spec.tone1Hz, spec.tone2Hz],
      peakGain,
      durationMs: spec.totalDurationMs,
      timestampMs,
      isAudition,
      duckedBackgroundAudio: false,
      duckFactor: 1.0,
    };
  }
}

function loadPersistedPreferences(
  storage?: Pick<Storage, 'getItem'> | null
): Partial<RegimeAudioAlertPreferences> {
  const target =
    storage !== undefined
      ? storage
      : typeof window !== 'undefined'
        ? window.localStorage
        : null;
  if (!target) return {};
  try {
    const raw = target.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Partial<RegimeAudioAlertPreferences>;
    const validPresets: RegimeAudioVolumePreset[] = ['soft', 'medium', 'clear'];
    return {
      enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : undefined,
      volumePreset:
        parsed.volumePreset && validPresets.includes(parsed.volumePreset)
          ? parsed.volumePreset
          : undefined,
      volumePct:
        typeof parsed.volumePct === 'number' && Number.isFinite(parsed.volumePct)
          ? clampRegimeVolumePct(parsed.volumePct)
          : undefined,
      autoDucking:
        typeof parsed.autoDucking === 'boolean'
          ? parsed.autoDucking
          : undefined,
    };
  } catch {
    return {};
  }
}

function persistPreferences(
  prefs: Pick<
    RegimeAudioAlertPreferences,
    'enabled' | 'volumePreset' | 'volumePct' | 'autoDucking'
  >,
  storage?: Pick<Storage, 'setItem'> | null
): void {
  const target =
    storage !== undefined
      ? storage
      : typeof window !== 'undefined'
        ? window.localStorage
        : null;
  if (!target) return;
  try {
    target.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore private-mode / quota storage failures
  }
}

export interface CreateRegimeTransitionAudioServiceOptions {
  initialEnabled?: boolean;
  initialVolumePreset?: RegimeAudioVolumePreset;
  initialVolumePct?: number;
  initialAutoDucking?: boolean;
  duckHoldMs?: number;
  duckReleaseMs?: number;
  cooldownMs?: number;
  customAudioContext?: MinimalAudioContext | null;
  storage?: Pick<Storage, 'getItem' | 'setItem'> | null;
}

export interface RegimeTransitionAudioService {
  getState: () => RegimeTransitionAudioServiceState;
  subscribe: (listener: () => void) => () => void;
  setEnabled: (enabled: boolean) => void;
  toggleEnabled: () => void;
  setVolumePreset: (preset: RegimeAudioVolumePreset) => void;
  setVolumePct: (volumePct: number) => void;
  setAutoDucking: (autoDucking: boolean) => void;
  toggleAutoDucking: () => void;
  installUserGestureUnlock: () => () => void;
  observeRegime: (
    regime: MarketStabilityRegime,
    options?: {
      nowMs?: number;
      hasStableHistoryBaseline?: boolean;
      mediaElements?: BackgroundMediaElementLike[];
    }
  ) => RegimeAudioPlaybackResult | null;
  auditionChime: (options?: {
    nowMs?: number;
    mediaElements?: BackgroundMediaElementLike[];
  }) => RegimeAudioPlaybackResult;
  reset: () => void;
}

export function createRegimeTransitionAudioService(
  options?: CreateRegimeTransitionAudioServiceOptions
): RegimeTransitionAudioService {
  const persisted = loadPersistedPreferences(options?.storage);
  const defaultEnabled = persisted.enabled ?? options?.initialEnabled ?? true;
  const initialPreset =
    persisted.volumePreset ?? options?.initialVolumePreset ?? 'medium';
  const defaultVolumePct =
    persisted.volumePct ??
    (typeof options?.initialVolumePct === 'number'
      ? clampRegimeVolumePct(options.initialVolumePct)
      : presetToVolumePct(initialPreset));
  const defaultVolumePreset =
    persisted.volumePct !== undefined ||
    typeof options?.initialVolumePct === 'number'
      ? volumePctToPreset(defaultVolumePct)
      : initialPreset;
  const defaultAutoDucking =
    persisted.autoDucking ?? options?.initialAutoDucking ?? true;
  const defaultCooldownMs =
    options?.cooldownMs ?? REGIME_STABLE_TO_VOLATILE_CHIME_SPEC.defaultCooldownMs;
  const initialDuckBus = getBackgroundAudioDuckState();

  let state: RegimeTransitionAudioServiceState = {
    enabled: defaultEnabled,
    volumePreset: defaultVolumePreset,
    volumePct: defaultVolumePct,
    autoDucking: defaultAutoDucking,
    isDucking: initialDuckBus.active,
    duckingGainMultiplier: initialDuckBus.currentMultiplier,
    duckedCount: 0,
    cooldownMs: defaultCooldownMs,
    armedFromStable: false,
    lastObservedRegime: null,
    lastPlayedAtMs: null,
    playedCount: 0,
    auditionCount: 0,
    lastResult: null,
  };

  let lastNonZeroVolumePct = defaultVolumePct > 0 ? defaultVolumePct : 80;

  const listeners = new Set<() => void>();
  let unlockInstalled = false;

  const emit = () => {
    for (const listener of listeners) {
      listener();
    }
  };

  const updateState = (
    patch: Partial<RegimeTransitionAudioServiceState>
  ): void => {
    state = { ...state, ...patch };
    emit();
  };

  subscribeBackgroundAudioDucking(() => {
    const bus = getBackgroundAudioDuckState();
    if (
      state.isDucking !== bus.active ||
      state.duckingGainMultiplier !== bus.currentMultiplier
    ) {
      updateState({
        isDucking: bus.active,
        duckingGainMultiplier: bus.currentMultiplier,
      });
    }
  });

  const setEnabled = (enabled: boolean) => {
    if (state.enabled === enabled && (!enabled || state.volumePct > 0)) return;
    const nextVolumePct =
      enabled && state.volumePct === 0 ? lastNonZeroVolumePct : state.volumePct;
    const nextVolumePreset = volumePctToPreset(nextVolumePct);
    updateState({
      enabled,
      volumePct: nextVolumePct,
      volumePreset: nextVolumePreset,
    });
    persistPreferences(
      {
        enabled,
        volumePreset: nextVolumePreset,
        volumePct: nextVolumePct,
        autoDucking: state.autoDucking,
      },
      options?.storage
    );
  };

  const toggleEnabled = () => {
    setEnabled(!state.enabled);
  };

  const setVolumePreset = (volumePreset: RegimeAudioVolumePreset) => {
    const nextVolumePct = presetToVolumePct(volumePreset);
    if (nextVolumePct > 0) {
      lastNonZeroVolumePct = nextVolumePct;
    }
    if (
      state.volumePreset === volumePreset &&
      state.volumePct === nextVolumePct
    ) {
      return;
    }
    updateState({ volumePreset, volumePct: nextVolumePct });
    persistPreferences(
      {
        enabled: state.enabled,
        volumePreset,
        volumePct: nextVolumePct,
        autoDucking: state.autoDucking,
      },
      options?.storage
    );
  };

  const setVolumePct = (rawVolumePct: number) => {
    const nextVolumePct = clampRegimeVolumePct(rawVolumePct);
    if (nextVolumePct > 0) {
      lastNonZeroVolumePct = nextVolumePct;
    }
    const nextVolumePreset = volumePctToPreset(nextVolumePct);
    const nextEnabled = nextVolumePct === 0 ? false : true;
    if (
      state.volumePct === nextVolumePct &&
      state.volumePreset === nextVolumePreset &&
      state.enabled === nextEnabled
    ) {
      return;
    }
    updateState({
      volumePct: nextVolumePct,
      volumePreset: nextVolumePreset,
      enabled: nextEnabled,
    });
    persistPreferences(
      {
        enabled: nextEnabled,
        volumePreset: nextVolumePreset,
        volumePct: nextVolumePct,
        autoDucking: state.autoDucking,
      },
      options?.storage
    );
  };

  const setAutoDucking = (autoDucking: boolean) => {
    if (state.autoDucking === autoDucking) return;
    if (!autoDucking && state.isDucking) {
      releaseBackgroundAudioDuckImmediately();
    }
    updateState({ autoDucking });
    persistPreferences(
      {
        enabled: state.enabled,
        volumePreset: state.volumePreset,
        volumePct: state.volumePct,
        autoDucking,
      },
      options?.storage
    );
  };

  const toggleAutoDucking = () => {
    setAutoDucking(!state.autoDucking);
  };

  const installUserGestureUnlock = () => {
    if (typeof window === 'undefined' || unlockInstalled) {
      return () => {};
    }
    unlockInstalled = true;
    const gestureEvents: Array<keyof WindowEventMap> = [
      'pointerdown',
      'keydown',
      'click',
      'touchstart',
    ];
    const detachGestures = () => {
      for (const evt of gestureEvents) {
        window.removeEventListener(evt, handleUnlock);
      }
    };
    const handleUnlock = () => {
      const ctx = resolveSharedAudioContext(options?.customAudioContext);
      if (!ctx) return;
      if (ctx.state === 'running') {
        detachGestures();
        return;
      }
      if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
        Promise.resolve(ctx.resume())
          .then(() => {
            if (ctx.state === 'running') {
              detachGestures();
            }
          })
          .catch(() => {});
      }
    };
    const handleVisibilityChange = () => {
      if (
        typeof document !== 'undefined' &&
        document.visibilityState === 'visible' &&
        state.enabled
      ) {
        const ctx = resolveSharedAudioContext(options?.customAudioContext);
        if (ctx && ctx.state === 'suspended' && typeof ctx.resume === 'function') {
          Promise.resolve(ctx.resume()).catch(() => {});
        }
      }
    };
    for (const evt of gestureEvents) {
      window.addEventListener(evt, handleUnlock, { passive: true });
    }
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityChange);
    }
    return () => {
      unlockInstalled = false;
      detachGestures();
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      }
    };
  };

  const observeRegime = (
    regime: MarketStabilityRegime,
    observeOpts?: {
      nowMs?: number;
      hasStableHistoryBaseline?: boolean;
      mediaElements?: BackgroundMediaElementLike[];
    }
  ): RegimeAudioPlaybackResult | null => {
    const nowMs = observeOpts?.nowMs ?? Date.now();
    const prevRegime = state.lastObservedRegime;

    // Entering or remaining in STABLE arms the monitor for the next STABLE -> VOLATILE shift
    if (regime === 'STABLE') {
      if (!state.armedFromStable || prevRegime !== 'STABLE') {
        updateState({
          armedFromStable: true,
          lastObservedRegime: 'STABLE',
        });
      }
      return null;
    }

    // DRIFTING preserves any armed STABLE baseline; if opening mid-DRIFTING with STABLE in the
    // 15m progression history, arm immediately so an escalation to VOLATILE fires in sync with the chart.
    if (regime === 'DRIFTING') {
      const shouldArmFromHistory =
        prevRegime === null &&
        !state.armedFromStable &&
        Boolean(observeOpts?.hasStableHistoryBaseline);
      if (prevRegime !== 'DRIFTING' || shouldArmFromHistory) {
        updateState({
          armedFromStable: shouldArmFromHistory ? true : state.armedFromStable,
          lastObservedRegime: 'DRIFTING',
        });
      }
      return null;
    }

    // VOLATILE reached
    const isFreshTransitionFromStable =
      prevRegime === 'STABLE' || state.armedFromStable;

    if (!isFreshTransitionFromStable) {
      if (prevRegime !== 'VOLATILE') {
        updateState({ lastObservedRegime: 'VOLATILE' });
      }
      return null;
    }

    // Disarm immediately so consecutive VOLATILE ticks never repeat the chime
    const inCooldown =
      state.lastPlayedAtMs !== null &&
      nowMs - state.lastPlayedAtMs < state.cooldownMs;

    if (!state.enabled || state.volumePct <= 0) {
      const mutedRes: RegimeAudioPlaybackResult = {
        played: false,
        reason: 'muted',
        signatureId: REGIME_STABLE_TO_VOLATILE_CHIME_SPEC.signatureId,
        toneFrequenciesHz: [
          REGIME_STABLE_TO_VOLATILE_CHIME_SPEC.tone1Hz,
          REGIME_STABLE_TO_VOLATILE_CHIME_SPEC.tone2Hz,
        ],
        peakGain: computeRegimeChimePeakGain(state.volumePct),
        durationMs: REGIME_STABLE_TO_VOLATILE_CHIME_SPEC.totalDurationMs,
        timestampMs: nowMs,
        isAudition: false,
      };
      updateState({
        armedFromStable: false,
        lastObservedRegime: 'VOLATILE',
        lastResult: mutedRes,
      });
      return mutedRes;
    }

    if (inCooldown) {
      const cooldownRes: RegimeAudioPlaybackResult = {
        played: false,
        reason: 'cooldown',
        signatureId: REGIME_STABLE_TO_VOLATILE_CHIME_SPEC.signatureId,
        toneFrequenciesHz: [
          REGIME_STABLE_TO_VOLATILE_CHIME_SPEC.tone1Hz,
          REGIME_STABLE_TO_VOLATILE_CHIME_SPEC.tone2Hz,
        ],
        peakGain: computeRegimeChimePeakGain(state.volumePct),
        durationMs: REGIME_STABLE_TO_VOLATILE_CHIME_SPEC.totalDurationMs,
        timestampMs: nowMs,
        isAudition: false,
      };
      updateState({
        armedFromStable: false,
        lastObservedRegime: 'VOLATILE',
        lastResult: cooldownRes,
      });
      return cooldownRes;
    }

    const result = playStableToVolatileChime({
      enabled: true,
      volumePreset: state.volumePreset,
      volumePct: state.volumePct,
      autoDucking: state.autoDucking,
      duckHoldMs: options?.duckHoldMs,
      duckReleaseMs: options?.duckReleaseMs,
      mediaElements: observeOpts?.mediaElements,
      isAudition: false,
      nowMs,
      customAudioContext: options?.customAudioContext,
    });

    const bus = getBackgroundAudioDuckState();
    updateState({
      armedFromStable: false,
      lastObservedRegime: 'VOLATILE',
      lastPlayedAtMs: result.played ? nowMs : state.lastPlayedAtMs,
      playedCount: result.played ? state.playedCount + 1 : state.playedCount,
      duckedCount:
        result.played && result.duckedBackgroundAudio
          ? state.duckedCount + 1
          : state.duckedCount,
      isDucking: bus.active,
      duckingGainMultiplier: bus.currentMultiplier,
      lastResult: result,
    });

    return result;
  };

  const auditionChime = (auditionOpts?: {
    nowMs?: number;
    mediaElements?: BackgroundMediaElementLike[];
  }): RegimeAudioPlaybackResult => {
    const nowMs = auditionOpts?.nowMs ?? Date.now();
    const auditionVolumePct =
      state.volumePct > 0 ? state.volumePct : lastNonZeroVolumePct;
    const result = playStableToVolatileChime({
      enabled: true,
      volumePreset: state.volumePreset,
      volumePct: auditionVolumePct,
      autoDucking: state.autoDucking,
      duckHoldMs: options?.duckHoldMs,
      duckReleaseMs: options?.duckReleaseMs,
      mediaElements: auditionOpts?.mediaElements,
      isAudition: true,
      nowMs,
      customAudioContext: options?.customAudioContext,
    });
    const bus = getBackgroundAudioDuckState();
    updateState({
      auditionCount: result.played
        ? state.auditionCount + 1
        : state.auditionCount,
      duckedCount:
        result.played && result.duckedBackgroundAudio
          ? state.duckedCount + 1
          : state.duckedCount,
      isDucking: bus.active,
      duckingGainMultiplier: bus.currentMultiplier,
      lastResult: result,
    });
    return result;
  };

  const reset = () => {
    releaseBackgroundAudioDuckImmediately();
    state = {
      enabled: defaultEnabled,
      volumePreset: defaultVolumePreset,
      volumePct: defaultVolumePct,
      autoDucking: defaultAutoDucking,
      isDucking: false,
      duckingGainMultiplier: 1.0,
      duckedCount: 0,
      cooldownMs: defaultCooldownMs,
      armedFromStable: false,
      lastObservedRegime: null,
      lastPlayedAtMs: null,
      playedCount: 0,
      auditionCount: 0,
      lastResult: null,
    };
    emit();
  };

  return {
    getState: () => state,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    setEnabled,
    toggleEnabled,
    setVolumePreset,
    setVolumePct,
    setAutoDucking,
    toggleAutoDucking,
    installUserGestureUnlock,
    observeRegime,
    auditionChime,
    reset,
  };
}

export const regimeTransitionAudioService = createRegimeTransitionAudioService();
