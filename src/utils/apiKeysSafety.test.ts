import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BACKEND_OFFLINE_WARNING_MESSAGE,
  PRODUCTION_REAL_FUNDS_BADGE,
  buildOfflineBannerMotionConfig,
  deriveApiKeysSafetyLockState,
  evaluateBackendHealthResponse,
  resolveBlankOptionalKeysStatus,
} from './apiKeysSafety';

test('evaluateBackendHealthResponse accepts 200 JSON { ok: true } and rejects static HTML or errors', () => {
  assert.equal(
    evaluateBackendHealthResponse({
      ok: true,
      status: 200,
      contentType: 'application/json; charset=utf-8',
      payload: { ok: true },
    }).online,
    true
  );

  assert.equal(
    evaluateBackendHealthResponse({
      ok: true,
      status: 200,
      contentType: 'text/html; charset=utf-8',
      payload: '<!doctype html>',
    }).online,
    false
  );

  assert.equal(
    evaluateBackendHealthResponse({
      ok: false,
      status: 503,
      contentType: 'application/json',
      payload: { ok: false },
    }).online,
    false
  );
});

test('deriveApiKeysSafetyLockState disables Production .pem & Save/Test while offline but keeps Demo/Paper inspectable', () => {
  const offline = deriveApiKeysSafetyLockState({
    backendStatus: 'offline',
    kalshiConnected: true,
    kalshiVerified: true,
    kalshiEnv: 'demo',
  });
  assert.equal(offline.isBackendOffline, true);
  assert.equal(offline.disableSaveAndTest, true);
  assert.equal(offline.disableProductionPemControls, true);
  assert.equal(offline.disableProductionSwitch, true);
  assert.equal(offline.canArmLiveTrading, false);
  assert.equal(offline.canInspectDemoAndPaper, true);

  const onlineProd = deriveApiKeysSafetyLockState({
    backendStatus: 'online',
    kalshiConnected: true,
    kalshiVerified: true,
    kalshiEnv: 'prod',
  });
  assert.equal(onlineProd.isBackendOffline, false);
  assert.equal(onlineProd.disableSaveAndTest, false);
  assert.equal(onlineProd.disableProductionPemControls, false);
  assert.equal(onlineProd.disableProductionSwitch, false);
  assert.equal(onlineProd.canArmLiveTrading, true);
  assert.equal(onlineProd.showRealFundsBadge, true);
});

test('buildOfflineBannerMotionConfig uses smooth Framer Motion spring physics and respects reduced motion', () => {
  const full = buildOfflineBannerMotionConfig(false);
  assert.equal(full.initial.opacity, 0);
  assert.ok(full.initial.y < 0);
  assert.ok(full.initial.scale < 1);
  assert.equal(full.animate.opacity, 1);
  assert.equal(full.animate.y, 0);
  assert.equal(full.animate.scale, 1);
  assert.equal(full.transition.type, 'spring');
  assert.ok((full.transition.stiffness ?? 0) >= 650);
  assert.ok((full.transition.damping ?? 99) <= 18);
  assert.ok((full.transition.damping ?? 0) >= 12);
  assert.ok((full.transition.mass ?? 0) > 0 && (full.transition.mass ?? 2) <= 0.7);

  const reduced = buildOfflineBannerMotionConfig(true);
  assert.equal(reduced.initial.y, 0);
  assert.equal(reduced.initial.scale, 1);
  assert.equal(reduced.transition.type, 'tween');
  assert.ok((reduced.transition.duration ?? 1) <= 0.15);
});

test('resolveBlankOptionalKeysStatus cleanly falls back to local rule-based council engine without throwing', () => {
  const univBlank = resolveBlankOptionalKeysStatus({
    section: 'universal',
    hasAnyKeyInput: false,
    backendOffline: true,
  });
  assert.equal(univBlank.shouldSkipServerWrite, true);
  assert.match(univBlank.bannerMessage, /Local Rule-Based Engine/i);

  const dedBlank = resolveBlankOptionalKeysStatus({
    section: 'dedicated',
    hasAnyKeyInput: false,
    backendOffline: false,
  });
  assert.equal(dedBlank.shouldSkipServerWrite, true);
  assert.match(dedBlank.bannerMessage, /Local Rule-Based Engine/i);

  assert.match(BACKEND_OFFLINE_WARNING_MESSAGE, /Do not paste a Production Kalshi private key/i);
  assert.equal(PRODUCTION_REAL_FUNDS_BADGE, 'REAL FUNDS — PRODUCTION');
});
