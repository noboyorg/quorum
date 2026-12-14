import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import {
  BASELINE_API_RATE_LIMIT_MAX_PER_MIN,
  buildHealthPayload,
  createGracefulShutdownHandler,
  resolveDistIndexStatus,
  shouldApplyApiRateLimitAndBotGuard,
  writeFileAtomically,
} from './serverHardening';
import { checkSlidingWindowRateLimitAndBotGuard } from '../src/simulation/engine';

test('buildHealthPayload returns expected quorum health shape', () => {
  const payload = buildHealthPayload('production', 42, '2026-12-07T18:00:00.000Z');
  assert.deepEqual(payload, {
    ok: true,
    service: 'quorum',
    env: 'production',
    uptimeSec: 42,
    timestamp: '2026-12-07T18:00:00.000Z',
  });
});

test('writeFileAtomically writes cleanly under concurrent calls and leaves no .tmp files', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'quorum-atomic-test-'));
  const target = path.join(dir, 'runtime-flags.json');
  try {
    await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        Promise.resolve().then(() => {
          writeFileAtomically(target, JSON.stringify({ seq: i, ok: true }));
        })
      )
    );
    const parsed = JSON.parse(fs.readFileSync(target, 'utf8')) as { seq: number; ok: boolean };
    assert.equal(parsed.ok, true);
    assert.equal(typeof parsed.seq, 'number');

    const remainingFiles = fs.readdirSync(dir);
    assert.deepEqual(remainingFiles, ['runtime-flags.json']);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('writeFileAtomically cleans up temp file when rename fails', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'quorum-atomic-err-'));
  // Make the target path an existing directory so renameSync throws EISDIR/EPERM
  const targetDir = path.join(dir, 'occupied-dir');
  fs.mkdirSync(targetDir);
  try {
    assert.throws(() => {
      writeFileAtomically(targetDir, '{"test":true}\n');
    });
    const remainingFiles = fs.readdirSync(dir);
    assert.deepEqual(remainingFiles, ['occupied-dir']);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('resolveDistIndexStatus detects missing vs existing dist/index.html', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'quorum-dist-guard-'));
  try {
    const missing = resolveDistIndexStatus(dir);
    assert.equal(missing.exists, false);
    assert.equal(missing.indexPath, path.join(dir, 'index.html'));

    fs.writeFileSync(path.join(dir, 'index.html'), '<!doctype html><html></html>', 'utf8');
    const present = resolveDistIndexStatus(dir);
    assert.equal(present.exists, true);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('createGracefulShutdownHandler closes idle connections immediately and all connections before exit', async () => {
  const events: string[] = [];
  const fakeHttpServer = {
    closeIdleConnections: () => {
      events.push('closeIdleConnections');
    },
    closeAllConnections: () => {
      events.push('closeAllConnections');
    },
    close: (cb?: () => void) => {
      events.push('http.close');
      setTimeout(() => cb?.(), 5);
    },
  };
  const fakeViteServer = {
    close: async () => {
      events.push('vite.close');
    },
  };

  await new Promise<void>((resolve) => {
    const shutdown = createGracefulShutdownHandler({
      httpServer: fakeHttpServer,
      getViteServer: () => fakeViteServer,
      onExit: (code) => {
        events.push(`exit:${code}`);
        resolve();
      },
      forceTimeoutMs: 500,
    });

    shutdown();
    // Duplicate signals should be ignored once shutdown is already in progress
    shutdown();
  });

  assert.deepEqual(events, [
    'closeIdleConnections',
    'http.close',
    'vite.close',
    'closeAllConnections',
    'exit:0',
  ]);
});

test('index.html, robots.txt, and sitemap.xml use QUORUM and https://quorums.ai.studio/', () => {
  const indexHtml = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
  assert.ok(indexHtml.includes('<link rel="canonical" href="https://quorums.ai.studio/"'));
  assert.ok(indexHtml.includes('<meta property="og:site_name" content="QUORUM"'));
  assert.ok(indexHtml.includes('<meta property="og:title" content="QUORUM'));
  assert.ok(indexHtml.includes('<meta property="og:url" content="https://quorums.ai.studio/"'));
  assert.ok(indexHtml.includes('<meta property="og:image" content="https://quorums.ai.studio/'));
  assert.ok(indexHtml.includes('<meta name="twitter:title" content="QUORUM'));
  assert.ok(indexHtml.includes('"@type": "SoftwareApplication"'));
  assert.ok(indexHtml.includes('"name": "QUORUM"'));
  assert.ok(!/krypt-trader\.io/i.test(indexHtml));
  assert.ok(!/KRYPT TRADER/i.test(indexHtml));

  const robotsTxt = fs.readFileSync(path.resolve(process.cwd(), 'public/robots.txt'), 'utf8');
  assert.ok(robotsTxt.includes('https://quorums.ai.studio/sitemap.xml'));
  assert.ok(!/krypt-trader\.io/i.test(robotsTxt));

  const sitemapXml = fs.readFileSync(path.resolve(process.cwd(), 'public/sitemap.xml'), 'utf8');
  assert.ok(sitemapXml.includes('https://quorums.ai.studio/'));
  assert.ok(!/krypt-trader\.io/i.test(sitemapXml));
});

test('shouldApplyApiRateLimitAndBotGuard never runs on app loads, static assets, SPA routes, or /api/health', () => {
  assert.equal(BASELINE_API_RATE_LIMIT_MAX_PER_MIN, 600);
  assert.equal(shouldApplyApiRateLimitAndBotGuard('GET', '/'), false);
  assert.equal(shouldApplyApiRateLimitAndBotGuard('HEAD', '/'), false);
  assert.equal(shouldApplyApiRateLimitAndBotGuard('GET', '/index.html'), false);
  assert.equal(shouldApplyApiRateLimitAndBotGuard('GET', '/assets/index-abc123.js'), false);
  assert.equal(shouldApplyApiRateLimitAndBotGuard('GET', '/favicon.ico'), false);
  assert.equal(shouldApplyApiRateLimitAndBotGuard('GET', '/favicon.svg'), false);
  assert.equal(shouldApplyApiRateLimitAndBotGuard('GET', '/api/health'), false);
  assert.equal(shouldApplyApiRateLimitAndBotGuard('HEAD', '/api/health'), false);
  assert.equal(shouldApplyApiRateLimitAndBotGuard('GET', '/api/krypt-data'), false);
  assert.equal(shouldApplyApiRateLimitAndBotGuard('GET', '/api/kalshi/env'), false);
  assert.equal(shouldApplyApiRateLimitAndBotGuard('GET', '/api/saas/state'), false);

  // Mutating and heavy endpoints remain guarded
  assert.equal(shouldApplyApiRateLimitAndBotGuard('POST', '/api/orders/place'), true);
  assert.equal(shouldApplyApiRateLimitAndBotGuard('POST', '/api/keys/kalshi'), true);
  assert.equal(shouldApplyApiRateLimitAndBotGuard('DELETE', '/api/keys/revoke'), true);
  assert.equal(shouldApplyApiRateLimitAndBotGuard('GET', '/api/ground-market'), true);
  assert.equal(shouldApplyApiRateLimitAndBotGuard('POST', '/api/council/evaluate'), true);
});

test('checkSlidingWindowRateLimitAndBotGuard allows GoogleHC, AI Studio verifier, curl, node, and empty UAs with 600/min default', () => {
  const allowedAgents = [
    '',
    'curl/8.5.0',
    'node',
    'undici',
    'GoogleHC/1.0',
    'Google-Cloud-Run/1.0',
    'AIStudio-App-Verifier/1.0',
  ];
  for (const ua of allowedAgents) {
    const res = checkSlidingWindowRateLimitAndBotGuard({
      ip: '10.0.0.1',
      route: '/api/orders/place',
      userAgent: ua,
      recentTimestampsMs: [],
      nowMs: 100_000,
    });
    assert.equal(res.allowed, true, `Expected UA "${ua}" to be allowed`);
    assert.equal(res.statusCode, 200);
    assert.equal(res.blockedByBotGuard, false);
    assert.equal(res.remainingRequests, 599);
  }
});
