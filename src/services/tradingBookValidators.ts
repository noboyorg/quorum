import type { OpenPositionItem, RestingOrderItem } from '../simulation/engine';
import { FIRESTORE_BLUEPRINT_LIMITS, isValidFirestoreId } from '../firebase/firestoreValidators';

export const TRADING_BOOK_STORAGE_KEYS = {
  OPEN_POSITIONS: 'quorum_persisted_open_positions_v1',
  RESTING_ORDERS: 'quorum_persisted_resting_orders_v1',
  LAST_SYNC_META: 'quorum_trading_book_sync_meta_v1',
} as const;

export const TRADING_BOOK_BLUEPRINT_LIMITS = {
  ID_MAX_LENGTH: FIRESTORE_BLUEPRINT_LIMITS.ID_MAX_LENGTH,
  ID_REGEX: FIRESTORE_BLUEPRINT_LIMITS.ID_REGEX,
  TICKER_MIN_LENGTH: 2,
  TICKER_MAX_LENGTH: 64,
  TICKER_REGEX: /^[A-Z0-9_\-]+$/,
  QTY_MIN: 1,
  QTY_MAX: 10000,
  PRICE_CENTS_MIN: 1,
  PRICE_CENTS_MAX: 99,
  EXPIRY_SECONDS_MIN: 0,
  EXPIRY_SECONDS_MAX: 86400,
  ORDER_CREATED_AT_MAX_LENGTH: 32,
} as const;

export interface TradingBookSyncDiff<T extends { id: string }> {
  toUpsert: T[];
  toRemoveIds: string[];
  unchangedCount: number;
}

export interface SanitizedOpenPositionPayload {
  operatorId: string;
  id: string;
  ticker: string;
  side: 'YES' | 'NO';
  qty: number;
  avgEntryCents: number;
  currentMarkCents: number;
  expirySeconds: number;
  status: 'open' | 'closed';
}

export interface SanitizedRestingOrderPayload {
  operatorId: string;
  id: string;
  ticker: string;
  side: 'YES' | 'NO';
  qty: number;
  limitPriceCents: number;
  orderCreatedAt: string;
  status: 'resting' | 'filled' | 'cancelled';
}

export function sanitizeDocId(rawId: string, fallbackPrefix: string): string {
  const cleaned = String(rawId || '')
    .trim()
    .replace(/[^a-zA-Z0-9_\-]/g, '-')
    .slice(0, TRADING_BOOK_BLUEPRINT_LIMITS.ID_MAX_LENGTH);
  if (cleaned.length >= 1 && isValidFirestoreId(cleaned)) {
    return cleaned;
  }
  return `${fallbackPrefix}-${Date.now()}`;
}

function sanitizeTicker(rawTicker: string): string {
  const cleaned = String(rawTicker || 'KXBTC15M')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_\-]/g, '-')
    .slice(0, TRADING_BOOK_BLUEPRINT_LIMITS.TICKER_MAX_LENGTH);
  return cleaned.length >= TRADING_BOOK_BLUEPRINT_LIMITS.TICKER_MIN_LENGTH
    ? cleaned
    : 'KXBTC15M';
}

function clampInt(val: number, min: number, max: number, fallback: number): number {
  const num = Number.isFinite(val) ? Math.round(val) : fallback;
  return Math.max(min, Math.min(max, num));
}

export function sanitizeOpenPositionForFirestore(
  operatorId: string,
  item: OpenPositionItem,
  status: 'open' | 'closed' = 'open'
): SanitizedOpenPositionPayload {
  const cleanOperatorId = sanitizeDocId(operatorId, 'op');
  const cleanId = sanitizeDocId(item.id, 'pos');
  const cleanTicker = sanitizeTicker(item.ticker);
  const cleanSide: 'YES' | 'NO' = item.side === 'NO' ? 'NO' : 'YES';
  const cleanQty = clampInt(
    item.qty,
    TRADING_BOOK_BLUEPRINT_LIMITS.QTY_MIN,
    TRADING_BOOK_BLUEPRINT_LIMITS.QTY_MAX,
    1
  );
  const cleanAvgEntry = clampInt(
    item.avgEntryCents,
    TRADING_BOOK_BLUEPRINT_LIMITS.PRICE_CENTS_MIN,
    TRADING_BOOK_BLUEPRINT_LIMITS.PRICE_CENTS_MAX,
    50
  );
  const cleanMark = clampInt(
    item.currentMarkCents,
    TRADING_BOOK_BLUEPRINT_LIMITS.PRICE_CENTS_MIN,
    TRADING_BOOK_BLUEPRINT_LIMITS.PRICE_CENTS_MAX,
    cleanAvgEntry
  );
  const cleanExpiry = clampInt(
    item.expirySeconds,
    TRADING_BOOK_BLUEPRINT_LIMITS.EXPIRY_SECONDS_MIN,
    TRADING_BOOK_BLUEPRINT_LIMITS.EXPIRY_SECONDS_MAX,
    300
  );

  return {
    operatorId: cleanOperatorId,
    id: cleanId,
    ticker: cleanTicker,
    side: cleanSide,
    qty: cleanQty,
    avgEntryCents: cleanAvgEntry,
    currentMarkCents: cleanMark,
    expirySeconds: cleanExpiry,
    status: status === 'closed' ? 'closed' : 'open',
  };
}

export function sanitizeRestingOrderForFirestore(
  operatorId: string,
  item: RestingOrderItem,
  status: 'resting' | 'filled' | 'cancelled' = 'resting'
): SanitizedRestingOrderPayload {
  const cleanOperatorId = sanitizeDocId(operatorId, 'op');
  const cleanId = sanitizeDocId(item.id, 'ord');
  const cleanTicker = sanitizeTicker(item.ticker);
  const cleanSide: 'YES' | 'NO' = item.side === 'NO' ? 'NO' : 'YES';
  const cleanQty = clampInt(
    item.qty,
    TRADING_BOOK_BLUEPRINT_LIMITS.QTY_MIN,
    TRADING_BOOK_BLUEPRINT_LIMITS.QTY_MAX,
    1
  );
  const cleanLimit = clampInt(
    item.limitPriceCents,
    TRADING_BOOK_BLUEPRINT_LIMITS.PRICE_CENTS_MIN,
    TRADING_BOOK_BLUEPRINT_LIMITS.PRICE_CENTS_MAX,
    50
  );
  const rawCreated = String(item.createdAt || 'LIVE ET').trim();
  const cleanOrderCreatedAt =
    rawCreated.slice(0, TRADING_BOOK_BLUEPRINT_LIMITS.ORDER_CREATED_AT_MAX_LENGTH) ||
    'LIVE ET';

  return {
    operatorId: cleanOperatorId,
    id: cleanId,
    ticker: cleanTicker,
    side: cleanSide,
    qty: cleanQty,
    limitPriceCents: cleanLimit,
    orderCreatedAt: cleanOrderCreatedAt,
    status:
      status === 'filled' || status === 'cancelled' ? status : 'resting',
  };
}

export function firestoreRecordToOpenPositionItem(
  data: Record<string, unknown>,
  fallbackId: string
): OpenPositionItem {
  const id = sanitizeDocId(String(data.id || fallbackId), 'pos');
  const ticker = sanitizeTicker(String(data.ticker || 'KXBTC15M'));
  const side: 'YES' | 'NO' = data.side === 'NO' ? 'NO' : 'YES';
  const qty = clampInt(Number(data.qty), 1, 10000, 1);
  const avgEntryCents = clampInt(Number(data.avgEntryCents), 1, 99, 50);
  const currentMarkCents = clampInt(
    Number(data.currentMarkCents),
    1,
    99,
    avgEntryCents
  );
  const expirySeconds = clampInt(Number(data.expirySeconds), 0, 86400, 300);
  const unrealizedPnlUsd = Number(
    ((qty * (currentMarkCents - avgEntryCents)) / 100).toFixed(2)
  );

  return {
    id,
    ticker,
    side,
    qty,
    avgEntryCents,
    currentMarkCents,
    expirySeconds,
    unrealizedPnlUsd,
  };
}

export function firestoreRecordToRestingOrderItem(
  data: Record<string, unknown>,
  fallbackId: string
): RestingOrderItem {
  const id = sanitizeDocId(String(data.id || fallbackId), 'ord');
  const ticker = sanitizeTicker(String(data.ticker || 'KXBTC15M'));
  const side: 'YES' | 'NO' = data.side === 'NO' ? 'NO' : 'YES';
  const qty = clampInt(Number(data.qty), 1, 10000, 1);
  const limitPriceCents = clampInt(Number(data.limitPriceCents), 1, 99, 50);
  const createdAt =
    String(data.orderCreatedAt || data.createdAt || 'LIVE ET')
      .trim()
      .slice(0, 32) || 'LIVE ET';

  return {
    id,
    ticker,
    side,
    qty,
    limitPriceCents,
    createdAt,
  };
}

export function computeOpenPositionsSyncDiff(
  localPositions: readonly OpenPositionItem[],
  cloudPositions: readonly OpenPositionItem[]
): TradingBookSyncDiff<OpenPositionItem> {
  const cloudById = new Map<string, OpenPositionItem>();
  for (const pos of cloudPositions) {
    cloudById.set(pos.id, pos);
  }

  const localIds = new Set<string>();
  const toUpsert: OpenPositionItem[] = [];
  let unchangedCount = 0;

  for (const local of localPositions) {
    localIds.add(local.id);
    const existing = cloudById.get(local.id);
    if (
      existing &&
      existing.ticker === local.ticker &&
      existing.side === local.side &&
      existing.qty === local.qty &&
      existing.avgEntryCents === local.avgEntryCents &&
      existing.currentMarkCents === local.currentMarkCents &&
      existing.expirySeconds === local.expirySeconds
    ) {
      unchangedCount += 1;
    } else {
      toUpsert.push(local);
    }
  }

  const toRemoveIds: string[] = [];
  for (const cloud of cloudPositions) {
    if (!localIds.has(cloud.id)) {
      toRemoveIds.push(cloud.id);
    }
  }

  return { toUpsert, toRemoveIds, unchangedCount };
}

export function computeRestingOrdersSyncDiff(
  localOrders: readonly RestingOrderItem[],
  cloudOrders: readonly RestingOrderItem[]
): TradingBookSyncDiff<RestingOrderItem> {
  const cloudById = new Map<string, RestingOrderItem>();
  for (const ord of cloudOrders) {
    cloudById.set(ord.id, ord);
  }

  const localIds = new Set<string>();
  const toUpsert: RestingOrderItem[] = [];
  let unchangedCount = 0;

  for (const local of localOrders) {
    localIds.add(local.id);
    const existing = cloudById.get(local.id);
    if (
      existing &&
      existing.ticker === local.ticker &&
      existing.side === local.side &&
      existing.qty === local.qty &&
      existing.limitPriceCents === local.limitPriceCents &&
      existing.createdAt === local.createdAt
    ) {
      unchangedCount += 1;
    } else {
      toUpsert.push(local);
    }
  }

  const toRemoveIds: string[] = [];
  for (const cloud of cloudOrders) {
    if (!localIds.has(cloud.id)) {
      toRemoveIds.push(cloud.id);
    }
  }

  return { toUpsert, toRemoveIds, unchangedCount };
}
