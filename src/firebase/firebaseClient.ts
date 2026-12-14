import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  User,
  createUserWithEmailAndPassword,
  deleteUser,
  getAuth,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
import {
  Timestamp,
  Unsubscribe,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

// Initialize Firebase SDK with provisioned configuration
const app = initializeApp(firebaseConfig);
export const db = getFirestoreInstance();
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();

import { getFirestore } from 'firebase/firestore';
function getFirestoreInstance() {
  return getFirestore(app, firebaseConfig.firestoreDatabaseId);
}

// Blueprint constants synchronized verbatim with firebase-blueprint.json & firestore.rules
export const FIRESTORE_BLUEPRINT_LIMITS = {
  ID_MAX_LENGTH: 128,
  ID_REGEX: /^[a-zA-Z0-9_\-]+$/,
  DISPLAY_NAME_MIN_LENGTH: 1,
  DISPLAY_NAME_MAX_LENGTH: 64,
  SNAPSHOT_LABEL_MIN_LENGTH: 1,
  SNAPSHOT_LABEL_MAX_LENGTH: 80,
  SLA_MIN_MS: 250,
  SLA_MAX_MS: 2500,
  BALANCE_MIN_USD: -1000000,
  BALANCE_MAX_USD: 10000000,
  WIN_RATE_MIN_PCT: 0,
  WIN_RATE_MAX_PCT: 100,
  ALLOWED_THEMES: ['dark', 'light'] as const,
  ALLOWED_SNAPSHOT_STATUSES: ['active', 'pinned', 'archived'] as const,
} as const;

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// Validate connection to Firestore on application boot
let connectionTested = false;
export async function testFirestoreConnection(): Promise<boolean> {
  if (connectionTested) return true;
  connectionTested = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
      return false;
    }
    // Permission denied on /test/connection confirms online connectivity with default-deny rules
    return true;
  }
}

if (typeof window !== 'undefined') {
  void testFirestoreConnection();
}

export interface OperatorProfileRecord {
  uid: string;
  displayName: string;
  councilEnabled: boolean;
  autoTradeEnabled: boolean;
  whaleAlertsEnabled: boolean;
  slaTargetMs: number;
  themeMode: 'dark' | 'light';
  createdAt?: Timestamp | string;
  updatedAt?: Timestamp | string;
}

export interface PortfolioSnapshotRecord {
  id: string;
  operatorId: string;
  label: string;
  balance: number;
  sessionPnl: number;
  winRatePct: number;
  councilEnabled: boolean;
  autoTradeEnabled: boolean;
  status: 'active' | 'pinned' | 'archived';
  createdAt?: Timestamp | string;
  updatedAt?: Timestamp | string;
}

export function isValidFirestoreId(id: unknown): id is string {
  return (
    typeof id === 'string' &&
    id.length >= 1 &&
    id.length <= FIRESTORE_BLUEPRINT_LIMITS.ID_MAX_LENGTH &&
    FIRESTORE_BLUEPRINT_LIMITS.ID_REGEX.test(id)
  );
}

export function sanitizeOperatorProfileInput(input: {
  uid: string;
  displayName: string;
  councilEnabled: boolean;
  autoTradeEnabled: boolean;
  whaleAlertsEnabled: boolean;
  slaTargetMs: number;
  themeMode: 'dark' | 'light';
}): Omit<OperatorProfileRecord, 'createdAt' | 'updatedAt'> {
  const cleanUid = input.uid.trim().slice(0, FIRESTORE_BLUEPRINT_LIMITS.ID_MAX_LENGTH);
  const rawName = (input.displayName || 'KRYPT Operator').trim();
  const cleanName =
    rawName.slice(0, FIRESTORE_BLUEPRINT_LIMITS.DISPLAY_NAME_MAX_LENGTH) || 'KRYPT Operator';
  const clampedSla = Math.max(
    FIRESTORE_BLUEPRINT_LIMITS.SLA_MIN_MS,
    Math.min(FIRESTORE_BLUEPRINT_LIMITS.SLA_MAX_MS, Math.round(Number(input.slaTargetMs) || 700))
  );
  const cleanTheme: 'dark' | 'light' = input.themeMode === 'light' ? 'light' : 'dark';

  return {
    uid: cleanUid,
    displayName: cleanName,
    councilEnabled: Boolean(input.councilEnabled),
    autoTradeEnabled: Boolean(input.autoTradeEnabled),
    whaleAlertsEnabled: Boolean(input.whaleAlertsEnabled),
    slaTargetMs: clampedSla,
    themeMode: cleanTheme,
  };
}

export function sanitizePortfolioSnapshotInput(input: {
  operatorId: string;
  label: string;
  balance: number;
  sessionPnl: number;
  winRatePct: number;
  councilEnabled: boolean;
  autoTradeEnabled: boolean;
  status?: 'active' | 'pinned' | 'archived';
}): Omit<PortfolioSnapshotRecord, 'id' | 'createdAt' | 'updatedAt'> {
  const cleanOperatorId = input.operatorId
    .trim()
    .slice(0, FIRESTORE_BLUEPRINT_LIMITS.ID_MAX_LENGTH);
  const rawLabel = (input.label || 'Kalshi Live Snapshot').trim();
  const cleanLabel =
    rawLabel.slice(0, FIRESTORE_BLUEPRINT_LIMITS.SNAPSHOT_LABEL_MAX_LENGTH) ||
    'Kalshi Live Snapshot';
  const clampNum = (v: number, min: number, max: number) =>
    Number(Math.max(min, Math.min(max, Number.isFinite(v) ? v : 0)).toFixed(2));
  const status =
    input.status === 'pinned' || input.status === 'archived' ? input.status : 'active';

  return {
    operatorId: cleanOperatorId,
    label: cleanLabel,
    balance: clampNum(
      input.balance,
      FIRESTORE_BLUEPRINT_LIMITS.BALANCE_MIN_USD,
      FIRESTORE_BLUEPRINT_LIMITS.BALANCE_MAX_USD
    ),
    sessionPnl: clampNum(
      input.sessionPnl,
      FIRESTORE_BLUEPRINT_LIMITS.BALANCE_MIN_USD,
      FIRESTORE_BLUEPRINT_LIMITS.BALANCE_MAX_USD
    ),
    winRatePct: clampNum(
      input.winRatePct,
      FIRESTORE_BLUEPRINT_LIMITS.WIN_RATE_MIN_PCT,
      FIRESTORE_BLUEPRINT_LIMITS.WIN_RATE_MAX_PCT
    ),
    councilEnabled: Boolean(input.councilEnabled),
    autoTradeEnabled: Boolean(input.autoTradeEnabled),
    status,
  };
}

export async function signInWithGooglePopup(): Promise<User> {
  const credential = await signInWithPopup(auth, googleProvider);
  return credential.user;
}

export async function signUpWithEmailPassword(input: {
  email: string;
  password: string;
  displayName?: string;
}): Promise<User> {
  const cred = await createUserWithEmailAndPassword(
    auth,
    input.email.trim(),
    input.password
  );
  if (input.displayName && input.displayName.trim()) {
    try {
      await updateProfile(cred.user, {
        displayName: input.displayName.trim().slice(0, 64),
      });
    } catch {
      // ignore profile update error
    }
  }
  return cred.user;
}

export async function signInWithEmailPassword(input: {
  email: string;
  password: string;
}): Promise<User> {
  const cred = await signInWithEmailAndPassword(
    auth,
    input.email.trim(),
    input.password
  );
  return cred.user;
}

export async function deleteCurrentFirebaseUser(): Promise<void> {
  if (auth.currentUser) {
    await deleteUser(auth.currentUser);
  }
}

export async function signOutFirebaseUser(): Promise<void> {
  await signOut(auth);
}

export async function sendFirebasePasswordResetEmail(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email.trim());
}

export function subscribeToFirebaseAuth(callback: (user: User | null) => void): Unsubscribe {
  return onAuthStateChanged(auth, callback);
}

export async function upsertOperatorProfileInFirestore(input: {
  uid: string;
  displayName: string;
  councilEnabled: boolean;
  autoTradeEnabled: boolean;
  whaleAlertsEnabled: boolean;
  slaTargetMs: number;
  themeMode: 'dark' | 'light';
}): Promise<void> {
  const clean = sanitizeOperatorProfileInput(input);
  if (!isValidFirestoreId(clean.uid)) {
    throw new Error('Invalid operator UID format');
  }
  const path = `operators/${clean.uid}`;
  const ref = doc(db, 'operators', clean.uid);

  let existsAlready = false;
  try {
    const snap = await getDoc(ref);
    existsAlready = snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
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
        displayName: clean.displayName,
        councilEnabled: clean.councilEnabled,
        autoTradeEnabled: clean.autoTradeEnabled,
        whaleAlertsEnabled: clean.whaleAlertsEnabled,
        slaTargetMs: clean.slaTargetMs,
        themeMode: clean.themeMode,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }
}

export async function savePortfolioSnapshotToFirestore(input: {
  operatorId: string;
  label: string;
  balance: number;
  sessionPnl: number;
  winRatePct: number;
  councilEnabled: boolean;
  autoTradeEnabled: boolean;
  displayName?: string;
  whaleAlertsEnabled?: boolean;
  slaTargetMs?: number;
  themeMode?: 'dark' | 'light';
}): Promise<string> {
  // Ensure parent /operators/{operatorId} exists first (Pillar 1 Master Gate)
  await upsertOperatorProfileInFirestore({
    uid: input.operatorId,
    displayName: input.displayName || auth.currentUser?.displayName || 'KRYPT Operator',
    councilEnabled: input.councilEnabled,
    autoTradeEnabled: input.autoTradeEnabled,
    whaleAlertsEnabled: input.whaleAlertsEnabled ?? true,
    slaTargetMs: input.slaTargetMs ?? 700,
    themeMode: input.themeMode ?? 'dark',
  });

  const clean = sanitizePortfolioSnapshotInput({
    ...input,
    status: 'active',
  });
  const snapshotId = `snap_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `operators/${clean.operatorId}/snapshots/${snapshotId}`;
  const ref = doc(db, 'operators', clean.operatorId, 'snapshots', snapshotId);

  try {
    await setDoc(ref, {
      ...clean,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return snapshotId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updatePortfolioSnapshotStatusInFirestore(
  operatorId: string,
  snapshotId: string,
  nextStatus: 'active' | 'pinned' | 'archived'
): Promise<void> {
  if (!isValidFirestoreId(operatorId) || !isValidFirestoreId(snapshotId)) {
    throw new Error('Invalid document ID');
  }
  const path = `operators/${operatorId}/snapshots/${snapshotId}`;
  const ref = doc(db, 'operators', operatorId, 'snapshots', snapshotId);
  try {
    await updateDoc(ref, {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deletePortfolioSnapshotFromFirestore(
  operatorId: string,
  snapshotId: string
): Promise<void> {
  if (!isValidFirestoreId(operatorId) || !isValidFirestoreId(snapshotId)) {
    throw new Error('Invalid document ID');
  }
  const path = `operators/${operatorId}/snapshots/${snapshotId}`;
  const ref = doc(db, 'operators', operatorId, 'snapshots', snapshotId);
  try {
    await deleteDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeToOperatorSnapshots(
  operatorId: string,
  onData: (snapshots: PortfolioSnapshotRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `operators/${operatorId}/snapshots`;
  const q = query(
    collection(db, 'operators', operatorId, 'snapshots'),
    where('operatorId', '==', operatorId),
    limit(20)
  );

  const toMillis = (ts: unknown): number => {
    if (!ts) return 0;
    if (typeof ts === 'object' && ts !== null && 'toMillis' in ts && typeof (ts as Timestamp).toMillis === 'function') {
      return (ts as Timestamp).toMillis();
    }
    const parsed = Date.parse(String(ts));
    return Number.isFinite(parsed) ? parsed : 0;
  };

  return onSnapshot(
    q,
    (snap) => {
      const items: PortfolioSnapshotRecord[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            operatorId: String(data.operatorId || operatorId),
            label: String(data.label || 'Snapshot'),
            balance: Number(data.balance || 0),
            sessionPnl: Number(data.sessionPnl || 0),
            winRatePct: Number(data.winRatePct || 0),
            councilEnabled: Boolean(data.councilEnabled),
            autoTradeEnabled: Boolean(data.autoTradeEnabled),
            status:
              data.status === 'pinned' || data.status === 'archived'
                ? data.status
                : 'active',
            createdAt: data.createdAt,
            updatedAt: data.updatedAt,
          };
        })
        .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
      onData(items);
    },
    (error) => {
      const errInfo: FirestoreErrorInfo = {
        error: error instanceof Error ? error.message : String(error),
        authInfo: {
          userId: auth.currentUser?.uid,
          email: auth.currentUser?.email,
          emailVerified: auth.currentUser?.emailVerified,
          isAnonymous: auth.currentUser?.isAnonymous,
          tenantId: auth.currentUser?.tenantId,
          providerInfo:
            auth.currentUser?.providerData?.map((provider) => ({
              providerId: provider.providerId,
              email: provider.email,
            })) || [],
        },
        operationType: OperationType.LIST,
        path,
      };
      console.error('Firestore Error: ', JSON.stringify(errInfo));
      if (onError) {
        onError(error instanceof Error ? error : new Error(String(error)));
      }
    }
  );
}

// ===========================================================================
// 4 CORE FIRESTORE COLLECTIONS (users, user_secrets, bot_config, manual_orders)
// ===========================================================================
export type FirestoreUserRole = 'owner' | 'explorer' | 'pro' | 'autopilot' | 'lifetime';

export interface FirestoreUserAccountRecord {
  uid: string;
  email: string;
  displayName: string;
  role: FirestoreUserRole;
  aiCredits: number;
  stripeCustomerId?: string;
  subscriptionStatus: 'free' | 'active' | 'canceled' | 'lifetime';
  ageVerified18Plus: boolean;
  termsAccepted: boolean;
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
  createdAt?: Timestamp | string;
  updatedAt?: Timestamp | string;
}

export interface FirestoreUserSecretsRecord {
  uid: string;
  kalshiKeyIdMasked: string;
  kalshiPemEncrypted: string;
  generalAiKeyEncrypted: string;
  anthropicKeyEncrypted?: string;
  deepseekKeyEncrypted?: string;
  openaiKeyEncrypted?: string;
  discordWebhookUrl?: string;
  updatedAt?: Timestamp | string;
}

export interface FirestoreBotRuntimeConfigRecord {
  council_enabled: boolean;
  auto_trade_enabled: boolean;
  auto_take_profit_82c: boolean;
  price_band_25_68: boolean;
  stop_floor_dollars: number;
  updated_at?: Timestamp | string;
}

export interface FirestoreManualOrderRecord {
  id: string;
  uid: string;
  market: string;
  leg: 'yes' | 'no';
  limit_price_cents: number;
  count: 1;
  status: 'queued' | 'executed' | 'canceled' | 'rejected';
  createdAt?: Timestamp | string;
}

const DEFAULT_OWNER_EMAIL = 'nasivemm@gmail.com';

export async function ensureUserAccountInFirestore(input: {
  uid: string;
  email: string;
  displayName?: string;
  ownerEmailOverride?: string;
  utm?: {
    utm_source?: string;
    utm_medium?: string;
    utm_campaign?: string;
  };
}): Promise<FirestoreUserAccountRecord> {
  const cleanUid = input.uid.trim().slice(0, FIRESTORE_BLUEPRINT_LIMITS.ID_MAX_LENGTH);
  const cleanEmail = (input.email || 'trader@quorum.app').trim().toLowerCase().slice(0, 128);
  const ownerEmail = (input.ownerEmailOverride || DEFAULT_OWNER_EMAIL).trim().toLowerCase();
  const isOwner = cleanEmail === ownerEmail || cleanEmail === 'owner@quorum.app';
  const role: FirestoreUserRole = isOwner ? 'owner' : 'explorer';
  const aiCredits = isOwner ? 999999 : 25;
  const subscriptionStatus = isOwner ? 'active' : 'free';
  const cleanName = (
    input.displayName ||
    cleanEmail.split('@')[0] ||
    'QUORUM Operator'
  )
    .trim()
    .slice(0, FIRESTORE_BLUEPRINT_LIMITS.DISPLAY_NAME_MAX_LENGTH);

  const utmSource = (input.utm?.utm_source || '').slice(0, 64);
  const utmMedium = (input.utm?.utm_medium || '').slice(0, 64);
  const utmCampaign = (input.utm?.utm_campaign || '').slice(0, 64);

  const ref = doc(db, 'users', cleanUid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data();
      return {
        uid: cleanUid,
        email: String(data.email || cleanEmail),
        displayName: String(data.displayName || cleanName),
        role: (data.role as FirestoreUserRole) || role,
        aiCredits: typeof data.aiCredits === 'number' ? data.aiCredits : aiCredits,
        stripeCustomerId: data.stripeCustomerId ? String(data.stripeCustomerId) : undefined,
        subscriptionStatus:
          (data.subscriptionStatus as FirestoreUserAccountRecord['subscriptionStatus']) ||
          subscriptionStatus,
        ageVerified18Plus: true,
        termsAccepted: true,
        utm_source: data.utmSource ? String(data.utmSource) : undefined,
        utm_medium: data.utmMedium ? String(data.utmMedium) : undefined,
        utm_campaign: data.utmCampaign ? String(data.utmCampaign) : undefined,
        createdAt: data.createdAt,
        updatedAt: data.updatedAt,
      };
    }

    const payload: Record<string, unknown> = {
      uid: cleanUid,
      email: cleanEmail,
      displayName: cleanName,
      role,
      aiCredits,
      stripeCustomerId: '',
      subscriptionStatus,
      utmSource,
      utmMedium,
      utmCampaign,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(ref, payload);
    return {
      uid: cleanUid,
      email: cleanEmail,
      displayName: cleanName,
      role,
      aiCredits,
      subscriptionStatus,
      ageVerified18Plus: true,
      termsAccepted: true,
      utm_source: utmSource || undefined,
      utm_medium: utmMedium || undefined,
      utm_campaign: utmCampaign || undefined,
    };
  } catch {
    return {
      uid: cleanUid,
      email: cleanEmail,
      displayName: cleanName,
      role,
      aiCredits,
      subscriptionStatus,
      ageVerified18Plus: true,
      termsAccepted: true,
    };
  }
}

export function subscribeToUserAccount(
  uid: string,
  onData: (account: FirestoreUserAccountRecord | null) => void
): Unsubscribe {
  if (!isValidFirestoreId(uid)) {
    return () => {};
  }
  const ref = doc(db, 'users', uid);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const d = snap.data();
      onData({
        uid,
        email: String(d.email || ''),
        displayName: String(d.displayName || 'Trader'),
        role: (d.role as FirestoreUserRole) || 'explorer',
        aiCredits: typeof d.aiCredits === 'number' ? d.aiCredits : 25,
        stripeCustomerId: d.stripeCustomerId ? String(d.stripeCustomerId) : undefined,
        subscriptionStatus:
          (d.subscriptionStatus as FirestoreUserAccountRecord['subscriptionStatus']) ||
          'free',
        ageVerified18Plus: Boolean(d.ageVerified18Plus ?? true),
        termsAccepted: Boolean(d.termsAccepted ?? true),
        createdAt: d.createdAt,
        updatedAt: d.updatedAt,
      });
    },
    () => {
      // ignore permission/offline errors in preview
    }
  );
}

export async function upsertUserSecretVaultInFirestore(input: {
  uid: string;
  kalshiKeyIdMasked: string;
  kalshiPemEncrypted: string;
  generalAiKeyEncrypted: string;
  anthropicKeyEncrypted?: string;
  deepseekKeyEncrypted?: string;
  openaiKeyEncrypted?: string;
  discordWebhookUrl?: string;
}): Promise<void> {
  if (!isValidFirestoreId(input.uid)) return;
  const ref = doc(db, 'user_secrets', input.uid);
  const payload: Record<string, unknown> = {
    uid: input.uid,
    kalshiKeyIdMasked: (input.kalshiKeyIdMasked || 'Unconfigured').slice(0, 64),
    encryptedKalshiPem: (input.kalshiPemEncrypted || 'server-aes256gcm').slice(0, 4096),
    generalAiKeyMasked: (input.generalAiKeyEncrypted || 'server-aes256gcm').slice(0, 64),
    anthropicKeyMasked: (input.anthropicKeyEncrypted || '').slice(0, 64),
    deepseekKeyMasked: (input.deepseekKeyEncrypted || '').slice(0, 64),
    openaiKeyMasked: (input.openaiKeyEncrypted || '').slice(0, 64),
    discordWebhookUrl: (input.discordWebhookUrl || '').slice(0, 256),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(ref, payload);
  } catch {
    // ignore if unauthenticated in preview
  }
}

export function subscribeToUserSecretVault(
  uid: string,
  onData: (vault: FirestoreUserSecretsRecord | null) => void
): Unsubscribe {
  if (!isValidFirestoreId(uid)) return () => {};
  const ref = doc(db, 'user_secrets', uid);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const d = snap.data();
      onData({
        uid,
        kalshiKeyIdMasked: String(d.kalshiKeyIdMasked || 'Unconfigured'),
        kalshiPemEncrypted: String(d.encryptedKalshiPem || d.kalshiPemEncrypted || ''),
        generalAiKeyEncrypted: String(d.generalAiKeyMasked || d.generalAiKeyEncrypted || ''),
        anthropicKeyEncrypted: d.anthropicKeyMasked || d.anthropicKeyEncrypted
          ? String(d.anthropicKeyMasked || d.anthropicKeyEncrypted)
          : undefined,
        deepseekKeyEncrypted: d.deepseekKeyMasked || d.deepseekKeyEncrypted
          ? String(d.deepseekKeyMasked || d.deepseekKeyEncrypted)
          : undefined,
        openaiKeyEncrypted: d.openaiKeyMasked || d.openaiKeyEncrypted
          ? String(d.openaiKeyMasked || d.openaiKeyEncrypted)
          : undefined,
        discordWebhookUrl: d.discordWebhookUrl
          ? String(d.discordWebhookUrl)
          : undefined,
        updatedAt: d.updatedAt,
      });
    },
    () => {}
  );
}

export async function syncBotRuntimeConfigToFirestore(input: {
  council_enabled: boolean;
  auto_trade_enabled: boolean;
  auto_take_profit_82c: boolean;
  price_band_25_68: boolean;
  stop_floor_dollars: number;
}): Promise<void> {
  if (!auth.currentUser) return;
  const ref = doc(db, 'bot_config', 'runtime_flags');
  try {
    await setDoc(ref, {
      council_enabled: Boolean(input.council_enabled),
      auto_trade_enabled: Boolean(input.auto_trade_enabled),
      auto_take_profit_82c: Boolean(input.auto_take_profit_82c),
      price_band_25_68: Boolean(input.price_band_25_68),
      stop_floor_dollars: Math.max(
        0,
        Math.min(10000, Number(input.stop_floor_dollars) || 0.5)
      ),
      updated_at: new Date().toISOString(),
    });
  } catch {
    // ignore if non-owner user
  }
}

export function subscribeToBotRuntimeConfig(
  onData: (cfg: FirestoreBotRuntimeConfigRecord) => void
): Unsubscribe {
  const ref = doc(db, 'bot_config', 'runtime_flags');
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) return;
      const d = snap.data();
      onData({
        council_enabled: Boolean(d.council_enabled ?? true),
        auto_trade_enabled: Boolean(d.auto_trade_enabled ?? true),
        auto_take_profit_82c: Boolean(d.auto_take_profit_82c ?? true),
        price_band_25_68: Boolean(d.price_band_25_68 ?? true),
        stop_floor_dollars:
          typeof d.stop_floor_dollars === 'number' ? d.stop_floor_dollars : 0.5,
        updated_at: d.updated_at,
      });
    },
    () => {}
  );
}

export async function logManualOrderToFirestore(input: {
  uid: string;
  market: string;
  leg: 'yes' | 'no';
  limit_price_cents: number;
  status?: 'queued' | 'executed' | 'canceled' | 'rejected';
}): Promise<string> {
  const orderId = `ord_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  if (!auth.currentUser || !isValidFirestoreId(input.uid)) {
    return orderId;
  }
  const ref = doc(db, 'manual_orders', orderId);
  try {
    await setDoc(ref, {
      id: orderId,
      uid: input.uid.slice(0, 128),
      market: input.market.trim().slice(0, 64),
      leg: input.leg === 'no' ? 'no' : 'yes',
      limit_price_cents: Math.max(
        1,
        Math.min(99, Math.round(Number(input.limit_price_cents) || 50))
      ),
      count: 1,
      status: input.status || 'queued',
      createdAt: serverTimestamp(),
    });
  } catch {
    // ignore if offline
  }
  return orderId;
}

export async function clearUserSecretVaultInFirestore(uid: string): Promise<void> {
  if (!isValidFirestoreId(uid)) return;
  try {
    await deleteDoc(doc(db, 'user_secrets', uid));
  } catch {
    try {
      await upsertUserSecretVaultInFirestore({
        uid,
        kalshiKeyIdMasked: 'Unconfigured',
        kalshiPemEncrypted: '',
        generalAiKeyEncrypted: '',
        anthropicKeyEncrypted: '',
        deepseekKeyEncrypted: '',
        openaiKeyEncrypted: '',
        discordWebhookUrl: '',
      });
    } catch {
      // ignore if offline or unauthenticated
    }
  }
}

export async function deleteUserAccountAndVaultFromFirestore(uid: string): Promise<void> {
  if (!isValidFirestoreId(uid)) return;
  try {
    await deleteDoc(doc(db, 'user_secrets', uid));
  } catch {
    // ignore
  }
  try {
    await deleteDoc(doc(db, 'users', uid));
  } catch {
    // ignore
  }
}

// ===========================================================================
// 5. LIVE TRADER FLOOR CHAT (/live_chat_messages/{msgId})
// 100% real authenticated traders in Live Mode — zero seeded/simulated messages.
// ===========================================================================
export interface FirestoreLiveChatMessageRecord {
  id: string;
  uid: string;
  displayName: string;
  channel: 'ALL' | 'BTC' | 'ETH' | 'SOL' | 'DOGE' | 'XRP';
  text: string;
  tradeSlip: string;
  createdAtMs: number;
}

export function subscribeToLiveFloorMessages(
  onData: (messages: FirestoreLiveChatMessageRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'live_chat_messages';
  const q = query(
    collection(db, path),
    orderBy('createdAt', 'desc'),
    limit(60)
  );

  const toMillis = (ts: unknown): number => {
    if (!ts) return Date.now();
    if (
      typeof ts === 'object' &&
      ts !== null &&
      'toMillis' in ts &&
      typeof (ts as Timestamp).toMillis === 'function'
    ) {
      return (ts as Timestamp).toMillis();
    }
    const parsed = Date.parse(String(ts));
    return Number.isFinite(parsed) ? parsed : Date.now();
  };

  return onSnapshot(
    q,
    (snap) => {
      const items: FirestoreLiveChatMessageRecord[] = snap.docs
        .map((d) => {
          const data = d.data();
          const rawChannel = String(data.channel || 'ALL').toUpperCase();
          const channel =
            rawChannel === 'BTC' ||
            rawChannel === 'ETH' ||
            rawChannel === 'SOL' ||
            rawChannel === 'DOGE' ||
            rawChannel === 'XRP'
              ? rawChannel
              : 'ALL';
          return {
            id: d.id,
            uid: String(data.uid || ''),
            displayName: String(data.displayName || 'Trader').slice(0, 64),
            channel: channel as FirestoreLiveChatMessageRecord['channel'],
            text: String(data.text || '').slice(0, 280),
            tradeSlip: String(data.tradeSlip || '').slice(0, 120),
            createdAtMs: toMillis(data.createdAt),
          };
        })
        .reverse(); // Display oldest-to-newest in chat stream
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError) {
          onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    }
  );
}

export async function postLiveFloorMessageToFirestore(input: {
  displayName: string;
  channel: 'ALL' | 'BTC' | 'ETH' | 'SOL' | 'DOGE' | 'XRP';
  text: string;
  tradeSlip?: string;
}): Promise<string> {
  const currentUser = auth.currentUser;
  if (!currentUser || !isValidFirestoreId(currentUser.uid)) {
    throw new Error('Sign in with Firebase Auth to post on the Live Floor.');
  }
  const msgId = `msg_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
  const path = `live_chat_messages/${msgId}`;
  const cleanName =
    (input.displayName || currentUser.displayName || currentUser.email?.split('@')[0] || 'Trader')
      .trim()
      .slice(0, 64) || 'Trader';
  const cleanText = String(input.text || '').trim().slice(0, 280);
  if (!cleanText) {
    throw new Error('Message text is required.');
  }
  const cleanSlip = String(input.tradeSlip || '').trim().slice(0, 120);

  try {
    await setDoc(doc(db, 'live_chat_messages', msgId), {
      id: msgId,
      uid: currentUser.uid,
      displayName: cleanName,
      channel: input.channel,
      text: cleanText,
      tradeSlip: cleanSlip,
      createdAt: serverTimestamp(),
    });
    return msgId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteLiveFloorMessageFromFirestore(msgId: string): Promise<void> {
  if (!isValidFirestoreId(msgId)) {
    throw new Error('Invalid message ID.');
  }
  const path = `live_chat_messages/${msgId}`;
  try {
    await deleteDoc(doc(db, 'live_chat_messages', msgId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}


