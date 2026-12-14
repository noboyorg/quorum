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

test('computeBillingCyclePrice applies exact -20% annual discount across paid tiers', () => {
  const free = computeBillingCyclePrice(0, 'annual');
  assert.equal(free.effectiveMonthlyUsd, 0);
  assert.equal(free.annualTotalUsd, 0);

  const pro = computeBillingCyclePrice(29, 'annual');
  assert.equal(pro.effectiveMonthlyUsd, 23.2);
  assert.equal(pro.annualTotalUsd, 278.4);
  assert.equal(pro.annualSavingsUsd, 69.6);
  assert.equal(pro.priceDisplay, '$23.20 / mo');

  const quant = computeBillingCyclePrice(99, 'annual');
  assert.equal(quant.effectiveMonthlyUsd, 79.2);
  assert.equal(quant.annualTotalUsd, 950.4);
  assert.equal(quant.annualSavingsUsd, 237.6);
  assert.equal(quant.priceDisplay, '$79.20 / mo');

  const desk = computeBillingCyclePrice(299, 'annual');
  assert.equal(desk.effectiveMonthlyUsd, 239.2);
  assert.equal(desk.annualTotalUsd, 2870.4);
  assert.equal(desk.annualSavingsUsd, 717.6);
  assert.equal(desk.priceDisplay, '$239.20 / mo');
});

test('AI_CREDIT_TOPUP_PACKS exposes $9 and $29 credit packs', () => {
  assert.equal(AI_CREDIT_TOPUP_PACKS.length, 2);
  assert.equal(AI_CREDIT_TOPUP_PACKS[0].priceUsd, 9);
  assert.equal(AI_CREDIT_TOPUP_PACKS[0].credits, 500);
  assert.equal(AI_CREDIT_TOPUP_PACKS[1].priceUsd, 29);
  assert.equal(AI_CREDIT_TOPUP_PACKS[1].credits, 2000);
});

test('formatTierDisplayName maps roles to Free/Pro/Quant/Desk with zero Lifetime text', () => {
  assert.equal(formatTierDisplayName('explorer'), 'Free');
  assert.equal(formatTierDisplayName('pro'), 'Pro');
  assert.equal(formatTierDisplayName('autopilot'), 'Quant');
  assert.equal(formatTierDisplayName('lifetime'), 'Desk');
  assert.equal(formatTierDisplayName('desk'), 'Desk');
  assert.equal(formatTierDisplayName('owner'), 'Owner');
});
