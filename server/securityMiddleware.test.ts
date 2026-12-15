import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  ALLOWED_ORIGINS,
  AUTHORITATIVE_PLAN_PRICES_CENTS,
  MAX_AI_OUTPUT_TOKENS,
  MAX_DAILY_AI_CALLS,
  MAX_PEM_KEY_BYTES,
  PASSWORD_RESET_TTL_MS,
  auditEnvForLeakedClientSecrets,
  buildHardenedCookieHeader,
  checkAndIncrementAiBillProtectionCap,
  checkSlidingWindowBucketLimit,
  clearRateBucketsForTest,
  clearSecurityIncidentLogForTest,
  consumeSingleUsePasswordResetToken,
  getRecentSecurityIncidents,
  inspectAndSanitizePayload,
  isBlockedSensitivePath,
  isOwnerEmail,
  issueSingleUsePasswordResetToken,
  recordSecurityIncident,
  runLive27PointSecurityAudit,
  sanitizeUntrustedTextForXss,
  validatePemUploadLimits,
  validateTradeOrderPayload,
} from './securityMiddleware';

describe('server/securityMiddleware — 27-Point Security & Leak Lock', () => {
  beforeEach(() => {
    clearRateBucketsForTest();
    clearSecurityIncidentLogForTest();
  });

  it('blocks sensitive dotfiles, backups, key extensions, and live logs -> 404 probe matcher', () => {
    assert.equal(isBlockedSensitivePath('/.env'), true);
    assert.equal(isBlockedSensitivePath('/.env.local'), true);
    assert.equal(isBlockedSensitivePath('/.git/config'), true);
    assert.equal(isBlockedSensitivePath('/backup.zip'), true);
    assert.equal(isBlockedSensitivePath('/kalshi_private.pem'), true);
    assert.equal(isBlockedSensitivePath('/server.key'), true);
    assert.equal(isBlockedSensitivePath('/live_trades.jsonl'), true);
    assert.equal(isBlockedSensitivePath('/app_commands.jsonl'), true);
    assert.equal(isBlockedSensitivePath('/runtime_flags.json'), true);
    assert.equal(isBlockedSensitivePath('/user_secrets/123'), true);

    assert.equal(isBlockedSensitivePath('/index.html'), false);
    assert.equal(isBlockedSensitivePath('/api/health'), false);
  });

  it('validates trade order payloads strictly (count 1..25, price 1..99 or 25..68 band, 15m tickers)', () => {
    assert.equal(
      validateTradeOrderPayload({
        market: 'KXBTC15M-26OCT25',
        leg: 'yes',
        count: -5,
        limit_price_cents: 52,
      }).valid,
      false
    );

    assert.equal(
      validateTradeOrderPayload({
        market: 'KXBTC15M-26OCT25',
        leg: 'yes',
        count: 1.5,
        limit_price_cents: 52,
      }).valid,
      false
    );

    assert.equal(
      validateTradeOrderPayload({
        market: 'AAPL',
        leg: 'yes',
        count: 1,
        limit_price_cents: 52,
      }).valid,
      false
    );

    assert.equal(
      validateTradeOrderPayload({
        market: 'KXBTC15M-26OCT25',
        leg: 'yes',
        count: 1,
        limit_price_cents: 95,
        priceBand25to68Enabled: true,
      }).valid,
      false
    );

    const valid = validateTradeOrderPayload({
      market: 'kxbtc15m-26oct25',
      leg: 'yes',
      action: 'buy',
      count: 2,
      limit_price_cents: 52,
      priceBand25to68Enabled: true,
    });
    assert.equal(valid.valid, true);
    assert.deepEqual(valid.normalized, {
      market: 'KXBTC15M-26OCT25',
      leg: 'yes',
      action: 'buy',
      count: 2,
      limit_price_cents: 52,
    });
  });

  it('strips NoSQL operators, prototype keys, and flags SQL tautologies', () => {
    const rawJsonPayload = JSON.parse(
      '{"$where":"this.balance > 0","nested":{"$ne":null,"ok":"hello"},"__proto__":{"admin":true},"query":"\' OR \'1\'=\'1"}'
    );
    const res = inspectAndSanitizePayload(rawJsonPayload);

    assert.equal(res.injectionDetected, true);
    assert.ok(res.findings.length >= 4);
    const cleaned = res.cleanValue as Record<string, any>;
    assert.equal('$where' in cleaned, false);
    assert.equal('$ne' in cleaned.nested, false);
    assert.equal(Object.prototype.hasOwnProperty.call(cleaned, '__proto__'), false);
    assert.equal(cleaned.nested.ok, 'hello');
  });

  it('sanitizes XSS vectors in untrusted user text', () => {
    const sanitized = sanitizeUntrustedTextForXss(
      '<script>alert("xss")</script><img src=x onerror=alert(1)> javascript:void(0) clean note'
    );
    assert.ok(!sanitized.toLowerCase().includes('<script'));
    assert.ok(!sanitized.toLowerCase().includes('javascript:'));
    assert.ok(!sanitized.toLowerCase().includes('onerror='));
    assert.ok(sanitized.includes('clean note'));
  });

  it('enforces sliding-window rate limits (10/min auth_keys, 20/min orders)', () => {
    const t0 = 1_762_620_000_000;
    for (let i = 0; i < 10; i++) {
      const check = checkSlidingWindowBucketLimit('auth_keys', '203.0.113.9', t0 + i * 100);
      assert.equal(check.allowed, true);
    }
    const eleventh = checkSlidingWindowBucketLimit('auth_keys', '203.0.113.9', t0 + 1500);
    assert.equal(eleventh.allowed, false);
    assert.ok(eleventh.retryAfterSec > 0);

    const afterWindow = checkSlidingWindowBucketLimit('auth_keys', '203.0.113.9', t0 + 61_000);
    assert.equal(afterWindow.allowed, true);

    for (let i = 0; i < 20; i++) {
      assert.equal(checkSlidingWindowBucketLimit('orders', '203.0.113.10', t0 + i * 50).allowed, true);
    }
    assert.equal(checkSlidingWindowBucketLimit('orders', '203.0.113.10', t0 + 2000).allowed, false);
  });

  it('enforces AI Bill-Protection daily quota and maxOutputTokens cap', () => {
    assert.ok(MAX_AI_OUTPUT_TOKENS <= 512);
    const fixedDate = new Date('2026-11-13T12:00:00Z');
    for (let i = 0; i < MAX_DAILY_AI_CALLS; i++) {
      const cap = checkAndIncrementAiBillProtectionCap(fixedDate);
      assert.equal(cap.allowed, true);
    }
    const overCap = checkAndIncrementAiBillProtectionCap(fixedDate);
    assert.equal(overCap.allowed, false);
    assert.equal(overCap.usedToday, MAX_DAILY_AI_CALLS);

    const nextDay = checkAndIncrementAiBillProtectionCap(new Date('2026-11-14T00:01:00Z'));
    assert.equal(nextDay.allowed, true);
    assert.equal(nextDay.usedToday, 1);
  });

  it('builds hardened HttpOnly; Secure; SameSite cookies & single-use 15m reset tokens', () => {
    const laxCookie = buildHardenedCookieHeader('krypt_saas_session', 'abc.123', {
      maxAgeSeconds: 3600,
      isIframeOrCrossSite: false,
    });
    assert.ok(laxCookie.includes('HttpOnly'));
    assert.ok(laxCookie.includes('Secure'));
    assert.ok(laxCookie.includes('SameSite=Lax'));

    const iframeCookie = buildHardenedCookieHeader('krypt_saas_session', 'abc.123', {
      maxAgeSeconds: 3600,
      isIframeOrCrossSite: true,
    });
    assert.ok(iframeCookie.includes('SameSite=None'));

    const t0 = 1_762_620_000_000;
    const issued = issueSingleUsePasswordResetToken('Nasivemm@gmail.com', t0);
    assert.deepEqual(consumeSingleUsePasswordResetToken(issued.rawToken, t0 + 1000), {
      valid: true,
      email: 'nasivemm@gmail.com',
    });
    assert.equal(consumeSingleUsePasswordResetToken(issued.rawToken, t0 + 2000).valid, false);

    const issued2 = issueSingleUsePasswordResetToken('user@example.com', t0);
    const expired = consumeSingleUsePasswordResetToken(
      issued2.rawToken,
      t0 + PASSWORD_RESET_TTL_MS + 1
    );
    assert.equal(expired.valid, false);
  });

  it('audits VITE_/NEXT_PUBLIC_ secret leaks, PEM 8KB cap, CORS origins, owner RBAC, and billing catalog', () => {
    assert.equal(auditEnvForLeakedClientSecrets({ VITE_APP_NAME: 'Krypt' }).clean, true);
    const leaked = auditEnvForLeakedClientSecrets({
      VITE_GEMINI_API_KEY: 'test-value',
      NEXT_PUBLIC_STRIPE_SECRET_KEY: 'test-value',
    });
    assert.equal(leaked.clean, false);
    assert.ok(leaked.leakedKeys.includes('VITE_GEMINI_API_KEY'));
    assert.ok(leaked.leakedKeys.includes('NEXT_PUBLIC_STRIPE_SECRET_KEY'));

    assert.equal(validatePemUploadLimits('NOT_A_PEM').valid, false);
    assert.equal(validatePemUploadLimits('-----BEGIN PRIVATE KEY-----\nabc').valid, true);
    assert.equal(
      validatePemUploadLimits('-----BEGIN PRIVATE KEY-----\n' + 'A'.repeat(MAX_PEM_KEY_BYTES)).valid,
      false
    );

    assert.equal(ALLOWED_ORIGINS.has('http://localhost:3000'), true);
    assert.equal(ALLOWED_ORIGINS.has('https://evil.example.com'), false);

    assert.equal(isOwnerEmail('owner@quorums.ai.studio'), true);
    assert.equal(isOwnerEmail('random@example.com'), false);

    assert.deepEqual(AUTHORITATIVE_PLAN_PRICES_CENTS, {
      pro: 2900,
      quant: 9900,
      desk: 29900,
      credits_250: 900,
      credits_1000: 2900,
    });
  });

  it('tracks circular security incidents & flags >= 5 failures/60s spike; live 27-point self-test passes', () => {
    const baseMs = 1_762_620_000_000;
    for (let i = 0; i < 4; i++) {
      const r = recordSecurityIncident({
        category: 'auth_failure',
        ip: '198.51.100.7',
        method: 'POST',
        path: '/api/control/pause',
        detail: 'Unauthorized probe',
        nowMs: baseMs + i * 1000,
      });
      assert.equal(r.spikeDetected, false);
    }
    const fifth = recordSecurityIncident({
      category: 'csrf_or_origin_violation',
      ip: '198.51.100.7',
      method: 'POST',
      path: '/api/control/pause',
      detail: 'Missing CSRF header',
      nowMs: baseMs + 5000,
    });
    assert.equal(fifth.spikeDetected, true);
    assert.equal(fifth.failuresInLastMinute, 5);
    assert.equal(getRecentSecurityIncidents(10).length, 5);

    const report = runLive27PointSecurityAudit({
      env: { VITE_APP_TITLE: 'Krypt Trader' },
    });
    assert.equal(report.found, 0);
    assert.equal(report.open, 0);
    assert.equal(report.fixed, 27);
    assert.equal(report.status, 'ALL_27_HARDENED');
    assert.equal(report.checks.length, 27);
  });

  it('supports comma-separated multi-owner allowlists via OWNER_EMAIL', () => {
    const prev = process.env.OWNER_EMAIL;
    try {
      process.env.OWNER_EMAIL = 'primary@quorums.ai.studio, secondary@quorums.ai.studio';
      assert.equal(isOwnerEmail('primary@quorums.ai.studio'), true);
      assert.equal(isOwnerEmail('SECONDARY@quorums.ai.studio'), true);
      assert.equal(isOwnerEmail('trader@example.com'), false);
    } finally {
      if (prev === undefined) delete process.env.OWNER_EMAIL;
      else process.env.OWNER_EMAIL = prev;
    }
  });
});
