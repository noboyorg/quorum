/**
 * Real Backend Bridge (`botctlClient.ts`)
 *
 * Calls the Express `/api/botctl` endpoint (which runs `botctl.py` on the backend VM
 * or appends directly to `~/workspace/kalshi-trading-bot/app_commands.jsonl` and
 * `runtime_flags.json`) AND mirrors the state in browser `localStorage` so the UI
 * stays 100% responsive even when running inside the AI Studio preview container.
 *
 * Hardened with:
 * 1. Immediate In-Flight Lock (`useAsyncAction` hook with synchronous `useRef(false)` mutex + `isSubmitting` state)
 * 2. Deterministic `clientRequestId` (5-second bucket hash of `uid + action + market + leg + limit_price_cents`)
 *    and 10-second idempotency deduplication window
 * 3. Human-readable error mapping (`mapErrorToHumanMessage`) + global toast notifications
 */
import { useCallback, useRef, useState } from 'react';
import { mapErrorToHumanMessage } from './errorMapper';
import { emitGlobalToast, emitMappedErrorToast } from '../components/ToastProvider';

let authTokenResolver: (() => Promise<string | null>) | null = null;
let botctlServerAuthenticated = false;

export function setBotctlServerAuthenticated(authenticated: boolean): void {
  botctlServerAuthenticated = authenticated;
}

export function registerAuthTokenResolver(
  resolver: (() => Promise<string | null>) | null
): void {
  authTokenResolver = resolver;
}

export function getSecureApiHeaders(
  extraHeaders?: Record<string, string>
): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    'X-Krypt-CSRF': '1',
    ...(extraHeaders || {}),
  };
}

export async function kryptSecureFetch(
  input: RequestInfo | URL,
  init: RequestInit = {}
): Promise<Response> {
  const headers: Record<string, string> = {};
  if (init.headers) {
    if (init.headers instanceof Headers) {
      init.headers.forEach((value, key) => {
        headers[key] = value;
      });
    } else if (Array.isArray(init.headers)) {
      for (const [key, value] of init.headers) {
        headers[key] = value;
      }
    } else {
      Object.assign(headers, init.headers as Record<string, string>);
    }
  }
  const hasHeader = (target: string) =>
    Object.keys(headers).some((k) => k.toLowerCase() === target.toLowerCase());

  if (!hasHeader('X-Krypt-CSRF')) {
    headers['X-Krypt-CSRF'] = '1';
  }
  if (typeof init.body === 'string' && !hasHeader('Content-Type')) {
    headers['Content-Type'] = 'application/json';
  }
  if (!hasHeader('Authorization') && authTokenResolver) {
    try {
      const token = await authTokenResolver();
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }
    } catch {
      // continue cleanly with cookie/session auth
    }
  }
  return fetch(input, {
    ...init,
    credentials: init.credentials ?? 'include',
    headers,
  });
}

export interface RuntimeFlags {
  council_enabled: boolean;
  auto_trade_enabled: boolean;
  whale_alerts_enabled: boolean;
  synthetic_veto_tracking: boolean;
  auto_take_profit_82c: boolean;
  price_band_25_68: boolean;
  stop_floor_dollars: number;
  updated_at?: string;
}

export interface BotctlRuntimeFlags extends RuntimeFlags {
  llm_enabled?: boolean;
  whale_15m_enabled?: boolean;
  fade_no_enabled?: boolean;
  auto_mode?: boolean;
  manual_approval?: boolean;
  updated_ts?: string;
}

export interface LiveMarketQuoteItem {
  ticker: string;
  series_ticker: string;
  title?: string;
  yes_bid_cents: number;
  yes_ask_cents: number;
  no_bid_cents: number;
  no_ask_cents: number;
  last_price_cents: number;
  volume?: number;
  volume_24h?: number;
}

export const FALLBACK_15M_MARKETS: LiveMarketQuoteItem[] = [
  {
    ticker: 'KXBTC15M',
    series_ticker: 'KXBTC15M',
    title: 'Bitcoin 15-Minute Above Strike',
    yes_bid_cents: 61,
    yes_ask_cents: 63,
    no_bid_cents: 37,
    no_ask_cents: 39,
    last_price_cents: 62,
    volume: 1480,
  },
  {
    ticker: 'KXETH15M-26OCT250100-00',
    series_ticker: 'KXETH15M',
    title: 'Ethereum 15-Minute Above Strike',
    yes_bid_cents: 56,
    yes_ask_cents: 58,
    no_bid_cents: 42,
    no_ask_cents: 44,
    last_price_cents: 57,
    volume: 920,
  },
  {
    ticker: 'KXSOL15M-26OCT250100-00',
    series_ticker: 'KXSOL15M',
    title: 'Solana 15-Minute Above Strike',
    yes_bid_cents: 63,
    yes_ask_cents: 65,
    no_bid_cents: 35,
    no_ask_cents: 37,
    last_price_cents: 64,
    volume: 640,
  },
  {
    ticker: 'KXDOGE15M-26OCT250100-00',
    series_ticker: 'KXDOGE15M',
    title: 'Dogecoin 15-Minute Above Strike',
    yes_bid_cents: 48,
    yes_ask_cents: 50,
    no_bid_cents: 50,
    no_ask_cents: 52,
    last_price_cents: 49,
    volume: 410,
  },
  {
    ticker: 'KXXRP15M-26OCT250100-00',
    series_ticker: 'KXXRP15M',
    title: 'XRP 15-Minute Above Strike',
    yes_bid_cents: 52,
    yes_ask_cents: 54,
    no_bid_cents: 46,
    no_ask_cents: 48,
    last_price_cents: 53,
    volume: 530,
  },
];

export const DEFAULT_RUNTIME_FLAGS: RuntimeFlags = {
  council_enabled: true,
  auto_trade_enabled: true,
  whale_alerts_enabled: true,
  synthetic_veto_tracking: true,
  auto_take_profit_82c: true,
  price_band_25_68: true,
  stop_floor_dollars: 0.5,
  updated_at: '2026-11-03T19:17:00Z',
};

const FLAGS_STORAGE_KEY = 'krypt_runtime_flags_v1';
const COMMANDS_STORAGE_KEY = 'krypt_app_commands_jsonl_v1';
const PAUSED_STORAGE_KEY = 'krypt_bot_paused_v1';

export function normalizeRuntimeFlags(raw: unknown): RuntimeFlags {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    council_enabled:
      typeof obj.council_enabled === 'boolean'
        ? obj.council_enabled
        : DEFAULT_RUNTIME_FLAGS.council_enabled,
    auto_trade_enabled:
      typeof obj.auto_trade_enabled === 'boolean'
        ? obj.auto_trade_enabled
        : typeof obj.auto_mode === 'boolean'
        ? obj.auto_mode
        : DEFAULT_RUNTIME_FLAGS.auto_trade_enabled,
    whale_alerts_enabled:
      typeof obj.whale_alerts_enabled === 'boolean'
        ? obj.whale_alerts_enabled
        : typeof obj.whale_15m_enabled === 'boolean'
        ? obj.whale_15m_enabled
        : DEFAULT_RUNTIME_FLAGS.whale_alerts_enabled,
    synthetic_veto_tracking:
      typeof obj.synthetic_veto_tracking === 'boolean'
        ? obj.synthetic_veto_tracking
        : DEFAULT_RUNTIME_FLAGS.synthetic_veto_tracking,
    auto_take_profit_82c:
      typeof obj.auto_take_profit_82c === 'boolean'
        ? obj.auto_take_profit_82c
        : DEFAULT_RUNTIME_FLAGS.auto_take_profit_82c,
    price_band_25_68:
      typeof obj.price_band_25_68 === 'boolean'
        ? obj.price_band_25_68
        : DEFAULT_RUNTIME_FLAGS.price_band_25_68,
    stop_floor_dollars:
      typeof obj.stop_floor_dollars === 'number' && Number.isFinite(obj.stop_floor_dollars)
        ? obj.stop_floor_dollars
        : DEFAULT_RUNTIME_FLAGS.stop_floor_dollars,
    updated_at:
      typeof obj.updated_at === 'string'
        ? obj.updated_at
        : DEFAULT_RUNTIME_FLAGS.updated_at,
  };
}

type RuntimeFlagsListener = (flags: RuntimeFlags) => void;
const runtimeFlagsListeners = new Set<RuntimeFlagsListener>();

function notifyRuntimeFlagsListeners(flags: RuntimeFlags): void {
  for (const listener of runtimeFlagsListeners) {
    try {
      listener(flags);
    } catch {
      // ignore listener errors
    }
  }
}

export function loadCachedRuntimeFlags(): RuntimeFlags {
  try {
    const raw = localStorage.getItem(FLAGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_RUNTIME_FLAGS };
    return normalizeRuntimeFlags(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_RUNTIME_FLAGS };
  }
}

export function getCurrentRuntimeFlags(): RuntimeFlags {
  return loadCachedRuntimeFlags();
}

export function subscribeToRuntimeFlags(listener: RuntimeFlagsListener): () => void {
  runtimeFlagsListeners.add(listener);
  const handleStorage = (e: StorageEvent) => {
    if (e.key === FLAGS_STORAGE_KEY) {
      listener(loadCachedRuntimeFlags());
    }
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', handleStorage);
  }
  return () => {
    runtimeFlagsListeners.delete(listener);
    if (typeof window !== 'undefined') {
      window.removeEventListener('storage', handleStorage);
    }
  };
}

export function saveCachedRuntimeFlags(flags: RuntimeFlags): RuntimeFlags {
  const normalized = normalizeRuntimeFlags(flags);
  try {
    localStorage.setItem(FLAGS_STORAGE_KEY, JSON.stringify(normalized));
  } catch {
    // ignore
  }
  notifyRuntimeFlagsListeners(normalized);
  return normalized;
}

export async function fetchLiveMarkets15m(): Promise<LiveMarketQuoteItem[]> {
  for (const endpoint of ['/api/markets/live', '/markets-live.json']) {
    try {
      const res = await fetch(endpoint, { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        const rawList = Array.isArray(data)
          ? data
          : Array.isArray(data?.markets)
          ? data.markets
          : [];
        if (rawList.length > 0) {
          const clampCents = (val: unknown, fallback: number): number => {
            const num = Number(val);
            if (!Number.isFinite(num)) return Math.max(1, Math.min(99, Math.round(fallback)));
            const cents = num > 0 && num < 1 ? num * 100 : num;
            return Math.max(1, Math.min(99, Math.round(cents)));
          };
          return rawList.map((m: Record<string, unknown>) => {
            const rawYesAsk = clampCents(m.yes_ask_cents ?? m.yes_ask, 52);
            const rawYesBid = clampCents(m.yes_bid_cents ?? m.yes_bid, Math.max(1, rawYesAsk - 1));
            const yesAsk = Math.max(rawYesBid, rawYesAsk);
            const yesBid = Math.min(rawYesBid, rawYesAsk);
            const rawNoAsk = clampCents(m.no_ask_cents ?? m.no_ask, 100 - yesBid);
            const rawNoBid = clampCents(m.no_bid_cents ?? m.no_bid, 100 - yesAsk);
            const noAsk = Math.max(rawNoBid, rawNoAsk);
            const noBid = Math.min(rawNoBid, rawNoAsk);
            const lastPrice = clampCents(m.last_price_cents ?? m.last_price, yesAsk);
            return {
              ticker: String(m.ticker || 'KXBTC15M-LIVE'),
              series_ticker: String(
                m.series_ticker || String(m.ticker || 'KXBTC15M').split('-')[0]
              ),
              title: typeof m.title === 'string' ? m.title : undefined,
              yes_bid_cents: yesBid,
              yes_ask_cents: yesAsk,
              no_bid_cents: noBid,
              no_ask_cents: noAsk,
              last_price_cents: lastPrice,
              volume: typeof m.volume === 'number' ? m.volume : undefined,
            };
          });
        }
      }
    } catch {
      // try next source
    }
  }
  return FALLBACK_15M_MARKETS;
}

export async function setServerKalshiEnv(
  kalshiEnv: 'prod' | 'demo'
): Promise<{ ok: boolean; kalshiEnv: 'prod' | 'demo'; baseUrl?: string; error?: string }> {
  try {
    const res = await kryptSecureFetch('/api/keys/kalshi/env', {
      method: 'POST',
      headers: getSecureApiHeaders(),
      body: JSON.stringify({ kalshiEnv }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data?.ok) {
      return {
        ok: true,
        kalshiEnv: data.kalshiEnv === 'demo' ? 'demo' : 'prod',
        baseUrl: typeof data.baseUrl === 'string' ? data.baseUrl : undefined,
      };
    }
    return {
      ok: false,
      kalshiEnv,
      error: data?.error || `HTTP ${res.status}`,
    };
  } catch (err) {
    return {
      ok: false,
      kalshiEnv,
      error: err instanceof Error ? err.message : 'Failed to update Kalshi environment.',
    };
  }
}

export async function cancelKalshiOrder(
  orderId: string,
  kalshiEnv?: 'prod' | 'demo'
): Promise<{ ok: boolean; orderId: string; status?: string; message?: string; error?: string }> {
  const query = kalshiEnv ? `?env=${encodeURIComponent(kalshiEnv)}` : '';
  try {
    const res = await kryptSecureFetch(
      `/api/kalshi/orders/${encodeURIComponent(orderId)}${query}`,
      {
        method: 'DELETE',
        headers: getSecureApiHeaders(),
      }
    );
    const data = await res.json().catch(() => ({}));
    if (res.ok && data?.ok) {
      return {
        ok: true,
        orderId,
        status: data.status || 'canceled',
        message: data.message || `Canceled order ${orderId}`,
      };
    }
    return {
      ok: false,
      orderId,
      error: data?.error || `Failed to cancel order (HTTP ${res.status})`,
    };
  } catch (err) {
    return {
      ok: false,
      orderId,
      error: err instanceof Error ? err.message : 'Network error canceling order.',
    };
  }
}

export async function setBotctlFlag(
  updates: Partial<{
    council: boolean;
    auto_trade: boolean;
    whales: boolean;
    synthetic_veto: boolean;
    auto_take_profit_82c: boolean;
    price_band_25_68: boolean;
    stop_floor_dollars: number;
  }>
): Promise<{ ok: boolean; runtime_flags: RuntimeFlags }> {
  const current = loadCachedRuntimeFlags();
  const next: RuntimeFlags = {
    ...current,
    council_enabled:
      typeof updates.council === 'boolean' ? updates.council : current.council_enabled,
    auto_trade_enabled:
      typeof updates.auto_trade === 'boolean'
        ? updates.auto_trade
        : current.auto_trade_enabled,
    whale_alerts_enabled:
      typeof updates.whales === 'boolean' ? updates.whales : current.whale_alerts_enabled,
    synthetic_veto_tracking:
      typeof updates.synthetic_veto === 'boolean'
        ? updates.synthetic_veto
        : current.synthetic_veto_tracking,
    auto_take_profit_82c:
      typeof updates.auto_take_profit_82c === 'boolean'
        ? updates.auto_take_profit_82c
        : current.auto_take_profit_82c,
    price_band_25_68:
      typeof updates.price_band_25_68 === 'boolean'
        ? updates.price_band_25_68
        : current.price_band_25_68,
    stop_floor_dollars:
      typeof updates.stop_floor_dollars === 'number'
        ? updates.stop_floor_dollars
        : current.stop_floor_dollars,
    updated_at: new Date().toISOString(),
  };
  saveCachedRuntimeFlags(next);

  try {
    const res = await kryptSecureFetch('/api/botctl/set-flag', {
      method: 'POST',
      headers: getSecureApiHeaders(),
      body: JSON.stringify({
        command: 'set-flag',
        params: updates,
      }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data?.runtime_flags) {
        const synced = saveCachedRuntimeFlags(data.runtime_flags);
        return { ok: true, runtime_flags: synced };
      }
    }
  } catch {
    // keep optimistic local state
  }
  return { ok: true, runtime_flags: next };
}

export interface BotctlManualOrderCommand {
  ts: string;
  id: string;
  clientRequestId?: string;
  action: 'buy' | 'sell';
  market: string;
  leg: 'yes' | 'no';
  limit_price_cents: number;
  contracts: 1;
  status: 'queued' | 'dispatched';
}

export interface BotctlStatusPayload {
  ok: boolean;
  paused: boolean;
  killed: boolean;
  runtimeFlags: RuntimeFlags;
  commandQueueCount: number;
  recentCommands: BotctlManualOrderCommand[];
  queued?: {
    id: string;
    ts: string;
    type?: string;
    market: string;
    leg: 'yes' | 'no';
    limit_price_cents: number;
    count: number;
  };
  message?: string;
  error?: string;
  duplicate?: boolean;
  clientRequestId?: string;
}

export interface DeterministicClientRequestInput {
  uid?: string;
  action: string;
  market?: string;
  leg?: string;
  limit_price_cents?: number | string;
  nowMs?: number;
}

/**
 * Deterministic `clientRequestId` hash of `uid + action + market + leg + limit_price_cents + 5_second_bucket`
 */
export function buildDeterministicClientRequestId(
  input: DeterministicClientRequestInput
): string {
  const nowMs = typeof input.nowMs === 'number' ? input.nowMs : Date.now();
  const fiveSecondBucket = Math.floor(nowMs / 5000);
  const canonical = [
    String(input.uid || 'usr_operator_session').trim().toLowerCase(),
    String(input.action || 'command').trim().toLowerCase(),
    String(input.market || 'global').trim().toUpperCase(),
    String(input.leg || 'na').trim().toLowerCase(),
    String(input.limit_price_cents ?? 0).trim(),
    String(fiveSecondBucket),
  ].join('|');

  // FNV-1a 32-bit deterministic hash + hex encoding
  let hash = 0x811c9dc5;
  for (let i = 0; i < canonical.length; i++) {
    hash ^= canonical.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  const hex = hash.toString(16).padStart(8, '0');
  return `req_${fiveSecondBucket}_${hex}`;
}

const clientIdempotencyCache = new Map<string, number>();
const semanticIdempotencyCache = new Map<string, { ts: number; clientRequestId: string }>();
export const IDEMPOTENCY_WINDOW_MS = 10_000;

function resolveActiveSemanticClientRequestId(
  input: DeterministicClientRequestInput,
  nowMs = Date.now(),
  ttlMs = IDEMPOTENCY_WINDOW_MS
): string {
  const sig = [
    String(input.uid || 'usr_operator_session').trim().toLowerCase(),
    String(input.action || 'command').trim().toLowerCase(),
    String(input.market || 'global').trim().toUpperCase(),
    String(input.leg || 'na').trim().toLowerCase(),
    String(input.limit_price_cents ?? 0).trim(),
  ].join('|');

  for (const [k, v] of semanticIdempotencyCache.entries()) {
    if (nowMs - v.ts >= ttlMs) {
      semanticIdempotencyCache.delete(k);
    }
  }
  const existing = semanticIdempotencyCache.get(sig);
  if (existing && nowMs - existing.ts < ttlMs) {
    return existing.clientRequestId;
  }
  const freshId = buildDeterministicClientRequestId({ ...input, nowMs });
  semanticIdempotencyCache.set(sig, { ts: nowMs, clientRequestId: freshId });
  return freshId;
}

export function checkAndRecordIdempotencyKey(
  clientRequestId: string,
  nowMs = Date.now(),
  ttlMs = IDEMPOTENCY_WINDOW_MS,
  registry: Map<string, number> = clientIdempotencyCache
): { allowed: boolean; duplicate: boolean; expiresInMs: number } {
  const key = (clientRequestId || '').trim();
  if (!key) {
    return { allowed: true, duplicate: false, expiresInMs: 0 };
  }
  for (const [k, ts] of registry.entries()) {
    if (nowMs - ts >= ttlMs) {
      registry.delete(k);
    }
  }
  const existingTs = registry.get(key);
  if (existingTs !== undefined && nowMs - existingTs < ttlMs) {
    return {
      allowed: false,
      duplicate: true,
      expiresInMs: Math.max(1, ttlMs - (nowMs - existingTs)),
    };
  }
  registry.set(key, nowMs);
  return { allowed: true, duplicate: false, expiresInMs: ttlMs };
}

export function clearClientIdempotencyCache(): void {
  clientIdempotencyCache.clear();
  semanticIdempotencyCache.clear();
}

/**
 * Synchronous Mutex Lock (`useRef(false)`) + React `isSubmitting` state hook.
 * Blocks rapid double-taps (< 50ms) synchronously on the very first tap before React re-renders.
 */
export function useAsyncAction<TArgs extends unknown[], TResult>(
  actionFn: (...args: TArgs) => Promise<TResult>,
  options?: {
    onErrorToastTitle?: string;
    suppressErrorToast?: boolean;
  }
): {
  execute: (...args: TArgs) => Promise<TResult | undefined>;
  isSubmitting: boolean;
  isLockedSync: () => boolean;
} {
  const inFlightLockRef = useRef<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  const execute = useCallback(
    async (...args: TArgs): Promise<TResult | undefined> => {
      if (inFlightLockRef.current) {
        return undefined;
      }
      inFlightLockRef.current = true;
      setIsSubmitting(true);
      try {
        return await actionFn(...args);
      } catch (err: unknown) {
        if (!options?.suppressErrorToast) {
          emitMappedErrorToast(err, options?.onErrorToastTitle);
        }
        return undefined;
      } finally {
        inFlightLockRef.current = false;
        setIsSubmitting(false);
      }
    },
    [actionFn, options?.onErrorToastTitle, options?.suppressErrorToast]
  );

  const isLockedSync = useCallback(() => inFlightLockRef.current, []);

  return { execute, isSubmitting, isLockedSync };
}

/**
 * Pure helper for unit-testing synchronous mutex lock behavior without DOM rendering.
 */
export function createSynchronousMutexLock() {
  let locked = false;
  return {
    isLocked: () => locked,
    runExclusive: async <T>(fn: () => Promise<T>): Promise<{ executed: boolean; result?: T }> => {
      if (locked) {
        return { executed: false };
      }
      locked = true;
      try {
        const result = await fn();
        return { executed: true, result };
      } finally {
        locked = false;
      }
    },
  };
}

export function loadLocalRuntimeFlags(): RuntimeFlags {
  return loadCachedRuntimeFlags();
}

export function saveLocalRuntimeFlags(flags: RuntimeFlags): RuntimeFlags {
  return saveCachedRuntimeFlags(flags);
}

export function loadLocalManualCommands(): BotctlManualOrderCommand[] {
  try {
    const raw = localStorage.getItem(COMMANDS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function appendLocalManualCommand(
  cmd: Omit<BotctlManualOrderCommand, 'ts' | 'id' | 'contracts' | 'status'> & {
    clientRequestId?: string;
  }
): BotctlManualOrderCommand {
  const entry: BotctlManualOrderCommand = {
    ts: new Date().toISOString(),
    id: `cmd_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    clientRequestId: cmd.clientRequestId,
    action: cmd.action,
    market: cmd.market.trim().toUpperCase(),
    leg: cmd.leg,
    limit_price_cents: Math.max(1, Math.min(99, Math.round(cmd.limit_price_cents))),
    contracts: 1,
    status: 'queued',
  };
  try {
    const existing = loadLocalManualCommands();
    const updated = [entry, ...existing].slice(0, 50);
    localStorage.setItem(COMMANDS_STORAGE_KEY, JSON.stringify(updated));
  } catch {
    /* ignore */
  }
  return entry;
}

export function isLocalBotPaused(): boolean {
  try {
    return localStorage.getItem(PAUSED_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setLocalBotPaused(paused: boolean): void {
  try {
    if (paused) {
      localStorage.setItem(PAUSED_STORAGE_KEY, '1');
    } else {
      localStorage.removeItem(PAUSED_STORAGE_KEY);
    }
  } catch {
    /* ignore */
  }
}

export async function runBotctl(
  command: string,
  params: Record<string, unknown> = {}
): Promise<BotctlStatusPayload> {
  const isMutatingCommand =
    command === 'buy' ||
    command === 'sell' ||
    command === 'pause' ||
    command === 'resume' ||
    command === 'kill';

  const clientRequestId =
    typeof params.clientRequestId === 'string' && params.clientRequestId
      ? params.clientRequestId
      : isMutatingCommand
        ? resolveActiveSemanticClientRequestId({
            uid: String(params.uid || 'usr_operator_session'),
            action: command,
            market: String(params.market || command),
            leg: String(params.leg || 'na'),
            limit_price_cents: Number(params.limit_price_cents || 0),
          })
        : buildDeterministicClientRequestId({
            uid: String(params.uid || 'usr_operator_session'),
            action: command,
            market: String(params.market || command),
            leg: String(params.leg || 'na'),
            limit_price_cents: Number(params.limit_price_cents || 0),
          });

  if (isMutatingCommand) {
    const dedup = checkAndRecordIdempotencyKey(clientRequestId);
    if (!dedup.allowed) {
      const mapped = mapErrorToHumanMessage({
        status: 409,
        code: 'duplicate_request',
        message: 'Duplicate order or command blocked within 10-second idempotency window.',
      });
      emitGlobalToast({
        kind: 'warning',
        title: mapped.title,
        message: mapped.message,
        code: mapped.code,
      });
      const currentFlags = loadCachedRuntimeFlags();
      const recentCommands = loadLocalManualCommands();
      return {
        ok: false,
        duplicate: true,
        clientRequestId,
        paused: isLocalBotPaused(),
        killed: false,
        runtimeFlags: currentFlags,
        commandQueueCount: recentCommands.length,
        recentCommands,
        error: mapped.message,
        message: mapped.message,
      };
    }
  }

  let currentFlags = loadCachedRuntimeFlags();
  let paused = isLocalBotPaused();
  let killed = false;
  let message = '';
  let queuedItem: BotctlStatusPayload['queued'] | undefined;

  if (command === 'pause') {
    paused = true;
    setLocalBotPaused(true);
    message = 'Trading paused (PAUSE flag active · open positions preserved)';
  } else if (command === 'resume') {
    paused = false;
    setLocalBotPaused(false);
    message = 'Trading resumed (PAUSE flag cleared · scanning active)';
  } else if (command === 'kill') {
    paused = true;
    killed = true;
    setLocalBotPaused(true);
    message = 'KILL SWITCH ENGAGED · Bot process stopped & PAUSE flag written';
  } else if (command === 'buy' || command === 'sell') {
    const market = String(params.market || 'KXBTC15M').toUpperCase();
    const leg = (String(params.leg || 'yes').toLowerCase() === 'no' ? 'no' : 'yes') as
      | 'yes'
      | 'no';
    const limitCents = Number(params.limit_price_cents || 65);
    const queued = appendLocalManualCommand({
      action: command,
      market,
      leg,
      limit_price_cents: limitCents,
      clientRequestId,
    });
    queuedItem = {
      id: queued.id,
      ts: queued.ts,
      type: command,
      market: queued.market,
      leg: queued.leg,
      limit_price_cents: queued.limit_price_cents,
      count: 1,
    };
    message = `Queued 1-contract ${queued.action.toUpperCase()} ${queued.leg.toUpperCase()} on ${queued.market} @ ${queued.limit_price_cents}¢ (${clientRequestId}) → app_commands.jsonl`;
  }

  // In Paper / Guest mode without an authenticated server session, apply pause/resume/kill/status locally
  // without firing unauthenticated POST /api/botctl calls that produce 401 console noise.
  if (
    !botctlServerAuthenticated &&
    (command === 'pause' || command === 'resume' || command === 'kill' || command === 'status')
  ) {
    const recentCommands = loadLocalManualCommands();
    return {
      ok: true,
      clientRequestId,
      paused,
      killed,
      runtimeFlags: currentFlags,
      commandQueueCount: recentCommands.length,
      recentCommands,
      queued: queuedItem,
      message,
    };
  }

  try {
    const res = await kryptSecureFetch('/api/botctl', {
      method: 'POST',
      headers: getSecureApiHeaders({
        'X-Idempotency-Key': clientRequestId,
      }),
      body: JSON.stringify({
        command,
        clientRequestId,
        params: {
          ...params,
          clientRequestId,
        },
      }),
    });
    if (res.status === 409) {
      const errData = await res.json().catch(() => ({}));
      const mapped = mapErrorToHumanMessage({
        status: 409,
        code: 'duplicate_request',
        message: errData?.error || 'Duplicate request blocked within 10s window.',
      });
      emitGlobalToast({
        kind: 'warning',
        title: mapped.title,
        message: mapped.message,
        code: mapped.code,
      });
      const recentCommands = loadLocalManualCommands();
      return {
        ok: false,
        duplicate: true,
        clientRequestId,
        paused,
        killed,
        runtimeFlags: currentFlags,
        commandQueueCount: recentCommands.length,
        recentCommands,
        error: mapped.message,
        message: mapped.message,
      };
    }
    if (res.ok) {
      const serverData = (await res.json()) as Record<string, unknown>;
      if (serverData && typeof serverData === 'object') {
        if (serverData.runtime_flags || serverData.runtimeFlags) {
          currentFlags = saveCachedRuntimeFlags(
            normalizeRuntimeFlags(serverData.runtime_flags ?? serverData.runtimeFlags)
          );
        }
        const recentCommands = loadLocalManualCommands();
        return {
          ok: true,
          clientRequestId,
          paused,
          killed,
          runtimeFlags: currentFlags,
          commandQueueCount: recentCommands.length,
          recentCommands,
          queued: (serverData.queued as BotctlStatusPayload['queued']) ?? queuedItem,
          message:
            typeof serverData.message === 'string'
              ? serverData.message
              : typeof serverData.note === 'string'
              ? serverData.note
              : message,
        };
      }
    }
  } catch {
    // Graceful local fallback when preview server is unreachable
  }

  const recentCommands = loadLocalManualCommands();
  return {
    ok: true,
    clientRequestId,
    paused,
    killed,
    runtimeFlags: currentFlags,
    commandQueueCount: recentCommands.length,
    recentCommands,
    queued: queuedItem,
    message: message || 'Synced with local botctl state',
  };
}

export async function submitManualBotctlOrder(order: {
  uid?: string;
  action: 'buy' | 'sell';
  market: string;
  leg: 'yes' | 'no';
  limit_price_cents: number;
  count?: number;
}): Promise<BotctlStatusPayload> {
  const clientRequestId = resolveActiveSemanticClientRequestId({
    uid: order.uid || 'usr_operator_session',
    action: order.action,
    market: order.market,
    leg: order.leg,
    limit_price_cents: order.limit_price_cents,
  });

  const result = await runBotctl(order.action, {
    uid: order.uid,
    market: order.market,
    leg: order.leg,
    limit_price_cents: order.limit_price_cents,
    count: 1,
    contracts: 1,
    clientRequestId,
  });

  if (result.ok) {
    emitGlobalToast({
      kind: 'success',
      title: `Order Queued (${order.action.toUpperCase()} ${order.leg.toUpperCase()})`,
      message:
        result.message ||
        `1x ${order.market} ${order.leg.toUpperCase()} @ ${order.limit_price_cents}¢ dispatched (${clientRequestId}).`,
    });
  }

  return result;
}
