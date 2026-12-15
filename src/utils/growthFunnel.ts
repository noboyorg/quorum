// ---------------------------------------------------------------------------
// QUORUM Growth, Referral Attribution & Privacy-Safe Funnel Telemetry
// ---------------------------------------------------------------------------

export const ATTRIBUTION_STORAGE_KEY = 'quorum_attribution_v1';
export const QUICKSTART_DISMISSED_STORAGE_KEY = 'quorum_quickstart_dismissed_v1';

export type GrowthFunnelEventName =
  | 'hero_enter'
  | 'paper_trade'
  | 'signup'
  | 'referral_attributed'
  | 'share_card'
  | 'pricing_open'
  | 'checkout_start'
  | 'checkout_complete';

export interface StoredGrowthAttribution {
  ref?: string;
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
  landingPath?: string;
  capturedAtIso: string;
}

const SANITIZE_CODE_RE = /^[A-Za-z0-9_-]{3,32}$/;

export function sanitizeReferralCode(raw?: string | null): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim().toUpperCase();
  if (!SANITIZE_CODE_RE.test(trimmed)) return undefined;
  return trimmed;
}

export function sanitizeUtmTag(raw?: string | null): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim().slice(0, 64);
  if (!trimmed) return undefined;
  return trimmed.replace(/[^A-Za-z0-9_.-]/g, '_');
}

export function captureReferralAndUtmFromUrl(
  search?: string,
  pathname?: string
): StoredGrowthAttribution | null {
  try {
    const queryStr =
      typeof search === 'string'
        ? search
        : typeof window !== 'undefined'
          ? window.location.search
          : '';
    const pathStr =
      typeof pathname === 'string'
        ? pathname
        : typeof window !== 'undefined'
          ? window.location.pathname
          : '/';
    const params = new URLSearchParams(queryStr);
    const ref = sanitizeReferralCode(params.get('ref') || params.get('referral'));
    const utmSource = sanitizeUtmTag(params.get('utm_source'));
    const utmMedium = sanitizeUtmTag(params.get('utm_medium'));
    const utmCampaign = sanitizeUtmTag(params.get('utm_campaign'));

    const existing = getStoredAttribution();
    if (!ref && !utmSource && !utmMedium && !utmCampaign) {
      return existing;
    }

    const next: StoredGrowthAttribution = {
      ref: ref || existing?.ref,
      utm_source: utmSource || existing?.utm_source,
      utm_medium: utmMedium || existing?.utm_medium,
      utm_campaign: utmCampaign || existing?.utm_campaign,
      landingPath: existing?.landingPath || pathStr || '/',
      capturedAtIso: existing?.capturedAtIso || new Date().toISOString(),
    };

    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(ATTRIBUTION_STORAGE_KEY, JSON.stringify(next));
    }
    return next;
  } catch {
    return null;
  }
}

export function getStoredAttribution(): StoredGrowthAttribution | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(ATTRIBUTION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredGrowthAttribution;
    if (!parsed || typeof parsed !== 'object') return null;
    return parsed;
  } catch {
    return null;
  }
}

export function buildUserReferralShareUrl(
  referralCode?: string | null,
  originOverride?: string
): string {
  const cleanOrigin =
    originOverride ||
    (typeof window !== 'undefined' &&
    window.location.origin &&
    !window.location.origin.includes('localhost') &&
    !window.location.origin.includes('127.0.0.1')
      ? window.location.origin
      : 'https://quorums.ai.studio');
  const code = sanitizeReferralCode(referralCode);
  if (!code) {
    return `${cleanOrigin}/`;
  }
  return `${cleanOrigin}/?ref=${encodeURIComponent(code)}`;
}

export function buildXShareIntentUrl(text: string, shareUrl: string): string {
  const u = new URL('https://twitter.com/intent/tweet');
  u.searchParams.set('text', text);
  u.searchParams.set('url', shareUrl);
  return u.toString();
}

export function buildTradeReceiptShareCopy(input: {
  ticker?: string;
  side: 'YES' | 'NO';
  priceCents: number;
  outcomeLabel: string;
  pnlUsd?: number;
  edgeCents?: number;
  modeLabel: 'PAPER SIM' | 'LIVE KALSHI';
  kalshiPromoCode?: string;
  referralUrl: string;
}): string {
  const tickerPart = input.ticker || 'KXBTC15M';
  const metricPart =
    typeof input.pnlUsd === 'number'
      ? `${input.pnlUsd >= 0 ? '+' : '-'}$${Math.abs(input.pnlUsd).toFixed(2)} (${input.outcomeLabel})`
      : typeof input.edgeCents === 'number'
        ? `+${input.edgeCents.toFixed(1)}¢ net EV edge`
        : input.outcomeLabel;
  const promoTag = input.kalshiPromoCode ? ` | Kalshi code: ${input.kalshiPromoCode}` : '';
  return `[${input.modeLabel}] ${tickerPart} ${input.side} @ ${input.priceCents}¢ → ${metricPart} on QUORUM 6-Agent Council Terminal.${promoTag}`;
}

const firedSessionEvents = new Set<string>();

export async function trackGrowthEvent(
  event: GrowthFunnelEventName,
  options?: { oncePerSessionKey?: string; meta?: Record<string, string | number | boolean> }
): Promise<void> {
  try {
    if (options?.oncePerSessionKey) {
      if (firedSessionEvents.has(options.oncePerSessionKey)) return;
      firedSessionEvents.add(options.oncePerSessionKey);
    }
    const attribution = getStoredAttribution();
    await fetch('/api/growth/event', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Krypt-CSRF': '1',
      },
      keepalive: true,
      body: JSON.stringify({
        event,
        ref: attribution?.ref,
        utm_source: attribution?.utm_source,
        utm_medium: attribution?.utm_medium,
        utm_campaign: attribution?.utm_campaign,
        meta: options?.meta,
      }),
    });
  } catch {
    // Non-blocking funnel telemetry; never impact trading or UI flow
  }
}
