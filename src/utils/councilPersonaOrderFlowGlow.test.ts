import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computePersonaOrderFlowRateOps,
  evaluateCouncilPersonaOrderFlowGlow,
} from './councilPersonaOrderFlowGlow';

test('evaluateCouncilPersonaOrderFlowGlow disables border glow when persona is muted', () => {
  const muted = evaluateCouncilPersonaOrderFlowGlow({
    personaId: 'DOUBT',
    enabled: false,
    tickStep: 12,
    ordersToday: 15,
    pendingOrders: 4,
    restingOrdersCount: 3,
    signalsScanned: 40,
    whalesSeen: 5,
    momentumSeen: 4,
    marketsTracked: 5,
  });

  assert.equal(muted.isActive, false);
  assert.equal(muted.isHighFrequency, false);
  assert.equal(muted.ordersPerSec, 0);
  assert.equal(muted.intensity, 0);
  assert.equal(muted.tier, 'idle');
  assert.deepEqual(muted.cssVars, {});
});

test('evaluateCouncilPersonaOrderFlowGlow intensifies glow blur, opacity, border width, and sweep speed under high-frequency market order flow', () => {
  const calm = evaluateCouncilPersonaOrderFlowGlow({
    personaId: 'DOUBT',
    enabled: true,
    tickStep: 5,
    ordersToday: 0,
    pendingOrders: 0,
    restingOrdersCount: 0,
    signalsScanned: 5,
    whalesSeen: 0,
    momentumSeen: 0,
    marketsTracked: 5,
    councilWeight: 1,
    hasActiveVote: false,
    hasActiveSpeech: false,
    gavelSlammed: false,
    proposalEdgeCents: 0.5,
    jitterDeltaMs: 1,
  });

  const hftSurge = evaluateCouncilPersonaOrderFlowGlow({
    personaId: 'THE QUANT',
    enabled: true,
    tickStep: 5,
    ordersToday: 14,
    pendingOrders: 4,
    restingOrdersCount: 3,
    signalsScanned: 65,
    whalesSeen: 6,
    momentumSeen: 5,
    marketsTracked: 5,
    councilWeight: 1.5,
    hasActiveVote: true,
    hasActiveSpeech: true,
    gavelSlammed: true,
    proposalEdgeCents: 6.2,
    jitterDeltaMs: 12,
  });

  assert.equal(calm.tier, 'steady');
  assert.equal(calm.isHighFrequency, false);
  assert.equal(hftSurge.tier, 'surge');
  assert.equal(hftSurge.isHighFrequency, true);

  assert.ok(hftSurge.ordersPerSec > calm.ordersPerSec);
  assert.ok(hftSurge.intensity > calm.intensity);
  assert.ok(hftSurge.borderWidthPx > calm.borderWidthPx);
  assert.ok(hftSurge.glowBlurPx > calm.glowBlurPx);
  assert.ok(hftSurge.glowOpacity > calm.glowOpacity);
  assert.ok(hftSurge.borderOpacity > calm.borderOpacity);
  assert.ok(hftSurge.rotationDurationSec < calm.rotationDurationSec);

  assert.equal(hftSurge.cssVars['--oflow-glow-blur'], `${hftSurge.glowBlurPx}px`);
  assert.equal(
    hftSurge.cssVars['--oflow-rotation-duration'],
    `${hftSurge.rotationDurationSec}s`
  );
  assert.match(hftSurge.badgeText, /^⚡ \d+\/s$/);
});

test('evaluateCouncilPersonaOrderFlowGlow harmonizes gradient palette with SLA breach severity and respects reduced motion', () => {
  const criticalFlow = evaluateCouncilPersonaOrderFlowGlow({
    personaId: 'RISK',
    enabled: true,
    tickStep: 10,
    ordersToday: 8,
    pendingOrders: 2,
    restingOrdersCount: 2,
    signalsScanned: 30,
    whalesSeen: 3,
    momentumSeen: 3,
    marketsTracked: 5,
    slaSeverity: 'critical',
    prefersReducedMotion: true,
  });

  assert.equal(criticalFlow.isActive, true);
  assert.equal(criticalFlow.isAnimated, false);
  assert.ok(criticalFlow.gradientStopsCss.includes('#FF3B5C'));

  const nominalRate = computePersonaOrderFlowRateOps({
    personaId: 'FOMO',
    enabled: true,
    tickStep: 10,
    ordersToday: 8,
    pendingOrders: 2,
    restingOrdersCount: 2,
    signalsScanned: 30,
    whalesSeen: 3,
    momentumSeen: 3,
    marketsTracked: 5,
  });
  assert.ok(nominalRate > 0);
});

test('evaluateCouncilPersonaOrderFlowGlow differentiates intensities across personas under live 500-market Kalshi feeds', () => {
  const sharedLiveFeed = {
    enabled: true,
    tickStep: 14,
    ordersToday: 18,
    pendingOrders: 2,
    restingOrdersCount: 2,
    signalsScanned: 120,
    whalesSeen: 8,
    momentumSeen: 6,
    marketsTracked: 500,
    hasActiveVote: true,
    hasActiveSpeech: true,
    gavelSlammed: false,
    proposalEdgeCents: 4.5,
    jitterDeltaMs: 6,
  };

  const doubt = evaluateCouncilPersonaOrderFlowGlow({
    ...sharedLiveFeed,
    personaId: 'DOUBT',
    councilWeight: 1.0,
  });
  const greed = evaluateCouncilPersonaOrderFlowGlow({
    ...sharedLiveFeed,
    personaId: 'GREED',
    councilWeight: 1.4,
  });
  const quant = evaluateCouncilPersonaOrderFlowGlow({
    ...sharedLiveFeed,
    personaId: 'THE QUANT',
    councilWeight: 2.0,
  });

  assert.notEqual(doubt.tier, 'surge');
  assert.equal(quant.tier, 'surge');
  assert.ok(doubt.intensity < greed.intensity && greed.intensity < quant.intensity);
  assert.ok(quant.rotationDurationSec < greed.rotationDurationSec);
  assert.ok(greed.rotationDurationSec < doubt.rotationDurationSec);
});

test('evaluateCouncilOrderFlowParticleBurst activates strictly above 50 ops, scales burst intensity and sparks, and respects mute and reduced motion', async () => {
  const { evaluateCouncilOrderFlowParticleBurst } = await import(
    './councilPersonaOrderFlowGlow'
  );

  // At or below 50 ops -> inactive
  const atThreshold = evaluateCouncilOrderFlowParticleBurst({
    personaId: 'CHAIR MOGGY',
    enabled: true,
    ordersPerSec: 50,
  });
  assert.equal(atThreshold.active, false);
  assert.equal(atThreshold.particles.length, 0);

  // Muted above 50 ops -> inactive
  const mutedHigh = evaluateCouncilOrderFlowParticleBurst({
    personaId: 'THE QUANT',
    enabled: false,
    ordersPerSec: 95,
  });
  assert.equal(mutedHigh.active, false);
  assert.equal(mutedHigh.particles.length, 0);

  // Just above 50 ops -> active with outward perimeter particles
  const mildBurst = evaluateCouncilOrderFlowParticleBurst({
    personaId: 'GREED',
    enabled: true,
    ordersPerSec: 55,
  });
  assert.equal(mildBurst.active, true);
  assert.equal(mildBurst.animated, true);
  assert.equal(mildBurst.excessOps, 5);
  assert.ok(mildBurst.particleCount >= 12 && mildBurst.particles.length === mildBurst.particleCount);

  // Peak HFT ops -> intensified burst with randomized neon sparkle colors & variable velocity physics
  const extremeBurst = evaluateCouncilOrderFlowParticleBurst({
    personaId: 'THE QUANT',
    enabled: true,
    ordersPerSec: 96,
  });
  assert.equal(extremeBurst.active, true);
  assert.ok(extremeBurst.burstIntensity > mildBurst.burstIntensity);
  assert.ok(extremeBurst.particleCount > mildBurst.particleCount);
  assert.ok(extremeBurst.cycleDurationSec < mildBurst.cycleDurationSec);

  // Randomized multi-color neon sparkle palette (>= 4 distinct neon hues)
  assert.ok(extremeBurst.distinctColorCount >= 4);
  const uniqueDurations = new Set(extremeBurst.particles.map((pt) => pt.durationSec));
  const uniqueShapes = new Set(extremeBurst.particles.map((pt) => pt.shape));
  assert.ok(uniqueDurations.size >= 4);
  assert.ok(uniqueShapes.size >= 2);
  assert.ok(extremeBurst.velocitySpreadRatio >= 1.5);
  assert.ok(extremeBurst.maxVelocityPxPerSec > extremeBurst.minVelocityPxPerSec * 1.5);

  // Verify every particle erupts outward from its perimeter edge with valid ballistic midpoint
  for (const pt of extremeBurst.particles) {
    assert.ok(pt.velocityPxPerSec > 0 && pt.durationSec > 0);
    if (pt.edge === 'top') assert.ok(pt.originYPercent === 0 && pt.tyPx < 0 && pt.midTyPx < 0);
    if (pt.edge === 'bottom') assert.ok(pt.originYPercent === 100 && pt.tyPx > 0 && pt.midTyPx > 0);
    if (pt.edge === 'left') assert.ok(pt.originXPercent === 0 && pt.txPx < 0 && pt.midTxPx < 0);
    if (pt.edge === 'right') assert.ok(pt.originXPercent === 100 && pt.txPx > 0 && pt.midTxPx > 0);
  }

  // Critical SLA severity harmonizes neon sparkle palette and reduced motion disables animation
  const criticalReduced = evaluateCouncilOrderFlowParticleBurst({
    personaId: 'RISK',
    enabled: true,
    ordersPerSec: 84,
    slaSeverity: 'critical',
    prefersReducedMotion: true,
  });
  assert.equal(criticalReduced.active, true);
  assert.equal(criticalReduced.animated, false);
  assert.ok(criticalReduced.distinctColorCount >= 3);
  assert.ok(
    criticalReduced.particles.some(
      (pt) => pt.colorHex === '#FF2E63' || pt.colorHex === '#FF00A8' || pt.colorHex === '#FF6B9D'
    )
  );
});


