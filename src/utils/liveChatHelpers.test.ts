import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FloorMarketQuote,
  LIVE_CHAT_COOLDOWN_MS,
  LIVE_CHAT_MAX_CHARS,
  buildInitialPaperSimMessages,
  canDeleteFloorMessage,
  createPaperSimTickMessage,
  filterFloorMessagesByChannel,
  formatTradeSlipCard,
  inferChannelFromTicker,
  sanitizeChatText,
  validateChatDraft,
} from './liveChatHelpers';

test('validateChatDraft enforces 280-char max, non-empty text, and 3-second cooldown', () => {
  const empty = validateChatDraft({ text: '   ', nowMs: 10_000, lastSentAtMs: 0 });
  assert.equal(empty.ok, false);

  const tooLong = validateChatDraft({
    text: 'a'.repeat(LIVE_CHAT_MAX_CHARS + 1),
    nowMs: 10_000,
    lastSentAtMs: 0,
  });
  assert.equal(tooLong.ok, false);

  const cooled = validateChatDraft({
    text: 'BTC 15m looking strong',
    nowMs: 12_000,
    lastSentAtMs: 10_500,
  });
  assert.equal(cooled.ok, false);
  if (!cooled.ok) {
    assert.ok((cooled.remainingMs ?? 0) > 0 && (cooled.remainingMs ?? 0) <= LIVE_CHAT_COOLDOWN_MS);
  }

  const valid = validateChatDraft({
    text: '  BTC   15m\nbreaking  60c  ',
    nowMs: 14_000,
    lastSentAtMs: 10_500,
  });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.text, 'BTC 15m breaking 60c');
  }
});

test('sanitizeChatText preserves plain text while removing control characters', () => {
  const clean = sanitizeChatText('<script>alert(1)</script>\u0000  hello   floor');
  assert.equal(clean, '<script>alert(1)</script> hello floor');
});

test('formatTradeSlipCard builds concise verified trade slip labels', () => {
  const slip = formatTradeSlipCard({
    ticker: 'KXBTC15M',
    side: 'YES',
    qty: 2,
    priceCents: 54,
  });
  assert.equal(slip, 'KXBTC15M · YES 2x @ 54¢');

  const slipWithPnl = formatTradeSlipCard({
    ticker: 'KXETH15M',
    side: 'NO',
    qty: 3,
    priceCents: 41,
    pnlUsd: 0.72,
  });
  assert.equal(slipWithPnl, 'KXETH15M · NO 3x @ 41¢ · +$0.72');
});

test('channel inference and filtering isolate BTC/ETH/SOL/DOGE/XRP cleanly', () => {
  assert.equal(inferChannelFromTicker('KXSOL15M-26OCT23'), 'SOL');
  assert.equal(inferChannelFromTicker('KXDOGE15M'), 'DOGE');
  assert.equal(inferChannelFromTicker('KXXRP15M'), 'XRP');

  const messages = buildInitialPaperSimMessages([], 1_000_000);
  const btcOnly = filterFloorMessagesByChannel(messages, 'BTC');
  assert.equal(btcOnly.length, 1);
  assert.equal(btcOnly[0].channel, 'BTC');
  assert.equal(filterFloorMessagesByChannel(messages, 'ALL').length, messages.length);
});

test('canDeleteFloorMessage allows self and owner moderation only', () => {
  assert.equal(
    canDeleteFloorMessage({ messageUid: 'u1', currentUid: 'u1', isOwner: false }),
    true
  );
  assert.equal(
    canDeleteFloorMessage({ messageUid: 'u1', currentUid: 'u2', isOwner: false }),
    false
  );
  assert.equal(
    canDeleteFloorMessage({ messageUid: 'u1', currentUid: 'owner_uid', isOwner: true }),
    true
  );
  assert.equal(
    canDeleteFloorMessage({ messageUid: 'u1', currentUid: null, isOwner: true }),
    false
  );
});

test('createPaperSimTickMessage reacts to live market quote pricing and marks isSim=true', () => {
  const quote: FloorMarketQuote = {
    ticker: 'KXETH15M',
    yesAskCents: 63,
    noAskCents: 37,
    momentumPct: 2.1,
  };

  const msg = createPaperSimTickMessage([quote], 1, 2_000_000);
  assert.equal(msg.isSim, true);
  assert.equal(msg.channel, 'ETH');
  assert.ok(msg.tradeSlip.includes('KXETH15M · YES'));
  assert.ok(msg.tradeSlip.includes('63¢'));
});
