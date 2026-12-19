import crypto from 'crypto';

export const LIVE_VOICE_MODEL = 'gemini-4-live';
export const LIVE_VOICE_MAX_DURATION_SEC = 180; // 3-minute auto-disconnect safety limit
export const LIVE_VOICE_TOKEN_TTL_MS = 60_000; // 60 seconds to upgrade WS
export const LIVE_VOICE_DAILY_SPEND_CAP_USD = 1.0; // Hard $1.00/day credit circuit breaker
export const LIVE_VOICE_ESTIMATED_SESSION_COST_USD = 0.05; // Conservative estimate per 3m live voice session
export const LIVE_VOICE_MAX_CONCURRENT_PER_ACTOR = 2;
export const LIVE_VOICE_HANDSHAKE_PATHS = [
  '/api/live-voice/session',
  '/api/live-voice/ws',
] as const;

export interface LiveVoiceMarketContext {
  activeTicker: string;
  yesAskCents: number;
  noAskCents: number;
  councilVote: string;
  councilConfidencePct: number;
  cashUsd: number;
  equityUsd: number;
  stopFloorUsd: number;
  ledgerMode: 'paper' | 'live';
  openPositionsSummary: string;
}

export interface LiveVoiceSessionTicket {
  token: string;
  actorUid: string;
  actorEmail: string;
  createdAtMs: number;
  expiresAtMs: number;
  maxDurationSec: number;
  reservedCostUsd: number;
  reservedDayKey: string;
  voiceName: string;
  context: LiveVoiceMarketContext;
  consumed: boolean;
}

interface DailySpendTrackerState {
  dayKey: string;
  spentUsd: number;
  sessionsIssued: number;
}

let dailySpendState: DailySpendTrackerState = {
  dayKey: new Date().toISOString().slice(0, 10),
  spentUsd: 0,
  sessionsIssued: 0,
};

const activeTickets = new Map<string, LiveVoiceSessionTicket>();
const activeSessionsByActor = new Map<string, number>();

const ALLOWED_PRESET_VOICES = new Set([
  'Zephyr',
  'Puck',
  'Charon',
  'Kore',
  'Fenrir',
  'Aoede',
  'Leda',
  'Orus',
]);

function getUtcDayKey(nowMs: number): string {
  return new Date(nowMs).toISOString().slice(0, 10);
}

function resetDailySpendIfNeeded(nowMs: number): void {
  const key = getUtcDayKey(nowMs);
  if (dailySpendState.dayKey !== key) {
    dailySpendState = {
      dayKey: key,
      spentUsd: 0,
      sessionsIssued: 0,
    };
  }
}

export function sanitizeLiveVoicePresetName(raw: unknown): string {
  const candidate = String(raw || '').trim();
  if (ALLOWED_PRESET_VOICES.has(candidate)) {
    return candidate;
  }
  return 'Zephyr';
}

export function isLiveVoiceHandshakePath(pathname: string): boolean {
  const normalized = pathname.replace(/\/+$/, '') || '/';
  return (LIVE_VOICE_HANDSHAKE_PATHS as readonly string[]).includes(normalized);
}

export function isAllowedLiveVoiceWsOrigin(input: {
  originHeader?: string | string[];
  hostHeader?: string | string[];
  forwardedHostHeader?: string | string[];
  allowedOrigins: Set<string>;
}): boolean {
  const rawOrigin = Array.isArray(input.originHeader)
    ? input.originHeader[0]
    : input.originHeader;
  // Non-browser clients without Origin are still gated by single-use authenticated token
  if (!rawOrigin || !rawOrigin.trim()) return true;

  let parsedOrigin: URL;
  try {
    parsedOrigin = new URL(rawOrigin.trim());
  } catch {
    return false;
  }
  if (parsedOrigin.protocol !== 'http:' && parsedOrigin.protocol !== 'https:') {
    return false;
  }
  const normalizedOrigin = parsedOrigin.origin;
  if (input.allowedOrigins.has(normalizedOrigin)) {
    return true;
  }

  const rawHost = String(
    (Array.isArray(input.forwardedHostHeader)
      ? input.forwardedHostHeader[0]
      : input.forwardedHostHeader) ||
      (Array.isArray(input.hostHeader) ? input.hostHeader[0] : input.hostHeader) ||
      ''
  )
    .split(',')[0]
    .trim()
    .toLowerCase();

  if (!rawHost) return false;
  return parsedOrigin.host.toLowerCase() === rawHost;
}

export function acquireLiveVoiceActiveSlot(
  actorUid: string,
  maxConcurrent = LIVE_VOICE_MAX_CONCURRENT_PER_ACTOR
): { allowed: boolean; activeCount: number; maxConcurrent: number } {
  const key = String(actorUid || '').trim() || 'unknown';
  const current = activeSessionsByActor.get(key) || 0;
  if (current >= maxConcurrent) {
    return { allowed: false, activeCount: current, maxConcurrent };
  }
  const next = current + 1;
  activeSessionsByActor.set(key, next);
  return { allowed: true, activeCount: next, maxConcurrent };
}

export function releaseLiveVoiceActiveSlot(actorUid: string): number {
  const key = String(actorUid || '').trim() || 'unknown';
  const current = activeSessionsByActor.get(key) || 0;
  if (current <= 1) {
    activeSessionsByActor.delete(key);
    return 0;
  }
  const next = current - 1;
  activeSessionsByActor.set(key, next);
  return next;
}

export function getLiveVoiceSpendGuardStatus(nowMs = Date.now()): {
  dayKey: string;
  spentUsd: number;
  capUsd: number;
  remainingUsd: number;
  sessionsIssued: number;
} {
  resetDailySpendIfNeeded(nowMs);
  const spentUsd = Number(dailySpendState.spentUsd.toFixed(2));
  const remainingUsd = Number(
    Math.max(0, LIVE_VOICE_DAILY_SPEND_CAP_USD - spentUsd).toFixed(2)
  );
  return {
    dayKey: dailySpendState.dayKey,
    spentUsd,
    capUsd: LIVE_VOICE_DAILY_SPEND_CAP_USD,
    remainingUsd,
    sessionsIssued: dailySpendState.sessionsIssued,
  };
}

export function checkAndReserveLiveVoiceSpendGuard(
  costUsd = LIVE_VOICE_ESTIMATED_SESSION_COST_USD,
  nowMs = Date.now()
): {
  allowed: boolean;
  dayKey: string;
  reservedCostUsd: number;
  spentUsd: number;
  capUsd: number;
  remainingUsd: number;
  reason?: string;
} {
  resetDailySpendIfNeeded(nowMs);
  const safeCost = Math.max(0.01, Number(costUsd) || LIVE_VOICE_ESTIMATED_SESSION_COST_USD);
  const projected = Number((dailySpendState.spentUsd + safeCost).toFixed(4));
  if (projected > LIVE_VOICE_DAILY_SPEND_CAP_USD + 1e-6) {
    return {
      allowed: false,
      dayKey: dailySpendState.dayKey,
      reservedCostUsd: 0,
      spentUsd: Number(dailySpendState.spentUsd.toFixed(2)),
      capUsd: LIVE_VOICE_DAILY_SPEND_CAP_USD,
      remainingUsd: Number(
        Math.max(0, LIVE_VOICE_DAILY_SPEND_CAP_USD - dailySpendState.spentUsd).toFixed(2)
      ),
      reason: `Daily $${LIVE_VOICE_DAILY_SPEND_CAP_USD.toFixed(2)} AI credit spend limit reached ($${dailySpendState.spentUsd.toFixed(2)}/$${LIVE_VOICE_DAILY_SPEND_CAP_USD.toFixed(2)}). Resets at 00:00 UTC.`,
    };
  }

  dailySpendState.spentUsd = Number(projected.toFixed(4));
  dailySpendState.sessionsIssued += 1;
  return {
    allowed: true,
    dayKey: dailySpendState.dayKey,
    reservedCostUsd: safeCost,
    spentUsd: Number(dailySpendState.spentUsd.toFixed(2)),
    capUsd: LIVE_VOICE_DAILY_SPEND_CAP_USD,
    remainingUsd: Number(
      Math.max(0, LIVE_VOICE_DAILY_SPEND_CAP_USD - dailySpendState.spentUsd).toFixed(2)
    ),
  };
}

export function refundLiveVoiceSpendReservation(
  costUsd: number,
  reservedDayKey: string,
  nowMs = Date.now()
): void {
  resetDailySpendIfNeeded(nowMs);
  if (dailySpendState.dayKey !== reservedDayKey) return;
  const safeCost = Math.max(0, Number(costUsd) || 0);
  dailySpendState.spentUsd = Number(Math.max(0, dailySpendState.spentUsd - safeCost).toFixed(4));
  dailySpendState.sessionsIssued = Math.max(0, dailySpendState.sessionsIssued - 1);
}

export function resetLiveVoiceSpendGuardForTest(): void {
  dailySpendState = {
    dayKey: new Date().toISOString().slice(0, 10),
    spentUsd: 0,
    sessionsIssued: 0,
  };
  activeTickets.clear();
  activeSessionsByActor.clear();
}

export function sanitizeLiveVoiceContext(
  raw: Partial<LiveVoiceMarketContext> | null | undefined
): LiveVoiceMarketContext {
  const tickerRaw = String(raw?.activeTicker || 'KXBTC15M')
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 32);
  const activeTicker = tickerRaw || 'KXBTC15M';
  const rawYesAsk = Number(raw?.yesAskCents);
  const yesAskCents = Number.isFinite(rawYesAsk)
    ? Math.max(1, Math.min(99, Math.round(rawYesAsk)))
    : 54;
  const rawNoAsk = Number(raw?.noAskCents);
  const noAskCents = Number.isFinite(rawNoAsk)
    ? Math.max(1, Math.min(99, Math.round(rawNoAsk)))
    : Math.max(1, Math.min(99, 100 - yesAskCents));
  const councilVote = String(raw?.councilVote || 'HOLD')
    .replace(/[\r\n<>]/g, '')
    .trim()
    .slice(0, 48) || 'HOLD';
  const councilConfidencePct = Math.max(
    0,
    Math.min(100, Math.round(Number(raw?.councilConfidencePct) || 68))
  );
  const cashUsd = Number(
    Math.max(0, Math.min(10_000_000, Number(raw?.cashUsd) || 0)).toFixed(2)
  );
  const equityUsd = Number(
    Math.max(0, Math.min(10_000_000, Number(raw?.equityUsd) || cashUsd)).toFixed(2)
  );
  const stopFloorUsd = Number(
    Math.max(0.5, Math.min(100_000, Number(raw?.stopFloorUsd) || 0.5)).toFixed(2)
  );
  const ledgerMode: 'paper' | 'live' = raw?.ledgerMode === 'live' ? 'live' : 'paper';
  const openPositionsSummary = String(raw?.openPositionsSummary || 'None')
    .replace(/[\r\n<>]/g, ' ')
    .trim()
    .slice(0, 220) || 'None';

  return {
    activeTicker,
    yesAskCents,
    noAskCents,
    councilVote,
    councilConfidencePct,
    cashUsd,
    equityUsd,
    stopFloorUsd,
    ledgerMode,
    openPositionsSummary,
  };
}

export function buildLiveVoiceSystemInstruction(ctx: LiveVoiceMarketContext): string {
  const floorBuffer = Number((ctx.equityUsd - ctx.stopFloorUsd).toFixed(2));
  return [
    'You are QUORUM Live Voice Co-Pilot, a calm, ultra-concise quantitative trading desk voice assistant inside the QUORUM Kalshi 15-minute crypto terminal.',
    'STRICT GUARDRAILS:',
    '1. Never give personalized financial advice, never guarantee profits, and always frame trade ideas as probabilistic market analytics.',
    `2. Always honor the Hard Risk Guard stop floor ($${ctx.stopFloorUsd.toFixed(2)} minimum equity; current buffer: $${floorBuffer.toFixed(2)}). If cash or equity is near the floor, explicitly warn the trader before sizing any contract.`,
    '3. Keep spoken responses crisp, natural, and under 3 short sentences unless the user asks for deeper breakdown.',
    'LIVE TERMINAL SNAPSHOT:',
    `- Mode: ${ctx.ledgerMode === 'live' ? 'LIVE KALSHI VERIFIED' : 'PAPER SIMULATION'}`,
    `- Active Ticker: ${ctx.activeTicker} (YES ask: ${ctx.yesAskCents}¢ · NO ask: ${ctx.noAskCents}¢)`,
    `- 6-Agent Council Quorum Vote: ${ctx.councilVote} (${ctx.councilConfidencePct}% confidence)`,
    `- Portfolio Accounting: Cash $${ctx.cashUsd.toFixed(2)} · Equity $${ctx.equityUsd.toFixed(2)} · Stop Floor $${ctx.stopFloorUsd.toFixed(2)}`,
    `- Open Positions: ${ctx.openPositionsSummary}`,
  ].join('\n');
}

export function pruneExpiredLiveVoiceTickets(nowMs = Date.now()): void {
  for (const [token, ticket] of activeTickets.entries()) {
    if (ticket.consumed || ticket.expiresAtMs <= nowMs) {
      activeTickets.delete(token);
    }
  }
}

export function issueLiveVoiceSessionToken(input: {
  actorUid: string;
  actorEmail: string;
  context: Partial<LiveVoiceMarketContext>;
  reservedCostUsd?: number;
  reservedDayKey?: string;
  voiceName?: string;
  nowMs?: number;
}): LiveVoiceSessionTicket {
  const nowMs = input.nowMs ?? Date.now();
  pruneExpiredLiveVoiceTickets(nowMs);
  const token = `qlv_${crypto.randomBytes(24).toString('base64url')}`;
  const ticket: LiveVoiceSessionTicket = {
    token,
    actorUid: input.actorUid,
    actorEmail: input.actorEmail,
    createdAtMs: nowMs,
    expiresAtMs: nowMs + LIVE_VOICE_TOKEN_TTL_MS,
    maxDurationSec: LIVE_VOICE_MAX_DURATION_SEC,
    reservedCostUsd: input.reservedCostUsd ?? LIVE_VOICE_ESTIMATED_SESSION_COST_USD,
    reservedDayKey: input.reservedDayKey ?? getUtcDayKey(nowMs),
    voiceName: sanitizeLiveVoicePresetName(input.voiceName),
    context: sanitizeLiveVoiceContext(input.context),
    consumed: false,
  };
  activeTickets.set(token, ticket);
  return ticket;
}

export function consumeLiveVoiceSessionToken(
  rawToken: string,
  nowMs = Date.now()
): { ok: true; ticket: LiveVoiceSessionTicket } | { ok: false; reason: string } {
  pruneExpiredLiveVoiceTickets(nowMs);
  const clean = String(rawToken || '').trim();
  if (!clean) {
    return { ok: false, reason: 'Missing live voice session token.' };
  }
  const ticket = activeTickets.get(clean);
  if (!ticket) {
    return { ok: false, reason: 'Live voice session token is invalid or expired.' };
  }
  if (ticket.consumed) {
    activeTickets.delete(clean);
    return { ok: false, reason: 'Live voice session token has already been used.' };
  }
  if (nowMs > ticket.expiresAtMs) {
    activeTickets.delete(clean);
    return { ok: false, reason: 'Live voice session token expired.' };
  }
  ticket.consumed = true;
  activeTickets.delete(clean);
  return { ok: true, ticket };
}
