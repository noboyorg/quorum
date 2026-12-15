import { afterEach, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  IDEMPOTENCY_WINDOW_MS,
  buildDeterministicClientRequestId,
  checkAndRecordIdempotencyKey,
  clearClientIdempotencyCache,
  createSynchronousMutexLock,
  runBotctl,
  submitManualBotctlOrder,
} from './botctlClient';

describe('botctlClient — Deterministic Idempotency Key Generation', () => {
  it('generates identical clientRequestId values within the same 5-second bucket (< 50ms double-tap)', () => {
    const baseTimeMs = 1_762_620_000_000;
    const idFirstTap = buildDeterministicClientRequestId({
      uid: 'usr_operator_session',
      action: 'buy',
      market: 'KXBTC15M',
      leg: 'yes',
      limit_price_cents: 64,
      nowMs: baseTimeMs + 10,
    });
    const idSecondTap35msLater = buildDeterministicClientRequestId({
      uid: 'usr_operator_session',
      action: 'buy',
      market: 'KXBTC15M',
      leg: 'yes',
      limit_price_cents: 64,
      nowMs: baseTimeMs + 45,
    });

    assert.equal(idFirstTap, idSecondTap35msLater);
    assert.match(idFirstTap, /^req_352524000_[0-9a-f]{8}$/);
  });

  it('normalizes casing and whitespace across uid, action, market, and leg', () => {
    const fixedNow = 1_762_620_001_200;
    const idNormalized = buildDeterministicClientRequestId({
      uid: 'USR_OPERATOR_SESSION',
      action: 'BUY',
      market: 'kxbtc15m',
      leg: 'YES',
      limit_price_cents: 58,
      nowMs: fixedNow,
    });
    const idTrimmed = buildDeterministicClientRequestId({
      uid: '  usr_operator_session  ',
      action: ' buy ',
      market: ' KXBTC15M ',
      leg: ' yes ',
      limit_price_cents: '58',
      nowMs: fixedNow,
    });

    assert.equal(idNormalized, idTrimmed);
  });

  it('produces distinct clientRequestId hashes when market, leg, price, action, uid, or 5s bucket changes', () => {
    const fixedNow = 1_762_620_000_500;
    const baseInput = {
      uid: 'usr_alpha',
      action: 'buy',
      market: 'KXBTC15M',
      leg: 'yes',
      limit_price_cents: 62,
      nowMs: fixedNow,
    };
    const baseId = buildDeterministicClientRequestId(baseInput);

    assert.notEqual(
      buildDeterministicClientRequestId({ ...baseInput, uid: 'usr_bravo' }),
      baseId
    );
    assert.notEqual(
      buildDeterministicClientRequestId({ ...baseInput, action: 'sell' }),
      baseId
    );
    assert.notEqual(
      buildDeterministicClientRequestId({ ...baseInput, market: 'KXETH15M' }),
      baseId
    );
    assert.notEqual(
      buildDeterministicClientRequestId({ ...baseInput, leg: 'no' }),
      baseId
    );
    assert.notEqual(
      buildDeterministicClientRequestId({ ...baseInput, limit_price_cents: 63 }),
      baseId
    );
    assert.notEqual(
      buildDeterministicClientRequestId({
        ...baseInput,
        nowMs: fixedNow + 5_000,
      }),
      baseId
    );
  });

  it('applies deterministic fallback defaults when optional parameters are omitted', () => {
    const fixedNow = 1_762_620_002_000;
    const minimal = buildDeterministicClientRequestId({
      action: 'pause',
      nowMs: fixedNow,
    });
    const explicitDefaults = buildDeterministicClientRequestId({
      uid: 'usr_operator_session',
      action: 'pause',
      market: 'global',
      leg: 'na',
      limit_price_cents: 0,
      nowMs: fixedNow,
    });

    assert.equal(minimal, explicitDefaults);
  });
});

describe('botctlClient — 10-Second Idempotency Deduplication Window', () => {
  beforeEach(() => {
    clearClientIdempotencyCache();
  });

  it('allows the initial request and rejects duplicates within the 10-second window', () => {
    const registry = new Map<string, number>();
    const startMs = 1_762_620_100_000;
    const key = 'req_352524020_a1b2c3d4';

    const firstAttempt = checkAndRecordIdempotencyKey(
      key,
      startMs,
      IDEMPOTENCY_WINDOW_MS,
      registry
    );
    assert.deepEqual(firstAttempt, {
      allowed: true,
      duplicate: false,
      expiresInMs: 10_000,
    });

    const secondAttempt = checkAndRecordIdempotencyKey(
      key,
      startMs + 40,
      IDEMPOTENCY_WINDOW_MS,
      registry
    );
    assert.equal(secondAttempt.allowed, false);
    assert.equal(secondAttempt.duplicate, true);
    assert.equal(secondAttempt.expiresInMs, 9_960);

    const nearExpiryAttempt = checkAndRecordIdempotencyKey(
      key,
      startMs + 9_999,
      IDEMPOTENCY_WINDOW_MS,
      registry
    );
    assert.equal(nearExpiryAttempt.allowed, false);
    assert.equal(nearExpiryAttempt.duplicate, true);
    assert.equal(nearExpiryAttempt.expiresInMs, 1);
  });

  it('evicts expired idempotency keys once the 10-second TTL elapses', () => {
    const registry = new Map<string, number>();
    const startMs = 1_762_620_200_000;
    const key = 'req_352524040_deadbeef';

    checkAndRecordIdempotencyKey(key, startMs, IDEMPOTENCY_WINDOW_MS, registry);
    assert.equal(registry.has(key), true);

    const afterTtl = checkAndRecordIdempotencyKey(
      key,
      startMs + IDEMPOTENCY_WINDOW_MS,
      IDEMPOTENCY_WINDOW_MS,
      registry
    );
    assert.equal(afterTtl.allowed, true);
    assert.equal(afterTtl.duplicate, false);
    assert.equal(afterTtl.expiresInMs, 10_000);
  });

  it('treats empty or whitespace-only clientRequestIds as non-blocking pass-through', () => {
    const res = checkAndRecordIdempotencyKey('   ');
    assert.deepEqual(res, {
      allowed: true,
      duplicate: false,
      expiresInMs: 0,
    });
  });
});

describe('botctlClient — Synchronous Mutex Lock & Network Idempotency', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    clearClientIdempotencyCache();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('createSynchronousMutexLock blocks concurrent execution synchronously and unlocks on completion or error', async () => {
    const mutex = createSynchronousMutexLock();
    assert.equal(mutex.isLocked(), false);

    let resolveFirst!: (val: string) => void;
    const firstPromise = mutex.runExclusive(
      () =>
        new Promise<string>((resolve) => {
          resolveFirst = resolve;
        })
    );

    assert.equal(mutex.isLocked(), true);

    const concurrentResult = await mutex.runExclusive(async () => 'should-not-run');
    assert.deepEqual(concurrentResult, { executed: false });

    resolveFirst('order-filled');
    const firstResult = await firstPromise;
    assert.deepEqual(firstResult, { executed: true, result: 'order-filled' });
    assert.equal(mutex.isLocked(), false);

    await assert.rejects(
      () =>
        mutex.runExclusive(async () => {
          throw new Error('network_failure');
        }),
      /network_failure/
    );
    assert.equal(mutex.isLocked(), false);
  });

  it('submitManualBotctlOrder and runBotctl deduplicate identical orders within 10s and attach X-Idempotency-Key', async () => {
    const calls: Array<{ url: RequestInfo | URL; init?: RequestInit }> = [];
    globalThis.fetch = (async (url: RequestInfo | URL, init?: RequestInit) => {
      calls.push({ url, init });
      return new Response(
        JSON.stringify({
          ok: true,
          message: 'Order executed on Kalshi v2',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as typeof fetch;

    const firstOrder = await submitManualBotctlOrder({
      uid: 'usr_operator_session',
      action: 'buy',
      market: 'KXBTC15M',
      leg: 'yes',
      limit_price_cents: 65,
    });

    assert.equal(firstOrder.ok, true);
    assert.equal(firstOrder.duplicate, undefined);
    assert.match(firstOrder.clientRequestId || '', /^req_\d+_[0-9a-f]{8}$/);
    assert.equal(calls.length, 1);

    const headers = calls[0].init?.headers as Record<string, string>;
    assert.equal(headers['X-Idempotency-Key'], firstOrder.clientRequestId);

    const duplicateOrder = await submitManualBotctlOrder({
      uid: 'usr_operator_session',
      action: 'buy',
      market: 'KXBTC15M',
      leg: 'yes',
      limit_price_cents: 65,
    });

    assert.equal(duplicateOrder.ok, false);
    assert.equal(duplicateOrder.duplicate, true);
    assert.equal(duplicateOrder.clientRequestId, firstOrder.clientRequestId);
    assert.equal(calls.length, 1);

    const statusRes = await runBotctl('status');
    assert.equal(statusRes.ok, true);
  });
});
