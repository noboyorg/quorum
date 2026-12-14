import test from 'node:test';
import assert from 'node:assert/strict';
import {
  API_KEY_PRESETS_STORAGE_KEY,
  containsForbiddenSecretMaterial,
  deleteApiKeyPreset,
  loadApiKeyPresets,
  sanitizeMaskedKeyIdLabel,
  saveApiKeyPreset,
  type PresetStorageLike,
} from './apiKeyPresets';

function createMemoryStorage(): PresetStorageLike & { dump(): Record<string, string> } {
  const map = new Map<string, string>();
  return {
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
    removeItem(key: string) {
      map.delete(key);
    },
    dump() {
      return Object.fromEntries(map.entries());
    },
  };
}

test('saves, reloads, overwrites by name, and deletes non-secret API key presets', () => {
  const storage = createMemoryStorage();

  // Loads deterministic starter presets before any custom write
  const initial = loadApiKeyPresets(storage);
  assert.equal(initial.length, 2);

  // Rejects blank preset name
  const blankRes = saveApiKeyPreset(
    {
      name: '   ',
      kalshiEnv: 'demo',
      maskedKeyIdLabel: '2a78...68ae',
      referralCode: 'KRYPTNEGRI',
    },
    storage
  );
  assert.equal(blankRes.ok, false);

  // Saves a custom preset with masked Key ID label
  const saved = saveApiKeyPreset(
    {
      name: 'NYC Morning Desk',
      kalshiEnv: 'prod',
      maskedKeyIdLabel: '9c11...4f2e',
      referralCode: 'kryptnegri',
    },
    storage,
    '2026-12-10T12:00:00.000Z'
  );
  assert.equal(saved.ok, true);
  if (saved.ok) {
    assert.equal(saved.preset.name, 'NYC Morning Desk');
    assert.equal(saved.preset.kalshiEnv, 'prod');
    assert.equal(saved.preset.maskedKeyIdLabel, '9c11...4f2e');
    assert.equal(saved.preset.referralCode, 'KRYPTNEGRI');
  }

  // Persists across reload
  const reloaded = loadApiKeyPresets(storage);
  assert.equal(reloaded[0].name, 'NYC Morning Desk');
  assert.equal(reloaded.length, 3);

  // Overwrites existing preset with matching name (case-insensitive)
  const updated = saveApiKeyPreset(
    {
      name: 'nyc morning desk',
      kalshiEnv: 'demo',
      maskedKeyIdLabel: 'ab12...cd34',
      referralCode: 'DESK2026',
    },
    storage,
    '2026-12-10T12:30:00.000Z'
  );
  assert.equal(updated.ok, true);
  assert.equal(loadApiKeyPresets(storage).length, 3);
  assert.equal(loadApiKeyPresets(storage)[0].kalshiEnv, 'demo');
  assert.equal(loadApiKeyPresets(storage)[0].referralCode, 'DESK2026');

  // Deletes preset cleanly
  if (updated.ok) {
    const afterDelete = deleteApiKeyPreset(updated.preset.id, storage);
    assert.equal(afterDelete.length, 2);
    assert.equal(
      afterDelete.some((p) => p.id === updated.preset.id),
      false
    );
  }
});

test('SECURITY: never writes raw .pem private keys, AI API keys, or Bot Control tokens into storage', () => {
  const storage = createMemoryStorage();
  const fakePem = '-----BEGIN RSA PRIVATE KEY-----\nMIIEpAIBAAKCAQEA123456\n-----END RSA PRIVATE KEY-----';
  const fakeOpenAi = 'sk-proj-abc1234567890secret';
  const fakeAnthropic = 'sk-ant-api03-abc1234567890secret';
  const fakeGemini = 'AIzaSyDummySecretKey1234567890';
  const fakeDeepSeek = 'sk-deepseek987654321secret';
  const fakeBotToken = 'quorum-live-9876543210d3a1';

  // Even if extra secret fields are smuggled onto the input object, they must be stripped
  const maliciousInput = {
    name: 'Audit Preset',
    kalshiEnv: 'demo' as const,
    maskedKeyIdLabel: '2a78c491-9e2b-47d2-b831-0f9e81a468ae',
    referralCode: 'KRYPTNEGRI',
    kalshiPrivateKeyPem: fakePem,
    openaiApiKey: fakeOpenAi,
    anthropicApiKey: fakeAnthropic,
    geminiApiKey: fakeGemini,
    deepseekApiKey: fakeDeepSeek,
    botctlApiToken: fakeBotToken,
  };

  const res = saveApiKeyPreset(maliciousInput, storage);
  assert.equal(res.ok, true);

  const rawStored = storage.getItem(API_KEY_PRESETS_STORAGE_KEY) || '';
  assert.ok(rawStored.length > 0);
  assert.equal(rawStored.includes('BEGIN RSA PRIVATE KEY'), false);
  assert.equal(rawStored.includes(fakeOpenAi), false);
  assert.equal(rawStored.includes(fakeAnthropic), false);
  assert.equal(rawStored.includes(fakeGemini), false);
  assert.equal(rawStored.includes(fakeDeepSeek), false);
  assert.equal(rawStored.includes(fakeBotToken), false);
  // Full unmasked UUID Key ID must be auto-masked before persistence
  assert.equal(rawStored.includes('2a78c491-9e2b-47d2-b831-0f9e81a468ae'), false);
  assert.equal(rawStored.includes('2a78...68ae'), true);

  // Verify stored objects contain strictly the 6 allowed non-secret keys
  const parsed = JSON.parse(rawStored) as Array<Record<string, unknown>>;
  const allowedKeys = new Set([
    'id',
    'name',
    'kalshiEnv',
    'maskedKeyIdLabel',
    'referralCode',
    'updatedAt',
  ]);
  for (const preset of parsed) {
    for (const key of Object.keys(preset)) {
      assert.equal(allowedKeys.has(key), true, `Unexpected key "${key}" persisted in preset`);
    }
  }

  // Attempting to paste secrets into preset name or masked key label is rejected/scrubbed
  assert.equal(containsForbiddenSecretMaterial(fakePem), true);
  assert.equal(containsForbiddenSecretMaterial(fakeOpenAi), true);
  assert.equal(containsForbiddenSecretMaterial(fakeAnthropic), true);
  assert.equal(containsForbiddenSecretMaterial(fakeGemini), true);
  assert.equal(containsForbiddenSecretMaterial(fakeBotToken), true);

  const secretNameAttempt = saveApiKeyPreset(
    {
      name: fakeOpenAi,
      kalshiEnv: 'demo',
      maskedKeyIdLabel: '2a78...68ae',
      referralCode: 'KRYPTNEGRI',
    },
    storage
  );
  assert.equal(secretNameAttempt.ok, false);

  assert.equal(sanitizeMaskedKeyIdLabel(fakePem), 'Unconfigured');
  assert.equal(sanitizeMaskedKeyIdLabel(fakeGemini), 'Unconfigured');
  assert.equal(sanitizeMaskedKeyIdLabel(fakeBotToken), 'Unconfigured');
});
