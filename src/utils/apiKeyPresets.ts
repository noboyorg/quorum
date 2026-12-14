export type ApiKeyPresetKalshiEnv = 'demo' | 'prod' | 'sim';

/**
 * Strictly non-secret API Key preset metadata.
 * NEVER includes raw .pem private keys, OpenAI/Anthropic/Gemini/DeepSeek/OpenRouter
 * API keys, or Bot Control tokens.
 */
export interface ApiKeyPreset {
  id: string;
  name: string;
  kalshiEnv: ApiKeyPresetKalshiEnv;
  maskedKeyIdLabel: string;
  referralCode: string;
  updatedAt: string;
}

export interface ApiKeyPresetSaveInput {
  name: string;
  kalshiEnv: ApiKeyPresetKalshiEnv;
  maskedKeyIdLabel: string;
  referralCode: string;
}

export interface PresetStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const API_KEY_PRESETS_STORAGE_KEY = 'quorum_api_key_presets_v1';
export const MAX_API_KEY_PRESETS = 20;

const ALLOWED_KALSHI_ENVS = new Set<ApiKeyPresetKalshiEnv>(['demo', 'prod', 'sim']);

// Patterns that indicate secret material that must NEVER be written to browser storage
const FORBIDDEN_SECRET_PATTERNS: RegExp[] = [
  /-----BEGIN\s+[A-Z0-9\s]+-----/i,
  /PRIVATE\s+KEY/i,
  /\bsk-[A-Za-z0-9_-]{8,}/i,
  /\bsk-ant-[A-Za-z0-9_-]{6,}/i,
  /\bsk-or-[A-Za-z0-9_-]{6,}/i,
  /\bsk_(?:live|test)_[A-Za-z0-9]{8,}/i,
  /\bAIza[0-9A-Za-z_-]{12,}/,
  /\bghp_[A-Za-z0-9]{16,}/,
  /\bxox[baprs]-[A-Za-z0-9-]{10,}/i,
  /\bbotctl_[A-Za-z0-9_-]{6,}/i,
  /\bquorum-[A-Za-z0-9_-]{8,}/i,
  /\bbearer\s+[A-Za-z0-9._-]{12,}/i,
];

const MASKED_KEY_LABEL_PATTERN = /^[A-Za-z0-9_-]{2,6}\.{3}[A-Za-z0-9_-]{2,6}$/;

export function containsForbiddenSecretMaterial(raw: string): boolean {
  const value = String(raw || '');
  if (!value.trim()) return false;
  return FORBIDDEN_SECRET_PATTERNS.some((re) => re.test(value));
}

export function sanitizePresetName(raw: string): string {
  const cleaned = String(raw || '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, 48);
  if (!cleaned || containsForbiddenSecretMaterial(cleaned)) {
    return '';
  }
  return cleaned;
}

export function sanitizeKalshiEnv(raw: unknown): ApiKeyPresetKalshiEnv {
  if (raw === 'demo' || raw === 'prod' || raw === 'sim') {
    return raw;
  }
  return 'demo';
}

/**
 * Guarantees only a short masked Key ID label (e.g. "2a78...68ae") is stored.
 * Any raw PEM, AI key, Bot Control token, or unmasked full key is scrubbed/masked.
 */
export function sanitizeMaskedKeyIdLabel(raw: string): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed || trimmed.toLowerCase() === 'unconfigured') {
    return 'Unconfigured';
  }
  if (containsForbiddenSecretMaterial(trimmed)) {
    return 'Unconfigured';
  }
  // Reject multi-line or overly long values that look like certificates or tokens
  if (/[\r\n]/.test(trimmed) || trimmed.length > 96) {
    return 'Unconfigured';
  }
  if (MASKED_KEY_LABEL_PATTERN.test(trimmed)) {
    return trimmed;
  }
  // If user pasted an unmasked Kalshi Key ID (e.g. UUID), mask it to first4...last4
  const safeChars = trimmed.replace(/[^A-Za-z0-9_-]/g, '');
  if (safeChars.length >= 8) {
    return `${safeChars.slice(0, 4)}...${safeChars.slice(-4)}`;
  }
  if (safeChars.length >= 3) {
    return `${safeChars.slice(0, 2)}...${safeChars.slice(-2)}`;
  }
  return 'Unconfigured';
}

export function sanitizeReferralCode(raw: string): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed || containsForbiddenSecretMaterial(trimmed)) {
    return '';
  }
  return trimmed
    .replace(/[^A-Za-z0-9_-]/g, '')
    .toUpperCase()
    .slice(0, 32);
}

/**
 * Whitelists strictly the 6 non-secret fields and discards any extra properties.
 */
export function toSafePersistedPreset(raw: unknown): ApiKeyPreset | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const name = sanitizePresetName(typeof obj.name === 'string' ? obj.name : '');
  if (!name) return null;

  const rawId = typeof obj.id === 'string' ? obj.id.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 48) : '';
  const id = rawId || `preset_${name.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 24)}`;

  const kalshiEnv: ApiKeyPresetKalshiEnv = ALLOWED_KALSHI_ENVS.has(
    obj.kalshiEnv as ApiKeyPresetKalshiEnv
  )
    ? (obj.kalshiEnv as ApiKeyPresetKalshiEnv)
    : 'demo';

  const maskedKeyIdLabel = sanitizeMaskedKeyIdLabel(
    typeof obj.maskedKeyIdLabel === 'string' ? obj.maskedKeyIdLabel : ''
  );
  const referralCode = sanitizeReferralCode(
    typeof obj.referralCode === 'string' ? obj.referralCode : ''
  );

  const rawUpdatedAt = typeof obj.updatedAt === 'string' ? obj.updatedAt : '';
  const parsedDate = rawUpdatedAt ? Date.parse(rawUpdatedAt) : NaN;
  const updatedAt = Number.isFinite(parsedDate)
    ? new Date(parsedDate).toISOString()
    : new Date().toISOString();

  return {
    id,
    name,
    kalshiEnv,
    maskedKeyIdLabel,
    referralCode,
    updatedAt,
  };
}

export const DEFAULT_API_KEY_PRESETS: ReadonlyArray<ApiKeyPreset> = [
  {
    id: 'starter_kalshi_demo',
    name: 'Kalshi Demo Desk',
    kalshiEnv: 'demo',
    maskedKeyIdLabel: '2a78...68ae',
    referralCode: 'KRYPTNEGRI',
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
  {
    id: 'starter_kalshi_prod',
    name: 'Kalshi Production Vault',
    kalshiEnv: 'prod',
    maskedKeyIdLabel: '2a78...68ae',
    referralCode: 'KRYPTNEGRI',
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
];

function getDefaultLocalStorage(): PresetStorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Ignore restricted storage environments
  }
  return null;
}

function writePresetsSafely(
  presets: ApiKeyPreset[],
  storage: PresetStorageLike | null
): void {
  if (!storage) return;
  const safeList = presets
    .map((p) => toSafePersistedPreset(p))
    .filter((p): p is ApiKeyPreset => p !== null)
    .slice(0, MAX_API_KEY_PRESETS);

  const serialized = JSON.stringify(safeList);
  if (containsForbiddenSecretMaterial(serialized)) {
    throw new Error('Refused to persist preset payload containing sensitive secret material.');
  }
  try {
    storage.setItem(API_KEY_PRESETS_STORAGE_KEY, serialized);
  } catch {
    // Ignore storage quota errors
  }
}

export function loadApiKeyPresets(
  storage: PresetStorageLike | null = getDefaultLocalStorage()
): ApiKeyPreset[] {
  if (!storage) {
    return DEFAULT_API_KEY_PRESETS.map((p) => ({ ...p }));
  }
  try {
    const raw = storage.getItem(API_KEY_PRESETS_STORAGE_KEY);
    if (!raw) {
      return DEFAULT_API_KEY_PRESETS.map((p) => ({ ...p }));
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return DEFAULT_API_KEY_PRESETS.map((p) => ({ ...p }));
    }
    const cleaned = parsed
      .map((item) => toSafePersistedPreset(item))
      .filter((item): item is ApiKeyPreset => item !== null)
      .slice(0, MAX_API_KEY_PRESETS);
    return cleaned;
  } catch {
    return DEFAULT_API_KEY_PRESETS.map((p) => ({ ...p }));
  }
}

export function saveApiKeyPreset(
  input: ApiKeyPresetSaveInput,
  storage: PresetStorageLike | null = getDefaultLocalStorage(),
  nowIso: string = new Date().toISOString()
): { ok: true; preset: ApiKeyPreset; presets: ApiKeyPreset[] } | { ok: false; error: string } {
  const rawName = String(input?.name || '').trim();
  if (!rawName) {
    return { ok: false, error: 'Please enter a preset name before saving.' };
  }
  if (containsForbiddenSecretMaterial(rawName)) {
    return {
      ok: false,
      error: 'Preset name looks like a private key or API secret. Enter a plain label instead.',
    };
  }
  const cleanName = sanitizePresetName(rawName);
  if (!cleanName) {
    return { ok: false, error: 'Please enter a valid non-secret preset name.' };
  }

  const existing = loadApiKeyPresets(storage);
  const existingByName = existing.find(
    (item) => item.name.toLowerCase() === cleanName.toLowerCase()
  );

  const safePreset = toSafePersistedPreset({
    id:
      existingByName?.id ||
      `preset_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    name: cleanName,
    kalshiEnv: sanitizeKalshiEnv(input.kalshiEnv),
    maskedKeyIdLabel: sanitizeMaskedKeyIdLabel(input.maskedKeyIdLabel),
    referralCode: sanitizeReferralCode(input.referralCode),
    updatedAt: nowIso,
  });

  if (!safePreset) {
    return { ok: false, error: 'Unable to save preset metadata.' };
  }

  const nextPresets = [
    safePreset,
    ...existing.filter((item) => item.id !== safePreset.id),
  ].slice(0, MAX_API_KEY_PRESETS);

  writePresetsSafely(nextPresets, storage);
  return { ok: true, preset: safePreset, presets: nextPresets };
}

export function deleteApiKeyPreset(
  presetId: string,
  storage: PresetStorageLike | null = getDefaultLocalStorage()
): ApiKeyPreset[] {
  const existing = loadApiKeyPresets(storage);
  const nextPresets = existing.filter((item) => item.id !== presetId);
  writePresetsSafely(nextPresets, storage);
  return nextPresets;
}
