// ---------------------------------------------------------------------------
// QUORUM Verified Proof-of-Council & Trade Receipt PNG Card Renderer
// ---------------------------------------------------------------------------

export interface ShareCardPayload {
  title: string;
  subtitle?: string;
  ticker: string;
  side: 'YES' | 'NO';
  priceCents: number;
  outcomeLabel: string;
  pnlUsd?: number;
  edgeCents?: number;
  councilSummary?: string;
  modeLabel: 'PAPER SIM' | 'LIVE KALSHI';
  referralUrl: string;
  kalshiPromoCode?: string;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

export function drawShareCardCanvas(
  canvas: HTMLCanvasElement,
  payload: ShareCardPayload
): void {
  const W = 1200;
  const H = 675;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Background Obsidian Base
  ctx.fillStyle = '#0D0D0C';
  ctx.fillRect(0, 0, W, H);

  // Subtle emerald / cyan ambient glow
  const glow = ctx.createRadialGradient(W * 0.78, H * 0.25, 20, W * 0.78, H * 0.25, 520);
  glow.addColorStop(0, 'rgba(16, 185, 129, 0.22)');
  glow.addColorStop(0.55, 'rgba(6, 182, 212, 0.08)');
  glow.addColorStop(1, 'rgba(13, 13, 12, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // Outer card frame
  drawRoundedRect(ctx, 28, 28, W - 56, H - 56, 24);
  ctx.strokeStyle = 'rgba(36, 36, 34, 1)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Top emerald accent bar
  ctx.fillStyle = '#10B981';
  ctx.fillRect(68, 56, 56, 6);

  // Header brand + mode badge
  ctx.fillStyle = '#F5F5F3';
  ctx.font = '700 32px "Space Grotesk", "Plus Jakarta Sans", sans-serif';
  ctx.fillText('QUORUM', 68, 108);

  ctx.fillStyle = '#A1A09A';
  ctx.font = '500 18px "JetBrains Mono", monospace';
  ctx.fillText(payload.title.toUpperCase(), 228, 106);

  const badgeText = payload.modeLabel;
  const isLive = payload.modeLabel === 'LIVE KALSHI';
  drawRoundedRect(ctx, W - 260, 74, 192, 42, 21);
  ctx.fillStyle = isLive ? 'rgba(16, 185, 129, 0.16)' : 'rgba(245, 158, 11, 0.16)';
  ctx.fill();
  ctx.strokeStyle = isLive ? '#10B981' : '#F59E0B';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = isLive ? '#34D399' : '#FCD34D';
  ctx.font = '700 16px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(badgeText, W - 164, 101);
  ctx.textAlign = 'left';

  // Ticker & Side headline
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 46px "JetBrains Mono", monospace';
  ctx.fillText(`${payload.ticker}  ·  ${payload.side} @ ${payload.priceCents}¢`, 68, 206);

  if (payload.subtitle) {
    ctx.fillStyle = '#A1A09A';
    ctx.font = '400 22px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(payload.subtitle.slice(0, 82), 68, 250);
  }

  // Primary Metric Panel
  drawRoundedRect(ctx, 68, 294, W - 136, 196, 18);
  ctx.fillStyle = '#141413';
  ctx.fill();
  ctx.strokeStyle = '#242422';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const hasPnl = typeof payload.pnlUsd === 'number';
  const metricPositive = hasPnl
    ? (payload.pnlUsd ?? 0) >= 0
    : (payload.edgeCents ?? 0) >= 3.5;

  const mainValue = hasPnl
    ? `${(payload.pnlUsd ?? 0) >= 0 ? '+' : '-'}$${Math.abs(payload.pnlUsd ?? 0).toFixed(2)}`
    : typeof payload.edgeCents === 'number'
      ? `${payload.edgeCents >= 0 ? '+' : ''}${payload.edgeCents.toFixed(1)}¢ EV`
      : payload.outcomeLabel;

  ctx.fillStyle = '#A1A09A';
  ctx.font = '600 16px "JetBrains Mono", monospace';
  ctx.fillText(hasPnl ? 'REALIZED SETTLEMENT' : 'POST-FEE EDGE TELEMETRY', 98, 338);

  ctx.fillStyle = metricPositive ? '#10B981' : '#EF4444';
  ctx.font = '700 72px "JetBrains Mono", monospace';
  ctx.fillText(mainValue, 98, 422);

  ctx.fillStyle = '#F5F5F3';
  ctx.font = '600 22px "JetBrains Mono", monospace';
  ctx.fillText(payload.outcomeLabel, 98, 464);

  if (payload.councilSummary) {
    ctx.fillStyle = '#22D3EE';
    ctx.font = '600 20px "JetBrains Mono", monospace';
    ctx.textAlign = 'right';
    ctx.fillText(payload.councilSummary.slice(0, 44), W - 98, 464);
    ctx.textAlign = 'left';
  }

  // Footer Attribution & Promo
  ctx.fillStyle = '#94A3B8';
  ctx.font = '600 18px "JetBrains Mono", monospace';
  ctx.fillText(payload.referralUrl.slice(0, 62), 68, 578);

  if (payload.kalshiPromoCode) {
    ctx.fillStyle = '#10B981';
    ctx.textAlign = 'right';
    ctx.fillText(`KALSHI BONUS CODE: ${payload.kalshiPromoCode}`, W - 68, 578);
    ctx.textAlign = 'left';
  }

  ctx.fillStyle = '#6E6D68';
  ctx.font = '500 14px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(
    'Non-custodial quantitative telemetry · Historical/simulated outcomes do not guarantee future results',
    68,
    616
  );
}
