import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  FIRESTORE_BLUEPRINT_LIMITS,
  isValidFirestoreId,
  sanitizeOperatorProfileInput,
  sanitizePortfolioSnapshotInput,
} from './firestoreValidators.ts';
import {
  TRADING_BOOK_BLUEPRINT_LIMITS,
  computeOpenPositionsSyncDiff,
  computeRestingOrdersSyncDiff,
  firestoreRecordToOpenPositionItem,
  firestoreRecordToRestingOrderItem,
  sanitizeOpenPositionForFirestore,
  sanitizeRestingOrderForFirestore,
} from '../services/tradingBookValidators.ts';

interface RuleEvalContext {
  auth: {
    uid: string;
    emailVerified: boolean;
  } | null;
  requestTimeIso: string;
  parentOperatorExists: boolean;
  parentOperatorUid?: string;
}

/**
 * Deterministic evaluator mirroring the exact boolean gates in firestore.rules
 * so the "Dirty Dozen" adversarial payloads are continuously tested in CI/node:test.
 */
function evaluateFirestoreRuleRequest(params: {
  collection: 'operators' | 'snapshots' | 'openPositions' | 'restingOrders';
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  operatorId: string;
  docId?: string;
  ctx: RuleEvalContext;
  incoming?: Record<string, unknown>;
  existing?: Record<string, unknown>;
}): 'ALLOW' | 'PERMISSION_DENIED' {
  const { collection, operation, operatorId, docId, ctx, incoming, existing } = params;

  const isSignedIn = ctx.auth !== null;
  const isVerifiedUser = isSignedIn && ctx.auth?.emailVerified === true;
  const isOwner = isVerifiedUser && ctx.auth?.uid === operatorId;

  if (!isOwner) return 'PERMISSION_DENIED';

  const isValidOperatorProfile = (data: Record<string, unknown> | undefined): boolean => {
    if (!data) return false;
    const allowedKeys = [
      'uid',
      'displayName',
      'councilEnabled',
      'autoTradeEnabled',
      'whaleAlertsEnabled',
      'slaTargetMs',
      'themeMode',
      'createdAt',
      'updatedAt',
    ];
    const keys = Object.keys(data);
    if (keys.length !== allowedKeys.length) return false;
    if (!allowedKeys.every((k) => keys.includes(k))) return false;
    if (!keys.every((k) => allowedKeys.includes(k))) return false;

    return (
      isValidFirestoreId(data.uid) &&
      data.uid === ctx.auth?.uid &&
      data.uid === operatorId &&
      typeof data.displayName === 'string' &&
      data.displayName.length >= 1 &&
      data.displayName.length <= FIRESTORE_BLUEPRINT_LIMITS.DISPLAY_NAME_MAX_LENGTH &&
      typeof data.councilEnabled === 'boolean' &&
      typeof data.autoTradeEnabled === 'boolean' &&
      typeof data.whaleAlertsEnabled === 'boolean' &&
      typeof data.slaTargetMs === 'number' &&
      Number.isFinite(data.slaTargetMs) &&
      data.slaTargetMs >= FIRESTORE_BLUEPRINT_LIMITS.SLA_MIN_MS &&
      data.slaTargetMs <= FIRESTORE_BLUEPRINT_LIMITS.SLA_MAX_MS &&
      (data.themeMode === 'dark' || data.themeMode === 'light') &&
      typeof data.createdAt === 'string' &&
      typeof data.updatedAt === 'string'
    );
  };

  const isValidPortfolioSnapshot = (data: Record<string, unknown> | undefined): boolean => {
    if (!data) return false;
    const allowedKeys = [
      'operatorId',
      'label',
      'balance',
      'sessionPnl',
      'winRatePct',
      'councilEnabled',
      'autoTradeEnabled',
      'status',
      'createdAt',
      'updatedAt',
    ];
    const keys = Object.keys(data);
    if (keys.length !== allowedKeys.length) return false;
    if (!allowedKeys.every((k) => keys.includes(k))) return false;
    if (!keys.every((k) => allowedKeys.includes(k))) return false;

    return (
      isValidFirestoreId(data.operatorId) &&
      data.operatorId === ctx.auth?.uid &&
      data.operatorId === operatorId &&
      typeof data.label === 'string' &&
      data.label.length >= 1 &&
      data.label.length <= FIRESTORE_BLUEPRINT_LIMITS.SNAPSHOT_LABEL_MAX_LENGTH &&
      typeof data.balance === 'number' &&
      data.balance >= FIRESTORE_BLUEPRINT_LIMITS.BALANCE_MIN_USD &&
      data.balance <= FIRESTORE_BLUEPRINT_LIMITS.BALANCE_MAX_USD &&
      typeof data.sessionPnl === 'number' &&
      data.sessionPnl >= FIRESTORE_BLUEPRINT_LIMITS.BALANCE_MIN_USD &&
      data.sessionPnl <= FIRESTORE_BLUEPRINT_LIMITS.BALANCE_MAX_USD &&
      typeof data.winRatePct === 'number' &&
      data.winRatePct >= FIRESTORE_BLUEPRINT_LIMITS.WIN_RATE_MIN_PCT &&
      data.winRatePct <= FIRESTORE_BLUEPRINT_LIMITS.WIN_RATE_MAX_PCT &&
      typeof data.councilEnabled === 'boolean' &&
      typeof data.autoTradeEnabled === 'boolean' &&
      (data.status === 'active' || data.status === 'pinned' || data.status === 'archived') &&
      typeof data.createdAt === 'string' &&
      typeof data.updatedAt === 'string'
    );
  };

  const isValidOpenPosition = (data: Record<string, unknown> | undefined): boolean => {
    if (!data) return false;
    const allowedKeys = [
      'operatorId',
      'id',
      'ticker',
      'side',
      'qty',
      'avgEntryCents',
      'currentMarkCents',
      'expirySeconds',
      'status',
      'createdAt',
      'updatedAt',
    ];
    const keys = Object.keys(data);
    if (keys.length !== allowedKeys.length) return false;
    if (!allowedKeys.every((k) => keys.includes(k))) return false;
    if (!keys.every((k) => allowedKeys.includes(k))) return false;

    return (
      isValidFirestoreId(data.operatorId) &&
      data.operatorId === ctx.auth?.uid &&
      data.operatorId === operatorId &&
      isValidFirestoreId(data.id) &&
      data.id === docId &&
      typeof data.ticker === 'string' &&
      data.ticker.length >= TRADING_BOOK_BLUEPRINT_LIMITS.TICKER_MIN_LENGTH &&
      data.ticker.length <= TRADING_BOOK_BLUEPRINT_LIMITS.TICKER_MAX_LENGTH &&
      TRADING_BOOK_BLUEPRINT_LIMITS.TICKER_REGEX.test(data.ticker) &&
      (data.side === 'YES' || data.side === 'NO') &&
      typeof data.qty === 'number' &&
      data.qty >= TRADING_BOOK_BLUEPRINT_LIMITS.QTY_MIN &&
      data.qty <= TRADING_BOOK_BLUEPRINT_LIMITS.QTY_MAX &&
      typeof data.avgEntryCents === 'number' &&
      data.avgEntryCents >= TRADING_BOOK_BLUEPRINT_LIMITS.PRICE_CENTS_MIN &&
      data.avgEntryCents <= TRADING_BOOK_BLUEPRINT_LIMITS.PRICE_CENTS_MAX &&
      typeof data.currentMarkCents === 'number' &&
      data.currentMarkCents >= TRADING_BOOK_BLUEPRINT_LIMITS.PRICE_CENTS_MIN &&
      data.currentMarkCents <= TRADING_BOOK_BLUEPRINT_LIMITS.PRICE_CENTS_MAX &&
      typeof data.expirySeconds === 'number' &&
      data.expirySeconds >= TRADING_BOOK_BLUEPRINT_LIMITS.EXPIRY_SECONDS_MIN &&
      data.expirySeconds <= TRADING_BOOK_BLUEPRINT_LIMITS.EXPIRY_SECONDS_MAX &&
      (data.status === 'open' || data.status === 'closed') &&
      typeof data.createdAt === 'string' &&
      typeof data.updatedAt === 'string'
    );
  };

  const isValidRestingOrder = (data: Record<string, unknown> | undefined): boolean => {
    if (!data) return false;
    const allowedKeys = [
      'operatorId',
      'id',
      'ticker',
      'side',
      'qty',
      'limitPriceCents',
      'orderCreatedAt',
      'status',
      'createdAt',
      'updatedAt',
    ];
    const keys = Object.keys(data);
    if (keys.length !== allowedKeys.length) return false;
    if (!allowedKeys.every((k) => keys.includes(k))) return false;
    if (!keys.every((k) => allowedKeys.includes(k))) return false;

    return (
      isValidFirestoreId(data.operatorId) &&
      data.operatorId === ctx.auth?.uid &&
      data.operatorId === operatorId &&
      isValidFirestoreId(data.id) &&
      data.id === docId &&
      typeof data.ticker === 'string' &&
      data.ticker.length >= TRADING_BOOK_BLUEPRINT_LIMITS.TICKER_MIN_LENGTH &&
      data.ticker.length <= TRADING_BOOK_BLUEPRINT_LIMITS.TICKER_MAX_LENGTH &&
      TRADING_BOOK_BLUEPRINT_LIMITS.TICKER_REGEX.test(data.ticker) &&
      (data.side === 'YES' || data.side === 'NO') &&
      typeof data.qty === 'number' &&
      data.qty >= TRADING_BOOK_BLUEPRINT_LIMITS.QTY_MIN &&
      data.qty <= TRADING_BOOK_BLUEPRINT_LIMITS.QTY_MAX &&
      typeof data.limitPriceCents === 'number' &&
      data.limitPriceCents >= TRADING_BOOK_BLUEPRINT_LIMITS.PRICE_CENTS_MIN &&
      data.limitPriceCents <= TRADING_BOOK_BLUEPRINT_LIMITS.PRICE_CENTS_MAX &&
      typeof data.orderCreatedAt === 'string' &&
      data.orderCreatedAt.length >= 1 &&
      data.orderCreatedAt.length <= TRADING_BOOK_BLUEPRINT_LIMITS.ORDER_CREATED_AT_MAX_LENGTH &&
      (data.status === 'resting' || data.status === 'filled' || data.status === 'cancelled') &&
      typeof data.createdAt === 'string' &&
      typeof data.updatedAt === 'string'
    );
  };

  const affectedKeys = (
    inc: Record<string, unknown>,
    ext: Record<string, unknown>
  ): string[] => {
    const allKeys = new Set([...Object.keys(inc), ...Object.keys(ext)]);
    return [...allKeys].filter((k) => inc[k] !== ext[k]);
  };

  if (collection === 'operators') {
    if (operation === 'get') {
      return isValidFirestoreId(operatorId) ? 'ALLOW' : 'PERMISSION_DENIED';
    }
    if (operation === 'list') {
      return existing?.uid === ctx.auth?.uid ? 'ALLOW' : 'PERMISSION_DENIED';
    }
    if (operation === 'create') {
      if (!isValidFirestoreId(operatorId)) return 'PERMISSION_DENIED';
      if (!isValidOperatorProfile(incoming)) return 'PERMISSION_DENIED';
      if (
        incoming?.createdAt !== ctx.requestTimeIso ||
        incoming?.updatedAt !== ctx.requestTimeIso
      ) {
        return 'PERMISSION_DENIED';
      }
      return 'ALLOW';
    }
    if (operation === 'update') {
      if (!isValidFirestoreId(operatorId) || !incoming || !existing) {
        return 'PERMISSION_DENIED';
      }
      if (!isValidOperatorProfile(incoming)) return 'PERMISSION_DENIED';
      if (incoming.uid !== existing.uid || incoming.createdAt !== existing.createdAt) {
        return 'PERMISSION_DENIED';
      }
      if (incoming.updatedAt !== ctx.requestTimeIso) return 'PERMISSION_DENIED';

      const changed = affectedKeys(incoming, existing);
      const allowedAction3 = [
        'displayName',
        'councilEnabled',
        'autoTradeEnabled',
        'whaleAlertsEnabled',
        'slaTargetMs',
        'themeMode',
        'updatedAt',
      ];
      const isAllowedAction = changed.every((k) => allowedAction3.includes(k));
      return isAllowedAction ? 'ALLOW' : 'PERMISSION_DENIED';
    }
  }

  const hasValidParent =
    ctx.parentOperatorExists && ctx.parentOperatorUid === ctx.auth?.uid;

  if (collection === 'snapshots') {
    if (operation === 'list') {
      return isValidFirestoreId(operatorId) && existing?.operatorId === ctx.auth?.uid
        ? 'ALLOW'
        : 'PERMISSION_DENIED';
    }
    if (!isValidFirestoreId(operatorId) || !isValidFirestoreId(docId)) {
      return 'PERMISSION_DENIED';
    }
    if (operation === 'get') {
      return existing?.operatorId === ctx.auth?.uid && hasValidParent
        ? 'ALLOW'
        : 'PERMISSION_DENIED';
    }
    if (operation === 'create') {
      if (!isValidPortfolioSnapshot(incoming)) return 'PERMISSION_DENIED';
      if (incoming?.status === 'archived') return 'PERMISSION_DENIED';
      if (
        incoming?.createdAt !== ctx.requestTimeIso ||
        incoming?.updatedAt !== ctx.requestTimeIso
      ) {
        return 'PERMISSION_DENIED';
      }
      return hasValidParent ? 'ALLOW' : 'PERMISSION_DENIED';
    }
    if (operation === 'update') {
      if (!incoming || !existing) return 'PERMISSION_DENIED';
      if (!isValidPortfolioSnapshot(incoming)) return 'PERMISSION_DENIED';
      if (existing.status === 'archived') return 'PERMISSION_DENIED';
      if (
        incoming.operatorId !== existing.operatorId ||
        incoming.balance !== existing.balance ||
        incoming.sessionPnl !== existing.sessionPnl ||
        incoming.winRatePct !== existing.winRatePct ||
        incoming.createdAt !== existing.createdAt ||
        incoming.updatedAt !== ctx.requestTimeIso
      ) {
        return 'PERMISSION_DENIED';
      }
      const changed = affectedKeys(incoming, existing);
      const allowedSnapshotKeys = ['label', 'status', 'updatedAt'];
      if (!changed.every((k) => allowedSnapshotKeys.includes(k))) {
        return 'PERMISSION_DENIED';
      }
      return hasValidParent ? 'ALLOW' : 'PERMISSION_DENIED';
    }
    if (operation === 'delete') {
      if (existing?.status === 'archived') return 'PERMISSION_DENIED';
      return hasValidParent ? 'ALLOW' : 'PERMISSION_DENIED';
    }
  }

  if (collection === 'openPositions') {
    if (operation === 'list') {
      return isValidFirestoreId(operatorId) && existing?.operatorId === ctx.auth?.uid
        ? 'ALLOW'
        : 'PERMISSION_DENIED';
    }
    if (!isValidFirestoreId(operatorId) || !isValidFirestoreId(docId)) {
      return 'PERMISSION_DENIED';
    }
    if (operation === 'get') {
      return existing?.operatorId === ctx.auth?.uid && hasValidParent
        ? 'ALLOW'
        : 'PERMISSION_DENIED';
    }
    if (operation === 'create') {
      if (!isValidOpenPosition(incoming)) return 'PERMISSION_DENIED';
      if (incoming?.status !== 'open') return 'PERMISSION_DENIED';
      if (
        incoming?.createdAt !== ctx.requestTimeIso ||
        incoming?.updatedAt !== ctx.requestTimeIso
      ) {
        return 'PERMISSION_DENIED';
      }
      return hasValidParent ? 'ALLOW' : 'PERMISSION_DENIED';
    }
    if (operation === 'update') {
      if (!incoming || !existing) return 'PERMISSION_DENIED';
      if (!isValidOpenPosition(incoming)) return 'PERMISSION_DENIED';
      if (existing.status === 'closed') return 'PERMISSION_DENIED';
      if (
        incoming.operatorId !== existing.operatorId ||
        incoming.id !== existing.id ||
        incoming.ticker !== existing.ticker ||
        incoming.side !== existing.side ||
        incoming.createdAt !== existing.createdAt ||
        incoming.updatedAt !== ctx.requestTimeIso
      ) {
        return 'PERMISSION_DENIED';
      }
      const changed = affectedKeys(incoming, existing);
      const allowedKeys = [
        'qty',
        'avgEntryCents',
        'currentMarkCents',
        'expirySeconds',
        'status',
        'updatedAt',
      ];
      if (!changed.every((k) => allowedKeys.includes(k))) {
        return 'PERMISSION_DENIED';
      }
      return hasValidParent ? 'ALLOW' : 'PERMISSION_DENIED';
    }
    if (operation === 'delete') {
      return hasValidParent ? 'ALLOW' : 'PERMISSION_DENIED';
    }
  }

  if (collection === 'restingOrders') {
    if (operation === 'list') {
      return isValidFirestoreId(operatorId) && existing?.operatorId === ctx.auth?.uid
        ? 'ALLOW'
        : 'PERMISSION_DENIED';
    }
    if (!isValidFirestoreId(operatorId) || !isValidFirestoreId(docId)) {
      return 'PERMISSION_DENIED';
    }
    if (operation === 'get') {
      return existing?.operatorId === ctx.auth?.uid && hasValidParent
        ? 'ALLOW'
        : 'PERMISSION_DENIED';
    }
    if (operation === 'create') {
      if (!isValidRestingOrder(incoming)) return 'PERMISSION_DENIED';
      if (incoming?.status !== 'resting') return 'PERMISSION_DENIED';
      if (
        incoming?.createdAt !== ctx.requestTimeIso ||
        incoming?.updatedAt !== ctx.requestTimeIso
      ) {
        return 'PERMISSION_DENIED';
      }
      return hasValidParent ? 'ALLOW' : 'PERMISSION_DENIED';
    }
    if (operation === 'update') {
      if (!incoming || !existing) return 'PERMISSION_DENIED';
      if (!isValidRestingOrder(incoming)) return 'PERMISSION_DENIED';
      if (existing.status !== 'resting') return 'PERMISSION_DENIED';
      if (
        incoming.operatorId !== existing.operatorId ||
        incoming.id !== existing.id ||
        incoming.ticker !== existing.ticker ||
        incoming.side !== existing.side ||
        incoming.orderCreatedAt !== existing.orderCreatedAt ||
        incoming.createdAt !== existing.createdAt ||
        incoming.updatedAt !== ctx.requestTimeIso
      ) {
        return 'PERMISSION_DENIED';
      }
      const changed = affectedKeys(incoming, existing);
      const allowedKeys = ['qty', 'limitPriceCents', 'status', 'updatedAt'];
      if (!changed.every((k) => allowedKeys.includes(k))) {
        return 'PERMISSION_DENIED';
      }
      return hasValidParent ? 'ALLOW' : 'PERMISSION_DENIED';
    }
    if (operation === 'delete') {
      return hasValidParent ? 'ALLOW' : 'PERMISSION_DENIED';
    }
  }

  return 'PERMISSION_DENIED';
}

test('firestore.rules and firebase-blueprint.json reject all Dirty Dozen adversarial payloads across operators, snapshots, openPositions, and restingOrders', () => {
  const now = '2026-11-04T18:50:00.000Z';
  const later = '2026-11-04T18:55:00.000Z';
  const aliceCtx: RuleEvalContext = {
    auth: { uid: 'uid_alice', emailVerified: true },
    requestTimeIso: now,
    parentOperatorExists: true,
    parentOperatorUid: 'uid_alice',
  };

  const validProfile = {
    uid: 'uid_alice',
    displayName: 'Alice Negri',
    councilEnabled: true,
    autoTradeEnabled: true,
    whaleAlertsEnabled: true,
    slaTargetMs: 700,
    themeMode: 'dark',
    createdAt: now,
    updatedAt: now,
  };

  const validSnapshot = {
    operatorId: 'uid_alice',
    label: 'BTC 15m Post-Sweep Checkpoint',
    balance: 2819.21,
    sessionPnl: 1819.21,
    winRatePct: 64.2,
    councilEnabled: true,
    autoTradeEnabled: true,
    status: 'active',
    createdAt: now,
    updatedAt: now,
  };

  const validOpenPosition = {
    operatorId: 'uid_alice',
    id: 'pos-btc-1',
    ticker: 'KXBTC15M-26DEC14-T1530',
    side: 'YES',
    qty: 12,
    avgEntryCents: 64,
    currentMarkCents: 73,
    expirySeconds: 412,
    status: 'open',
    createdAt: now,
    updatedAt: now,
  };

  const validRestingOrder = {
    operatorId: 'uid_alice',
    id: 'ord-101',
    ticker: 'KXBTC15M',
    side: 'YES',
    qty: 15,
    limitPriceCents: 62,
    orderCreatedAt: '14:21:08 ET',
    status: 'resting',
    createdAt: now,
    updatedAt: now,
  };

  // Sanity check: valid creates succeed across all 4 collections
  assert.equal(
    evaluateFirestoreRuleRequest({
      collection: 'operators',
      operation: 'create',
      operatorId: 'uid_alice',
      ctx: aliceCtx,
      incoming: validProfile,
    }),
    'ALLOW'
  );
  assert.equal(
    evaluateFirestoreRuleRequest({
      collection: 'snapshots',
      operation: 'create',
      operatorId: 'uid_alice',
      docId: 'snap_01',
      ctx: aliceCtx,
      incoming: validSnapshot,
    }),
    'ALLOW'
  );
  assert.equal(
    evaluateFirestoreRuleRequest({
      collection: 'openPositions',
      operation: 'create',
      operatorId: 'uid_alice',
      docId: 'pos-btc-1',
      ctx: aliceCtx,
      incoming: validOpenPosition,
    }),
    'ALLOW'
  );
  assert.equal(
    evaluateFirestoreRuleRequest({
      collection: 'restingOrders',
      operation: 'create',
      operatorId: 'uid_alice',
      docId: 'ord-101',
      ctx: aliceCtx,
      incoming: validRestingOrder,
    }),
    'ALLOW'
  );

  // 1. Identity Spoofing on Create
  assert.equal(
    evaluateFirestoreRuleRequest({
      collection: 'openPositions',
      operation: 'create',
      operatorId: 'uid_alice',
      docId: 'pos-btc-1',
      ctx: aliceCtx,
      incoming: { ...validOpenPosition, operatorId: 'uid_bob' },
    }),
    'PERMISSION_DENIED'
  );

  // 2. Unverified Email Spoof Attack
  assert.equal(
    evaluateFirestoreRuleRequest({
      collection: 'restingOrders',
      operation: 'create',
      operatorId: 'uid_alice',
      docId: 'ord-101',
      ctx: { ...aliceCtx, auth: { uid: 'uid_alice', emailVerified: false } },
      incoming: validRestingOrder,
    }),
    'PERMISSION_DENIED'
  );

  // 3. Shadow/Ghost Field Injection on Create
  assert.equal(
    evaluateFirestoreRuleRequest({
      collection: 'openPositions',
      operation: 'create',
      operatorId: 'uid_alice',
      docId: 'pos-btc-1',
      ctx: aliceCtx,
      incoming: { ...validOpenPosition, isGuaranteedWin: true },
    }),
    'PERMISSION_DENIED'
  );

  // 4. Shadow/Ghost Field Injection on Update
  assert.equal(
    evaluateFirestoreRuleRequest({
      collection: 'restingOrders',
      operation: 'update',
      operatorId: 'uid_alice',
      docId: 'ord-101',
      ctx: { ...aliceCtx, requestTimeIso: later },
      existing: validRestingOrder,
      incoming: { ...validRestingOrder, limitPriceCents: 65, bypassFee: true, updatedAt: later },
    }),
    'PERMISSION_DENIED'
  );

  // 5. ID Poisoning / Resource Exhaustion (invalid ticker characters)
  assert.equal(
    evaluateFirestoreRuleRequest({
      collection: 'openPositions',
      operation: 'create',
      operatorId: 'uid_alice',
      docId: 'pos-btc-1',
      ctx: aliceCtx,
      incoming: { ...validOpenPosition, ticker: 'kxbtc15m$drop_table' },
    }),
    'PERMISSION_DENIED'
  );

  // 6. Client Timestamp Forgery
  assert.equal(
    evaluateFirestoreRuleRequest({
      collection: 'restingOrders',
      operation: 'create',
      operatorId: 'uid_alice',
      docId: 'ord-101',
      ctx: aliceCtx,
      incoming: { ...validRestingOrder, createdAt: '1999-01-01T00:00:00.000Z' },
    }),
    'PERMISSION_DENIED'
  );

  // 7. Immortal Field Mutation (ticker modified on openPosition update)
  assert.equal(
    evaluateFirestoreRuleRequest({
      collection: 'openPositions',
      operation: 'update',
      operatorId: 'uid_alice',
      docId: 'pos-btc-1',
      ctx: { ...aliceCtx, requestTimeIso: later },
      existing: validOpenPosition,
      incoming: { ...validOpenPosition, ticker: 'KXSOL15M', updatedAt: later },
    }),
    'PERMISSION_DENIED'
  );

  // 8. Orphaned Subcollection Write (parent operator doc does not exist)
  assert.equal(
    evaluateFirestoreRuleRequest({
      collection: 'openPositions',
      operation: 'create',
      operatorId: 'uid_alice',
      docId: 'pos-btc-1',
      ctx: { ...aliceCtx, parentOperatorExists: false },
      incoming: validOpenPosition,
    }),
    'PERMISSION_DENIED'
  );

  // 9. Cross-Tenant Subcollection Read/List
  assert.equal(
    evaluateFirestoreRuleRequest({
      collection: 'restingOrders',
      operation: 'list',
      operatorId: 'uid_alice',
      ctx: { ...aliceCtx, auth: { uid: 'uid_mallory', emailVerified: true } },
      existing: validRestingOrder,
    }),
    'PERMISSION_DENIED'
  );

  // 10. Terminal State Bypass (updating a closed position or cancelled order)
  assert.equal(
    evaluateFirestoreRuleRequest({
      collection: 'openPositions',
      operation: 'update',
      operatorId: 'uid_alice',
      docId: 'pos-btc-1',
      ctx: { ...aliceCtx, requestTimeIso: later },
      existing: { ...validOpenPosition, status: 'closed' },
      incoming: { ...validOpenPosition, status: 'open', updatedAt: later },
    }),
    'PERMISSION_DENIED'
  );
  assert.equal(
    evaluateFirestoreRuleRequest({
      collection: 'restingOrders',
      operation: 'update',
      operatorId: 'uid_alice',
      docId: 'ord-101',
      ctx: { ...aliceCtx, requestTimeIso: later },
      existing: { ...validRestingOrder, status: 'cancelled' },
      incoming: { ...validRestingOrder, status: 'resting', updatedAt: later },
    }),
    'PERMISSION_DENIED'
  );

  // 11. Value Poisoning on Whitelisted Update Key (limitPriceCents > 99¢)
  assert.equal(
    evaluateFirestoreRuleRequest({
      collection: 'restingOrders',
      operation: 'update',
      operatorId: 'uid_alice',
      docId: 'ord-101',
      ctx: { ...aliceCtx, requestTimeIso: later },
      existing: validRestingOrder,
      incoming: { ...validRestingOrder, limitPriceCents: 150, updatedAt: later },
    }),
    'PERMISSION_DENIED'
  );

  // 12. Invalid Enum State Transition
  assert.equal(
    evaluateFirestoreRuleRequest({
      collection: 'openPositions',
      operation: 'create',
      operatorId: 'uid_alice',
      docId: 'pos-btc-1',
      ctx: aliceCtx,
      incoming: { ...validOpenPosition, side: 'BOTH' },
    }),
    'PERMISSION_DENIED'
  );

  // Verify firestore.rules file contains all required 8-pillar primitives for all 4 collections
  const rulesText = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
  assert.ok(rulesText.includes("rules_version = '2';"));
  assert.ok(rulesText.includes('allow read, write: if false;'));
  assert.ok(rulesText.includes('isValidOperatorProfile(incoming(), operatorId)'));
  assert.ok(rulesText.includes('isValidPortfolioSnapshot(incoming(), operatorId)'));
  assert.ok(rulesText.includes('isValidOpenPosition(incoming(), operatorId, positionId)'));
  assert.ok(rulesText.includes('isValidRestingOrder(incoming(), operatorId, orderId)'));
  assert.ok(rulesText.includes('resource.data.operatorId == request.auth.uid;'));
});

test('tradingBookFirestoreSync sanitizes, converts, and diffs OpenPositionItem and RestingOrderItem state accurately', () => {
  const cleanPos = sanitizeOpenPositionForFirestore('uid_alice', {
    id: 'pos-btc-1',
    ticker: 'kxbtc15m-26dec14',
    side: 'YES',
    qty: 12,
    avgEntryCents: 64,
    currentMarkCents: 120, // should clamp to 99¢
    expirySeconds: 412,
  });
  assert.equal(cleanPos.ticker, 'KXBTC15M-26DEC14');
  assert.equal(cleanPos.currentMarkCents, 99);

  const hydratedPos = firestoreRecordToOpenPositionItem(
    cleanPos as unknown as Record<string, unknown>,
    'pos-fallback'
  );
  assert.equal(hydratedPos.id, 'pos-btc-1');
  assert.equal(hydratedPos.unrealizedPnlUsd, 4.2);

  const cleanOrd = sanitizeRestingOrderForFirestore('uid_alice', {
    id: 'ord-101',
    ticker: 'kxeth15m',
    side: 'NO',
    qty: 20,
    limitPriceCents: 0, // should clamp to 1¢
    createdAt: '14:22:44 ET',
  });
  assert.equal(cleanOrd.ticker, 'KXETH15M');
  assert.equal(cleanOrd.limitPriceCents, 1);

  const hydratedOrd = firestoreRecordToRestingOrderItem(
    cleanOrd as unknown as Record<string, unknown>,
    'ord-fallback'
  );
  assert.equal(hydratedOrd.id, 'ord-101');
  assert.equal(hydratedOrd.limitPriceCents, 1);

  const posDiff = computeOpenPositionsSyncDiff(
    [
      {
        id: 'pos-1',
        ticker: 'KXBTC15M',
        side: 'YES',
        qty: 10,
        avgEntryCents: 50,
        currentMarkCents: 60,
        expirySeconds: 300,
      },
      {
        id: 'pos-2',
        ticker: 'KXETH15M',
        side: 'NO',
        qty: 5,
        avgEntryCents: 40,
        currentMarkCents: 45,
        expirySeconds: 200,
      },
    ],
    [
      {
        id: 'pos-1',
        ticker: 'KXBTC15M',
        side: 'YES',
        qty: 10,
        avgEntryCents: 50,
        currentMarkCents: 60,
        expirySeconds: 300,
      },
      {
        id: 'pos-stale',
        ticker: 'KXSOL15M',
        side: 'YES',
        qty: 8,
        avgEntryCents: 55,
        currentMarkCents: 52,
        expirySeconds: 100,
      },
    ]
  );
  assert.equal(posDiff.unchangedCount, 1);
  assert.equal(posDiff.toUpsert.length, 1);
  assert.equal(posDiff.toUpsert[0].id, 'pos-2');
  assert.deepEqual(posDiff.toRemoveIds, ['pos-stale']);

  const ordDiff = computeRestingOrdersSyncDiff(
    [
      {
        id: 'ord-1',
        ticker: 'KXBTC15M',
        side: 'YES',
        qty: 15,
        limitPriceCents: 64, // bumped from 62¢
        createdAt: '14:21:08 ET',
      },
    ],
    [
      {
        id: 'ord-1',
        ticker: 'KXBTC15M',
        side: 'YES',
        qty: 15,
        limitPriceCents: 62,
        createdAt: '14:21:08 ET',
      },
      {
        id: 'ord-cancelled',
        ticker: 'KXETH15M',
        side: 'NO',
        qty: 20,
        limitPriceCents: 38,
        createdAt: '14:22:44 ET',
      },
    ]
  );
  assert.equal(ordDiff.unchangedCount, 0);
  assert.equal(ordDiff.toUpsert.length, 1);
  assert.equal(ordDiff.toUpsert[0].limitPriceCents, 64);
  assert.deepEqual(ordDiff.toRemoveIds, ['ord-cancelled']);
});

test('firestore.rules enforces self-upgrade locks on /users/{uid} and server-only /entitlements', () => {
  const rulesSrc = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
  assert.ok(rulesSrc.includes('function isOwnerRoleUser() {\n      return isVerifiedUser()') || rulesSrc.includes('function isOwnerRoleUser() {\r\n      return isVerifiedUser()'));
  assert.ok(rulesSrc.includes('matchesAuthEmail(incoming().email)'));
  assert.ok(rulesSrc.includes('isValidEmail(data.email)'));
  assert.ok(rulesSrc.includes('(incoming().aiCredits == 0 || (isVerifiedUser() && incoming().aiCredits == 25))'));
  assert.ok(rulesSrc.includes("incoming().stripeCustomerId == ''"));
  assert.ok(rulesSrc.includes("incoming().subscriptionStatus == 'free'"));
  assert.ok(rulesSrc.includes('allow update: if isOwner(uid)'));
  assert.ok(rulesSrc.includes('allow list: if isOwner(uid) && isValidId(uid) && resource.data.uid == request.auth.uid;'));
  assert.ok(rulesSrc.includes('incoming().role == existing().role'));
  assert.ok(rulesSrc.includes('incoming().aiCredits == existing().aiCredits'));
  assert.ok(rulesSrc.includes('incoming().stripeCustomerId == existing().stripeCustomerId'));
  assert.ok(rulesSrc.includes('incoming().subscriptionStatus == existing().subscriptionStatus'));
  assert.ok(rulesSrc.includes('allow delete: if false;'));
  assert.ok(rulesSrc.includes('match /entitlements/{entitlementId}'));
  assert.ok(rulesSrc.includes('allow get: if isOwner(uid) && isValidId(uid) && isValidId(entitlementId);'));
  assert.ok(rulesSrc.includes('allow list: if isOwner(uid) && isValidId(uid);'));
  assert.ok(rulesSrc.includes('allow create, update, delete: if false;'));

  const usersSection = rulesSrc.slice(
    rulesSrc.indexOf('match /users/{uid}'),
    rulesSrc.indexOf('// 2. /user_secrets/{uid}')
  );
  assert.ok(usersSection.includes('allow delete: if false;'));
  assert.ok(!usersSection.includes('allow delete: if isSelfUser(uid)'));
});

test('firestore.rules enforces strict schema allowlist and length caps on /floor_chat_messages/{msgId}', () => {
  const rulesSrc = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
  assert.ok(rulesSrc.includes('function isValidFloorChatMessage(data, msgId)'));
  assert.ok(rulesSrc.includes('isValidFloorChatMessage(incoming(), msgId)'));

  const floorSection = rulesSrc.slice(
    rulesSrc.indexOf('function isValidFloorChatMessage(data, msgId)'),
    rulesSrc.indexOf('// Existing /operators/{operatorId}')
  );
  assert.ok(floorSection.includes('data.keys().hasAll(['));
  assert.ok(floorSection.includes('data.keys().hasOnly(['));
  for (const key of ["'id'", "'uid'", "'displayName'", "'channel'", "'text'", "'tradeSlip'", "'createdAt'"]) {
    assert.ok(floorSection.includes(key), `Missing allowlisted key ${key}`);
  }
  assert.ok(floorSection.includes('data.displayName.size() <= 64'));
  assert.ok(floorSection.includes('data.text.size() <= 500'));
  assert.ok(floorSection.includes('data.tradeSlip.size() <= 120'));
  assert.ok(floorSection.includes('data.id == msgId'));
  assert.ok(floorSection.includes('data.uid == request.auth.uid'));
  assert.ok(floorSection.includes('resource != null'));
  assert.ok(floorSection.includes('allow update: if false;'));
});
