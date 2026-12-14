import * as THREE from 'three';
import { COUNCIL_MEMBERS } from '../simulation/engine';

export function createCrtMonitorTexture(index: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#07140C';
  ctx.fillRect(0, 0, 256, 192);

  // Subtle CRT scanlines
  ctx.fillStyle = 'rgba(34, 197, 94, 0.05)';
  for (let y = 0; y < 192; y += 4) {
    ctx.fillRect(0, y, 256, 2);
  }

  ctx.strokeStyle = '#22C55E';
  ctx.lineWidth = 2;
  ctx.strokeRect(4, 4, 248, 184);

  if (index % 2 === 0) {
    // Waveform / bar chart CRT
    ctx.fillStyle = '#22C55E';
    ctx.font = 'bold 14px "JetBrains Mono", monospace';
    ctx.fillText(`KALSHI_FEED_0${index + 1}`, 14, 26);

    ctx.strokeStyle = '#22C55E';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (let x = 0; x <= 220; x += 8) {
      const y = 95 + Math.sin(x * 0.06 + index * 1.4) * 32 + Math.cos(x * 0.13) * 14;
      if (x === 0) ctx.moveTo(16 + x, y);
      else ctx.lineTo(16 + x, y);
    }
    ctx.stroke();

    // Bottom bars
    for (let b = 0; b < 12; b++) {
      const h = 14 + ((b * 19 + index * 11) % 36);
      ctx.fillStyle = b % 3 === 0 ? '#22C55E' : '#15803D';
      ctx.fillRect(16 + b * 18, 174 - h, 12, h);
    }
  } else {
    // Terminal text CRT
    ctx.fillStyle = '#22C55E';
    ctx.font = 'bold 13px "JetBrains Mono", monospace';
    const lines = [
      `> MCP_AGENT_BUS #0${index}`,
      '------------------------',
      '#1 BTC > $100K: 26c NO',
      'GREED: ALL IN. +$25.32',
      'DOUBT: seen this movie',
      'THE Q: edge 11.1c',
      'RISK: TARGET ACQUIRED',
      'STATUS: VOTING_ACTIVE _',
    ];
    lines.forEach((line, i) => {
      ctx.fillText(line, 14, 28 + i * 20);
    });
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function drawWhoCalledItCanvas(
  canvas: HTMLCanvasElement,
  accuracyOverrides?: Record<string, number>
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.fillStyle = '#0B0719';
  ctx.fillRect(0, 0, 512, 360);

  ctx.strokeStyle = '#7E22CE';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 504, 352);

  ctx.fillStyle = '#F8FAFC';
  ctx.font = 'bold 24px "Space Grotesk", sans-serif';
  ctx.fillText('WHO CALLED IT?', 24, 42);

  ctx.fillStyle = '#A78BFA';
  ctx.font = '14px "JetBrains Mono", monospace';
  ctx.fillText('call accuracy · settled trades', 248, 41);

  const enriched = COUNCIL_MEMBERS.map((m) => {
    const shortId = m.id === 'THE QUANT' ? 'QUANT' : m.id;
    const acc =
      accuracyOverrides?.[m.id] ??
      accuracyOverrides?.[shortId] ??
      m.accuracy;
    return { ...m, accuracy: Number(Number(acc).toFixed(1)) };
  });

  const sorted = [...enriched].sort((a, b) => b.accuracy - a.accuracy);
  sorted.forEach((m, idx) => {
    const y = 76 + idx * 44;
    ctx.fillStyle = '#E2E8F0';
    ctx.font = 'bold 18px "JetBrains Mono", monospace';
    ctx.fillText(m.id === 'THE QUANT' ? 'QUANT' : m.id, 24, y + 20);

    // Track bar background
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.fillRect(165, y + 4, 240, 22);

    // Colored fill bar
    const fillW = Math.max(8, Math.min(240, (m.accuracy / 100) * 240));
    ctx.fillStyle = m.barColor;
    ctx.fillRect(165, y + 4, fillW, 22);

    // Percentage
    ctx.fillStyle = m.barColor;
    ctx.font = 'bold 19px "JetBrains Mono", monospace';
    ctx.fillText(`${m.accuracy.toFixed(1)}%`, 416, y + 21);
  });
}

export function createWhoCalledItTexture(
  accuracyOverrides?: Record<string, number>
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 360;
  drawWhoCalledItCanvas(canvas, accuracyOverrides);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function updateWhoCalledItTexture(
  tex: THREE.CanvasTexture,
  accuracyOverrides?: Record<string, number>
): void {
  const canvas = tex.image as HTMLCanvasElement | undefined;
  if (!canvas || typeof canvas.getContext !== 'function') return;
  drawWhoCalledItCanvas(canvas, accuracyOverrides);
  tex.needsUpdate = true;
}

export function createCouncilPlaqueTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#3E2412';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#B45309';
  ctx.lineWidth = 8;
  ctx.strokeRect(6, 6, 500, 116);

  ctx.fillStyle = '#FACC15';
  ctx.font = 'bold 54px "Space Grotesk", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('THE COUNCIL', 256, 66);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createRiskStripeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#E4E4E7' : '#18181B';
    ctx.fillRect(i * 32, 0, 32, 256);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export function createTableFeltTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Deep, dark matte casino olive-green (#2E5A1C)
  ctx.fillStyle = '#2E5A1C';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle thin radar lines (#84CC16, opacity 0.35)
  ctx.strokeStyle = 'rgba(132, 204, 22, 0.35)';
  ctx.lineWidth = 1.75;
  [60, 120, 180, 236].forEach((r) => {
    ctx.beginPath();
    ctx.arc(256, 256, r, 0, Math.PI * 2);
    ctx.stroke();
  });

  for (let a = 0; a < 12; a++) {
    const rad = (a / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(256, 256);
    ctx.lineTo(256 + Math.cos(rad) * 240, 256 + Math.sin(rad) * 240);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createTableStampTexture(approved: boolean): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, 512, 160);
  const color = approved ? '#10B981' : '#EF4444';
  ctx.strokeStyle = color;
  ctx.lineWidth = 6;
  ctx.strokeRect(12, 12, 488, 136);
  ctx.lineWidth = 3;
  ctx.strokeRect(24, 24, 464, 112);

  ctx.fillStyle = color;
  ctx.font = 'bold 64px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(approved ? 'APPROVED' : 'REJECTED', 256, 82);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createOrderBookWallTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#090514';
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = '#EC4899';
  ctx.lineWidth = 3;
  ctx.strokeRect(3, 3, 250, 122);

  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#00F59B' : '#FF3B5C';
    ctx.fillRect(16, 16 + i * 16, 80 + ((i * 29) % 120), 10);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSoftParticleSpriteTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, 64, 64);

  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.28, 'rgba(233, 213, 255, 0.85)');
  grad.addColorStop(0.62, 'rgba(168, 85, 247, 0.28)');
  grad.addColorStop(1.0, 'rgba(168, 85, 247, 0.0)');

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(32, 32, 30, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

