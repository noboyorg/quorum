import {
  Timestamp,
  Unsubscribe,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  FIRESTORE_BLUEPRINT_LIMITS,
  OperationType,
  auth,
  db,
  handleFirestoreError,
  isValidFirestoreId,
  upsertOperatorProfileInFirestore,
} from '../firebase/firebaseClient';
import {
  OpenPositionItem,
  RestingOrderItem,
  createInitialOpenPositions,
  createInitialRestingOrders,
} from '../simulation/engine';

export const TRADING_BOOK_STORAGE_KEYS = {
  OPEN_POSITIONS: 'krypt_persisted_open_positions_v1',
  RESTING_ORDERS: 'krypt_persisted_resting_orders_v1',
  LAST_SYNC_META: 'krypt_trading_book_sync_meta_v1',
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

export interface FirestoreOpenPositionPayload {
  operatorId: string;
  id: string;
  ticker: string;
  side: 'YES' | 'NO';
  qty: number;
  avgEntryCents: number;
  currentMarkCents: number;
  expirySeconds: number;
  status: 'open' | 'closed';
  createdAt?: Timestamp | string;
  updatedAt?: Timestamp | string;
}

export interface FirestoreRestingOrderPayload {
  operatorId: string;
  id: string;
  ticker: string;
  side: 'YES' | 'NO';
  qty: number;
  limitPriceCents: number;
  orderCreatedAt: string;
  status: 'resting' | 'filled' | 'cancelled';
  createdAt?: Timestamp | string;
  updatedAt?: Timestamp | string;
}

export interface TradingBookSyncDiff<T extends { id: string }> {
  toUpsert: T[];
  toRemoveIds: string[];
  unchangedCount: number;
}

export interface TradingBookSyncSummary {
  operatorId: string;
  positionsUpserted: number;
  positionsRemoved: number;
  ordersUpserted: number;
  ordersRemoved: number;
  syncedAtIso: string;
}

function sanitizeDocId(rawId: string, fallbackPrefix: string): string {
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
): Omit<FirestoreOpenPositionPayload, 'createdAt' | 'updatedAt'> {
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
): Omit<FirestoreRestingOrderPayload, 'createdAt' | 'updatedAt'> {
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

export function loadPersistedOpenPositions(
  fallback: () => OpenPositionItem[] = createInitialOpenPositions
): OpenPositionItem[] {
  if (typeof window === 'undefined' || !window.localStorage) {
    return fallback();
  }
  try {
    const raw = window.localStorage.getItem(TRADING_BOOK_STORAGE_KEYS.OPEN_POSITIONS);
    if (!raw) return fallback();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return fallback();
    return parsed.map((item, idx) =>
      firestoreRecordToOpenPositionItem(
        item as Record<string, unknown>,
        `pos-${idx + 1}`
      )
    );
  } catch {
    return fallback();
  }
}

export function savePersistedOpenPositions(
  positions: readonly OpenPositionItem[]
): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(
      TRADING_BOOK_STORAGE_KEYS.OPEN_POSITIONS,
      JSON.stringify(positions)
    );
  } catch {
    /* ignore storage quota errors */
  }
}

export function loadPersistedRestingOrders(
  fallback: () => RestingOrderItem[] = createInitialRestingOrders
): RestingOrderItem[] {
  if (typeof window === 'undefined' || !window.localStorage) {
    return fallback();
  }
  try {
    const raw = window.localStorage.getItem(TRADING_BOOK_STORAGE_KEYS.RESTING_ORDERS);
    if (!raw) return fallback();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return fallback();
    return parsed.map((item, idx) =>
      firestoreRecordToRestingOrderItem(
        item as Record<string, unknown>,
        `ord-${idx + 1}`
      )
    );
  } catch {
    return fallback();
  }
}

export function savePersistedRestingOrders(
  orders: readonly RestingOrderItem[]
): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(
      TRADING_BOOK_STORAGE_KEYS.RESTING_ORDERS,
      JSON.stringify(orders)
    );
  } catch {
    /* ignore storage quota errors */
  }
}

export async function upsertOpenPositionInFirestore(
  operatorId: string,
  item: OpenPositionItem,
  options?: {
    knownExists?: boolean;
    ensureOperatorProfile?: boolean;
  }
): Promise<void> {
  const clean = sanitizeOpenPositionForFirestore(operatorId, item, 'open');
  const path = `operators/${clean.operatorId}/openPositions/${clean.id}`;
  const ref = doc(db, 'operators', clean.operatorId, 'openPositions', clean.id);

  if (options?.ensureOperatorProfile !== false) {
    await upsertOperatorProfileInFirestore({
      uid: clean.operatorId,
      displayName: auth.currentUser?.displayName || 'QUORUM Operator',
      councilEnabled: true,
      autoTradeEnabled: true,
      whaleAlertsEnabled: true,
      slaTargetMs: 700,
      themeMode: 'dark',
    });
  }

  let existsAlready = Boolean(options?.knownExists);
  if (options?.knownExists === undefined) {
    try {
      const snap = await getDoc(ref);
      existsAlready = snap.exists();
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, path);
    }
  }

  if (!existsAlready) {
    try {
      await setDoc(ref, {
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  } else {
    try {
      await updateDoc(ref, {
        qty: clean.qty,
        avgEntryCents: clean.avgEntryCents,
        currentMarkCents: clean.currentMarkCents,
        expirySeconds: clean.expirySeconds,
        status: 'open',
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }
}

export async function removeOpenPositionFromFirestore(
  operatorId: string,
  positionId: string
): Promise<void> {
  const cleanOperatorId = sanitizeDocId(operatorId, 'op');
  const cleanId = sanitizeDocId(positionId, 'pos');
  const path = `operators/${cleanOperatorId}/openPositions/${cleanId}`;
  const ref = doc(db, 'operators', cleanOperatorId, 'openPositions', cleanId);

  try {
    await deleteDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function upsertRestingOrderInFirestore(
  operatorId: string,
  item: RestingOrderItem,
  options?: {
    knownExists?: boolean;
    ensureOperatorProfile?: boolean;
  }
): Promise<void> {
  const clean = sanitizeRestingOrderForFirestore(operatorId, item, 'resting');
  const path = `operators/${clean.operatorId}/restingOrders/${clean.id}`;
  const ref = doc(db, 'operators', clean.operatorId, 'restingOrders', clean.id);

  if (options?.ensureOperatorProfile !== false) {
    await upsertOperatorProfileInFirestore({
      uid: clean.operatorId,
      displayName: auth.currentUser?.displayName || 'QUORUM Operator',
      councilEnabled: true,
      autoTradeEnabled: true,
      whaleAlertsEnabled: true,
      slaTargetMs: 700,
      themeMode: 'dark',
    });
  }

  let existsAlready = Boolean(options?.knownExists);
  if (options?.knownExists === undefined) {
    try {
      const snap = await getDoc(ref);
      existsAlready = snap.exists();
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, path);
    }
  }

  if (!existsAlready) {
    try {
      await setDoc(ref, {
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  } else {
    try {
      await updateDoc(ref, {
        qty: clean.qty,
        limitPriceCents: clean.limitPriceCents,
        status: 'resting',
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }
}

export async function removeRestingOrderFromFirestore(
  operatorId: string,
  orderId: string
): Promise<void> {
  const cleanOperatorId = sanitizeDocId(operatorId, 'op');
  const cleanId = sanitizeDocId(orderId, 'ord');
  const path = `operators/${cleanOperatorId}/restingOrders/${cleanId}`;
  const ref = doc(db, 'operators', cleanOperatorId, 'restingOrders', cleanId);

  try {
    await deleteDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function syncTradingBookToFirestore(params: {
  operatorId: string;
  positions: readonly OpenPositionItem[];
  restingOrders: readonly RestingOrderItem[];
  displayName?: string;
  councilEnabled?: boolean;
  autoTradeEnabled?: boolean;
  whaleAlertsEnabled?: boolean;
  themeMode?: 'dark' | 'light';
}): Promise<TradingBookSyncSummary> {
  const { operatorId, positions, restingOrders } = params;
  const cleanOperatorId = sanitizeDocId(operatorId, 'op');

  // Ensure parent /operators/{operatorId} exists before syncing subcollections (Pillar 1 Master Gate)
  await upsertOperatorProfileInFirestore({
    uid: cleanOperatorId,
    displayName:
      params.displayName || auth.currentUser?.displayName || 'QUORUM Operator',
    councilEnabled: params.councilEnabled ?? true,
    autoTradeEnabled: params.autoTradeEnabled ?? true,
    whaleAlertsEnabled: params.whaleAlertsEnabled ?? true,
    slaTargetMs: 700,
    themeMode: params.themeMode ?? 'dark',
  });

  // Fetch existing cloud openPositions
  const posPath = `operators/${cleanOperatorId}/openPositions`;
  let existingCloudPositions: OpenPositionItem[] = [];
  const existingCloudPositionDocIds = new Set<string>();
  try {
    const posQuery = query(
      collection(db, 'operators', cleanOperatorId, 'openPositions'),
      where('operatorId', '==', cleanOperatorId),
      limit(50)
    );
    const snap = await getDocs(posQuery);
    for (const d of snap.docs) {
      existingCloudPositionDocIds.add(d.id);
    }
    existingCloudPositions = snap.docs
      .filter((d) => d.data().status !== 'closed')
      .map((d) => firestoreRecordToOpenPositionItem(d.data(), d.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, posPath);
  }

  // Fetch existing cloud restingOrders
  const ordPath = `operators/${cleanOperatorId}/restingOrders`;
  let existingCloudOrders: RestingOrderItem[] = [];
  const existingCloudOrderDocIds = new Set<string>();
  try {
    const ordQuery = query(
      collection(db, 'operators', cleanOperatorId, 'restingOrders'),
      where('operatorId', '==', cleanOperatorId),
      limit(50)
    );
    const snap = await getDocs(ordQuery);
    for (const d of snap.docs) {
      existingCloudOrderDocIds.add(d.id);
    }
    existingCloudOrders = snap.docs
      .filter((d) => d.data().status === 'resting')
      .map((d) => firestoreRecordToRestingOrderItem(d.data(), d.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, ordPath);
  }

  const posDiff = computeOpenPositionsSyncDiff(positions, existingCloudPositions);
  const ordDiff = computeRestingOrdersSyncDiff(
    restingOrders,
    existingCloudOrders
  );

  for (const pos of posDiff.toUpsert) {
    const cleanPosId = sanitizeDocId(pos.id, 'pos');
    await upsertOpenPositionInFirestore(cleanOperatorId, pos, {
      knownExists: existingCloudPositionDocIds.has(cleanPosId),
      ensureOperatorProfile: false,
    });
  }
  for (const removeId of posDiff.toRemoveIds) {
    await removeOpenPositionFromFirestore(cleanOperatorId, removeId);
  }

  for (const ord of ordDiff.toUpsert) {
    const cleanOrdId = sanitizeDocId(ord.id, 'ord');
    await upsertRestingOrderInFirestore(cleanOperatorId, ord, {
      knownExists: existingCloudOrderDocIds.has(cleanOrdId),
      ensureOperatorProfile: false,
    });
  }
  for (const removeId of ordDiff.toRemoveIds) {
    await removeRestingOrderFromFirestore(cleanOperatorId, removeId);
  }

  const summary: TradingBookSyncSummary = {
    operatorId: cleanOperatorId,
    positionsUpserted: posDiff.toUpsert.length,
    positionsRemoved: posDiff.toRemoveIds.length,
    ordersUpserted: ordDiff.toUpsert.length,
    ordersRemoved: ordDiff.toRemoveIds.length,
    syncedAtIso: new Date().toISOString(),
  };

  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(
        TRADING_BOOK_STORAGE_KEYS.LAST_SYNC_META,
        JSON.stringify(summary)
      );
    } catch {
      /* ignore storage errors */
    }
  }

  return summary;
}

export function subscribeToOpenPositionsInFirestore(
  operatorId: string,
  onPositions: (positions: OpenPositionItem[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const cleanOperatorId = sanitizeDocId(operatorId, 'op');
  const path = `operators/${cleanOperatorId}/openPositions`;
  const q = query(
    collection(db, 'operators', cleanOperatorId, 'openPositions'),
    where('operatorId', '==', cleanOperatorId),
    limit(50)
  );

  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .filter((d) => d.data().status !== 'closed')
        .map((d) => firestoreRecordToOpenPositionItem(d.data(), d.id));
      onPositions(items);
    },
    (error) => {
      if (onError && error instanceof Error) {
        onError(error);
      }
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeToRestingOrdersInFirestore(
  operatorId: string,
  onOrders: (orders: RestingOrderItem[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const cleanOperatorId = sanitizeDocId(operatorId, 'op');
  const path = `operators/${cleanOperatorId}/restingOrders`;
  const q = query(
    collection(db, 'operators', cleanOperatorId, 'restingOrders'),
    where('operatorId', '==', cleanOperatorId),
    limit(50)
  );

  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .filter((d) => d.data().status === 'resting')
        .map((d) => firestoreRecordToRestingOrderItem(d.data(), d.id));
      onOrders(items);
    },
    (error) => {
      if (onError && error instanceof Error) {
        onError(error);
      }
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}
