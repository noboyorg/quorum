import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ORDER_FLOW_BURST_AUDIO_COOLDOWN_MS,
  PERSONA_ORDER_FLOW_SYNTH_PROFILES,
  buildOrderFlowBurstSynthEvent,
  resolvePersonaBurstSynthProfile,
  shouldTriggerOrderFlowBurstAudio,
  synthesizeOrderFlowBurstSfx,
} from './councilOrderFlowBurstAudio';

function createMockAudioContext() {
  const oscillators: Array<{
    type: string;
    startedAt: number | null;
    stoppedAt: number | null;
    freqs: number[];
    ramps: number[];
  }> = [];
  let resumed = false;
  let connectedToDestination = false;

  const makeParam = (arr?: number[], ramps?: number[]) => ({
    setValueAtTime: (val: number) => {
      arr?.push(val);
    },
    linearRampToValueAtTime: (val: number) => {
      ramps?.push(val);
    },
    exponentialRampToValueAtTime: (val: number) => {
      ramps?.push(val);
    },
  });

  const ctx = {
    state: 'suspended',
    currentTime: 10.5,
    destination: { id: 'dest' },
    resume: async () => {
      resumed = true;
      ctx.state = 'running';
    },
    createOscillator: () => {
      const rec = {
        type: 'sine',
        startedAt: null as number | null,
        stoppedAt: null as number | null,
        freqs: [] as number[],
        ramps: [] as number[],
      };
      oscillators.push(rec);
      return {
        get type() {
          return rec.type;
        },
        set type(v: string) {
          rec.type = v;
        },
        frequency: makeParam(rec.freqs, rec.ramps),
        connect: () => {},
        start: (t: number) => {
          rec.startedAt = t;
        },
        stop: (t: number) => {
          rec.stoppedAt = t;
        },
      };
    },
    createGain: () => ({
      gain: makeParam(),
      connect: (target: any) => {
        if (target === ctx.destination) connectedToDestination = true;
      },
    }),
    createBiquadFilter: () => ({
      type: 'lowpass',
      frequency: makeParam(),
      Q: makeParam(),
      connect: () => {},
    }),
    createStereoPanner: () => ({
      pan: makeParam(),
      connect: (target: any) => {
        if (target === ctx.destination) connectedToDestination = true;
      },
    }),
  };

  return {
    ctx,
    oscillators,
    wasResumed: () => resumed,
    wasConnectedToDestination: () => connectedToDestination,
  };
}

test('each Council persona has a unique burst audio synthesis voice profile and acoustic signature', () => {
  const personaIds = Object.keys(PERSONA_ORDER_FLOW_SYNTH_PROFILES);
  assert.equal(personaIds.length, 7);

  const voiceIds = new Set(personaIds.map((id) => resolvePersonaBurstSynthProfile(id).voiceId));
  const baseFreqs = new Set(personaIds.map((id) => resolvePersonaBurstSynthProfile(id).baseFreqHz));

  assert.equal(voiceIds.size, 7, 'all 7 personas should have distinct voice IDs');
  assert.equal(baseFreqs.size, 7, 'all 7 personas should have distinct base frequencies');

  const quantEvt = buildOrderFlowBurstSynthEvent({
    personaId: 'THE QUANT',
    ordersPerSec: 88,
    burstIntensity: 0.9,
    particleCount: 20,
    velocitySpreadRatio: 2.9,
  });
  const riskEvt = buildOrderFlowBurstSynthEvent({
    personaId: 'RISK',
    ordersPerSec: 88,
    burstIntensity: 0.9,
    particleCount: 20,
    velocitySpreadRatio: 2.9,
    slaSeverity: 'critical',
  });

  assert.notEqual(quantEvt.voiceId, riskEvt.voiceId);
  assert.notEqual(quantEvt.fundamentalHz, riskEvt.fundamentalHz);
  assert.notEqual(quantEvt.waveform, riskEvt.waveform);
  assert.equal(quantEvt.grainFrequenciesHz.length, 4);
  assert.equal(riskEvt.grainFrequenciesHz.length, 4);
});

test('buildOrderFlowBurstSynthEvent scales cutoff, pitch, and sparkle cadence with burst intensity', () => {
  const mild = buildOrderFlowBurstSynthEvent({
    personaId: 'FOMO',
    ordersPerSec: 54,
    burstIntensity: 0.38,
    particleCount: 13,
    velocitySpreadRatio: 1.6,
  });
  const surge = buildOrderFlowBurstSynthEvent({
    personaId: 'FOMO',
    ordersPerSec: 94,
    burstIntensity: 0.98,
    particleCount: 22,
    velocitySpreadRatio: 3.8,
  });

  assert.ok(surge.fundamentalHz > mild.fundamentalHz);
  assert.ok(surge.filterCutoffHz > mild.filterCutoffHz);
  assert.ok(surge.grainStaggerMs < mild.grainStaggerMs);
  assert.ok(surge.peakGain > mild.peakGain);
  assert.ok(surge.grainFrequenciesHz.length > mild.grainFrequenciesHz.length);
});

test('shouldTriggerOrderFlowBurstAudio enforces toggle, >50 ops burst threshold, mute state, and cooldown', () => {
  assert.deepEqual(
    shouldTriggerOrderFlowBurstAudio({
      audioEnabled: false,
      personaEnabled: true,
      burstActive: true,
      nowMs: 5000,
      lastPlayedMs: undefined,
    }),
    { shouldTrigger: false, reason: 'disabled' }
  );

  assert.deepEqual(
    shouldTriggerOrderFlowBurstAudio({
      audioEnabled: true,
      personaEnabled: false,
      burstActive: true,
      nowMs: 5000,
      lastPlayedMs: undefined,
    }),
    { shouldTrigger: false, reason: 'persona-muted' }
  );

  assert.deepEqual(
    shouldTriggerOrderFlowBurstAudio({
      audioEnabled: true,
      personaEnabled: true,
      burstActive: false,
      nowMs: 5000,
      lastPlayedMs: undefined,
    }),
    { shouldTrigger: false, reason: 'below-threshold' }
  );

  assert.deepEqual(
    shouldTriggerOrderFlowBurstAudio({
      audioEnabled: true,
      personaEnabled: true,
      burstActive: true,
      nowMs: 5000,
      lastPlayedMs: 4200,
    }),
    { shouldTrigger: false, reason: 'cooldown' }
  );

  assert.deepEqual(
    shouldTriggerOrderFlowBurstAudio({
      audioEnabled: true,
      personaEnabled: true,
      burstActive: true,
      nowMs: 5000 + ORDER_FLOW_BURST_AUDIO_COOLDOWN_MS,
      lastPlayedMs: 5000,
    }),
    { shouldTrigger: true, reason: 'ok' }
  );

  // Force audition allows immediate preview when user toggles SFX on
  assert.deepEqual(
    shouldTriggerOrderFlowBurstAudio({
      audioEnabled: true,
      personaEnabled: true,
      burstActive: false,
      nowMs: 5000,
      lastPlayedMs: 4990,
      forceAudition: true,
    }),
    { shouldTrigger: true, reason: 'ok' }
  );
});

test('synthesizeOrderFlowBurstSfx schedules staggered multi-grain Web Audio oscillators and respects disabled/threshold guards', () => {
  const mock = createMockAudioContext();

  const evt = buildOrderFlowBurstSynthEvent({
    personaId: 'THE QUANT',
    ordersPerSec: 84,
    burstIntensity: 0.86,
    particleCount: 20,
    velocitySpreadRatio: 2.7,
  });

  const disabledRes = synthesizeOrderFlowBurstSfx(evt, {
    enabled: false,
    customAudioContext: mock.ctx,
  });
  assert.equal(disabledRes.played, false);
  assert.equal(disabledRes.reason, 'disabled');
  assert.equal(mock.oscillators.length, 0);

  const belowRes = synthesizeOrderFlowBurstSfx(
    buildOrderFlowBurstSynthEvent({
      personaId: 'DOUBT',
      ordersPerSec: 32,
      burstIntensity: 0.4,
      particleCount: 12,
    }),
    { enabled: true, customAudioContext: mock.ctx }
  );
  assert.equal(belowRes.played, false);
  assert.equal(belowRes.reason, 'below-threshold');

  const playedRes = synthesizeOrderFlowBurstSfx(evt, {
    enabled: true,
    customAudioContext: mock.ctx,
  });
  assert.equal(playedRes.played, true);
  assert.equal(playedRes.reason, 'played');
  assert.equal(playedRes.scheduledOscillators, 4);
  assert.equal(mock.oscillators.length, 4);
  assert.equal(mock.wasResumed(), true);
  assert.equal(mock.wasConnectedToDestination(), true);
  assert.ok(
    (mock.oscillators[1].startedAt ?? 0) > (mock.oscillators[0].startedAt ?? 0),
    'sparkle grains should be staggered across time'
  );
});
