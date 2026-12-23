import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {
  DEFAULT_LOCAL_OLLAMA_BASE_URL,
  SAFE_LOCAL_MODEL_PRESETS,
  probeLocalAiEndpoint,
  sanitizeLocalModelName,
  validateLoopbackLocalAiBaseUrl,
} from './localAiEndpoint.ts';

function listenLoopback(handler: http.RequestListener): Promise<{
  server: http.Server;
  port: number;
  baseUrl: string;
}> {
  return new Promise((resolve, reject) => {
    const server = http.createServer(handler);
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (!addr || typeof addr === 'string') {
        reject(new Error('Failed to bind ephemeral loopback port'));
        return;
      }
      resolve({
        server,
        port: addr.port,
        baseUrl: `http://127.0.0.1:${addr.port}/v1`,
      });
    });
  });
}

function closeServer(server: http.Server): Promise<void> {
  return new Promise((resolve) => server.close(() => resolve()));
}

test('defaults and safe model presets contain only standard open-source models', () => {
  assert.equal(DEFAULT_LOCAL_OLLAMA_BASE_URL, 'http://127.0.0.1:11434/v1');
  assert.deepEqual(SAFE_LOCAL_MODEL_PRESETS, [
    'llama3.2:3b',
    'qwen2.5:7b',
    'deepseek-r1:8b',
    'gemma3:4b',
  ]);
  for (const preset of SAFE_LOCAL_MODEL_PRESETS) {
    assert.equal(sanitizeLocalModelName(preset).ok, true);
    assert.doesNotMatch(preset, /abliterat|uncensored|jailbreak/i);
  }
});

test('validateLoopbackLocalAiBaseUrl allows valid loopback URLs and normalizes trailing slash and casing', () => {
  const validCases: Array<[string, string]> = [
    ['http://127.0.0.1:11434/v1', 'http://127.0.0.1:11434/v1'],
    ['http://127.0.0.1:11434/v1/', 'http://127.0.0.1:11434/v1'],
    ['http://127.0.0.1:11434', 'http://127.0.0.1:11434'],
    ['http://127.0.0.1:11434/', 'http://127.0.0.1:11434'],
    ['http://localhost:1234/v1', 'http://localhost:1234/v1'],
    ['http://LOCALHOST:1234', 'http://localhost:1234'],
    ['http://[::1]:11434/v1', 'http://[::1]:11434/v1'],
    ['http://[::1]:8080', 'http://[::1]:8080'],
    ['http://127.0.0.1:80/v1', 'http://127.0.0.1:80/v1'],
    ['http://127.0.0.1:65535/v1', 'http://127.0.0.1:65535/v1'],
    ['http://127.0.0.1:1/v1', 'http://127.0.0.1:1/v1'],
    ['  http://127.0.0.1:11434/v1  ', 'http://127.0.0.1:11434/v1'],
  ];

  for (const [input, expected] of validCases) {
    const res = validateLoopbackLocalAiBaseUrl(input);
    assert.equal(res.ok, true, `expected valid for ${input}: ${res.error}`);
    assert.equal(res.baseUrl, expected);
  }
});

test('validateLoopbackLocalAiBaseUrl rejects SSRF vectors, metadata IPs, LAN IPs, userinfo, and bad schemes', () => {
  const rejectedCases = [
    '',
    '   ',
    'http://169.254.169.254/latest/meta-data/',
    'http://169.254.169.254:80/v1',
    'http://10.0.0.1:11434/v1',
    'http://192.168.1.10:11434/v1',
    'http://172.16.0.5:11434/v1',
    'http://0.0.0.0:11434/v1',
    'http://[::]:11434/v1',
    'http://[::ffff:127.0.0.1]:11434/v1',
    'http://evil.com:11434/v1',
    'http://localhost.evil.com:11434/v1',
    'http://127.0.0.1.nip.io:11434/v1',
    'http://localhost.:11434/v1',
    'http://0x7f000001:11434/v1',
    'http://2130706433:11434/v1',
    'http://127.1:11434/v1',
    'http://user:pass@127.0.0.1:11434/v1',
    'http://localhost:11434@evil.com/v1',
    'http://127.0.0.1:11434\\@evil.com/v1',
    'https://127.0.0.1:11434/v1',
    'https://evil.com',
    'file:///etc/passwd',
    'ftp://127.0.0.1:21/v1',
    'http://127.0.0.1/v1',
    'http://127.0.0.1:0/v1',
    'http://127.0.0.1:011434/v1',
    'http://127.0.0.1:65536/v1',
    'http://127.0.0.1:11434/v1?x=1',
    'http://127.0.0.1:11434/v1#frag',
    'http://127.0.0.1:11434/v2',
    'http://127.0.0.1:11434/V1',
    'http://127.0.0.1:11434/v1/../admin',
    'http://127.0.0.1:11434/v1\nX-Injected: 1',
  ];

  for (const input of rejectedCases) {
    const res = validateLoopbackLocalAiBaseUrl(input);
    assert.equal(res.ok, false, `expected rejection for ${JSON.stringify(input)}`);
    assert.equal(res.baseUrl, undefined);
    assert.ok(res.error && res.error.length > 0);
  }
});

test('sanitizeLocalModelName accepts valid Ollama/LM Studio IDs and rejects blank or injection chars', () => {
  const validModels = [
    'llama3.2:3b',
    'qwen2.5:7b-instruct-q4_K_M',
    'deepseek-r1:8b',
    'gemma3:4b',
    'lmstudio-community/Llama-3.2-3B-Instruct-GGUF',
    'a',
    'a'.repeat(80),
  ];
  for (const model of validModels) {
    const res = sanitizeLocalModelName(model);
    assert.equal(res.ok, true, `expected valid model ${model}: ${res.error}`);
    assert.equal(res.model, model);
  }

  const invalidModels = [
    '',
    '   ',
    'a'.repeat(81),
    'llama3.2:3b; rm -rf /',
    'llama3.2:3b && whoami',
    '$(id)',
    '`id`',
    'llama3.2:3b\nINJECT=1',
    'llama3.2:3b\0evil',
    '../etc/passwd',
    '-flag-injection',
    '/leading-slash',
    'trailing-slash/',
    'model//double',
    'model with spaces',
    'model"quote',
    "model'quote",
    'model<script>',
  ];
  for (const model of invalidModels) {
    const res = sanitizeLocalModelName(model);
    assert.equal(res.ok, false, `expected rejection for model ${JSON.stringify(model)}`);
    assert.equal(res.model, undefined);
  }
});

test('probeLocalAiEndpoint blocks SSRF URLs without throwing or contacting external hosts', async () => {
  const res = await probeLocalAiEndpoint('http://169.254.169.254:80/v1');
  assert.equal(res.ok, false);
  assert.equal(res.reachable, false);
  assert.equal(res.baseUrl, '');
  assert.deepEqual(res.models, []);
  assert.match(res.error || '', /loopback/i);
});

test('probeLocalAiEndpoint parses OpenAI-compat /models, sanitizes IDs, and deduplicates', async () => {
  const { server, baseUrl } = await listenLoopback((req, res) => {
    if (req.url === '/v1/models') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          object: 'list',
          data: [
            { id: 'llama3.2:3b' },
            { id: 'qwen2.5:7b' },
            { id: 'llama3.2:3b' },
            { id: 'bad;injection' },
          ],
        })
      );
      return;
    }
    res.writeHead(404);
    res.end('not found');
  });

  try {
    const res = await probeLocalAiEndpoint(baseUrl, 1500);
    assert.equal(res.ok, true);
    assert.equal(res.reachable, true);
    assert.equal(res.baseUrl, baseUrl);
    assert.deepEqual(res.models, ['llama3.2:3b', 'qwen2.5:7b']);
    assert.equal(res.error, undefined);
  } finally {
    await closeServer(server);
  }
});

test('probeLocalAiEndpoint handles offline port, HTTP errors, redirects, invalid JSON, and timeout cleanly', async () => {
  // Offline closed port (bind then immediately close)
  const temp = await listenLoopback((_req, res) => {
    res.writeHead(200);
    res.end('{}');
  });
  await closeServer(temp.server);

  const offlineRes = await probeLocalAiEndpoint(temp.baseUrl, 500);
  assert.equal(offlineRes.ok, false);
  assert.equal(offlineRes.reachable, false);
  assert.equal(offlineRes.baseUrl, temp.baseUrl);
  assert.deepEqual(offlineRes.models, []);
  assert.ok(offlineRes.error);

  // HTTP 500 response
  const errSrv = await listenLoopback((_req, res) => {
    res.writeHead(500, { 'Content-Type': 'text/plain' });
    res.end('boom');
  });
  try {
    const errRes = await probeLocalAiEndpoint(errSrv.baseUrl, 500);
    assert.equal(errRes.ok, false);
    assert.equal(errRes.reachable, true);
    assert.match(errRes.error || '', /HTTP 500/);
  } finally {
    await closeServer(errSrv.server);
  }

  // Redirect must be blocked (SSRF guard)
  const redirectSrv = await listenLoopback((_req, res) => {
    res.writeHead(302, { Location: 'http://169.254.169.254/latest/meta-data/' });
    res.end();
  });
  try {
    const redirRes = await probeLocalAiEndpoint(redirectSrv.baseUrl, 500);
    assert.equal(redirRes.ok, false);
    assert.equal(redirRes.reachable, false);
    assert.deepEqual(redirRes.models, []);
  } finally {
    await closeServer(redirectSrv.server);
  }

  // Invalid JSON
  const badJsonSrv = await listenLoopback((_req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end('not-json');
  });
  try {
    const badJsonRes = await probeLocalAiEndpoint(badJsonSrv.baseUrl, 500);
    assert.equal(badJsonRes.ok, false);
    assert.equal(badJsonRes.reachable, true);
    assert.match(badJsonRes.error || '', /invalid JSON/i);
  } finally {
    await closeServer(badJsonSrv.server);
  }

  // Timeout via AbortController
  let slowResRef: http.ServerResponse | null = null;
  const slowSrv = await listenLoopback((_req, res) => {
    slowResRef = res;
  });
  try {
    const timeoutRes = await probeLocalAiEndpoint(slowSrv.baseUrl, 80);
    assert.equal(timeoutRes.ok, false);
    assert.equal(timeoutRes.reachable, false);
    assert.match(timeoutRes.error || '', /timed out/i);
  } finally {
    slowResRef?.destroy();
    await closeServer(slowSrv.server);
  }
});
