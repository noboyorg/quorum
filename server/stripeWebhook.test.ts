import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  handleStripeWebhookRequest,
  verifyStripeWebhookSignature,
} from './saasBackend.ts';

function signStripeRawPayload(
  rawBody: string,
  secret: string,
  ts = String(Math.floor(Date.now() / 1000))
): string {
  const sig = crypto
    .createHmac('sha256', secret)
    .update(`${ts}.${rawBody}`, 'utf8')
    .digest('hex');
  return `t=${ts},v1=${sig}`;
}

describe('Stripe webhook raw-body signature verification and event deduplication', () => {
  it('verifies valid raw-body Buffer signatures and rejects tampered payloads', () => {
    const secret = 'whsec_test_quorum_1234567890';
    const rawJson = JSON.stringify({
      id: 'evt_sig_check_1',
      type: 'checkout.session.completed',
      data: { object: { client_reference_id: 'usr_demo', metadata: { planId: 'quant' } } },
    });
    const header = signStripeRawPayload(rawJson, secret);

    assert.equal(verifyStripeWebhookSignature(Buffer.from(rawJson, 'utf8'), header, secret).valid, true);
    assert.equal(
      verifyStripeWebhookSignature(
        Buffer.from(rawJson.replace('"quant"', '"desk"'), 'utf8'),
        header,
        secret
      ).valid,
      false
    );
    assert.equal(verifyStripeWebhookSignature(rawJson, undefined, secret).valid, false);
    const staleHeader = signStripeRawPayload(rawJson, secret, '1700000000');
    assert.equal(
      verifyStripeWebhookSignature(Buffer.from(rawJson, 'utf8'), staleHeader, secret).valid,
      false
    );
  });

  it('deduplicates replayed Stripe webhook event IDs cleanly', () => {
    const secret = 'whsec_test_quorum_dedup_9876';
    const prevSecret = process.env.STRIPE_WEBHOOK_SECRET;
    process.env.STRIPE_WEBHOOK_SECRET = secret;
    try {
      const payload = {
        id: 'evt_dedup_quorum_001',
        type: 'invoice.payment_failed',
        data: { object: { customer: 'cus_missing_1', attempt_count: 1 } },
      };
      const rawBuf = Buffer.from(JSON.stringify(payload), 'utf8');
      const sigHeader = signStripeRawPayload(rawBuf.toString('utf8'), secret);

      const responses: Array<{ statusCode: number; body: Record<string, unknown> }> = [];
      const invoke = () => {
        const res = {
          statusCode: 200,
          status(code: number) {
            this.statusCode = code;
            return this;
          },
          json(body: Record<string, unknown>) {
            responses.push({ statusCode: this.statusCode, body });
            return this;
          },
        };
        handleStripeWebhookRequest(
          {
            headers: { 'stripe-signature': sigHeader },
            body: rawBuf,
          } as any,
          res as any
        );
      };

      invoke();
      invoke();

      assert.equal(responses.length, 2);
      assert.equal(responses[0].statusCode, 200);
      assert.equal(responses[0].body.duplicate, undefined);
      assert.equal(responses[1].statusCode, 200);
      assert.equal(responses[1].body.duplicate, true);
      assert.equal(responses[1].body.eventId, 'evt_dedup_quorum_001');
    } finally {
      if (prevSecret === undefined) delete process.env.STRIPE_WEBHOOK_SECRET;
      else process.env.STRIPE_WEBHOOK_SECRET = prevSecret;
    }
  });
});
