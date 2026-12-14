export interface FloorMarketQuote {
  ticker: string;
  yesAskCents: number;
  noAskCents: number;
  edgeCents?: number;
  momentumPct?: number;
}

export type ChatAssetChannel = 'ALL' | 'BTC' | 'ETH' | 'SOL' | 'DOGE' | 'XRP';

export const CHAT_ASSET_CHANNELS: readonly ChatAssetChannel[] = [
  'ALL',
  'BTC',
  'ETH',
  'SOL',
  'DOGE',
  'XRP',
] as const;

export const LIVE_CHAT_MAX_CHARS = 280;
export const LIVE_CHAT_COOLDOWN_MS = 3000;
export const LIVE_CHAT_MAX_SLIP_CHARS = 120;

export interface FloorChatMessage {
  id: string;
  uid: string;
  displayName: string;
  channel: ChatAssetChannel;
  text: string;
  tradeSlip: string;
  createdAtMs: number;
  isSim?: boolean;
}

export interface TradeSlipSource {
  ticker: string;
  side: 'YES' | 'NO';
  qty: number;
  priceCents: number;
  pnlUsd?: number;
}

/**
 * Normalizes user chat input into safe plain text (strips control chars,
 * collapses excessive whitespace, trims, and enforces the 280-char hard cap).
 * React renders all message text as plain text nodes (never dangerouslySetInnerHTML).
 */
export function sanitizeChatText(raw: string): string {
  const withoutControl = String(raw || '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/\r?\n+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return withoutControl.slice(0, LIVE_CHAT_MAX_CHARS);
}

export function normalizeChatChannel(input: unknown): ChatAssetChannel {
  const upper = String(input || 'ALL').trim().toUpperCase();
  if (
    upper === 'BTC' ||
    upper === 'ETH' ||
    upper === 'SOL' ||
    upper === 'DOGE' ||
    upper === 'XRP'
  ) {
    return upper;
  }
  return 'ALL';
}

export function inferChannelFromTicker(ticker: string): ChatAssetChannel {
  const upper = String(ticker || '').toUpperCase();
  if (upper.includes('BTC')) return 'BTC';
  if (upper.includes('ETH')) return 'ETH';
  if (upper.includes('SOL')) return 'SOL';
  if (upper.includes('DOGE')) return 'DOGE';
  if (upper.includes('XRP')) return 'XRP';
  return 'ALL';
}

export function validateChatDraft(input: {
  text: string;
  nowMs: number;
  lastSentAtMs: number;
  cooldownMs?: number;
}): { ok: true; text: string } | { ok: false; error: string; remainingMs?: number } {
  const cooldownMs = input.cooldownMs ?? LIVE_CHAT_COOLDOWN_MS;
  const elapsed = input.nowMs - input.lastSentAtMs;
  if (input.lastSentAtMs > 0 && elapsed < cooldownMs) {
    const remainingMs = Math.max(0, cooldownMs - elapsed);
    const remainingSec = Math.ceil(remainingMs / 1000);
    return {
      ok: false,
      error: `Slow down — wait ${remainingSec}s before posting again.`,
      remainingMs,
    };
  }

  const rawTrimmed = String(input.text || '').trim();
  if (rawTrimmed.length === 0) {
    return { ok: false, error: 'Enter a message before sending.' };
  }
  if (rawTrimmed.length > LIVE_CHAT_MAX_CHARS) {
    return {
      ok: false,
      error: `Messages are limited to ${LIVE_CHAT_MAX_CHARS} characters.`,
    };
  }

  const clean = sanitizeChatText(rawTrimmed);
  if (!clean) {
    return { ok: false, error: 'Enter a message before sending.' };
  }
  return { ok: true, text: clean };
}

export function formatTradeSlipCard(source: TradeSlipSource | null): string {
  if (!source || !source.ticker) return '';
  const cleanTicker = String(source.ticker)
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 32);
  const side = source.side === 'NO' ? 'NO' : 'YES';
  const qty = Math.max(1, Math.min(9999, Math.round(Number(source.qty) || 1)));
  const cents = Math.max(1, Math.min(99, Math.round(Number(source.priceCents) || 50)));
  const pnlSuffix =
    typeof source.pnlUsd === 'number' && Number.isFinite(source.pnlUsd)
      ? ` · ${source.pnlUsd >= 0 ? '+' : '-'}$${Math.abs(source.pnlUsd).toFixed(2)}`
      : '';
  return `${cleanTicker} · ${side} ${qty}x @ ${cents}¢${pnlSuffix}`.slice(
    0,
    LIVE_CHAT_MAX_SLIP_CHARS
  );
}

export function filterFloorMessagesByChannel(
  messages: FloorChatMessage[],
  activeChannel: ChatAssetChannel
): FloorChatMessage[] {
  if (activeChannel === 'ALL') return messages;
  return messages.filter(
    (msg) =>
      msg.channel === activeChannel ||
      (msg.tradeSlip && inferChannelFromTicker(msg.tradeSlip) === activeChannel)
  );
}

export function canDeleteFloorMessage(input: {
  messageUid: string;
  currentUid: string | null | undefined;
  isOwner: boolean;
}): boolean {
  if (!input.currentUid) return false;
  if (input.isOwner) return true;
  return input.messageUid === input.currentUid;
}

const PAPER_SIM_HANDLES = [
  'VegaDesk_Sim',
  'TapeReader15m',
  'SpreadSniper_Sim',
  'DeltaNeutral_Pit',
  'MicroScalp_Sim',
  'GammaFloor_Sim',
];

/**
 * Generates realistic, clearly labeled Paper Mode simulated trading pit messages
 * reacting to the current 15-minute market quotes. NEVER used in Live Mode.
 */
export function buildInitialPaperSimMessages(
  markets: FloorMarketQuote[],
  nowMs: number = Date.now()
): FloorChatMessage[] {
  const findMarket = (prefix: string) =>
    markets.find((m) => m.ticker.toUpperCase().startsWith(prefix)) || null;

  const btc = findMarket('KXBTC15M');
  const eth = findMarket('KXETH15M');
  const sol = findMarket('KXSOL15M');
  const doge = findMarket('KXDOGE15M');
  const xrp = findMarket('KXXRP15M');

  const btcAsk = btc?.yesAskCents ?? 58;
  const ethAsk = eth?.yesAskCents ?? 54;
  const solAsk = sol?.yesAskCents ?? 49;
  const dogeAsk = doge?.yesAskCents ?? 46;
  const xrpAsk = xrp?.yesAskCents ?? 52;

  return [
    {
      id: 'sim_boot_1',
      uid: 'sim_pit_1',
      displayName: 'VegaDesk_Sim',
      channel: 'BTC',
      text: `BTC 15m YES printing ${btcAsk}¢ with tight book — watching for a sweep above 62¢ before expiry.`,
      tradeSlip: `${btc?.ticker || 'KXBTC15M'} · YES 2x @ ${btcAsk}¢`,
      createdAtMs: nowMs - 180_000,
      isSim: true,
    },
    {
      id: 'sim_boot_2',
      uid: 'sim_pit_2',
      displayName: 'TapeReader15m',
      channel: 'ETH',
      text: `ETH lagging BTC slightly at ${ethAsk}¢ YES. Fading overextensions near the 68¢ band cap.`,
      tradeSlip: `${eth?.ticker || 'KXETH15M'} · NO 1x @ ${Math.max(1, 100 - ethAsk)}¢`,
      createdAtMs: nowMs - 125_000,
      isSim: true,
    },
    {
      id: 'sim_boot_3',
      uid: 'sim_pit_3',
      displayName: 'SpreadSniper_Sim',
      channel: 'SOL',
      text: `SOL orderbook thinned out around ${solAsk}¢ — quick 1-contract scalp entry with 82¢ auto-TP armed.`,
      tradeSlip: `${sol?.ticker || 'KXSOL15M'} · YES 1x @ ${solAsk}¢`,
      createdAtMs: nowMs - 75_000,
      isSim: true,
    },
    {
      id: 'sim_boot_4',
      uid: 'sim_pit_4',
      displayName: 'DeltaNeutral_Pit',
      channel: 'DOGE',
      text: `DOGE 15m holding ${dogeAsk}¢ mid while XRP sits at ${xrpAsk}¢. Paper Pit keeping risk above the $0.50 floor.`,
      tradeSlip: `${doge?.ticker || 'KXDOGE15M'} · YES 1x @ ${dogeAsk}¢`,
      createdAtMs: nowMs - 30_000,
      isSim: true,
    },
  ];
}

export function createPaperSimTickMessage(
  markets: FloorMarketQuote[],
  tickIndex: number,
  nowMs: number = Date.now()
): FloorChatMessage {
  const pool: FloorMarketQuote[] =
    markets.length > 0
      ? markets
      : [
          {
            ticker: 'KXBTC15M',
            yesAskCents: 56,
            noAskCents: 44,
            momentumPct: 1.4,
          },
        ];

  const target = pool[Math.abs(tickIndex) % pool.length];
  const channel = inferChannelFromTicker(target.ticker);
  const handle = PAPER_SIM_HANDLES[Math.abs(tickIndex) % PAPER_SIM_HANDLES.length];
  const bullish = (target.momentumPct ?? target.edgeCents ?? 0) >= 0 || target.yesAskCents >= 52;
  const side: 'YES' | 'NO' = bullish ? 'YES' : 'NO';
  const entryCents = Math.max(
    1,
    Math.min(99, Math.round(bullish ? target.yesAskCents : target.noAskCents))
  );
  const qty = (Math.abs(tickIndex) % 3) + 1;

  const templates = bullish
    ? [
        `${channel === 'ALL' ? target.ticker : channel} 15m lifting to ${target.yesAskCents}¢ YES — momentum bids stepping up.`,
        `Taking a ${qty}x YES fill on ${target.ticker} at ${entryCents}¢ inside the 25¢–68¢ band.`,
        `Orderflow leaning bullish on ${target.ticker} (${target.yesAskCents}¢). Watching for early 82¢ exit.`,
      ]
    : [
        `${channel === 'ALL' ? target.ticker : channel} 15m softening to ${target.yesAskCents}¢ YES — nibbling NO at ${entryCents}¢.`,
        `Fading the spike on ${target.ticker} with ${qty}x NO @ ${entryCents}¢.`,
        `Mean-reversion print on ${target.ticker}: NO side looking cleaner at ${entryCents}¢.`,
      ];

  const text = templates[Math.abs(tickIndex) % templates.length];

  return {
    id: `sim_tick_${nowMs}_${tickIndex}`,
    uid: `sim_pit_${Math.abs(tickIndex) % PAPER_SIM_HANDLES.length}`,
    displayName: handle,
    channel,
    text: sanitizeChatText(text),
    tradeSlip: formatTradeSlipCard({
      ticker: target.ticker,
      side,
      qty,
      priceCents: entryCents,
    }),
    createdAtMs: nowMs,
    isSim: true,
  };
}
