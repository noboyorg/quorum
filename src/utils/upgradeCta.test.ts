import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getUpgradePillMetadata,
  isDeskTier,
  resolveUpgradeTargetPlan,
  shouldShowSidebarBottomFade,
  shouldShowUpgradeCta,
} from './upgradeCta';

test('isDeskTier recognizes Quant Elite Desk (lifetime) and canonical desk alias only', () => {
  assert.equal(isDeskTier('lifetime'), true);
  assert.equal(isDeskTier('desk'), true);
  assert.equal(isDeskTier(' DESK '), true);
  assert.equal(isDeskTier('explorer'), false);
  assert.equal(isDeskTier('pro'), false);
  assert.equal(isDeskTier('autopilot'), false);
  assert.equal(isDeskTier('owner'), false);
  assert.equal(isDeskTier(null), false);
  assert.equal(isDeskTier(undefined), false);
});

test('shouldShowUpgradeCta is true for non-Desk roles and false for Desk roles', () => {
  assert.equal(shouldShowUpgradeCta('explorer'), true);
  assert.equal(shouldShowUpgradeCta('pro'), true);
  assert.equal(shouldShowUpgradeCta('autopilot'), true);
  assert.equal(shouldShowUpgradeCta('owner'), true);
  assert.equal(shouldShowUpgradeCta('lifetime'), false);
  assert.equal(shouldShowUpgradeCta('desk'), false);
});

test('resolveUpgradeTargetPlan recommends the next logical tier', () => {
  assert.equal(resolveUpgradeTargetPlan('explorer'), 'pro');
  assert.equal(resolveUpgradeTargetPlan('pro'), 'autopilot');
  assert.equal(resolveUpgradeTargetPlan('autopilot'), 'lifetime');
  assert.equal(resolveUpgradeTargetPlan('owner'), 'autopilot');
});

test('getUpgradePillMetadata builds accessible metadata', () => {
  const explorerMeta = getUpgradePillMetadata('explorer');
  assert.equal(explorerMeta.visible, true);
  assert.equal(explorerMeta.label, 'Upgrade');
  assert.equal(explorerMeta.targetPlan, 'pro');
  assert.match(explorerMeta.ariaLabel, /\bPro\b/i);

  const deskMeta = getUpgradePillMetadata('lifetime');
  assert.equal(deskMeta.visible, false);
});

test('shouldShowSidebarBottomFade shows fade when items overflow below fold and hides at bottom', () => {
  // Overflowing list at top
  assert.equal(
    shouldShowSidebarBottomFade({ scrollTop: 0, clientHeight: 420, scrollHeight: 640 }),
    true
  );
  // Partially scrolled with 30px remaining
  assert.equal(
    shouldShowSidebarBottomFade({ scrollTop: 190, clientHeight: 420, scrollHeight: 640 }),
    true
  );
  // Scrolled to bottom (within 4px threshold)
  assert.equal(
    shouldShowSidebarBottomFade({ scrollTop: 218, clientHeight: 420, scrollHeight: 640 }),
    false
  );
  assert.equal(
    shouldShowSidebarBottomFade({ scrollTop: 220, clientHeight: 420, scrollHeight: 640 }),
    false
  );
  // No overflow (e.g., Beginner mode)
  assert.equal(
    shouldShowSidebarBottomFade({ scrollTop: 0, clientHeight: 500, scrollHeight: 320 }),
    false
  );
  // Invalid / zero height
  assert.equal(
    shouldShowSidebarBottomFade({ scrollTop: 0, clientHeight: 0, scrollHeight: 400 }),
    false
  );
});
