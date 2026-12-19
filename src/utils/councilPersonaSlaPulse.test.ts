import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeOvershootNeonGlowIntensity,
  evaluateCouncilPersonaSlaPulse,
  resolveDynamicPersonaSlaThresholdMs,
} from './councilPersonaSlaPulse';

test('resolveDynamicPersonaSlaThresholdMs divides fleet-sum SLA across active personas and uses direct SLA for fleet-avg and critical-path', () => {
  assert.deepEqual(
    resolveDynamicPersonaSlaThresholdMs({
      slaTargetMs: 700,
      budgetMode: 'fleet-sum',
      activePersonaCount: 7,
    }),
    { dynamicSlaThresholdMs: 100, budgetPerPersonaThresholdMs: 100 }
  );

  assert.deepEqual(
    resolveDynamicPersonaSlaThresholdMs({
      slaTargetMs: 450,
      budgetMode: 'fleet-sum',
      activePersonaCount: 7,
    }),
    { dynamicSlaThresholdMs: 64, budgetPerPersonaThresholdMs: 64 }
  );

  assert.deepEqual(
    resolveDynamicPersonaSlaThresholdMs({
      slaTargetMs: 700,
      budgetMode: 'fleet-sum',
      activePersonaCount: 5,
    }),
    { dynamicSlaThresholdMs: 140, budgetPerPersonaThresholdMs: 140 }
  );

  assert.deepEqual(
    resolveDynamicPersonaSlaThresholdMs({
      slaTargetMs: 90,
      budgetMode: 'fleet-avg',
      activePersonaCount: 7,
    }),
    { dynamicSlaThresholdMs: 90, budgetPerPersonaThresholdMs: 90 }
  );

  assert.deepEqual(
    resolveDynamicPersonaSlaThresholdMs({
      slaTargetMs: 120,
      budgetMode: 'critical-path',
      activePersonaCount: 7,
    }),
    { dynamicSlaThresholdMs: 120, budgetPerPersonaThresholdMs: 120 }
  );
});

test('computeOvershootNeonGlowIntensity scales monotonically with exact latency overshoot and clamps at ceiling', () => {
  const none = computeOvershootNeonGlowIntensity(0);
  const slight = computeOvershootNeonGlowIntensity(6);
  const moderate = computeOvershootNeonGlowIntensity(22);
  const high = computeOvershootNeonGlowIntensity(65);
  const extreme = computeOvershootNeonGlowIntensity(140);
  const capped = computeOvershootNeonGlowIntensity(400);

  assert.deepEqual(none, { intensity: 0, tier: 'none' });
  assert.equal(slight.tier, 'low');
  assert.equal(moderate.tier, 'moderate');
  assert.equal(high.tier, 'high');
  assert.equal(extreme.tier, 'extreme');
  assert.equal(capped.intensity, 1);

  assert.ok(none.intensity < slight.intensity);
  assert.ok(slight.intensity < moderate.intensity);
  assert.ok(moderate.intensity < high.intensity);
  assert.ok(high.intensity < extreme.intensity);
  assert.ok(extreme.intensity < capped.intensity);
});

test('evaluateCouncilPersonaSlaPulse returns nominal state with zero neon glow when latency is within dynamic SLA', () => {
  const state = evaluateCouncilPersonaSlaPulse({
    personaId: 'RISK',
    currentLatencyMs: 64,
    enabled: true,
    slaTargetMs: 450,
    budgetMode: 'fleet-sum',
    activePersonaCount: 7,
  });

  assert.equal(state.dynamicSlaThresholdMs, 64);
  assert.equal(state.exceedsDynamicSla, false);
  assert.equal(state.exceededByMs, 0);
  assert.equal(state.severity, 'nominal');
  assert.equal(state.pulseActive, false);
  assert.equal(state.pulseAnimated, false);
  assert.equal(state.pulseClassName, '');
  assert.equal(state.neonGlowIntensity, 0);
  assert.equal(state.neonGlowTier, 'none');
  assert.deepEqual(state.neonGlowCssVars, {});
});

test('evaluateCouncilPersonaSlaPulse scales neon glow blur, alpha, spread, and pulse cadence by exact latency overshoot', () => {
  const mildWarning = evaluateCouncilPersonaSlaPulse({
    personaId: 'HYPE',
    currentLatencyMs: 106,
    enabled: true,
    slaTargetMs: 700,
    budgetMode: 'fleet-sum',
    activePersonaCount: 7,
  });

  const strongerWarning = evaluateCouncilPersonaSlaPulse({
    personaId: 'FOMO',
    currentLatencyMs: 120,
    enabled: true,
    slaTargetMs: 700,
    budgetMode: 'fleet-sum',
    activePersonaCount: 7,
  });

  const severeCritical = evaluateCouncilPersonaSlaPulse({
    personaId: 'PANIC',
    currentLatencyMs: 245,
    enabled: true,
    slaTargetMs: 700,
    budgetMode: 'fleet-sum',
    activePersonaCount: 7,
  });

  assert.equal(mildWarning.severity, 'warning');
  assert.equal(strongerWarning.severity, 'warning');
  assert.equal(severeCritical.severity, 'critical');

  // Higher overshoot strictly increases neon glow intensity, blur, spread, and alpha
  assert.ok(strongerWarning.neonGlowIntensity > mildWarning.neonGlowIntensity);
  assert.ok(severeCritical.neonGlowIntensity > strongerWarning.neonGlowIntensity);
  assert.ok(strongerWarning.neonGlowBlurPeakPx > mildWarning.neonGlowBlurPeakPx);
  assert.ok(severeCritical.neonGlowBlurPeakPx > strongerWarning.neonGlowBlurPeakPx);
  assert.ok(severeCritical.neonGlowOuterPeakPx > strongerWarning.neonGlowOuterPeakPx);
  assert.ok(severeCritical.neonGlowSpreadPeakPx > mildWarning.neonGlowSpreadPeakPx);
  assert.ok(severeCritical.neonGlowAlphaPeak > mildWarning.neonGlowAlphaPeak);

  // Higher overshoot accelerates pulse cadence
  assert.ok(strongerWarning.pulseDurationSec < mildWarning.pulseDurationSec);
  assert.ok(severeCritical.pulseDurationSec < strongerWarning.pulseDurationSec);

  // CSS variables populated cleanly
  assert.equal(mildWarning.neonGlowCssVars['--sla-glow-rgb'], '245, 158, 11');
  assert.equal(severeCritical.neonGlowCssVars['--sla-glow-rgb'], '255, 59, 92');
  assert.equal(
    severeCritical.neonGlowCssVars['--sla-glow-blur-peak'],
    `${severeCritical.neonGlowBlurPeakPx}px`
  );
  assert.equal(
    severeCritical.neonGlowCssVars['--sla-pulse-duration'],
    `${severeCritical.pulseDurationSec}s`
  );
});

test('evaluateCouncilPersonaSlaPulse suppresses neon pulse for muted personas and respects reduced motion', () => {
  const muted = evaluateCouncilPersonaSlaPulse({
    personaId: 'DOUBT',
    currentLatencyMs: 240,
    enabled: false,
    slaTargetMs: 450,
    budgetMode: 'fleet-sum',
    activePersonaCount: 6,
  });

  assert.equal(muted.exceedsDynamicSla, false);
  assert.equal(muted.pulseActive, false);
  assert.equal(muted.neonGlowIntensity, 0);
  assert.deepEqual(muted.neonGlowCssVars, {});

  const reduced = evaluateCouncilPersonaSlaPulse({
    personaId: 'THE QUANT',
    currentLatencyMs: 150,
    enabled: true,
    slaTargetMs: 700,
    budgetMode: 'fleet-sum',
    activePersonaCount: 7,
    prefersReducedMotion: true,
  });

  assert.equal(reduced.exceedsDynamicSla, true);
  assert.equal(reduced.pulseActive, true);
  assert.equal(reduced.pulseAnimated, false);
  assert.equal(reduced.pulseClassName, 'council-pill-sla-breach-critical-static');
  assert.ok(reduced.neonGlowIntensity > 0.5);
});

test('resolveCouncilPersonaSlaHoverSpringMotion provides smooth damped spring scale transitions on hover scaled by SLA severity and overshoot', async () => {
  const { resolveCouncilPersonaSlaHoverSpringMotion } = await import(
    './councilPersonaSlaPulse'
  );

  const nominalPulse = evaluateCouncilPersonaSlaPulse({
    personaId: 'GREED',
    currentLatencyMs: 36,
    enabled: true,
    slaTargetMs: 40,
    budgetMode: 'fleet-avg',
    activePersonaCount: 7,
  });
  const warningPulse = evaluateCouncilPersonaSlaPulse({
    personaId: 'THE QUANT',
    currentLatencyMs: 46,
    enabled: true,
    slaTargetMs: 40,
    budgetMode: 'fleet-avg',
    activePersonaCount: 7,
  });
  const criticalPulse = evaluateCouncilPersonaSlaPulse({
    personaId: 'RISK',
    currentLatencyMs: 185,
    enabled: true,
    slaTargetMs: 40,
    budgetMode: 'fleet-avg',
    activePersonaCount: 7,
  });

  const nominalHover = resolveCouncilPersonaSlaHoverSpringMotion({
    slaPulse: nominalPulse,
    isSelected: false,
  });
  const warningHover = resolveCouncilPersonaSlaHoverSpringMotion({
    slaPulse: warningPulse,
    isSelected: false,
  });
  const criticalHover = resolveCouncilPersonaSlaHoverSpringMotion({
    slaPulse: criticalPulse,
    isSelected: false,
  });
  const criticalSelectedHover = resolveCouncilPersonaSlaHoverSpringMotion({
    slaPulse: criticalPulse,
    isSelected: true,
  });
  const reducedHover = resolveCouncilPersonaSlaHoverSpringMotion({
    slaPulse: criticalPulse,
    isSelected: false,
    prefersReducedMotion: true,
  });

  assert.equal(nominalHover.springProfile, 'nominal-smooth');
  assert.equal(warningHover.springProfile, 'sla-warning-smooth');
  assert.equal(criticalHover.springProfile, 'sla-critical-smooth');
  assert.equal(reducedHover.springProfile, 'reduced');
  assert.equal(reducedHover.whileHover, undefined);

  // Smoothly damped springs (zeta in [0.75, 0.95] -> zero sloppy jitter)
  assert.ok(nominalHover.dampingRatio >= 0.75 && nominalHover.dampingRatio <= 0.95);
  assert.ok(warningHover.dampingRatio >= 0.75 && warningHover.dampingRatio <= 0.95);
  assert.ok(criticalHover.dampingRatio >= 0.75 && criticalHover.dampingRatio <= 0.95);

  // Scale lifts progressively with SLA severity and stays bounded
  assert.ok(warningHover.hoverScale > nominalHover.hoverScale);
  assert.ok(criticalHover.hoverScale > warningHover.hoverScale);
  assert.ok(criticalSelectedHover.hoverScale > criticalHover.hoverScale);
  assert.ok(criticalSelectedHover.hoverScale <= 1.062);

  assert.equal(criticalHover.whileHover?.transition.type, 'spring');
  assert.equal(criticalHover.whileHover?.scale, criticalHover.hoverScale);
  assert.equal(criticalHover.whileHover?.y, criticalHover.hoverY);
});

test('resolveCouncilSlaBreachBadgeHoverBounceMotion returns smooth elastic bounce spring scale on hover and respects reduced motion', async () => {
  const { resolveCouncilSlaBreachBadgeHoverBounceMotion } = await import(
    './councilPersonaSlaPulse'
  );

  const nominalPulse = evaluateCouncilPersonaSlaPulse({
    personaId: 'GREED',
    currentLatencyMs: 36,
    enabled: true,
    slaTargetMs: 100,
    budgetMode: 'fleet-avg',
    activePersonaCount: 7,
  });
  const warningPulse = evaluateCouncilPersonaSlaPulse({
    personaId: 'PANIC',
    currentLatencyMs: 112,
    enabled: true,
    slaTargetMs: 100,
    budgetMode: 'fleet-avg',
    activePersonaCount: 7,
  });
  const criticalPulse = evaluateCouncilPersonaSlaPulse({
    personaId: 'RISK',
    currentLatencyMs: 190,
    enabled: true,
    slaTargetMs: 100,
    budgetMode: 'fleet-avg',
    activePersonaCount: 7,
  });

  const inactiveBounce = resolveCouncilSlaBreachBadgeHoverBounceMotion({
    slaPulse: nominalPulse,
  });
  const warningBounce = resolveCouncilSlaBreachBadgeHoverBounceMotion({
    slaPulse: warningPulse,
  });
  const criticalBounce = resolveCouncilSlaBreachBadgeHoverBounceMotion({
    slaPulse: criticalPulse,
  });
  const reducedBounce = resolveCouncilSlaBreachBadgeHoverBounceMotion({
    slaPulse: criticalPulse,
    prefersReducedMotion: true,
  });

  assert.equal(inactiveBounce.isActive, false);
  assert.equal(inactiveBounce.springProfile, 'inactive');
  assert.equal(inactiveBounce.whileHover, undefined);

  assert.equal(warningBounce.isActive, true);
  assert.equal(warningBounce.springProfile, 'sla-badge-warning-bounce');
  assert.equal(criticalBounce.isActive, true);
  assert.equal(criticalBounce.springProfile, 'sla-badge-critical-bounce');

  // Underdamped elastic bounce damping ratio (0.35 <= zeta <= 0.60)
  assert.ok(warningBounce.dampingRatio >= 0.35 && warningBounce.dampingRatio <= 0.6);
  assert.ok(criticalBounce.dampingRatio >= 0.35 && criticalBounce.dampingRatio <= 0.6);

  // Critical overshoot scales slightly higher than warning and stays cleanly bounded
  assert.ok(warningBounce.hoverScale > 1.04 && warningBounce.hoverScale < criticalBounce.hoverScale);
  assert.ok(criticalBounce.hoverScale <= 1.08);
  assert.equal(criticalBounce.whileHover?.scale, criticalBounce.hoverScale);
  assert.equal(criticalBounce.whileHover?.transition.type, 'spring');
  assert.notEqual(criticalBounce.hoverBoxShadow, criticalBounce.restBoxShadow);
  assert.equal(
    criticalBounce.cssVars['--sla-badge-hover-scale'],
    String(criticalBounce.hoverScale)
  );
  assert.match(criticalBounce.cssVars['--sla-badge-bounce-easing'], /^cubic-bezier\(/);

  // Reduced motion cleanly disables hover bounce transform
  assert.equal(reducedBounce.isActive, false);
  assert.equal(reducedBounce.springProfile, 'reduced');
  assert.equal(reducedBounce.whileHover, undefined);
  assert.equal(reducedBounce.whileTap, undefined);
  assert.equal(reducedBounce.cssVars['--sla-badge-hover-scale'], undefined);
});

test('resolveCouncilSlaBreachBadgeRadarPulse produces staggered repeating concentric radar rings scaled by SLA urgency and respects reduced motion', async () => {
  const { resolveCouncilSlaBreachBadgeRadarPulse } = await import(
    './councilPersonaSlaPulse'
  );

  const nominalPulse = evaluateCouncilPersonaSlaPulse({
    personaId: 'DOUBT',
    currentLatencyMs: 38,
    enabled: true,
    slaTargetMs: 100,
    budgetMode: 'fleet-avg',
    activePersonaCount: 7,
  });
  const warningPulse = evaluateCouncilPersonaSlaPulse({
    personaId: 'PANIC',
    currentLatencyMs: 114,
    enabled: true,
    slaTargetMs: 100,
    budgetMode: 'fleet-avg',
    activePersonaCount: 7,
  });
  const criticalPulse = evaluateCouncilPersonaSlaPulse({
    personaId: 'RISK',
    currentLatencyMs: 192,
    enabled: true,
    slaTargetMs: 100,
    budgetMode: 'fleet-avg',
    activePersonaCount: 7,
  });

  const nominalRadar = resolveCouncilSlaBreachBadgeRadarPulse({ slaPulse: nominalPulse });
  const warningRadar = resolveCouncilSlaBreachBadgeRadarPulse({ slaPulse: warningPulse });
  const criticalRadar = resolveCouncilSlaBreachBadgeRadarPulse({ slaPulse: criticalPulse });
  const reducedRadar = resolveCouncilSlaBreachBadgeRadarPulse({
    slaPulse: criticalPulse,
    prefersReducedMotion: true,
  });

  assert.equal(nominalRadar.active, false);
  assert.equal(nominalRadar.ringCount, 0);
  assert.deepEqual(nominalRadar.ringDelaysSec, []);

  assert.equal(warningRadar.active, true);
  assert.equal(warningRadar.animated, true);
  assert.equal(warningRadar.ringCount, 2);
  assert.equal(warningRadar.ringDelaysSec.length, 2);
  assert.equal(warningRadar.ringDelaysSec[0], 0);
  assert.ok(warningRadar.ringDelaysSec[1] > 0);

  assert.equal(criticalRadar.active, true);
  assert.equal(criticalRadar.animated, true);
  assert.equal(criticalRadar.ringCount, 3);
  assert.equal(criticalRadar.ringDelaysSec.length, 3);
  assert.ok(
    criticalRadar.ringDelaysSec[0] < criticalRadar.ringDelaysSec[1] &&
      criticalRadar.ringDelaysSec[1] < criticalRadar.ringDelaysSec[2]
  );

  // Critical SLA breach pulses faster and expands wider than warning
  assert.ok(criticalRadar.cycleDurationSec < warningRadar.cycleDurationSec);
  assert.ok(criticalRadar.maxBeaconScale > warningRadar.maxBeaconScale);
  assert.equal(criticalRadar.cssVars['--sla-radar-rgb'], '255, 59, 92');
  assert.equal(warningRadar.cssVars['--sla-radar-rgb'], '245, 158, 11');

  // Reduced motion preserves static indicator while suppressing animation
  assert.equal(reducedRadar.active, true);
  assert.equal(reducedRadar.animated, false);
});

test('resolveCouncilSlaBreachBadgeCriticalShake activates subtle damped horizontal shake only on critical latency spikes and respects reduced motion', async () => {
  const { resolveCouncilSlaBreachBadgeCriticalShake } = await import(
    './councilPersonaSlaPulse'
  );

  const nominalPulse = evaluateCouncilPersonaSlaPulse({
    personaId: 'DOUBT',
    currentLatencyMs: 38,
    enabled: true,
    slaTargetMs: 100,
    budgetMode: 'fleet-avg',
    activePersonaCount: 7,
  });
  const warningPulse = evaluateCouncilPersonaSlaPulse({
    personaId: 'PANIC',
    currentLatencyMs: 112,
    enabled: true,
    slaTargetMs: 100,
    budgetMode: 'fleet-avg',
    activePersonaCount: 7,
  });
  const criticalPulse = evaluateCouncilPersonaSlaPulse({
    personaId: 'RISK',
    currentLatencyMs: 140,
    enabled: true,
    slaTargetMs: 100,
    budgetMode: 'fleet-avg',
    activePersonaCount: 7,
  });
  const extremeSpikePulse = evaluateCouncilPersonaSlaPulse({
    personaId: 'THE QUANT',
    currentLatencyMs: 260,
    enabled: true,
    slaTargetMs: 100,
    budgetMode: 'fleet-avg',
    activePersonaCount: 7,
  });

  const nominalShake = resolveCouncilSlaBreachBadgeCriticalShake({
    slaPulse: nominalPulse,
    latencyStatus: 'healthy',
  });
  const warningShake = resolveCouncilSlaBreachBadgeCriticalShake({
    slaPulse: warningPulse,
    latencyStatus: 'elevated',
  });
  const criticalShake = resolveCouncilSlaBreachBadgeCriticalShake({
    slaPulse: criticalPulse,
    latencyStatus: 'critical',
  });
  const extremeSpikeShake = resolveCouncilSlaBreachBadgeCriticalShake({
    slaPulse: extremeSpikePulse,
    activeSpikeBoostMs: 85,
    latencyStatus: 'critical',
  });
  const reducedShake = resolveCouncilSlaBreachBadgeCriticalShake({
    slaPulse: extremeSpikePulse,
    activeSpikeBoostMs: 85,
    latencyStatus: 'critical',
    prefersReducedMotion: true,
  });

  // Nominal and warning states must NOT trigger the critical spike shake
  assert.equal(nominalShake.active, false);
  assert.equal(nominalShake.animated, false);
  assert.equal(nominalShake.shakeClassName, '');
  assert.equal(warningShake.active, false);
  assert.equal(warningShake.animated, false);
  assert.equal(warningShake.shakeClassName, '');

  // Critical latency spikes trigger subtle bounded horizontal shake
  assert.equal(criticalShake.active, true);
  assert.equal(criticalShake.animated, true);
  assert.equal(criticalShake.tier, 'critical');
  assert.equal(criticalShake.shakeClassName, 'council-sla-breach-badge-critical-shake');
  assert.ok(criticalShake.amplitudePx >= 1.5 && criticalShake.amplitudePx <= 2.8);
  assert.ok(criticalShake.cycleDurationSec >= 1.45 && criticalShake.cycleDurationSec <= 2.25);
  assert.equal(criticalShake.cssVars['--sla-shake-x-1'], `-${criticalShake.amplitudePx}px`);
  assert.equal(criticalShake.cssVars['--sla-shake-x-2'], `${criticalShake.amplitudePx}px`);

  // Extreme spikes increase amplitude subtly and shorten cycle duration within safe caps
  assert.equal(extremeSpikeShake.tier, 'extreme-spike');
  assert.ok(extremeSpikeShake.amplitudePx > criticalShake.amplitudePx);
  assert.ok(extremeSpikeShake.amplitudePx <= 2.8);
  assert.ok(extremeSpikeShake.cycleDurationSec < criticalShake.cycleDurationSec);
  assert.ok(extremeSpikeShake.cycleDurationSec >= 1.45);

  // Reduced motion cleanly disables the shake animation
  assert.equal(reducedShake.active, true);
  assert.equal(reducedShake.animated, false);
  assert.equal(reducedShake.shakeClassName, '');
  assert.deepEqual(reducedShake.cssVars, {});
});

test('SLA breach inline audio mute state resolves armed, per-persona muted, and global muted scopes cleanly', async () => {
  const {
    resolveCouncilSlaBreachAudioMuteState,
    toggleCouncilSlaBreachAudioMute,
    isCouncilSlaNotificationAudioAllowed,
    selectUnmutedCouncilCriticalPulse,
    sanitizeCouncilSlaAudioMutedMap,
  } = await import('./councilPersonaSlaPulse');

  // Default armed state
  const armed = resolveCouncilSlaBreachAudioMuteState({
    personaId: 'RISK',
    globalSoundEnabled: true,
    mutedByPersona: {},
  });
  assert.equal(armed.isMuted, false);
  assert.equal(armed.muteScope, 'armed');
  assert.equal(armed.ariaPressed, false);
  assert.match(armed.ariaLabel, /^Mute SLA breach audio notifications for RISK$/);

  // Toggling mutes only RISK without muting PANIC or global alerts
  const afterMute = toggleCouncilSlaBreachAudioMute({
    personaId: 'RISK',
    globalSoundEnabled: true,
    mutedByPersona: {},
  });
  assert.equal(afterMute.nextGlobalSoundEnabled, true);
  assert.deepEqual(afterMute.nextMutedByPersona, { RISK: true });
  assert.equal(afterMute.nextState.isMuted, true);
  assert.equal(afterMute.nextState.muteScope, 'persona');
  assert.equal(afterMute.nextState.ariaPressed, true);
  assert.equal(
    isCouncilSlaNotificationAudioAllowed({
      personaId: 'RISK',
      globalSoundEnabled: afterMute.nextGlobalSoundEnabled,
      mutedByPersona: afterMute.nextMutedByPersona,
    }),
    false
  );
  assert.equal(
    isCouncilSlaNotificationAudioAllowed({
      personaId: 'PANIC',
      globalSoundEnabled: afterMute.nextGlobalSoundEnabled,
      mutedByPersona: afterMute.nextMutedByPersona,
    }),
    true
  );

  // Toggling RISK again unmutes it cleanly
  const afterUnmute = toggleCouncilSlaBreachAudioMute({
    personaId: 'RISK',
    globalSoundEnabled: afterMute.nextGlobalSoundEnabled,
    mutedByPersona: afterMute.nextMutedByPersona,
  });
  assert.equal(afterUnmute.nextGlobalSoundEnabled, true);
  assert.deepEqual(afterUnmute.nextMutedByPersona, {});
  assert.equal(afterUnmute.nextState.isMuted, false);
  assert.equal(afterUnmute.nextState.muteScope, 'armed');

  // Global mute overrides per-persona state, and clicking inline toggle re-arms instant control
  const globalMuted = resolveCouncilSlaBreachAudioMuteState({
    personaId: 'RISK',
    globalSoundEnabled: false,
    mutedByPersona: { RISK: true, PANIC: true },
  });
  assert.equal(globalMuted.isMuted, true);
  assert.equal(globalMuted.muteScope, 'global');

  const rearmed = toggleCouncilSlaBreachAudioMute({
    personaId: 'RISK',
    globalSoundEnabled: false,
    mutedByPersona: { RISK: true, PANIC: true },
  });
  assert.equal(rearmed.nextGlobalSoundEnabled, true);
  assert.deepEqual(rearmed.nextMutedByPersona, { PANIC: true });
  assert.equal(rearmed.nextState.isMuted, false);
  assert.equal(rearmed.nextState.muteScope, 'armed');

  // Batch critical pulse filtering skips muted personas and plays remaining unmuted ones
  const filtered = selectUnmutedCouncilCriticalPulse({
    pulseEvents: [
      { personaId: 'RISK', severity: 'critical' },
      { personaId: 'PANIC', severity: 'critical' },
    ],
    globalSoundEnabled: true,
    mutedByPersona: { RISK: true },
  });
  assert.equal(filtered.shouldPlay, true);
  assert.equal(filtered.primaryPulse?.personaId, 'PANIC');
  assert.equal(filtered.playableCount, 1);
  assert.equal(filtered.suppressedCount, 1);

  const allMuted = selectUnmutedCouncilCriticalPulse({
    pulseEvents: [{ personaId: 'RISK' }],
    globalSoundEnabled: true,
    mutedByPersona: { RISK: true },
  });
  assert.equal(allMuted.shouldPlay, false);
  assert.equal(allMuted.primaryPulse, null);
  assert.equal(allMuted.suppressedCount, 1);

  // Storage sanitization drops invalid entries and false flags
  assert.deepEqual(
    sanitizeCouncilSlaAudioMutedMap({
      RISK: true,
      PANIC: false,
      '': true,
      GREED: 'yes',
    }),
    { RISK: true }
  );
  assert.deepEqual(sanitizeCouncilSlaAudioMutedMap(null), {});
  assert.deepEqual(sanitizeCouncilSlaAudioMutedMap(['RISK']), {});
});

test('resolveCouncilSlaAudioMuteButtonSpringMotion returns smooth elastic spring scale for hover/tap/toggle and respects reduced motion', async () => {
  const { resolveCouncilSlaAudioMuteButtonSpringMotion } = await import(
    './councilPersonaSlaPulse'
  );

  const armedCritical = resolveCouncilSlaAudioMuteButtonSpringMotion({
    isMuted: false,
    severity: 'critical',
  });
  const armedWarning = resolveCouncilSlaAudioMuteButtonSpringMotion({
    isMuted: false,
    severity: 'warning',
  });
  const muted = resolveCouncilSlaAudioMuteButtonSpringMotion({
    isMuted: true,
    severity: 'critical',
  });
  const reduced = resolveCouncilSlaAudioMuteButtonSpringMotion({
    isMuted: false,
    severity: 'critical',
    prefersReducedMotion: true,
  });

  assert.equal(armedCritical.isActive, true);
  assert.equal(armedCritical.springProfile, 'armed-critical-spring');
  assert.equal(armedWarning.springProfile, 'armed-warning-spring');
  assert.equal(muted.springProfile, 'muted-spring');

  // Responsive underdamped spring feel (0.42 <= zeta <= 0.65)
  assert.ok(armedCritical.dampingRatio >= 0.42 && armedCritical.dampingRatio <= 0.65);
  assert.ok(armedWarning.dampingRatio >= 0.42 && armedWarning.dampingRatio <= 0.65);
  assert.ok(muted.dampingRatio >= 0.42 && muted.dampingRatio <= 0.65);

  // Scale hierarchy: tap < 1 < hover < togglePop <= cap
  assert.ok(armedCritical.tapScale < 1);
  assert.ok(armedCritical.hoverScale > 1.1 && armedCritical.hoverScale < armedCritical.togglePopScale);
  assert.ok(armedCritical.togglePopScale <= 1.26);
  assert.ok(armedCritical.hoverScale > armedWarning.hoverScale);
  assert.ok(armedCritical.hoverScale > muted.hoverScale);

  // Framer Motion spring objects wired cleanly
  assert.equal(armedCritical.whileHover?.scale, armedCritical.hoverScale);
  assert.equal(armedCritical.whileHover?.transition.type, 'spring');
  assert.equal(armedCritical.whileTap?.scale, armedCritical.tapScale);
  assert.equal(armedCritical.whileTap?.transition.type, 'spring');
  assert.equal(armedCritical.iconTransition?.type, 'spring');
  assert.equal(armedCritical.showToggleRing, true);
  assert.equal(armedCritical.iconInitialRotateDeg, 20);
  assert.equal(muted.iconInitialRotateDeg, -20);

  // Reduced motion disables all spring scale transforms and toggle ring
  assert.equal(reduced.isActive, false);
  assert.equal(reduced.springProfile, 'reduced');
  assert.equal(reduced.hoverScale, 1);
  assert.equal(reduced.tapScale, 1);
  assert.equal(reduced.togglePopScale, 1);
  assert.equal(reduced.showToggleRing, false);
  assert.equal(reduced.whileHover, undefined);
  assert.equal(reduced.whileTap, undefined);
  assert.equal(reduced.transition, undefined);
});

test('resolveCouncilSlaBreachBadgeNeonNotification produces intense pulsing neon keyframes for active breaches, calmer ambient glow when muted, and static glow under reduced motion', async () => {
  const { resolveCouncilSlaBreachBadgeNeonNotification } = await import(
    './councilPersonaSlaPulse'
  );

  const nominalPulse = evaluateCouncilPersonaSlaPulse({
    personaId: 'DOUBT',
    currentLatencyMs: 36,
    enabled: true,
    slaTargetMs: 100,
    budgetMode: 'fleet-avg',
    activePersonaCount: 7,
  });
  const warningPulse = evaluateCouncilPersonaSlaPulse({
    personaId: 'PANIC',
    currentLatencyMs: 114,
    enabled: true,
    slaTargetMs: 100,
    budgetMode: 'fleet-avg',
    activePersonaCount: 7,
  });
  const criticalPulse = evaluateCouncilPersonaSlaPulse({
    personaId: 'RISK',
    currentLatencyMs: 192,
    enabled: true,
    slaTargetMs: 100,
    budgetMode: 'fleet-avg',
    activePersonaCount: 7,
  });

  const nominalNeon = resolveCouncilSlaBreachBadgeNeonNotification({
    slaPulse: nominalPulse,
  });
  const warningNeon = resolveCouncilSlaBreachBadgeNeonNotification({
    slaPulse: warningPulse,
    isAudioMuted: false,
  });
  const criticalNeon = resolveCouncilSlaBreachBadgeNeonNotification({
    slaPulse: criticalPulse,
    isAudioMuted: false,
  });
  const mutedNeon = resolveCouncilSlaBreachBadgeNeonNotification({
    slaPulse: criticalPulse,
    isAudioMuted: true,
  });
  const reducedNeon = resolveCouncilSlaBreachBadgeNeonNotification({
    slaPulse: criticalPulse,
    isAudioMuted: false,
    prefersReducedMotion: true,
  });

  // Nominal stays inactive
  assert.equal(nominalNeon.active, false);
  assert.equal(nominalNeon.tier, 'none');
  assert.equal(nominalNeon.neonClassName, '');
  assert.equal(nominalNeon.showNeonSweep, false);

  // Armed warning vs armed critical: critical pulses faster & brighter
  assert.equal(warningNeon.active, true);
  assert.equal(warningNeon.animated, true);
  assert.equal(warningNeon.tier, 'warning-intense');
  assert.equal(warningNeon.showNeonSweep, true);
  assert.equal(warningNeon.neonClassName, 'council-sla-badge-neon-pulse-intense');

  assert.equal(criticalNeon.active, true);
  assert.equal(criticalNeon.animated, true);
  assert.equal(criticalNeon.tier, 'critical-intense');
  assert.equal(criticalNeon.showNeonSweep, true);
  assert.equal(criticalNeon.neonClassName, 'council-sla-badge-neon-pulse-intense');
  assert.ok(criticalNeon.cycleDurationSec < warningNeon.cycleDurationSec);
  assert.ok(criticalNeon.intensity > warningNeon.intensity);
  assert.ok(criticalNeon.sweepDurationSec < warningNeon.sweepDurationSec);
  assert.match(criticalNeon.cssVars['--sla-neon-text-glow'], /^0 0 8px rgba/);

  // Muting dials down to calm ambient breathing glow without sweep beam
  assert.equal(mutedNeon.active, true);
  assert.equal(mutedNeon.animated, true);
  assert.equal(mutedNeon.tier, 'muted-ambient');
  assert.equal(mutedNeon.showNeonSweep, false);
  assert.equal(mutedNeon.neonClassName, 'council-sla-badge-neon-pulse-ambient');
  assert.ok(mutedNeon.intensity < warningNeon.intensity);
  assert.ok(mutedNeon.cycleDurationSec > warningNeon.cycleDurationSec);

  // Reduced motion preserves high-contrast static neon outline with zero animation
  assert.equal(reducedNeon.active, true);
  assert.equal(reducedNeon.animated, false);
  assert.equal(reducedNeon.showNeonSweep, false);
  assert.equal(reducedNeon.cycleDurationSec, 0);
  assert.equal(reducedNeon.neonClassName, 'council-sla-badge-neon-pulse-static');
});

test('evaluateCouncilSlaCumulative1hBreachCount tallies rolling 1h historical breaches plus live increments and classifies urgency tiers', async () => {
  const {
    evaluateCouncilSlaCumulative1hBreachCount,
    pruneRolling1hBreachTimestamps,
    recordLiveSlaBreachTransition,
    COUNCIL_SLA_BREACH_1H_WINDOW_MS,
  } = await import('./councilPersonaSlaPulse');

  const makeSamples = (breachCount: number, thresholdMs = 100) =>
    Array.from({ length: 60 }, (_, idx) => ({
      latencyMs: idx < breachCount ? thresholdMs + 25 : thresholdMs - 20,
    }));

  const nominal = evaluateCouncilSlaCumulative1hBreachCount({
    personaId: 'GREED',
    dynamicSlaThresholdMs: 100,
    exceedsDynamicSla: false,
    samples1h: makeSamples(0, 100),
  });
  assert.equal(nominal.totalBreachCount1h, 0);
  assert.equal(nominal.tier, 'none');
  assert.equal(nominal.badgeText, '0/1h');

  const isolated = evaluateCouncilSlaCumulative1hBreachCount({
    personaId: 'HYPE',
    dynamicSlaThresholdMs: 100,
    exceedsDynamicSla: true,
    samples1h: makeSamples(2, 100),
  });
  assert.equal(isolated.totalBreachCount1h, 2);
  assert.equal(isolated.tier, 'isolated');
  assert.equal(isolated.badgeText, '2/1h');
  assert.equal(isolated.animateCountTransition, true);
  assert.equal(isolated.springTransition?.type, 'spring');

  const recurring = evaluateCouncilSlaCumulative1hBreachCount({
    personaId: 'PANIC',
    dynamicSlaThresholdMs: 100,
    exceedsDynamicSla: true,
    samples1h: makeSamples(12, 100),
    liveSessionIncrements: 2,
  });
  assert.equal(recurring.totalBreachCount1h, 14);
  assert.equal(recurring.tier, 'recurring');
  assert.equal(recurring.badgeText, '14/1h');

  const chronic = evaluateCouncilSlaCumulative1hBreachCount({
    personaId: 'RISK',
    dynamicSlaThresholdMs: 100,
    exceedsDynamicSla: true,
    samples1h: makeSamples(33, 100),
    liveSessionIncrements: 1,
    manualSpikeInjections1h: 2,
  });
  assert.equal(chronic.totalBreachCount1h, 36);
  assert.equal(chronic.tier, 'chronic');
  assert.equal(chronic.breachRatePct1h, 55);
  assert.equal(chronic.badgeText, '36/1h');

  // Active breach always reports at least 1 even if historical sample window is empty
  const minActive = evaluateCouncilSlaCumulative1hBreachCount({
    personaId: 'DOUBT',
    dynamicSlaThresholdMs: 100,
    exceedsDynamicSla: true,
    samples1h: [],
    prefersReducedMotion: true,
  });
  assert.equal(minActive.totalBreachCount1h, 1);
  assert.equal(minActive.animateCountTransition, false);
  assert.equal(minActive.springTransition, undefined);

  // Rolling 1h pruning & transition recording
  const now = 10_000_000;
  const pruned = pruneRolling1hBreachTimestamps(
    [now - COUNCIL_SLA_BREACH_1H_WINDOW_MS - 5000, now - 120_000, now - 5_000],
    now
  );
  assert.equal(pruned.length, 2);

  const transition1 = recordLiveSlaBreachTransition({
    prevBreachingByPersona: { RISK: true, HYPE: false },
    nextBreachingByPersona: { RISK: true, HYPE: true },
    timestampsByPersona: { RISK: [now - 60_000] },
    nowMs: now,
  });
  assert.deepEqual(transition1.newlyBreachedPersonaIds, ['HYPE']);
  assert.equal(transition1.nextTimestampsByPersona.RISK.length, 1);
  assert.equal(transition1.nextTimestampsByPersona.HYPE.length, 1);
  assert.equal(transition1.didChange, true);
});

test('evaluateCouncilSlaVoiceSpectrum produces 6-band live frequency spectrums, boosts active speech, flatlines when muted, and respects reduced motion', async () => {
  const {
    COUNCIL_VOICE_TELEMETRY_BANDS,
    evaluateCouncilSlaVoiceSpectrum,
  } = await import('./councilPersonaSlaPulse');

  assert.equal(COUNCIL_VOICE_TELEMETRY_BANDS.length, 6);

  const armed = evaluateCouncilSlaVoiceSpectrum({
    personaId: 'RISK',
    severity: 'critical',
    overshootIntensity: 0.72,
    isAudioMuted: false,
    hasActiveSpeech: false,
    jitterDeltaMs: 14,
    ordersPerSec: 75,
    tickStep: 12,
  });
  assert.equal(armed.mode, 'telemetry-armed');
  assert.equal(armed.isActive, true);
  assert.equal(armed.isAnimated, true);
  assert.equal(armed.bandCount, 6);
  assert.equal(armed.bands.length, 6);
  assert.ok(armed.peakEnergy >= 0.5 && armed.peakEnergy <= 1);
  assert.ok(armed.dominantFreqHz >= 120);
  for (const b of armed.bands) {
    assert.ok(b.minScaleY >= 0.14 && b.minScaleY < b.peakScaleY);
    assert.ok(b.peakScaleY <= 1);
    assert.ok(b.cycleDurationSec > 0.3 && b.cycleDurationSec <= 1.15);
    assert.equal(b.cssVars['--wf-bar-color'], b.colorHex);
  }

  const speaking = evaluateCouncilSlaVoiceSpectrum({
    personaId: 'RISK',
    severity: 'critical',
    overshootIntensity: 0.72,
    isAudioMuted: false,
    hasActiveSpeech: true,
    jitterDeltaMs: 18,
    ordersPerSec: 95,
    tickStep: 12,
  });
  assert.equal(speaking.mode, 'speaking-live');
  assert.equal(speaking.isSpeaking, true);
  assert.ok(speaking.peakEnergy >= armed.peakEnergy);
  assert.ok(
    speaking.bands[2].cycleDurationSec <= armed.bands[2].cycleDurationSec,
    'Speaking state should accelerate or match waveform modulation cadence'
  );

  const panicSpectrum = evaluateCouncilSlaVoiceSpectrum({
    personaId: 'PANIC',
    severity: 'warning',
    overshootIntensity: 0.45,
    isAudioMuted: false,
    hasActiveSpeech: false,
    tickStep: 12,
  });
  assert.notEqual(
    panicSpectrum.bands[0].colorHex,
    armed.bands[0].colorHex,
    'Warning and critical severities should render distinct spectral palettes'
  );

  const muted = evaluateCouncilSlaVoiceSpectrum({
    personaId: 'RISK',
    severity: 'critical',
    overshootIntensity: 0.9,
    isAudioMuted: true,
    hasActiveSpeech: true,
    tickStep: 12,
  });
  assert.equal(muted.mode, 'muted');
  assert.equal(muted.isActive, false);
  assert.equal(muted.isAnimated, false);
  assert.equal(muted.peakEnergy, 0);
  assert.equal(muted.dominantFreqHz, 0);
  for (const b of muted.bands) {
    assert.equal(b.minScaleY, b.peakScaleY);
    assert.equal(b.cycleDurationSec, 0);
  }

  const reduced = evaluateCouncilSlaVoiceSpectrum({
    personaId: 'RISK',
    severity: 'critical',
    overshootIntensity: 0.8,
    isAudioMuted: false,
    hasActiveSpeech: true,
    prefersReducedMotion: true,
  });
  assert.equal(reduced.mode, 'reduced-motion');
  assert.equal(reduced.isActive, true);
  assert.equal(reduced.isAnimated, false);
  for (const b of reduced.bands) {
    assert.equal(b.cycleDurationSec, 0);
    assert.ok(b.peakScaleY > 0.3);
  }
});

test('resolveCouncilVolumeIconTransitionMotion provides smooth directional 90-deg rotation and opacity crossfade between Volume2 and VolumeX and respects reduced motion', async () => {
  const { resolveCouncilVolumeIconTransitionMotion } = await import(
    './councilPersonaSlaPulse'
  );

  const mutedSpec = resolveCouncilVolumeIconTransitionMotion({
    isMuted: true,
    prefersReducedMotion: false,
  });
  assert.equal(mutedSpec.isAnimated, true);
  assert.equal(mutedSpec.iconKey, 'volume-muted');
  assert.equal(mutedSpec.presenceMode, 'sync');
  assert.equal(mutedSpec.enterRotateDeg, -90);
  assert.equal(mutedSpec.exitRotateDeg, 90);
  assert.deepEqual(mutedSpec.initial, { opacity: 0, rotate: -90, scale: 0.52 });
  assert.deepEqual(mutedSpec.animate, { opacity: 1, rotate: 0, scale: 1 });
  assert.deepEqual(mutedSpec.exit, { opacity: 0, rotate: 90, scale: 0.52 });
  assert.equal(mutedSpec.fadeDurationSec, 0.22);

  const activeSpec = resolveCouncilVolumeIconTransitionMotion({
    isMuted: false,
    prefersReducedMotion: false,
  });
  assert.equal(activeSpec.isAnimated, true);
  assert.equal(activeSpec.iconKey, 'volume-on');
  assert.equal(activeSpec.enterRotateDeg, 90);
  assert.equal(activeSpec.exitRotateDeg, -90);
  assert.deepEqual(activeSpec.initial, { opacity: 0, rotate: 90, scale: 0.52 });
  assert.deepEqual(activeSpec.exit, { opacity: 0, rotate: -90, scale: 0.52 });

  const reducedSpec = resolveCouncilVolumeIconTransitionMotion({
    isMuted: true,
    prefersReducedMotion: true,
  });
  assert.equal(reducedSpec.isAnimated, false);
  assert.equal(reducedSpec.enterRotateDeg, 0);
  assert.equal(reducedSpec.exitRotateDeg, 0);
  assert.equal(reducedSpec.fadeDurationSec, 0);
  assert.equal(reducedSpec.initial, false);
  assert.equal(reducedSpec.exit, undefined);
});

test('master telemetry volume helpers clamp percentages, compute perceptual gain and dB labels, and attenuate voice spectrum energy', async () => {
  const {
    DEFAULT_COUNCIL_TELEMETRY_MASTER_VOLUME_PCT,
    clampCouncilTelemetryVolumePct,
    computePerceptualAudioGain,
    evaluateCouncilSlaVoiceSpectrum,
    formatTelemetryGainDb,
    resolveCouncilTelemetryMasterVolumeState,
  } = await import('./councilPersonaSlaPulse');

  assert.equal(DEFAULT_COUNCIL_TELEMETRY_MASTER_VOLUME_PCT, 78);
  assert.equal(clampCouncilTelemetryVolumePct(-15), 0);
  assert.equal(clampCouncilTelemetryVolumePct(142), 100);
  assert.equal(clampCouncilTelemetryVolumePct(63.6), 64);
  assert.equal(clampCouncilTelemetryVolumePct('invalid'), 78);

  assert.equal(computePerceptualAudioGain(0), 0);
  assert.equal(computePerceptualAudioGain(100), 1);
  const gain50 = computePerceptualAudioGain(50);
  assert.ok(gain50 > 0.3 && gain50 < 0.45, `Expected perceptual gain at 50% near 0.35, got ${gain50}`);
  assert.equal(formatTelemetryGainDb(0), '-∞ dB');
  assert.equal(formatTelemetryGainDb(100), '0.0 dB');
  assert.match(formatTelemetryGainDb(50), /^-\d+\.\d dB$/);

  const nominal = resolveCouncilTelemetryMasterVolumeState({
    personaId: 'RISK',
    masterVolumePct: 78,
    isMuted: false,
  });
  assert.equal(nominal.effectiveVolumePct, 78);
  assert.equal(nominal.fillPercent, 78);
  assert.equal(nominal.tier, 'nominal');
  assert.equal(nominal.isEffectivelyMuted, false);
  assert.ok(nominal.effectiveLinearGain > 0.6 && nominal.effectiveLinearGain < 0.75);

  const mutedByToggle = resolveCouncilTelemetryMasterVolumeState({
    personaId: 'RISK',
    masterVolumePct: 78,
    isMuted: true,
  });
  assert.equal(mutedByToggle.effectiveVolumePct, 0);
  assert.equal(mutedByToggle.effectiveLinearGain, 0);
  assert.equal(mutedByToggle.tier, 'muted');
  assert.equal(mutedByToggle.isEffectivelyMuted, true);
  assert.equal(mutedByToggle.rawMasterVolumePct, 78);

  // Voice spectrum scales down cleanly with masterGain and flatlines at 0
  const fullWave = evaluateCouncilSlaVoiceSpectrum({
    personaId: 'PANIC',
    severity: 'warning',
    overshootIntensity: 0.4,
    isAudioMuted: false,
    hasActiveSpeech: false,
    masterGain: 1,
    tickStep: 5,
  });
  const lowWave = evaluateCouncilSlaVoiceSpectrum({
    personaId: 'PANIC',
    severity: 'warning',
    overshootIntensity: 0.4,
    isAudioMuted: false,
    hasActiveSpeech: false,
    masterGain: 0.12,
    tickStep: 5,
  });
  const zeroWave = evaluateCouncilSlaVoiceSpectrum({
    personaId: 'PANIC',
    severity: 'warning',
    overshootIntensity: 0.4,
    isAudioMuted: false,
    hasActiveSpeech: false,
    masterGain: 0,
    tickStep: 5,
  });
  assert.ok(lowWave.peakEnergy < fullWave.peakEnergy);
  assert.equal(zeroWave.mode, 'muted');
  assert.equal(zeroWave.peakEnergy, 0);
});

test('resolveCouncilVolumeFillGlowTrack scales glowing fill bloom, spectral gradient, and shimmer speed across gain levels and respects reduced motion', async () => {
  const {
    resolveCouncilTelemetryMasterVolumeState,
    resolveCouncilVolumeFillGlowTrack,
  } = await import('./councilPersonaSlaPulse');

  const mutedVol = resolveCouncilTelemetryMasterVolumeState({
    personaId: 'RISK',
    masterVolumePct: 0,
    isMuted: false,
  });
  const lowVol = resolveCouncilTelemetryMasterVolumeState({
    personaId: 'RISK',
    masterVolumePct: 20,
    isMuted: false,
  });
  const nominalVol = resolveCouncilTelemetryMasterVolumeState({
    personaId: 'RISK',
    masterVolumePct: 78,
    isMuted: false,
  });
  const boostVol = resolveCouncilTelemetryMasterVolumeState({
    personaId: 'RISK',
    masterVolumePct: 96,
    isMuted: false,
  });

  const mutedGlow = resolveCouncilVolumeFillGlowTrack({
    volumeState: mutedVol,
    severity: 'critical',
  });
  assert.equal(mutedGlow.glowProfile, 'extinguished');
  assert.equal(mutedGlow.isGlowing, false);
  assert.equal(mutedGlow.isAnimated, false);
  assert.equal(mutedGlow.glowBlurPx, 0);
  assert.equal(mutedGlow.glowAlpha, 0);

  const lowGlow = resolveCouncilVolumeFillGlowTrack({
    volumeState: lowVol,
    severity: 'critical',
  });
  const nominalGlow = resolveCouncilVolumeFillGlowTrack({
    volumeState: nominalVol,
    severity: 'critical',
  });
  const boostGlow = resolveCouncilVolumeFillGlowTrack({
    volumeState: boostVol,
    severity: 'critical',
  });

  assert.equal(lowGlow.glowProfile, 'low');
  assert.equal(nominalGlow.glowProfile, 'nominal');
  assert.equal(boostGlow.glowProfile, 'boost');
  assert.equal(lowGlow.isGlowing, true);
  assert.equal(lowGlow.isAnimated, true);

  // Glow intensity scales monotonically with gain tier
  assert.ok(lowGlow.glowBlurPx < nominalGlow.glowBlurPx);
  assert.ok(nominalGlow.glowBlurPx < boostGlow.glowBlurPx);
  assert.ok(lowGlow.glowAlpha < nominalGlow.glowAlpha);
  assert.ok(nominalGlow.glowAlpha < boostGlow.glowAlpha);
  assert.ok(lowGlow.auraAlpha < nominalGlow.auraAlpha);
  assert.ok(nominalGlow.auraAlpha < boostGlow.auraAlpha);

  // Shimmer flows faster at higher gain levels
  assert.ok(boostGlow.flowDurationSec < nominalGlow.flowDurationSec);
  assert.ok(nominalGlow.flowDurationSec < lowGlow.flowDurationSec);

  // Active dragging boosts glow blur & accelerates flow speed
  const draggingNominal = resolveCouncilVolumeFillGlowTrack({
    volumeState: nominalVol,
    severity: 'critical',
    isDragging: true,
  });
  assert.ok(draggingNominal.glowBlurPx > nominalGlow.glowBlurPx);
  assert.ok(draggingNominal.flowDurationSec < nominalGlow.flowDurationSec);

  // Reduced motion preserves gain-scaled static glow while stopping animations
  const reducedBoost = resolveCouncilVolumeFillGlowTrack({
    volumeState: boostVol,
    severity: 'critical',
    prefersReducedMotion: true,
  });
  assert.equal(reducedBoost.isGlowing, true);
  assert.equal(reducedBoost.isAnimated, false);
  assert.equal(reducedBoost.glowProfile, 'boost');
  assert.equal(reducedBoost.glowBlurPx, boostGlow.glowBlurPx);
});

test('resolveCouncilMuteAudioLevelMeterRing tracks master gain arc sweep, beacon coordinates, hover/toggle expansion, and reduced motion', async () => {
  const {
    resolveCouncilTelemetryMasterVolumeState,
    resolveCouncilMuteAudioLevelMeterRing,
  } = await import('./councilPersonaSlaPulse');

  const mutedVol = resolveCouncilTelemetryMasterVolumeState({
    personaId: 'RISK',
    masterVolumePct: 0,
    isMuted: false,
  });
  const lowVol = resolveCouncilTelemetryMasterVolumeState({
    personaId: 'RISK',
    masterVolumePct: 25,
    isMuted: false,
  });
  const nominalVol = resolveCouncilTelemetryMasterVolumeState({
    personaId: 'RISK',
    masterVolumePct: 75,
    isMuted: false,
  });
  const boostVol = resolveCouncilTelemetryMasterVolumeState({
    personaId: 'RISK',
    masterVolumePct: 100,
    isMuted: false,
  });

  const mutedRing = resolveCouncilMuteAudioLevelMeterRing({
    volumeState: mutedVol,
    severity: 'critical',
  });
  assert.equal(mutedRing.glowProfile, 'extinguished');
  assert.equal(mutedRing.isActive, false);
  assert.equal(mutedRing.isAnimated, false);
  assert.equal(mutedRing.sweepRatio, 0);
  assert.equal(mutedRing.strokeDashoffset, mutedRing.circumference);
  assert.equal(mutedRing.showPeakDot, false);

  const lowRing = resolveCouncilMuteAudioLevelMeterRing({
    volumeState: lowVol,
    severity: 'critical',
  });
  const nominalRing = resolveCouncilMuteAudioLevelMeterRing({
    volumeState: nominalVol,
    severity: 'critical',
  });
  const boostRing = resolveCouncilMuteAudioLevelMeterRing({
    volumeState: boostVol,
    severity: 'critical',
  });

  // 25% sweeps to 3 o'clock (x ≈ 12 + r, y ≈ 12); 75% sweeps to 9 o'clock (x ≈ 12 - r, y ≈ 12)
  assert.equal(lowRing.glowProfile, 'low');
  assert.ok(Math.abs(lowRing.peakDotX - (12 + lowRing.radius)) < 0.05);
  assert.ok(Math.abs(lowRing.peakDotY - 12) < 0.05);

  assert.equal(nominalRing.glowProfile, 'nominal');
  assert.ok(Math.abs(nominalRing.peakDotX - (12 - nominalRing.radius)) < 0.05);
  assert.ok(Math.abs(nominalRing.peakDotY - 12) < 0.05);

  assert.equal(boostRing.glowProfile, 'boost');
  assert.equal(boostRing.strokeDashoffset, 0);
  assert.equal(boostRing.showPeakDot, true);

  // Glow blur and alpha increase monotonically across gain tiers
  assert.ok(lowRing.glowBlurPx < nominalRing.glowBlurPx);
  assert.ok(nominalRing.glowBlurPx < boostRing.glowBlurPx);
  assert.ok(lowRing.glowAlpha < nominalRing.glowAlpha);
  assert.ok(nominalRing.glowAlpha < boostRing.glowAlpha);

  // Interactive hover expands ring scale, stroke width, and glow blur
  const hoveredNominal = resolveCouncilMuteAudioLevelMeterRing({
    volumeState: nominalVol,
    severity: 'critical',
    isHovered: true,
  });
  assert.equal(hoveredNominal.interactionState, 'hovered');
  assert.ok(hoveredNominal.ringScale > nominalRing.ringScale);
  assert.ok(hoveredNominal.strokeWidth > nominalRing.strokeWidth);
  assert.ok(hoveredNominal.glowBlurPx > nominalRing.glowBlurPx);

  // Reduced motion preserves exact arc sweep & glow while disabling animations and scale pop
  const reducedBoost = resolveCouncilMuteAudioLevelMeterRing({
    volumeState: boostVol,
    severity: 'critical',
    isHovered: true,
    prefersReducedMotion: true,
  });
  assert.equal(reducedBoost.isActive, true);
  assert.equal(reducedBoost.isAnimated, false);
  assert.equal(reducedBoost.ringScale, 1);
  assert.equal(reducedBoost.strokeDashoffset, 0);
});

test('resolveCouncilMuteStatusRing changes status ring color, bloom intensity, and orbital speed across all active master gain zones', async () => {
  const {
    resolveCouncilTelemetryMasterVolumeState,
    resolveCouncilMuteStatusRing,
  } = await import('./councilPersonaSlaPulse');

  const mkVol = (pct: number, isMuted = false) =>
    resolveCouncilTelemetryMasterVolumeState({
      personaId: 'RISK',
      masterVolumePct: pct,
      isMuted,
    });

  const muted = resolveCouncilMuteStatusRing({ volumeState: mkVol(0) });
  const mutedToggle = resolveCouncilMuteStatusRing({
    volumeState: mkVol(78, true),
  });
  const low = resolveCouncilMuteStatusRing({ volumeState: mkVol(20) });
  const nominal = resolveCouncilMuteStatusRing({ volumeState: mkVol(55) });
  const high = resolveCouncilMuteStatusRing({ volumeState: mkVol(78) });
  const peak = resolveCouncilMuteStatusRing({ volumeState: mkVol(96) });

  assert.equal(muted.zone, 'muted');
  assert.equal(muted.isActive, false);
  assert.equal(muted.isAnimated, false);
  assert.equal(mutedToggle.zone, 'muted');
  assert.equal(mutedToggle.isActive, false);

  assert.equal(low.zone, 'low');
  assert.equal(low.primaryHex, '#10B981');
  assert.equal(nominal.zone, 'nominal');
  assert.equal(nominal.primaryHex, '#22D3EE');
  assert.equal(high.zone, 'high');
  assert.equal(high.primaryHex, '#F59E0B');
  assert.equal(peak.zone, 'peak');
  assert.equal(peak.primaryHex, '#FF2E63');

  // Every active zone has a distinct primary color
  const uniqueColors = new Set([
    muted.primaryHex,
    low.primaryHex,
    nominal.primaryHex,
    high.primaryHex,
    peak.primaryHex,
  ]);
  assert.equal(uniqueColors.size, 5);

  // Glow blur/alpha grow and spin/breath speed accelerates monotonically from low -> peak
  assert.ok(low.glowBlurPx < nominal.glowBlurPx);
  assert.ok(nominal.glowBlurPx < high.glowBlurPx);
  assert.ok(high.glowBlurPx < peak.glowBlurPx);
  assert.ok(peak.spinDurationSec < high.spinDurationSec);
  assert.ok(high.spinDurationSec < nominal.spinDurationSec);
  assert.ok(nominal.spinDurationSec < low.spinDurationSec);

  // Hover intensifies bloom and speeds up spin
  const hoveredHigh = resolveCouncilMuteStatusRing({
    volumeState: mkVol(78),
    isHovered: true,
  });
  assert.ok(hoveredHigh.glowBlurPx > high.glowBlurPx);
  assert.ok(hoveredHigh.spinDurationSec < high.spinDurationSec);

  // Reduced motion preserves gain-level color and static glow while disabling animations
  const reducedPeak = resolveCouncilMuteStatusRing({
    volumeState: mkVol(96),
    prefersReducedMotion: true,
  });
  assert.equal(reducedPeak.zone, 'peak');
  assert.equal(reducedPeak.primaryHex, '#FF2E63');
  assert.equal(reducedPeak.isActive, true);
  assert.equal(reducedPeak.isAnimated, false);
});

test('resolveCouncilVolumeFillGlowTrack activates animated glowing volume gradient shift strictly above 80% gain and scales smoothly to 100%', async () => {
  const {
    COUNCIL_VOLUME_GRADIENT_SHIFT_THRESHOLD_PCT,
    resolveCouncilTelemetryMasterVolumeState,
    resolveCouncilVolumeFillGlowTrack,
  } = await import('./councilPersonaSlaPulse');

  assert.equal(COUNCIL_VOLUME_GRADIENT_SHIFT_THRESHOLD_PCT, 80);

  const mkGlow = (pct: number, opts?: { isMuted?: boolean; isDragging?: boolean; reduced?: boolean }) =>
    resolveCouncilVolumeFillGlowTrack({
      volumeState: resolveCouncilTelemetryMasterVolumeState({
        personaId: 'RISK',
        masterVolumePct: pct,
        isMuted: Boolean(opts?.isMuted),
      }),
      severity: 'critical',
      isDragging: opts?.isDragging,
      prefersReducedMotion: opts?.reduced,
    });

  // At or below 80%: gradient shift stays inactive
  const at80 = mkGlow(80);
  assert.equal(at80.isGradientShiftActive, false);
  assert.equal(at80.isGradientShiftAnimated, false);
  assert.equal(at80.gradientShiftIntensity, 0);
  assert.equal(at80.gradientShiftDurationSec, 0);
  assert.equal(at80.backgroundSizeCss, '100% 100%');

  // Strictly above 80% (81%): gradient shift engages immediately
  const at81 = mkGlow(81);
  const at92 = mkGlow(92);
  const at100 = mkGlow(100);

  assert.equal(at81.isGradientShiftActive, true);
  assert.equal(at81.isGradientShiftAnimated, true);
  assert.equal(at81.backgroundSizeCss, '260% 100%');
  assert.ok(at81.gradientShiftIntensity > 0);
  assert.ok(at81.gradientShiftDurationSec > 0);

  // Intensity ramps up and shift cadence accelerates from 81% -> 92% -> 100%
  assert.ok(at81.gradientShiftIntensity < at92.gradientShiftIntensity);
  assert.ok(at92.gradientShiftIntensity < at100.gradientShiftIntensity);
  assert.equal(at100.gradientShiftIntensity, 1);
  assert.ok(at100.gradientShiftDurationSec < at92.gradientShiftDurationSec);
  assert.ok(at92.gradientShiftDurationSec < at81.gradientShiftDurationSec);

  // Active dragging accelerates the flowing gradient shift
  const dragging92 = mkGlow(92, { isDragging: true });
  assert.ok(dragging92.gradientShiftDurationSec < at92.gradientShiftDurationSec);

  // Muted above 80% suppresses gradient shift cleanly
  const muted95 = mkGlow(95, { isMuted: true });
  assert.equal(muted95.isGradientShiftActive, false);
  assert.equal(muted95.isGradientShiftAnimated, false);

  // Reduced motion preserves active spectral gradient while disabling animation
  const reduced95 = mkGlow(95, { reduced: true });
  assert.equal(reduced95.isGradientShiftActive, true);
  assert.equal(reduced95.isGradientShiftAnimated, false);
});

test('resolveCouncilTelemetryVolumePresets produces 25/50/75/100% quick-preset gain specs with exact active matching, muted clearing, and >80% gradient shift flags', async () => {
  const {
    COUNCIL_TELEMETRY_VOLUME_PRESETS,
    resolveCouncilTelemetryMasterVolumeState,
    resolveCouncilTelemetryVolumePresets,
  } = await import('./councilPersonaSlaPulse');

  assert.deepEqual([...COUNCIL_TELEMETRY_VOLUME_PRESETS], [25, 50, 75, 100]);

  const mkPresets = (pct: number, isMuted = false) =>
    resolveCouncilTelemetryVolumePresets({
      personaId: 'RISK',
      volumeState: resolveCouncilTelemetryMasterVolumeState({
        personaId: 'RISK',
        masterVolumePct: pct,
        isMuted,
      }),
    });

  // Default 78%: no exact preset active, 25/50/75 reached, only 100% triggers >80% gradient shift
  const at78 = mkPresets(78);
  assert.equal(at78.length, 4);
  assert.deepEqual(
    at78.map((p) => p.label),
    ['25%', '50%', '75%', '100%']
  );
  assert.deepEqual(
    at78.map((p) => p.isActive),
    [false, false, false, false]
  );
  assert.deepEqual(
    at78.map((p) => p.isReached),
    [true, true, true, false]
  );
  assert.deepEqual(
    at78.map((p) => p.triggersGradientShift),
    [false, false, false, true]
  );
  assert.deepEqual(
    at78.map((p) => p.zone),
    ['low', 'nominal', 'high', 'peak']
  );

  // Exact match highlights solely the matching preset
  for (const targetPct of [25, 50, 75, 100] as const) {
    const specs = mkPresets(targetPct);
    const activePcts = specs.filter((p) => p.isActive).map((p) => p.pct);
    assert.deepEqual(activePcts, [targetPct]);
  }

  // Distinct zone accent hex per preset and valid dB labels
  const uniqueAccents = new Set(at78.map((p) => p.accentHex));
  assert.equal(uniqueAccents.size, 4);
  assert.equal(at78[3].gainDbLabel, '0.0 dB');
  assert.match(at78[0].ariaLabel, /Set RISK telemetry master volume to 25%/);

  // When muted even at raw 75%, no preset is active or reached
  const mutedAt75 = mkPresets(75, true);
  assert.deepEqual(
    mutedAt75.map((p) => p.isActive),
    [false, false, false, false]
  );
  assert.deepEqual(
    mutedAt75.map((p) => p.isReached),
    [false, false, false, false]
  );
});

test('resolveCouncilAudioSpectrumEqConfig and stepCouncilAudioSpectrumEqFrame drive real-time 10-band gain-reactive glowing equalizer bars with peak-hold caps and impulse surges', async () => {
  const {
    COUNCIL_AUDIO_EQ_BANDS,
    resolveCouncilTelemetryMasterVolumeState,
    resolveCouncilAudioSpectrumEqConfig,
    stepCouncilAudioSpectrumEqFrame,
  } = await import('./councilPersonaSlaPulse');

  assert.equal(COUNCIL_AUDIO_EQ_BANDS.length, 10);
  assert.equal(COUNCIL_AUDIO_EQ_BANDS[0].label, '63Hz');
  assert.equal(COUNCIL_AUDIO_EQ_BANDS[9].label, '12kHz');

  const mkConfig = (
    pct: number,
    opts?: { isMuted?: boolean; reduced?: boolean; speech?: boolean }
  ) =>
    resolveCouncilAudioSpectrumEqConfig({
      personaId: 'RISK',
      volumeState: resolveCouncilTelemetryMasterVolumeState({
        personaId: 'RISK',
        masterVolumePct: pct,
        isMuted: Boolean(opts?.isMuted),
      }),
      severity: 'critical',
      overshootIntensity: 0.72,
      hasActiveSpeech: Boolean(opts?.speech),
      ordersPerSec: 84,
      jitterDeltaMs: 14,
      prefersReducedMotion: Boolean(opts?.reduced),
    });

  const mutedCfg = mkConfig(78, { isMuted: true });
  const lowCfg = mkConfig(25);
  const nominalCfg = mkConfig(50);
  const highCfg = mkConfig(75);
  const peakCfg = mkConfig(100);

  assert.equal(mutedCfg.gainZone, 'muted');
  assert.equal(mutedCfg.isActive, false);
  assert.equal(mutedCfg.isRealtimeAnimated, false);
  assert.equal(mutedCfg.glowBlurPx, 0);
  assert.equal(mutedCfg.bandCount, 10);

  assert.equal(lowCfg.gainZone, 'low');
  assert.equal(nominalCfg.gainZone, 'nominal');
  assert.equal(highCfg.gainZone, 'high');
  assert.equal(peakCfg.gainZone, 'peak');
  assert.equal(peakCfg.isActive, true);
  assert.equal(peakCfg.isRealtimeAnimated, true);

  // Amplitude ceiling, glow blur, glow alpha, and cadence speed scale monotonically across gain zones
  assert.ok(lowCfg.amplitudeCeiling < nominalCfg.amplitudeCeiling);
  assert.ok(nominalCfg.amplitudeCeiling < highCfg.amplitudeCeiling);
  assert.ok(highCfg.amplitudeCeiling < peakCfg.amplitudeCeiling);
  assert.equal(peakCfg.amplitudeCeiling, 1);

  assert.ok(lowCfg.glowBlurPx < nominalCfg.glowBlurPx);
  assert.ok(nominalCfg.glowBlurPx < highCfg.glowBlurPx);
  assert.ok(highCfg.glowBlurPx < peakCfg.glowBlurPx);

  assert.ok(lowCfg.frameCadenceSpeed < nominalCfg.frameCadenceSpeed);
  assert.ok(nominalCfg.frameCadenceSpeed < highCfg.frameCadenceSpeed);
  assert.ok(highCfg.frameCadenceSpeed < peakCfg.frameCadenceSpeed);

  // Distinct spectral glow color per gain zone
  const uniqueGlowColors = new Set([
    mutedCfg.cssVars['--eq-glow-rgb'],
    lowCfg.cssVars['--eq-glow-rgb'],
    nominalCfg.cssVars['--eq-glow-rgb'],
    highCfg.cssVars['--eq-glow-rgb'],
    peakCfg.cssVars['--eq-glow-rgb'],
  ]);
  assert.equal(uniqueGlowColors.size, 5);

  // Real-time frame stepping produces time-varying levels, peak-hold >= level, and higher average energy at higher gain
  const fLow = stepCouncilAudioSpectrumEqFrame({
    config: lowCfg,
    timeSec: 1.25,
    dtSec: 0.033,
    prevLevels: Array(10).fill(0.15),
    prevPeaks: Array(10).fill(0.15),
    gainImpulse: 0,
  });
  const fPeakT1 = stepCouncilAudioSpectrumEqFrame({
    config: peakCfg,
    timeSec: 1.25,
    dtSec: 0.033,
    prevLevels: Array(10).fill(0.2),
    prevPeaks: Array(10).fill(0.2),
    gainImpulse: 0,
  });
  const fPeakT2 = stepCouncilAudioSpectrumEqFrame({
    config: peakCfg,
    timeSec: 1.65,
    dtSec: 0.033,
    prevLevels: fPeakT1.levels,
    prevPeaks: fPeakT1.peaks,
    gainImpulse: 0,
  });
  assert.equal(fPeakT1.levels.length, 10);
  assert.equal(fPeakT1.peaks.length, 10);
  const avg = (arr: number[]) => arr.reduce((s, v) => s + v, 0) / arr.length;
  assert.ok(
    avg(fPeakT1.levels) > avg(fLow.levels),
    '100% gain EQ frame should have higher average bar height than 25% gain'
  );
  assert.ok(
    fPeakT1.levels.some((val, idx) => Math.abs(val - fPeakT2.levels[idx]) > 0.01),
    'Consecutive frames at different timestamps must visibly animate bar levels'
  );
  for (let i = 0; i < 10; i += 1) {
    assert.ok(
      fPeakT2.peaks[i] >= fPeakT2.levels[i] - 0.001,
      `Peak cap at band ${i} must never fall below active bar level`
    );
  }

  // Gain impulse boosts bar response and decays cleanly
  const fImpulse = stepCouncilAudioSpectrumEqFrame({
    config: nominalCfg,
    timeSec: 2.0,
    dtSec: 0.033,
    prevLevels: Array(10).fill(0.2),
    prevPeaks: Array(10).fill(0.2),
    gainImpulse: 0.9,
  });
  const fNoImpulse = stepCouncilAudioSpectrumEqFrame({
    config: nominalCfg,
    timeSec: 2.0,
    dtSec: 0.033,
    prevLevels: Array(10).fill(0.2),
    prevPeaks: Array(10).fill(0.2),
    gainImpulse: 0,
  });
  assert.ok(avg(fImpulse.levels) > avg(fNoImpulse.levels));
  assert.ok(fImpulse.nextGainImpulse < 0.9);

  // Muted collapses all bars to flatline floor
  const fMuted = stepCouncilAudioSpectrumEqFrame({
    config: mutedCfg,
    timeSec: 3.0,
    dtSec: 0.033,
    prevLevels: Array(10).fill(0.8),
    prevPeaks: Array(10).fill(0.9),
    gainImpulse: 0.5,
  });
  assert.ok(fMuted.levels.every((v) => v <= 0.1));
  assert.equal(fMuted.nextGainImpulse, 0);

  // Reduced motion preserves active gain-scaled static profile without rAF loop
  const reducedPeak = mkConfig(100, { reduced: true });
  assert.equal(reducedPeak.isActive, true);
  assert.equal(reducedPeak.isRealtimeAnimated, false);
  const fReduced = stepCouncilAudioSpectrumEqFrame({
    config: reducedPeak,
    timeSec: 4.0,
    dtSec: 0.033,
    prevLevels: Array(10).fill(0.1),
    prevPeaks: Array(10).fill(0.1),
    gainImpulse: 0,
  });
  assert.deepEqual(
    fReduced.levels,
    reducedPeak.bands.map((b) => b.staticLevel)
  );
});

test('resolveCouncilVolumeAdjustmentWave activates pulsing dual-phase neon audio wave during active gain adjustments and respects direction, muting, and reduced motion', async () => {
  const {
    buildSeamlessAudioSineWavePath,
    resolveCouncilTelemetryMasterVolumeState,
    resolveCouncilVolumeAdjustmentWave,
  } = await import('./councilPersonaSlaPulse');

  // Tileable sine-wave path starts and repeats cleanly at half-width (x=60) and full-width (x=120)
  const path = buildSeamlessAudioSineWavePath({
    amplitude: 3,
    cyclesPerFullWidth: 4,
    phaseRad: 0,
    width: 120,
    centerY: 6,
    steps: 48,
  });
  assert.match(path, /^M 0 6 /);
  assert.ok(path.includes('L 60 6'), 'Half-width wrap point should align with starting Y');
  assert.ok(path.endsWith('L 120 6'), 'Full-width end point should align with starting Y');

  const mkWave = (
    pct: number,
    opts?: {
      isMuted?: boolean;
      isDragging?: boolean;
      isAdjusting?: boolean;
      velocity?: number;
      direction?: -1 | 0 | 1;
      reduced?: boolean;
    }
  ) =>
    resolveCouncilVolumeAdjustmentWave({
      volumeState: resolveCouncilTelemetryMasterVolumeState({
        personaId: 'RISK',
        masterVolumePct: pct,
        isMuted: Boolean(opts?.isMuted),
      }),
      severity: 'critical',
      isDragging: opts?.isDragging,
      isAdjusting: opts?.isAdjusting,
      adjustmentVelocity: opts?.velocity,
      adjustmentDirection: opts?.direction,
      prefersReducedMotion: opts?.reduced,
    });

  // Resting state (not dragging, not adjusting): wave stays off
  const resting = mkWave(78);
  assert.equal(resting.isWaveActive, false);
  assert.equal(resting.isWaveAnimated, false);
  assert.equal(resting.waveIntensity, 0);
  assert.equal(resting.waveCycleDurationSec, 0);

  // Active dragging at low vs nominal vs peak gain scales intensity, amplitude, glow blur, and speed
  const dragLow = mkWave(25, { isDragging: true, velocity: 0.4, direction: 1 });
  const dragNominal = mkWave(50, { isDragging: true, velocity: 0.5, direction: 1 });
  const dragPeak = mkWave(100, { isDragging: true, velocity: 0.9, direction: 1 });

  assert.equal(dragLow.isWaveActive, true);
  assert.equal(dragLow.isWaveAnimated, true);
  assert.equal(dragLow.gainZone, 'low');
  assert.equal(dragNominal.gainZone, 'nominal');
  assert.equal(dragPeak.gainZone, 'peak');
  assert.equal(dragLow.animationDirection, 'normal');

  assert.ok(dragLow.waveIntensity < dragNominal.waveIntensity);
  assert.ok(dragNominal.waveIntensity < dragPeak.waveIntensity);
  assert.ok(dragLow.waveAmplitudePx < dragPeak.waveAmplitudePx);
  assert.ok(dragLow.neonGlowBlurPx < dragPeak.neonGlowBlurPx);
  assert.ok(dragPeak.waveCycleDurationSec < dragLow.waveCycleDurationSec);
  assert.ok(dragPeak.pulseDurationSec < dragLow.pulseDurationSec);

  // Decreasing gain reverses the traveling wave direction
  const adjustDown = mkWave(50, { isAdjusting: true, velocity: 0.6, direction: -1 });
  assert.equal(adjustDown.isWaveActive, true);
  assert.equal(adjustDown.animationDirection, 'reverse');
  assert.equal(adjustDown.cssVars['--vol-wave-direction'], 'reverse');

  // Muted suppresses the wave even while dragging
  const mutedDrag = mkWave(80, { isMuted: true, isDragging: true });
  assert.equal(mutedDrag.isWaveActive, false);
  assert.equal(mutedDrag.isWaveAnimated, false);
  assert.equal(mutedDrag.gainZone, 'muted');

  // Reduced motion keeps static wave geometry active during adjustment while stopping scroll/pulse animations
  const reducedDrag = mkWave(95, { isDragging: true, velocity: 0.8, reduced: true });
  assert.equal(reducedDrag.isWaveActive, true);
  assert.equal(reducedDrag.isWaveAnimated, false);
  assert.equal(reducedDrag.waveCycleDurationSec, 0);
  assert.equal(reducedDrag.pulseDurationSec, 0);
  assert.ok(reducedDrag.waveSvgPathPrimary.startsWith('M 0 '));
});

test('applyInstitutionalSoftClipGain and resolveCouncilSoftClipLimiterState enforce smooth tanh soft-clipping above 75% knee and expose armed/limiting/bypass/clip-risk modes', async () => {
  const {
    COUNCIL_SOFT_CLIP_LIMITER_CEILING_GAIN,
    COUNCIL_SOFT_CLIP_LIMITER_KNEE_PCT,
    applyInstitutionalSoftClipGain,
    computePerceptualAudioGain,
    resolveCouncilSoftClipLimiterState,
    resolveCouncilTelemetryMasterVolumeState,
  } = await import('./councilPersonaSlaPulse');

  assert.equal(COUNCIL_SOFT_CLIP_LIMITER_KNEE_PCT, 75);
  assert.equal(COUNCIL_SOFT_CLIP_LIMITER_CEILING_GAIN, 0.86);

  // Unity 1:1 transparent pass-through at or below 75% knee
  const gain50 = computePerceptualAudioGain(50);
  const gain75 = computePerceptualAudioGain(75);
  assert.equal(applyInstitutionalSoftClipGain(gain50, true), gain50);
  assert.equal(applyInstitutionalSoftClipGain(gain75, true), gain75);

  // Above 75% knee: smooth monotonic soft-clipping strictly below 0.86 ceiling
  const gain85 = computePerceptualAudioGain(85);
  const gain100 = computePerceptualAudioGain(100);
  const lim85 = applyInstitutionalSoftClipGain(gain85, true);
  const lim100 = applyInstitutionalSoftClipGain(gain100, true);
  assert.ok(lim85 > gain75 && lim85 < gain85);
  assert.ok(lim100 > lim85 && lim100 < COUNCIL_SOFT_CLIP_LIMITER_CEILING_GAIN);

  // Bypass returns exact raw linear gain
  assert.equal(applyInstitutionalSoftClipGain(gain100, false), 1);

  const mkLimiter = (
    pct: number,
    isLimiterEnabled: boolean,
    opts?: { isMuted?: boolean; reduced?: boolean }
  ) =>
    resolveCouncilSoftClipLimiterState({
      personaId: 'RISK',
      volumeState: resolveCouncilTelemetryMasterVolumeState({
        personaId: 'RISK',
        masterVolumePct: pct,
        isMuted: Boolean(opts?.isMuted),
      }),
      isLimiterEnabled,
      prefersReducedMotion: opts?.reduced,
    });

  // Armed (<= 75%, enabled)
  const armed = mkLimiter(50, true);
  assert.equal(armed.mode, 'armed');
  assert.equal(armed.isActivelyLimiting, false);
  assert.equal(armed.gainReductionDb, 0);
  assert.equal(armed.gainReductionLabel, '0.0dB');

  // Actively soft-clipping (> 75%, enabled)
  const limiting = mkLimiter(100, true);
  assert.equal(limiting.mode, 'limiting');
  assert.equal(limiting.isActivelyLimiting, true);
  assert.equal(limiting.isAnimated, true);
  assert.ok(limiting.gainReductionDb < -1.0, `Expected < -1.0 dB GR at 100%, got ${limiting.gainReductionDb}`);
  assert.match(limiting.gainReductionLabel, /^-\d+\.\ddB$/);
  assert.ok(limiting.limitedLinearGain < limiting.rawLinearGain);

  // Bypass safe (<= 80%, disabled)
  const bypass = mkLimiter(50, false);
  assert.equal(bypass.mode, 'bypass');
  assert.equal(bypass.isClipRisk, false);
  assert.equal(bypass.gainReductionLabel, 'BYP');
  assert.equal(bypass.limitedLinearGain, bypass.rawLinearGain);

  // Clip-risk warning (> 80%, disabled)
  const clipRisk = mkLimiter(100, false);
  assert.equal(clipRisk.mode, 'clip-risk');
  assert.equal(clipRisk.isClipRisk, true);
  assert.equal(clipRisk.isAnimated, true);

  // Muted suppresses limiting/clip-risk
  const mutedLim = mkLimiter(100, true, { isMuted: true });
  assert.equal(mutedLim.mode, 'muted');
  assert.equal(mutedLim.isAnimated, false);

  // Reduced motion disables pulsing animation while retaining active limiting state
  const reducedLim = mkLimiter(100, true, { reduced: true });
  assert.equal(reducedLim.mode, 'limiting');
  assert.equal(reducedLim.isActivelyLimiting, true);
  assert.equal(reducedLim.isAnimated, false);
});

test('resolveCouncilLimiterGrLedConfig and stepCouncilLimiterGrLedFrame light up the GR LED dynamically when live signal peaks exceed the clipping ceiling', async () => {
  const {
    resolveCouncilLimiterGrLedConfig,
    resolveCouncilTelemetryMasterVolumeState,
    stepCouncilLimiterGrLedFrame,
  } = await import('./councilPersonaSlaPulse');

  const mkLedCfg = (
    pct: number,
    isLimiterEnabled: boolean,
    opts?: { isMuted?: boolean; reduced?: boolean; speech?: boolean }
  ) =>
    resolveCouncilLimiterGrLedConfig({
      personaId: 'RISK',
      volumeState: resolveCouncilTelemetryMasterVolumeState({
        personaId: 'RISK',
        masterVolumePct: pct,
        isMuted: Boolean(opts?.isMuted),
      }),
      isLimiterEnabled,
      severity: 'critical',
      overshootIntensity: 0.78,
      hasActiveSpeech: Boolean(opts?.speech),
      jitterDeltaMs: 16,
      ordersPerSec: 90,
      prefersReducedMotion: Boolean(opts?.reduced),
    });

  // Muted: LED off
  const mutedCfg = mkLedCfg(100, true, { isMuted: true });
  assert.equal(mutedCfg.isMuted, true);
  assert.equal(mutedCfg.isRealtimeAnimated, false);
  const fMuted = stepCouncilLimiterGrLedFrame({
    config: mutedCfg,
    timeSec: 1.0,
    dtSec: 0.033,
    prevGrDepth: 0.8,
  });
  assert.equal(fMuted.ledMode, 'off');
  assert.equal(fMuted.isLit, false);
  assert.equal(fMuted.grDepth, 0);

  // 50% nominal gain with limiter ON: signal peaks remain below clipping ceiling -> standby
  const standbyCfg = mkLedCfg(50, true);
  const fStandby = stepCouncilLimiterGrLedFrame({
    config: standbyCfg,
    timeSec: 1.0,
    dtSec: 0.033,
    prevGrDepth: 0,
  });
  assert.equal(fStandby.ledMode, 'standby');
  assert.equal(fStandby.isLit, false);
  assert.equal(fStandby.exceedsCeiling, false);
  assert.equal(fStandby.grDepth, 0);

  // 100% drive with limiter ON: live signal peaks exceed ceiling -> GR LED lights up dynamically and varies over time
  const peakOnCfg = mkLedCfg(100, true, { speech: true });
  assert.equal(peakOnCfg.isRealtimeAnimated, true);
  const frames = [0.2, 0.55, 0.9, 1.35, 1.8].map((t) =>
    stepCouncilLimiterGrLedFrame({
      config: peakOnCfg,
      timeSec: t,
      dtSec: 0.033,
      prevGrDepth: 0.2,
    })
  );
  assert.ok(
    frames.some((f) => f.exceedsCeiling && f.ledMode === 'gr-active' && f.isLit),
    '100% drive with limiter ON must trigger gr-active LED when signal peaks exceed ceiling'
  );
  assert.ok(
    frames.some((f) => f.instantGrDb < -0.5),
    'Active GR frames should report negative instantaneous gain reduction dB'
  );
  const depths = frames.map((f) => f.grDepth);
  assert.ok(
    Math.max(...depths) - Math.min(...depths) > 0.01,
    'GR LED depth should fluctuate dynamically across timestamps'
  );

  // 100% drive with limiter BYPASSED: signal peaks exceeding ceiling light up clip-overload LED
  const peakOffCfg = mkLedCfg(100, false, { speech: true });
  const fClip = stepCouncilLimiterGrLedFrame({
    config: peakOffCfg,
    timeSec: 0.55,
    dtSec: 0.033,
    prevGrDepth: 0,
    peakImpulse: 0.6,
  });
  assert.equal(fClip.exceedsCeiling, true);
  assert.equal(fClip.ledMode, 'clip-overload');
  assert.equal(fClip.isLit, true);

  // Reduced motion: static lit GR LED at 100% with limiter ON without rAF loop
  const reducedPeak = mkLedCfg(100, true, { reduced: true, speech: true });
  assert.equal(reducedPeak.isRealtimeAnimated, false);
  const fReduced = stepCouncilLimiterGrLedFrame({
    config: reducedPeak,
    timeSec: 2.0,
    dtSec: 0.033,
  });
  assert.equal(fReduced.ledMode, 'gr-active');
  assert.equal(fReduced.isLit, true);
  assert.equal(fReduced.exceedsCeiling, true);
});

test('stepCouncilLimiterGrLedFrame executes 3-stage peak flare and holds captured ceiling peaks visibly for 300ms before smooth decay', async () => {
  const {
    COUNCIL_LIMITER_GR_PEAK_HOLD_MS,
    resolveCouncilLimiterGrLedConfig,
    resolveCouncilTelemetryMasterVolumeState,
    stepCouncilLimiterGrLedFrame,
  } = await import('./councilPersonaSlaPulse');

  assert.equal(COUNCIL_LIMITER_GR_PEAK_HOLD_MS, 300);

  const mkCfg = (pct: number, isMuted = false) =>
    resolveCouncilLimiterGrLedConfig({
      personaId: 'RISK',
      volumeState: resolveCouncilTelemetryMasterVolumeState({
        personaId: 'RISK',
        masterVolumePct: pct,
        isMuted,
      }),
      isLimiterEnabled: true,
      severity: 'critical',
      overshootIntensity: 0.82,
      hasActiveSpeech: true,
      jitterDeltaMs: 14,
      ordersPerSec: 95,
      prefersReducedMotion: false,
    });

  // Stage 1: Fresh peak above ceiling at 100% -> attack-flash & 300ms peak hold latched
  const peakCfg = mkCfg(100);
  const strike = stepCouncilLimiterGrLedFrame({
    config: peakCfg,
    timeSec: 0.55,
    dtSec: 0.033,
    prevGrDepth: 0,
    prevPeakHoldDepth: 0,
    prevPeakHoldRemainingMs: 0,
    prevPeakHoldAgeMs: 0,
    peakImpulse: 0.7,
  });
  assert.equal(strike.exceedsCeiling, true);
  assert.equal(strike.peakFlareStage, 'attack-flash');
  assert.equal(strike.peakHoldRemainingMs, 300);
  assert.equal(strike.isPeakHoldActive, true);
  assert.ok(strike.peakHoldDepth >= 0.4, 'Captured peakHoldDepth should reflect strong ceiling hit');
  assert.ok(strike.coreFlashBoost > 0.5, 'Attack flash should boost core specular flash');
  assert.ok(strike.outerRingOpacity > 0.5, 'Attack flash should illuminate expanding outer shockwave ring');

  // Now drop signal immediately to 50% (well below ceiling) and advance frame-by-frame in 50ms steps
  const calmCfg = mkCfg(50);
  let cur = strike;
  const capturedHoldDepth = strike.peakHoldDepth;

  // After 100ms (2 x 50ms): still inside 300ms hold window (~200ms remaining), in Stage 2 ('peak-hold')
  for (let i = 1; i <= 2; i++) {
    cur = stepCouncilLimiterGrLedFrame({
      config: calmCfg,
      timeSec: 0.55 + i * 0.05,
      dtSec: 0.05,
      prevGrDepth: cur.grDepth,
      prevPeakHoldDepth: cur.peakHoldDepth,
      prevPeakHoldRemainingMs: cur.peakHoldRemainingMs,
      prevPeakHoldAgeMs: cur.peakHoldAgeMs,
    });
  }
  assert.equal(cur.exceedsCeiling, false);
  assert.equal(cur.peakFlareStage, 'peak-hold');
  assert.equal(cur.isLit, true, 'LED must linger visibly illuminated during 300ms hold window');
  assert.equal(cur.ledMode, 'gr-active');
  assert.equal(cur.peakHoldDepth, capturedHoldDepth, 'Latched peakHoldDepth must stay held steady during 300ms');
  assert.equal(cur.peakHoldRemainingMs, 200);

  // Advance another 150ms (total 250ms elapsed -> 50ms remaining): still lingering in peak-hold!
  for (let i = 3; i <= 5; i++) {
    cur = stepCouncilLimiterGrLedFrame({
      config: calmCfg,
      timeSec: 0.55 + i * 0.05,
      dtSec: 0.05,
      prevGrDepth: cur.grDepth,
      prevPeakHoldDepth: cur.peakHoldDepth,
      prevPeakHoldRemainingMs: cur.peakHoldRemainingMs,
      prevPeakHoldAgeMs: cur.peakHoldAgeMs,
    });
  }
  assert.equal(cur.peakFlareStage, 'peak-hold');
  assert.equal(cur.peakHoldRemainingMs, 50);
  assert.equal(cur.isLit, true);

  // Advance 100ms more (350ms total -> 300ms timer expired): enters Stage 3 ('afterglow-decay')
  for (let i = 6; i <= 7; i++) {
    cur = stepCouncilLimiterGrLedFrame({
      config: calmCfg,
      timeSec: 0.55 + i * 0.05,
      dtSec: 0.05,
      prevGrDepth: cur.grDepth,
      prevPeakHoldDepth: cur.peakHoldDepth,
      prevPeakHoldRemainingMs: cur.peakHoldRemainingMs,
      prevPeakHoldAgeMs: cur.peakHoldAgeMs,
    });
  }
  assert.equal(cur.peakHoldRemainingMs, 0);
  assert.equal(cur.peakFlareStage, 'afterglow-decay');
  assert.ok(cur.peakHoldDepth < capturedHoldDepth, 'peakHoldDepth should decay smoothly after 300ms hold elapses');

  // Advance 400ms more -> fully decayed back to standby & idle
  for (let i = 8; i <= 16; i++) {
    cur = stepCouncilLimiterGrLedFrame({
      config: calmCfg,
      timeSec: 0.55 + i * 0.05,
      dtSec: 0.05,
      prevGrDepth: cur.grDepth,
      prevPeakHoldDepth: cur.peakHoldDepth,
      prevPeakHoldRemainingMs: cur.peakHoldRemainingMs,
      prevPeakHoldAgeMs: cur.peakHoldAgeMs,
    });
  }
  assert.equal(cur.peakFlareStage, 'idle');
  assert.equal(cur.ledMode, 'standby');
  assert.equal(cur.isLit, false);
  assert.equal(cur.peakHoldDepth, 0);

  // Muting clears any active peak-hold timer immediately
  const muted = stepCouncilLimiterGrLedFrame({
    config: mkCfg(100, true),
    timeSec: 2.0,
    dtSec: 0.033,
    prevGrDepth: 0.8,
    prevPeakHoldDepth: 0.9,
    prevPeakHoldRemainingMs: 250,
    prevPeakHoldAgeMs: 50,
  });
  assert.equal(muted.ledMode, 'off');
  assert.equal(muted.peakFlareStage, 'idle');
  assert.equal(muted.peakHoldRemainingMs, 0);
  assert.equal(muted.peakHoldDepth, 0);
});

test('soft-knee audio compression threshold clamps [40..90], reshapes dynamic range compression, and updates limiter & GR LED sensitivity', async () => {
  const {
    COUNCIL_SOFT_CLIP_LIMITER_CEILING_GAIN,
    applyInstitutionalSoftClipGain,
    clampCouncilSoftKneeThresholdPct,
    computePerceptualAudioGain,
    resolveCouncilLimiterGrLedConfig,
    resolveCouncilSoftClipCeilingGain,
    resolveCouncilSoftClipLimiterState,
    resolveCouncilSoftKneeThresholdState,
    resolveCouncilTelemetryMasterVolumeState,
    stepCouncilLimiterGrLedFrame,
  } = await import('./councilPersonaSlaPulse');

  // Clamping boundaries
  assert.equal(clampCouncilSoftKneeThresholdPct(15), 40);
  assert.equal(clampCouncilSoftKneeThresholdPct(99), 90);
  assert.equal(clampCouncilSoftKneeThresholdPct(Number.NaN), 75);
  assert.equal(clampCouncilSoftKneeThresholdPct(62.4), 62);

  // Exact ceiling preservation at default 75% knee & monotonic scaling across [40..90]
  assert.equal(
    resolveCouncilSoftClipCeilingGain(75),
    COUNCIL_SOFT_CLIP_LIMITER_CEILING_GAIN
  );
  const ceilLow = resolveCouncilSoftClipCeilingGain(42);
  const ceilMid = resolveCouncilSoftClipCeilingGain(75);
  const ceilHigh = resolveCouncilSoftClipCeilingGain(88);
  assert.ok(ceilLow < ceilMid && ceilMid < ceilHigh);

  // At 65% master gain: 75% threshold is 1:1 transparent, while 42% threshold actively compresses!
  const gain65 = computePerceptualAudioGain(65);
  const outTransparent = applyInstitutionalSoftClipGain(gain65, true, 75);
  const outCompressed = applyInstitutionalSoftClipGain(gain65, true, 42);
  assert.equal(outTransparent, Number(gain65.toFixed(4)));
  assert.ok(
    outCompressed < gain65,
    'Lowering soft-knee threshold to 42% must actively compress 65% gain'
  );
  assert.ok(outCompressed <= ceilLow);

  // Threshold UI state across transparent -> soft-knee-active -> heavy-compression -> bypassed -> muted
  const vol55 = resolveCouncilTelemetryMasterVolumeState({
    personaId: 'RISK',
    masterVolumePct: 55,
    isMuted: false,
  });
  const stTransparent = resolveCouncilSoftKneeThresholdState({
    personaId: 'RISK',
    volumeState: vol55,
    isLimiterEnabled: true,
    thresholdPct: 75,
  });
  assert.equal(stTransparent.zone, 'transparent');
  assert.equal(stTransparent.isCompressing, false);
  assert.equal(stTransparent.ratioLabel, '1:1');

  const stSoftKnee = resolveCouncilSoftKneeThresholdState({
    personaId: 'RISK',
    volumeState: vol55,
    isLimiterEnabled: true,
    thresholdPct: 45,
  });
  assert.equal(stSoftKnee.zone, 'soft-knee-active');
  assert.equal(stSoftKnee.isCompressing, true);
  assert.ok(stSoftKnee.gainReductionDb < 0);
  assert.ok(stSoftKnee.effectiveRatio > 1.5);
  assert.ok(stSoftKnee.kneeCurveSvgPath.startsWith('M '));

  const vol95 = resolveCouncilTelemetryMasterVolumeState({
    personaId: 'RISK',
    masterVolumePct: 95,
    isMuted: false,
  });
  const stHeavy = resolveCouncilSoftKneeThresholdState({
    personaId: 'RISK',
    volumeState: vol95,
    isLimiterEnabled: true,
    thresholdPct: 45,
  });
  assert.equal(stHeavy.zone, 'heavy-compression');
  assert.equal(stHeavy.isCompressing, true);

  const stBypass = resolveCouncilSoftKneeThresholdState({
    personaId: 'RISK',
    volumeState: vol95,
    isLimiterEnabled: false,
    thresholdPct: 45,
  });
  assert.equal(stBypass.zone, 'bypassed');
  assert.equal(stBypass.isCompressing, false);

  // Limiter badge and GR LED immediately react when lowering threshold below 55% master gain
  const limAt42 = resolveCouncilSoftClipLimiterState({
    personaId: 'RISK',
    volumeState: vol55,
    isLimiterEnabled: true,
    thresholdPct: 42,
  });
  assert.equal(limAt42.mode, 'limiting');
  assert.equal(limAt42.kneePct, 42);
  assert.ok(limAt42.gainReductionDb < 0);

  const grCfgLowKnee = resolveCouncilLimiterGrLedConfig({
    personaId: 'RISK',
    volumeState: vol55,
    isLimiterEnabled: true,
    thresholdPct: 42,
    severity: 'critical',
    overshootIntensity: 0.75,
    hasActiveSpeech: true,
  });
  const grFrame = stepCouncilLimiterGrLedFrame({
    config: grCfgLowKnee,
    timeSec: 0.55,
    dtSec: 0.033,
    peakImpulse: 0.5,
  });
  assert.equal(grFrame.ledMode, 'gr-active');
  assert.equal(grFrame.isLit, true);
});

test('resolveCouncilLimiterGrMeterFrame maps limiter attenuation depth across muted, idle, attenuating, heavy-attenuation, and clip-bypass states', async () => {
  const {
    resolveCouncilLimiterGrLedConfig,
    resolveCouncilLimiterGrMeterFrame,
    resolveCouncilSoftClipLimiterState,
    resolveCouncilTelemetryMasterVolumeState,
    stepCouncilLimiterGrLedFrame,
  } = await import('./councilPersonaSlaPulse');

  const runMeter = (
    pct: number,
    isLimiterEnabled: boolean,
    thresholdPct: number,
    opts?: { isMuted?: boolean; peakImpulse?: number }
  ) => {
    const volumeState = resolveCouncilTelemetryMasterVolumeState({
      personaId: 'RISK',
      masterVolumePct: pct,
      isMuted: Boolean(opts?.isMuted),
    });
    const limiterState = resolveCouncilSoftClipLimiterState({
      personaId: 'RISK',
      volumeState,
      isLimiterEnabled,
      thresholdPct,
    });
    const ledCfg = resolveCouncilLimiterGrLedConfig({
      personaId: 'RISK',
      volumeState,
      isLimiterEnabled,
      thresholdPct,
      severity: 'critical',
      overshootIntensity: 0.85,
      hasActiveSpeech: true,
      jitterDeltaMs: 18,
      ordersPerSec: 95,
    });
    const ledFrame = stepCouncilLimiterGrLedFrame({
      config: ledCfg,
      timeSec: 0.55,
      dtSec: 0.033,
      prevGrDepth: 0,
      peakImpulse: opts?.peakImpulse ?? 0,
    });
    return resolveCouncilLimiterGrMeterFrame({ ledFrame, limiterState });
  };

  // Muted -> 0 attenuation, 0 lit segments
  const mMuted = runMeter(100, true, 75, { isMuted: true });
  assert.equal(mMuted.meterState, 'muted');
  assert.equal(mMuted.attenuationPct, 0);
  assert.equal(mMuted.litSegments, 0);
  assert.equal(mMuted.isAttenuating, false);

  // 50% nominal gain with 75% threshold -> transparent idle
  const mIdle = runMeter(50, true, 75);
  assert.equal(mIdle.meterState, 'idle');
  assert.equal(mIdle.attenuationPct, 0);
  assert.equal(mIdle.litSegments, 0);
  assert.equal(mIdle.isAttenuating, false);

  // 55% gain with lowered 42% threshold -> active soft-knee attenuation
  const mSoft = runMeter(55, true, 42, { peakImpulse: 0.35 });
  assert.ok(
    mSoft.meterState === 'attenuating' || mSoft.meterState === 'heavy-attenuation'
  );
  assert.equal(mSoft.isAttenuating, true);
  assert.ok(mSoft.attenuationPct > 0);
  assert.ok(mSoft.attenuationDb < 0);
  assert.ok(mSoft.litSegments >= 1);
  assert.ok(mSoft.peakHoldPct >= mSoft.attenuationPct);

  // 100% drive with tight 42% threshold -> heavy attenuation with high segment count
  const mHeavy = runMeter(100, true, 42, { peakImpulse: 0.85 });
  assert.equal(mHeavy.meterState, 'heavy-attenuation');
  assert.equal(mHeavy.isAttenuating, true);
  assert.ok(mHeavy.attenuationPct >= 55);
  assert.ok(mHeavy.litSegments >= 4);
  assert.ok(mHeavy.attenuationDb <= -3.0);

  // 100% drive with limiter bypassed -> crimson clip-bypass overload meter
  const mBypassClip = runMeter(100, false, 75, { peakImpulse: 0.75 });
  assert.equal(mBypassClip.meterState, 'clip-bypass');
  assert.equal(mBypassClip.isAttenuating, true);
  assert.ok(mBypassClip.attenuationPct >= 22);
  assert.ok(mBypassClip.fillGradientCss.includes('#FF2E55'));
});

test('resolveCouncilLimiterGrMeterFrame triggers -12 dBFS warning LED only when limiter attenuation depth strictly exceeds -12 dBFS', async () => {
  const {
    COUNCIL_LIMITER_GR_METER_MAX_DB,
    COUNCIL_LIMITER_GR_WARNING_THRESHOLD_DB,
    resolveCouncilLimiterGrLedConfig,
    resolveCouncilLimiterGrMeterFrame,
    resolveCouncilSoftClipLimiterState,
    resolveCouncilTelemetryMasterVolumeState,
    stepCouncilLimiterGrLedFrame,
  } = await import('./councilPersonaSlaPulse');

  assert.equal(COUNCIL_LIMITER_GR_METER_MAX_DB, 18.0);
  assert.equal(COUNCIL_LIMITER_GR_WARNING_THRESHOLD_DB, -12.0);

  // Exact -12.0 dBFS boundary -> NOT yet exceeding -12 dBFS
  const atBoundary = resolveCouncilLimiterGrMeterFrame({
    ledFrame: {
      ledMode: 'gr-active',
      isLit: true,
      exceedsCeiling: true,
      grDepth: 0,
      peakHoldDepth: 0,
      instantGrDb: -12.0,
    },
    limiterState: {
      isEnabled: true,
      mode: 'limiting',
      gainReductionDb: -12.0,
    },
  });
  assert.equal(atBoundary.attenuationDb, -12);
  assert.equal(atBoundary.isDeepAttenuationWarning, false);
  assert.equal(atBoundary.warningThresholdDb, -12);
  assert.equal(atBoundary.warningMarkPct, 66.7);

  // Strictly exceeding -12 dBFS (-12.15 dBFS) -> triggers warning LED
  const beyondBoundary = resolveCouncilLimiterGrMeterFrame({
    ledFrame: {
      ledMode: 'gr-active',
      isLit: true,
      exceedsCeiling: true,
      grDepth: 0,
      peakHoldDepth: 0,
      instantGrDb: -12.15,
    },
    limiterState: {
      isEnabled: true,
      mode: 'limiting',
      gainReductionDb: -12.15,
    },
  });
  assert.equal(beyondBoundary.attenuationDb, -12.15);
  assert.equal(beyondBoundary.isDeepAttenuationWarning, true);
  assert.equal(beyondBoundary.warningLedColorHex, '#FF4D6D');
  assert.equal(beyondBoundary.meterState, 'heavy-attenuation');

  // Realistic live pipeline: default 78% gain + 75% knee stays calmly inside -12 dBFS
  const nomVol = resolveCouncilTelemetryMasterVolumeState({
    personaId: 'RISK',
    masterVolumePct: 78,
    isMuted: false,
  });
  const nomLim = resolveCouncilSoftClipLimiterState({
    personaId: 'RISK',
    volumeState: nomVol,
    isLimiterEnabled: true,
    thresholdPct: 75,
  });
  const nomCfg = resolveCouncilLimiterGrLedConfig({
    personaId: 'RISK',
    volumeState: nomVol,
    isLimiterEnabled: true,
    thresholdPct: 75,
    severity: 'critical',
    overshootIntensity: 0.7,
    hasActiveSpeech: true,
  });
  const nomLed = stepCouncilLimiterGrLedFrame({
    config: nomCfg,
    timeSec: 0.4,
    dtSec: 0.033,
  });
  const nomMeter = resolveCouncilLimiterGrMeterFrame({
    ledFrame: nomLed,
    limiterState: nomLim,
  });
  assert.equal(nomMeter.isDeepAttenuationWarning, false);

  // Realistic live pipeline: 100% drive + tight 42% knee exceeds -12 dBFS -> warning LED active
  const deepVol = resolveCouncilTelemetryMasterVolumeState({
    personaId: 'RISK',
    masterVolumePct: 100,
    isMuted: false,
  });
  const deepLim = resolveCouncilSoftClipLimiterState({
    personaId: 'RISK',
    volumeState: deepVol,
    isLimiterEnabled: true,
    thresholdPct: 42,
  });
  const deepCfg = resolveCouncilLimiterGrLedConfig({
    personaId: 'RISK',
    volumeState: deepVol,
    isLimiterEnabled: true,
    thresholdPct: 42,
    severity: 'critical',
    overshootIntensity: 0.85,
    hasActiveSpeech: true,
    ordersPerSec: 95,
  });
  const deepLed = stepCouncilLimiterGrLedFrame({
    config: deepCfg,
    timeSec: 0.55,
    dtSec: 0.033,
    peakImpulse: 0.65,
  });
  const deepMeter = resolveCouncilLimiterGrMeterFrame({
    ledFrame: deepLed,
    limiterState: deepLim,
  });
  assert.ok(deepMeter.attenuationDb < -12);
  assert.equal(deepMeter.isDeepAttenuationWarning, true);

  // Bypassed limiter does NOT fire -12 dBFS attenuation warning LED
  const bypassLim = resolveCouncilSoftClipLimiterState({
    personaId: 'RISK',
    volumeState: deepVol,
    isLimiterEnabled: false,
    thresholdPct: 42,
  });
  const bypassMeter = resolveCouncilLimiterGrMeterFrame({
    ledFrame: { ...deepLed, ledMode: 'clip-overload' },
    limiterState: bypassLim,
  });
  assert.equal(bypassMeter.meterState, 'clip-bypass');
  assert.equal(bypassMeter.isDeepAttenuationWarning, false);
});

test('formatCouncilLimiterGrAttenuationDbfs and resolveCouncilLimiterGrMeterFrame format real-time attenuation depth in negative dBFS with semantic tones', async () => {
  const {
    formatCouncilLimiterGrAttenuationDbfs,
    resolveCouncilLimiterGrMeterFrame,
  } = await import('./councilPersonaSlaPulse');

  assert.deepEqual(formatCouncilLimiterGrAttenuationDbfs(0), {
    value: '-0.0',
    unit: 'dBFS',
    label: '-0.0 dBFS',
  });
  assert.deepEqual(formatCouncilLimiterGrAttenuationDbfs(-4.26), {
    value: '-4.3',
    unit: 'dBFS',
    label: '-4.3 dBFS',
  });
  assert.deepEqual(formatCouncilLimiterGrAttenuationDbfs(15.44), {
    value: '-15.4',
    unit: 'dBFS',
    label: '-15.4 dBFS',
  });

  // Idle -> -0.0 dBFS, idle tone
  const idleFrame = resolveCouncilLimiterGrMeterFrame({
    ledFrame: {
      ledMode: 'standby',
      isLit: false,
      exceedsCeiling: false,
      grDepth: 0,
      peakHoldDepth: 0,
      instantGrDb: 0,
    },
    limiterState: { isEnabled: true, mode: 'armed', gainReductionDb: 0 },
  });
  assert.equal(idleFrame.attenuationReadoutLabel, '-0.0 dBFS');
  assert.equal(idleFrame.attenuationReadoutValue, '-0.0');
  assert.equal(idleFrame.attenuationReadoutUnit, 'dBFS');
  assert.equal(idleFrame.readoutTone, 'idle');

  // Moderate attenuation (-3.8 dBFS) -> attenuating tone
  const modFrame = resolveCouncilLimiterGrMeterFrame({
    ledFrame: {
      ledMode: 'gr-active',
      isLit: true,
      exceedsCeiling: true,
      grDepth: 0,
      peakHoldDepth: 0,
      instantGrDb: -3.8,
    },
    limiterState: { isEnabled: true, mode: 'limiting', gainReductionDb: -3.8 },
  });
  assert.equal(modFrame.attenuationReadoutLabel, '-3.8 dBFS');
  assert.equal(modFrame.readoutTone, 'attenuating');
  assert.equal(modFrame.readoutColorHex, '#FDE68A');

  // Deep warning attenuation (-14.7 dBFS) -> warning-12db tone
  const warnFrame = resolveCouncilLimiterGrMeterFrame({
    ledFrame: {
      ledMode: 'gr-active',
      isLit: true,
      exceedsCeiling: true,
      grDepth: 0,
      peakHoldDepth: 0,
      instantGrDb: -14.7,
    },
    limiterState: { isEnabled: true, mode: 'limiting', gainReductionDb: -14.7 },
  });
  assert.equal(warnFrame.attenuationReadoutLabel, '-14.7 dBFS');
  assert.equal(warnFrame.readoutTone, 'warning-12db');
  assert.equal(warnFrame.readoutColorHex, '#FFE4E8');

  // Bypassed clip overload -> -0.0 dBFS, clip-bypass tone
  const bypassFrame = resolveCouncilLimiterGrMeterFrame({
    ledFrame: {
      ledMode: 'clip-overload',
      isLit: true,
      exceedsCeiling: true,
      grDepth: 0.5,
      peakHoldDepth: 0.5,
      instantGrDb: 0,
    },
    limiterState: { isEnabled: false, mode: 'clip-risk', gainReductionDb: 0 },
  });
  assert.equal(bypassFrame.attenuationReadoutLabel, '-0.0 dBFS');
  assert.equal(bypassFrame.readoutTone, 'clip-bypass');
  assert.equal(bypassFrame.readoutColorHex, '#FDA4AF');
});

test('warning LED blink frequency selector resolves Slow 1Hz, Normal 2Hz, and Rapid 4Hz cadences and propagates through resolveCouncilLimiterGrMeterFrame', async () => {
  const {
    COUNCIL_LIMITER_WARN_BLINK_MODES,
    DEFAULT_COUNCIL_LIMITER_WARN_BLINK_MODE,
    cycleCouncilLimiterWarnBlinkMode,
    normalizeCouncilLimiterWarnBlinkMode,
    resolveCouncilLimiterGrMeterFrame,
    resolveCouncilLimiterWarnBlinkSpec,
  } = await import('./councilPersonaSlaPulse');

  assert.equal(DEFAULT_COUNCIL_LIMITER_WARN_BLINK_MODE, 'normal');
  assert.equal(COUNCIL_LIMITER_WARN_BLINK_MODES.length, 3);

  assert.equal(normalizeCouncilLimiterWarnBlinkMode('slow'), 'slow');
  assert.equal(normalizeCouncilLimiterWarnBlinkMode('1Hz'), 'slow');
  assert.equal(normalizeCouncilLimiterWarnBlinkMode('normal'), 'normal');
  assert.equal(normalizeCouncilLimiterWarnBlinkMode('2hz'), 'normal');
  assert.equal(normalizeCouncilLimiterWarnBlinkMode('rapid'), 'rapid');
  assert.equal(normalizeCouncilLimiterWarnBlinkMode('4Hz'), 'rapid');
  assert.equal(normalizeCouncilLimiterWarnBlinkMode('invalid'), 'normal');

  assert.equal(cycleCouncilLimiterWarnBlinkMode('slow'), 'normal');
  assert.equal(cycleCouncilLimiterWarnBlinkMode('normal'), 'rapid');
  assert.equal(cycleCouncilLimiterWarnBlinkMode('rapid'), 'slow');

  const slowSpec = resolveCouncilLimiterWarnBlinkSpec('slow');
  assert.equal(slowSpec.fullLabel, 'Slow 1Hz');
  assert.equal(slowSpec.frequencyHz, 1);
  assert.equal(slowSpec.periodCss, '1s');

  const normalSpec = resolveCouncilLimiterWarnBlinkSpec('normal');
  assert.equal(normalSpec.fullLabel, 'Normal 2Hz');
  assert.equal(normalSpec.frequencyHz, 2);
  assert.equal(normalSpec.periodCss, '0.5s');

  const rapidSpec = resolveCouncilLimiterWarnBlinkSpec('rapid');
  assert.equal(rapidSpec.fullLabel, 'Rapid 4Hz');
  assert.equal(rapidSpec.frequencyHz, 4);
  assert.equal(rapidSpec.periodCss, '0.25s');

  const baseInput = {
    ledFrame: {
      ledMode: 'gr-active' as const,
      isLit: true,
      exceedsCeiling: true,
      grDepth: 0,
      peakHoldDepth: 0,
      instantGrDb: -15.2,
    },
    limiterState: {
      isEnabled: true,
      mode: 'limiting' as const,
      gainReductionDb: -15.2,
    },
  };

  const slowFrame = resolveCouncilLimiterGrMeterFrame({
    ...baseInput,
    warnBlinkMode: 'slow',
  });
  assert.equal(slowFrame.isDeepAttenuationWarning, true);
  assert.equal(slowFrame.warnBlinkMode, 'slow');
  assert.equal(slowFrame.warnBlinkHz, 1);
  assert.equal(slowFrame.warnBlinkPeriodCss, '1s');

  const rapidFrame = resolveCouncilLimiterGrMeterFrame({
    ...baseInput,
    warnBlinkMode: 'rapid',
  });
  assert.equal(rapidFrame.isDeepAttenuationWarning, true);
  assert.equal(rapidFrame.warnBlinkMode, 'rapid');
  assert.equal(rapidFrame.warnBlinkHz, 4);
  assert.equal(rapidFrame.warnBlinkPeriodCss, '0.25s');
  assert.equal(rapidFrame.warnBlinkWaveform, 'sine');
});

test('smooth sine-wave pulse keyframe drives warning LED blink flash symmetrically across 1Hz/2Hz/4Hz cadences', async () => {
  const fs = await import('fs');
  const path = await import('path');
  const {
    COUNCIL_LIMITER_WARN_LED_SINE_PULSE_KEYFRAME,
    resolveCouncilLimiterWarnBlinkSpec,
    sampleCouncilLimiterWarnLedSineWave,
  } = await import('./councilPersonaSlaPulse');

  assert.equal(
    COUNCIL_LIMITER_WARN_LED_SINE_PULSE_KEYFRAME,
    'councilSlaLimiterGrMeterWarnLedSinePulse'
  );

  // Verify exact sin²(πt) envelope properties: trough at 0/1, inflection at 0.25/0.75, crest at 0.5
  const trough = sampleCouncilLimiterWarnLedSineWave(0);
  const eighth = sampleCouncilLimiterWarnLedSineWave(0.125);
  const quarter = sampleCouncilLimiterWarnLedSineWave(0.25);
  const threeEighths = sampleCouncilLimiterWarnLedSineWave(0.375);
  const crest = sampleCouncilLimiterWarnLedSineWave(0.5);
  const threeQuarters = sampleCouncilLimiterWarnLedSineWave(0.75);
  const wrapEnd = sampleCouncilLimiterWarnLedSineWave(1);

  assert.equal(trough.waveWeight, 0);
  assert.equal(wrapEnd.waveWeight, 0);
  assert.equal(quarter.waveWeight, 0.5);
  assert.equal(threeQuarters.waveWeight, 0.5);
  assert.equal(crest.waveWeight, 1);
  assert.ok(eighth.waveWeight > trough.waveWeight && eighth.waveWeight < quarter.waveWeight);
  assert.ok(threeEighths.waveWeight > quarter.waveWeight && threeEighths.waveWeight < crest.waveWeight);
  assert.equal(quarter.opacity, threeQuarters.opacity);
  assert.equal(quarter.scale, threeQuarters.scale);
  assert.ok(crest.opacity > quarter.opacity && quarter.opacity > trough.opacity);
  assert.ok(crest.scale > quarter.scale && quarter.scale > trough.scale);

  for (const mode of ['slow', 'normal', 'rapid'] as const) {
    const spec = resolveCouncilLimiterWarnBlinkSpec(mode);
    assert.equal(spec.waveform, 'sine');
    assert.equal(spec.keyframeName, COUNCIL_LIMITER_WARN_LED_SINE_PULSE_KEYFRAME);
  }

  const css = fs.readFileSync(path.resolve(process.cwd(), 'src/index.css'), 'utf8');
  assert.ok(css.includes('@keyframes councilSlaLimiterGrMeterWarnLedSinePulse'));
  assert.ok(css.includes('12.5%,'));
  assert.ok(css.includes('25%,'));
  assert.ok(css.includes('37.5%,'));
  assert.ok(
    css.includes(
      'animation: councilSlaLimiterGrMeterWarnLedSinePulse var(--gr-warn-blink-duration, 0.5s) linear infinite;'
    )
  );
});

test('resolveCouncilLimiterWarnLedAuraSpec and resolveCouncilLimiterGrMeterFrame drive pulsating radial-gradient aura around warning LED during active attenuation bursts', async () => {
  const fs = await import('fs');
  const path = await import('path');
  const {
    COUNCIL_LIMITER_WARN_LED_AURA_PULSE_KEYFRAME,
    resolveCouncilLimiterGrMeterFrame,
    resolveCouncilLimiterWarnLedAuraSpec,
  } = await import('./councilPersonaSlaPulse');

  assert.equal(
    COUNCIL_LIMITER_WARN_LED_AURA_PULSE_KEYFRAME,
    'councilSlaLimiterGrMeterWarnLedAuraSinePulse'
  );

  // Idle / muted -> aura completely off
  const idleFrame = resolveCouncilLimiterGrMeterFrame({
    ledFrame: {
      ledMode: 'standby',
      isLit: false,
      exceedsCeiling: false,
      grDepth: 0,
      peakHoldDepth: 0,
      instantGrDb: 0,
    },
    limiterState: { isEnabled: true, mode: 'armed', gainReductionDb: 0 },
  });
  assert.equal(idleFrame.warnLedAura.burstTier, 'off');
  assert.equal(idleFrame.warnLedAura.isActive, false);
  assert.equal(idleFrame.warnLedAura.isPulsating, false);
  assert.equal(idleFrame.warnLedAura.radialGradientCss, 'none');

  // Active moderate attenuation burst (-4.5 dBFS) -> warm amber-to-coral radial aura
  const burstFrame = resolveCouncilLimiterGrMeterFrame({
    ledFrame: {
      ledMode: 'gr-active',
      isLit: true,
      exceedsCeiling: true,
      grDepth: 0,
      peakHoldDepth: 0,
      instantGrDb: -4.5,
    },
    limiterState: { isEnabled: true, mode: 'limiting', gainReductionDb: -4.5 },
  });
  assert.equal(burstFrame.warnLedAura.burstTier, 'attenuation-burst');
  assert.equal(burstFrame.warnLedAura.isActive, true);
  assert.equal(burstFrame.warnLedAura.isPulsating, true);
  assert.ok(burstFrame.warnLedAura.radialGradientCss.startsWith('radial-gradient(circle,'));
  assert.ok(burstFrame.warnLedAura.peakScale > burstFrame.warnLedAura.minScale);
  assert.ok(burstFrame.warnLedAura.peakOpacity > burstFrame.warnLedAura.minOpacity);

  // Deep > -12 dBFS warning burst -> crimson aura phase-locked to selected blink rate (4Hz = 0.25s)
  const deepFrame = resolveCouncilLimiterGrMeterFrame({
    ledFrame: {
      ledMode: 'gr-active',
      isLit: true,
      exceedsCeiling: true,
      grDepth: 0,
      peakHoldDepth: 0,
      instantGrDb: -15.4,
    },
    limiterState: { isEnabled: true, mode: 'limiting', gainReductionDb: -15.4 },
    warnBlinkMode: 'rapid',
  });
  assert.equal(deepFrame.warnLedAura.burstTier, 'deep-warning-burst');
  assert.equal(deepFrame.warnLedAura.isActive, true);
  assert.equal(deepFrame.warnLedAura.isPulsating, true);
  assert.equal(deepFrame.warnLedAura.pulseDurationSec, 0.25);
  assert.equal(deepFrame.warnLedAura.pulseDurationCss, '0.25s');
  assert.equal(deepFrame.warnLedAura.cssVars['--gr-warn-aura-duration'], '0.25s');
  assert.ok(deepFrame.warnLedAura.intensity > burstFrame.warnLedAura.intensity);
  assert.ok(deepFrame.warnLedAura.peakScale > burstFrame.warnLedAura.peakScale);

  // Bypassed clip overload -> clip-overload-burst
  const clipFrame = resolveCouncilLimiterGrMeterFrame({
    ledFrame: {
      ledMode: 'clip-overload',
      isLit: true,
      exceedsCeiling: true,
      grDepth: 0.7,
      peakHoldDepth: 0.7,
      instantGrDb: 0,
    },
    limiterState: { isEnabled: false, mode: 'clip-risk', gainReductionDb: 0 },
  });
  assert.equal(clipFrame.warnLedAura.burstTier, 'clip-overload-burst');
  assert.equal(clipFrame.warnLedAura.isActive, true);
  assert.equal(clipFrame.warnLedAura.isPulsating, true);

  // Reduced motion preserves static aura gradient while disabling pulsation
  const reducedAura = resolveCouncilLimiterWarnLedAuraSpec({
    meterState: 'heavy-attenuation',
    attenuationRatio: 0.85,
    isDeepAttenuationWarning: true,
    warnBlinkPeriodSec: 0.5,
    warnBlinkPeriodCss: '0.5s',
    prefersReducedMotion: true,
  });
  assert.equal(reducedAura.isActive, true);
  assert.equal(reducedAura.isPulsating, false);
  assert.equal(reducedAura.pulseDurationSec, 0);
  assert.equal(reducedAura.pulseDurationCss, '0s');
  assert.ok(reducedAura.radialGradientCss.startsWith('radial-gradient(circle,'));

  const css = fs.readFileSync(path.resolve(process.cwd(), 'src/index.css'), 'utf8');
  assert.ok(css.includes('@keyframes councilSlaLimiterGrMeterWarnLedAuraSinePulse'));
  assert.ok(
    css.includes(
      'animation: councilSlaLimiterGrMeterWarnLedAuraSinePulse var(--gr-warn-aura-duration, 0.5s) linear infinite;'
    )
  );
});











