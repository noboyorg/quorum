import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AI_CREDIT_TOPUP_PACKS,
  computeBillingCyclePrice,
  formatTierDisplayName,
} from './pricingMath';

test('computeBillingCyclePrice returns exact monthly pricing for all 4 tiers', () => {
  assert.equal(computeBillingCyclePrice(0, 'monthly').priceDisplay, '$0 / mo');
  assert.equal(computeBillingCyclePrice(29, 'monthly').priceDisplay, '$29 / mo');
  assert.equal(computeBillingCyclePrice(99, 'monthly').priceDisplay, '$99 / mo');
  assert.equal(computeBillingCyclePrice(299, 'monthly').priceDisplay, '$299 / mo');
});

test('computeBillingCyclePrice applies -20% annual discount rounded to whole dollars across paid tiers', () => {
  const free = computeBillingCyclePrice(0, 'annual');
  assert.equal(free.effectiveMonthlyUsd, 0);
  assert.equal(free.annualTotalUsd, 0);

  const pro = computeBillingCyclePrice(29, 'annual');
  assert.equal(pro.effectiveMonthlyUsd, 23);
  assert.equal(pro.annualTotalUsd, 276);
  assert.equal(pro.annualSavingsUsd, 72);
  assert.equal(pro.priceDisplay, '$23 / mo');

  const quant = computeBillingCyclePrice(99, 'annual');
  assert.equal(quant.effectiveMonthlyUsd, 79);
  assert.equal(quant.annualTotalUsd, 948);
  assert.equal(quant.annualSavingsUsd, 240);
  assert.equal(quant.priceDisplay, '$79 / mo');

  const desk = computeBillingCyclePrice(299, 'annual');
  assert.equal(desk.effectiveMonthlyUsd, 239);
  assert.equal(desk.annualTotalUsd, 2868);
  assert.equal(desk.annualSavingsUsd, 720);
  assert.equal(desk.priceDisplay, '$239 / mo');
});

test('AI_CREDIT_TOPUP_PACKS exposes $9 (+250) and $29 (+1,000) credit packs', () => {
  assert.equal(AI_CREDIT_TOPUP_PACKS.length, 2);
  assert.equal(AI_CREDIT_TOPUP_PACKS[0].id, 'credits_250');
  assert.equal(AI_CREDIT_TOPUP_PACKS[0].priceUsd, 9);
  assert.equal(AI_CREDIT_TOPUP_PACKS[0].credits, 250);
  assert.equal(AI_CREDIT_TOPUP_PACKS[1].id, 'credits_1000');
  assert.equal(AI_CREDIT_TOPUP_PACKS[1].priceUsd, 29);
  assert.equal(AI_CREDIT_TOPUP_PACKS[1].credits, 1000);
});

test('formatTierDisplayName maps roles to Free/Pro/Quant/Desk with zero Lifetime text', () => {
  assert.equal(formatTierDisplayName('free'), 'Free');
  assert.equal(formatTierDisplayName('explorer'), 'Free');
  assert.equal(formatTierDisplayName('pro'), 'Pro');
  assert.equal(formatTierDisplayName('quant'), 'Quant');
  assert.equal(formatTierDisplayName('autopilot'), 'Quant');
  assert.equal(formatTierDisplayName('lifetime'), 'Desk');
  assert.equal(formatTierDisplayName('desk'), 'Desk');
  assert.equal(formatTierDisplayName('owner'), 'Owner');
});
