import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeRegimeChimePeakGain,
  createRegimeTransitionAudioService,
  getBackgroundAudioDuckMultiplier,
  MinimalAudioContext,
  playStableToVolatileChime,
  REGIME_AUDIO_DUCKING_SPEC,
  REGIME_STABLE_TO_VOLATILE_CHIME_SPEC,
  registerBackgroundAudioDuckTarget,
  resetBackgroundAudioDuckBusForTest,
} from './regimeTransitionAudioService';
import { triggerCriticalFlashLowFrequencyPulse } from '../simulation/engine';

function createMockAudioContext(initialState: 'running' | 'suspended' = 'running') {
  const oscillators: Array<{
    type: OscillatorType;
    frequencies: Array<{ value: number; time: number }>;
    startedAt: number | null;
    stoppedAt: number | null;
  }> = [];
  const gains: Array<{
    values: Array<{ value: number; time: number }>;
    linearRamps: Array<{ value: number; time: number }>;
    expRamps: Array<{ value: number; time: number }>;
  }> = [];
  const filters: Array<{
    type: BiquadFilterType;
    cutoffHz: number | null;
  }> = [];
  let resumeCalls = 0;

  const ctx: MinimalAudioContext = {
    currentTime: 10.0,
    state: initialState,
    destination: { id: 'mock-destination' },
    resume: () => {
      resumeCalls += 1;
      ctx.state = 'running';
    },
    createOscillator: () => {
      const rec = {
        type: 'sine' as OscillatorType,
        frequencies: [] as Array<{ value: number; time: number }>,
        startedAt: null as number | null,
        stoppedAt: null as number | null,
      };
      oscillators.push(rec);
      return {
        get type() {
          return rec.type;
        },
        set type(next: OscillatorType) {
          rec.type = next;
        },
        frequency: {
          setValueAtTime: (value: number, time: number) => {
            rec.frequencies.push({ value, time });
          },
        },
        connect: () => ({}),
        start: (when?: number) => {
          rec.startedAt = when ?? 0;
        },
        stop: (when?: number) => {
          rec.stoppedAt = when ?? 0;
        },
      };
    },
    createGain: () => {
      const rec = {
        values: [] as Array<{ value: number; time: number }>,
        linearRamps: [] as Array<{ value: number; time: number }>,
        expRamps: [] as Array<{ value: number; time: number }>,
      };
      gains.push(rec);
      return {
        gain: {
          setValueAtTime: (value: number, time: number) => {
            rec.values.push({ value, time });
          },
          linearRampToValueAtTime: (value: number, time: number) => {
            rec.linearRamps.push({ value, time });
          },
          exponentialRampToValueAtTime: (value: number, time: number) => {
            rec.expRamps.push({ value, time });
          },
        },
        connect: () => ({}),
      };
    },
    createBiquadFilter: () => {
      const rec = {
        type: 'lowpass' as BiquadFilterType,
        cutoffHz: null as number | null,
      };
      filters.push(rec);
      return {
        get type() {
          return rec.type;
        },
        set type(next: BiquadFilterType) {
          rec.type = next;
        },
        frequency: {
          setValueAtTime: (value: number) => {
            rec.cutoffHz = value;
          },
        },
        Q: {
          setValueAtTime: () => {},
        },
        connect: () => ({}),
      };
    },
  };

  return {
    ctx,
    oscillators,
    gains,
    filters,
    getResumeCalls: () => resumeCalls,
  };
}

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, val: string) => {
      map.set(key, val);
    },
  };
}

test('playStableToVolatileChime synthesizes a unique subtle two-tone crystal cadence (D5 -> G#4)', () => {
  const mock = createMockAudioContext('suspended');
  const result = playStableToVolatileChime({
    enabled: true,
    volumePreset: 'medium',
    nowMs: 1000,
    customAudioContext: mock.ctx,
  });

  assert.equal(result.played, true);
  assert.equal(result.reason, 'played');
  assert.equal(
    result.signatureId,
    REGIME_STABLE_TO_VOLATILE_CHIME_SPEC.signatureId
  );
  assert.deepEqual(result.toneFrequenciesHz, [587.33, 415.3]);
  assert.equal(mock.getResumeCalls(), 1);
  // Subtle non-intrusive gain ceiling (<= 0.08)
  assert.ok(result.peakGain > 0 && result.peakGain <= 0.08);

  // Two notes x (fundamental sine + triangle overtone) = 4 oscillators
  assert.equal(mock.oscillators.length, 4);
  assert.equal(mock.oscillators[0].type, 'sine');
  assert.equal(mock.oscillators[0].frequencies[0].value, 587.33);
  assert.equal(mock.oscillators[1].type, 'triangle');
  assert.equal(mock.oscillators[1].frequencies[0].value, 1174.66);
  assert.equal(mock.oscillators[2].type, 'sine');
  assert.equal(mock.oscillators[2].frequencies[0].value, 415.3);
  assert.equal(mock.oscillators[3].type, 'triangle');
  assert.equal(mock.oscillators[3].frequencies[0].value, 830.61);

  // Warm 1800 Hz low-pass filter softens overtones
  assert.equal(mock.filters.length, 1);
  assert.equal(mock.filters[0].type, 'lowpass');
  assert.equal(mock.filters[0].cutoffHz, 1800);

  // Second note starts after tone2OffsetSec
  assert.ok(
    (mock.oscillators[2].startedAt ?? 0) > (mock.oscillators[0].startedAt ?? 0)
  );
});

test('observeRegime arms on STABLE, fires once on STABLE -> VOLATILE, suppresses VOLATILE repeats, and re-arms on STABLE', () => {
  const mock = createMockAudioContext();
  const svc = createRegimeTransitionAudioService({
    customAudioContext: mock.ctx,
    storage: createMemoryStorage(),
    cooldownMs: 3000,
  });

  // Initial VOLATILE without prior STABLE must not fire
  assert.equal(svc.observeRegime('VOLATILE', { nowMs: 1000 }), null);
  assert.equal(svc.getState().playedCount, 0);

  // Entering STABLE arms the monitor
  assert.equal(svc.observeRegime('STABLE', { nowMs: 2000 }), null);
  assert.equal(svc.getState().armedFromStable, true);

  // Transition STABLE -> VOLATILE triggers unique chime
  const fired = svc.observeRegime('VOLATILE', { nowMs: 3000 });
  assert.ok(fired);
  assert.equal(fired.played, true);
  assert.equal(fired.reason, 'played');
  assert.equal(svc.getState().playedCount, 1);
  assert.equal(svc.getState().armedFromStable, false);

  // Consecutive VOLATILE ticks do not re-trigger
  assert.equal(svc.observeRegime('VOLATILE', { nowMs: 8000 }), null);
  assert.equal(svc.getState().playedCount, 1);

  // Escalated STABLE -> DRIFTING -> VOLATILE after cooldown re-triggers cleanly
  svc.observeRegime('STABLE', { nowMs: 9000 });
  svc.observeRegime('DRIFTING', { nowMs: 10000 });
  const escalated = svc.observeRegime('VOLATILE', { nowMs: 11000 });
  assert.ok(escalated);
  assert.equal(escalated.played, true);
  assert.equal(svc.getState().playedCount, 2);
});

test('observeRegime enforces cooldown against rapid threshold flapping and respects mute toggle', () => {
  const mock = createMockAudioContext();
  const storage = createMemoryStorage();
  const svc = createRegimeTransitionAudioService({
    customAudioContext: mock.ctx,
    storage,
    cooldownMs: 5000,
  });

  svc.observeRegime('STABLE', { nowMs: 1000 });
  const first = svc.observeRegime('VOLATILE', { nowMs: 2000 });
  assert.equal(first?.played, true);
  assert.equal(svc.getState().playedCount, 1);

  // Rapid flip back to STABLE and VOLATILE within 5000ms cooldown is suppressed
  svc.observeRegime('STABLE', { nowMs: 3000 });
  const suppressed = svc.observeRegime('VOLATILE', { nowMs: 4000 });
  assert.equal(suppressed?.played, false);
  assert.equal(suppressed?.reason, 'cooldown');
  assert.equal(svc.getState().playedCount, 1);

  // Mute suppresses automatic transition even after cooldown
  svc.setEnabled(false);
  svc.observeRegime('STABLE', { nowMs: 10000 });
  const muted = svc.observeRegime('VOLATILE', { nowMs: 11000 });
  assert.equal(muted?.played, false);
  assert.equal(muted?.reason, 'muted');
  assert.equal(svc.getState().playedCount, 1);

  // Explicit audition still plays for user preview when requested
  const preview = svc.auditionChime({ nowMs: 12000 });
  assert.equal(preview.played, true);
  assert.equal(preview.isAudition, true);
  assert.equal(svc.getState().auditionCount, 1);

  // Persisted preferences restore across service instances
  svc.setVolumePreset('soft');
  const restored = createRegimeTransitionAudioService({
    customAudioContext: mock.ctx,
    storage,
  });
  assert.equal(restored.getState().enabled, false);
  assert.equal(restored.getState().volumePreset, 'soft');
});

test('volume presets scale peak gain monotonically within subtle ceiling and handle unavailable AudioContext gracefully', () => {
  const softGain = computeRegimeChimePeakGain('soft');
  const medGain = computeRegimeChimePeakGain('medium');
  const clearGain = computeRegimeChimePeakGain('clear');

  assert.ok(softGain < medGain && medGain < clearGain);
  assert.ok(clearGain <= 0.08);

  const unavailable = playStableToVolatileChime({
    enabled: true,
    customAudioContext: null,
  });
  assert.equal(unavailable.played, false);
  assert.equal(unavailable.reason, 'audio-unavailable');
});

test('observeRegime arms immediately when opening mid-DRIFTING with a STABLE 15m history baseline', () => {
  const mock = createMockAudioContext();
  const svc = createRegimeTransitionAudioService({
    customAudioContext: mock.ctx,
    storage: createMemoryStorage(),
    cooldownMs: 3000,
  });

  // Opening mid-DRIFTING with STABLE history arms the monitor without firing yet
  assert.equal(
    svc.observeRegime('DRIFTING', {
      nowMs: 1000,
      hasStableHistoryBaseline: true,
    }),
    null
  );
  assert.equal(svc.getState().armedFromStable, true);
  assert.equal(svc.getState().playedCount, 0);

  // Escalating directly into VOLATILE fires the chime once
  const fired = svc.observeRegime('VOLATILE', {
    nowMs: 2000,
    hasStableHistoryBaseline: true,
  });
  assert.equal(fired?.played, true);
  assert.equal(fired?.reason, 'played');
  assert.equal(svc.getState().playedCount, 1);

  // Fresh service opening already in VOLATILE never spams on startup
  const fresh = createRegimeTransitionAudioService({
    customAudioContext: mock.ctx,
    storage: createMemoryStorage(),
  });
  assert.equal(
    fresh.observeRegime('VOLATILE', {
      nowMs: 3000,
      hasStableHistoryBaseline: true,
    }),
    null
  );
  assert.equal(fresh.getState().playedCount, 0);
});

test('playStableToVolatileChime awaits async suspended AudioContext.resume before scheduling oscillators', async () => {
  const mock = createMockAudioContext('suspended');
  const resumeControl: { trigger: (() => void) | null } = { trigger: null };
  mock.ctx.resume = () =>
    new Promise<void>((resolve) => {
      resumeControl.trigger = () => {
        mock.ctx.state = 'running';
        mock.ctx.currentTime = 12.5;
        resolve();
      };
    });

  const result = playStableToVolatileChime({
    enabled: true,
    volumePreset: 'soft',
    nowMs: 5000,
    customAudioContext: mock.ctx,
  });

  assert.equal(result.played, true);
  // Not scheduled yet while AudioContext is still suspended
  assert.equal(mock.oscillators.length, 0);

  assert.ok(resumeControl.trigger);
  resumeControl.trigger();
  await new Promise((r) => setTimeout(r, 0));

  // All 4 oscillators scheduled cleanly at resumed currentTime (12.5s)
  assert.equal(mock.oscillators.length, 4);
  assert.equal(mock.oscillators[0].startedAt, 12.5);
  assert.ok((mock.oscillators[2].startedAt ?? 0) > 12.5);
});

test('setVolumePct scales loudness continuously (0-100%), syncs presets, auto-mutes at 0%, and persists across sessions', () => {
  const mock = createMockAudioContext();
  const storage = createMemoryStorage();
  const svc = createRegimeTransitionAudioService({
    customAudioContext: mock.ctx,
    storage,
    cooldownMs: 0,
  });

  // Default medium preset maps to 80%
  assert.equal(svc.getState().volumePct, 80);
  assert.equal(svc.getState().volumePreset, 'medium');

  // Fine-grained slider adjustment scales peakGain smoothly and clamps out-of-range inputs
  svc.setVolumePct(35);
  assert.equal(svc.getState().volumePct, 35);
  assert.equal(svc.getState().volumePreset, 'soft');
  assert.equal(svc.getState().enabled, true);

  const quietAudition = svc.auditionChime({ nowMs: 1000 });
  assert.equal(quietAudition.played, true);
  assert.equal(quietAudition.peakGain, computeRegimeChimePeakGain(35));

  svc.setVolumePct(140);
  assert.equal(svc.getState().volumePct, 100);
  assert.equal(svc.getState().volumePreset, 'clear');
  const loudAudition = svc.auditionChime({ nowMs: 2000 });
  assert.ok(loudAudition.peakGain > quietAudition.peakGain);
  assert.ok(loudAudition.peakGain <= 0.08);

  // Dragging slider to 0% auto-mutes automatic transitions cleanly
  svc.setVolumePct(0);
  assert.equal(svc.getState().volumePct, 0);
  assert.equal(svc.getState().enabled, false);
  svc.observeRegime('STABLE', { nowMs: 3000 });
  const mutedAtZero = svc.observeRegime('VOLATILE', { nowMs: 4000 });
  assert.equal(mutedAtZero?.played, false);
  assert.equal(mutedAtZero?.reason, 'muted');

  // Re-enabling from 0% restores last non-zero slider volume
  svc.setEnabled(true);
  assert.equal(svc.getState().enabled, true);
  assert.equal(svc.getState().volumePct, 100);

  // Setting a custom slider percentage persists and restores accurately
  svc.setVolumePct(45);
  const restored = createRegimeTransitionAudioService({
    customAudioContext: mock.ctx,
    storage,
  });
  assert.equal(restored.getState().volumePct, 45);
  assert.equal(restored.getState().volumePreset, 'soft');
  assert.equal(restored.getState().enabled, true);

  // Direct playStableToVolatileChime suppresses audio cleanly at 0%
  const silentZero = playStableToVolatileChime({
    enabled: true,
    volumePct: 0,
    customAudioContext: mock.ctx,
  });
  assert.equal(silentZero.played, false);
  assert.equal(silentZero.reason, 'muted');
  assert.equal(silentZero.peakGain, 0);
});

test('auto-ducking lowers background Web Audio targets & HTML media elements during chime, prevents compounding overlaps, and restores exact volumes', async () => {
  resetBackgroundAudioDuckBusForTest();
  const mock = createMockAudioContext();
  const storage = createMemoryStorage();
  const svc = createRegimeTransitionAudioService({
    customAudioContext: mock.ctx,
    storage,
    cooldownMs: 0,
    duckHoldMs: 45,
    duckReleaseMs: 25,
  });

  assert.equal(svc.getState().autoDucking, true);
  assert.equal(svc.getState().isDucking, false);
  assert.equal(getBackgroundAudioDuckMultiplier(), 1.0);

  const duckEvents: Array<{ kind: 'apply' | 'release'; val: number }> = [];
  const unregister = registerBackgroundAudioDuckTarget({
    applyDuck: (factor) => duckEvents.push({ kind: 'apply', val: factor }),
    releaseDuck: (releaseMs) => duckEvents.push({ kind: 'release', val: releaseMs }),
  });

  const mediaEl = { volume: 0.8, muted: false, paused: false };

  // Trigger STABLE -> VOLATILE transition chime
  svc.observeRegime('STABLE', { nowMs: 1000 });
  const fired = svc.observeRegime('VOLATILE', {
    nowMs: 2000,
    mediaElements: [mediaEl],
  });

  assert.equal(fired?.played, true);
  assert.equal(fired?.duckedBackgroundAudio, true);
  assert.equal(fired?.duckFactor, REGIME_AUDIO_DUCKING_SPEC.duckFactor);
  assert.equal(svc.getState().isDucking, true);
  assert.equal(svc.getState().duckedCount, 1);
  assert.equal(getBackgroundAudioDuckMultiplier(), 0.25);
  assert.equal(mediaEl.volume, 0.2); // 0.8 * 0.25
  assert.deepEqual(duckEvents, [{ kind: 'apply', val: 0.25 }]);

  // Overlapping audition must NOT compound attenuation (remains 0.2, not 0.05)
  const overlap = svc.auditionChime({ nowMs: 2020, mediaElements: [mediaEl] });
  assert.equal(overlap.played, true);
  assert.equal(mediaEl.volume, 0.2);

  // Wait for holdMs + releaseMs to finish cleanly
  await new Promise((r) => setTimeout(r, 110));

  assert.equal(svc.getState().isDucking, false);
  assert.equal(getBackgroundAudioDuckMultiplier(), 1.0);
  assert.equal(mediaEl.volume, 0.8); // Exact original volume restored
  assert.equal(duckEvents[duckEvents.length - 1].kind, 'release');

  unregister();
  resetBackgroundAudioDuckBusForTest();
});

test('auto-ducking attenuates critical-flash low-frequency pulse audio and respects disabling + persistence', () => {
  resetBackgroundAudioDuckBusForTest();
  const mock = createMockAudioContext();
  const storage = createMemoryStorage();
  const svc = createRegimeTransitionAudioService({
    customAudioContext: mock.ctx,
    storage,
    cooldownMs: 0,
    duckHoldMs: 400,
    duckReleaseMs: 100,
  });

  // Trigger regime chime so background audio bus enters ducked state (0.25x)
  svc.auditionChime({ nowMs: 1000 });
  assert.equal(svc.getState().isDucking, true);
  assert.equal(getBackgroundAudioDuckMultiplier(), 0.25);

  // Fire a background critical-flash pulse while ducking is active
  const pulseMock = createMockAudioContext();
  const pulseRes = triggerCriticalFlashLowFrequencyPulse(
    {
      personaId: 'THE QUANT',
      currentLatencyMs: 920,
      thresholdMs: 500,
      exceededByMs: 420,
      severity: 'critical-flash',
      startFreqHz: 88,
      endFreqHz: 48,
      subHarmonicStartHz: 44,
      subHarmonicEndHz: 24,
      lowPassCutoffHz: 220,
      durationMs: 260,
      peakGain: 0.12,
      waveform: 'low-freq-dual-osc-pulse',
      pulseLabel: 'THE QUANT critical pulse',
      timestampIso: '2026-12-01T19:00:00.000Z',
    },
    { soundEnabled: true, customAudioContext: pulseMock.ctx }
  );
  assert.equal(pulseRes.played, true);
  // Master gain peak should be attenuated to 0.12 * 0.25 = 0.03
  const masterRamp = pulseMock.gains
    .flatMap((g) => g.linearRamps)
    .find((r) => r.value > 0 && r.value < 0.05);
  assert.ok(masterRamp, 'Expected attenuated peakGain ramp during active ducking');
  assert.ok(Math.abs(masterRamp.value - 0.03) < 0.001);

  // Turning autoDucking off immediately releases active ducking and skips future ducking
  svc.setAutoDucking(false);
  assert.equal(svc.getState().autoDucking, false);
  assert.equal(svc.getState().isDucking, false);
  assert.equal(getBackgroundAudioDuckMultiplier(), 1.0);

  const mediaEl = { volume: 0.9, muted: false, paused: false };
  const noDuck = svc.auditionChime({ nowMs: 2000, mediaElements: [mediaEl] });
  assert.equal(noDuck.played, true);
  assert.equal(noDuck.duckedBackgroundAudio, false);
  assert.equal(mediaEl.volume, 0.9);
  assert.equal(getBackgroundAudioDuckMultiplier(), 1.0);

  // Preference persists across new service instances
  const restored = createRegimeTransitionAudioService({
    customAudioContext: mock.ctx,
    storage,
  });
  assert.equal(restored.getState().autoDucking, false);

  resetBackgroundAudioDuckBusForTest();
});



