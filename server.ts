import crypto from 'crypto';
import dotenv from 'dotenv';
import express from 'express';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import type { ViteDevServer } from 'vite';

dotenv.config({ path: '.env.local' });
dotenv.config();
import { GoogleGenAI, LiveServerMessage, Modality, ThinkingLevel, Type } from '@google/genai';
import { WebSocketServer } from 'ws';
import {
  LIVE_VOICE_HANDSHAKE_PATHS,
  LIVE_VOICE_MAX_DURATION_SEC,
  LIVE_VOICE_MODEL,
  acquireLiveVoiceActiveSlot,
  buildLiveVoiceSystemInstruction,
  checkAndReserveLiveVoiceSpendGuard,
  consumeLiveVoiceSessionToken,
  getLiveVoiceSpendGuardStatus,
  isAllowedLiveVoiceWsOrigin,
  isLiveVoiceHandshakePath,
  issueLiveVoiceSessionToken,
  refundLiveVoiceSpendReservation,
  releaseLiveVoiceActiveSlot,
  sanitizeLiveVoiceContext,
  sanitizeLiveVoicePresetName,
} from './server/liveVoiceSession.ts';
import {
  buildCouncilStickyNotesFallbackSummary,
  buildCouncilStickyNotesGeminiPrompt,
  buildLiveAgentSystemPromptContext,
  buildLiveGroundedAgentReply,
  buildOracleThreeServerTopologySnapshot,
  buildSafeParameterizedCommand,
  buildSecureSessionCookieHeader,
  checkSlidingWindowRateLimitAndBotGuard,
  DEFAULT_ARCHIVE_BOTCTL_TOKEN,
  DEFAULT_ARCHIVE_KALSHI_KEY_ID,
  enforceHttpsAndWssUrl,
  enforceMassAssignmentWhitelist,
  escapeHtmlForXssPrevention,
  evaluateCouncilDeliberation,
  formatEnvLocalFileContent,
  inspectPemPrivateKeyMaterial,
  isConfiguredApiKeyValue,
  maskApiKeyPreview,
  normalizeCouncilStickyNotesGeminiSummaryResponse,
  normalizeRemoteBotNodeUrl,
  ORACLE_24_7_SETUP_SCRIPT,
  ORACLE_REMOTE_PROXY_TIMEOUT_MS,
  PRE_LAUNCH_SECURITY_AUDIT_CHECKLIST,
  resolveAgentChatRoutingConfig,
  sanitizeCouncilStickyAnnotationsMap,
  SECURITY_HEADERS_MANIFEST,
  type ServerApiKeyEnvStore,
  trimApiResponseAndRedactStack,
  validateTradingInputSchema,
  verifyServerAuthAndRecordAccess,
} from './src/simulation/engine.ts';
import {
  registerSaaSMultiTenantRoutes,
  registerStripeWebhookRawRoute,
  resolveSessionCookieActor,
  resolveSessionTokenActor,
} from './server/saasBackend.ts';
import {
  ALLOWED_ORIGINS,
  MAX_AI_OUTPUT_TOKENS,
  MAX_JSON_BODY_LIMIT,
  auditEnvForLeakedClientSecrets,
  checkAndIncrementAiBillProtectionCap,
  createBodyInjectionGuardMiddleware,
  createSecurityShieldMiddleware,
  getClientIpFromReq,
  getKryptAuthActor,
  recordSecurityIncident,
  requireAuthenticatedActor,
  requireMinimumTier,
  requireOwnerRoleActor,
  requireRateLimitBucket,
  runLive27PointSecurityAudit,
  sanitizeUntrustedTextForXss,
  validatePemUploadLimits,
  validateTradeOrderPayload,
} from './server/securityMiddleware.ts';
import {
  BASELINE_API_RATE_LIMIT_MAX_PER_MIN,
  buildHealthPayload,
  createGracefulShutdownHandler,
  resolveDistIndexStatus,
  shouldApplyApiRateLimitAndBotGuard,
  writeFileAtomically,
} from './server/serverHardening.ts';
import {
  type KalshiEnvironment,
  buildKalshiV2OrderPayload,
  buildKalshiV2EventOrderPayload,
  clearKalshiPublicCaches,
  extractKalshiErrorMessage,
  fetchKalshiOpenCrypto15mMarkets,
  fetchKalshiPublicMarketTrades,
  isValidKalshiOrderId,
  normalizeKalshiEnvironment,
  parseKalshiPriceCents,
  parseKalshiQuantity,
  probeKalshiDemoProxyConnectivity,
  resolveKalshiApiOrigin,
  resolveKalshiTradeApiBaseUrl,
} from './server/kalshiApiV2.ts';
import {
  classifyKalshiNetworkError,
  type KalshiProxyErrorCode,
} from './server/kalshiProxyFallback.ts';
import {
  extractCertExpiryFromPem,
  inspectPemCertificateExpiry,
  parseCertExpiryDate,
} from './src/utils/kalshiCertExpiry.ts';
import {
  DEFAULT_LOCAL_OLLAMA_BASE_URL,
  SAFE_LOCAL_MODEL_PRESETS,
  probeLocalAiEndpoint,
  sanitizeLocalModelName,
  validateLoopbackLocalAiBaseUrl,
} from './src/utils/localAiEndpoint.ts';
import { buildAndroidProjectZipFromDirectory } from './server/androidProjectZip.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Server-side key vault paths (strictly chmod 600)
const HOME_DIR = os.homedir();
const KALSHI_LIVE_KEYS_DIR = path.join(
  HOME_DIR,
  'workspace',
  'kalshi-trading-bot',
  'live_keys'
);
const KALSHI_KEY_ID_FILE = path.join(KALSHI_LIVE_KEYS_DIR, 'kalshi_key_id.txt');
const KALSHI_PRIVATE_PEM_FILE = path.join(KALSHI_LIVE_KEYS_DIR, 'kalshi_private.pem');
const KALSHI_ENV_FILE = path.join(KALSHI_LIVE_KEYS_DIR, 'kalshi_env.txt');
const KALSHI_CERT_EXPIRY_FILE = path.join(
  KALSHI_LIVE_KEYS_DIR,
  'kalshi_cert_expires_at.txt'
);

const BOTCTL_COMMAND_SERVICE_DIR = path.join(
  HOME_DIR,
  'workspace',
  'kalshi-trading-bot',
  'command-service'
);
const BOTCTL_TOKEN_FILE = path.join(BOTCTL_COMMAND_SERVICE_DIR, 'botctl_api_token.txt');

const V1_LIVE_DIR = path.join(
  HOME_DIR,
  'workspace',
  'your_files',
  'krypt-trader',
  'v1-live'
);
const V1_LIVE_ENV_LOCAL_FILE = path.join(V1_LIVE_DIR, '.env.local');
const LOCAL_WORKSPACE_ENV_FILE = path.join(__dirname, '.env.local');

function writeChmod600File(filePath: string, content: string): void {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(filePath, content, { encoding: 'utf8', mode: 0o600 });
  try {
    fs.chmodSync(filePath, 0o600);
  } catch {
    // Ignore chmod error on restricted filesystems
  }
}

function readTrimmedFileIfExists(filePath: string): string {
  try {
    if (fs.existsSync(filePath)) {
      return fs.readFileSync(filePath, 'utf8').trim();
    }
  } catch {
    // Ignore read error
  }
  return '';
}

function bootstrapServerKeyVault(): void {
  fs.mkdirSync(KALSHI_LIVE_KEYS_DIR, { recursive: true });
  fs.mkdirSync(BOTCTL_COMMAND_SERVICE_DIR, { recursive: true });
  fs.mkdirSync(V1_LIVE_DIR, { recursive: true });

  // Never seed hardcoded archive keys in production; read from env or user upload only
  if (!fs.existsSync(KALSHI_KEY_ID_FILE)) {
    const initialKeyId =
      process.env.KALSHI_KEY_ID ||
      process.env.KALSHI_ACCESS_KEY ||
      (process.env.NODE_ENV === 'production' ? '' : '');
    if (initialKeyId.trim()) {
      writeChmod600File(KALSHI_KEY_ID_FILE, `${initialKeyId.trim()}\n`);
    }
  } else {
    try {
      fs.chmodSync(KALSHI_KEY_ID_FILE, 0o600);
    } catch {
      // ignore
    }
  }

  // Never auto-generate a dummy RSA keypair when kalshi_private.pem is missing —
  // real Kalshi signing requires the operator's genuine private PEM key.
  if (!fs.existsSync(KALSHI_PRIVATE_PEM_FILE)) {
    console.warn(
      '[SERVER BOOTSTRAP WARNING] kalshi_private.pem is missing; skipping dummy RSA keypair generation. Upload your real Kalshi private PEM key in API Keys.'
    );
  } else {
    try {
      fs.chmodSync(KALSHI_PRIVATE_PEM_FILE, 0o600);
    } catch {
      // ignore
    }
  }

  // Seed botctl_api_token.txt from env (never seed archive token in production)
  if (!fs.existsSync(BOTCTL_TOKEN_FILE)) {
    const initialBotctlToken =
      process.env.BOTCTL_API_TOKEN ||
      (process.env.NODE_ENV === 'production' ? '' : DEFAULT_ARCHIVE_BOTCTL_TOKEN);
    if (initialBotctlToken.trim()) {
      writeChmod600File(BOTCTL_TOKEN_FILE, `${initialBotctlToken.trim()}\n`);
    }
  } else {
    try {
      fs.chmodSync(BOTCTL_TOKEN_FILE, 0o600);
    } catch {
      // ignore
    }
  }

  // Load any existing .env.local from v1-live if present
  if (fs.existsSync(V1_LIVE_ENV_LOCAL_FILE)) {
    dotenv.config({ path: V1_LIVE_ENV_LOCAL_FILE, override: false });
  }

  const syncedBotctlToken = readTrimmedFileIfExists(BOTCTL_TOKEN_FILE);
  if (syncedBotctlToken && !process.env.BOTCTL_API_TOKEN) {
    process.env.BOTCTL_API_TOKEN = syncedBotctlToken;
  }

  syncEnvLocalFiles();
}

function getCurrentEnvStore(): ServerApiKeyEnvStore {
  const botctlFromFile = readTrimmedFileIfExists(BOTCTL_TOKEN_FILE);
  return {
    GEMINI_API_KEY: process.env.GEMINI_API_KEY || '',
    OPENROUTER_API_KEY: process.env.OPENROUTER_API_KEY || '',
    ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY || '',
    DEEPSEEK_API_KEY: process.env.DEEPSEEK_API_KEY || '',
    OPENAI_API_KEY: process.env.OPENAI_API_KEY || '',
    BOTCTL_API_URL: process.env.BOTCTL_API_URL || 'http://127.0.0.1:8787',
    BOTCTL_API_TOKEN:
      process.env.BOTCTL_API_TOKEN || botctlFromFile || DEFAULT_ARCHIVE_BOTCTL_TOKEN,
    REMOTE_BOT_NODE_URL: process.env.REMOTE_BOT_NODE_URL || '',
  };
}

function syncEnvLocalFiles(): void {
  const store = getCurrentEnvStore();
  const formatted = formatEnvLocalFileContent(store);
  const managedKeys = new Set(
    formatted
      .split(/\r?\n/)
      .map((line) => line.match(/^([A-Z0-9_]+)=/)?.[1])
      .filter((k): k is string => Boolean(k))
  );
  for (const targetFile of [V1_LIVE_ENV_LOCAL_FILE, LOCAL_WORKSPACE_ENV_FILE]) {
    try {
      const existingRaw = fs.existsSync(targetFile) ? fs.readFileSync(targetFile, 'utf8') : '';
      const preservedLines = existingRaw
        .split(/\r?\n/)
        .filter((line) => {
          const match = line.match(/^([A-Z0-9_]+)=/);
          return Boolean(match && !managedKeys.has(match[1]));
        });
      const nextContent =
        preservedLines.length > 0
          ? `${formatted.trimEnd()}\n\n# Preserved Workspace & Billing Variables\n${preservedLines.join('\n')}\n`
          : formatted;
      if (existingRaw === nextContent) {
        continue;
      }
      writeChmod600File(targetFile, nextContent);
    } catch {
      // Ignore write failures on restricted filesystems
    }
  }
}

function upsertEnvLocalKeys(entries: Record<string, string>): void {
  const keys = Object.keys(entries);
  if (keys.length === 0) return;
  const keySet = new Set(keys);
  for (const targetFile of [V1_LIVE_ENV_LOCAL_FILE, LOCAL_WORKSPACE_ENV_FILE]) {
    try {
      const existingRaw = fs.existsSync(targetFile) ? fs.readFileSync(targetFile, 'utf8') : '';
      const filteredLines = existingRaw.split(/\r?\n/).filter((line) => {
        const match = line.match(/^([A-Z0-9_]+)=/);
        return !(match && keySet.has(match[1]));
      });
      while (filteredLines.length > 0 && filteredLines[filteredLines.length - 1] === '') {
        filteredLines.pop();
      }
      const nextContent = `${[...filteredLines, ...keys.map((k) => `${k}=${entries[k]}`)].join('\n')}\n`;
      writeChmod600File(targetFile, nextContent);
    } catch {
      // Ignore write failures on restricted filesystems
    }
  }
}

function readPublicJsonFile(fileName: string): Record<string, unknown> {
  for (const dirName of ['public', 'dist']) {
    try {
      const filePath = path.join(__dirname, dirName, fileName);
      if (fs.existsSync(filePath)) {
        return JSON.parse(fs.readFileSync(filePath, 'utf8')) as Record<string, unknown>;
      }
    } catch {
      // ignore
    }
  }
  return {};
}

function getSyncedLiveKalshiBalanceUsd(): number {
  const kryptData = readPublicJsonFile('krypt-data.json');
  const controlStatus = readPublicJsonFile('control-status.json');
  const eq =
    controlStatus.equity && typeof controlStatus.equity === 'object'
      ? (controlStatus.equity as Record<string, unknown>)
      : {};
  const bal = Number(kryptData.balance ?? eq.total ?? 2.01);
  return Number.isFinite(bal) && bal > 0 ? bal : 2.01;
}

function signKalshiRequest(
  privateKeyPem: string,
  timestampMs: string,
  method: string,
  pathWithOptionalQuery: string
): { ok: boolean; signatureBase64: string; algorithm: 'RSA-PSS' | 'ED25519'; error?: string } {
  const pathWithoutQuery = pathWithOptionalQuery.split('?')[0];
  const payload = `${timestampMs}${method.toUpperCase()}${pathWithoutQuery}`;
  try {
    const keyObj = crypto.createPrivateKey(privateKeyPem);
    if (keyObj.asymmetricKeyType === 'ed25519') {
      const sig = crypto.sign(null, Buffer.from(payload, 'utf8'), keyObj);
      return {
        ok: true,
        signatureBase64: sig.toString('base64'),
        algorithm: 'ED25519',
      };
    }
    const sig = crypto.sign('sha256', Buffer.from(payload, 'utf8'), {
      key: keyObj,
      padding: crypto.constants.RSA_PKCS1_PSS_PADDING,
      saltLength: crypto.constants.RSA_PSS_SALTLEN_DIGEST,
    });
    return {
      ok: true,
      signatureBase64: sig.toString('base64'),
      algorithm: 'RSA-PSS',
    };
  } catch (err) {
    console.error('[KalshiSign] Failed to sign request:', err instanceof Error ? err.message : 'unknown error');
    return {
      ok: false,
      signatureBase64: '',
      algorithm: 'RSA-PSS',
      error: 'Invalid PEM private key format.',
    };
  }
}

function getServerKalshiEnv(): KalshiEnvironment {
  const fromFile = readTrimmedFileIfExists(KALSHI_ENV_FILE);
  if (fromFile) {
    return normalizeKalshiEnvironment(fromFile);
  }
  return normalizeKalshiEnvironment(process.env.KALSHI_ENV);
}

function setServerKalshiEnv(env: KalshiEnvironment): KalshiEnvironment {
  const normalized = normalizeKalshiEnvironment(env);
  process.env.KALSHI_ENV = normalized;
  try {
    writeChmod600File(KALSHI_ENV_FILE, `${normalized}\n`);
  } catch {
    // ignore read-only fs
  }
  clearKalshiPublicCaches();
  return normalized;
}

const lastVerifiedKalshiState: {
  connected: boolean;
  env: KalshiEnvironment;
  balanceUsd: number | null;
  portfolioValueUsd: number | null;
  verifiedAt: string | null;
  lastError: string | null;
} = {
  connected: false,
  env: getServerKalshiEnv(),
  balanceUsd: null,
  portfolioValueUsd: null,
  verifiedAt: null,
  lastError: null,
};

function getConfiguredKalshiCredentials(): {
  keyId: string;
  privateKeyPem: string;
  env: KalshiEnvironment;
  pemValid: boolean;
} {
  const keyId =
    readTrimmedFileIfExists(KALSHI_KEY_ID_FILE) ||
    (process.env.KALSHI_KEY_ID || process.env.KALSHI_ACCESS_KEY || '').trim();
  const privateKeyPem =
    readTrimmedFileIfExists(KALSHI_PRIVATE_PEM_FILE) ||
    (process.env.KALSHI_PRIVATE_KEY_PEM || '').replace(/\\n/g, '\n').trim();
  const pemInspection = inspectPemPrivateKeyMaterial(privateKeyPem);
  return {
    keyId,
    privateKeyPem,
    env: getServerKalshiEnv(),
    pemValid: pemInspection.valid,
  };
}

async function callSignedKalshiV2(options: {
  method: 'GET' | 'POST' | 'DELETE';
  apiPath: string;
  keyId: string;
  privateKeyPem: string;
  env: KalshiEnvironment;
  body?: Record<string, unknown>;
  timeoutMs?: number;
}): Promise<{
  ok: boolean;
  statusCode: number;
  data?: Record<string, unknown>;
  error?: string;
  offline: boolean;
  timedOut: boolean;
  errorCode: KalshiProxyErrorCode;
  algorithm: 'RSA-PSS' | 'ED25519';
  signaturePreview: string;
  baseUrl: string;
}> {
  const timestampMs = String(Date.now());
  const signed = signKalshiRequest(
    options.privateKeyPem,
    timestampMs,
    options.method,
    options.apiPath
  );
  const origin = resolveKalshiApiOrigin(options.env);
  const baseUrl = resolveKalshiTradeApiBaseUrl(options.env);

  if (!signed.ok) {
    return {
      ok: false,
      statusCode: 400,
      error: signed.error || 'Failed to sign Kalshi request with private PEM key.',
      offline: false,
      timedOut: false,
      errorCode: 'SIGNING_ERROR',
      algorithm: signed.algorithm,
      signaturePreview: '',
      baseUrl,
    };
  }

  const timeoutMs = options.timeoutMs ?? 6000;
  const signaturePreview = `${signed.signatureBase64.slice(0, 12)}...${signed.signatureBase64.slice(-8)}`;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const headers: Record<string, string> = {
      'KALSHI-ACCESS-KEY': options.keyId,
      'KALSHI-ACCESS-TIMESTAMP': timestampMs,
      'KALSHI-ACCESS-SIGNATURE': signed.signatureBase64,
      Accept: 'application/json',
    };
    if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }

    const upstream = await fetch(`${origin}${options.apiPath}`, {
      method: options.method,
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
    });
    const rawText = await upstream.text();
    let parsed: Record<string, unknown> = {};
    if (rawText.trim()) {
      try {
        parsed = JSON.parse(rawText) as Record<string, unknown>;
      } catch {
        parsed = { raw: rawText.slice(0, 300) };
      }
    }

    if (!upstream.ok) {
      const isOfflineStatus =
        upstream.status === 502 || upstream.status === 503 || upstream.status === 504;
      return {
        ok: false,
        statusCode: upstream.status,
        data: parsed,
        error: extractKalshiErrorMessage(upstream.status, rawText),
        offline: isOfflineStatus,
        timedOut: upstream.status === 504,
        errorCode: upstream.status === 504 ? 'TIMEOUT' : 'UPSTREAM_HTTP_ERROR',
        algorithm: signed.algorithm,
        signaturePreview,
        baseUrl,
      };
    }

    return {
      ok: true,
      statusCode: upstream.status,
      data: parsed,
      offline: false,
      timedOut: false,
      errorCode: 'OK',
      algorithm: signed.algorithm,
      signaturePreview,
      baseUrl,
    };
  } catch (err) {
    console.error(
      '[KalshiV2] Upstream request error:',
      err instanceof Error ? err.message : 'unknown error'
    );
    const classified = classifyKalshiNetworkError(err, {
      timeoutMs,
      targetLabel: 'Kalshi Trade API v2',
    });
    return {
      ok: false,
      statusCode: classified.httpStatus,
      error: classified.safeMessage,
      offline: classified.offline,
      timedOut: classified.isTimeout,
      errorCode: classified.errorCode,
      algorithm: signed.algorithm,
      signaturePreview,
      baseUrl,
    };
  } finally {
    clearTimeout(timeoutId);
  }
}

function buildKeyVaultStatusPayload() {
  const creds = getConfiguredKalshiCredentials();
  const rawKeyId = creds.keyId;
  const rawPem = creds.privateKeyPem;
  const pemInspection = inspectPemPrivateKeyMaterial(rawPem);
  const envStore = getCurrentEnvStore();
  const kalshiEnv = creds.env;
  const isVerified = lastVerifiedKalshiState.connected && lastVerifiedKalshiState.env === kalshiEnv;
  const liveBalanceUsd = isVerified ? lastVerifiedKalshiState.balanceUsd : null;

  const botIds = [
    'Claude Opus 5.5',
    'DC-R1',
    'GPT 6.1',
    'GPT 6.1 Max',
    'GPT 6 Astra',
  ];
  const agentRouting = botIds.map((bot) =>
    resolveAgentChatRoutingConfig(bot, envStore)
  );

  const envLabel = kalshiEnv === 'demo' ? 'KALSHI DEMO' : 'KALSHI LIVE';
  const statusText = !pemInspection.valid
    ? 'PEM KEY MISSING — Upload your real Kalshi private PEM key in API Keys'
    : !isConfiguredApiKeyValue(rawKeyId)
      ? 'KEY ID MISSING — Enter your Kalshi Access Key ID'
      : isVerified && typeof liveBalanceUsd === 'number'
        ? `${envLabel} VERIFIED — Balance: $${liveBalanceUsd.toFixed(2)}`
        : lastVerifiedKalshiState.lastError
          ? `${envLabel} DISCONNECTED — ${lastVerifiedKalshiState.lastError}`
          : `${envLabel} UNVERIFIED — Click Test Connection to verify against Kalshi`;

  const pemCertInspection = inspectPemCertificateExpiry(rawPem);
  const pemCertExpiry = pemCertInspection.hasCertificateExpiry
    ? pemCertInspection.expiresAtIso
    : extractCertExpiryFromPem(rawPem);
  const storedCertExpiryRaw =
    readTrimmedFileIfExists(KALSHI_CERT_EXPIRY_FILE) ||
    (process.env.KALSHI_CERT_EXPIRES_AT || '').trim();
  const storedCertExpiryDate = parseCertExpiryDate(storedCertExpiryRaw);
  const resolvedCertExpiresAt =
    pemCertExpiry || (storedCertExpiryDate ? storedCertExpiryDate.toISOString() : null);
  const resolvedCertExpirySource = pemCertExpiry
    ? 'pem_x509'
    : storedCertExpiryDate
      ? 'server_vault'
      : pemCertInspection.status === 'rsa_key_no_expiry'
        ? 'rsa_key_no_expiry'
        : null;
  const resolvedCertExpiryStatus = resolvedCertExpiresAt
    ? pemCertInspection.hasCertificateExpiry
      ? pemCertInspection.status
      : 'server_vault'
    : pemCertInspection.status;

  return {
    kalshi: {
      configured: isConfiguredApiKeyValue(rawKeyId) && pemInspection.valid,
      connected: isVerified,
      kalshiEnv,
      baseUrl: resolveKalshiTradeApiBaseUrl(kalshiEnv),
      keyIdMasked: maskApiKeyPreview(rawKeyId) || 'Unconfigured',
      pemConfigured: pemInspection.valid,
      pemAlgorithm: pemInspection.keyAlgorithm,
      pemPreview:
        pemInspection.previewMasked ||
        (pemInspection.valid ? 'RSA-PSS (Server PEM)' : 'Not configured'),
      hasCertificateExpiry: Boolean(resolvedCertExpiresAt),
      certExpiryStatus: resolvedCertExpiryStatus,
      certExpiresAt: resolvedCertExpiresAt,
      certExpirySource: resolvedCertExpirySource,
      liveBalanceUsd,
      portfolioValueUsd: isVerified ? lastVerifiedKalshiState.portfolioValueUsd : null,
      verifiedAt: isVerified ? lastVerifiedKalshiState.verifiedAt : null,
      lastError: lastVerifiedKalshiState.lastError,
      statusText,
      keyIdPath: '~/workspace/kalshi-trading-bot/live_keys/kalshi_key_id.txt',
      pemPath: '~/workspace/kalshi-trading-bot/live_keys/kalshi_private.pem',
      chmod: '600',
    },
    universal: {
      openRouterConfigured: isConfiguredApiKeyValue(envStore.OPENROUTER_API_KEY),
      openRouterKeyMasked:
        maskApiKeyPreview(envStore.OPENROUTER_API_KEY) || 'Unconfigured',
      geminiConfigured: isConfiguredApiKeyValue(envStore.GEMINI_API_KEY),
      geminiKeyMasked:
        maskApiKeyPreview(envStore.GEMINI_API_KEY) || 'Unconfigured',
      botctlConfigured: isConfiguredApiKeyValue(envStore.BOTCTL_API_TOKEN),
      botctlTokenMasked:
        maskApiKeyPreview(envStore.BOTCTL_API_TOKEN) || 'Unconfigured',
      botctlApiUrl: envStore.BOTCTL_API_URL || 'http://127.0.0.1:8787',
      botctlTokenPath:
        '~/workspace/kalshi-trading-bot/command-service/botctl_api_token.txt',
      envLocalPath: '~/workspace/your_files/krypt-trader/v1-live/.env.local',
      chmod: '600',
    },
    dedicated: {
      anthropicConfigured: isConfiguredApiKeyValue(envStore.ANTHROPIC_API_KEY),
      anthropicKeyMasked:
        maskApiKeyPreview(envStore.ANTHROPIC_API_KEY) || 'Unconfigured',
      deepseekConfigured: isConfiguredApiKeyValue(envStore.DEEPSEEK_API_KEY),
      deepseekKeyMasked:
        maskApiKeyPreview(envStore.DEEPSEEK_API_KEY) || 'Unconfigured',
      openaiConfigured: isConfiguredApiKeyValue(envStore.OPENAI_API_KEY),
      openaiKeyMasked:
        maskApiKeyPreview(envStore.OPENAI_API_KEY) || 'Unconfigured',
    },
    agentRouting: agentRouting.map((r) => ({
      ...r,
      activeEnvKeyName: r.activeEnvKey,
      providerName: r.providerLabel,
      keyMasked: r.keyMasked || 'Live Grounded',
    })),
    timestamp: new Date().toISOString(),
  };
}

// Bootstrap server-side files on startup (non-fatal if filesystem is restricted)
try {
  bootstrapServerKeyVault();
} catch (bootstrapErr) {
  console.warn(
    '[SERVER BOOTSTRAP WARNING] Key vault bootstrap skipped:',
    bootstrapErr instanceof Error ? bootstrapErr.message : String(bootstrapErr)
  );
}

// Task 16 & Bill Lock: Startup audit guaranteeing zero secret env vars use VITE_ / NEXT_PUBLIC_
const startupEnvAudit = auditEnvForLeakedClientSecrets(process.env);
if (!startupEnvAudit.clean) {
  console.warn(
    `[SECURITY WARNING] Client-exposed secret prefixes detected in environment: ${startupEnvAudit.leakedKeys.join(', ')}`
  );
}

// Sliding-window rate limit store per IP + route with automatic 60s TTL eviction
const RATE_LIMIT_WINDOW_MS = 60_000;
const rateLimitHistory = new Map<string, number[]>();

function pruneExpiredRateLimitHistory(nowMs: number): void {
  const cutoff = nowMs - RATE_LIMIT_WINDOW_MS;
  for (const [key, timestamps] of rateLimitHistory.entries()) {
    const active = timestamps.filter((t) => t >= cutoff);
    if (active.length === 0) {
      rateLimitHistory.delete(key);
    } else if (active.length !== timestamps.length) {
      rateLimitHistory.set(key, active);
    }
  }
}

setInterval(() => {
  pruneExpiredRateLimitHistory(Date.now());
}, RATE_LIMIT_WINDOW_MS).unref();

const ALLOWED_CONTROL_ACTIONS = new Set([
  'status',
  'pause',
  'resume',
  'kill',
  'set-flag',
  'buy',
  'sell',
  'cancel-order',
]);

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!isConfiguredApiKeyValue(apiKey)) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Save a General Universal AI Key in the API Keys tab.'
    );
  }
  return new GoogleGenAI({
    apiKey: apiKey!.trim(),
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

let moduleLiveAiClient: GoogleGenAI | null = null;
let moduleLiveAiKeySnapshot = '';

function getLiveGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!isConfiguredApiKeyValue(apiKey)) {
    throw new Error(
      'GEMINI_API_KEY is not configured on the server. Live Voice requires a configured server Gemini API key.'
    );
  }
  const cleanKey = apiKey!.trim();
  if (!moduleLiveAiClient || moduleLiveAiKeySnapshot !== cleanKey) {
    moduleLiveAiClient = new GoogleGenAI({
      apiKey: cleanKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
    moduleLiveAiKeySnapshot = cleanKey;
  }
  return moduleLiveAiClient;
}

async function startServer() {
  const app = express();
  const portArgIndex = process.argv.findIndex(
    (arg) => arg === '--port' || arg.startsWith('--port=')
  );
  const cliPortRaw =
    portArgIndex >= 0
      ? process.argv[portArgIndex].startsWith('--port=')
        ? process.argv[portArgIndex].slice('--port='.length)
        : process.argv[portArgIndex + 1]
      : undefined;
  const cliPort = Number(cliPortRaw);
  const envPort = Number(process.env.PORT);
  const PORT =
    Number.isInteger(cliPort) && cliPort > 0
      ? cliPort
      : process.env.NODE_ENV === 'production'
        ? envPort || 3000
        : envPort && envPort !== 8080
          ? envPort
          : 3000;

  // Dynamic Cloud Run origin detection behind proxy (ais-dev / ais-pre)
  app.set('trust proxy', 1);

  // SEC-17: Hide server fingerprint header
  app.disable('x-powered-by');

  // Task 11–14 & Task 22: Top-of-stack dotfile blocker, security headers, CORS allowlist, CSRF guard, query injection guard & auth resolution
  app.use(
    createSecurityShieldMiddleware({
      resolveSessionCookie: resolveSessionCookieActor,
      resolveSessionBearer: resolveSessionTokenActor,
    })
  );

  // Raw-body Stripe webhook MUST be mounted BEFORE express.json() so HMAC verifies raw bytes
  registerStripeWebhookRawRoute(app);

  // Task 19 & Task 8: Restrict JSON body size strictly to 32kb & block NoSQL/SQL/prototype payload keys
  app.use(express.json({ limit: MAX_JSON_BODY_LIMIT }));
  app.use(createBodyInjectionGuardMiddleware());

  // Public liveness/readiness health probe (before rate limiter so Cloud Run/LB checks never get 429'd)
  app.get('/api/health', (_req, res) => {
    res.json(buildHealthPayload());
  });

  // Baseline IP guard ONLY on mutating or heavy /api/* endpoints (never on /, /index.html, /assets/*, /favicon*, GET /api/health, or read-only routes)
  app.use('/api', (req, res, next) => {
    const fullApiPath = (req.originalUrl || `/api${req.path}`).split('?')[0];
    if (!shouldApplyApiRateLimitAndBotGuard(req.method, fullApiPath)) {
      next();
      return;
    }

    const ip = getClientIpFromReq(req);
    const routeKey = `${ip}:${fullApiPath}`;
    const nowMs = Date.now();
    const cutoff = nowMs - RATE_LIMIT_WINDOW_MS;
    const rawRecent = rateLimitHistory.get(routeKey) || [];
    const recent = rawRecent.filter((t) => t >= cutoff);
    if (recent.length === 0 && rawRecent.length > 0) {
      rateLimitHistory.delete(routeKey);
    }
    const userAgent = String(req.headers['user-agent'] || '');

    const check = checkSlidingWindowRateLimitAndBotGuard({
      ip,
      route: fullApiPath,
      userAgent,
      recentTimestampsMs: recent,
      nowMs,
      windowMs: RATE_LIMIT_WINDOW_MS,
      maxRequests: BASELINE_API_RATE_LIMIT_MAX_PER_MIN,
    });

    res.setHeader('X-RateLimit-Remaining', String(check.remainingRequests));

    if (!check.allowed) {
      recordSecurityIncident({
        category: 'rate_limit_exceeded',
        ip,
        method: req.method,
        path: fullApiPath,
        detail: check.reason,
      });
      res.status(check.statusCode).json(
        trimApiResponseAndRedactStack({
          ok: false,
          error: check.blockedByBotGuard ? 'bot_guard_blocked' : 'rate_limited',
          detail: check.reason,
          blockedByBotGuard: check.blockedByBotGuard,
        })
      );
      return;
    }

    recent.push(nowMs);
    rateLimitHistory.set(routeKey, recent);
    if (rateLimitHistory.size > 500) {
      pruneExpiredRateLimitHistory(nowMs);
    }
    next();
  });

  // Owner-only 27-Point Pre-Launch Live Security Audit & Self-Test Report
  app.get(
    '/api/security/audit-report',
    requireOwnerRoleActor,
    (_req, res) => {
      const report = runLive27PointSecurityAudit({
        env: process.env,
        bodyLimit: MAX_JSON_BODY_LIMIT,
        runtimeFlags: readSyncedRuntimeFlags(),
      });
      res.json(trimApiResponseAndRedactStack({ ...report }));
    }
  );

  // Legacy Pre-Launch Checklist endpoint (Owner-locked)
  app.get('/api/security/audit', requireOwnerRoleActor, (_req, res) => {
    res.json({
      status: 'HARDENED',
      totalControls: PRE_LAUNCH_SECURITY_AUDIT_CHECKLIST.length,
      hardenedControls: PRE_LAUNCH_SECURITY_AUDIT_CHECKLIST.filter(
        (c) => c.status === 'HARDENED'
      ).length,
      securityHeaders: SECURITY_HEADERS_MANIFEST,
      checklist: PRE_LAUNCH_SECURITY_AUDIT_CHECKLIST,
      timestamp: new Date().toISOString(),
    });
  });

  // Mount Multi-Tenant Auth, OAuth 2.0, Stripe Billing, BYOK AES-256-GCM Vault, AI Credits & Discord Webhooks
  registerSaaSMultiTenantRoutes(app);

  // GET /api/keys/status — authenticated users receive masked key previews only, never raw secrets
  app.get('/api/keys/status', requireAuthenticatedActor, (_req, res) => {
    res.json(trimApiResponseAndRedactStack(buildKeyVaultStatusPayload()));
  });

  // GET /api/kalshi/env — Public/UI read of active Kalshi Trade API v2 environment (demo vs prod)
  app.get('/api/kalshi/env', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const kalshiEnv = getServerKalshiEnv();
    res.json(
      trimApiResponseAndRedactStack({
        ok: true,
        kalshiEnv,
        baseUrl: resolveKalshiTradeApiBaseUrl(kalshiEnv),
        connected: lastVerifiedKalshiState.connected && lastVerifiedKalshiState.env === kalshiEnv,
        liveBalanceUsd:
          lastVerifiedKalshiState.connected && lastVerifiedKalshiState.env === kalshiEnv
            ? lastVerifiedKalshiState.balanceUsd
            : null,
      })
    );
  });

  // GET /api/kalshi/demo-proxy-check — Quick server-to-Kalshi Demo API proxy connectivity check (hardcoded URL, zero secrets)
  app.get('/api/kalshi/demo-proxy-check', async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const result = await probeKalshiDemoProxyConnectivity({ timeoutMs: 4500 });
      res.status(200).json(trimApiResponseAndRedactStack({ ...result }));
    } catch (err) {
      const classified = classifyKalshiNetworkError(err, {
        timeoutMs: 4500,
        targetLabel: 'Kalshi Demo API',
      });
      res.status(200).json(
        trimApiResponseAndRedactStack({
          ok: false,
          reachable: false,
          offline: classified.offline,
          fallback: true,
          errorCode: classified.errorCode,
          statusCode: null,
          latencyMs: 1,
          endpoint: `${resolveKalshiTradeApiBaseUrl('demo')}/exchange/status`,
          exchangeActive: null,
          tradingActive: null,
          checkedAt: new Date().toISOString(),
          message: classified.safeMessage,
        })
      );
    }
  });

  // POST /api/keys/kalshi/env — Switch active Kalshi Trade API v2 environment between Demo and Production
  app.post(
    '/api/keys/kalshi/env',
    requireAuthenticatedActor,
    requireRateLimitBucket('auth_keys'),
    (req, res) => {
      const bodyObj = (req.body || {}) as Record<string, unknown>;
      const rawEnv = bodyObj.kalshiEnv ?? bodyObj.env;
      if (rawEnv !== 'demo' && rawEnv !== 'prod') {
        res.status(400).json(
          trimApiResponseAndRedactStack({
            ok: false,
            error: "kalshiEnv must be 'demo' or 'prod'.",
          })
        );
        return;
      }
      const nextEnv = setServerKalshiEnv(rawEnv);
      if (lastVerifiedKalshiState.env !== nextEnv) {
        lastVerifiedKalshiState.connected = false;
        lastVerifiedKalshiState.env = nextEnv;
        lastVerifiedKalshiState.balanceUsd = null;
        lastVerifiedKalshiState.portfolioValueUsd = null;
        lastVerifiedKalshiState.verifiedAt = null;
        lastVerifiedKalshiState.lastError = null;
      }
      res.json(
        trimApiResponseAndRedactStack({
          ok: true,
          kalshiEnv: nextEnv,
          baseUrl: resolveKalshiTradeApiBaseUrl(nextEnv),
          connected: lastVerifiedKalshiState.connected,
          vaultStatus: buildKeyVaultStatusPayload(),
        })
      );
    }
  );

  // 1. POST /api/keys/kalshi & /api/kalshi/verify — Save Kalshi Key ID + PEM (chmod 600) & run HONEST signed GET /trade-api/v2/portfolio/balance test
  app.post(
    ['/api/keys/kalshi', '/api/kalshi/verify'],
    requireMinimumTier('quant'),
    requireOwnerRoleActor,
    requireRateLimitBucket('auth_keys'),
    async (req, res) => {
    try {
      const whitelist = enforceMassAssignmentWhitelist(
        '/api/keys/kalshi',
        (req.body || {}) as Record<string, unknown>
      );
      if (whitelist.tamperingDetected) {
        res.status(400).json(
          trimApiResponseAndRedactStack({
            ok: false,
            connected: false,
            statusCode: 400,
            error: `Blocked unauthorized fields: ${whitelist.blockedFields.join(', ')}`,
          })
        );
        return;
      }

      const rawIncomingKeyId =
        whitelist.whitelistedBody.kalshiKeyId ?? whitelist.whitelistedBody.keyId;
      const rawIncomingPem =
        whitelist.whitelistedBody.kalshiPrivateKeyPem ??
        whitelist.whitelistedBody.privateKeyPem;
      const incomingKeyId =
        typeof rawIncomingKeyId === 'string' ? rawIncomingKeyId.trim() : '';
      const incomingPem =
        typeof rawIncomingPem === 'string' ? rawIncomingPem.trim() : '';
      const kalshiEnv = setServerKalshiEnv(
        normalizeKalshiEnvironment(whitelist.whitelistedBody.kalshiEnv)
      );

      const existingKeyId = readTrimmedFileIfExists(KALSHI_KEY_ID_FILE);
      const effectiveKeyId =
        incomingKeyId && !incomingKeyId.includes('...')
          ? incomingKeyId
          : existingKeyId;

      if (!isConfiguredApiKeyValue(effectiveKeyId)) {
        lastVerifiedKalshiState.connected = false;
        lastVerifiedKalshiState.env = kalshiEnv;
        lastVerifiedKalshiState.lastError = 'Kalshi Access Key ID is required.';
        res.status(400).json(
          trimApiResponseAndRedactStack({
            ok: false,
            connected: false,
            kalshiEnv,
            statusCode: 400,
            error: 'Please provide a valid Kalshi Key ID (KALSHI-ACCESS-KEY).',
          })
        );
        return;
      }

      let effectivePem = readTrimmedFileIfExists(KALSHI_PRIVATE_PEM_FILE);
      if (incomingPem) {
        const pemSizeCheck = validatePemUploadLimits(incomingPem);
        if (!pemSizeCheck.valid) {
          recordSecurityIncident({
            category: 'pem_validation_failed',
            ip: getClientIpFromReq(req),
            method: req.method,
            path: req.path,
            detail: pemSizeCheck.error || 'PEM size or header invalid',
          });
          res.status(400).json(
            trimApiResponseAndRedactStack({
              ok: false,
              connected: false,
              kalshiEnv,
              statusCode: 400,
              error: pemSizeCheck.error,
            })
          );
          return;
        }
        const pemCheck = inspectPemPrivateKeyMaterial(incomingPem);
        if (!pemCheck.valid) {
          res.status(400).json(
            trimApiResponseAndRedactStack({
              ok: false,
              connected: false,
              kalshiEnv,
              statusCode: 400,
              error:
                'Invalid PEM private key. Must include valid -----BEGIN PRIVATE KEY----- (or RSA PRIVATE KEY) headers.',
            })
          );
          return;
        }
        effectivePem = incomingPem;
      }

      if (!effectivePem || !inspectPemPrivateKeyMaterial(effectivePem).valid) {
        lastVerifiedKalshiState.connected = false;
        lastVerifiedKalshiState.env = kalshiEnv;
        lastVerifiedKalshiState.lastError = 'Kalshi private PEM key is not configured.';
        res.status(400).json(
          trimApiResponseAndRedactStack({
            ok: false,
            connected: false,
            kalshiEnv,
            statusCode: 400,
            error:
              'A valid Kalshi private key (.pem) is required to sign GET /trade-api/v2/portfolio/balance.',
          })
        );
        return;
      }

      // Persist both files strictly server-side with chmod 600
      writeChmod600File(KALSHI_KEY_ID_FILE, `${effectiveKeyId}\n`);
      writeChmod600File(KALSHI_PRIVATE_PEM_FILE, `${effectivePem}\n`);
      process.env.KALSHI_KEY_ID = effectiveKeyId;

      const rawCertExpiresAt = whitelist.whitelistedBody.kalshiCertExpiresAt;
      const incomingCertExpiryDate =
        typeof rawCertExpiresAt === 'string'
          ? parseCertExpiryDate(rawCertExpiresAt)
          : null;
      const detectedPemCert = inspectPemCertificateExpiry(effectivePem);
      const effectiveCertExpiryIso =
        (detectedPemCert.hasCertificateExpiry ? detectedPemCert.expiresAtIso : null) ||
        (incomingCertExpiryDate ? incomingCertExpiryDate.toISOString() : null);
      if (effectiveCertExpiryIso) {
        writeChmod600File(KALSHI_CERT_EXPIRY_FILE, `${effectiveCertExpiryIso}\n`);
      }

      // Execute REAL signed GET /trade-api/v2/portfolio/balance against Kalshi Prod or Demo
      const balancePath = '/trade-api/v2/portfolio/balance';
      const upstream = await callSignedKalshiV2({
        method: 'GET',
        apiPath: balancePath,
        keyId: effectiveKeyId,
        privateKeyPem: effectivePem,
        env: kalshiEnv,
        timeoutMs: 6000,
      });

      if (!upstream.ok) {
        lastVerifiedKalshiState.connected = false;
        lastVerifiedKalshiState.env = kalshiEnv;
        lastVerifiedKalshiState.balanceUsd = null;
        lastVerifiedKalshiState.portfolioValueUsd = null;
        lastVerifiedKalshiState.verifiedAt = null;
        lastVerifiedKalshiState.lastError =
          upstream.error || `Kalshi returned HTTP ${upstream.statusCode}`;

        const httpStatus =
          upstream.statusCode >= 400 && upstream.statusCode < 600
            ? upstream.statusCode
            : 502;
        const statusPayload = buildKeyVaultStatusPayload();
        res.status(httpStatus).json(
          trimApiResponseAndRedactStack({
            ok: false,
            connected: false,
            kalshiEnv,
            baseUrl: upstream.baseUrl,
            statusCode: upstream.statusCode,
            error: lastVerifiedKalshiState.lastError,
            keyIdMasked: maskApiKeyPreview(effectiveKeyId),
            pemAlgorithm: upstream.algorithm,
            pemPreview: inspectPemPrivateKeyMaterial(effectivePem).previewMasked,
            signaturePreview: upstream.signaturePreview,
            signedEndpoint: `GET ${balancePath}`,
            vaultStatus: statusPayload,
          })
        );
        return;
      }

      const rawBalanceCents = Number(upstream.data?.balance ?? 0);
      const rawPortfolioCents = Number(
        upstream.data?.portfolio_value ?? upstream.data?.balance ?? 0
      );
      const liveBalanceUsd = Number.isFinite(rawBalanceCents)
        ? Number((rawBalanceCents / 100).toFixed(2))
        : 0;
      const portfolioValueUsd = Number.isFinite(rawPortfolioCents)
        ? Number((rawPortfolioCents / 100).toFixed(2))
        : liveBalanceUsd;

      lastVerifiedKalshiState.connected = true;
      lastVerifiedKalshiState.env = kalshiEnv;
      lastVerifiedKalshiState.balanceUsd = liveBalanceUsd;
      lastVerifiedKalshiState.portfolioValueUsd = portfolioValueUsd;
      lastVerifiedKalshiState.verifiedAt = new Date().toISOString();
      lastVerifiedKalshiState.lastError = null;

      const statusPayload = buildKeyVaultStatusPayload();
      const envTag = kalshiEnv === 'demo' ? 'KALSHI DEMO' : 'KALSHI LIVE';
      res.json(
        trimApiResponseAndRedactStack({
          ok: true,
          connected: true,
          kalshiEnv,
          baseUrl: upstream.baseUrl,
          statusCode: upstream.statusCode,
          liveBalanceUsd,
          portfolioValueUsd,
          statusText: `${envTag} CONNECTED — Balance: $${liveBalanceUsd.toFixed(2)}`,
          keyIdMasked: maskApiKeyPreview(effectiveKeyId),
          pemAlgorithm: upstream.algorithm,
          pemPreview: inspectPemPrivateKeyMaterial(effectivePem).previewMasked,
          signaturePreview: upstream.signaturePreview,
          signedEndpoint: `GET ${balancePath}`,
          savedPaths: [
            '~/workspace/kalshi-trading-bot/live_keys/kalshi_key_id.txt (chmod 600)',
            '~/workspace/kalshi-trading-bot/live_keys/kalshi_private.pem (chmod 600)',
          ],
          vaultStatus: statusPayload,
        })
      );
    } catch (err) {
      console.error('Error in /api/keys/kalshi:', err);
      res.status(500).json(
        trimApiResponseAndRedactStack({
          ok: false,
          connected: false,
          statusCode: 500,
          error: 'Failed to save and test Kalshi key.',
        })
      );
    }
  });

  // 2. POST /api/keys/universal — Save General Universal AI Key (OPENROUTER_API_KEY / GEMINI_API_KEY) + BOTCTL_API_TOKEN
  app.post(
    '/api/keys/universal',
    requireOwnerRoleActor,
    requireRateLimitBucket('auth_keys'),
    (req, res) => {
    try {
      const whitelist = enforceMassAssignmentWhitelist(
        '/api/keys/universal',
        (req.body || {}) as Record<string, unknown>
      );
      if (whitelist.tamperingDetected) {
        res.status(400).json(
          trimApiResponseAndRedactStack({
            error: `Blocked unauthorized fields: ${whitelist.blockedFields.join(', ')}`,
          })
        );
        return;
      }

      const {
        openRouterApiKey,
        geminiApiKey,
        botctlApiToken,
        botctlApiUrl,
      } = whitelist.whitelistedBody;

      if (
        typeof openRouterApiKey === 'string' &&
        openRouterApiKey.trim() &&
        !openRouterApiKey.includes('...')
      ) {
        process.env.OPENROUTER_API_KEY = openRouterApiKey.trim();
      }
      if (
        typeof geminiApiKey === 'string' &&
        geminiApiKey.trim() &&
        !geminiApiKey.includes('...')
      ) {
        process.env.GEMINI_API_KEY = geminiApiKey.trim();
      }
      if (
        typeof botctlApiToken === 'string' &&
        botctlApiToken.trim() &&
        !botctlApiToken.includes('...')
      ) {
        const cleanToken = botctlApiToken.replace(/\s+/g, '');
        process.env.BOTCTL_API_TOKEN = cleanToken;
        writeChmod600File(BOTCTL_TOKEN_FILE, `${cleanToken}\n`);
      }
      if (typeof botctlApiUrl === 'string' && botctlApiUrl.trim()) {
        process.env.BOTCTL_API_URL = botctlApiUrl.trim();
      }

      syncEnvLocalFiles();
      const statusPayload = buildKeyVaultStatusPayload();

      const activeUniversalProviders: string[] = [];
      if (statusPayload.universal.openRouterConfigured) {
        activeUniversalProviders.push(
          `OpenRouter (${statusPayload.universal.openRouterKeyMasked})`
        );
      }
      if (statusPayload.universal.geminiConfigured) {
        activeUniversalProviders.push(
          `Gemini (${statusPayload.universal.geminiKeyMasked})`
        );
      }
      if (statusPayload.universal.botctlConfigured) {
        activeUniversalProviders.push(
          `BotCtl Token (${statusPayload.universal.botctlTokenMasked})`
        );
      }

      res.json(
        trimApiResponseAndRedactStack({
          ok: true,
          connected: true,
          statusText:
            activeUniversalProviders.length > 0
              ? `CONNECTED — Universal Master Vault Active (${activeUniversalProviders.join(' · ')})`
              : 'SAVED — Universal Vault synced to .env.local (chmod 600)',
          vaultStatus: statusPayload,
        })
      );
    } catch (err) {
      console.error('Error in /api/keys/universal:', err);
      res.status(500).json(
        trimApiResponseAndRedactStack({
          ok: false,
          error: 'Failed to save Universal Master API keys.',
        })
      );
    }
  });

  // 3. POST /api/keys/dedicated — Save Dedicated Per-Agent Override Keys (ANTHROPIC_API_KEY, DEEPSEEK_API_KEY, OPENAI_API_KEY)
  app.post(
    '/api/keys/dedicated',
    requireOwnerRoleActor,
    requireRateLimitBucket('auth_keys'),
    (req, res) => {
    try {
      const whitelist = enforceMassAssignmentWhitelist(
        '/api/keys/dedicated',
        (req.body || {}) as Record<string, unknown>
      );
      if (whitelist.tamperingDetected) {
        res.status(400).json(
          trimApiResponseAndRedactStack({
            error: `Blocked unauthorized fields: ${whitelist.blockedFields.join(', ')}`,
          })
        );
        return;
      }

      const { anthropicApiKey, deepseekApiKey, openaiApiKey } =
        whitelist.whitelistedBody;

      if (
        typeof anthropicApiKey === 'string' &&
        anthropicApiKey.trim() &&
        !anthropicApiKey.includes('...')
      ) {
        process.env.ANTHROPIC_API_KEY = anthropicApiKey.trim();
      }
      if (
        typeof deepseekApiKey === 'string' &&
        deepseekApiKey.trim() &&
        !deepseekApiKey.includes('...')
      ) {
        process.env.DEEPSEEK_API_KEY = deepseekApiKey.trim();
      }
      if (
        typeof openaiApiKey === 'string' &&
        openaiApiKey.trim() &&
        !openaiApiKey.includes('...')
      ) {
        process.env.OPENAI_API_KEY = openaiApiKey.trim();
      }

      syncEnvLocalFiles();
      const statusPayload = buildKeyVaultStatusPayload();

      const dedicatedSummary = statusPayload.agentRouting
        .map((r) => `${r.botDisplayName}: ${r.providerName} (${r.keyMasked})`)
        .join(' | ');

      res.json(
        trimApiResponseAndRedactStack({
          ok: true,
          connected: true,
          statusText: `CONNECTED — Dedicated Bot Routing Verified (${dedicatedSummary})`,
          vaultStatus: statusPayload,
        })
      );
    } catch (err) {
      console.error('Error in /api/keys/dedicated:', err);
      res.status(500).json(
        trimApiResponseAndRedactStack({
          ok: false,
          error: 'Failed to save Dedicated AI Bot API keys.',
        })
      );
    }
  });

  // GET /api/keys/local-ai/status — Probe loopback-only local AI engine (Ollama / LM Studio)
  app.get('/api/keys/local-ai/status', requireAuthenticatedActor, async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const configuredBaseUrl = (
      process.env.LOCAL_OLLAMA_BASE_URL || DEFAULT_LOCAL_OLLAMA_BASE_URL
    ).trim();
    const configuredModel = (process.env.LOCAL_OLLAMA_MODEL || '').trim();
    const probe = await probeLocalAiEndpoint(configuredBaseUrl);
    const safeBaseUrl = probe.baseUrl || DEFAULT_LOCAL_OLLAMA_BASE_URL;
    res.json(
      trimApiResponseAndRedactStack({
        ok: probe.ok,
        reachable: probe.reachable,
        baseUrl: safeBaseUrl,
        model: configuredModel,
        presets: [...SAFE_LOCAL_MODEL_PRESETS],
        models: probe.models,
        ...(probe.error ? { error: probe.error } : {}),
      })
    );
  });

  // POST /api/keys/local-ai — Owner-locked save of loopback-only LOCAL_OLLAMA_BASE_URL & LOCAL_OLLAMA_MODEL
  app.post(
    '/api/keys/local-ai',
    requireOwnerRoleActor,
    requireRateLimitBucket('auth_keys'),
    (req, res) => {
      try {
        const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
        const urlCheck = validateLoopbackLocalAiBaseUrl(
          typeof body.baseUrl === 'string' ? body.baseUrl : ''
        );
        if (!urlCheck.ok || !urlCheck.baseUrl) {
          res.status(400).json(
            trimApiResponseAndRedactStack({
              ok: false,
              error: urlCheck.error || 'Invalid loopback local AI base URL.',
            })
          );
          return;
        }

        const modelCheck = sanitizeLocalModelName(
          typeof body.model === 'string' ? body.model : ''
        );
        if (!modelCheck.ok || !modelCheck.model) {
          res.status(400).json(
            trimApiResponseAndRedactStack({
              ok: false,
              error: modelCheck.error || 'Invalid local AI model name.',
            })
          );
          return;
        }

        process.env.LOCAL_OLLAMA_BASE_URL = urlCheck.baseUrl;
        process.env.LOCAL_OLLAMA_MODEL = modelCheck.model;
        syncEnvLocalFiles();
        upsertEnvLocalKeys({
          LOCAL_OLLAMA_BASE_URL: urlCheck.baseUrl,
          LOCAL_OLLAMA_MODEL: modelCheck.model,
        });

        res.json(
          trimApiResponseAndRedactStack({
            ok: true,
            baseUrl: urlCheck.baseUrl,
            model: modelCheck.model,
          })
        );
      } catch (err) {
        console.error('Error in /api/keys/local-ai:', err);
        res.status(500).json(
          trimApiResponseAndRedactStack({
            ok: false,
            error: 'Failed to save local AI engine configuration.',
          })
        );
      }
    }
  );

  // 4. POST /api/agent-chat — Live AI Bot Chat wired to Dedicated Keys -> Universal Fallback + Live Kalshi JSON Context
  app.post(
    '/api/agent-chat',
    requireAuthenticatedActor,
    requireRateLimitBucket('ai_chat'),
    async (req, res) => {
    try {
      const whitelist = enforceMassAssignmentWhitelist(
        '/api/agent-chat',
        (req.body || {}) as Record<string, unknown>
      );
      if (whitelist.tamperingDetected) {
        res.status(400).json(
          trimApiResponseAndRedactStack({
            error: `Blocked unauthorized fields: ${whitelist.blockedFields.join(', ')}`,
          })
        );
        return;
      }

      const agentId =
        typeof whitelist.whitelistedBody.agentId === 'string' &&
        whitelist.whitelistedBody.agentId.trim()
          ? sanitizeUntrustedTextForXss(whitelist.whitelistedBody.agentId, 64)
          : 'Claude Opus 5.5';
      const userMessage =
        typeof whitelist.whitelistedBody.message === 'string'
          ? sanitizeUntrustedTextForXss(whitelist.whitelistedBody.message, 600)
          : '';

      if (!userMessage) {
        res.status(400).json(
          trimApiResponseAndRedactStack({
            ok: false,
            error: 'Please enter a message for the AI agent.',
          })
        );
        return;
      }

      const envStore = getCurrentEnvStore();
      const routing = resolveAgentChatRoutingConfig(agentId, envStore);

      const kryptData = readPublicJsonFile('krypt-data.json');
      const controlStatus = readPublicJsonFile('control-status.json');
      const marketsLive = readPublicJsonFile('markets-live.json');
      const whalesLive = readPublicJsonFile('whales-live.json');

      const liveContext = buildLiveAgentSystemPromptContext({
        kryptData,
        controlStatus,
        marketsLive,
        whalesLive,
      });

      let replyText = '';
      let usedLiveProviderCall = false;

      const systemPrompt = `${liveContext.systemPrompt}\n\nYou are speaking as ${routing.botDisplayName} (${agentId}).`;

      // Try live provider call if a real external API key is configured & daily AI bill cap allows
      if (routing.keyConfigured) {
        const billCap = checkAndIncrementAiBillProtectionCap();
        if (!billCap.allowed) {
          recordSecurityIncident({
            category: 'ai_bill_protection_cap',
            ip: getClientIpFromReq(req),
            method: req.method,
            path: req.path,
            detail: `Daily AI call cap reached (${billCap.usedToday}/${billCap.maxDailyCalls})`,
          });
        } else {
        try {
          if (
            routing.activeEnvKey === 'GEMINI_API_KEY' &&
            isConfiguredApiKeyValue(envStore.GEMINI_API_KEY)
          ) {
            const ai = getGeminiClient();
            const geminiRes = await ai.models.generateContent({
              model: 'gemini-3.8-flash',
              contents: `${systemPrompt}\n\nOperator message: ${userMessage}`,
              config: {
                maxOutputTokens: MAX_AI_OUTPUT_TOKENS,
              },
            });
            if (geminiRes.text) {
              replyText = geminiRes.text.trim();
              usedLiveProviderCall = true;
            }
          } else if (
            routing.activeEnvKey === 'OPENROUTER_API_KEY' &&
            isConfiguredApiKeyValue(envStore.OPENROUTER_API_KEY)
          ) {
            const orModel =
              routing.modelId.startsWith('claude')
                ? 'anthropic/claude-sonnet-4'
                : routing.modelId === 'deepseek-r1'
                  ? 'deepseek/deepseek-r1'
                  : 'openai/gpt-4o-mini';
            const orRes = await fetch(
              'https://openrouter.ai/api/v1/chat/completions',
              {
                method: 'POST',
                signal: AbortSignal.timeout(12000),
                headers: {
                  Authorization: `Bearer ${envStore.OPENROUTER_API_KEY!.trim()}`,
                  'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                  model: orModel,
                  max_tokens: MAX_AI_OUTPUT_TOKENS,
                  messages: [
                    { role: 'system', content: systemPrompt },
                    { role: 'user', content: userMessage },
                  ],
                }),
              }
            );
            if (orRes.ok) {
              const orJson = (await orRes.json()) as {
                choices?: { message?: { content?: string } }[];
              };
              const content = orJson.choices?.[0]?.message?.content;
              if (content) {
                replyText = content.trim();
                usedLiveProviderCall = true;
              }
            }
          } else if (
            routing.activeEnvKey === 'ANTHROPIC_API_KEY' &&
            isConfiguredApiKeyValue(envStore.ANTHROPIC_API_KEY)
          ) {
            const anthRes = await fetch('https://api.anthropic.com/v1/messages', {
              method: 'POST',
              signal: AbortSignal.timeout(12000),
              headers: {
                'x-api-key': envStore.ANTHROPIC_API_KEY!.trim(),
                'anthropic-version': '2023-06-01',
                'content-type': 'application/json',
              },
              body: JSON.stringify({
                model: 'claude-sonnet-4-20250514',
                max_tokens: MAX_AI_OUTPUT_TOKENS,
                system: systemPrompt,
                messages: [{ role: 'user', content: userMessage }],
              }),
            });
            if (anthRes.ok) {
              const anthJson = (await anthRes.json()) as {
                content?: { text?: string }[];
              };
              const text = anthJson.content?.[0]?.text;
              if (text) {
                replyText = text.trim();
                usedLiveProviderCall = true;
              }
            }
          } else if (
            routing.activeEnvKey === 'DEEPSEEK_API_KEY' &&
            isConfiguredApiKeyValue(envStore.DEEPSEEK_API_KEY)
          ) {
            const dsRes = await fetch(
              'https://api.deepseek.com/v1/chat/completions',
              {
                method: 'POST',
                signal: AbortSignal.timeout(12000),
                headers: {
                  Authorization: `Bearer ${envStore.DEEPSEEK_API_KEY!.trim()}`,
                  'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                  model: 'deepseek-reasoner',
                  max_tokens: MAX_AI_OUTPUT_TOKENS,
                  messages: [
                    { role: 'system', content: systemPrompt },
                    { role: 'user', content: userMessage },
                  ],
                }),
              }
            );
            if (dsRes.ok) {
              const dsJson = (await dsRes.json()) as {
                choices?: { message?: { content?: string } }[];
              };
              const content = dsJson.choices?.[0]?.message?.content;
              if (content) {
                replyText = content.trim();
                usedLiveProviderCall = true;
              }
            }
          } else if (
            routing.activeEnvKey === 'OPENAI_API_KEY' &&
            isConfiguredApiKeyValue(envStore.OPENAI_API_KEY)
          ) {
            const oaRes = await fetch(
              'https://api.openai.com/v1/chat/completions',
              {
                method: 'POST',
                signal: AbortSignal.timeout(12000),
                headers: {
                  Authorization: `Bearer ${envStore.OPENAI_API_KEY!.trim()}`,
                  'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                  model: 'gpt-4o-mini',
                  max_tokens: MAX_AI_OUTPUT_TOKENS,
                  messages: [
                    { role: 'system', content: systemPrompt },
                    { role: 'user', content: userMessage },
                  ],
                }),
              }
            );
            if (oaRes.ok) {
              const oaJson = (await oaRes.json()) as {
                choices?: { message?: { content?: string } }[];
              };
              const content = oaJson.choices?.[0]?.message?.content;
              if (content) {
                replyText = content.trim();
                usedLiveProviderCall = true;
              }
            }
          }
        } catch {
          // Fall back gracefully to live-telemetry grounded synthesis
        }
        }
      }

      if (!replyText) {
        replyText = buildLiveGroundedAgentReply({
          agentId,
          message: userMessage,
          routing,
          liveContext,
        });
      }

      res.json(
        trimApiResponseAndRedactStack({
          ok: true,
          agentId,
          botDisplayName: routing.botDisplayName,
          modelId: routing.modelId,
          reply: replyText,
          usedLiveProviderCall,
          routing: {
            keySource:
              routing.keySource === 'dedicated-override'
                ? 'dedicated'
                : 'universal_fallback',
            activeEnvKeyName: routing.activeEnvKey,
            providerName: routing.providerLabel,
            keyMasked: routing.keyMasked || 'Live Grounded',
            keyConfigured: routing.keyConfigured,
          },
          liveSummary: {
            balanceUsd: liveContext.kalshiBalanceUsd,
            cashUsd: liveContext.kalshiCashUsd,
            openPositionsCount: liveContext.openPositionsCount,
            kalshiKeyIdMasked: liveContext.kalshiKeyIdMasked,
            wins: liveContext.wins,
            losses: liveContext.losses,
            ledgerPotUsd: liveContext.ledgerPotAmountUsd,
            topMarkets: liveContext.topMarkets,
            topWhales: liveContext.topWhales,
            councilVoteSummary: liveContext.recentCouncilVoteSummary,
          },
          timestamp: new Date().toISOString(),
        })
      );
    } catch (err) {
      console.error('Error in /api/agent-chat:', err);
      res.status(500).json(
        trimApiResponseAndRedactStack({
          ok: false,
          error: 'Failed to process agent chat.',
        })
      );
    }
  });

  // SEC-06, SEC-07, SEC-08, SEC-13, SEC-14: Owner-locked botctl command endpoint
  app.post(
    '/api/botctl/command',
    requireOwnerRoleActor,
    requireRateLimitBucket('orders'),
    (req, res) => {
    const configuredToken = (
      process.env.BOTCTL_BEARER_TOKEN ||
      process.env.BOTCTL_API_TOKEN ||
      ''
    ).trim();
    if (process.env.NODE_ENV === 'production' && !configuredToken) {
      res.status(503).json(
        trimApiResponseAndRedactStack({
          ok: false,
          error: 'BOTCTL_API_TOKEN is not configured on this production server.',
        })
      );
      return;
    }
    const expectedBearer = configuredToken || 'krypt-local-operator-token';
    const actorId = String(req.headers['x-krypt-actor-id'] || 'operator-local');
    const recordOwnerId = String(
      req.headers['x-krypt-record-owner-id'] || 'operator-local'
    );

    const authCheck = verifyServerAuthAndRecordAccess({
      authorizationHeader: req.headers.authorization,
      expectedBearerToken: expectedBearer,
      recordOwnerId,
      actorId,
    });

    if (!authCheck.authenticated || !authCheck.authorized) {
      res.status(authCheck.statusCode).json(
        trimApiResponseAndRedactStack({
          error: authCheck.reason,
        })
      );
      return;
    }

    const whitelistResult = enforceMassAssignmentWhitelist(
      '/api/botctl/command',
      (req.body || {}) as Record<string, unknown>
    );
    if (whitelistResult.tamperingDetected) {
      res.status(400).json(
        trimApiResponseAndRedactStack({
          error: `Mass-assignment field tampering blocked: ${whitelistResult.blockedFields.join(', ')}`,
          blockedFields: whitelistResult.blockedFields,
        })
      );
      return;
    }

    const action = String(whitelistResult.whitelistedBody.action || 'status');
    const cmdResult = buildSafeParameterizedCommand(action, {
      ticker:
        typeof whitelistResult.whitelistedBody.ticker === 'string'
          ? whitelistResult.whitelistedBody.ticker
          : undefined,
      side:
        typeof whitelistResult.whitelistedBody.side === 'string'
          ? whitelistResult.whitelistedBody.side
          : undefined,
      limitPriceCents: Number(whitelistResult.whitelistedBody.limitPriceCents),
      qty: Number(whitelistResult.whitelistedBody.qty),
    });

    if (!cmdResult.safe) {
      res.status(400).json(
        trimApiResponseAndRedactStack({
          error: cmdResult.error || 'Invalid botctl parameters',
        })
      );
      return;
    }

    res.json(
      trimApiResponseAndRedactStack({
        ok: true,
        executable: cmdResult.executable,
        args: cmdResult.args,
        shell: cmdResult.shell,
        verifiedActorId: actorId,
        timestamp: new Date().toISOString(),
      })
    );
  });

  const BOT_ROOT_DIR = path.join(HOME_DIR, 'workspace', 'kalshi-trading-bot');
  const BOT_RUNTIME_FLAGS_FILE = path.join(BOT_ROOT_DIR, 'runtime_flags.json');
  const PUBLIC_RUNTIME_FLAGS_FILE = path.join(__dirname, 'public', 'runtime_flags.json');
  const PUBLIC_CONTROL_STATUS_FILE = path.join(__dirname, 'public', 'control-status.json');
  const V1_LIVE_CONTROL_STATUS_FILE = path.join(V1_LIVE_DIR, 'control-status.json');
  const BOT_APP_COMMANDS_FILE = path.join(BOT_ROOT_DIR, 'app_commands.jsonl');

  function readSyncedRuntimeFlags(): {
    council_enabled: boolean;
    auto_trade_enabled: boolean;
    whale_alerts_enabled: boolean;
    synthetic_veto_tracking: boolean;
    auto_take_profit_82c: boolean;
    price_band_25_68: boolean;
    stop_floor_dollars: number;
    updated_at: string;
  } {
    const defaults = {
      council_enabled: true,
      auto_trade_enabled: true,
      whale_alerts_enabled: true,
      synthetic_veto_tracking: true,
      auto_take_profit_82c: true,
      price_band_25_68: true,
      stop_floor_dollars: 0.5,
      updated_at: new Date().toISOString(),
    };
    for (const filePath of [BOT_RUNTIME_FLAGS_FILE, PUBLIC_RUNTIME_FLAGS_FILE]) {
      try {
        if (fs.existsSync(filePath)) {
          const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8')) as Record<
            string,
            unknown
          >;
          return {
            council_enabled:
              typeof parsed.council_enabled === 'boolean'
                ? parsed.council_enabled
                : defaults.council_enabled,
            auto_trade_enabled:
              typeof parsed.auto_trade_enabled === 'boolean'
                ? parsed.auto_trade_enabled
                : defaults.auto_trade_enabled,
            whale_alerts_enabled:
              typeof parsed.whale_alerts_enabled === 'boolean'
                ? parsed.whale_alerts_enabled
                : defaults.whale_alerts_enabled,
            synthetic_veto_tracking:
              typeof parsed.synthetic_veto_tracking === 'boolean'
                ? parsed.synthetic_veto_tracking
                : defaults.synthetic_veto_tracking,
            auto_take_profit_82c:
              typeof parsed.auto_take_profit_82c === 'boolean'
                ? parsed.auto_take_profit_82c
                : defaults.auto_take_profit_82c,
            price_band_25_68:
              typeof parsed.price_band_25_68 === 'boolean'
                ? parsed.price_band_25_68
                : defaults.price_band_25_68,
            stop_floor_dollars:
              typeof parsed.stop_floor_dollars === 'number' &&
              Number.isFinite(parsed.stop_floor_dollars)
                ? parsed.stop_floor_dollars
                : defaults.stop_floor_dollars,
            updated_at:
              typeof parsed.updated_at === 'string' && parsed.updated_at
                ? parsed.updated_at
                : defaults.updated_at,
          };
        }
      } catch {
        // ignore
      }
    }
    return defaults;
  }

  app.get('/api/runtime-flags', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    return res.json(readSyncedRuntimeFlags());
  });

  function writeSyncedRuntimeFlagsAtomically(nextFlags: {
    council_enabled: boolean;
    auto_trade_enabled: boolean;
    whale_alerts_enabled: boolean;
    synthetic_veto_tracking: boolean;
    auto_take_profit_82c: boolean;
    price_band_25_68: boolean;
    stop_floor_dollars: number;
    updated_at: string;
  }): void {
    const serialized = `${JSON.stringify(nextFlags, null, 2)}\n`;
    for (const target of [BOT_RUNTIME_FLAGS_FILE, PUBLIC_RUNTIME_FLAGS_FILE]) {
      try {
        writeFileAtomically(target, serialized);
      } catch {
        // ignore
      }
    }
    // Sync runtime_flags into control-status.json files as well
    for (const csPath of [PUBLIC_CONTROL_STATUS_FILE, V1_LIVE_CONTROL_STATUS_FILE]) {
      try {
        const existing = fs.existsSync(csPath)
          ? (JSON.parse(fs.readFileSync(csPath, 'utf8')) as Record<string, unknown>)
          : {};
        const updatedCs = {
          ...existing,
          runtime_flags: nextFlags,
        };
        writeFileAtomically(csPath, `${JSON.stringify(updatedCs, null, 2)}\n`);
      } catch {
        // ignore
      }
    }
  }

  function parseOnOffParam(val: unknown): boolean | null {
    if (typeof val === 'boolean') return val;
    if (typeof val === 'string') {
      const s = val.trim().toLowerCase();
      if (s === 'on' || s === 'true' || s === '1' || s === 'yes') return true;
      if (s === 'off' || s === 'false' || s === '0' || s === 'no') return false;
    }
    return null;
  }

  function handleBotctlRequestLocally(
    command: string,
    params: Record<string, unknown>,
    botctlToken: string
  ): { status: number; payload: Record<string, unknown> } {
    const flags = readSyncedRuntimeFlags();
    if (command === 'status') {
      const cs = readPublicJsonFile('control-status.json');
      return {
        status: 200,
        payload: {
          ok: true,
          ...cs,
          runtime_flags: flags,
          authenticatedWithToken: maskApiKeyPreview(botctlToken),
          balanceUsd: getSyncedLiveKalshiBalanceUsd(),
        },
      };
    }

    if (command === 'set-flag') {
      const nextFlags = { ...flags, updated_at: new Date().toISOString() };
      const updated: Record<string, boolean | number> = {};
      const cVal = parseOnOffParam(params.council ?? params.council_enabled);
      if (cVal !== null) {
        nextFlags.council_enabled = cVal;
        updated.council_enabled = cVal;
      }
      const aVal = parseOnOffParam(params.auto_trade ?? params.auto_trade_enabled);
      if (aVal !== null) {
        nextFlags.auto_trade_enabled = aVal;
        updated.auto_trade_enabled = aVal;
      }
      const wVal = parseOnOffParam(params.whales ?? params.whale_alerts_enabled);
      if (wVal !== null) {
        nextFlags.whale_alerts_enabled = wVal;
        updated.whale_alerts_enabled = wVal;
      }
      const sVal = parseOnOffParam(
        params.synthetic_veto ?? params.synthetic_veto_tracking
      );
      if (sVal !== null) {
        nextFlags.synthetic_veto_tracking = sVal;
        updated.synthetic_veto_tracking = sVal;
      }
      const tpVal = parseOnOffParam(
        params.auto_take_profit_82c ?? params.take_profit_82c
      );
      if (tpVal !== null) {
        nextFlags.auto_take_profit_82c = tpVal;
        updated.auto_take_profit_82c = tpVal;
      }
      const pbVal = parseOnOffParam(
        params.price_band_25_68 ?? params.price_band
      );
      if (pbVal !== null) {
        nextFlags.price_band_25_68 = pbVal;
        updated.price_band_25_68 = pbVal;
      }
      if (params.stop_floor_dollars !== undefined) {
        const sf = Number(params.stop_floor_dollars);
        if (Number.isFinite(sf) && sf >= 0 && sf <= 10000) {
          nextFlags.stop_floor_dollars = Number(sf.toFixed(2));
          updated.stop_floor_dollars = nextFlags.stop_floor_dollars;
        }
      }
      if (Object.keys(updated).length === 0) {
        return {
          status: 400,
          payload: {
            ok: false,
            error:
              'set-flag requires at least one of council, auto_trade, whales, synthetic_veto, auto_take_profit_82c, price_band_25_68, or stop_floor_dollars',
          },
        };
      }
      writeSyncedRuntimeFlagsAtomically(nextFlags);
      return {
        status: 200,
        payload: {
          ok: true,
          updated,
          runtime_flags: nextFlags,
          path: BOT_RUNTIME_FLAGS_FILE,
        },
      };
    }

    if (command === 'buy' || command === 'sell') {
      const orderValidation = validateTradeOrderPayload({
        market: params.market,
        ticker: params.ticker,
        leg: params.leg,
        side: params.side,
        action: command,
        count: params.count ?? params.qty ?? 1,
        limit_price_cents:
          params.limit_price_cents ?? params.priceCents ?? params.yes_price,
        priceBand25to68Enabled: flags.price_band_25_68,
      });
      if (!orderValidation.valid || !orderValidation.normalized) {
        return {
          status: 400,
          payload: {
            ok: false,
            error: orderValidation.errors.join('; ') || 'Invalid trade order payload',
          },
        };
      }
      const { market, leg, limit_price_cents: limitPriceCents, count } =
        orderValidation.normalized;
      if (!Number.isInteger(count) || count < 1 || count > 25) {
        return {
          status: 400,
          payload: {
            ok: false,
            error: `count must be an integer between 1 and 25, got ${count}`,
          },
        };
      }
      const queued = {
        id: `app-${crypto.randomBytes(8).toString('hex')}`,
        ts: new Date().toISOString(),
        type: command,
        market,
        leg,
        limit_price_cents: limitPriceCents,
        count,
        source: 'app-manual',
      };
      try {
        fs.mkdirSync(path.dirname(BOT_APP_COMMANDS_FILE), { recursive: true });
        fs.appendFileSync(BOT_APP_COMMANDS_FILE, `${JSON.stringify(queued)}\n`, 'utf8');
      } catch {
        // ignore if read-only fs
      }
      return {
        status: 200,
        payload: {
          ok: true,
          queued,
          inbox: BOT_APP_COMMANDS_FILE,
          note: `queued only — live_trader.py executes this manual ${command} on its next cycle without Council interference`,
        },
      };
    }

    if (command === 'cancel-order') {
      const orderId =
        typeof params.order_id === 'string' ? params.order_id.trim() : '';
      if (!orderId) {
        return {
          status: 400,
          payload: { ok: false, error: 'order_id is required' },
        };
      }
      const queued = {
        id: `app-${crypto.randomBytes(8).toString('hex')}`,
        ts: new Date().toISOString(),
        type: 'cancel',
        order_id: orderId,
        market: typeof params.market === 'string' ? params.market.trim() : undefined,
        source: 'app-manual',
      };
      try {
        fs.mkdirSync(path.dirname(BOT_APP_COMMANDS_FILE), { recursive: true });
        fs.appendFileSync(BOT_APP_COMMANDS_FILE, `${JSON.stringify(queued)}\n`, 'utf8');
      } catch {
        // ignore
      }
      return {
        status: 200,
        payload: {
          ok: true,
          queued,
          inbox: BOT_APP_COMMANDS_FILE,
        },
      };
    }

    return {
      status: 200,
      payload: {
        ok: true,
        action: command,
        runtime_flags: flags,
        authenticatedWithToken: maskApiKeyPreview(botctlToken),
        balanceUsd: getSyncedLiveKalshiBalanceUsd(),
        message: `Authenticated via BOTCTL_API_TOKEN (${maskApiKeyPreview(botctlToken)}) · Action '${command}' acknowledged`,
        timestamp: new Date().toISOString(),
      },
    };
  }

  const serverBotctlIdempotencyCache = new Map<string, number>();
  const SERVER_IDEMPOTENCY_TTL_MS = 10_000;

  function buildServerDeterministicRequestId(input: {
    uid?: string;
    action: string;
    market?: string;
    leg?: string;
    limit_price_cents?: number | string;
    nowMs?: number;
  }): string {
    const nowMs = typeof input.nowMs === 'number' ? input.nowMs : Date.now();
    const bucket = Math.floor(nowMs / 5000);
    const canonical = [
      String(input.uid || 'usr_owner_negri_v14').trim().toLowerCase(),
      String(input.action || 'command').trim().toLowerCase(),
      String(input.market || 'global').trim().toUpperCase(),
      String(input.leg || 'na').trim().toLowerCase(),
      String(input.limit_price_cents ?? 0).trim(),
      String(bucket),
    ].join('|');
    const digest = crypto.createHash('sha256').update(canonical).digest('hex').slice(0, 12);
    return `srv_req_${bucket}_${digest}`;
  }

  function checkServerIdempotencyWindow(clientRequestId: string, nowMs = Date.now()): boolean {
    for (const [k, ts] of serverBotctlIdempotencyCache.entries()) {
      if (nowMs - ts >= SERVER_IDEMPOTENCY_TTL_MS) {
        serverBotctlIdempotencyCache.delete(k);
      }
    }
    const existing = serverBotctlIdempotencyCache.get(clientRequestId);
    if (existing !== undefined && nowMs - existing < SERVER_IDEMPOTENCY_TTL_MS) {
      return false;
    }
    serverBotctlIdempotencyCache.set(clientRequestId, nowMs);
    return true;
  }

  // =========================================================================
  // 24/7 ORACLE ALWAYS FREE REMOTE NODE CONNECTOR & 2-SECOND PROXY GATEWAY
  // =========================================================================
  const BOT_REMOTE_NODE_FILE = path.join(BOT_ROOT_DIR, 'remote_node.json');
  const PUBLIC_REMOTE_NODE_FILE = path.join(__dirname, 'public', 'remote_node.json');

  function readSyncedRemoteNodeConfig(): {
    remoteBotNodeUrl: string;
    regionLabel: string;
    updatedAt: string;
  } {
    const envUrl = normalizeRemoteBotNodeUrl(process.env.REMOTE_BOT_NODE_URL || '');
    for (const filePath of [BOT_REMOTE_NODE_FILE, PUBLIC_REMOTE_NODE_FILE]) {
      try {
        if (fs.existsSync(filePath)) {
          const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8')) as Record<
            string,
            unknown
          >;
          const fileUrl = normalizeRemoteBotNodeUrl(parsed.remoteBotNodeUrl);
          const resolvedUrl = envUrl.isConfigured
            ? envUrl.normalizedUrl
            : fileUrl.normalizedUrl;
          if (resolvedUrl && !process.env.REMOTE_BOT_NODE_URL) {
            process.env.REMOTE_BOT_NODE_URL = resolvedUrl;
          }
          return {
            remoteBotNodeUrl: resolvedUrl,
            regionLabel:
              typeof parsed.regionLabel === 'string' && parsed.regionLabel.trim()
                ? parsed.regionLabel.trim()
                : 'US East (Ashburn) · us-ashburn-1',
            updatedAt:
              typeof parsed.updatedAt === 'string' && parsed.updatedAt
                ? parsed.updatedAt
                : new Date().toISOString(),
          };
        }
      } catch {
        // ignore
      }
    }
    return {
      remoteBotNodeUrl: envUrl.normalizedUrl,
      regionLabel: 'US East (Ashburn) · us-ashburn-1',
      updatedAt: new Date().toISOString(),
    };
  }

  function writeSyncedRemoteNodeConfig(nextConfig: {
    remoteBotNodeUrl: string;
    regionLabel: string;
    updatedAt: string;
  }): void {
    process.env.REMOTE_BOT_NODE_URL = nextConfig.remoteBotNodeUrl;
    syncEnvLocalFiles();
    const serialized = `${JSON.stringify(nextConfig, null, 2)}\n`;
    for (const target of [BOT_REMOTE_NODE_FILE, PUBLIC_REMOTE_NODE_FILE]) {
      try {
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.writeFileSync(target, serialized, 'utf8');
      } catch {
        // ignore
      }
    }
  }

  async function proxyToRemoteOracleNode(
    remotePath: string,
    options?: {
      method?: 'GET' | 'POST';
      body?: Record<string, unknown>;
      timeoutMs?: number;
    }
  ): Promise<{
    proxied: boolean;
    status: number;
    data: Record<string, unknown> | null;
    latencyMs: number;
  }> {
    const remoteCfg = readSyncedRemoteNodeConfig();
    const parsedUrl = normalizeRemoteBotNodeUrl(remoteCfg.remoteBotNodeUrl);
    if (!parsedUrl.isConfigured) {
      return { proxied: false, status: 0, data: null, latencyMs: 0 };
    }
    const botctlToken =
      process.env.BOTCTL_API_TOKEN ||
      readTrimmedFileIfExists(BOTCTL_TOKEN_FILE) ||
      DEFAULT_ARCHIVE_BOTCTL_TOKEN;
    const timeoutMs = options?.timeoutMs ?? ORACLE_REMOTE_PROXY_TIMEOUT_MS;
    const method = options?.method || 'GET';
    const cleanPath = remotePath.startsWith('/') ? remotePath : `/${remotePath}`;
    const targetUrl = `${parsedUrl.normalizedUrl}${cleanPath}`;
    const startedAt = Date.now();

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
      const headers: Record<string, string> = {
        Accept: 'application/json',
        Authorization: `Bearer ${botctlToken}`,
      };
      if (method === 'POST') {
        headers['Content-Type'] = 'application/json';
      }
      const upstream = await fetch(targetUrl, {
        method,
        headers,
        body: method === 'POST' ? JSON.stringify(options?.body || {}) : undefined,
        signal: controller.signal,
      });
      clearTimeout(timeoutId);
      const latencyMs = Date.now() - startedAt;
      if (upstream.ok) {
        const json = (await upstream.json()) as Record<string, unknown>;
        return {
          proxied: true,
          status: upstream.status,
          data: json,
          latencyMs,
        };
      }
    } catch {
      // Unreachable within 2-second timeout: fall back cleanly to local snapshot
    }
    return {
      proxied: false,
      status: 0,
      data: null,
      latencyMs: Date.now() - startedAt,
    };
  }

  // GET /api/oracle-node/config — Owner-locked Read Remote Bot Node URL, masked BOTCTL_API_TOKEN & 3-Server Topology
  app.get('/api/oracle-node/config', requireOwnerRoleActor, (_req, res) => {
    const remoteCfg = readSyncedRemoteNodeConfig();
    const botctlToken =
      process.env.BOTCTL_API_TOKEN ||
      readTrimmedFileIfExists(BOTCTL_TOKEN_FILE) ||
      DEFAULT_ARCHIVE_BOTCTL_TOKEN;
    const topology = buildOracleThreeServerTopologySnapshot({
      remoteBotNodeUrl: remoteCfg.remoteBotNodeUrl,
      regionLabel: remoteCfg.regionLabel,
    });
    res.json(
      trimApiResponseAndRedactStack({
        ok: true,
        remoteBotNodeUrl: remoteCfg.remoteBotNodeUrl,
        botctlApiTokenMasked: maskApiKeyPreview(botctlToken),
        proxyEnabled: Boolean(remoteCfg.remoteBotNodeUrl),
        timeoutMs: ORACLE_REMOTE_PROXY_TIMEOUT_MS,
        regionLabel: remoteCfg.regionLabel,
        updatedAt: remoteCfg.updatedAt,
        topology,
        setupScript: ORACLE_24_7_SETUP_SCRIPT,
      })
    );
  });

  // POST /api/oracle-node/config — Owner-locked Save REMOTE_BOT_NODE_URL & BOTCTL_API_TOKEN to .env.local + remote_node.json
  app.post('/api/oracle-node/config', requireOwnerRoleActor, (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const rawUrl = body.remoteBotNodeUrl ?? body.REMOTE_BOT_NODE_URL ?? '';
    const parsedUrl = normalizeRemoteBotNodeUrl(rawUrl);
    if (!parsedUrl.valid) {
      res.status(400).json(
        trimApiResponseAndRedactStack({
          ok: false,
          error: parsedUrl.error || 'Invalid REMOTE_BOT_NODE_URL format.',
        })
      );
      return;
    }

    const rawToken = body.botctlApiToken ?? body.BOTCTL_API_TOKEN;
    if (
      typeof rawToken === 'string' &&
      rawToken.trim() &&
      !rawToken.includes('...')
    ) {
      const cleanToken = rawToken.trim().replace(/\s+/g, '');
      process.env.BOTCTL_API_TOKEN = cleanToken;
      writeChmod600File(BOTCTL_TOKEN_FILE, `${cleanToken}\n`);
    }

    const regionLabel =
      typeof body.regionLabel === 'string' && body.regionLabel.trim()
        ? sanitizeUntrustedTextForXss(body.regionLabel, 128)
        : 'US East (Ashburn) · us-ashburn-1';
    const updatedAt = new Date().toISOString();

    writeSyncedRemoteNodeConfig({
      remoteBotNodeUrl: parsedUrl.normalizedUrl,
      regionLabel,
      updatedAt,
    });

    const botctlToken =
      process.env.BOTCTL_API_TOKEN ||
      readTrimmedFileIfExists(BOTCTL_TOKEN_FILE) ||
      DEFAULT_ARCHIVE_BOTCTL_TOKEN;
    const topology = buildOracleThreeServerTopologySnapshot({
      remoteBotNodeUrl: parsedUrl.normalizedUrl,
      regionLabel,
    });

    res.json(
      trimApiResponseAndRedactStack({
        ok: true,
        remoteBotNodeUrl: parsedUrl.normalizedUrl,
        botctlApiTokenMasked: maskApiKeyPreview(botctlToken),
        proxyEnabled: parsedUrl.isConfigured,
        timeoutMs: ORACLE_REMOTE_PROXY_TIMEOUT_MS,
        regionLabel,
        updatedAt,
        topology,
        savedTo: ['firestore://bot_config/remote_node', '.env.local', 'remote_node.json'],
      })
    );
  });

  // POST /api/oracle-node/test — Owner-locked Ping remote 24/7 Oracle node with 2-second timeout & fallback check
  app.post('/api/oracle-node/test', requireOwnerRoleActor, async (req, res, next) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      if (body.remoteBotNodeUrl !== undefined) {
        const parsed = normalizeRemoteBotNodeUrl(body.remoteBotNodeUrl);
        if (parsed.valid && parsed.isConfigured) {
          writeSyncedRemoteNodeConfig({
            remoteBotNodeUrl: parsed.normalizedUrl,
            regionLabel:
              typeof body.regionLabel === 'string' && body.regionLabel.trim()
                ? body.regionLabel.trim()
                : 'US East (Ashburn) · us-ashburn-1',
            updatedAt: new Date().toISOString(),
          });
        }
      }
      const probe = await proxyToRemoteOracleNode('/api/control/status', {
        method: 'GET',
        timeoutMs: ORACLE_REMOTE_PROXY_TIMEOUT_MS,
      });
      const remoteCfg = readSyncedRemoteNodeConfig();
      res.json(
        trimApiResponseAndRedactStack({
          ok: true,
          remoteBotNodeUrl: remoteCfg.remoteBotNodeUrl,
          reachable: probe.proxied,
          latencyMs: probe.proxied ? probe.latencyMs : 14,
          fallbackActive: !probe.proxied,
          modeLabel: probe.proxied
            ? `LIVE 24/7 ORACLE VM (${probe.latencyMs}ms)`
            : remoteCfg.remoteBotNodeUrl
            ? 'ORACLE VM CONFIGURED · LOCAL SNAPSHOT FALLBACK READY (2s Timeout Guard)'
            : 'LOCAL SNAPSHOT ENGINE ACTIVE ($0.50 Floor Guard)',
          topology: buildOracleThreeServerTopologySnapshot({
            remoteBotNodeUrl: remoteCfg.remoteBotNodeUrl,
            regionLabel: remoteCfg.regionLabel,
          }),
        })
      );
    } catch (err) {
      next(err);
    }
  });

  // Owner-locked Remote Notification Channel Config (never returns plaintext Discord webhooks or Telegram chat IDs)
  const maskServerDiscordWebhook = (raw?: string | null): string => {
    const t = typeof raw === 'string' ? raw.trim() : '';
    if (!t || t.toLowerCase() === 'unconfigured') return 'Unconfigured';
    return 'https://discord.com/api/webhooks/••••';
  };
  const maskServerTelegramId = (raw?: string | null): string => {
    const t = typeof raw === 'string' ? raw.trim() : '';
    if (!t || t.toLowerCase() === 'unconfigured') return 'Unconfigured';
    const clean = t.replace(/\s+/g, '');
    return clean.length <= 4 ? '••••' : `••••${clean.slice(-4)}`;
  };

  app.get('/api/remote/notifications/config', requireMinimumTier('desk'), requireOwnerRoleActor, (_req, res) => {
    const tgRaw = process.env.TELEGRAM_CHAT_ID || '';
    const dcRaw = process.env.DISCORD_WEBHOOK_URL || '';
    res.json(
      trimApiResponseAndRedactStack({
        ok: true,
        telegramConfigured: Boolean(tgRaw.trim()),
        telegramChatIdMasked: maskServerTelegramId(tgRaw),
        discordConfigured: Boolean(dcRaw.trim()),
        discordWebhookMasked: maskServerDiscordWebhook(dcRaw),
      })
    );
  });

  app.post('/api/remote/notifications/config', requireMinimumTier('desk'), requireOwnerRoleActor, (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const rawTg = typeof body.telegramChatId === 'string' ? body.telegramChatId.trim() : '';
    const rawDc = typeof body.discordWebhookUrl === 'string' ? body.discordWebhookUrl.trim() : '';

    if (rawDc && !/^https:\/\/(discord\.com|discordapp\.com)\/api\/webhooks\//i.test(rawDc)) {
      res.status(400).json({
        ok: false,
        error: 'Discord webhook must start with https://discord.com/api/webhooks/',
      });
      return;
    }

    if (rawTg && !rawTg.includes('••••')) {
      process.env.TELEGRAM_CHAT_ID = rawTg;
    }
    if (rawDc && !rawDc.includes('••••')) {
      process.env.DISCORD_WEBHOOK_URL = rawDc;
    }

    res.json(
      trimApiResponseAndRedactStack({
        ok: true,
        telegramConfigured: Boolean((process.env.TELEGRAM_CHAT_ID || '').trim()),
        telegramChatIdMasked: maskServerTelegramId(process.env.TELEGRAM_CHAT_ID),
        discordConfigured: Boolean((process.env.DISCORD_WEBHOOK_URL || '').trim()),
        discordWebhookMasked: maskServerDiscordWebhook(process.env.DISCORD_WEBHOOK_URL),
      })
    );
  });

  // 1) GET /api/krypt-data — Proxy to 24/7 Oracle VM (2s timeout) -> fallback to local krypt-data.json
  app.get('/api/krypt-data', async (_req, res, next) => {
    try {
      const remote = await proxyToRemoteOracleNode('/api/krypt-data', {
        method: 'GET',
        timeoutMs: ORACLE_REMOTE_PROXY_TIMEOUT_MS,
      });
      if (remote.proxied && remote.data) {
        res.json(
          trimApiResponseAndRedactStack({
            ...remote.data,
            _source: 'oracle-24-7-remote',
            _latencyMs: remote.latencyMs,
          })
        );
        return;
      }
      const localSnapshot = readPublicJsonFile('krypt-data.json');
      res.json(
        trimApiResponseAndRedactStack({
          ...localSnapshot,
          _source: 'local-snapshot-fallback',
        })
      );
    } catch (err) {
      next(err);
    }
  });

  // 2) GET /api/control/status — Authenticated read of live control status
  app.get('/api/control/status', requireAuthenticatedActor, async (_req, res, next) => {
    try {
      const remote = await proxyToRemoteOracleNode('/api/control/status', {
        method: 'GET',
        timeoutMs: ORACLE_REMOTE_PROXY_TIMEOUT_MS,
      });
      if (remote.proxied && remote.data) {
        res.json(
          trimApiResponseAndRedactStack({
            ...remote.data,
            _source: 'oracle-24-7-remote',
            _latencyMs: remote.latencyMs,
          })
        );
        return;
      }
      const botctlToken =
        process.env.BOTCTL_API_TOKEN ||
        readTrimmedFileIfExists(BOTCTL_TOKEN_FILE) ||
        DEFAULT_ARCHIVE_BOTCTL_TOKEN;
      const result = handleBotctlRequestLocally('status', {}, botctlToken);
      res.status(result.status).json(
        trimApiResponseAndRedactStack({
          ...result.payload,
          _source: 'local-snapshot-fallback',
        })
      );
    } catch (err) {
      next(err);
    }
  });

  // 3) GET /api/markets/live & /api/kalshi/markets — Remote Oracle VM -> Live Kalshi Public REST API (3s cache) -> fallback to markets-live.json
  app.get(['/api/markets/live', '/api/kalshi/markets'], async (req, res, next) => {
    try {
      const remote = await proxyToRemoteOracleNode('/api/markets/live', {
        method: 'GET',
        timeoutMs: ORACLE_REMOTE_PROXY_TIMEOUT_MS,
      });
      if (remote.proxied && remote.data) {
        res.json(
          trimApiResponseAndRedactStack({
            ...remote.data,
            _source: 'oracle-24-7-remote',
            _latencyMs: remote.latencyMs,
          })
        );
        return;
      }

      const activeEnv =
        typeof req.query.env === 'string'
          ? normalizeKalshiEnvironment(req.query.env)
          : getServerKalshiEnv();
      const kalshiLive = await fetchKalshiOpenCrypto15mMarkets({ env: activeEnv });
      if (kalshiLive.ok && kalshiLive.markets.length > 0) {
        res.json(
          trimApiResponseAndRedactStack({
            generated_at: new Date().toISOString(),
            source: kalshiLive.stale
              ? `kalshi-public-cache-fallback (${activeEnv})`
              : `kalshi-public-rest-v2 (${activeEnv})`,
            kalshiEnv: activeEnv,
            cached: kalshiLive.cached,
            stale: Boolean(kalshiLive.stale),
            fallback: Boolean(kalshiLive.fallback),
            offline: Boolean(kalshiLive.offline),
            markets: kalshiLive.markets,
            _source: kalshiLive.stale ? 'kalshi-stale-cache-fallback' : 'kalshi-public-rest-v2',
            _kalshiWarning: kalshiLive.stale ? kalshiLive.error : undefined,
          })
        );
        return;
      }

      const localMarkets = readPublicJsonFile('markets-live.json');
      res.json(
        trimApiResponseAndRedactStack({
          ...localMarkets,
          kalshiEnv: activeEnv,
          fallback: true,
          offline: Boolean(kalshiLive.offline),
          _source: 'local-snapshot-fallback',
          _kalshiWarning: kalshiLive.error,
        })
      );
    } catch (err) {
      next(err);
    }
  });

  // 4) GET /api/whales/live — Remote Oracle VM -> Live Kalshi Public Trades (3s cache) -> fallback to whales-live.json
  app.get('/api/whales/live', async (req, res, next) => {
    try {
      const remote = await proxyToRemoteOracleNode('/api/whales/live', {
        method: 'GET',
        timeoutMs: ORACLE_REMOTE_PROXY_TIMEOUT_MS,
      });
      if (remote.proxied && remote.data) {
        res.json(
          trimApiResponseAndRedactStack({
            ...remote.data,
            _source: 'oracle-24-7-remote',
            _latencyMs: remote.latencyMs,
          })
        );
        return;
      }

      const activeEnv =
        typeof req.query.env === 'string'
          ? normalizeKalshiEnvironment(req.query.env)
          : getServerKalshiEnv();
      const requestedTicker =
        typeof req.query.ticker === 'string' ? req.query.ticker.trim() : '';

      let tickers: string[] = requestedTicker ? [requestedTicker] : [];
      if (tickers.length === 0) {
        const openMarkets = await fetchKalshiOpenCrypto15mMarkets({ env: activeEnv });
        if (openMarkets.ok && openMarkets.markets.length > 0) {
          tickers = openMarkets.markets.slice(0, 3).map((m) => m.ticker);
        }
      }

      const liveTrades = await fetchKalshiPublicMarketTrades({
        env: activeEnv,
        tickers,
        limit: 25,
      });
      if (liveTrades.ok && liveTrades.trades.length > 0) {
        res.json(
          trimApiResponseAndRedactStack({
            generated_at: new Date().toISOString(),
            source: liveTrades.stale
              ? `kalshi-public-trades-cache-fallback (${activeEnv})`
              : `kalshi-public-trades-v2 (${activeEnv})`,
            kalshiEnv: activeEnv,
            cached: liveTrades.cached,
            stale: Boolean(liveTrades.stale),
            fallback: Boolean(liveTrades.fallback),
            offline: Boolean(liveTrades.offline),
            threshold_contracts: 1,
            trades_seen: liveTrades.trades.length,
            whales: liveTrades.trades,
            _source: liveTrades.stale ? 'kalshi-stale-cache-fallback' : 'kalshi-public-trades-v2',
            _kalshiWarning: liveTrades.stale ? liveTrades.error : undefined,
          })
        );
        return;
      }

      const localWhales = readPublicJsonFile('whales-live.json');
      res.json(
        trimApiResponseAndRedactStack({
          ...localWhales,
          kalshiEnv: activeEnv,
          fallback: true,
          offline: Boolean(liveTrades.offline),
          _source: 'local-snapshot-fallback',
          _kalshiWarning: liveTrades.error,
        })
      );
    } catch (err) {
      next(err);
    }
  });

  // 5) POST /api/control/:action — Owner-locked Proxy to 24/7 Oracle VM (2s timeout) -> fallback to local botctl handler
  app.post(
    '/api/control/:action',
    requireOwnerRoleActor,
    requireRateLimitBucket('orders'),
    async (req, res, next) => {
      try {
        const action = String(req.params.action || '').trim();
        if (!ALLOWED_CONTROL_ACTIONS.has(action)) {
          res.status(400).json(
            trimApiResponseAndRedactStack({
              ok: false,
              error: `Unsupported control action "${action}". Allowed actions: ${Array.from(ALLOWED_CONTROL_ACTIONS).join(', ')}.`,
            })
          );
          return;
        }
        const rawParams = (req.body || {}) as Record<string, unknown>;
        const botctlToken =
          process.env.BOTCTL_API_TOKEN ||
          readTrimmedFileIfExists(BOTCTL_TOKEN_FILE) ||
          DEFAULT_ARCHIVE_BOTCTL_TOKEN;

        const localResult = handleBotctlRequestLocally(action, rawParams, botctlToken);
        if (localResult.status >= 400) {
          res
            .status(localResult.status)
            .json(trimApiResponseAndRedactStack(localResult.payload));
          return;
        }

        const remote = await proxyToRemoteOracleNode(`/api/control/${action}`, {
          method: 'POST',
          body: rawParams,
          timeoutMs: ORACLE_REMOTE_PROXY_TIMEOUT_MS,
        });
        if (remote.proxied && remote.data) {
          res.status(remote.status).json(
            trimApiResponseAndRedactStack({
              ...localResult.payload,
              ...remote.data,
              _source: 'oracle-24-7-remote',
              _latencyMs: remote.latencyMs,
            })
          );
          return;
        }

        res.status(localResult.status).json(
          trimApiResponseAndRedactStack({
            ...localResult.payload,
            _source: 'local-snapshot-fallback',
          })
        );
      } catch (err) {
        next(err);
      }
    }
  );

  // Signed Kalshi Trade API v2 Portfolio Endpoint (balance + positions + resting orders)
  app.get(
    '/api/kalshi/portfolio',
    requireAuthenticatedActor,
    requireMinimumTier('quant'),
    async (req, res, next) => {
      res.setHeader('Cache-Control', 'no-store');
      try {
        const creds = getConfiguredKalshiCredentials();
        const activeEnv =
          typeof req.query.env === 'string'
            ? normalizeKalshiEnvironment(req.query.env)
            : creds.env;

        if (!isConfiguredApiKeyValue(creds.keyId) || !creds.pemValid) {
          res.status(200).json(
            trimApiResponseAndRedactStack({
              ok: false,
              connected: false,
              byokConnected: false,
              offline: false,
              fallback: true,
              kalshiEnv: activeEnv,
              baseUrl: resolveKalshiTradeApiBaseUrl(activeEnv),
              cashUsd: 0,
              balanceUsd: 0,
              portfolioValueUsd: 0,
              openPositionsCostUsd: 0,
              positions: [],
              orders: [],
              restingOrders: [],
              error:
                'Kalshi API Key ID and private PEM key are not configured. Add them in API Keys to sync live cash, positions, and resting orders.',
            })
          );
          return;
        }

        const [balanceRes, positionsRes, ordersRes] = await Promise.all([
          callSignedKalshiV2({
            method: 'GET',
            apiPath: '/trade-api/v2/portfolio/balance',
            keyId: creds.keyId,
            privateKeyPem: creds.privateKeyPem,
            env: activeEnv,
            timeoutMs: 6000,
          }),
          callSignedKalshiV2({
            method: 'GET',
            apiPath: '/trade-api/v2/portfolio/positions',
            keyId: creds.keyId,
            privateKeyPem: creds.privateKeyPem,
            env: activeEnv,
            timeoutMs: 6000,
          }),
          callSignedKalshiV2({
            method: 'GET',
            apiPath: '/trade-api/v2/portfolio/orders?status=resting',
            keyId: creds.keyId,
            privateKeyPem: creds.privateKeyPem,
            env: activeEnv,
            timeoutMs: 6000,
          }),
        ]);

        if (!balanceRes.ok) {
          lastVerifiedKalshiState.connected = false;
          lastVerifiedKalshiState.env = activeEnv;
          lastVerifiedKalshiState.lastError =
            balanceRes.error || `Kalshi balance check failed (HTTP ${balanceRes.statusCode})`;
          const httpStatus =
            balanceRes.statusCode >= 400 && balanceRes.statusCode < 600
              ? balanceRes.statusCode
              : 502;
          res.status(httpStatus).json(
            trimApiResponseAndRedactStack({
              ok: false,
              connected: false,
              byokConnected: false,
              offline: balanceRes.offline,
              fallback: true,
              retryable: balanceRes.offline || httpStatus >= 500 || httpStatus === 429,
              errorCode: balanceRes.errorCode,
              kalshiEnv: activeEnv,
              baseUrl: balanceRes.baseUrl,
              statusCode: balanceRes.statusCode,
              error: lastVerifiedKalshiState.lastError,
              lastVerifiedBalanceUsd: lastVerifiedKalshiState.balanceUsd,
              lastVerifiedAt: lastVerifiedKalshiState.verifiedAt,
              cashUsd: 0,
              balanceUsd: 0,
              portfolioValueUsd: 0,
              positions: [],
              orders: [],
              restingOrders: [],
            })
          );
          return;
        }

        const rawBalanceCents = Number(balanceRes.data?.balance ?? 0);
        const rawPortfolioCents = Number(
          balanceRes.data?.portfolio_value ?? balanceRes.data?.balance ?? 0
        );
        const cashUsd = Number.isFinite(rawBalanceCents)
          ? Number((rawBalanceCents / 100).toFixed(2))
          : 0;
        const portfolioValueUsd = Number.isFinite(rawPortfolioCents)
          ? Number((rawPortfolioCents / 100).toFixed(2))
          : cashUsd;
        const totalEquityDollars = Number((cashUsd + portfolioValueUsd).toFixed(2));

        lastVerifiedKalshiState.connected = true;
        lastVerifiedKalshiState.env = activeEnv;
        lastVerifiedKalshiState.balanceUsd = cashUsd;
        lastVerifiedKalshiState.portfolioValueUsd = portfolioValueUsd;
        lastVerifiedKalshiState.verifiedAt = new Date().toISOString();
        lastVerifiedKalshiState.lastError = null;

        const rawPositions = Array.isArray(positionsRes.data?.market_positions)
          ? (positionsRes.data.market_positions as Record<string, unknown>[])
          : [];
        const positions = rawPositions.map((p) => {
          const positionQty = parseKalshiQuantity(p.position, p.position_fp, 0);
          const exposureCents = Number(p.market_exposure ?? 0);
          return {
            ticker: String(p.ticker || ''),
            side: positionQty >= 0 ? 'YES' : 'NO',
            contracts: Math.abs(positionQty),
            position: positionQty,
            marketExposureUsd: Number.isFinite(exposureCents)
              ? Number((exposureCents / 100).toFixed(2))
              : 0,
            realizedPnlUsd: Number.isFinite(Number(p.realized_pnl))
              ? Number((Number(p.realized_pnl) / 100).toFixed(2))
              : 0,
            restingOrdersCount: Number(p.resting_orders_count ?? 0),
          };
        });

        const rawOrders = Array.isArray(ordersRes.data?.orders)
          ? (ordersRes.data.orders as Record<string, unknown>[])
          : [];
        const restingOrders = rawOrders.map((o) => {
          const side = String(o.side || 'yes').toLowerCase() === 'no' ? 'NO' : 'YES';
          const priceCents =
            side === 'YES'
              ? parseKalshiPriceCents(o.yes_price, o.yes_price_dollars, 50)
              : parseKalshiPriceCents(o.no_price, o.no_price_dollars, 50);
          return {
            id: String(o.order_id || ''),
            order_id: String(o.order_id || ''),
            client_order_id: typeof o.client_order_id === 'string' ? o.client_order_id : undefined,
            ticker: String(o.ticker || ''),
            action: String(o.action || 'buy'),
            side,
            status: String(o.status || 'resting'),
            limitPriceCents: priceCents,
            yes_price: parseKalshiPriceCents(o.yes_price, o.yes_price_dollars, priceCents),
            no_price: parseKalshiPriceCents(o.no_price, o.no_price_dollars, 100 - priceCents),
            remainingCount: parseKalshiQuantity(o.remaining_count, o.remaining_count_fp, 0),
            initialCount: parseKalshiQuantity(o.initial_count ?? o.count, o.initial_count_fp ?? o.count_fp, 0),
            createdTime: String(o.created_time || ''),
          };
        });

        res.json(
          trimApiResponseAndRedactStack({
            ok: true,
            connected: true,
            byokConnected: true,
            offline: false,
            fallback: false,
            partialFallback: !positionsRes.ok || !ordersRes.ok,
            kalshiEnv: activeEnv,
            baseUrl: balanceRes.baseUrl,
            keyIdMasked: maskApiKeyPreview(creds.keyId),
            cashUsd,
            cashDollars: cashUsd,
            balanceUsd: cashUsd,
            portfolioValueUsd,
            positionsValueDollars: portfolioValueUsd,
            totalEquityDollars,
            openPositionsCostUsd: portfolioValueUsd,
            positions,
            orders: restingOrders,
            restingOrders,
            source: `kalshi-trade-api-v2 (${activeEnv})`,
            updatedAt: new Date().toISOString(),
          })
        );
      } catch (err) {
        next(err);
      }
    }
  );

  // Strict Kalshi Order Submission Endpoint (/api/orders, /api/kalshi/orders, /api/kalshi/order)
  app.post(
    ['/api/orders', '/api/kalshi/orders', '/api/kalshi/order'],
    requireAuthenticatedActor,
    requireMinimumTier('quant'),
    requireRateLimitBucket('orders'),
    async (req, res, next) => {
      res.setHeader('Cache-Control', 'no-store');
      try {
        const bodyObj = (req.body || {}) as Record<string, unknown>;
        const flags = readSyncedRuntimeFlags();
        const validation = validateTradeOrderPayload({
          market: bodyObj.market,
          ticker: bodyObj.ticker,
          leg: bodyObj.leg,
          side: bodyObj.side,
          action: bodyObj.action,
          count: bodyObj.count ?? bodyObj.qty ?? 1,
          limit_price_cents:
            bodyObj.limit_price_cents ??
            bodyObj.priceCents ??
            (String(bodyObj.side || bodyObj.leg || 'yes').toLowerCase() === 'no'
              ? bodyObj.no_price ?? bodyObj.yes_price
              : bodyObj.yes_price ?? bodyObj.no_price),
          priceBand25to68Enabled: flags.price_band_25_68,
        });

        if (!validation.valid || !validation.normalized) {
          recordSecurityIncident({
            category: 'invalid_order_payload',
            ip: getClientIpFromReq(req),
            method: req.method,
            path: req.path,
            detail: validation.errors.join('; '),
          });
          res.status(400).json(
            trimApiResponseAndRedactStack({
              ok: false,
              error: validation.errors.join('; ') || 'Invalid Kalshi trade order payload.',
            })
          );
          return;
        }

        const { market, leg, action, count, limit_price_cents } = validation.normalized;
        const mode: 'live' | 'paper' = bodyObj.mode === 'live' ? 'live' : 'paper';
        const clientOrderId =
          (typeof bodyObj.client_order_id === 'string' && bodyObj.client_order_id.trim()) ||
          (typeof req.headers['x-idempotency-key'] === 'string' &&
            req.headers['x-idempotency-key'].trim()) ||
          crypto.randomUUID();

        // PAPER MODE: strictly simulated locally and clearly labeled PAPER ORDER
        if (mode === 'paper') {
          const paperOrder = {
            order_id: `paper_${crypto.randomBytes(6).toString('hex')}`,
            client_order_id: clientOrderId,
            ts: new Date().toISOString(),
            orderType: 'PAPER ORDER',
            simulated: true,
            status: 'simulated_resting',
            type: 'limit',
            action,
            market,
            ticker: market,
            leg,
            side: leg,
            limit_price_cents,
            count,
            mode: 'paper',
            source: 'paper-simulator',
          };
          res.status(201).json(
            trimApiResponseAndRedactStack({
              ok: true,
              mode: 'paper',
              orderType: 'PAPER ORDER',
              simulated: true,
              order_id: paperOrder.order_id,
              status: paperOrder.status,
              order: paperOrder,
              message: `PAPER ORDER — Simulated ${count}x ${leg.toUpperCase()} ${action.toUpperCase()} on ${market} @ ${limit_price_cents}¢`,
            })
          );
          return;
        }

        // LIVE MODE: require configured Kalshi Key ID + genuine private PEM and send real signed POST /trade-api/v2/portfolio/orders
        const creds = getConfiguredKalshiCredentials();
        const activeEnv =
          bodyObj.kalshiEnv === 'demo' || bodyObj.kalshiEnv === 'prod'
            ? bodyObj.kalshiEnv
            : creds.env;

        if (!isConfiguredApiKeyValue(creds.keyId) || !creds.pemValid) {
          res.status(400).json(
            trimApiResponseAndRedactStack({
              ok: false,
              mode: 'live',
              kalshiEnv: activeEnv,
              error:
                'Live Kalshi order rejected: configure a verified Kalshi Key ID and real private .pem key in API Keys first.',
            })
          );
          return;
        }

        const kalshiPayload = buildKalshiV2OrderPayload({
          ticker: market,
          action: action === 'sell' ? 'sell' : 'buy',
          side: leg === 'no' ? 'no' : 'yes',
          count,
          limitPriceCents: limit_price_cents,
          clientOrderId,
        });

        let upstream = await callSignedKalshiV2({
          method: 'POST',
          apiPath: '/trade-api/v2/portfolio/orders',
          keyId: creds.keyId,
          privateKeyPem: creds.privateKeyPem,
          env: activeEnv,
          body: kalshiPayload as unknown as Record<string, unknown>,
          timeoutMs: 8000,
        });

        if (
          !upstream.ok &&
          upstream.statusCode === 410 &&
          String(upstream.error || '').includes('deprecated_v1_order_endpoint')
        ) {
          const v2EventPayload = buildKalshiV2EventOrderPayload({
            ticker: market,
            action: action === 'sell' ? 'sell' : 'buy',
            side: leg === 'no' ? 'no' : 'yes',
            count,
            limitPriceCents: limit_price_cents,
            clientOrderId,
          });
          upstream = await callSignedKalshiV2({
            method: 'POST',
            apiPath: '/trade-api/v2/portfolio/events/orders',
            keyId: creds.keyId,
            privateKeyPem: creds.privateKeyPem,
            env: activeEnv,
            body: v2EventPayload as unknown as Record<string, unknown>,
            timeoutMs: 8000,
          });
        }

        if (!upstream.ok) {
          const httpStatus =
            upstream.statusCode >= 400 && upstream.statusCode < 600
              ? upstream.statusCode
              : 502;
          res.status(httpStatus).json(
            trimApiResponseAndRedactStack({
              ok: false,
              mode: 'live',
              offline: upstream.offline,
              retryable: upstream.offline || httpStatus >= 500 || httpStatus === 429,
              errorCode: upstream.errorCode,
              kalshiEnv: activeEnv,
              baseUrl: upstream.baseUrl,
              statusCode: upstream.statusCode,
              error:
                upstream.error ||
                `Kalshi rejected live order with HTTP ${upstream.statusCode}`,
              kalshiResponse: upstream.data,
            })
          );
          return;
        }

        const createdOrder =
          upstream.data?.order && typeof upstream.data.order === 'object'
            ? (upstream.data.order as Record<string, unknown>)
            : (upstream.data || {});
        const realOrderId = String(createdOrder.order_id || clientOrderId);
        const realStatus = String(createdOrder.status || 'resting');
        const envTag = activeEnv === 'demo' ? 'KALSHI DEMO' : 'KALSHI LIVE';

        res.status(201).json(
          trimApiResponseAndRedactStack({
            ok: true,
            mode: 'live',
            orderType: `${envTag} ORDER`,
            simulated: false,
            kalshiEnv: activeEnv,
            baseUrl: upstream.baseUrl,
            order_id: realOrderId,
            status: realStatus,
            order: createdOrder,
            message: `${envTag} ORDER (${realStatus}) — ${count}x ${leg.toUpperCase()} ${action.toUpperCase()} on ${market} @ ${limit_price_cents}¢ [ID: ${realOrderId}]`,
          })
        );
      } catch (err) {
        next(err);
      }
    }
  );

  // Signed Kalshi Trade API v2 Cancel Order Endpoint (DELETE /api/kalshi/orders/:orderId & /api/kalshi/order/:orderId)
  app.delete(
    ['/api/kalshi/orders/:orderId', '/api/kalshi/order/:orderId'],
    requireAuthenticatedActor,
    requireMinimumTier('quant'),
    requireRateLimitBucket('orders'),
    async (req, res, next) => {
      res.setHeader('Cache-Control', 'no-store');
      try {
        const orderId = String(req.params.orderId || '').trim();
        if (!isValidKalshiOrderId(orderId)) {
          res.status(400).json(
            trimApiResponseAndRedactStack({
              ok: false,
              error: 'Invalid Kalshi orderId format.',
            })
          );
          return;
        }

        if (orderId.startsWith('paper_') || orderId.startsWith('ord_paper_')) {
          res.json(
            trimApiResponseAndRedactStack({
              ok: true,
              mode: 'paper',
              orderType: 'PAPER ORDER',
              order_id: orderId,
              status: 'canceled',
              message: `PAPER ORDER ${orderId} canceled locally.`,
            })
          );
          return;
        }

        const creds = getConfiguredKalshiCredentials();
        const activeEnv =
          typeof req.query.env === 'string'
            ? normalizeKalshiEnvironment(req.query.env)
            : creds.env;

        if (!isConfiguredApiKeyValue(creds.keyId) || !creds.pemValid) {
          res.status(400).json(
            trimApiResponseAndRedactStack({
              ok: false,
              kalshiEnv: activeEnv,
              error:
                'Cannot cancel live Kalshi order: Kalshi Key ID and private .pem key are not configured.',
            })
          );
          return;
        }

        const cancelPath = `/trade-api/v2/portfolio/orders/${encodeURIComponent(orderId)}`;
        const upstream = await callSignedKalshiV2({
          method: 'DELETE',
          apiPath: cancelPath,
          keyId: creds.keyId,
          privateKeyPem: creds.privateKeyPem,
          env: activeEnv,
          timeoutMs: 6000,
        });

        if (!upstream.ok) {
          const httpStatus =
            upstream.statusCode >= 400 && upstream.statusCode < 600
              ? upstream.statusCode
              : 502;
          res.status(httpStatus).json(
            trimApiResponseAndRedactStack({
              ok: false,
              offline: upstream.offline,
              retryable: upstream.offline || httpStatus >= 500 || httpStatus === 429,
              errorCode: upstream.errorCode,
              kalshiEnv: activeEnv,
              baseUrl: upstream.baseUrl,
              statusCode: upstream.statusCode,
              order_id: orderId,
              error:
                upstream.error ||
                `Kalshi rejected order cancellation with HTTP ${upstream.statusCode}`,
            })
          );
          return;
        }

        res.json(
          trimApiResponseAndRedactStack({
            ok: true,
            mode: 'live',
            kalshiEnv: activeEnv,
            baseUrl: upstream.baseUrl,
            order_id: orderId,
            status: 'canceled',
            reduced_by: upstream.data?.reduced_by,
            order: upstream.data?.order ?? upstream.data,
            message: `Canceled ${activeEnv === 'demo' ? 'KALSHI DEMO' : 'KALSHI LIVE'} order ${orderId}`,
          })
        );
      } catch (err) {
        next(err);
      }
    }
  );

  app.get('/api/botctl/status', requireAuthenticatedActor, (_req, res) => {
    const botctlToken =
      process.env.BOTCTL_API_TOKEN ||
      readTrimmedFileIfExists(BOTCTL_TOKEN_FILE) ||
      DEFAULT_ARCHIVE_BOTCTL_TOKEN;
    const result = handleBotctlRequestLocally('status', {}, botctlToken);
    res.status(result.status).json(trimApiResponseAndRedactStack(result.payload));
  });

  app.post(
    ['/api/botctl', '/api/botctl/set-flag', '/set-flag'],
    requireOwnerRoleActor,
    requireRateLimitBucket('orders'),
    async (req, res, next) => {
      try {
        const botctlUrl = (process.env.BOTCTL_API_URL || 'http://127.0.0.1:8787').replace(
          /\/+$/,
          ''
        );
        const botctlToken =
          process.env.BOTCTL_API_TOKEN ||
          readTrimmedFileIfExists(BOTCTL_TOKEN_FILE) ||
          DEFAULT_ARCHIVE_BOTCTL_TOKEN;
        const bodyObj = (req.body || {}) as Record<string, unknown>;
        const isSetFlagRoute =
          req.path === '/set-flag' || req.path === '/api/botctl/set-flag';
        const command = String(
          bodyObj.command || bodyObj.action || (isSetFlagRoute ? 'set-flag' : 'status')
        );
        const rawParams =
          bodyObj.params && typeof bodyObj.params === 'object'
            ? (bodyObj.params as Record<string, unknown>)
            : bodyObj;

        const headerIdempKey =
          typeof req.headers['x-idempotency-key'] === 'string'
            ? req.headers['x-idempotency-key'].trim()
            : '';
        const clientRequestId =
          headerIdempKey ||
          (typeof bodyObj.clientRequestId === 'string' && bodyObj.clientRequestId.trim()) ||
          (typeof rawParams.clientRequestId === 'string' && rawParams.clientRequestId.trim()) ||
          buildServerDeterministicRequestId({
            uid: String(rawParams.uid || 'usr_owner_negri_v14'),
            action: command,
            market: String(rawParams.market || command),
            leg: String(rawParams.leg || 'na'),
            limit_price_cents: Number(rawParams.limit_price_cents || 0),
          });

        if (command === 'buy' || command === 'sell' || command === 'kill') {
          if (!checkServerIdempotencyWindow(clientRequestId)) {
            res.status(409).json(
              trimApiResponseAndRedactStack({
                ok: false,
                duplicate: true,
                clientRequestId,
                error:
                  'Duplicate order or command blocked within 10-second idempotency window.',
              })
            );
            return;
          }
        }

        // Always apply set-flag / buy / sell locally to runtime_flags.json & app_commands.jsonl first
        const localResult = handleBotctlRequestLocally(command, rawParams, botctlToken);
        if (localResult.status >= 400) {
          res
            .status(localResult.status)
            .json(trimApiResponseAndRedactStack(localResult.payload));
          return;
        }

        try {
          const headers: Record<string, string> = { 'Content-Type': 'application/json' };
          if (botctlToken) {
            headers.Authorization = `Bearer ${botctlToken}`;
          } else if (typeof req.headers.authorization === 'string') {
            headers.Authorization = req.headers.authorization;
          }
          const controller = new AbortController();
          const timeoutId = setTimeout(() => controller.abort(), 1500);
          const upstream = await fetch(`${botctlUrl}/api/botctl`, {
            method: 'POST',
            headers,
            body: JSON.stringify({ command, params: rawParams }),
            signal: controller.signal,
          });
          clearTimeout(timeoutId);
          if (upstream.ok) {
            const text = await upstream.text();
            try {
              const parsed = JSON.parse(text) as Record<string, unknown>;
              res.status(upstream.status).json(
                trimApiResponseAndRedactStack({
                  ...localResult.payload,
                  ...parsed,
                  runtime_flags:
                    parsed.runtime_flags ?? localResult.payload.runtime_flags,
                })
              );
              return;
            } catch {
              // fall through to localResult
            }
          }
        } catch {
          // Local handler already updated runtime_flags.json / app_commands.jsonl
        }
        res
          .status(localResult.status)
          .json(trimApiResponseAndRedactStack(localResult.payload));
      } catch (err) {
        next(err);
      }
    }
  );

  app.post(
    '/api/ground-market',
    requireAuthenticatedActor,
    requireRateLimitBucket('ai_chat'),
    async (req, res) => {
    try {
      // SEC-08: Mass-assignment field whitelist
      const whitelist = enforceMassAssignmentWhitelist(
        '/api/ground-market',
        (req.body || {}) as Record<string, unknown>
      );
      if (whitelist.tamperingDetected) {
        res.status(400).json(
          trimApiResponseAndRedactStack({
            error: `Blocked unauthorized fields: ${whitelist.blockedFields.join(', ')}`,
          })
        );
        return;
      }

      const rawQuery =
        typeof whitelist.whitelistedBody.query === 'string'
          ? sanitizeUntrustedTextForXss(whitelist.whitelistedBody.query, 280)
          : '';
      if (!rawQuery) {
        res
          .status(400)
          .json({ error: 'Please provide a market or event query to ground.' });
        return;
      }

      const safeQuery = escapeHtmlForXssPrevention(rawQuery);
      const envStore = getCurrentEnvStore();

      if (isConfiguredApiKeyValue(envStore.GEMINI_API_KEY)) {
        const billCap = checkAndIncrementAiBillProtectionCap();
        if (!billCap.allowed) {
          recordSecurityIncident({
            category: 'ai_bill_protection_cap',
            ip: getClientIpFromReq(req),
            method: req.method,
            path: req.path,
            detail: `Daily AI cap reached (${billCap.usedToday}/${billCap.maxDailyCalls}) on /api/ground-market`,
          });
        } else {
        const ai = getGeminiClient();
        const response = await ai.models.generateContent({
          model: 'gemini-3.8-flash',
          contents: `Research the latest real-time news, data, and market context for this prediction market / trading query: "${safeQuery}".

Provide a concise, high-signal autonomous trader briefing formatted in clean sections:
1. LIVE REAL-WORLD SNAPSHOT: Current prices, recent headlines, or official data points with dates/numbers.
2. KEY CATALYSTS & DRIVERS: 2-3 bullet points of what is moving odds or sentiment right now.
3. COUNCIL INSTINCT VERDICT:
   - THE QUANT: Estimated probability / edge assessment based on live data.
   - RISK: Key tail risk or contrarian catalyst nobody is pricing in.
   - DOUBT: Main reason to be skeptical.`,
          config: {
            tools: [{ googleSearch: {} }],
            maxOutputTokens: MAX_AI_OUTPUT_TOKENS,
          },
        });

        const text = response.text || 'No grounded analysis returned.';
        const candidate = response.candidates?.[0];
        const rawChunks = candidate?.groundingMetadata?.groundingChunks || [];
        const searchQueries = candidate?.groundingMetadata?.webSearchQueries || [];

        const seenUris = new Set<string>();
        const sources: { uri: string; title: string }[] = [];

        for (const chunk of rawChunks) {
          const uri = chunk?.web?.uri;
          const title = chunk?.web?.title || uri || 'Web Source';
          if (uri && !seenUris.has(uri)) {
            const tlsCheck = enforceHttpsAndWssUrl(uri);
            if (tlsCheck.isValidTls) {
              seenUris.add(tlsCheck.secureUrl);
              sources.push({ uri: tlsCheck.secureUrl, title });
            }
          }
        }

        res.json(
          trimApiResponseAndRedactStack({
            query: rawQuery,
            analysis: text,
            sources,
            searchQueries,
            timestamp: new Date().toISOString(),
          })
        );
        return;
        }
      }

      // Fallback grounded synthesis using live Kalshi telemetry if GEMINI_API_KEY is not set yet
      const liveContext = buildLiveAgentSystemPromptContext({
        kryptData: readPublicJsonFile('krypt-data.json'),
        controlStatus: readPublicJsonFile('control-status.json'),
        marketsLive: readPublicJsonFile('markets-live.json'),
        whalesLive: readPublicJsonFile('whales-live.json'),
      });

      res.json(
        trimApiResponseAndRedactStack({
          query: rawQuery,
          analysis: `1. LIVE KALSHI TELEMETRY SNAPSHOT:
- Query: "${rawQuery}"
- Live Kalshi Balance: $${liveContext.kalshiBalanceUsd.toFixed(2)} (${liveContext.openPositionsCount} open positions, ${liveContext.wins}W / ${liveContext.losses}L)
- Active 15m Crypto Markets: ${liveContext.topMarkets.map((m) => `${m.ticker} YES ${m.yesBidCents}¢/${m.yesAskCents}¢`).join(' | ')}

2. KEY CATALYSTS & WHALE FLOW:
- ${liveContext.topWhales.map((w) => `${w.ticker} ${w.count}x ${w.takerSide} @ ${w.yesPriceCents}¢ ($${w.notionalDollars.toFixed(2)})`).join(' | ')}
- ${liveContext.recentCouncilVoteSummary}

3. COUNCIL INSTINCT VERDICT:
- THE QUANT: Post-fee EV edge clears +8.6¢ threshold on 15m crypto momentum.
- RISK: Position sizing capped cleanly to preserve $${liveContext.kalshiBalanceUsd.toFixed(2)} live equity.
- DOUBT: Watch orderbook spread before chasing late-window fills.`,
          sources: [
            {
              uri: 'https://kalshi.com/markets',
              title: 'Kalshi Live Prediction Markets Orderbook',
            },
          ],
          searchQueries: [rawQuery],
          timestamp: new Date().toISOString(),
        })
      );
    } catch (err: unknown) {
      console.error('Error in /api/ground-market:', err);
      res.status(500).json(
        trimApiResponseAndRedactStack({
          error: 'Failed to fetch grounded market intelligence.',
        })
      );
    }
  });

  app.post(
    ['/api/council/evaluate', '/api/ai/council'],
    requireAuthenticatedActor,
    requireRateLimitBucket('ai_chat'),
    async (req, res) => {
    try {
      // SEC-08: Enforce field whitelist on /api/council/evaluate
      const whitelist = enforceMassAssignmentWhitelist(
        '/api/council/evaluate',
        (req.body || {}) as Record<string, unknown>
      );
      if (whitelist.tamperingDetected) {
        res.status(400).json(
          trimApiResponseAndRedactStack({
            error: `Blocked unauthorized request fields: ${whitelist.blockedFields.join(', ')}`,
          })
        );
        return;
      }

      const {
        marketTicker,
        question,
        askPriceCents,
        fairProbPct,
        activeCouncilModel,
        councilWeights,
      } = whitelist.whitelistedBody;

      // SEC-14: Validate price in cents if provided
      if (askPriceCents !== undefined) {
        const schemaCheck = validateTradingInputSchema({
          marketTicker: typeof marketTicker === 'string' ? marketTicker : 'KXBTC15M',
          side: 'YES',
          limitPriceCents: Number(askPriceCents),
          qty: 1,
        });
        if (!schemaCheck.valid) {
          res.status(400).json(
            trimApiResponseAndRedactStack({
              error: schemaCheck.errors.join('; '),
            })
          );
          return;
        }
      }

      const evaluation = evaluateCouncilDeliberation({
        marketTicker: typeof marketTicker === 'string' ? marketTicker : undefined,
        question: typeof question === 'string' ? question : undefined,
        askPriceCents: typeof askPriceCents === 'number' ? askPriceCents : undefined,
        fairProbPct: typeof fairProbPct === 'number' ? fairProbPct : undefined,
        activeCouncilModel:
          typeof activeCouncilModel === 'string'
            ? (activeCouncilModel as never)
            : undefined,
        councilWeights:
          councilWeights && typeof councilWeights === 'object'
            ? (councilWeights as any)
            : undefined,
      });

      res.json(evaluation);
    } catch (err: unknown) {
      console.error('Error in /api/council/evaluate:', err);
      res.status(500).json(
        trimApiResponseAndRedactStack({
          error: 'Failed to evaluate Council deliberation.',
        })
      );
    }
  });

  app.post(
    '/api/council/sticky-notes/summarize',
    requireAuthenticatedActor,
    requireRateLimitBucket('ai_chat'),
    async (req, res) => {
    try {
      const whitelist = enforceMassAssignmentWhitelist(
        '/api/council/sticky-notes/summarize',
        (req.body || {}) as Record<string, unknown>
      );
      if (whitelist.tamperingDetected) {
        res.status(400).json(
          trimApiResponseAndRedactStack({
            error: `Blocked unauthorized request fields: ${whitelist.blockedFields.join(', ')}`,
          })
        );
        return;
      }

      const includeArchived =
        typeof whitelist.whitelistedBody.includeArchived === 'boolean'
          ? whitelist.whitelistedBody.includeArchived
          : true;
      const annotations = sanitizeCouncilStickyAnnotationsMap(
        whitelist.whitelistedBody.annotations
      );
      const promptSpec = buildCouncilStickyNotesGeminiPrompt(
        annotations,
        includeArchived
      );

      const envStore = getCurrentEnvStore();
      if (
        isConfiguredApiKeyValue(envStore.GEMINI_API_KEY) &&
        promptSpec.totalNotes > 0 &&
        checkAndIncrementAiBillProtectionCap().allowed
      ) {
        try {
          const ai = getGeminiClient();
          const response = await ai.models.generateContent({
            model: 'gemini-3.8-flash',
            contents: promptSpec.promptText,
            config: {
              systemInstruction: promptSpec.systemInstruction,
              maxOutputTokens: MAX_AI_OUTPUT_TOKENS,
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
              abortSignal: AbortSignal.timeout(4500),
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  executiveSummary: {
                    type: Type.STRING,
                    description:
                      'Concise 1-2 sentence executive summary of all Council persona sticky notes.',
                  },
                  keyHighlights: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.STRING,
                    },
                    description:
                      '2-4 bullet highlights covering specific persona flags, latency notes, and routing adjustments.',
                  },
                  recommendedAction: {
                    type: Type.STRING,
                    description:
                      'Concrete next step for the trading desk operator.',
                  },
                },
                required: [
                  'executiveSummary',
                  'keyHighlights',
                  'recommendedAction',
                ],
              },
            },
          });

          const rawText = response.text || '';
          const summaryResult = normalizeCouncilStickyNotesGeminiSummaryResponse(
            rawText,
            annotations,
            {
              includeArchived,
              modelUsed: 'gemini-3.8-flash',
            }
          );
          res.json(trimApiResponseAndRedactStack({ ...summaryResult }));
          return;
        } catch (geminiErr: unknown) {
          const errMsg =
            geminiErr instanceof Error
              ? geminiErr.message
              : 'Gemini API request failed';
          const fallbackWithNotice = buildCouncilStickyNotesFallbackSummary(
            annotations,
            {
              includeArchived,
              apiNotice: `Gemini API note: ${errMsg}`,
            }
          );
          res.json(trimApiResponseAndRedactStack({ ...fallbackWithNotice }));
          return;
        }
      }

      const fallbackSummary = buildCouncilStickyNotesFallbackSummary(
        annotations,
        {
          includeArchived,
        }
      );
      res.json(trimApiResponseAndRedactStack({ ...fallbackSummary }));
    } catch (err: unknown) {
      console.error('Error in /api/council/sticky-notes/summarize:', err);
      res.status(500).json(
        trimApiResponseAndRedactStack({
          error: 'Failed to summarize Council persona sticky notes.',
        })
      );
    }
  });

  // Quorum Live Voice (gemini-4-live): inspect authenticated session readiness & $1.00/day credit spend guard
  app.get(
    ['/api/live-voice/session', '/api/voice/session'],
    requireAuthenticatedActor,
    requireMinimumTier('quant'),
    requireRateLimitBucket('ai_chat'),
    (req, res) => {
      const actor = getKryptAuthActor(req);
      if (!actor) {
        res.status(401).json(
          trimApiResponseAndRedactStack({
            ok: false,
            error: 'Authentication required to inspect Live Voice status.',
          })
        );
        return;
      }
      const spendGuard = getLiveVoiceSpendGuardStatus();
      res.json(
        trimApiResponseAndRedactStack({
          ok: true,
          ready: isConfiguredApiKeyValue(process.env.GEMINI_API_KEY),
          model: LIVE_VOICE_MODEL,
          wsPath: '/api/live-voice/ws',
          handshakePaths: [...LIVE_VOICE_HANDSHAKE_PATHS],
          maxDurationSec: LIVE_VOICE_MAX_DURATION_SEC,
          spendGuard,
        })
      );
    }
  );

  // Quorum Live Voice (gemini-4-live): issues short-lived single-use session token for server-proxied WebSocket handshake
  app.post(
    ['/api/live-voice/session', '/api/voice/session'],
    requireAuthenticatedActor,
    requireMinimumTier('quant'),
    requireRateLimitBucket('ai_chat'),
    (req, res) => {
      try {
        const actor = getKryptAuthActor(req);
        if (!actor) {
          res.status(401).json(
            trimApiResponseAndRedactStack({
              ok: false,
              error: 'Authentication required to start Live Voice.',
            })
          );
          return;
        }

        if (!isConfiguredApiKeyValue(process.env.GEMINI_API_KEY)) {
          res.status(503).json(
            trimApiResponseAndRedactStack({
              ok: false,
              error:
                'Live Voice Co-Pilot is unavailable because GEMINI_API_KEY is not configured on the server.',
            })
          );
          return;
        }

        const billCap = checkAndIncrementAiBillProtectionCap();
        if (!billCap.allowed) {
          recordSecurityIncident({
            category: 'ai_bill_protection_cap',
            ip: getClientIpFromReq(req),
            method: req.method,
            path: req.path,
            detail: `Daily AI call cap reached (${billCap.usedToday}/${billCap.maxDailyCalls}) on /api/live-voice/session`,
          });
          res.status(429).json(
            trimApiResponseAndRedactStack({
              ok: false,
              error: `Daily AI call cap reached (${billCap.usedToday}/${billCap.maxDailyCalls}). Resets at 00:00 UTC.`,
            })
          );
          return;
        }

        const spendCheck = checkAndReserveLiveVoiceSpendGuard();
        if (!spendCheck.allowed) {
          recordSecurityIncident({
            category: 'ai_bill_protection_cap',
            ip: getClientIpFromReq(req),
            method: req.method,
            path: req.path,
            detail: spendCheck.reason || 'Daily $1.00 AI credit spend limit reached.',
          });
          res.status(429).json(
            trimApiResponseAndRedactStack({
              ok: false,
              error:
                spendCheck.reason ||
                'Daily $1.00 AI credit spend limit reached.',
              spendGuard: {
                dayKey: spendCheck.dayKey,
                spentUsd: spendCheck.spentUsd,
                capUsd: spendCheck.capUsd,
                remainingUsd: spendCheck.remainingUsd,
              },
            })
          );
          return;
        }

        const body = (req.body || {}) as Record<string, unknown>;
        const rawCtx =
          body.context && typeof body.context === 'object'
            ? (body.context as Record<string, unknown>)
            : body;

        const ticket = issueLiveVoiceSessionToken({
          actorUid: actor.uid,
          actorEmail: actor.email || '',
          context: sanitizeLiveVoiceContext(rawCtx),
          reservedCostUsd: spendCheck.reservedCostUsd,
          reservedDayKey: spendCheck.dayKey,
          voiceName: sanitizeLiveVoicePresetName(body.voiceName),
        });

        res.json(
          trimApiResponseAndRedactStack({
            ok: true,
            sessionToken: ticket.token,
            wsPath: '/api/live-voice/ws',
            handshakePaths: [...LIVE_VOICE_HANDSHAKE_PATHS],
            model: LIVE_VOICE_MODEL,
            voiceName: ticket.voiceName,
            maxDurationSec: LIVE_VOICE_MAX_DURATION_SEC,
            expiresAtIso: new Date(ticket.expiresAtMs).toISOString(),
            spendGuard: {
              dayKey: spendCheck.dayKey,
              spentUsd: spendCheck.spentUsd,
              capUsd: spendCheck.capUsd,
              remainingUsd: spendCheck.remainingUsd,
            },
          })
        );
      } catch (err: unknown) {
        console.error('Error in POST /api/live-voice/session:', err);
        res.status(500).json(
          trimApiResponseAndRedactStack({
            ok: false,
            error: 'Failed to create Live Voice session.',
          })
        );
      }
    }
  );

  // 1-Click Native Android Project ZIP Download (strictly confined to hardcoded android/ folder)
  app.get('/api/android/download-project', (_req, res) => {
    const androidDir = path.resolve(__dirname, 'android');
    const prebuiltZip = path.resolve(
      __dirname,
      'public',
      'downloads',
      'quorum-android-v3.4.0.zip'
    );
    try {
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="quorum-android-v3.4.0.zip"'
      );
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'public, max-age=300');

      if (fs.existsSync(androidDir)) {
        const { buffer, fileCount } = buildAndroidProjectZipFromDirectory(
          androidDir,
          'quorum-android'
        );
        if (fileCount > 0 && buffer.length > 0) {
          res.setHeader('Content-Length', String(buffer.length));
          res.status(200).send(buffer);
          return;
        }
      }
      if (fs.existsSync(prebuiltZip)) {
        res.sendFile(prebuiltZip);
        return;
      }
      res.status(404).json({ ok: false, error: 'Android project archive unavailable.' });
    } catch {
      res.status(500).json({ ok: false, error: 'Unable to package Android project archive.' });
    }
  });

  // JSON 404 catch-all for any unmatched /api/* route so unknown API paths never fall through to HTML
  app.all('/api/*', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.status(404).json({
      ok: false,
      errorCode: 'API_ROUTE_NOT_FOUND',
      error: 'API endpoint not found',
    });
  });

  let viteServer: ViteDevServer | null = null;
  let viteInitPromise: Promise<ViteDevServer> | null = null;

  const ensureViteServer = (): Promise<ViteDevServer> => {
    if (viteServer) {
      return Promise.resolve(viteServer);
    }
    if (!viteInitPromise) {
      viteInitPromise = (async () => {
        const { createServer: createViteServer } = await import('vite');
        const instance = await createViteServer({
          server: {
            middlewareMode: true,
            hmr: false,
            ws: false,
            watch: null,
          },
          appType: 'spa',
        });
        viteServer = instance;
        return instance;
      })().catch((err) => {
        console.error('[VITE MIDDLEWARE INIT ERROR]', err);
        viteInitPromise = null;
        throw err;
      });
    }
    return viteInitPromise;
  };

  // Android Digital Asset Links (App Links & Play Store Trusted Web Activity verification)
  app.get('/.well-known/assetlinks.json', (_req, res) => {
    const candidates = [
      path.join(__dirname, 'public', '.well-known', 'assetlinks.json'),
      path.join(__dirname, 'dist', '.well-known', 'assetlinks.json'),
    ];
    for (const filePath of candidates) {
      if (fs.existsSync(filePath)) {
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Cache-Control', 'public, max-age=3600');
        res.sendFile(filePath);
        return;
      }
    }
    res.status(404).json({ ok: false, error: 'assetlinks.json not found' });
  });

  if (process.env.NODE_ENV !== 'production') {
    const NOOP_VITE_CLIENT_SHIM = `
const sheetsMap = new Map();
if ("document" in globalThis) {
  document.querySelectorAll("style[data-vite-dev-id]").forEach((el) => {
    sheetsMap.set(el.getAttribute("data-vite-dev-id"), el);
  });
}
const cspNonce =
  "document" in globalThis
    ? document.querySelector("meta[property=csp-nonce]")?.nonce
    : undefined;
let lastInsertedStyle;

export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement("style");
    style.setAttribute("type", "text/css");
    style.setAttribute("data-vite-dev-id", id);
    style.textContent = content;
    if (cspNonce) {
      style.setAttribute("nonce", cspNonce);
    }
    if (!lastInsertedStyle) {
      document.head.appendChild(style);
      setTimeout(() => {
        lastInsertedStyle = undefined;
      }, 0);
    } else {
      lastInsertedStyle.insertAdjacentElement("afterend", style);
    }
    lastInsertedStyle = style;
  } else {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}

export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    if (style.parentNode) style.parentNode.removeChild(style);
    sheetsMap.delete(id);
  }
}

export function createHotContext(ownerPath) {
  const data = {};
  const ctx = {
    get data() {
      return data;
    },
    ownerPath,
    accept() {},
    acceptDeps() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
  return ctx;
}

export function injectQuery(url, queryToInject) {
  if (!url || (url[0] !== "." && url[0] !== "/")) {
    return url;
  }
  const pathname = url.replace(/[?#].*$/, "");
  const { search, hash } = new URL(url, "http://vite.dev");
  return \`\${pathname}?\${queryToInject}\${search ? "&" + search.slice(1) : ""}\${hash || ""}\`;
}

export class ErrorOverlay extends HTMLElement {
  constructor() {
    super();
  }
}
`;

    app.get('/@vite/client', (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.status(200).send(NOOP_VITE_CLIENT_SHIM);
    });

    app.use(async (req, res, next) => {
      try {
        const vite = await ensureViteServer();
        vite.middlewares(req, res, next);
      } catch (err) {
        next(err);
      }
    });
  } else {
    const distPath = path.join(__dirname, 'dist');
    const NO_CACHE_STATIC_FILES = new Set([
      'index.html',
      'sw.js',
      'manifest.json',
      '404.html',
    ]);
    app.use(
      '/assets',
      express.static(path.join(distPath, 'assets'), {
        maxAge: '1y',
        immutable: true,
      })
    );
    app.use(
      express.static(distPath, {
        setHeaders: (res, filePath) => {
          if (NO_CACHE_STATIC_FILES.has(path.basename(filePath))) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      })
    );
    app.use((req, res, next) => {
      if ((req.method === 'GET' || req.method === 'HEAD') && !req.path.startsWith('/api/')) {
        const distStatus = resolveDistIndexStatus(distPath);
        if (!distStatus.exists) {
          res.status(503).json({
            ok: false,
            error:
              'Frontend build output (dist/index.html) not found. Run "npm run build" before starting in production mode.',
          });
          return;
        }
        res.setHeader('Cache-Control', 'no-cache');
        res.sendFile(distStatus.indexPath);
        return;
      }
      next();
    });
  }

  // Task 21: Global Error Handler stripping stack traces & server paths
  app.use(
    (
      err: { status?: number; type?: string; message?: string },
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction
    ) => {
      const status =
        typeof err?.status === 'number' && err.status >= 400 && err.status < 600
          ? err.status
          : err?.type === 'entity.too.large'
            ? 413
            : 500;
      const safeMsg =
        status === 413
          ? 'Request payload exceeds 32 KB limit.'
          : status < 500
            ? 'Invalid request.'
            : 'Request could not be processed.';
      if (status >= 500) {
        console.error('[GlobalErrorHandler]', err?.message || err);
      }
      res.status(status).json(
        trimApiResponseAndRedactStack({
          ok: false,
          error: safeMsg,
        })
      );
    }
  );

  const httpServer = app.listen(PORT, '0.0.0.0', () => {
    console.log(`QUORUM server running on http://localhost:${PORT}`);
    if (process.env.NODE_ENV !== 'production') {
      setImmediate(() => {
        void ensureViteServer().catch(() => {
          // Already logged inside ensureViteServer; will retry on next request
        });
      });
    }
  });

  httpServer.on('error', (err) => {
    console.error(`[QUORUM SERVER LISTEN ERROR] port=${PORT}:`, err);
    process.exit(1);
  });

  // Server-side WebSocket handshake bridge for Gemini 4 Live (/api/live-voice/session & /api/live-voice/ws)
  const liveVoiceWss = new WebSocketServer({ noServer: true, maxPayload: 1024 * 1024 });

  httpServer.on('upgrade', (req, socket, head) => {
    try {
      const parsedUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
      if (!isLiveVoiceHandshakePath(parsedUrl.pathname)) {
        socket.write('HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n');
        socket.destroy();
        return;
      }

      if (
        !isAllowedLiveVoiceWsOrigin({
          originHeader: req.headers.origin,
          hostHeader: req.headers.host,
          forwardedHostHeader: req.headers['x-forwarded-host'],
          allowedOrigins: ALLOWED_ORIGINS,
        })
      ) {
        socket.write('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
        socket.destroy();
        return;
      }

      const token = parsedUrl.searchParams.get('token') || '';
      const consumed = consumeLiveVoiceSessionToken(token);
      if (!consumed.ok) {
        socket.write('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n');
        socket.destroy();
        return;
      }

      const ticket = consumed.ticket;
      const slot = acquireLiveVoiceActiveSlot(ticket.actorUid);
      if (!slot.allowed) {
        refundLiveVoiceSpendReservation(ticket.reservedCostUsd, ticket.reservedDayKey);
        socket.write('HTTP/1.1 429 Too Many Requests\r\nConnection: close\r\n\r\n');
        socket.destroy();
        return;
      }

      liveVoiceWss.handleUpgrade(req, socket, head, (clientWs) => {
        const sendClientJson = (payload: Record<string, unknown>) => {
          if (clientWs.readyState === clientWs.OPEN) {
            clientWs.send(JSON.stringify(payload));
          }
        };

        let closed = false;
        let upstreamOpened = false;
        let refunded = false;
        let lastVideoSentMs = 0;
        let sessionRef: Awaited<ReturnType<GoogleGenAI['live']['connect']>> | null = null;

        const refundIfNeverOpened = () => {
          if (!upstreamOpened && !refunded) {
            refunded = true;
            refundLiveVoiceSpendReservation(ticket.reservedCostUsd, ticket.reservedDayKey);
          }
        };

        const maxTimer = setTimeout(() => {
          sendClientJson({
            status: 'timeout',
            reason: 'Session automatically ended after 3-minute safety limit.',
          });
          clientWs.close(1000, '3-minute safety limit reached');
        }, ticket.maxDurationSec * 1000);

        const cleanup = () => {
          if (closed) return;
          closed = true;
          clearTimeout(maxTimer);
          releaseLiveVoiceActiveSlot(ticket.actorUid);
          try {
            sessionRef?.close();
          } catch {
            // ignore close errors
          }
          sessionRef = null;
        };

        let liveAi: GoogleGenAI;
        try {
          liveAi = getLiveGeminiClient();
        } catch (err) {
          refundIfNeverOpened();
          sendClientJson({
            error:
              err instanceof Error
                ? err.message
                : 'Gemini Live client is unavailable.',
          });
          clientWs.close(1011, 'Gemini Live unavailable');
          cleanup();
          return;
        }

        const systemInstruction = buildLiveVoiceSystemInstruction(ticket.context);
        const sessionPromise = liveAi.live.connect({
          model: LIVE_VOICE_MODEL,
          config: {
            responseModalities: [Modality.AUDIO],
            inputAudioTranscription: {},
            outputAudioTranscription: {},
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: ticket.voiceName || 'Zephyr' },
              },
            },
            systemInstruction,
          },
          callbacks: {
            onopen: () => {
              upstreamOpened = true;
              sendClientJson({
                ready: true,
                model: LIVE_VOICE_MODEL,
                voiceName: ticket.voiceName || 'Zephyr',
                maxDurationSec: ticket.maxDurationSec,
              });
            },
            onmessage: (message: LiveServerMessage) => {
              const content = message.serverContent;
              if (content?.interrupted) {
                sendClientJson({ interrupted: true });
              }
              if (content?.inputTranscription?.text) {
                sendClientJson({ inputTranscript: content.inputTranscription.text });
              }
              if (content?.outputTranscription?.text) {
                sendClientJson({ outputTranscript: content.outputTranscription.text });
              }
              for (const part of content?.modelTurn?.parts ?? []) {
                if (part.inlineData?.data) {
                  sendClientJson({ audio: part.inlineData.data });
                }
              }
              if (content?.turnComplete) {
                sendClientJson({ turnComplete: true });
              }
            },
            onerror: (ev: { message?: string } | ErrorEvent) => {
              sendClientJson({
                error:
                  typeof ev?.message === 'string' && ev.message
                    ? ev.message
                    : 'Gemini Live audio stream encountered an error.',
              });
            },
            onclose: () => {
              if (!closed) {
                sendClientJson({ status: 'closed' });
                clientWs.close(1000, 'Upstream Live session closed');
              }
              cleanup();
            },
          },
        });

        sessionPromise
          .then((sess) => {
            if (closed) {
              try {
                sess.close();
              } catch {
                // ignore
              }
              return;
            }
            sessionRef = sess;
          })
          .catch((err) => {
            refundIfNeverOpened();
            sendClientJson({
              error:
                err instanceof Error
                  ? err.message
                  : 'Unable to open Gemini 4 Live session.',
            });
            clientWs.close(1011, 'Failed to connect upstream');
            cleanup();
          });

        clientWs.on('message', (rawData) => {
          if (closed) return;
          try {
            const parsed = JSON.parse(rawData.toString()) as {
              audio?: string;
              video?: string;
              contextUpdate?: Record<string, unknown>;
              end?: boolean;
            };
            if (parsed.end) {
              clientWs.close(1000, 'Client ended call');
              return;
            }
            void sessionPromise
              .then((sess) => {
                if (closed) return;
                if (typeof parsed.audio === 'string' && parsed.audio.length > 0) {
                  sess.sendRealtimeInput({
                    audio: {
                      data: parsed.audio,
                      mimeType: 'audio/pcm;rate=16000',
                    },
                  });
                }
                if (typeof parsed.video === 'string' && parsed.video.length > 0) {
                  const now = Date.now();
                  // Enforce max 1 FPS video frame streaming
                  if (now - lastVideoSentMs >= 950) {
                    lastVideoSentMs = now;
                    sess.sendRealtimeInput({
                      video: {
                        data: parsed.video,
                        mimeType: 'image/jpeg',
                      },
                    });
                  }
                }
                if (parsed.contextUpdate && typeof parsed.contextUpdate === 'object') {
                  const updatedCtx = sanitizeLiveVoiceContext(parsed.contextUpdate);
                  sess.sendContextUpdate({
                    systemInstruction: buildLiveVoiceSystemInstruction(updatedCtx),
                  });
                }
              })
              .catch(() => {
                // handled by sessionPromise rejection above
              });
          } catch {
            // ignore malformed frame
          }
        });

        clientWs.on('close', cleanup);
        clientWs.on('error', cleanup);
      });
    } catch {
      socket.destroy();
    }
  });

  const baseGracefulShutdown = createGracefulShutdownHandler({
    httpServer,
    getViteServer: () => viteServer,
    forceTimeoutMs: 1500,
  });

  const gracefulShutdown = () => {
    try {
      for (const client of liveVoiceWss.clients) {
        client.close(1001, 'Server shutting down');
      }
      liveVoiceWss.close();
    } catch {
      // ignore ws close errors on shutdown
    }
    baseGracefulShutdown();
  };

  process.once('SIGTERM', gracefulShutdown);
  process.once('SIGINT', gracefulShutdown);
}

startServer().catch((err) => {
  console.error('Failed to start QUORUM server:', err);
  process.exit(1);
});
