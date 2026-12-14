import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COUNCIL_PILL_3D_TILT_SPEC,
  computePointerRatioFromRect,
  evaluateCouncilPill3DTilt,
} from './councilPillTiltElevation';

test('computePointerRatioFromRect maps pointer coordinates to clamped [0, 1] ratios and handles degenerate rects', () => {
  assert.deepEqual(
    computePointerRatioFromRect({
      clientX: 150,
      clientY: 250,
      rect: { left: 100, top: 200, width: 100, height: 100 },
    }),
    { pointerXRatio: 0.5, pointerYRatio: 0.5 }
  );

  assert.deepEqual(
    computePointerRatioFromRect({
      clientX: 50,
      clientY: 400,
      rect: { left: 100, top: 200, width: 100, height: 100 },
    }),
    { pointerXRatio: 0, pointerYRatio: 1 }
  );

  assert.deepEqual(
    computePointerRatioFromRect({
      clientX: 120,
      clientY: 220,
      rect: { left: 100, top: 200, width: 0, height: 100 },
    }),
    { pointerXRatio: 0.5, pointerYRatio: 0.5 }
  );
});

test('evaluateCouncilPill3DTilt computes smooth cursor-tracked 3D rotation, directional elevation shadow, and reduced-motion fallback', () => {
  const rest = evaluateCouncilPill3DTilt({ isHovered: false });
  assert.equal(rest.isActive, false);
  assert.equal(rest.isElevated, false);
  assert.equal(rest.rotateXDeg, 0);
  assert.equal(rest.rotateYDeg, 0);
  assert.equal(rest.glareOpacity, 0);
  assert.equal(rest.elevationBoxShadow, 'none');

  // Top-right hover: +rotateX, +rotateY, shadow shifts left
  const topRight = evaluateCouncilPill3DTilt({
    isHovered: true,
    pointerXRatio: 1,
    pointerYRatio: 0,
    accentGlowRgba: 'rgba(0, 245, 155, 0.25)',
  });
  assert.equal(topRight.isActive, true);
  assert.equal(topRight.isElevated, true);
  assert.equal(topRight.rotateXDeg, COUNCIL_PILL_3D_TILT_SPEC.maxTiltDeg);
  assert.equal(topRight.rotateYDeg, COUNCIL_PILL_3D_TILT_SPEC.maxTiltDeg);
  assert.ok(topRight.shadowOffsetXPx < 0);
  assert.ok(topRight.shadowOffsetYPx > COUNCIL_PILL_3D_TILT_SPEC.elevationBaseOffsetYPx);
  assert.equal(topRight.glareXPercent, 100);
  assert.equal(topRight.glareYPercent, 0);
  assert.ok(topRight.glareOpacity > 0 && topRight.glareOpacity <= COUNCIL_PILL_3D_TILT_SPEC.glareMaxOpacity);
  assert.match(topRight.elevationBoxShadow, /rgba\(0, 245, 155, 0\.25\)/);

  // Bottom-left hover: -rotateX, -rotateY, shadow shifts right
  const bottomLeft = evaluateCouncilPill3DTilt({
    isHovered: true,
    pointerXRatio: 0,
    pointerYRatio: 1,
  });
  assert.equal(bottomLeft.rotateXDeg, -COUNCIL_PILL_3D_TILT_SPEC.maxTiltDeg);
  assert.equal(bottomLeft.rotateYDeg, -COUNCIL_PILL_3D_TILT_SPEC.maxTiltDeg);
  assert.ok(bottomLeft.shadowOffsetXPx > 0);

  // Reduced motion preserves subtle elevation shadow while suppressing 3D rotation and glare
  const reduced = evaluateCouncilPill3DTilt({
    isHovered: true,
    pointerXRatio: 1,
    pointerYRatio: 0,
    prefersReducedMotion: true,
  });
  assert.equal(reduced.isActive, false);
  assert.equal(reduced.isElevated, true);
  assert.equal(reduced.rotateXDeg, 0);
  assert.equal(reduced.rotateYDeg, 0);
  assert.equal(reduced.glareOpacity, 0);
  assert.notEqual(reduced.elevationBoxShadow, 'none');
});
