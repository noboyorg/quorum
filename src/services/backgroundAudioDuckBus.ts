export interface BackgroundAudioDuckTarget {
  id?: string;
  applyDuck: (duckFactor: number, attackMs: number) => void;
  releaseDuck: (releaseMs: number) => void;
}

export interface BackgroundMediaElementLike {
  volume: number;
  muted?: boolean;
  paused?: boolean;
}

export const REGIME_AUDIO_DUCKING_SPEC = {
  duckFactor: 0.25, // -12 dB attenuation of other background app sounds
  attackMs: 35,
  holdMs: 560, // Covers the full 520ms STABLE -> VOLATILE crystal cadence + tail
  releaseMs: 340,
} as const;

export interface DuckWindowOptions {
  duckFactor?: number;
  attackMs?: number;
  holdMs?: number;
  releaseMs?: number;
  mediaElements?: BackgroundMediaElementLike[];
}

interface DuckBusState {
  active: boolean;
  currentMultiplier: number;
  duckCount: number;
  releaseAtMs: number | null;
}

const registeredTargets = new Set<BackgroundAudioDuckTarget>();
const stateListeners = new Set<() => void>();
const savedMediaVolumes = new Map<BackgroundMediaElementLike, number>();

let duckReleaseTimer: ReturnType<typeof setTimeout> | null = null;
let duckFinishTimer: ReturnType<typeof setTimeout> | null = null;

let busState: DuckBusState = {
  active: false,
  currentMultiplier: 1.0,
  duckCount: 0,
  releaseAtMs: null,
};

function emitBusState(): void {
  for (const listener of stateListeners) {
    try {
      listener();
    } catch {
      // Ignore subscriber errors
    }
  }
}

function queryDocumentMediaElements(): BackgroundMediaElementLike[] {
  if (typeof document === 'undefined' || typeof document.querySelectorAll !== 'function') {
    return [];
  }
  try {
    return Array.from(
      document.querySelectorAll('audio, video')
    ) as unknown as BackgroundMediaElementLike[];
  } catch {
    return [];
  }
}

export function getBackgroundAudioDuckState(): DuckBusState {
  return busState;
}

export function getBackgroundAudioDuckMultiplier(): number {
  return busState.currentMultiplier;
}

export function subscribeBackgroundAudioDucking(listener: () => void): () => void {
  stateListeners.add(listener);
  return () => {
    stateListeners.delete(listener);
  };
}

export function registerBackgroundAudioDuckTarget(
  target: BackgroundAudioDuckTarget
): () => void {
  registeredTargets.add(target);
  if (busState.active) {
    try {
      target.applyDuck(busState.currentMultiplier, REGIME_AUDIO_DUCKING_SPEC.attackMs);
    } catch {
      // Ignore target errors
    }
  }
  return () => {
    registeredTargets.delete(target);
  };
}

export function registerBackgroundGainNodeForDucking(
  gainNode: {
    gain: {
      value?: number;
      setValueAtTime?: (v: number, t: number) => void;
      linearRampToValueAtTime?: (v: number, t: number) => void;
      cancelScheduledValues?: (t: number) => void;
    };
  },
  audioCtx: { currentTime?: number } | null | undefined,
  baseGain = 1.0
): () => void {
  const safeBase = Math.max(0.0001, baseGain);
  return registerBackgroundAudioDuckTarget({
    applyDuck: (duckFactor, attackMs) => {
      const now = typeof audioCtx?.currentTime === 'number' ? audioCtx.currentTime : 0;
      const targetVal = Math.max(0.0001, safeBase * duckFactor);
      if (typeof gainNode.gain.cancelScheduledValues === 'function') {
        gainNode.gain.cancelScheduledValues(now);
      }
      if (typeof gainNode.gain.setValueAtTime === 'function') {
        const current =
          typeof gainNode.gain.value === 'number' && Number.isFinite(gainNode.gain.value)
            ? gainNode.gain.value
            : safeBase;
        gainNode.gain.setValueAtTime(current, now);
      }
      if (typeof gainNode.gain.linearRampToValueAtTime === 'function') {
        gainNode.gain.linearRampToValueAtTime(targetVal, now + attackMs / 1000);
      } else if (typeof gainNode.gain.setValueAtTime === 'function') {
        gainNode.gain.setValueAtTime(targetVal, now);
      }
    },
    releaseDuck: (releaseMs) => {
      const now = typeof audioCtx?.currentTime === 'number' ? audioCtx.currentTime : 0;
      if (typeof gainNode.gain.linearRampToValueAtTime === 'function') {
        gainNode.gain.linearRampToValueAtTime(safeBase, now + releaseMs / 1000);
      } else if (typeof gainNode.gain.setValueAtTime === 'function') {
        gainNode.gain.setValueAtTime(safeBase, now);
      }
    },
  });
}

export function releaseBackgroundAudioDuckImmediately(): void {
  if (duckReleaseTimer !== null) {
    clearTimeout(duckReleaseTimer);
    duckReleaseTimer = null;
  }
  if (duckFinishTimer !== null) {
    clearTimeout(duckFinishTimer);
    duckFinishTimer = null;
  }

  for (const [el, origVolume] of savedMediaVolumes.entries()) {
    try {
      el.volume = Math.max(0, Math.min(1, origVolume));
    } catch {
      // Ignore detached media errors
    }
  }
  savedMediaVolumes.clear();

  for (const target of registeredTargets) {
    try {
      target.releaseDuck(0);
    } catch {
      // Ignore target errors
    }
  }

  if (busState.active || busState.currentMultiplier !== 1.0) {
    busState = {
      ...busState,
      active: false,
      currentMultiplier: 1.0,
      releaseAtMs: null,
    };
    emitBusState();
  }
}

export function triggerBackgroundAudioDuck(options?: DuckWindowOptions): {
  duckFactor: number;
  holdMs: number;
  releaseMs: number;
  affectedTargets: number;
  affectedMediaElements: number;
} {
  const duckFactor = Math.max(
    0.05,
    Math.min(0.95, options?.duckFactor ?? REGIME_AUDIO_DUCKING_SPEC.duckFactor)
  );
  const attackMs = Math.max(0, options?.attackMs ?? REGIME_AUDIO_DUCKING_SPEC.attackMs);
  const holdMs = Math.max(20, options?.holdMs ?? REGIME_AUDIO_DUCKING_SPEC.holdMs);
  const releaseMs = Math.max(0, options?.releaseMs ?? REGIME_AUDIO_DUCKING_SPEC.releaseMs);

  // Clear existing timers so overlapping chimes extend the ducking window cleanly
  if (duckReleaseTimer !== null) {
    clearTimeout(duckReleaseTimer);
    duckReleaseTimer = null;
  }
  if (duckFinishTimer !== null) {
    clearTimeout(duckFinishTimer);
    duckFinishTimer = null;
  }

  // Attenuate any active HTML <audio>/<video> elements without compounding on overlaps
  const mediaEls = options?.mediaElements ?? queryDocumentMediaElements();
  let affectedMediaElements = 0;
  for (const el of mediaEls) {
    if (!el || typeof el.volume !== 'number' || !Number.isFinite(el.volume)) continue;
    if (!savedMediaVolumes.has(el)) {
      savedMediaVolumes.set(el, Math.max(0, Math.min(1, el.volume)));
    }
    const origVol = savedMediaVolumes.get(el) ?? el.volume;
    try {
      el.volume = Number(Math.max(0, Math.min(1, origVol * duckFactor)).toFixed(4));
      affectedMediaElements += 1;
    } catch {
      // Ignore read-only media volume errors (e.g., iOS Safari)
    }
  }

  // Notify registered Web Audio background targets
  let affectedTargets = 0;
  for (const target of registeredTargets) {
    try {
      target.applyDuck(duckFactor, attackMs);
      affectedTargets += 1;
    } catch {
      // Ignore individual target failures
    }
  }

  busState = {
    active: true,
    currentMultiplier: duckFactor,
    duckCount: busState.duckCount + 1,
    releaseAtMs: Date.now() + holdMs + releaseMs,
  };
  emitBusState();

  duckReleaseTimer = setTimeout(() => {
    duckReleaseTimer = null;

    for (const target of registeredTargets) {
      try {
        target.releaseDuck(releaseMs);
      } catch {
        // Ignore target failures
      }
    }

    for (const [el, origVolume] of savedMediaVolumes.entries()) {
      try {
        el.volume = Math.max(0, Math.min(1, origVolume));
      } catch {
        // Ignore media restore errors
      }
    }
    savedMediaVolumes.clear();

    if (releaseMs > 0) {
      duckFinishTimer = setTimeout(() => {
        duckFinishTimer = null;
        busState = {
          ...busState,
          active: false,
          currentMultiplier: 1.0,
          releaseAtMs: null,
        };
        emitBusState();
      }, releaseMs);
      if (typeof (duckFinishTimer as unknown as { unref?: () => void }).unref === 'function') {
        (duckFinishTimer as unknown as { unref: () => void }).unref();
      }
    } else {
      busState = {
        ...busState,
        active: false,
        currentMultiplier: 1.0,
        releaseAtMs: null,
      };
      emitBusState();
    }
  }, holdMs);

  if (typeof (duckReleaseTimer as unknown as { unref?: () => void }).unref === 'function') {
    (duckReleaseTimer as unknown as { unref: () => void }).unref();
  }

  return {
    duckFactor,
    holdMs,
    releaseMs,
    affectedTargets,
    affectedMediaElements,
  };
}

export function resetBackgroundAudioDuckBusForTest(): void {
  releaseBackgroundAudioDuckImmediately();
  registeredTargets.clear();
  busState = {
    active: false,
    currentMultiplier: 1.0,
    duckCount: 0,
    releaseAtMs: null,
  };
  emitBusState();
}
