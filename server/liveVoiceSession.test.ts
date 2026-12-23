import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LIVE_VOICE_DAILY_SPEND_CAP_USD,
  LIVE_VOICE_ESTIMATED_SESSION_COST_USD,
  LIVE_VOICE_TOKEN_TTL_MS,
  acquireLiveVoiceActiveSlot,
  buildLiveVoiceSystemInstruction,
  checkAndReserveLiveVoiceSpendGuard,
  consumeLiveVoiceSessionToken,
  getLiveVoiceSpendGuardStatus,
  isAllowedLiveVoiceWsOrigin,
  isLiveVoiceHandshakePath,
  issueLiveVoiceSessionToken,
  refundLiveVoiceSpendReservation,
  releaseLiveVoiceActiveSlot,
  resetLiveVoiceSpendGuardForTest,
  sanitizeLiveVoiceContext,
  sanitizeLiveVoicePresetName,
} from './liveVoiceSession';

test('spendGuard enforces hard $1.00/day credit spend limit and resets on new UTC day', () => {
  resetLiveVoiceSpendGuardForTest();
  const day1 = Date.parse('2026-12-07T15:00:00Z');
  const maxSessions = Math.round(
    LIVE_VOICE_DAILY_SPEND_CAP_USD / LIVE_VOICE_ESTIMATED_SESSION_COST_USD
  );

  for (let i = 0; i < maxSessions; i += 1) {
    const res = checkAndReserveLiveVoiceSpendGuard(
      LIVE_VOICE_ESTIMATED_SESSION_COST_USD,
      day1
    );
    assert.equal(res.allowed, true);
  }

  const blocked = checkAndReserveLiveVoiceSpendGuard(
    LIVE_VOICE_ESTIMATED_SESSION_COST_USD,
    day1
  );
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.reason?.includes('$1.00'));

  const day2 = Date.parse('2026-12-08T00:05:00Z');
  const nextDay = checkAndReserveLiveVoiceSpendGuard(
    LIVE_VOICE_ESTIMATED_SESSION_COST_USD,
    day2
  );
  assert.equal(nextDay.allowed, true);
  assert.equal(getLiveVoiceSpendGuardStatus(day2).sessionsIssued, 1);
});

test('refundLiveVoiceSpendReservation restores reserved credit when upstream handshake fails before opening', () => {
  resetLiveVoiceSpendGuardForTest();
  const now = Date.parse('2026-12-07T18:00:00Z');
  const reserved = checkAndReserveLiveVoiceSpendGuard(0.05, now);
  assert.equal(reserved.allowed, true);
  assert.equal(getLiveVoiceSpendGuardStatus(now).spentUsd, 0.05);

  refundLiveVoiceSpendReservation(reserved.reservedCostUsd, reserved.dayKey, now);
  const after = getLiveVoiceSpendGuardStatus(now);
  assert.equal(after.spentUsd, 0);
  assert.equal(after.remainingUsd, 1);
  assert.equal(after.sessionsIssued, 0);
});

test('ephemeral live voice session tokens are single-use and expire after TTL', () => {
  resetLiveVoiceSpendGuardForTest();
  const now = 1_700_000_000_000;
  const ticket = issueLiveVoiceSessionToken({
    actorUid: 'uid_trader_1',
    actorEmail: 'trader@example.com',
    context: {
      activeTicker: 'KXBTC15M',
      yesAskCents: 58,
      noAskCents: 42,
      cashUsd: 2.01,
      equityUsd: 2.01,
      stopFloorUsd: 0.5,
      councilVote: 'APPROVE YES (5/6)',
      councilConfidencePct: 79,
    },
    voiceName: 'Kore',
    nowMs: now,
  });
  assert.equal(ticket.voiceName, 'Kore');

  const first = consumeLiveVoiceSessionToken(ticket.token, now + 5000);
  assert.equal(first.ok, true);

  const replay = consumeLiveVoiceSessionToken(ticket.token, now + 6000);
  assert.equal(replay.ok, false);

  const expiredTicket = issueLiveVoiceSessionToken({
    actorUid: 'uid_trader_2',
    actorEmail: 'trader2@example.com',
    context: { activeTicker: 'KXETH15M' },
    nowMs: now,
  });
  const expired = consumeLiveVoiceSessionToken(
    expiredTicket.token,
    now + LIVE_VOICE_TOKEN_TTL_MS + 1000
  );
  assert.equal(expired.ok, false);
});

test('handshake path matching, CSWSH Origin checks, voice allowlist, and per-actor concurrency guard work strictly', () => {
  resetLiveVoiceSpendGuardForTest();

  assert.equal(isLiveVoiceHandshakePath('/api/live-voice/session'), true);
  assert.equal(isLiveVoiceHandshakePath('/api/live-voice/ws'), true);
  assert.equal(isLiveVoiceHandshakePath('/api/live-voice/session/'), true);
  assert.equal(isLiveVoiceHandshakePath('/api/other'), false);

  const allowedOrigins = new Set(['http://localhost:3000', 'https://quorum.app']);
  assert.equal(
    isAllowedLiveVoiceWsOrigin({
      originHeader: 'http://localhost:3000',
      hostHeader: 'localhost:3000',
      allowedOrigins,
    }),
    true
  );
  assert.equal(
    isAllowedLiveVoiceWsOrigin({
      originHeader: 'https://preview.run.app',
      forwardedHostHeader: 'preview.run.app',
      allowedOrigins,
    }),
    false
  );
  assert.equal(
    isAllowedLiveVoiceWsOrigin({
      originHeader: 'https://evil-attacker.example',
      hostHeader: 'localhost:3000',
      allowedOrigins,
    }),
    false
  );

  assert.equal(sanitizeLiveVoicePresetName('Puck'), 'Puck');
  assert.equal(sanitizeLiveVoicePresetName('malicious<script>'), 'Zephyr');

  assert.equal(acquireLiveVoiceActiveSlot('uid_1', 2).allowed, true);
  assert.equal(acquireLiveVoiceActiveSlot('uid_1', 2).allowed, true);
  assert.equal(acquireLiveVoiceActiveSlot('uid_1', 2).allowed, false);
  assert.equal(releaseLiveVoiceActiveSlot('uid_1'), 1);
  assert.equal(acquireLiveVoiceActiveSlot('uid_1', 2).allowed, true);
});

test('buildLiveVoiceSystemInstruction injects real numbers, $0.50 floor guard, and no-financial-advice rule', () => {
  const ctx = sanitizeLiveVoiceContext({
    activeTicker: 'kxsol15m',
    yesAskCents: 61,
    noAskCents: 39,
    councilVote: 'APPROVE YES (4/6)',
    councilConfidencePct: 74,
    cashUsd: 1.42,
    equityUsd: 2.03,
    stopFloorUsd: 0.2, // should clamp up to 0.50
    ledgerMode: 'paper',
    openPositionsSummary: 'KXSOL15M YES 1x @ 58¢',
  });
  assert.equal(ctx.activeTicker, 'KXSOL15M');
  assert.equal(ctx.stopFloorUsd, 0.5);

  const instruction = buildLiveVoiceSystemInstruction(ctx);
  assert.ok(instruction.includes('KXSOL15M'));
  assert.ok(instruction.includes('61¢'));
  assert.ok(instruction.includes('$1.42'));
  assert.ok(instruction.includes('$2.03'));
  assert.ok(instruction.includes('$0.50'));
  assert.ok(instruction.toLowerCase().includes('never give personalized financial advice'));
});
