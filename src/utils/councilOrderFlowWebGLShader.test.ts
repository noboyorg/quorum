import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COUNCIL_WEBGL_BURST_SHADER_SPEC,
  ORDER_FLOW_BURST_FRAGMENT_SHADER,
  ORDER_FLOW_BURST_VERTEX_SHADER,
  evaluateCouncilOrderFlowWebGLShader,
} from './councilOrderFlowWebGLShader';

test('evaluateCouncilOrderFlowWebGLShader activates strictly above 100 ops and respects mute state', () => {
  const at100 = evaluateCouncilOrderFlowWebGLShader({
    personaId: 'THE QUANT',
    enabled: true,
    ordersPerSec: 100,
  });
  assert.equal(at100.active, false);
  assert.equal(at100.bloomStrength, 0);
  assert.equal(at100.chromaticAberration, 0);

  const mutedOver100 = evaluateCouncilOrderFlowWebGLShader({
    personaId: 'THE QUANT',
    enabled: false,
    ordersPerSec: 132,
  });
  assert.equal(mutedOver100.active, false);
  assert.equal(mutedOver100.bloomStrength, 0);

  const justOver = evaluateCouncilOrderFlowWebGLShader({
    personaId: 'THE QUANT',
    enabled: true,
    ordersPerSec: 104,
    velocitySpreadRatio: 2.1,
  });
  assert.equal(justOver.active, true);
  assert.equal(justOver.animated, true);
  assert.equal(justOver.excessOps, 4);
  assert.ok(justOver.bloomStrength >= COUNCIL_WEBGL_BURST_SHADER_SPEC.minBloomStrength);
  assert.ok(
    justOver.chromaticAberration >=
      COUNCIL_WEBGL_BURST_SHADER_SPEC.minChromaticAberration
  );
  assert.equal(justOver.badgeTag, 'GL');
});

test('evaluateCouncilOrderFlowWebGLShader scales dynamic WebGL bloom and chromatic aberration monotonically with >100 ops overdrive', () => {
  const mildOverdrive = evaluateCouncilOrderFlowWebGLShader({
    personaId: 'FOMO',
    enabled: true,
    ordersPerSec: 108,
    velocitySpreadRatio: 1.8,
  });
  const peakOverdrive = evaluateCouncilOrderFlowWebGLShader({
    personaId: 'FOMO',
    enabled: true,
    ordersPerSec: 158,
    velocitySpreadRatio: 3.6,
  });

  assert.ok(peakOverdrive.overdriveIntensity > mildOverdrive.overdriveIntensity);
  assert.ok(peakOverdrive.bloomStrength > mildOverdrive.bloomStrength);
  assert.ok(peakOverdrive.bloomRadiusPx > mildOverdrive.bloomRadiusPx);
  assert.ok(peakOverdrive.bloomThreshold < mildOverdrive.bloomThreshold);
  assert.ok(peakOverdrive.chromaticAberration > mildOverdrive.chromaticAberration);
  assert.ok(peakOverdrive.chromaticPulseHz > mildOverdrive.chromaticPulseHz);
  assert.ok(peakOverdrive.shimmerSpeed > mildOverdrive.shimmerSpeed);
});

test('evaluateCouncilOrderFlowWebGLShader harmonizes RGB palette with SLA severity and respects prefers-reduced-motion', () => {
  const nominal = evaluateCouncilOrderFlowWebGLShader({
    personaId: 'THE QUANT',
    enabled: true,
    ordersPerSec: 124,
    slaSeverity: 'nominal',
  });
  const criticalReduced = evaluateCouncilOrderFlowWebGLShader({
    personaId: 'RISK',
    enabled: true,
    ordersPerSec: 124,
    slaSeverity: 'critical',
    prefersReducedMotion: true,
  });

  assert.equal(criticalReduced.active, true);
  assert.equal(criticalReduced.animated, false);
  // Nominal primary is electric emerald (high G), critical primary is neon crimson (high R)
  assert.ok(nominal.primaryColorRgb[1] > nominal.primaryColorRgb[0]);
  assert.ok(criticalReduced.primaryColorRgb[0] > criticalReduced.primaryColorRgb[1]);
});

test('GLSL vertex and fragment shaders define required WebGL bloom, SDF, and chromatic aberration uniforms', () => {
  assert.ok(ORDER_FLOW_BURST_VERTEX_SHADER.includes('attribute vec2 aPosition'));
  assert.ok(ORDER_FLOW_BURST_FRAGMENT_SHADER.includes('uniform float uBloomStrength'));
  assert.ok(ORDER_FLOW_BURST_FRAGMENT_SHADER.includes('uniform float uBloomRadius'));
  assert.ok(ORDER_FLOW_BURST_FRAGMENT_SHADER.includes('uniform float uChromaticAberration'));
  assert.ok(ORDER_FLOW_BURST_FRAGMENT_SHADER.includes('sdRoundedBox'));
  assert.ok(ORDER_FLOW_BURST_FRAGMENT_SHADER.includes('vec3(sampleR.r, sampleG.g, sampleB.b)'));
});
