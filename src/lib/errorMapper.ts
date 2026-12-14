/**
 * Human-Readable Error Translator (`src/lib/errorMapper.ts`)
 *
 * Intercepts all Firebase Auth, Firestore (`FirebaseError: Permission denied` / `permission-denied`),
 * Kalshi API, and network errors before they ever touch the DOM.
 * Never renders raw stack traces, `undefined`, `NaN`, or JSON error objects on screen.
 */

export type MappedErrorSeverity = 'error' | 'warning' | 'info';

export interface MappedHumanError {
  code: string;
  title: string;
  message: string;
  severity: MappedErrorSeverity;
  retryable: boolean;
}

const RAW_STACK_OR_JSON_PATTERNS = [
  /\bat\s+[^\n]+:\d+:\d+/g,
  /FirebaseError:\s*/gi,
  /TypeError:\s*/gi,
  /SyntaxError:\s*/gi,
  /ReferenceError:\s*/gi,
  /\bundefined\b/gi,
  /\bNaN\b/g,
  /\{[\s\S]*\}/g,
];

export function sanitizeRawErrorText(input: string): string {
  let cleaned = input.trim();
  for (const regex of RAW_STACK_OR_JSON_PATTERNS) {
    cleaned = cleaned.replace(regex, '');
  }
  cleaned = cleaned.replace(/\s+/g, ' ').trim();
  if (!cleaned || cleaned.length < 4) {
    return 'Unable to complete the requested operation. Please verify your connection and try again.';
  }
  return cleaned.length > 220 ? `${cleaned.slice(0, 217)}...` : cleaned;
}

export function extractErrorDiagnosticString(err: unknown): {
  rawMessage: string;
  rawCode: string;
  statusCode?: number;
} {
  if (err === undefined || err === null) {
    return { rawMessage: 'undefined', rawCode: 'undefined' };
  }
  if (typeof err === 'number' && Number.isNaN(err)) {
    return { rawMessage: 'NaN', rawCode: 'nan' };
  }
  if (typeof err === 'string') {
    return { rawMessage: err, rawCode: err.toLowerCase() };
  }
  if (err instanceof Error) {
    const anyErr = err as Error & { code?: string; status?: number; statusCode?: number };
    return {
      rawMessage: `${anyErr.name || ''} ${anyErr.message || ''} ${anyErr.code || ''}`.trim(),
      rawCode: String(anyErr.code || anyErr.name || '').toLowerCase(),
      statusCode: anyErr.status ?? anyErr.statusCode,
    };
  }
  if (typeof err === 'object') {
    const obj = err as Record<string, unknown>;
    const code = typeof obj.code === 'string' ? obj.code : '';
    const msg =
      typeof obj.message === 'string'
        ? obj.message
        : typeof obj.error === 'string'
        ? obj.error
        : typeof obj.stderr === 'string'
        ? obj.stderr
        : '';
    const status =
      typeof obj.status === 'number'
        ? obj.status
        : typeof obj.statusCode === 'number'
        ? obj.statusCode
        : undefined;
    return {
      rawMessage: `${code} ${msg}`.trim() || 'object_error',
      rawCode: code.toLowerCase(),
      statusCode: status,
    };
  }
  return { rawMessage: String(err), rawCode: 'unknown' };
}

export function mapErrorToHumanMessage(err: unknown): MappedHumanError {
  const { rawMessage, rawCode, statusCode } = extractErrorDiagnosticString(err);
  const lower = `${rawCode} ${rawMessage}`.toLowerCase();

  // 1. Firestore / Firebase Permission Denied
  if (
    lower.includes('permission-denied') ||
    lower.includes('permission denied') ||
    lower.includes('missing or insufficient permissions')
  ) {
    return {
      code: 'permission-denied',
      title: 'Permission Required',
      message:
        "Your current plan or session doesn't have permission for this action. Sign in or upgrade to continue.",
      severity: 'error',
      retryable: false,
    };
  }

  // 2. Firebase Auth Popup Closed by User
  if (
    lower.includes('auth/popup-closed-by-user') ||
    lower.includes('popup-closed-by-user') ||
    lower.includes('popup closed by user')
  ) {
    return {
      code: 'auth/popup-closed-by-user',
      title: 'Sign-In Canceled',
      message: 'Sign-in window was closed before completing login.',
      severity: 'warning',
      retryable: true,
    };
  }

  // 3. Kalshi 403 Not Enabled for Margin / Perpetuals
  if (
    lower.includes('not enabled for margin') ||
    (lower.includes('403') && lower.includes('margin')) ||
    lower.includes('kalshi margin')
  ) {
    return {
      code: 'kalshi/margin-not-enabled',
      title: 'Margin Not Enabled',
      message: 'Kalshi Margin/Perpetuals are not enabled on this account.',
      severity: 'warning',
      retryable: false,
    };
  }

  // 4. Duplicate Idempotency Key (10-second protection window)
  if (
    statusCode === 409 ||
    lower.includes('duplicate_request') ||
    lower.includes('idempotency') ||
    lower.includes('duplicate order or checkout')
  ) {
    return {
      code: 'duplicate-request-blocked',
      title: 'Duplicate Request Blocked',
      message:
        'An identical order or action was already submitted within the last 10 seconds. Duplicate execution prevented.',
      severity: 'warning',
      retryable: false,
    };
  }

  // 5. Network Drop / undefined / Failed to fetch
  if (
    rawMessage === 'undefined' ||
    rawMessage === 'NaN' ||
    lower === 'undefined' ||
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('network request failed') ||
    lower.includes('load failed') ||
    lower.includes('econnrefused') ||
    lower.includes('etimedout')
  ) {
    return {
      code: 'network/connection-interrupted',
      title: 'Connection Interrupted',
      message:
        'Connection to the trading server was interrupted. Retrying automatically...',
      severity: 'warning',
      retryable: true,
    };
  }

  // 6. Rate Limit (HTTP 429)
  if (statusCode === 429 || lower.includes('too many') || lower.includes('rate limit')) {
    return {
      code: 'rate-limit-exceeded',
      title: 'Rate Limit Reached',
      message:
        'Too many requests sent in a short window. Please wait a few seconds before submitting again.',
      severity: 'warning',
      retryable: true,
    };
  }

  // 7. Authentication / Session Expired (HTTP 401)
  if (
    statusCode === 401 ||
    lower.includes('unauthenticated') ||
    lower.includes('authentication required') ||
    lower.includes('invalid email or password')
  ) {
    return {
      code: 'auth/session-required',
      title: 'Authentication Required',
      message: lower.includes('invalid email or password')
        ? 'Invalid email or password. Please verify your credentials and try again.'
        : 'Please sign in to your QUORUM account to perform this action.',
      severity: 'error',
      retryable: false,
    };
  }

  // 8. Generic HTTP 403 Forbidden
  if (statusCode === 403 || lower.includes('forbidden')) {
    return {
      code: 'http/forbidden',
      title: 'Access Restricted',
      message:
        "Your current plan or session doesn't have permission for this action. Sign in or upgrade to continue.",
      severity: 'error',
      retryable: false,
    };
  }

  // 9. Generic HTTP 500+ Server Error
  if ((statusCode && statusCode >= 500) || lower.includes('internal server error')) {
    return {
      code: 'server/internal-error',
      title: 'Trading Server Busy',
      message:
        'The trading backend encountered a temporary issue. Your funds and positions are safe—please try again shortly.',
      severity: 'error',
      retryable: true,
    };
  }

  // 10. Clean sanitized fallback (never leaks stack traces, undefined, NaN, or JSON)
  return {
    code: 'application/handled-error',
    title: 'Action Notice',
    message: sanitizeRawErrorText(rawMessage),
    severity: 'error',
    retryable: true,
  };
}
