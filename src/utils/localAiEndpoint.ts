export const DEFAULT_LOCAL_OLLAMA_BASE_URL = 'http://127.0.0.1:11434/v1';

export const SAFE_LOCAL_MODEL_PRESETS = [
  'llama3.2:3b',
  'qwen2.5:7b',
  'deepseek-r1:8b',
  'gemma3:4b',
] as const;

export type SafeLocalModelPreset = (typeof SAFE_LOCAL_MODEL_PRESETS)[number];

export const DEFAULT_LOCAL_AI_PROBE_TIMEOUT_MS = 1500;

const ALLOWED_LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]']);
const STRICT_LOOPBACK_URL_RE =
  /^http:\/\/(127\.0\.0\.1|localhost|\[::1\]):([1-9][0-9]{0,4})(\/v1)?\/?$/i;
const LOCAL_MODEL_NAME_RE = /^[a-zA-Z0-9][a-zA-Z0-9._:/-]{0,79}$/;
const MAX_PROBE_RESPONSE_BYTES = 512 * 1024;
const MAX_RETURNED_MODELS = 100;

export interface LoopbackUrlValidationResult {
  ok: boolean;
  baseUrl?: string;
  error?: string;
}

export interface LocalModelSanitizeResult {
  ok: boolean;
  model?: string;
  error?: string;
}

export interface LocalAiProbeResult {
  ok: boolean;
  reachable: boolean;
  baseUrl: string;
  models: string[];
  error?: string;
}

/**
 * Strictly validates a loopback-only OpenAI-compatible local AI base URL.
 * Allows only:
 * - http://127.0.0.1:<port>[/v1]
 * - http://localhost:<port>[/v1]
 * - http://[::1]:<port>[/v1]
 * with port 1..65535, http scheme only, no userinfo, no query, no hash.
 */
export function validateLoopbackLocalAiBaseUrl(
  rawUrl: string
): LoopbackUrlValidationResult {
  if (typeof rawUrl !== 'string') {
    return { ok: false, error: 'Local AI base URL must be a string.' };
  }

  if (/[\u0000-\u001f\u007f\\]/.test(rawUrl)) {
    return { ok: false, error: 'Local AI base URL contains invalid characters.' };
  }

  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { ok: false, error: 'Local AI base URL is required.' };
  }

  if (/[\s@?#]/.test(trimmed)) {
    return {
      ok: false,
      error: 'Local AI base URL must not contain whitespace, credentials, query, or hash.',
    };
  }

  const match = STRICT_LOOPBACK_URL_RE.exec(trimmed);
  if (!match) {
    return {
      ok: false,
      error:
        'Only loopback http URLs are allowed (http://127.0.0.1:<port>[/v1], http://localhost:<port>[/v1], or http://[::1]:<port>[/v1]).',
    };
  }

  const rawPort = match[2];
  const rawPath = match[3];
  if (rawPath !== undefined && rawPath !== '/v1') {
    return { ok: false, error: 'Only optional lowercase /v1 base path is allowed.' };
  }

  const portNum = Number(rawPort);
  if (!Number.isInteger(portNum) || portNum < 1 || portNum > 65535) {
    return { ok: false, error: 'Local AI port must be between 1 and 65535.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: 'Invalid local AI base URL.' };
  }

  if (parsed.protocol !== 'http:') {
    return { ok: false, error: 'Local AI base URL must use http:// on loopback.' };
  }

  if (parsed.username !== '' || parsed.password !== '') {
    return { ok: false, error: 'Embedded credentials are not allowed in local AI base URL.' };
  }

  if (parsed.search !== '' || parsed.hash !== '') {
    return { ok: false, error: 'Query strings and fragments are not allowed in local AI base URL.' };
  }

  if (!ALLOWED_LOOPBACK_HOSTS.has(parsed.hostname)) {
    return { ok: false, error: 'Only loopback hosts (127.0.0.1, localhost, [::1]) are allowed.' };
  }

  const effectiveParsedPort = parsed.port || '80';
  if (effectiveParsedPort !== rawPort) {
    return { ok: false, error: 'Local AI port validation mismatch.' };
  }

  if (
    parsed.pathname !== '' &&
    parsed.pathname !== '/' &&
    parsed.pathname !== '/v1' &&
    parsed.pathname !== '/v1/'
  ) {
    return { ok: false, error: 'Only optional /v1 base path is allowed.' };
  }

  const suffix = rawPath === '/v1' ? '/v1' : '';
  return {
    ok: true,
    baseUrl: `http://${parsed.hostname}:${portNum}${suffix}`,
  };
}

/**
 * Validates and normalizes a local model identifier (Ollama / LM Studio).
 * Allows [a-zA-Z0-9._:/-] up to 80 chars, rejecting blanks and injection/traversal patterns.
 */
export function sanitizeLocalModelName(raw: string): LocalModelSanitizeResult {
  if (typeof raw !== 'string') {
    return { ok: false, error: 'Model name must be a string.' };
  }

  if (/[\u0000-\u001f\u007f]/.test(raw)) {
    return { ok: false, error: 'Model name contains invalid control characters.' };
  }

  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, error: 'Model name is required.' };
  }

  if (
    !LOCAL_MODEL_NAME_RE.test(trimmed) ||
    trimmed.includes('..') ||
    trimmed.includes('//') ||
    trimmed.endsWith('/')
  ) {
    return {
      ok: false,
      error:
        'Model name must be 1-80 characters using only letters, digits, dots, underscores, colons, slashes, or hyphens.',
    };
  }

  return { ok: true, model: trimmed };
}

/**
 * Probes a validated loopback OpenAI-compatible local AI endpoint's /models route.
 * Never throws; enforces strict SSRF loopback checks, blocks redirects, and applies an abort timeout.
 */
export async function probeLocalAiEndpoint(
  baseUrl: string,
  timeoutMs: number = DEFAULT_LOCAL_AI_PROBE_TIMEOUT_MS
): Promise<LocalAiProbeResult> {
  const validation = validateLoopbackLocalAiBaseUrl(baseUrl);
  if (!validation.ok || !validation.baseUrl) {
    return {
      ok: false,
      reachable: false,
      baseUrl: '',
      models: [],
      error: validation.error || 'Invalid loopback local AI base URL.',
    };
  }

  const normalizedBaseUrl = validation.baseUrl;
  const effectiveTimeoutMs =
    typeof timeoutMs === 'number' && Number.isFinite(timeoutMs) && timeoutMs > 0
      ? Math.min(Math.max(Math.floor(timeoutMs), 50), 10000)
      : DEFAULT_LOCAL_AI_PROBE_TIMEOUT_MS;

  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort();
  }, effectiveTimeoutMs);

  try {
    const response = await fetch(`${normalizedBaseUrl}/models`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      redirect: 'error',
      signal: controller.signal,
    });

    if (!response.ok) {
      return {
        ok: false,
        reachable: true,
        baseUrl: normalizedBaseUrl,
        models: [],
        error: `Local AI endpoint returned HTTP ${response.status}.`,
      };
    }

    const contentLengthHeader = response.headers.get('content-length');
    if (contentLengthHeader) {
      const contentLength = Number(contentLengthHeader);
      if (Number.isFinite(contentLength) && contentLength > MAX_PROBE_RESPONSE_BYTES) {
        return {
          ok: false,
          reachable: true,
          baseUrl: normalizedBaseUrl,
          models: [],
          error: 'Local AI /models response exceeded maximum allowed size.',
        };
      }
    }

    const rawBody = await response.text();
    if (rawBody.length > MAX_PROBE_RESPONSE_BYTES) {
      return {
        ok: false,
        reachable: true,
        baseUrl: normalizedBaseUrl,
        models: [],
        error: 'Local AI /models response exceeded maximum allowed size.',
      };
    }

    let payload: unknown;
    try {
      payload = JSON.parse(rawBody);
    } catch {
      return {
        ok: false,
        reachable: true,
        baseUrl: normalizedBaseUrl,
        models: [],
        error: 'Local AI endpoint returned invalid JSON.',
      };
    }

    const models: string[] = [];
    const seen = new Set<string>();
    const rawData =
      payload && typeof payload === 'object' && Array.isArray((payload as { data?: unknown }).data)
        ? (payload as { data: unknown[] }).data
        : [];

    for (const entry of rawData) {
      const rawId =
        entry && typeof entry === 'object' && typeof (entry as { id?: unknown }).id === 'string'
          ? (entry as { id: string }).id
          : '';
      if (!rawId) continue;
      const sanitized = sanitizeLocalModelName(rawId);
      if (sanitized.ok && sanitized.model && !seen.has(sanitized.model)) {
        seen.add(sanitized.model);
        models.push(sanitized.model);
        if (models.length >= MAX_RETURNED_MODELS) break;
      }
    }

    return {
      ok: true,
      reachable: true,
      baseUrl: normalizedBaseUrl,
      models,
    };
  } catch (err) {
    const isAbort =
      err instanceof Error && (err.name === 'AbortError' || err.name === 'TimeoutError');
    return {
      ok: false,
      reachable: false,
      baseUrl: normalizedBaseUrl,
      models: [],
      error: isAbort
        ? `Local AI endpoint timed out after ${effectiveTimeoutMs}ms.`
        : 'Local AI endpoint is unreachable.',
    };
  } finally {
    clearTimeout(timer);
  }
}
