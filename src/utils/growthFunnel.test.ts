import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildTradeReceiptShareCopy,
  buildUserReferralShareUrl,
  buildXShareIntentUrl,
  sanitizeReferralCode,
  sanitizeUtmTag,
} from './growthFunnel.ts';
import {
  generateDeterministicReferralCode,
  MAX_REFERRAL_BONUS_CREDITS_LIFETIME,
  resolveDirectStripePaymentLink,
  type SaaSUserRecord,
  USER_REFERRAL_INVITER_BONUS_CREDITS,
  USER_REFERRAL_NEW_USER_BONUS_CREDITS,
} from '../simulation/saasEngine.ts';
import {
  applySignupReferralAttribution,
  computeBillingReadinessSummary,
  type StoredTenantEntity,
} from '../../server/saasBackend.ts';

function makeUser(overrides: Partial<SaaSUserRecord> = {}): SaaSUserRecord {
  const nowIso = new Date().toISOString();
  return {
    id: overrides.id || 'usr_test_1',
    email: overrides.email || 'user1@example.com',
    displayName: overrides.displayName || 'Trader One',
    role: overrides.role || 'free',
    createdAt: nowIso,
    updatedAt: nowIso,
    ageVerified18Plus: true,
    termsAcceptedAt: nowIso,
    subscriptionStatus: 'free',
    aiCreditsRemaining: overrides.aiCreditsRemaining ?? 0,
    aiCreditsMonthlyQuota: 0,
    topUpAiCreditsRemaining: overrides.topUpAiCreditsRemaining ?? 0,
    byokUnlimited: false,
    kalshiByokConfigured: false,
    discordAlerts: {
      whalePrints100Plus: true,
      councilApprovedSignals: true,
      tradeFillsAndSettlements: false,
    },
    ...overrides,
  };
}

test('growthFunnel sanitizes referral codes, UTM tags, and builds clean share URLs', () => {
  assert.equal(sanitizeReferralCode('  qrm-abc123 '), 'QRM-ABC123');
  assert.equal(sanitizeReferralCode('x'), undefined);
  assert.equal(sanitizeReferralCode('bad!code$'), undefined);
  assert.equal(sanitizeUtmTag('twitter/x feed'), 'twitter_x_feed');

  const url = buildUserReferralShareUrl('qrm-777abc', 'https://quorums.ai.studio');
  assert.equal(url, 'https://quorums.ai.studio/?ref=QRM-777ABC');

  const shareText = buildTradeReceiptShareCopy({
    ticker: 'KXBTC15M-26DEC14',
    side: 'YES',
    priceCents: 58,
    outcomeLabel: 'Won ($1.00)',
    pnlUsd: 0.42,
    modeLabel: 'PAPER SIM',
    kalshiPromoCode: 'KRYPTNEGRI',
    referralUrl: url,
  });
  assert.ok(shareText.includes('[PAPER SIM] KXBTC15M-26DEC14 YES @ 58¢'));
  assert.ok(shareText.includes('+$0.42 (Won ($1.00))'));
  assert.ok(shareText.includes('KRYPTNEGRI'));

  const intent = buildXShareIntentUrl(shareText, url);
  assert.ok(intent.startsWith('https://twitter.com/intent/tweet?'));
  assert.ok(intent.includes('quorums.ai.studio'));
});

test('resolveDirectStripePaymentLink resolves canonical Pro/Quant/Desk/Credit links with legacy fallbacks', () => {
  const cfg = {
    stripeLinkPro: 'https://buy.stripe.com/pro_live',
    stripeLinkQuant: 'https://buy.stripe.com/quant_live',
    stripeLinkDesk: 'https://buy.stripe.com/desk_live',
    stripeLinkCredits250: 'https://buy.stripe.com/credits_250_live',
    stripeLinkCredits1000: 'https://buy.stripe.com/credits_1000_live',
    stripeLinkAutopilot: 'https://buy.stripe.com/legacy_auto',
    stripeLinkLifetime: 'https://buy.stripe.com/legacy_life',
    stripeLinkCredits: 'https://buy.stripe.com/legacy_credits',
  };
  assert.equal(resolveDirectStripePaymentLink('pro', cfg), 'https://buy.stripe.com/pro_live');
  assert.equal(resolveDirectStripePaymentLink('quant', cfg), 'https://buy.stripe.com/quant_live');
  assert.equal(resolveDirectStripePaymentLink('desk', cfg), 'https://buy.stripe.com/desk_live');
  assert.equal(resolveDirectStripePaymentLink('credits_250', cfg), 'https://buy.stripe.com/credits_250_live');
  assert.equal(resolveDirectStripePaymentLink('credits_1000', cfg), 'https://buy.stripe.com/credits_1000_live');

  // Legacy fallback compatibility when canonical fields are omitted
  assert.equal(
    resolveDirectStripePaymentLink('quant', { stripeLinkAutopilot: 'https://buy.stripe.com/legacy_auto' }),
    'https://buy.stripe.com/legacy_auto'
  );
  assert.equal(
    resolveDirectStripePaymentLink('desk', { stripeLinkLifetime: 'https://buy.stripe.com/legacy_life' }),
    'https://buy.stripe.com/legacy_life'
  );
});

test('applySignupReferralAttribution rewards +50/+100 credits, prevents self-referral, and enforces lifetime cap', () => {
  const inviter = makeUser({
    id: 'usr_inviter',
    email: 'inviter@example.com',
    aiCreditsRemaining: 50,
    topUpAiCreditsRemaining: 0,
  });
  inviter.referralCode = generateDeterministicReferralCode(inviter.id, inviter.email);

  const map = new Map<string, StoredTenantEntity>();
  map.set(inviter.id, { user: inviter, passwordHash: 'x', encryptedVault: {} });

  const newUser = makeUser({
    id: 'usr_friend',
    email: 'friend@example.com',
    aiCreditsRemaining: 0,
  });

  const res = applySignupReferralAttribution({
    newUser,
    referralCode: inviter.referralCode.toLowerCase(),
    tenantsMap: map,
  });
  assert.equal(res.rewarded, true);
  assert.equal(newUser.referredByCode, inviter.referralCode);
  assert.equal(newUser.aiCreditsRemaining, USER_REFERRAL_NEW_USER_BONUS_CREDITS);
  assert.equal(newUser.topUpAiCreditsRemaining, USER_REFERRAL_NEW_USER_BONUS_CREDITS);
  assert.equal(inviter.referralCount, 1);
  assert.equal(inviter.referralCreditsEarned, USER_REFERRAL_INVITER_BONUS_CREDITS);
  assert.equal(inviter.aiCreditsRemaining, 50 + USER_REFERRAL_INVITER_BONUS_CREDITS);

  // Self-referral blocked cleanly
  const selfRes = applySignupReferralAttribution({
    newUser: inviter,
    referralCode: inviter.referralCode,
    tenantsMap: map,
  });
  assert.equal(selfRes.rewarded, false);

  // Lifetime bonus cap enforced even if new user still receives signup welcome credits
  inviter.referralCreditsEarned = MAX_REFERRAL_BONUS_CREDITS_LIFETIME;
  const creditsBeforeCap = inviter.aiCreditsRemaining;
  const cappedFriend = makeUser({ id: 'usr_friend_2', email: 'f2@example.com' });
  const cappedRes = applySignupReferralAttribution({
    newUser: cappedFriend,
    referralCode: inviter.referralCode,
    tenantsMap: map,
  });
  assert.equal(cappedRes.rewarded, true);
  assert.equal(inviter.aiCreditsRemaining, creditsBeforeCap);
  assert.equal(cappedFriend.aiCreditsRemaining, USER_REFERRAL_NEW_USER_BONUS_CREDITS);
});

test('computeBillingReadinessSummary flags live keys vs placeholder keys and direct payment links accurately', () => {
  const placeholder = computeBillingReadinessSummary(
    { stripeLinkPro: '' },
    {
      STRIPE_SECRET_KEY: 'sk_test_replace_with_stripe_secret_key',
      STRIPE_WEBHOOK_SECRET: 'whsec_replace_with_stripe_webhook_secret',
    }
  );
  assert.equal(placeholder.stripeSecretConfigured, false);
  assert.equal(placeholder.stripeWebhookConfigured, false);
  assert.equal(placeholder.liveBillingReady, false);

  const liveViaKeys = computeBillingReadinessSummary(
    {},
    {
      STRIPE_SECRET_KEY: 'sk_live_51RealKeyExample',
      STRIPE_WEBHOOK_SECRET: 'whsec_1RealWebhookExample',
      STRIPE_PRICE_PRO_MONTHLY: 'price_123',
      STRIPE_PRICE_QUANT_ANNUAL: 'price_456',
    }
  );
  assert.equal(liveViaKeys.stripeSecretConfigured, true);
  assert.equal(liveViaKeys.stripeWebhookConfigured, true);
  assert.equal(liveViaKeys.configuredPriceIdsCount, 2);
  assert.equal(liveViaKeys.liveBillingReady, true);

  const liveViaLinks = computeBillingReadinessSummary(
    { stripeLinkQuant: 'https://buy.stripe.com/test_quant' },
    {}
  );
  assert.equal(liveViaLinks.directLinksConfigured, 1);
  assert.equal(liveViaLinks.liveBillingReady, true);
});
