export const KALSHI_CERT_WARNING_WINDOW_DAYS = 7;
export const KALSHI_CERT_URGENT_PULSE_THRESHOLD_DAYS = 3;
export const KALSHI_CERT_STORAGE_KEY = 'quorum_kalshi_cert_expiry_v1';
export const DEFAULT_DEMO_CERT_DAYS_REMAINING = 5;

export type KalshiCertExpirySeverity = 'valid' | 'expiring_soon' | 'expired' | 'unset';

export type KalshiCertExpirySource =
  | 'pem_x509'
  | 'rsa_key_no_expiry'
  | 'server_vault'
  | 'operator_schedule'
  | 'default_schedule';

export type PemCertInspectionStatus =
  | 'valid'
  | 'expiring_soon'
  | 'expired'
  | 'rsa_key_no_expiry'
  | 'invalid_certificate'
  | 'none';

export interface PemCertInspectionResult {
  hasCertificateExpiry: boolean;
  status: PemCertInspectionStatus;
  expiresAtIso: string | null;
  validTo: string | null;
  evaluation: KalshiCertExpiryEvaluation;
}

export interface KalshiCertExpiryEvaluation {
  severity: KalshiCertExpirySeverity;
  showWarningBadge: boolean;
  shouldPulseAmberGlow: boolean;
  expiresAtIso: string | null;
  expiresDateLabel: string | null;
  msRemaining: number | null;
  daysRemaining: number | null;
  hoursRemaining: number | null;
  badgeLabel: string;
  detailMessage: string;
}

export interface CertBadgeGlowPulseConfig {
  active: boolean;
  animate: { opacity: number | number[]; scale: number | number[] };
  transition: {
    duration: number;
    repeat?: number;
    ease?: 'easeInOut';
  };
}

/**
 * GPU-composited pulsating amber glow keyframes for the API Keys expiration badge
 * when fewer than 3 days remain. Respects prefers-reduced-motion.
 */
export function buildCertBadgeGlowPulseConfig(
  shouldPulseAmberGlow: boolean,
  prefersReducedMotion: boolean
): CertBadgeGlowPulseConfig {
  if (!shouldPulseAmberGlow) {
    return {
      active: false,
      animate: { opacity: 0, scale: 1 },
      transition: { duration: 0.15 },
    };
  }
  if (prefersReducedMotion) {
    return {
      active: false,
      animate: { opacity: 0.45, scale: 1 },
      transition: { duration: 0.12 },
    };
  }
  return {
    active: true,
    animate: {
      opacity: [0.22, 0.88, 0.22],
      scale: [0.97, 1.07, 0.97],
    },
    transition: {
      duration: 1.75,
      repeat: Infinity,
      ease: 'easeInOut',
    },
  };
}

const MS_PER_SECOND = 1000;
const MS_PER_MINUTE = 60 * MS_PER_SECOND;
const MS_PER_HOUR = 60 * MS_PER_MINUTE;
const MS_PER_DAY = 24 * MS_PER_HOUR;

export interface CertCountdownProgress {
  remainingPct: number;
  elapsedPct: number;
  urgentThresholdPct: number;
  isUrgent: boolean;
  isExpired: boolean;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  liveTimerLabel: string;
  windowSummaryLabel: string;
}

/**
 * Formats remaining milliseconds into a compact tabular countdown string
 * (e.g., "4d 18h 22m" when >= 1d, "14h 08m 42s" when < 1d, or "00h 00m 00s · EXPIRED").
 */
export function formatCertCountdownTimer(msRemaining: number): string {
  if (!Number.isFinite(msRemaining) || msRemaining <= 0) {
    return '00h 00m 00s · EXPIRED';
  }
  const totalSeconds = Math.floor(msRemaining / MS_PER_SECOND);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (days >= 1) {
    return `${days}d ${pad(hours)}h ${pad(minutes)}m ${pad(seconds)}s`;
  }
  return `${pad(hours)}h ${pad(minutes)}m ${pad(seconds)}s`;
}

/**
 * Computes exact countdown progress within the 7-day warning window for the
 * interactive API Keys certificate expiration warning badge progress bar.
 */
export function computeCertCountdownProgress(
  evaluation: KalshiCertExpiryEvaluation,
  nowMs?: number,
  warningWindowDays: number = KALSHI_CERT_WARNING_WINDOW_DAYS
): CertCountdownProgress {
  const windowDays = warningWindowDays > 0 ? warningWindowDays : KALSHI_CERT_WARNING_WINDOW_DAYS;
  const windowMs = windowDays * MS_PER_DAY;
  const urgentThresholdPct = Number(
    Math.min(100, Math.max(0, (KALSHI_CERT_URGENT_PULSE_THRESHOLD_DAYS / windowDays) * 100)).toFixed(1)
  );

  const parsedExpiry = parseCertExpiryDate(evaluation.expiresAtIso);
  const effectiveMsRemaining =
    parsedExpiry && typeof nowMs === 'number' && Number.isFinite(nowMs)
      ? parsedExpiry.getTime() - nowMs
      : evaluation.msRemaining;

  if (effectiveMsRemaining === null || !Number.isFinite(effectiveMsRemaining)) {
    return {
      remainingPct: 0,
      elapsedPct: 100,
      urgentThresholdPct,
      isUrgent: false,
      isExpired: false,
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
      liveTimerLabel: '--',
      windowSummaryLabel: 'No expiry tracked',
    };
  }

  if (effectiveMsRemaining <= 0) {
    return {
      remainingPct: 0,
      elapsedPct: 100,
      urgentThresholdPct,
      isUrgent: false,
      isExpired: true,
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
      liveTimerLabel: formatCertCountdownTimer(0),
      windowSummaryLabel: '0% left · Overdue',
    };
  }

  const clampedRatio = Math.min(1, Math.max(0, effectiveMsRemaining / windowMs));
  const remainingPct = Number((clampedRatio * 100).toFixed(1));
  const elapsedPct = Number((100 - remainingPct).toFixed(1));
  const totalSeconds = Math.floor(effectiveMsRemaining / MS_PER_SECOND);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const isUrgent =
    effectiveMsRemaining < KALSHI_CERT_URGENT_PULSE_THRESHOLD_DAYS * MS_PER_DAY;

  return {
    remainingPct,
    elapsedPct,
    urgentThresholdPct,
    isUrgent,
    isExpired: false,
    days,
    hours,
    minutes,
    seconds,
    liveTimerLabel: formatCertCountdownTimer(effectiveMsRemaining),
    windowSummaryLabel: `${Math.round(remainingPct)}% of ${windowDays}d window left`,
  };
}

const MONTH_ABBR = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

/**
 * Formats a Date as YYYY-MM-DD in UTC for deterministic date-input serialization.
 */
export function formatUtcDateInput(date: Date): string {
  const yyyy = date.getUTCFullYear();
  const mm = String(date.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(date.getUTCDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

/**
 * Formats a Date as a crisp human-readable UTC date string (e.g. "Dec 14, 2026").
 */
export function formatCertExpiryDateLabel(date: Date): string {
  const month = MONTH_ABBR[date.getUTCMonth()] ?? 'UTC';
  return `${month} ${date.getUTCDate()}, ${date.getUTCFullYear()}`;
}

/**
 * Returns an ISO timestamp N days from `baseDate` (at end-of-day UTC for clean day math).
 */
export function addDaysToUtcDateString(days: number, baseDate: Date = new Date()): string {
  const target = new Date(baseDate.getTime() + days * MS_PER_DAY);
  return formatUtcDateInput(target);
}

/**
 * Parses either a date-only string (YYYY-MM-DD, interpreted as 23:59:59.999Z)
 * or a full ISO-8601 / RFC date string into a valid Date, or null if invalid.
 */
export function parseCertExpiryDate(input: string | Date | null | undefined): Date | null {
  if (!input) return null;
  if (input instanceof Date) {
    return Number.isNaN(input.getTime()) ? null : input;
  }
  const trimmed = String(input).trim();
  if (!trimmed) return null;

  const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (dateOnlyMatch) {
    const year = Number(dateOnlyMatch[1]);
    const month = Number(dateOnlyMatch[2]);
    const day = Number(dateOnlyMatch[3]);
    const dt = new Date(Date.UTC(year, month - 1, day, 23, 59, 59, 999));
    if (
      dt.getUTCFullYear() !== year ||
      dt.getUTCMonth() !== month - 1 ||
      dt.getUTCDate() !== day
    ) {
      return null;
    }
    return dt;
  }

  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/**
 * Evaluates whether a Kalshi RSA-PSS private key certificate is expired,
 * within the 7-day pre-expiration warning window, valid, or unset.
 */
export function evaluateKalshiCertExpiry(params: {
  expiresAt: string | Date | null | undefined;
  now?: Date;
  warningWindowDays?: number;
}): KalshiCertExpiryEvaluation {
  const warningWindowDays =
    typeof params.warningWindowDays === 'number' && params.warningWindowDays > 0
      ? params.warningWindowDays
      : KALSHI_CERT_WARNING_WINDOW_DAYS;
  const now = params.now ?? new Date();
  const parsedExpiry = parseCertExpiryDate(params.expiresAt);

  if (!parsedExpiry) {
    return {
      severity: 'unset',
      showWarningBadge: false,
      shouldPulseAmberGlow: false,
      expiresAtIso: null,
      expiresDateLabel: null,
      msRemaining: null,
      daysRemaining: null,
      hoursRemaining: null,
      badgeLabel: 'No expiry tracked',
      detailMessage:
        'Set a Kalshi RSA-PSS key certificate expiration date or paste a PEM with an X.509 certificate block to enable 7-day rotation alerts.',
    };
  }

  const msRemaining = parsedExpiry.getTime() - now.getTime();
  const expiresAtIso = parsedExpiry.toISOString();
  const expiresDateLabel = formatCertExpiryDateLabel(parsedExpiry);
  const warningWindowMs = warningWindowDays * MS_PER_DAY;
  const urgentPulseWindowMs = KALSHI_CERT_URGENT_PULSE_THRESHOLD_DAYS * MS_PER_DAY;

  if (msRemaining <= 0) {
    const daysOverdue = Math.floor(Math.abs(msRemaining) / MS_PER_DAY);
    const badgeLabel =
      daysOverdue >= 1
        ? `RSA-PSS Cert Expired ${daysOverdue}d ago`
        : 'RSA-PSS Cert Expired';
    return {
      severity: 'expired',
      showWarningBadge: true,
      shouldPulseAmberGlow: false,
      expiresAtIso,
      expiresDateLabel,
      msRemaining,
      daysRemaining: -daysOverdue,
      hoursRemaining: Math.floor(msRemaining / MS_PER_HOUR),
      badgeLabel,
      detailMessage: `Expired on ${expiresDateLabel}. Generate and upload a new RSA-PSS keypair at Kalshi.com → Account Settings → API Keys immediately.`,
    };
  }

  const hoursRemaining = Math.max(1, Math.ceil(msRemaining / MS_PER_HOUR));
  const daysRemaining = Math.max(1, Math.ceil(msRemaining / MS_PER_DAY));

  if (msRemaining <= warningWindowMs) {
    const countdownText =
      msRemaining < MS_PER_DAY ? `${hoursRemaining}h` : `${daysRemaining}d`;
    const badgeLabel = `RSA-PSS Cert Expires in ${countdownText}`;
    const shouldPulseAmberGlow = msRemaining < urgentPulseWindowMs;
    return {
      severity: 'expiring_soon',
      showWarningBadge: true,
      shouldPulseAmberGlow,
      expiresAtIso,
      expiresDateLabel,
      msRemaining,
      daysRemaining,
      hoursRemaining,
      badgeLabel,
      detailMessage: `Expires ${expiresDateLabel} (${countdownText} remaining). Rotate your Kalshi RSA-PSS keypair before expiration to avoid signing interruptions.`,
    };
  }

  return {
    severity: 'valid',
    showWarningBadge: false,
    shouldPulseAmberGlow: false,
    expiresAtIso,
    expiresDateLabel,
    msRemaining,
    daysRemaining,
    hoursRemaining,
    badgeLabel: `RSA-PSS Cert Valid (${daysRemaining}d left)`,
    detailMessage: `Valid through ${expiresDateLabel} (${daysRemaining} days remaining). 7-day rotation alert armed.`,
  };
}

// ============================================================================
// Pure Browser & Node-Safe ASN.1 DER X.509 `notAfter` Extractor
// ============================================================================

function decodeBase64ToBytes(b64: string): Uint8Array | null {
  try {
    const clean = b64.replace(/[^A-Za-z0-9+/=]/g, '');
    if (!clean) return null;
    if (typeof atob === 'function') {
      const bin = atob(clean);
      const out = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i += 1) {
        out[i] = bin.charCodeAt(i);
      }
      return out;
    }
    if (typeof Buffer !== 'undefined') {
      return new Uint8Array(Buffer.from(clean, 'base64'));
    }
    return null;
  } catch {
    return null;
  }
}

interface DerTlv {
  tag: number;
  headerLen: number;
  contentLen: number;
  contentOffset: number;
  nextOffset: number;
}

function readDerTlv(bytes: Uint8Array, offset: number): DerTlv | null {
  if (offset < 0 || offset + 2 > bytes.length) return null;
  const tag = bytes[offset];
  const lenByte = bytes[offset + 1];
  let contentLen = 0;
  let headerLen = 2;

  if ((lenByte & 0x80) === 0) {
    contentLen = lenByte;
  } else {
    const numOctets = lenByte & 0x7f;
    if (numOctets === 0 || numOctets > 4 || offset + 2 + numOctets > bytes.length) {
      return null;
    }
    for (let i = 0; i < numOctets; i += 1) {
      contentLen = (contentLen << 8) | bytes[offset + 2 + i];
    }
    headerLen = 2 + numOctets;
  }

  const contentOffset = offset + headerLen;
  const nextOffset = contentOffset + contentLen;
  if (nextOffset > bytes.length) return null;

  return { tag, headerLen, contentLen, contentOffset, nextOffset };
}

function parseAsn1Time(tag: number, bytes: Uint8Array, offset: number, len: number): Date | null {
  let str = '';
  for (let i = 0; i < len; i += 1) {
    str += String.fromCharCode(bytes[offset + i]);
  }
  if (tag === 0x17) {
    // UTCTime: YYMMDDHHMMSSZ (RFC 5280: >= 50 -> 19xx, < 50 -> 20xx)
    const m = /^(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})?Z$/.exec(str);
    if (!m) return null;
    const yy = Number(m[1]);
    const year = yy >= 50 ? 1900 + yy : 2000 + yy;
    const month = Number(m[2]);
    const day = Number(m[3]);
    if (month < 1 || month > 12 || day < 1 || day > 31) return null;
    const dt = new Date(
      Date.UTC(year, month - 1, day, Number(m[4]), Number(m[5]), Number(m[6] || 0))
    );
    return Number.isNaN(dt.getTime()) ? null : dt;
  }
  if (tag === 0x18) {
    // GeneralizedTime: YYYYMMDDHHMMSSZ
    const m = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})?Z$/.exec(str);
    if (!m) return null;
    const year = Number(m[1]);
    const month = Number(m[2]);
    const day = Number(m[3]);
    if (month < 1 || month > 12 || day < 1 || day > 31) return null;
    const dt = new Date(
      Date.UTC(year, month - 1, day, Number(m[4]), Number(m[5]), Number(m[6] || 0))
    );
    return Number.isNaN(dt.getTime()) ? null : dt;
  }
  return null;
}

function extractX509NotAfterFromDer(bytes: Uint8Array): Date | null {
  try {
    // Certificate ::= SEQUENCE { tbsCertificate, signatureAlgorithm, signatureValue }
    const certSeq = readDerTlv(bytes, 0);
    if (!certSeq || certSeq.tag !== 0x30) return null;

    // TBSCertificate ::= SEQUENCE { [0] version OPTIONAL, serialNumber, signature, issuer, validity, ... }
    const tbsSeq = readDerTlv(bytes, certSeq.contentOffset);
    if (!tbsSeq || tbsSeq.tag !== 0x30) return null;

    let cursor = tbsSeq.contentOffset;
    const firstField = readDerTlv(bytes, cursor);
    if (!firstField) return null;

    // Optional [0] EXPLICIT version (tag 0xA0)
    if (firstField.tag === 0xa0) {
      cursor = firstField.nextOffset;
    }

    // Skip serialNumber, signature, issuer (3 fields)
    for (let i = 0; i < 3; i += 1) {
      const field = readDerTlv(bytes, cursor);
      if (!field) return null;
      cursor = field.nextOffset;
    }

    // Validity ::= SEQUENCE { notBefore Time, notAfter Time }
    const validitySeq = readDerTlv(bytes, cursor);
    if (!validitySeq || validitySeq.tag !== 0x30) return null;

    const notBefore = readDerTlv(bytes, validitySeq.contentOffset);
    if (!notBefore) return null;
    const notAfter = readDerTlv(bytes, notBefore.nextOffset);
    if (!notAfter) return null;

    const parsed = parseAsn1Time(notAfter.tag, bytes, notAfter.contentOffset, notAfter.contentLen);
    return parsed && !Number.isNaN(parsed.getTime()) ? parsed : null;
  } catch {
    return null;
  }
}

const X509_CERT_PEM_BLOCK_RE =
  /-----BEGIN CERTIFICATE-----([\s\S]+?)-----END CERTIFICATE-----/;
const RSA_PRIVATE_KEY_PEM_BLOCK_RE =
  /-----BEGIN (?:RSA |ENCRYPTED )?PRIVATE KEY-----[\s\S]+?-----END (?:RSA |ENCRYPTED )?PRIVATE KEY-----/;

/**
 * Returns true strictly when raw PEM text contains an explicit X.509 certificate block.
 */
export function hasX509CertificatePemBlock(rawPem: string | null | undefined): boolean {
  return typeof rawPem === 'string' && X509_CERT_PEM_BLOCK_RE.test(rawPem);
}

/**
 * Safely inspects a PEM string for an X.509 certificate expiration (`validTo` / `notAfter`).
 * Explicitly checks for a `-----BEGIN CERTIFICATE-----` block BEFORE attempting to read
 * `validTo`. Standard Kalshi PKCS#1 (`BEGIN RSA PRIVATE KEY`) and PKCS#8 (`BEGIN PRIVATE KEY`)
 * files contain no X.509 expiry and return `{ hasCertificateExpiry: false, status: 'rsa_key_no_expiry' }`
 * cleanly without throwing, producing `Invalid Date`, or triggering false warning badges.
 */
export function inspectPemCertificateExpiry(
  rawPem: string | null | undefined,
  options?: { now?: Date; warningWindowDays?: number }
): PemCertInspectionResult {
  const now = options?.now ?? new Date();
  const warningWindowDays = options?.warningWindowDays ?? KALSHI_CERT_WARNING_WINDOW_DAYS;
  const unsetEvaluation = evaluateKalshiCertExpiry({
    expiresAt: null,
    now,
    warningWindowDays,
  });

  if (typeof rawPem !== 'string' || !rawPem.trim()) {
    return {
      hasCertificateExpiry: false,
      status: 'none',
      expiresAtIso: null,
      validTo: null,
      evaluation: unsetEvaluation,
    };
  }

  // 1. Explicitly check for an X.509 CERTIFICATE PEM block before attempting validTo extraction
  const certMatch = X509_CERT_PEM_BLOCK_RE.exec(rawPem);
  if (certMatch && certMatch[1]) {
    const der = decodeBase64ToBytes(certMatch[1]);
    const notAfter = der ? extractX509NotAfterFromDer(der) : null;
    if (!notAfter || Number.isNaN(notAfter.getTime())) {
      return {
        hasCertificateExpiry: false,
        status: 'invalid_certificate',
        expiresAtIso: null,
        validTo: null,
        evaluation: unsetEvaluation,
      };
    }
    const validToIso = notAfter.toISOString();
    const evaluation = evaluateKalshiCertExpiry({
      expiresAt: validToIso,
      now,
      warningWindowDays,
    });
    const status: PemCertInspectionStatus =
      evaluation.severity === 'expired'
        ? 'expired'
        : evaluation.severity === 'expiring_soon'
          ? 'expiring_soon'
          : 'valid';
    return {
      hasCertificateExpiry: true,
      status,
      expiresAtIso: validToIso,
      validTo: validToIso,
      evaluation,
    };
  }

  // 2. Standard Kalshi PKCS#1 / PKCS#8 RSA private keys contain no X.509 certificate expiry
  if (RSA_PRIVATE_KEY_PEM_BLOCK_RE.test(rawPem)) {
    return {
      hasCertificateExpiry: false,
      status: 'rsa_key_no_expiry',
      expiresAtIso: null,
      validTo: null,
      evaluation: unsetEvaluation,
    };
  }

  return {
    hasCertificateExpiry: false,
    status: 'none',
    expiresAtIso: null,
    validTo: null,
    evaluation: unsetEvaluation,
  };
}

/**
 * Extracts a certificate expiration ISO timestamp from either:
 * 1. An embedded PEM `-----BEGIN CERTIFICATE-----` X.509 block (`validity.notAfter`), or
 * 2. An explicit PEM metadata header comment like `# Expires: 2026-12-15` or `Not After : ...`.
 * Returns null cleanly for standard PKCS#1/PKCS#8 RSA private keys without expiry metadata.
 */
export function extractCertExpiryFromPem(rawPem: string | null | undefined): string | null {
  if (typeof rawPem !== 'string' || !rawPem.trim()) return null;

  const inspected = inspectPemCertificateExpiry(rawPem);
  if (inspected.hasCertificateExpiry && inspected.expiresAtIso) {
    return inspected.expiresAtIso;
  }

  // Optional explicit metadata comment header (e.g. openssl / operator exported headers)
  const metaMatch =
    /(?:Not\s+After|Cert(?:ificate)?\s*Expires?|Expires(?:\s+At)?)\s*[:=]\s*([^\r\n]+)/i.exec(
      rawPem
    );
  if (metaMatch && metaMatch[1]) {
    const parsed = parseCertExpiryDate(metaMatch[1].trim());
    if (parsed && !Number.isNaN(parsed.getTime())) return parsed.toISOString();
  }

  return null;
}
