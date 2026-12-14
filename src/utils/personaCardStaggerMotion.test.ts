import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FLAT_GRID_PERSONA_STAGGER_SPEC,
  buildFlatGridCardVariants,
  buildFlatGridContainerVariants,
  buildFlatGridTransitionSignature,
  resolveFlatGridCardStaggerDelay,
} from './personaCardStaggerMotion';

test('buildFlatGridTransitionSignature changes on user filters, sort, or layout toggle and stays stable across ticks', () => {
  const base = buildFlatGridTransitionSignature({
    viewLayout: 'flat',
    filterState: { hideThrottled: false, hideError: false },
    sortMode: 'rank',
    modelFilter: 'ALL',
    nameQuery: '',
  });

  const sameControls = buildFlatGridTransitionSignature({
    viewLayout: 'flat',
    filterState: { hideThrottled: false, hideError: false },
    sortMode: 'rank',
    modelFilter: 'ALL',
    nameQuery: '   ',
  });

  const filteredStatus = buildFlatGridTransitionSignature({
    viewLayout: 'flat',
    filterState: { hideThrottled: true, hideError: false },
    sortMode: 'rank',
    modelFilter: 'ALL',
    nameQuery: '',
  });

  const filteredModel = buildFlatGridTransitionSignature({
    viewLayout: 'flat',
    filterState: { hideThrottled: false, hideError: false },
    sortMode: 'rank',
    modelFilter: 'family:claude',
    nameQuery: '',
  });

  const sortedLatency = buildFlatGridTransitionSignature({
    viewLayout: 'flat',
    filterState: { hideThrottled: false, hideError: false },
    sortMode: 'latency-asc',
    modelFilter: 'ALL',
    nameQuery: '',
  });

  const grouped = buildFlatGridTransitionSignature({
    viewLayout: 'grouped',
    filterState: { hideThrottled: false, hideError: false },
    sortMode: 'rank',
    modelFilter: 'ALL',
    nameQuery: '',
  });

  assert.equal(base, sameControls);
  assert.notEqual(base, filteredStatus);
  assert.notEqual(base, filteredModel);
  assert.notEqual(base, sortedLatency);
  assert.notEqual(base, grouped);
});

test('resolveFlatGridCardStaggerDelay cascades monotonically, caps at maxStaggerDelaySec, and zeroes under reduced motion', () => {
  const d0 = resolveFlatGridCardStaggerDelay(0, false);
  const d1 = resolveFlatGridCardStaggerDelay(1, false);
  const d2 = resolveFlatGridCardStaggerDelay(2, false);
  const d20 = resolveFlatGridCardStaggerDelay(20, false);

  assert.equal(d0, FLAT_GRID_PERSONA_STAGGER_SPEC.delayChildrenSec);
  assert.ok(d1 > d0);
  assert.ok(d2 > d1);
  assert.equal(d20, FLAT_GRID_PERSONA_STAGGER_SPEC.maxStaggerDelaySec);
  assert.equal(resolveFlatGridCardStaggerDelay(3, true), 0);
  assert.equal(resolveFlatGridCardStaggerDelay(-5, false), d0);
});

test('buildFlatGridContainerVariants and buildFlatGridCardVariants respect compositor-only props and prefersReducedMotion', () => {
  const normalContainer = buildFlatGridContainerVariants(false);
  const normalCard = buildFlatGridCardVariants(false);

  const visibleTransition = (normalContainer.visible as { transition: Record<string, unknown> })
    .transition;
  assert.equal(
    visibleTransition.staggerChildren,
    FLAT_GRID_PERSONA_STAGGER_SPEC.staggerChildrenSec
  );
  assert.equal(
    visibleTransition.delayChildren,
    FLAT_GRID_PERSONA_STAGGER_SPEC.delayChildrenSec
  );

  const hiddenCard = normalCard.hidden as Record<string, number>;
  const visibleCard = normalCard.visible as Record<string, unknown>;
  assert.equal(hiddenCard.opacity, 0);
  assert.equal(hiddenCard.y, FLAT_GRID_PERSONA_STAGGER_SPEC.initialY);
  assert.equal(hiddenCard.scale, FLAT_GRID_PERSONA_STAGGER_SPEC.initialScale);
  assert.equal(visibleCard.opacity, 1);
  assert.equal(visibleCard.y, 0);
  assert.equal(visibleCard.scale, 1);

  const reducedContainer = buildFlatGridContainerVariants(true);
  const reducedCard = buildFlatGridCardVariants(true);
  const reducedTransition = (reducedContainer.visible as { transition: Record<string, unknown> })
    .transition;
  assert.equal(reducedTransition.staggerChildren, 0);
  assert.equal((reducedCard.hidden as Record<string, unknown>).y, undefined);
});
