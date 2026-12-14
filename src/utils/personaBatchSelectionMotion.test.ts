import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PERSONA_BATCH_SELECTION_MOTION_SPECS,
  computeSpringDampingRatio,
  resolvePersonaBatchSelectionMotion,
} from './personaBatchSelectionMotion';

test('selected persona cards use underdamped bouncy spring physics with immediate zero-delay response', () => {
  const hudSelected = resolvePersonaBatchSelectionMotion({
    isSelected: true,
    variant: 'hud-compact',
    prefersReducedMotion: false,
  });
  assert.equal(hudSelected.motionState, 'selected');
  assert.equal(hudSelected.springProfile, 'bouncy');
  assert.equal(hudSelected.targetScale, 1.036);
  assert.equal(hudSelected.targetY, -2);
  assert.deepEqual(hudSelected.animate, { scale: 1.036, y: -2 });
  assert.equal((hudSelected.transition as { type?: string }).type, 'spring');
  assert.equal((hudSelected.transition as { delay?: number }).delay, 0);
  // Underdamped bouncy sweet spot: zeta in [0.35, 0.55] produces crisp tactile overshoot
  assert.ok(
    hudSelected.dampingRatio >= 0.35 && hudSelected.dampingRatio <= 0.55,
    `Expected bouncy HUD damping ratio in [0.35, 0.55], got ${hudSelected.dampingRatio}`
  );
  assert.deepEqual(hudSelected.checkboxAnimate, { scale: 1.1 });

  const studioSelected = resolvePersonaBatchSelectionMotion({
    isSelected: true,
    variant: 'studio-card',
    prefersReducedMotion: false,
  });
  assert.equal(studioSelected.motionState, 'selected');
  assert.equal(studioSelected.springProfile, 'bouncy');
  assert.equal(studioSelected.targetScale, 1.022);
  assert.equal(studioSelected.targetY, -2.5);
  assert.ok(studioSelected.targetScale > 1 && studioSelected.targetScale <= 1.04);
  assert.ok(
    studioSelected.dampingRatio >= 0.35 && studioSelected.dampingRatio <= 0.55,
    `Expected bouncy studio damping ratio in [0.35, 0.55], got ${studioSelected.dampingRatio}`
  );
});

test('deselected persona cards settle back cleanly with higher damping and neutral transform', () => {
  const hudIdle = resolvePersonaBatchSelectionMotion({
    isSelected: false,
    variant: 'hud-compact',
    prefersReducedMotion: false,
  });
  assert.equal(hudIdle.motionState, 'idle');
  assert.equal(hudIdle.springProfile, 'crisp-settle');
  assert.equal(hudIdle.targetScale, 1);
  assert.equal(hudIdle.targetY, 0);
  assert.deepEqual(hudIdle.animate, { scale: 1, y: 0 });
  assert.deepEqual(hudIdle.checkboxAnimate, { scale: 1 });
  assert.ok(hudIdle.dampingRatio >= 0.7);

  const studioIdle = resolvePersonaBatchSelectionMotion({
    isSelected: false,
    variant: 'studio-card',
    prefersReducedMotion: false,
  });
  assert.equal(studioIdle.motionState, 'idle');
  assert.equal(studioIdle.springProfile, 'crisp-settle');
  assert.equal(studioIdle.targetScale, 1);
  assert.equal(studioIdle.targetY, 0);
  assert.ok(studioIdle.dampingRatio >= 0.7);
});

test('prefers-reduced-motion collapses bouncy spring physics cleanly', () => {
  const reducedSelected = resolvePersonaBatchSelectionMotion({
    isSelected: true,
    variant: 'hud-compact',
    prefersReducedMotion: true,
  });
  assert.equal(reducedSelected.isReducedMotion, true);
  assert.equal(reducedSelected.springProfile, 'reduced');
  assert.equal(reducedSelected.motionState, 'selected');
  assert.equal(reducedSelected.targetScale, 1);
  assert.equal(reducedSelected.targetY, 0);
  assert.equal(reducedSelected.whileTap, undefined);
  assert.deepEqual(reducedSelected.checkboxAnimate, { scale: 1 });
  assert.deepEqual(reducedSelected.transition, { duration: 0.01 });

  const ratioCheck = computeSpringDampingRatio(
    PERSONA_BATCH_SELECTION_MOTION_SPECS['hud-compact'].selectSpring
  );
  assert.ok(ratioCheck > 0.35 && ratioCheck < 0.55);
});
