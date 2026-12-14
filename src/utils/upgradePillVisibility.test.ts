import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  getUpgradePillTooltip,
  shouldShowSidebarBottomFade,
  shouldShowUpgradePill,
} from './upgradePillVisibility';

describe('shouldShowUpgradePill', () => {
  it('shows the Upgrade pill for all non-Desk tiers (explorer, pro, autopilot)', () => {
    for (const role of ['explorer', 'pro', 'autopilot'] as const) {
      assert.equal(
        shouldShowUpgradePill({ effectiveRole: role, serverAuthenticated: true }),
        true,
        `expected Upgrade pill visible for authenticated ${role}`
      );
      assert.equal(
        shouldShowUpgradePill({ effectiveRole: role, serverAuthenticated: false }),
        true,
        `expected Upgrade pill visible for preview ${role}`
      );
    }
  });

  it('hides the Upgrade pill for Desk / Quant Elite (lifetime) users', () => {
    assert.equal(
      shouldShowUpgradePill({ effectiveRole: 'lifetime', serverAuthenticated: true }),
      false
    );
    assert.equal(
      shouldShowUpgradePill({ effectiveRole: 'lifetime', serverAuthenticated: false }),
      false
    );
  });

  it('hides the Upgrade pill for authenticated Owner/Admin, but shows it for unauthenticated preview/guest sessions', () => {
    assert.equal(
      shouldShowUpgradePill({ effectiveRole: 'owner', serverAuthenticated: true }),
      false
    );
    assert.equal(
      shouldShowUpgradePill({ effectiveRole: 'owner', serverAuthenticated: false }),
      true
    );
  });

  it('returns descriptive tooltips for each tier', () => {
    assert.match(getUpgradePillTooltip('explorer'), /Explorer/i);
    assert.match(getUpgradePillTooltip('pro'), /Council Pro/i);
    assert.match(getUpgradePillTooltip('autopilot'), /Quant Elite Desk/i);
    assert.match(getUpgradePillTooltip('owner'), /Plans & Upgrade/i);
  });
});

describe('shouldShowSidebarBottomFade', () => {
  it('shows fade when nav list overflows below the viewport', () => {
    assert.equal(
      shouldShowSidebarBottomFade({
        scrollTop: 0,
        clientHeight: 420,
        scrollHeight: 680,
      }),
      true
    );
  });

  it('hides fade once scrolled to the bottom within threshold', () => {
    assert.equal(
      shouldShowSidebarBottomFade({
        scrollTop: 258,
        clientHeight: 420,
        scrollHeight: 680,
      }),
      false
    );
  });

  it('hides fade when nav list fits without overflowing', () => {
    assert.equal(
      shouldShowSidebarBottomFade({
        scrollTop: 0,
        clientHeight: 420,
        scrollHeight: 380,
      }),
      false
    );
  });

  it('handles zero or invalid metrics safely', () => {
    assert.equal(
      shouldShowSidebarBottomFade({
        scrollTop: 0,
        clientHeight: 0,
        scrollHeight: 0,
      }),
      false
    );
    assert.equal(
      shouldShowSidebarBottomFade({
        scrollTop: Number.NaN,
        clientHeight: 400,
        scrollHeight: 600,
      }),
      false
    );
  });
});
