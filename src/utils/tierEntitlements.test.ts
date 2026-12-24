import assert from 'node:assert/strict';
import test from 'node:test';
import {
  evaluateFeatureEntitlement,
  evaluateViewEntitlement,
  isViewHiddenInBeginnerMode,
  resolveSubscriptionTier,
  type EntitlementExperienceMode,
} from './tierEntitlements.ts';
import {
  hasMinimumSubscriptionTier,
  requireMinimumTier,
  resolveActorSubscriptionTier,
  type AuthenticatedActor,
} from '../../server/securityMiddleware.ts';

const ALL_MODES: EntitlementExperienceMode[] = ['beginner', 'medium', 'advanced'];

function createMockRes() {
  const res = {
    statusCode: 200,
    body: undefined as unknown,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(payload: unknown) {
      this.body = payload;
      return this;
    },
  };
  return res;
}

test('FREE user is blocked from paid views in Beginner, Medium, AND Advanced modes', () => {
  const lockedViews = [
    'Multi-Monitor',
    'Team Sync',
    'Remote',
    'Scripts',
    'API Keys',
    'Backtest',
    'Whale Alert',
    'My Book',
    'Discord',
  ];

  for (const mode of ALL_MODES) {
    for (const view of lockedViews) {
      const decision = evaluateViewEntitlement(view, 'free', 'user@example.com', mode);
      assert.equal(
        decision.allowed,
        false,
        `FREE user in ${mode} mode must be blocked from ${view}`
      );
      assert.equal(decision.userTier, 'free');
      assert.notEqual(decision.requiredTier, 'free');
      assert.ok(decision.ctaLabel.startsWith('Upgrade to '));
    }

    // Free views stay accessible in every mode
    for (const freeView of ['Dashboard', 'Signals', 'Agent Hub', 'Settings', 'Logs', 'History', 'Positions', 'Profiles']) {
      const decision = evaluateViewEntitlement(freeView, 'free', 'user@example.com', mode);
      assert.equal(
        decision.allowed,
        true,
        `FREE user in ${mode} mode must still access ${freeView}`
      );
    }
  }
});

test('PRO and QUANT users only unlock their tier and below', () => {
  assert.equal(evaluateViewEntitlement('Whale Alert', 'pro', 'p@example.com', 'advanced').allowed, true);
  assert.equal(evaluateViewEntitlement('Backtest', 'pro', 'p@example.com', 'advanced').allowed, true);
  assert.equal(evaluateViewEntitlement('My Book', 'pro', 'p@example.com', 'advanced').allowed, true);
  assert.equal(evaluateViewEntitlement('API Keys', 'pro', 'p@example.com', 'advanced').allowed, false);
  assert.equal(evaluateViewEntitlement('Multi-Monitor', 'pro', 'p@example.com', 'advanced').allowed, false);

  assert.equal(evaluateViewEntitlement('API Keys', 'quant', 'q@example.com', 'advanced').allowed, true);
  assert.equal(evaluateFeatureEntitlement('voice_copilot', 'quant', 'q@example.com', 'advanced').allowed, true);
  assert.equal(evaluateFeatureEntitlement('live_trade_execution', 'quant', 'q@example.com', 'advanced').allowed, true);
  assert.equal(evaluateViewEntitlement('Multi-Monitor', 'quant', 'q@example.com', 'advanced').allowed, false);
  assert.equal(evaluateViewEntitlement('Team Sync', 'quant', 'q@example.com', 'advanced').allowed, false);
  assert.equal(evaluateViewEntitlement('Remote', 'quant', 'q@example.com', 'advanced').allowed, false);
});

test('DESK user and verified owners pass all checks; unverified owner email fails closed', () => {
  const allViews = [
    'Dashboard',
    'Signals',
    'Agent Hub',
    'Settings',
    'Legal & Trust',
    'Logs',
    'History',
    'Positions',
    'Profiles',
    'Whale Alert',
    'My Book',
    'Backtest',
    'Discord',
    'API Keys',
    'Multi-Monitor',
    'Team Sync',
    'Remote',
    'Scripts',
  ];

  // Desk user
  for (const view of allViews) {
    assert.equal(evaluateViewEntitlement(view, 'desk', 'desk@example.com', 'advanced').allowed, true);
  }

  // Verified owners resolve automatically to desk
  for (const ownerEmail of ['shotell67@gmail.com', 'nasivemm@gmail.com']) {
    assert.equal(resolveSubscriptionTier('free', ownerEmail, true), 'desk');
    for (const view of allViews) {
      assert.equal(
        evaluateViewEntitlement(view, 'free', ownerEmail, 'beginner', true).allowed,
        true,
        `Verified owner ${ownerEmail} should pass ${view}`
      );
    }
    // Unverified email claim must fail closed to free
    assert.equal(resolveSubscriptionTier('free', ownerEmail, false), 'free');
    assert.equal(
      evaluateViewEntitlement('Multi-Monitor', 'free', ownerEmail, 'advanced', false).allowed,
      false
    );
  }
});

test('Beginner mode hides Quant and Desk-only tabs by default', () => {
  assert.equal(isViewHiddenInBeginnerMode('Multi-Monitor'), true);
  assert.equal(isViewHiddenInBeginnerMode('Team Sync'), true);
  assert.equal(isViewHiddenInBeginnerMode('Remote'), true);
  assert.equal(isViewHiddenInBeginnerMode('Scripts'), true);
  assert.equal(isViewHiddenInBeginnerMode('API Keys'), true);
  assert.equal(isViewHiddenInBeginnerMode('Dashboard'), false);
  assert.equal(isViewHiddenInBeginnerMode('Signals'), false);
  assert.equal(isViewHiddenInBeginnerMode('Positions'), false);
});

test('Express requireMinimumTier enforces HTTP 403 TIER_REQUIRED on backend routes', () => {
  const freeActor: AuthenticatedActor = {
    uid: 'u-free',
    email: 'free@example.com',
    emailVerified: true,
    role: 'free',
    authMethod: 'firebase_id_token',
  };
  const proActor: AuthenticatedActor = {
    ...freeActor,
    uid: 'u-pro',
    email: 'pro@example.com',
    role: 'pro',
  };
  const quantActor: AuthenticatedActor = {
    ...freeActor,
    uid: 'u-quant',
    email: 'quant@example.com',
    role: 'quant',
  };
  const deskActor: AuthenticatedActor = {
    ...freeActor,
    uid: 'u-desk',
    email: 'desk@example.com',
    role: 'desk',
  };
  const ownerActor: AuthenticatedActor = {
    ...freeActor,
    uid: 'u-owner',
    email: 'shotell67@gmail.com',
    role: 'free',
  };

  assert.equal(resolveActorSubscriptionTier(ownerActor), 'desk');
  assert.equal(hasMinimumSubscriptionTier(freeActor, 'quant'), false);
  assert.equal(hasMinimumSubscriptionTier(proActor, 'quant'), false);
  assert.equal(hasMinimumSubscriptionTier(quantActor, 'quant'), true);
  assert.equal(hasMinimumSubscriptionTier(quantActor, 'desk'), false);
  assert.equal(hasMinimumSubscriptionTier(deskActor, 'desk'), true);

  // Quant middleware blocks Free & Pro with HTTP 403 TIER_REQUIRED: quant
  const quantMw = requireMinimumTier('quant');
  for (const denied of [freeActor, proActor]) {
    let calledNext = false;
    const req = { kryptAuth: denied, headers: {}, method: 'POST', path: '/api/kalshi/orders' } as any;
    const res = createMockRes();
    quantMw(req, res as any, () => { calledNext = true; });
    assert.equal(calledNext, false);
    assert.equal(res.statusCode, 403);
    assert.equal((res.body as any).TIER_REQUIRED, 'quant');
  }

  // Desk middleware blocks Quant with HTTP 403 TIER_REQUIRED: desk, allows Desk & Owner
  const deskMw = requireMinimumTier('desk');
  {
    let calledNext = false;
    const req = { kryptAuth: quantActor, headers: {}, method: 'GET', path: '/api/remote/notifications/config' } as any;
    const res = createMockRes();
    deskMw(req, res as any, () => { calledNext = true; });
    assert.equal(calledNext, false);
    assert.equal(res.statusCode, 403);
    assert.equal((res.body as any).TIER_REQUIRED, 'desk');
  }
  for (const allowed of [deskActor, ownerActor]) {
    let calledNext = false;
    const req = { kryptAuth: allowed, headers: {}, method: 'GET', path: '/api/remote/notifications/config' } as any;
    const res = createMockRes();
    deskMw(req, res as any, () => { calledNext = true; });
    assert.equal(calledNext, true);
  }
});
