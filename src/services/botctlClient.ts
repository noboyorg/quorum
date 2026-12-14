import { kryptSecureFetch } from '../lib/botctlClient';

export interface BotOrderRequest {
  ticker: string;
  side: 'YES' | 'NO';
  action?: 'buy' | 'sell';
  count: number;
  priceCents: number;
  mode?: 'paper' | 'live';
}

export interface BotOrderResponse {
  ok: boolean;
  message: string;
  orderId?: string;
}

export async function postBotOrder(req: BotOrderRequest): Promise<BotOrderResponse> {
  const mode = req.mode ?? 'paper';
  try {
    const res = await kryptSecureFetch('/api/kalshi/orders', {
      method: 'POST',
      body: JSON.stringify({
        ticker: req.ticker,
        side: req.side.toLowerCase(),
        action: req.action ?? 'buy',
        count: req.count,
        type: 'limit',
        yes_price: req.side === 'YES' ? req.priceCents : undefined,
        no_price: req.side === 'NO' ? req.priceCents : undefined,
        limit_price_cents: req.priceCents,
        mode,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data?.ok) {
      return {
        ok: true,
        orderId: data?.order_id || data?.order?.order_id || `ord_${Date.now()}`,
        message:
          data?.message ||
          `${mode === 'live' ? 'KALSHI LIVE ORDER' : 'PAPER ORDER'}: ${req.count}x ${req.side} on ${req.ticker} @ ${req.priceCents}¢`,
      };
    }
    if (mode === 'live') {
      return {
        ok: false,
        message: data?.error || `Live Kalshi order rejected (HTTP ${res.status}).`,
      };
    }
  } catch (err) {
    if (mode === 'live') {
      return {
        ok: false,
        message:
          err instanceof Error
            ? `Live Kalshi order failed: ${err.message}`
            : 'Live Kalshi order failed due to network error.',
      };
    }
  }
  return {
    ok: true,
    orderId: `paper_${Date.now()}`,
    message: `PAPER ORDER — Simulated ${req.count}x ${req.side} on ${req.ticker} @ ${req.priceCents}¢`,
  };
}
