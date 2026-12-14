import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MARKET_STABILITY_PRESETS,
  computeDampedBlendAlpha,
  resolveMarketStabilityEnvironment,
  toggleMarketStabilityRegime,
} from './marketStabilityPreset.ts';

test('toggleMarketStabilityRegime flips cleanly between bullish_stable and bearish_volatile', () => {
  assert.equal(toggleMarketStabilityRegime('bullish_stable'), 'bearish_volatile');
  assert.equal(toggleMarketStabilityRegime('bearish_volatile'), 'bullish_stable');
});

test('Bullish Stable and Bearish Volatile presets configure distinct lighting, fog, and physics environments', () => {
  const bullish = resolveMarketStabilityEnvironment('bullish_stable', 'ship');
  const bearish = resolveMarketStabilityEnvironment('bearish_volatile', 'ship');

  assert.equal(bullish.preset.label, 'Bullish Stable');
  assert.equal(bearish.preset.label, 'Bearish Volatile');

  // Physics presets differ (grounded deck + high damping vs weightless zeroG + ultra-low damping vortex)
  assert.equal(bullish.preset.gravityPresetId, 'deck');
  assert.equal(bearish.preset.gravityPresetId, 'zeroG');
  assert.equal(bullish.preset.materialPresetId, 'sovereignGold');
  assert.equal(bearish.preset.materialPresetId, 'quantumOrb');
  assert.ok(bullish.preset.linearDamping > bearish.preset.linearDamping);
  assert.ok(bullish.preset.angularDamping > bearish.preset.angularDamping);
  assert.equal(bullish.preset.forceFieldMode, 'attract');
  assert.equal(bearish.preset.forceFieldMode, 'vortex');

  // Lighting, exposure & fog atmosphere visibly diverge across regimes
  assert.notEqual(bullish.backgroundHex, bearish.backgroundHex);
  assert.ok(bearish.fogDensity > bullish.fogDensity);
  assert.ok(bearish.preset.toneMappingExposure > bullish.preset.toneMappingExposure);
  assert.ok(bearish.preset.pulseBaseIntensity > bullish.preset.pulseBaseIntensity);
  assert.ok(bearish.preset.orbitalSpeedMultiplier > bullish.preset.orbitalSpeedMultiplier);

  // All 3 hub modes resolve valid hex backgrounds
  for (const mode of ['ship', 'council', 'cine'] as const) {
    assert.match(MARKET_STABILITY_PRESETS.bullish_stable.bgByMode[mode], /^#[0-9A-Fa-f]{6}$/);
    assert.match(MARKET_STABILITY_PRESETS.bearish_volatile.bgByMode[mode], /^#[0-9A-Fa-f]{6}$/);
  }
});

test('computeDampedBlendAlpha stays bounded in [0, 1] and increases smoothly with dt', () => {
  assert.equal(computeDampedBlendAlpha(0), 0);
  const frame60 = computeDampedBlendAlpha(1 / 60);
  const frame30 = computeDampedBlendAlpha(1 / 30);
  const clampedHuge = computeDampedBlendAlpha(5.0);
  assert.ok(frame60 > 0 && frame60 < frame30);
  assert.ok(frame30 < clampedHuge && clampedHuge < 1);
});

