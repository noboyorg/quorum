import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import {
  getNextDpadFocusIndex,
  resolveWorkspaceMaxWidthClass,
  shouldUseLowPowerHeroFallback,
} from './responsiveDeviceGuards';

test('resolveWorkspaceMaxWidthClass caps standard views at 1840px and Multi-Monitor at 2400px', () => {
  assert.equal(resolveWorkspaceMaxWidthClass('Dashboard'), 'max-w-[1840px] mx-auto');
  assert.equal(resolveWorkspaceMaxWidthClass('History'), 'max-w-[1840px] mx-auto');
  assert.equal(resolveWorkspaceMaxWidthClass('Multi-Monitor'), 'max-w-[2400px] mx-auto');
});

test('shouldUseLowPowerHeroFallback activates on reduced motion, missing WebGL, or runtime WebGL failure', () => {
  assert.equal(
    shouldUseLowPowerHeroFallback({ prefersReducedMotion: false, webglSupported: true, webglFailed: false }),
    false
  );
  assert.equal(
    shouldUseLowPowerHeroFallback({ prefersReducedMotion: true, webglSupported: true, webglFailed: false }),
    true
  );
  assert.equal(
    shouldUseLowPowerHeroFallback({ prefersReducedMotion: false, webglSupported: false, webglFailed: false }),
    true
  );
  assert.equal(
    shouldUseLowPowerHeroFallback({ prefersReducedMotion: false, webglSupported: true, webglFailed: true }),
    true
  );
});

test('getNextDpadFocusIndex wraps cleanly forward and backward for TV remote navigation', () => {
  assert.equal(getNextDpadFocusIndex(0, 3, 'next'), 1);
  assert.equal(getNextDpadFocusIndex(2, 3, 'next'), 0);
  assert.equal(getNextDpadFocusIndex(0, 3, 'prev'), 2);
  assert.equal(getNextDpadFocusIndex(-1, 3, 'next'), 0);
  assert.equal(getNextDpadFocusIndex(-1, 3, 'prev'), 2);
  assert.equal(getNextDpadFocusIndex(0, 0, 'next'), -1);
});

test('public/manifest.json and index.html provide valid standalone PWA install metadata', () => {
  const manifestPath = path.resolve(process.cwd(), 'public/manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as {
    name: string;
    short_name: string;
    display: string;
    background_color: string;
    theme_color: string;
    icons: Array<{ src: string; sizes: string; purpose?: string }>;
  };
  assert.equal(manifest.name, 'QUORUM');
  assert.equal(manifest.short_name, 'QUORUM');
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.background_color, '#050807');
  assert.equal(manifest.theme_color, '#050807');
  assert.ok(manifest.icons.some((i) => i.sizes === '192x192'));
  assert.ok(manifest.icons.some((i) => i.sizes === '512x512' && i.purpose === 'any'));
  assert.ok(manifest.icons.some((i) => i.sizes === '512x512' && i.purpose === 'maskable'));

  const indexHtml = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
  assert.ok(indexHtml.includes('<link rel="manifest" href="/manifest.json"'));
  assert.ok(indexHtml.includes('<meta name="apple-mobile-web-app-capable" content="yes"'));
  assert.ok(indexHtml.includes('<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png"'));
});
