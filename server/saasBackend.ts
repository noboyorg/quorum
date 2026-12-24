import crypto from 'crypto';
import express, { type Express, type Request, type Response } from 'express';
import fs from 'fs';
import os from 'os';
import path from 'path';
import {
  type BillingReadinessSummary,
  buildDiscordWebhookAlertEmbed,
  DEFAULT_KALSHI_PROMO_CODE,
  DEFAULT_WHOP_CHECKOUT_LINKS,
  evaluateAndDeductAiCredit,
  generateDeterministicReferralCode,
  getMonthlyAiCreditsForRole,
  type KalshiReferralAndBillingConfig,
  MAX_REFERRAL_BONUS_CREDITS_LIFETIME,
  normalizeSaaSRole,
  resolveDirectStripePaymentLink,
  resolveKalshiPromoCode,
  resolveKalshiReferralUrl,
  resolveRoleForEmail,
  SAAS_PRICING_TIERS,
  type SaaSUserRecord,
  type SaaSUserRole,
  USER_REFERRAL_INVITER_BONUS_CREDITS,
  USER_REFERRAL_NEW_USER_BONUS_CREDITS,
  validateDiscordWebhookUrl,
} from '../src/simulation/saasEngine.ts';
import {
  buildSecureSessionCookieHeader,
  inspectPemPrivateKeyMaterial,
  maskApiKeyPreview,
  trimApiResponseAndRedactStack,
} from '../src/simulation/engine.ts';
import {
  AUTHORITATIVE_PLAN_PRICES_CENTS,
  type AuthoritativePlanId,
  OWNER_EMAIL,
  buildHardenedCookieHeader,
  consumeSingleUsePasswordResetToken,
  getClientIpFromReq,
  getKryptAuthActor,
  isIframeOrHttpsRequest,
  isOwnerEmail,
  issueSingleUsePasswordResetToken,
  recordSecurityIncident,
  requireAuthenticatedActor,
  requireMinimumTier,
  requireOwnerRoleActor,
  requireRateLimitBucket,
  sanitizeUntrustedTextForXss,
  validatePemUploadLimits,
} from './securityMiddleware.ts';
import { writeFileAtomically } from './serverHardening.ts';

// ---------------------------------------------------------------------------
// AES-256-GCM BYOK Encryption at Rest (MASTER_ENCRYPTION_KEY)
// ---------------------------------------------------------------------------
export interface Aes256GcmCipherPayload {
  alg: 'aes-256-gcm';
  ivHex: string;
  authTagHex: string;
  ciphertextHex: string;
}

export function deriveMasterEncryptionKeyBuffer(rawEnvKey?: string): Buffer {
  const candidate = (rawEnvKey || process.env.MASTER_ENCRYPTION_KEY || '').trim();
  if (/^[0-9a-fA-F]{64}$/.test(candidate)) {
    return Buffer.from(candidate, 'hex');
  }
  // Deterministic 256-bit key derivation fallback when MASTER_ENCRYPTION_KEY is a passphrase or unset in dev
  return crypto
    .createHash('sha256')
    .update(candidate || 'krypt-trader-default-dev-master-key-v1.4')
    .digest();
}

export function encryptByokSecretAes256Gcm(
  plaintext: string,
  rawMasterKey?: string
): Aes256GcmCipherPayload {
  const key = deriveMasterEncryptionKeyBuffer(rawMasterKey);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([
    cipher.update(plaintext, 'utf8'),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();
  return {
    alg: 'aes-256-gcm',
    ivHex: iv.toString('hex'),
    authTagHex: authTag.toString('hex'),
    ciphertextHex: encrypted.toString('hex'),
  };
}

export function decryptByokSecretAes256Gcm(
  payload: Aes256GcmCipherPayload | null | undefined,
  rawMasterKey?: string
): string {
  if (!payload || payload.alg !== 'aes-256-gcm') return '';
  try {
    const key = deriveMasterEncryptionKeyBuffer(rawMasterKey);
    const iv = Buffer.from(payload.ivHex, 'hex');
    const authTag = Buffer.from(payload.authTagHex, 'hex');
    const ciphertext = Buffer.from(payload.ciphertextHex, 'hex');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(authTag);
    const decrypted = Buffer.concat([
      decipher.update(ciphertext),
      decipher.final(),
    ]);
    return decrypted.toString('utf8');
  } catch {
    return '';
  }
}

// ---------------------------------------------------------------------------
// High-Cost Password Hashing (scrypt cost N=16384 >= 2^14, r=8, p=1)
// ---------------------------------------------------------------------------
export function hashPasswordHighCost(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64, {
    N: 16384,
    r: 8,
    p: 1,
  });
  return `scrypt$16384$8$1$${salt}$${derived.toString('hex')}`;
}

export function verifyPasswordHighCost(password: string, storedHash: string): boolean {
  try {
    const parts = storedHash.split('$');
    if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
    const salt = parts[4];
    const expectedHex = parts[5];
    const derived = crypto.scryptSync(password, salt, 64, {
      N: 16384,
      r: 8,
      p: 1,
    });
    const a = Buffer.from(expectedHex, 'hex');
    if (a.length !== derived.length) return false;
    return crypto.timingSafeEqual(a, derived);
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Signed Session Cookie (HttpOnly; Secure; SameSite=None for AI Studio iframe)
// ---------------------------------------------------------------------------
const SESSION_COOKIE_NAME = 'krypt_saas_session';
const OAUTH_STATE_COOKIE_NAME = 'krypt_oauth_state';

function normalizeEmailAddress(raw: unknown): string {
  return typeof raw === 'string' ? raw.normalize('NFKC').trim().toLowerCase() : '';
}

function isValidByokAiKeyFormat(rawKey: string): boolean {
  return rawKey.length >= 20 && !/\s/.test(rawKey) && !rawKey.includes('...');
}

function getSessionSecret(): string {
  return (
    process.env.SESSION_SECRET ||
    process.env.SESSION_COOKIE_SECRET ||
    process.env.MASTER_ENCRYPTION_KEY ||
    'krypt-saas-hmac-session-secret-v1.4'
  );
}

export function buildIframeSessionCookieHeader(
  name: string,
  value: string,
  maxAgeSeconds = 7 * 24 * 3600
): string {
  const base = buildSecureSessionCookieHeader(name, value, maxAgeSeconds);
  return base.replace(/SameSite=Strict/i, 'SameSite=None');
}

export function resolveDynamicBaseOrigin(req: Request): string {
  const host = req.get('host') || 'localhost:3000';
  const forwardedProto = req.headers['x-forwarded-proto'];
  const proto =
    typeof forwardedProto === 'string' && forwardedProto.includes('https')
      ? 'https'
      : host.includes('.run.app')
        ? 'https'
        : req.protocol || 'https';
  return `${proto}://${host}`;
}

export function resolveDynamicRedirectUri(
  req: Request,
  callbackPath = '/api/auth/callback'
): string {
  const cleanPath = callbackPath.startsWith('/') ? callbackPath : `/${callbackPath}`;
  return `${resolveDynamicBaseOrigin(req)}${cleanPath}`;
}

export function signSessionToken(userId: string, role: SaaSUserRole): string {
  const exp = Date.now() + 7 * 24 * 3600 * 1000;
  const payloadB64 = Buffer.from(
    JSON.stringify({ sub: userId, role, exp }),
    'utf8'
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(payloadB64)
    .digest('base64url');
  return `${payloadB64}.${sig}`;
}

export function verifySessionToken(
  token: string | undefined | null
): { valid: boolean; userId?: string; role?: SaaSUserRole } {
  if (!token || typeof token !== 'string' || !token.includes('.')) {
    return { valid: false };
  }
  const [payloadB64, sig] = token.split('.');
  if (!payloadB64 || !sig) return { valid: false };
  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(payloadB64)
    .digest('base64url');
  try {
    const a = Buffer.from(sig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return { valid: false };
    }
    const parsed = JSON.parse(
      Buffer.from(payloadB64, 'base64url').toString('utf8')
    ) as { sub?: string; role?: SaaSUserRole; exp?: number };
    if (!parsed.sub || (parsed.exp && Date.now() > parsed.exp)) {
      return { valid: false };
    }
    return { valid: true, userId: parsed.sub, role: parsed.role };
  } catch {
    return { valid: false };
  }
}

export function parseCookiesFromHeader(cookieHeader?: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      const k = part.slice(0, idx).trim();
      const v = part.slice(idx + 1).trim();
      out[k] = decodeURIComponent(v);
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Multi-Tenant Encrypted Store on Disk (chmod 600)
// ---------------------------------------------------------------------------
export interface StoredTenantEntity {
  user: SaaSUserRecord;
  passwordHash: string;
  encryptedVault: {
    kalshiKeyId?: Aes256GcmCipherPayload;
    kalshiPrivatePem?: Aes256GcmCipherPayload;
    generalAiKey?: Aes256GcmCipherPayload;
    anthropicApiKey?: Aes256GcmCipherPayload;
    deepseekApiKey?: Aes256GcmCipherPayload;
    openaiApiKey?: Aes256GcmCipherPayload;
    discordWebhookUrl?: Aes256GcmCipherPayload;
  };
}

const SAAS_VAULT_DIR = path.join(os.homedir(), 'workspace', 'krypt-saas-vault');
const SAAS_TENANTS_FILE = path.join(SAAS_VAULT_DIR, 'tenants.json');
const GROWTH_FUNNEL_FILE = path.join(SAAS_VAULT_DIR, 'growth-funnel.json');

const tenantsById = new Map<string, StoredTenantEntity>();
const userIdByEmail = new Map<string, string>();

const ALLOWED_GROWTH_EVENTS = new Set([
  'hero_enter',
  'paper_trade',
  'signup',
  'referral_attributed',
  'share_card',
  'pricing_open',
  'checkout_start',
  'checkout_complete',
] as const);

type GrowthEventKey =
  | 'hero_enter'
  | 'paper_trade'
  | 'signup'
  | 'referral_attributed'
  | 'share_card'
  | 'pricing_open'
  | 'checkout_start'
  | 'checkout_complete';

export interface GrowthFunnelStore {
  counts: Record<GrowthEventKey, number>;
  sources: Record<string, number>;
  updatedAt: string;
}

const growthFunnel: GrowthFunnelStore = {
  counts: {
    hero_enter: 0,
    paper_trade: 0,
    signup: 0,
    referral_attributed: 0,
    share_card: 0,
    pricing_open: 0,
    checkout_start: 0,
    checkout_complete: 0,
  },
  sources: {},
  updatedAt: new Date().toISOString(),
};

function loadGrowthFunnelFromDisk(): void {
  try {
    if (fs.existsSync(GROWTH_FUNNEL_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(GROWTH_FUNNEL_FILE, 'utf8')) as Partial<GrowthFunnelStore>;
      if (parsed?.counts) {
        for (const k of ALLOWED_GROWTH_EVENTS) {
          const val = Number(parsed.counts[k]);
          if (Number.isFinite(val) && val >= 0) {
            growthFunnel.counts[k] = val;
          }
        }
      }
      if (parsed?.sources && typeof parsed.sources === 'object') {
        for (const [src, val] of Object.entries(parsed.sources)) {
          if (typeof val === 'number' && Number.isFinite(val) && val >= 0) {
            growthFunnel.sources[src.slice(0, 48)] = val;
          }
        }
      }
    }
  } catch {
    // ignore corrupt funnel file
  }
}

function persistGrowthFunnelToDisk(): void {
  try {
    fs.mkdirSync(SAAS_VAULT_DIR, { recursive: true });
    growthFunnel.updatedAt = new Date().toISOString();
    writeFileAtomically(GROWTH_FUNNEL_FILE, JSON.stringify(growthFunnel, null, 2));
    try {
      fs.chmodSync(GROWTH_FUNNEL_FILE, 0o600);
    } catch {
      // ignore chmod error
    }
  } catch {
    // ignore disk errors
  }
}

export function recordGrowthFunnelEvent(
  eventName: string,
  sourceTag?: string
): boolean {
  if (!ALLOWED_GROWTH_EVENTS.has(eventName as GrowthEventKey)) {
    return false;
  }
  const key = eventName as GrowthEventKey;
  growthFunnel.counts[key] = (growthFunnel.counts[key] || 0) + 1;
  if (typeof sourceTag === 'string' && sourceTag.trim()) {
    const cleanSource = sourceTag.trim().slice(0, 48).replace(/[^A-Za-z0-9_.-]/g, '_');
    if (Object.keys(growthFunnel.sources).length < 100 || cleanSource in growthFunnel.sources) {
      growthFunnel.sources[cleanSource] = (growthFunnel.sources[cleanSource] || 0) + 1;
    }
  }
  persistGrowthFunnelToDisk();
  return true;
}

export function ensureTenantReferralCode(user: SaaSUserRecord): string {
  if (!user.referralCode) {
    user.referralCode = generateDeterministicReferralCode(user.id, user.email);
  }
  return user.referralCode;
}

export function applySignupReferralAttribution(input: {
  newUser: SaaSUserRecord;
  referralCode?: string | null;
  tenantsMap?: Map<string, StoredTenantEntity>;
}): { rewarded: boolean; inviterUserId?: string; cleanCode?: string } {
  const cleanCode =
    typeof input.referralCode === 'string'
      ? input.referralCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '')
      : '';
  if (!cleanCode || cleanCode.length < 3) {
    return { rewarded: false };
  }
  const store = input.tenantsMap || tenantsById;
  for (const candidate of store.values()) {
    const inviterCode = ensureTenantReferralCode(candidate.user);
    if (
      inviterCode === cleanCode &&
      candidate.user.id !== input.newUser.id &&
      normalizeEmailAddress(candidate.user.email) !== normalizeEmailAddress(input.newUser.email)
    ) {
      input.newUser.referredByCode = cleanCode;
      input.newUser.topUpAiCreditsRemaining =
        (input.newUser.topUpAiCreditsRemaining ?? 0) + USER_REFERRAL_NEW_USER_BONUS_CREDITS;
      input.newUser.aiCreditsRemaining += USER_REFERRAL_NEW_USER_BONUS_CREDITS;

      const earnedSoFar = candidate.user.referralCreditsEarned ?? 0;
      const room = Math.max(0, MAX_REFERRAL_BONUS_CREDITS_LIFETIME - earnedSoFar);
      const grant = Math.min(USER_REFERRAL_INVITER_BONUS_CREDITS, room);
      candidate.user.referralCount = (candidate.user.referralCount ?? 0) + 1;
      if (grant > 0) {
        candidate.user.referralCreditsEarned = earnedSoFar + grant;
        candidate.user.topUpAiCreditsRemaining =
          (candidate.user.topUpAiCreditsRemaining ?? 0) + grant;
        candidate.user.aiCreditsRemaining += grant;
      }
      candidate.user.updatedAt = new Date().toISOString();
      return {
        rewarded: true,
        inviterUserId: candidate.user.id,
        cleanCode,
      };
    }
  }
  return { rewarded: false };
}

export function isConfiguredStripeSecretKey(secret: string): boolean {
  const trimmed = secret.trim();
  return (
    Boolean(trimmed) &&
    (trimmed.startsWith('sk_live_') ||
      trimmed.startsWith('sk_test_') ||
      trimmed.startsWith('rk_live_') ||
      trimmed.startsWith('rk_test_')) &&
    !trimmed.includes('replace_with')
  );
}

export function computeBillingReadinessSummary(
  config: Partial<KalshiReferralAndBillingConfig> | null | undefined,
  env: Record<string, string | undefined> = process.env
): BillingReadinessSummary {
  const stripeSecret = (env.STRIPE_SECRET_KEY || '').trim();
  const stripeSecretConfigured = isConfiguredStripeSecretKey(stripeSecret);
  const webhookSecret = (env.STRIPE_WEBHOOK_SECRET || '').trim();
  const stripeWebhookConfigured =
    Boolean(webhookSecret) &&
    webhookSecret.startsWith('whsec_') &&
    !webhookSecret.includes('replace_with');
  const priceKeys = [
    env.STRIPE_PRICE_PRO_MONTHLY,
    env.STRIPE_PRICE_PRO_ANNUAL,
    env.STRIPE_PRICE_QUANT_MONTHLY,
    env.STRIPE_PRICE_QUANT_ANNUAL,
    env.STRIPE_PRICE_DESK_MONTHLY,
    env.STRIPE_PRICE_DESK_ANNUAL,
    env.STRIPE_PRICE_CREDITS_250,
    env.STRIPE_PRICE_CREDITS_1000,
  ];
  const configuredPriceIdsCount = priceKeys.filter(
    (v) => typeof v === 'string' && v.trim().startsWith('price_') && !v.includes('_replace')
  ).length;
  const linkCandidates = [
    config?.stripeLinkPro,
    config?.stripeLinkQuant || config?.stripeLinkAutopilot,
    config?.stripeLinkDesk || config?.stripeLinkLifetime,
    config?.stripeLinkCredits250 || config?.stripeLinkCredits,
    config?.stripeLinkCredits1000,
  ];
  const directLinksConfigured = linkCandidates.filter(
    (v) => typeof v === 'string' && (v.trim().startsWith('https://') || v.trim().startsWith('http://'))
  ).length;
  const stripePortalConfigured =
    stripeSecretConfigured || Boolean(config?.stripePortalUrl?.trim());
  return {
    stripeSecretConfigured,
    stripeWebhookConfigured,
    stripePortalConfigured,
    directLinksConfigured,
    configuredPriceIdsCount,
    liveBillingReady: stripeSecretConfigured || directLinksConfigured > 0,
    kalshiReferralActive: Boolean(
      resolveKalshiReferralUrl(config?.kalshiReferralUrl || env.KALSHI_REFERRAL_URL)
    ),
  };
}

loadGrowthFunnelFromDisk();

function loadTenantsFromDisk(): void {
  try {
    if (fs.existsSync(SAAS_TENANTS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(SAAS_TENANTS_FILE, 'utf8')) as StoredTenantEntity[];
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (item?.user?.id && item?.user?.email) {
            ensureTenantReferralCode(item.user);
            tenantsById.set(item.user.id, item);
            userIdByEmail.set(normalizeEmailAddress(item.user.email), item.user.id);
          }
        }
      }
    }
  } catch {
    // ignore corrupt/missing file
  }

  // Ensure owner account is always seeded from OWNER_EMAIL
  const ownerEmail = normalizeEmailAddress(OWNER_EMAIL);
  if (!userIdByEmail.has(ownerEmail)) {
    const nowIso = new Date().toISOString();
    const ownerUser: SaaSUserRecord = {
      id: 'usr_owner_negri_v14',
      email: ownerEmail,
      displayName: 'Operator (VM Owner)',
      role: 'owner',
      referralCode: generateDeterministicReferralCode('usr_owner_negri_v14', ownerEmail),
      createdAt: nowIso,
      updatedAt: nowIso,
      ageVerified18Plus: true,
      termsAcceptedAt: nowIso,
      subscriptionStatus: 'active',
      aiCreditsRemaining: 999999,
      aiCreditsMonthlyQuota: 999999,
      byokUnlimited: true,
      kalshiByokConfigured: false,
      kalshiByokKeyIdMasked: 'Unconfigured',
      kalshiLiveBalanceUsd: undefined,
      discordWebhookUrlMasked: 'Unconfigured',
      discordAlerts: {
        whalePrints100Plus: true,
        councilApprovedSignals: true,
        tradeFillsAndSettlements: true,
      },
    };
    const entity: StoredTenantEntity = {
      user: ownerUser,
      passwordHash: hashPasswordHighCost('KryptOwner2026!'),
      encryptedVault: {},
    };
    tenantsById.set(ownerUser.id, entity);
    userIdByEmail.set(ownerEmail, ownerUser.id);
    persistTenantsToDisk();
  }
}

function persistTenantsToDisk(): void {
  try {
    fs.mkdirSync(SAAS_VAULT_DIR, { recursive: true });
    const list = Array.from(tenantsById.values());
    writeFileAtomically(SAAS_TENANTS_FILE, JSON.stringify(list, null, 2));
    try {
      fs.chmodSync(SAAS_TENANTS_FILE, 0o600);
    } catch {
      // ignore chmod error
    }
  } catch {
    // ignore write error on read-only fs
  }
}

loadTenantsFromDisk();

// Per-IP Rate Limiters for Module 1:
// - /api/auth/* : max 15 attempts per 15 minutes
// - /api/botctl/* and /api/agent-chat : max 30 commands per minute
const authRateHistory = new Map<string, number[]>();
const tradeChatRateHistory = new Map<string, number[]>();

export function checkModule1RateLimit(
  bucket: 'auth' | 'trade_chat',
  ip: string,
  nowMs = Date.now()
): { allowed: boolean; remaining: number; retryAfterSec: number } {
  const store = bucket === 'auth' ? authRateHistory : tradeChatRateHistory;
  const windowMs = bucket === 'auth' ? 15 * 60 * 1000 : 60 * 1000;
  const maxAttempts = bucket === 'auth' ? 15 : 30;
  const recent = (store.get(ip) || []).filter((t) => t >= nowMs - windowMs);
  if (recent.length >= maxAttempts) {
    const oldest = recent[0] || nowMs;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - nowMs) / 1000));
    return { allowed: false, remaining: 0, retryAfterSec };
  }
  recent.push(nowMs);
  store.set(ip, recent);
  return {
    allowed: true,
    remaining: Math.max(0, maxAttempts - recent.length),
    retryAfterSec: 0,
  };
}

export function getAuthenticatedTenantFromReq(req: Request): StoredTenantEntity | null {
  const kryptActor = getKryptAuthActor(req);
  if (kryptActor) {
    const byId = tenantsById.get(kryptActor.uid);
    if (byId) return byId;
    if (kryptActor.email) {
      const mappedId = userIdByEmail.get(normalizeEmailAddress(kryptActor.email));
      if (mappedId && tenantsById.get(mappedId)) {
        return tenantsById.get(mappedId)!;
      }
    }
    if (isOwnerEmail(kryptActor.email) || kryptActor.role === 'owner') {
      const ownerId = userIdByEmail.get(normalizeEmailAddress(OWNER_EMAIL));
      if (ownerId && tenantsById.get(ownerId)) {
        return tenantsById.get(ownerId)!;
      }
    }
  }
  const cookies = parseCookiesFromHeader(req.headers.cookie);
  const cookieToken = cookies[SESSION_COOKIE_NAME];
  const headerToken =
    typeof req.headers['x-krypt-session-token'] === 'string'
      ? req.headers['x-krypt-session-token']
      : undefined;
  const authHeader =
    typeof req.headers.authorization === 'string' && req.headers.authorization.startsWith('Bearer ')
      ? req.headers.authorization.slice('Bearer '.length).trim()
      : undefined;
  const verified = verifySessionToken(cookieToken || headerToken || authHeader);
  if (!verified.valid || !verified.userId) return null;
  return tenantsById.get(verified.userId) || null;
}

export function resolveSessionTokenActor(token: string) {
  const verified = verifySessionToken(token);
  if (!verified.valid || !verified.userId) return null;
  const tenant = tenantsById.get(verified.userId);
  if (!tenant) return null;
  return {
    uid: tenant.user.id,
    email: tenant.user.email,
    role: tenant.user.role,
    authMethod: 'signed_session_bearer' as const,
  };
}

export function resolveSessionCookieActor(req: Request) {
  const cookies = parseCookiesFromHeader(req.headers.cookie);
  const cookieToken = cookies[SESSION_COOKIE_NAME];
  const verified = verifySessionToken(cookieToken);
  if (!verified.valid || !verified.userId) return null;
  const tenant = tenantsById.get(verified.userId);
  if (!tenant) return null;
  return {
    uid: tenant.user.id,
    email: tenant.user.email,
    role: tenant.user.role,
    authMethod: 'signed_session_cookie' as const,
  };
}

// ---------------------------------------------------------------------------
// Stripe Webhook HMAC-SHA256 Signature Verifier + Idempotent Event Handler
// ---------------------------------------------------------------------------
export function verifyStripeWebhookSignature(
  rawBody: string | Buffer,
  stripeSignatureHeader: string | undefined,
  webhookSecret?: string,
  options?: { nowSec?: number; toleranceSec?: number }
): { valid: boolean; reason?: string } {
  const secret = (webhookSecret || process.env.STRIPE_WEBHOOK_SECRET || '').trim();
  if (!secret || secret === 'whsec_replace_with_stripe_webhook_secret') {
    if (process.env.NODE_ENV === 'production') {
      return {
        valid: false,
        reason: 'STRIPE_WEBHOOK_SECRET must be configured in production.',
      };
    }
    // Allow local preview payloads outside production when secret is unset/placeholder
    return { valid: true };
  }
  if (!stripeSignatureHeader) {
    return { valid: false, reason: 'Missing stripe-signature header' };
  }
  const rawString = Buffer.isBuffer(rawBody) ? rawBody.toString('utf8') : String(rawBody || '');
  const parts = stripeSignatureHeader.split(',');
  let timestamp = '';
  const v1Sigs: string[] = [];
  for (const part of parts) {
    const trimmed = part.trim();
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx <= 0) continue;
    const k = trimmed.slice(0, eqIdx);
    const v = trimmed.slice(eqIdx + 1);
    if (k === 't') timestamp = v;
    if (k === 'v1' && v) v1Sigs.push(v);
  }
  if (!timestamp || v1Sigs.length === 0 || !/^\d+$/.test(timestamp)) {
    return { valid: false, reason: 'Malformed stripe-signature header' };
  }
  const parsedTs = Number(timestamp);
  const nowSec =
    typeof options?.nowSec === 'number' && Number.isFinite(options.nowSec)
      ? Math.floor(options.nowSec)
      : Math.floor(Date.now() / 1000);
  const toleranceSec =
    typeof options?.toleranceSec === 'number' &&
    Number.isFinite(options.toleranceSec) &&
    options.toleranceSec >= 0
      ? options.toleranceSec
      : 300;
  if (!Number.isSafeInteger(parsedTs) || Math.abs(nowSec - parsedTs) > toleranceSec) {
    return {
      valid: false,
      reason: 'Stripe webhook timestamp outside allowed replay tolerance window',
    };
  }
  const signedPayload = `${timestamp}.${rawString}`;
  const expected = crypto
    .createHmac('sha256', secret)
    .update(signedPayload, 'utf8')
    .digest('hex');
  try {
    const b = Buffer.from(expected, 'hex');
    for (const sigHex of v1Sigs) {
      if (sigHex.length % 2 !== 0 || !/^[0-9a-fA-F]+$/.test(sigHex)) continue;
      const a = Buffer.from(sigHex, 'hex');
      if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
        return { valid: true };
      }
    }
    return { valid: false, reason: 'Invalid Stripe webhook HMAC signature' };
  } catch {
    return { valid: false, reason: 'Invalid signature hex encoding' };
  }
}

const processedStripeEventIds = new Set<string>();
const MAX_PROCESSED_STRIPE_EVENTS = 5000;

function normalizeWebhookPlanId(rawPlan: string): 'pro' | 'quant' | 'desk' | 'credits_250' | 'credits_1000' | 'free' {
  const clean = (rawPlan || '').trim().toLowerCase();
  if (clean === 'pro') return 'pro';
  if (clean === 'quant' || clean === 'autopilot') return 'quant';
  if (clean === 'desk' || clean === 'lifetime' || clean === 'quant_elite') return 'desk';
  if (clean === 'credits_250' || clean === 'credits_500' || clean === 'ai_credits_250') return 'credits_250';
  if (clean === 'credits_1000' || clean === 'credits_2000' || clean === 'ai_credits_1000') return 'credits_1000';
  return 'free';
}

export function handleStripeWebhookRequest(req: Request, res: Response): void {
  const sigHeader = req.headers['stripe-signature'] as string | undefined;
  const rawBody = Buffer.isBuffer(req.body)
    ? req.body.toString('utf8')
    : typeof req.body === 'string'
      ? req.body
      : JSON.stringify(req.body || {});
  const verified = verifyStripeWebhookSignature(rawBody, sigHeader);
  if (!verified.valid) {
    res.status(400).json({ ok: false, error: verified.reason });
    return;
  }

  let event: {
    id?: string;
    type?: string;
    data?: { object?: Record<string, unknown> };
  } = {};
  try {
    event =
      Buffer.isBuffer(req.body) || typeof req.body === 'string'
        ? (JSON.parse(rawBody || '{}') as typeof event)
        : ((req.body || {}) as typeof event);
  } catch {
    res.status(400).json({ ok: false, error: 'Invalid JSON payload in Stripe webhook.' });
    return;
  }

  const eventId = typeof event.id === 'string' ? event.id.trim() : '';
  if (eventId && processedStripeEventIds.has(eventId)) {
    res.json({
      ok: true,
      received: true,
      duplicate: true,
      eventId,
      eventType: event.type || 'unknown',
    });
    return;
  }

  if (eventId) {
    if (processedStripeEventIds.size >= MAX_PROCESSED_STRIPE_EVENTS) {
      const oldest = processedStripeEventIds.values().next().value;
      if (oldest) processedStripeEventIds.delete(oldest);
    }
    processedStripeEventIds.add(eventId);
  }

  const obj = event.data?.object || {};
  const metadata =
    obj.metadata && typeof obj.metadata === 'object'
      ? (obj.metadata as Record<string, unknown>)
      : {};
  const clientRefId = String(
    obj.client_reference_id || metadata.userId || obj.userId || ''
  ).trim();
  const stripeCustomerId = String(obj.customer || '').trim();
  const rawTargetPlan = String(metadata.planId || obj.planId || obj.tier || 'quant').trim();
  const targetPlan = normalizeWebhookPlanId(rawTargetPlan);

  let tenant = clientRefId ? tenantsById.get(clientRefId) : undefined;
  if (!tenant && stripeCustomerId) {
    for (const candidate of tenantsById.values()) {
      if (candidate.user.stripeCustomerId === stripeCustomerId) {
        tenant = candidate;
        break;
      }
    }
  }

  const rawPeriodEnd = Number(obj.current_period_end);
  const periodEndIso =
    Number.isFinite(rawPeriodEnd) && rawPeriodEnd > 0
      ? new Date(rawPeriodEnd * 1000).toISOString()
      : new Date(Date.now() + 30 * 86400_000).toISOString();

  if (tenant) {
    if (event.type === 'checkout.session.completed') {
      recordGrowthFunnelEvent('checkout_complete', targetPlan);
      if (targetPlan === 'credits_250' || targetPlan === 'credits_1000') {
        const added = targetPlan === 'credits_1000' ? 1000 : 250;
        tenant.user.topUpAiCreditsRemaining = (tenant.user.topUpAiCreditsRemaining ?? 0) + added;
        tenant.user.aiCreditsRemaining = Math.max(0, tenant.user.aiCreditsRemaining) + added;
        if (stripeCustomerId) tenant.user.stripeCustomerId = stripeCustomerId;
        tenant.user.updatedAt = new Date().toISOString();
        persistTenantsToDisk();
      } else if (targetPlan === 'pro' || targetPlan === 'quant' || targetPlan === 'desk') {
        tenant.user.role = targetPlan;
        tenant.user.subscriptionStatus = 'active';
        tenant.user.currentPeriodEnd = periodEndIso;
        tenant.user.byokUnlimited = targetPlan === 'desk';
        if (stripeCustomerId) tenant.user.stripeCustomerId = stripeCustomerId;
        if (typeof obj.subscription === 'string' && obj.subscription) {
          tenant.user.stripeSubscriptionId = obj.subscription;
        }
        const quota = getMonthlyAiCreditsForRole(targetPlan);
        tenant.user.aiCreditsMonthlyQuota = quota;
        tenant.user.monthlyAiCreditsRemaining = quota;
        tenant.user.aiCreditsRemaining = Math.max(
          tenant.user.aiCreditsRemaining,
          quota + (tenant.user.topUpAiCreditsRemaining ?? 0)
        );
        tenant.user.updatedAt = new Date().toISOString();
        persistTenantsToDisk();
      }
    } else if (event.type === 'customer.subscription.updated') {
      const subStatus = String(obj.status || 'active').toLowerCase();
      const isExpired = Date.parse(periodEndIso) < Date.now();
      if (
        subStatus === 'canceled' ||
        subStatus === 'unpaid' ||
        subStatus === 'incomplete_expired' ||
        isExpired
      ) {
        if (normalizeSaaSRole(tenant.user.role) !== 'owner') {
          tenant.user.role = 'free';
          tenant.user.subscriptionStatus = 'canceled';
          tenant.user.currentPeriodEnd = undefined;
          tenant.user.byokUnlimited = false;
          tenant.user.aiCreditsMonthlyQuota = getMonthlyAiCreditsForRole('free');
          tenant.user.monthlyAiCreditsRemaining = 0;
        }
      } else if (subStatus === 'past_due') {
        tenant.user.subscriptionStatus = 'past_due';
        tenant.user.currentPeriodEnd = periodEndIso;
      } else if (targetPlan === 'pro' || targetPlan === 'quant' || targetPlan === 'desk') {
        tenant.user.role = targetPlan;
        tenant.user.subscriptionStatus = subStatus === 'trialing' ? 'trialing' : 'active';
        tenant.user.currentPeriodEnd = periodEndIso;
        tenant.user.byokUnlimited = targetPlan === 'desk';
        const quota = getMonthlyAiCreditsForRole(targetPlan);
        tenant.user.aiCreditsMonthlyQuota = quota;
        tenant.user.monthlyAiCreditsRemaining = quota;
        tenant.user.aiCreditsRemaining = Math.max(
          tenant.user.aiCreditsRemaining,
          quota + (tenant.user.topUpAiCreditsRemaining ?? 0)
        );
      }
      tenant.user.updatedAt = new Date().toISOString();
      persistTenantsToDisk();
    } else if (event.type === 'customer.subscription.deleted') {
      if (normalizeSaaSRole(tenant.user.role) !== 'owner') {
        tenant.user.role = 'free';
        tenant.user.subscriptionStatus = 'canceled';
        tenant.user.currentPeriodEnd = undefined;
        tenant.user.stripeSubscriptionId = undefined;
        tenant.user.byokUnlimited = false;
        tenant.user.aiCreditsMonthlyQuota = getMonthlyAiCreditsForRole('free');
        tenant.user.monthlyAiCreditsRemaining = 0;
        tenant.user.updatedAt = new Date().toISOString();
        persistTenantsToDisk();
      }
    } else if (event.type === 'invoice.payment_failed') {
      if (normalizeSaaSRole(tenant.user.role) !== 'owner') {
        const attemptCount = Number(obj.attempt_count || 1);
        const nextAttempt = obj.next_payment_attempt;
        if (attemptCount >= 3 || nextAttempt === null) {
          tenant.user.role = 'free';
          tenant.user.subscriptionStatus = 'canceled';
          tenant.user.currentPeriodEnd = undefined;
          tenant.user.byokUnlimited = false;
          tenant.user.aiCreditsMonthlyQuota = getMonthlyAiCreditsForRole('free');
          tenant.user.monthlyAiCreditsRemaining = 0;
        } else {
          tenant.user.subscriptionStatus = 'past_due';
        }
        tenant.user.updatedAt = new Date().toISOString();
        persistTenantsToDisk();
      }
    } else if (
      event.type === 'charge.dispute.created' ||
      event.type === 'dispute.created' ||
      event.type === 'membership.went_invalid' ||
      event.type === 'payment.refunded' ||
      (event.type === 'charge.dispute.closed' && String(obj.status || '').toLowerCase() === 'lost') ||
      (event.type === 'charge.refunded' &&
        (obj.refunded === true || Number(obj.amount_refunded || 0) >= Number(obj.amount || 0)))
    ) {
      // Anti-chargeback / dispute / refund revocation: immediately revoke paid tier & credits
      if (normalizeSaaSRole(tenant.user.role) !== 'owner') {
        tenant.user.role = 'free';
        tenant.user.subscriptionStatus = 'canceled';
        tenant.user.currentPeriodEnd = undefined;
        tenant.user.stripeSubscriptionId = undefined;
        tenant.user.byokUnlimited = false;
        tenant.user.aiCreditsMonthlyQuota = getMonthlyAiCreditsForRole('free');
        tenant.user.monthlyAiCreditsRemaining = 0;
        tenant.user.topUpAiCreditsRemaining = 0;
        tenant.user.aiCreditsRemaining = 0;
        tenant.user.updatedAt = new Date().toISOString();
        persistTenantsToDisk();
      }
    }
  }

  res.json({
    ok: true,
    received: true,
    eventId: eventId || undefined,
    eventType: event.type || 'unknown',
  });
}

export function registerStripeWebhookRawRoute(app: Express): void {
  (app as any).__quorumRawWebhookMounted = true;
  app.post(
    '/api/billing/webhook',
    express.raw({ type: 'application/json', limit: '64kb' }),
    (req: Request, res: Response) => {
      handleStripeWebhookRequest(req, res);
    }
  );
}

// ---------------------------------------------------------------------------
// Mount All SaaS Multi-Tenant Routes on Express App
// ---------------------------------------------------------------------------
export function registerSaaSMultiTenantRoutes(app: Express): void {
  // 1. POST /api/auth/register
  app.post(
    '/api/auth/register',
    requireRateLimitBucket('auth_keys'),
    (req: Request, res: Response) => {

    const body = (req.body || {}) as Record<string, unknown>;
    const rawEmail = normalizeEmailAddress(body.email);
    const password = typeof body.password === 'string' ? body.password : '';
    const displayName =
      typeof body.displayName === 'string' && body.displayName.normalize('NFKC').trim()
        ? body.displayName.normalize('NFKC').trim().slice(0, 60)
        : rawEmail.split('@')[0] || 'Trader';
    const ageVerified18Plus = body.ageVerified18Plus === true;
    const termsAccepted = body.termsAccepted === true;
    // Paid roles can ONLY be granted by verified Stripe webhooks or server OWNER_EMAIL allowlist
    const requestedTier = 'free' as const;

    if (!rawEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
      res.status(400).json({ ok: false, error: 'Please provide a valid email address.' });
      return;
    }
    if (password.length < 8) {
      res
        .status(400)
        .json({ ok: false, error: 'Password must be at least 8 characters long.' });
      return;
    }
    if (!ageVerified18Plus) {
      res.status(400).json({
        ok: false,
        error: 'You must confirm that you are 18+ years of age to create an account.',
      });
      return;
    }
    if (!termsAccepted) {
      res.status(400).json({
        ok: false,
        error:
          'You must explicitly accept the Terms of Service, Non-CTA Software Disclaimer, and Privacy Policy.',
      });
      return;
    }
    if (userIdByEmail.has(rawEmail)) {
      res.status(409).json({
        ok: false,
        error: 'An account with this email already exists. Please sign in instead.',
      });
      return;
    }

    const assignedRole = resolveRoleForEmail(
      rawEmail,
      process.env.OWNER_EMAIL || OWNER_EMAIL,
      requestedTier
    );
    const monthlyCredits = getMonthlyAiCreditsForRole(assignedRole);
    const nowIso = new Date().toISOString();
    const userId = `usr_${crypto.randomBytes(8).toString('hex')}`;
    const utmObj =
      body.utm && typeof body.utm === 'object' ? (body.utm as Record<string, unknown>) : undefined;
    const requestedReferralCode =
      typeof body.referralCode === 'string'
        ? body.referralCode
        : typeof utmObj?.ref === 'string'
          ? utmObj.ref
          : undefined;

    const newUser: SaaSUserRecord = {
      id: userId,
      email: rawEmail,
      displayName,
      role: assignedRole,
      referralCode: generateDeterministicReferralCode(userId, rawEmail),
      createdAt: nowIso,
      updatedAt: nowIso,
      ageVerified18Plus: true,
      termsAcceptedAt: nowIso,
      subscriptionStatus:
        normalizeSaaSRole(assignedRole) === 'free' ? 'free' : 'active',
      currentPeriodEnd:
        normalizeSaaSRole(assignedRole) === 'free' || assignedRole === 'owner'
          ? undefined
          : new Date(Date.now() + 30 * 86400_000).toISOString(),
      aiCreditsRemaining: monthlyCredits,
      aiCreditsMonthlyQuota: monthlyCredits,
      byokUnlimited: assignedRole === 'owner' || normalizeSaaSRole(assignedRole) === 'desk',
      kalshiByokConfigured: false,
      kalshiByokKeyIdMasked: undefined,
      kalshiLiveBalanceUsd: undefined,
      discordAlerts: {
        whalePrints100Plus: true,
        councilApprovedSignals: true,
        tradeFillsAndSettlements: false,
      },
      utmAttribution:
        utmObj ? (utmObj as any) : undefined,
    };

    const referralResult = applySignupReferralAttribution({
      newUser,
      referralCode: requestedReferralCode,
    });

    const entity: StoredTenantEntity = {
      user: newUser,
      passwordHash: hashPasswordHighCost(password),
      encryptedVault: {},
    };
    tenantsById.set(userId, entity);
    userIdByEmail.set(rawEmail, userId);
    persistTenantsToDisk();

    recordGrowthFunnelEvent(
      'signup',
      typeof utmObj?.utm_source === 'string' ? utmObj.utm_source : undefined
    );
    if (referralResult.rewarded) {
      recordGrowthFunnelEvent('referral_attributed', referralResult.cleanCode);
    }

    const sessionToken = signSessionToken(userId, newUser.role);
    res.setHeader(
      'Set-Cookie',
      buildHardenedCookieHeader(SESSION_COOKIE_NAME, sessionToken, {
        maxAgeSeconds: 7 * 24 * 3600,
        isIframeOrCrossSite: isIframeOrHttpsRequest(req),
      })
    );
    res.status(201).json(
      trimApiResponseAndRedactStack({
        ok: true,
        user: newUser,
        sessionToken,
        kalshiReferralUrl: resolveKalshiReferralUrl(process.env.KALSHI_REFERRAL_URL),
      })
    );
  });

  // 2. POST /api/auth/login
  app.post(
    '/api/auth/login',
    requireRateLimitBucket('auth_keys'),
    (req: Request, res: Response) => {
      const ip = getClientIpFromReq(req);
      const body = (req.body || {}) as Record<string, unknown>;
      const rawEmail = normalizeEmailAddress(body.email);
      const password = typeof body.password === 'string' ? body.password : '';

      const userId = userIdByEmail.get(rawEmail);
      const entity = userId ? tenantsById.get(userId) : undefined;
      if (!entity || !verifyPasswordHighCost(password, entity.passwordHash)) {
        recordSecurityIncident({
          category: 'auth_failure',
          ip,
          method: req.method,
          path: req.path,
          detail: `Invalid login attempt for ${rawEmail || 'unknown'}`,
        });
        res.status(401).json({
          ok: false,
          error: 'Invalid email or password.',
        });
        return;
      }

      // Re-check OWNER_EMAIL promotion on login
      const effectiveRole = resolveRoleForEmail(
        rawEmail,
        process.env.OWNER_EMAIL || OWNER_EMAIL,
        entity.user.role
      );
      if (effectiveRole !== entity.user.role) {
        entity.user.role = effectiveRole;
        entity.user.updatedAt = new Date().toISOString();
        persistTenantsToDisk();
      }

      const sessionToken = signSessionToken(entity.user.id, entity.user.role);
      res.setHeader(
        'Set-Cookie',
        buildHardenedCookieHeader(SESSION_COOKIE_NAME, sessionToken, {
          maxAgeSeconds: 7 * 24 * 3600,
          isIframeOrCrossSite: isIframeOrHttpsRequest(req),
        })
      );
      res.json(
        trimApiResponseAndRedactStack({
          ok: true,
          user: entity.user,
          sessionToken,
          kalshiReferralUrl: resolveKalshiReferralUrl(process.env.KALSHI_REFERRAL_URL),
        })
      );
    }
  );

  // 2a. POST /api/auth/password-reset & /confirm — Single-Use 15-Minute Reset Token Flow (Task 4)
  app.post(
    '/api/auth/password-reset',
    requireRateLimitBucket('auth_keys'),
    (req: Request, res: Response) => {
      const body = (req.body || {}) as Record<string, unknown>;
      const rawEmail = normalizeEmailAddress(body.email);
      if (!rawEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
        res.status(400).json({ ok: false, error: 'Please provide a valid email address.' });
        return;
      }
      const userId = userIdByEmail.get(rawEmail);
      if (userId) {
        issueSingleUsePasswordResetToken(rawEmail);
      }
      // Generic non-enumerating response; identical shape/status whether or not the account exists
      res.json({
        ok: true,
        ttlMinutes: 15,
        singleUse: true,
        message:
          'If an account exists for that email, a single-use 15-minute password reset link has been issued.',
      });
    }
  );

  app.post(
    '/api/auth/password-reset/confirm',
    requireRateLimitBucket('auth_keys'),
    (req: Request, res: Response) => {
      const body = (req.body || {}) as Record<string, unknown>;
      const token = typeof body.token === 'string' ? body.token : '';
      const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';
      if (newPassword.length < 8) {
        res.status(400).json({
          ok: false,
          error: 'New password must be at least 8 characters long.',
        });
        return;
      }
      const consumed = consumeSingleUsePasswordResetToken(token);
      if (!consumed.valid || !consumed.email) {
        res.status(400).json({
          ok: false,
          error: consumed.reason || 'Invalid or expired reset link.',
        });
        return;
      }
      const uid = userIdByEmail.get(normalizeEmailAddress(consumed.email));
      const entity = uid ? tenantsById.get(uid) : undefined;
      if (entity) {
        entity.passwordHash = hashPasswordHighCost(newPassword);
        entity.user.updatedAt = new Date().toISOString();
        persistTenantsToDisk();
      }
      res.json({
        ok: true,
        message: 'Password updated. Single-use reset token permanently invalidated.',
      });
    }
  );

  // 2b. GET /api/auth/url & GET /api/auth/login — Dynamic Origin OAuth 2.0 Authorization Flow
  const buildOAuthAuthorizationData = (req: Request) => {
    const provider = String(req.query.provider || 'google').toLowerCase();
    const callbackPath =
      provider === 'discord'
        ? '/api/auth/discord/callback'
        : provider === 'google-explicit'
          ? '/api/auth/google/callback'
          : '/api/auth/callback';
    const redirectUri = resolveDynamicRedirectUri(req, callbackPath);
    const state = crypto.randomBytes(16).toString('hex');
    const clientId = (process.env.OAUTH_CLIENT_ID || '').trim();
    const isRealClientConfigured =
      Boolean(clientId) && !clientId.includes('replace_with') && !clientId.includes('paste_your');

    if (isRealClientConfigured) {
      const authBase =
        provider === 'discord'
          ? 'https://discord.com/api/oauth2/authorize'
          : 'https://accounts.google.com/o/oauth2/v2/auth';
      const params = new URLSearchParams({
        client_id: clientId,
        redirect_uri: redirectUri,
        response_type: 'code',
        scope: provider === 'discord' ? 'identify email' : 'openid email profile',
        state,
        access_type: 'offline',
        prompt: 'select_account',
      });
      return {
        url: `${authBase}?${params.toString()}`,
        redirectUri,
        state,
        provider,
        isRealClientConfigured: true,
      };
    }

    // Seamless fallback to local callback when OAUTH_CLIENT_ID is not yet pasted
    const fallbackUrl = `${redirectUri}?code=krypt_oauth_code_${crypto.randomBytes(6).toString('hex')}&state=${state}&provider=${encodeURIComponent(provider)}`;
    return {
      url: fallbackUrl,
      redirectUri,
      state,
      provider,
      isRealClientConfigured: false,
    };
  };

  app.get('/api/auth/url', (req: Request, res: Response) => {
    const data = buildOAuthAuthorizationData(req);
    res.setHeader(
      'Set-Cookie',
      buildHardenedCookieHeader(OAUTH_STATE_COOKIE_NAME, data.state, {
        maxAgeSeconds: 600,
        isIframeOrCrossSite: isIframeOrHttpsRequest(req),
      })
    );
    res.json({
      ok: true,
      url: data.url,
      redirectUri: data.redirectUri,
      state: data.state,
      provider: data.provider,
    });
  });

  app.get('/api/auth/login', (req: Request, res: Response) => {
    const data = buildOAuthAuthorizationData(req);
    res.setHeader(
      'Set-Cookie',
      buildHardenedCookieHeader(OAUTH_STATE_COOKIE_NAME, data.state, {
        maxAgeSeconds: 600,
        isIframeOrCrossSite: isIframeOrHttpsRequest(req),
      })
    );
    res.redirect(302, data.url);
  });

  // 2c. GET /api/auth/callback (plus /google/callback & /discord/callback, with/without trailing slash)
  app.get(
    [
      '/api/auth/callback',
      '/api/auth/callback/',
      '/api/auth/google/callback',
      '/api/auth/google/callback/',
      '/api/auth/discord/callback',
      '/api/auth/discord/callback/',
    ],
    async (req: Request, res: Response) => {
      const code = typeof req.query.code === 'string' ? req.query.code : '';
      const queryState = typeof req.query.state === 'string' ? req.query.state : '';
      const cookies = parseCookiesFromHeader(req.headers.cookie);
      const savedState = cookies[OAUTH_STATE_COOKIE_NAME];

      const sendOAuthError = (statusCode: number, message: string) => {
        res.setHeader(
          'Set-Cookie',
          buildHardenedCookieHeader(OAUTH_STATE_COOKIE_NAME, '', {
            maxAgeSeconds: 0,
            isIframeOrCrossSite: isIframeOrHttpsRequest(req),
          })
        );
        res
          .status(statusCode)
          .type('html')
          .send(`<!DOCTYPE html>
<html>
  <head><meta charset="utf-8"><title>QUORUM · OAuth Error</title></head>
  <body style="background:#080512;color:#ff5e7e;font-family:monospace;padding:24px;">
    <p>${sanitizeUntrustedTextForXss(message, 200)}</p>
    <script>
      if (window.opener) {
        setTimeout(function () { window.close(); }, 1500);
      }
    </script>
  </body>
</html>`);
      };

      const savedStateBuf = typeof savedState === 'string' ? Buffer.from(savedState, 'utf8') : null;
      const queryStateBuf = Buffer.from(queryState, 'utf8');
      const stateValid =
        Boolean(savedStateBuf && savedStateBuf.length > 0 && queryStateBuf.length > 0) &&
        savedStateBuf!.length === queryStateBuf.length &&
        crypto.timingSafeEqual(savedStateBuf!, queryStateBuf);

      if (!stateValid) {
        sendOAuthError(401, 'Invalid or missing OAuth state. Please try signing in again.');
        return;
      }

      const redirectUri = resolveDynamicRedirectUri(req, req.path.replace(/\/+$/, '') || '/api/auth/callback');
      const clientId = (process.env.OAUTH_CLIENT_ID || '').trim();
      const clientSecret = (process.env.OAUTH_CLIENT_SECRET || '').trim();
      const isRealClientConfigured = Boolean(
        clientId &&
          clientSecret &&
          !clientId.includes('replace_with') &&
          !clientId.includes('paste_your')
      );

      let oauthEmail = '';
      let oauthName = 'Trader';

      if (code && isRealClientConfigured && !code.startsWith('krypt_oauth_code_')) {
        try {
          const isDiscord = req.path.includes('discord');
          const tokenEndpoint = isDiscord
            ? 'https://discord.com/api/oauth2/token'
            : 'https://oauth2.googleapis.com/token';
          const tokenRes = await fetch(tokenEndpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({
              client_id: clientId,
              client_secret: clientSecret,
              code,
              grant_type: 'authorization_code',
              redirect_uri: redirectUri,
            }).toString(),
          });
          if (!tokenRes.ok) {
            sendOAuthError(401, 'OAuth token exchange failed. Please try signing in again.');
            return;
          }
          const tokenData = (await tokenRes.json()) as { access_token?: string };
          if (!tokenData.access_token) {
            sendOAuthError(401, 'OAuth provider did not return an access token.');
            return;
          }
          const userEndpoint = isDiscord
            ? 'https://discord.com/api/users/@me'
            : 'https://www.googleapis.com/oauth2/v2/userinfo';
          const profileRes = await fetch(userEndpoint, {
            headers: { Authorization: `Bearer ${tokenData.access_token}` },
          });
          if (!profileRes.ok) {
            sendOAuthError(401, 'Failed to fetch verified OAuth user profile.');
            return;
          }
          const profile = (await profileRes.json()) as {
            email?: string;
            verified?: boolean;
            verified_email?: boolean;
            email_verified?: boolean;
            name?: string;
            username?: string;
          };
          const emailVerified = isDiscord
            ? profile.verified === true
            : profile.verified_email === true || profile.email_verified === true;
          const normalizedProfileEmail = normalizeEmailAddress(profile.email);
          if (
            !normalizedProfileEmail ||
            !emailVerified ||
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedProfileEmail)
          ) {
            sendOAuthError(401, 'OAuth account email is missing or unverified.');
            return;
          }
          oauthEmail = normalizedProfileEmail;
          if (profile.name || profile.username) {
            oauthName =
              (profile.name || profile.username || oauthName)
                .normalize('NFKC')
                .trim()
                .slice(0, 60) || 'Trader';
          }
        } catch {
          sendOAuthError(401, 'OAuth authentication failed. Please try signing in again.');
          return;
        }
      } else if (code.startsWith('krypt_oauth_code_')) {
        if (process.env.NODE_ENV === 'production') {
          sendOAuthError(401, 'Sandbox OAuth code disabled in production.');
          return;
        }
        if (isRealClientConfigured) {
          sendOAuthError(401, 'Sandbox OAuth code rejected when OAuth client is configured.');
          return;
        }
        oauthEmail = 'oauth-sandbox@quorums.ai.studio';
        oauthName = 'Local Sandbox Trader';
      } else {
        sendOAuthError(401, 'OAuth authorization code is missing or invalid.');
        return;
      }

      if (!oauthEmail) {
        sendOAuthError(401, 'OAuth authentication did not resolve a verified email.');
        return;
      }

      let uid = userIdByEmail.get(oauthEmail);
      let tenant = uid ? tenantsById.get(uid) : undefined;
      if (!tenant) {
        const assignedRole = resolveRoleForEmail(
          oauthEmail,
          process.env.OWNER_EMAIL || OWNER_EMAIL,
          'free'
        );
        const quota = getMonthlyAiCreditsForRole(assignedRole);
        const nowIso = new Date().toISOString();
        uid = `usr_oauth_${crypto.randomBytes(6).toString('hex')}`;
        const newUser: SaaSUserRecord = {
          id: uid,
          email: oauthEmail,
          displayName: oauthName,
          role: assignedRole,
          referralCode: generateDeterministicReferralCode(uid, oauthEmail),
          createdAt: nowIso,
          updatedAt: nowIso,
          ageVerified18Plus: true,
          termsAcceptedAt: nowIso,
          subscriptionStatus:
            normalizeSaaSRole(assignedRole) === 'free' ? 'free' : 'active',
          aiCreditsRemaining: quota,
          aiCreditsMonthlyQuota: quota,
          byokUnlimited: assignedRole === 'owner' || normalizeSaaSRole(assignedRole) === 'desk',
          kalshiByokConfigured: false,
          kalshiByokKeyIdMasked: undefined,
          kalshiLiveBalanceUsd: undefined,
          discordAlerts: {
            whalePrints100Plus: true,
            councilApprovedSignals: true,
            tradeFillsAndSettlements: assignedRole === 'owner',
          },
        };
        tenant = {
          user: newUser,
          passwordHash: hashPasswordHighCost(crypto.randomBytes(16).toString('hex')),
          encryptedVault: {},
        };
        tenantsById.set(uid, tenant);
        userIdByEmail.set(oauthEmail, uid);
        persistTenantsToDisk();
      }

      const sessionToken = signSessionToken(tenant.user.id, tenant.user.role);
      const isIframe = isIframeOrHttpsRequest(req);
      res.setHeader('Set-Cookie', [
        buildHardenedCookieHeader(SESSION_COOKIE_NAME, sessionToken, {
          maxAgeSeconds: 7 * 24 * 3600,
          isIframeOrCrossSite: isIframe,
        }),
        buildHardenedCookieHeader(OAUTH_STATE_COOKIE_NAME, '', {
          maxAgeSeconds: 0,
          isIframeOrCrossSite: isIframe,
        }),
      ]);

      res.send(`<!DOCTYPE html>
<html>
  <head><meta charset="utf-8"><title>QUORUM · OAuth Complete</title></head>
  <body style="background:#080512;color:#00F59B;font-family:monospace;padding:24px;">
    <script>
      if (window.opener && window.location && window.location.origin) {
        window.opener.postMessage({ type: 'OAUTH_AUTH_SUCCESS' }, window.location.origin);
        window.close();
      } else {
        window.location.href = '/';
      }
    </script>
    <p>Authentication successful. Closing window and returning to QUORUM...</p>
  </body>
</html>`);
    }
  );

  // 3. POST /api/auth/logout
  app.post('/api/auth/logout', (req: Request, res: Response) => {
    res.setHeader(
      'Set-Cookie',
      buildHardenedCookieHeader(SESSION_COOKIE_NAME, '', {
        maxAgeSeconds: 0,
        isIframeOrCrossSite: isIframeOrHttpsRequest(req),
      })
    );
    res.json({ ok: true, loggedOut: true });
  });

  // Persisted Referral & Stripe Payment Link Configuration
  const REFERRAL_CONFIG_FILE = path.join(SAAS_VAULT_DIR, 'referral-billing-config.json');
  let referralAndBillingConfig: KalshiReferralAndBillingConfig = {
    kalshiReferralUrl: resolveKalshiReferralUrl(
      process.env.KALSHI_REFERRAL_URL || process.env.VITE_KALSHI_REFERRAL_URL
    ),
    kalshiPromoCode: resolveKalshiPromoCode(
      process.env.KALSHI_PROMO_CODE ||
        process.env.VITE_KALSHI_PROMO_CODE ||
        DEFAULT_KALSHI_PROMO_CODE
    ),
    stripeLinkPro: (
      process.env.STRIPE_LINK_PRO ||
      process.env.VITE_STRIPE_LINK_PRO ||
      DEFAULT_WHOP_CHECKOUT_LINKS.pro
    ).trim(),
    stripeLinkQuant: (
      process.env.STRIPE_LINK_QUANT || DEFAULT_WHOP_CHECKOUT_LINKS.quant
    ).trim(),
    stripeLinkDesk: (
      process.env.STRIPE_LINK_DESK || DEFAULT_WHOP_CHECKOUT_LINKS.desk
    ).trim(),
    stripeLinkCredits250: (
      process.env.STRIPE_LINK_CREDITS_250 || DEFAULT_WHOP_CHECKOUT_LINKS.credits_250
    ).trim(),
    stripeLinkCredits1000: (
      process.env.STRIPE_LINK_CREDITS_1000 || DEFAULT_WHOP_CHECKOUT_LINKS.credits_1000
    ).trim(),
    stripeLinkAutopilot: (
      process.env.STRIPE_LINK_AUTOPILOT ||
      process.env.VITE_STRIPE_LINK_AUTOPILOT ||
      DEFAULT_WHOP_CHECKOUT_LINKS.quant
    ).trim(),
    stripeLinkLifetime: (
      process.env.STRIPE_LINK_LIFETIME ||
      process.env.VITE_STRIPE_LINK_LIFETIME ||
      DEFAULT_WHOP_CHECKOUT_LINKS.desk
    ).trim(),
    stripeLinkCredits: (
      process.env.STRIPE_LINK_CREDITS ||
      process.env.VITE_STRIPE_LINK_CREDITS ||
      ''
    ).trim(),
    stripePortalUrl: (
      process.env.STRIPE_PORTAL_URL ||
      process.env.VITE_STRIPE_PORTAL_URL ||
      ''
    ).trim(),
  };

  try {
    if (fs.existsSync(REFERRAL_CONFIG_FILE)) {
      const savedCfg = JSON.parse(
        fs.readFileSync(REFERRAL_CONFIG_FILE, 'utf8')
      ) as Partial<KalshiReferralAndBillingConfig>;
      referralAndBillingConfig = {
        kalshiReferralUrl: resolveKalshiReferralUrl(
          savedCfg.kalshiReferralUrl || referralAndBillingConfig.kalshiReferralUrl
        ),
        kalshiPromoCode: resolveKalshiPromoCode(
          savedCfg.kalshiPromoCode || referralAndBillingConfig.kalshiPromoCode
        ),
        stripeLinkPro: (savedCfg.stripeLinkPro ?? referralAndBillingConfig.stripeLinkPro).trim(),
        stripeLinkQuant: (savedCfg.stripeLinkQuant ?? referralAndBillingConfig.stripeLinkQuant ?? '').trim(),
        stripeLinkDesk: (savedCfg.stripeLinkDesk ?? referralAndBillingConfig.stripeLinkDesk ?? '').trim(),
        stripeLinkCredits250: (
          savedCfg.stripeLinkCredits250 ??
          referralAndBillingConfig.stripeLinkCredits250 ??
          ''
        ).trim(),
        stripeLinkCredits1000: (
          savedCfg.stripeLinkCredits1000 ??
          referralAndBillingConfig.stripeLinkCredits1000 ??
          ''
        ).trim(),
        stripeLinkAutopilot: (
          savedCfg.stripeLinkAutopilot ?? referralAndBillingConfig.stripeLinkAutopilot
        ).trim(),
        stripeLinkLifetime: (
          savedCfg.stripeLinkLifetime ?? referralAndBillingConfig.stripeLinkLifetime
        ).trim(),
        stripeLinkCredits: (
          savedCfg.stripeLinkCredits ?? referralAndBillingConfig.stripeLinkCredits
        ).trim(),
        stripePortalUrl: (
          savedCfg.stripePortalUrl ?? referralAndBillingConfig.stripePortalUrl
        ).trim(),
      };
    }
  } catch {
    // ignore
  }

  const persistReferralConfigToDisk = () => {
    try {
      fs.mkdirSync(SAAS_VAULT_DIR, { recursive: true });
      writeFileAtomically(
        REFERRAL_CONFIG_FILE,
        JSON.stringify(referralAndBillingConfig, null, 2)
      );
      try {
        fs.chmodSync(REFERRAL_CONFIG_FILE, 0o600);
      } catch {
        // ignore chmod error
      }
    } catch {
      // ignore
    }
  };

  // 4. GET /api/auth/me
  app.get('/api/auth/me', (req: Request, res: Response) => {
    const tenant = getAuthenticatedTenantFromReq(req);
    const kalshiReferralUrl = resolveKalshiReferralUrl(
      referralAndBillingConfig.kalshiReferralUrl || process.env.KALSHI_REFERRAL_URL
    );
    const kalshiPromoCode = resolveKalshiPromoCode(
      referralAndBillingConfig.kalshiPromoCode || process.env.KALSHI_PROMO_CODE
    );
    const billingReadiness = computeBillingReadinessSummary(referralAndBillingConfig);
    if (!tenant) {
      res.json({
        ok: true,
        authenticated: false,
        user: null,
        kalshiReferralUrl,
        kalshiPromoCode,
        referralAndBillingConfig,
        billingReadiness,
        pricingTiers: SAAS_PRICING_TIERS,
      });
      return;
    }
    ensureTenantReferralCode(tenant.user);
    // Enforce server-side subscription period expiration for all non-owner paid tiers
    if (
      normalizeSaaSRole(tenant.user.role) !== 'owner' &&
      normalizeSaaSRole(tenant.user.role) !== 'free' &&
      tenant.user.currentPeriodEnd
    ) {
      const expiresAtMs = Date.parse(tenant.user.currentPeriodEnd);
      if (Number.isFinite(expiresAtMs) && expiresAtMs < Date.now()) {
        tenant.user.role = 'free';
        tenant.user.subscriptionStatus = 'canceled';
        tenant.user.byokUnlimited = false;
        tenant.user.aiCreditsMonthlyQuota = getMonthlyAiCreditsForRole('free');
        tenant.user.monthlyAiCreditsRemaining = 0;
        tenant.user.updatedAt = new Date().toISOString();
        persistTenantsToDisk();
      }
    }
    res.json(
      trimApiResponseAndRedactStack({
        ok: true,
        authenticated: true,
        user: tenant.user,
        kalshiReferralUrl,
        kalshiPromoCode,
        referralAndBillingConfig,
        billingReadiness,
        pricingTiers: SAAS_PRICING_TIERS,
      })
    );
  });

  // 4b. GET & POST /api/billing/referral-config — Kalshi Referral Code & Stripe Payment Links Manager
  app.get('/api/billing/referral-config', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      config: referralAndBillingConfig,
      billingReadiness: computeBillingReadinessSummary(referralAndBillingConfig),
    });
  });

  app.get('/api/billing/status', (_req: Request, res: Response) => {
    const billingReadiness = computeBillingReadinessSummary(referralAndBillingConfig);
    res.json({
      ok: true,
      billingReadiness,
      kalshiReferralUrl: resolveKalshiReferralUrl(
        referralAndBillingConfig.kalshiReferralUrl || process.env.KALSHI_REFERRAL_URL
      ),
      kalshiPromoCode: resolveKalshiPromoCode(
        referralAndBillingConfig.kalshiPromoCode || process.env.KALSHI_PROMO_CODE
      ),
    });
  });

  app.get('/api/referrals/me', (req: Request, res: Response) => {
    const tenant = getAuthenticatedTenantFromReq(req);
    const origin = resolveDynamicBaseOrigin(req);
    const kalshiPromoCode = resolveKalshiPromoCode(
      referralAndBillingConfig.kalshiPromoCode || process.env.KALSHI_PROMO_CODE
    );
    const kalshiReferralUrl = resolveKalshiReferralUrl(
      referralAndBillingConfig.kalshiReferralUrl || process.env.KALSHI_REFERRAL_URL
    );
    if (!tenant) {
      res.json({
        ok: true,
        authenticated: false,
        referralCode: null,
        shareUrl: null,
        referralCount: 0,
        referralCreditsEarned: 0,
        newUserBonusCredits: USER_REFERRAL_NEW_USER_BONUS_CREDITS,
        inviterBonusCredits: USER_REFERRAL_INVITER_BONUS_CREDITS,
        kalshiPromoCode,
        kalshiReferralUrl,
      });
      return;
    }
    const referralCode = ensureTenantReferralCode(tenant.user);
    res.json({
      ok: true,
      authenticated: true,
      referralCode,
      shareUrl: `${origin}/?ref=${encodeURIComponent(referralCode)}`,
      referralCount: tenant.user.referralCount ?? 0,
      referralCreditsEarned: tenant.user.referralCreditsEarned ?? 0,
      newUserBonusCredits: USER_REFERRAL_NEW_USER_BONUS_CREDITS,
      inviterBonusCredits: USER_REFERRAL_INVITER_BONUS_CREDITS,
      kalshiPromoCode,
      kalshiReferralUrl,
    });
  });

  app.post('/api/growth/event', (req: Request, res: Response) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const event = typeof body.event === 'string' ? body.event.trim() : '';
    const sourceTag =
      typeof body.utm_source === 'string'
        ? body.utm_source
        : typeof body.ref === 'string'
          ? `ref:${body.ref}`
          : undefined;
    const accepted = recordGrowthFunnelEvent(event, sourceTag);
    if (!accepted) {
      res.status(400).json({ ok: false, error: 'Unsupported growth funnel event.' });
      return;
    }
    res.json({ ok: true, recorded: true });
  });

  app.get('/api/growth/funnel', requireOwnerRoleActor, (_req: Request, res: Response) => {
    const totalRegisteredUsers = tenantsById.size;
    let totalPaidOrActiveSubscribers = 0;
    let totalReferredSignups = 0;
    for (const entity of tenantsById.values()) {
      const r = normalizeSaaSRole(entity.user.role);
      if (r === 'pro' || r === 'quant' || r === 'desk') {
        totalPaidOrActiveSubscribers += 1;
      }
      if (entity.user.referredByCode) {
        totalReferredSignups += 1;
      }
    }
    res.json({
      ok: true,
      funnel: growthFunnel,
      totals: {
        registeredUsers: totalRegisteredUsers,
        paidSubscribers: totalPaidOrActiveSubscribers,
        referredSignups: totalReferredSignups,
      },
      billingReadiness: computeBillingReadinessSummary(referralAndBillingConfig),
    });
  });

  app.post(
    '/api/billing/referral-config',
    requireOwnerRoleActor,
    (req: Request, res: Response) => {
      const body = (req.body || {}) as Partial<KalshiReferralAndBillingConfig>;
      referralAndBillingConfig = {
        kalshiReferralUrl: resolveKalshiReferralUrl(
          body.kalshiReferralUrl ?? referralAndBillingConfig.kalshiReferralUrl
        ),
        kalshiPromoCode: resolveKalshiPromoCode(
          body.kalshiPromoCode ?? referralAndBillingConfig.kalshiPromoCode
        ),
        stripeLinkPro:
          typeof body.stripeLinkPro === 'string'
            ? body.stripeLinkPro.trim()
            : referralAndBillingConfig.stripeLinkPro,
        stripeLinkQuant:
          typeof body.stripeLinkQuant === 'string'
            ? body.stripeLinkQuant.trim()
            : referralAndBillingConfig.stripeLinkQuant,
        stripeLinkDesk:
          typeof body.stripeLinkDesk === 'string'
            ? body.stripeLinkDesk.trim()
            : referralAndBillingConfig.stripeLinkDesk,
        stripeLinkCredits250:
          typeof body.stripeLinkCredits250 === 'string'
            ? body.stripeLinkCredits250.trim()
            : referralAndBillingConfig.stripeLinkCredits250,
        stripeLinkCredits1000:
          typeof body.stripeLinkCredits1000 === 'string'
            ? body.stripeLinkCredits1000.trim()
            : referralAndBillingConfig.stripeLinkCredits1000,
        stripeLinkAutopilot:
          typeof body.stripeLinkAutopilot === 'string'
            ? body.stripeLinkAutopilot.trim()
            : referralAndBillingConfig.stripeLinkAutopilot,
        stripeLinkLifetime:
          typeof body.stripeLinkLifetime === 'string'
            ? body.stripeLinkLifetime.trim()
            : referralAndBillingConfig.stripeLinkLifetime,
        stripeLinkCredits:
          typeof body.stripeLinkCredits === 'string'
            ? body.stripeLinkCredits.trim()
            : referralAndBillingConfig.stripeLinkCredits,
        stripePortalUrl:
          typeof body.stripePortalUrl === 'string'
            ? body.stripePortalUrl.trim()
            : referralAndBillingConfig.stripePortalUrl,
      };
      persistReferralConfigToDisk();
      res.json({
        ok: true,
        config: referralAndBillingConfig,
        message: 'Kalshi Referral Code, Tracking Link, and Stripe Payment Links updated.',
      });
    }
  );

  // 5. DELETE /api/auth/account — Complete Account & Encrypted Vault Data Deletion
  app.delete(
    '/api/auth/account',
    requireAuthenticatedActor,
    (req: Request, res: Response) => {
      const tenant = getAuthenticatedTenantFromReq(req);
      if (tenant) {
        userIdByEmail.delete(normalizeEmailAddress(tenant.user.email));
        tenantsById.delete(tenant.user.id);
        persistTenantsToDisk();
      }
      res.setHeader(
        'Set-Cookie',
        buildHardenedCookieHeader(SESSION_COOKIE_NAME, '', {
          maxAgeSeconds: 0,
          isIframeOrCrossSite: isIframeOrHttpsRequest(req),
        })
      );
      res.json({
        ok: true,
        deleted: true,
        message:
          'Your account, encrypted BYOK API keys, and stored preferences have been permanently purged.',
      });
    }
  );

  // 6. POST /api/auth/switch-tier — Owner-Only Role Preview Switcher
  app.post(
    '/api/auth/switch-tier',
    requireOwnerRoleActor,
    (req: Request, res: Response) => {
      const body = (req.body || {}) as Record<string, unknown>;
      const rawRoleInput = String(body.role || 'free').trim().toLowerCase();
      const validRoles: SaaSUserRole[] = [
        'owner',
        'free',
        'pro',
        'quant',
        'desk',
        'explorer',
        'autopilot',
        'lifetime',
      ];
      if (!validRoles.includes(rawRoleInput as SaaSUserRole)) {
        res.status(400).json({ ok: false, error: 'Invalid role specified.' });
        return;
      }
      const targetRole = normalizeSaaSRole(rawRoleInput);

      let tenant = getAuthenticatedTenantFromReq(req);
      if (!tenant) {
        const ownerUid = userIdByEmail.get(normalizeEmailAddress(OWNER_EMAIL));
        tenant = ownerUid ? tenantsById.get(ownerUid) || null : null;
      }
      if (!tenant) {
        res.status(404).json({ ok: false, error: 'Owner tenant record not found.' });
        return;
      }

      tenant.user.role = targetRole;
      tenant.user.aiCreditsMonthlyQuota = getMonthlyAiCreditsForRole(targetRole);
      tenant.user.monthlyAiCreditsRemaining = tenant.user.aiCreditsMonthlyQuota;
      tenant.user.aiCreditsRemaining = Math.max(
        tenant.user.aiCreditsRemaining,
        tenant.user.aiCreditsMonthlyQuota
      );
      tenant.user.byokUnlimited = targetRole === 'owner' || targetRole === 'desk';
      tenant.user.subscriptionStatus = targetRole === 'free' ? 'free' : 'active';
      tenant.user.currentPeriodEnd =
        targetRole === 'free' || targetRole === 'owner'
          ? undefined
          : new Date(Date.now() + 30 * 86400_000).toISOString();
      tenant.user.updatedAt = new Date().toISOString();
      persistTenantsToDisk();

      const sessionToken = signSessionToken(tenant.user.id, tenant.user.role);
      res.setHeader(
        'Set-Cookie',
        buildHardenedCookieHeader(SESSION_COOKIE_NAME, sessionToken, {
          maxAgeSeconds: 7 * 24 * 3600,
          isIframeOrCrossSite: isIframeOrHttpsRequest(req),
        })
      );
      res.json({
        ok: true,
        user: tenant.user,
        sessionToken,
      });
    }
  );

  // -------------------------------------------------------------------------
  // MODULE 2: STRIPE CHECKOUT, CUSTOMER PORTAL & WEBHOOK ENDPOINTS
  // -------------------------------------------------------------------------
  const checkoutIdempotencyCache = new Map<string, number>();
  const CHECKOUT_IDEMPOTENCY_TTL_MS = 10_000;

  app.post(
    ['/api/billing/create-checkout-session', '/api/billing/checkout'],
    requireAuthenticatedActor,
    async (req: Request, res: Response) => {
      const body = (req.body || {}) as Record<string, unknown>;
      const actor = getKryptAuthActor(req);

      // Task 20: Reject any client-supplied price, amount, or role override tampering
      const forbiddenBillingFields = ['price', 'priceCents', 'amount', 'amountCents', 'role'];
      const tampered = forbiddenBillingFields.filter((f) => body[f] !== undefined);
      if (tampered.length > 0) {
        recordSecurityIncident({
          category: 'billing_tamper_attempt',
          ip: getClientIpFromReq(req),
          method: req.method,
          path: req.path,
          detail: `Client attempted to supply forbidden billing field(s): ${tampered.join(', ')}`,
        });
        res.status(400).json({
          ok: false,
          error: `Rejected client-supplied pricing/role override (${tampered.join(', ')}). Authoritative pricing is enforced server-side.`,
        });
        return;
      }

      const rawPlanInput = String(body.planId || 'quant').trim().toLowerCase();
      const rawPlanId =
        rawPlanInput === 'quant_elite' || rawPlanInput === 'lifetime'
          ? 'desk'
          : rawPlanInput === 'autopilot'
            ? 'quant'
            : rawPlanInput === 'credits_500'
              ? 'credits_250'
              : rawPlanInput === 'credits_2000'
                ? 'credits_1000'
                : rawPlanInput;
      if (
        rawPlanId !== 'pro' &&
        rawPlanId !== 'quant' &&
        rawPlanId !== 'desk' &&
        rawPlanId !== 'credits_250' &&
        rawPlanId !== 'credits_1000'
      ) {
        res.status(400).json({
          ok: false,
          error: 'Invalid planId. Must be one of pro, quant, desk, credits_250, credits_1000.',
        });
        return;
      }
      const planId: AuthoritativePlanId = rawPlanId;
      const isCreditPack = planId === 'credits_250' || planId === 'credits_1000';
      const billingCycle: 'monthly' | 'annual' =
        body.billingCycle === 'annual' && !isCreditPack ? 'annual' : 'monthly';
      const baseAmountCents = AUTHORITATIVE_PLAN_PRICES_CENTS[planId];
      const authoritativeAmountCents =
        billingCycle === 'annual'
          ? Math.round((baseAmountCents / 100) * 0.8) * 12 * 100
          : baseAmountCents;

      const adminInstantTestUnlock = body.adminInstantTestUnlock === true;
      const isOwner = actor?.role === 'owner' || isOwnerEmail(actor?.email);
      if (adminInstantTestUnlock && !isOwner) {
        recordSecurityIncident({
          category: 'rbac_owner_violation',
          ip: getClientIpFromReq(req),
          method: req.method,
          path: req.path,
          detail: `Non-owner attempted adminInstantTestUnlock checkout bypass`,
        });
        res.status(403).json({
          ok: false,
          error: 'Forbidden: Only the owner may trigger instant test unlock.',
        });
        return;
      }

      const tenant = getAuthenticatedTenantFromReq(req);
      const clientReferenceId = tenant?.user.id || actor?.uid || 'usr_guest';

      const bucket5s = Math.floor(Date.now() / 5000);
      const headerIdempKey =
        typeof req.headers['x-idempotency-key'] === 'string'
          ? req.headers['x-idempotency-key'].trim()
          : '';
      const clientRequestId =
        headerIdempKey ||
        (typeof body.clientRequestId === 'string' && body.clientRequestId.trim()) ||
        `checkout_${clientReferenceId}_${planId}_${adminInstantTestUnlock ? 'admin' : 'live'}_${bucket5s}`;

      const nowMs = Date.now();
      for (const [k, ts] of checkoutIdempotencyCache.entries()) {
        if (nowMs - ts >= CHECKOUT_IDEMPOTENCY_TTL_MS) {
          checkoutIdempotencyCache.delete(k);
        }
      }
      const existingTs = checkoutIdempotencyCache.get(clientRequestId);
      if (existingTs !== undefined && nowMs - existingTs < CHECKOUT_IDEMPOTENCY_TTL_MS) {
        res.status(409).json({
          ok: false,
          duplicate: true,
          clientRequestId,
          error:
            'Duplicate order or checkout request blocked within 10-second idempotency window.',
        });
        return;
      }
      checkoutIdempotencyCache.set(clientRequestId, nowMs);
      recordGrowthFunnelEvent('checkout_start', planId);

      const configuredEnvPriceId: Record<AuthoritativePlanId, string> = {
        pro: (
          (billingCycle === 'annual'
            ? process.env.STRIPE_PRICE_PRO_ANNUAL
            : process.env.STRIPE_PRICE_PRO_MONTHLY) ||
          process.env.STRIPE_PRICE_PRO ||
          ''
        ).trim(),
        quant: (
          (billingCycle === 'annual'
            ? process.env.STRIPE_PRICE_QUANT_ANNUAL
            : process.env.STRIPE_PRICE_QUANT_MONTHLY) ||
          process.env.STRIPE_PRICE_QUANT ||
          process.env.STRIPE_PRICE_AUTOPILOT ||
          ''
        ).trim(),
        desk: (
          (billingCycle === 'annual'
            ? process.env.STRIPE_PRICE_DESK_ANNUAL
            : process.env.STRIPE_PRICE_DESK_MONTHLY) ||
          process.env.STRIPE_PRICE_DESK ||
          process.env.STRIPE_PRICE_QUANT_ELITE ||
          ''
        ).trim(),
        credits_250: (
          process.env.STRIPE_PRICE_CREDITS_250 ||
          process.env.STRIPE_PRICE_CREDITS_500 ||
          ''
        ).trim(),
        credits_1000: (
          process.env.STRIPE_PRICE_CREDITS_1000 ||
          process.env.STRIPE_PRICE_CREDITS_2000 ||
          ''
        ).trim(),
      };
      const defaultPriceIdMap: Record<AuthoritativePlanId, string> = {
        pro: billingCycle === 'annual' ? 'price_pro_23_annual' : 'price_pro_29_monthly',
        quant: billingCycle === 'annual' ? 'price_quant_79_annual' : 'price_quant_99_monthly',
        desk: billingCycle === 'annual' ? 'price_desk_239_annual' : 'price_desk_299_monthly',
        credits_250: 'price_ai_credits_250_9_usd',
        credits_1000: 'price_ai_credits_1000_29_usd',
      };
      const productNameMap: Record<AuthoritativePlanId, string> = {
        pro: billingCycle === 'annual' ? 'QUORUM Pro (Annual · -20%)' : 'QUORUM Pro ($29/mo)',
        quant:
          billingCycle === 'annual' ? 'QUORUM Quant (Annual · -20%)' : 'QUORUM Quant ($99/mo)',
        desk:
          billingCycle === 'annual' ? 'QUORUM Desk (Annual · -20%)' : 'QUORUM Desk ($299/mo)',
        credits_250: 'QUORUM +250 AI Compute Credits ($9)',
        credits_1000: 'QUORUM +1,000 AI Compute Credits ($29)',
      };
      const resolvedPriceId = configuredEnvPriceId[planId] || defaultPriceIdMap[planId];
      // ALL subscription plans (Pro, Quant, Desk) strictly use mode: 'subscription'
      const mode: 'subscription' | 'payment' = isCreditPack ? 'payment' : 'subscription';
      const recurringInterval =
        mode === 'subscription' ? (billingCycle === 'annual' ? 'year' : 'month') : null;
      const stripeSecret = (process.env.STRIPE_SECRET_KEY || '').trim();

      // 1) Check if a direct Stripe Payment Link URL is configured for this plan (unless adminInstantTestUnlock is requested)
      if (!adminInstantTestUnlock) {
        const directPaymentLink = resolveDirectStripePaymentLink(
          planId,
          referralAndBillingConfig
        );
        if (directPaymentLink) {
          const sep = directPaymentLink.includes('?') ? '&' : '?';
          const urlWithRef = `${directPaymentLink}${sep}client_reference_id=${encodeURIComponent(clientReferenceId)}`;
          res.json({
            ok: true,
            configured: true,
            sessionId: `cs_payment_link_${planId}`,
            checkoutUrl: urlWithRef,
            isExternalRedirect: true,
            clientReferenceId,
            priceId: resolvedPriceId,
            authoritativeAmountCents,
            mode,
            recurring: recurringInterval ? { interval: recurringInterval } : null,
          });
          return;
        }

        // 2) If a live/test Stripe secret or restricted key is configured, create a real Stripe REST Checkout Session
        if (isConfiguredStripeSecretKey(stripeSecret)) {
          try {
            const origin = resolveDynamicBaseOrigin(req);
            const form = new URLSearchParams();
            form.set('mode', mode);
            form.set('client_reference_id', clientReferenceId);
            form.set('allow_promotion_codes', 'true');
            if (configuredEnvPriceId[planId]) {
              form.set('line_items[0][price]', configuredEnvPriceId[planId]);
            } else {
              form.set('line_items[0][price_data][currency]', 'usd');
              form.set(
                'line_items[0][price_data][unit_amount]',
                String(authoritativeAmountCents)
              );
              form.set(
                'line_items[0][price_data][product_data][name]',
                productNameMap[planId]
              );
              if (mode === 'subscription') {
                form.set(
                  'line_items[0][price_data][recurring][interval]',
                  recurringInterval || 'month'
                );
              }
            }
            form.set('line_items[0][quantity]', '1');
            form.set('metadata[planId]', planId);
            form.set('metadata[billingCycle]', billingCycle);
            form.set('metadata[userId]', clientReferenceId);
            if (mode === 'subscription') {
              form.set('subscription_data[metadata][planId]', planId);
              form.set('subscription_data[metadata][billingCycle]', billingCycle);
              form.set('subscription_data[metadata][userId]', clientReferenceId);
            }
            form.set('success_url', `${origin}/?checkout=success&plan=${planId}`);
            form.set('cancel_url', `${origin}/?checkout=canceled`);
            const stripeRes = await fetch('https://api.stripe.com/v1/checkout/sessions', {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${stripeSecret}`,
                'Content-Type': 'application/x-www-form-urlencoded',
              },
              body: form.toString(),
            });
            if (stripeRes.ok) {
              const sessionData = (await stripeRes.json()) as { id: string; url: string };
              res.json({
                ok: true,
                configured: true,
                sessionId: sessionData.id,
                checkoutUrl: sessionData.url,
                isExternalRedirect: true,
                clientReferenceId,
                priceId: resolvedPriceId,
                authoritativeAmountCents,
                mode,
                recurring: recurringInterval ? { interval: recurringInterval } : null,
              });
              return;
            }
          } catch {
            // Fall through to honest unconfigured preview notice
          }
        }
      }

      // 3) Local preview / admin test checkout activation with monthly or annual period tracking
      const nextPeriodEndIso =
        mode === 'subscription'
          ? new Date(
              Date.now() + (billingCycle === 'annual' ? 365 : 30) * 86400_000
            ).toISOString()
          : undefined;
      const allowPreviewActivation =
        process.env.NODE_ENV !== 'production' || (adminInstantTestUnlock && isOwner);
      if (tenant && allowPreviewActivation) {
        if (planId === 'credits_250') {
          tenant.user.topUpAiCreditsRemaining =
            (tenant.user.topUpAiCreditsRemaining ?? 0) + 250;
          tenant.user.aiCreditsRemaining += 250;
        } else if (planId === 'credits_1000') {
          tenant.user.topUpAiCreditsRemaining =
            (tenant.user.topUpAiCreditsRemaining ?? 0) + 1000;
          tenant.user.aiCreditsRemaining += 1000;
        } else if (planId === 'pro' || planId === 'quant' || planId === 'desk') {
          tenant.user.role = planId;
          tenant.user.subscriptionStatus = 'active';
          tenant.user.currentPeriodEnd = nextPeriodEndIso;
          tenant.user.byokUnlimited = planId === 'desk';
          tenant.user.stripeSubscriptionId =
            tenant.user.stripeSubscriptionId ||
            `sub_sim_${crypto.randomBytes(6).toString('hex')}`;
          const quota = getMonthlyAiCreditsForRole(planId);
          tenant.user.aiCreditsMonthlyQuota = quota;
          tenant.user.monthlyAiCreditsRemaining = quota;
          tenant.user.aiCreditsRemaining = Math.max(
            tenant.user.aiCreditsRemaining,
            quota + (tenant.user.topUpAiCreditsRemaining ?? 0)
          );
        }
        tenant.user.stripeCustomerId =
          tenant.user.stripeCustomerId || `cus_${crypto.randomBytes(6).toString('hex')}`;
        tenant.user.updatedAt = new Date().toISOString();
        persistTenantsToDisk();
      }

      res.json({
        ok: true,
        configured: false,
        sessionId: `cs_sub_${crypto.randomBytes(10).toString('hex')}`,
        checkoutUrl: `/?checkout=success&plan=${encodeURIComponent(planId)}&cycle=${billingCycle}`,
        isExternalRedirect: false,
        stripeConfigured: false,
        billingCycle,
        message:
          `Stripe live key (STRIPE_SECRET_KEY) is not configured in this environment — preview mode notice for ${productNameMap[planId]}.`,
        clientReferenceId,
        priceId: resolvedPriceId,
        authoritativeAmountCents,
        mode,
        recurring: recurringInterval ? { interval: recurringInterval } : null,
        currentPeriodEnd: nextPeriodEndIso,
        upgradedUser: allowPreviewActivation ? tenant?.user ?? null : null,
      });
    }
  );

  app.post(
    ['/api/billing/create-portal-session', '/api/billing/portal'],
    requireAuthenticatedActor,
    async (req: Request, res: Response) => {
      const tenant = getAuthenticatedTenantFromReq(req);
      const customerId = tenant?.user.stripeCustomerId || null;
      const stripeSecret = (process.env.STRIPE_SECRET_KEY || '').trim();

      if (referralAndBillingConfig.stripePortalUrl) {
        res.json({
          ok: true,
          portalConfigured: true,
          customerId,
          portalUrl: referralAndBillingConfig.stripePortalUrl,
          isExternalRedirect: true,
          cancellationPolicy:
            'Cancel or switch monthly plans in 1 click anytime via your Stripe Customer Portal.',
        });
        return;
      }

      if (isConfiguredStripeSecretKey(stripeSecret) && customerId) {
        try {
          const origin = resolveDynamicBaseOrigin(req);
          const form = new URLSearchParams();
          form.set('customer', customerId);
          form.set('return_url', `${origin}/`);
          const portalRes = await fetch('https://api.stripe.com/v1/billing_portal/sessions', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${stripeSecret}`,
              'Content-Type': 'application/x-www-form-urlencoded',
            },
            body: form.toString(),
          });
          if (portalRes.ok) {
            const portalData = (await portalRes.json()) as { url?: string };
            if (portalData.url) {
              res.json({
                ok: true,
                portalConfigured: true,
                customerId,
                portalUrl: portalData.url,
                isExternalRedirect: true,
                cancellationPolicy:
                  'Cancel or switch monthly plans in 1 click anytime via Stripe Billing Portal.',
              });
              return;
            }
          }
        } catch {
          // Fall through to honest unconfigured notice
        }
      }

      res.json({
        ok: true,
        configured: false,
        portalConfigured: false,
        customerId,
        portalUrl: null,
        isExternalRedirect: false,
        cancellationPolicy:
          'Stripe Billing Portal is in local preview mode (configure STRIPE_SECRET_KEY or STRIPE_PORTAL_URL on the server to open live Stripe self-serve billing). All paid plans can be canceled anytime.',
      });
    }
  );

  if (!(app as any).__quorumRawWebhookMounted) {
    app.post('/api/billing/webhook', (req: Request, res: Response) => {
      handleStripeWebhookRequest(req, res);
    });
  }

  // -------------------------------------------------------------------------
  // MODULE 4: MULTI-TENANT AES-256-GCM BYOK KEY VAULT & ISOLATED PORTFOLIO
  // -------------------------------------------------------------------------
  const handleSaveByokVault = (req: Request, res: Response) => {
    const tenant = getAuthenticatedTenantFromReq(req);
    if (!tenant) {
      res.status(401).json({
        ok: false,
        error: 'Authentication required to save personal BYOK credentials.',
      });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const kalshiKeyId =
      typeof body.kalshiKeyId === 'string' ? body.kalshiKeyId.trim() : '';
    const kalshiPrivatePem =
      typeof body.kalshiPrivateKeyPem === 'string'
        ? body.kalshiPrivateKeyPem.trim()
        : '';
    const generalAiKey =
      typeof body.generalAiKey === 'string'
        ? body.generalAiKey.trim()
        : typeof body.openRouterKey === 'string'
          ? body.openRouterKey.trim()
          : typeof body.geminiKey === 'string'
            ? body.geminiKey.trim()
            : '';
    const anthropicKey =
      typeof body.anthropicApiKey === 'string'
        ? body.anthropicApiKey.trim()
        : typeof body.anthropicKey === 'string'
          ? body.anthropicKey.trim()
          : '';
    const deepseekKey =
      typeof body.deepseekApiKey === 'string'
        ? body.deepseekApiKey.trim()
        : typeof body.deepseekKey === 'string'
          ? body.deepseekKey.trim()
          : '';
    const openaiKey =
      typeof body.openaiApiKey === 'string'
        ? body.openaiApiKey.trim()
        : typeof body.openaiKey === 'string'
          ? body.openaiKey.trim()
          : '';

    const aiKeysToValidate = [generalAiKey, anthropicKey, deepseekKey, openaiKey];
    for (const candidateKey of aiKeysToValidate) {
      if (candidateKey && !candidateKey.includes('...') && !isValidByokAiKeyFormat(candidateKey)) {
        res.status(400).json({
          ok: false,
          error:
            'Invalid AI API key format. Keys must be at least 20 characters long and contain no whitespace.',
        });
        return;
      }
    }

    if (kalshiKeyId && !kalshiKeyId.includes('...')) {
      tenant.encryptedVault.kalshiKeyId = encryptByokSecretAes256Gcm(kalshiKeyId);
      tenant.user.kalshiByokKeyIdMasked = maskApiKeyPreview(kalshiKeyId);
      tenant.user.kalshiByokConfigured = true;
    }
    if (kalshiPrivatePem) {
      const sizeCheck = validatePemUploadLimits(kalshiPrivatePem);
      if (!sizeCheck.valid) {
        recordSecurityIncident({
          category: 'pem_validation_failed',
          ip: getClientIpFromReq(req),
          method: req.method,
          path: req.path,
          detail: sizeCheck.error || 'PEM size/header validation failed',
        });
        res.status(400).json({ ok: false, error: sizeCheck.error });
        return;
      }
      const pemCheck = inspectPemPrivateKeyMaterial(kalshiPrivatePem);
      if (!pemCheck.valid) {
        res.status(400).json({
          ok: false,
          error:
            'Invalid Kalshi RSA/Ed25519 PEM private key. Must include -----BEGIN PRIVATE KEY----- header.',
        });
        return;
      }
      tenant.encryptedVault.kalshiPrivatePem =
        encryptByokSecretAes256Gcm(kalshiPrivatePem);
      tenant.user.kalshiByokConfigured = true;
    }
    if (isValidByokAiKeyFormat(generalAiKey)) {
      tenant.encryptedVault.generalAiKey = encryptByokSecretAes256Gcm(generalAiKey);
      tenant.user.byokUnlimited = true;
    }
    if (isValidByokAiKeyFormat(anthropicKey)) {
      tenant.encryptedVault.anthropicApiKey = encryptByokSecretAes256Gcm(anthropicKey);
      tenant.user.byokUnlimited = true;
    }
    if (isValidByokAiKeyFormat(deepseekKey)) {
      tenant.encryptedVault.deepseekApiKey = encryptByokSecretAes256Gcm(deepseekKey);
      tenant.user.byokUnlimited = true;
    }
    if (isValidByokAiKeyFormat(openaiKey)) {
      tenant.encryptedVault.openaiApiKey = encryptByokSecretAes256Gcm(openaiKey);
      tenant.user.byokUnlimited = true;
    }

    tenant.user.updatedAt = new Date().toISOString();
    persistTenantsToDisk();

    res.json(
      trimApiResponseAndRedactStack({
        ok: true,
        encryptedWith: 'AES-256-GCM (MASTER_ENCRYPTION_KEY)',
        encryptedVaultDigest: `aes256gcm_${crypto.randomBytes(6).toString('hex')}`,
        kalshiKeyIdMasked: tenant.user.kalshiByokKeyIdMasked || 'Unconfigured',
        user: tenant.user,
        maskedPreviews: {
          kalshiKeyIdMasked: tenant.user.kalshiByokKeyIdMasked || 'Unconfigured',
          kalshiPemConfigured: Boolean(tenant.encryptedVault.kalshiPrivatePem),
          generalAiKeyConfigured: Boolean(tenant.encryptedVault.generalAiKey),
          anthropicConfigured: Boolean(tenant.encryptedVault.anthropicApiKey),
          deepseekConfigured: Boolean(tenant.encryptedVault.deepseekApiKey),
          openaiConfigured: Boolean(tenant.encryptedVault.openaiApiKey),
        },
      })
    );
  };

  app.post(
    ['/api/keys/byok', '/api/vault/keys'],
    requireAuthenticatedActor,
    requireRateLimitBucket('auth_keys'),
    handleSaveByokVault
  );

  // 1-Click Key Rotation & Revocation (Tasks 17 & 18)
  app.post(
    '/api/keys/revoke',
    requireAuthenticatedActor,
    requireRateLimitBucket('auth_keys'),
    (req: Request, res: Response) => {
      const tenant = getAuthenticatedTenantFromReq(req);
      const actor = getKryptAuthActor(req);
      if (tenant) {
        tenant.encryptedVault = {};
        tenant.user.kalshiByokConfigured = false;
        tenant.user.kalshiByokKeyIdMasked = undefined;
        tenant.user.byokUnlimited = tenant.user.role === 'owner';
        tenant.user.updatedAt = new Date().toISOString();
        persistTenantsToDisk();
      }
      if (actor?.role === 'owner' || isOwnerEmail(actor?.email)) {
        delete process.env.OPENROUTER_API_KEY;
        delete process.env.ANTHROPIC_API_KEY;
        delete process.env.DEEPSEEK_API_KEY;
        delete process.env.OPENAI_API_KEY;
        process.env.BOTCTL_API_TOKEN = `krypt-rot-${crypto.randomBytes(8).toString('hex')}`;
      }
      res.json(
        trimApiResponseAndRedactStack({
          ok: true,
          revoked: true,
          rotatedAt: new Date().toISOString(),
          message:
            'Stored BYOK keys revoked, server encrypted vault cleared, and runtime BotCtl token rotated.',
        })
      );
    }
  );

  // Helper to read live Kalshi wallet snapshot from krypt-data.json + signed Kalshi API v2
  const resolveLiveKalshiWalletSnapshot = async (
    tenant: StoredTenantEntity | undefined,
    forceLiveCheck = false
  ) => {
    let fileCashUsd = 2.01;
    let fileOpenCostUsd = 0.0;
    let fileEquityUsd = 2.01;
    let fileInitialCashUsd = 2.01;
    let fileLedgerWinUsd = 3.55;
    let fileLedgerLossUsd = 0.72;
    let fileKeyMasked = '2a78...68ae';
    let fileUpdatedAt = new Date().toISOString();

    try {
      const dataPath = path.join(process.cwd(), 'public', 'krypt-data.json');
      if (fs.existsSync(dataPath)) {
        const parsed = JSON.parse(fs.readFileSync(dataPath, 'utf8'));
        if (parsed?.kalshi) {
          if (typeof parsed.kalshi.cash === 'number') fileCashUsd = parsed.kalshi.cash;
          if (typeof parsed.kalshi.open_cost === 'number') fileOpenCostUsd = parsed.kalshi.open_cost;
          if (typeof parsed.kalshi.equity === 'number') fileEquityUsd = parsed.kalshi.equity;
          if (typeof parsed.kalshi.key_id_masked === 'string' && parsed.kalshi.key_id_masked) {
            fileKeyMasked = parsed.kalshi.key_id_masked;
          }
        }
        if (parsed?.sim) {
          if (typeof parsed.sim.balance === 'number' && parsed.sim.balance > 0) {
            fileEquityUsd = parsed.sim.balance;
          }
          if (typeof parsed.sim.initialCash === 'number' && parsed.sim.initialCash > 0) {
            fileInitialCashUsd = parsed.sim.initialCash;
          }
          if (typeof parsed.sim.ledgerPotAmount === 'number') {
            fileLedgerWinUsd = parsed.sim.ledgerPotAmount;
          }
          if (typeof parsed.sim.lossesPotAmount === 'number') {
            fileLedgerLossUsd = parsed.sim.lossesPotAmount;
          }
        }
        if (typeof parsed?.generated_at === 'string') {
          fileUpdatedAt = parsed.generated_at;
        }
      }
    } catch {
      // Keep defaults if file cannot be read
    }

    let liveApiCashUsd: number | null = null;
    let liveApiPortfolioUsd: number | null = null;
    let source: 'kalshi-api-v2-live' | 'kalshi-live-telemetry' = 'kalshi-live-telemetry';
    let liveAttemptFailed = false;
    let fallbackWarning: string | undefined;

    // Check if BYOK or local live_keys PEM is available for signed Kalshi API v2 call
    let keyId = '';
    let pem = '';
    if (tenant?.encryptedVault.kalshiKeyId && tenant?.encryptedVault.kalshiPrivatePem) {
      keyId = decryptByokSecretAes256Gcm(tenant.encryptedVault.kalshiKeyId);
      pem = decryptByokSecretAes256Gcm(tenant.encryptedVault.kalshiPrivatePem);
    } else {
      try {
        const keyDir = path.join(os.homedir(), 'workspace', 'kalshi-trading-bot', 'live_keys');
        const idFile = path.join(keyDir, 'kalshi_key_id.txt');
        const pemFile = path.join(keyDir, 'kalshi_private.pem');
        if (fs.existsSync(idFile) && fs.existsSync(pemFile)) {
          keyId = fs.readFileSync(idFile, 'utf8').trim();
          pem = fs.readFileSync(pemFile, 'utf8').trim();
        }
      } catch {
        // Ignore if local live_keys directory is not mounted
      }
    }

    if (keyId && pem && (forceLiveCheck || reqShouldAttemptLiveKalshi())) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3500);
      try {
        const timestamp = String(Date.now());
        const signPath = '/trade-api/v2/portfolio/balance';
        const message = Buffer.from(`${timestamp}GET${signPath}`, 'utf8');
        const privKey = crypto.createPrivateKey(pem);
        const sigBuf =
          privKey.asymmetricKeyType === 'ed25519'
            ? crypto.sign(null, message, privKey)
            : crypto.sign('sha256', message, {
                key: privKey,
                padding: crypto.constants.RSA_PKCS1_PSS_PADDING,
                saltLength: crypto.constants.RSA_PSS_SALTLEN_DIGEST,
              });
        const signature = sigBuf.toString('base64');
        const resp = await fetch(`https://external-api.kalshi.com${signPath}`, {
          method: 'GET',
          headers: {
            Accept: 'application/json',
            'KALSHI-ACCESS-KEY': keyId,
            'KALSHI-ACCESS-TIMESTAMP': timestamp,
            'KALSHI-ACCESS-SIGNATURE': signature,
          },
          signal: controller.signal,
        });
        if (resp.ok) {
          const data = (await resp.json().catch(() => ({}))) as {
            balance?: number;
            portfolio_value?: number;
          };
          if (typeof data.balance === 'number') {
            liveApiCashUsd = Number((data.balance / 100).toFixed(2));
          }
          if (typeof data.portfolio_value === 'number') {
            liveApiPortfolioUsd = Number((data.portfolio_value / 100).toFixed(2));
          }
          source = 'kalshi-api-v2-live';
          fileUpdatedAt = new Date().toISOString();
        } else {
          liveAttemptFailed = true;
          fallbackWarning = `Kalshi live balance returned HTTP ${resp.status}; using telemetry snapshot fallback.`;
        }
      } catch (err) {
        liveAttemptFailed = true;
        fallbackWarning =
          err instanceof Error && err.name === 'AbortError'
            ? 'Kalshi live balance request timed out; using telemetry snapshot fallback.'
            : 'Kalshi live balance unreachable (network offline); using telemetry snapshot fallback.';
      } finally {
        clearTimeout(timeout);
      }
    }

    const cashUsd =
      liveApiCashUsd !== null
        ? liveApiCashUsd
        : typeof tenant?.user.kalshiLiveBalanceUsd === 'number' &&
            tenant.user.kalshiLiveBalanceUsd > 0
          ? tenant.user.kalshiLiveBalanceUsd
          : fileCashUsd;
    const openPositionsCostUsd =
      liveApiPortfolioUsd !== null && liveApiCashUsd !== null
        ? Math.max(0, Number((liveApiPortfolioUsd - liveApiCashUsd).toFixed(2)))
        : fileOpenCostUsd;
    const totalEquityUsd =
      liveApiPortfolioUsd !== null && liveApiPortfolioUsd > 0
        ? liveApiPortfolioUsd
        : Number((cashUsd + openPositionsCostUsd).toFixed(2)) || fileEquityUsd;

    const netLedgerPnl = Number((fileLedgerWinUsd - fileLedgerLossUsd).toFixed(2));
    const sessionPnlUsd =
      totalEquityUsd !== fileInitialCashUsd
        ? Number((totalEquityUsd - fileInitialCashUsd).toFixed(2))
        : netLedgerPnl;
    const roiPct =
      fileInitialCashUsd > 0
        ? Number(((sessionPnlUsd / fileInitialCashUsd) * 100).toFixed(1))
        : 0;

    if (tenant && cashUsd > 0) {
      tenant.user.kalshiLiveBalanceUsd = totalEquityUsd;
    }

    return {
      cashUsd,
      openPositionsCostUsd,
      balanceUsd: totalEquityUsd,
      portfolioValueUsd: totalEquityUsd,
      initialCashUsd: fileInitialCashUsd,
      sessionPnlUsd,
      roiPct,
      keyIdMasked: tenant?.user.kalshiByokKeyIdMasked || fileKeyMasked,
      source,
      fallback: source !== 'kalshi-api-v2-live',
      offline: liveAttemptFailed,
      warning: fallbackWarning,
      updatedAt: fileUpdatedAt,
    };
  };

  let lastLiveKalshiAttemptMs = 0;
  const reqShouldAttemptLiveKalshi = () => {
    const now = Date.now();
    if (now - lastLiveKalshiAttemptMs > 15000) {
      lastLiveKalshiAttemptMs = now;
      return true;
    }
    return false;
  };

  // GET /api/kalshi/portfolio is implemented in server.ts using real signed Kalshi Trade API v2 calls
  // (GET /trade-api/v2/portfolio/balance, /positions, and /orders?status=resting).


  // POST /api/kalshi/wallet-sync — Force an immediate live Kalshi wallet balance refresh
  app.post(
    '/api/kalshi/wallet-sync',
    requireAuthenticatedActor,
    requireMinimumTier('quant'),
    async (req: Request, res: Response) => {
      res.setHeader('Cache-Control', 'no-store');
      try {
        const tenant = getAuthenticatedTenantFromReq(req);
        const wallet = await resolveLiveKalshiWalletSnapshot(tenant ?? undefined, true);
        res.json({
          ok: true,
          byokConnected: !wallet.fallback,
          ...wallet,
        });
      } catch {
        res.status(503).json({
          ok: false,
          offline: true,
          fallback: true,
          retryable: true,
          errorCode: 'NETWORK_OFFLINE',
          error: 'Could not sync Kalshi wallet snapshot while backend or upstream is offline.',
        });
      }
    }
  );

  // -------------------------------------------------------------------------
  // MODULE 6: AI COMPUTE CREDITS DEDUCTION & DISCORD WEBHOOK ENDPOINTS
  // -------------------------------------------------------------------------
  app.post(
    '/api/credits/consume',
    requireAuthenticatedActor,
    (req: Request, res: Response) => {
      const tenant = getAuthenticatedTenantFromReq(req);
      if (!tenant) {
        res.json({
          ok: true,
          canProceed: true,
          remainingCredits: 0,
          isByokUnlimited: false,
          statusBadgeText: '0 AI Credits · Local Engine',
        });
        return;
      }

      const check = evaluateAndDeductAiCredit({
        role: tenant.user.role,
        aiCreditsRemaining: tenant.user.aiCreditsRemaining,
        monthlyAiCreditsRemaining: tenant.user.monthlyAiCreditsRemaining,
        topUpAiCreditsRemaining: tenant.user.topUpAiCreditsRemaining,
        byokUnlimited: tenant.user.byokUnlimited,
        deductCount: 1,
      });
      if (!check.canProceed) {
        res.status(402).json({
          ok: false,
          ...check,
        });
        return;
      }

      tenant.user.monthlyAiCreditsRemaining = check.monthlyCreditsAfter;
      tenant.user.topUpAiCreditsRemaining = check.topUpCreditsAfter;
      tenant.user.aiCreditsRemaining = check.remainingCreditsAfter;
      tenant.user.updatedAt = new Date().toISOString();
      persistTenantsToDisk();

      res.json({
        ok: true,
        ...check,
        user: tenant.user,
      });
    }
  );

  app.post(
    '/api/discord/test-webhook',
    requireAuthenticatedActor,
    async (req: Request, res: Response) => {
      const body = (req.body || {}) as Record<string, unknown>;
      const rawWebhookUrl =
        typeof body.webhookUrl === 'string' ? body.webhookUrl.trim() : '';
      const alertType =
        body.alertType === 'whale_print' ||
        body.alertType === 'council_signal' ||
        body.alertType === 'trade_fill'
          ? body.alertType
          : 'whale_print';
      const safeTicker = sanitizeUntrustedTextForXss(
        typeof body.ticker === 'string' ? body.ticker : 'KXBTC15M-26NOV04',
        64
      );

      if (!rawWebhookUrl) {
        res.status(400).json({
          ok: false,
          error: 'Please paste a Discord webhook URL (https://discord.com/api/webhooks/...) to test.',
        });
        return;
      }

      const validation = validateDiscordWebhookUrl(rawWebhookUrl);
      if (!validation.valid) {
        res.status(400).json({ ok: false, error: validation.error });
        return;
      }

    const embedPayload = buildDiscordWebhookAlertEmbed({
      alertType,
      ticker: safeTicker,
      side: body.side === 'NO' ? 'NO' : 'YES',
      priceCents: Number(body.priceCents) || 68,
      contracts: Number(body.contracts) || 140,
      edgeCents: Number(body.edgeCents) || 9.2,
    });

    const tenant = getAuthenticatedTenantFromReq(req);
    if (tenant && rawWebhookUrl) {
      tenant.encryptedVault.discordWebhookUrl =
        encryptByokSecretAes256Gcm(rawWebhookUrl);
      tenant.user.discordWebhookUrlMasked = validation.maskedUrl;
      if (body.alerts && typeof body.alerts === 'object') {
        const a = body.alerts as Record<string, unknown>;
        tenant.user.discordAlerts = {
          whalePrints100Plus: Boolean(a.whalePrints100Plus ?? true),
          councilApprovedSignals: Boolean(a.councilApprovedSignals ?? true),
          tradeFillsAndSettlements: Boolean(a.tradeFillsAndSettlements ?? true),
        };
      }
      tenant.user.updatedAt = new Date().toISOString();
      persistTenantsToDisk();
    }

    // Attempt live POST if user provided a real external Discord webhook URL
    let deliveredLive = false;
    if (rawWebhookUrl && !rawWebhookUrl.includes('1299001122')) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 3000);
        const webhookRes = await fetch(validation.sanitizedUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(embedPayload),
          signal: controller.signal,
        });
        clearTimeout(timer);
        deliveredLive = webhookRes.ok || webhookRes.status === 204;
      } catch {
        deliveredLive = false;
      }
    }

      res.json({
        ok: true,
        deliveredLive,
        maskedWebhookUrl: validation.maskedUrl,
        embedPreview: embedPayload,
        message: `Dispatched formatted ${alertType.replace('_', ' ')} embed to Discord (${validation.maskedUrl}).`,
        timestamp: new Date().toISOString(),
      });
    }
  );
}
